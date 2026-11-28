// Benachrichtigungslogik der Regie (rein, ohne DOM): leitet aus aufeinanderfolgenden Schnappschüssen von Spielstand,
// Spielern, Präsenz und Antwortzähler Ereignisse ab. Darstellung und Aktionen übernimmt NoticeCenter.tsx.
import type { Command, GameState, JokerId, Player, Presence, TeamId } from '../../packages/contracts/index.js';
import { currentIsland, currentTrial, stechenInfo, tieOpen } from '../../packages/core/index.js';

export type NoticeLevel = 'info' | 'success' | 'warning' | 'action' | 'critical';
export const levelRank: Record<NoticeLevel, number> = { critical: 4, action: 3, warning: 2, success: 1, info: 0 };

export type NoticeAction =
  | { label: string; kind: 'run'; type: 'question.close' | 'question.reveal'; primary?: boolean }
  | { label: string; kind: 'dispatch'; command: Command; primary?: boolean; confirm?: string };

export interface NoticeEvent {
  /** Eindeutiger Schlüssel: dasselbe Ereignis erscheint nie doppelt (auch nach Reload/Reconnect). */
  key: string;
  level: NoticeLevel;
  title: string;
  body?: string;
  teamId?: TeamId;
  /** Bleibt sichtbar, solange der Schlüssel in activeKeys() enthalten ist (Entscheidung nötig). */
  persistent?: boolean;
  /** Gleichartige Meldungen werden zusammengefasst (z. B. mehrere Beitritte). */
  group?: string;
  actions?: NoticeAction[];
}

export interface Snapshot {
  state: GameState;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  /** Abgegebene Antworten der offenen Frage. */
  answered: number;
  now: number;
}

const teamName = (state: GameState, id?: TeamId | null) => state.project.teams.find(team => team.id === id)?.name ?? 'Team';
const jokerDef = (state: GameState, id?: JokerId) => state.project.jokers.find(joker => joker.id === id);
const activePlayers = (snap: Snapshot) => Object.entries(snap.players).filter(([uid, player]) => !player.kicked && (snap.presence[uid]?.online ?? false)).length;

/** Schlüssel der Meldungen, die eine Entscheidung verlangen und noch gültig sind. */
export function activeKeys(snap: Snapshot): Set<string> {
  const { state } = snap;
  const keys = new Set<string>();
  for (const request of state.pendingJokers) keys.add(`joker-request:${request.id}`);
  const challenge = state.challenge;
  if (state.phase === 'CHALLENGE_ACTIVE' && challenge?.stage === 'buzzed' && challenge.buzzKey) keys.add(`buzz:${challenge.buzzKey}`);
  if (tieOpen(state)) keys.add(tieKey(state));
  if (state.phase === 'CHALLENGE_ACTIVE' && challenge?.stage === 'open' && challenge.questionKey) keys.add(`answered:${challenge.questionKey}`);
  for (const entry of challenge?.custom?.manual ?? []) if (entry.status === 'open') keys.add(`manual-joker:${entry.id}`);
  return keys;
}

const tieKey = (state: GameState) => `tie:${state.tiebreak ? 'final' : currentIsland(state).id}:${state.stechen ?? 0}:${state.attempt}`;

/** Leitet neue Ereignisse ab. Beim ersten Schnappschuss (prev = null) nur noch offene Entscheidungen. */
export function deriveNotices(prev: Snapshot | null, next: Snapshot): NoticeEvent[] {
  const { state } = next;
  const events: NoticeEvent[] = [];

  // Offene Entscheidungen (auch nach Reload der Regie sichtbar).
  for (const request of state.pendingJokers) {
    const def = jokerDef(state, request.jokerId);
    events.push({
      key: `joker-request:${request.id}`, level: 'action', persistent: true, teamId: request.teamId,
      title: `${teamName(state, request.teamId).toUpperCase()} – JOKER ANGEFRAGT`,
      body: `Joker: ${def?.name ?? request.jokerId}\nEffekt: ${def?.description ?? '–'}\nAngefragt von: ${request.name}`,
      actions: [
        { label: 'Bestätigen', kind: 'dispatch', command: { type: 'joker.approve', requestId: request.id }, primary: true },
        { label: 'Ablehnen', kind: 'dispatch', command: { type: 'joker.reject', requestId: request.id } },
      ],
    });
  }
  const challenge = state.challenge;
  // Eigenes Spiel: manuell umzusetzende Joker mit eindeutiger Handlungsanweisung.
  const trialNow = state.phase === 'CHALLENGE_ACTIVE' ? currentTrial(state) : undefined;
  for (const entry of challenge?.custom?.manual ?? []) {
    if (entry.status !== 'open' || trialNow?.kind !== 'custom') continue;
    const def = jokerDef(state, entry.jokerId);
    events.push({
      key: `manual-joker:${entry.id}`, level: 'action', persistent: true, teamId: entry.teamId,
      title: `${teamName(state, entry.teamId).toUpperCase()} – JOKER MANUELL UMSETZEN`,
      body: `${def?.name ?? entry.jokerId}: ${trialNow.game.jokers.instructions[entry.jokerId] ?? 'Effekt nach Ermessen der Spielleitung umsetzen.'}`,
      actions: [
        { label: 'Umgesetzt', kind: 'dispatch', command: { type: 'custom.joker', id: entry.id, done: true }, primary: true },
        { label: 'Nicht umgesetzt', kind: 'dispatch', command: { type: 'custom.joker', id: entry.id, done: false } },
      ],
    });
  }
  if (prev && trialNow?.kind === 'custom' && challenge?.stage === 'open' && state.timer.status === 'running' && state.timer.endsAt !== undefined
    && trialNow.game.timer.mode !== 'stopwatch' && next.now >= state.timer.endsAt && prev.now < state.timer.endsAt) {
    events.push({ key: `custom-timeout:${challenge.key}:${challenge.custom?.round}`, level: 'warning', title: 'Zeit abgelaufen', body: `${trialNow.game.name}: Rundensieger wählen oder Spiel auswerten.` });
  }
  if (state.phase === 'CHALLENGE_ACTIVE' && challenge?.stage === 'buzzed' && challenge.buzzWinner && challenge.buzzKey) {
    events.push({
      key: `buzz:${challenge.buzzKey}`, level: 'action', persistent: true, teamId: challenge.buzzWinner.teamId,
      title: `BUZZER: ${challenge.buzzWinner.name}`, body: `${teamName(state, challenge.buzzWinner.teamId)} war zuerst – Antwort bewerten.`,
      actions: [
        { label: 'Richtig', kind: 'dispatch', command: { type: 'buzzer.judge', correct: true }, primary: true },
        { label: 'Falsch', kind: 'dispatch', command: { type: 'buzzer.judge', correct: false } },
      ],
    });
  }
  if (tieOpen(state)) {
    const { round, max, left } = stechenInfo(state);
    const where = state.tiebreak ? 'Gesamtentscheidung' : currentIsland(state).name;
    events.push(left > 0
      ? { key: tieKey(state), level: 'action', persistent: true, title: `GLEICHSTAND · ${where}`,
        body: `Stechen ${round + 1} von ${max} möglich (Hauptaktion) – oder Sieger direkt festlegen.`,
        actions: [{ label: `Stechen ${round + 1}/${max} starten`, kind: 'dispatch', command: { type: 'trial.replay' }, primary: true }] }
      : { key: tieKey(state), level: 'critical', persistent: true, title: `ENTSCHEIDUNG NÖTIG · ${where}`,
        body: `Alle ${max} Stechen gespielt, weiterhin Gleichstand. ${state.tiebreak ? 'Sieger per „Korrektur“ festlegen.' : 'Inselsieger festlegen:'}`,
        actions: state.tiebreak ? [] : state.project.teams.map(team => ({ label: `${team.name} erobert`, kind: 'dispatch' as const,
          command: { type: 'island.decide' as const, winner: team.id }, confirm: `${currentIsland(state).name} an ${team.name} vergeben?` })) });
  }
  if (!prev) return events;

  // Neue Spieler (zusammengefasst) und Verbindungswechsel.
  for (const [uid, player] of Object.entries(next.players)) {
    if (!prev.players[uid]) events.push({ key: `join:${uid}`, group: 'join', level: 'info', title: 'Spieler beigetreten', body: `${player.name} · ${teamName(state, player.teamId)}`, teamId: player.teamId });
  }
  for (const [uid, entry] of Object.entries(next.presence)) {
    const before = prev.presence[uid];
    if (!before || entry.role === 'host' || before.online === entry.online) continue;
    const who = entry.role === 'tv' ? 'TV-Display' : next.players[uid]?.name ?? 'Smartphone';
    if (next.players[uid]?.kicked) continue;
    events.push(entry.online
      ? { key: `online:${uid}:${entry.lastSeen}`, level: 'success', title: 'Wieder verbunden', body: who, teamId: next.players[uid]?.teamId }
      : { key: `offline:${uid}:${entry.lastSeen}`, level: entry.role === 'tv' ? 'critical' : 'warning', title: entry.role === 'tv' ? 'TV-DISPLAY GETRENNT' : 'Verbindung verloren', body: entry.role === 'tv' ? 'Das Show-Display ist offline – Bild und Ton fehlen.' : who, teamId: next.players[uid]?.teamId });
  }

  // Antwortstand und Zeitablauf der laufenden Frage.
  const before = prev.state.challenge;
  if (state.phase === 'CHALLENGE_ACTIVE' && challenge?.stage === 'open' && challenge.questionKey) {
    const total = activePlayers(next);
    if (total > 0 && next.answered >= total && prev.answered < total) {
      events.push({ key: `answered:${challenge.questionKey}`, level: 'success', persistent: true, title: 'Alle haben geantwortet',
        body: `${next.answered} von ${total} Antworten eingegangen.`, actions: [{ label: 'Antworten schließen', kind: 'run', type: 'question.close', primary: true }] });
    }
  }
  if (before?.stage === 'open' && challenge?.key === before.key && challenge.qIndex === before.qIndex && challenge.stage === 'closed'
    && prev.state.timer.endsAt !== undefined && next.now >= prev.state.timer.endsAt - 1500) {
    const missing = Math.max(0, activePlayers(next) - next.answered);
    events.push({ key: `timeout:${before.questionKey ?? before.buzzKey ?? before.key}:${before.qIndex}`, level: 'warning', title: 'Zeit abgelaufen',
      body: challenge.kind === 'challenge' ? 'Live-Challenge beendet – Sieger festlegen.' : missing ? `${missing} ohne Antwort.` : 'Alle Antworten liegen vor.',
      actions: challenge.kind === 'challenge' || challenge.kind === 'buzzer' ? [] : [{ label: 'Auflösen', kind: 'run', type: 'question.reveal', primary: true }] });
  }

  // Ereignisse der Engine (Fx), jeweils genau einmal über die Fx-ID.
  const seen = new Set(prev.state.fx.map(fx => fx.id));
  for (const fx of state.fx) {
    if (seen.has(fx.id)) continue;
    const team = teamName(state, fx.teamId);
    const island = state.project.islands.find(item => item.id === fx.islandId);
    switch (fx.kind) {
      case 'joker': {
        const def = jokerDef(state, fx.jokerId);
        events.push({ key: `fx:${fx.id}`, level: 'success', teamId: fx.teamId, title: `${team.toUpperCase()} – JOKER AKTIVIERT`,
          body: `Joker: ${def?.name ?? fx.jokerId}\nEffekt: ${def?.description ?? '–'}\nStatus: erfolgreich angewendet.` });
        break;
      }
      case 'capture': events.push({ key: `fx:${fx.id}`, level: 'success', teamId: fx.teamId, title: 'Insel erobert', body: `${island?.name ?? 'Insel'} geht an ${team} (+${fx.points ?? 0}).` }); break;
      case 'final-unlock': events.push({ key: `fx:${fx.id}`, level: 'success', title: 'Finale freigeschaltet', body: island?.name }); break;
      case 'score': events.push({ key: `fx:${fx.id}`, level: 'warning', teamId: fx.teamId, title: 'Punkte korrigiert', body: `${team}: ${(fx.points ?? 0) > 0 ? '+' : ''}${fx.points ?? 0} (Protokoll)` }); break;
      case 'tiebreak': events.push({ key: `fx:${fx.id}`, level: 'warning', title: 'Gesamtgleichstand', body: 'Die Entscheidungsprüfung beginnt.' }); break;
      case 'winner': events.push({ key: `fx:${fx.id}`, level: 'success', teamId: fx.teamId, title: 'Sieger steht fest', body: fx.teamId ? `${team} trägt die Wolkenkrone.` : 'Geteilte Krone.' }); break;
    }
  }
  return events;
}

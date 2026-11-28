// Client-API für Spieler, TV und Regie-Ansichten: Abonnements und regelgeprüfte Eingaben.
import {
  onDisconnect, onValue, ref, serverTimestamp, set, type Unsubscribe,
} from 'firebase/database';
import { playerSchema, presenceSchema, type JokerId, type Player, type Presence, type TeamId } from '../contracts/index.js';
import type { PublicState } from '../core/index.js';
import { explainError, firebase } from './firebase.js';
import { paths } from './paths.js';

export type Players = Record<string, Player>;
export type PresenceMap = Record<string, Presence>;

/** Öffentlicher Zustand eines Raums. `null` = Raum existiert nicht (mehr). */
export function watchPublic(code: string, callback: (state: PublicState | null) => void, onError?: (message: string) => void): Unsubscribe {
  return onValue(ref(firebase().db, paths.public(code)), snapshot => {
    const value = snapshot.val() as PublicState | null;
    callback(value && value.schemaVersion === 2 ? normalizePublic(value) : null);
  }, error => onError?.(explainError(error)));
}

/** Firebase entfernt leere Objekte/Arrays – hier werden sie für die Oberflächen wiederhergestellt. */
export function normalizePublic(value: PublicState): PublicState {
  const teams = value.teams ?? {};
  for (const team of Object.values(teams)) if (team) { team.captured ??= []; team.jokers ??= {} as never; }
  if (value.challenge) {
    value.challenge.scores ??= {}; value.challenge.oracle ??= {}; value.challenge.hints ??= {}; value.challenge.history ??= [];
    const withOptions = value.challenge.kind === 'quiz' || value.challenge.kind === 'vote';
    if (value.challenge.question) value.challenge.question.options ??= withOptions ? [] : undefined;
    if (value.challenge.reveal) {
      value.challenge.reveal.perTeam ??= {};
      if (value.challenge.kind === 'vote') { value.challenge.reveal.tally ??= []; value.challenge.reveal.majority ??= []; }
    }
  }
  if (value.trial) { value.trial.wins ??= {}; value.trial.results ??= []; }
  // Eigenes Spiel: leere Listen/Objekte der Spieldefinition und des Laufzeitstands wiederherstellen.
  const game = value.trial?.game;
  if (game) {
    game.materials ??= []; game.rules ??= ''; game.quickHelp ??= '';
    game.scoring.quick ??= []; game.scoring.criteria ??= []; game.timer.warnAtSec ??= [];
    game.phone ??= { features: [] }; game.phone.features ??= []; game.jokers.instructions ??= {};
  }
  const custom = value.challenge?.custom;
  if (custom) { custom.roundWins ??= {}; custom.eliminated ??= []; custom.manualOpen ??= []; custom.voting ??= false; custom.extra ??= false; }
  if (value.lastResult?.custom) { value.lastResult.custom.scores ??= {}; value.lastResult.custom.roundWins ??= {}; }
  return { ...value, teams, islands: value.islands ?? [], fx: value.fx ?? [], pendingJokers: value.pendingJokers ?? [], jokerDefs: value.jokerDefs ?? [], ranking: value.ranking ?? [], teamOrder: value.teamOrder ?? [] };
}

export function watchPlayers(code: string, callback: (players: Players) => void): Unsubscribe {
  return onValue(ref(firebase().db, paths.players(code)), snapshot => {
    const players: Players = {};
    snapshot.forEach(child => { const parsed = playerSchema.safeParse(child.val()); if (parsed.success && child.key) players[child.key] = parsed.data; });
    callback(players);
  });
}

export function watchPresence(code: string, callback: (presence: PresenceMap) => void): Unsubscribe {
  return onValue(ref(firebase().db, paths.presence(code)), snapshot => {
    const presence: PresenceMap = {};
    snapshot.forEach(child => { const parsed = presenceSchema.safeParse(child.val()); if (parsed.success && child.key) presence[child.key] = parsed.data; });
    callback(presence);
  });
}

export function watchAnswered(code: string, qkey: string, callback: (count: number) => void): Unsubscribe {
  return onValue(ref(firebase().db, `${paths.live(code)}/answered/${qkey}`), snapshot => callback(Number(snapshot.val()) || 0));
}

/** Verbindungsstatus zur Datenbank (.info/connected). */
export function watchConnection(callback: (online: boolean) => void): Unsubscribe {
  return onValue(ref(firebase().db, '.info/connected'), snapshot => callback(snapshot.val() === true));
}

/**
 * Meldet das Gerät im Raum an und hält die Präsenz aktuell – auch nach Verbindungsabbrüchen
 * (onDisconnect wird bei jedem Reconnect neu registriert).
 */
export function registerPresence(code: string, uid: string, role: Presence['role']): Unsubscribe {
  const { db } = firebase();
  const node = ref(db, paths.presence(code, uid));
  const stop = onValue(ref(db, '.info/connected'), snapshot => {
    if (snapshot.val() !== true) return;
    // Vollständiger Datensatz: die Regeln validieren auch den onDisconnect-Schreibvorgang (online/role/lastSeen).
    void onDisconnect(node).set({ online: false, role, lastSeen: serverTimestamp() })
      .then(() => set(node, { online: true, role, lastSeen: serverTimestamp() }))
      .catch(() => undefined);
  });
  const leave = () => { void set(node, { online: false, role, lastSeen: serverTimestamp() }).catch(() => undefined); };
  addEventListener('pagehide', leave);
  return () => { stop(); removeEventListener('pagehide', leave); leave(); };
}

export async function joinRoom(code: string, uid: string, name: string, teamId: TeamId) {
  await set(ref(firebase().db, paths.player(code, uid)), { name: name.trim().slice(0, 24), teamId, ready: false, joinedAt: serverTimestamp() });
}
export async function setReady(code: string, uid: string, ready: boolean) {
  await set(ref(firebase().db, `${paths.player(code, uid)}/ready`), ready);
}
export async function changeTeam(code: string, uid: string, teamId: TeamId) {
  await set(ref(firebase().db, `${paths.player(code, uid)}/teamId`), teamId);
}
export async function leaveRoom(code: string, uid: string) {
  await set(ref(firebase().db, paths.player(code, uid)), null);
}

export async function submitAnswer(code: string, qkey: string, uid: string, teamId: TeamId, value: number) {
  await set(ref(firebase().db, paths.answers(code, qkey, uid)), { v: value, t: teamId, at: serverTimestamp() });
}

/** Buzzer: der erste Schreibvorgang gewinnt serverseitig (Regel !data.exists()). */
export async function buzz(code: string, bkey: string, uid: string, teamId: TeamId, name: string): Promise<boolean> {
  const { db } = firebase();
  void set(ref(db, `${paths.buzz(code, bkey)}/attempts/${uid}`), serverTimestamp()).catch(() => undefined);
  try {
    await set(ref(db, `${paths.buzz(code, bkey)}/winner`), { uid, teamId, name, at: serverTimestamp() });
    return true;
  } catch {
    return false;
  }
}

export async function requestJoker(code: string, uid: string, teamId: TeamId, name: string, jokerId: JokerId): Promise<string> {
  const id = `r${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  await set(ref(firebase().db, paths.jokerRequests(code, id)), { uid, teamId, jokerId, name, at: serverTimestamp() });
  return id;
}

// Deterministische Spiel-Engine (Schema 2). Reiner Reducer ohne I/O: gleiche Eingaben → gleicher Zustand.
// Läuft im Browser der Spielleitung (Host) und in Tests. Zeit kommt ausschließlich über ctx.now (Serverzeit).
import {
  SCHEMA_VERSION, defaultAudio,
  type AnswerInput, type Challenge, type Command, type Fx, type FxKind, type GameState, type Island,
  type JokerId, type Phase, type Project, type TeamId, type Trial, type TrialResult,
} from '../contracts/index.js';

export class EngineError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'EngineError'; }
}
function fail(code: string, message: string): never { throw new EngineError(code, message); }

export interface Ctx {
  /** Serverzeit in ms (Host: Date.now() + .info/serverTimeOffset). */
  now: number;
  /** Eindeutige Befehls-ID (UUID). Dient als Quelle für Slot-Schlüssel und Effekt-IDs. */
  id: string;
  actor?: 'host' | 'system';
}

// ── Erzeugung ────────────────────────────────────────────────────────────────
export function createGame(project: Project, roomCode: string, now: number): GameState {
  return {
    schemaVersion: SCHEMA_VERSION, roomCode, rev: 0, createdAt: now, project,
    phase: 'LOBBY', paused: false, islandIndex: 0, trialIndex: 0, attempt: 1,
    results: {}, captures: {}, doubled: {}, adjustments: [], jokersUsed: {}, pendingJokers: [],
    tiebreak: false, stechen: 0, timer: { status: 'idle', remainingMs: 0, durationMs: 0 }, fx: [], audio: { ...defaultAudio }, lobbyLocked: false,
  };
}

// ── Abfragen ─────────────────────────────────────────────────────────────────
export const teamIds = (state: GameState): TeamId[] => state.project.teams.map(team => team.id);
export const isFinalIsland = (state: GameState, index = state.islandIndex) => index === state.project.islands.length - 1;
export const currentIsland = (state: GameState): Island => state.project.islands[state.islandIndex];

/** Aktuelle Prüfung. Im Stechen um den Gesamtsieg: Entscheidungsprüfung der Vorlage oder letzte Finalprüfung. */
export function currentTrial(state: GameState): Trial {
  if (state.tiebreak) return state.project.decider ?? state.project.islands.at(-1)!.trials.at(-1)!;
  const trials = currentIsland(state).trials;
  return trials[Math.min(state.trialIndex, trials.length - 1)];
}

export const winsNeeded = (trialCount: number) => Math.floor(trialCount / 2) + 1;
const resultKey = (state: GameState) => state.tiebreak ? '_tiebreak' : currentIsland(state).id;
export const activeResults = (state: GameState, key = resultKey(state)) => (state.results[key] ?? []).filter(result => !result.voided);

export function islandWins(state: GameState, islandId = currentIsland(state).id): Record<TeamId, number> {
  const wins = Object.fromEntries(teamIds(state).map(id => [id, 0])) as Record<TeamId, number>;
  for (const result of activeResults(state, islandId)) if (result.winner) wins[result.winner]++;
  return wins;
}

function uniqueLeader(values: Partial<Record<TeamId, number>>, ids: TeamId[], lower = false): TeamId | null {
  let best: TeamId | null = null, bestValue = 0, shared = false;
  for (const id of ids) {
    const value = values[id];
    if (value === undefined || Number.isNaN(value)) continue;
    if (best === null || (lower ? value < bestValue : value > bestValue)) { best = id; bestValue = value; shared = false; }
    else if (value === bestValue) shared = true;
  }
  return shared ? null : best;
}

export interface IslandOutcome { decided: boolean; winner?: TeamId; moreTrials: boolean; needsDecision: boolean }
export function islandOutcome(state: GameState): IslandOutcome {
  const island = currentIsland(state);
  const results = activeResults(state, island.id);
  const wins = islandWins(state, island.id);
  const played = results.length;
  const total = island.trials.length;
  const needed = winsNeeded(total);
  const majority = teamIds(state).find(id => wins[id] >= needed);
  if (majority && (state.project.rules.earlyCapture || played >= total)) return { decided: true, winner: majority, moreTrials: false, needsDecision: false };
  if (played < total) return { decided: false, moreTrials: true, needsDecision: false };
  const leader = uniqueLeader(wins, teamIds(state));
  if (leader) return { decided: true, winner: leader, moreTrials: false, needsDecision: false };
  return { decided: false, moreTrials: false, needsDecision: true };
}

/** Inselpunkte (Doppelkrone verdoppelt) plus protokollierte Korrekturen. */
export function scores(state: GameState): Record<TeamId, number> {
  const totals = Object.fromEntries(teamIds(state).map(id => [id, 0])) as Record<TeamId, number>;
  for (const island of state.project.islands) {
    const owner = state.captures[island.id];
    if (owner && owner in totals) totals[owner] += island.points * ((state.doubled[island.id] ?? []).includes(owner) ? 2 : 1);
  }
  for (const adjustment of state.adjustments) if (adjustment.teamId in totals) totals[adjustment.teamId] += adjustment.delta;
  return totals;
}

export function ranking(state: GameState): TeamId[] {
  const totals = scores(state);
  return [...teamIds(state)].sort((a, b) => totals[b] - totals[a] || teamIds(state).indexOf(a) - teamIds(state).indexOf(b));
}
export function leaders(state: GameState): TeamId[] {
  const totals = scores(state);
  const best = Math.max(...teamIds(state).map(id => totals[id]));
  return teamIds(state).filter(id => totals[id] === best);
}

export function jokersLeft(state: GameState, teamId: TeamId): Record<JokerId, number> {
  const left = { time: 0, oracle: 0, second: 0, double: 0 } as Record<JokerId, number>;
  for (const joker of state.project.jokers) left[joker.id] = Math.max(0, joker.count - (state.jokersUsed[teamId]?.[joker.id] ?? 0));
  return left;
}

/** Zeitfenster je Joker und Team (Grundlage für Regeln, Spieler-UI und Engine-Prüfung). */
export function jokerWindow(state: GameState, teamId: TeamId): Record<JokerId, boolean> {
  const left = jokersLeft(state, teamId);
  const open = { time: false, oracle: false, second: false, double: false } as Record<JokerId, boolean>;
  if (state.paused || !teamIds(state).includes(teamId)) return open;
  const challenge = state.challenge;
  const active = state.phase === 'CHALLENGE_ACTIVE' && challenge !== undefined;
  const trial = state.phase === 'LOBBY' ? undefined : currentTrial(state);
  open.time = left.time > 0 && active && challenge!.stage === 'open' && state.timer.status !== 'idle';
  // Bei der Mehrheitsfrage gibt es nichts vorherzusagen – dort bleibt das Orakel geschlossen.
  open.oracle = left.oracle > 0 && active && challenge!.stage === 'open' && !(teamId in challenge!.oracle) && !(teamId in challenge!.hints) &&
    trial?.kind !== 'vote' && (trial?.kind !== 'quiz' || (trial.questions[challenge!.qIndex]?.options.length ?? 0) > 2);
  const last = activeResults(state).at(-1);
  open.second = left.second > 0 && state.phase === 'CHALLENGE_RESULT' && !state.tiebreak && !!last?.winner && last.winner !== teamId;
  open.double = left.double > 0 && state.phase === 'ISLAND_INTRO' && !state.tiebreak &&
    (!isFinalIsland(state) || state.project.rules.doubleOnFinal) && !(state.doubled[currentIsland(state).id] ?? []).includes(teamId);
  return open;
}

/** Stimmungsvorgabe für die Musik je Phase (die Regie kann überschreiben). */
export function moodFor(state: GameState) {
  if (state.audio.mood) return state.audio.mood;
  switch (state.phase) {
    case 'LOBBY': return 'lobby';
    case 'INTRO': return 'intro';
    case 'TEAM_INTRO': case 'WORLD_MAP': case 'ISLAND_INTRO': return 'journey';
    case 'CHALLENGE_INTRO': case 'CHALLENGE_RESULT': case 'TIEBREAK': return 'tension';
    case 'CHALLENGE_ACTIVE': return 'battle';
    case 'TERRITORY_CAPTURE': case 'REWARD': return 'triumph';
    case 'FINAL_UNLOCK': case 'WINNER_REVEAL': return 'finale';
    case 'GAME_OVER': return 'credits';
  }
}

// ── Nächster Schritt für die Regie ───────────────────────────────────────────
export interface NextAction { type: Command['type']; label: string; hint?: string }

export function nextAction(state: GameState): NextAction | null {
  if (state.paused) return { type: 'resume', label: 'Show fortsetzen' };
  const island = currentIsland(state);
  switch (state.phase) {
    case 'LOBBY': return { type: 'advance', label: 'Intro starten' };
    case 'INTRO': return { type: 'advance', label: 'Teams vorstellen' };
    case 'TEAM_INTRO': return { type: 'advance', label: 'Weltkarte öffnen' };
    case 'WORLD_MAP': return { type: 'advance', label: `Kurs auf ${island.name}` };
    case 'ISLAND_INTRO': return { type: 'advance', label: `Prüfung ${state.trialIndex + 1}: ${currentTrial(state).title}` };
    case 'CHALLENGE_INTRO': return { type: 'advance', label: 'Prüfung starten' };
    case 'CHALLENGE_ACTIVE': {
      const challenge = state.challenge!;
      const trial = currentTrial(state);
      switch (challenge.stage) {
        case 'ready': return { type: 'question.open', label: 'Frage starten' };
        case 'open': return { type: 'question.close', label: trial.kind === 'challenge' ? 'Zeit stoppen' : trial.kind === 'buzzer' ? 'Runde ohne Buzzer beenden' : trial.kind === 'vote' ? 'Abstimmung schließen' : 'Antworten schließen' };
        case 'buzzed': return null;
        case 'closed': return trial.kind === 'challenge' ? null : { type: 'question.reveal', label: trial.kind === 'vote' ? 'Stimmen auszählen' : 'Auflösen' };
        case 'revealed': return trial.kind !== 'challenge' && hasNextQuestion(state)
          ? { type: 'question.next', label: 'Nächste Frage' } : { type: 'trial.finish', label: 'Prüfungsergebnis zeigen' };
      }
      return null;
    }
    case 'CHALLENGE_RESULT': {
      const last = activeResults(state).at(-1);
      const { round, max, left } = stechenInfo(state);
      if (state.tiebreak) {
        if (last?.winner) return { type: 'advance', label: 'Sieger enthüllen' };
        return left > 0 ? { type: 'trial.replay', label: `Stechen ${round + 1}/${max}: Entscheidung wiederholen`, hint: 'Gleichstand – alternativ den Sieger festlegen.' } : null;
      }
      const outcome = islandOutcome(state);
      if (outcome.decided) return { type: 'advance', label: `${island.name} erobern` };
      if (outcome.moreTrials) return { type: 'advance', label: `Prüfung ${state.trialIndex + 2}: ${island.trials[state.trialIndex + 1]?.title ?? ''}`.trim() };
      return left > 0 ? { type: 'trial.replay', label: `Stechen ${round + 1}/${max}: Prüfung wiederholen`, hint: 'Keine Mehrheit – alternativ Inselsieger festlegen.' } : null;
    }
    case 'TERRITORY_CAPTURE': return { type: 'advance', label: 'Belohnung öffnen' };
    case 'REWARD':
      if (isFinalIsland(state)) return { type: 'advance', label: 'Gesamtwertung' };
      return { type: 'advance', label: isFinalIsland(state, state.islandIndex + 1) ? 'Finale freischalten' : 'Zur Weltkarte' };
    case 'FINAL_UNLOCK': return { type: 'advance', label: 'Finale betreten' };
    case 'TIEBREAK': return { type: 'advance', label: 'Entscheidungsprüfung vorstellen' };
    case 'WINNER_REVEAL': return { type: 'advance', label: 'Show beenden' };
    case 'GAME_OVER': return null;
  }
}

/** Stand des Stechens: gespielte Runden, Obergrenze, verbleibende Runden. */
export function stechenInfo(state: GameState) {
  const max = state.project.rules.maxTiebreaks;
  const round = state.stechen ?? 0;
  return { round, max, left: Math.max(0, max - round) };
}

/** true, wenn nach Prüfungsende ein Gleichstand besteht, der ein Stechen oder eine Regieentscheidung verlangt. */
export function tieOpen(state: GameState) {
  if (state.phase !== 'CHALLENGE_RESULT') return false;
  if (state.tiebreak) return !activeResults(state).at(-1)?.winner;
  return islandOutcome(state).needsDecision;
}

function hasNextQuestion(state: GameState) {
  const trial = currentTrial(state);
  const challenge = state.challenge;
  if (!challenge || trial.kind === 'challenge') return false;
  if (trial.kind === 'buzzer' && teamIds(state).some(id => (challenge.scores[id] ?? 0) >= trial.target)) return false;
  return challenge.qIndex < trial.questions.length - 1;
}

/** Eindeutiger Schlüssel der aktuell gezeigten Szene (TV und Regie beziehen Kinosteuerung darauf). */
export function sceneKey(state: Pick<GameState, 'phase' | 'islandIndex' | 'trialIndex' | 'attempt'>): string {
  return `${state.phase}:${state.islandIndex}:${state.trialIndex}:${state.attempt}`;
}

// ── Reducer ──────────────────────────────────────────────────────────────────
const WHILE_PAUSED = new Set<Command['type']>(['resume', 'pause', 'audio.set', 'fx.cue', 'score.adjust', 'lobby.lock', 'joker.reject', 'joker.request', 'scene.overlay', 'cinema.control']);

export function apply(previous: GameState, command: Command, ctx: Ctx): GameState {
  const state = structuredClone(previous);
  if (state.paused && !WHILE_PAUSED.has(command.type)) fail('PAUSED', 'Die Show ist pausiert.');
  let fxCounter = 0;
  const fx = (kind: FxKind, extra: Omit<Fx, 'id' | 'kind' | 'at'> = {}) => {
    state.fx = [...state.fx, { id: `${ctx.id.slice(0, 36)}-${fxCounter++}`, kind, at: ctx.now, ...extra }].slice(-6);
  };
  const key = (prefix: string) => slotKey(prefix, ctx.id);

  switch (command.type) {
    case 'advance': delete state.overlay; advance(state, ctx, fx); break;
    case 'pause': {
      if (state.paused) fail('ALREADY_PAUSED', 'Die Show ist bereits pausiert.');
      if (state.phase === 'LOBBY' || state.phase === 'GAME_OVER') fail('PHASE', 'Pausieren ist in dieser Phase nicht nötig.');
      state.paused = true; state.pausedAt = ctx.now;
      if (state.timer.status === 'running') {
        state.timer = { ...state.timer, status: 'paused', remainingMs: Math.max(0, (state.timer.endsAt ?? ctx.now) - ctx.now), endsAt: undefined, frozen: true };
      }
      break;
    }
    case 'resume': {
      if (!state.paused) fail('NOT_PAUSED', 'Die Show läuft bereits.');
      const pausedFor = Math.max(0, ctx.now - (state.pausedAt ?? ctx.now));
      state.paused = false; delete state.pausedAt;
      if (state.timer.frozen) state.timer = { ...state.timer, status: 'running', endsAt: ctx.now + state.timer.remainingMs, frozen: undefined };
      if (state.challenge?.startsAt !== undefined && state.challenge.startsAt > ctx.now - pausedFor) state.challenge.startsAt += pausedFor;
      break;
    }
    case 'question.open': {
      const challenge = requireChallenge(state);
      if (challenge.stage !== 'ready') fail('STAGE', 'Die Frage läuft bereits.');
      openQuestion(state, ctx, key, fx);
      break;
    }
    case 'question.close': {
      const challenge = requireChallenge(state);
      if (challenge.stage !== 'open') fail('STAGE', 'Es ist keine Antwortrunde offen.');
      challenge.stage = 'closed'; challenge.closedAt = ctx.now;
      stopTimer(state, ctx);
      break;
    }
    case 'question.reveal': {
      const challenge = requireChallenge(state);
      const trial = currentTrial(state);
      if (trial.kind === 'challenge') fail('KIND', 'Live-Challenges werden über den Sieger entschieden.');
      if (challenge.stage === 'open') { challenge.stage = 'closed'; challenge.closedAt = ctx.now; stopTimer(state, ctx); }
      if (challenge.stage !== 'closed') fail('STAGE', 'Erst die Antwortrunde schließen.');
      if (trial.kind === 'quiz' || trial.kind === 'estimate' || trial.kind === 'vote') evaluate(state, trial, challenge, command.answers, command.teamSizes);
      challenge.stage = 'revealed';
      fx('reveal');
      break;
    }
    case 'question.next': {
      const challenge = requireChallenge(state);
      if (challenge.stage !== 'revealed') fail('STAGE', 'Erst die aktuelle Frage auflösen.');
      if (!hasNextQuestion(state)) fail('LAST', 'Keine weitere Frage – Ergebnis zeigen.');
      challenge.qIndex++;
      openQuestion(state, ctx, key, fx);
      break;
    }
    case 'buzzer.claim': {
      const challenge = requireChallenge(state);
      if (challenge.kind !== 'buzzer' || challenge.stage !== 'open') fail('STAGE', 'Der Buzzer ist nicht offen.');
      if (!teamIds(state).includes(command.claim.teamId) || challenge.lockedTeams.includes(command.claim.teamId)) fail('LOCKED', 'Dieses Team ist für die Frage gesperrt.');
      challenge.stage = 'buzzed';
      challenge.buzzWinner = command.claim;
      if (state.timer.status === 'running') state.timer = { ...state.timer, status: 'paused', remainingMs: Math.max(0, (state.timer.endsAt ?? ctx.now) - ctx.now), endsAt: undefined };
      fx('buzz', { teamId: command.claim.teamId });
      break;
    }
    case 'buzzer.judge': {
      const challenge = requireChallenge(state);
      if (challenge.stage !== 'buzzed' || !challenge.buzzWinner) fail('STAGE', 'Es liegt kein Buzzer vor.');
      const team = challenge.buzzWinner.teamId;
      if (command.correct) {
        challenge.scores[team] = (challenge.scores[team] ?? 0) + 1;
        challenge.questionResults.push({ qIndex: challenge.qIndex, winner: team, perTeam: {} });
        challenge.stage = 'revealed';
        state.timer = { ...state.timer, status: 'idle', endsAt: undefined, remainingMs: 0 };
        fx('correct', { teamId: team });
      } else {
        challenge.lockedTeams = [...challenge.lockedTeams, team];
        delete challenge.buzzWinner;
        fx('wrong', { teamId: team });
        if (teamIds(state).every(id => challenge.lockedTeams.includes(id))) {
          challenge.questionResults.push({ qIndex: challenge.qIndex, winner: null, perTeam: {} });
          challenge.stage = 'revealed';
          state.timer = { ...state.timer, status: 'idle', endsAt: undefined, remainingMs: 0 };
        } else {
          challenge.stage = 'open';
          challenge.buzzKey = key('b');
          challenge.startsAt = ctx.now;
          state.timer = { ...state.timer, status: 'running', endsAt: ctx.now + state.timer.remainingMs };
        }
      }
      break;
    }
    case 'trial.finish': {
      const challenge = requireChallenge(state);
      const trial = currentTrial(state);
      if (trial.kind === 'challenge') fail('KIND', 'Bei Live-Challenges den Sieger festlegen.');
      if (challenge.stage !== 'revealed' || hasNextQuestion(state)) fail('STAGE', 'Es stehen noch Fragen aus.');
      let winner = uniqueLeader(challenge.scores, teamIds(state));
      if (!winner && (trial.kind === 'quiz' || trial.kind === 'vote')) {
        // Gleichstand bei Fragenpunkten → Summe der Treffer-/Mehrheitsquoten entscheidet.
        const ratio: Partial<Record<TeamId, number>> = {};
        for (const id of teamIds(state)) ratio[id] = challenge.questionResults.reduce((sum, result) => {
          const entry = result.perTeam[id];
          return sum + (entry && entry.total > 0 ? entry.correct / entry.total : 0);
        }, 0);
        winner = uniqueLeader(ratio, teamIds(state));
      }
      recordResult(state, winner, 'engine', fx);
      break;
    }
    case 'trial.decide': {
      if (command.winner && !teamIds(state).includes(command.winner)) fail('TEAM', 'Unbekanntes Team.');
      if (state.tiebreak && command.winner && !leaders(state).includes(command.winner)) fail('TEAM', 'Im Stechen können nur die punktgleichen Teams gewinnen.');
      if (state.phase === 'CHALLENGE_ACTIVE') {
        recordResult(state, command.winner, 'host', fx);
      } else if (state.phase === 'CHALLENGE_RESULT') {
        const last = activeResults(state).at(-1);
        if (!last) fail('STATE', 'Kein Ergebnis zum Korrigieren.');
        last!.winner = command.winner; last!.decidedBy = 'host';
        fx(command.winner ? 'trial-won' : 'trial-tie', command.winner ? { teamId: command.winner } : {});
      } else fail('PHASE', 'Ein Prüfungssieger kann nur während oder direkt nach einer Prüfung festgelegt werden.');
      break;
    }
    case 'trial.replay': {
      if (state.phase !== 'CHALLENGE_RESULT' && state.phase !== 'CHALLENGE_ACTIVE') fail('PHASE', 'Wiederholen ist nur während oder nach einer Prüfung möglich.');
      if (state.phase === 'CHALLENGE_RESULT') {
        const last = activeResults(state).at(-1);
        const tie = tieOpen(state);
        if (tie) {
          // Stechen sind begrenzt: danach bleibt nur die Regieentscheidung – keine Endlosschleife.
          if (stechenInfo(state).left <= 0) fail('TIEBREAK_LIMIT', `Höchstzahl von ${state.project.rules.maxTiebreaks} Stechen erreicht – jetzt entscheidet die Spielleitung.`);
          state.stechen = (state.stechen ?? 0) + 1;
        }
        const extraRound = tie && !state.tiebreak && !!last?.winner;
        if (last && !extraRound) last.voided = true;
      }
      state.attempt++;
      enterChallengeIntro(state, fx);
      break;
    }
    case 'island.decide': {
      if (state.phase !== 'CHALLENGE_RESULT' || state.tiebreak) fail('PHASE', 'Inselsieger nur nach einer Prüfung festlegen.');
      if (!teamIds(state).includes(command.winner)) fail('TEAM', 'Unbekanntes Team.');
      if (islandOutcome(state).decided) fail('DECIDED', 'Die Insel ist bereits entschieden.');
      capture(state, command.winner, fx);
      break;
    }
    case 'timer.add': {
      if (state.timer.status === 'idle') fail('TIMER', 'Es läuft kein Timer.');
      const delta = command.seconds * 1000;
      if (state.timer.status === 'running') state.timer.endsAt = Math.max(ctx.now, (state.timer.endsAt ?? ctx.now) + delta);
      else state.timer.remainingMs = Math.max(0, state.timer.remainingMs + delta);
      state.timer.durationMs = Math.max(0, state.timer.durationMs + delta);
      break;
    }
    case 'timer.toggle': {
      if (state.timer.status === 'running') state.timer = { ...state.timer, status: 'paused', remainingMs: Math.max(0, (state.timer.endsAt ?? ctx.now) - ctx.now), endsAt: undefined };
      else if (state.timer.status === 'paused') state.timer = { ...state.timer, status: 'running', endsAt: ctx.now + state.timer.remainingMs, frozen: undefined };
      else fail('TIMER', 'Es läuft kein Timer.');
      break;
    }
    case 'score.adjust': {
      if (!teamIds(state).includes(command.teamId)) fail('TEAM', 'Unbekanntes Team.');
      state.adjustments = [...state.adjustments, { id: ctx.id.slice(0, 40), teamId: command.teamId, delta: command.delta, reason: command.reason, at: ctx.now }];
      fx('score', { teamId: command.teamId, points: command.delta });
      break;
    }
    case 'joker.request': {
      const request = command.request;
      validateJoker(state, request.teamId, request.jokerId);
      if (state.pendingJokers.some(item => item.id === request.id || (item.teamId === request.teamId && item.jokerId === request.jokerId))) {
        fail('DUPLICATE', 'Diese Joker-Anfrage liegt bereits vor.');
      }
      if (state.project.rules.jokerApproval === 'auto') applyJoker(state, request.teamId, request.jokerId, ctx, fx);
      else state.pendingJokers = [...state.pendingJokers, request];
      break;
    }
    case 'joker.approve': {
      const request = state.pendingJokers.find(item => item.id === command.requestId);
      if (!request) fail('UNKNOWN', 'Die Joker-Anfrage ist nicht mehr offen.');
      state.pendingJokers = state.pendingJokers.filter(item => item.id !== command.requestId);
      validateJoker(state, request!.teamId, request!.jokerId);
      applyJoker(state, request!.teamId, request!.jokerId, ctx, fx);
      break;
    }
    case 'joker.reject': {
      if (!state.pendingJokers.some(item => item.id === command.requestId)) fail('UNKNOWN', 'Die Joker-Anfrage ist nicht mehr offen.');
      state.pendingJokers = state.pendingJokers.filter(item => item.id !== command.requestId);
      break;
    }
    case 'joker.use': {
      validateJoker(state, command.teamId, command.jokerId);
      applyJoker(state, command.teamId, command.jokerId, ctx, fx);
      break;
    }
    case 'lobby.lock': state.lobbyLocked = command.locked; break;
    case 'audio.set': state.audio = { ...state.audio, ...command.audio }; break;
    case 'fx.cue': fx('cue', { cue: command.cue }); break;
    case 'cinema.control': {
      // Gilt nur für die aktuelle Szene; ein Szenenwechsel macht ältere Steuerbefehle wirkungslos.
      state.cinema = { scene: sceneKey(state), action: command.action, nonce: (state.cinema?.nonce ?? 0) + 1, at: ctx.now };
      break;
    }
    case 'scene.overlay': {
      if (command.overlay === 'none') delete state.overlay;
      else { state.overlay = command.overlay; fx('cue', { cue: 'whoosh' }); }
      break;
    }
    case 'show.finish': {
      if (state.phase === 'LOBBY' || state.phase === 'WINNER_REVEAL' || state.phase === 'GAME_OVER') fail('PHASE', 'Die Show kann hier nicht vorzeitig beendet werden.');
      state.challenge = undefined; stopTimer(state, ctx);
      state.tiebreak = false;
      revealWinner(state, fx);
      break;
    }
  }
  // Joker-Anfragen verfallen, sobald ihr Zeitfenster geschlossen ist.
  if (state.pendingJokers.length) state.pendingJokers = state.pendingJokers.filter(request => jokerWindow(state, request.teamId)[request.jokerId]);
  state.lastCommand = { id: ctx.id, type: command.type, at: ctx.now };
  return state;
}

type FxFn = (kind: FxKind, extra?: Omit<Fx, 'id' | 'kind' | 'at'>) => void;
/** Slot-Schlüssel aus der vollständigen Befehls-ID (UUID ohne Bindestriche) – eindeutig je Ausführung, auch nach Undo. */
export const slotKey = (prefix: string, id: string) => `${prefix}${id.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 36)}`;
type KeyFn = (prefix: string) => string;

function setPhase(state: GameState, phase: Phase) { state.phase = phase; }

function advance(state: GameState, ctx: Ctx, fx: FxFn) {
  switch (state.phase) {
    case 'LOBBY': setPhase(state, 'INTRO'); fx('intro'); return;
    case 'INTRO': setPhase(state, 'TEAM_INTRO'); fx('teams'); return;
    case 'TEAM_INTRO': setPhase(state, 'WORLD_MAP'); fx('map'); return;
    case 'WORLD_MAP':
      state.trialIndex = 0; state.attempt = 1; state.stechen = 0;
      setPhase(state, 'ISLAND_INTRO'); fx('island', { islandId: currentIsland(state).id }); return;
    case 'ISLAND_INTRO': enterChallengeIntro(state, fx); return;
    case 'CHALLENGE_INTRO': startChallenge(state, ctx, fx); return;
    case 'CHALLENGE_ACTIVE': fail('PHASE', 'Die Prüfung läuft – nutze die Prüfungssteuerung.'); return;
    case 'CHALLENGE_RESULT': {
      if (state.tiebreak) {
        const last = activeResults(state).at(-1);
        if (!last?.winner) fail('TIE', 'Gleichstand – Entscheidung wiederholen oder Sieger festlegen.');
        state.tiebreak = false;
        state.winner = last!.winner;
        state.challenge = undefined;
        setPhase(state, 'WINNER_REVEAL'); fx('winner', { teamId: last!.winner! });
        return;
      }
      const outcome = islandOutcome(state);
      if (outcome.decided) { capture(state, outcome.winner!, fx); return; }
      if (outcome.moreTrials) { state.trialIndex++; state.attempt = 1; enterChallengeIntro(state, fx); return; }
      fail('NEEDS_DECISION', 'Keine Mehrheit – Prüfung wiederholen (Stechen) oder Inselsieger festlegen.');
      return;
    }
    case 'TERRITORY_CAPTURE': {
      const island = currentIsland(state);
      const owner = state.captures[island.id];
      setPhase(state, 'REWARD');
      fx('reward', { islandId: island.id, teamId: owner, points: island.points * ((state.doubled[island.id] ?? []).includes(owner) ? 2 : 1) });
      return;
    }
    case 'REWARD': {
      if (!isFinalIsland(state)) {
        state.islandIndex++; state.trialIndex = 0; state.attempt = 1;
        if (isFinalIsland(state)) { setPhase(state, 'FINAL_UNLOCK'); fx('final-unlock', { islandId: currentIsland(state).id }); }
        else { setPhase(state, 'WORLD_MAP'); fx('map'); }
        return;
      }
      const top = leaders(state);
      if (top.length > 1 && state.project.rules.overallTie === 'decider') {
        state.tiebreak = true; state.trialIndex = 0; state.attempt = 1; state.stechen = 0; state.challenge = undefined;
        setPhase(state, 'TIEBREAK'); fx('tiebreak');
        return;
      }
      revealWinner(state, fx);
      return;
    }
    case 'FINAL_UNLOCK': setPhase(state, 'ISLAND_INTRO'); fx('island', { islandId: currentIsland(state).id }); return;
    case 'TIEBREAK': enterChallengeIntro(state, fx); return;
    case 'WINNER_REVEAL': setPhase(state, 'GAME_OVER'); return;
    case 'GAME_OVER': fail('PHASE', 'Die Show ist beendet.');
  }
}

function revealWinner(state: GameState, fx: FxFn) {
  const top = leaders(state);
  state.winner = top.length === 1 ? top[0] : null;
  setPhase(state, 'WINNER_REVEAL');
  fx('winner', state.winner ? { teamId: state.winner } : {});
}

function enterChallengeIntro(state: GameState, fx: FxFn) {
  state.challenge = undefined;
  state.timer = { status: 'idle', remainingMs: 0, durationMs: 0 };
  setPhase(state, 'CHALLENGE_INTRO');
  fx('challenge', state.tiebreak ? {} : { islandId: currentIsland(state).id });
}

function startChallenge(state: GameState, ctx: Ctx, fx: FxFn) {
  const trial = currentTrial(state);
  const zero = Object.fromEntries(teamIds(state).map(id => [id, 0]));
  state.challenge = {
    key: slotKey('c', ctx.id), kind: trial.kind, attempt: state.attempt, qIndex: 0, stage: 'ready',
    scores: zero, questionResults: [], lockedTeams: [], oracle: {}, hints: {},
  };
  setPhase(state, 'CHALLENGE_ACTIVE');
  const key: KeyFn = prefix => slotKey(prefix, ctx.id);
  openQuestion(state, ctx, key, fx);
}

function openQuestion(state: GameState, ctx: Ctx, key: KeyFn, fx: FxFn) {
  const challenge = state.challenge!;
  const trial = currentTrial(state);
  const startsAt = ctx.now + state.project.rules.countdownSec * 1000;
  const duration = trial.timeLimitSec * 1000;
  challenge.stage = 'open';
  challenge.startsAt = startsAt;
  delete challenge.closedAt;
  delete challenge.buzzWinner;
  challenge.lockedTeams = [];
  challenge.oracle = {};
  challenge.hints = {};
  if (trial.kind === 'buzzer') { challenge.buzzKey = key('b'); delete challenge.questionKey; }
  else if (trial.kind === 'quiz' || trial.kind === 'estimate' || trial.kind === 'vote') { challenge.questionKey = key('q'); delete challenge.buzzKey; }
  else { delete challenge.questionKey; delete challenge.buzzKey; }
  state.timer = { status: 'running', endsAt: startsAt + duration, remainingMs: duration, durationMs: duration };
  fx('countdown');
}

function stopTimer(state: GameState, ctx: Ctx) {
  const remaining = state.timer.status === 'running' ? Math.max(0, (state.timer.endsAt ?? ctx.now) - ctx.now) : state.timer.remainingMs;
  state.timer = { status: 'idle', remainingMs: remaining, durationMs: state.timer.durationMs };
}

function requireChallenge(state: GameState): Challenge {
  if (state.phase !== 'CHALLENGE_ACTIVE' || !state.challenge) fail('PHASE', 'Es läuft keine Prüfung.');
  return state.challenge!;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Wertet Quiz-, Schätz- und Mehrheitsfragen aus. Nur Antworten bis zum Schließen zählen; je Spieler zählt die erste Antwort. */
function evaluate(state: GameState, trial: Extract<Trial, { kind: 'quiz' | 'estimate' | 'vote' }>, challenge: Challenge,
  answers: AnswerInput[], teamSizes: Partial<Record<TeamId, number>>) {
  const deadline = (challenge.closedAt ?? Infinity) + 500;
  const seen = new Set<string>();
  const valid = answers.filter(answer => {
    if (seen.has(answer.uid) || answer.at > deadline || !teamIds(state).includes(answer.teamId)) return false;
    seen.add(answer.uid);
    return true;
  });
  const perTeam: Challenge['questionResults'][number]['perTeam'] = {};
  let winner: TeamId | null;
  let vote: { tally: number[]; majority: number[] } | undefined;
  if (trial.kind === 'vote') {
    // Die Mehrheit aller gültigen Stimmen ist „richtig“; bei Gleichstand zählen alle gleichauf liegenden Optionen.
    const question = trial.questions[challenge.qIndex];
    const ballots = valid.filter(answer => Number.isInteger(answer.value) && answer.value >= 0 && answer.value < question.options.length);
    const tally = question.options.map((_, index) => ballots.filter(answer => answer.value === index).length);
    const top = Math.max(...tally);
    const majority = top > 0 ? tally.flatMap((count, index) => count === top ? [index] : []) : [];
    const ratio: Partial<Record<TeamId, number>> = {};
    for (const id of teamIds(state)) {
      const own = ballots.filter(answer => answer.teamId === id);
      const correct = own.filter(answer => majority.includes(answer.value)).length;
      const total = Math.max(teamSizes[id] ?? 0, own.length);
      perTeam[id] = { correct, total };
      ratio[id] = total > 0 ? correct / total : 0;
    }
    winner = Object.values(ratio).some(value => (value ?? 0) > 0) ? uniqueLeader(ratio, teamIds(state)) : null;
    vote = { tally, majority };
  } else if (trial.kind === 'quiz') {
    const question = trial.questions[challenge.qIndex];
    const ratio: Partial<Record<TeamId, number>> = {};
    for (const id of teamIds(state)) {
      const own = valid.filter(answer => answer.teamId === id);
      const correct = own.filter(answer => answer.value === question.correct).length;
      const total = Math.max(teamSizes[id] ?? 0, own.length);
      perTeam[id] = { correct, total };
      ratio[id] = total > 0 ? correct / total : 0;
    }
    winner = Object.values(ratio).some(value => (value ?? 0) > 0) ? uniqueLeader(ratio, teamIds(state)) : null;
  } else {
    const question = trial.questions[challenge.qIndex];
    const delta: Partial<Record<TeamId, number>> = {};
    for (const id of teamIds(state)) {
      const own = valid.filter(answer => answer.teamId === id).map(answer => answer.value);
      if (!own.length) { perTeam[id] = { correct: 0, total: teamSizes[id] ?? 0 }; continue; }
      const value = median(own);
      delta[id] = Math.abs(value - question.answer);
      perTeam[id] = { correct: own.length, total: Math.max(teamSizes[id] ?? 0, own.length), value, delta: delta[id] };
    }
    winner = uniqueLeader(delta, teamIds(state), true);
  }
  if (winner) challenge.scores[winner] = (challenge.scores[winner] ?? 0) + 1;
  challenge.questionResults.push({ qIndex: challenge.qIndex, winner, perTeam, ...vote });
}

function recordResult(state: GameState, winner: TeamId | null, decidedBy: TrialResult['decidedBy'], fx: FxFn) {
  const trial = currentTrial(state);
  const key = resultKey(state);
  const result: TrialResult = { trialId: trial.id, attempt: state.attempt, winner, scores: { ...(state.challenge?.scores ?? {}) }, decidedBy };
  state.results[key] = [...(state.results[key] ?? []), result];
  state.timer = { status: 'idle', remainingMs: 0, durationMs: 0 };
  if (state.challenge) state.challenge.stage = 'revealed';
  setPhase(state, 'CHALLENGE_RESULT');
  fx(winner ? 'trial-won' : 'trial-tie', winner ? { teamId: winner } : {});
}

function capture(state: GameState, winner: TeamId, fx: FxFn) {
  const island = currentIsland(state);
  if (state.captures[island.id]) fail('CAPTURED', 'Diese Insel ist bereits erobert.');
  state.stechen = 0;
  state.captures[island.id] = winner;
  state.challenge = undefined;
  state.timer = { status: 'idle', remainingMs: 0, durationMs: 0 };
  setPhase(state, 'TERRITORY_CAPTURE');
  fx('capture', { islandId: island.id, teamId: winner, points: island.points * ((state.doubled[island.id] ?? []).includes(winner) ? 2 : 1) });
}

function validateJoker(state: GameState, teamId: TeamId, jokerId: JokerId) {
  if (!teamIds(state).includes(teamId)) fail('TEAM', 'Unbekanntes Team.');
  if (!state.project.jokers.some(joker => joker.id === jokerId)) fail('JOKER', 'Dieser Joker ist in der Show nicht vorgesehen.');
  if (jokersLeft(state, teamId)[jokerId] <= 0) fail('USED', 'Dieser Joker wurde bereits eingesetzt.');
  if (!jokerWindow(state, teamId)[jokerId]) fail('WINDOW', 'Dieser Joker kann gerade nicht eingesetzt werden.');
}

function applyJoker(state: GameState, teamId: TeamId, jokerId: JokerId, ctx: Ctx, fx: FxFn) {
  const used = state.jokersUsed[teamId] ?? {};
  state.jokersUsed[teamId] = { ...used, [jokerId]: (used[jokerId] ?? 0) + 1 };
  const trial = state.phase === 'LOBBY' ? undefined : currentTrial(state);
  switch (jokerId) {
    case 'time': {
      const bonus = state.project.rules.timeBonusSec * 1000;
      if (state.timer.status === 'running') state.timer.endsAt = (state.timer.endsAt ?? ctx.now) + bonus;
      else state.timer.remainingMs += bonus;
      state.timer.durationMs += bonus;
      break;
    }
    case 'oracle': {
      const challenge = state.challenge!;
      if (trial?.kind === 'quiz') {
        const question = trial.questions[challenge.qIndex];
        const wrong = question.options.map((_, index) => index).filter(index => index !== question.correct);
        // Deterministische Auswahl aus der Befehls-ID: gleiche Eingaben → gleiche entfernte Optionen.
        const seed = [...ctx.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
        const removeCount = question.options.length >= 4 ? 2 : 1;
        const removed: number[] = [];
        for (let i = 0; i < removeCount; i++) removed.push(wrong.splice((seed + i * 7) % wrong.length, 1)[0]);
        challenge.oracle[teamId] = removed.sort((a, b) => a - b);
      } else if (trial?.kind === 'estimate') {
        const question = trial.questions[challenge.qIndex];
        const span = Math.max(Math.abs(question.answer) * 0.25, 1);
        const round = (value: number) => Math.abs(value) >= 100 ? Math.round(value / 10) * 10 : Math.round(value);
        challenge.hints[teamId] = `Zwischen ${round(question.answer - span).toLocaleString('de-DE')} und ${round(question.answer + span).toLocaleString('de-DE')}${question.unit ? ' ' + question.unit : ''}.`;
      } else {
        challenge.hints[teamId] = 'Die Spielleitung flüstert euch einen Hinweis zu.';
      }
      break;
    }
    case 'second': {
      const last = activeResults(state).at(-1);
      if (last) last.voided = true;
      state.attempt++;
      enterChallengeIntro(state, fx);
      break;
    }
    case 'double': {
      const island = currentIsland(state);
      state.doubled[island.id] = [...(state.doubled[island.id] ?? []), teamId];
      break;
    }
  }
  fx('joker', { teamId, jokerId });
}

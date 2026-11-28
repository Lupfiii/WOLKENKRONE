// Öffentliche Projektion des Spielzustands für TV und Spieler. Enthält keine Lösungen vor der Auflösung.
// Die Security Rules lesen ausschließlich Felder dieser Projektion (public/…), um Eingaben zu validieren.
import type {
  AudioMood, AudioSettings, BuzzClaim, Chest, CinemaControl, Crest, CustomGame, CustomRuntime, CrestShape, Fx, GameState, JokerDef, JokerId, Phase, Realm, Scenery, Stage, TeamId, TrialKind,
} from '../contracts/index.js';
import {
  activeResults, currentIsland, currentTrial, isFinalIsland, islandWins, jokersLeft, jokerWindow, moodFor, ranking, sceneKey, scores, teamIds, winsNeeded,
} from './engine.js';
import { plannedRounds } from './custom.js';

export interface PublicTeam {
  id: TeamId; name: string; color: string; crest: Crest; secondary?: string; shape?: CrestShape; motto?: string; score: number;
  captured: string[];
  jokers: Record<JokerId, { left: number; open: boolean }>;
}
export interface PublicIsland {
  id: string; name: string; realm: Realm; chest: Chest; points: number; lore?: string; hue?: number; accent?: string;
  position?: { x: number; y: number };
  trialCount: number; unlocked: boolean; current: boolean; isFinal: boolean; owner?: TeamId; doubled?: TeamId[];
}
export interface PublicTrial {
  id: string; kind: TrialKind; title: string; intro: string; goal?: string; timeLimitSec: number;
  index: number; count: number; attempt: number; isTiebreak: boolean; target?: number; questionCount: number;
  wins: Partial<Record<TeamId, number>>; winsNeeded: number; results: ('a' | 'b' | 'c' | 'd' | 'tie')[];
  game?: PublicGame;
}
/** Öffentliche Sicht auf ein eigenes Spiel – ohne Regienotizen und ohne Lösung der Stechfrage. */
export type PublicGame = Omit<CustomGame, 'hostNotes' | 'tiebreak'> & { tiebreak: { mode: CustomGame['tiebreak']['mode']; max: number; final: CustomGame['tiebreak']['final']; question?: string } };
export interface PublicCustom {
  round: number; planned: number | null; roundWins: Partial<Record<TeamId, number>>; view: CustomRuntime['view'];
  notice?: string; noticeAt?: number; turn?: TeamId; eliminated: TeamId[]; voting: boolean; extra: boolean; elapsedMs?: number;
  /** Offene manuelle Joker (für TV-Hinweis). */
  manualOpen: { teamId: TeamId; jokerId: JokerId }[];
}
export interface PublicChallenge {
  key: string; kind: TrialKind; stage: Stage;
  /** Eingaben erlaubt (Antwort-Slot bzw. Buzzer offen). Von den Regeln geprüft. */
  open: boolean;
  qkey?: string; bkey?: string; startsAt?: number;
  /** Antwort-Schlüssel der aktuellen Frage für die Anzeige (bleibt nach dem Schließen erhalten, nicht regelrelevant). */
  akey?: string;
  locked?: Partial<Record<TeamId, true>>;
  question?: { index: number; count: number; prompt: string; options?: string[]; unit?: string; min?: number; max?: number };
  buzzWinner?: BuzzClaim;
  reveal?: { correct?: number; answer?: string; numeric?: number; unit?: string; explanation?: string; tally?: number[]; majority?: number[]; winner: TeamId | null;
    perTeam: Partial<Record<TeamId, { correct: number; total: number; value?: number; delta?: number }>> };
  scores: Partial<Record<TeamId, number>>;
  oracle: Partial<Record<TeamId, number[]>>;
  hints: Partial<Record<TeamId, string>>;
  history: (TeamId | 'tie')[];
  custom?: PublicCustom;
}
export interface PublicState {
  schemaVersion: 2; rev: number; roomCode: string; title: string; tagline?: string;
  phase: Phase; paused: boolean;
  teamOrder: TeamId[]; teams: Partial<Record<TeamId, PublicTeam>>;
  islands: PublicIsland[]; islandIndex: number;
  trial?: PublicTrial; challenge?: PublicChallenge;
  timer: { status: 'idle' | 'running' | 'paused'; endsAt?: number; remainingMs: number; durationMs: number };
  jokerDefs: JokerDef[];
  pendingJokers: { id: string; teamId: TeamId; jokerId: JokerId; name: string }[];
  fx: Fx[];
  winner?: TeamId | null;
  ranking: TeamId[];
  audio: AudioSettings; mood: AudioMood;
  lobbyLocked: boolean; lateJoin: boolean;
  scenery: Scenery;
  lastResult?: { winner: TeamId | null; trialTitle: string;
    /** Eigenes Spiel: interner Endstand für die Ergebnisenthüllung (zählt nicht zur Gesamtwertung). */
    custom?: { scores: Partial<Record<TeamId, number>>; roundWins: Partial<Record<TeamId, number>>; unit: string; showScores: boolean; particles: CustomGame['av']['particles'] } };
  overlay?: 'standings' | 'map' | 'logo';
  /** Schlüssel der aktuellen Szene und Regiesteuerung der Kinosequenz. */
  scene: string;
  cinema?: CinemaControl;
  /** Laufendes Stechen (Runde von maximal max); nur gesetzt, wenn mindestens ein Stechen gespielt wurde. */
  stechen?: { round: number; max: number };
}

const showTrialDetails = (phase: Phase) => ['ISLAND_INTRO', 'CHALLENGE_INTRO', 'CHALLENGE_ACTIVE', 'CHALLENGE_RESULT', 'TIEBREAK'].includes(phase);

/** Öffentliche Spieldefinition: Regienotizen und Lösung der Stechfrage bleiben beim Host. */
function publicGame(game: CustomGame): PublicGame {
  const { hostNotes: _notes, tiebreak, ...rest } = game;
  return { ...rest, tiebreak: { mode: tiebreak.mode, max: tiebreak.max, final: tiebreak.final, ...(tiebreak.question ? { question: tiebreak.question.prompt } : {}) } };
}

export function toPublic(state: GameState): PublicState {
  const { project } = state;
  const totals = scores(state);
  const order = teamIds(state);
  const teams: PublicState['teams'] = {};
  for (const team of project.teams) {
    const left = jokersLeft(state, team.id);
    const open = jokerWindow(state, team.id);
    teams[team.id] = {
      id: team.id, name: team.name, color: team.color, crest: team.crest, score: totals[team.id],
      ...(team.secondary ? { secondary: team.secondary } : {}), ...(team.shape ? { shape: team.shape } : {}), ...(team.motto ? { motto: team.motto } : {}),
      captured: project.islands.filter(island => state.captures[island.id] === team.id).map(island => island.id),
      jokers: Object.fromEntries((['time', 'oracle', 'second', 'double'] as JokerId[]).map(id => [id, { left: left[id], open: open[id] && left[id] > 0 }])) as PublicTeam['jokers'],
    };
  }
  const started = state.phase !== 'LOBBY' && state.phase !== 'INTRO' && state.phase !== 'TEAM_INTRO';
  const islands: PublicIsland[] = project.islands.map((island, index) => ({
    id: island.id, name: island.name, realm: island.realm, chest: island.chest, points: island.points,
    ...(island.lore ? { lore: island.lore } : {}), ...(island.hue !== undefined ? { hue: island.hue } : {}),
    ...(island.accent ? { accent: island.accent } : {}), ...(island.position ? { position: island.position } : {}),
    trialCount: island.trials.length, unlocked: started && index <= state.islandIndex, current: index === state.islandIndex,
    isFinal: index === project.islands.length - 1,
    ...(state.captures[island.id] ? { owner: state.captures[island.id] } : {}),
    ...(state.doubled[island.id]?.length ? { doubled: state.doubled[island.id] } : {}),
  }));

  let trial: PublicTrial | undefined;
  if (showTrialDetails(state.phase)) {
    const current = currentTrial(state);
    const island = currentIsland(state);
    const count = state.tiebreak ? 1 : island.trials.length;
    trial = {
      id: current.id, kind: current.kind, title: current.title, intro: current.intro, timeLimitSec: current.timeLimitSec,
      ...(current.kind === 'challenge' ? { goal: current.goal } : {}), ...(current.kind === 'buzzer' ? { target: current.target } : {}),
      ...(current.kind === 'custom' ? { game: publicGame(current.game) } : {}),
      questionCount: current.kind === 'challenge' || current.kind === 'custom' ? 1 : current.questions.length,
      index: state.tiebreak ? 0 : state.trialIndex, count, attempt: state.attempt, isTiebreak: state.tiebreak,
      wins: state.tiebreak ? {} : islandWins(state), winsNeeded: winsNeeded(count),
      results: activeResults(state).map(result => result.winner ?? 'tie'),
    };
  }

  let challenge: PublicChallenge | undefined;
  if (state.phase === 'CHALLENGE_ACTIVE' && state.challenge) {
    const c = state.challenge;
    const current = currentTrial(state);
    const open = c.stage === 'open';
    challenge = {
      key: c.key, kind: c.kind, stage: c.stage, open,
      ...(c.startsAt !== undefined ? { startsAt: c.startsAt } : {}),
      ...(open && c.questionKey ? { qkey: c.questionKey } : {}),
      ...(c.questionKey ? { akey: c.questionKey } : {}),
      ...(open && c.buzzKey ? { bkey: c.buzzKey } : {}),
      ...(c.lockedTeams.length ? { locked: Object.fromEntries(c.lockedTeams.map(id => [id, true])) } : {}),
      ...(c.buzzWinner ? { buzzWinner: c.buzzWinner } : {}),
      scores: c.scores, oracle: c.oracle, hints: c.hints,
      history: c.questionResults.map(result => result.winner ?? 'tie'),
    };
    if (current.kind === 'custom' && c.custom) {
      const r = c.custom;
      challenge.custom = {
        round: r.round, planned: plannedRounds(current.game), roundWins: r.roundWins, view: r.view, eliminated: r.eliminated, voting: !!r.voting, extra: !!r.extra,
        ...(r.notice ? { notice: r.notice, noticeAt: r.noticeAt } : {}), ...(r.turn ? { turn: r.turn } : {}), ...(r.elapsedMs !== undefined ? { elapsedMs: r.elapsedMs } : {}),
        manualOpen: r.manual.filter(item => item.status === 'open').map(({ teamId, jokerId }) => ({ teamId, jokerId })),
      };
      if (r.voting) challenge.question = { index: r.round - 1, count: 1, prompt: 'Welches Team war am besten? (Nicht das eigene)', options: order.map(id => project.teams.find(team => team.id === id)!.name) };
    } else if (current.kind !== 'challenge' && current.kind !== 'custom') {
      const question = current.questions[c.qIndex];
      challenge.question = {
        index: c.qIndex, count: current.questions.length, prompt: question.prompt,
        ...(current.kind === 'quiz' || current.kind === 'vote' ? { options: current.questions[c.qIndex].options } : {}),
        ...(current.kind === 'estimate' ? (() => {
          const estimate = current.questions[c.qIndex];
          return { ...(estimate.unit ? { unit: estimate.unit } : {}), ...(estimate.min !== undefined ? { min: estimate.min } : {}), ...(estimate.max !== undefined ? { max: estimate.max } : {}) };
        })() : {}),
      };
      if (c.stage === 'revealed') {
        const result = c.questionResults.find(item => item.qIndex === c.qIndex);
        const reveal: NonNullable<PublicChallenge['reveal']> = { winner: result?.winner ?? null, perTeam: result?.perTeam ?? {} };
        if (current.kind === 'quiz') {
          const question = current.questions[c.qIndex];
          reveal.correct = question.correct;
          if (question.explanation) reveal.explanation = question.explanation;
        } else if (current.kind === 'estimate') {
          const question = current.questions[c.qIndex];
          reveal.numeric = question.answer;
          if (question.unit) reveal.unit = question.unit;
        } else if (current.kind === 'vote') {
          reveal.tally = result?.tally ?? current.questions[c.qIndex].options.map(() => 0);
          reveal.majority = result?.majority ?? [];
        } else reveal.answer = current.questions[c.qIndex].answer;
        challenge.reveal = reveal;
      }
    }
  }

  const last = state.phase === 'CHALLENGE_RESULT' ? activeResults(state).at(-1) : undefined;
  const winnerVisible = state.phase === 'WINNER_REVEAL' || state.phase === 'GAME_OVER';
  return {
    schemaVersion: 2, rev: state.rev, roomCode: state.roomCode, title: project.name, ...(project.tagline ? { tagline: project.tagline } : {}),
    phase: state.phase, paused: state.paused, teamOrder: order, teams, islands, islandIndex: state.islandIndex,
    ...(trial ? { trial } : {}), ...(challenge ? { challenge } : {}),
    timer: { status: state.timer.status, ...(state.timer.endsAt !== undefined ? { endsAt: state.timer.endsAt } : {}), remainingMs: state.timer.remainingMs, durationMs: state.timer.durationMs },
    jokerDefs: project.jokers,
    pendingJokers: state.pendingJokers.map(({ id, teamId, jokerId, name }) => ({ id, teamId, jokerId, name })),
    fx: state.fx,
    ...(winnerVisible ? { winner: state.winner ?? null } : {}),
    ranking: ranking(state),
    audio: state.audio, mood: moodFor(state),
    lobbyLocked: state.lobbyLocked, lateJoin: project.rules.lateJoin,
    scenery: project.scenery,
    ...(last ? { lastResult: { winner: last.winner, trialTitle: currentTrial(state).title, ...(() => {
      const trial = currentTrial(state);
      if (trial.kind !== 'custom') return {};
      return { custom: { scores: last.scores, roundWins: state.challenge?.custom?.roundWins ?? {}, unit: trial.game.scoring.unit,
        showScores: trial.game.scoring.mode !== 'none' || trial.game.winner.rule === 'vote', particles: trial.game.av.particles } };
    })() } } : {}),
    ...(state.overlay ? { overlay: state.overlay } : {}),
    scene: sceneKey(state), ...(state.cinema && state.cinema.scene === sceneKey(state) ? { cinema: state.cinema } : {}),
    ...((state.stechen ?? 0) > 0 ? { stechen: { round: state.stechen, max: state.project.rules.maxTiebreaks } } : {}),
  };
}

/** Kurzbeschreibung eines Befehls für das Aktionsprotokoll. */
export function describe(state: GameState, type: string): string {
  const island = currentIsland(state);
  switch (type) {
    case 'advance': return `Weiter → ${state.phase}${['ISLAND_INTRO', 'TERRITORY_CAPTURE', 'REWARD'].includes(state.phase) ? ' · ' + island.name : ''}`;
    default: return type;
  }
}

export { isFinalIsland };

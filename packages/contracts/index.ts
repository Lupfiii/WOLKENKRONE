// Gemeinsame, validierte Verträge für Engine, Firebase-Schicht, Regeln und Oberflächen (Schema 2).
// Keine Inselnamen, Punktwerte oder Teamfarben fest codiert: alles stammt aus dem Projekt (Vorlage).
import { z } from 'zod';
import { ICON_CREST_IDS } from '../ui/crests/catalog.js';
import { customGameSchema, customRuntimeSchema, tvViewSchema } from './game.js';
export * from './game.js';

export const SCHEMA_VERSION = 2 as const;

// ── Grundtypen ────────────────────────────────────────────────────────────────
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
export const roomCodeSchema = z.string().regex(ROOM_CODE_PATTERN, 'Raumcode: 6 Zeichen (A–Z ohne I/O, 2–9).');

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/, 'Nur Kleinbuchstaben, Ziffern und Bindestriche.');
const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Farbe als #rrggbb.');
const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();

export const teamIdSchema = z.enum(['a', 'b', 'c', 'd']);
export type TeamId = z.infer<typeof teamIdSchema>;
export const TEAM_IDS = teamIdSchema.options;

export const realmSchema = z.enum(['forest', 'desert', 'sakura', 'asgard', 'xibalba', 'olympus', 'citadel']);
export type Realm = z.infer<typeof realmSchema>;
export const chestSchema = z.enum(['classic', 'royal', 'pirate', 'crystal', 'ancient', 'void', 'jungle', 'ice', 'lava', 'magic']);
export type Chest = z.infer<typeof chestSchema>;
/** Wappensymbole: Teilmenge der lizenzierten Cinder-UI-Icons (Name = Icon-Name). Erweiterungen nur anhängen. */
export const CRESTS = ['sun', 'moon', 'star', 'crown', 'flame', 'leaf', 'bolt', 'shield',
  'amulet', 'anvil', 'armor', 'arrow', 'axe', 'bag', 'bomb', 'book', 'boots', 'bow', 'chest', 'coin', 'compass', 'dagger', 'droplet',
  'eye', 'flag', 'gem', 'hammer', 'heart', 'helmet', 'hourglass', 'key', 'lantern', 'lock', 'map', 'paw', 'pickaxe', 'potion', 'quill',
  'ring', 'scroll', 'skull', 'snowflake', 'staff', 'sword', 'target', 'torch', 'trophy'] as const;
/** Atlas-Symbole plus Wappenbibliothek aus game-icons.net (IDs „gi-…“, reine Daten aus packages/ui/crests/catalog.ts). */
export const ALL_CRESTS = [...CRESTS, ...ICON_CREST_IDS] as const;
export const crestSchema = z.enum(ALL_CRESTS);
export const crestShapeSchema = z.enum(['diamond', 'shield', 'circle', 'hex']);
export type CrestShape = z.infer<typeof crestShapeSchema>;
export type Crest = z.infer<typeof crestSchema>;
export const qualitySchema = z.enum(['cinema', 'low', 'static']);
export type Quality = z.infer<typeof qualitySchema>;

// ── Projekt / Show-Vorlage ───────────────────────────────────────────────────
export const teamSchema = z.object({
  id: teamIdSchema, name: text(32), color, crest: crestSchema,
  /** Optional: Zweitfarbe (Verlauf im Wappen), Schildform, Motto für die Teamvorstellung. */
  secondary: color.optional(), shape: crestShapeSchema.optional(), motto: z.string().trim().max(60).optional(),
});
export type Team = z.infer<typeof teamSchema>;

export const quizQuestionSchema = z.object({
  id: slug, prompt: text(240), options: z.array(text(90)).min(2).max(4),
  correct: z.number().int().min(0).max(3), explanation: optionalText(240),
}).refine(question => question.correct < question.options.length, { message: 'Richtige Antwort liegt außerhalb der Optionen.', path: ['correct'] });
export const buzzerQuestionSchema = z.object({ id: slug, prompt: text(240), answer: text(160) });
export const estimateQuestionSchema = z.object({
  id: slug, prompt: text(240), answer: z.number().finite(), unit: optionalText(16),
  min: z.number().finite().optional(), max: z.number().finite().optional(),
});

/** Mehrheitsfrage: keine feste Lösung – die Mehrheit aller abgegebenen Stimmen gilt als richtig. */
export const voteQuestionSchema = z.object({ id: slug, prompt: text(240), options: z.array(text(90)).min(2).max(4) });

const trialBase = {
  id: slug, title: text(48), intro: z.string().trim().max(420),
  timeLimitSec: z.number().int().min(5).max(900),
};
export const trialSchema = z.discriminatedUnion('kind', [
  z.object({ ...trialBase, kind: z.literal('quiz'), questions: z.array(quizQuestionSchema).min(1).max(10) }),
  z.object({ ...trialBase, kind: z.literal('buzzer'), questions: z.array(buzzerQuestionSchema).min(1).max(15), target: z.number().int().min(1).max(10) }),
  z.object({ ...trialBase, kind: z.literal('estimate'), questions: z.array(estimateQuestionSchema).min(1).max(5) }),
  z.object({ ...trialBase, kind: z.literal('challenge'), goal: text(240) }),
  z.object({ ...trialBase, kind: z.literal('vote'), questions: z.array(voteQuestionSchema).min(1).max(10) }),
  /** Eigenes Spiel: Kopie der Bibliotheksdefinition (spätere Änderungen an der Vorlage berühren laufende Shows nicht). */
  z.object({ ...trialBase, kind: z.literal('custom'), game: customGameSchema, gameRef: z.string().max(48).optional() }),
]);
export type Trial = z.infer<typeof trialSchema>;
export type TrialKind = Trial['kind'];
export const TRIAL_KINDS: readonly TrialKind[] = ['quiz', 'buzzer', 'estimate', 'challenge', 'vote', 'custom'];

export const islandSchema = z.object({
  id: slug, name: text(40), realm: realmSchema, chest: chestSchema,
  points: z.number().int().min(1).max(1000), lore: optionalText(280),
  trials: z.array(trialSchema).min(1).max(9),
  hue: z.number().int().min(-180).max(180).optional(),
  accent: color.optional(),
  position: z.object({ x: z.number().min(8).max(92), y: z.number().min(18).max(75) }).optional(),
});
export type Island = z.infer<typeof islandSchema>;

export const jokerIdSchema = z.enum(['time', 'oracle', 'second', 'double']);
export type JokerId = z.infer<typeof jokerIdSchema>;
export const JOKER_IDS = jokerIdSchema.options;
export const jokerDefSchema = z.object({ id: jokerIdSchema, name: text(32), description: text(220), count: z.number().int().min(0).max(3) });
export type JokerDef = z.infer<typeof jokerDefSchema>;

export const rulesSchema = z.object({
  /** Insel endet, sobald ein Team die Mehrheit der Prüfungen sicher hat. */
  earlyCapture: z.boolean(),
  /** Gesamtgleichstand: Entscheidungsprüfung oder geteilte Krone. */
  overallTie: z.enum(['decider', 'draw']),
  /** Beitritt nach der Lobby erlauben (z. B. Nachzügler). */
  lateJoin: z.boolean(),
  /** Joker-Anfragen müssen von der Spielleitung bestätigt werden. */
  jokerApproval: z.enum(['host', 'auto']),
  /** Doppelkrone auch auf der Finalinsel erlauben. */
  doubleOnFinal: z.boolean(),
  timeBonusSec: z.number().int().min(5).max(120),
  countdownSec: z.number().int().min(0).max(10),
  /** Höchstzahl an Stechen je Insel bzw. Gesamtentscheidung; danach entscheidet die Spielleitung (0 = sofort). */
  maxTiebreaks: z.number().int().min(0).max(9).default(3),
});
export type Rules = z.infer<typeof rulesSchema>;
export const defaultRules: Rules = {
  earlyCapture: true, overallTie: 'decider', lateJoin: true, jokerApproval: 'host', doubleOnFinal: false, timeBonusSec: 30, countdownSec: 3, maxTiebreaks: 3,
};

export const scenerySchema = z.object({
  quality: qualitySchema, accent: color,
  cameraMs: z.number().int().min(200).max(5000), zoom: z.number().min(1.2).max(4),
  revealMs: z.number().int().min(200).max(5000), flagMs: z.number().int().min(200).max(5000),
  atmosphere: z.number().min(0).max(1), motionSeconds: z.number().int().min(4).max(60),
});
export type Scenery = z.infer<typeof scenerySchema>;
export const defaultScenery: Scenery = {
  quality: 'cinema', accent: '#e0bb76', cameraMs: 1800, zoom: 2.55, revealMs: 1600, flagMs: 1800, atmosphere: 0.75, motionSeconds: 12,
};

export const projectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: slug, name: text(48), tagline: optionalText(90),
  teams: z.array(teamSchema).min(2).max(4),
  islands: z.array(islandSchema).min(2).max(12),
  decider: trialSchema.optional(),
  jokers: z.array(jokerDefSchema).max(4).default([]),
  rules: rulesSchema,
  scenery: scenerySchema,
}).superRefine((project, ctx) => {
  const teamIds = project.teams.map(team => team.id);
  if (teamIds.some((id, index) => id !== TEAM_IDS[index])) {
    ctx.addIssue({ code: 'custom', path: ['teams'], message: 'Team-IDs müssen in der Reihenfolge a, b, c, d vergeben sein.' });
  }
  if (new Set(project.teams.map(team => team.name.toLocaleLowerCase('de'))).size !== project.teams.length) {
    ctx.addIssue({ code: 'custom', path: ['teams'], message: 'Teamnamen müssen eindeutig sein.' });
  }
  if (new Set(project.islands.map(island => island.id)).size !== project.islands.length) {
    ctx.addIssue({ code: 'custom', path: ['islands'], message: 'Insel-IDs müssen eindeutig sein.' });
  }
  project.islands.forEach((island, index) => {
    if (index > 0 && island.points <= project.islands[index - 1].points) {
      ctx.addIssue({ code: 'custom', path: ['islands', index, 'points'], message: 'Inselpunkte müssen entlang der Reise ansteigen.' });
    }
    if (new Set(island.trials.map(trial => trial.id)).size !== island.trials.length) {
      ctx.addIssue({ code: 'custom', path: ['islands', index, 'trials'], message: 'Prüfungs-IDs müssen je Insel eindeutig sein.' });
    }
  });
  if (new Set(project.jokers.map(joker => joker.id)).size !== project.jokers.length) {
    ctx.addIssue({ code: 'custom', path: ['jokers'], message: 'Jeder Jokertyp darf nur einmal definiert sein.' });
  }
});
export type Project = z.infer<typeof projectSchema>;

// ── Spielphasen ──────────────────────────────────────────────────────────────
export const phaseSchema = z.enum([
  'LOBBY', 'INTRO', 'TEAM_INTRO', 'WORLD_MAP', 'ISLAND_INTRO', 'CHALLENGE_INTRO', 'CHALLENGE_ACTIVE', 'CHALLENGE_RESULT',
  'TERRITORY_CAPTURE', 'REWARD', 'FINAL_UNLOCK', 'TIEBREAK', 'WINNER_REVEAL', 'GAME_OVER',
]);
export type Phase = z.infer<typeof phaseSchema>;

export const stageSchema = z.enum(['ready', 'open', 'buzzed', 'closed', 'revealed']);
export type Stage = z.infer<typeof stageSchema>;

// ── Laufzeitzustand (nur Host) ───────────────────────────────────────────────
const teamRecord = <T extends z.ZodTypeAny>(value: T) => z.object({ a: value.optional(), b: value.optional(), c: value.optional(), d: value.optional() });

export const timerSchema = z.object({
  status: z.enum(['idle', 'running', 'paused']),
  endsAt: z.number().optional(), remainingMs: z.number().int().nonnegative(), durationMs: z.number().int().nonnegative(),
  /** Durch die Show-Pause angehalten (wird beim Fortsetzen automatisch wieder gestartet). */
  frozen: z.boolean().optional(),
});
export type Timer = z.infer<typeof timerSchema>;

export const trialResultSchema = z.object({
  trialId: slug, attempt: z.number().int().min(1), winner: teamIdSchema.nullable().default(null),
  scores: teamRecord(z.number()).default({}), decidedBy: z.enum(['engine', 'host']), voided: z.boolean().optional(),
});
export type TrialResult = z.infer<typeof trialResultSchema>;

export const questionResultSchema = z.object({
  qIndex: z.number().int().nonnegative(),
  winner: teamIdSchema.nullable().default(null),
  perTeam: teamRecord(z.object({ correct: z.number(), total: z.number(), value: z.number().optional(), delta: z.number().optional() })).default({}),
  /** Nur Mehrheitsfrage: Stimmen je Option und die Mehrheitsoption(en). */
  tally: z.array(z.number().int().nonnegative()).max(4).optional(),
  majority: z.array(z.number().int().min(0).max(3)).max(4).optional(),
});
export type QuestionResult = z.infer<typeof questionResultSchema>;

export const buzzClaimSchema = z.object({ uid: z.string().min(1).max(128), teamId: teamIdSchema, name: z.string().max(24), at: z.number() });
export type BuzzClaim = z.infer<typeof buzzClaimSchema>;

export const challengeSchema = z.object({
  key: z.string().regex(/^[a-z0-9-]{4,40}$/),
  kind: z.enum(['quiz', 'buzzer', 'estimate', 'challenge', 'vote', 'custom']),
  attempt: z.number().int().min(1),
  qIndex: z.number().int().nonnegative(),
  stage: stageSchema,
  questionKey: z.string().regex(/^[a-z0-9-]{4,40}$/).optional(),
  buzzKey: z.string().regex(/^[a-z0-9-]{4,40}$/).optional(),
  startsAt: z.number().optional(),
  closedAt: z.number().optional(),
  scores: teamRecord(z.number()).default({}),
  questionResults: z.array(questionResultSchema).default([]),
  lockedTeams: z.array(teamIdSchema).default([]),
  buzzWinner: buzzClaimSchema.optional(),
  oracle: teamRecord(z.array(z.number().int().min(0).max(3))).default({}),
  hints: teamRecord(z.string().max(120)).default({}),
  /** Nur eigenes Spiel: Runde, Rundensiege, TV-Ansicht, Hinweise, manuelle Joker. */
  custom: customRuntimeSchema.optional(),
});
export type Challenge = z.infer<typeof challengeSchema>;

export const jokerRequestSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{6,40}$/), teamId: teamIdSchema, jokerId: jokerIdSchema,
  uid: z.string().min(1).max(128), name: z.string().max(24),
});
export type JokerRequest = z.infer<typeof jokerRequestSchema>;

export const fxKindSchema = z.enum([
  'intro', 'teams', 'map', 'island', 'challenge', 'countdown', 'buzz', 'correct', 'wrong', 'reveal', 'trial-won', 'trial-tie',
  'capture', 'reward', 'final-unlock', 'joker', 'tiebreak', 'winner', 'score', 'cue',
]);
export type FxKind = z.infer<typeof fxKindSchema>;
export const fxSchema = z.object({
  id: z.string().min(4).max(40), kind: fxKindSchema, at: z.number(),
  teamId: teamIdSchema.optional(), islandId: slug.optional(), jokerId: jokerIdSchema.optional(),
  points: z.number().optional(), cue: z.string().max(32).optional(),
});
export type Fx = z.infer<typeof fxSchema>;

export const audioMoodSchema = z.enum(['silence', 'lobby', 'journey', 'tension', 'battle', 'triumph', 'finale', 'credits', 'intro']);
export type AudioMood = z.infer<typeof audioMoodSchema>;
export const audioSchema = z.object({
  master: z.number().min(0).max(1), music: z.number().min(0).max(1), sfx: z.number().min(0).max(1),
  muted: z.boolean(), mood: audioMoodSchema.optional(),
});
export type AudioSettings = z.infer<typeof audioSchema>;
export const defaultAudio: AudioSettings = { master: 0.85, music: 0.6, sfx: 0.9, muted: false };

export const adjustmentSchema = z.object({ id: z.string().min(4).max(40), teamId: teamIdSchema, delta: z.number().int(), reason: text(80), at: z.number() });
export type Adjustment = z.infer<typeof adjustmentSchema>;

export const cinemaActionSchema = z.enum(['skip', 'replay', 'hold', 'play']);
export type CinemaAction = z.infer<typeof cinemaActionSchema>;
export const cinemaControlSchema = z.object({ scene: z.string().min(1).max(80), action: cinemaActionSchema, nonce: z.number().int().nonnegative(), at: z.number() });
export type CinemaControl = z.infer<typeof cinemaControlSchema>;

export const gameStateSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  roomCode: roomCodeSchema,
  rev: z.number().int().nonnegative(),
  createdAt: z.number(),
  project: projectSchema,
  phase: phaseSchema,
  paused: z.boolean(),
  pausedAt: z.number().optional(),
  islandIndex: z.number().int().nonnegative(),
  trialIndex: z.number().int().nonnegative(),
  attempt: z.number().int().min(1),
  results: z.record(z.array(trialResultSchema)).default({}),
  captures: z.record(teamIdSchema).default({}),
  doubled: z.record(z.array(teamIdSchema)).default({}),
  adjustments: z.array(adjustmentSchema).default([]),
  jokersUsed: teamRecord(z.object({ time: z.number().int().optional(), oracle: z.number().int().optional(), second: z.number().int().optional(), double: z.number().int().optional() })).default({}),
  pendingJokers: z.array(jokerRequestSchema).default([]),
  tiebreak: z.boolean(),
  /** Bereits gespielte Stechen der aktuellen Insel bzw. Gesamtentscheidung (begrenzt durch rules.maxTiebreaks). */
  stechen: z.number().int().nonnegative().default(0),
  challenge: challengeSchema.optional(),
  timer: timerSchema,
  winner: teamIdSchema.nullable().optional(),
  fx: z.array(fxSchema).default([]),
  audio: audioSchema,
  lobbyLocked: z.boolean(),
  lastCommand: z.object({ id: z.string(), type: z.string(), at: z.number() }).optional(),
  /** Von der Regie eingeblendete Zusatzszene über dem laufenden Bild (endet beim nächsten Phasenwechsel). */
  overlay: z.enum(['standings', 'map', 'logo']).optional(),
  /** Regiesteuerung der laufenden Kinosequenz (gilt nur für die Szene `scene`). */
  cinema: cinemaControlSchema.optional(),
  /** Revision, mit der die aktuelle Show begonnen hat (Undo geht nie davor zurück). */
  epoch: z.number().int().optional(),
  /** Gesetzt nach „Rückgängig“: Revision des wiederhergestellten Stands (für mehrfaches Undo). */
  restoredFrom: z.number().int().optional(),
});
export type GameState = z.infer<typeof gameStateSchema>;
/** Firebase entfernt leere Arrays/Objekte und null-Werte; das Schema stellt sie beim Lesen wieder her. */
export type GameStateInput = z.input<typeof gameStateSchema>;

// ── Befehle der Spielleitung / des Hosts ─────────────────────────────────────
export const answerInputSchema = z.object({ uid: z.string().min(1).max(128), teamId: teamIdSchema, value: z.number().finite(), at: z.number() });
export type AnswerInput = z.infer<typeof answerInputSchema>;

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('advance') }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({ type: z.literal('question.open') }),
  z.object({ type: z.literal('question.close') }),
  z.object({ type: z.literal('question.reveal'), answers: z.array(answerInputSchema).max(400), teamSizes: teamRecord(z.number().int().nonnegative()) }),
  z.object({ type: z.literal('question.next') }),
  z.object({ type: z.literal('buzzer.claim'), claim: buzzClaimSchema }),
  z.object({ type: z.literal('buzzer.judge'), correct: z.boolean() }),
  z.object({ type: z.literal('trial.finish') }),
  z.object({ type: z.literal('trial.decide'), winner: teamIdSchema.nullable() }),
  z.object({ type: z.literal('trial.replay') }),
  z.object({ type: z.literal('island.decide'), winner: teamIdSchema }),
  z.object({ type: z.literal('timer.add'), seconds: z.number().int().min(-600).max(600) }),
  z.object({ type: z.literal('timer.toggle') }),
  z.object({ type: z.literal('score.adjust'), teamId: teamIdSchema, delta: z.number().int().min(-1000).max(1000).refine(value => value !== 0), reason: text(80) }),
  z.object({ type: z.literal('joker.request'), request: jokerRequestSchema }),
  z.object({ type: z.literal('joker.approve'), requestId: z.string().min(6).max(40) }),
  z.object({ type: z.literal('joker.reject'), requestId: z.string().min(6).max(40) }),
  z.object({ type: z.literal('joker.use'), teamId: teamIdSchema, jokerId: jokerIdSchema }),
  z.object({ type: z.literal('lobby.lock'), locked: z.boolean() }),
  z.object({ type: z.literal('audio.set'), audio: audioSchema.partial() }),
  z.object({ type: z.literal('fx.cue'), cue: z.enum(['fanfare', 'drumroll', 'applause', 'gong', 'whoosh', 'sparkle']) }),
  z.object({ type: z.literal('show.finish') }),
  z.object({ type: z.literal('scene.overlay'), overlay: z.enum(['none', 'standings', 'map', 'logo']) }),
  z.object({ type: z.literal('cinema.control'), action: cinemaActionSchema }),
  // ── Eigenes Spiel ──
  z.object({ type: z.literal('custom.score'), teamId: teamIdSchema, delta: z.number().int().min(-100000).max(100000).refine(value => value !== 0) }),
  z.object({ type: z.literal('custom.set'), teamId: teamIdSchema, value: z.number().int().min(-1000000).max(1000000) }),
  z.object({ type: z.literal('custom.round'), winner: teamIdSchema.nullable() }),
  z.object({ type: z.literal('custom.view'), view: tvViewSchema }),
  z.object({ type: z.literal('custom.notify'), text: z.string().trim().max(140) }),
  z.object({ type: z.literal('custom.eliminate'), teamId: teamIdSchema }),
  z.object({ type: z.literal('custom.joker'), id: z.string().min(4).max(40), done: z.boolean() }),
  z.object({ type: z.literal('custom.vote') }),
]);
export type Command = z.infer<typeof commandSchema>;
export type CommandType = Command['type'];

// ── Spieler, Präsenz, Eingaben (direkt von Clients geschrieben, per Regeln validiert) ─
export const playerNameSchema = z.string().trim().min(1).max(24);
export const playerSchema = z.object({
  name: playerNameSchema, teamId: teamIdSchema, ready: z.boolean(), joinedAt: z.number(), kicked: z.boolean().optional(),
});
export type Player = z.infer<typeof playerSchema>;

export const presenceSchema = z.object({ online: z.boolean(), role: z.enum(['tv', 'player', 'host']), lastSeen: z.number() });
export type Presence = z.infer<typeof presenceSchema>;

export const answerSlotSchema = z.object({ v: z.number().finite(), t: teamIdSchema, at: z.number() });
export type AnswerSlot = z.infer<typeof answerSlotSchema>;

export const logEntrySchema = z.object({ rev: z.number().int(), type: z.string(), actor: z.enum(['host', 'system']), summary: z.string().max(160), at: z.number() });
export type LogEntry = z.infer<typeof logEntrySchema>;

export const roomMetaSchema = z.object({ hostUid: z.string().min(1).max(128), createdAt: z.number(), schemaVersion: z.literal(SCHEMA_VERSION), title: text(48) });
export type RoomMeta = z.infer<typeof roomMetaSchema>;

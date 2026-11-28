// Eigenes Spiel („Custom Game“), Schema-Version 1: wiederverwendbare, rein datengetriebene Spieldefinition.
// WOLKENKRONE übernimmt Regie, Zeit, Wertung, Stechen, Joker, Inszenierung – die eigentliche Spielmechanik darf
// außerhalb stattfinden (Konsole, Brettspiel, Bewegung …). Keine Ausführung von Code aus Definitionen.
// Trennung der Ebenen: interner Spielstand (challenge.scores) → Rundenergebnis → Gewinnerentscheidung (Prüfungssieg)
// → Inselbelohnung (Eroberung, genau einmal) → globaler Punktestand (Inselpunkte + Korrekturen).
import { z } from 'zod';

export const GAME_VERSION = 1 as const;
export const GAME_FORMAT = 'wolkenkrone-game';

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional();
const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Farbe als #rrggbb.');
const teamIdSchema = z.enum(['a', 'b', 'c', 'd']);

export const GAME_CATEGORIES = {
  konsole: 'Konsole & Videospiel', party: 'Partyspiel', brett: 'Brett- & Kartenspiel', geschick: 'Geschicklichkeit', reaktion: 'Reaktion',
  sport: 'Bewegung & Sport', denk: 'Denkspiel', kreativ: 'Kreativ', quiz: 'Moderiertes Quiz', team: 'Teamaufgabe', frei: 'Frei',
} as const;
export const gameCategorySchema = z.enum(Object.keys(GAME_CATEGORIES) as [keyof typeof GAME_CATEGORIES, ...(keyof typeof GAME_CATEGORIES)[]]);
export type GameCategory = z.infer<typeof gameCategorySchema>;

/** Ablaufmodelle. */
export const FLOW_LABEL = {
  single: 'Eine Runde', rounds: 'Feste Rundenzahl', bestOf: 'Best of …', alternating: 'Abwechselnde Teamzüge', simultaneous: 'Gleichzeitig spielen',
  elimination: 'Ausscheidung', target: 'Bis zur Zielpunktzahl', event: 'Bis zu einem Ereignis', manual: 'Vollständig manuell',
} as const;
export const flowModelSchema = z.enum(Object.keys(FLOW_LABEL) as [keyof typeof FLOW_LABEL, ...(keyof typeof FLOW_LABEL)[]]);
export type FlowModel = z.infer<typeof flowModelSchema>;

export const TIMER_LABEL = {
  none: 'Kein Timer', countdown: 'Countdown je Runde', shared: 'Gemeinsamer Countdown (ganzes Spiel)', stopwatch: 'Stoppuhr', perTeam: 'Countdown je Teamzug',
} as const;
export const timerModeSchema = z.enum(Object.keys(TIMER_LABEL) as [keyof typeof TIMER_LABEL, ...(keyof typeof TIMER_LABEL)[]]);
export type TimerMode = z.infer<typeof timerModeSchema>;

export const SCORING_LABEL = {
  manual: 'Punkte frei durch die Regie', perRound: 'Punkte je gewonnener Runde', perAnswer: 'Punkte je richtiger Antwort', none: 'Keine Punkte – nur Gewinnerentscheidung',
} as const;
export const scoringModeSchema = z.enum(Object.keys(SCORING_LABEL) as [keyof typeof SCORING_LABEL, ...(keyof typeof SCORING_LABEL)[]]);

/** Gewinnerregeln. „Wert“ = interner Spielstand je Team (Punkte, Sekunden, Fehler, Platz …). */
export const WINNER_LABEL = {
  highest: 'Höchster Wert', lowest: 'Niedrigster Wert', fastest: 'Schnellste Zeit', slowest: 'Längste Zeit', mostRounds: 'Meiste gewonnene Runden',
  fewestErrors: 'Wenigste Fehler', placement: 'Beste Platzierung', target: 'Zielwert erreicht', manual: 'Entscheidung der Spielleitung', vote: 'Abstimmung per Smartphone',
} as const;
export const winnerRuleSchema = z.enum(Object.keys(WINNER_LABEL) as [keyof typeof WINNER_LABEL, ...(keyof typeof WINNER_LABEL)[]]);
export type WinnerRule = z.infer<typeof winnerRuleSchema>;

export const TIEBREAK_LABEL = {
  none: 'Kein Stechen (Gleichstand bleibt)', replayRound: 'Zusatzrunde spielen', replayGame: 'Ganzes Spiel wiederholen', question: 'Schätz-/Quizfrage (moderiert)',
  manual: 'Sofort Regieentscheidung', secondary: 'Zweitkriterium',
} as const;
export const tiebreakModeSchema = z.enum(Object.keys(TIEBREAK_LABEL) as [keyof typeof TIEBREAK_LABEL, ...(keyof typeof TIEBREAK_LABEL)[]]);
export const FINAL_RULE_LABEL = { host: 'Spielleitung entscheidet', mostRounds: 'Meiste Rundensiege, sonst Spielleitung', lots: 'Losentscheid' } as const;
export const finalRuleSchema = z.enum(Object.keys(FINAL_RULE_LABEL) as [keyof typeof FINAL_RULE_LABEL, ...(keyof typeof FINAL_RULE_LABEL)[]]);

export const jokerModeSchema = z.enum(['auto', 'manual', 'off']);
export type JokerMode = z.infer<typeof jokerModeSchema>;
export const PHONE_FEATURES = { rules: 'Regeln', score: 'Spielstand', timer: 'Timer', status: 'Teamstatus', jokers: 'Joker', vote: 'Abstimmen', hints: 'Hinweise der Regie' } as const;
export const phoneFeatureSchema = z.enum(Object.keys(PHONE_FEATURES) as [keyof typeof PHONE_FEATURES, ...(keyof typeof PHONE_FEATURES)[]]);
export const TV_VIEW_LABEL = { intro: 'Spielvorstellung', rules: 'Regeln', scoreboard: 'Live-Punktetafel', ambient: 'Ambiente', external: 'Externer Bildschirm' } as const;
export const tvViewSchema = z.enum(Object.keys(TV_VIEW_LABEL) as [keyof typeof TV_VIEW_LABEL, ...(keyof typeof TV_VIEW_LABEL)[]]);
export type TvView = z.infer<typeof tvViewSchema>;
export const GAME_ICONS = ['gamepad', 'joystick', 'dice-fire', 'trophy-cup', 'stopwatch', 'brain', 'party-popper', 'microphone', 'soccer-ball', 'light-bulb', 'crossed-swords', 'magic-swirl', 'rocket-flight', 'compass'] as const;

export const customGameSchema = z.object({
  /** Bibliotheks-ID der Definition. */
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,47}$/, '3–48 Zeichen a–z, 0–9, Bindestrich.'),
  version: z.literal(GAME_VERSION),
  name: text(48), subtitle: opt(80), description: text(400),
  rules: z.string().trim().max(1500).default(''),
  quickHelp: z.string().trim().max(200).default(''),
  /** Nur für die Regie – erscheint nie auf TV oder Smartphones. */
  hostNotes: z.string().trim().max(600).default(''),
  category: gameCategorySchema,
  icon: z.enum(GAME_ICONS).default('gamepad'),
  color, accent: color.optional(),
  /** Hintergrundbild aus den Reich-Motiven (Asset-Registry); ohne Angabe: Thema der Insel. */
  backdrop: z.enum(['island', 'forest', 'desert', 'sakura', 'asgard', 'xibalba', 'olympus', 'citadel']).default('island'),
  durationMin: z.number().int().min(1).max(240), difficulty: z.number().int().min(1).max(5),
  materials: z.array(text(60)).max(12).default([]),
  teams: z.object({ min: z.number().int().min(2).max(4), max: z.number().int().min(2).max(4) }).refine(value => value.min <= value.max, 'min ≤ max'),
  players: opt(60),
  flow: z.object({
    model: flowModelSchema,
    /** Rundenzahl (Runden, Best of, Teamzüge); bei Best of ungerade empfohlen. */
    rounds: z.number().int().min(1).max(99).default(1),
    /** Zielwert bei „Bis zur Zielpunktzahl“ bzw. Gewinnerregel „Zielwert“. */
    target: z.number().int().min(1).max(100000).optional(),
    /** Beschreibung des Ereignisses bei „Bis zu einem Ereignis“. */
    event: opt(80),
    /** Spiel automatisch auswerten, sobald das Ende erreicht ist (sonst bestätigt die Regie). */
    autoFinish: z.boolean().default(false),
  }),
  timer: z.object({
    mode: timerModeSchema,
    seconds: z.number().int().min(5).max(5400).default(120),
    prepSec: z.number().int().min(0).max(120).default(3),
    warnAtSec: z.array(z.number().int().min(1).max(600)).max(4).default([30, 10]),
    /** Bei Zeitablauf Runde automatisch beenden (sonst nur Hinweis an die Regie). */
    autoEnd: z.boolean().default(false),
  }),
  scoring: z.object({
    mode: scoringModeSchema,
    /** Schnellknöpfe der Punktetabelle. */
    quick: z.array(z.number().int().min(-1000).max(1000).refine(value => value !== 0)).min(1).max(6).default([1, 5]),
    perRound: z.number().int().min(0).max(1000).default(1),
    /** Bezeichnung des internen Werts, z. B. „Punkte“, „Sekunden“, „Fehler“, „Platz“. */
    unit: z.string().trim().min(1).max(16).default('Punkte'),
    criteria: z.array(text(60)).max(6).default([]),
  }),
  winner: z.object({ rule: winnerRuleSchema, secondary: winnerRuleSchema.optional() }),
  tiebreak: z.object({
    mode: tiebreakModeSchema,
    max: z.number().int().min(0).max(5).default(2),
    final: finalRuleSchema.default('host'),
    /** Moderierte Stechfrage (Regie sieht die Lösung, TV nur die Frage). */
    question: z.object({ prompt: text(200), answer: text(120) }).optional(),
  }),
  jokers: z.object({
    time: jokerModeSchema.default('auto'), oracle: jokerModeSchema.default('manual'), second: jokerModeSchema.default('auto'), double: jokerModeSchema.default('auto'),
    /** Handlungsanweisung für manuelle Joker (erscheint in der Regie-Meldung). */
    instructions: z.object({ time: opt(160), oracle: opt(160), second: opt(160), double: opt(160) }).default({}),
  }),
  phone: z.object({ features: z.array(phoneFeatureSchema).max(7).default(['rules', 'score', 'timer', 'status', 'jokers', 'hints']) }),
  tv: z.object({ view: tvViewSchema.default('scoreboard'), introSec: z.number().int().min(0).max(60).default(8) }),
  av: z.object({
    mood: z.enum(['battle', 'tension', 'journey', 'triumph', 'lobby', 'silence']).default('battle'),
    intro: z.enum(['standard', 'epic', 'calm']).default('standard'),
    particles: z.enum(['gold', 'confetti', 'embers']).default('confetti'),
    countdownTicks: z.boolean().default(true),
  }).default({}),
}).superRefine((game, ctx) => {
  if (game.flow.model === 'target' && !game.flow.target) ctx.addIssue({ code: 'custom', path: ['flow', 'target'], message: 'Zielpunktzahl angeben.' });
  if (game.winner.rule === 'target' && !game.flow.target) ctx.addIssue({ code: 'custom', path: ['flow', 'target'], message: 'Für „Zielwert erreicht“ einen Zielwert angeben.' });
  if (game.tiebreak.mode === 'question' && !game.tiebreak.question) ctx.addIssue({ code: 'custom', path: ['tiebreak', 'question'], message: 'Stechfrage mit Lösung angeben.' });
  if (game.tiebreak.mode === 'secondary' && !game.winner.secondary) ctx.addIssue({ code: 'custom', path: ['winner', 'secondary'], message: 'Zweitkriterium wählen.' });
  if (game.winner.rule === 'vote' && !game.phone.features.includes('vote')) ctx.addIssue({ code: 'custom', path: ['phone', 'features'], message: 'Für „Abstimmung“ die Smartphone-Funktion „Abstimmen“ aktivieren.' });
  if (game.winner.rule === 'mostRounds' && game.flow.model === 'single') ctx.addIssue({ code: 'custom', path: ['winner', 'rule'], message: '„Meiste Rundensiege“ braucht mehrere Runden.' });
});
export type CustomGame = z.infer<typeof customGameSchema>;
export type CustomGameInput = z.input<typeof customGameSchema>;

/** Austauschdatei (Export/Import). */
export const gameFileSchema = z.object({ format: z.literal(GAME_FORMAT), version: z.literal(GAME_VERSION), exportedAt: z.string().optional(), games: z.array(customGameSchema).min(1).max(200) });

// ── Laufzeit (nur Host, innerhalb challenge) ─────────────────────────────────
const teamRecord = <T extends z.ZodTypeAny>(value: T) => z.object({ a: value.optional(), b: value.optional(), c: value.optional(), d: value.optional() });
export const manualJokerSchema = z.object({
  id: z.string().min(4).max(40), teamId: teamIdSchema, jokerId: z.enum(['time', 'oracle', 'second', 'double']),
  status: z.enum(['open', 'done', 'rejected']), at: z.number(),
});
export const customRuntimeSchema = z.object({
  round: z.number().int().min(1),
  roundWins: teamRecord(z.number().int().nonnegative()).default({}),
  view: tvViewSchema,
  notice: z.string().max(140).optional(),
  noticeAt: z.number().optional(),
  turn: teamIdSchema.optional(),
  eliminated: z.array(teamIdSchema).default([]),
  /** Abstimmung per Smartphone läuft (Antwortslot = Teamindex). */
  voting: z.boolean().optional(),
  /** Aktuelle Runde ist eine Stechen-Runde (Zusatzrunde/Stechfrage). */
  extra: z.boolean().optional(),
  /** Gestoppte Zeit (Stoppuhr) der letzten Runde in ms. */
  elapsedMs: z.number().int().nonnegative().optional(),
  manual: z.array(manualJokerSchema).default([]),
});
export type CustomRuntime = z.infer<typeof customRuntimeSchema>;

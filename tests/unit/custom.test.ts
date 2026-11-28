import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customGameSchema, gameStateSchema, projectSchema, type Command, type CustomGame, type GameState, type Project } from '../../packages/contracts/index.js';
import { EngineError, apply, createGame, jokerWindow, jokersLeft, nextAction, scores, toPublic } from '../../packages/core/index.js';
import { testShow } from '../../packages/content/wolkenkrone.js';
import { gameTemplates, gameTemplate } from '../../packages/content/games/templates.js';
import { customTrial } from '../../packages/content/generator.js';

let clock = 20_000_000, seq = 0;
const ctx = () => ({ now: (clock += 1000), id: `00000000-0000-4000-b000-${String(++seq).padStart(12, '0')}` });
const run = (state: GameState, command: Command) => { const next = apply(state, command, ctx()); next.rev = state.rev + 1; return next; };
const throwsCode = (fn: () => unknown, code: string) => assert.throws(fn, (error: unknown) => error instanceof EngineError && error.code === code, code);
const roundTrip = (state: GameState) => gameStateSchema.parse(JSON.parse(JSON.stringify(state)));

/** Show mit eigenem Spiel als einziger Prüfung der ersten Insel. */
function showWith(game: CustomGame, patch: (game: CustomGame) => void = () => undefined): Project {
  const copy = structuredClone(game); patch(copy);
  const project = structuredClone(testShow);
  project.islands[0].trials = [customTrial(copy)];
  return projectSchema.parse(project);
}
function toGame(project: Project, jokers = true): GameState {
  if (!jokers) project = { ...project, jokers: [] };
  let state = createGame(project, 'WKRZNE', clock);
  for (let i = 0; i < 5; i++) state = run(state, { type: 'advance' }); // Lobby → Intro → Teams → Karte → Insel → Prüfungsvorstellung
  assert.equal(state.phase, 'CHALLENGE_INTRO');
  state = run(state, { type: 'advance' });
  assert.equal(state.phase, 'CHALLENGE_ACTIVE');
  assert.equal(state.challenge?.stage, 'ready');
  return state;
}

test('Vorlagenbibliothek: 12 gültige, markenneutrale Vorlagen; Schema prüft Abhängigkeiten', () => {
  assert.ok(gameTemplates.length >= 12);
  assert.equal(new Set(gameTemplates.map(game => game.id)).size, gameTemplates.length);
  for (const game of gameTemplates) assert.ok(customGameSchema.safeParse(game).success, game.id);
  for (const word of ['Mario', 'Nintendo', 'Activity']) assert.ok(!JSON.stringify(gameTemplates).includes(word), `kein Markenname: ${word}`);
  const bad = structuredClone(gameTemplate('punkteduell')!) as Record<string, unknown> & CustomGame;
  bad.flow = { ...bad.flow, model: 'target', target: undefined };
  assert.ok(!customGameSchema.safeParse(bad).success, 'Zielmodell ohne Zielwert');
  const vote = structuredClone(gameTemplate('kreativ')!);
  vote.phone.features = ['rules'];
  assert.ok(!customGameSchema.safeParse(vote).success, 'Abstimmung ohne Smartphone-Funktion');
});

test('Eigenes Spiel: Best of 5 mit Automatik → Prüfungssieg → Eroberung → Inselpunkte genau einmal', () => {
  let state = toGame(showWith(gameTemplate('best-of-turnier')!));
  assert.match(nextAction(state)!.label, /Runde 1\/5 starten/);
  for (let round = 0; round < 3; round++) {
    state = run(state, { type: round === 0 ? 'question.open' : 'question.next' });
    assert.equal(state.challenge!.stage, 'open');
    state = run(state, { type: 'custom.round', winner: 'a' });
    if (round < 2) { assert.equal(state.phase, 'CHALLENGE_ACTIVE'); assert.equal(state.challenge!.custom!.roundWins.a, round + 1); }
  }
  assert.equal(state.phase, 'CHALLENGE_RESULT', 'nach drei Rundensiegen automatisch ausgewertet');
  assert.deepEqual(scores(state), { a: 0, b: 0 }, 'Interne Runden sind keine globalen Punkte');
  state = run(state, { type: 'advance' });
  assert.equal(state.phase, 'TERRITORY_CAPTURE');
  assert.equal(scores(state).a, state.project.islands[0].points);
  throwsCode(() => run(state, { type: 'island.decide', winner: 'b' }), 'PHASE');
  state = run(state, { type: 'advance' });
  assert.equal(state.phase, 'REWARD');
  assert.equal(scores(state).a, state.project.islands[0].points, 'Belohnung genau einmal');
  roundTrip(state);
});

test('Eigenes Spiel: vollständig manuelle Gewinnerentscheidung', () => {
  let state = toGame(showWith(gameTemplate('freies-spiel')!));
  state = run(state, { type: 'question.open' });
  assert.equal(state.timer.status, 'idle', 'Kein Timer');
  throwsCode(() => run(state, { type: 'custom.score', teamId: 'a', delta: 1 }), 'SCORING');
  throwsCode(() => run(state, { type: 'trial.finish' }), 'MANUAL');
  state = run(state, { type: 'trial.decide', winner: 'b' });
  assert.equal(state.phase, 'CHALLENGE_RESULT');
  state = run(state, { type: 'advance' });
  assert.equal(state.captures[state.project.islands[0].id], 'b');
});

test('Eigenes Spiel: interne Punkte, Korrektur, Zielpunktzahl, Trennung vom globalen Punktestand', () => {
  let state = toGame(showWith(gameTemplate('moderiertes-quiz')!));
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'custom.score', teamId: 'a', delta: 3 });
  state = run(state, { type: 'custom.score', teamId: 'b', delta: 4 });
  state = run(state, { type: 'custom.set', teamId: 'b', value: 2 }); // Fehlerkorrektur
  assert.deepEqual({ a: state.challenge!.scores.a, b: state.challenge!.scores.b }, { a: 3, b: 2 });
  assert.deepEqual(scores(state), { a: 0, b: 0 });
  state = run(state, { type: 'custom.score', teamId: 'a', delta: 2 }); // Ziel 5 erreicht → Runde endet, Automatik wertet aus
  assert.equal(state.phase, 'CHALLENGE_RESULT');
  assert.equal(state.results[state.project.islands[0].id]?.at(-1)?.winner, 'a');
});

test('Eigenes Spiel: Gleichstand → Zusatzrunden bis zur Obergrenze → finale Regel (nie endlos)', () => {
  // Höchster Wert, Zusatzrunde, max. 2 Stechen, danach Losentscheid.
  let state = toGame(showWith(gameTemplate('punkteduell')!, game => { game.tiebreak = { mode: 'replayRound', max: 2, final: 'lots' }; }));
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'custom.score', teamId: 'a', delta: 5 });
  state = run(state, { type: 'custom.score', teamId: 'b', delta: 5 });
  state = run(state, { type: 'custom.round', winner: null });
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.challenge!.custom!.extra, true); assert.equal(state.stechen, 1); assert.equal(state.challenge!.stage, 'ready');
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'custom.round', winner: null }); // Stechen ohne Sieger
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.stechen, 2);
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'custom.round', winner: null });
  state = run(state, { type: 'trial.finish' }); // Obergrenze erreicht → Los
  assert.equal(state.phase, 'CHALLENGE_RESULT');
  const winner = state.results[state.project.islands[0].id]!.at(-1)!.winner;
  assert.ok(winner === 'a' || winner === 'b', 'Losentscheid liefert eindeutigen Sieger');
  // Finale Regel „Spielleitung“: Ergebnis ohne Sieger, keine weitere Wiederholung angeboten.
  let host = toGame(showWith(gameTemplate('punkteduell')!, game => { game.tiebreak = { mode: 'replayRound', max: 0, final: 'host' }; }));
  host = run(host, { type: 'question.open' });
  host = run(host, { type: 'trial.finish' });
  assert.equal(host.phase, 'CHALLENGE_RESULT');
  assert.equal(nextAction(host), null, 'Regie muss entscheiden');
  throwsCode(() => run(host, { type: 'trial.replay' }), 'TIEBREAK_LIMIT');
  host = run(host, { type: 'island.decide', winner: 'b' });
  assert.equal(host.phase, 'TERRITORY_CAPTURE');
});

test('Eigenes Spiel: Stechen-Modus „ganzes Spiel wiederholen“ ist begrenzt', () => {
  let state = toGame(showWith(gameTemplate('punkteduell')!, game => { game.tiebreak = { mode: 'replayGame', max: 1, final: 'host' }; }));
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.phase, 'CHALLENGE_RESULT');
  assert.match(nextAction(state)!.label, /Stechen 1\/1/);
  state = run(state, { type: 'trial.replay' });
  state = run(state, { type: 'advance' });
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'trial.finish' });
  throwsCode(() => run(state, { type: 'trial.replay' }), 'TIEBREAK_LIMIT');
});

test('Eigenes Spiel: manuelle und gesperrte Joker', () => {
  let state = toGame(showWith(gameTemplate('punkteduell')!));
  state = run(state, { type: 'question.open' });
  assert.equal(jokerWindow(state, 'a').time, false, 'Zeitjoker ist für dieses Spiel deaktiviert');
  throwsCode(() => run(state, { type: 'joker.use', teamId: 'a', jokerId: 'time' }), 'WINDOW');
  assert.equal(jokerWindow(state, 'a').oracle, true);
  state = run(state, { type: 'joker.use', teamId: 'a', jokerId: 'oracle' });
  const entry = state.challenge!.custom!.manual[0];
  assert.equal(entry.status, 'open');
  assert.equal(jokersLeft(state, 'a').oracle, 0);
  assert.equal(toPublic(state).challenge?.custom?.manualOpen.length, 1);
  state = run(state, { type: 'custom.joker', id: entry.id, done: false });
  assert.equal(jokersLeft(state, 'a').oracle, 1, 'nicht umgesetzt → zurückerstattet');
  throwsCode(() => run(state, { type: 'custom.joker', id: entry.id, done: true }), 'UNKNOWN');
  // Automatischer Zeitjoker bei Spielen mit Countdown
  let timed = toGame(showWith(gameTemplate('geschick')!));
  timed = run(timed, { type: 'question.open' });
  const before = timed.timer.endsAt!;
  timed = run(timed, { type: 'joker.use', teamId: 'b', jokerId: 'time' });
  assert.ok(timed.timer.endsAt! > before);
});

test('Eigenes Spiel: Abstimmung per Smartphone (keine Stimmen für das eigene Team)', () => {
  let state = toGame(showWith(gameTemplate('kreativ')!));
  state = run(state, { type: 'question.open' });
  state = run(state, { type: 'question.close' });
  state = run(state, { type: 'custom.vote' });
  assert.ok(toPublic(state).challenge?.qkey, 'Antwortslot offen');
  assert.deepEqual(toPublic(state).challenge?.question?.options, ['Morgenwacht', 'Sonnenbund']);
  const at = state.challenge!.startsAt! + 1000;
  clock = at + 1000; // Auszählung nach Eingang der Stimmen
  state = run(state, { type: 'question.reveal', teamSizes: {}, answers: [
    { uid: 'a1', teamId: 'a', value: 1, at }, { uid: 'a2', teamId: 'a', value: 1, at }, { uid: 'b1', teamId: 'b', value: 1, at }, { uid: 'b2', teamId: 'b', value: 0, at },
  ] });
  assert.deepEqual({ a: state.challenge!.scores.a, b: state.challenge!.scores.b }, { a: 1, b: 2 }, 'eigene Stimme von b1 zählt nicht');
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.results[state.project.islands[0].id]!.at(-1)!.winner, 'b');
});

test('Eigenes Spiel: Regienotizen und Stechfrage-Lösung bleiben privat; Ansicht, Hinweis, Ausscheiden', () => {
  let state = toGame(showWith(gameTemplate('moderiertes-quiz')!));
  const json = JSON.stringify(toPublic(state));
  assert.ok(!json.includes('Fragen vorher notieren'), 'Regienotizen nicht öffentlich');
  assert.ok(!json.includes('1989'), 'Lösung der Stechfrage nicht öffentlich');
  state = run(state, { type: 'custom.view', view: 'external' });
  state = run(state, { type: 'custom.notify', text: 'Gleich geht es weiter!' });
  assert.equal(toPublic(state).challenge?.custom?.view, 'external');
  assert.equal(toPublic(state).challenge?.custom?.notice, 'Gleich geht es weiter!');
  // Reconnect/Neuladen: Zustand überlebt die Speicherung (Firebase-Rundreise).
  const restored = roundTrip(state);
  assert.deepEqual(toPublic(restored).challenge?.custom, toPublic(state).challenge?.custom);
  // Ausscheiden: letztes verbleibendes Team gewinnt die Runde.
  let elim = toGame(showWith(gameTemplate('punkteduell')!, game => { game.flow = { model: 'elimination', rounds: 1, autoFinish: true }; }));
  elim = run(elim, { type: 'question.open' });
  elim = run(elim, { type: 'custom.eliminate', teamId: 'a' });
  assert.equal(elim.phase, 'CHALLENGE_RESULT');
  assert.equal(elim.results[elim.project.islands[0].id]!.at(-1)!.winner, 'b');
});

test('Eigenes Spiel: Stoppuhr, gemeinsamer Countdown, Spiel auf mehreren Inseln', () => {
  let watch = toGame(showWith(gameTemplate('zeitrennen')!));
  watch = run(watch, { type: 'question.open' });
  assert.equal(watch.timer.status, 'running');
  assert.ok(watch.timer.durationMs >= 90 * 60 * 1000, 'Stoppuhr zählt hoch (große Dauer)');
  assert.equal(watch.challenge!.custom!.turn, 'a', 'abwechselnde Züge: Team a beginnt');
  watch = run(watch, { type: 'custom.round', winner: null });
  watch = run(watch, { type: 'question.next' });
  assert.equal(watch.challenge!.custom!.turn, 'b');
  // Dasselbe Spiel auf zwei Inseln mit unterschiedlichen Belohnungen
  const project = structuredClone(testShow);
  project.islands[0].trials = [customTrial(gameTemplate('freies-spiel')!, 'spiel-a')];
  project.islands[1].trials = [customTrial(gameTemplate('freies-spiel')!, 'spiel-b')];
  project.islands[1].points = 500;
  project.islands[2].points = 1000;
  assert.ok(projectSchema.safeParse(project).success);
  // Vorlage nachträglich ändern beeinflusst die Show nicht (Kopie).
  const template = gameTemplate('freies-spiel')!;
  const before = JSON.stringify(project.islands[0].trials[0]);
  template.name = 'Geändert';
  assert.equal(JSON.stringify(project.islands[0].trials[0]), before);
  template.name = 'Komplett freies Spiel';
});

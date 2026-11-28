import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameStateSchema, projectSchema, type AnswerInput, type Command, type GameState, type Project, type TeamId } from '../../packages/contracts/index.js';
import {
  EngineError, apply, createGame, currentTrial, islandOutcome, jokerWindow, jokersLeft, nextAction, scores, toPublic,
} from '../../packages/core/index.js';
import { kurzshow, templates, testShow, wolkenkrone } from '../../packages/content/wolkenkrone.js';

let clock = 1_000_000;
let seq = 0;
const ctx = () => ({ now: (clock += 1000), id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}` });
const run = (state: GameState, command: Command) => apply(state, command, ctx());
const advance = (state: GameState) => run(state, { type: 'advance' });
const throwsCode = (fn: () => unknown, code: string) => assert.throws(fn, (error: unknown) => error instanceof EngineError && error.code === code);

/** Simuliert Firebase: null, leere Arrays und leere Objekte verschwinden beim Speichern. */
function rtdb(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const items = value.map(rtdb);
    return items.length ? items : undefined;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, rtdb(item)] as const).filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

function answers(state: GameState, perTeam: Partial<Record<TeamId, number[]>>): AnswerInput[] {
  const list: AnswerInput[] = [];
  for (const [teamId, values] of Object.entries(perTeam) as [TeamId, number[]][]) {
    values.forEach((value, index) => list.push({ uid: `${teamId}-${index}`, teamId, value, at: state.challenge!.startsAt! + 500 }));
  }
  return list;
}

/** Spielt die aktuelle Prüfung so, dass `winner` gewinnt (alle Prüfungsarten). */
function winTrial(state: GameState, winner: TeamId): GameState {
  const loser: TeamId = winner === 'a' ? 'b' : 'a';
  assert.equal(state.phase, 'CHALLENGE_INTRO');
  state = advance(state);
  const trial = currentTrial(state);
  if (trial.kind === 'challenge' || trial.kind === 'custom') return run(state, { type: 'trial.decide', winner });
  for (;;) {
    if (trial.kind === 'buzzer') {
      state = run(state, { type: 'buzzer.claim', claim: { uid: `${winner}-0`, teamId: winner, name: 'Test', at: clock } });
      state = run(state, { type: 'buzzer.judge', correct: true });
    } else {
      const question = trial.questions[state.challenge!.qIndex];
      clock = Math.max(clock, state.challenge!.startsAt! + 2000); // Antworten kommen erst nach dem Countdown
      state = run(state, { type: 'question.close' });
      let ballots: Partial<Record<TeamId, number[]>>;
      if (trial.kind === 'vote') ballots = { [winner]: [0, 0], [loser]: [0, 1] }; // Mehrheit Option 0: 100 % gegen 50 %
      else {
        const good = trial.kind === 'quiz' ? (question as { correct: number }).correct : (question as { answer: number }).answer;
        const bad = trial.kind === 'quiz' ? (good + 1) % (question as { options: string[] }).options.length : good + 1000;
        ballots = { [winner]: [good, good], [loser]: [bad, bad] };
      }
      state = run(state, { type: 'question.reveal', answers: answers(state, ballots), teamSizes: { a: 2, b: 2 } });
    }
    const next = nextAction(state)!;
    if (next.type === 'trial.finish') return run(state, { type: 'trial.finish' });
    assert.equal(next.type, 'question.next');
    state = run(state, { type: 'question.next' });
  }
}

function playIsland(state: GameState, winner: TeamId): GameState {
  if (state.phase === 'WORLD_MAP' || state.phase === 'FINAL_UNLOCK') state = advance(state);
  assert.equal(state.phase, 'ISLAND_INTRO');
  state = advance(state);
  while (state.phase !== 'TERRITORY_CAPTURE') {
    state = winTrial(state, winner);
    assert.equal(state.phase, 'CHALLENGE_RESULT');
    state = advance(state);
  }
  return advance(advance(state)); // → REWARD → WORLD_MAP / FINAL_UNLOCK / Wertung
}

test('Alle mitgelieferten Vorlagen sind gültig und steigen in den Inselpunkten', () => {
  for (const template of templates) {
    const parsed = projectSchema.safeParse(template);
    assert.equal(parsed.success, true, parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3)));
  }
  assert.equal(wolkenkrone.islands.length, 7);
  assert.equal(wolkenkrone.islands.at(-1)!.trials.length, 5, 'Finale ist Best of Five');
  assert(wolkenkrone.islands.slice(0, -1).every(island => island.trials.length === 3), 'Reguläre Inseln: Best of Three');
  const broken = { ...wolkenkrone, islands: [wolkenkrone.islands[1], wolkenkrone.islands[0], ...wolkenkrone.islands.slice(2)] };
  assert.equal(projectSchema.safeParse(broken).success, false);
});

test('Komplette Sieben-Reiche-Reise: Punkte genau einmal, Finale Best of Five, Siegerehrung', () => {
  let state = createGame(wolkenkrone, 'WKRZNE', clock);
  for (const phase of ['INTRO', 'TEAM_INTRO', 'WORLD_MAP'] as const) { state = advance(state); assert.equal(state.phase, phase); }
  for (let island = 0; island < 7; island++) {
    assert.equal(state.islandIndex, island);
    state = playIsland(state, 'b');
    if (island === 5) assert.equal(state.phase, 'FINAL_UNLOCK');
  }
  assert.equal(state.phase, 'WINNER_REVEAL');
  assert.equal(state.winner, 'b');
  assert.deepEqual(scores(state), { a: 0, b: 28 });
  assert.equal(state.results.himmelszitadelle.filter(result => !result.voided).length, 3, 'Finale endet nach drei Siegen');
  state = advance(state);
  assert.equal(state.phase, 'GAME_OVER');
  throwsCode(() => advance(state), 'PHASE');
});

test('Ungültige Übergänge werden abgewiesen, Pause sperrt und Timer friert ein', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  throwsCode(() => run(state, { type: 'question.open' }), 'PHASE');
  throwsCode(() => run(state, { type: 'pause' }), 'PHASE');
  throwsCode(() => run(state, { type: 'trial.decide', winner: 'a' }), 'PHASE');
  state = advance(advance(advance(advance(advance(state))))); // INTRO → … → CHALLENGE_INTRO
  assert.equal(state.phase, 'CHALLENGE_INTRO');
  state = advance(state);
  assert.equal(state.phase, 'CHALLENGE_ACTIVE');
  assert.equal(state.timer.status, 'running');
  const before = state.timer.endsAt! - clock;
  state = run(state, { type: 'pause' });
  assert.equal(state.timer.status, 'paused');
  throwsCode(() => run(state, { type: 'question.close' }), 'PAUSED');
  throwsCode(() => advance(state), 'PAUSED');
  clock += 60_000; // lange Pause
  state = run(state, { type: 'resume' });
  assert.equal(state.timer.status, 'running');
  assert(Math.abs(state.timer.endsAt! - clock - (before - 2000)) <= 1000, 'Restzeit bleibt nach der Pause erhalten');
  assert.equal(nextAction(state)?.type, 'question.close');
});

test('Quiz: Trefferquote entscheidet, späte und doppelte Antworten zählen nicht', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  for (let i = 0; i < 6; i++) state = advance(state);
  const challenge = state.challenge!;
  assert.match(challenge.questionKey!, /^q[a-z0-9]+$/);
  state = run(state, { type: 'question.close' });
  const closedAt = state.challenge!.closedAt!;
  const input: AnswerInput[] = [
    { uid: 'a1', teamId: 'a', value: 1, at: closedAt - 100 },
    { uid: 'a1', teamId: 'a', value: 1, at: closedAt - 50 }, // Duplikat
    { uid: 'a2', teamId: 'a', value: 0, at: closedAt - 100 },
    { uid: 'b1', teamId: 'b', value: 1, at: closedAt - 100 },
    { uid: 'b2', teamId: 'b', value: 1, at: closedAt + 5000 }, // nach Schluss
  ];
  state = run(state, { type: 'question.reveal', answers: input, teamSizes: { a: 2, b: 1 } });
  const result = state.challenge!.questionResults[0];
  assert.deepEqual(result.perTeam.a, { correct: 1, total: 2 });
  assert.deepEqual(result.perTeam.b, { correct: 1, total: 1 });
  assert.equal(result.winner, 'b', '100 % schlägt 50 %');
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.phase, 'CHALLENGE_RESULT');
  assert.equal(state.results['test-quiz'][0].winner, 'b');
});

test('Mehrheitsfrage: Mehrheit aller gültigen Stimmen zählt, Gleichstand und leere Runde ohne Punkt', () => {
  const vote = testShow.islands[2].trials.find(trial => trial.kind === 'vote')!;
  const show: Project = { ...testShow, islands: [{ ...testShow.islands[0], trials: [vote] }, ...testShow.islands.slice(1)] };
  const start = () => {
    let state = createGame(show, 'WKRZNE', clock);
    for (let i = 0; i < 6; i++) state = advance(state);
    assert.equal(state.challenge!.kind, 'vote');
    return state;
  };
  let state = start();
  assert.equal(jokerWindow(state, 'a').oracle, false, 'Kein Orakel bei der Mehrheitsfrage');
  assert.equal(nextAction(state)!.label, 'Abstimmung schließen');
  assert.deepEqual(toPublic(state).challenge!.question!.options, ['Ans Meer', 'In die Berge']);
  state = run(state, { type: 'question.close' });
  assert.equal(nextAction(state)!.label, 'Stimmen auszählen');
  const closedAt = state.challenge!.closedAt!;
  state = run(state, { type: 'question.reveal', teamSizes: { a: 2, b: 3 }, answers: [
    { uid: 'a1', teamId: 'a', value: 0, at: closedAt - 100 },
    { uid: 'a2', teamId: 'a', value: 1, at: closedAt - 100 },
    { uid: 'a2', teamId: 'a', value: 0, at: closedAt - 50 }, // Duplikat zählt nicht
    { uid: 'b1', teamId: 'b', value: 0, at: closedAt - 100 },
    { uid: 'b2', teamId: 'b', value: 0, at: closedAt - 100 },
    { uid: 'b3', teamId: 'b', value: 1, at: closedAt + 5000 }, // nach Schluss
    { uid: 'b4', teamId: 'b', value: 7, at: closedAt - 100 }, // keine gültige Option
  ] });
  const result = state.challenge!.questionResults[0];
  assert.deepEqual(result.tally, [3, 1]);
  assert.deepEqual(result.majority, [0]);
  assert.deepEqual(result.perTeam.a, { correct: 1, total: 2 });
  assert.deepEqual(result.perTeam.b, { correct: 2, total: 3 });
  assert.equal(result.winner, 'b', '67 % Mehrheitsstimmen schlagen 50 %');
  assert.deepEqual(toPublic(state).challenge!.reveal!.tally, [3, 1]);
  assert.deepEqual(gameStateSchema.parse(rtdb(JSON.parse(JSON.stringify(state)))).challenge!.questionResults[0].tally, [3, 1], 'Auszählung übersteht Firebase');
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.results['test-quiz'][0].winner, 'b');

  // Gleichstand der Optionen: alle gleichauf liegenden Optionen gelten als Mehrheit → beide Teams 100 % → kein Punkt.
  let tie = start();
  tie = run(tie, { type: 'question.close' });
  tie = run(tie, { type: 'question.reveal', teamSizes: { a: 1, b: 1 }, answers: [
    { uid: 'a1', teamId: 'a', value: 0, at: tie.challenge!.closedAt! - 100 },
    { uid: 'b1', teamId: 'b', value: 1, at: tie.challenge!.closedAt! - 100 },
  ] });
  assert.deepEqual(tie.challenge!.questionResults[0].majority, [0, 1]);
  assert.equal(tie.challenge!.questionResults[0].winner, null);

  // Keine Stimmen: keine Mehrheit, kein Punkt.
  let empty = start();
  empty = run(empty, { type: 'question.reveal', teamSizes: { a: 2, b: 2 }, answers: [] });
  assert.deepEqual(empty.challenge!.questionResults[0].tally, [0, 0]);
  assert.deepEqual(empty.challenge!.questionResults[0].majority, []);
  assert.equal(empty.challenge!.questionResults[0].winner, null);
});

test('Schätzen: Median des Teams, näher dran gewinnt', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  state = { ...state, islandIndex: 2, phase: 'WORLD_MAP' };
  state = advance(advance(advance(state)));
  assert.equal(state.challenge!.kind, 'estimate');
  clock = Math.max(clock, state.challenge!.startsAt! + 2000);
  state = run(state, { type: 'question.reveal', answers: answers(state, { a: [4, 9, 30], b: [12, 13] }), teamSizes: { a: 3, b: 2 } });
  const result = state.challenge!.questionResults[0];
  assert.equal(result.perTeam.a!.value, 9);
  assert.equal(result.perTeam.b!.value, 12.5);
  assert.equal(result.winner, 'a');
  const view = toPublic(state);
  assert.equal(view.challenge!.reveal!.numeric, 10);
});

test('Buzzer: Sperre nach Fehlversuch, neuer Slot, Treffer, Ziel erreicht', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  state = { ...state, islandIndex: 1, phase: 'WORLD_MAP' };
  state = advance(advance(advance(state)));
  const firstKey = state.challenge!.buzzKey!;
  throwsCode(() => run(state, { type: 'buzzer.judge', correct: true }), 'STAGE');
  state = run(state, { type: 'buzzer.claim', claim: { uid: 'u-a', teamId: 'a', name: 'Ada', at: clock } });
  assert.equal(state.timer.status, 'paused');
  throwsCode(() => run(state, { type: 'buzzer.claim', claim: { uid: 'u-b', teamId: 'b', name: 'Ben', at: clock } }), 'STAGE');
  state = run(state, { type: 'buzzer.judge', correct: false });
  assert.deepEqual(state.challenge!.lockedTeams, ['a']);
  assert.notEqual(state.challenge!.buzzKey, firstKey, 'Nach Fehlversuch gibt es einen frischen Buzzer-Slot');
  assert.equal(toPublic(state).challenge!.locked!.a, true);
  throwsCode(() => run(state, { type: 'buzzer.claim', claim: { uid: 'u-a2', teamId: 'a', name: 'Ada', at: clock } }), 'LOCKED');
  state = run(state, { type: 'buzzer.claim', claim: { uid: 'u-b', teamId: 'b', name: 'Ben', at: clock } });
  state = run(state, { type: 'buzzer.judge', correct: true });
  assert.equal(state.challenge!.scores.b, 1);
  assert.equal(nextAction(state)!.type, 'trial.finish', 'Ziel (1 Treffer) erreicht');
  throwsCode(() => run(state, { type: 'question.next' }), 'LAST');
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.results['test-buzzer'][0].winner, 'b');
});

test('Best of Three: vorzeitige Eroberung und Ausstellungsprüfung ohne Wertung', () => {
  for (const earlyCapture of [true, false]) {
    let state = createGame({ ...kurzshow, rules: { ...kurzshow.rules, earlyCapture } }, 'WKRZNE', clock);
    state = advance(advance(advance(advance(advance(state))))); // CHALLENGE_INTRO (Insel 1, Prüfung 1)
    state = advance(winTrial(state, 'a'));
    state = winTrial(state, 'a');
    if (earlyCapture) {
      assert.deepEqual(islandOutcome(state), { decided: true, winner: 'a', moreTrials: false, needsDecision: false });
    } else {
      assert.equal(islandOutcome(state).moreTrials, true);
      state = advance(state);
      state = winTrial(state, 'b');
      assert.equal(islandOutcome(state).winner, 'a');
    }
    state = advance(state);
    assert.equal(state.phase, 'TERRITORY_CAPTURE');
    assert.deepEqual(scores(state), { a: 1, b: 0 });
  }
});

test('Gleichstand einer Prüfung: Wiederholung annulliert; ohne Mehrheit entscheidet die Regie', () => {
  let state = createGame(kurzshow, 'WKRZNE', clock);
  state = advance(advance(advance(advance(advance(state)))));
  state = advance(state);
  state = run(state, { type: 'trial.decide', winner: null });
  assert.equal(nextAction(state)!.type, 'advance', 'Unentschieden zählt als gespielte Prüfung');
  state = run(state, { type: 'trial.replay' });
  assert.equal(state.phase, 'CHALLENGE_INTRO');
  assert.equal(state.attempt, 2);
  assert.equal(state.results.avalon.filter(result => !result.voided).length, 0);
  state = advance(winTrial(state, 'a'));
  state = advance(winTrial(state, 'b'));
  state = advance(state);
  state = run(state, { type: 'trial.decide', winner: null });
  assert.equal(islandOutcome(state).needsDecision, true);
  throwsCode(() => advance(state), 'NEEDS_DECISION');
  state = run(state, { type: 'island.decide', winner: 'b' });
  assert.equal(state.phase, 'TERRITORY_CAPTURE');
  assert.equal(state.captures.avalon, 'b');
});

test('Stechen ist begrenzt: wiederholte Gleichstände enden in einer Regieentscheidung, Punkte genau einmal', () => {
  // Insel: alle drei Prüfungen unentschieden, danach jedes Stechen wieder unentschieden.
  let state = createGame(kurzshow, 'WKRZNE', clock);
  state = advance(advance(advance(advance(state)))); // ISLAND_INTRO Avalon
  state = advance(state);
  for (let trial = 0; trial < 3; trial++) {
    state = run(advance(state), { type: 'trial.decide', winner: null });
    if (trial < 2) state = advance(state);
  }
  assert.equal(islandOutcome(state).needsDecision, true);
  for (let round = 1; round <= 3; round++) {
    assert.match(nextAction(state)!.label, new RegExp(`Stechen ${round}/3`));
    state = run(state, { type: 'trial.replay' });
    assert.equal(state.stechen, round);
    assert.equal(toPublic(state).stechen!.round, round);
    state = run(advance(state), { type: 'trial.decide', winner: null });
    assert.equal(islandOutcome(state).needsDecision, true, `Stechen ${round} erneut unentschieden`);
  }
  assert.equal(nextAction(state), null, 'Nach dem letzten Stechen keine automatische Fortsetzung');
  throwsCode(() => run(state, { type: 'trial.replay' }), 'TIEBREAK_LIMIT');
  throwsCode(() => advance(state), 'NEEDS_DECISION');
  state = run(state, { type: 'island.decide', winner: 'a' });
  throwsCode(() => run(state, { type: 'island.decide', winner: 'b' }), 'PHASE');
  assert.equal(state.stechen, 0, 'Zähler beginnt je Insel neu');
  state = advance(state); // REWARD
  assert.deepEqual(scores(state), { a: 1, b: 0 }, 'Inselpunkte genau einmal');
  // Ein erneutes Erobern derselben Insel ist ausgeschlossen (z. B. durch doppelte Host-Eingabe nach Undo-Wettlauf).
  assert.equal(Object.keys(state.captures).length, 1);

  // maxTiebreaks = 0: sofort Regieentscheidung.
  let none = createGame({ ...kurzshow, rules: { ...kurzshow.rules, maxTiebreaks: 0 } }, 'WKRZNE', clock);
  none = advance(advance(advance(advance(advance(none)))));
  for (let trial = 0; trial < 3; trial++) { none = run(advance(none), { type: 'trial.decide', winner: null }); if (trial < 2) none = advance(none); }
  assert.equal(nextAction(none), null);
  throwsCode(() => run(none, { type: 'trial.replay' }), 'TIEBREAK_LIMIT');

  // Gesamtentscheidung: Entscheidungsprüfung bleibt unentschieden bis zur Grenze, dann setzt die Regie den Sieger.
  const project: Project = { ...kurzshow, rules: { ...kurzshow.rules, maxTiebreaks: 2 } };
  let final = createGame(project, 'WKRZNE', clock);
  final = advance(advance(advance(final)));
  final = playIsland(final, 'a'); final = playIsland(final, 'a'); final = playIsland(final, 'b'); // 3 : 3
  assert.equal(final.phase, 'TIEBREAK');
  final = run(advance(advance(final)), { type: 'trial.decide', winner: null });
  for (let round = 1; round <= 2; round++) {
    final = run(final, { type: 'trial.replay' });
    final = run(advance(final), { type: 'trial.decide', winner: null });
  }
  assert.equal(nextAction(final), null);
  throwsCode(() => run(final, { type: 'trial.replay' }), 'TIEBREAK_LIMIT');
  throwsCode(() => advance(final), 'TIE');
  final = run(final, { type: 'trial.decide', winner: 'b' });
  assert.equal(nextAction(final)!.label, 'Sieger enthüllen');
  final = advance(final);
  assert.equal(final.winner, 'b');
  assert.deepEqual(scores(final), { a: 3, b: 3 }, 'Stechen vergibt keine Inselpunkte');
});

test('Joker: Fenster, Wirkung, Einmalverbrauch, Freigabe und Verfall', () => {
  let state = createGame(kurzshow, 'WKRZNE', clock);
  state = advance(advance(advance(advance(state)))); // ISLAND_INTRO Avalon
  assert.deepEqual(jokerWindow(state, 'a'), { time: false, oracle: false, second: false, double: true });
  // Doppelkrone per Anfrage + Freigabe
  state = run(state, { type: 'joker.request', request: { id: 'req-double-a', teamId: 'a', jokerId: 'double', uid: 'u1', name: 'Ada' } });
  throwsCode(() => run(state, { type: 'joker.request', request: { id: 'req-double-a2', teamId: 'a', jokerId: 'double', uid: 'u2', name: 'Ada' } }), 'DUPLICATE');
  assert.equal(state.pendingJokers.length, 1);
  state = run(state, { type: 'joker.approve', requestId: 'req-double-a' });
  assert.deepEqual(state.doubled.avalon, ['a']);
  assert.equal(jokersLeft(state, 'a').double, 0);
  throwsCode(() => run(state, { type: 'joker.use', teamId: 'a', jokerId: 'double' }), 'USED');
  // Offene Anfrage verfällt beim Phasenwechsel
  state = run(state, { type: 'joker.request', request: { id: 'req-double-b', teamId: 'b', jokerId: 'double', uid: 'u3', name: 'Ben' } });
  state = advance(state);
  assert.equal(state.pendingJokers.length, 0, 'Anfrage außerhalb des Fensters verfällt');
  // Quiz: Orakel entfernt zwei falsche Optionen, nie die richtige
  state = advance(state);
  const question = (currentTrial(state) as Extract<ReturnType<typeof currentTrial>, { kind: 'quiz' }>).questions[0];
  state = run(state, { type: 'joker.use', teamId: 'b', jokerId: 'oracle' });
  const removed = state.challenge!.oracle.b!;
  assert.equal(removed.length, 2);
  assert(!removed.includes(question.correct));
  // Zeitkristall verlängert die laufende Runde
  const endsAt = state.timer.endsAt!;
  state = run(state, { type: 'joker.use', teamId: 'a', jokerId: 'time' });
  assert.equal(state.timer.endsAt, endsAt + 30_000);
  // Erste Prüfung an a; b setzt „Zweite Chance“ ein
  clock = Math.max(clock, state.challenge!.startsAt! + 2000);
  state = run(state, { type: 'question.reveal', answers: answers(state, { a: [question.correct], b: [(question.correct + 1) % 4] }), teamSizes: { a: 1, b: 1 } });
  while (nextAction(state)!.type === 'question.next') {
    state = run(state, { type: 'question.next' });
    const q = (currentTrial(state) as Extract<ReturnType<typeof currentTrial>, { kind: 'quiz' }>).questions[state.challenge!.qIndex];
    clock = Math.max(clock, state.challenge!.startsAt! + 2000);
    state = run(state, { type: 'question.reveal', answers: answers(state, { a: [q.correct], b: [(q.correct + 1) % 4] }), teamSizes: { a: 1, b: 1 } });
  }
  state = run(state, { type: 'trial.finish' });
  assert.equal(state.results.avalon.at(-1)!.winner, 'a');
  assert.equal(jokerWindow(state, 'a').second, false, 'Nur der Verlierer darf die Zweite Chance nutzen');
  assert.equal(jokerWindow(state, 'b').second, true);
  state = run(state, { type: 'joker.use', teamId: 'b', jokerId: 'second' });
  assert.equal(state.phase, 'CHALLENGE_INTRO');
  assert.equal(state.results.avalon.filter(result => !result.voided).length, 0);
  // a erobert Avalon mit Doppelkrone → 2 Punkte
  state = advance(winTrial(state, 'a'));
  state = advance(winTrial(state, 'a'));
  state = advance(state);
  assert.deepEqual(scores(state), { a: 2, b: 0 });
  assert.equal(toPublic(state).teams.a!.jokers.double.left, 0);
});

test('Gesamtgleichstand: Entscheidungsprüfung oder geteilte Krone; Korrekturen zählen', () => {
  for (const overallTie of ['decider', 'draw'] as const) {
    const project: Project = { ...kurzshow, rules: { ...kurzshow.rules, overallTie } };
    let state = createGame(project, 'WKRZNE', clock);
    state = advance(advance(advance(state)));
    state = playIsland(state, 'a'); // +1 a
    state = playIsland(state, 'a'); // +2 a
    state = run(state, { type: 'score.adjust', teamId: 'b', delta: 6, reason: 'Testkorrektur' });
    assert.deepEqual(scores(state), { a: 3, b: 6 });
    state = run(state, { type: 'score.adjust', teamId: 'b', delta: -6, reason: 'Korrektur zurück' });
    state = playIsland(state, 'b'); // Finale +3 b → 3:3
    assert.deepEqual(scores(state), { a: 3, b: 3 });
    if (overallTie === 'draw') {
      assert.equal(state.phase, 'WINNER_REVEAL');
      assert.equal(state.winner, null);
      continue;
    }
    assert.equal(state.phase, 'TIEBREAK');
    state = advance(state);
    assert.equal(currentTrial(state).id, 'waage');
    state = winTrial(state, 'a');
    state = advance(state);
    assert.equal(state.phase, 'WINNER_REVEAL');
    assert.equal(state.winner, 'a');
    assert.deepEqual(scores(state), { a: 3, b: 3 }, 'Entscheidung vergibt keine Inselpunkte');
  }
});

test('Einblendungen der Regie: auch in der Pause, enden beim nächsten Weiter', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  state = advance(advance(state));
  state = run(state, { type: 'pause' });
  state = run(state, { type: 'scene.overlay', overlay: 'standings' });
  assert.equal(toPublic(state).overlay, 'standings');
  state = run(state, { type: 'resume' });
  state = run(state, { type: 'scene.overlay', overlay: 'map' });
  assert.equal(state.overlay, 'map');
  state = advance(state);
  assert.equal(state.overlay, undefined);
  assert.equal(toPublic(state).overlay, undefined);
});

test('Öffentliche Projektion verrät keine Lösungen vor der Auflösung', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  for (let i = 0; i < 6; i++) state = advance(state);
  const hidden = JSON.stringify(toPublic(state));
  assert(!hidden.includes('"correct"'), 'Richtige Antwort ist vor der Auflösung nicht öffentlich');
  assert.equal(toPublic(state).challenge!.qkey, state.challenge!.questionKey);
  state = run(state, { type: 'question.reveal', answers: [], teamSizes: { a: 1, b: 1 } });
  assert.equal(toPublic(state).challenge!.reveal!.correct, 1);
  assert.equal(toPublic(state).challenge!.qkey, undefined, 'Nach Schluss kein Antwort-Slot mehr');
  // Buzzer-Antwort erst nach Auflösung
  let buzzer = createGame(testShow, 'WKRZNE', clock);
  buzzer = advance(advance(advance({ ...buzzer, islandIndex: 1, phase: 'WORLD_MAP' })));
  assert.equal(toPublic(buzzer).challenge!.reveal, undefined);
  assert(!JSON.stringify(toPublic(buzzer)).includes('"answer"'));
  assert(!JSON.stringify(toPublic(buzzer)).includes('hostUid'));
});

test('Zustand übersteht die Firebase-Rundreise (null/leer entfernt) und bleibt deterministisch', () => {
  let state = createGame(wolkenkrone, 'WKRZNE', clock);
  state = advance(advance(advance(state)));
  state = playIsland(state, 'a');
  state = advance(advance(state));
  const restored = gameStateSchema.parse(rtdb(JSON.parse(JSON.stringify(state))));
  assert.deepEqual(toPublic(restored), toPublic(state));
  const command: Command = { type: 'joker.use', teamId: 'b', jokerId: 'oracle' };
  const fixed = { now: clock + 5, id: '11111111-2222-4333-8444-555555555555' };
  const once = advance(restored);
  assert.deepEqual(apply(once, command, fixed), apply(once, command, fixed));
});

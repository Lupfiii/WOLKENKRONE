import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameStateSchema, type Command, type GameState } from '../../packages/contracts/index.js';
import { apply, createGame, sceneKey, toPublic } from '../../packages/core/index.js';
import { testShow } from '../../packages/content/wolkenkrone.js';
import { TIMELINES, eventsBetween, frameAt, timelineIssues } from '../../packages/graphics/cinema.js';

let clock = 5_000_000, seq = 0;
const run = (state: GameState, command: Command) => apply(state, command, { now: (clock += 1000), id: `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}` });

test('Timelines: alle gültig, enden offen (keine Letterbox, keine Musik-Schwelle)', () => {
  const all = Object.values(TIMELINES);
  assert.ok(all.length >= 10);
  for (const item of all) assert.deepEqual(timelineIssues(item!), [], item!.id);
});

test('Timelines: Zustand zu jedem Zeitpunkt, Ereignisse genau einmal', () => {
  const intro = TIMELINES.INTRO!;
  assert.equal(frameAt(intro, 0).letterbox, true);
  assert.equal(frameAt(intro, 0).grade.grade, 'night');
  assert.equal(frameAt(intro, 7000).grade.grade, 'gold');
  assert.equal(frameAt(intro, intro.duration).letterbox, false);
  // Ereignisse über beliebige Teilschritte zusammengezählt = alle Ereignisse.
  const total = eventsBetween(intro, -1, intro.duration).length;
  let counted = 0, last = -1;
  for (let t = 0; t <= intro.duration; t += 137) { counted += eventsBetween(intro, last, t).length; last = t; }
  counted += eventsBetween(intro, last, intro.duration).length;
  assert.equal(counted, total);
  // Wackeln endet nach seiner Dauer.
  const tie = TIMELINES.TIEBREAK!;
  assert.equal(frameAt(tie, 100).camera.move, 'shake');
  assert.notEqual(frameAt(tie, 750).camera.move, 'shake');
});

test('Regiesteuerung der Kinosequenz: an die Szene gebunden, auch in der Pause, Nonce steigt', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  state = run(state, { type: 'advance' }); // INTRO
  assert.equal(state.phase, 'INTRO');
  state = run(state, { type: 'cinema.control', action: 'hold' });
  assert.equal(toPublic(state).cinema?.action, 'hold');
  assert.equal(toPublic(state).cinema?.scene, sceneKey(state));
  state = run(state, { type: 'pause' });
  state = run(state, { type: 'cinema.control', action: 'skip' });
  assert.equal(state.cinema?.nonce, 2);
  state = run(state, { type: 'resume' });
  state = run(state, { type: 'cinema.control', action: 'replay' });
  assert.equal(toPublic(state).cinema?.action, 'replay');
  state = run(state, { type: 'advance' }); // nächste Szene: alte Steuerung wirkungslos
  assert.equal(toPublic(state).cinema, undefined);
  assert.notEqual(toPublic(state).scene, state.cinema?.scene);
  assert.ok(gameStateSchema.safeParse(JSON.parse(JSON.stringify(state))).success);
});

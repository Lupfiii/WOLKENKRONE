import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameStateSchema, type Command, type GameState } from '../../packages/contracts/index.js';
import { apply, createGame, scores } from '../../packages/core/index.js';
import { testShow } from '../../packages/content/wolkenkrone.js';
import { parseBackup, planRestore } from '../../packages/net/restore.js';

let clock = 9_000_000, seq = 0;
const run = (state: GameState, command: Command) => { const next = apply(state, command, { now: (clock += 1000), id: `00000000-0000-4000-a000-${String(++seq).padStart(12, '0')}` }); next.rev = state.rev + 1; return next; };

test('Wiederherstellung: Sicherung einlesen, Raumcode, Pause, Timer eingefroren, Effekte verworfen', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  for (let i = 0; i < 4; i++) state = run(state, { type: 'advance' }); // … bis zur ersten Prüfung
  while (state.phase !== 'CHALLENGE_ACTIVE') state = run(state, { type: 'advance' });
  state = run(state, { type: 'score.adjust', teamId: 'a', delta: 4, reason: 'Test' });
  assert.equal(state.timer.status === 'running' || state.timer.status === 'idle', true);
  if (state.timer.status !== 'running') state = run(state, { type: 'question.open' });
  const exportedAt = new Date(clock).toISOString();
  const text = JSON.stringify({ exportedAt, roomCode: 'WKRZNE', state, players: {} });
  const { backup, error } = parseBackup(text);
  assert.ok(backup, error);
  const plan = planRestore(backup!, 'NEWRMQ', 77, clock + 60_000);
  assert.equal(plan.state.roomCode, 'NEWRMQ');
  assert.equal(plan.state.paused, true);
  assert.equal(plan.state.epoch, 78);
  assert.deepEqual(plan.state.fx, []);
  assert.deepEqual(scores(plan.state), scores(state));
  if (state.timer.status === 'running') {
    assert.equal(plan.state.timer.status, 'paused');
    assert.equal(plan.state.timer.frozen, true);
    assert.equal(plan.state.timer.remainingMs, Math.max(0, state.timer.endsAt! - Date.parse(exportedAt)));
  }
  assert.ok(plan.warnings.some(line => /Raum WKRZNE/.test(line)));
  assert.ok(gameStateSchema.safeParse(plan.state).success);
  // Nach „Fortsetzen“ läuft die Show normal weiter.
  const resumed = apply(plan.state, { type: 'resume' }, { now: clock + 70_000, id: '00000000-0000-4000-a000-999999999999' });
  assert.equal(resumed.paused, false);
});

test('Wiederherstellung: ungültige Dateien werden abgelehnt', () => {
  assert.match(parseBackup('kein json').error!, /JSON/);
  assert.match(parseBackup('{"state":{"phase":"HACK"}}').error!, /Keine gültige Spielstand-Sicherung/);
  const state = createGame(testShow, 'WKRZNE', clock);
  const broken = { ...state, project: { ...state.project, islands: [] } };
  assert.ok(parseBackup(JSON.stringify({ state: broken })).error);
});

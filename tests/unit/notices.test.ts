import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Command, GameState } from '../../packages/contracts/index.js';
import { apply, createGame } from '../../packages/core/index.js';
import { kurzshow, testShow } from '../../packages/content/wolkenkrone.js';
import { activeKeys, deriveNotices, type Snapshot } from '../../apps/admin/notices.js';

let clock = 5_000_000;
let seq = 0;
const run = (state: GameState, command: Command) => apply(state, command, { now: (clock += 1000), id: `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}` });
const advance = (state: GameState, times = 1) => { for (let i = 0; i < times; i++) state = run(state, { type: 'advance' }); return state; };
const snap = (state: GameState, extra: Partial<Snapshot> = {}): Snapshot => ({ state, players: {}, presence: {}, answered: 0, now: clock, ...extra });

test('Joker-Anfrage: Aktionsmeldung mit Buttons, nach Freigabe Erfolgsmeldung, keine Doppelmeldung', () => {
  let state = advance(createGame(kurzshow, 'WKRZNE', clock), 4); // ISLAND_INTRO
  const before = snap(state);
  state = run(state, { type: 'joker.request', request: { id: 'req-1', teamId: 'a', jokerId: 'double', uid: 'u1', name: 'Ada' } });
  const requested = deriveNotices(before, snap(state));
  const card = requested.find(event => event.key === 'joker-request:req-1')!;
  assert.equal(card.level, 'action');
  assert.equal(card.persistent, true);
  assert.match(card.title, /MORGENWACHT – JOKER ANGEFRAGT/);
  assert.match(card.body!, /Doppelkrone/);
  assert.deepEqual(card.actions!.map(action => action.label), ['Bestätigen', 'Ablehnen']);
  assert(activeKeys(snap(state)).has('joker-request:req-1'));

  const pending = snap(state);
  state = run(state, { type: 'joker.approve', requestId: 'req-1' });
  const approved = deriveNotices(pending, snap(state));
  assert(!activeKeys(snap(state)).has('joker-request:req-1'), 'Anfrage ist erledigt');
  const done = approved.find(event => event.title.includes('JOKER AKTIVIERT'))!;
  assert.equal(done.level, 'success');
  assert.match(done.body!, /Status: erfolgreich angewendet/);
  // Derselbe Schnappschuss erneut (z. B. Reconnect): keine neuen Ereignismeldungen.
  assert.deepEqual(deriveNotices(snap(state), snap(state)).filter(event => !event.persistent), []);
});

test('Erster Schnappschuss zeigt nur offene Entscheidungen; Gleichstand nach letztem Stechen ist kritisch', () => {
  let state = advance(createGame({ ...kurzshow, rules: { ...kurzshow.rules, maxTiebreaks: 1 } }, 'WKRZNE', clock), 5);
  for (let trial = 0; trial < 3; trial++) { state = run(advance(state), { type: 'trial.decide', winner: null }); if (trial < 2) state = advance(state); }
  const first = deriveNotices(null, snap(state));
  assert.equal(first.length, 1);
  assert.equal(first[0].level, 'action');
  assert.match(first[0].actions![0].label, /Stechen 1\/1/);
  state = run(state, { type: 'trial.replay' });
  state = run(advance(state), { type: 'trial.decide', winner: null });
  const final = deriveNotices(null, snap(state));
  assert.equal(final[0].level, 'critical');
  assert.deepEqual(final[0].actions!.map(action => action.label), ['Morgenwacht erobert', 'Sonnenbund erobert']);
});

test('Verbindungen, Beitritte und „alle haben geantwortet“', () => {
  let state = createGame(testShow, 'WKRZNE', clock);
  const players = { p1: { name: 'Ada', teamId: 'a' as const, ready: true, joinedAt: 1 }, p2: { name: 'Ben', teamId: 'b' as const, ready: true, joinedAt: 1 } };
  const online = { p1: { online: true, role: 'player' as const, lastSeen: 1 }, p2: { online: true, role: 'player' as const, lastSeen: 1 }, tv: { online: true, role: 'tv' as const, lastSeen: 1 } };
  const joined = deriveNotices(snap(state, { players: { p1: players.p1 }, presence: online }), snap(state, { players, presence: online }));
  assert.deepEqual(joined.map(event => [event.group, event.body]), [['join', 'Ben · Sonnenbund']]);
  const tvGone = deriveNotices(snap(state, { players, presence: online }), snap(state, { players, presence: { ...online, tv: { online: false, role: 'tv', lastSeen: 2 } } }));
  assert.equal(tvGone[0].level, 'critical');

  state = advance(state, 6); // offene Quizfrage
  const open = snap(state, { players, presence: online, answered: 1 });
  const all = deriveNotices(open, snap(state, { players, presence: online, answered: 2 }));
  const notice = all.find(event => event.title === 'Alle haben geantwortet')!;
  assert.equal(notice.actions![0].kind, 'run');
  assert(activeKeys(snap(state)).has(notice.key));
});

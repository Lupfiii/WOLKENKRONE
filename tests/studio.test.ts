import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import { createNexus } from '../server/index.js';
import { projectSchema, viewSchema, ackSchema, type View, type Action } from '../packages/contracts/index.js';
import { createSession, score, transition } from '../packages/core/index.js';

const project = projectSchema.parse(JSON.parse(readFileSync('projects/wolkenkrone/project.json', 'utf8')));

test('Freischaltung, Pause, Wiederholung und Best-of ohne vorzeitige Eroberung', () => {
  let session = createSession('test', { ...project, rules: { ...project.rules, earlyCapture: false } });
  assert.throws(() => transition(session, { type: 'result', team: 'a' }));
  for (let i = 0; i < 3; i++) session = transition(session, { type: 'advance' });
  session = transition(session, { type: 'pause' });
  assert.throws(() => transition(session, { type: 'result', team: 'a' }));
  session = transition(session, { type: 'pause' });
  assert.deepEqual(transition(session, { type: 'repeat' }), session);
  for (const team of ['a', 'a', 'b'] as const) {
    assert.equal(session.phase, 'trial');
    session = transition(session, { type: 'result', team });
  }
  assert.equal(session.phase, 'capture');
  assert.deepEqual(score(session), { a: 1, b: 0 });
  assert.throws(() => transition(session, { type: 'result', team: 'a' }));
  assert.equal(transition(session, { type: 'advance' }).active, 1);
});

test('Gesamtgleichstand mit Entscheidungsprüfung oder Unentschieden', () => {
  for (const overallTie of ['decider', 'draw'] as const) {
    let session = createSession('test', { ...project, rules: { ...project.rules, overallTie } });
    session = transition(transition(session, { type: 'advance' }), { type: 'advance' });
    for (const [team, trials] of [['a', 2], ['a', 2], ['b', 3]] as const) {
      session = transition(session, { type: 'advance' });
      for (let i = 0; i < trials; i++) session = transition(session, { type: 'result', team });
      session = transition(session, { type: 'advance' });
    }
    assert.deepEqual(score(session), { a: 3, b: 3 });
    assert.equal(session.phase, overallTie === 'draw' ? 'ceremony' : 'decider');
    assert.equal(session.winner, null);
    if (overallTie === 'decider') {
      session = transition(session, { type: 'result', team: 'b' });
      assert.equal(session.winner, 'b');
      assert.deepEqual(score(session), { a: 3, b: 3 });
    }
  }
});

test('Live-Snapshots, Rollen, Deduplizierung, Projekt-Snapshot und Neustart', async () => {
  const dir = mkdtempSync(resolve('.nexus-test-'));
  const file = join(dir, 'state.json');
  let server: ReturnType<typeof createNexus> | undefined;
  const clients = new Set<Socket>();
  const view = new Map<Socket, View>();
  function next(socket: Socket, minRevision = 0) {
    return new Promise<View>(resolve => {
      function receive(raw: unknown) {
        const snapshot = viewSchema.parse(raw);
        if (snapshot.session.revision < minRevision) return;
        socket.off('snapshot', receive);
        resolve(snapshot);
      }
      socket.on('snapshot', receive);
    });
  }
  async function start() {
    server = createNexus(file, 'test-key');
    const host = process.env.NEXUS_TEST_IPV4 ?? '127.0.0.1';
    server.http.listen(0, host);
    await once(server.http, 'listening');
    const address = server.http.address();
    assert(address && typeof address !== 'string');
    return 'http://' + host + ':' + address.port;
  }
  async function connect(url: string, auth = {}) {
    const socket = io(url, { auth, autoConnect: false, transports: ['websocket'] });
    clients.add(socket);
    socket.on('snapshot', raw => view.set(socket, viewSchema.parse(raw)));
    const snapshot = next(socket);
    socket.connect();
    await snapshot;
    return socket;
  }
  function packet(socket: Socket, action: Action) {
    const session = view.get(socket)!.session;
    return { version: 1, id: randomUUID(), sessionId: session.id, expectedRevision: session.revision, action };
  }
  async function send(socket: Socket, input: unknown) {
    return ackSchema.parse(await socket.timeout(2000).emitWithAck('command', input));
  }
  async function accepted(socket: Socket, action: Action) {
    const update = next(socket);
    const ack = await send(socket, packet(socket, action));
    assert.equal(ack.accepted, true, ack.error);
    await update;
    return ack;
  }
  try {
    const url = await start();
    assert.deepEqual(await (await fetch(url + '/health')).json(), { ok: true, version: 1 });
    const operator = await connect(url, { operatorKey: 'test-key' });
    const show = await connect(url);
    let companion = await connect(url);
    assert.equal(view.get(show)!.joinCode, undefined);
    assert.equal((await send(show, packet(show, { type: 'advance' }))).accepted, false);
    assert.equal((await send(operator, { version: 2 })).accepted, false);
    const code = view.get(operator)!.joinCode!;
    const { playerToken } = await accepted(companion, { type: 'join', name: 'Demo', team: 'a', code });
    assert(playerToken);
    await accepted(companion, { type: 'ready', value: true });
    companion.disconnect();
    companion = await connect(url, { playerToken });
    assert.equal(view.get(companion)!.player?.ready, true);
    assert.equal((await send(companion, packet(companion, { type: 'result', team: 'a' }))).accepted, false);

    await accepted(operator, { type: 'save', project: { ...project, name: 'Geänderte Vorlage' } });
    assert.equal(view.get(operator)!.session.project.name, project.name);
    const obsolete = packet(operator, { type: 'advance' });
    for (let i = 0; i < 3; i++) await accepted(operator, { type: 'advance' });
    assert.equal((await send(operator, obsolete)).accepted, false);
    await accepted(operator, { type: 'result', team: 'a' });
    const capture = packet(operator, { type: 'result', team: 'a' });
    const broadcast = next(show, capture.expectedRevision + 1);
    assert.equal((await send(operator, capture)).accepted, true);
    assert.deepEqual((await broadcast).scores, { a: 1, b: 0 });
    assert.equal((await send(operator, capture)).accepted, true);
    for (const client of clients) client.disconnect();
    await server!.io.close();
    const restarted = await start();
    const recovered = await connect(restarted, { operatorKey: 'test-key' });
    assert.equal(view.get(recovered)!.session.phase, 'capture');
    assert.deepEqual(view.get(recovered)!.scores, { a: 1, b: 0 });
    assert.equal(view.get(recovered)!.projects?.find(item => item.id === project.id)?.name, 'Geänderte Vorlage');
    assert.equal((await send(recovered, capture)).accepted, true);
    const returning = await connect(restarted, { playerToken });
    assert.equal(view.get(returning)!.player?.name, 'Demo');
    await accepted(recovered, { type: 'advance' });
    assert.equal(view.get(recovered)!.session.active, 1);
    await accepted(recovered, { type: 'pause' });
    const before = view.get(recovered)!;
    assert.equal((await send(recovered, packet(recovered, {type:'new'}))).accepted, false);
    assert.equal((await send(returning, packet(returning, {type:'new', confirmed:true}))).accepted, false);
    await accepted(recovered, {type:'new', confirmed:true});
    const after = view.get(recovered)!;
    assert.notEqual(after.session.id, before.session.id);
    assert.notEqual(after.joinCode, before.joinCode);
    assert.deepEqual(after.session, createSession(after.session.id, before.session.project));
    assert.deepEqual(after.scores, {a:0,b:0});
    assert.deepEqual(after.projects, before.projects);
    const formerPlayer = await connect(restarted, {playerToken});
    assert.equal(view.get(formerPlayer)!.role, 'viewer');
    const join = {type:'join', name:'Demo', team:'b', code} as const;
    assert.equal((await send(formerPlayer, packet(formerPlayer, join))).accepted, false);
    await accepted(formerPlayer, {...join, code:after.joinCode!});
    assert.equal(view.get(formerPlayer)!.player?.team, 'b');
  } finally {
    for (const client of clients) client.disconnect();
    await server?.io.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

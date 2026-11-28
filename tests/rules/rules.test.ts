// Security-Rules-Tests gegen den Firebase Database Emulator.
// Start: npm run test:rules  (startet Emulatoren automatisch über tools/dev/emulators.mjs)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { apply, createGame, toPublic } from '../../packages/core/index.js';
import { testShow } from '../../packages/content/wolkenkrone.js';
import type { Command, GameState } from '../../packages/contracts/index.js';

const CODE = 'RULE22';
const TS = { '.sv': 'timestamp' };
const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value));
let env: RulesTestEnvironment;
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

before(async () => {
  const [host, port] = (process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-wolkenkrone',
    database: { host, port: Number(port), rules: readFileSync('database.rules.json', 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearDatabase(); });

/** assertFails/assertSucceeds mit Bezeichnung für verständliche Fehlermeldungen. */
async function denied(operation: Promise<unknown>, label = 'Schreibvorgang') {
  try { await assertFails(operation); } catch (error) { throw new Error(`${label}: hätte abgelehnt werden müssen (${String(error)})`, { cause: error }); }
}
async function allowed(operation: Promise<unknown>, label = 'Vorgang') {
  try { await assertSucceeds(operation); } catch (error) { throw new Error(`${label}: hätte erlaubt sein müssen (${String(error)})`, { cause: error }); }
}
const db = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).database();

/** Legt Admin, Raum und (optional) Spieler direkt an – ohne Regeln. */
async function seed(state: GameState, players: Record<string, { name: string; teamId: string; kicked?: boolean }> = {}) {
  await env.withSecurityRulesDisabled(async context => {
    const root = context.database().ref();
    await root.update(clean({
      'admins/host-uid': true,
      'admins/other-admin': true,
      [`rooms/${CODE}/meta`]: { hostUid: 'host-uid', createdAt: 1, schemaVersion: 2, title: 'Test' },
      [`rooms/${CODE}/public`]: toPublic(state),
      [`rooms/${CODE}/host/state`]: state,
      ...Object.fromEntries(Object.entries(players).map(([uid, player]) => [`rooms/${CODE}/players/${uid}`, { ready: false, joinedAt: 1, ...player }])),
    }));
  });
}

let clock = Date.now();
function play(state: GameState, ...commands: Command[]) {
  for (const command of commands) state = apply(state, command, { now: (clock += 10), id: uuid() });
  return state;
}
/** Spielstand mit offener Quizfrage (Fenster: jetzt − 1 s bis jetzt + 60 s). */
function openQuiz() {
  clock = Date.now() - 5000;
  let state = createGame(testShow, CODE, clock);
  state = play(state, ...Array.from({ length: 6 }, () => ({ type: 'advance' }) as Command));
  state.challenge!.startsAt = Date.now() - 1000;
  state.timer.endsAt = Date.now() + 60_000;
  state.rev = 7;
  return state;
}
function openBuzzer() {
  clock = Date.now() - 5000;
  let state = createGame(testShow, CODE, clock);
  state = { ...state, islandIndex: 1, phase: 'WORLD_MAP' };
  state = play(state, { type: 'advance' }, { type: 'advance' }, { type: 'advance' });
  state.challenge!.startsAt = Date.now() - 1000;
  state.timer.endsAt = Date.now() + 60_000;
  state.rev = 9;
  return state;
}
const lobby = () => { const state = createGame(testShow, CODE, Date.now()); state.rev = 1; return state; };

test('Startprüfung: /ping ist öffentlich lesbar, aber nicht beschreibbar; sonst ist ohne Anmeldung nichts lesbar', async () => {
  await allowed(db().ref('ping').once('value'), 'Lesen von /ping ohne Anmeldung');
  await denied(db().ref('ping').set(true), 'Schreiben auf /ping ohne Anmeldung');
  await denied(db('random-user').ref('ping').set(true), 'Schreiben auf /ping mit Anmeldung');
  await denied(db().ref().once('value'), 'Wurzel lesen ohne Anmeldung');
  await denied(db().ref(`rooms/${CODE}/public`).once('value'), 'Raum lesen ohne Anmeldung');
});

test('Eigene Fragen: nur die eigene Admin-UID, nur gültige IDs und begrenzte Größe', async () => {
  await env.withSecurityRulesDisabled(async context => { await context.database().ref('admins/host-uid').set(true); });
  const entry = { json: JSON.stringify({ id: 'eigene-frage' }), updatedAt: TS };
  await allowed(db('host-uid').ref('hosts/host-uid/questions/eigene-frage').set(entry), 'Eigene Frage speichern');
  await denied(db('random-user').ref('hosts/random-user/questions/eigene-frage').set(entry), 'Kein Admin');
  await denied(db('host-uid').ref('hosts/other-admin/questions/eigene-frage').set(entry), 'Fremder Host');
  await denied(db('host-uid').ref('hosts/host-uid/questions/Böse ID').set(entry), 'Ungültige ID');
  await denied(db('host-uid').ref('hosts/host-uid/questions/zu-gross').set({ json: 'x'.repeat(9000), updatedAt: TS }), 'Zu groß');
  await allowed(db('host-uid').ref('hosts/host-uid/questions/eigene-frage').remove(), 'Eigene Frage löschen');
});

test('Spielebibliothek: nur eigene Admin-UID, gültige IDs, begrenzte Größe', async () => {
  await env.withSecurityRulesDisabled(async context => { await context.database().ref('admins/host-uid').set(true); });
  const entry = { json: JSON.stringify({ game: { id: 'mein-spiel' }, archived: false }), updatedAt: TS };
  await allowed(db('host-uid').ref('hosts/host-uid/games/mein-spiel').set(entry), 'Eigenes Spiel speichern');
  await denied(db('random-user').ref('hosts/random-user/games/mein-spiel').set(entry), 'Kein Admin');
  await denied(db('host-uid').ref('hosts/other-admin/games/mein-spiel').set(entry), 'Fremder Host');
  await denied(db('host-uid').ref('hosts/host-uid/games/X').set(entry), 'Ungültige ID');
  await denied(db('host-uid').ref('hosts/host-uid/games/zu-gross').set({ json: 'x'.repeat(21000), updatedAt: TS }), 'Zu groß');
  await allowed(db('host-uid').ref('hosts/host-uid/games/mein-spiel').remove(), 'Eigenes Spiel löschen');
});

test('Nur Admins legen Räume an; Raumanlage als ein atomarer Multi-Path-Write', async () => {
  await env.withSecurityRulesDisabled(async context => { await context.database().ref('admins/host-uid').set(true); });
  const state = lobby();
  const create = (uid: string, code = CODE) => db(uid).ref().update(clean({
    [`rooms/${code}/meta`]: { hostUid: uid, createdAt: Date.now(), schemaVersion: 2, title: 'Show' },
    [`rooms/${code}/public`]: toPublic(state),
    [`rooms/${code}/host/state`]: state,
    [`rooms/${code}/log/${uuid()}`]: { rev: 1, type: 'create', actor: 'host', summary: 'Raum angelegt', at: TS },
  }));
  await denied(create('random-user'));
  await denied(create('host-uid', 'BAD0OO'));
  await allowed(create('host-uid'));
  await denied(create('host-uid'), 'Zweite Anlage mit rev 1 scheitert an der Revisionsregel');
});

test('Host: Revision muss exakt steigen, Befehls-ID nur einmal, fremde Admins ausgeschlossen', async () => {
  const state = lobby();
  await seed(state);
  const next = play(state, { type: 'advance' });
  const write = (uid: string, rev: number, id: string) => db(uid).ref(`rooms/${CODE}`).update(clean({
    public: { ...toPublic(next), rev },
    'host/state': { ...next, rev },
    [`log/${id}`]: { rev, type: 'advance', actor: 'host', summary: 'Weiter', at: TS },
  }));
  const id = uuid();
  await denied(write('host-uid', 3, uuid()), 'Revision springt');
  await denied(write('other-admin', 2, uuid()), 'Fremder Admin');
  await allowed(write('host-uid', 2, id));
  await denied(write('host-uid', 3, id), 'Doppelte Befehls-ID');
  await denied(write('host-uid', 2, uuid()), 'Veraltete Revision');
  await denied(db('other-admin').ref(`rooms/${CODE}/meta`).set({ hostUid: 'other-admin', createdAt: 1, schemaVersion: 2, title: 'Gekapert' }));
  await allowed(db('host-uid').ref(`rooms/${CODE}/host/state`).once('value'));
  await denied(db('other-admin').ref(`rooms/${CODE}/host/state`).once('value'));
});

test('Spieler: Beitritt in der Lobby, Felder validiert, keine Rechte an fremden Daten', async () => {
  await seed(lobby(), { 'p-other': { name: 'Bea', teamId: 'b' } });
  const me = db('p-1');
  const join = (data: Record<string, unknown>) => me.ref(`rooms/${CODE}/players/p-1`).set({ ready: false, joinedAt: TS, ...data });
  await denied(join({ name: 'Ada', teamId: 'z' }), 'Unbekanntes Team');
  await denied(join({ name: 'x'.repeat(25), teamId: 'a' }), 'Name zu lang');
  await denied(join({ name: 'Ada', teamId: 'a', score: 99 }), 'Zusatzfeld');
  await denied(join({ name: 'Ada', teamId: 'a', kicked: false }), 'kicked nur durch Host');
  await allowed(join({ name: 'Ada', teamId: 'a' }));
  await allowed(me.ref(`rooms/${CODE}/players/p-1/ready`).set(true));
  await denied(me.ref(`rooms/${CODE}/players/p-other/ready`).set(true), 'Fremder Spieler');
  await denied(me.ref(`rooms/${CODE}/public/phase`).set('GAME_OVER'));
  await denied(me.ref(`rooms/${CODE}/host/state`).once('value'));
  await denied(me.ref(`rooms/${CODE}/log`).once('value'));
  await allowed(me.ref(`rooms/${CODE}/public`).once('value'));
  await denied(db().ref(`rooms/${CODE}/public`).once('value'), 'Ohne Anmeldung kein Lesen');
});

test('Lobby gesperrt, Spätbeitritt, Teamwechsel nach Lobby und entfernte Spieler', async () => {
  const locked = lobby(); locked.lobbyLocked = true;
  await seed(locked);
  await denied(db('p-1').ref(`rooms/${CODE}/players/p-1`).set({ name: 'Ada', teamId: 'a', ready: false, joinedAt: TS }));
  const running = openQuiz();
  running.project = { ...running.project, rules: { ...running.project.rules, lateJoin: false } };
  await seed(running, { 'p-2': { name: 'Bo', teamId: 'b' }, 'p-3': { name: 'Cy', teamId: 'a', kicked: true } });
  await denied(db('p-1').ref(`rooms/${CODE}/players/p-1`).set({ name: 'Ada', teamId: 'a', ready: false, joinedAt: TS }), 'Kein Spätbeitritt');
  await denied(db('p-2').ref(`rooms/${CODE}/players/p-2/teamId`).set('a'), 'Teamwechsel nur in der Lobby');
  await allowed(db('host-uid').ref(`rooms/${CODE}/players/p-2/teamId`).set('a'), 'Host darf verschieben');
  await denied(db('p-3').ref(`rooms/${CODE}/players/p-3/ready`).set(true), 'Entfernte Spieler');
  await allowed(db('host-uid').ref(`rooms/${CODE}/players/p-2/kicked`).set(true));
  const late = openQuiz();
  await seed(late);
  await allowed(db('p-9').ref(`rooms/${CODE}/players/p-9`).set({ name: 'Nachzügler', teamId: 'a', ready: false, joinedAt: TS }), 'Spätbeitritt erlaubt');
});

test('Antworten: nur aktueller Slot, nur einmal, nur im Zeitfenster, privat', async () => {
  const state = openQuiz();
  const qkey = state.challenge!.questionKey!;
  await seed(state, { 'p-1': { name: 'Ada', teamId: 'a' }, 'p-2': { name: 'Bo', teamId: 'b' } });
  const answer = (uid: string, key: string, data: Record<string, unknown>) => db(uid).ref(`rooms/${CODE}/answers/${key}/${uid}`).set({ at: TS, ...data });
  await denied(answer('p-1', 'qfalsch', { v: 1, t: 'a' }), 'Falscher Slot');
  await denied(answer('p-1', qkey, { v: 1, t: 'b' }), 'Fremdes Team');
  await denied(answer('intruder', qkey, { v: 1, t: 'a' }), 'Kein Spieler');
  await allowed(answer('p-1', qkey, { v: 1, t: 'a' }));
  await denied(answer('p-1', qkey, { v: 2, t: 'a' }), 'Zweite Antwort');
  await denied(db('p-1').ref(`rooms/${CODE}/answers/${qkey}/p-2`).set({ v: 1, t: 'a', at: TS }), 'Fremder Slot');
  await denied(db('p-2').ref(`rooms/${CODE}/answers/${qkey}/p-1`).once('value'), 'Antworten anderer sind privat');
  await allowed(db('p-1').ref(`rooms/${CODE}/answers/${qkey}/p-1`).once('value'));
  await allowed(db('host-uid').ref(`rooms/${CODE}/answers/${qkey}`).once('value'));
  // Frist abgelaufen
  const late = openQuiz(); late.timer.endsAt = Date.now() - 5000;
  await seed(late, { 'p-2': { name: 'Bo', teamId: 'b' } });
  await denied(answer('p-2', late.challenge!.questionKey!, { v: 1, t: 'b' }), 'Nach Fristende');
  // Pause
  const paused = openQuiz(); paused.paused = true;
  await seed(paused, { 'p-2': { name: 'Bo', teamId: 'b' } });
  await denied(answer('p-2', paused.challenge!.questionKey!, { v: 1, t: 'b' }), 'Während der Pause');
});

test('Buzzer: Erster gewinnt atomar, gesperrte Teams und geschlossene Runden abgewiesen', async () => {
  const state = openBuzzer();
  const bkey = state.challenge!.buzzKey!;
  await seed(state, { 'p-1': { name: 'Ada', teamId: 'a' }, 'p-2': { name: 'Bo', teamId: 'b' } });
  const buzz = (uid: string, name: string, teamId: string, key = bkey) =>
    db(uid).ref(`rooms/${CODE}/buzz/${key}/winner`).set({ uid, teamId, name, at: TS });
  await denied(buzz('p-1', 'Ada', 'b'), 'Falsches Team');
  await denied(buzz('p-1', 'Hacker', 'a'), 'Falscher Name');
  await denied(buzz('p-1', 'Ada', 'a', 'bfalsch'), 'Falscher Slot');
  const results = await Promise.allSettled([buzz('p-1', 'Ada', 'a'), buzz('p-2', 'Bo', 'b')]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1, 'Genau ein Buzzer gewinnt');
  // Gesperrtes Team
  const locked = play(openBuzzer(), { type: 'buzzer.claim', claim: { uid: 'p-1', teamId: 'a', name: 'Ada', at: clock } }, { type: 'buzzer.judge', correct: false });
  locked.timer.endsAt = Date.now() + 60_000; locked.challenge!.startsAt = Date.now() - 1000;
  await seed(locked, { 'p-1': { name: 'Ada', teamId: 'a' }, 'p-2': { name: 'Bo', teamId: 'b' } });
  await denied(buzz('p-1', 'Ada', 'a', locked.challenge!.buzzKey!), 'Team gesperrt');
  await allowed(buzz('p-2', 'Bo', 'b', locked.challenge!.buzzKey!));
});

test('Joker-Anfragen nur im offenen Fenster des eigenen Teams; Host räumt auf', async () => {
  const state = openQuiz();
  await seed(state, { 'p-1': { name: 'Ada', teamId: 'a' } });
  const request = (id: string, data: Record<string, unknown>) =>
    db('p-1').ref(`rooms/${CODE}/jokerRequests/${id}`).set({ uid: 'p-1', teamId: 'a', name: 'Ada', at: TS, ...data });
  await denied(request('req-double-1', { jokerId: 'double' }), 'Doppelkrone nur vor der Insel');
  await denied(request('req-time-xx', { jokerId: 'time', teamId: 'b' }), 'Fremdes Team');
  await allowed(request('req-time-1', { jokerId: 'time' }));
  await denied(request('req-time-1', { jokerId: 'time' }), 'Gleiche Anfrage-ID');
  await allowed(db('host-uid').ref(`rooms/${CODE}/jokerRequests/req-time-1`).remove());
});

test('Präsenz: nur eigener Eintrag; Rolle „host“ nur für den Host; TV liest nur', async () => {
  await seed(lobby());
  const presence = (uid: string, role: string, target = uid) => db(uid).ref(`rooms/${CODE}/presence/${target}`).set({ online: true, role, lastSeen: TS });
  await allowed(presence('tv-1', 'tv'));
  await denied(presence('tv-1', 'host'));
  await denied(presence('tv-1', 'tv', 'tv-2'));
  await allowed(presence('host-uid', 'host'));
  await allowed(db('tv-1').ref(`rooms/${CODE}/players`).once('value'));
  await denied(db('tv-1').ref(`rooms/${CODE}/live/answered/x`).set(1));
  await denied(db('tv-1').ref(`rooms/${CODE}/somewhere`).set(1));
});

test('Team-Icons: Host jedes Team, Mitglieder nur das eigene gemäß Richtlinie; Format- und Größengrenzen', async () => {
  const lobby = createGame(testShow, CODE, Date.now());
  await seed(lobby, { ada: { name: 'Ada', teamId: 'a' }, ben: { name: 'Ben', teamId: 'b' }, eve: { name: 'Eve', teamId: 'a', kicked: true } });
  const icon = (uid: string, data = 'data:image/webp;base64,' + 'A'.repeat(2000)) => ({ data, by: uid, at: TS, v: 1 });
  const path = (team: string) => `rooms/${CODE}/teamIcons/${team}`;
  await allowed(db('ada').ref(path('a')).set(icon('ada')), 'Mitglied ändert eigenes Team in der Lobby');
  await denied(db('ada').ref(path('b')).set(icon('ada')), 'Fremdes Team');
  await denied(db('eve').ref(path('a')).set(icon('eve')), 'Entfernte Spielerin');
  await denied(db('stranger').ref(path('a')).set(icon('stranger')), 'Nicht im Raum');
  await denied(db('ada').ref(path('a')).set(icon('ben')), 'Falscher Urheber');
  await denied(db('ada').ref(path('a')).set(icon('ada', 'data:image/svg+xml;base64,' + 'A'.repeat(2000))), 'SVG verboten');
  await denied(db('ada').ref(path('a')).set(icon('ada', 'data:image/webp;base64,' + 'A'.repeat(210_001))), 'Zu groß');
  await denied(db('ada').ref(path('a')).set({ ...icon('ada'), extra: 1 }), 'Zusatzfelder');
  await denied(db('ada').ref(path('c')).set(icon('ada')), 'Team existiert nicht');
  await allowed(db('host-uid').ref(path('b')).set(icon('host-uid')), 'Host ändert jedes Team');
  await allowed(db('ben').ref(path('a')).once('value'), 'Alle Angemeldeten lesen');
  await denied(db('ada').ref(`rooms/${CODE}/settings/iconPolicy`).set('members'), 'Nur der Host setzt die Richtlinie');
  // Nach der Lobby: Standardrichtlinie „nur Lobby“ sperrt Mitglieder, Host bleibt berechtigt.
  await env.withSecurityRulesDisabled(async context => { await context.database().ref(`rooms/${CODE}/public/phase`).set('WORLD_MAP'); });
  await denied(db('ada').ref(path('a')).set(icon('ada')), 'Mitglied nach der Lobby (Standard)');
  await allowed(db('host-uid').ref(path('a')).remove(), 'Host entfernt Foto');
  await allowed(db('host-uid').ref(`rooms/${CODE}/settings/iconPolicy`).set('members'), 'Host erlaubt Änderungen jederzeit');
  await allowed(db('ada').ref(path('a')).set(icon('ada')), 'Mitglied mit Richtlinie „jederzeit“');
  await allowed(db('ada').ref(path('a')).remove(), 'Mitglied entfernt eigenes Foto');
  await allowed(db('host-uid').ref(`rooms/${CODE}/settings/iconPolicy`).set('host'), 'Nur Host');
  await denied(db('ada').ref(path('a')).set(icon('ada')), 'Richtlinie „nur Spielleitung“');
  await denied(db('host-uid').ref(`rooms/${CODE}/settings/iconPolicy`).set('alle'), 'Ungültiger Wert');
});

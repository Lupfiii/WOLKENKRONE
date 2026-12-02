// Security-Rules-Tests gegen den Firestore-Emulator: Privatsphäre, Rollenrechte, Blind Rating, Einladungen.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { DEFAULT_CRITERIA } from '../../src/core/model';

let env: RulesTestEnvironment;
const DUO = 'duo1';
const A = 'alice';
const B = 'bob';
const EVE = 'eve';
const NOW = Date.now();

const duoDoc = (members: string[]) => ({ name: 'Wir zwei', members, createdBy: A, createdAt: NOW, criteria: DEFAULT_CRITERIA, pendingCriteria: null, prefs: { challenges: true }, schemaVersion: 1 });
const entryDoc = (id: string, by = A) => ({
  id, title: 'Baked Feta Pasta', date: '2026-11-20', category: 'Hauptgericht', cuisine: 'Griechisch', origin: 'TikTok', links: [], description: '',
  ingredients: [], servings: 2, steps: [], prepMinutes: 30, totalCost: 8.5, difficulty: 2, notes: {}, memories: '', improvements: '',
  photoIds: [], coverId: null, favoriteBy: [], archived: false, ratedBy: [], expectations: {}, bucketId: null, viaRoulette: false, demo: false,
  createdBy: by, createdAt: NOW, updatedAt: NOW, updatedBy: by, schemaVersion: 1,
});
const scores = (v: number) => ({ taste: v, value: v, satiety: v, effort: v, looks: v, repeat: v });
const ratingDoc = (entryId: string, uid: string, v: number) => ({ entryId, uid, scores: scores(v), verdict: '', revealed: false, submittedAt: NOW });

const db = (uid: string | null): Firestore => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore()) as unknown as Firestore;

async function seed(members = [A, B]) {
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(f, 'duos', DUO), duoDoc(members));
    await setDoc(doc(f, 'duos', DUO, 'entries', 'e1'), entryDoc('e1'));
  });
}

/** Bewertung abgeben wie die App: Rating anlegen + eigene uid in ratedBy (atomar). */
async function submit(uid: string, entryId: string, v: number) {
  const f = db(uid);
  const batch = writeBatch(f);
  batch.set(doc(f, 'duos', DUO, 'ratings', `${entryId}_${uid}`), ratingDoc(entryId, uid, v));
  batch.update(doc(f, 'duos', DUO, 'entries', entryId), { ratedBy: arrayUnion(uid), updatedAt: Date.now(), updatedBy: uid });
  return batch.commit();
}

async function reveal(uid: string, entryId: string) {
  const f = db(uid);
  const batch = writeBatch(f);
  batch.update(doc(f, 'duos', DUO, 'ratings', `${entryId}_${A}`), { revealed: true });
  batch.update(doc(f, 'duos', DUO, 'ratings', `${entryId}_${B}`), { revealed: true });
  return batch.commit();
}

beforeAll(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8180').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-food-duo',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8'), host, port: Number(port) },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => env.clearFirestore());

describe('Privatsphäre', () => {
  it('Nicht angemeldete und Fremde sehen nichts', async () => {
    await seed();
    await assertFails(getDoc(doc(db(null), 'duos', DUO)));
    await assertFails(getDoc(doc(db(EVE), 'duos', DUO)));
    await assertFails(getDoc(doc(db(EVE), 'duos', DUO, 'entries', 'e1')));
    await assertFails(getDocs(collection(db(EVE), 'duos', DUO, 'entries')));
    await assertFails(setDoc(doc(db(EVE), 'duos', DUO, 'entries', 'x'), entryDoc('x', EVE)));
    await assertFails(getDocs(collection(db(EVE), 'invites')));
    await assertFails(getDoc(doc(db(EVE), 'users', A)));
  });

  it('Mitglieder lesen und schreiben gemeinsame Daten', async () => {
    await seed();
    await assertSucceeds(getDoc(doc(db(B), 'duos', DUO)));
    await assertSucceeds(getDocs(collection(db(B), 'duos', DUO, 'entries')));
    await assertSucceeds(setDoc(doc(db(B), 'duos', DUO, 'entries', 'e2'), entryDoc('e2', B)));
    await assertSucceeds(updateDoc(doc(db(B), 'duos', DUO, 'entries', 'e1'), { title: 'Feta Pasta 2.0', updatedBy: B, updatedAt: Date.now() }));
  });

  it('Einträge: keine fremde Urheberschaft, keine erfundenen Bewertungen, keine ungültigen Daten', async () => {
    await seed();
    await assertFails(setDoc(doc(db(B), 'duos', DUO, 'entries', 'e3'), entryDoc('e3', A))); // als A ausgeben
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'entries', 'e4'), { ...entryDoc('e4'), ratedBy: [A, B] }));
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'entries', 'e5'), { ...entryDoc('e5'), title: '' }));
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'entries', 'e6'), { ...entryDoc('e6'), servings: 0 }));
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'entries', 'e7'), { ...entryDoc('e7'), isAdmin: true }));
    // ratedBy darf man nicht ohne eigene Bewertung setzen
    await assertFails(updateDoc(doc(db(A), 'duos', DUO, 'entries', 'e1'), { ratedBy: [A], updatedBy: A, updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db(A), 'duos', DUO, 'entries', 'e1'), { ratedBy: [B], updatedBy: A, updatedAt: Date.now() }));
  });

  it('Persönliche Felder darf nur die Person selbst ändern', async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(db(A), 'duos', DUO, 'entries', 'e1'), { [`notes.${A}`]: 'mehr Chili', favoriteBy: [A], updatedBy: A, updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db(B), 'duos', DUO, 'entries', 'e1'), { [`notes.${A}`]: 'gefälscht', updatedBy: B, updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db(B), 'duos', DUO, 'entries', 'e1'), { favoriteBy: [], updatedBy: B, updatedAt: Date.now() }));
    await assertSucceeds(updateDoc(doc(db(B), 'duos', DUO, 'entries', 'e1'), { favoriteBy: [A, B], [`expectations.${B}`]: 7, updatedBy: B, updatedAt: Date.now() }));
  });
});

describe('Blind Rating', () => {
  it('Fremde Bewertung bleibt bis zur eigenen Abgabe verborgen und wird danach enthüllt', async () => {
    await seed();
    await assertSucceeds(submit(A, 'e1', 9));
    // B kann A's Bewertung weder direkt noch per Abfrage lesen
    await assertFails(getDoc(doc(db(B), 'duos', DUO, 'ratings', `e1_${A}`)));
    await assertFails(getDocs(collection(db(B), 'duos', DUO, 'ratings')));
    await assertSucceeds(getDocs(query(collection(db(B), 'duos', DUO, 'ratings'), where('revealed', '==', true))));
    await assertSucceeds(getDocs(query(collection(db(A), 'duos', DUO, 'ratings'), where('uid', '==', A))));
    // Vorzeitige Enthüllung ist unmöglich
    await assertFails(updateDoc(doc(db(B), 'duos', DUO, 'ratings', `e1_${A}`), { revealed: true }));
    await assertFails(updateDoc(doc(db(A), 'duos', DUO, 'ratings', `e1_${A}`), { revealed: true }));
    // B gibt ab → Enthüllung erlaubt
    await assertSucceeds(submit(B, 'e1', 6));
    await assertFails(getDoc(doc(db(B), 'duos', DUO, 'ratings', `e1_${A}`))); // noch nicht enthüllt
    await assertSucceeds(reveal(B, 'e1'));
    await assertSucceeds(getDoc(doc(db(B), 'duos', DUO, 'ratings', `e1_${A}`)));
    await assertSucceeds(getDoc(doc(db(A), 'duos', DUO, 'ratings', `e1_${B}`)));
  });

  it('Punkte sind nach der Enthüllung eingefroren, das Fazit bleibt editierbar', async () => {
    await seed();
    await submit(A, 'e1', 9);
    await assertSucceeds(updateDoc(doc(db(A), 'duos', DUO, 'ratings', `e1_${A}`), { scores: scores(8), updatedAt: Date.now() }));
    await submit(B, 'e1', 6);
    await reveal(A, 'e1');
    await assertFails(updateDoc(doc(db(A), 'duos', DUO, 'ratings', `e1_${A}`), { scores: scores(2), updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db(A), 'duos', DUO, 'ratings', `e1_${A}`), { revealed: false }));
    await assertSucceeds(updateDoc(doc(db(A), 'duos', DUO, 'ratings', `e1_${A}`), { verdict: 'Würde ich sofort wieder machen', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db(B), 'duos', DUO, 'ratings', `e1_${A}`), { verdict: 'gefälscht', updatedAt: Date.now() }));
  });

  it('Bewertungen nur für sich selbst, im gültigen Bereich und nur einmal pro Eintrag', async () => {
    await seed();
    const f = db(A);
    await assertFails(setDoc(doc(f, 'duos', DUO, 'ratings', `e1_${B}`), ratingDoc('e1', B, 5)));
    await assertFails(setDoc(doc(f, 'duos', DUO, 'ratings', `e1_${A}`), { ...ratingDoc('e1', A, 5), revealed: true }));
    await assertFails(setDoc(doc(f, 'duos', DUO, 'ratings', `e1_${A}`), ratingDoc('e1', A, 11)));
    await assertFails(setDoc(doc(f, 'duos', DUO, 'ratings', `e1_${A}`), { ...ratingDoc('e1', A, 5), scores: { taste: -1 } }));
    await assertFails(setDoc(doc(f, 'duos', DUO, 'ratings', `nope_${A}`), ratingDoc('nope', A, 5))); // Eintrag fehlt
    await assertFails(setDoc(doc(db(EVE), 'duos', DUO, 'ratings', `e1_${EVE}`), ratingDoc('e1', EVE, 5)));
    await assertSucceeds(submit(A, 'e1', 5));
    // Erneute Abgabe vor der Enthüllung = Korrektur der eigenen Punkte (ratedBy bleibt eindeutig)
    await assertSucceeds(submit(A, 'e1', 6));
    let e: { ratedBy?: string[] } | undefined;
    await env.withSecurityRulesDisabled(async ctx => {
      e = (await getDoc(doc(ctx.firestore() as unknown as Firestore, 'duos', DUO, 'entries', 'e1'))).data();
    });
    if (JSON.stringify(e?.ratedBy) !== JSON.stringify([A])) throw new Error('ratedBy nicht eindeutig');
  });

  it('Fremde, nicht enthüllte Bewertung kann nur zusammen mit dem Eintrag gelöscht werden', async () => {
    await seed();
    await submit(A, 'e1', 5);
    await assertFails(deleteDoc(doc(db(B), 'duos', DUO, 'ratings', `e1_${A}`)));
    const f = db(B);
    const batch = writeBatch(f);
    batch.delete(doc(f, 'duos', DUO, 'entries', 'e1'));
    batch.delete(doc(f, 'duos', DUO, 'ratings', `e1_${A}`));
    batch.delete(doc(f, 'duos', DUO, 'ratings', `e1_${B}`));
    await assertSucceeds(batch.commit());
  });
});

describe('Duo, Einladungen und Gewichtung', () => {
  const invite = (duoId = DUO, expiresAt = Date.now() + 86_400_000) => ({ duoId, duoName: 'Wir zwei', inviterName: 'Alice', createdBy: A, createdAt: Date.now(), expiresAt });
  const CODE = 'ABCD2345EFGH';

  async function join(uid: string, code: string) {
    const f = db(uid);
    const batch = writeBatch(f);
    batch.update(doc(f, 'duos', DUO), { members: arrayUnion(uid), joinedVia: code, updatedAt: Date.now() });
    batch.set(doc(f, 'users', uid), { duoId: DUO, lastSeenVersion: '1.0.0' });
    batch.set(doc(f, 'duos', DUO, 'members', uid), { uid, displayName: 'Bob', avatar: null, accent: '#7C8A4A', joinedAt: Date.now() });
    batch.delete(doc(f, 'invites', code));
    return batch.commit();
  }

  it('Duo anlegen nur für sich selbst', async () => {
    const f = db(A);
    await assertFails(setDoc(doc(f, 'duos', 'd2'), { ...duoDoc([A, B]) }));
    await assertFails(setDoc(doc(f, 'duos', 'd2'), { ...duoDoc([B]), createdBy: B }));
    const batch = writeBatch(f);
    batch.set(doc(f, 'duos', 'd2'), duoDoc([A]));
    batch.set(doc(f, 'users', A), { duoId: 'd2', lastSeenVersion: null });
    batch.set(doc(f, 'duos', 'd2', 'members', A), { uid: A, displayName: 'Alice', avatar: null, accent: '#C65D3B', joinedAt: Date.now() });
    await assertSucceeds(batch.commit());
    // users-Dokument darf nicht auf fremde Duos zeigen
    await assertFails(setDoc(doc(db(EVE), 'users', EVE), { duoId: 'd2' }));
  });

  it('Einladung: gültiger Code → genau ein Beitritt; Liste nicht abrufbar; abgelaufen/falsch → abgelehnt', async () => {
    await seed([A]);
    await assertFails(setDoc(doc(db(A), 'invites', 'abc'), invite())); // ungültiges Format
    await assertFails(setDoc(doc(db(EVE), 'invites', CODE), { ...invite(), createdBy: EVE })); // kein Mitglied
    await assertFails(setDoc(doc(db(A), 'invites', CODE), invite(DUO, Date.now() + 30 * 86_400_000))); // zu lange gültig
    await assertSucceeds(setDoc(doc(db(A), 'invites', CODE), invite()));
    await assertFails(getDocs(collection(db(B), 'invites')));
    await assertSucceeds(getDoc(doc(db(B), 'invites', CODE)));
    await assertFails(join(B, 'WRONG2345678'));
    await assertSucceeds(join(B, CODE));
    await assertSucceeds(getDoc(doc(db(B), 'duos', DUO)));
    // Dritte Person kann nicht beitreten (auch nicht mit neuem Code, da Duo voll)
    await assertFails(setDoc(doc(db(A), 'invites', 'ZZZZ2345EFGH'), invite()));
    await assertFails(join(EVE, CODE));
  });

  it('Abgelaufene Einladung wird abgelehnt', async () => {
    await seed([A]);
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'invites', CODE), invite(DUO, Date.now() - 1000));
    });
    await assertFails(join(B, CODE));
  });

  it('Mitglieder können sich nicht gegenseitig entfernen, nur selbst austreten', async () => {
    await seed();
    await assertFails(updateDoc(doc(db(A), 'duos', DUO), { members: [A], updatedAt: Date.now() }));
    await assertSucceeds(updateDoc(doc(db(B), 'duos', DUO), { members: [A], updatedAt: Date.now() }));
  });

  it('Gewichtung: Vorschlag des einen, Bestätigung durch den anderen', async () => {
    await seed();
    const changed = DEFAULT_CRITERIA.map(c => (c.id === 'taste' ? { ...c, weight: 50 } : c));
    await assertFails(updateDoc(doc(db(A), 'duos', DUO), { criteria: changed, updatedAt: Date.now(), updatedBy: A }));
    await assertSucceeds(updateDoc(doc(db(A), 'duos', DUO), { pendingCriteria: { by: A, at: Date.now(), criteria: changed }, updatedAt: Date.now(), updatedBy: A }));
    await assertFails(updateDoc(doc(db(A), 'duos', DUO), { criteria: changed, pendingCriteria: null, updatedAt: Date.now(), updatedBy: A })); // sich selbst bestätigen
    await assertFails(updateDoc(doc(db(B), 'duos', DUO), { pendingCriteria: { by: A, at: Date.now(), criteria: DEFAULT_CRITERIA }, updatedAt: Date.now(), updatedBy: B }));
    await assertSucceeds(updateDoc(doc(db(B), 'duos', DUO), { criteria: changed, pendingCriteria: null, updatedAt: Date.now(), updatedBy: B }));
  });
});

describe('Bilder, Bucketlist, Einkaufsliste', () => {
  it('Bilder: nur gültige, nicht zu große Base64-Daten; unveränderlich', async () => {
    await seed();
    const ok = { data: 'QUJD', mime: 'image/jpeg', w: 10, h: 10, createdBy: A, createdAt: Date.now() };
    await assertSucceeds(setDoc(doc(db(A), 'duos', DUO, 'images', 'img1'), ok));
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'images', 'img2'), { ...ok, mime: 'text/html' }));
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'images', 'img3'), { ...ok, data: '<script>' }));
    await assertFails(setDoc(doc(db(A), 'duos', DUO, 'images', 'img4'), { ...ok, data: 'A'.repeat(1_000_004) }));
    await assertFails(setDoc(doc(db(EVE), 'duos', DUO, 'images', 'img5'), { ...ok, createdBy: EVE }));
    await assertFails(updateDoc(doc(db(A), 'duos', DUO, 'images', 'img1'), { w: 20 }));
    await assertFails(getDoc(doc(db(EVE), 'duos', DUO, 'images', 'img1')));
  });

  it('Bucketlist-Vorfreude ist persönlich; Einkaufsliste gemeinsam', async () => {
    await seed();
    const item = { id: 'b1', title: 'Cloud Bread', photoId: null, recipeUrl: null, socialUrl: 'https://www.tiktok.com/@x/video/1', estCost: 4, prepMinutes: 30, ingredients: [], servings: 2, priority: 2, category: 'Backen', cuisine: '', origin: 'TikTok', excitement: { [A]: 5 }, plannedDate: null, status: 'discovered', entryId: null, notes: '', demo: false, createdBy: A, createdAt: Date.now(), updatedAt: Date.now() };
    await assertSucceeds(setDoc(doc(db(A), 'duos', DUO, 'bucket', 'b1'), item));
    await assertFails(updateDoc(doc(db(B), 'duos', DUO, 'bucket', 'b1'), { [`excitement.${A}`]: 0, updatedAt: Date.now() }));
    await assertSucceeds(updateDoc(doc(db(B), 'duos', DUO, 'bucket', 'b1'), { [`excitement.${B}`]: 4, status: 'planned', updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db(B), 'duos', DUO, 'bucket', 'b1'), { status: 'gestohlen', updatedAt: Date.now() }));
    const s = { id: 's1', name: 'Feta', key: 'feta', qty: 200, unit: 'g', group: 'Kühlregal', checked: false, have: false, estCost: 2, sources: [], createdBy: B, createdAt: Date.now(), updatedAt: Date.now() };
    await assertSucceeds(setDoc(doc(db(B), 'duos', DUO, 'shopping', 's1'), s));
    await assertSucceeds(updateDoc(doc(db(A), 'duos', DUO, 'shopping', 's1'), { checked: true, updatedAt: Date.now() }));
    await assertFails(setDoc(doc(db(EVE), 'duos', DUO, 'shopping', 's2'), { ...s, id: 's2', createdBy: EVE }));
  });
});

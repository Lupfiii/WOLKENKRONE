// Schreiboperationen. Validierung mit den gemeinsamen Schemas vor jedem Schreiben; Berechtigung prüfen die Rules.
// Offline-fähig: Schreibvorgänge landen sofort im lokalen Cache und werden später synchronisiert.
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
} from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type WriteBatch,
} from 'firebase/firestore';
import { DEFAULT_CATEGORIES, DEFAULT_CRITERIA, SCHEMA_VERSION, bucketSchema, entrySchema, firstIssue, memberSchema, newId, shoppingSchema, todayIso, type BucketInput, type BucketItem, type Criterion, type Entry, type EntryInput, type Member } from '../core/model';
import { generateInviteCode, INVITE_TTL_MS, normalizeInviteCode } from '../core/misc';
import { guessGroup, ingredientKey, planMerge, type ShoppingAddition } from '../core/shopping';
import { getFirebase } from './firebase';
import { forgetImages } from './images';
import { getState } from './store';
import { toast } from '../ui/toast';

// ───────────── Hilfen ─────────────
function ctx() {
  const s = getState();
  const uid = s.user?.uid;
  const duoId = s.duo?.id;
  if (!uid) throw new Error('Nicht angemeldet');
  if (!duoId) throw new Error('Kein Duo-Bereich aktiv');
  return { uid, duoId, db: getFirebase().db };
}
const dref = (duoId: string, ...path: string[]) => doc(getFirebase().db, 'duos', duoId, ...path) as DocumentReference;

export function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
    'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto – bitte anmelden.',
    'auth/weak-password': 'Das Passwort braucht mindestens 8 Zeichen.',
    'auth/password-does-not-meet-requirements': 'Das Passwort erfüllt die Anforderungen nicht (mind. 8 Zeichen).',
    'auth/invalid-credential': 'E-Mail oder Passwort stimmen nicht.',
    'auth/wrong-password': 'E-Mail oder Passwort stimmen nicht.',
    'auth/user-not-found': 'E-Mail oder Passwort stimmen nicht.',
    'auth/too-many-requests': 'Zu viele Versuche – bitte kurz warten.',
    'auth/network-request-failed': 'Keine Verbindung. Bitte prüfe dein Internet.',
    'auth/requires-recent-login': 'Bitte bestätige dein Passwort erneut.',
    'permission-denied': 'Dafür fehlt die Berechtigung.',
    unavailable: 'Gerade offline – die Änderung wird später synchronisiert.',
    'deadline-exceeded': 'Zeitüberschreitung – bitte erneut versuchen.',
    'resource-exhausted': 'Das kostenlose Tageskontingent ist erschöpft. Morgen geht es weiter.',
  };
  if (map[code]) return map[code]!;
  if (e instanceof Error && e.message && !e.message.startsWith('Firebase')) return e.message;
  return 'Etwas ist schiefgelaufen. Bitte versuche es erneut.';
}

/** Schreibt im Hintergrund (offline-fähig); Fehler erscheinen als Hinweis statt die Oberfläche zu blockieren. */
function background(p: Promise<unknown>, label: string) {
  p.catch(e => {
    console.error(label, e);
    toast(`${label}: ${friendlyError(e)}`, 'error');
  });
}

function withTimeout<T>(p: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(Object.assign(new Error('Keine Verbindung – dieser Schritt braucht Internet.'), { code: 'x' })), ms))]);
}

// ───────────── Konto ─────────────
export async function signUp(email: string, password: string) {
  if (password.length < 8) throw Object.assign(new Error(), { code: 'auth/weak-password' });
  await createUserWithEmailAndPassword(getFirebase().auth, email.trim(), password);
}
export async function signIn(email: string, password: string) {
  await signInWithEmailAndPassword(getFirebase().auth, email.trim(), password);
}
export async function resetPassword(email: string) {
  await sendPasswordResetEmail(getFirebase().auth, email.trim());
}
export async function signOut() {
  await fbSignOut(getFirebase().auth);
}

export interface ProfileInput {
  displayName: string;
  avatar: string | null;
  accent: string;
}

function memberDoc(uid: string, p: ProfileInput, joinedAt = Date.now()): Member {
  const parsed = memberSchema.safeParse({ uid, ...p, joinedAt });
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  return parsed.data;
}

export async function createDuo(duoName: string, profile: ProfileInput): Promise<string> {
  const uid = getState().user?.uid;
  if (!uid) throw new Error('Nicht angemeldet');
  const name = duoName.trim();
  if (!name || name.length > 40) throw new Error('Bitte gib eurem Duo einen Namen (max. 40 Zeichen).');
  const { db } = getFirebase();
  const duoId = newId(20);
  const batch = writeBatch(db);
  batch.set(doc(db, 'duos', duoId), {
    name,
    members: [uid],
    createdBy: uid,
    createdAt: Date.now(),
    criteria: DEFAULT_CRITERIA,
    pendingCriteria: null,
    prefs: { challenges: true, categories: [...DEFAULT_CATEGORIES] },
    schemaVersion: SCHEMA_VERSION,
  });
  batch.set(doc(db, 'duos', duoId, 'members', uid), memberDoc(uid, profile));
  batch.set(doc(db, 'users', uid), { duoId, lastSeenVersion: __APP_VERSION__, createdAt: Date.now() });
  await withTimeout(batch.commit());
  return duoId;
}

export async function createInvite(): Promise<{ code: string; expiresAt: number }> {
  const { uid, duoId, db } = ctx();
  const s = getState();
  const me = s.members.find(m => m.uid === uid);
  const code = generateInviteCode();
  const expiresAt = Date.now() + INVITE_TTL_MS;
  await withTimeout(
    setDoc(doc(db, 'invites', code), { duoId, duoName: s.duo!.name, inviterName: me?.displayName ?? 'Dein Partner', createdBy: uid, createdAt: Date.now(), expiresAt }),
  );
  return { code, expiresAt };
}

export async function lookupInvite(input: string): Promise<{ code: string; duoId: string; duoName: string; inviterName: string }> {
  const code = normalizeInviteCode(input);
  if (!code) throw new Error('Der Code hat das falsche Format (12 Zeichen, z. B. ABCD-EFGH-2345).');
  const snap = await withTimeout(getDoc(doc(getFirebase().db, 'invites', code)));
  const d = snap.data();
  if (!snap.exists() || !d || typeof d.duoId !== 'string') throw new Error('Diese Einladung gibt es nicht (mehr). Bitte einen neuen Code anfordern.');
  if (typeof d.expiresAt !== 'number' || d.expiresAt < Date.now()) throw new Error('Diese Einladung ist abgelaufen. Bitte einen neuen Code anfordern.');
  return { code, duoId: d.duoId, duoName: String(d.duoName ?? 'Food Duo'), inviterName: String(d.inviterName ?? 'Dein Partner') };
}

export async function joinDuo(code: string, duoId: string, profile: ProfileInput) {
  const uid = getState().user?.uid;
  if (!uid) throw new Error('Nicht angemeldet');
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(db, 'duos', duoId), { members: arrayUnion(uid), joinedVia: code, updatedAt: Date.now() });
  batch.set(doc(db, 'duos', duoId, 'members', uid), memberDoc(uid, profile));
  batch.set(doc(db, 'users', uid), { duoId, lastSeenVersion: __APP_VERSION__, createdAt: Date.now() });
  batch.delete(doc(db, 'invites', code));
  try {
    await withTimeout(batch.commit());
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') throw new Error('Beitritt nicht möglich – das Duo ist bereits vollständig oder die Einladung ist ungültig.');
    throw e;
  }
}

export function updateProfile(p: Partial<ProfileInput>) {
  const { uid, duoId } = ctx();
  const current = getState().members.find(m => m.uid === uid);
  const next = memberDoc(uid, { displayName: p.displayName ?? current?.displayName ?? '', avatar: p.avatar !== undefined ? p.avatar : current?.avatar ?? null, accent: p.accent ?? current?.accent ?? '#C65D3B' }, current?.joinedAt);
  background(setDoc(dref(duoId, 'members', uid), next), 'Profil');
}

export function markVersionSeen(version: string) {
  const s = getState();
  const uid = s.user?.uid;
  if (!uid || !s.userDoc) return;
  background(updateDoc(doc(getFirebase().db, 'users', uid), { lastSeenVersion: version }), 'Version');
}

// ───────────── Duo-Einstellungen ─────────────
export function updateDuo(patch: { name?: string; prefs?: { challenges?: boolean; categories?: string[] } }) {
  const { uid, duoId } = ctx();
  const duo = getState().duo!;
  const data: DocumentData = { updatedAt: Date.now(), updatedBy: uid };
  if (patch.name !== undefined) {
    const n = patch.name.trim();
    if (!n || n.length > 40) throw new Error('Duo-Name: 1–40 Zeichen');
    data.name = n;
  }
  if (patch.prefs) data.prefs = { ...duo.prefs, ...patch.prefs };
  background(updateDoc(dref(duoId), data), 'Einstellungen');
}

export function validateCriteria(list: Criterion[]): string | null {
  if (!list.length) return 'Mindestens eine Kategorie';
  if (list.length > 12) return 'Maximal 12 Kategorien';
  if (list.some(c => !c.label.trim())) return 'Jede Kategorie braucht einen Namen';
  if (new Set(list.map(c => c.id)).size !== list.length) return 'Doppelte Kategorie';
  if (list.reduce((s, c) => s + c.weight, 0) <= 0) return 'Die Gewichtungen dürfen nicht alle 0 sein';
  return null;
}

/** Solo: sofort übernehmen. Zu zweit: als Vorschlag speichern, den der Partner bestätigt. */
export function proposeCriteria(list: Criterion[]) {
  const err = validateCriteria(list);
  if (err) throw new Error(err);
  const { uid, duoId } = ctx();
  const duo = getState().duo!;
  if (duo.members.length < 2) background(updateDoc(dref(duoId), { criteria: list, pendingCriteria: null, updatedAt: Date.now(), updatedBy: uid }), 'Gewichtung');
  else background(updateDoc(dref(duoId), { pendingCriteria: { by: uid, at: Date.now(), criteria: list }, updatedAt: Date.now(), updatedBy: uid }), 'Gewichtung');
}
export function answerCriteria(accept: boolean) {
  const { uid, duoId } = ctx();
  const pending = getState().duo?.pendingCriteria;
  if (!pending) return;
  background(updateDoc(dref(duoId), accept ? { criteria: pending.criteria, pendingCriteria: null, updatedAt: Date.now(), updatedBy: uid } : { pendingCriteria: null, updatedAt: Date.now(), updatedBy: uid }), 'Gewichtung');
}

// ───────────── Einträge ─────────────
export type EntryDraft = Omit<EntryInput, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'updatedBy' | 'ratedBy' | 'favoriteBy' | 'schemaVersion'> & {
  favoriteBy?: string[];
};

export function buildEntry(draft: EntryDraft, id = newId(20)): Entry {
  const { uid } = ctx();
  const now = Date.now();
  const parsed = entrySchema.safeParse({ ...draft, id, ratedBy: [], favoriteBy: draft.favoriteBy ?? [], createdBy: uid, createdAt: now, updatedAt: now, updatedBy: uid });
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  // Persönliche Felder beim Anlegen nur für sich selbst
  const e = parsed.data;
  e.notes = e.notes[uid] ? { [uid]: e.notes[uid]! } : {};
  e.expectations = e.expectations[uid] != null ? { [uid]: e.expectations[uid]! } : {};
  e.favoriteBy = e.favoriteBy.filter(f => f === uid);
  if (e.coverId && !e.photoIds.includes(e.coverId)) e.coverId = null;
  return e;
}

export function createEntry(draft: EntryDraft, extra?: { bucket?: BucketItem }): string {
  const { duoId, db } = ctx();
  const entry = buildEntry(draft);
  const batch = writeBatch(db);
  batch.set(dref(duoId, 'entries', entry.id), entry);
  if (extra?.bucket) batch.update(dref(duoId, 'bucket', extra.bucket.id), { status: 'tried', entryId: entry.id, updatedAt: Date.now() });
  background(batch.commit(), 'Eintrag speichern');
  return entry.id;
}

/** Speichert nur geänderte Felder – gleichzeitige Änderungen des Partners an anderen Feldern bleiben erhalten. */
export function updateEntry(original: Entry, draft: EntryDraft) {
  const { uid, duoId } = ctx();
  const merged = entrySchema.safeParse({ ...original, ...draft, notes: { ...original.notes, ...(draft.notes ?? {}) }, expectations: { ...original.expectations, ...(draft.expectations ?? {}) }, updatedAt: Date.now(), updatedBy: uid });
  if (!merged.success) throw new Error(firstIssue(merged.error));
  const next = merged.data;
  const patch: DocumentData = {};
  for (const key of Object.keys(next) as (keyof Entry)[]) {
    if (['id', 'createdBy', 'createdAt', 'ratedBy', 'favoriteBy', 'notes', 'expectations'].includes(key)) continue;
    if (JSON.stringify(next[key]) !== JSON.stringify(original[key])) patch[key] = next[key];
  }
  if (next.notes[uid] !== original.notes[uid]) patch[`notes.${uid}`] = next.notes[uid] ?? deleteField();
  if (next.expectations[uid] !== original.expectations[uid]) patch[`expectations.${uid}`] = next.expectations[uid] ?? deleteField();
  if (next.coverId && !next.photoIds.includes(next.coverId)) patch.coverId = null;
  patch.updatedAt = next.updatedAt;
  patch.updatedBy = uid;
  background(updateDoc(dref(duoId, 'entries', original.id), patch), 'Eintrag aktualisieren');
  const removed = original.photoIds.filter(p => !next.photoIds.includes(p));
  if (removed.length) deleteImages(removed);
}

export function patchEntry(id: string, patch: DocumentData, label = 'Eintrag') {
  const { uid, duoId } = ctx();
  background(updateDoc(dref(duoId, 'entries', id), { ...patch, updatedAt: Date.now(), updatedBy: uid }), label);
}

export function toggleFavorite(entry: Entry) {
  const { uid } = ctx();
  const fav = entry.favoriteBy.includes(uid) ? entry.favoriteBy.filter(f => f !== uid) : [...entry.favoriteBy, uid];
  patchEntry(entry.id, { favoriteBy: fav }, 'Favorit');
}

export function duplicateEntry(entry: Entry): string {
  const { uid } = ctx();
  // Fotos werden referenziert (unveränderlich) – kein doppelter Speicherverbrauch.
  return createEntry({
    ...entry,
    title: `${entry.title} (Kopie)`.slice(0, 120),
    date: todayIso(),
    notes: entry.notes[uid] ? { [uid]: entry.notes[uid]! } : {},
    expectations: {},
    favoriteBy: [],
    archived: false,
    bucketId: null,
    viaRoulette: false,
    demo: false,
  });
}

export function deleteEntry(entry: Entry) {
  const { duoId, db } = ctx();
  const s = getState();
  const batch = writeBatch(db);
  batch.delete(dref(duoId, 'entries', entry.id));
  for (const m of s.duo!.members) batch.delete(dref(duoId, 'ratings', `${entry.id}_${m}`));
  // Bucketlist-Verknüpfung lösen
  for (const b of s.bucket.filter(b => b.entryId === entry.id)) batch.update(dref(duoId, 'bucket', b.id), { entryId: null, status: 'planned', updatedAt: Date.now() });
  background(batch.commit(), 'Löschen');
  // Fotos nur löschen, wenn kein anderer Eintrag (z. B. Duplikat) sie nutzt
  const used = new Set(s.entries.filter(e => e.id !== entry.id).flatMap(e => e.photoIds));
  for (const b of s.bucket) if (b.photoId) used.add(b.photoId);
  deleteImages(entry.photoIds.filter(p => !used.has(p)));
}

export function deleteImages(ids: string[]) {
  if (!ids.length) return;
  const { duoId, db } = ctx();
  const s = getState();
  const stillUsed = new Set([...s.entries.flatMap(e => e.photoIds), ...s.bucket.map(b => b.photoId).filter(Boolean) as string[]]);
  const batch = writeBatch(db);
  const gone = ids.filter(id => !stillUsed.has(id));
  for (const id of gone) {
    batch.delete(dref(duoId, 'images', id));
    batch.delete(dref(duoId, 'images', `${id}_t`));
  }
  if (gone.length) {
    background(batch.commit(), 'Fotos löschen');
    forgetImages(duoId, gone);
  }
}

// ───────────── Bewertungen ─────────────
export function submitRating(entryId: string, scores: Record<string, number>, verdict: string) {
  const { uid, duoId, db } = ctx();
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(scores)) if (Number.isFinite(v)) clean[k] = Math.min(10, Math.max(0, Math.round(v * 2) / 2));
  if (!Object.keys(clean).length) throw new Error('Bitte mindestens eine Kategorie bewerten.');
  const existing = getState().ratings.find(r => r.entryId === entryId && r.uid === uid);
  if (existing?.revealed) throw new Error('Nach der Enthüllung sind die Punkte fest.');
  const batch = writeBatch(db);
  const now = Date.now();
  batch.set(dref(duoId, 'ratings', `${entryId}_${uid}`), { entryId, uid, scores: clean, verdict: verdict.slice(0, 600), revealed: false, submittedAt: existing?.submittedAt ?? now, updatedAt: now });
  batch.update(dref(duoId, 'entries', entryId), { ratedBy: arrayUnion(uid), updatedAt: now, updatedBy: uid });
  background(batch.commit(), 'Bewertung');
}

export function setVerdict(entryId: string, verdict: string) {
  const { uid, duoId } = ctx();
  background(updateDoc(dref(duoId, 'ratings', `${entryId}_${uid}`), { verdict: verdict.slice(0, 600), updatedAt: Date.now() }), 'Fazit');
}

const revealAttempts = new Set<string>();
/** Enthüllung: von beiden Clients ausgelöst, sobald beide abgegeben haben. Die Rules prüfen die Bedingung. */
export function revealIfReady() {
  const s = getState();
  const uid = s.user?.uid;
  const duo = s.duo;
  if (!uid || !duo || duo.members.length < 2 || !s.online) return;
  for (const e of s.entries) {
    if (e.ratedBy.length < 2 || !duo.members.every(m => e.ratedBy.includes(m))) continue;
    const mine = s.ratings.find(r => r.entryId === e.id && r.uid === uid);
    if (!mine || mine.revealed) continue;
    const key = `${e.id}:${e.updatedAt}`;
    if (revealAttempts.has(key)) continue;
    revealAttempts.add(key);
    const { db } = getFirebase();
    const batch = writeBatch(db);
    for (const m of duo.members) batch.update(dref(duo.id, 'ratings', `${e.id}_${m}`), { revealed: true });
    batch.commit().catch(err => console.warn('Enthüllung noch nicht möglich', err?.code));
  }
}

// ───────────── Bucketlist ─────────────
export type BucketDraft = Omit<BucketInput, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;
export function saveBucket(draft: BucketDraft, original?: BucketItem): string {
  const { uid, duoId } = ctx();
  const now = Date.now();
  const id = original?.id ?? newId(20);
  const excitement = { ...(original?.excitement ?? {}), ...(draft.excitement ?? {}) };
  const parsed = bucketSchema.safeParse({ ...original, ...draft, excitement, id, createdBy: original?.createdBy ?? uid, createdAt: original?.createdAt ?? now, updatedAt: now });
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const item = parsed.data;
  if (!original) {
    item.excitement = item.excitement[uid] != null ? { [uid]: item.excitement[uid]! } : {};
    background(setDoc(dref(duoId, 'bucket', id), item), 'Bucketlist');
  } else {
    const patch: DocumentData = {};
    for (const key of Object.keys(item) as (keyof BucketItem)[]) {
      if (['id', 'createdBy', 'createdAt', 'excitement'].includes(key)) continue;
      if (JSON.stringify(item[key]) !== JSON.stringify(original[key])) patch[key] = item[key];
    }
    if (item.excitement[uid] !== original.excitement[uid]) patch[`excitement.${uid}`] = item.excitement[uid] ?? deleteField();
    patch.updatedAt = now;
    background(updateDoc(dref(duoId, 'bucket', id), patch), 'Bucketlist');
    if (original.photoId && original.photoId !== item.photoId) deleteImages([original.photoId]);
  }
  return id;
}
export function patchBucket(id: string, patch: DocumentData) {
  const { duoId } = ctx();
  background(updateDoc(dref(duoId, 'bucket', id), { ...patch, updatedAt: Date.now() }), 'Bucketlist');
}
export function setExcitement(id: string, value: number) {
  const { uid } = ctx();
  patchBucket(id, { [`excitement.${uid}`]: Math.max(0, Math.min(5, Math.round(value))) });
}
export function deleteBucket(item: BucketItem) {
  const { duoId } = ctx();
  background(deleteDoc(dref(duoId, 'bucket', item.id)), 'Bucketlist');
  if (item.photoId && !item.entryId) deleteImages([item.photoId]);
}

// ───────────── Einkaufsliste ─────────────
function shoppingDoc(add: ShoppingAddition, group: string, uid: string) {
  const now = Date.now();
  const parsed = shoppingSchema.safeParse({
    id: newId(20), name: add.name, key: ingredientKey(add.name), qty: add.qty, unit: add.unit, group, checked: false, have: false,
    estCost: add.estCost, sources: add.source ? [add.source] : [], createdBy: uid, createdAt: now, updatedAt: now,
  });
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  return parsed.data;
}

/**
 * Fügt Zutaten hinzu und führt kompatible Positionen zusammen.
 * Online per Transaktion (liest die betroffenen Positionen frisch → keine verlorenen Mengen bei gleichzeitigen Änderungen),
 * offline per Batch auf Basis des lokalen Stands.
 */
export async function addToShopping(additions: ShoppingAddition[]): Promise<number> {
  const { uid, duoId, db } = ctx();
  const local = getState().shopping;
  const apply = (plans: ReturnType<typeof planMerge>, write: (ref: DocumentReference, data: DocumentData, create: boolean) => void) => {
    for (const p of plans) {
      if (p.kind === 'update') write(dref(duoId, 'shopping', p.id), { qty: p.qty, unit: p.unit, estCost: p.estCost, sources: p.sources.slice(0, 30), updatedAt: Date.now() }, false);
      else {
        const d = shoppingDoc(p.addition, p.group, uid);
        write(dref(duoId, 'shopping', d.id), d, true);
      }
    }
    return plans.length;
  };
  if (!getState().online) {
    const batch = writeBatch(db);
    const n = apply(planMerge(local, additions), (ref, data, create) => (create ? batch.set(ref, data) : batch.update(ref, data)));
    background(batch.commit(), 'Einkaufsliste');
    return n;
  }
  return withTimeout(
    runTransaction(db, async tx => {
      const candidates = local.filter(i => !i.checked);
      const fresh = [];
      for (const c of candidates) {
        const snap = await tx.get(dref(duoId, 'shopping', c.id));
        const parsed = snap.exists() ? shoppingSchema.safeParse({ ...snap.data(), id: snap.id }) : null;
        if (parsed?.success && !parsed.data.checked) fresh.push(parsed.data);
      }
      return apply(planMerge(fresh, additions), (ref, data, create) => (create ? tx.set(ref, data) : tx.update(ref, data)));
    }),
  );
}

export function addCustomShopping(name: string, qty: number | null, unit: string) {
  return addToShopping([{ name: name.trim(), qty, unit: unit.trim(), estCost: null, source: null }]);
}
export function patchShopping(id: string, patch: DocumentData) {
  const { duoId } = ctx();
  if (typeof patch.name === 'string') patch = { ...patch, key: ingredientKey(patch.name) };
  background(updateDoc(dref(duoId, 'shopping', id), { ...patch, updatedAt: Date.now() }), 'Einkaufsliste');
}
export function deleteShopping(ids: string[]) {
  const { duoId, db } = ctx();
  const batch = writeBatch(db);
  for (const id of ids) batch.delete(dref(duoId, 'shopping', id));
  background(batch.commit(), 'Einkaufsliste');
}
export { guessGroup };

// ───────────── Löschen / Austritt ─────────────
async function deleteCollection(duoId: string, name: string) {
  const { db } = getFirebase();
  const snap = await getDocs(collection(db, 'duos', duoId, name));
  let batch: WriteBatch = writeBatch(db);
  let n = 0;
  for (const d of snap.docs) {
    batch.delete(d.ref);
    if (++n % 400 === 0) {
      await batch.commit();
      batch = writeBatch(db);
    }
  }
  await batch.commit();
}

/** Löscht den gesamten Duo-Bereich unwiderruflich (alle Einträge, Bewertungen, Fotos, Listen, Profile). */
export async function deleteAllDuoData() {
  const { uid, duoId, db } = ctx();
  const s = getState();
  // Bewertungen: eigene + enthüllte direkt; verborgene des Partners gehen mit dem Eintrag (Rules).
  const entryIds = s.entries.map(e => e.id);
  for (let i = 0; i < entryIds.length; i += 100) {
    const batch = writeBatch(db);
    for (const id of entryIds.slice(i, i + 100)) {
      batch.delete(dref(duoId, 'entries', id));
      for (const m of s.duo!.members) batch.delete(dref(duoId, 'ratings', `${id}_${m}`));
    }
    await withTimeout(batch.commit(), 30000);
  }
  for (const name of ['bucket', 'shopping', 'images', 'members']) await withTimeout(deleteCollection(duoId, name), 60000);
  await withTimeout(deleteDoc(dref(duoId)), 15000);
  await setDoc(doc(db, 'users', uid), { duoId: null, lastSeenVersion: s.userDoc?.lastSeenVersion ?? null });
}

/** Verlässt das Duo; der Partner behält alle gemeinsamen Daten. Als letztes Mitglied wird alles gelöscht. */
export async function leaveDuo() {
  const { uid, duoId, db } = ctx();
  const s = getState();
  if ((s.duo?.members.length ?? 0) < 2) return deleteAllDuoData();
  const batch = writeBatch(db);
  batch.delete(dref(duoId, 'members', uid));
  batch.update(dref(duoId), { members: s.duo!.members.filter(m => m !== uid), updatedAt: Date.now() });
  batch.set(doc(db, 'users', uid), { duoId: null, lastSeenVersion: s.userDoc?.lastSeenVersion ?? null });
  await withTimeout(batch.commit());
}

/** Konto vollständig löschen: Duo verlassen bzw. löschen, Benutzerdokument und Login entfernen. */
export async function deleteAccount(password: string) {
  const { auth, db } = getFirebase();
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Nicht angemeldet');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  if (getState().duo) await leaveDuo();
  await deleteDoc(doc(db, 'users', user.uid));
  await deleteUser(user);
}

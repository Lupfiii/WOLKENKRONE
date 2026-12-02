// Zentraler, reaktiver App-Zustand: Auth → Benutzerdokument → Duo + Echtzeit-Abos aller gemeinsamen Sammlungen.
// Alle Netzwerkdaten werden beim Eingang mit Zod validiert.
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where, type QuerySnapshot, type Unsubscribe } from 'firebase/firestore';
import { useSyncExternalStore } from 'react';
import {
  bucketSchema,
  duoSchema,
  entrySchema,
  memberSchema,
  parseDoc,
  ratingSchema,
  shoppingSchema,
  userDocSchema,
  type BucketItem,
  type Duo,
  type Entry,
  type Member,
  type Rating,
  type ShoppingItem,
  type UserDoc,
} from '../core/model';
import { firebaseConfigured, getFirebase } from './firebase';

export interface AppState {
  authReady: boolean;
  user: { uid: string; email: string | null } | null;
  userDoc: UserDoc | null;
  userDocLoaded: boolean;
  duo: Duo | null;
  duoLoaded: boolean;
  members: Member[];
  entries: Entry[];
  ratings: Rating[];
  bucket: BucketItem[];
  shopping: ShoppingItem[];
  synced: { entries: boolean; ratings: boolean; bucket: boolean; shopping: boolean };
  online: boolean;
  pendingWrites: number;
  fromCache: boolean;
  fatal: string | null;
}

const initial: AppState = {
  authReady: !firebaseConfigured,
  user: null,
  userDoc: null,
  userDocLoaded: false,
  duo: null,
  duoLoaded: false,
  members: [],
  entries: [],
  ratings: [],
  bucket: [],
  shopping: [],
  synced: { entries: false, ratings: false, bucket: false, shopping: false },
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pendingWrites: 0,
  fromCache: false,
  fatal: null,
};

let state: AppState = initial;
const subs = new Set<() => void>();

export function getState(): AppState {
  return state;
}
export function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  subs.forEach(fn => fn());
}
function subscribe(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Ausgewählter Teilzustand (vermeidet unnötige Renders nicht vollständig, hält Komponenten aber schlank). */
export function useApp<T>(select: (s: AppState) => T): T {
  return select(useSyncExternalStore(subscribe, getState, getState));
}

// ───────────── Abonnements ─────────────
let userUnsub: Unsubscribe | null = null;
let duoUnsubs: Unsubscribe[] = [];
let currentDuoId: string | null = null;
const reactors = new Set<(s: AppState) => void>();

/** Reaktionen auf Datenänderungen (z. B. automatische Enthüllung), außerhalb von React. */
export function onData(fn: (s: AppState) => void) {
  reactors.add(fn);
  return () => reactors.delete(fn);
}
function notifyReactors() {
  for (const r of reactors) {
    try {
      r(state);
    } catch (e) {
      console.error(e);
    }
  }
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retries = 0;
function stopDuo() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  duoUnsubs.forEach(u => u());
  duoUnsubs = [];
  currentDuoId = null;
  setState({ duo: null, duoLoaded: false, members: [], entries: [], ratings: [], bucket: [], shopping: [], synced: { ...initial.synced } });
}

function listFrom<T>(snap: QuerySnapshot, schema: Parameters<typeof parseDoc<T>>[0], label: string, idField = true): T[] {
  const out: T[] = [];
  snap.forEach(d => {
    const data = idField ? { id: d.id, ...d.data() } : d.data();
    const parsed = parseDoc(schema, data, label);
    if (parsed) out.push(parsed);
  });
  return out;
}

let ownRatings: Rating[] = [];
let revealedRatings: Rating[] = [];
function mergeRatings() {
  const map = new Map<string, Rating>();
  for (const r of revealedRatings) map.set(`${r.entryId}_${r.uid}`, r);
  for (const r of ownRatings) map.set(`${r.entryId}_${r.uid}`, r);
  return [...map.values()];
}

function permissionLost(err: { code?: string }) {
  if (err.code !== 'permission-denied' || !currentDuoId) return;
  // Direkt nach Erstellen/Beitritt kann der Server die Mitgliedschaft noch nicht kennen (Schreibvorgang
  // unterwegs) → mit Backoff erneut abonnieren. Erst danach gilt das Duo als nicht (mehr) zugänglich.
  const duoId = currentDuoId;
  const uid = state.user?.uid;
  duoUnsubs.forEach(u => u());
  duoUnsubs = [];
  if (retryTimer) return;
  if (retries < 6 && uid) {
    retries++;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (state.userDoc?.duoId !== duoId) return;
      currentDuoId = null;
      startDuo(duoId, uid);
    }, 400 * retries);
    return;
  }
  setState({ duo: null, duoLoaded: true, members: [], entries: [], ratings: [], bucket: [], shopping: [] });
}

function startDuo(duoId: string, uid: string) {
  if (currentDuoId === duoId) return;
  stopDuo();
  currentDuoId = duoId;
  const { db } = getFirebase();
  const base = (name: string) => collection(db, 'duos', duoId, name);
  const opts = { includeMetadataChanges: false };
  duoUnsubs.push(
    onSnapshot(
      doc(db, 'duos', duoId),
      snap => {
        const duo = snap.exists() ? parseDoc(duoSchema, { id: snap.id, ...snap.data() }, 'Duo') : null;
        if (duo && !snap.metadata.fromCache) retries = 0;
        setState({ duo: duo && duo.members.includes(uid) ? duo : null, duoLoaded: true, fromCache: snap.metadata.fromCache });
        notifyReactors();
      },
      err => permissionLost(err),
    ),
    onSnapshot(base('members'), opts, snap => setState({ members: listFrom(snap, memberSchema, 'Profil', false) }), permissionLost),
    onSnapshot(
      base('entries'),
      { includeMetadataChanges: true },
      snap => {
        setState({ entries: listFrom(snap, entrySchema, 'Eintrag'), synced: { ...state.synced, entries: true }, fromCache: snap.metadata.fromCache, pendingWrites: snap.metadata.hasPendingWrites ? 1 : 0 });
        notifyReactors();
      },
      permissionLost,
    ),
    onSnapshot(
      query(base('ratings'), where('uid', '==', uid)),
      snap => {
        ownRatings = listFrom(snap, ratingSchema, 'Bewertung', false);
        setState({ ratings: mergeRatings(), synced: { ...state.synced, ratings: true } });
        notifyReactors();
      },
      permissionLost,
    ),
    onSnapshot(
      query(base('ratings'), where('revealed', '==', true)),
      snap => {
        revealedRatings = listFrom(snap, ratingSchema, 'Bewertung', false);
        setState({ ratings: mergeRatings() });
        notifyReactors();
      },
      permissionLost,
    ),
    onSnapshot(base('bucket'), opts, snap => setState({ bucket: listFrom(snap, bucketSchema, 'Bucketlist'), synced: { ...state.synced, bucket: true } }), permissionLost),
    onSnapshot(base('shopping'), opts, snap => setState({ shopping: listFrom(snap, shoppingSchema, 'Einkauf'), synced: { ...state.synced, shopping: true } }), permissionLost),
  );
}

function startUser(user: User) {
  const { db } = getFirebase();
  userUnsub?.();
  userUnsub = onSnapshot(
    doc(db, 'users', user.uid),
    snap => {
      const userDoc = snap.exists() ? parseDoc(userDocSchema, snap.data(), 'Benutzer') : null;
      setState({ userDoc, userDocLoaded: true });
      if (userDoc?.duoId) startDuo(userDoc.duoId, user.uid);
      else {
        stopDuo();
        setState({ duoLoaded: true });
      }
    },
    err => setState({ userDocLoaded: true, fatal: err.code === 'permission-denied' ? null : 'Verbindung zur Datenbank fehlgeschlagen.' }),
  );
}

let started = false;
export function startSync() {
  if (started || !firebaseConfigured) return;
  started = true;
  const { auth } = getFirebase();
  onAuthStateChanged(auth, user => {
    userUnsub?.();
    userUnsub = null;
    stopDuo();
    ownRatings = [];
    revealedRatings = [];
    if (!user) {
      setState({ ...initial, authReady: true, online: state.online });
      return;
    }
    setState({ authReady: true, user: { uid: user.uid, email: user.email }, userDoc: null, userDocLoaded: false });
    startUser(user);
  });
  window.addEventListener('online', () => setState({ online: true }));
  window.addEventListener('offline', () => setState({ online: false }));
}

// ───────────── Abgeleitete Selektoren ─────────────
export function useMe(): { uid: string; member: Member | null; partner: Member | null; partnerUid: string | null } {
  const s = useAppState();
  const uid = s.user?.uid ?? '';
  const partnerUid = s.duo?.members.find(m => m !== uid) ?? null;
  return {
    uid,
    member: s.members.find(m => m.uid === uid) ?? null,
    partner: partnerUid ? s.members.find(m => m.uid === partnerUid) ?? null : null,
    partnerUid,
  };
}

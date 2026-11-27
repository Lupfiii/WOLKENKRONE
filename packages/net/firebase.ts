// Firebase-Initialisierung (App, Auth, Realtime Database) inkl. Emulator-Anbindung und verständlicher Fehlermeldungen.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail,
  setPersistence, signInAnonymously, signInWithEmailAndPassword, signOut, type Auth, type User,
} from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { activeConfig, databaseCandidates, databaseUrlFixed, emulatorTarget, EMULATOR_PROJECT, productionConfig } from './config.js';

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Database | undefined;
let databaseUrl: string | undefined;

/** Ergebnis der Startprüfung: null = alles bereit, sonst ein Einrichtungsproblem des Firebase-Projekts. */
export type SetupProblem = 'database-missing' | null;

/** true, wenn die Startprüfung eine Datenbank fand, deren veröffentlichte Regeln nicht die der WOLKENKRONE sind. */
let foreignRules = false;
export const rulesLookUnpublished = () => foreignRules;

const DB_CACHE_KEY = `wk-db-url:${productionConfig.projectId}`;

async function probe(url: string): Promise<'ready' | 'exists' | 'missing' | 'unknown'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    // /ping ist laut WOLKENKRONE-Regeln öffentlich lesbar (200). 401 = Datenbank vorhanden, aber andere (z. B. gesperrte
    // Standard-)Regeln; 404 = keine Datenbank in dieser Region.
    const response = await fetch(`${url}/ping.json`, { signal: controller.signal, cache: 'no-store' });
    if (response.status === 404) return 'missing';
    if (response.ok) return 'ready';
    return response.status === 401 || response.status === 403 ? 'exists' : 'unknown';
  } catch {
    return 'unknown';
  } finally { clearTimeout(timer); }
}

/**
 * Muss vor dem ersten Rendern laufen: ermittelt die Region der Realtime Database (europe-west1, us-central1,
 * asia-southeast1) und erkennt ein noch nicht angelegtes Datenbank-Projekt. Ohne Netz bleibt es bei der Standard-URL.
 */
export async function prepareFirebase(): Promise<SetupProblem> {
  if (emulatorTarget() || databaseUrlFixed) return null;
  const candidates = databaseCandidates();
  try {
    const cached = localStorage.getItem(DB_CACHE_KEY);
    if (cached && candidates.includes(cached)) { databaseUrl = cached; return null; }
  } catch { /* Speicher gesperrt: ohne Cache weiter */ }
  // Nacheinander in Empfehlungsreihenfolge: im Normalfall genügt eine einzige Anfrage.
  const results: Awaited<ReturnType<typeof probe>>[] = [];
  for (const url of candidates) {
    const result = await probe(url);
    results.push(result);
    if (result === 'ready' || result === 'exists') {
      databaseUrl = url;
      foreignRules = result === 'exists';
      // Erst mit veröffentlichten Regeln merken – sonst prüft der nächste Start erneut.
      if (result === 'ready') try { localStorage.setItem(DB_CACHE_KEY, url); } catch { /* ignorieren */ }
      return null;
    }
  }
  return results.every(result => result === 'missing') ? 'database-missing' : null;
}

export function firebase() {
  if (!app) {
    app = initializeApp(activeConfig());
    auth = getAuth(app);
    db = databaseUrl ? getDatabase(app, databaseUrl) : getDatabase(app);
    const emulator = emulatorTarget();
    if (emulator) {
      connectAuthEmulator(auth, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
      connectDatabaseEmulator(db, emulator.host, emulator.dbPort);
    }
    void setPersistence(auth, browserLocalPersistence).catch(() => undefined);
  }
  return { app: app!, auth: auth!, db: db! };
}

export const isEmulator = () => emulatorTarget() !== null;

export function currentUser(): Promise<User | null> {
  const { auth } = firebase();
  return new Promise(resolve => {
    const stop = onAuthStateChanged(auth, user => { stop(); resolve(user); });
  });
}

/** Anonyme Anmeldung für Spieler und TV. Die UID bleibt pro Browser erhalten (Reconnect nach Reload). */
export async function ensureAnonymous(): Promise<User> {
  const { auth } = firebase();
  const existing = await currentUser();
  if (existing) return existing;
  return (await signInAnonymously(auth)).user;
}

export async function signInAdmin(email: string, password: string) {
  return (await signInWithEmailAndPassword(firebase().auth, email.trim(), password)).user;
}
export async function registerAdmin(email: string, password: string) {
  return (await createUserWithEmailAndPassword(firebase().auth, email.trim(), password)).user;
}
export const resetPassword = (email: string) => sendPasswordResetEmail(firebase().auth, email.trim());
export const logout = () => signOut(firebase().auth);

/**
 * Nur Emulator: schaltet die aktuelle UID als Admin frei (Owner-Token des Emulators umgeht die Regeln).
 * In Produktion unmöglich – dort wird /admins/{uid} ausschließlich in der Firebase-Konsole gesetzt.
 */
export async function grantEmulatorAdmin(uid: string) {
  const emulator = emulatorTarget();
  if (!emulator) throw new Error('Nur im Emulator-Modus verfügbar.');
  const response = await fetch(`http://${emulator.host}:${emulator.dbPort}/admins/${encodeURIComponent(uid)}.json?ns=${EMULATOR_PROJECT}-default-rtdb`, {
    method: 'PUT', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: 'true',
  });
  if (!response.ok) throw new Error('Emulator hat die Freischaltung abgelehnt.');
}

/** Übersetzt Firebase-Fehler in klare, handlungsleitende Meldungen (Deutsch). */
export function explainError(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  const message = error instanceof Error ? error.message : String(error);
  const map: Record<string, string> = {
    'auth/configuration-not-found': 'Firebase Authentication ist im Projekt noch nicht aktiviert (Konsole → Authentication → „Get started“).',
    'auth/operation-not-allowed': 'Diese Anmeldeart ist deaktiviert. In der Firebase-Konsole „Anonym“ bzw. „E-Mail/Passwort“ aktivieren.',
    'auth/admin-restricted-operation': 'Anonyme Anmeldung ist deaktiviert (Konsole → Authentication → Sign-in method → Anonymous).',
    'auth/invalid-credential': 'E-Mail oder Passwort ist falsch.',
    'auth/wrong-password': 'E-Mail oder Passwort ist falsch.',
    'auth/user-not-found': 'Kein Konto mit dieser E-Mail.',
    'auth/email-already-in-use': 'Für diese E-Mail existiert bereits ein Konto.',
    'auth/weak-password': 'Das Passwort braucht mindestens 6 Zeichen.',
    'auth/invalid-email': 'Die E-Mail-Adresse ist ungültig.',
    'auth/network-request-failed': 'Keine Verbindung zu Firebase. Internet bzw. Emulator prüfen.',
    'auth/too-many-requests': 'Zu viele Versuche. Bitte kurz warten.',
    PERMISSION_DENIED: 'Aktion abgelehnt: Die Sicherheitsregeln erlauben diesen Schritt gerade nicht.',
  };
  if (map[code]) return map[code];
  if (/permission[_ ]denied/i.test(message)) return map.PERMISSION_DENIED;
  return message || 'Unbekannter Fehler.';
}

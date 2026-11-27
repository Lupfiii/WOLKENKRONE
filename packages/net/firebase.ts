// Firebase-Initialisierung (App, Auth, Realtime Database) inkl. Emulator-Anbindung und verständlicher Fehlermeldungen.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail,
  setPersistence, signInAnonymously, signInWithEmailAndPassword, signOut, type Auth, type User,
} from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { activeConfig, emulatorTarget, EMULATOR_PROJECT } from './config.js';

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Database | undefined;

export function firebase() {
  if (!app) {
    app = initializeApp(activeConfig());
    auth = getAuth(app);
    db = getDatabase(app);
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

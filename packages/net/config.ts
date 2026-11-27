// Firebase-Konfiguration. Die Web-Konfiguration ist öffentlich (kein Geheimnis): Schutz erfolgt über Auth + Security Rules.
// Überschreibbar per Build-Variablen VITE_FIREBASE_* (z. B. als GitHub-Actions-Variablen).
// Emulator-/LAN-Modus: URL-Parameter ?emulator=<host> (z. B. 127.0.0.1 oder 192.168.1.20) oder VITE_FIREBASE_EMULATOR.
import type { FirebaseOptions } from 'firebase/app';

const env = import.meta.env;

export const productionConfig: FirebaseOptions = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyCFAKIRevefeQUTSVd58XXvcXrogTXjhRQ',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'nexus-8bddd.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'nexus-8bddd',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'nexus-8bddd.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '311666564932',
  appId: env.VITE_FIREBASE_APP_ID || '1:311666564932:web:6b7925f935c0581fa4c111',
  // Empfohlen: Realtime Database in europe-west1 (Belgien). Ohne VITE_FIREBASE_DATABASE_URL wird die Region beim Start
  // automatisch ermittelt (siehe databaseCandidates / prepareFirebase).
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || 'https://nexus-8bddd-default-rtdb.europe-west1.firebasedatabase.app',
};

/** true, wenn die Datenbank-URL fest per Build-Variable vorgegeben ist (dann keine automatische Regionssuche). */
export const databaseUrlFixed = Boolean(env.VITE_FIREBASE_DATABASE_URL);

/** Mögliche URLs der Standard-Datenbankinstanz in allen Regionen, die Firebase für die Realtime Database anbietet. */
export function databaseCandidates(projectId = productionConfig.projectId ?? ''): string[] {
  const instance = `${projectId}-default-rtdb`;
  return [
    `https://${instance}.europe-west1.firebasedatabase.app`,
    `https://${instance}.firebaseio.com`,
    `https://${instance}.asia-southeast1.firebasedatabase.app`,
  ];
}

/** Link in die Firebase-Konsole des Projekts (für Einrichtungshinweise). */
export const consoleUrl = (section = '') => `https://console.firebase.google.com/project/${productionConfig.projectId}/${section}`;

export const EMULATOR_PROJECT = 'demo-wolkenkrone';

export interface EmulatorTarget { host: string; dbPort: number; authPort: number }

const HOST_PATTERN = /^[a-z0-9.-]{1,253}$/i;

/** Liefert das Emulator-Ziel aus URL (?emulator=host[:dbPort]) oder Build-Variable – sonst null (Produktion). */
export function emulatorTarget(): EmulatorTarget | null {
  const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('emulator') : null;
  const raw = fromUrl ?? (env.VITE_FIREBASE_EMULATOR as string | undefined) ?? null;
  if (!raw) return null;
  const [host, port] = raw.split(':');
  const value = host === '1' || host === 'true' || host === 'local' ? (typeof location !== 'undefined' ? location.hostname : '127.0.0.1') : host;
  if (!HOST_PATTERN.test(value)) return null;
  return { host: value, dbPort: Number(port) || 9000, authPort: 9099 };
}

export function activeConfig(): FirebaseOptions {
  const emulator = emulatorTarget();
  if (!emulator) return productionConfig;
  return {
    apiKey: 'demo-key', projectId: EMULATOR_PROJECT, authDomain: `${EMULATOR_PROJECT}.firebaseapp.com`,
    databaseURL: `http://${emulator.host}:${emulator.dbPort}?ns=${EMULATOR_PROJECT}-default-rtdb`, appId: 'demo',
  };
}

/** URL-Parameter, die an Einladungslinks weitergereicht werden müssen (Emulator-Betrieb im LAN). */
export function carryParams(): string {
  const emulator = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('emulator') : null;
  return emulator ? `emulator=${encodeURIComponent(emulator === '1' || emulator === 'local' ? location.hostname : emulator)}` : '';
}

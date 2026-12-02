// Firebase-Initialisierung (Auth + Firestore mit Offline-Cache). Konfiguration ausschließlich über VITE_*-Variablen.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

const env = import.meta.env;
export const useEmulators = env.VITE_USE_EMULATORS === 'true';
export const firebaseConfigured = useEmulators || Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function init() {
  if (app || !firebaseConfigured) return;
  app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY || 'demo-key',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || undefined,
    projectId: env.VITE_FIREBASE_PROJECT_ID || 'demo-food-duo',
    appId: env.VITE_FIREBASE_APP_ID || 'demo-app',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
  });
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  auth.languageCode = 'de';
  let cache;
  try {
    // Offline-Cache: Daten bleiben ohne Netz verfügbar, Schreibvorgänge werden gepuffert und später synchronisiert.
    cache = persistentLocalCache({ tabManager: persistentMultipleTabManager() });
  } catch {
    cache = memoryLocalCache();
  }
  db = initializeFirestore(app, { localCache: cache, ignoreUndefinedProperties: true });
  if (useEmulators) {
    const host = env.VITE_EMULATOR_HOST || (typeof location !== 'undefined' ? location.hostname : '127.0.0.1');
    connectAuthEmulator(auth, `http://${host}:${env.VITE_AUTH_EMULATOR_PORT || 9199}`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, Number(env.VITE_FIRESTORE_EMULATOR_PORT || 8180));
  }
}

export function getFirebase(): { auth: Auth; db: Firestore } {
  init();
  if (!auth || !db) throw new Error('Firebase ist nicht konfiguriert.');
  return { auth, db };
}

import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import './ui/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerPwa } from './app/pwa';

// Web Share Target (Android) bzw. Kurzbefehl-Links (iOS): ?url=…&text=…&title=… → Bucketlist-Import
const params = new URLSearchParams(location.search);
if (params.has('url') || params.has('text')) {
  const q = new URLSearchParams();
  for (const k of ['url', 'text', 'title']) {
    const v = params.get(k);
    if (v) q.set(k, v.slice(0, 1000));
  }
  history.replaceState(null, '', `${location.pathname}#/import?${q.toString()}`);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void registerPwa();

// Nur in Emulator-Builds: Test-Zugriff für die E2E-Tests (Rechteprüfungen gegen die echten Rules).
if (import.meta.env.VITE_USE_EMULATORS === 'true') {
  void Promise.all([import('./data/firebase'), import('firebase/firestore'), import('./data/store')]).then(([fb, fs, store]) => {
    (window as unknown as { __fd: unknown }).__fd = { getFirebase: fb.getFirebase, fs, getState: store.getState };
  });
}

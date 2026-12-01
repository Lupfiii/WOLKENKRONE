// Update-Steuerung: Service Worker installiert neue Versionen im Hintergrund, aktiviert sie aber erst, wenn
// kein Song läuft. Danach lädt die App einmal neu. Spielstand (localStorage), eigene Songs (IndexedDB) und
// Einstellungen werden dabei nicht angetastet.
import { APP_VERSION } from '../core/version';

const SEEN_KEY = 'photone.lastSeenVersion';

type Listener = (ready: boolean) => void;
let waiting: ServiceWorker | null = null;
let registration: ServiceWorkerRegistration | null = null;
let busy = () => false;
const listeners = new Set<Listener>();
let reloading = false;

export function lastSeenVersion(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function markVersionSeen(v = APP_VERSION): void {
  try {
    localStorage.setItem(SEEN_KEY, v);
  } catch {
    /* privat/gesperrt */
  }
}

/** Ob gerade ein Song läuft (dann keine Aktivierung). */
export function setBusyCheck(fn: () => boolean): void {
  busy = fn;
}

export function onUpdateReady(fn: Listener): () => void {
  listeners.add(fn);
  fn(!!waiting);
  return () => listeners.delete(fn);
}

function setWaiting(w: ServiceWorker | null): void {
  waiting = w;
  for (const l of listeners) l(!!w);
  if (w) tryActivate();
}

/** Aktiviert eine wartende Version, sobald kein Song läuft. */
export function tryActivate(): void {
  if (!waiting || busy()) return;
  waiting.postMessage('skipWaiting');
}

export function initUpdates(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const reg = (): void => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then(r => {
        registration = r;
        if (r.waiting && navigator.serviceWorker.controller) setWaiting(r.waiting);
        r.addEventListener('updatefound', () => {
          const nw = r.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) setWaiting(nw);
          });
        });
      })
      .catch(e => console.warn('Service Worker nicht registriert:', e));
  };
  if (document.readyState === 'complete') reg();
  else window.addEventListener('load', reg, { once: true });
  // Neue Version übernommen -> einmal neu laden (nie während eines Songs, siehe tryActivate)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
  // Regelmäßig nach Updates suchen (beim Zurückkehren in die App und alle 30 Minuten)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForUpdate();
  });
  window.setInterval(() => void checkForUpdate(), 30 * 60 * 1000);
}

/** Sucht aktiv nach einer neuen Version. Ergebnis: 'none' | 'ready' | 'unavailable'. */
export async function checkForUpdate(): Promise<'none' | 'ready' | 'unavailable'> {
  if (!registration) return 'unavailable';
  if (busy()) return waiting ? 'ready' : 'none';
  try {
    await registration.update();
  } catch {
    return 'unavailable';
  }
  await new Promise(r => setTimeout(r, 1500));
  if (registration.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting);
  return waiting ? 'ready' : 'none';
}

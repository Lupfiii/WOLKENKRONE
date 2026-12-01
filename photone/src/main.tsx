// Einstieg: Schriften, Styles, Hintergrund, App, Service Worker, Lebenszyklus.
import '@fontsource-variable/unbounded/wght.css';
import '@fontsource-variable/outfit/wght.css';
import './ui/styles.css';
import { render } from 'preact';
import { App } from './ui/app';
import { Background } from './game/background';
import { bgState, nav, refreshCatalog, setBackground, store } from './ui/store';
import { flushSave, requestPersistence } from './data/save';
import { registerServiceWorker } from './pwa/register';
import { setBusyCheck, tryActivate } from './pwa/updates';
import { audio } from './audio/engine';

const host = document.getElementById('app')!;
const bg = new Background(document.body);
bg.setQuality(store.state.save.settings.quality);
setBackground(bg);

// Menü-Hintergrund animieren, solange kein Spiel läuft (das Spiel rendert ihn selbst).
let last = performance.now();
function menuLoop(now: number): void {
  requestAnimationFrame(menuLoop);
  if (!bgState.menu || document.visibilityState === 'hidden') {
    last = now;
    return;
  }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const P = bg.params;
  P.intensity += (0.35 - P.intensity) * Math.min(1, dt * 2);
  P.rush *= Math.exp(-dt * 3);
  P.flash *= Math.exp(-dt * 3);
  P.grid = 0.25;
  P.vanish = [0.5, 0.62];
  P.beatPhase = ((now / 1000) * (120 / 60)) % 1;
  bg.render(now / 1000, dt);
}
requestAnimationFrame(menuLoop);
window.addEventListener('resize', () => bg.resize());

render(<App />, host);
(window as unknown as { __photone: unknown }).__photone = { store, nav };
void refreshCatalog();
void requestPersistence();
registerServiceWorker();
// Updates nie während eines Songs aktivieren; nach dem Song nachholen
const playing = (): boolean => ['play', 'tutorial'].includes(store.state.stack[store.state.stack.length - 1]?.name);
setBusyCheck(playing);
store.subscribe(() => {
  if (!playing()) tryActivate();
});

// Speichern beim Verlassen/Verstecken (iOS beendet PWAs ohne Vorwarnung)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSave();
});
window.addEventListener('pagehide', () => flushSave());
// iOS: Nach Unterbrechungen (Anruf, App-Wechsel) ist der AudioContext „interrupted“/„suspended“ und darf nur in
// einer Nutzergeste fortgesetzt werden – jede Berührung reaktiviert ihn daher stillschweigend.
const revive = (): void => {
  if (audio.ctx && audio.ctx.state !== 'running' && document.visibilityState === 'visible') void audio.unlock();
};
document.addEventListener('touchend', revive, { capture: true, passive: true });
document.addEventListener('click', revive, { capture: true, passive: true });
// Doppeltipp-Zoom/Pinch in iOS-Standalone unterbinden
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

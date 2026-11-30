// Service-Worker-Registrierung (nur im Produktionsbuild; im Dev-Server stört Caching).
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const reg = (): void => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(e => console.warn('Service Worker nicht registriert:', e));
  };
  if (document.readyState === 'complete') reg();
  else window.addEventListener('load', reg, { once: true });
}

/** Lädt alle Songs in den Offline-Cache (Fortschritt 0..1). */
export async function cacheAllSongs(urls: string[], onProgress: (p: number) => void): Promise<number> {
  if (!('caches' in window)) return 0;
  const cache = await caches.open('photone-songs-v1');
  let done = 0;
  let ok = 0;
  for (const u of urls) {
    try {
      const hit = await cache.match(u);
      if (!hit) {
        const res = await fetch(u);
        if (res.ok) {
          await cache.put(u, res);
          ok++;
        }
      } else ok++;
    } catch {
      /* offline oder Fehler – weiter */
    }
    done++;
    onProgress(done / urls.length);
  }
  return ok;
}

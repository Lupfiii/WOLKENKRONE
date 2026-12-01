// Service-Worker-Registrierung und Update-Steuerung: siehe ./updates.ts
import { initUpdates } from './updates';

export function registerServiceWorker(): void {
  initUpdates();
}

/** Lädt alle Songs in den Offline-Cache (Fortschritt 0..1). */
export async function cacheAllSongs(urls: string[], onProgress: (p: number) => void): Promise<number> {
  // Der Service Worker legt Songdateien beim Abruf im versionierten Songs-Cache ab.
  let done = 0;
  let ok = 0;
  for (const u of urls) {
    try {
      const res = await fetch(u);
      if (res.ok) {
        await res.arrayBuffer();
        ok++;
      }
    } catch {
      /* offline oder Fehler – weiter */
    }
    done++;
    onProgress(done / urls.length);
  }
  return ok;
}

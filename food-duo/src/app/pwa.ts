// PWA-Aktualisierung: Service Worker im „prompt“-Modus. Neue Versionen werden erkannt (auch beim
// Zurückkehren in die installierte App), der Wechsel erfolgt erst nach Bestätigung → keine halb geladenen Zustände.
import { useEffect, useState } from 'react';

type UpdateFn = (reload?: boolean) => Promise<void>;
let updateSW: UpdateFn | null = null;
let need = false;
const subs = new Set<(v: boolean) => void>();

export async function registerPwa() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        need = true;
        subs.forEach(fn => fn(true));
      },
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        // Regelmäßig und beim Zurückkehren in die App nach Updates suchen (iOS hält PWAs lange im Speicher).
        const check = () => {
          if (navigator.onLine) void reg.update().catch(() => undefined);
        };
        setInterval(check, 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      },
    });
  } catch (e) {
    console.warn('Service Worker nicht verfügbar', e);
  }
}

export function usePwaUpdate() {
  const [needRefresh, setNeed] = useState(need);
  useEffect(() => {
    subs.add(setNeed);
    return () => {
      subs.delete(setNeed);
    };
  }, []);
  return {
    needRefresh,
    update: () => {
      if (updateSW) void updateSW(true);
      else location.reload();
    },
  };
}

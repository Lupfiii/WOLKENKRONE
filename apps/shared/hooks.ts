// Gemeinsame React-Hooks für TV, Regie und Spieler.
import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { Fx, Presence } from '../../packages/contracts/index.js';
import type { PublicState } from '../../packages/core/index.js';
import { serverNow, startClock } from '../../packages/net/clock.js';
import { DEFAULT_ICON_POLICY, watchIconPolicy, watchTeamIcons, type IconPolicy, type TeamIcons } from '../../packages/net/teamIcons.js';
import { ensureAnonymous, explainError, firebase } from '../../packages/net/firebase.js';
import {
  registerPresence, watchAnswered, watchConnection, watchPlayers, watchPresence, watchPublic, type Players, type PresenceMap,
} from '../../packages/net/room.js';

export function useAuthUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(firebase().auth, setUser), []);
  return user;
}

/** Anonyme Sitzung (Spieler/TV). Gleiche UID nach Reload → nahtloser Wiedereinstieg. */
export function useAnonymousUser() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    ensureAnonymous().then(value => { if (alive) setUser(value); }).catch(reason => { if (alive) setError(explainError(reason)); });
    return () => { alive = false; };
  }, []);
  return { user, error };
}

export function usePublic(code: string | null, enabled = true) {
  const [state, setState] = useState<PublicState | null | undefined>(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!code || !enabled) { setState(undefined); return; }
    startClock();
    return watchPublic(code, value => { setState(value); setError(''); }, setError);
  }, [code, enabled]);
  return { state, error };
}

export function usePlayers(code: string | null, enabled = true) {
  const [players, setPlayers] = useState<Players>({});
  useEffect(() => (code && enabled ? watchPlayers(code, setPlayers) : undefined), [code, enabled]);
  return players;
}
export function usePresenceMap(code: string | null, enabled = true) {
  const [presence, setPresence] = useState<PresenceMap>({});
  useEffect(() => (code && enabled ? watchPresence(code, setPresence) : undefined), [code, enabled]);
  return presence;
}
export function useAnswered(code: string | null, qkey: string | undefined) {
  const [count, setCount] = useState(0);
  useEffect(() => { setCount(0); return code && qkey ? watchAnswered(code, qkey, setCount) : undefined; }, [code, qkey]);
  return count;
}

/** Datenbankverbindung (inkl. Verzögerung, damit kurze Aussetzer nicht flackern). */
export function useConnection() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = watchConnection(value => {
      clearTimeout(timer);
      if (value) setOnline(true); else timer = setTimeout(() => setOnline(false), 1200);
    });
    return () => { clearTimeout(timer); stop(); };
  }, []);
  return online;
}

export function usePresence(code: string | null, uid: string | undefined, role: Presence['role'], enabled = true) {
  useEffect(() => (code && uid && enabled ? registerPresence(code, uid, role) : undefined), [code, uid, role, enabled]);
}

/** Serverzeit, die sich im angegebenen Takt aktualisiert (für Countdowns). */
export function useServerNow(intervalMs = 250, active = true) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active) return;
    startClock();
    const timer = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, active]);
  return now;
}

export interface TimerView { remainingMs: number; fraction: number; running: boolean; seconds: number; countdown: number }
export function timerView(state: PublicState | null | undefined, now: number): TimerView {
  const timer = state?.timer;
  const startsAt = state?.challenge?.startsAt ?? 0;
  if (!timer || timer.status === 'idle') return { remainingMs: timer?.remainingMs ?? 0, fraction: 0, running: false, seconds: Math.ceil((timer?.remainingMs ?? 0) / 1000), countdown: 0 };
  const remainingMs = timer.status === 'running' ? Math.max(0, (timer.endsAt ?? now) - Math.max(now, startsAt)) : timer.remainingMs;
  const fraction = timer.durationMs > 0 ? Math.min(1, remainingMs / timer.durationMs) : 0;
  const countdown = timer.status === 'running' && now < startsAt ? Math.ceil((startsAt - now) / 1000) : 0;
  return { remainingMs, fraction, running: timer.status === 'running' && remainingMs > 0, seconds: Math.ceil(remainingMs / 1000), countdown };
}

/**
 * Spielt neue Show-Effekte genau einmal ab. Bereits gesehene IDs werden pro Raum im sessionStorage gemerkt
 * und Effekte älter als `maxAgeMs` übersprungen → nach Reload/Reconnect keine ungewollten Wiederholungen.
 */
export function useFxQueue(code: string | null, fx: Fx[] | undefined, play: (fx: Fx) => void, maxAgeMs = 12_000) {
  const seen = useRef<Set<string> | null>(null);
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    if (!code || !fx) return;
    if (!seen.current) {
      try { seen.current = new Set(JSON.parse(sessionStorage.getItem(`wk-fx-${code}`) ?? '[]') as string[]); }
      catch { seen.current = new Set(); }
    }
    const now = serverNow();
    let changed = false;
    for (const item of fx) {
      if (seen.current.has(item.id)) continue;
      seen.current.add(item.id);
      changed = true;
      if (now - item.at <= maxAgeMs) playRef.current(item);
    }
    if (changed) {
      try { sessionStorage.setItem(`wk-fx-${code}`, JSON.stringify([...seen.current].slice(-60))); } catch { /* privat/voll: unkritisch */ }
    }
  }, [code, fx, maxAgeMs]);
}

/** Hält das Display wach (Smartphone-Controller und TV), sofern der Browser es unterstützt. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = () => { navigator.wakeLock.request('screen').then(value => { if (cancelled) void value.release(); else lock = value; }).catch(() => undefined); };
    acquire();
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); void lock?.release().catch(() => undefined); };
  }, [active]);
}

/** Raumcode aus URL (?room=) bzw. lokal gemerktem Wert. */
export function initialRoom(storageKey: string): string | null {
  const fromUrl = new URLSearchParams(location.search).get('room');
  if (fromUrl) return fromUrl.toUpperCase();
  try { return localStorage.getItem(storageKey); } catch { return null; }
}
export function rememberRoom(storageKey: string, code: string | null) {
  try { if (code) localStorage.setItem(storageKey, code); else localStorage.removeItem(storageKey); } catch { /* ignorieren */ }
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code); else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

/** Wurzel der App: Verzeichnis der aktuellen Seite, ohne Rollenordner (tv/, admin/, play/). */
export function appRoot(): URL {
  const directory = new URL('.', location.href);
  directory.search = ''; directory.hash = '';
  directory.pathname = directory.pathname.replace(/(?:tv|admin|play)\/$/, '');
  return directory;
}

/** Absolute URL einer Rolle (funktioniert unter /WOLKENKRONE/ auf GitHub Pages, lokal und im LAN). */
export function appUrl(path: 'tv/' | 'admin/' | 'play/' | '', params: Record<string, string> = {}) {
  const url = new URL(path, appRoot());
  const emulator = new URLSearchParams(location.search).get('emulator');
  if (emulator) url.searchParams.set('emulator', emulator === '1' || emulator === 'local' ? location.hostname : emulator);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.href;
}

/** Team-Icons (Fotos) eines Raums in Echtzeit. */
export function useTeamIcons(code: string | null, enabled = true): TeamIcons {
  const [icons, setIcons] = useState<TeamIcons>({});
  useEffect(() => { setIcons({}); return code && enabled ? watchTeamIcons(code, setIcons) : undefined; }, [code, enabled]);
  return icons;
}
/** Wer darf Team-Icons ändern (Raumeinstellung der Regie). */
export function useIconPolicy(code: string | null, enabled = true): IconPolicy {
  const [policy, setPolicy] = useState<IconPolicy>(DEFAULT_ICON_POLICY);
  useEffect(() => (code && enabled ? watchIconPolicy(code, setPolicy) : undefined), [code, enabled]);
  return policy;
}

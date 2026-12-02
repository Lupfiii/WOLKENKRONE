// Minimaler Hash-Router (funktioniert auf GitHub Pages in jedem Unterpfad und in installierten iOS-PWAs).
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

function current(): string {
  const h = typeof location === 'undefined' ? '' : location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
}

let path = current();
const subs = new Set<() => void>();
let depth = Number(sessionStorage.getItem('fd-depth') ?? '0');

function emit(next: string) {
  if (next === path) return;
  const apply = () => {
    path = next;
    subs.forEach(fn => fn());
  };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (doc.startViewTransition && !reduce) {
    const vt = doc.startViewTransition(() => flushSync(apply)) as { ready?: Promise<void>; finished?: Promise<void>; updateCallbackDone?: Promise<void> };
    // Abgebrochene Übergänge (schnelles Navigieren) sind kein Fehler
    for (const p of [vt.ready, vt.finished, vt.updateCallbackDone]) p?.catch(() => undefined);
  }
  else apply();
  window.scrollTo(0, 0);
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => emit(current()));
}

export function useRoute(): { path: string; query: URLSearchParams } {
  const p = useSyncExternalStore(
    fn => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    () => path,
  );
  const [pathname, q = ''] = p.split('?');
  return { path: pathname || '/', query: new URLSearchParams(q) };
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (opts.replace) {
    history.replaceState(history.state, '', `#${to}`);
    emit(to);
  } else {
    depth++;
    sessionStorage.setItem('fd-depth', String(depth));
    location.hash = to;
  }
}

/** Zurück innerhalb der App; ohne App-Historie (z. B. Deep Link) zum Fallback. */
export function goBack(fallback = '/') {
  if (depth > 0) {
    depth--;
    sessionStorage.setItem('fd-depth', String(depth));
    history.back();
  } else navigate(fallback, { replace: true });
}

export function match(pattern: string, p: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean);
  const b = p.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    const seg = a[i]!;
    if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(b[i]!);
    else if (seg !== b[i]) return null;
  }
  return params;
}

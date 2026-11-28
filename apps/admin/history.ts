// Rückgängig/Wiederholen für Editoren: reiner Zustand + React-Hook. Begrenzte Tiefe, gleiche Zustände werden nicht gestapelt.
import { useCallback, useState } from 'react';

export interface History<T> { past: T[]; present: T; future: T[] }
export const HISTORY_LIMIT = 80;

export const createHistory = <T,>(present: T): History<T> => ({ past: [], present, future: [] });
export function commit<T>(history: History<T>, next: T, limit = HISTORY_LIMIT): History<T> {
  if (JSON.stringify(next) === JSON.stringify(history.present)) return history;
  return { past: [...history.past, history.present].slice(-limit), present: next, future: [] };
}
export function undo<T>(history: History<T>): History<T> {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future] };
}
export function redo<T>(history: History<T>): History<T> {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
}

/** Hook: `set` legt einen Schritt an; `replace` ersetzt ohne Schritt (z. B. beim Ziehen, erst `set` am Ende). */
export function useHistory<T>(initial: T | (() => T)) {
  const [history, setHistory] = useState<History<T>>(() => createHistory(typeof initial === 'function' ? (initial as () => T)() : initial));
  return {
    value: history.present, canUndo: history.past.length > 0, canRedo: history.future.length > 0,
    set: useCallback((next: T | ((value: T) => T)) => setHistory(current => commit(current, typeof next === 'function' ? (next as (value: T) => T)(current.present) : next)), []),
    replace: useCallback((next: T) => setHistory(current => ({ ...current, present: next })), []),
    /** Nach `replace`-Zwischenschritten (Ziehen) den Ausgangszustand als einen Schritt festhalten. */
    settle: useCallback((start: T) => setHistory(current => JSON.stringify(start) === JSON.stringify(current.present) ? current
      : { past: [...current.past, start].slice(-HISTORY_LIMIT), present: current.present, future: [] }), []),
    reset: useCallback((next: T) => setHistory(createHistory(next)), []),
    undo: useCallback(() => setHistory(undo), []),
    redo: useCallback(() => setHistory(redo), []),
  };
}

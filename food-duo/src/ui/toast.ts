// Leichtgewichtige Hinweise („Toasts“) – global aufrufbar, auch aus der Datenschicht.
export type ToastKind = 'info' | 'success' | 'error';
export interface ToastItem { id: number; text: string; kind: ToastKind }

let items: ToastItem[] = [];
let seq = 0;
const subs = new Set<(t: ToastItem[]) => void>();

export function toast(text: string, kind: ToastKind = 'info', ms = 3200) {
  // gleiche Meldung nicht stapeln
  if (items.some(t => t.text === text)) return;
  const item = { id: ++seq, text, kind };
  items = [...items, item].slice(-3);
  subs.forEach(fn => fn(items));
  setTimeout(() => {
    items = items.filter(t => t.id !== item.id);
    subs.forEach(fn => fn(items));
  }, ms);
}

export function subscribeToasts(fn: (t: ToastItem[]) => void) {
  subs.add(fn);
  fn(items);
  return () => { subs.delete(fn); };
}

// Serverzeit: Firebase liefert den Versatz zwischen lokaler Uhr und Serveruhr (.info/serverTimeOffset).
// Alle Countdowns rechnen mit absoluten Serverzeitpunkten (startsAt/endsAt) → alle Geräte zeigen dieselbe Restzeit.
import { onValue, ref } from 'firebase/database';
import { firebase } from './firebase.js';

let offset = 0;
let started = false;
const listeners = new Set<(offset: number) => void>();

export function startClock() {
  if (started) return;
  started = true;
  onValue(ref(firebase().db, '.info/serverTimeOffset'), snapshot => {
    offset = Number(snapshot.val()) || 0;
    for (const listener of listeners) listener(offset);
  });
}

export const serverNow = () => Date.now() + offset;
export const clockOffset = () => offset;
export function onClockOffset(listener: (offset: number) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

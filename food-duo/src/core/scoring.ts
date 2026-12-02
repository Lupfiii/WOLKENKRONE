// Duo-Bewertungssystem: gewichteter Durchschnitt je Person, Mittelwert beider Personen, Stufen, Vergleich.
import type { Criterion, Entry, Rating } from './model';

export function clampScore(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(10, Math.max(0, v));
}

/**
 * Gewichteter Durchschnitt der Kategorien einer Person.
 * Kategorien ohne Wert (z. B. später ergänzt) oder mit Gewicht 0 werden ausgelassen und die
 * übrigen Gewichte automatisch normiert. Ergebnis ungerundet; null, wenn nichts bewertbar ist.
 */
export function personalScore(scores: Record<string, number>, criteria: Criterion[]): number | null {
  let weighted = 0;
  let weights = 0;
  for (const c of criteria) {
    const s = scores[c.id];
    if (typeof s !== 'number' || !Number.isFinite(s) || !(c.weight > 0)) continue;
    weighted += clampScore(s) * c.weight;
    weights += c.weight;
  }
  return weights > 0 ? weighted / weights : null;
}

/** Gemeinsame Gesamtbewertung = Mittelwert beider (ungerundeter) Einzelbewertungen. */
export function duoScore(a: number | null, b: number | null): number | null {
  if (a == null || b == null) return null;
  return (a + b) / 2;
}

/** Rundung auf eine Nachkommastelle (kaufmännisch, robust gegen Gleitkomma-Artefakte wie 7.85 → 7.9). */
export function roundScore(x: number): number {
  return Math.round(x * 10 + 1e-9) / 10;
}

export function formatScore(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return '–';
  return roundScore(x).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export type TierId = 'fail' | 'notAgain' | 'okay' | 'tasty' | 'highlight' | 'favorite' | 'legendary';
export interface Tier {
  id: TierId;
  label: string;
  emoji: string;
  min: number;
  color: string; // CSS-Variable
}
export const TIERS: Tier[] = [
  { id: 'legendary', label: 'Legendary Food', emoji: '👑', min: 10, color: 'var(--tier-legendary)' },
  { id: 'favorite', label: 'Absoluter Favorit', emoji: '💛', min: 9, color: 'var(--tier-favorite)' },
  { id: 'highlight', label: 'Food-Highlight', emoji: '✨', min: 8, color: 'var(--tier-highlight)' },
  { id: 'tasty', label: 'Richtig lecker', emoji: '😋', min: 7, color: 'var(--tier-tasty)' },
  { id: 'okay', label: 'Ganz okay', emoji: '🙂', min: 5, color: 'var(--tier-okay)' },
  { id: 'notAgain', label: 'Kein zweites Mal', emoji: '😬', min: 3, color: 'var(--tier-notagain)' },
  { id: 'fail', label: 'Food-Fail', emoji: '💥', min: 0, color: 'var(--tier-fail)' },
];

/** Stufe auf Basis des angezeigten (gerundeten) Werts, damit Zahl und Text nie widersprechen. */
export function scoreTier(x: number): Tier {
  const r = roundScore(clampScore(x));
  return TIERS.find(t => r >= t.min) ?? TIERS[TIERS.length - 1]!;
}

export interface CriterionCompare {
  criterion: Criterion;
  a: number | null;
  b: number | null;
  diff: number | null;
}

export function compareRatings(a: Record<string, number>, b: Record<string, number>, criteria: Criterion[]): CriterionCompare[] {
  return criteria.map(c => {
    const va = typeof a[c.id] === 'number' ? clampScore(a[c.id]!) : null;
    const vb = typeof b[c.id] === 'number' ? clampScore(b[c.id]!) : null;
    return { criterion: c, a: va, b: vb, diff: va != null && vb != null ? Math.abs(va - vb) : null };
  });
}

/** Kategorie mit größter Übereinstimmung; bei Gleichstand höhere Gewichtung, dann höherer Mittelwert. */
export function bestAgreement(rows: CriterionCompare[]): CriterionCompare | null {
  const valid = rows.filter(r => r.diff != null && r.criterion.weight > 0);
  valid.sort(
    (x, y) =>
      x.diff! - y.diff! ||
      y.criterion.weight - x.criterion.weight ||
      (y.a! + y.b!) - (x.a! + x.b!),
  );
  return valid[0] ?? null;
}

export function biggestDifference(rows: CriterionCompare[]): CriterionCompare | null {
  const valid = rows.filter(r => r.diff != null && r.criterion.weight > 0);
  valid.sort((x, y) => y.diff! - x.diff! || y.criterion.weight - x.criterion.weight);
  return valid[0] ?? null;
}

/** Normiert Gewichte auf Prozent (Summe 100), für die Anzeige in den Einstellungen. */
export function weightPercents(criteria: Criterion[]): Record<string, number> {
  const total = criteria.reduce((s, c) => s + Math.max(0, c.weight), 0);
  const out: Record<string, number> = {};
  for (const c of criteria) out[c.id] = total > 0 ? (Math.max(0, c.weight) / total) * 100 : 0;
  return out;
}

export type RatingState =
  | 'unrated' // noch niemand hat bewertet
  | 'needMine' // Partner hat bewertet (Wert verborgen), ich noch nicht
  | 'waitingPartner' // ich habe bewertet, Partner noch nicht
  | 'revealPending' // beide haben abgegeben, Enthüllung wird freigeschaltet
  | 'revealed'
  | 'solo'; // Duo hat (noch) nur ein Mitglied

export interface EntryResult {
  state: RatingState;
  mine: Rating | null;
  partner: Rating | null; // nur gesetzt, wenn enthüllt
  personal: Record<string, number>; // uid → gewichteter Durchschnitt (nur sichtbare Bewertungen)
  duo: number | null;
}

/**
 * Ermittelt die Bewertungslage eines Eintrags aus Sicht von `me`.
 * Fremde Bewertungen liegen dem Client nur vor, wenn sie serverseitig enthüllt wurden.
 */
export function entryResult(
  entry: Pick<Entry, 'id' | 'ratedBy'>,
  ratings: Rating[],
  me: string,
  members: string[],
  criteria: Criterion[],
): EntryResult {
  const own = ratings.find(r => r.entryId === entry.id && r.uid === me) ?? null;
  const partnerUid = members.find(m => m !== me) ?? null;
  const other = partnerUid ? ratings.find(r => r.entryId === entry.id && r.uid === partnerUid && r.revealed) ?? null : null;
  const personal: Record<string, number> = {};
  if (own) {
    const p = personalScore(own.scores, criteria);
    if (p != null) personal[me] = p;
  }
  if (other && partnerUid) {
    const p = personalScore(other.scores, criteria);
    if (p != null) personal[partnerUid] = p;
  }
  let state: RatingState;
  const partnerRated = partnerUid ? entry.ratedBy.includes(partnerUid) : false;
  if (!partnerUid) state = own ? 'solo' : 'unrated';
  else if (own && other) state = 'revealed';
  else if (own && partnerRated) state = 'revealPending';
  else if (own) state = 'waitingPartner';
  else if (partnerRated) state = 'needMine';
  else state = 'unrated';
  const duo = state === 'revealed' && partnerUid ? duoScore(personal[me] ?? null, personal[partnerUid] ?? null) : null;
  return { state, mine: own, partner: other, personal, duo };
}

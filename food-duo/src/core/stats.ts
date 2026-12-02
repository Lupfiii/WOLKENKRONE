// Statistiken, Rankings und Auswertungen – reine Funktionen über Einträgen + sichtbaren Bewertungen.
import { costPerServing, type Criterion, type Entry, type Rating } from './model';
import { entryResult, type EntryResult, clampScore } from './scoring';
import { ingredientKey } from './shopping';

export interface Scored {
  entry: Entry;
  result: EntryResult;
  /** Gemeinsame Bewertung (enthüllt) bzw. eigene Bewertung im Solo-Duo. */
  score: number | null;
  costPerServing: number | null;
}

export function scoreEntries(entries: Entry[], ratings: Rating[], me: string, members: string[], criteria: Criterion[]): Scored[] {
  return entries.map(entry => {
    const result = entryResult(entry, ratings, me, members, criteria);
    const score = result.duo ?? (result.state === 'solo' ? result.personal[me] ?? null : null);
    return { entry, result, score, costPerServing: costPerServing(entry.totalCost, entry.servings) };
  });
}

/** Durchschnitt beider sichtbarer Bewertungen für eine Kategorie. */
export function criterionAverage(s: Scored, criterionId: string): number | null {
  const vals: number[] = [];
  const a = s.result.mine?.scores[criterionId];
  const b = s.result.partner?.scores[criterionId];
  if (s.result.state === 'revealed') {
    if (typeof a === 'number' && typeof b === 'number') vals.push(clampScore(a), clampScore(b));
  } else if (s.result.state === 'solo' && typeof a === 'number') vals.push(clampScore(a));
  return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
}

export function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export interface RankingDef {
  id: string;
  title: string;
  emoji: string;
  description: string;
  unit: 'score' | 'euro' | 'minutes' | 'diff' | 'surprise';
}

export const RANKINGS: RankingDef[] = [
  { id: 'overall', title: 'Beste Gerichte', emoji: '🏆', description: 'Höchste gemeinsame Gesamtbewertung', unit: 'score' },
  { id: 'taste', title: 'Bester Geschmack', emoji: '😋', description: 'Durchschnitt beider Geschmacksnoten', unit: 'score' },
  { id: 'value', title: 'Preis-Leistung', emoji: '💶', description: 'Bestes Preis-Leistungs-Verhältnis', unit: 'score' },
  { id: 'cheapest', title: 'Günstigste', emoji: '🪙', description: 'Niedrigste Kosten pro Portion', unit: 'euro' },
  { id: 'fastest', title: 'Schnellste', emoji: '⚡', description: 'Kürzeste Zubereitungszeit', unit: 'minutes' },
  { id: 'satiety', title: 'Beste Sättigung', emoji: '🍽️', description: 'Macht am längsten satt', unit: 'score' },
  { id: 'surprise', title: 'Größte Überraschung', emoji: '🎁', description: 'Ergebnis im Vergleich zur Erwartung', unit: 'surprise' },
  { id: 'disagree', title: 'Größte Unterschiede', emoji: '⚖️', description: 'Hier wart ihr euch am uneinigsten', unit: 'diff' },
  { id: 'mine', title: 'Meine Favoriten', emoji: '💛', description: 'Deine persönlichen Top-Bewertungen', unit: 'score' },
  { id: 'partner', title: 'Partner-Favoriten', emoji: '💚', description: 'Die Top-Bewertungen deines Partners', unit: 'score' },
  { id: 'fails', title: 'Food-Fails', emoji: '💥', description: 'Die schwächsten Bewertungen', unit: 'score' },
];

export interface RankRow {
  scored: Scored;
  value: number;
}

export function expectationOf(entry: Entry): number | null {
  return mean(Object.values(entry.expectations).map(clampScore));
}

export function ranking(id: string, list: Scored[], me: string, partner: string | null): RankRow[] {
  const rows: RankRow[] = [];
  for (const s of list) {
    let v: number | null = null;
    switch (id) {
      case 'overall':
      case 'fails':
        v = s.score;
        break;
      case 'taste':
      case 'value':
      case 'satiety':
        v = criterionAverage(s, id);
        break;
      case 'cheapest':
        v = s.costPerServing;
        break;
      case 'fastest':
        v = s.entry.prepMinutes;
        break;
      case 'surprise': {
        const e = expectationOf(s.entry);
        v = e != null && s.score != null ? s.score - e : null;
        break;
      }
      case 'disagree': {
        const a = s.result.personal[me];
        const b = partner ? s.result.personal[partner] : undefined;
        v = s.result.state === 'revealed' && a != null && b != null ? Math.abs(a - b) : null;
        break;
      }
      case 'mine':
        v = s.result.personal[me] ?? null;
        break;
      case 'partner':
        v = partner && s.result.state === 'revealed' ? s.result.personal[partner] ?? null : null;
        break;
    }
    if (v != null && Number.isFinite(v)) rows.push({ scored: s, value: v });
  }
  const asc = id === 'cheapest' || id === 'fastest' || id === 'fails';
  rows.sort((a, b) => (asc ? a.value - b.value : b.value - a.value) || b.scored.entry.date.localeCompare(a.scored.entry.date));
  return rows;
}

export interface Overview {
  tested: number;
  revealed: number;
  totalSpend: number;
  avgCost: number | null;
  avgCostPerServing: number | null;
  avgScore: number | null;
  avgPrep: number | null;
  best: Scored | null;
  categories: { name: string; count: number; avg: number | null }[];
  cuisines: { name: string; count: number }[];
  ingredients: { name: string; count: number }[];
  agreement: number | null; // 0–100 %
  avgDiff: number | null;
  perPerson: Record<string, { avg: number | null; count: number; criteria: Record<string, number | null> }>;
  monthly: { key: string; count: number; avg: number | null; spend: number }[];
  yearly: { key: string; count: number; avg: number | null; spend: number }[];
}

export function overview(list: Scored[], me: string, partner: string | null, criteria: Criterion[]): Overview {
  const tested = list;
  const withScore = tested.filter(s => s.score != null);
  const costs = tested.map(s => s.entry.totalCost).filter((c): c is number => c != null);
  const perServ = tested.map(s => s.costPerServing).filter((c): c is number => c != null);
  const preps = tested.map(s => s.entry.prepMinutes).filter((c): c is number => c != null);
  const best = [...withScore].sort((a, b) => b.score! - a.score! || b.entry.date.localeCompare(a.entry.date))[0] ?? null;

  const catMap = new Map<string, { count: number; scores: number[] }>();
  const cuiMap = new Map<string, number>();
  const ingMap = new Map<string, { name: string; count: number }>();
  for (const s of tested) {
    const c = catMap.get(s.entry.category) ?? { count: 0, scores: [] };
    c.count++;
    if (s.score != null) c.scores.push(s.score);
    catMap.set(s.entry.category, c);
    if (s.entry.cuisine) cuiMap.set(s.entry.cuisine, (cuiMap.get(s.entry.cuisine) ?? 0) + 1);
    const seen = new Set<string>();
    for (const i of s.entry.ingredients) {
      const k = ingredientKey(i.name);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const cur = ingMap.get(k) ?? { name: i.name.trim(), count: 0 };
      cur.count++;
      ingMap.set(k, cur);
    }
  }

  const diffs: number[] = [];
  const perPerson: Overview['perPerson'] = {};
  for (const uid of [me, partner].filter((u): u is string => !!u)) {
    const vals = list.filter(s => s.result.state === 'revealed' || (uid === me && s.result.state === 'solo'));
    const scores = vals.map(s => s.result.personal[uid]).filter((v): v is number => v != null);
    const crit: Record<string, number | null> = {};
    for (const c of criteria) {
      crit[c.id] = mean(
        vals
          .map(s => (uid === me ? s.result.mine : s.result.partner)?.scores[c.id])
          .filter((v): v is number => typeof v === 'number')
          .map(clampScore),
      );
    }
    perPerson[uid] = { avg: mean(scores), count: scores.length, criteria: crit };
  }
  if (partner) {
    for (const s of list) {
      const a = s.result.personal[me];
      const b = s.result.personal[partner];
      if (s.result.state === 'revealed' && a != null && b != null) diffs.push(Math.abs(a - b));
    }
  }
  const avgDiff = mean(diffs);

  const bucket = (keyOf: (s: Scored) => string) => {
    const m = new Map<string, { count: number; scores: number[]; spend: number }>();
    for (const s of tested) {
      const k = keyOf(s);
      const cur = m.get(k) ?? { count: 0, scores: [], spend: 0 };
      cur.count++;
      if (s.score != null) cur.scores.push(s.score);
      cur.spend += s.entry.totalCost ?? 0;
      m.set(k, cur);
    }
    return [...m.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, v]) => ({ key, count: v.count, avg: mean(v.scores), spend: Math.round(v.spend * 100) / 100 }));
  };

  return {
    tested: tested.length,
    revealed: withScore.length,
    totalSpend: Math.round(costs.reduce((a, b) => a + b, 0) * 100) / 100,
    avgCost: mean(costs),
    avgCostPerServing: mean(perServ),
    avgScore: mean(withScore.map(s => s.score!)),
    avgPrep: mean(preps),
    best,
    categories: [...catMap.entries()]
      .map(([name, v]) => ({ name, count: v.count, avg: mean(v.scores) }))
      .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0)),
    cuisines: [...cuiMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    ingredients: [...ingMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 12),
    agreement: avgDiff == null ? null : Math.max(0, Math.round((1 - avgDiff / 10) * 100)),
    avgDiff,
    perPerson,
    monthly: bucket(s => s.entry.date.slice(0, 7)),
    yearly: bucket(s => s.entry.date.slice(0, 4)),
  };
}

export function formatEuro(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '–';
  return v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

export function formatMinutes(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '–';
  const m = Math.round(v);
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} Std. ${r} Min.` : `${h} Std.`;
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function monthLabel(key: string, short = false): string {
  const [y, m] = key.split('-');
  const name = MONTHS[Number(m) - 1] ?? key;
  return short ? name.slice(0, 3) : `${name} ${y}`;
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', opts);
}

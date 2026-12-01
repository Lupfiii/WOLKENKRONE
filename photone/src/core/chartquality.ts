// Automatische Qualitätsbewertung generierter Beatmaps + Neugenerierung bei schlechten Ergebnissen.
// Prüft nur technisch messbare Eigenschaften. Ob sich ein Chart musikalisch „richtig“ anfühlt, bleibt
// eine Frage für echte Spieltests (siehe docs/TESTING.md).
import { makeRuntimeNotes } from './chart';
import { generateChart, type GenInput, type GenOptions } from './chartgen';
import type { TempoMap } from './tempo';
import { DIFFICULTIES, type ChartDifficulty, type DifficultyId } from './types';

export interface RefOnset {
  t: number;
  strength: number;
}

export interface QualityReport {
  difficulty: DifficultyId;
  notes: number;
  /** Anteil Noten ≤ 25 ms an einem erkannten Onset. */
  syncRate: number;
  medianOffsetMs: number;
  /** Mittleres Stärke-Perzentil der getroffenen Onsets (0..1): wählt der Chart die prägnanten Ereignisse? */
  relevance: number;
  /** Anteil Noten auf 1/4- oder 1/3-Beat-Raster. */
  gridRate: number;
  nps: number;
  peakNps: number;
  playabilityErrors: number;
  /** Noten in stillen Passagen. */
  inSilence: number;
  /** Größter Anteil einer Spur. */
  maxLaneShare: number;
  /** Längste Folge in derselben Spur. */
  maxSameLaneRun: number;
  /** Vielfalt der Spurfolgen (eindeutige 4er-Folgen / alle). */
  variety: number;
  /** Sehr schnelle Sprünge über zwei Spuren (< 100 ms). */
  wideJumps: number;
  score: number;
  issues: string[];
}

const PEAK_LIMIT: Record<DifficultyId, number> = { easy: 3, normal: 4.5, hard: 7, extreme: 10 };

export function evaluateChart(chart: ChartDifficulty, tempo: TempoMap, ref: RefOnset[], silences: Array<[number, number]> = []): QualityReport {
  const notes = makeRuntimeNotes(chart, tempo);
  const issues: string[] = [];
  const refT = ref.map(r => r.t);
  const strengths = [...ref.map(r => r.strength)].sort((a, b) => a - b);
  const bound = (v: number, upper: boolean): number => {
    let lo = 0;
    let hi = strengths.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (strengths[m] < v || (upper && strengths[m] === v)) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  // Mittlerer Rang (Gleichstände zählen halb)
  const pct = (v: number): number => (strengths.length ? (bound(v, false) + bound(v, true)) / 2 / strengths.length : 0);
  const nearest = (t: number): number => {
    let lo = 0;
    let hi = refT.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (refT[m] < t) lo = m + 1;
      else hi = m;
    }
    let best = -1;
    for (const j of [lo - 1, lo, lo + 1]) if (j >= 0 && j < refT.length && (best < 0 || Math.abs(refT[j] - t) < Math.abs(refT[best] - t))) best = j;
    return best;
  };
  let synced = 0;
  let relSum = 0;
  const offs: number[] = [];
  let onGrid = 0;
  let inSilence = 0;
  for (const n of notes) {
    const j = nearest(n.t);
    if (j >= 0 && Math.abs(refT[j] - n.t) <= 0.025) {
      synced++;
      offs.push((refT[j] - n.t) * 1000);
      relSum += pct(ref[j].strength);
    }
    const q4 = n.beat * 4;
    const q3 = n.beat * 3;
    if (Math.abs(q4 - Math.round(q4)) < 0.12 || Math.abs(q3 - Math.round(q3)) < 0.09) onGrid++;
    if (silences.some(([a, b]) => n.t > a + 0.05 && n.t < b - 0.05)) inSilence++;
  }
  offs.sort((a, b) => a - b);
  const N = Math.max(1, notes.length);
  // Spielbarkeit
  let playErr = 0;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const active = notes.filter(o => o !== n && (Math.abs(o.t - n.t) < 0.004 || (o.type === 'hold' && o.t < n.t + 0.004 && o.end > n.t - 0.004)));
    if (active.length >= 2) playErr++;
    if (active.some(o => o.lane === n.lane && o.type === 'hold' && o.t < n.t - 0.004)) playErr++;
    for (let k = i - 1; k >= 0 && k >= i - 8; k--) {
      const p = notes[k];
      if (p.lane === n.lane) {
        if (n.t - p.end < 0.1) playErr++;
        break;
      }
    }
  }
  // Dichte
  const times = notes.map(n => n.t);
  const len = times.length > 1 ? times[times.length - 1] - times[0] : 1;
  let peak = 0;
  for (let a = 0, b = 0; b < times.length; b++) {
    while (times[b] - times[a] > 2) a++;
    peak = Math.max(peak, (b - a + 1) / 2);
  }
  // Spurverteilung, Monotonie, Vielfalt, Sprünge
  const heads = notes.filter((n, i) => !(i > 0 && Math.abs(notes[i - 1].t - n.t) < 0.004));
  const counts = new Array(chart.lanes).fill(0);
  for (const n of heads) counts[n.lane]++;
  const maxShare = Math.max(...counts) / Math.max(1, heads.length);
  let run = 1;
  let maxRun = 1;
  for (let i = 1; i < heads.length; i++) {
    run = heads[i].lane === heads[i - 1].lane ? run + 1 : 1;
    maxRun = Math.max(maxRun, run);
  }
  const grams = new Set<string>();
  let gramN = 0;
  for (let i = 3; i < heads.length; i++) {
    grams.add(`${heads[i - 3].lane}${heads[i - 2].lane}${heads[i - 1].lane}${heads[i].lane}`);
    gramN++;
  }
  const variety = gramN ? grams.size / Math.min(gramN, Math.pow(chart.lanes, 4)) : 1;
  let wide = 0;
  for (let i = 1; i < heads.length; i++) if (Math.abs(heads[i].lane - heads[i - 1].lane) >= 2 && heads[i].t - heads[i - 1].t < 0.1) wide++;
  const report: QualityReport = {
    difficulty: chart.id,
    notes: notes.length,
    syncRate: synced / N,
    medianOffsetMs: offs.length ? offs[Math.floor(offs.length / 2)] : NaN,
    relevance: synced ? relSum / synced : 0,
    gridRate: onGrid / N,
    nps: notes.length / Math.max(1, len),
    peakNps: peak,
    playabilityErrors: playErr,
    inSilence,
    maxLaneShare: maxShare,
    maxSameLaneRun: maxRun,
    variety,
    wideJumps: wide,
    score: 0,
    issues,
  };
  // Punktwertung (100 = ideal)
  let score = 100;
  score -= Math.max(0, 0.95 - report.syncRate) * 120;
  if (report.syncRate < 0.85) issues.push(`nur ${(report.syncRate * 100).toFixed(0)} % der Pads auf hörbaren Ereignissen`);
  score -= Math.max(0, 0.45 - report.relevance) * 40;
  score -= Math.max(0, 0.9 - report.gridRate) * 40;
  if (report.peakNps > PEAK_LIMIT[chart.id]) {
    score -= (report.peakNps - PEAK_LIMIT[chart.id]) * 4;
    issues.push(`Spitzendichte ${report.peakNps.toFixed(1)}/s zu hoch`);
  }
  score -= playErr * 5;
  if (playErr) issues.push(`${playErr} Spielbarkeitsfehler`);
  score -= inSilence * 3;
  if (inSilence) issues.push(`${inSilence} Pads in Pausen`);
  score -= Math.max(0, maxShare - 0.45) * 60;
  score -= Math.max(0, maxRun - 6) * 2;
  if (maxRun > 8) issues.push(`${maxRun} Pads in Folge in derselben Spur`);
  score -= Math.max(0, 0.25 - variety) * 30;
  score -= Math.min(15, wide * 0.5);
  if (notes.length < 10) {
    score -= 30;
    issues.push('zu wenige Pads');
  }
  report.score = Math.max(0, Math.min(100, Math.round(score)));
  return report;
}

export interface QualityRun {
  charts: ChartDifficulty[];
  reports: QualityReport[];
  attempts: number;
}

const VARIANTS: GenOptions[] = [{}, { densityScale: 0.88 }, { minStrength: 0.3 }, { variant: 1, densityScale: 0.94 }, { variant: 2, minStrength: 0.2, densityScale: 0.82 }];

/**
 * Erzeugt alle Schwierigkeitsgrade, bewertet sie und generiert schwache Charts mit veränderten Parametern neu
 * (bis zu 5 Varianten). Je Grad gewinnt die beste Bewertung; die Notenzahl bleibt über die Grade monoton.
 */
export function generateWithQuality(input: GenInput, tempo: TempoMap, ref: RefOnset[], silences: Array<[number, number]> = [], levels?: [number, number, number, number], minScore = 80): QualityRun {
  const charts: ChartDifficulty[] = [];
  const reports: QualityReport[] = [];
  let attempts = 0;
  DIFFICULTIES.forEach((d, i) => {
    let best: { c: ChartDifficulty; r: QualityReport } | null = null;
    for (const v of VARIANTS) {
      attempts++;
      const c = generateChart(input, d, levels?.[i], v);
      const prev = charts[i - 1];
      if (prev && c.notes.length <= prev.notes.length && best) continue;
      const r = evaluateChart(c, tempo, ref, silences);
      if (!best || r.score > best.r.score) best = { c, r };
      if (r.score >= minScore) break;
    }
    charts.push(best!.c);
    reports.push(best!.r);
  });
  for (let i = 1; i < charts.length; i++) if (charts[i].level <= charts[i - 1].level) charts[i].level = Math.min(15, charts[i - 1].level + 1);
  return { charts, reports, attempts };
}

// Automatische Charts für importierte Audiodateien (DOM-frei, testbar):
// Onsets -> GenCandidates, RMS-Energie -> Abschnitte, dann der gemeinsame Chart-Generator.
import type { Onset } from '../analysis/audio';
import { generateChart, type GenCandidate, type GenInput, type GenSection } from '../core/chartgen';
import { generateWithQuality, type QualityReport } from '../core/chartquality';
import { candidatesFromAnalysis, chooseProfile, sectionsFromAnalysis } from '../analysis/candidates';
import type { SongAnalysis } from '../analysis/engine';
import { sanitize } from '../core/chartgen';
import { TempoMap } from '../core/tempo';
import type { ChartDifficulty, DifficultyId, SongSection, SongTiming } from '../core/types';

/** Analyse-Daten, die für (Neu-)Generierung gebraucht werden. Zeiten in Songzeit (s). */
export interface AnalysisData {
  onsets: Onset[];
  /** RMS je Frame. */
  rms: Float32Array;
  hopSec: number;
  /** Zeit des ersten RMS-Frames (s, Songzeit). */
  rmsStart: number;
  durationSec: number;
  /** Ergebnis der Analyse-Engine 2.0 (Songzeit). */
  engine?: SongAnalysis;
}

export const PITCH_LO = 48;
export const PITCH_HI = 84;
const CENTROID_LO = 250;
const CENTROID_HI = 6000;

/** Spektraler Schwerpunkt (Hz) -> Pseudo-MIDI 48..84 (logarithmisch), damit die Spurkontur der Helligkeit folgt. */
export function centroidToPitch(hz: number): number {
  if (!Number.isFinite(hz) || hz <= 0) return (PITCH_LO + PITCH_HI) / 2;
  const x = Math.log2(Math.max(CENTROID_LO, Math.min(CENTROID_HI, hz)) / CENTROID_LO) / Math.log2(CENTROID_HI / CENTROID_LO);
  return Math.round((PITCH_LO + x * (PITCH_HI - PITCH_LO)) * 10) / 10;
}

function rmsAt(a: AnalysisData, t: number): number {
  const i = Math.round((t - a.rmsStart) / a.hopSec);
  return i >= 0 && i < a.rms.length ? a.rms[i] : 0;
}

/**
 * Geschätzte Klingdauer (s): Zeit bis zum nächsten Onset, wenn die Energie dazwischen hoch bleibt, sonst 0.
 */
export function sustainSec(a: AnalysisData, t: number, next: number): number {
  const span = next - t;
  if (span < 0.25) return 0;
  // Pegel kurz nach dem Anschlag (Maximum der ersten ~60 ms)
  let level = 0;
  for (let k = 0; k <= 6; k++) level = Math.max(level, rmsAt(a, t + k * a.hopSec));
  if (level <= 1e-5) return 0;
  const from = Math.round((t + 0.06 - a.rmsStart) / a.hopSec);
  const to = Math.round((next - 0.03 - a.rmsStart) / a.hopSec);
  let n = 0;
  let high = 0;
  for (let i = Math.max(0, from); i <= Math.min(a.rms.length - 1, to); i++) {
    n++;
    if (a.rms[i] >= level * 0.55) high++;
  }
  return n >= 3 && high / n >= 0.85 ? span : 0;
}

/** Baut Generator-Kandidaten aus erkannten Onsets (Quantisierung übernimmt der Generator). */
export function buildCandidates(a: AnalysisData, timing: SongTiming): GenCandidate[] {
  const tempo = new TempoMap(timing);
  const ons = [...a.onsets].filter(o => Number.isFinite(o.t) && o.t >= 0 && o.t <= a.durationSec).sort((x, y) => x.t - y.t);
  if (!ons.length) return [];
  let maxS = 0;
  for (const o of ons) maxS = Math.max(maxS, o.strength);
  const norm = maxS > 0 ? 1 / maxS : 1;
  // Akzente: stärkste ~10 %
  const sortedS = ons.map(o => o.strength).sort((x, y) => y - x);
  const accentThr = sortedS[Math.max(0, Math.floor(sortedS.length * 0.1) - 1)] ?? Infinity;
  const out: GenCandidate[] = [];
  for (let i = 0; i < ons.length; i++) {
    const o = ons[i];
    const next = i + 1 < ons.length ? ons[i + 1].t : a.durationSec;
    const sus = sustainSec(a, o.t, next);
    const beat = tempo.beat(o.t);
    const dur = sus > 0 ? Math.max(0, tempo.beat(o.t + sus) - beat) : 0;
    out.push({
      beat: Math.round(beat * 10000) / 10000,
      dur: Math.round(dur * 1000) / 1000,
      pitch: centroidToPitch(o.centroid),
      strength: Math.max(0, Math.min(1, o.strength * norm)),
      source: 'audio',
      weight: 1,
      accent: o.strength >= accentThr && sortedS.length >= 5,
    });
  }
  return out;
}

/** Gesamtlänge in Beats (letzter ganzer Beat vor Songende). */
export function totalBeatsOf(timing: SongTiming, durationSec: number): number {
  return Math.max(1, Math.floor(new TempoMap(timing).beat(Math.max(0, durationSec - 0.05))));
}

/**
 * Abschnitte aus der RMS-Energie in 8-Takt-Fenstern (Energie auf 0,2..1 normiert).
 * Benachbarte Fenster mit fast gleicher Energie werden zusammengefasst; Namen „Teil 1…“.
 */
export function deriveSections(a: Pick<AnalysisData, 'rms' | 'hopSec' | 'rmsStart'>, timing: SongTiming, totalBeats: number, barsPerWindow = 8): SongSection[] {
  const tempo = new TempoMap(timing);
  const win = Math.max(1, barsPerWindow * timing.beatsPerBar);
  const raw: Array<{ beat: number; e: number }> = [];
  for (let b = 0; b < totalBeats; b += win) {
    const t0 = tempo.time(b);
    const t1 = tempo.time(Math.min(totalBeats, b + win));
    const i0 = Math.max(0, Math.floor((t0 - a.rmsStart) / a.hopSec));
    const i1 = Math.min(a.rms.length, Math.ceil((t1 - a.rmsStart) / a.hopSec));
    let s = 0;
    let n = 0;
    for (let i = i0; i < i1; i++) {
      s += a.rms[i];
      n++;
    }
    raw.push({ beat: b, e: n ? s / n : 0 });
  }
  if (!raw.length) return [{ beat: 0, name: 'Teil 1', energy: 0.7 }];
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of raw) {
    lo = Math.min(lo, r.e);
    hi = Math.max(hi, r.e);
  }
  const span = hi - lo;
  const normed = raw.map(r => ({ beat: r.beat, energy: span > 1e-6 ? 0.2 + 0.8 * ((r.e - lo) / span) : 0.7, n: 1 }));
  // Zusammenfassen
  const merged: typeof normed = [];
  for (const r of normed) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.energy - r.energy) < 0.1) {
      last.energy = (last.energy * last.n + r.energy) / (last.n + 1);
      last.n++;
    } else merged.push({ ...r });
  }
  return merged.map((r, i) => ({ beat: r.beat, name: `Teil ${i + 1}`, energy: Math.round(Math.max(0.2, Math.min(1, r.energy)) * 100) / 100 }));
}

export function genInput(a: AnalysisData, timing: SongTiming, sections: SongSection[], seed: number, genre = ''): GenInput {
  return {
    candidates: a.engine ? candidatesFromAnalysis(a.engine, timing, chooseProfile(a.engine, genre)) : buildCandidates(a, timing),
    sections: sections.map<GenSection>(s => ({ beat: s.beat, name: s.name, energy: s.energy })),
    beatsPerBar: timing.beatsPerBar,
    totalBeats: totalBeatsOf(timing, a.durationSec),
    bpm: timing.tempo[0]?.bpm ?? 120,
    seed,
    lanes: 3,
  };
}

export interface AutoChartResult {
  charts: ChartDifficulty[];
  sections: SongSection[];
  candidates: number;
  reports: QualityReport[];
}

/** Abschnitte: aus der Strukturerkennung (Intro/Drop/Break …), sonst aus der Energie. */
export function songSections(a: AnalysisData, timing: SongTiming): SongSection[] {
  return a.engine ? sectionsFromAnalysis(a.engine, timing) : deriveSections(a, timing, totalBeatsOf(timing, a.durationSec));
}

/** Erzeugt alle vier Schwierigkeiten mit Qualitätsbewertung und automatischer Neugenerierung. */
export function autoCharts(a: AnalysisData, timing: SongTiming, seed: number, genre = ''): AutoChartResult {
  const sections = songSections(a, timing);
  const input = genInput(a, timing, sections, seed, genre);
  const ref = a.engine ? a.engine.onsets : a.onsets.map(o => ({ t: o.t, strength: o.strength }));
  const run = generateWithQuality(input, new TempoMap(timing), ref, a.engine?.silences ?? []);
  const charts = run.charts.map(c => ({ ...c, author: 'PHOTONE-Editor (Autochart 2)' }));
  return { charts, sections, candidates: input.candidates.length, reports: run.reports };
}

/** Eine Schwierigkeit neu erzeugen (andere Variante). */
export function regenerateChart(a: AnalysisData, timing: SongTiming, sections: SongSection[], difficulty: DifficultyId, seed: number, genre = ''): ChartDifficulty {
  const c = generateChart(genInput(a, timing, sections, seed, genre), difficulty, undefined, { variant: seed % 7 });
  return { ...c, author: 'PHOTONE-Editor (Autochart 2)' };
}

/** Nur einen Abschnitt [fromBeat, toBeat) neu erzeugen; der Rest des Charts bleibt unverändert. */
export function regenerateRange(a: AnalysisData, timing: SongTiming, sections: SongSection[], chart: ChartDifficulty, fromBeat: number, toBeat: number, seed: number, genre = ''): ChartDifficulty {
  const fresh = regenerateChart(a, timing, sections, chart.id, seed, genre);
  const keep = chart.notes.filter(n => n.b < fromBeat - 1e-6 || n.b >= toBeat - 1e-6);
  const add = fresh.notes.filter(n => n.b >= fromBeat - 1e-6 && n.b < toBeat - 1e-6);
  const minGap = chart.id === 'easy' ? 1 : chart.id === 'normal' ? 0.5 : 0.25;
  return { ...chart, notes: sanitize([...keep, ...add], chart.lanes, minGap) };
}

/** Vorschlag für den Vorschau-Start: Beginn des ersten energiereichen Abschnitts. */
export function suggestPreviewStart(sections: SongSection[], timing: SongTiming, durationSec: number): number {
  const tempo = new TempoMap(timing);
  const loud = sections.find(s => s.energy >= 0.85 && s.beat > 0) ?? sections.find(s => s.energy >= 0.7 && s.beat > 0);
  const t = loud ? tempo.time(loud.beat) : durationSec * 0.3;
  return Math.max(0, Math.min(Math.max(0, durationSec - 12), Math.round(t * 10) / 10));
}

/**
 * Tap-Tempo: Tempo (und Phase) aus Tipp-Zeitpunkten (s). Ausreißer-robust über den Median,
 * danach lineare Regression über die Schlagnummern. Mindestens 4 Taps.
 */
export function tapTempo(times: number[]): { bpm: number; phase: number } | null {
  if (times.length < 4) return null;
  const ts = [...times].sort((a, b) => a - b);
  const iv = ts.slice(1).map((t, i) => t - ts[i]).filter(d => d > 0.15 && d < 2);
  if (iv.length < 3) return null;
  const sorted = [...iv].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)];
  // Schlagnummern relativ zum ersten Tap
  const ks = ts.map(t => Math.round((t - ts[0]) / med));
  const n = ks.length;
  let sk = 0, st = 0, skk = 0, skt = 0;
  for (let i = 0; i < n; i++) {
    sk += ks[i];
    st += ts[i];
    skk += ks[i] * ks[i];
    skt += ks[i] * ts[i];
  }
  const den = n * skk - sk * sk;
  const period = den > 0 ? (n * skt - sk * st) / den : med;
  if (!(period > 0.15 && period < 2)) return null;
  const a0 = (st - period * sk) / n;
  const bpm = Math.round((60 / period) * 100) / 100;
  if (bpm < 20 || bpm > 400) return null;
  const phase = ((a0 % period) + period) % period;
  return { bpm, phase };
}

/** Normiert den Versatz auf den ersten Taktanfang ≥ 0 s ([0, Taktlänge)). */
export function normalizeOffset(offsetSec: number, bpm: number, beatsPerBar: number): number {
  const bar = (60 / bpm) * beatsPerBar;
  if (!(bar > 0)) return Math.max(0, offsetSec);
  const o = ((offsetSec % bar) + bar) % bar;
  return Math.round((o >= bar - 1e-6 ? 0 : o) * 10000) / 10000;
}

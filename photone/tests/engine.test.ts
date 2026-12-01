import { describe, expect, it } from 'vitest';
import { analyzeSong, tempoMap, structure } from '../src/analysis/engine';
import { candidatesFromAnalysis, chooseProfile, genInputFromAnalysis, sectionsFromAnalysis, timingFromAnalysis } from '../src/analysis/candidates';
import { applyPatterns, generateChart, type GenCandidate, type GenInput } from '../src/core/chartgen';
import { evaluateChart, generateWithQuality } from '../src/core/chartquality';
import { TempoMap } from '../src/core/tempo';
import { autoCalibrationStep } from '../src/core/settings';
import type { ChartNote } from '../src/core/types';

const SR = 44100;
let seed = 1;
const rnd = (): number => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
};

/** Synthetischer Song: Kick auf jedem Beat, Snare auf 2/4, Hi-Hat auf Achteln, Melodie-Töne (gehalten) je 2 Beats. */
function song(bpm: number, seconds: number, opts: { silenceFrom?: number; silenceTo?: number; melody?: boolean } = {}): Float32Array {
  const x = new Float32Array(Math.round(seconds * SR));
  const spb = 60 / bpm;
  const add = (t0: number, len: number, f: (t: number) => number): void => {
    const s0 = Math.round(t0 * SR);
    for (let i = 0; i < len * SR && s0 + i < x.length; i++) x[s0 + i] += f(i / SR);
  };
  for (let k = 0, t = 0.5; t < seconds - 0.5; t += spb / 2, k++) {
    if (opts.silenceFrom !== undefined && t >= opts.silenceFrom && t < opts.silenceTo!) continue;
    if (k % 2 === 0) {
      let ph = 0;
      add(t, 0.3, tt => {
        ph += (50 + 120 * Math.exp(-tt / 0.03)) / SR;
        return Math.sin(2 * Math.PI * ph) * Math.exp(-tt / 0.12) * 0.8;
      });
    }
    if (k % 4 === 2) add(t, 0.2, tt => rnd() * 0.6 * Math.exp(-tt / 0.06) + Math.sin(2 * Math.PI * 190 * tt) * 0.3 * Math.exp(-tt / 0.04));
    add(t, 0.05, tt => {
      const v = rnd();
      return (v - 0.5 * rnd()) * 0.15 * Math.exp(-tt / 0.012);
    });
    if (opts.melody !== false && k % 4 === 0) {
      const f = 330 * Math.pow(2, ((k / 4) % 5) / 12);
      add(t, spb * 1.8, tt => (Math.sin(2 * Math.PI * f * tt) + 0.4 * Math.sin(4 * Math.PI * f * tt)) * 0.18 * Math.min(1, tt / 0.01) * Math.min(1, (spb * 1.8 - tt) / 0.05));
    }
  }
  return x;
}

describe('Analyse-Engine 2.0', () => {
  it('erkennt Tempo, Kick/Snare/Hi-Hat/Melodie getrennt und zeitgenau', async () => {
    const x = song(128, 24);
    const an = await analyzeSong(x, SR);
    expect(Math.abs(an.bpm - 128)).toBeLessThan(0.6);
    const spb = 60 / 128;
    const kicks = an.events.filter(e => e.kind === 'kick');
    const hats = an.events.filter(e => e.kind === 'hat');
    const mel = an.events.filter(e => e.kind === 'melody');
    expect(kicks.length).toBeGreaterThan(35);
    expect(hats.length).toBeGreaterThan(60);
    expect(mel.length).toBeGreaterThan(8);
    // Kicks liegen auf Beats (0,5 s + k·spb) mit < 15 ms Fehler
    const errs = kicks.map(e => {
      const k = Math.round((e.t - 0.5) / spb);
      return Math.abs(e.t - (0.5 + k * spb));
    });
    errs.sort((a, b) => a - b);
    expect(errs[Math.floor(errs.length / 2)]).toBeLessThan(0.015);
    // gehaltene Melodietöne werden als lang erkannt
    expect(mel.filter(e => e.dur > spb).length).toBeGreaterThan(mel.length * 0.4);
  });

  it('findet stille Passagen und setzt dort keine Kandidaten', async () => {
    const x = song(120, 30, { silenceFrom: 12, silenceTo: 18 });
    const an = await analyzeSong(x, SR);
    expect(an.silences.some(([a, b]) => a < 13 && b > 17)).toBe(true);
    const timing = timingFromAnalysis(an);
    const cands = candidatesFromAnalysis(an, timing, 'balanced');
    const tm = new TempoMap(timing);
    expect(cands.some(c => tm.time(c.beat) > 12.8 && tm.time(c.beat) < 17.2)).toBe(false);
  });

  it('Tempo-Map: konstant ohne echte Wechsel, stückweise bei anhaltendem Wechsel', () => {
    const steady = Array.from({ length: 160 }, (_, i) => i * 0.5 + (i % 3 === 0 ? 0.004 : -0.002));
    expect(tempoMap(steady, 120, 0)).toEqual([{ beat: 0, bpm: 120 }]);
    const change = [...Array.from({ length: 80 }, (_, i) => i * 0.5), ...Array.from({ length: 80 }, (_, i) => 40 + i * 0.4)];
    const tm = tempoMap(change, 120, 0);
    expect(tm.length).toBeGreaterThan(1);
    expect(tm[tm.length - 1].bpm).toBeCloseTo(150, 0);
  });

  it('Struktur: Drop nach ruhigem Teil, Break bei wenig Energie', () => {
    const hop = 0.01;
    const e = new Float32Array(Math.round(64 / hop));
    for (let i = 0; i < e.length; i++) {
      const t = i * hop;
      e[i] = t < 16 ? 0.25 : t < 32 ? 1 : t < 48 ? 0.15 : 0.95;
    }
    const s = structure(e, hop, 0, 2, 64);
    expect(s.some(x => x.kind === 'drop')).toBe(true);
    expect(s.some(x => x.kind === 'break')).toBe(true);
  });

  it('komplette Import-Pipeline liefert gültige, synchrone, spielbare Charts', async () => {
    const x = song(124, 40);
    const an = await analyzeSong(x, SR);
    const timing = timingFromAnalysis(an);
    const sections = sectionsFromAnalysis(an, timing);
    const input = genInputFromAnalysis(an, timing, sections, chooseProfile(an, 'House'), 3);
    const run = generateWithQuality(input, new TempoMap(timing), an.onsets, an.silences);
    expect(run.charts).toHaveLength(4);
    for (const r of run.reports) {
      expect(r.syncRate).toBeGreaterThan(0.9);
      expect(r.playabilityErrors).toBe(0);
    }
    for (let i = 1; i < 4; i++) expect(run.charts[i].notes.length).toBeGreaterThanOrEqual(run.charts[i - 1].notes.length);
  });
});

describe('Beatmap-Engine 2.0', () => {
  const base = (cands: GenCandidate[]): GenInput => ({ candidates: cands, sections: [{ beat: 0, name: 'A', energy: 0.8 }], beatsPerBar: 4, totalBeats: 128, bpm: 120, seed: 1 });
  const kickRow = (accent: (b: number) => boolean): GenCandidate[] =>
    Array.from({ length: 256 }, (_, i) => ({ beat: i / 2, dur: 0, pitch: 40 + ((i * 7) % 12), strength: 0.8, source: 'kick', weight: 1, accent: accent(i / 2), role: 'kick' }));

  it('setzt Swipes nur auf Akzente, nie zufällig', () => {
    const c = generateChart(base(kickRow(() => false)), 'hard');
    expect(c.notes.filter(n => n.type === 'swipe').length).toBe(0);
    const c2 = generateChart(base(kickRow(b => b % 16 === 0)), 'hard');
    const sw = c2.notes.filter(n => n.type === 'swipe');
    expect(sw.length).toBeGreaterThan(0);
    for (const n of sw) expect(n.b % 16).toBe(0);
  });

  it('Pads liegen ausschließlich auf Kandidaten (hörbaren Ereignissen)', () => {
    const cands = kickRow(() => false).filter((_, i) => i % 3 !== 1);
    const beats = new Set(cands.map(c => c.beat));
    const c = generateChart(base(cands), 'extreme');
    for (const n of c.notes) expect(beats.has(n.b)).toBe(true);
  });

  it('Pattern-System wiederholt gleiche Rhythmen mit wiedererkennbaren (ggf. gespiegelten) Spurfolgen', () => {
    const bar: ChartNote[] = [
      { b: 0, lane: 0, type: 'tap' },
      { b: 1, lane: 1, type: 'tap' },
      { b: 2, lane: 2, type: 'tap' },
      { b: 3, lane: 1, type: 'tap' },
    ];
    const notes: ChartNote[] = [];
    for (let k = 0; k < 4; k++) for (const n of bar) notes.push({ ...n, b: n.b + k * 4, lane: (n.lane + k) % 3 });
    const out = applyPatterns(notes, 4, 3, 0.5, 0.5);
    const lanes = (k: number): number[] => out.filter(n => n.b >= k * 4 && n.b < k * 4 + 4).map(n => n.lane);
    expect(lanes(1)).toEqual(lanes(0));
    expect(lanes(2)).toEqual(lanes(0).map(l => 2 - l));
    expect(lanes(3)).toEqual(lanes(0));
  });

  it('Qualitätsbewertung erkennt asynchrone Charts und Pads in Pausen', () => {
    const tm = new TempoMap({ offsetSec: 0, tempo: [{ beat: 0, bpm: 120 }], beatsPerBar: 4 });
    const ref = Array.from({ length: 64 }, (_, i) => ({ t: i * 0.5, strength: 0.8 }));
    const good = { id: 'normal' as const, level: 3, lanes: 3, notes: Array.from({ length: 64 }, (_, i) => ({ b: i, lane: i % 3, type: 'tap' as const })) };
    const shifted = { ...good, notes: good.notes.map(n => ({ ...n, b: n.b + 0.12 })) };
    expect(evaluateChart(good, tm, ref).score).toBeGreaterThan(90);
    const bad = evaluateChart(shifted, tm, ref);
    expect(bad.syncRate).toBeLessThan(0.1);
    expect(bad.score).toBeLessThan(40);
    expect(evaluateChart(good, tm, ref, [[10, 20]]).inSilence).toBeGreaterThan(15);
  });
});

describe('Automatische Kalibrierung', () => {
  it('passt nur bei ausreichend vielen, gleichmäßigen Treffern gedämpft an', () => {
    expect(autoCalibrationStep(20, 20, 200)).toBe(8);
    expect(autoCalibrationStep(80, 20, 200)).toBe(15);
    expect(autoCalibrationStep(-30, 20, 200)).toBe(-12);
    expect(autoCalibrationStep(20, 60, 200)).toBe(0);
    expect(autoCalibrationStep(20, 20, 30)).toBe(0);
    expect(autoCalibrationStep(4, 10, 200)).toBe(0);
  });
});

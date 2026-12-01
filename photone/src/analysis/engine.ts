// PHOTONE Analyse-Engine 2.0 (DOM-frei, läuft im Browser und in Node).
//
// Pipeline:
//  1. Mono + Dezimierung auf ~22–24 kHz (halbiert die Rechenzeit auf dem iPhone, Hi-Hats bleiben erhalten)
//  2. STFT (Hann 512, Hop 128 ≈ 5,4 ms) -> 56 logarithmische Bänder (30 Hz – 11 kHz) + Chroma
//  3. Harmonic-Percussive Source Separation (Median über Zeit bzw. Frequenz, weiche Wiener-Masken)
//  4. Getrennte Onset-Funktionen: Kick (perkussiv < 150 Hz), Snare/Clap (perkussiv 150–500 Hz + 1,5–5 kHz),
//     Hi-Hat (perkussiv > 6 kHz), Bass (harmonisch 40–220 Hz), Melodie/Gesang (harmonisch 200–4000 Hz)
//  5. Adaptive Peak-Detection (gleitender Median + Mindestabstand, parabolische Subframe-Interpolation)
//  6. Sustain-Messung harmonischer Ereignisse (für Holds), Tonhöhen-Schwerpunkt (für Spurkonturen)
//  7. Tempo (Autokorrelation + Oktav-/Triolenprüfung) und Beat-Tracking per dynamischer Programmierung,
//     Takt-Eins (Chroma-/Energie-Novelty), Tempo-Map bei Tempowechseln
//  8. Struktur: Energie je Takt, Drops, Build-ups, Breaks, stille Passagen
import { downbeatOffset, estimateTempo, fft, onsetEnvelope, type OnsetEnvelope } from './audio';

export type EventKind = 'kick' | 'snare' | 'hat' | 'bass' | 'melody';
export const EVENT_KINDS: readonly EventKind[] = ['kick', 'snare', 'hat', 'bass', 'melody'];

export interface AudioEvent {
  /** Zeit (s) in der Audiodatei. */
  t: number;
  kind: EventKind;
  /** 0..1, relativ zur Ereignisklasse und zur lokalen Lautheit. */
  strength: number;
  /** Klingdauer (s) – nur harmonische Ereignisse. */
  dur: number;
  /** Pseudo-Tonhöhe (MIDI) für Konturen. */
  pitch: number;
}

export interface StructureSection {
  start: number;
  end: number;
  energy: number;
  kind: 'intro' | 'verse' | 'build' | 'drop' | 'break' | 'outro';
}

export interface SongAnalysis {
  durationSec: number;
  bpm: number;
  /** Zeit (s) einer Takt-Eins (≥ 0). */
  downbeat: number;
  beats: number[];
  tempoConfidence: number;
  tempoCandidates: Array<{ bpm: number; score: number }>;
  /** Tempo-Map (Beat 0 = downbeat); ein Eintrag = konstantes Tempo. */
  tempo: Array<{ beat: number; bpm: number }>;
  events: AudioEvent[];
  sections: StructureSection[];
  silences: Array<[number, number]>;
  /** Anteil perkussiver Energie 0..1 (Genre-Hinweis). */
  percussiveRatio: number;
  /** Lautheit je Analyse-Frame (für Visualisierung/Abschnitte). */
  energy: Float32Array;
  hopSec: number;
  /** Bandspektrogramm für den Editor (Uint8, frames × bands, jeder 4. Frame). */
  spectro: { data: Uint8Array; bands: number; hopSec: number };
  /** Alle Onsets (vereinigt) – Referenz für die Qualitätskontrolle. */
  onsets: Array<{ t: number; strength: number }>;
}

export interface EngineOptions {
  onProgress?: (p: number) => void;
  yieldEvery?: number;
  isCancelled?: () => boolean;
  beatsPerBar?: number;
}

const NB = 56;
const FMIN = 30;
const FMAX = 11000;

export class EngineCancelled extends Error {
  constructor() {
    super('Analyse abgebrochen');
  }
}

function decimate(x: Float32Array, sr: number): { y: Float32Array; sr: number } {
  if (sr < 32000) return { y: x, sr };
  // Halbband-Tiefpass (7 Taps) + Faktor 2
  const n = Math.floor(x.length / 2);
  const y = new Float32Array(n);
  const h = [-0.0322, 0, 0.2822, 0.5, 0.2822, 0, -0.0322];
  for (let i = 0; i < n; i++) {
    let s = 0;
    const c = i * 2;
    for (let k = 0; k < 7; k++) {
      const j = c + k - 3;
      if (j >= 0 && j < x.length) s += x[j] * h[k];
    }
    y[i] = s;
  }
  return { y, sr: sr / 2 };
}

/** Quickselect-Median eines kleinen Arrays (in place). */
function median(a: Float32Array, n: number): number {
  const k = n >> 1;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const p = a[(lo + hi) >> 1];
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (a[i] < p) i++;
      while (a[j] > p) j--;
      if (i <= j) {
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
  return a[k];
}

function percentile(arr: ArrayLike<number>, q: number): number {
  const s = Array.from(arr).filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return 0;
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
}

interface Peak {
  i: number;
  frac: number;
  v: number;
}

/** Adaptive Spitzenwahl: Wert > gleitender Median·k + delta, lokales Maximum, Mindestabstand. */
function adaptivePeaks(f: Float32Array, win: number, delta: number, minGap: number, k = 1.0): Peak[] {
  const n = f.length;
  const out: Peak[] = [];
  const buf = new Float32Array(win * 2 + 1);
  let last = -Infinity;
  for (let i = 2; i < n - 2; i++) {
    const v = f[i];
    if (v <= f[i - 1] || v < f[i + 1] || v < f[i - 2] || v < f[i + 2]) continue;
    let m = 0;
    for (let j = i - win; j <= i + win; j++) buf[m++] = f[Math.max(0, Math.min(n - 1, j))];
    const thr = median(buf, m) * k + delta;
    if (v <= thr) continue;
    if (i - last < minGap) {
      if (out.length && v > out[out.length - 1].v) out.pop();
      else continue;
    }
    const a = f[i - 1];
    const c = f[i + 1];
    const den = a - 2 * v + c;
    const frac = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
    out.push({ i, frac, v: v - thr });
    last = i;
  }
  return out;
}

const tick = (o: EngineOptions, n: number): Promise<void> | null => {
  if (o.isCancelled?.()) throw new EngineCancelled();
  if (o.yieldEvery && n % o.yieldEvery === 0) return new Promise(r => setTimeout(r, 0));
  return null;
};

export async function analyzeSong(mono0: Float32Array, sr0: number, o: EngineOptions = {}): Promise<SongAnalysis> {
  const { y: mono, sr } = decimate(mono0, sr0);
  const size = 512;
  const hop = 128;
  const hopSec = hop / sr;
  const frames = Math.max(0, Math.floor((mono.length - size) / hop) + 1);
  const durationSec = mono0.length / sr0;
  // ---------------------------------------------------------------- STFT -> Bänder
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const bins = size / 2;
  const binBand = new Int16Array(bins).fill(-1);
  const bandHz = new Float32Array(NB);
  for (let b = 0; b < NB; b++) bandHz[b] = FMIN * Math.pow(FMAX / FMIN, (b + 0.5) / NB);
  for (let k = 1; k < bins; k++) {
    const hz = (k * sr) / size;
    if (hz < FMIN || hz > FMAX) continue;
    binBand[k] = Math.min(NB - 1, Math.floor((Math.log(hz / FMIN) / Math.log(FMAX / FMIN)) * NB));
  }
  // Niedrige Bänder ohne eigenen Bin: aus Nachbar-Bin füllen
  const bandBins: number[][] = Array.from({ length: NB }, () => []);
  for (let k = 1; k < bins; k++) if (binBand[k] >= 0) bandBins[binBand[k]].push(k);
  for (let b = 0; b < NB; b++) {
    if (!bandBins[b].length) {
      const k = Math.max(1, Math.min(bins - 1, Math.round((bandHz[b] * size) / sr)));
      bandBins[b].push(k);
    }
  }
  const binPc = new Int8Array(bins).fill(-1);
  for (let k = 1; k < bins; k++) {
    const hz = (k * sr) / size;
    if (hz < 90 || hz > 2400) continue;
    binPc[k] = ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12;
  }
  const S = new Float32Array(frames * NB);
  const chroma = new Float32Array(frames * 12);
  const rms = new Float32Array(frames);
  const mag = new Float32Array(bins);
  for (let f = 0; f < frames; f++) {
    const off = f * hop;
    let e = 0;
    for (let i = 0; i < size; i++) {
      const v = mono[off + i];
      re[i] = v * win[i];
      im[i] = 0;
      e += v * v;
    }
    rms[f] = Math.sqrt(e / size);
    fft(re, im);
    for (let k = 1; k < bins; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      mag[k] = m;
      const pc = binPc[k];
      if (pc >= 0) chroma[f * 12 + pc] += m;
    }
    for (let b = 0; b < NB; b++) {
      let s = 0;
      for (const k of bandBins[b]) s += mag[k];
      S[f * NB + b] = s / bandBins[b].length;
    }
    const w = tick(o, f + 1);
    if (w) {
      o.onProgress?.((f / frames) * 0.45);
      await w;
    }
  }
  // ---------------------------------------------------------------- HPSS
  const TH = 15; // ±15 Frames ≈ ±80 ms (harmonisch: zeitlich glatt)
  const FB = 4; // ±4 Bänder (perkussiv: spektral breit)
  const H = new Float32Array(frames * NB);
  const P = new Float32Array(frames * NB);
  const tmp = new Float32Array(TH * 2 + 1);
  const tmpF = new Float32Array(FB * 2 + 1);
  // Harmonisch: Median über Zeit, nur jeden 2. Frame berechnet und interpoliert
  for (let b = 0; b < NB; b++) {
    for (let f = 0; f < frames; f += 2) {
      let m = 0;
      for (let j = f - TH; j <= f + TH; j += 1) tmp[m++] = S[Math.max(0, Math.min(frames - 1, j)) * NB + b];
      const med = median(tmp, m);
      H[f * NB + b] = med;
      if (f + 1 < frames) H[(f + 1) * NB + b] = med;
    }
    const w = tick(o, b + 1);
    if (w) {
      o.onProgress?.(0.45 + (b / NB) * 0.2);
      await w;
    }
  }
  for (let f = 0; f < frames; f++) {
    for (let b = 0; b < NB; b++) {
      let m = 0;
      for (let j = b - FB; j <= b + FB; j++) tmpF[m++] = S[f * NB + Math.max(0, Math.min(NB - 1, j))];
      P[f * NB + b] = median(tmpF, m);
    }
  }
  let pSum = 0;
  let hSum = 0;
  for (let i = 0; i < S.length; i++) {
    const h2 = H[i] * H[i];
    const p2 = P[i] * P[i];
    const den = h2 + p2 + 1e-12;
    const s = S[i];
    H[i] = (s * h2) / den;
    P[i] = (s * p2) / den;
    hSum += H[i];
    pSum += P[i];
  }
  o.onProgress?.(0.7);
  // ---------------------------------------------------------------- Onset-Funktionen
  const bandOf = (hz: number): number => Math.max(0, Math.min(NB - 1, Math.floor((Math.log(hz / FMIN) / Math.log(FMAX / FMIN)) * NB)));
  const groups: Record<EventKind, { src: Float32Array; ranges: Array<[number, number]>; lag: number; summed?: boolean }> = {
    kick: { src: P, ranges: [[bandOf(35), bandOf(150)]], lag: 2, summed: true },
    snare: { src: P, ranges: [[bandOf(160), bandOf(450)], [bandOf(1500), bandOf(5000)]], lag: 2 },
    hat: { src: P, ranges: [[bandOf(6500), NB - 1]], lag: 1 },
    bass: { src: H, ranges: [[bandOf(40), bandOf(220)]], lag: 3 },
    melody: { src: H, ranges: [[bandOf(220), bandOf(4000)]], lag: 3 },
  };
  const odf: Record<EventKind, Float32Array> = {} as Record<EventKind, Float32Array>;
  const level: Record<EventKind, Float32Array> = {} as Record<EventKind, Float32Array>;
  for (const kind of EVENT_KINDS) {
    const g = groups[kind];
    const lv = new Float32Array(frames);
    const d = new Float32Array(frames);
    // Bandweiser Spektralfluss (log-komprimiert): erfasst auch Tonhöhenwechsel ohne Lautstärkeänderung.
    for (let f = 0; f < frames; f++) {
      let s = 0;
      let flux = 0;
      for (const [a, b] of g.ranges) {
        for (let k = a; k <= b; k++) {
          const v = g.src[f * NB + k];
          s += v;
          if (f >= g.lag) {
            const dv = Math.log1p(200 * v) - Math.log1p(200 * g.src[(f - g.lag) * NB + k]);
            if (dv > 0) flux += dv;
          }
        }
      }
      lv[f] = Math.log1p(100 * s);
      d[f] = g.summed ? (f >= g.lag ? Math.max(0, lv[f] - lv[f - g.lag]) : 0) : flux;
    }
    // Normierung auf das 99,5-%-Perzentil
    const p = percentile(d, 0.995) || 1;
    for (let f = 0; f < frames; f++) d[f] = Math.min(1.5, d[f] / p);
    odf[kind] = d;
    level[kind] = lv;
  }
  // Latenz: Fluss mit Lag L reagiert, sobald der Transient im Fenster liegt (empirisch kalibriert, siehe Tests)
  const latency = (0.62 * size) / sr;
  // Klassen-spezifische Feinkorrektur (gemessen an Ground-Truth-Songs, tools/charts/engine-eval.ts)
  const KIND_SHIFT: Record<EventKind, number> = { kick: -0.004, snare: -0.004, hat: 0, bass: -0.012, melody: -0.012 };
  // ---------------------------------------------------------------- Ereignisse
  const loud = new Float32Array(frames);
  {
    // geglättete Lautheit (≈ 0,4 s) für die Gewichtung leiser Passagen
    const w = Math.round(0.2 / hopSec);
    let acc = 0;
    const cum = new Float64Array(frames + 1);
    for (let f = 0; f < frames; f++) cum[f + 1] = cum[f] + rms[f];
    for (let f = 0; f < frames; f++) {
      const a = Math.max(0, f - w);
      const b = Math.min(frames, f + w + 1);
      acc = (cum[b] - cum[a]) / (b - a);
      loud[f] = acc;
    }
  }
  const loudRef = percentile(loud, 0.9) || 1;
  const params: Record<EventKind, { gap: number; delta: number; k: number }> = {
    kick: { gap: 0.09, delta: 0.12, k: 1.3 },
    snare: { gap: 0.09, delta: 0.12, k: 1.3 },
    hat: { gap: 0.055, delta: 0.1, k: 1.3 },
    bass: { gap: 0.11, delta: 0.1, k: 1.4 },
    melody: { gap: 0.1, delta: 0.09, k: 1.4 },
  };
  const events: AudioEvent[] = [];
  for (const kind of EVENT_KINDS) {
    const pr = params[kind];
    const peaks = adaptivePeaks(odf[kind], Math.round(0.3 / hopSec), pr.delta, Math.round(pr.gap / hopSec), pr.k);
    for (const pk of peaks) {
      const t = (pk.i + pk.frac) * hopSec + latency + KIND_SHIFT[kind];
      if (t < 0 || t > durationSec) continue;
      const lw = Math.min(1, Math.max(0.15, loud[pk.i] / loudRef));
      let dur = 0;
      let pitch = 60;
      if (kind === 'melody' || kind === 'bass') {
        // Sustain: harmonischer Pegel bleibt über 1/2 des Spitzenwerts (in log-Lautheit: −0,7)
        const lv = level[kind];
        const peakLv = Math.max(lv[pk.i], lv[Math.min(frames - 1, pk.i + 3)]);
        let f = pk.i + 2;
        const maxF = Math.min(frames - 1, pk.i + Math.round(4 / hopSec));
        while (f < maxF && lv[f] > peakLv - 0.7) f++;
        dur = (f - pk.i) * hopSec;
        // Tonhöhen-Schwerpunkt im harmonischen Spektrum
        let num = 0;
        let den = 0;
        const [a, b] = groups[kind].ranges[0];
        for (let k2 = a; k2 <= b; k2++) {
          const v = H[Math.min(frames - 1, pk.i + 4) * NB + k2];
          num += v * Math.log2(bandHz[k2] / 440);
          den += v;
        }
        pitch = den > 0 ? 69 + 12 * (num / den) : 60;
      } else pitch = kind === 'kick' ? 38 : kind === 'snare' ? 52 : 74;
      events.push({ t, kind, strength: Math.min(1, pk.v * 0.9 + 0.1) * (0.4 + 0.6 * lw), dur, pitch });
    }
    o.onProgress?.(0.72 + 0.03 * EVENT_KINDS.indexOf(kind));
  }
  events.sort((a, b) => a.t - b.t);
  // ---------------------------------------------------------------- Tempo, Beats, Takt-Eins
  const env = new Float32Array(frames);
  const low = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    env[f] = odf.kick[f] + odf.snare[f] * 0.8 + odf.hat[f] * 0.12 + odf.melody[f] * 0.3 + odf.bass[f] * 0.3;
    low[f] = odf.kick[f] + odf.bass[f] * 0.3;
  }
  const envMax = Math.max(...Array.from(env).slice(0, Math.min(frames, 400000))) || 1;
  const lowMax = Math.max(...Array.from(low).slice(0, Math.min(frames, 400000))) || 1;
  for (let f = 0; f < frames; f++) {
    env[f] /= envMax;
    low[f] /= lowMax;
  }
  // Tempo/Takt-Eins: bewährte Vollband-Hüllkurve (Hop 512, Fenster 2048) auf dem Originalsignal
  const oe: OnsetEnvelope = await onsetEnvelope(mono0, sr0, { hop: 256, size: 1024, yieldEvery: o.yieldEvery ? 400 : 0 });
  const est = estimateTempo(oe, { min: 70, max: 200 });
  const bpm = Number.isFinite(est.bpm) ? est.bpm : 120;
  o.onProgress?.(0.9);
  const beats = trackBeats(env, hopSec, latency, bpm);
  // Phase aus den getrackten Beats (robuster Median der Restfehler zum idealen Raster)
  const period = 60 / bpm;
  let phase = est.offsetSec;
  if (beats.length > 8) {
    const res = beats.map(b => ((((b - phase) / period) % 1) + 1.5) % 1 - 0.5).sort((a, b) => a - b);
    phase += res[Math.floor(res.length / 2)] * period;
  }
  let down = downbeatOffset(oe, bpm, ((phase % period) + period) % period, o.beatsPerBar ?? 4);
  const barLen = period * (o.beatsPerBar ?? 4);
  while (down - barLen >= -0.02) down -= barLen;
  if (down < 0) down += barLen;
  const tempo = tempoMap(beats, bpm, down);
  // ---------------------------------------------------------------- Struktur
  const silences: Array<[number, number]> = [];
  {
    const thr = Math.max(percentile(loud, 0.5) * 0.08, 0.0015);
    let start = -1;
    for (let f = 0; f <= frames; f++) {
      const quiet = f < frames && loud[f] < thr;
      if (quiet && start < 0) start = f;
      if (!quiet && start >= 0) {
        if ((f - start) * hopSec >= 0.6) silences.push([start * hopSec, f * hopSec]);
        start = -1;
      }
    }
  }
  const sections = structure(loud, hopSec, down, barLen, durationSec);
  // vereinigte Onsets (Referenz für die QA)
  const onsets: Array<{ t: number; strength: number }> = [];
  for (const e of events) {
    const last = onsets[onsets.length - 1];
    if (last && e.t - last.t < 0.02) last.strength = Math.max(last.strength, e.strength);
    else onsets.push({ t: e.t, strength: e.strength });
  }
  // Spektrogramm für den Editor (jeder 4. Frame, 8 Bit)
  const sf = 4;
  const sn = Math.floor(frames / sf);
  const spec = new Uint8Array(sn * NB);
  let smax = 0;
  for (let i = 0; i < S.length; i += 7) smax = Math.max(smax, Math.log1p(50 * S[i]));
  for (let i = 0; i < sn; i++) for (let b = 0; b < NB; b++) spec[i * NB + b] = Math.min(255, Math.round((Math.log1p(50 * S[i * sf * NB + b]) / (smax || 1)) * 255));
  o.onProgress?.(1);
  return {
    durationSec,
    bpm: Math.round(bpm * 100) / 100,
    downbeat: down,
    beats,
    tempoConfidence: est.confidence,
    tempoCandidates: est.candidates,
    tempo,
    events,
    sections,
    silences,
    percussiveRatio: pSum / Math.max(1e-9, pSum + hSum),
    energy: loud,
    hopSec,
    spectro: { data: spec, bands: NB, hopSec: hopSec * sf },
    onsets,
  };
}

/** Beat-Tracking per dynamischer Programmierung (Ellis 2007): Onset-Stärke + Tempo-Konsistenz. */
export function trackBeats(env: Float32Array, hopSec: number, latency: number, bpm: number): number[] {
  const n = env.length;
  const P = 60 / bpm / hopSec;
  if (!(P > 2) || n < P * 4) return [];
  // Glätten (Gauß ~ 20 ms)
  const o = new Float32Array(n);
  const g = Math.max(1, Math.round(0.01 / hopSec));
  for (let i = 0; i < n; i++) {
    let s = 0;
    let w = 0;
    for (let j = -2 * g; j <= 2 * g; j++) {
      const k = i + j;
      if (k < 0 || k >= n) continue;
      const ww = Math.exp(-0.5 * (j / g) ** 2);
      s += env[k] * ww;
      w += ww;
    }
    o[i] = s / w;
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += o[i];
  mean /= n;
  let sd = 0;
  for (let i = 0; i < n; i++) sd += (o[i] - mean) ** 2;
  sd = Math.sqrt(sd / n) || 1;
  for (let i = 0; i < n; i++) o[i] = (o[i] - mean) / sd;
  const alpha = 120;
  const C = new Float32Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.round(P * 0.8);
  const hi = Math.round(P * 1.25);
  for (let t = 0; t < n; t++) {
    let best = 0;
    let bi = -1;
    for (let d = lo; d <= hi; d++) {
      const tau = t - d;
      if (tau < 0) break;
      const pen = Math.log(d / P);
      const v = C[tau] - alpha * pen * pen;
      if (bi < 0 || v > best) {
        best = v;
        bi = tau;
      }
    }
    C[t] = o[t] + (bi >= 0 ? Math.max(0, best) : 0);
    back[t] = bi >= 0 && best > 0 ? bi : -1;
  }
  // Ende: bestes C in der letzten Periode
  let end = n - 1;
  for (let t = Math.max(0, n - Math.round(P)); t < n; t++) if (C[t] > C[end]) end = t;
  const out: number[] = [];
  for (let t = end; t >= 0; t = back[t]) {
    out.push(t * hopSec + latency);
    if (back[t] < 0) break;
  }
  return out.reverse();
}

/** Tempo-Map aus getrackten Beats: konstant, falls Abweichung < 1,5 %, sonst stückweise je 16 Beats. */
export function tempoMap(beats: number[], bpm: number, downbeat: number): Array<{ beat: number; bpm: number }> {
  if (beats.length < 64) return [{ beat: 0, bpm }];
  const blocks: number[] = [];
  for (let i = 0; i + 16 < beats.length; i += 16) blocks.push(60 / ((beats[i + 16] - beats[i]) / 16));
  // Ein Tempowechsel gilt nur, wenn mindestens zwei aufeinanderfolgende Blöcke > 3 % gleichsinnig abweichen
  let sustained = false;
  for (let i = 1; i < blocks.length; i++) {
    const a = blocks[i - 1] / bpm - 1;
    const b = blocks[i] / bpm - 1;
    if (Math.abs(a) > 0.03 && Math.abs(b) > 0.03 && Math.sign(a) === Math.sign(b)) sustained = true;
  }
  if (!sustained) return [{ beat: 0, bpm }];
  const period = 60 / bpm;
  const pts: Array<{ beat: number; bpm: number }> = [];
  const firstIdx = Math.max(0, beats.findIndex(b => b >= downbeat - period * 0.5));
  for (let i = firstIdx; i + 16 < beats.length; i += 16) {
    const local = Math.round((60 / ((beats[i + 16] - beats[i]) / 16)) * 100) / 100;
    const beat = i - firstIdx;
    if (!pts.length) pts.push({ beat: 0, bpm: local });
    else if (Math.abs(local / pts[pts.length - 1].bpm - 1) > 0.02) pts.push({ beat, bpm: local });
  }
  return pts.length ? pts : [{ beat: 0, bpm }];
}

/** Abschnitte aus Energie je Takt: Drops (Sprung nach oben auf hohe Energie), Build-ups, Breaks, Intro/Outro. */
export function structure(loud: Float32Array, hopSec: number, downbeat: number, barLen: number, durationSec: number): StructureSection[] {
  const bars: number[] = [];
  for (let t = downbeat; t < durationSec - 0.5; t += barLen) {
    const a = Math.floor(t / hopSec);
    const b = Math.min(loud.length, Math.floor((t + barLen) / hopSec));
    let s = 0;
    for (let f = a; f < b; f++) s += loud[f];
    bars.push(b > a ? s / (b - a) : 0);
  }
  if (!bars.length) return [{ start: 0, end: durationSec, energy: 0.6, kind: 'verse' }];
  const hiE = percentile(bars, 0.95) || 1;
  const e = bars.map(x => Math.min(1, x / hiE));
  // auf 4-Takt-Gruppen glätten
  const groups: Array<{ bar: number; energy: number }> = [];
  for (let i = 0; i < e.length; i += 4) {
    const seg = e.slice(i, i + 4);
    groups.push({ bar: i, energy: seg.reduce((a, b) => a + b, 0) / seg.length });
  }
  const out: StructureSection[] = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const prev = groups[gi - 1]?.energy ?? 0;
    const next = groups[gi + 1]?.energy ?? g.energy;
    let kind: StructureSection['kind'] = 'verse';
    if (gi === 0 && g.energy < 0.7) kind = 'intro';
    else if (gi === groups.length - 1 && g.energy < 0.75) kind = 'outro';
    else if (g.energy >= 0.78 && g.energy - prev > 0.18) kind = 'drop';
    else if (g.energy >= 0.8) kind = out[out.length - 1]?.kind === 'drop' ? 'drop' : 'verse';
    else if (g.energy < 0.45) kind = 'break';
    else if (next - g.energy > 0.2) kind = 'build';
    const start = gi === 0 ? 0 : downbeat + g.bar * barLen;
    const end = Math.min(durationSec, downbeat + (g.bar + 4) * barLen);
    const lastSec = out[out.length - 1];
    if (lastSec && lastSec.kind === kind && Math.abs(lastSec.energy - g.energy) < 0.12) {
      lastSec.end = end;
      lastSec.energy = (lastSec.energy + g.energy) / 2;
    } else out.push({ start, end, energy: Math.max(0.15, Math.min(1, g.energy)), kind });
  }
  return out;
}

export const SECTION_LABEL: Record<StructureSection['kind'], string> = {
  intro: 'Intro',
  verse: 'Strophe',
  build: 'Build-up',
  drop: 'Drop',
  break: 'Break',
  outro: 'Outro',
};

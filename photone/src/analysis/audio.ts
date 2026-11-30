// Audioanalyse (DOM-frei): FFT, Onset-Erkennung (Spektralfluss), Tempo- und Beat-Phasen-Schätzung.
// Genutzt vom Editor (importierte Songs) und vom QA-Werkzeug (Prüfung der eingebauten Beatmaps).

export interface OnsetEnvelope {
  env: Float32Array;
  /** Sekunden pro Frame. */
  hopSec: number;
  /** Spektraler Schwerpunkt je Frame (Hz) – als Tonhöhen-Ersatz für Spurkonturen. */
  centroid: Float32Array;
  /** Energie (RMS) je Frame. */
  rms: Float32Array;
  /** Spektralfluss nur im Bassbereich (< 250 Hz) – Kick/Bass-betont, für die Tempo-Schätzung. */
  low: Float32Array;
  /** Chroma (12 Tonklassen je Frame, unnormiert) – für Akkordwechsel/Takt-Eins. */
  chroma: Float32Array;
  /** Zeitkorrektur: Frame-Index * hop -> tatsächlicher Onset (log-Fluss reagiert, sobald der Transient ins Fenster eintritt). */
  latencySec: number;
}

export interface Onset {
  t: number;
  strength: number;
  centroid: number;
}

export interface TempoEstimate {
  bpm: number;
  confidence: number;
  /** Zeit (s) eines Beats – Phase des Beat-Rasters. */
  offsetSec: number;
  /** Kandidaten (bpm, score) absteigend. */
  candidates: Array<{ bpm: number; score: number }>;
}

/** In-place Radix-2-FFT (re, im). n muss Zweierpotenz sein. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const n = channels[0].length;
  const out = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) out[i] += ch[i] / channels.length;
  return out;
}

/**
 * Onset-Hüllkurve per log-komprimiertem Spektralfluss (Halbwellen-gleichgerichtet).
 * `onProgress` und `yieldEvery` erlauben kooperatives Rechnen im Browser.
 */
export async function onsetEnvelope(mono: Float32Array, sr: number, o: { hop?: number; size?: number; onProgress?: (p: number) => void; yieldEvery?: number } = {}): Promise<OnsetEnvelope> {
  const hop = o.hop ?? 512;
  const size = o.size ?? 2048;
  const frames = Math.max(0, Math.floor((mono.length - size) / hop) + 1);
  const env = new Float32Array(frames);
  const centroid = new Float32Array(frames);
  const rms = new Float32Array(frames);
  const low = new Float32Array(frames);
  const chroma = new Float32Array(frames * 12);
  // Zuordnung FFT-Bin -> Tonklasse (80 Hz – 2,5 kHz)
  const binPc = new Int8Array(size / 2).fill(-1);
  for (let k = 1; k < size / 2; k++) {
    const hz = (k * sr) / size;
    if (hz < 80 || hz > 2500) continue;
    const midi = 69 + 12 * Math.log2(hz / 440);
    binPc[k] = ((Math.round(midi) % 12) + 12) % 12;
  }
  const lowBin = Math.max(2, Math.floor((250 / sr) * size));
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const bins = size / 2;
  let prev = new Float32Array(bins);
  let cur = new Float32Array(bins);
  const maxBin = Math.min(bins, Math.floor((16000 / sr) * size));
  const yieldEvery = o.yieldEvery ?? 0;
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
    let flux = 0;
    let lflux = 0;
    let num = 0;
    let den = 0;
    for (let k = 1; k < maxBin; k++) {
      const mag = Math.log1p(100 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
      cur[k] = mag;
      const d = mag - prev[k];
      if (d > 0) {
        flux += d;
        if (k < lowBin) lflux += d;
      }
      num += mag * k;
      den += mag;
      const pc = binPc[k];
      if (pc >= 0) chroma[f * 12 + pc] += mag;
    }
    env[f] = flux;
    low[f] = lflux;
    centroid[f] = den > 0 ? ((num / den) * sr) / size : 0;
    const t = prev;
    prev = cur;
    cur = t;
    if (yieldEvery && f % yieldEvery === 0) {
      o.onProgress?.(f / frames);
      await new Promise(r => setTimeout(r, 0));
    }
  }
  o.onProgress?.(1);
  // Normieren
  for (const arr of [env, low]) {
    let max = 0;
    for (let i = 0; i < frames; i++) if (arr[i] > max) max = arr[i];
    if (max > 0) for (let i = 0; i < frames; i++) arr[i] /= max;
  }
  return { env, hopSec: hop / sr, centroid, rms, low, chroma, latencySec: (0.78 * size) / sr };
}

/** Spitzenwahl mit adaptiver Schwelle (gleitender Mittelwert + delta), Mindestabstand `waitSec`. */
export function pickOnsets(oe: OnsetEnvelope, o: { delta?: number; waitSec?: number; window?: number } = {}): Onset[] {
  const { env, hopSec } = oe;
  const delta = o.delta ?? 0.06;
  const w = o.window ?? 8;
  const wait = Math.max(1, Math.round((o.waitSec ?? 0.05) / hopSec));
  const out: Onset[] = [];
  let last = -wait;
  for (let i = 1; i < env.length - 1; i++) {
    const v = env[i];
    if (v < env[i - 1] || v < env[i + 1]) continue;
    let sum = 0;
    let cnt = 0;
    for (let k = Math.max(0, i - w); k <= Math.min(env.length - 1, i + w); k++) {
      sum += env[k];
      cnt++;
    }
    let localMax = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(env.length - 1, i + 3); k++) localMax = Math.max(localMax, env[k]);
    if (v < localMax) continue;
    if (v < sum / cnt + delta) continue;
    if (i - last < wait) continue;
    // Parabolische Interpolation für Subframe-Genauigkeit
    const a = env[i - 1];
    const b = env[i];
    const c = env[i + 1];
    const den = a - 2 * b + c;
    const sub = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
    out.push({ t: (i + sub) * hopSec + oe.latencySec, strength: v, centroid: oe.centroid[i] });
    last = i;
  }
  return out;
}

/** Tempo-Schätzung über Autokorrelation der Onset-Hüllkurve mit Oktavfehler-Korrektur. */
export function estimateTempo(oe: OnsetEnvelope, o: { min?: number; max?: number; prefer?: number } = {}): TempoEstimate {
  const { env, hopSec } = oe;
  const minB = o.min ?? 70;
  const maxB = o.max ?? 200;
  const prefer = o.prefer ?? 125;
  const n = env.length;
  // Mittelwertfreie Hüllkurve
  let mean = 0;
  for (let i = 0; i < n; i++) mean += env[i];
  mean /= Math.max(1, n);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.max(0, env[i] - mean);
  const lagMin = Math.floor(60 / maxB / hopSec);
  const lagMax = Math.ceil(60 / minB / hopSec) * 2 + 2;
  const ac = new Float64Array(lagMax + 1);
  for (let lag = Math.max(1, Math.floor(lagMin / 2)); lag <= lagMax; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += x[i] * x[i + lag];
    ac[lag] = s / (n - lag);
  }
  const acAt = (lag: number): number => {
    const l0 = Math.floor(lag);
    const f = lag - l0;
    if (l0 + 1 > lagMax) return 0;
    return ac[l0] * (1 - f) + ac[l0 + 1] * f;
  };
  const cands: Array<{ bpm: number; score: number }> = [];
  for (let lag = lagMin; lag <= Math.ceil(60 / minB / hopSec); lag++) {
    if (ac[lag] < ac[lag - 1] || ac[lag] < ac[lag + 1]) continue;
    // Parabolische Verfeinerung
    const a = ac[lag - 1];
    const b = ac[lag];
    const c = ac[lag + 1];
    const den = a - 2 * b + c;
    const sub = den !== 0 ? (0.5 * (a - c)) / den : 0;
    const L = lag + sub;
    const bpm = 60 / (L * hopSec);
    if (bpm < minB || bpm > maxB) continue;
    // Kammwertung: Vielfache des Lags verstärken
    const comb = acAt(L) + 0.5 * acAt(L * 2) + 0.25 * acAt(L * 4) + 0.3 * acAt(L / 2);
    const pref = Math.exp(-0.5 * Math.pow(Math.log2(bpm / prefer) / 0.9, 2));
    cands.push({ bpm, score: comb * (0.6 + 0.4 * pref) });
  }
  cands.sort((p, q) => q.score - p.score);
  // Hypothesen erweitern (Oktav- und Triolenfehler) und per Raster-Treffsicherheit + Tempo-Prior bewerten
  const hyps: number[] = [];
  for (const c of cands.slice(0, 5)) {
    for (const r of [1, 2, 0.5, 1.5, 2 / 3, 4 / 3, 0.75]) {
      const b = c.bpm * r;
      if (b < minB || b > maxB) continue;
      if (hyps.some(h => Math.abs(h / b - 1) < 0.015)) continue;
      hyps.push(b);
    }
  }
  if (!hyps.length) hyps.push(prefer);
  let best = { bpm: hyps[0], score: -1 };
  const scored: Array<{ bpm: number; score: number }> = [];
  for (const h of hyps) {
    const b0 = Math.abs(h - Math.round(h)) < 0.35 ? Math.round(h) : h;
    const ph = beatPhase(oe, b0);
    const grid = gridMean(oe, b0, ph);
    const pref = Math.exp(-0.5 * Math.pow(Math.log2(b0 / prefer) / 0.9, 2));
    const sc = grid * (0.5 + 0.5 * pref);
    scored.push({ bpm: b0, score: sc });
    if (sc > best.score) best = { bpm: b0, score: sc };
  }
  scored.sort((p, q) => q.score - p.score);
  let bpm = refineBpm(oe, best.bpm);
  const offsetSec = beatPhase(oe, bpm);
  const second = scored.find(x => Math.abs(x.bpm / bpm - 1) > 0.02);
  const confidence = second ? Math.max(0, Math.min(1, (best.score - second.score) / Math.max(1e-9, best.score) * 3)) : 1;
  if (!Number.isFinite(bpm)) bpm = prefer;
  return { bpm, confidence, offsetSec, candidates: scored.slice(0, 6) };
}

/** Mittlere (kick-betonte) Onset-Energie auf den Beat-Positionen. */
function gridMean(oe: OnsetEnvelope, bpm: number, phase: number): number {
  const period = 60 / bpm;
  let s = 0;
  let n = 0;
  const dur = oe.env.length * oe.hopSec;
  for (let t = phase; t < dur; t += period) {
    const i = Math.round((t - oe.latencySec) / oe.hopSec);
    if (i < 1 || i >= oe.env.length - 1) continue;
    const e = Math.max(oe.env[i - 1], oe.env[i], oe.env[i + 1]);
    const l = Math.max(oe.low[i - 1], oe.low[i], oe.low[i + 1]);
    s += e * 0.5 + l;
    n++;
  }
  return n ? s / n : 0;
}

/** Feinsuche ±0,6 BPM: maximiert die Kammantwort über die ganze Länge. */
export function refineBpm(oe: OnsetEnvelope, bpm: number): number {
  let best = bpm;
  let bestScore = -1;
  for (let d = -0.6; d <= 0.6001; d += 0.02) {
    const b = bpm + d;
    const ph = beatPhase(oe, b);
    const sc = combScore(oe, b, ph);
    if (sc > bestScore) {
      bestScore = sc;
      best = b;
    }
  }
  return Math.abs(best - Math.round(best)) < 0.05 ? Math.round(best) : Math.round(best * 100) / 100;
}

function combScore(oe: OnsetEnvelope, bpm: number, phase: number): number {
  const period = 60 / bpm;
  let s = 0;
  for (let t = phase; t < oe.env.length * oe.hopSec; t += period) {
    const i = Math.round((t - oe.latencySec) / oe.hopSec);
    if (i >= 0 && i < oe.env.length) s += oe.env[i] + 0.5 * (oe.env[i - 1] ?? 0) + 0.5 * (oe.env[i + 1] ?? 0) + oe.low[i];
  }
  return s;
}

/** Beat-Phase: Versatz (s) in [0, Periode), der die Hüllkurvenenergie auf dem Raster maximiert. */
export function beatPhase(oe: OnsetEnvelope, bpm: number): number {
  const period = 60 / bpm;
  const steps = Math.max(16, Math.round(period / oe.hopSec) * 2);
  let best = 0;
  let bestScore = -1;
  for (let k = 0; k < steps; k++) {
    const ph = (k / steps) * period;
    const sc = combScore(oe, bpm, ph);
    if (sc > bestScore) {
      bestScore = sc;
      best = ph;
    }
  }
  return best;
}

/** Downbeat-Schätzung: welcher der `beatsPerBar` Beats trägt die meiste Energie (Bass/Kick). */
export function downbeatOffset(oe: OnsetEnvelope, bpm: number, phase: number, beatsPerBar = 4): number {
  // Merkmale je Beat: Akkordwechsel (Chroma-Distanz zum vorherigen Beat), Energiesprung, Bass-Onset.
  // Die Taktposition, auf der diese Wechsel im Mittel am stärksten sind, ist die Takt-Eins.
  const period = 60 / bpm;
  const nFrames = oe.env.length;
  const dur = nFrames * oe.hopSec;
  const beats: number[] = [];
  for (let t = phase; t + period < dur; t += period) beats.push(t);
  if (beats.length < beatsPerBar * 4) return phase;
  const frameOf = (t: number): number => Math.max(0, Math.min(nFrames - 1, Math.round((t - oe.latencySec) / oe.hopSec)));
  const chromas: Float32Array[] = [];
  const energy: number[] = [];
  const lowOn: number[] = [];
  for (const t of beats) {
    const a = frameOf(t);
    const b = Math.max(a + 1, frameOf(t + period));
    const c = new Float32Array(12);
    let e = 0;
    for (let f = a; f < b; f++) {
      for (let k = 0; k < 12; k++) c[k] += oe.chroma[f * 12 + k];
      e += oe.rms[f];
    }
    let norm = 0;
    for (let k = 0; k < 12; k++) norm += c[k] * c[k];
    norm = Math.sqrt(norm) || 1;
    for (let k = 0; k < 12; k++) c[k] /= norm;
    chromas.push(c);
    energy.push(e / (b - a));
    lowOn.push(Math.max(oe.low[a] ?? 0, oe.low[a + 1] ?? 0));
  }
  const maxE = Math.max(1e-9, ...energy);
  const score = new Array(beatsPerBar).fill(0);
  const count = new Array(beatsPerBar).fill(0);
  for (let i = 1; i < beats.length; i++) {
    let dot = 0;
    for (let k = 0; k < 12; k++) dot += chromas[i][k] * chromas[i - 1][k];
    const harm = 1 - dot;
    const jump = Math.max(0, energy[i] - energy[i - 1]) / maxE;
    const p = i % beatsPerBar;
    score[p] += harm * 2 + jump * 1.5 + lowOn[i] * 0.15;
    count[p]++;
  }
  // Takt-Ebene: Bei richtiger Phase enthält jedes Taktfenster genau einen Akkord-/Arrangement-Zustand,
  // dadurch sind die Unterschiede zwischen aufeinanderfolgenden Takten am größten.
  const barScore = new Array(beatsPerBar).fill(0);
  for (let p = 0; p < beatsPerBar; p++) {
    let prev: Float32Array | null = null;
    let prevE = 0;
    let sum = 0;
    let n = 0;
    for (let start = p; start + beatsPerBar <= beats.length; start += beatsPerBar) {
      const c = new Float32Array(12);
      let e = 0;
      for (let i = start; i < start + beatsPerBar; i++) {
        for (let k = 0; k < 12; k++) c[k] += chromas[i][k];
        e += energy[i];
      }
      let norm = 0;
      for (let k = 0; k < 12; k++) norm += c[k] * c[k];
      norm = Math.sqrt(norm) || 1;
      if (prev) {
        let dot = 0;
        for (let k = 0; k < 12; k++) dot += (c[k] / norm) * prev[k];
        sum += (1 - dot) * 2 + Math.abs(e - prevE) / (maxE * beatsPerBar);
        n++;
      }
      for (let k = 0; k < 12; k++) c[k] /= norm;
      prev = c;
      prevE = e;
    }
    barScore[p] = n ? sum / n : 0;
  }
  const beatAvg = score.map((x, k) => x / Math.max(1, count[k]));
  const norm = (arr: number[]): number[] => {
    const lo = Math.min(...arr);
    const hi = Math.max(...arr);
    return arr.map(x => (hi > lo ? (x - lo) / (hi - lo) : 0));
  };
  const nb = norm(beatAvg);
  const nbar = norm(barScore);
  let best = 0;
  let bestVal = -Infinity;
  for (let k = 0; k < beatsPerBar; k++) {
    const v = nb[k] + nbar[k] * 1.2;
    if (v > bestVal) {
      bestVal = v;
      best = k;
    }
  }
  return phase + best * period;
}

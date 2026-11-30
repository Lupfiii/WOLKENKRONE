// PHOTONE Studio – DSP-Grundbausteine (Offline-Rendering, 44,1 kHz, Float32).
// Alles eigener Code: Oszillatoren (PolyBLEP), Filter (TPT-SVF, Biquad), Hall (FDN), Delay, Chorus,
// Kompressor, Limiter, Lautheitsmessung nach ITU-R BS.1770 (vereinfacht, mit Gating).

export const SR = 44100;
export const TAU = Math.PI * 2;

export const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
export const dbToGain = (db: number): number => Math.pow(10, db / 20);
export const gainToDb = (g: number): number => 20 * Math.log10(Math.max(1e-12, g));
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

// ------------------------------------------------------------------ Zufall (deterministisch)
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 0x9e3779b9;
  }
  next(): number {
    // xorshift32
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 4294967296;
  }
  bi(): number {
    return this.next() * 2 - 1;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

// ------------------------------------------------------------------ Oszillatoren
export function polyblep(t: number, dt: number): number {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

export class Osc {
  phase: number;
  constructor(phase = 0) {
    this.phase = phase;
  }
  saw(freq: number): number {
    const dt = freq / SR;
    const t = this.phase;
    let v = 2 * t - 1;
    v -= polyblep(t, dt);
    this.phase += dt;
    if (this.phase >= 1) this.phase -= 1;
    return v;
  }
  square(freq: number, pw = 0.5): number {
    const dt = freq / SR;
    const t = this.phase;
    let v = t < pw ? 1 : -1;
    v += polyblep(t, dt);
    let t2 = t + 1 - pw;
    if (t2 >= 1) t2 -= 1;
    v -= polyblep(t2, dt);
    this.phase += dt;
    if (this.phase >= 1) this.phase -= 1;
    return v;
  }
  sine(freq: number): number {
    const v = Math.sin(TAU * this.phase);
    this.phase += freq / SR;
    if (this.phase >= 1) this.phase -= 1;
    return v;
  }
  tri(freq: number): number {
    const t = this.phase;
    const v = t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
    this.phase += freq / SR;
    if (this.phase >= 1) this.phase -= 1;
    return v;
  }
  /** Phasenmodulierter Sinus (FM-Operator). */
  pm(freq: number, mod: number): number {
    const v = Math.sin(TAU * this.phase + mod);
    this.phase += freq / SR;
    if (this.phase >= 1) this.phase -= 1;
    return v;
  }
}

// ------------------------------------------------------------------ Filter
/** Zustandsvariables Filter (Zavalishin TPT), stabil auch bei schneller Modulation. */
export class SVF {
  private ic1 = 0;
  private ic2 = 0;
  private g = 0;
  private k = 1;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  lp = 0;
  bp = 0;
  hp = 0;
  set(cutoff: number, q: number): void {
    const fc = clamp(cutoff, 10, SR * 0.49);
    this.g = Math.tan((Math.PI * fc) / SR);
    this.k = 1 / Math.max(0.05, q);
    this.a1 = 1 / (1 + this.g * (this.g + this.k));
    this.a2 = this.g * this.a1;
    this.a3 = this.g * this.a2;
  }
  process(v0: number): void {
    const v3 = v0 - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.lp = v2;
    this.bp = v1;
    this.hp = v0 - this.k * v1 - v2;
  }
  reset(): void {
    this.ic1 = this.ic2 = 0;
  }
}

export class OnePole {
  private z = 0;
  private a = 0;
  constructor(cutoff = 1000) {
    this.set(cutoff);
  }
  set(cutoff: number): void {
    this.a = Math.exp((-TAU * clamp(cutoff, 1, SR * 0.49)) / SR);
  }
  lp(x: number): number {
    this.z = x * (1 - this.a) + this.z * this.a;
    return this.z;
  }
  hp(x: number): number {
    return x - this.lp(x);
  }
}

export type BiquadType = 'lowpass' | 'highpass' | 'bandpass' | 'peak' | 'lowshelf' | 'highshelf' | 'notch';

export class Biquad {
  b0 = 1;
  b1 = 0;
  b2 = 0;
  a1 = 0;
  a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  constructor(type: BiquadType, freq: number, q = 0.707, gainDb = 0) {
    this.set(type, freq, q, gainDb);
  }
  set(type: BiquadType, freq: number, q = 0.707, gainDb = 0): void {
    const w0 = (TAU * clamp(freq, 5, SR * 0.49)) / SR;
    const cos = Math.cos(w0);
    const sin = Math.sin(w0);
    const alpha = sin / (2 * Math.max(0.01, q));
    const A = Math.pow(10, gainDb / 40);
    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    switch (type) {
      case 'lowpass':
        b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'highpass':
        b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'bandpass':
        b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'notch':
        b0 = 1; b1 = -2 * cos; b2 = 1; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'peak':
        b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
        break;
      case 'lowshelf': {
        const sq = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) - (A - 1) * cos + sq); b1 = 2 * A * ((A - 1) - (A + 1) * cos); b2 = A * ((A + 1) - (A - 1) * cos - sq);
        a0 = (A + 1) + (A - 1) * cos + sq; a1 = -2 * ((A - 1) + (A + 1) * cos); a2 = (A + 1) + (A - 1) * cos - sq;
        break;
      }
      case 'highshelf': {
        const sq = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) + (A - 1) * cos + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cos); b2 = A * ((A + 1) + (A - 1) * cos - sq);
        a0 = (A + 1) - (A - 1) * cos + sq; a1 = 2 * ((A - 1) - (A + 1) * cos); a2 = (A + 1) - (A - 1) * cos - sq;
        break;
      }
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  process(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
  run(buf: Float32Array): void {
    for (let i = 0; i < buf.length; i++) buf[i] = this.process(buf[i]);
  }
}

// ------------------------------------------------------------------ Hüllkurven
/** ADSR mit exponentiellen Segmenten, Zeiten in Sekunden. Liefert Pegel für Sample i (ab Note-On). */
export function adsr(i: number, gateSamples: number, a: number, d: number, s: number, r: number): number {
  const as = a * SR;
  const ds = d * SR;
  let lvl: number;
  const env = (k: number): number => {
    if (k < as) return as > 0 ? k / as : 1;
    const k2 = k - as;
    if (ds <= 0) return s;
    return s + (1 - s) * Math.exp((-k2 / ds) * 4.6);
  };
  if (i < gateSamples) lvl = env(i);
  else {
    const rs = r * SR;
    const atGate = env(gateSamples);
    const k = i - gateSamples;
    lvl = rs > 0 ? atGate * Math.exp((-k / rs) * 6.9) : 0;
  }
  return lvl;
}

/** Exponentieller Abfall: 1 -> ~0 über `time` Sekunden (−60 dB). */
export const expDecay = (i: number, time: number): number => Math.exp((-i / (time * SR)) * 6.9);

// ------------------------------------------------------------------ Verzerrung
export const softclip = (x: number): number => Math.tanh(x);
export function hardclip(x: number, t = 1): number {
  return x > t ? t : x < -t ? -t : x;
}
/** Asymmetrische Röhren-Sättigung. */
export function tube(x: number, drive: number): number {
  const y = x * drive;
  return y >= 0 ? Math.tanh(y) : Math.tanh(y * 0.8) * 1.05;
}

// ------------------------------------------------------------------ Puffer
export class Stereo {
  readonly L: Float32Array;
  readonly R: Float32Array;
  constructor(readonly length: number) {
    this.L = new Float32Array(length);
    this.R = new Float32Array(length);
  }
  addFrom(src: Stereo, gain = 1, panL = 1, panR = 1): void {
    const n = Math.min(this.length, src.length);
    const gl = gain * panL;
    const gr = gain * panR;
    for (let i = 0; i < n; i++) {
      this.L[i] += src.L[i] * gl;
      this.R[i] += src.R[i] * gr;
    }
  }
  peak(): number {
    let p = 0;
    for (let i = 0; i < this.length; i++) {
      const a = Math.abs(this.L[i]);
      const b = Math.abs(this.R[i]);
      if (a > p) p = a;
      if (b > p) p = b;
    }
    return p;
  }
  scale(g: number): void {
    for (let i = 0; i < this.length; i++) {
      this.L[i] *= g;
      this.R[i] *= g;
    }
  }
}

/** Gleichleistungs-Panorama (-1..1) -> [gL, gR]. */
export function panGains(pan: number): [number, number] {
  const p = (clamp(pan, -1, 1) + 1) * 0.25 * Math.PI;
  return [Math.cos(p) * Math.SQRT2, Math.sin(p) * Math.SQRT2];
}

// ------------------------------------------------------------------ Effekte
/** Tempo-synchrones Ping-Pong-Delay mit Filter im Feedback. */
export function pingPongDelay(buf: Stereo, delaySec: number, feedback: number, mix: number, lpHz = 5000, hpHz = 200): Stereo {
  const out = new Stereo(buf.length);
  const n = Math.max(1, Math.round(delaySec * SR));
  const dl = new Float32Array(n);
  const dr = new Float32Array(n);
  const lpl = new OnePole(lpHz), lpr = new OnePole(lpHz), hpl = new OnePole(hpHz), hpr = new OnePole(hpHz);
  let w = 0;
  for (let i = 0; i < buf.length; i++) {
    const yl = dl[w];
    const yr = dr[w];
    const inMono = (buf.L[i] + buf.R[i]) * 0.5;
    // Ping-Pong: links speist rechts und umgekehrt
    dl[w] = hpl.hp(lpl.lp(inMono + yr * feedback));
    dr[w] = hpr.hp(lpr.lp(yl * feedback));
    out.L[i] = yl * mix;
    out.R[i] = yr * mix;
    if (++w >= n) w = 0;
  }
  return out;
}

/** Stereo-Chorus (zwei modulierte Verzögerungen). */
export function chorus(buf: Stereo, depthMs = 3, rateHz = 0.8, mix = 0.5, baseMs = 14): void {
  const max = Math.ceil(((baseMs + depthMs * 2) / 1000) * SR) + 4;
  const bl = new Float32Array(max);
  const br = new Float32Array(max);
  let w = 0;
  for (let i = 0; i < buf.length; i++) {
    bl[w] = buf.L[i];
    br[w] = buf.R[i];
    const ph = (TAU * rateHz * i) / SR;
    const dL = ((baseMs + depthMs * Math.sin(ph)) / 1000) * SR;
    const dR = ((baseMs + depthMs * Math.sin(ph + Math.PI * 0.5)) / 1000) * SR;
    const read = (b: Float32Array, d: number): number => {
      let r = w - d;
      while (r < 0) r += max;
      const i0 = Math.floor(r);
      const f = r - i0;
      const i1 = (i0 + 1) % max;
      return b[i0] * (1 - f) + b[i1] * f;
    };
    const cl = read(bl, dL);
    const cr = read(br, dR);
    buf.L[i] = buf.L[i] * (1 - mix * 0.5) + cr * mix;
    buf.R[i] = buf.R[i] * (1 - mix * 0.5) + cl * mix;
    if (++w >= max) w = 0;
  }
}

/** Feedback-Delay-Network-Hall (8 Leitungen, Householder-Matrix, Dämpfung im Loop). */
export function fdnReverb(input: Stereo, opts: { decay: number; damp: number; predelayMs?: number; size?: number; width?: number }): Stereo {
  const out = new Stereo(input.length);
  const base = [1021, 1123, 1277, 1361, 1489, 1601, 1733, 1867];
  const size = opts.size ?? 1;
  const lens = base.map(b => Math.max(64, Math.round(b * size * 1.6)));
  const lines = lens.map(l => new Float32Array(l));
  const idx = new Array(8).fill(0);
  const lp = lens.map(() => 0);
  const dampA = Math.exp((-TAU * opts.damp) / SR);
  // Rückkopplung pro Leitung aus RT60
  const gains = lens.map(l => Math.pow(10, (-3 * l) / (opts.decay * SR)));
  const pre = Math.max(1, Math.round(((opts.predelayMs ?? 12) / 1000) * SR));
  const preL = new Float32Array(pre);
  const preR = new Float32Array(pre);
  let pw = 0;
  // Eingangsdiffusion (2 Allpässe je Kanal)
  const ap = [
    { b: new Float32Array(347), i: 0 },
    { b: new Float32Array(113), i: 0 },
    { b: new Float32Array(389), i: 0 },
    { b: new Float32Array(137), i: 0 },
  ];
  const allpass = (a: { b: Float32Array; i: number }, x: number): number => {
    const d = a.b[a.i];
    const y = -0.6 * x + d;
    a.b[a.i] = x + 0.6 * y;
    if (++a.i >= a.b.length) a.i = 0;
    return y;
  };
  const width = opts.width ?? 1;
  const o = new Float64Array(8);
  for (let i = 0; i < input.length; i++) {
    const inL = preL[pw];
    const inR = preR[pw];
    preL[pw] = input.L[i];
    preR[pw] = input.R[i];
    if (++pw >= pre) pw = 0;
    const dl = allpass(ap[1], allpass(ap[0], inL));
    const dr = allpass(ap[3], allpass(ap[2], inR));
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const v = lines[k][idx[k]];
      lp[k] = v * (1 - dampA) + lp[k] * dampA;
      o[k] = lp[k] * gains[k];
      sum += o[k];
    }
    const h = sum * 0.25; // Householder: x - 2/N * sum
    for (let k = 0; k < 8; k++) {
      const inj = k % 2 === 0 ? dl : dr;
      lines[k][idx[k]] = o[k] - h + inj * 0.35;
      if (++idx[k] >= lens[k]) idx[k] = 0;
    }
    const l = o[0] + o[2] + o[4] + o[6];
    const r = o[1] + o[3] + o[5] + o[7];
    const mid = (l + r) * 0.5;
    const side = (l - r) * 0.5 * width;
    out.L[i] = (mid + side) * 0.5;
    out.R[i] = (mid - side) * 0.5;
  }
  return out;
}

/** Feed-forward-Kompressor (Stereo-verlinkt, RMS-ähnliche Detektion). */
export function compress(buf: Stereo, o: { threshold: number; ratio: number; attack: number; release: number; makeup?: number; knee?: number }): void {
  const ga = Math.exp(-1 / (o.attack * SR));
  const gr = Math.exp(-1 / (o.release * SR));
  let env = 0;
  const knee = o.knee ?? 6;
  const mk = dbToGain(o.makeup ?? 0);
  for (let i = 0; i < buf.length; i++) {
    const x = Math.max(Math.abs(buf.L[i]), Math.abs(buf.R[i]));
    const xdb = gainToDb(x);
    let over = xdb - o.threshold;
    let red: number;
    if (over <= -knee / 2) red = 0;
    else if (over >= knee / 2) red = over * (1 - 1 / o.ratio);
    else {
      over += knee / 2;
      red = ((1 - 1 / o.ratio) * over * over) / (2 * knee);
    }
    env = red > env ? ga * env + (1 - ga) * red : gr * env + (1 - gr) * red;
    const g = dbToGain(-env) * mk;
    buf.L[i] *= g;
    buf.R[i] *= g;
  }
}

/** Brickwall-Limiter mit Lookahead (ceiling in dBFS). */
export function limit(buf: Stereo, ceilingDb = -1, lookaheadMs = 3, releaseMs = 80): void {
  const ceil = dbToGain(ceilingDb);
  const la = Math.max(1, Math.round((lookaheadMs / 1000) * SR));
  const n = buf.length;
  // benötigte Verstärkung pro Sample
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(buf.L[i]), Math.abs(buf.R[i]));
    need[i] = p > ceil ? ceil / p : 1;
  }
  // gleitendes Minimum über das Lookahead-Fenster (rückwärts propagieren)
  const minWin = new Float32Array(n);
  const dq: number[] = [];
  let head = 0;
  for (let i = n - 1; i >= 0; i--) {
    while (dq.length > head && need[dq[dq.length - 1]] >= need[i]) dq.pop();
    dq.push(i);
    while (dq[head] > i + la) head++;
    minWin[i] = need[dq[head]];
    if (head > 4096) {
      dq.splice(0, head);
      head = 0;
    }
  }
  const rel = Math.exp(-1 / ((releaseMs / 1000) * SR));
  const att = Math.exp(-1 / (la * 0.4));
  let g = 1;
  for (let i = 0; i < n; i++) {
    const target = minWin[i];
    g = target < g ? att * g + (1 - att) * target : rel * g + (1 - rel) * target;
    const gg = Math.min(g, need[i]);
    buf.L[i] = hardclip(buf.L[i] * gg, ceil);
    buf.R[i] = hardclip(buf.R[i] * gg, ceil);
  }
}

/** Integrierte Lautheit (LUFS) nach BS.1770 mit absolutem und relativem Gating. */
export function measureLufs(buf: Stereo): number {
  const kL1 = new Biquad('highshelf', 1681.97, 0.7071, 4.0);
  const kL2 = new Biquad('highpass', 38.13, 0.5);
  const kR1 = new Biquad('highshelf', 1681.97, 0.7071, 4.0);
  const kR2 = new Biquad('highpass', 38.13, 0.5);
  const block = Math.round(0.4 * SR);
  const hop = Math.round(0.1 * SR);
  const sq = new Float64Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const l = kL2.process(kL1.process(buf.L[i]));
    const r = kR2.process(kR1.process(buf.R[i]));
    sq[i] = l * l + r * r;
  }
  const cum = new Float64Array(buf.length + 1);
  for (let i = 0; i < buf.length; i++) cum[i + 1] = cum[i] + sq[i];
  const blocks: number[] = [];
  for (let s = 0; s + block <= buf.length; s += hop) blocks.push((cum[s + block] - cum[s]) / block);
  const lk = (ms: number): number => -0.691 + 10 * Math.log10(Math.max(1e-12, ms));
  const abs = blocks.filter(b => lk(b) > -70);
  if (!abs.length) return -70;
  const meanAbs = abs.reduce((a, b) => a + b, 0) / abs.length;
  const relGate = lk(meanAbs) - 10;
  const rel = abs.filter(b => lk(b) > relGate);
  const mean = rel.reduce((a, b) => a + b, 0) / Math.max(1, rel.length);
  return lk(mean);
}

/** Schreibt 16-Bit-PCM-WAV (Stereo). */
export function encodeWav(buf: Stereo): Uint8Array {
  const n = buf.length;
  const data = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  data.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, SR, true);
  data.setUint32(28, SR * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  str(36, 'data');
  data.setUint32(40, n * 4, true);
  // TPDF-Dither
  const rng = new Rng(12345);
  for (let i = 0; i < n; i++) {
    const d1 = (rng.next() - rng.next()) / 32768;
    const d2 = (rng.next() - rng.next()) / 32768;
    const l = clamp(buf.L[i] + d1, -1, 1);
    const r = clamp(buf.R[i] + d2, -1, 1);
    data.setInt16(44 + i * 4, Math.round(l * 32767), true);
    data.setInt16(46 + i * 4, Math.round(r * 32767), true);
  }
  return new Uint8Array(data.buffer);
}

/** Lautheit (LUFS-artig, K-gewichtet) nur über aktive Abschnitte: Blöcke ≥ (lautester Block − 20 dB). */
export function activeLoudness(buf: Stereo): number {
  const kL1 = new Biquad('highshelf', 1681.97, 0.7071, 4.0);
  const kL2 = new Biquad('highpass', 38.13, 0.5);
  const kR1 = new Biquad('highshelf', 1681.97, 0.7071, 4.0);
  const kR2 = new Biquad('highpass', 38.13, 0.5);
  const block = Math.round(0.4 * SR);
  const vals: number[] = [];
  let acc = 0;
  let k = 0;
  for (let i = 0; i < buf.length; i++) {
    const l = kL2.process(kL1.process(buf.L[i]));
    const r = kR2.process(kR1.process(buf.R[i]));
    acc += l * l + r * r;
    if (++k === block) {
      vals.push(acc / block);
      acc = 0;
      k = 0;
    }
  }
  const lk = (ms: number): number => -0.691 + 10 * Math.log10(Math.max(1e-14, ms));
  const db = vals.map(lk).filter(v => v > -70);
  if (!db.length) return -70;
  const max = Math.max(...db);
  const act = vals.filter(v => lk(v) >= max - 20);
  return lk(act.reduce((a, b) => a + b, 0) / act.length);
}

/** Energie je Frequenzband (dB, relativ) über einfache Bandpässe – für den Mix-Bericht. */
export function bandReport(buf: Stereo): Record<string, number> {
  const bands: Array<[string, BiquadType, number, number]> = [
    ['sub<60', 'lowpass', 60, 0.7],
    ['low 60-250', 'bandpass', 125, 0.7],
    ['mid 250-2k', 'bandpass', 700, 0.5],
    ['hmid 2-6k', 'bandpass', 3500, 0.7],
    ['air >6k', 'highpass', 6000, 0.7],
  ];
  const out: Record<string, number> = {};
  const step = 4;
  for (const [name, type, f, q] of bands) {
    const bq = new Biquad(type, f, q);
    let s = 0;
    for (let i = 0; i < buf.length; i += 1) {
      const y = bq.process((buf.L[i] + buf.R[i]) * 0.5);
      if (i % step === 0) s += y * y;
    }
    out[name] = +(10 * Math.log10(Math.max(1e-14, (s * step) / buf.length))).toFixed(1);
  }
  return out;
}

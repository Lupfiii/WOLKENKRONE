// PHOTONE Studio – Instrumente (eigene Klangsynthese). Jede Instrument-Funktion rendert eine Note
// additiv in einen Stereo-Puffer. Effekte pro Spur folgen in mix.ts.
import { Biquad, OnePole, Osc, Rng, SR, SVF, Stereo, TAU, adsr, clamp, expDecay, mtof, softclip } from './dsp';

export interface NoteEv {
  /** Startbeat. */
  b: number;
  /** Dauer in Beats. */
  d: number;
  /** MIDI-Tonhöhe (Drums: ignoriert oder Stimmung). */
  p: number;
  /** Anschlag 0..1. */
  v: number;
  /** Glide vom vorherigen Ton (monophone Bässe/Leads). */
  glide?: boolean;
  /** Freies Modulationsfeld (z. B. LFO-Rate des Wobble-Basses in Zyklen/Beat, Vokal). */
  mod?: number;
  /** Optionale Kennung (z. B. Vokal 'a'|'o'|'i'). */
  tag?: string;
  /** Panorama-Override für diese Note (-1..1). */
  pan?: number;
  /** Akzent (für Charts: bevorzugt Swipe/Doppelnote). */
  accent?: boolean;
}

export interface RenderCtx {
  bpm: number;
  spb: number;
  beatToSample(b: number): number;
  rng: Rng;
}

export type Instrument = (out: Stereo, ev: NoteEv, ctx: RenderCtx, prev: NoteEv | undefined) => void;

const sec = (ctx: RenderCtx, beats: number): number => beats * ctx.spb;

function span(out: Stereo, ctx: RenderCtx, ev: NoteEv, tailSec: number): [number, number] {
  const s0 = Math.round(ctx.beatToSample(ev.b));
  const n = Math.min(out.length - s0, Math.round((sec(ctx, ev.d) + tailSec) * SR));
  return [s0, Math.max(0, n)];
}

function put(out: Stereo, i: number, v: number, pan = 0): void {
  if (i < 0 || i >= out.length) return;
  if (pan === 0) {
    out.L[i] += v;
    out.R[i] += v;
  } else {
    out.L[i] += v * Math.min(1, 1 - pan);
    out.R[i] += v * Math.min(1, 1 + pan);
  }
}

// =================================================================== Drums

export interface KickOpts {
  /** Endfrequenz (Hz). */
  tune?: number;
  /** Startfrequenz (Hz). */
  start?: number;
  pitchDecay?: number;
  decay?: number;
  click?: number;
  drive?: number;
  /** Zusätzliches Halten des Körpers (s). */
  hold?: number;
}

export function kick(o: KickOpts = {}): Instrument {
  const tune = o.tune ?? 50;
  const start = o.start ?? 210;
  const pd = o.pitchDecay ?? 0.045;
  const decay = o.decay ?? 0.42;
  const click = o.click ?? 0.4;
  const drive = o.drive ?? 1.6;
  const hold = o.hold ?? 0.03;
  const norm = Math.tanh(drive);
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, hold + decay * 1.4);
    let ph = 0;
    const hp = new OnePole(1800);
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = tune + (start - tune) * Math.exp(-t / pd);
      ph += f / SR;
      const body = Math.sin(TAU * ph);
      const amp = t < hold ? 1 : Math.exp(-(t - hold) / (decay * 0.35));
      const ck = hp.hp(rng.bi()) * Math.exp(-t / 0.0025) * click + Math.sin(TAU * 1200 * t) * Math.exp(-t / 0.004) * click * 0.5;
      const v = Math.tanh(drive * (body * amp + ck)) / norm;
      put(out, s0 + i, v * ev.v);
    }
  };
}

/** Hardstyle-Kick: stark verzerrt, auf Grundton gestimmt, langer „Punch“-Körper. */
export function hardKick(o: { tune?: number; drive?: number; decay?: number } = {}): Instrument {
  const tune = o.tune ?? 55;
  const drive = o.drive ?? 7;
  const decay = o.decay ?? 0.32;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.6);
    let ph = 0;
    const lp = new SVF();
    lp.set(5200, 0.8);
    const hp = new OnePole(30);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = tune + 520 * Math.exp(-t / 0.012) + 70 * Math.exp(-t / 0.08);
      ph += f / SR;
      const body = Math.sin(TAU * ph) + 0.25 * Math.sin(TAU * ph * 2);
      const amp = t < 0.16 ? 1 : Math.exp(-(t - 0.16) / (decay * 0.3));
      let v = Math.tanh(drive * body * amp);
      lp.process(v);
      v = hp.hp(lp.lp) * (t < 0.002 ? t / 0.002 : 1);
      put(out, s0 + i, v * ev.v * 0.9);
    }
  };
}

export function snare(o: { tone?: number; noise?: number; decay?: number; tune?: number; snap?: number } = {}): Instrument {
  const tone = o.tone ?? 0.55;
  const noise = o.noise ?? 0.8;
  const decay = o.decay ?? 0.19;
  const tune = o.tune ?? 185;
  const snap = o.snap ?? 0.6;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.5 + 0.05);
    const bp = new SVF();
    bp.set(3800, 0.7);
    const hp = new OnePole(900);
    let p1 = 0, p2 = 0;
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const pe = 1 + 0.6 * Math.exp(-t / 0.01);
      p1 += (tune * pe) / SR;
      p2 += (tune * 1.78 * pe) / SR;
      const body = (Math.sin(TAU * p1) * 0.65 + Math.sin(TAU * p2) * 0.35) * Math.exp(-t / 0.055) * tone;
      const w = rng.bi();
      bp.process(w);
      const nz = (hp.hp(w) * 0.5 + bp.bp * 0.8) * (Math.exp(-t / (decay * 0.36)) * noise + Math.exp(-t / 0.006) * snap);
      put(out, s0 + i, softclip((body + nz) * 1.2) * ev.v * 0.8);
    }
  };
}

export function clap(o: { decay?: number; freq?: number; spread?: number } = {}): Instrument {
  const decay = o.decay ?? 0.18;
  const freq = o.freq ?? 1250;
  const spread = o.spread ?? 0.35;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.6 + 0.05);
    const bpL = new SVF();
    const bpR = new SVF();
    bpL.set(freq, 1.4);
    bpR.set(freq * 1.06, 1.4);
    const rng = ctx.rng;
    const offs = [0, 0.0105, 0.0215, 0.032];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let env = 0;
      for (let k = 0; k < offs.length; k++) {
        const dt = t - offs[k];
        if (dt >= 0) env += k < 3 ? Math.exp(-dt / 0.0045) : 0;
      }
      const tl = t - offs[3];
      if (tl >= 0) env += Math.exp(-tl / (decay * 0.35));
      bpL.process(rng.bi());
      bpR.process(rng.bi());
      const l = bpL.bp * env;
      const r = bpR.bp * env;
      const m = (l + r) * 0.5;
      out.L[s0 + i] += (m + (l - r) * spread) * ev.v * 1.6;
      out.R[s0 + i] += (m - (l - r) * spread) * ev.v * 1.6;
    }
  };
}

const HAT_RATIOS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

export function hat(o: { decay?: number; tone?: number; noise?: number; cutoff?: number } = {}): Instrument {
  const decay = o.decay ?? 0.05;
  const tone = o.tone ?? 1;
  const noiseAmt = o.noise ?? 0.5;
  const cutoff = o.cutoff ?? 8500;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.8 + 0.01);
    const bp = new SVF();
    bp.set(cutoff * 1.15, 0.9);
    const hp = new Biquad('highpass', cutoff * 0.82, 0.7);
    const ph = HAT_RATIOS.map(() => ctx.rng.next());
    const rng = ctx.rng;
    const pan = ev.pan ?? 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let m = 0;
      for (let k = 0; k < 6; k++) {
        ph[k] += (HAT_RATIOS[k] * 1.7 * tone) / SR;
        if (ph[k] >= 1) ph[k] -= 1;
        m += ph[k] < 0.5 ? 1 : -1;
      }
      const x = m / 6 + rng.bi() * noiseAmt;
      bp.process(x);
      const y = hp.process(bp.bp) * Math.exp(-t / (decay * 0.3)) * (t < 0.0008 ? t / 0.0008 : 1);
      put(out, s0 + i, y * ev.v * 1.1, pan);
    }
  };
}

export function cymbal(o: { decay?: number; cutoff?: number; ride?: boolean } = {}): Instrument {
  const decay = o.decay ?? 1.8;
  const cutoff = o.cutoff ?? 5000;
  const ride = o.ride ?? false;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.3);
    const hpL = new Biquad('highpass', cutoff, 0.6);
    const hpR = new Biquad('highpass', cutoff * 1.03, 0.6);
    const ph = HAT_RATIOS.map(() => ctx.rng.next());
    const rng = ctx.rng;
    let ping = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let m = 0;
      for (let k = 0; k < 6; k++) {
        ph[k] += (HAT_RATIOS[k] * (ride ? 2.9 : 1.3)) / SR;
        if (ph[k] >= 1) ph[k] -= 1;
        m += ph[k] < 0.5 ? 1 : -1;
      }
      ping += 3400 / SR;
      const env = Math.exp(-t / (decay * 0.3)) * (t < 0.002 ? t / 0.002 : 1);
      const metal = (m / 6) * (ride ? 0.6 : 0.35);
      const l = hpL.process(metal + rng.bi() * (ride ? 0.25 : 0.8));
      const r = hpR.process(metal + rng.bi() * (ride ? 0.25 : 0.8));
      const pingV = ride ? Math.sin(TAU * ping) * Math.exp(-t / 0.25) * 0.15 : 0;
      out.L[s0 + i] += (l * env + pingV) * ev.v * 0.75;
      out.R[s0 + i] += (r * env + pingV) * ev.v * 0.75;
    }
  };
}

export function tom(o: { decay?: number } = {}): Instrument {
  const decay = o.decay ?? 0.35;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.5);
    const f0 = mtof(ev.p);
    let ph = 0;
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (f0 * (1 + 0.7 * Math.exp(-t / 0.03))) / SR;
      const v = Math.sin(TAU * ph) * Math.exp(-t / (decay * 0.35)) + rng.bi() * 0.15 * Math.exp(-t / 0.02);
      put(out, s0 + i, softclip(v * 1.3) * ev.v * 0.8, ev.pan ?? 0);
    }
  };
}

export function shaker(o: { decay?: number; freq?: number } = {}): Instrument {
  const decay = o.decay ?? 0.07;
  const freq = o.freq ?? 6500;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 2);
    const bp = new SVF();
    bp.set(freq, 1.2);
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = (t < 0.008 ? t / 0.008 : Math.exp(-(t - 0.008) / (decay * 0.4)));
      bp.process(rng.bi());
      put(out, s0 + i, bp.bp * env * ev.v * 0.9, ev.pan ?? 0.2);
    }
  };
}

/** Rimshot / Clave / Perkussions-Klick. */
export function rim(o: { freq?: number; decay?: number } = {}): Instrument {
  const freq = o.freq ?? 1700;
  const decay = o.decay ?? 0.03;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 4);
    const rng = ctx.rng;
    const bp = new SVF();
    bp.set(freq * 1.8, 2);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      bp.process(rng.bi());
      const v = Math.sin(TAU * freq * t) * Math.exp(-t / (decay * 0.5)) + bp.bp * Math.exp(-t / 0.004);
      put(out, s0 + i, v * ev.v * 0.6, ev.pan ?? -0.25);
    }
  };
}

/** 8-Bit-Rauschtrommel (LFSR, quantisierte Rate). */
export function chipNoise(o: { decay?: number; period?: number; short?: boolean } = {}): Instrument {
  const decay = o.decay ?? 0.12;
  const period = o.period ?? 8;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.5);
    let lfsr = 1;
    let cnt = 0;
    let bit = 1;
    const per = Math.max(1, Math.round(period * (ev.p ? Math.pow(2, (60 - ev.p) / 12) : 1)));
    for (let i = 0; i < n; i++) {
      if (++cnt >= per) {
        cnt = 0;
        const fb = (lfsr ^ (lfsr >> (o.short ? 6 : 1))) & 1;
        lfsr = (lfsr >> 1) | (fb << 14);
        bit = lfsr & 1;
      }
      const t = i / SR;
      const env = Math.round(Math.exp(-t / (decay * 0.35)) * 15) / 15;
      put(out, s0 + i, (bit ? 1 : -1) * env * ev.v * 0.35);
    }
  };
}

// =================================================================== Bässe

export function subBass(o: { attack?: number; release?: number; harm?: number } = {}): Instrument {
  const attack = o.attack ?? 0.004;
  const release = o.release ?? 0.04;
  const harm = o.harm ?? 0.15;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    let ph = 0;
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.03);
      ph += f / SR;
      const s = Math.sin(TAU * ph);
      const v = softclip(s * (1 + harm * 2)) * adsr(i, gate, attack, 0.1, 1, release);
      put(out, s0 + i, v * ev.v * 0.85);
    }
  };
}

export interface SawBassOpts {
  cutoff?: number;
  env?: number;
  decay?: number;
  q?: number;
  detune?: number;
  sub?: number;
  drive?: number;
  square?: boolean;
  release?: number;
  attack?: number;
}

export function sawBass(o: SawBassOpts = {}): Instrument {
  const cutoff = o.cutoff ?? 300;
  const envAmt = o.env ?? 1800;
  const decay = o.decay ?? 0.18;
  const q = o.q ?? 1.2;
  const detune = o.detune ?? 0.08;
  const sub = o.sub ?? 0.5;
  const drive = o.drive ?? 1.4;
  const release = o.release ?? 0.05;
  const attack = o.attack ?? 0.003;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const o1 = new Osc(ctx.rng.next());
    const o2 = new Osc(ctx.rng.next());
    const os = new Osc(0);
    const f = new SVF();
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const accent = ev.v > 0.85 ? 1.6 : 1;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fr = f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.045);
      const r = Math.pow(2, detune / 12);
      const a = o.square ? o1.square(fr) : o1.saw(fr);
      const b = o.square ? o2.square(fr * r, 0.5) : o2.saw(fr * r);
      const s = os.sine(fr * 0.5);
      if ((i & 7) === 0) f.set(cutoff + envAmt * accent * Math.exp(-t / decay), q);
      f.process((a + b) * 0.5);
      const v = softclip((f.lp + s * sub) * drive) * adsr(i, gate, attack, 0.2, 1, release);
      put(out, s0 + i, v * ev.v * 0.7);
    }
  };
}

/** 303-artiger Acid-Bass: resonantes Tiefpass, Akzent, Slide. */
export function acidBass(o: { cutoff?: number; env?: number; q?: number; decay?: number; square?: boolean; drive?: number } = {}): Instrument {
  return sawBass({ cutoff: o.cutoff ?? 220, env: o.env ?? 2600, q: o.q ?? 7, decay: o.decay ?? 0.16, detune: 0, sub: 0.15, drive: o.drive ?? 2.2, square: o.square, release: 0.02 });
}

/** Reese-Bass (verstimmte Sägezähne, langsames Phasing) – Drum & Bass. */
export function reeseBass(o: { cutoff?: number; detune?: number; drive?: number; sub?: number } = {}): Instrument {
  const cutoff = o.cutoff ?? 700;
  const det = o.detune ?? 0.16;
  const drive = o.drive ?? 1.8;
  const sub = o.sub ?? 0.7;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, 0.06);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const oscs = [new Osc(ctx.rng.next()), new Osc(ctx.rng.next()), new Osc(ctx.rng.next())];
    const osub = new Osc();
    const fL = new SVF();
    const fR = new SVF();
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const startT = sec(ctx, ev.b);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fr = f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.05);
      const a = oscs[0].saw(fr * Math.pow(2, -det / 12));
      const b = oscs[1].saw(fr * Math.pow(2, det / 12));
      const c = oscs[2].saw(fr * 2.003) * 0.3;
      if ((i & 15) === 0) {
        const lfo = 0.5 + 0.5 * Math.sin(TAU * 0.35 * (startT + t));
        fL.set(cutoff * (0.7 + lfo * 0.8), 1.1);
        fR.set(cutoff * (0.8 + (1 - lfo) * 0.7), 1.1);
      }
      fL.process(a + c);
      fR.process(b + c);
      const env = adsr(i, gate, 0.005, 0.2, 1, 0.06);
      const s = osub.sine(fr) * sub;
      out.L[s0 + i] += softclip((fL.lp + s) * drive) * env * ev.v * 0.55;
      out.R[s0 + i] += softclip((fR.lp + s) * drive) * env * ev.v * 0.55;
    }
  };
}

/** Wobble-Bass: LFO-gesteuertes Tiefpass, Rate in Zyklen pro Beat (ev.mod). */
export function wobbleBass(o: { base?: number; depth?: number; drive?: number; q?: number } = {}): Instrument {
  const base = o.base ?? 180;
  const depth = o.depth ?? 4.5;
  const drive = o.drive ?? 2.8;
  const q = o.q ?? 2.2;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, 0.04);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const o1 = new Osc(0.1), o2 = new Osc(0.6), os = new Osc();
    const f = new SVF();
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const rate = (ev.mod ?? 2) / ctx.spb; // Hz
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fr = f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.04);
      const lfo = 0.5 - 0.5 * Math.cos(TAU * rate * t);
      if ((i & 7) === 0) f.set(base * Math.pow(2, depth * lfo), q);
      f.process(o1.saw(fr) * 0.6 + o2.square(fr * 1.005) * 0.5);
      const v = softclip(f.lp * drive + os.sine(fr * 0.5) * 0.5) * adsr(i, gate, 0.004, 0.1, 1, 0.04);
      put(out, s0 + i, v * ev.v * 0.6);
    }
  };
}

/** 2-Operator-FM-Bass. */
export function fmBass(o: { ratio?: number; index?: number; decay?: number } = {}): Instrument {
  const ratio = o.ratio ?? 1;
  const index = o.index ?? 2.2;
  const decay = o.decay ?? 0.25;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, 0.05);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const car = new Osc(), mod = new Osc();
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fr = f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.04);
      const idx = index * (0.25 + 0.75 * Math.exp(-t / decay));
      const m = mod.sine(fr * ratio) * idx;
      const v = car.pm(fr, m) * adsr(i, gate, 0.003, 0.3, 0.9, 0.05);
      put(out, s0 + i, softclip(v * 1.3) * ev.v * 0.75);
    }
  };
}

// =================================================================== Karplus-Strong (Gitarre / E-Bass)

function karplus(out: Stereo, s0: number, n: number, gate: number, freq: number, vel: number, rng: Rng, o: { bright: number; damp: number; mute: boolean; pan: number; release: number }): void {
  const period = SR / freq;
  const len = Math.max(2, Math.floor(period));
  const frac = period - len;
  const buf = new Float32Array(len + 2);
  // Anregung: gefiltertes Rauschen (Helligkeit = Anschlag)
  const ex = new OnePole(800 + o.bright * 9000);
  for (let i = 0; i < buf.length; i++) buf[i] = ex.lp(rng.bi()) * 1.4;
  let idx = 0;
  let last = 0;
  const loss = o.mute ? 0.93 : o.damp;
  const relS = o.release * SR;
  for (let i = 0; i < n; i++) {
    const a = buf[idx];
    const b = buf[(idx + 1) % len];
    // Mittelung + fraktionale Verzögerung (lineare Interpolation)
    const y = (a * (1 - frac) + b * frac + last) * 0.5 * loss;
    last = a;
    buf[idx] = y;
    idx = (idx + 1) % len;
    let env = 1;
    if (i > gate) env = Math.exp(-(i - gate) / Math.max(1, relS) * 4);
    if (env < 0.0005) break;
    put(out, s0 + i, a * env * vel * 0.6, o.pan);
  }
}

export function pluckString(o: { bright?: number; damp?: number; mute?: boolean; release?: number } = {}): Instrument {
  const bright = o.bright ?? 0.6;
  const damp = o.damp ?? 0.996;
  const release = o.release ?? 0.08;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, release + 0.02);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    karplus(out, s0, n, gate, mtof(ev.p), ev.v, ctx.rng, { bright: bright * (0.6 + ev.v * 0.5), damp, mute: !!o.mute || ev.tag === 'mute', pan: ev.pan ?? 0, release });
  };
}

// =================================================================== Synthesizer

export interface SupersawOpts {
  voices?: number;
  detune?: number;
  cutoff?: number;
  env?: number;
  decay?: number;
  q?: number;
  attack?: number;
  release?: number;
  sustain?: number;
  spread?: number;
  octave?: number;
}

export function supersaw(o: SupersawOpts = {}): Instrument {
  const voices = o.voices ?? 7;
  const detune = o.detune ?? 0.22; // Halbtöne max
  const cutoff = o.cutoff ?? 5000;
  const envAmt = o.env ?? 3000;
  const decay = o.decay ?? 0.4;
  const q = o.q ?? 0.8;
  const attack = o.attack ?? 0.005;
  const release = o.release ?? 0.25;
  const sustain = o.sustain ?? 0.8;
  const spread = o.spread ?? 0.85;
  const oct = o.octave ?? 0;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const oscs = Array.from({ length: voices }, () => new Osc(ctx.rng.next()));
    const dets = oscs.map((_, k) => (voices === 1 ? 0 : (k / (voices - 1)) * 2 - 1));
    const ratios = dets.map(d => Math.pow(2, (d * detune) / 12));
    const pans = dets.map((d, k) => (k % 2 ? 1 : -1) * Math.abs(d) * spread);
    const fL = new SVF(), fR = new SVF();
    const f = mtof(ev.p + oct * 12);
    const norm = 1 / Math.sqrt(voices);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let l = 0, r = 0;
      for (let k = 0; k < voices; k++) {
        const s = oscs[k].saw(f * ratios[k]);
        const p = pans[k];
        l += s * (1 - p);
        r += s * (1 + p);
      }
      if ((i & 15) === 0) {
        const c = cutoff + envAmt * Math.exp(-t / decay);
        fL.set(c, q);
        fR.set(c, q);
      }
      fL.process(l * norm);
      fR.process(r * norm);
      const env = adsr(i, gate, attack, decay, sustain, release);
      out.L[s0 + i] += fL.lp * env * ev.v * 0.42;
      out.R[s0 + i] += fR.lp * env * ev.v * 0.42;
    }
  };
}

export function pluck(o: { cutoff?: number; env?: number; decay?: number; q?: number; ampDecay?: number; square?: boolean; detune?: number } = {}): Instrument {
  const cutoff = o.cutoff ?? 600;
  const envAmt = o.env ?? 6000;
  const decay = o.decay ?? 0.12;
  const q = o.q ?? 1.4;
  const ampDecay = o.ampDecay ?? 0.35;
  const detune = o.detune ?? 0.1;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, ampDecay * 1.5);
    const o1 = new Osc(ctx.rng.next()), o2 = new Osc(ctx.rng.next());
    const fL = new SVF(), fR = new SVF();
    const f = mtof(ev.p);
    const r = Math.pow(2, detune / 12);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const a = o.square ? o1.square(f, 0.4) : o1.saw(f);
      const b = o.square ? o2.square(f * r, 0.5) : o2.saw(f * r);
      if ((i & 7) === 0) {
        const c = cutoff + envAmt * ev.v * Math.exp(-t / decay);
        fL.set(c, q);
        fR.set(c * 1.02, q);
      }
      fL.process(a);
      fR.process(b);
      const env = Math.exp(-t / (ampDecay * 0.4)) * (t < 0.002 ? t / 0.002 : 1);
      out.L[s0 + i] += fL.lp * env * ev.v * 0.4;
      out.R[s0 + i] += fR.lp * env * ev.v * 0.4;
    }
  };
}

export function squareLead(o: { pw?: number; pwm?: number; vibrato?: number; cutoff?: number; attack?: number; release?: number; glideTime?: number; saw?: number } = {}): Instrument {
  const pw = o.pw ?? 0.5;
  const pwm = o.pwm ?? 0.15;
  const vib = o.vibrato ?? 0.12;
  const cutoff = o.cutoff ?? 4200;
  const attack = o.attack ?? 0.008;
  const release = o.release ?? 0.12;
  const glideTime = o.glideTime ?? 0.05;
  const sawMix = o.saw ?? 0.3;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const o1 = new Osc(0), o2 = new Osc(0.3);
    const f = new SVF();
    f.set(cutoff, 0.9);
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vibAmt = t > 0.18 ? vib * Math.min(1, (t - 0.18) * 3) : 0;
      const fr = (f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / glideTime)) * Math.pow(2, (vibAmt * Math.sin(TAU * 5.5 * t)) / 12);
      const s = o1.square(fr, pw + pwm * Math.sin(TAU * 0.7 * t)) * (1 - sawMix) + o2.saw(fr * 1.003) * sawMix;
      f.process(s);
      const v = f.lp * adsr(i, gate, attack, 0.2, 0.85, release);
      put(out, s0 + i, v * ev.v * 0.42, ev.pan ?? 0);
    }
  };
}

/** NES-artiger Puls (Duty 12,5 / 25 / 50 %), gestufte Lautstärke, Vibrato. */
export function chipPulse(o: { duty?: number; vibrato?: number; decay?: number; sustain?: number } = {}): Instrument {
  const duty = o.duty ?? 0.25;
  const vib = o.vibrato ?? 0.15;
  const decay = o.decay ?? 0.25;
  const sustain = o.sustain ?? 0.6;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, 0.03);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    let ph = 0;
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vibAmt = t > 0.15 ? vib : 0;
      const fr = (f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.03)) * Math.pow(2, (vibAmt * Math.sin(TAU * 6 * t)) / 12);
      ph += fr / SR;
      if (ph >= 1) ph -= 1;
      const raw = adsr(i, gate, 0.001, decay, sustain, 0.02);
      const env = Math.round(raw * 15) / 15; // 4-Bit-Lautstärke
      put(out, s0 + i, (ph < duty ? 1 : -1) * env * ev.v * 0.22, ev.pan ?? 0);
    }
  };
}

/** 4-Bit-Dreieck (NES-Bass). */
export function chipTri(): Instrument {
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, 0.01);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    let ph = 0;
    const f = mtof(ev.p);
    for (let i = 0; i < Math.min(n, gate + 200); i++) {
      ph += f / SR;
      if (ph >= 1) ph -= 1;
      const tri = ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph;
      const q = Math.round((tri + 1) * 7.5) / 7.5 - 1;
      const env = i > gate ? 1 - (i - gate) / 200 : 1;
      put(out, s0 + i, q * env * ev.v * 0.5);
    }
  };
}

/** FM-E-Piano (DX-artig: 1:1-Körper + 14:1-Zinke). */
export function fmEP(o: { bright?: number; decay?: number; release?: number } = {}): Instrument {
  const bright = o.bright ?? 1;
  const decay = o.decay ?? 1.6;
  const release = o.release ?? 0.35;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const c1 = new Osc(), m1 = new Osc(), c2 = new Osc(), m2 = new Osc();
    const f = mtof(ev.p);
    const vel = ev.v;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const i1 = (0.6 + 1.6 * vel * bright) * Math.exp(-t / 0.9) + 0.2;
      const body = c1.pm(f, m1.sine(f) * i1);
      const tine = c2.pm(f * 1.0, m2.sine(f * 14) * 1.2 * vel * bright * Math.exp(-t / 0.05)) * Math.exp(-t / 0.15) * 0.25;
      let env = Math.exp(-t / decay) * (t < 0.002 ? t / 0.002 : 1);
      if (i > gate) env *= Math.exp(-((i - gate) / SR) / (release * 0.3));
      const v = (body + tine) * env * vel * 0.32;
      const trem = 1 + 0.12 * Math.sin(TAU * 4.5 * t);
      out.L[s0 + i] += v * trem;
      out.R[s0 + i] += v * (2 - trem);
    }
  };
}

export function bell(o: { ratio?: number; index?: number; decay?: number } = {}): Instrument {
  const ratio = o.ratio ?? 3.5;
  const index = o.index ?? 2.4;
  const decay = o.decay ?? 1.4;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay * 1.5);
    const c = new Osc(), m = new Osc();
    const f = mtof(ev.p);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const v = c.pm(f, m.sine(f * ratio) * index * Math.exp(-t / (decay * 0.3))) * Math.exp(-t / (decay * 0.4)) * (t < 0.001 ? t / 0.001 : 1);
      put(out, s0 + i, v * ev.v * 0.3, ev.pan ?? 0);
    }
  };
}

/** Additive Orgel (Zugriegel-Harmonische, Key-Click) – House-Orgel/Stabs. */
export function organ(o: { bars?: number[]; click?: number; release?: number; percussion?: number } = {}): Instrument {
  const bars = o.bars ?? [1, 0.8, 0.6, 0.3, 0.2, 0.15, 0.1];
  const harm = [0.5, 1, 1.5, 2, 3, 4, 6];
  const click = o.click ?? 0.3;
  const release = o.release ?? 0.06;
  const perc = o.percussion ?? 0.5;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const f = mtof(ev.p);
    const ph = harm.map(() => ctx.rng.next());
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let v = 0;
      for (let k = 0; k < harm.length; k++) {
        const fk = f * harm[k];
        if (fk > 12000) continue;
        ph[k] += fk / SR;
        if (ph[k] >= 1) ph[k] -= 1;
        v += Math.sin(TAU * ph[k]) * bars[k] * (k === 4 ? 1 + perc * Math.exp(-t / 0.12) * 3 : 1);
      }
      v += rng.bi() * click * Math.exp(-t / 0.003);
      put(out, s0 + i, v * adsr(i, gate, 0.003, 0.1, 1, release) * ev.v * 0.15);
    }
  };
}

/** Additives Klavier (inharmonische Teiltöne, getrennte Abklingzeiten, Hammergeräusch). */
export function piano(o: { bright?: number; decay?: number; release?: number } = {}): Instrument {
  const bright = o.bright ?? 1;
  const decay = o.decay ?? 3.5;
  const release = o.release ?? 0.25;
  const P = 10;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const f = mtof(ev.p);
    const B = 0.0004 * Math.pow(2, (ev.p - 60) / 24);
    const ph = new Float64Array(P);
    const fr = new Float64Array(P);
    const amp = new Float64Array(P);
    const dec = new Float64Array(P);
    for (let k = 0; k < P; k++) {
      const h = k + 1;
      fr[k] = f * h * Math.sqrt(1 + B * h * h) * (1 + (ctx.rng.bi() * 0.0006));
      amp[k] = (1 / Math.pow(h, 1.25 - 0.45 * ev.v * bright)) * (fr[k] < 16000 ? 1 : 0);
      dec[k] = (decay * Math.pow(2, -(ev.p - 60) / 30)) / (1 + k * 0.45);
      ph[k] = ctx.rng.next();
    }
    const rng = ctx.rng;
    const hammer = new SVF();
    hammer.set(f * 3, 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let v = 0;
      for (let k = 0; k < P; k++) {
        if (amp[k] === 0) continue;
        ph[k] += fr[k] / SR;
        if (ph[k] >= 1) ph[k] -= 1;
        v += Math.sin(TAU * ph[k]) * amp[k] * Math.exp(-t / dec[k]);
      }
      hammer.process(rng.bi());
      v += hammer.bp * Math.exp(-t / 0.01) * 0.3 * ev.v;
      let env = t < 0.0015 ? t / 0.0015 : 1;
      if (i > gate) env *= Math.exp(-((i - gate) / SR) / (release * 0.3));
      const pan = clamp((ev.p - 64) / 40, -0.6, 0.6);
      put(out, s0 + i, v * env * ev.v * 0.2, pan);
    }
  };
}

export function pad(o: { cutoff?: number; attack?: number; release?: number; detune?: number; voices?: number; q?: number; vibrato?: number } = {}): Instrument {
  const cutoff = o.cutoff ?? 1800;
  const attack = o.attack ?? 0.6;
  const release = o.release ?? 1.2;
  const detune = o.detune ?? 0.12;
  const voices = o.voices ?? 4;
  const q = o.q ?? 0.7;
  const vib = o.vibrato ?? 0;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const oscs = Array.from({ length: voices }, () => new Osc(ctx.rng.next()));
    const rat = oscs.map((_, k) => Math.pow(2, (((k / Math.max(1, voices - 1)) * 2 - 1) * detune) / 12));
    const fL = new SVF(), fR = new SVF();
    fL.set(cutoff, q);
    fR.set(cutoff * 1.05, q);
    const f = mtof(ev.p);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vb = vib ? Math.pow(2, (vib * Math.sin(TAU * 5 * t) * Math.min(1, t)) / 12) : 1;
      let l = 0, r = 0;
      for (let k = 0; k < voices; k++) {
        const s = oscs[k].saw(f * rat[k] * vb);
        if (k % 2) r += s;
        else l += s;
      }
      fL.process(l);
      fR.process(r);
      const env = adsr(i, gate, attack, 0.5, 0.9, release);
      out.L[s0 + i] += fL.lp * env * ev.v * 0.22;
      out.R[s0 + i] += fR.lp * env * ev.v * 0.22;
    }
  };
}

const VOWELS: Record<string, [number, number, number]> = {
  a: [800, 1150, 2900],
  e: [400, 1700, 2600],
  i: [300, 2200, 3000],
  o: [450, 800, 2830],
  u: [325, 700, 2530],
};

/** Formant-„Stimme“ (Säge -> drei Formantfilter, Vibrato, Vokal per tag). */
export function vox(o: { vibrato?: number; attack?: number; release?: number; breath?: number; glideTime?: number } = {}): Instrument {
  const vib = o.vibrato ?? 0.25;
  const attack = o.attack ?? 0.02;
  const release = o.release ?? 0.15;
  const breath = o.breath ?? 0.08;
  const glideTime = o.glideTime ?? 0.06;
  return (out, ev, ctx, prev) => {
    const [s0, n] = span(out, ctx, ev, release);
    const gate = Math.round(sec(ctx, ev.d) * SR);
    const osc = new Osc(0), osc2 = new Osc(0.5);
    const fs = [new SVF(), new SVF(), new SVF()];
    const tag = ev.tag ?? 'a';
    const vw = VOWELS[tag[0]] ?? VOWELS.a;
    const nextV = VOWELS[tag[1] ?? tag[0]] ?? vw;
    fs.forEach((f, k) => f.set(vw[k], 6 + k * 2));
    const gains = [1, 0.55, 0.25];
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vibAmt = t > 0.12 ? vib * Math.min(1, (t - 0.12) * 4) : 0;
      const fr = (f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / glideTime)) * Math.pow(2, (vibAmt * Math.sin(TAU * 5.2 * t)) / 12);
      const src = osc.saw(fr) * 0.7 + osc2.saw(fr * 1.004) * 0.3 + rng.bi() * breath;
      if ((i & 31) === 0 && nextV !== vw) {
        const m = Math.min(1, t / Math.max(0.05, sec(ctx, ev.d)));
        fs.forEach((f, k) => f.set(vw[k] + (nextV[k] - vw[k]) * m, 6 + k * 2));
      }
      let v = 0;
      for (let k = 0; k < 3; k++) {
        fs[k].process(src);
        v += fs[k].bp * gains[k];
      }
      put(out, s0 + i, v * adsr(i, gate, attack, 0.2, 0.9, release) * ev.v * 0.9, ev.pan ?? 0);
    }
  };
}

// =================================================================== Effekt-Instrumente

/** Rausch-Riser über die Notendauer (Filter auf, Lautstärke steigt, optional Ton steigt). */
export function riser(o: { from?: number; to?: number; tone?: number } = {}): Instrument {
  const from = o.from ?? 300;
  const to = o.to ?? 9000;
  const tone = o.tone ?? 0.3;
  return (out, ev, ctx) => {
    const [s0, n0] = span(out, ctx, ev, 0);
    const n = n0;
    const fL = new SVF(), fR = new SVF();
    const osc = new Osc();
    const rng = ctx.rng;
    const f = mtof(ev.p || 60);
    for (let i = 0; i < n; i++) {
      const x = i / Math.max(1, n);
      if ((i & 15) === 0) {
        const c = from * Math.pow(to / from, x);
        fL.set(c, 2.5);
        fR.set(c * 1.08, 2.5);
      }
      fL.process(rng.bi());
      fR.process(rng.bi());
      const env = Math.pow(x, 1.8);
      const tn = osc.saw(f * Math.pow(2, x * 2)) * tone * env * 0.3;
      out.L[s0 + i] += (fL.bp * 0.8 + tn) * env * ev.v;
      out.R[s0 + i] += (fR.bp * 0.8 + tn) * env * ev.v;
    }
  };
}

export function downlifter(o: { from?: number; to?: number } = {}): Instrument {
  const from = o.from ?? 8000;
  const to = o.to ?? 200;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, 0);
    const f = new SVF();
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const x = i / Math.max(1, n);
      if ((i & 15) === 0) f.set(from * Math.pow(to / from, x), 1.8);
      f.process(rng.bi());
      put(out, s0 + i, f.bp * Math.pow(1 - x, 1.5) * ev.v * 0.8);
    }
  };
}

export function impact(o: { decay?: number; tune?: number } = {}): Instrument {
  const decay = o.decay ?? 2.2;
  const tune = o.tune ?? 42;
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, { ...ev, d: 0 }, decay);
    let ph = 0;
    const lp = new SVF();
    lp.set(2500, 0.7);
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (tune + 60 * Math.exp(-t / 0.08)) / SR;
      lp.process(rng.bi());
      const v = Math.sin(TAU * ph) * Math.exp(-t / (decay * 0.3)) + lp.lp * Math.exp(-t / 0.35) * 0.6;
      put(out, s0 + i, softclip(v * 1.4) * ev.v * 0.8);
    }
  };
}

export function reverseCymbal(): Instrument {
  return (out, ev, ctx) => {
    const [s0, n] = span(out, ctx, ev, 0);
    const hpL = new Biquad('highpass', 4500, 0.7);
    const hpR = new Biquad('highpass', 4700, 0.7);
    const rng = ctx.rng;
    for (let i = 0; i < n; i++) {
      const x = i / Math.max(1, n);
      const env = Math.pow(x, 3) * ev.v * 0.6;
      out.L[s0 + i] += hpL.process(rng.bi()) * env;
      out.R[s0 + i] += hpR.process(rng.bi()) * env;
    }
  };
}

/** Kurzer Ton-Stab (EDM-Brass/Chord-Stab) mit Filterhüllkurve. */
export function stab(o: { cutoff?: number; env?: number; decay?: number; detune?: number } = {}): Instrument {
  return supersaw({ voices: 5, detune: o.detune ?? 0.15, cutoff: o.cutoff ?? 900, env: o.env ?? 5000, decay: o.decay ?? 0.12, sustain: 0.3, release: 0.12, attack: 0.002 });
}

export const exp = { expDecay };

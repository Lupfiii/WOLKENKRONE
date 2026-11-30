// Synthetisierte Klangeffekte (zur Laufzeit erzeugt, keine Dateien): UI, Treffer, Countdown, Belohnungen.
import type { AudioEngine } from './engine';

export type SfxName =
  | 'tap' | 'tapSoft' | 'perfect' | 'swipe' | 'hold' | 'miss'
  | 'uiMove' | 'uiSelect' | 'uiBack' | 'uiToggle'
  | 'count' | 'countGo' | 'star' | 'record' | 'levelUp' | 'unlock' | 'rush' | 'fail' | 'clear'
  | 'metroHi' | 'metroLo';

type Gen = (t: number, i: number, sr: number) => number;

function render(ctx: BaseAudioContext, dur: number, gen: Gen, stereoSpread = 0): AudioBuffer {
  const sr = ctx.sampleRate;
  const n = Math.max(1, Math.round(dur * sr));
  const ctxBuf = ctx.createBuffer(2, n, sr);
  const L = ctxBuf.getChannelData(0);
  const R = ctxBuf.getChannelData(1);
  for (let i = 0; i < n; i++) {
    const v = gen(i / sr, i, sr);
    L[i] = v * (1 - stereoSpread);
    R[i] = v;
  }
  // Klickfreies Ende
  const f = Math.min(n, Math.round(0.004 * sr));
  for (let i = 0; i < f; i++) {
    const g = i / f;
    L[n - 1 - i] *= g;
    R[n - 1 - i] *= g;
  }
  return ctxBuf;
}

let seed = 1234567;
const noise = (): number => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return ((seed >>> 0) / 4294967296) * 2 - 1;
};

const TAU = Math.PI * 2;
const env = (t: number, a: number, d: number): number => (t < a ? t / a : Math.exp(-(t - a) / d));

function tone(freqs: number[], dur: number, decay: number, opts: { attack?: number; fm?: number; gap?: number; vol?: number } = {}): Gen {
  const gap = opts.gap ?? 0;
  return t => {
    let v = 0;
    freqs.forEach((f, k) => {
      const tt = t - k * gap;
      if (tt < 0) return;
      const mod = opts.fm ? Math.sin(TAU * f * 2 * tt) * opts.fm * Math.exp(-tt / 0.08) : 0;
      v += Math.sin(TAU * f * tt + mod) * env(tt, opts.attack ?? 0.002, decay);
    });
    return (v / Math.sqrt(freqs.length)) * (opts.vol ?? 0.4) * (t < dur ? 1 : 0);
  };
}

export class Sfx {
  private buffers = new Map<SfxName, AudioBuffer>();
  private lastPlay = new Map<SfxName, number>();

  constructor(private readonly engine: AudioEngine) {}

  init(): void {
    if (this.buffers.size) return;
    const ctx = this.engine.ensure();
    const lp = (alpha: number): ((x: number) => number) => {
      let z = 0;
      return x => (z += (x - z) * alpha);
    };
    const defs: Array<[SfxName, number, Gen, number?]> = [
      ['tap', 0.06, (() => { const f = lp(0.35); return (tt: number) => f(noise()) * Math.exp(-tt / 0.006) * 0.9 + Math.sin(TAU * 2200 * tt) * Math.exp(-tt / 0.01) * 0.25; })()],
      ['tapSoft', 0.05, t => Math.sin(TAU * 1500 * t) * Math.exp(-t / 0.008) * 0.25],
      ['perfect', 0.18, tone([2093, 3136], 0.18, 0.05, { vol: 0.22 })],
      ['swipe', 0.22, (() => { const f = lp(0.2); return (t: number) => f(noise()) * Math.sin(Math.PI * Math.min(1, t / 0.22)) * 0.5; })()],
      ['hold', 0.12, tone([1046], 0.12, 0.04, { vol: 0.18 })],
      ['miss', 0.25, t => Math.sin(TAU * (180 - t * 300) * t) * Math.exp(-t / 0.08) * 0.35],
      ['uiMove', 0.05, t => Math.sin(TAU * 1800 * t) * Math.exp(-t / 0.012) * 0.18],
      ['uiSelect', 0.22, tone([880, 1320], 0.22, 0.07, { gap: 0.045, vol: 0.28 })],
      ['uiBack', 0.16, tone([660, 440], 0.16, 0.05, { gap: 0.04, vol: 0.22 })],
      ['uiToggle', 0.06, t => Math.sin(TAU * 1200 * t) * Math.exp(-t / 0.015) * 0.2],
      ['count', 0.2, tone([880], 0.2, 0.06, { vol: 0.32, fm: 0.4 })],
      ['countGo', 0.45, tone([1320, 1760], 0.45, 0.14, { vol: 0.32, fm: 0.6 })],
      ['star', 0.9, tone([1568, 2349, 3136], 0.9, 0.25, { gap: 0.03, vol: 0.3, fm: 0.8 })],
      ['record', 1.2, tone([784, 988, 1175, 1568], 1.2, 0.3, { gap: 0.08, vol: 0.3 })],
      ['levelUp', 1.3, tone([523, 659, 784, 1046, 1318], 1.3, 0.3, { gap: 0.07, vol: 0.3, fm: 0.3 })],
      ['unlock', 1.1, tone([659, 831, 988, 1318], 1.1, 0.3, { gap: 0.06, vol: 0.28, fm: 0.5 })],
      ['rush', 1.4, (() => { const f = lp(0.08); return (t: number) => (f(noise()) * 0.6 + Math.sin(TAU * (200 + t * t * 900) * t) * 0.25) * Math.min(1, t / 0.9) * Math.exp(-Math.max(0, t - 1.0) / 0.12); })()],
      ['fail', 1.4, t => (Math.sin(TAU * (330 - t * 160) * t) + Math.sin(TAU * (247 - t * 120) * t) * 0.6) * Math.exp(-t / 0.5) * 0.3],
      ['clear', 1.6, tone([523, 659, 784, 1046], 1.6, 0.45, { gap: 0.11, vol: 0.32, fm: 0.4 })],
      ['metroHi', 0.05, t => Math.sin(TAU * 1760 * t) * Math.exp(-t / 0.01) * 0.6],
      ['metroLo', 0.05, t => Math.sin(TAU * 1175 * t) * Math.exp(-t / 0.01) * 0.5],
    ];
    for (const [name, dur, gen, spread] of defs) this.buffers.set(name, render(ctx, dur, gen, spread ?? 0));
  }

  /** Spielt einen Effekt sofort (oder zur ctx-Zeit `when`). Drosselt identische Effekte (< 25 ms). */
  play(name: SfxName, o: { when?: number; volume?: number; rate?: number } = {}): void {
    const ctx = this.engine.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.buffers.size) this.init();
    const buf = this.buffers.get(name);
    if (!buf) return;
    const now = ctx.currentTime;
    const last = this.lastPlay.get(name) ?? -1;
    if (o.when === undefined && now - last < 0.025) return;
    this.lastPlay.set(name, now);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (o.rate) src.playbackRate.value = o.rate;
    let node: AudioNode = src;
    if (o.volume !== undefined && o.volume !== 1) {
      const g = ctx.createGain();
      g.gain.value = o.volume;
      src.connect(g);
      node = g;
    }
    node.connect(this.engine.sfx);
    src.start(o.when ?? 0);
    src.onended = () => {
      try {
        node.disconnect();
        if (node !== src) src.disconnect();
      } catch {
        /* ignorieren */
      }
    };
  }
}

// PHOTONE Studio – Mixer: Spureffekte, Sidechain, Hall-/Delay-Busse, Mastering mit Lautheitsnormierung.
import { Biquad, OnePole, Rng, SR, SVF, Stereo, activeLoudness, bandReport, chorus, compress, dbToGain, fdnReverb, limit, measureLufs, panGains, pingPongDelay } from './dsp';
import type { RenderCtx } from './instruments';
import type { SongDef, TrackDef, TrackFx } from './song';

export interface RenderReport {
  durationSec: number;
  lufs: number;
  peakDb: number;
  tracks: Array<{ id: string; role: string; activeLufs: number; gainDb: number; notes: number }>;
  bands: Record<string, number>;
  renderMs: number;
}

/**
 * Auto-Gain-Staging: Ziel-Lautheit (K-gewichtet, nur aktive Passagen) je Rolle vor dem Master.
 * Die `gain`-Angabe einer Spur ist eine Korrektur (dB) relativ zu diesem Ziel.
 */
export const ROLE_TARGET: Record<string, number> = {
  kick: -14,
  bass: -16.5,
  snare: -17.5,
  clap: -18.5,
  hat: -27,
  perc: -28,
  cymbal: -26,
  lead: -17.5,
  vocal: -18,
  guitar: -18.5,
  keys: -20.5,
  chords: -21,
  arp: -22.5,
  pad: -24,
  fx: -24,
};

export function songLength(def: SongDef): number {
  const spb = 60 / def.bpm;
  return def.leadIn + def.bars * def.beatsPerBar * spb + def.tail;
}

function interp(points: Array<[number, number]>, beat: number, log: boolean): number {
  if (beat <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [b1, v1] = points[i];
    if (beat <= b1) {
      const [b0, v0] = points[i - 1];
      const x = (beat - b0) / Math.max(1e-9, b1 - b0);
      return log ? v0 * Math.pow(v1 / v0, x) : v0 + (v1 - v0) * x;
    }
  }
  return points[points.length - 1][1];
}

function sidechainCurve(n: number, kicks: number[], ctx: RenderCtx, depth: number, releaseBeats: number): Float32Array {
  const g = new Float32Array(n).fill(1);
  const rel = Math.max(1, Math.round(releaseBeats * ctx.spb * SR));
  const att = Math.round(0.003 * SR);
  for (const kb of kicks) {
    const s0 = Math.round(ctx.beatToSample(kb));
    for (let i = -att; i < rel; i++) {
      const idx = s0 + i;
      if (idx < 0 || idx >= n) continue;
      let v: number;
      if (i < 0) v = 1 - depth * ((i + att) / att);
      else {
        const x = i / rel;
        v = 1 - depth * Math.pow(1 - x, 2.2);
      }
      if (v < g[idx]) g[idx] = v;
    }
  }
  return g;
}

function applyFx(buf: Stereo, fx: TrackFx, ctx: RenderCtx, kicks: number[]): void {
  const n = buf.length;
  const L = buf.L;
  const R = buf.R;
  const biq = (type: 'highpass' | 'lowpass' | 'peak' | 'lowshelf' | 'highshelf', f: number, q = 0.707, g = 0): void => {
    const a = new Biquad(type, f, q, g);
    const b = new Biquad(type, f, q, g);
    a.run(L);
    b.run(R);
  };
  if (fx.hp) biq('highpass', fx.hp, 0.707);
  if (fx.lp) biq('lowpass', fx.lp, 0.707);
  for (const e of fx.eq ?? []) biq(e.type, e.f, e.q ?? 0.9, e.g ?? 0);
  if (fx.amp) {
    const pre = [new OnePole(120), new OnePole(120)];
    const g = fx.amp.gain;
    for (let i = 0; i < n; i++) {
      L[i] = Math.tanh(Math.tanh(pre[0].hp(L[i]) * g) * 2.2);
      R[i] = Math.tanh(Math.tanh(pre[1].hp(R[i]) * g) * 2.2);
    }
    const tone = fx.amp.tone ?? 4800;
    biq('lowpass', tone, 0.8);
    biq('lowpass', tone * 1.25, 0.7);
    biq('peak', 2300, 1.2, 3);
    biq('peak', 420, 1.0, -4);
    biq('highpass', 85, 0.7);
    for (let i = 0; i < n; i++) {
      L[i] *= 0.45;
      R[i] *= 0.45;
    }
  }
  if (fx.drive) {
    const d = fx.drive;
    const norm = 1 / Math.tanh(d);
    for (let i = 0; i < n; i++) {
      L[i] = Math.tanh(L[i] * d) * norm * 0.8;
      R[i] = Math.tanh(R[i] * d) * norm * 0.8;
    }
  }
  if (fx.crush) {
    const levels = Math.pow(2, fx.crush.bits - 1);
    const down = Math.max(1, Math.round(fx.crush.down));
    let hl = 0, hr = 0;
    for (let i = 0; i < n; i++) {
      if (i % down === 0) {
        hl = Math.round(L[i] * levels) / levels;
        hr = Math.round(R[i] * levels) / levels;
      }
      L[i] = hl;
      R[i] = hr;
    }
  }
  if (fx.comp) compress(buf, { attack: 0.005, release: 0.12, ...fx.comp });
  if (fx.chorus) chorus(buf, fx.chorus.depth ?? 3, fx.chorus.rate ?? 0.7, fx.chorus.mix ?? 0.5);
  if (fx.width !== undefined && fx.width !== 1) {
    const w = fx.width;
    for (let i = 0; i < n; i++) {
      const m = (L[i] + R[i]) * 0.5;
      const s = (L[i] - R[i]) * 0.5 * w;
      L[i] = m + s;
      R[i] = m - s;
    }
  }
  const sampleToBeat = (i: number): number => (i / SR - (ctx.beatToSample(0) / SR)) / ctx.spb;
  for (const [pts, kind] of [[fx.autoLp, 'lp'], [fx.autoHp, 'hp']] as const) {
    if (!pts || !pts.length) continue;
    const fl = new SVF(), fr = new SVF();
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) {
        const c = interp(pts as Array<[number, number]>, sampleToBeat(i), true);
        fl.set(c, 0.8);
        fr.set(c, 0.8);
      }
      fl.process(L[i]);
      fr.process(R[i]);
      L[i] = kind === 'lp' ? fl.lp : fl.hp;
      R[i] = kind === 'lp' ? fr.lp : fr.hp;
    }
  }
  if (fx.volAuto && fx.volAuto.length) {
    for (let i = 0; i < n; i++) {
      const g = dbToGain(interp(fx.volAuto, sampleToBeat(i), false));
      L[i] *= g;
      R[i] *= g;
    }
  }
  if (fx.gate) {
    const sm = new OnePole(250);
    for (let i = 0; i < n; i++) {
      const b = sampleToBeat(i);
      const ph = (((b * fx.gate.rate) % 1) + 1) % 1;
      const g = sm.lp(ph < 0.5 ? 1 : 1 - fx.gate.depth);
      L[i] *= g;
      R[i] *= g;
    }
  }
  if (fx.sidechain && kicks.length) {
    const g = sidechainCurve(n, kicks, ctx, fx.sidechain, fx.scRelease ?? 0.5);
    for (let i = 0; i < n; i++) {
      L[i] *= g[i];
      R[i] *= g[i];
    }
  }
}

export function renderSong(def: SongDef, log: (s: string) => void = () => {}): { mix: Stereo; report: RenderReport } {
  const t0 = Date.now();
  const spb = 60 / def.bpm;
  const total = Math.ceil(songLength(def) * SR);
  const ctx: RenderCtx = {
    bpm: def.bpm,
    spb,
    beatToSample: b => (def.leadIn + b * spb) * SR,
    rng: new Rng(def.seed * 7919 + 17),
  };
  const kicks = [...new Set(def.tracks.filter(t => t.role === 'kick' && !t.ghost).flatMap(t => t.notes.map(n => n.b)))].sort((a, b) => a - b);
  const master = new Stereo(total);
  const revIn = new Stereo(total);
  const dlyIn = new Stereo(total);
  const report: RenderReport = { durationSec: total / SR, lufs: 0, peakDb: 0, tracks: [], bands: {}, renderMs: 0 };

  const renderTrack = (t: TrackDef): void => {
    const buf = new Stereo(total);
    const notes = [...t.notes].sort((a, b) => a.b - b.b);
    for (let i = 0; i < notes.length; i++) {
      if (notes[i].b < -def.leadIn / spb) continue;
      t.inst(buf, notes[i], ctx, i > 0 ? notes[i - 1] : undefined);
    }
    applyFx(buf, t.fx, ctx, kicks);
    const loud = activeLoudness(buf);
    const target = (ROLE_TARGET[t.role] ?? -22) + t.gain;
    const gainDb = loud > -69 ? Math.max(-40, Math.min(40, target - loud)) : 0;
    const [pl, pr] = panGains(t.pan);
    const g = dbToGain(gainDb);
    master.addFrom(buf, g, pl, pr);
    if (t.fx.reverb) revIn.addFrom(buf, g * t.fx.reverb, pl, pr);
    if (t.fx.delay) dlyIn.addFrom(buf, g * t.fx.delay, pl, pr);
    report.tracks.push({ id: t.id, role: t.role, activeLufs: +(loud + gainDb).toFixed(1), gainDb: +gainDb.toFixed(1), notes: notes.length });
    log(`  ${t.id.padEnd(12)} ${t.role.padEnd(7)} ${String(notes.length).padStart(5)} Noten  aktiv ${(loud + gainDb).toFixed(1)} LUFS  (Gain ${gainDb >= 0 ? '+' : ''}${gainDb.toFixed(1)} dB)`);
  };
  for (const t of def.tracks) if (!t.ghost) renderTrack(t);

  // Delay-Bus (mit etwas Hall)
  const dly = pingPongDelay(dlyIn, def.bus.delay.beats * spb, def.bus.delay.feedback, 1, def.bus.delay.lp ?? 4500, def.bus.delay.hp ?? 250);
  master.addFrom(dly, 1);
  revIn.addFrom(dly, 0.3);
  // Hall-Bus (Hochpass vor dem Hall gegen Matsch)
  const hpL = new Biquad('highpass', 220, 0.7), hpR = new Biquad('highpass', 220, 0.7);
  hpL.run(revIn.L);
  hpR.run(revIn.R);
  const rev = fdnReverb(revIn, def.bus.reverb);
  if (kicks.length) {
    const g = sidechainCurve(total, kicks, ctx, 0.35, 0.6);
    for (let i = 0; i < total; i++) {
      rev.L[i] *= g[i];
      rev.R[i] *= g[i];
    }
  }
  master.addFrom(rev, 1);

  // Mastering
  const sub = [new Biquad('highpass', 28, 0.7), new Biquad('highpass', 28, 0.7)];
  sub[0].run(master.L);
  sub[1].run(master.R);
  if (def.master.glue) compress(master, { threshold: -14, ratio: 2, attack: 0.012, release: 0.18, knee: 8 });
  // Lautheit: zwei Durchgänge Gain -> Limiter -> Messen
  const pre = measureLufs(master);
  let gainDb = def.master.lufs - pre;
  for (let pass = 0; pass < 2; pass++) {
    const test = new Stereo(total);
    test.L.set(master.L);
    test.R.set(master.R);
    test.scale(dbToGain(gainDb));
    limit(test, def.master.ceiling);
    const l = measureLufs(test);
    gainDb += def.master.lufs - l;
  }
  master.scale(dbToGain(gainDb));
  limit(master, def.master.ceiling);
  // sanftes Ausblenden der letzten 1,5 s gegen Klicks
  const fadeN = Math.round(1.5 * SR);
  for (let i = 0; i < fadeN; i++) {
    const g = i / fadeN;
    master.L[total - 1 - i] *= g;
    master.R[total - 1 - i] *= g;
  }
  report.lufs = +measureLufs(master).toFixed(2);
  report.peakDb = +(20 * Math.log10(master.peak())).toFixed(2);
  report.bands = bandReport(master);
  report.renderMs = Date.now() - t0;
  return { mix: master, report };
}

// Overdrive Avenue – Rock, 150 BPM, E-Moll. Eigenkomposition PHOTONE Studio (CC0).
// Doppelte Rhythmusgitarren (Karplus-Strong + Amp, hart links/rechts), Palm-Mutes, Leadgitarre mit
// echten Bendings (eigenes KS-Instrument mit veränderlicher Saitenlänge), KS-E-Bass, akustisches Drumkit.
// Form: Intro-Riff → Strophe → Pre → Refrain → Riff → Strophe II → Pre → Solo → Break → Schlussrefrain → Outro.
import { Song, type Track } from '../song';
import { cymbal, hat, kick, pluckString, subBass, tom, impact } from '../instruments';
import type { Instrument } from '../instruments';
import { OnePole, SR, SVF, TAU, mtof, softclip } from '../dsp';
import { note } from '../theory';

// ---------------------------------------------------------------- eigene Instrumente

/** Lead-Gitarre: Karplus-Strong mit gleitender Saitenlänge (Bendings/Slides per Glide) und Finger-Vibrato. */
function ksLead(o: { bright?: number; sustain?: number; vibrato?: number; bendTime?: number } = {}): Instrument {
  const bright = o.bright ?? 0.7;
  const sustain = o.sustain ?? 0.9985;
  const vib = o.vibrato ?? 0.28;
  const bendTime = o.bendTime ?? 0.08;
  const N = 8192;
  return (out, ev, ctx, prev) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const gate = Math.round(ev.d * ctx.spb * SR);
    const n = Math.min(out.length - s0, gate + Math.round(0.08 * SR));
    if (n <= 0) return;
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const buf = new Float32Array(N);
    const rng = ctx.rng;
    const ex = new OnePole(900 + bright * 7500 * (0.6 + 0.5 * ev.v));
    const exLen = Math.floor(SR / f0) + 2;
    const pick = ev.glide ? 0.45 : 1; // Bending/Slide: kein voller Neuanschlag
    for (let i = 0; i < exLen; i++) buf[i] = ex.lp(rng.bi()) * pick * (1 - 0.5 * (i / exLen));
    let w = exLen;
    const rd = (pos: number): number => {
      let p = pos;
      while (p < 0) p += N;
      const i0 = Math.floor(p);
      const fr = p - i0;
      return buf[i0 % N] * (1 - fr) + buf[(i0 + 1) % N] * fr;
    };
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vibAmt = t > 0.2 ? vib * Math.min(1, (t - 0.2) * 3) : 0;
      const f = (f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / bendTime)) * Math.pow(2, (vibAmt * Math.sin(TAU * 5.4 * t)) / 12);
      const d = SR / f - 0.5;
      const y = sustain * 0.5 * (rd(w - d) + rd(w - d - 1));
      buf[w % N] = y;
      w = (w + 1) % N;
      let env = 1;
      if (i > gate) env = Math.exp(-(i - gate) / (0.014 * SR));
      const v = y * env * ev.v * 0.8;
      out.L[s0 + i] += v;
      out.R[s0 + i] += v;
    }
  };
}

/** Akustische Snare mit Kesselkörper (zwei Moden), Teppich und Stockknall. */
function rockSnare(o: { tune?: number; body?: number; wires?: number; decay?: number } = {}): Instrument {
  const tune = o.tune ?? 182;
  const body = o.body ?? 1;
  const wires = o.wires ?? 0.75;
  const decay = o.decay ?? 0.26;
  return (out, ev, ctx) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const n = Math.min(out.length - s0, Math.round((decay * 1.6 + 0.05) * SR));
    if (n <= 0) return;
    const rng = ctx.rng;
    const bp = new SVF();
    bp.set(3400, 0.6);
    const hp = new OnePole(1500);
    const crack = new SVF();
    crack.set(1900, 1.2);
    let p1 = 0, p2 = 0;
    const pan = ev.pan ?? 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const pe = 1 + 0.35 * Math.exp(-t / 0.015);
      p1 += (tune * pe) / SR;
      p2 += (tune * 1.83 * pe) / SR;
      const shell = (Math.sin(TAU * p1) * Math.exp(-t / 0.11) + 0.5 * Math.sin(TAU * p2) * Math.exp(-t / 0.06)) * body;
      const w = rng.bi();
      bp.process(w);
      crack.process(w);
      const wire = (bp.bp * 0.9 + hp.hp(w) * 0.35) * Math.exp(-t / (decay * 0.38)) * wires;
      const stick = crack.bp * Math.exp(-t / 0.006) * 1.4;
      const v = softclip((shell * 0.9 + wire + stick) * 1.1) * ev.v * 0.75;
      out.L[s0 + i] += v * Math.min(1, 1 - pan);
      out.R[s0 + i] += v * Math.min(1, 1 + pan);
    }
  };
}

// ---------------------------------------------------------------- Helfer

function sing(t: Track, bar: number, lines: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  lines.forEach((line, i) => {
    const sum = line.trim().split(/\s+/).reduce((a, tok) => a + parseFloat(tok.split(':')[1]), 0);
    if (Math.abs(sum - 16) > 1e-6) throw new Error(`static-saints: Takt ${bar + i} hat ${sum}/16: ${line}`);
    t.melody(bar + i, line, o);
  });
}

/**
 * Rhythmusgitarre: Pattern je Takt (16 Schritte) über Grundtöne (ein Eintrag pro Takt, zyklisch).
 *   P = Powerchord mit Akzent, p = Powerchord, m = Palm-Mute (Grundton+Quinte), _ = klingen lassen, . = Pause.
 */
function riffPart(t: Track, bpb: number, from: number, to: number, roots: string[], pat: string, o: { shift?: number; v?: number; strum?: number } = {}): void {
  const steps = pat.replace(/\s+/g, '');
  const v = o.v ?? 1;
  const strum = o.strum ?? 0.006;
  for (let bar = from; bar < to; bar++) {
    const r = note(roots[(bar - from) % roots.length]);
    for (let st = 0; st < 16; st++) {
      const c = steps[st];
      if (c !== 'P' && c !== 'p' && c !== 'm') continue;
      let k = st + 1;
      while (k < 16 && steps[k] === '_') k++;
      const b = bar * bpb + st * 0.25 + (o.shift ?? 0);
      if (c === 'm') {
        [r, r + 7].forEach((p, i) => t.add(b + i * strum * 0.5, 0.2, p, 0.8 * v * (st % 4 === 0 ? 1 : 0.9), { tag: 'mute' }));
      } else {
        const len = (k - st) * 0.25 * 0.96;
        [r, r + 7, r + 12].forEach((p, i) => t.add(b + i * strum, len, p, (c === 'P' ? 1 : 0.88) * v, c === 'P' && i === 0 ? { accent: true } : {}));
      }
    }
  }
}

/** E-Bass: r = Grundton (eine Oktave unter dem Riff-Grundton), o = Oktave, 5 = Quinte, _ = halten. */
function bassPart(t: Track, bpb: number, from: number, to: number, roots: string[], pat: string, v = 0.9): void {
  const steps = pat.replace(/\s+/g, '');
  for (let bar = from; bar < to; bar++) {
    const r = note(roots[(bar - from) % roots.length]) - 12;
    for (let st = 0; st < 16; st++) {
      const c = steps[st];
      if (c !== 'r' && c !== 'o' && c !== '5') continue;
      let k = st + 1;
      while (k < 16 && steps[k] === '_') k++;
      const p = c === 'o' ? r + 12 : c === '5' ? r + 7 : r;
      t.add(bar * bpb + st * 0.25, (k - st) * 0.25 * 0.9, p, v * (st % 4 === 0 ? 1 : 0.8));
    }
  }
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'static-saints',
      title: 'Overdrive Avenue',
      artist: 'The Static Saints',
      genre: 'Rock',
      blurb: 'Zwei Gitarrenwände, ein Riff wie ein Motor und ein Solo mit Bendings – Vollgas auf der Avenue.',
      palette: ['#ff6d00', '#263238', '#ffd600'],
      cover: { motif: 'bars', seed: 150 },
      unlockLevel: 3,
      previewBar: 28,
      levels: [3, 6, 9, 12],
    },
    { bpm: 150, bars: 100, seed: 150, lufs: -10, tail: 3 },
  );
  const bpb = 4;
  s.section('Intro', 0, 0.6)
    .section('Strophe', 8, 0.5)
    .section('Pre', 24, 0.7)
    .section('Refrain', 28, 0.9)
    .section('Riff', 44, 0.7)
    .section('Strophe II', 48, 0.55)
    .section('Pre II', 56, 0.75)
    .section('Solo', 60, 0.95)
    .section('Break', 76, 0.45)
    .section('Schlussrefrain', 80, 1)
    .section('Outro', 96, 0.6);
  s.reverb({ decay: 1.5, damp: 5000, predelayMs: 12, size: 0.8 });
  s.delay({ beats: 0.75, feedback: 0.28, lp: 3800 });

  // Grundtöne der Powerchords (je Takt)
  const RIFF = ['E2'];
  const VERSE = ['E2', 'E2', 'C3', 'D3'];
  const PRE = ['A2', 'A2', 'C3', 'D3'];
  const CHORUS = ['C3', 'G2', 'D3', 'E2'];
  const SOLO = ['E2', 'C3', 'G2', 'D3'];

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 56, start: 150, pitchDecay: 0.03, decay: 0.3, click: 0.6, drive: 1.3, hold: 0.02 }), { gain: -1, fx: { eq: [{ type: 'peak', f: 3200, q: 1, g: 3 }] } });
  const sn = s.track('snare', 'snare', rockSnare({ tune: 178, body: 1.5, wires: 0.75 }), { gain: 1.5, fx: { reverb: 0.22, eq: [{ type: 'peak', f: 200, q: 1, g: 2.5 }] } });
  const hh = s.track('hihat', 'hat', hat({ decay: 0.06, cutoff: 7500, tone: 0.9 }), { gain: 0, pan: -0.3 });
  const ohh = s.track('openhat', 'hat', hat({ decay: 0.28, cutoff: 6500 }), { gain: -1, pan: -0.3 });
  const ride = s.track('ride', 'cymbal', cymbal({ ride: true, decay: 1.1, cutoff: 6000 }), { gain: -2, pan: 0.35 });
  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.2, cutoff: 4500 }), { gain: 0, pan: -0.15, fx: { reverb: 0.15 } });
  const tm = s.track('toms', 'perc', tom({ decay: 0.55 }), { gain: 3, fx: { reverb: 0.2 } });

  const VERSE_K = 'x.....x.x.......';
  const CHORUS_K = 'x...x.x.x...x...';
  const BACK = '....x.......x...';
  const groove = (from: number, to: number, kp: string, cymb: 'hat' | 'open' | 'ride'): void => {
    k.hits(kp, from, to);
    sn.hits(BACK, from, to);
    if (cymb === 'hat') hh.hits('x.o.x.o.x.o.x.o.', from, to);
    else if (cymb === 'open') ohh.hits('x.o.x.o.x.o.x.o.', from, to, { v: 0.8 });
    else ride.hits('x.o.x.o.x.o.x.o.', from, to);
  };
  /** Tom-Fill über die letzten `beats` Beats eines Takts (Achtel bzw. Sechzehntel). */
  const fill = (bar: number, beats: number, sixteenths = false): void => {
    const step = sixteenths ? 0.25 : 0.5;
    const cnt = beats / step;
    const pitches = [57, 55, 52, 50, 47, 45, 43, 42];
    const start = s.b(bar) + 4 - beats;
    k.clear(start, s.b(bar + 1));
    sn.clear(start, s.b(bar + 1));
    hh.clear(start, s.b(bar + 1));
    ohh.clear(start, s.b(bar + 1));
    ride.clear(start, s.b(bar + 1));
    for (let i = 0; i < cnt; i++) {
      const x = i / cnt;
      const b = start + i * step;
      if (i < 2 && beats >= 2) sn.add(b, step, 60, 0.85 + 0.1 * x);
      else tm.add(b, step, pitches[Math.min(7, Math.floor(x * 8))], 0.8 + 0.2 * x, { pan: 0.45 - 0.9 * x });
    }
  };

  // Intro: Hi-Hat + Kick, ab Takt 2 Backbeat, ab Takt 4 volle Band
  k.hits('x.......x.......', 0, 4);
  hh.hits('x.o.x.o.x.o.x.o.', 0, 4);
  sn.hits(BACK, 2, 4);
  groove(4, 8, VERSE_K, 'hat');
  fill(3, 1, true);
  fill(7, 2);
  groove(8, 24, VERSE_K, 'hat');
  fill(15, 1, true);
  fill(23, 1, true);
  groove(24, 27, 'x...x...x...x...', 'open');
  k.hits('x.x.x.x.x.x.x.x.', 27, 28);
  sn.roll(27, 28, { v0: 0.45, v1: 1, stages: [8, 16] });
  groove(28, 44, CHORUS_K, 'open');
  fill(35, 1, true);
  fill(43, 2, true);
  groove(44, 48, CHORUS_K, 'hat');
  fill(47, 2);
  groove(48, 56, VERSE_K, 'hat');
  fill(55, 1, true);
  groove(56, 59, 'x...x...x...x...', 'open');
  k.hits('x.x.x.x.x.x.x.x.', 59, 60);
  sn.roll(59, 60, { v0: 0.45, v1: 1, stages: [8, 16] });
  groove(60, 76, CHORUS_K, 'ride');
  fill(67, 1, true);
  fill(75, 2, true);
  // Break: Halftime mit Standtom
  k.hits('x.........x.....', 76, 79);
  sn.hits('........x.......', 76, 79);
  tm.hits('x.x.x.x.x.x.x.x.', 76, 79, { p: 43, v: 0.7 });
  k.hits('x.x.x.x.x.x.x.x.', 79, 80);
  sn.roll(79, 80, { v0: 0.5, v1: 1, stages: [8, 16] });
  groove(80, 96, CHORUS_K, 'open');
  fill(87, 1, true);
  fill(95, 2, true);
  groove(96, 98, VERSE_K, 'hat');
  k.add(s.b(98), 1, 60, 1);
  sn.add(s.b(98), 1, 60, 1, { accent: true });
  tm.roll(98, 99, { p: 43, v0: 0.4, v1: 0.9, stages: [8, 16] });
  k.add(s.b(99), 1, 60, 1);
  sn.add(s.b(99), 1, 60, 1, { accent: true });
  for (const b of [28, 80]) sn.map(b, b + 1, n => ({ ...n, accent: true }));

  for (const b of [4, 8, 16, 24, 28, 32, 36, 40, 44, 48, 56, 60, 64, 68, 72, 76, 80, 84, 88, 92, 96, 98, 99]) cr.add(s.b(b), 1, 60, b === 28 || b === 80 || b === 60 ? 1 : 0.85);
  for (const b of [30, 34, 38, 42, 82, 86, 90, 94]) cr.add(s.b(b), 1, 60, 0.7);
  const im = s.track('impact', 'fx', impact({ tune: 41, decay: 1.6 }), { gain: -2, fx: { reverb: 0.3 } });
  im.add(s.b(28), 1, 60, 0.9).add(s.b(80), 1, 60, 1).add(s.b(99), 1, 60, 1);

  // ---------------- Rhythmusgitarren (doppelt, hart gepannt)
  const gL = s.track('gtrL', 'guitar', pluckString({ bright: 0.82, damp: 0.997, release: 0.06 }), {
    gain: -1.5,
    pan: -0.85,
    fx: { amp: { gain: 24, tone: 4300 }, hp: 90, eq: [{ type: 'peak', f: 1200, q: 0.8, g: 1.5 }, { type: 'peak', f: 3400, q: 1.2, g: -2.5 }] },
  });
  const gR = s.track('gtrR', 'guitar', pluckString({ bright: 0.66, damp: 0.9955, release: 0.05 }), {
    gain: -1.5,
    pan: 0.85,
    fx: { amp: { gain: 18, tone: 3900 }, hp: 100, eq: [{ type: 'peak', f: 800, q: 0.8, g: 1.5 }, { type: 'peak', f: 3000, q: 1.2, g: -2 }] },
  });
  const guitars = (from: number, to: number, roots: string[], pat: string, v = 1): void => {
    riffPart(gL, bpb, from, to, roots, pat, { v });
    riffPart(gR, bpb, from, to, roots, pat, { v: v * 0.96, shift: 0.012, strum: 0.008 });
  };
  const RIFF_PAT = 'm.m.m.m.m.m.p_..';
  const RIFF_PAT2 = 'p_.mm.m.p_.mm.m.';
  const VERSE_PAT = 'p_m.m.m.m.m.m.m.';
  const VERSE_PAT2 = 'p_m.m.mmm.m.p_..';
  const PRE_PAT = 'p___p___p___p_p_';
  const CHORUS_PAT = 'P_p_p_p_p_p_p_p_';
  riffPart(gL, bpb, 0, 4, RIFF, RIFF_PAT, { v: 0.9 });
  riffPart(gR, bpb, 2, 4, RIFF, RIFF_PAT, { v: 0.85, shift: 0.012 });
  guitars(4, 8, ['E2', 'E2', 'C3', 'D3'], RIFF_PAT2);
  guitars(8, 24, VERSE, VERSE_PAT, 0.92);
  /** Ersetzt einen Takt der Rhythmusgitarren durch eine Variante. */
  const variant = (bar: number, root: string, pat: string, v = 0.92): void => {
    gL.clear(s.b(bar), s.b(bar + 1));
    gR.clear(s.b(bar), s.b(bar + 1));
    guitars(bar, bar + 1, [root], pat, v);
  };
  variant(15, 'D3', VERSE_PAT2);
  variant(23, 'D3', VERSE_PAT2);
  guitars(24, 28, PRE, PRE_PAT);
  guitars(28, 44, CHORUS, CHORUS_PAT);
  guitars(44, 48, ['E2', 'E2', 'C3', 'D3'], RIFF_PAT2);
  guitars(48, 56, VERSE, VERSE_PAT, 0.92);
  variant(55, 'D3', VERSE_PAT2);
  guitars(56, 60, PRE, PRE_PAT);
  guitars(60, 76, SOLO, 'P_p_p_p_p_p_p_p_', 0.9);
  guitars(76, 79, ['E2'], 'P_______________', 0.95);
  guitars(79, 80, ['D3'], 'p_p_p_p_p_p_p_p_');
  guitars(80, 96, CHORUS, CHORUS_PAT);
  guitars(96, 98, ['E2', 'E2'], RIFF_PAT2);
  guitars(98, 99, ['E2'], 'P_______________');
  guitars(99, 100, ['E2'], 'P_______________');

  // ---------------- E-Bass (Karplus-Strong)
  const bass = s.track('bass', 'bass', pluckString({ bright: 0.24, damp: 0.9985, release: 0.05 }), {
    gain: -1.5,
    fx: { drive: 1.4, lp: 1250, hp: 30, comp: { threshold: -20, ratio: 4, attack: 0.004, release: 0.1 }, eq: [{ type: 'lowshelf', f: 120, q: 0.7, g: 5 }, { type: 'peak', f: 750, q: 1, g: 1.5 }] },
  });
  bassPart(bass, bpb, 2, 4, RIFF, 'r_r_r_r_r_r_r_..', 0.85);
  bassPart(bass, bpb, 4, 8, ['E2', 'E2', 'C3', 'D3'], 'r_.rr_r_r_.rr_r_');
  bassPart(bass, bpb, 8, 24, VERSE, 'r_r_r_r_r_r_r_r_', 0.82);
  bassPart(bass, bpb, 24, 28, PRE, 'r_r_r_r_r_r_r_r_');
  bassPart(bass, bpb, 28, 44, CHORUS, 'r_r_r_r_r_r_o_r_');
  bassPart(bass, bpb, 44, 48, ['E2', 'E2', 'C3', 'D3'], 'r_.rr_r_r_.rr_r_');
  bassPart(bass, bpb, 48, 56, VERSE, 'r_r_r_r_r_r_r_r_', 0.82);
  bassPart(bass, bpb, 56, 60, PRE, 'r_r_r_r_r_r_r_r_');
  bassPart(bass, bpb, 60, 76, SOLO, 'r_r_r_r_r_r_o_r_');
  bassPart(bass, bpb, 76, 79, ['E2'], 'r_______r___r___', 0.9);
  bassPart(bass, bpb, 79, 80, ['D3'], 'r_r_r_r_r_r_r_r_');
  bassPart(bass, bpb, 80, 96, CHORUS, 'r_r_r_r_r_r_o_r_');
  bassPart(bass, bpb, 96, 98, ['E2', 'E2'], 'r_.rr_r_r_.rr_r_');
  bassPart(bass, bpb, 98, 100, ['E2'], 'r_______________');
  // Sub-Schicht unter dem KS-Bass (kurze tiefe KS-Töne haben wenig Grundton)
  const sub = s.track('bassSub', 'bass', subBass({ harm: 0.25, attack: 0.006, release: 0.04 }), { gain: -5, fx: { lp: 220 }, chart: { weight: 0 } });
  sub.def.notes = bass.def.notes.map(n => ({ ...n, accent: false }));

  // ---------------- Leadgitarre
  const lead = s.track('lead', 'lead', ksLead({ bright: 0.75, sustain: 0.9988, vibrato: 0.3 }), {
    gain: 0.5,
    pan: 0.05,
    fx: { amp: { gain: 11, tone: 4600 }, hp: 160, eq: [{ type: 'peak', f: 1800, q: 1, g: 2 }, { type: 'peak', f: 3300, q: 1.2, g: -3 }], delay: 0.22, reverb: 0.25 },
  });
  const R1 = 'E3:2 G3:2 E3:2 A3:2 E3:2 B3:3 A3:1 G3:2';
  const R2 = 'E3:2 G3:2 E3:2 A3:2 E3:2 D4:2 ^E4:4!';
  const R4 = 'G3:2 A3:2 B3:2 D4:2 E4:4! D4:2 B3:2';
  const RIFF_LINES = [R1, R2, R1, R4];
  const VERSE_A = [
    'r:4 B3:2 D4:2 E4:4 D4:2 E4:2',
    'G4:6 E4:2 D4:4 B3:4',
    'r:4 C4:2 E4:2 G4:4 A4:2 G4:2',
    'F#4:6 E4:2 D4:8',
    'r:4 B3:2 D4:2 E4:4 G4:2 A4:2',
    'B4:6 A4:2 G4:4 E4:4',
    'r:4 E4:2 G4:2 C5:4 B4:2 A4:2',
    'A4:2 ^B4:6 A4:4 F#4:4',
  ];
  const VERSE_B = [
    'r:2 E4:2 E4:2 D4:2 E4:2 G4:2 E4:4',
    'D4:2 B3:2 D4:4 E4:8',
    'r:2 G4:2 G4:2 E4:2 G4:2 C5:2 B4:4',
    'A4:4 F#4:4 D4:8',
    'r:4 B3:2 D4:2 E4:4 G4:2 A4:2',
    'B4:6 D5:2 B4:4 A4:4',
    'G4:4 E4:4 C5:4 B4:2 A4:2',
    'F#4:4 A4:4 ^B4:8',
  ];
  const PRE_L = ['C5:8 B4:4 A4:4', 'E4:4 A4:4 C5:4 E5:4', 'G5:8 E5:4 C5:4', 'A4:2 B4:2 D5:2 E5:2 F#5:8!'];
  const CHORUS_A = [
    'E5:6! D5:2 C5:4 B4:2 C5:2',
    'D5:6 B4:2 G4:8',
    'A4:2 B4:2 D5:4 E5:2 F#5:2 D5:4',
    'E5:12 r:4',
    'E5:6! D5:2 C5:4 E5:2 G5:2',
    'G5:6 F#5:2 D5:4 B4:4',
    'A4:2 B4:2 D5:4 F#5:4 ^G5:4',
    'E5:12! r:4',
  ];
  const CHORUS_B = [
    'E5:6! D5:2 C5:4 B4:2 C5:2',
    'D5:6 B4:2 G4:4 A4:2 B4:2',
    'A4:2 B4:2 D5:4 E5:2 F#5:2 A5:4',
    'G5:8 ^A5:2 G5:2 E5:4',
    'G5:6! E5:2 C5:4 E5:2 G5:2',
    'B5:6 A5:2 G5:4 D5:4',
    'F#5:4 A5:4 D5:4 ^E5:4',
    'E5:12! r:4',
  ];
  const SOLO_L = [
    'E4:2 G4:2 A4:2 ^B4:6 A4:2 G4:2',
    'E4:4 G4:2 E4:2 D4:4 E4:4',
    'r:2 B4:2 D5:2 E5:2 D5:2 B4:2 G4:4',
    'A4:2 ^B4:2 A4:2 F#4:2 D4:8',
    'E5:2 E5:2 D5:2 E5:2 G5:4 E5:4',
    'G5:2 E5:2 D5:2 C5:2 D5:4 E5:4',
    'D5:2 B4:2 G4:2 B4:2 D5:2 G5:2 B5:4',
    'A5:4 ^B5:4 A5:2 F#5:2 D5:4',
    'E5:1 F#5:1 G5:1 A5:1 B5:2 A5:2 G5:1 A5:1 G5:1 F#5:1 E5:2 D5:2',
    'E5:1 G5:1 E5:1 D5:1 C5:2 D5:2 E5:4 G5:4',
    'D5:1 E5:1 D5:1 B4:1 G4:2 B4:2 D5:2 G5:2 B5:4',
    'A5:2 F#5:2 D5:2 A4:2 D5:2 F#5:2 A5:4',
    'B5:8! ^C6:2 B5:2 G5:4',
    'E6:6! D6:2 C6:2 B5:2 G5:4',
    'B5:2 G5:2 D5:2 G5:2 B5:2 D6:2 ^E6:4',
    'D6:4 B5:2 A5:2 F#5:2 E5:2 D5:4',
  ];
  sing(lead, 0, RIFF_LINES, { v: 0.85 });
  sing(lead, 4, RIFF_LINES, { v: 0.9 });
  sing(lead, 8, [...VERSE_A, ...VERSE_B], { v: 0.82 });
  sing(lead, 24, PRE_L, { v: 0.88 });
  sing(lead, 28, [...CHORUS_A, ...CHORUS_B], { v: 0.92 });
  sing(lead, 44, RIFF_LINES, { v: 0.9 });
  sing(lead, 48, VERSE_B, { v: 0.84 });
  sing(lead, 56, PRE_L, { v: 0.9 });
  sing(lead, 60, SOLO_L, { v: 0.95 });
  sing(lead, 80, [...CHORUS_A, ...CHORUS_B], { v: 0.95 });
  sing(lead, 96, [R1, R2], { v: 0.92 });
  sing(lead, 98, ['E4:16!', 'r:16'], { v: 0.9 });

  // Zweite Leadstimme (Terz darunter) im Schlussrefrain – Harmoniegitarre
  const lead2 = s.track('lead2', 'lead', ksLead({ bright: 0.65, sustain: 0.9985, vibrato: 0.25 }), {
    gain: -5,
    pan: -0.35,
    fx: { amp: { gain: 9, tone: 5000 }, hp: 200, delay: 0.15, reverb: 0.3 },
    chart: { weight: 0.3 },
  });
  const HARM = [
    'C5:6 B4:2 A4:4 G4:2 A4:2',
    'B4:6 G4:2 D4:4 F#4:2 G4:2',
    'F#4:2 G4:2 A4:4 C5:2 D5:2 F#5:4',
    'E5:8 ^F#5:2 E5:2 B4:4',
    'E5:6 C5:2 G4:4 C5:2 E5:2',
    'G5:6 F#5:2 D5:4 B4:4',
    'D5:4 F#5:4 A4:4 ^B4:4',
    'B4:12 r:4',
  ];
  sing(lead2, 88, HARM, { v: 0.85 });
  return s;
}

// Paper Hearts – Synth-Pop, 116 BPM, D-Dur (Schluss-Refrain nach E-Dur gerückt).
// Eigenkomposition PHOTONE Studio (CC0). Strophe → Pre-Chorus → Refrain, Post-Chorus-Synthhook (3-3-2),
// Bridge mit Rückung, großer Gated-Reverb-Snare (im Instrument selbst „gegated“).
import { Song, type Track } from '../song';
import { clap, cymbal, hat, impact, kick, pad, pluck, reverseCymbal, riser, sawBass, shaker, supersaw, tom, vox } from '../instruments';
import type { Instrument } from '../instruments';
import { SR, SVF, TAU, softclip } from '../dsp';

// ---------------------------------------------------------------- eigene Instrumente

/** 80er-Snare mit „gegatetem“ Raum: Körper + Schnarren + dichter Rauschraum, der nach `gate` s hart abbricht. */
function gatedSnare(o: { tune?: number; body?: number; gate?: number; room?: number; color?: number } = {}): Instrument {
  const tune = o.tune ?? 190;
  const body = o.body ?? 0.75;
  const gate = o.gate ?? 0.27;
  const roomAmt = o.room ?? 0.6;
  const color = o.color ?? 4200;
  return (out, ev, ctx) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const n = Math.min(out.length - s0, Math.round((gate + 0.04) * SR));
    if (n <= 0) return;
    const rng = ctx.rng;
    const bpL = new SVF(), bpR = new SVF(), rmL = new SVF(), rmR = new SVF();
    bpL.set(color, 0.7);
    bpR.set(color * 1.06, 0.7);
    rmL.set(2600, 0.5);
    rmR.set(2900, 0.5);
    let p1 = 0, p2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const pe = 1 + 0.55 * Math.exp(-t / 0.012);
      p1 += (tune * pe) / SR;
      p2 += (tune * 1.62 * pe) / SR;
      const b = (Math.sin(TAU * p1) * 0.7 + Math.sin(TAU * p2) * 0.3) * Math.exp(-t / 0.075) * body;
      const wl = rng.bi(), wr = rng.bi();
      bpL.process(wl);
      bpR.process(wr);
      rmL.process(rng.bi());
      rmR.process(rng.bi());
      const snap = Math.exp(-t / 0.009) * 1.3 + Math.exp(-t / 0.06) * 0.5;
      const closing = t < gate ? 1 : Math.exp(-(t - gate) / 0.007);
      const room = (t < 0.012 ? t / 0.012 : Math.exp(-(t - 0.012) / 0.5)) * closing * roomAmt;
      const l = bpL.bp * snap + rmL.bp * room;
      const r = bpR.bp * snap + rmR.bp * room;
      out.L[s0 + i] += softclip((b + l) * 1.15) * ev.v * 0.72;
      out.R[s0 + i] += softclip((b + r) * 1.15) * ev.v * 0.72;
    }
  };
}

// ---------------------------------------------------------------- Helfer

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PC: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/** Akkordsymbol transponieren ('D/F#' +2 -> 'E/G#'). */
function trChord(sym: string, semis: number): string {
  const [mainMul, ...rest] = sym.split('*');
  const [main, slash] = mainMul.split('/');
  const shift = (r: string): string => NAMES[(PC[r] + semis + 120) % 12];
  const m = /^([A-G][#b]?)(.*)$/.exec(main)!;
  let s = shift(m[1]) + m[2];
  if (slash) s += '/' + shift(slash);
  return rest.length ? `${s}*${rest.join('*')}` : s;
}

/** Schreibt Takt für Takt; jede Zeile muss genau einen Takt (16 Sechzehntel) füllen. */
function sing(t: Track, bar: number, lines: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  lines.forEach((line, i) => {
    const sum = line.trim().split(/\s+/).reduce((a, tok) => a + parseFloat(tok.split(':')[1]), 0);
    if (Math.abs(sum - 16) > 1e-6) throw new Error(`paper-hearts: Takt ${bar + i} hat ${sum}/16: ${line}`);
    t.melody(bar + i, line, o);
  });
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'paper-hearts',
      title: 'Paper Hearts',
      artist: 'Mira Nova',
      genre: 'Synth-Pop',
      blurb: 'Glitzernde Synth-Akkorde, eine Gated-Snare wie aus den Achtzigern und ein Refrain zum Mitsingen.',
      palette: ['#ff80ab', '#ffd180', '#8c9eff'],
      cover: { motif: 'bloom', seed: 116 },
      unlockLevel: 0,
      previewBar: 28,
      levels: [2, 4, 7, 10],
    },
    { bpm: 116, bars: 80, seed: 116, lufs: -10.5, tail: 2.6 },
  );
  s.section('Intro', 0, 0.35)
    .section('Strophe', 4, 0.5)
    .section('Pre-Chorus', 20, 0.65)
    .section('Refrain', 28, 0.9)
    .section('Post-Chorus', 36, 0.75)
    .section('Strophe II', 40, 0.55)
    .section('Pre-Chorus II', 48, 0.7)
    .section('Refrain II', 52, 0.92)
    .section('Bridge', 60, 0.45)
    .section('Build', 64, 0.65)
    .section('Finale', 68, 1)
    .section('Outro', 76, 0.45);
  s.reverb({ decay: 2.1, damp: 6500, predelayMs: 20 });
  s.delay({ beats: 0.75, feedback: 0.32 });

  // ---------------- Harmonie
  const verse = ['D', 'A/C#', 'Bm7', 'Gmaj7'];
  const pre1 = ['Em7', 'F#m7', 'Gmaj7', 'Asus4'];
  const pre2 = ['Em7', 'F#m7', 'Gmaj7', 'A'];
  const chorus = ['G', 'A', 'Bm7', 'D/F#', 'G', 'A', 'D', 'D'];
  const post = ['G', 'A', 'Bm7', 'A'];
  const bridgeA = ['Bm7', 'Gmaj7', 'D', 'A'];
  const bridgeB = ['Bm7', 'G', 'Asus4', 'B'];
  const up = (p: string[]): string[] => p.map(c => trChord(c, 2));
  const chorusE = up(chorus);
  const outroE = up(['G', 'A', 'Bm7', 'D']);

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 50, start: 200, decay: 0.34, click: 0.45, drive: 1.7 }), { gain: 0 });
  k.hits('x...x...x...x...', 0, 60);
  k.hits('x...x...x...x...', 64, 67);
  k.hits('x.x.x.x.x.x.x.x.', 67, 68);
  k.hits('x...x...x...x...', 68, 79);
  k.add(s.b(79), 1, 60, 1);
  // Strophen zurücknehmen, damit der Refrain abhebt
  for (const [a, b] of [[4, 20], [40, 48]]) k.map(a, b, n => ({ ...n, v: n.v * 0.8 }));
  k.clear(s.b(27) + 3, s.b(28)).clear(s.b(51) + 3, s.b(52)).clear(s.b(67) + 3, s.b(68));

  const sn = s.track('snare', 'snare', gatedSnare({ gate: 0.24, room: 0.55 }), { gain: 0, fx: { reverb: 0.12, eq: [{ type: 'peak', f: 220, q: 1, g: 2 }] } });
  sn.hits('....x.......x...', 2, 20);
  sn.hits('....x.......x...', 20, 27);
  sn.roll(27, 28, { v0: 0.4, v1: 0.95, stages: [8, 16] });
  sn.hits('....X.......x...', 28, 36).hits('....x.......x...', 36, 51);
  sn.roll(51, 52, { v0: 0.4, v1: 0.95, stages: [8, 16] });
  sn.hits('....X.......x...', 52, 60);
  sn.hits('........x.......', 60, 64);
  sn.hits('....x.......x...', 64, 66);
  sn.roll(66, 68, { v0: 0.3, v1: 1, stages: [4, 8, 16, 16] });
  sn.hits('....X.......x...', 68, 79);
  for (const b of [28, 52, 68]) sn.map(b, b + 1, n => ({ ...n, accent: true }));
  for (const [a, b] of [[2, 20], [40, 48]]) sn.map(a, b, n => ({ ...n, v: n.v * 0.78 }));

  const big = s.track('bigsnare', 'snare', gatedSnare({ gate: 0.33, room: 0.95, tune: 175, color: 3600 }), { gain: -3, fx: { reverb: 0.25, hp: 180 } });
  big.hits('....x.......x...', 28, 36).hits('....x.......x...', 52, 60).hits('....x.......x...', 68, 79);

  const cl = s.track('clap', 'clap', clap({ decay: 0.22 }), { gain: -2, fx: { reverb: 0.2, hp: 400 } });
  cl.hits('....x.......x...', 28, 40).hits('....x.......x...', 52, 60).hits('....x.......x...', 68, 79);

  const ch = s.track('hats', 'hat', hat({ decay: 0.045, cutoff: 9000 }), { gain: -1, pan: -0.2 });
  ch.hits('x.x.x.x.x.x.x.x.', 0, 4);
  ch.hits('x-o-x-o-x-o-x-o-', 4, 20, { v: 0.8 });
  ch.hits('x-x-x-x-x-x-x-x-', 20, 28);
  ch.hits('x-o-x-o-x-o-x-o-', 28, 60);
  ch.hits('x-o-x-o-x-o-x-o-', 64, 79);

  const oh = s.track('openhat', 'hat', hat({ decay: 0.22, cutoff: 8000 }), { gain: -2, pan: 0.2 });
  oh.hits('..x...x...x...x.', 28, 40).hits('..x...x...x...x.', 52, 60).hits('..x...x...x...x.', 68, 79);

  const shk = s.track('shaker', 'perc', shaker({ decay: 0.06 }), { gain: -3, pan: 0.35 });
  shk.hits('-o-o-o-o-o-o-o-o', 20, 28).hits('-o-o-o-o-o-o-o-o', 40, 60).hits('-o-o-o-o-o-o-o-o', 64, 76);

  const tm = s.track('toms', 'perc', tom({ decay: 0.4 }), { gain: 1, fx: { reverb: 0.25 } });
  const fill = (bar: number, from: number): void => {
    // Tom-Fill über die letzten Sechzehntel eines Takts (hoch -> tief)
    const pitches = [52, 52, 47, 47, 43, 43, 40, 40];
    for (let i = 0; i < 16 - from; i++) tm.add(s.b(bar) + (from + i) * 0.25, 0.25, pitches[Math.min(7, Math.floor((i / (16 - from)) * 8))], 0.75 + 0.2 * (i / (16 - from)), { pan: 0.4 - 0.8 * (i / (16 - from)) });
  };
  fill(19, 12);
  fill(35, 8);
  fill(39, 12);
  fill(59, 10);
  fill(75, 12);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.4 }), { gain: 0, fx: { reverb: 0.2 } });
  for (const b of [4, 20, 28, 36, 40, 52, 60, 68, 76, 79]) cr.add(s.b(b), 1, 60, b === 28 || b === 68 ? 1 : 0.85);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: -1 });
  rc.add(s.b(26), 8, 60, 0.9).add(s.b(50), 8, 60, 0.9).add(s.b(66), 8, 60, 1);
  const rs = s.track('riser', 'fx', riser({ from: 300, to: 9000 }), { gain: -2, fx: { reverb: 0.3 } });
  rs.add(s.b(64), 16, 60, 0.9);
  const im = s.track('impact', 'fx', impact({ tune: 46 }), { gain: 1, fx: { reverb: 0.3 } });
  im.add(s.b(28), 1, 60, 0.9).add(s.b(68), 1, 60, 1);

  // ---------------- Bass
  const bass = s.track('bass', 'bass', sawBass({ cutoff: 240, env: 1700, decay: 0.11, q: 1.4, sub: 0.6, drive: 1.6 }), { gain: 0, fx: { sidechain: 0.25, scRelease: 0.3 } });
  bass.bass(2, 4, post.slice(2), 'r_..r_.rr_..r_o_', { octave: 2 });
  bass.bass(4, 20, verse, 'r_.rr_.rr_.rr_o_', { octave: 2, v: 0.68 });
  bass.bass(20, 24, pre1, 'r_r_r_r_r_r_r_r_', { octave: 2 });
  bass.bass(24, 28, pre2, 'r_r_r_r_r_r_r_o_', { octave: 2 });
  bass.bass(28, 36, chorus, 'r_r_r_r_r_r_o_r_', { octave: 2 });
  bass.bass(36, 40, post, 'r_.rr_.rr_.ro_o_', { octave: 2 });
  bass.bass(40, 48, verse, 'r_.rr_.rr_.rr_o_', { octave: 2, v: 0.7 });
  bass.bass(48, 52, pre2, 'r_r_r_r_r_r_r_o_', { octave: 2 });
  bass.bass(52, 60, chorus, 'r_r_r_r_r_r_o_r_', { octave: 2 });
  bass.bass(60, 64, bridgeA, 'r_______r_______', { octave: 2, v: 0.75 });
  bass.bass(64, 68, bridgeB, 'r_r_r_r_r_r_r_r_', { octave: 2 });
  bass.bass(68, 76, chorusE, 'r_r_r_r_r_r_o_r_', { octave: 2 });
  bass.bass(76, 79, outroE, 'r_.rr_.rr_.ro_o_', { octave: 2 });
  bass.add(s.b(79), 3.5, 'E2', 0.95);
  bass.clear(s.b(27) + 3, s.b(28)).clear(s.b(51) + 3, s.b(52)).clear(s.b(67) + 3, s.b(68));

  // ---------------- Akkorde
  const keys = s.track('pluckkeys', 'keys', pluck({ cutoff: 1200, env: 4200, decay: 0.16, ampDecay: 0.5, q: 1.2 }), {
    gain: -1,
    pan: -0.15,
    fx: { reverb: 0.2, delay: 0.15, hp: 250, sidechain: 0.2 },
  });
  const syn = 'x..x..x...x..x..';
  keys.chords(4, 20, verse, { rhythm: syn, lo: 62, hi: 81, size: 3, v: 0.58, gap: 0.08 });
  keys.chords(20, 24, pre1, { rhythm: 'x.x.x.x.x.x.x.x.', lo: 62, hi: 81, size: 3, v: 0.7, gap: 0.1 });
  keys.chords(24, 28, pre2, { rhythm: 'x.x.x.x.x.x.x.x.', lo: 62, hi: 81, size: 3, v: 0.78, gap: 0.1 });
  keys.chords(28, 36, chorus, { rhythm: syn, lo: 64, hi: 84, size: 3, v: 0.75, gap: 0.08 });
  keys.chords(40, 48, verse, { rhythm: syn, lo: 62, hi: 81, size: 3, v: 0.6, gap: 0.08 });
  keys.chords(48, 52, pre2, { rhythm: 'x.x.x.x.x.x.x.x.', lo: 62, hi: 81, size: 3, v: 0.78, gap: 0.1 });
  keys.chords(52, 60, chorus, { rhythm: syn, lo: 64, hi: 84, size: 3, v: 0.75, gap: 0.08 });
  keys.chords(64, 68, bridgeB, { rhythm: 'x.x.x.x.x.x.x.x.', lo: 62, hi: 81, size: 3, v: 0.75, gap: 0.1 });
  keys.chords(68, 76, chorusE, { rhythm: syn, lo: 64, hi: 84, size: 3, v: 0.75, gap: 0.08 });
  keys.clear(s.b(27) + 3, s.b(28)).clear(s.b(51) + 3, s.b(52)).clear(s.b(67) + 3, s.b(68));

  const saw = s.track('supersaw', 'chords', supersaw({ voices: 7, detune: 0.2, cutoff: 3200, env: 2500, decay: 0.5, sustain: 0.75, release: 0.35 }), {
    gain: 0,
    fx: { reverb: 0.25, sidechain: 0.35, scRelease: 0.4, hp: 200, width: 1.3 },
  });
  saw.chords(28, 36, chorus, { lo: 57, hi: 79, size: 4, v: 0.8, gap: 0.05 });
  saw.chords(36, 40, post, { rhythm: 'x__x__x_x__x__x_', lo: 57, hi: 79, size: 4, v: 0.75, gap: 0.1 });
  saw.chords(52, 60, chorus, { lo: 57, hi: 79, size: 4, v: 0.8, gap: 0.05 });
  saw.chords(68, 76, chorusE, { lo: 59, hi: 81, size: 4, v: 0.85, gap: 0.05 });
  saw.chords(76, 79, outroE.slice(0, 3), { rhythm: 'x__x__x_x__x__x_', lo: 59, hi: 81, size: 4, v: 0.72, gap: 0.1 });
  saw.chords(79, 80, ['E'], { lo: 59, hi: 81, size: 4, v: 0.8 });

  const pd = s.track('pad', 'pad', pad({ cutoff: 1600, attack: 0.9, release: 1.6 }), { gain: 0, fx: { reverb: 0.4, chorus: { mix: 0.4 }, hp: 150 } });
  pd.chords(0, 4, post, { lo: 55, hi: 76, size: 4, v: 0.5 });
  pd.chords(4, 20, verse, { lo: 55, hi: 76, size: 4, v: 0.55 });
  pd.chords(20, 28, [...pre1, ...pre2], { lo: 55, hi: 76, size: 4, v: 0.6 });
  pd.chords(40, 52, [...verse, ...verse, ...pre2], { lo: 55, hi: 76, size: 4, v: 0.55 });
  pd.chords(60, 68, [...bridgeA, ...bridgeB], { lo: 55, hi: 78, size: 4, v: 0.7 });
  pd.chords(76, 80, outroE, { lo: 56, hi: 78, size: 4, v: 0.55 });

  // ---------------- Synth-Hook (3-3-2) – Intro, Post-Chorus, Outro
  const hook = s.track('hook', 'lead', pluck({ cutoff: 900, env: 5600, decay: 0.15, ampDecay: 0.42, q: 1.8, detune: 0.12 }), {
    gain: 0,
    pan: 0.05,
    fx: { reverb: 0.22, delay: 0.3, hp: 220, sidechain: 0.15, autoLp: [[0, 900], [s.b(3), 5000], [s.b(4), 18000]] },
  });
  const hookLines = [
    'D5:3 B4:3 A4:2 D5:3 B4:3 A4:2',
    'E5:3 C#5:3 A4:2 E5:3 C#5:3 B4:2',
    'F#5:3 D5:3 B4:2 F#5:3 D5:3 C#5:2',
    'E5:3 C#5:3 A4:2 E5:8!',
  ];
  const hookEnd = 'D5:3 A4:3 F#4:2 D5:8!';
  sing(hook, 0, hookLines, { v: 0.8 });
  sing(hook, 36, hookLines, { v: 0.9 });
  sing(hook, 76, [...hookLines.slice(0, 3), hookEnd], { v: 0.88, transpose: 2 });
  hook.map(0, 1, n => (n.b === 0 ? { ...n, accent: true } : n));
  hook.map(36, 37, n => (n.b === s.b(36) ? { ...n, accent: true } : n));

  // ---------------- Gesang (Formant-Stimme)
  const vx = s.track('vox', 'vocal', vox({ vibrato: 0.22, breath: 0.06, attack: 0.012, release: 0.12 }), {
    gain: 1,
    pan: 0,
    fx: { reverb: 0.24, delay: 0.14, hp: 180, eq: [{ type: 'peak', f: 2800, q: 1, g: 2.5 }], comp: { threshold: -18, ratio: 3 } },
  });
  const VA = [
    'r:2 A4:2@a B4:2@e A4:3@a F#4:3@o D4:4@o',
    'r:2 E4:2@e F#4:2@i E4:3@a C#4:3@e E4:4@ao',
    'r:2 D4:2@o F#4:2@e A4:3@a B4:3@a A4:4@ao',
    'F#4:6@e r:2 E4:2@a D4:2@o E4:4@e',
  ];
  const VB = [
    'r:2 A4:2@a B4:2@e A4:3@a F#4:3@o D5:4!@o',
    'r:2 C#5:2@a B4:2@e A4:3@a E4:3@e A4:4@ao',
    'r:2 B4:2@i A4:2@a F#4:3@e D4:3@o F#4:2@e A4:2@a',
    'G4:4@o F#4:4@e E4:8@ao',
  ];
  const VA2 = [VA[0], VA[1], VA[2], 'F#4:6@e r:2 A4:2@a B4:2@e A4:4@a'];
  const VC = [
    'r:2 A4:2@o B4:2@e A4:3@a F#4:3@o D4:4@u',
    'r:2 E4:2@a F#4:2@e E4:3@i C#4:3@e E4:4@ao',
    'r:2 D4:2@o F#4:2@e A4:3@a B4:3@a D5:4@o',
    'C#5:4@a B4:4@e A4:8@ao',
  ];
  const PRE_A = ['G4:4@o A4:4@a B4:6@a r:2', 'A4:4@a B4:4@e C#5:6@e r:2', 'D5:3@o C#5:3@a B4:2@a A4:2@a B4:2@e D5:4@o', 'E5:12@a r:4'];
  const PRE_B = [
    'G4:2@o G4:2@o A4:2@a B4:2@e r:2 B4:2@a A4:2@a B4:2@e',
    'A4:2@a A4:2@a B4:2@e C#5:2@e r:2 C#5:2@a B4:2@a C#5:2@e',
    'D5:2@o D5:2@o E5:2@e F#5:2@i r:2 E5:2@e D5:2@o B4:2@a',
    'C#5:2@a D5:2@o E5:8!@ao r:4',
  ];
  const CH = [
    'r:2 B4:2@e D5:2@o G5:4!@a F#5:2@e E5:4@o',
    'r:2 C#5:2@a E5:2@e A5:4!@a G5:2@e F#5:2@o E5:2@e',
    'F#5:6@a E5:2@e D5:4@o B4:4@a',
    'A4:2@a B4:2@a D5:4@o r:2 D5:2@o E5:2@e F#5:2@e',
    'G5:4!@a F#5:2@e E5:2@o D5:4@o B4:4@a',
    'C#5:2@a D5:2@o E5:4@e A5:6!@a r:2',
    'F#5:4@e E5:4@o D5:8@ao',
    'r:4 F#5:2@a E5:2@e D5:4@a r:4',
  ];
  const BR = [
    'F#5:8@a E5:4@e D5:4@o',
    'B4:12@a r:4',
    'A4:4@a D5:4@o F#5:8@e',
    'E5:12@ao r:4',
    'B4:2@a B4:2@a C#5:2@e D5:2@o r:2 D5:2@o C#5:2@a D5:2@o',
    'E5:2@e E5:2@e F#5:2@i G5:2@o r:2 G5:2@o F#5:2@e G5:2@o',
    'A5:4@a E5:4@e D5:4@o E5:4@e',
    'F#5:4@e D#5:4@e B5:6!@a r:2',
  ];
  sing(vx, 4, [...VA, ...VB, ...VA2, ...VC], { v: 0.8 });
  sing(vx, 20, [...PRE_A, ...PRE_B], { v: 0.85 });
  sing(vx, 28, CH, { v: 0.9 });
  sing(vx, 40, [...VC.slice(0, 2), ...VB.slice(2), ...VA2.slice(0, 2), ...VC.slice(2)], { v: 0.82 });
  sing(vx, 48, PRE_B, { v: 0.86 });
  sing(vx, 52, CH, { v: 0.92 });
  sing(vx, 60, BR, { v: 0.85 });
  sing(vx, 68, CH.slice(0, 7), { v: 0.95, transpose: 2 });
  sing(vx, 75, ['r:4 G#5:2@a F#5:2@e E5:8!@ao'], { v: 0.9 });

  // Chor-„Aahs“ im Refrain (Terzen/Quinten über dem Akkord)
  const bv = s.track('choir', 'vocal', vox({ vibrato: 0.15, breath: 0.1, attack: 0.08, release: 0.35 }), {
    gain: -7,
    fx: { reverb: 0.45, hp: 300, chorus: { mix: 0.5 }, width: 1.4 },
    chart: { weight: 0.25 },
  });
  bv.chords(28, 36, chorus, { lo: 66, hi: 81, size: 3, v: 0.55 });
  bv.chords(52, 60, chorus, { lo: 66, hi: 81, size: 3, v: 0.6 });
  bv.chords(68, 76, chorusE, { lo: 68, hi: 83, size: 3, v: 0.65 });

  // Funkel-Arpeggio im Finale
  const ar = s.track('arp', 'arp', pluck({ cutoff: 1500, env: 4000, decay: 0.06, ampDecay: 0.2 }), { gain: -3, pan: 0.3, fx: { delay: 0.3, reverb: 0.2, hp: 500 } });
  ar.arp(52, 60, chorus, { rate: 2, mode: 'up', octaves: 2, lo: 74, hi: 93, v: 0.6 });
  ar.arp(68, 76, chorusE, { rate: 1, mode: 'updown', octaves: 2, lo: 76, hi: 95, v: 0.55 });
  return s;
}

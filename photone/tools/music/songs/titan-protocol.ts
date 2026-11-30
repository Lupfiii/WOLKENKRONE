// Titan Protocol – Hardstyle (euphorisch), 150 BPM, A-Moll. Eigenkomposition PHOTONE Studio (CC0).
// Auf A gestimmte Hardstyle-Kick mit Offbeat-Reverse-Bass, euphorische Supersaw-Melodie, Klavier-Breakdown,
// verzerrter Screech-Lead im Anti-Climax.
import { OnePole, Osc, SR, SVF, TAU, mtof } from '../dsp';
import { clap, cymbal, hardKick, hat, impact, pad, piano, reverseCymbal, riser, snare, supersaw, type Instrument } from '../instruments';
import { Song, type Track } from '../song';

/**
 * Reverse-Bass: auf den Grundton gestimmter, verzerrter Kick-Körper, rückwärts abgespielt – die Lautstärke
 * steigt über die Notendauer an, die Tonhöhe zieht erst ganz am Ende nach oben, harter Schnitt vor der nächsten Kick.
 */
function reverseBass(o: { drive?: number; cutoff?: number; curve?: number } = {}): Instrument {
  const drive = o.drive ?? 5;
  const cutoff = o.cutoff ?? 2600;
  const curve = o.curve ?? 1.8;
  return (out, ev, ctx) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const len = Math.max(0.02, ev.d * ctx.spb);
    const n = Math.max(0, Math.min(out.length - s0, Math.round(len * SR)));
    const f = mtof(ev.p);
    const lp = new SVF();
    const dc = new OnePole(30);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const x = t / len;
      const rise = 0.1 + 0.9 * Math.pow(x, curve);
      const fade = Math.min(1, (len - t) / 0.006) * Math.min(1, t / 0.008);
      const fr = f * (1 + 1.2 * Math.pow(x, 14));
      ph += fr / SR;
      if (ph >= 1) ph -= 1;
      const body = Math.sin(TAU * ph) + 0.35 * Math.sin(TAU * 2 * ph) + 0.15 * Math.sin(TAU * 3 * ph);
      if ((i & 15) === 0) lp.set(cutoff * (0.35 + 0.65 * x), 0.9);
      lp.process(Math.tanh(drive * body * (0.5 + 0.5 * rise)));
      const v = dc.hp(lp.lp) * rise * fade * ev.v * 0.8;
      out.L[s0 + i] += v;
      out.R[s0 + i] += v;
    }
  };
}

/**
 * Screech: zwei verstimmte Sägezähne + Sub-Puls durch ein resonantes Bandpass, dessen Mitte pro Note
 * „jault“ (LFO-Rate ev.mod in Zyklen/Beat), danach harte Sättigung. Glide vom vorherigen Ton.
 */
function screech(o: { drive?: number; q?: number; lo?: number; span?: number } = {}): Instrument {
  const drive = o.drive ?? 4;
  const q = o.q ?? 4;
  const lo = o.lo ?? 650;
  const span = o.span ?? 6;
  return (out, ev, ctx, prev) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const gate = ev.d * ctx.spb;
    const rel = 0.05;
    const n = Math.max(0, Math.min(out.length - s0, Math.round((gate + rel) * SR)));
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const a = new Osc(ctx.rng.next());
    const b = new Osc(ctx.rng.next());
    const c = new Osc(0);
    const bpL = new SVF();
    const bpR = new SVF();
    const rate = (ev.mod ?? 3) / ctx.spb;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fr = (f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / 0.05)) * (1 + 0.008 * Math.sin(TAU * 6.5 * t));
      const src = a.saw(fr) + b.saw(fr * 1.012) + 0.6 * c.square(fr * 0.5, 0.35);
      if ((i & 7) === 0) {
        const lfo = 0.5 - 0.5 * Math.cos(TAU * rate * t);
        const fc = lo * Math.pow(span, lfo);
        bpL.set(fc, q);
        bpR.set(fc * 1.07, q);
      }
      bpL.process(src);
      bpR.process(src);
      const env = t < gate ? Math.min(1, t / 0.004) : Math.max(0, 1 - (t - gate) / rel);
      const g = env * ev.v * 0.3;
      out.L[s0 + i] += Math.tanh((bpL.bp * 2 + src * 0.15) * drive) * g;
      out.R[s0 + i] += Math.tanh((bpR.bp * 2 + src * 0.15) * drive) * g;
    }
  };
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'titan-protocol',
      title: 'Titan Protocol',
      artist: 'Hyperion Rage',
      genre: 'Hardstyle',
      blurb: 'Gestimmte Kicks wie Schmiedehämmer, ein Reverse-Bass im Offbeat und eine Melodie für zehntausend erhobene Hände.',
      palette: ['#ff1744', '#ffea00', '#212121'],
      cover: { motif: 'shards', seed: 150 },
      unlockLevel: 8,
      previewBar: 40,
      levels: [4, 7, 10, 13],
    },
    { bpm: 150, bars: 96, seed: 150, lufs: -10 },
  );
  s.section('Intro', 0, 0.4)
    .section('Kick', 8, 0.6)
    .section('Breakdown', 16, 0.3)
    .section('Hymne', 24, 0.45)
    .section('Aufbau', 32, 0.75)
    .section('Climax', 40, 1)
    .section('Zwischenspiel', 56, 0.4)
    .section('Anti-Climax', 64, 1)
    .section('Finale', 80, 1)
    .section('Outro', 92, 0.35);
  s.reverb({ decay: 3, damp: 6500, predelayMs: 25, size: 1.2, width: 1.1 });
  s.delay({ beats: 0.75, feedback: 0.38, lp: 5500, hp: 400 });

  const prog = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E'];
  const roots = ['A1', 'F1', 'C2', 'G1', 'A1', 'F1', 'G1', 'E1'];
  const antiRoots = ['A1', 'A1', 'F1', 'G1'];

  // ---------------- Melodiematerial (je Zeile ein Takt, Dauern in 16teln)
  const hookA = [
    'E5:2! E5:2 A5:2 B5:2 C6:4 B5:2 A5:2',
    'C6:2 C6:2 A5:2 F5:2 A5:6 r:2',
    'E5:2 E5:2 G5:2 C6:2 E6:4 D6:2 C6:2',
    'B5:2 B5:2 G5:2 D5:2 G5:6 r:2',
    'E5:2! E5:2 A5:2 B5:2 C6:4 B5:2 A5:2',
    'A5:2 C6:2 D6:2 E6:2 F6:4! E6:2 D6:2',
    'D6:2 D6:2 B5:2 G5:2 D6:4 C6:2 B5:2',
    'G#5:2 A5:2 B5:4! E5:8',
  ];
  const hookB = [
    ...hookA.slice(0, 7),
    'E5:2 G#5:2 B5:2 D6:2 E6:8!',
  ];
  const coda = [
    'E5:2! E5:2 A5:2 B5:2 C6:4 B5:2 A5:2',
    'C6:2 C6:2 A5:2 F5:2 A5:6 r:2',
    'G5:2 A5:2 B5:2 D6:2 C6:4 B5:4',
    'B5:4 G#5:4 A5:8!',
  ];
  const pianoTheme = [
    'E5:2 A5:2 C6:12',
    'C6:2 A5:2 F5:4 A5:8',
    'E5:2 G5:2 E6:12',
    'D6:4 B5:4 G5:8',
    'E5:2 A5:2 C6:12',
    'D6:2 E6:2 F6:12',
    'D6:4 B5:4 G5:4 D6:4',
    'B5:8 G#5:8',
  ];
  // Screech-Riffs (A-Moll mit phrygischer Färbung), Glides und Akzente
  const scr = {
    s1: 'A3:2! r:1 A3:1 ^C4:2 r:2 A3:1 A3:1 ^E4:2 ^D4:2 C4:2',
    s2: 'A3:2! r:1 A3:1 ^Bb3:2 r:2 A3:1 A3:1 ^G4:3 ^F4:1 E4:2',
    s3: 'A3:1! A3:1 A4:2 ^G4:2 r:2 E4:2 ^F4:2 r:2 E4:1 ^D4:1',
    s4: 'C4:2! ^B3:2 ^A3:4 r:4 E4:1 E4:1 ^A4:2',
    t1: 'A3:4! r:4 ^C4:4 r:4',
    t2: 'A3:4 r:4 ^E4:2 ^D4:2 r:4',
  } as const;
  const phrase = (t: Track, bar: number, lines: readonly string[], o: { v?: number; transpose?: number } = {}): void => {
    lines.forEach((l, i) => t.melody(bar + i, l, o));
  };

  // ---------------- Kick (A1) + Reverse-Bass
  const k = s.track('kick', 'kick', hardKick({ tune: 55, drive: 8, decay: 0.24 }), { gain: 0 });
  const kickRoll = (bar: number): void => {
    k.hits('x...x...x...x...', bar, bar + 2).hits('x.x.x.x.x.x.x.x.', bar + 2, bar + 3, { v: 0.9 }).hits('xxxxxxxxxxxxxxxx', bar + 3, bar + 4, { v: 0.85, skipLastBeat: true });
  };
  k.hits('x...x...x...x...', 0, 16);
  kickRoll(36);
  k.hits('x...x...x...x...', 40, 56);
  kickRoll(60);
  k.hits('x...x...x...x...', 64, 80).hits('x...x...x...x...', 80, 92).hits('x...x...x...x...', 92, 95);
  k.clear(s.b(15) + 3, s.b(16)).clear(s.b(79) + 3, s.b(80));
  // Klick-Layer auf jeder Kick (Punch im Hochtonbereich, markiert den Beat gegenüber den Offbeats)
  const kt = s.track('kicktop', 'perc', hat({ decay: 0.02, cutoff: 4500, noise: 1 }), { gain: 0, chart: { weight: 0 } });
  for (const n of k.def.notes) kt.add(n.b, 0.1, 60, n.v);

  const rb = s.track('revbass', 'bass', reverseBass({ drive: 5, cutoff: 2600 }), { gain: -1, fx: { eq: [{ type: 'peak', f: 180, q: 1, g: 2 }] } });
  const revBars = (from: number, to: number, rs: string[], v = 0.9): void => {
    for (let bar = from; bar < to; bar++) {
      const r = rs[(bar - from) % rs.length];
      // endet ~35 ms vor der nächsten Kick (harter Schnitt, Kick schlägt frei durch)
      for (let beat = 0; beat < 4; beat++) rb.add(s.b(bar) + beat + 0.5, 0.41, r, v);
    }
  };
  revBars(8, 16, roots, 0.85);
  revBars(40, 56, roots);
  revBars(64, 80, antiRoots, 0.95);
  revBars(80, 92, roots);
  revBars(92, 94, ['A1'], 0.8);
  rb.clear(s.b(15) + 3, s.b(16)).clear(s.b(79) + 3, s.b(80));

  // ---------------- Drums
  const cl = s.track('clap', 'clap', clap({ decay: 0.22, freq: 1500 }), { gain: -3, fx: { reverb: 0.25, hp: 350 } });
  cl.hits('....x.......x...', 8, 16).hits('....x.......x...', 40, 56).hits('....x.......x...', 64, 92);
  cl.hits('....x.......x.xx', 47, 48).hits('....x.......x.xx', 71, 72);
  const sn = s.track('snare', 'snare', snare({ tone: 0.35, noise: 1, decay: 0.14, tune: 220 }), { gain: -1, fx: { reverb: 0.35, hp: 220, volAuto: [[s.b(36), -12], [s.b(39.5), 0], [s.b(61), 0], [s.b(62), -10], [s.b(63.5), 0]] } });
  // Stufen je 1 Takt (Stufengrenzen auf dem Raster)
  sn.roll(36, 40, { v0: 0.4, v1: 1, stages: [4, 8, 16, 16] });
  sn.roll(62, 64, { v0: 0.45, v1: 1, stages: [8, 16] });
  sn.clear(s.b(40) - 1, s.b(40)).clear(s.b(64) - 1, s.b(64));

  const oh = s.track('openhat', 'hat', hat({ decay: 0.2, cutoff: 9000 }), { gain: -0.5, pan: 0.12 });
  oh.hits('..x...x...x...x.', 4, 16).hits('..x...x...x...x.', 40, 56).hits('..x...x...x...x.', 64, 94);
  const ch = s.track('hats', 'hat', hat({ decay: 0.035, cutoff: 11000 }), { gain: -3.5, pan: -0.2 });
  ch.hits('x-x-x-x-x-x-x-x-', 8, 16).hits('x.x.x.x.x.x.x.x.', 24, 32, { v: 0.55 }).hits('x-x-x-x-x-x-x-x-', 32, 40, { v: 0.75 }).hits('xxx-xxx-xxx-xxx-', 40, 56).hits('x.x.x.x.x.x.x.x.', 56, 60, { v: 0.6 }).hits('x-x-x-x-x-x-x-x-', 60, 64, { v: 0.8 }).hits('x-x-x-x-x-x-x-x-', 64, 80).hits('xxx-xxx-xxx-xxx-', 80, 92);
  // in den Open-Hat-Abschnitten lassen die geschlossenen Hats die Offbeat-8tel frei
  const noOff = (n: { b: number }): boolean => Math.round((n.b % 1) * 4) === 2;
  ch.map(40, 56, n => (noOff(n) ? null : n)).map(64, 96, n => (noOff(n) ? null : n));
  const ride = s.track('ride', 'hat', cymbal({ ride: true, decay: 0.5, cutoff: 7500 }), { gain: -3, pan: 0.3 });
  ride.hits('x.x.x.x.x.x.x.x.', 48, 56, { v: 0.75 }).hits('x.x.x.x.x.x.x.x.', 84, 92, { v: 0.75 });

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.8 }), { gain: 0.5, fx: { reverb: 0.35 } });
  for (const b of [8, 40, 48, 56, 64, 72, 80, 88]) cr.add(s.b(b), 1, 60, b === 40 || b === 80 ? 1 : 0.8);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: 0 });
  rc.add(s.b(38), 8, 60, 0.9).add(s.b(62), 8, 60, 0.9).add(s.b(78), 8, 60, 0.85);
  const rs = s.track('riser', 'fx', riser({ from: 250, to: 10000, tone: 0.45 }), { gain: -2, fx: { reverb: 0.35, width: 1.4 } });
  rs.add(s.b(32), 32, 57, 0.95).add(s.b(60), 16, 57, 0.95);
  const im = s.track('impact', 'fx', impact({ tune: 40, decay: 3 }), { gain: 2, fx: { reverb: 0.5 } });
  im.add(s.b(16), 1, 60, 0.8).add(s.b(40), 1, 60, 1).add(s.b(64), 1, 60, 1).add(s.b(80), 1, 60, 1);

  // ---------------- Flächen, Klavier
  const pd = s.track('pad', 'pad', pad({ cutoff: 2600, attack: 1.2, release: 2.5, detune: 0.16, voices: 6 }), { gain: 0.5, fx: { reverb: 0.5, chorus: { mix: 0.4 }, hp: 160, width: 1.4, sidechain: 0.4 } });
  pd.chords(0, 16, prog, { lo: 55, hi: 77, size: 4, v: 0.45 });
  pd.chords(16, 40, prog, { lo: 55, hi: 79, size: 4, v: 0.62 });
  pd.chords(56, 64, prog, { lo: 55, hi: 79, size: 4, v: 0.55 });
  pd.chords(92, 96, ['Am*4'], { lo: 55, hi: 79, size: 4, v: 0.5 });

  const pnoMel = s.track('piano', 'keys', piano({ bright: 1.25, decay: 3.2 }), { gain: 2.5, chart: { weight: 1 }, fx: { reverb: 0.4, delay: 0.15, hp: 160 } });
  phrase(pnoMel, 16, pianoTheme, { v: 0.82 });
  pnoMel.melody(92, 'E5:2 A5:2 C6:12 [A4,C5,E5,A5]:16', { v: 0.75 });
  const pno = s.track('pianochords', 'keys', piano({ bright: 0.9, decay: 3.5 }), { gain: -0.5, chart: { weight: 0.3 }, fx: { reverb: 0.4, hp: 110 } });
  pno.chords(16, 24, prog, { rhythm: 'x_______x_______', lo: 48, hi: 69, size: 4, v: 0.62 });
  pno.chords(24, 32, prog, { rhythm: 'x_x_x_x_x_x_x_x_', lo: 48, hi: 69, size: 4, v: 0.55 });
  pno.chords(56, 64, prog, { rhythm: 'x_______x_______', lo: 48, hi: 69, size: 4, v: 0.55 });

  // ---------------- Euphorische Supersaw-Melodie
  const ld = s.track('lead', 'lead', supersaw({ voices: 9, detune: 0.34, cutoff: 6000, env: 4500, decay: 0.25, sustain: 0.85, release: 0.25, spread: 0.95 }), {
    gain: 0.5,
    fx: {
      hp: 220, reverb: 0.3, delay: 0.16, sidechain: 0.3, eq: [{ type: 'highshelf', f: 6000, g: 2 }],
      autoLp: [[s.b(24), 900], [s.b(32), 2500], [s.b(39), 9000], [s.b(40), 16000]],
    },
  });
  phrase(ld, 8, hookA.slice(0, 4), { v: 0.6 });
  phrase(ld, 12, hookA.slice(4, 8), { v: 0.6 });
  phrase(ld, 24, hookA, { v: 0.7 });
  phrase(ld, 32, hookA.slice(0, 7), { v: 0.8 });
  ld.melody(39, 'B5:1 B5:1 B5:1 B5:1 D6:1 D6:1 D6:1 D6:1 E6:4! r:4');
  phrase(ld, 40, hookA);
  phrase(ld, 48, hookB);
  phrase(ld, 80, hookB);
  phrase(ld, 88, coda);
  ld.map(8, 16, n => ({ ...n, v: n.v * 0.8 }));
  const ldLp = s.track('leadfilter', 'lead', supersaw({ voices: 5, detune: 0.2, cutoff: 1200, env: 1500, decay: 0.15, sustain: 0.6, release: 0.15 }), { gain: -9, chart: { weight: 0 }, fx: { hp: 200 } });
  phrase(ldLp, 8, hookA, { v: 0.6, transpose: -12 });
  const hi = s.track('leadhi', 'lead', supersaw({ voices: 7, detune: 0.28, cutoff: 7500, env: 3000, decay: 0.2, sustain: 0.7, release: 0.25, octave: 1 }), {
    gain: -8,
    chart: { weight: 0 },
    fx: { hp: 800, reverb: 0.4, sidechain: 0.3, width: 1.4 },
  });
  phrase(hi, 48, hookB, { v: 0.7 });
  phrase(hi, 80, hookB, { v: 0.75 });
  phrase(hi, 88, coda, { v: 0.75 });

  const chd = s.track('chords', 'chords', supersaw({ voices: 7, detune: 0.22, cutoff: 3000, env: 1200, decay: 0.5, sustain: 0.85, attack: 0.01, release: 0.25 }), {
    gain: 0,
    fx: { hp: 220, sidechain: 0.85, scRelease: 0.4, reverb: 0.25, width: 1.3 },
  });
  chd.chords(40, 56, prog, { lo: 57, hi: 77, size: 4, v: 0.8 });
  chd.chords(80, 92, prog, { lo: 57, hi: 77, size: 4, v: 0.8 });

  // ---------------- Screech (Zwischenspiel + Anti-Climax)
  const sc = s.track('screech', 'lead', screech({ drive: 4, q: 4.5 }), {
    gain: 0,
    pan: 0.02,
    fx: { hp: 180, lp: 9000, reverb: 0.15, delay: 0.12, eq: [{ type: 'peak', f: 400, q: 1, g: -3 }], autoLp: [[s.b(56), 3200], [s.b(63), 8000], [s.b(64), 16000]] },
  });
  phrase(sc, 56, [scr.t1, scr.t2, scr.t1, scr.t2, scr.s1, scr.s2, scr.s1, scr.s4], { v: 0.8 });
  phrase(sc, 64, [scr.s1, scr.s2, scr.s1, scr.s4, scr.s1, scr.s2, scr.s3, scr.s4]);
  phrase(sc, 72, [scr.s3, scr.s2, scr.s1, scr.s4, scr.s3, scr.s2, scr.s3, scr.s4]);
  // Jaul-Rate je Note variieren (schneller auf kurzen Noten)
  sc.map(56, 80, n => ({ ...n, mod: n.d < 0.4 ? 4 : n.d < 0.9 ? 2 : 1.5 }));
  return s;
}

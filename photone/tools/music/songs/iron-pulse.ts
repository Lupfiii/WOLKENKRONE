// Iron Pulse – Techno, 130 BPM, F-Moll. Eigenkomposition PHOTONE Studio (CC0).
// Treibende Kick mit tiefem Rumble-Layer, 303-Acid-Linie mit Glides/Akzenten und langsamer Filterfahrt,
// hypnotische Akkord-Stabs mit Dub-Delay, Claps, Ride/Hat-Grooves und Perkussion.
import { OnePole, SR, SVF, TAU, mtof } from '../dsp';
import { acidBass, clap, cymbal, hat, impact, kick, pad, reverseCymbal, rim, riser, shaker, stab, tom, type Instrument } from '../instruments';
import { Song } from '../song';

/** Lineare Interpolation über [Beat, Wert]-Stützpunkte. */
function curve(pts: Array<[number, number]>, b: number): number {
  if (b <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (b <= pts[i][0]) {
      const [b0, v0] = pts[i - 1];
      const [b1, v1] = pts[i];
      return v0 + ((v1 - v0) * (b - b0)) / Math.max(1e-9, b1 - b0);
    }
  }
  return pts[pts.length - 1][1];
}

/**
 * Kick-Rumble: tief gefiltertes, verzerrtes „Hall-Grollen“ auf dem Grundton – ersetzt den klassischen
 * Kick-durch-Hall-Bus. Weicher Einsatz, langes Ausklingen; der Sidechain der Kick formt das Pumpen.
 */
function rumble(o: { cutoff?: number; drive?: number; decay?: number } = {}): Instrument {
  const cutoff = o.cutoff ?? 150;
  const drive = o.drive ?? 2.6;
  const decay = o.decay ?? 0.34;
  return (out, ev, ctx) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const len = ev.d * ctx.spb;
    const n = Math.max(0, Math.min(out.length - s0, Math.round((len + 0.08) * SR)));
    const f = mtof(ev.p);
    const nz = new OnePole(60);
    const lp1 = new SVF();
    const lp2 = new SVF();
    lp1.set(cutoff, 1.2);
    lp2.set(cutoff * 1.5, 0.7);
    const rng = ctx.rng;
    let ph = rng.next();
    let ph2 = rng.next();
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const w = nz.lp(rng.bi()) * 8;
      ph += (f * (1 + 0.02 * w)) / SR;
      ph2 += (f * 2.01) / SR;
      if (ph >= 1) ph -= 1;
      if (ph2 >= 1) ph2 -= 1;
      const src = Math.sin(TAU * ph) + 0.4 * Math.sin(TAU * ph2) + w * 0.7;
      lp1.process(Math.tanh(src * drive));
      lp2.process(lp1.lp);
      const att = Math.min(1, t / 0.025);
      const rel = t > len ? Math.max(0, 1 - (t - len) / 0.08) : 1;
      const v = lp2.lp * att * Math.exp(-t / decay) * rel * ev.v;
      out.L[s0 + i] += v;
      out.R[s0 + i] += v;
    }
  };
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'iron-pulse',
      title: 'Iron Pulse',
      artist: 'KRONWERK',
      genre: 'Techno',
      blurb: 'Grollende Kick, eine kreischende Acid-Linie und Stabs im Dub-Echo – Fabrikhalle um vier Uhr morgens.',
      palette: ['#ff3b3b', '#1c1c28', '#ffb347'],
      cover: { motif: 'grid', seed: 130 },
      unlockLevel: 2,
      previewBar: 24,
      levels: [3, 5, 8, 11],
    },
    { bpm: 130, bars: 80, seed: 130, lufs: -10 },
  );
  s.section('Intro', 0, 0.3)
    .section('Groove', 8, 0.5)
    .section('Build', 16, 0.65)
    .section('Drop', 24, 1)
    .section('Break', 40, 0.35)
    .section('Build II', 48, 0.7)
    .section('Drop II', 56, 1)
    .section('Outro', 72, 0.35);
  s.reverb({ decay: 2.8, damp: 5200, predelayMs: 25, size: 1.1 });
  s.delay({ beats: 0.75, feedback: 0.48, lp: 3800, hp: 300 });

  const prog = ['Fm9*2', 'Dbmaj9', 'Eb6'];
  const progBreak = ['Fm9*2', 'Dbmaj9', 'Ebsus2'];

  // ---------------- Kick + Rumble (F1)
  const k = s.track('kick', 'kick', kick({ tune: 44, start: 190, decay: 0.5, click: 0.5, drive: 2.4, hold: 0.04 }), { gain: 0.5 });
  k.hits('x...x...x...x...', 0, 40).hits('x...x...x...x...', 48, 80);
  k.clear(s.b(23) + 2, s.b(24)); // Luft vor dem Drop
  k.clear(s.b(55), s.b(56));
  k.hits('x...x...x.x.....', 55, 56); // Auftakt-Fill, letzter Schlag frei

  const rb = s.track('rumble', 'bass', rumble({ cutoff: 150, drive: 2.8, decay: 0.36 }), { gain: -4, fx: { sidechain: 0.95, scRelease: 0.42 } });
  // Rumble folgt im Drop den Akkord-Grundtönen (F, F, Db, Eb)
  const rumbleRoots = ['F1', 'F1', 'Db1', 'Eb1'];
  const rumbleBars = (from: number, to: number, follow: boolean): void => {
    for (let bar = from; bar < to; bar++) {
      const root = follow ? rumbleRoots[(bar - from) % 4] : 'F1';
      for (let beat = 0; beat < 4; beat++) rb.add(s.b(bar) + beat, 1, root, 0.9);
    }
  };
  rumbleBars(0, 16, false);
  rumbleBars(16, 24, true);
  rumbleBars(24, 40, true);
  rumbleBars(48, 56, true);
  rumbleBars(56, 72, true);
  rumbleBars(72, 80, false);
  rb.clear(s.b(23) + 2, s.b(24));
  rb.clear(s.b(55) + 3, s.b(56));

  // ---------------- Drums
  const cl = s.track('clap', 'clap', clap({ decay: 0.24, freq: 1350 }), { gain: 0, fx: { reverb: 0.28, hp: 280 } });
  cl.hits('....x.......x...', 8, 22).hits('....x.......x...', 24, 40).hits('....x.......x...', 48, 52).hits('....x.......x...', 56, 76);
  cl.hits('....x.......x..x', 31, 32).hits('....x.......x..x', 63, 64).hits('....x.......x..x', 71, 72);
  cl.roll(22, 24, { v0: 0.3, v1: 0.95, stages: [8, 16] });
  cl.roll(52, 56, { v0: 0.25, v1: 1, stages: [4, 8, 16, 32] });

  const ch = s.track('hats', 'hat', hat({ decay: 0.04, cutoff: 9800 }), { gain: -1.5, pan: -0.15 });
  ch.hits('x-o-x-o-x-o-x-oo', 2, 4, { v: 0.7 }).hits('x-o-x-o-x-o-x-oo', 4, 40).hits('--o---o---o---o-', 40, 48, { v: 0.8 }).hits('x-o-x-o-x-o-x-oo', 48, 80);

  const oh = s.track('openhat', 'hat', hat({ decay: 0.18, cutoff: 8800 }), { gain: -1, pan: 0.18, fx: { sidechain: 0.3 } });
  oh.hits('..x...x...x...x.', 16, 40).hits('..x...x...x...x.', 48, 72);

  // Ride als Hat-Rolle: Becken-Rollen gelten im Chart sonst als Akzent (Swipe) auf jedem Schlag.
  const ride = s.track('ride', 'hat', cymbal({ ride: true, decay: 0.7, cutoff: 6500 }), { gain: -2, pan: 0.25 });
  ride.hits('x.x.x.x.x.x.x.x.', 32, 40, { v: 0.8 }).hits('x.x.x.x.x.x.x.x.', 56, 72, { v: 0.8 });

  const rm = s.track('rim', 'perc', rim({ freq: 1550, decay: 0.035 }), { gain: -2, fx: { delay: 0.3, reverb: 0.15 } });
  rm.hits('...x..x.......x.', 0, 8, { v: 0.8 }).hits('...x..x....x..x.', 8, 40).hits('...x..x....x..x.', 48, 76);

  const tm = s.track('toms', 'perc', tom({ decay: 0.22 }), { gain: -3, pan: 0.3, fx: { delay: 0.35, reverb: 0.2, hp: 120 } });
  tm.hits('.......x.....x..', 12, 24, { p: 'C3', v: 0.8 }).hits('.......x.....x..', 24, 40, { p: 'C3' }).hits('..........x.....', 24, 40, { p: 'F3', v: 0.7 });
  tm.hits('.......x.....x..', 56, 72, { p: 'C3' }).hits('..........x.....', 56, 72, { p: 'Ab3', v: 0.7 });

  const sh = s.track('shaker', 'perc', shaker({ decay: 0.05, freq: 7000 }), { gain: -4, pan: -0.35 });
  sh.hits('-o-o-o-o-o-o-o-o', 16, 40).hits('-o-o-o-o-o-o-o-o', 40, 48, { v: 0.7 }).hits('-o-o-o-o-o-o-o-o', 56, 72);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.4 }), { gain: 0, fx: { reverb: 0.25 } });
  for (const b of [8, 24, 32, 48, 56, 64]) cr.add(s.b(b), 1, 60, 0.85);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: -1 });
  rc.add(s.b(22), 8, 60, 0.85).add(s.b(54), 8, 60, 0.9);
  const rs = s.track('riser', 'fx', riser({ from: 200, to: 7000, tone: 0.2 }), { gain: -1, fx: { reverb: 0.3 } });
  rs.add(s.b(20), 16, 53, 0.9).add(s.b(50), 24, 53, 0.95);
  const im = s.track('impact', 'fx', impact({ tune: 44, decay: 2.6 }), { gain: 2, fx: { reverb: 0.4 } });
  im.add(s.b(24), 1, 60, 1).add(s.b(56), 1, 60, 1).add(s.b(40), 1, 60, 0.7);

  // ---------------- Acid-Linie (Lead): eigener Filterverlauf über den ganzen Song
  const acidK: Array<[number, number]> = [
    [s.b(8), 0.15], [s.b(16), 0.4], [s.b(23), 0.85], [s.b(24), 0.9], [s.b(32), 1], [s.b(40), 0.35],
    [s.b(48), 0.3], [s.b(55), 0.95], [s.b(56), 1], [s.b(72), 1], [s.b(76), 0.2],
  ];
  const acidInst: Instrument = (out, ev, ctx, prev) => {
    const k01 = curve(acidK, ev.b);
    acidBass({ cutoff: 140 + 380 * k01, env: 700 + 2900 * k01, q: 5.5 + 3 * k01, decay: 0.1 + 0.12 * k01, drive: 2.6 })(out, ev, ctx, prev);
  };
  const acid = s.track('acid', 'lead', acidInst, { gain: 0, pan: 0.05, fx: { hp: 110, delay: 0.16, reverb: 0.12, sidechain: 0.25, eq: [{ type: 'peak', f: 1800, q: 1, g: 2 }] } });
  const R = {
    groove: 'F3:2! r:2 Ab3:1 ^C4:1 F3:1 r:1 Eb4:2! r:2 C4:1 Bb3:1 ^Ab3:2',
    a1: 'F3:2! F4:1 r:1 Ab3:1 ^C4:1 F3:1 r:1 Eb4:2! ^F4:1 r:1 C4:1 Bb3:1 ^Ab3:2',
    a2: 'F3:2! F4:1 r:1 Ab3:1 ^C4:1 F3:1 r:1 Db4:2! ^C4:1 r:1 Bb3:1 Ab3:1 ^G3:2',
    b1: 'F3:1! F3:1 F4:1 r:1 Eb4:1 ^F4:1 r:1 C4:1 Ab4:2! ^G4:1 F4:1 r:1 C4:1 ^Eb4:2',
    b2: 'F3:2! ^F4:8 C4:2 Eb4:2 ^F4:2!',
    c1: 'C4:1! r:1 F4:1 ^Ab4:1 r:1 C4:1 F4:1 r:1 Bb4:2! ^Ab4:1 F4:1 r:1 Eb4:1 ^F4:2',
    c2: 'C4:1! r:1 F4:1 ^Ab4:1 r:1 C4:1 F4:1 r:1 Db5:2! ^C5:2 r:2 Ab4:1 ^G4:1',
    tense: 'F3:1! F3:1 F4:1 F3:1 F3:1! F3:1 F4:1 F3:1 F3:1! F3:1 F4:1 Ab3:1 F3:1! F4:1 ^Ab4:1 ^C5:1',
  } as const;
  const play = (from: number, seq: Array<keyof typeof R>, v = 0.85): void => {
    seq.forEach((key, i) => acid.melody(from + i, R[key], { v }));
  };
  play(8, ['groove', 'groove', 'groove', 'a2', 'groove', 'groove', 'groove', 'a2']);
  play(16, ['a1', 'a2', 'a1', 'a2', 'a1', 'a2', 'b1', 'tense']);
  play(24, ['a1', 'a2', 'a1', 'b2', 'a1', 'a2', 'a1', 'b2']);
  play(32, ['b1', 'a2', 'b1', 'b2', 'b1', 'a2', 'c1', 'b2']);
  // Break: lange, gleitende Töne über je 4 Takte (Holds)
  for (const bar of [40, 44]) acid.melody(bar, 'F3:4 ^Ab3:4 ^C4:16 Eb4:4 ^Db4:4 C4:4 ^Bb3:4 ^Ab3:16 Bb3:4 ^C4:4', { v: 0.8 });
  play(48, ['groove', 'a2', 'groove', 'a2', 'a1', 'a2', 'b1', 'tense']);
  play(56, ['a1', 'a2', 'c1', 'c2', 'a1', 'a2', 'c1', 'b2']);
  play(64, ['b1', 'c2', 'c1', 'c2', 'b1', 'c2', 'c1', 'b2']);
  play(72, ['a1', 'a2', 'groove', 'a2']);
  // 303-Akzent (Lautstärke) bleibt überall hörbar, als Chart-Akzent (Swipe) zählen nur Phrasenanfänge
  // und die Höhepunkte am Ende jeder 8-Takt-Phrase.
  acid.map(0, 80, n => {
    if (!n.accent) return n;
    const bar = Math.floor(n.b / 4);
    const inBar = n.b - bar * 4;
    if ((inBar < 0.01 && bar % 4 === 0) || (bar % 8 === 7 && inBar >= 2)) return n;
    const { accent: _drop, ...rest } = n;
    return rest;
  });

  // ---------------- Hypnotische Akkord-Stabs mit Dub-Delay
  const stb = s.track('stabs', 'chords', stab({ cutoff: 900, env: 3800, decay: 0.11 }), {
    gain: -1,
    pan: -0.05,
    fx: {
      hp: 220, delay: 0.5, reverb: 0.3, sidechain: 0.35,
      autoLp: [[s.b(4), 700], [s.b(16), 1500], [s.b(24), 9000], [s.b(40), 9000], [s.b(41), 2500], [s.b(48), 2200], [s.b(56), 12000], [s.b(72), 12000], [s.b(76), 1200]],
    },
  });
  const stabRhythm = '..x..x....x..x..';
  stb.chords(4, 16, ['Fm9'], { rhythm: '..x.......x.....', lo: 58, hi: 82, size: 5, v: 0.7 });
  stb.chords(16, 40, prog, { rhythm: stabRhythm, lo: 58, hi: 82, size: 5, v: 0.8, gap: 0.05 });
  stb.chords(40, 48, progBreak, { rhythm: 'x...............', lo: 58, hi: 82, size: 5, v: 0.75 });
  stb.chords(48, 56, prog, { rhythm: '..x.......x.....', lo: 58, hi: 82, size: 5, v: 0.75 });
  stb.chords(56, 64, prog, { rhythm: stabRhythm, lo: 58, hi: 82, size: 5, v: 0.82, gap: 0.05 });
  stb.chords(64, 72, prog, { rhythm: '..x..x..x.x..x..', lo: 60, hi: 84, size: 5, v: 0.82, gap: 0.05 });
  stb.chords(72, 76, ['Fm9'], { rhythm: '..x.......x.....', lo: 58, hi: 82, size: 5, v: 0.7 });

  // ---------------- Fläche im Break
  const pd = s.track('pad', 'pad', pad({ cutoff: 1300, attack: 1.5, release: 2.5, detune: 0.15, voices: 6 }), { gain: 0, fx: { reverb: 0.5, chorus: { mix: 0.4 }, hp: 180, width: 1.3 } });
  pd.chords(40, 56, progBreak, { lo: 53, hi: 77, size: 4, v: 0.6 });
  pd.chords(64, 72, prog, { lo: 53, hi: 77, size: 4, v: 0.45 });
  return s;
}

// Liquid Velocity – Drum & Bass (Liquid mit Neuro-Drop), 174 BPM, g-Moll. Eigenkomposition PHOTONE Studio (CC0).
import { Song, type Track } from '../song';
import { cymbal, fmEP, hat, impact, kick, pad, pluck, reeseBass, reverseCymbal, rim, riser, shaker, snare, subBass, vox, downlifter } from '../instruments';

/** Schreibt eine Folge von Ein-Takt-Melodien ab `bar`. */
function phrase(t: Track, bar: number, bars: string[], o: { v?: number; transpose?: number } = {}): void {
  bars.forEach((src, i) => t.melody(bar + i, src, o));
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'liquid-velocity',
      title: 'Liquid Velocity',
      artist: 'Subzero Theory',
      genre: 'Drum & Bass',
      blurb: 'Perlende E-Piano-Akkorde und eine luftige Stimme – bis der Reese-Bass den Tunnel aufreißt.',
      palette: ['#00e676', '#004d40', '#b2ff59'],
      cover: { motif: 'tunnel', seed: 174 },
      unlockLevel: 6,
      previewBar: 40,
      levels: [4, 7, 10, 13],
    },
    { bpm: 174, bars: 112, seed: 174, lufs: -10.5 },
  );
  s.section('Intro', 0, 0.3)
    .section('Intro II', 8, 0.4)
    .section('Liquid', 16, 0.6)
    .section('Build', 32, 0.7)
    .section('Drop', 40, 1)
    .section('Break', 56, 0.35)
    .section('Break II', 64, 0.45)
    .section('Build II', 72, 0.75)
    .section('Drop II', 80, 1)
    .section('Finale', 96, 0.9)
    .section('Outro', 104, 0.3);
  s.reverb({ decay: 2.8, damp: 6500, predelayMs: 25, size: 1.1 });
  s.delay({ beats: 0.75, feedback: 0.4, lp: 5000 });

  const progA = ['Gm9', 'Ebmaj7', 'Cm9', 'Dm7'];
  const progDrop = ['Gm', 'Eb', 'Cm', 'D'];
  const progBreak = ['Ebmaj7', 'F6', 'Dm7', 'Gm9', 'Cm9', 'Bbmaj7', 'Am7b5', 'D7'];
  const drops: Array<[number, number]> = [[40, 56], [80, 104]];

  // ---------------- Drums (Breakbeat: Kick auf 1 und „und“, Snare auf 2 und 4, Ghost-Snares)
  const k = s.track('kick', 'kick', kick({ tune: 52, start: 240, decay: 0.26, click: 0.5, drive: 1.9 }), { gain: 0 });
  const kickPat = 'x.........x.....' + 'x.....x...x.....';
  const kickPatB = 'x.........x.....' + 'x.....x...x..x..';
  k.hits(kickPat, 8, 16, { v: 0.85 }).hits(kickPat, 16, 32).hits(kickPatB, 32, 38);
  for (const [a, b] of drops) k.hits(kickPat, a, b - 2).hits(kickPatB, b - 2, b);
  k.hits('x...............', 64, 72, { v: 0.7 }).hits(kickPat, 72, 78);
  k.hits('x.........x.....', 104, 108, { v: 0.8 });
  for (const [a] of drops) k.map(a, a + 1, n => (n.b === s.b(a) ? { ...n, accent: true, v: 1 } : n));

  const sn = s.track('snare', 'snare', snare({ tone: 0.6, noise: 0.9, decay: 0.2, tune: 205, snap: 0.85 }), { gain: 0, fx: { reverb: 0.14, hp: 120 } });
  const snPat = '....x..-.-..x...' + '....x.-....-x..-';
  sn.hits(snPat, 8, 32).hits(snPat, 32, 38);
  for (const [a, b] of drops) sn.hits(snPat, a, b);
  sn.hits('....x.......x...', 64, 72, { v: 0.6 }).hits(snPat, 72, 76);
  sn.hits('....x.......x...', 104, 108, { v: 0.75 });
  sn.roll(38, 40, { v0: 0.3, v1: 0.95, stages: [8, 16] });
  sn.roll(76, 80, { v0: 0.25, v1: 1, stages: [4, 8, 16, 16] });
  sn.clear(s.b(39) + 3, s.b(40));
  sn.clear(s.b(79) + 3, s.b(80));

  // Schnelle Hats (16tel) mit betonten Vierteln für den 174er-Puls
  const hh = s.track('hats', 'hat', hat({ decay: 0.032, cutoff: 9500 }), { gain: -2.5, pan: 0.18 });
  const hatPat = 'x-o-x-o-x-o-x-oo';
  hh.hits(hatPat, 8, 32).hits(hatPat, 32, 40);
  for (const [a, b] of drops) hh.hits(hatPat, a, b);
  hh.hits(hatPat, 72, 80).hits(hatPat, 104, 108);
  const oh = s.track('openhat', 'hat', hat({ decay: 0.16, cutoff: 8000 }), { gain: -3, pan: -0.2, fx: { sidechain: 0.3 } });
  oh.hits('..x...x...x...x.', 16, 32);
  for (const [a, b] of drops) oh.hits('..x...x...x...x.', a, b);
  const ride = s.track('ride', 'hat', cymbal({ ride: true, decay: 0.9, cutoff: 6000 }), { gain: -1.5, pan: 0.25, fx: { reverb: 0.1 } });
  for (const [a, b] of drops) ride.hits('x...x...x...x...', a, b);
  ride.hits('x...x...x...x...', 24, 32, { v: 0.8 });

  const sh = s.track('shaker', 'perc', shaker({ decay: 0.05, freq: 6500 }), { gain: -4, pan: -0.3 });
  sh.hits('o-x-o-x-o-x-o-x-', 0, 8, { v: 0.8 }).hits('o-x-o-x-o-x-o-x-', 8, 112);
  const rm = s.track('rim', 'perc', rim({ freq: 1500 }), { gain: -2, fx: { delay: 0.3, reverb: 0.15 } });
  rm.hits('....x.......x...', 0, 8, { v: 0.7 }).hits('...x......x..x..', 56, 72, { v: 0.75 }).hits('....x.......x...', 108, 112, { v: 0.6 });

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.4 }), { gain: 0, fx: { reverb: 0.25 } });
  for (const b of [16, 40, 48, 80, 88, 96, 104]) cr.add(s.b(b), 1, 60, 0.9);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: -1 });
  rc.add(s.b(38), 8, 60, 0.9).add(s.b(78), 8, 60, 0.9).add(s.b(15), 4, 60, 0.6);
  const rs = s.track('riser', 'fx', riser({ from: 200, to: 9000, tone: 0.35 }), { gain: -1, fx: { reverb: 0.3 } });
  rs.add(s.b(32), 32, 55, 0.85).add(s.b(72), 32, 55, 0.9);
  const im = s.track('impact', 'fx', impact({ tune: 43, decay: 2.6 }), { gain: 1, fx: { reverb: 0.4 } });
  im.add(s.b(40), 1, 60, 1).add(s.b(80), 1, 60, 1);
  const dl = s.track('down', 'fx', downlifter({ from: 7000, to: 150 }), { gain: -3, fx: { reverb: 0.3 } });
  dl.add(s.b(56), 8, 60, 0.8).add(s.b(104), 8, 60, 0.7);

  // ---------------- Bass: Sub + Reese (Neuro) in den Drops
  const subRoots: Record<string, string> = { Gm: 'G1', Gm9: 'G1', Eb: 'Eb2', Ebmaj7: 'Eb2', Cm: 'C2', Cm9: 'C2', D: 'D2', Dm7: 'D2', D7: 'D2', F6: 'F1', Bbmaj7: 'Bb1', Am7b5: 'A1' };
  const sub = s.track('sub', 'bass', subBass({ harm: 0.2, release: 0.05 }), { gain: 0.5, fx: { sidechain: 0.4, scRelease: 0.3 } });
  const subLine = (from: number, to: number, prog: string[], rhythm: string[]): void => {
    for (let bar = from; bar < to; bar++) {
      const r = subRoots[prog[(bar - from) % prog.length]];
      sub.melody(bar, rhythm[(bar - from) % rhythm.length].replace(/R/g, r));
    }
  };
  // Liquid: ruhiger, gebundener Sub
  subLine(8, 32, progA, ['R:10 R:6', 'R:16']);
  subLine(32, 40, progA, ['R:6 r:4 R:6', 'R:8 R:8']);
  for (const [a, b] of drops) subLine(a, b, progDrop, ['R:6 r:2 R:2 R:6', 'R:6 r:4 R:4 r:2']);
  subLine(64, 72, progBreak.slice(0, 8), ['R:16']);
  subLine(72, 80, progA, ['R:6 r:4 R:6', 'R:16']);
  subLine(104, 108, progA, ['R:16']);

  const reese = s.track('reese', 'bass', reeseBass({ cutoff: 650, detune: 0.2, drive: 2.6, sub: 0.25 }), {
    gain: -1.5,
    pan: 0,
    fx: {
      hp: 70,
      sidechain: 0.35,
      scRelease: 0.35,
      eq: [{ type: 'peak', f: 900, q: 1.1, g: 3 }],
      autoLp: neuroSweep(s, drops),
      width: 1.3,
    },
  });
  const reesePat = 'r_____..r.r___o_' + 'r_..r_..r_____5_';
  for (const [a, b] of drops) reese.bass(a, b, progDrop, reesePat, { octave: 2, glide: true, v: 0.95 });

  // ---------------- Harmonie: E-Piano + Pads
  const ep = s.track('epiano', 'keys', fmEP({ bright: 1.1, decay: 1.8, release: 0.4 }), {
    gain: 0,
    fx: { reverb: 0.3, delay: 0.15, chorus: { mix: 0.35, depth: 2.5 }, sidechain: 0.25, hp: 140, autoLp: [[0, 1400], [s.b(8), 5000], [s.b(16), 9000]] },
  });
  const epRhythm = 'x_____x_____x___';
  ep.chords(0, 32, progA, { rhythm: epRhythm, lo: 55, hi: 76, size: 4, v: 0.75, gap: 0.1 });
  ep.chords(32, 40, progA, { rhythm: 'x_x___x_x___x_x_', lo: 57, hi: 79, size: 4, v: 0.7, gap: 0.08 });
  ep.chords(56, 72, progBreak, { rhythm: 'x_______x_____x_', lo: 55, hi: 77, size: 4, v: 0.72, gap: 0.1 });
  ep.chords(104, 112, progA, { rhythm: epRhythm, lo: 55, hi: 76, size: 4, v: 0.7, gap: 0.1 });

  const pd = s.track('pad', 'pad', pad({ cutoff: 2200, attack: 0.9, release: 1.6, detune: 0.14, voices: 6 }), {
    gain: 0,
    fx: { reverb: 0.45, chorus: { mix: 0.4 }, sidechain: 0.45, scRelease: 0.4, hp: 180 },
  });
  pd.chords(0, 40, progA, { lo: 50, hi: 74, size: 4, v: 0.55 });
  pd.chords(56, 80, [...progBreak, ...progBreak, ...progA, ...progA], { lo: 50, hi: 74, size: 4, v: 0.55 });
  pd.chords(104, 112, progA, { lo: 50, hi: 74, size: 4, v: 0.5 });
  const dropPad = s.track('droppad', 'pad', pad({ cutoff: 3000, attack: 0.02, release: 0.4, detune: 0.18, voices: 6 }), {
    gain: -3,
    fx: { reverb: 0.3, sidechain: 0.7, scRelease: 0.45, hp: 250 },
  });
  for (const [a, b] of drops) dropPad.chords(a, b, ['Gm9', 'Ebmaj7', 'Cm9', 'D'], { lo: 55, hi: 79, size: 4, v: 0.5 });

  // ---------------- Luftige Stimme (Liquid-Teile und Break)
  const vx = s.track('vox', 'vocal', vox({ vibrato: 0.22, breath: 0.12, attack: 0.015, release: 0.25 }), {
    gain: 0,
    pan: 0.05,
    fx: { reverb: 0.4, delay: 0.25, hp: 220, sidechain: 0.2 },
  });
  phrase(vx, 16, [
    'D5:6@a Bb4:2@o C5:4@a D5:4@ao',
    'G5:8@a F5:4@o D5:4@a',
    'Eb5:6@o D5:2@a C5:4@a Bb4:4@o',
    'A4:12@ao r:4',
    'D5:6@a Bb4:2@o C5:4@a D5:4@ao',
    'Bb5:6@a G5:2@o F5:4@a G5:4@o',
    'Eb5:4@a F5:4@o G5:4@a D5:4@o',
    'F5:8@ao r:2 D5:2@a F5:2@a A5:2@o',
  ]);
  phrase(vx, 24, [
    'Bb5:6@a A5:2@o G5:4@a F5:4@o',
    'G5:8@ao r:4 Eb5:2@a F5:2@o',
    'G5:6@a F5:2@o Eb5:4@a D5:4@o',
    'C5:12@oa r:4',
    'D5:6@a Bb4:2@o C5:4@a D5:4@ao',
    'Bb5:6@a G5:2@o Bb5:4@a C6:4@o',
    'D6:8!@a C6:4@o Bb5:4@a',
    'A5:12@ao r:4',
  ]);
  // Break: lange Bögen
  phrase(vx, 56, [
    'G5:8@a F5:4@o D5:4@a',
    'C5:12@ao r:4',
    'F5:6@a D5:2@o A5:8@oa',
    'Bb5:8@a A5:4@o G5:4@a',
    'G5:6@o Eb5:2@a D5:8@ao',
    'F5:8@a D5:4@o F5:4@a',
    'Eb5:8@o C5:4@a Eb5:4@o',
    'F#5:12@ao r:4',
  ], { v: 0.8 });
  phrase(vx, 64, [
    'Bb5:8@a G5:4@o F5:4@a',
    'A5:8@o F5:4@a C5:4@o',
    'D5:6@a F5:2@o A5:8@oa',
    'D6:8@a C6:4@o Bb5:4@a',
    'Eb6:6@o D6:2@a C6:8@ao',
    'D6:8@a Bb5:4@o A5:4@a',
    'G5:8@o Eb5:4@a C5:4@o',
    'D5:8@a r:8',
  ], { v: 0.85 });
  // Outro
  phrase(vx, 104, ['G5:16@ao', 'r:16', 'D5:8@a Bb4:8@o', 'r:16', 'G4:16@oa'], { v: 0.7 });
  // Drop II: Stimme verdoppelt die langen Hook-Töne eine Oktave tiefer (leise)
  const vxDrop = s.track('voxdrop', 'vocal', vox({ vibrato: 0.18, breath: 0.1, attack: 0.01 }), {
    gain: -6,
    chart: { weight: 0.3 },
    fx: { reverb: 0.45, delay: 0.3, hp: 250, sidechain: 0.4 },
  });
  phrase(vxDrop, 80, ['G4:16@a', 'Bb4:16@o', 'Eb5:16@a', 'D5:16@ao', 'G4:16@a', 'Bb4:16@o', 'C5:16@a', 'D5:16@ao']);

  // ---------------- Pluck-Lead: Hook in den Drops (überwiegend Achtel)
  const ld = s.track('lead', 'lead', pluck({ cutoff: 1100, env: 5200, decay: 0.12, ampDecay: 0.5, q: 1.8, detune: 0.12 }), {
    gain: 0.5,
    fx: { reverb: 0.22, delay: 0.3, sidechain: 0.25, hp: 220, chorus: { mix: 0.25 } },
  });
  const hookA = [
    'G5:2! r:2 D5:2 G5:2 Bb5:4 A5:2 G5:2',
    'Bb5:2 r:2 G5:2 Bb5:2 C6:4 Bb5:2 G5:2',
    'Eb6:4 D6:2 C6:2 Bb5:2 G5:2 C6:2 Bb5:2',
    'A5:6 r:2 F#5:2 G5:2 A5:2 D6:2',
  ];
  const hookA2 = [
    'G5:2! r:2 D5:2 G5:2 Bb5:4 A5:2 G5:2',
    'Bb5:2 r:2 G5:2 Bb5:2 Eb6:4 D6:2 Bb5:2',
    'C6:2 r:2 G5:2 C6:2 D6:2 Eb6:2 D6:2 C6:2',
    'D6:8! r:4 F#5:2 A5:2',
  ];
  const hookB = [
    'D6:2! r:2 Bb5:2 D6:2 r:2 C6:2 Bb5:2 A5:2',
    'G5:4 r:2 Bb5:2 G5:2 Eb5:2 F5:2 G5:2',
    'Eb6:2! r:2 C6:2 Eb6:2 r:2 D6:2 C6:2 Bb5:2',
    'A5:8 r:2 F#5:2 A5:2 C6:2',
  ];
  const hookB2 = [
    'D6:2! r:2 Bb5:2 D6:2 r:2 C6:2 Bb5:2 A5:2',
    'Bb5:4 r:2 G5:2 Bb5:2 Eb6:2 D6:2 Bb5:2',
    'C6:4 Eb6:4 D6:2 C6:2 Bb5:2 A5:2',
    'G5:8! r:8',
  ];
  // Build: Hook-Fragmente, gefiltert
  const ldBuild = s.track('leadbuild', 'lead', pluck({ cutoff: 700, env: 3000, decay: 0.1, ampDecay: 0.35, q: 1.4 }), {
    gain: -2,
    fx: { reverb: 0.25, delay: 0.35, hp: 300, autoLp: [[s.b(32), 900], [s.b(40), 7000], [s.b(72), 900], [s.b(80), 7000]] },
  });
  const teaser = ['G5:2 r:2 D5:2 G5:2 Bb5:4 A5:2 G5:2', 'Bb5:2 r:2 G5:2 Bb5:2 C6:4 Bb5:2 G5:2', 'Eb6:4 D6:2 C6:2 Bb5:2 G5:2 C6:2 Bb5:2', 'A5:4 G5:2 A5:2 Bb5:2 C6:2 D6:4!'];
  phrase(ldBuild, 32, [...teaser, ...teaser]);
  phrase(ldBuild, 72, [...teaser, ...teaser]);

  phrase(ld, 40, [...hookA, ...hookA2, ...hookB, ...hookB2]);
  // Drop II: weiterentwickelte Hook
  phrase(ld, 80, [
    'G5:2! r:2 D5:2 G5:2 Bb5:4 A5:2 G5:2',
    'Bb5:2 r:2 G5:2 Bb5:2 C6:4 D6:2 Eb6:2',
    'G6:4! F6:2 Eb6:2 D6:2 C6:2 Eb6:2 D6:2',
    'A5:6 r:2 D6:2 C6:2 A5:2 F#5:2',
    'G5:2! r:2 D6:2 r:2 Bb5:2 A5:2 G5:2 A5:2',
    'Bb5:4 r:2 G5:2 Bb5:2 Eb6:4 D6:2',
    'C6:2 r:2 G5:2 C6:2 D6:2 Eb6:2 F6:2 Eb6:2',
    'D6:8! r:4 F#5:2 A5:2',
  ]);
  phrase(ld, 88, [
    ...hookB.slice(0, 3),
    'A5:8 r:2 F#5:2 A5:2 C6:2',
    'D6:2! r:2 Bb5:2 D6:2 G6:4 F6:2 D6:2',
    'Eb6:4 r:2 Bb5:2 Eb6:2 G6:2 F6:2 Eb6:2',
    'C6:4 Eb6:4 D6:2 C6:2 Bb5:2 A5:2',
    'D6:8! C6:4 A5:4',
  ]);
  phrase(ld, 96, [...hookA, ...hookA2.slice(0, 3), 'D6:4! C6:4 A5:4 F#5:4']);
  return s;
}

/** Neuro-Filterbewegung für den Reese: je Takt auf/zu, auf jedem zweiten Takt doppelt so schnell. */
function neuroSweep(s: Song, drops: Array<[number, number]>): Array<[number, number]> {
  const pts: Array<[number, number]> = [[0, 600]];
  for (const [a, b] of drops) {
    for (let bar = a; bar < b; bar++) {
      const b0 = s.b(bar);
      if (bar % 2 === 0) {
        pts.push([b0, 500], [b0 + 1.5, 3200], [b0 + 2.5, 700], [b0 + 3.5, 2400]);
      } else {
        pts.push([b0, 600], [b0 + 0.75, 2600], [b0 + 1.5, 600], [b0 + 2.25, 3000], [b0 + 3, 800], [b0 + 3.75, 4200]);
      }
    }
    pts.push([s.b(b), 600]);
  }
  return pts;
}

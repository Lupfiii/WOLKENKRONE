// Gravity Bloom – Future Bass / Melodic Dubstep, 150 BPM (Half-Time), Es-Dur / c-Moll. Eigenkomposition PHOTONE Studio (CC0).
import { Song, type Track } from '../song';
import { clap, cymbal, hat, impact, kick, pad, piano, pluck, reverseCymbal, riser, snare, subBass, supersaw, vox, wobbleBass, downlifter, stab } from '../instruments';

function phrase(t: Track, bar: number, bars: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  bars.forEach((src, i) => t.melody(bar + i, src, o));
}

/** Wobble-Note: [Beat im Takt, Dauer (Beats), Tonhöhe, LFO-Zyklen pro Beat, Glide?] */
type Wob = [number, number, string, number, boolean?];

export default function compose(): Song {
  const s = new Song(
    {
      id: 'gravity-bloom',
      title: 'Gravity Bloom',
      artist: 'Kumo Lights',
      genre: 'Future Bass',
      blurb: 'Schwebende Supersaw-Akkorde, die bei jedem Schlag aufblühen, gechoppte Stimmen und ein Wobble-Bass, der die Schwerkraft verbiegt.',
      palette: ['#ea80fc', '#40c4ff', '#fff59d'],
      cover: { motif: 'rings', seed: 150 },
      unlockLevel: 7,
      previewBar: 32,
      levels: [3, 6, 9, 12],
    },
    { bpm: 150, bars: 96, seed: 150, lufs: -10.5 },
  );
  s.section('Intro', 0, 0.3)
    .section('Strophe', 8, 0.5)
    .section('Build', 24, 0.7)
    .section('Drop', 32, 1)
    .section('Break', 48, 0.35)
    .section('Bridge', 56, 0.55)
    .section('Build II', 64, 0.75)
    .section('Drop II', 72, 1)
    .section('Outro', 88, 0.3);
  s.reverb({ decay: 3.0, damp: 7000, predelayMs: 30, size: 1.15 });
  s.delay({ beats: 0.75, feedback: 0.38, lp: 6000 });

  const progVerse = ['Cm9', 'Abmaj7', 'Ebmaj7', 'Bb'];
  const progDrop = ['Abmaj7', 'Bb', 'Gm7', 'Cm9'];
  const drops: Array<[number, number]> = [[32, 48], [72, 88]];

  // ---------------- Drums (Half-Time: Kick auf 1, Snare auf 3)
  const k = s.track('kick', 'kick', kick({ tune: 48, start: 220, decay: 0.42, click: 0.45, drive: 2 }), { gain: 0 });
  const kPat = 'x.........x.....' + 'x.....x.......x.';
  k.hits('x.......x.......', 4, 8, { v: 0.7 });
  k.hits(kPat, 8, 24).hits(kPat, 24, 30).hits('x...x...x...x...', 30, 31).hits('x.x.x.x.x.x.x.x.', 31, 32, { v: 0.8 });
  for (const [a, b] of drops) k.hits(kPat, a, b);
  k.hits(kPat, 56, 64).hits(kPat, 64, 70).hits('x...x...x...x...', 70, 71).hits('x.x.x.x.x.x.x.x.', 71, 72, { v: 0.8 });
  k.hits('x...............', 88, 92, { v: 0.75 });
  k.clear(s.b(31) + 3, s.b(32)).clear(s.b(71) + 3, s.b(72));
  for (const [a] of drops) k.map(a, a + 1, n => (n.b === s.b(a) ? { ...n, accent: true, v: 1 } : n));

  const sn = s.track('snare', 'snare', snare({ tone: 0.5, noise: 1, decay: 0.26, tune: 190, snap: 0.9 }), { gain: 0, fx: { reverb: 0.25, hp: 140 } });
  const cl = s.track('clap', 'clap', clap({ decay: 0.22, freq: 1350 }), { gain: -1, fx: { reverb: 0.3, hp: 300 } });
  for (const t of [sn, cl]) {
    t.hits('........x.......', 8, 24);
    for (const [a, b] of drops) t.hits('........x.......', a, b);
    t.hits('........x.......', 56, 64);
  }
  sn.hits('........x.......', 24, 28).hits('........x.......', 64, 68);
  sn.roll(28, 32, { v0: 0.25, v1: 1, stages: [4, 8, 16, 32] }).roll(68, 72, { v0: 0.25, v1: 1, stages: [4, 8, 16, 32] });
  sn.clear(s.b(31) + 3, s.b(32)).clear(s.b(71) + 3, s.b(72));
  // Fingerschnipser auf 2 und 4 (Intro/Break) – tragen den 150er-Puls
  const snap = s.track('snap', 'clap', clap({ decay: 0.07, freq: 2300, spread: 0.2 }), { gain: -3, fx: { reverb: 0.35, hp: 600 } });
  snap.hits('....x.......x...', 0, 8, { v: 0.85 }).hits('....x.......x...', 48, 56, { v: 0.8 }).hits('....x.......x...', 88, 96, { v: 0.75 });
  // Schnipser auch in Strophe/Drop: sie tragen zusammen mit der Pump-Kick den 150er-Viertelpuls
  for (const [a, b] of drops) snap.hits('....x.......x...', a, b, { v: 0.75 });
  snap.hits('....x.......x...', 8, 24, { v: 0.7 }).hits('....x.......x...', 56, 64, { v: 0.7 }).hits('....x.......x...', 24, 30, { v: 0.75 }).hits('....x.......x...', 64, 70, { v: 0.75 });
  // Weiche Pump-Kick auf 2 und 4 (tiefer Sub-Tupfer): lässt Saws/Bass auf jedem Viertel atmen
  const pk = s.track('pumpkick', 'kick', kick({ tune: 50, start: 150, decay: 0.3, click: 0, drive: 1.3, pitchDecay: 0.03 }), { gain: -4, fx: { lp: 320 } });
  for (const [a, b] of drops) pk.hits('....x.......x...', a, b);
  pk.hits('....x.......x...', 8, 24, { v: 0.8 }).hits('....x.......x...', 24, 30, { v: 0.85 }).hits('....x.......x...', 56, 70, { v: 0.8 });

  // Trap-Hats mit 1/32-Wirbeln (32 Schritte je Takt)
  const hh = s.track('hats', 'hat', hat({ decay: 0.035, cutoff: 9800 }), { gain: -1, pan: 0.2 });
  const hatA = 'x...o...x...o...x...o...x...o...';
  const hatB = 'x...o...x...o.o.x...o...x.xxxxxx';
  const hatC = 'x...o...x.o.x...x...o...x...o.o.';
  const hatD = 'x...o...x...o...x.xxx.o.x...xxxx';
  const trap = hatA + hatB + hatC + hatD;
  hh.hits('x...o...x...o...x...o...x...o...', 0, 8, { steps: 32, v: 0.85 });
  hh.hits(trap, 8, 32, { steps: 32 });
  for (const [a, b] of drops) hh.hits(trap, a, b, { steps: 32 });
  hh.hits('x...o...x...o...x...o...x...o...', 48, 56, { steps: 32, v: 0.8 }).hits(trap, 56, 72, { steps: 32 }).hits('x...o...x...o...x...o...x...o...', 88, 94, { steps: 32, v: 0.75 });
  const oh = s.track('openhat', 'hat', hat({ decay: 0.22, cutoff: 8200 }), { gain: -4, pan: -0.2, fx: { sidechain: 0.4 } });
  for (const [a, b] of drops) oh.hits('..x...x...x...x.', a, b);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.6 }), { gain: 0, fx: { reverb: 0.3 } });
  for (const b of [8, 32, 40, 56, 72, 80, 88]) cr.add(s.b(b), 1, 60, 0.9);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: 0 });
  rc.add(s.b(30), 8, 60, 0.9).add(s.b(70), 8, 60, 0.9).add(s.b(7), 4, 60, 0.6);
  const rs = s.track('riser', 'fx', riser({ from: 250, to: 10000, tone: 0.45 }), { gain: 0, fx: { reverb: 0.35 } });
  rs.add(s.b(24), 32, 48, 0.9).add(s.b(64), 32, 48, 0.95);
  const im = s.track('impact', 'fx', impact({ tune: 41, decay: 3 }), { gain: 2, fx: { reverb: 0.45 } });
  im.add(s.b(32), 1, 60, 1).add(s.b(72), 1, 60, 1);
  const dl = s.track('down', 'fx', downlifter({ from: 8000, to: 200 }), { gain: -2, fx: { reverb: 0.35 } });
  dl.add(s.b(48), 8, 60, 0.8).add(s.b(88), 8, 60, 0.7);

  // ---------------- Bass
  const sb = s.track('sub', 'bass', subBass({ harm: 0.25, release: 0.06 }), { gain: -1, fx: { sidechain: 0.5, scRelease: 0.5 } });
  sb.bass(8, 24, progVerse, 'r_____..r___r___' + 'r_____..r___r_._', { octave: 2 });
  sb.bass(24, 32, progDrop, 'r_______r_______', { octave: 2 });
  sb.bass(56, 72, progVerse, 'r_____..r___r___' + 'r_____..r___r_._', { octave: 2 });
  sb.clear(s.b(31) + 3, s.b(32)).clear(s.b(71) + 3, s.b(72));

  const wob = s.track('wobble', 'bass', wobbleBass({ base: 160, depth: 4.6, drive: 3, q: 2.6 }), {
    gain: 0,
    fx: { sidechain: 0.45, scRelease: 0.3, eq: [{ type: 'peak', f: 1200, q: 1, g: 2 }], width: 1.1 },
  });
  const wobPhrase: Wob[][] = [
    // Abmaj7
    [[0, 1, 'Ab2', 2], [1, 1, 'Ab2', 4], [2, 0.5, 'Eb3', 6], [2.5, 0.5, 'Ab2', 6], [3, 1, 'Ab2', 3]],
    // Bb
    [[0, 2, 'Bb2', 1], [2, 1, 'Bb2', 4], [3, 0.5, 'F3', 6], [3.5, 0.5, 'Bb2', 6, true]],
    // Gm7
    [[0, 1, 'G2', 3], [1, 1, 'G2', 2], [2, 1.5, 'Bb2', 6], [3.5, 0.5, 'G2', 4]],
    // Cm9
    [[0, 3, 'C3', 1], [3, 0.25, 'C3', 4], [3.25, 0.25, 'Eb3', 4], [3.5, 0.25, 'G3', 4], [3.75, 0.25, 'Bb3', 4]],
  ];
  const wobPhrase2: Wob[][] = [
    [[0, 0.5, 'Ab2', 6], [0.5, 0.5, 'Ab2', 6], [1, 1, 'Eb3', 3], [2, 1, 'Ab2', 4], [3, 1, 'C3', 2, true]],
    [[0, 1.5, 'Bb2', 3], [1.5, 0.5, 'Bb2', 6], [2, 2, 'D3', 1]],
    [[0, 1, 'G2', 4], [1, 0.5, 'D3', 6], [1.5, 0.5, 'G2', 6], [2, 1, 'Bb2', 2], [3, 1, 'G2', 3]],
    [[0, 2, 'C3', 2], [2, 1, 'Eb3', 4], [3, 0.5, 'C3', 6], [3.5, 0.5, 'G2', 6, true]],
  ];
  const wobAt = (bar: number, ph: Wob[]): void => {
    for (const [b, d, p, mod, glide] of ph) {
      // vor Schlag 2 und 4 kurz absetzen: der Bass setzt dort neu ein und markiert den Viertelpuls
      const end = b + d;
      const len = Math.abs(end - 1) < 1e-6 || Math.abs(end - 3) < 1e-6 ? d - 0.2 : d * 0.96;
      wob.add(s.b(bar) + b, len, p, 0.92, { mod, ...(glide ? { glide: true } : {}) });
    }
  };
  for (const [a, b] of drops) {
    for (let bar = a; bar < b; bar++) {
      const set = (bar - a) % 8 < 4 ? wobPhrase : wobPhrase2;
      wobAt(bar, set[(bar - a) % 4]);
    }
  }

  // ---------------- Akkorde: Supersaw-Flächen mit Viertel-Pumpe + Stabs
  const pump: Array<[number, number]> = [[0, 0]];
  for (const [a, b] of drops) {
    pump.push([s.b(a) - 0.01, 0]);
    for (let beat = s.b(a); beat < s.b(b); beat++) pump.push([beat, -22], [beat + 0.06, -16], [beat + 0.45, -3], [beat + 0.95, 0]);
    pump.push([s.b(b), 0]);
  }
  const saws = s.track('saws', 'chords', supersaw({ voices: 7, detune: 0.28, cutoff: 3800, env: 4000, decay: 0.6, attack: 0.01, release: 0.4, sustain: 0.85 }), {
    gain: 1,
    fx: { reverb: 0.35, chorus: { mix: 0.3 }, volAuto: pump, hp: 180, width: 1.3, autoLp: [[0, 900], [s.b(8), 2400], [s.b(24), 1500], [s.b(32), 12000]] },
  });
  saws.chords(0, 8, progDrop, { rhythm: 'x_______________', lo: 55, hi: 79, size: 4, v: 0.6 });
  saws.chords(24, 32, progDrop, { rhythm: 'x___x___x___x___', lo: 57, hi: 81, size: 4, v: 0.65, gap: 0.05 });
  for (const [a, b] of drops) saws.chords(a, b, progDrop, { rhythm: 'x_______________', lo: 57, hi: 81, size: 5, v: 0.8 });
  saws.chords(88, 96, progVerse, { rhythm: 'x_______________', lo: 55, hi: 79, size: 4, v: 0.55 });

  const st = s.track('stabs', 'chords', stab({ cutoff: 1400, env: 6000, decay: 0.16, detune: 0.2 }), {
    gain: -1,
    fx: { reverb: 0.25, delay: 0.12, hp: 250, width: 1.2, sidechain: 0.35, scRelease: 0.25 },
  });
  const stabRhythm = 'x_..x_.x..x_x_..' + 'x_..x_.x..x_x.x.';
  for (const [a, b] of drops) st.chords(a, b, progDrop, { rhythm: stabRhythm, lo: 60, hi: 84, size: 4, v: 0.85, gap: 0.05 });

  // ---------------- Keys / Pad
  const pno = s.track('piano', 'keys', piano({ bright: 1.05, decay: 2.8 }), {
    gain: -1,
    fx: { reverb: 0.35, delay: 0.1, hp: 150, sidechain: 0.25 },
  });
  pno.chords(8, 24, progVerse, { rhythm: 'x_____x_____x___', lo: 55, hi: 76, size: 4, v: 0.7, gap: 0.1 });
  pno.chords(48, 64, [...progDrop, ...progDrop, ...progVerse, ...progVerse], { rhythm: 'x_______x_______', lo: 55, hi: 77, size: 4, v: 0.7, gap: 0.1 });
  pno.chords(88, 96, progVerse, { rhythm: 'x_____x_____x___', lo: 55, hi: 76, size: 4, v: 0.6, gap: 0.1 });

  const pd = s.track('pad', 'pad', pad({ cutoff: 2000, attack: 1, release: 1.8, detune: 0.15, voices: 6 }), {
    gain: 0,
    fx: { reverb: 0.5, chorus: { mix: 0.4 }, hp: 200, sidechain: 0.4 },
  });
  pd.chords(8, 32, [...progVerse, ...progVerse, ...progVerse, ...progVerse, ...progDrop, ...progDrop], { lo: 52, hi: 74, size: 4, v: 0.5 });
  pd.chords(48, 72, [...progDrop, ...progDrop, ...progVerse, ...progVerse, ...progDrop, ...progDrop], { lo: 52, hi: 74, size: 4, v: 0.5 });

  // ---------------- Stimme: Strophe (gesungen) und Vocal-Chops (Hook im Drop)
  const vx = s.track('vox', 'vocal', vox({ vibrato: 0.25, breath: 0.07, attack: 0.012, release: 0.18 }), {
    gain: 0,
    fx: { reverb: 0.35, delay: 0.2, hp: 200, sidechain: 0.2 },
  });
  const verse1 = [
    'G4:4@a Bb4:4@o C5:6@a r:2',
    'Eb5:4@o C5:4@a Ab4:6@ao r:2',
    'G4:4@a Bb4:4@o D5:4@a Eb5:4@o',
    'F5:10@ao r:2 D5:2@a Eb5:2@o',
    'G5:6@a F5:2@o Eb5:4@a D5:4@o',
    'C5:8@ao r:4 Eb5:2@a C5:2@o',
    'Bb4:6@a G4:2@o Bb4:4@a D5:4@o',
    'C5:4@a D5:4@o F5:8@oa',
  ];
  const verse2 = [
    'G4:2@a G4:2@a Bb4:2@o C5:4@a r:2 Eb5:4@ao',
    'Eb5:4@o C5:4@a Eb5:2@a F5:2@o G5:4@a',
    'G5:6@ao F5:2@a Eb5:4@o D5:4@a',
    'D5:12@ao r:4',
    'Eb5:4@a D5:2@o C5:2@a Bb4:4@o C5:4@a',
    'Ab4:4@a C5:4@o Eb5:4@a G5:4@o',
    'Bb5:6@a G5:2@o F5:4@a Eb5:4@o',
    'F5:12@ao r:4',
  ];
  phrase(vx, 8, [...verse1, ...verse2]);
  phrase(vx, 56, [...verse2.slice(0, 7), 'F5:8@ao r:8'], { v: 0.85 });
  // Break: langgezogene Bögen
  phrase(vx, 48, ['Eb5:8@a C5:8@o', 'D5:8@a F5:8@ao', 'G5:12@a r:4', 'Eb5:16@ao', 'C5:8@a Eb5:8@o', 'F5:8@a D5:8@o', 'Bb4:12@a r:4', 'C5:12@ao r:4'], { v: 0.75 });
  phrase(vx, 88, ['G5:16@ao', 'r:16', 'Eb5:8@a D5:8@o', 'C5:16@oa'], { v: 0.65 });

  const chop = s.track('chops', 'vocal', vox({ vibrato: 0, breath: 0.03, attack: 0.004, release: 0.06, glideTime: 0.03 }), {
    gain: 1,
    fx: { reverb: 0.28, delay: 0.3, hp: 260, sidechain: 0.3, eq: [{ type: 'peak', f: 2800, q: 1, g: 3 }] },
  });
  const hookA = [
    'Eb5:2!@a r:2 C5:2@o Eb5:2@a r:2 G5:2@a F5:2@o Eb5:2@a',
    'D5:4@o r:2 Bb4:2@a D5:2@a F5:4@ao r:2',
    'G5:2@a r:2 F5:2@o G5:2@a Bb5:4!@a G5:2@o F5:2@a',
    'Eb5:6@ao D5:2@o C5:8@oa',
    'Eb5:2!@a r:2 C5:2@o Eb5:2@a r:2 Ab5:2@a G5:2@o Eb5:2@a',
    'F5:4@o r:2 D5:2@a F5:2@a Bb5:4@ao r:2',
    'Bb5:2@a r:2 G5:2@o Bb5:2@a C6:4!@a Bb5:2@o G5:2@a',
    'G5:8!@ao r:4 Eb5:2@o D5:2@a',
  ];
  const hookB = [
    'C6:2!@a r:2 Bb5:2@o C6:2@a r:2 Eb6:2@a C6:2@o Bb5:2@a',
    'Bb5:4@o r:2 F5:2@a Bb5:2@a D6:4@ao r:2',
    'D6:2@a r:2 C6:2@o Bb5:2@a G5:4@a F5:2@o G5:2@a',
    'Eb5:6@ao D5:2@o C5:8@oa',
    'Eb5:2!@a r:2 C5:2@o Eb5:2@a r:2 Ab5:2@a G5:2@o Eb5:2@a',
    'F5:4@o r:2 D5:2@a F5:2@a Bb5:4@ao r:2',
    'Bb5:2@a r:2 G5:2@o Bb5:2@a C6:4!@a D6:2@o Eb6:2@a',
    'C6:12!@ao r:4',
  ];
  phrase(chop, 32, [...hookA, ...hookB], { legato: 0.8 });
  // Drop II: Hook mit Antwortphrasen und höherem Schluss
  phrase(chop, 72, [
    ...hookA.slice(0, 3),
    'Eb5:2@ao Eb5:2@a D5:2@o C5:2@a G5:4@o F5:4@a',
    ...hookA.slice(4, 7),
    'G5:4!@ao Bb5:4@a C6:4@o D6:4@a',
    'Eb6:2!@a r:2 D6:2@o C6:2@a r:2 Bb5:2@a C6:2@o D6:2@a',
    'D6:4@o r:2 Bb5:2@a D6:2@a F6:4@ao r:2',
    'G5:2@a r:2 F5:2@o G5:2@a Bb5:4!@a C6:2@o D6:2@a',
    'Eb6:6@ao D6:2@o C6:8@oa',
    ...hookB.slice(4, 7),
    'C6:12!@ao r:4',
  ], { legato: 0.8 });
  // Build: Chops steigen auf
  phrase(chop, 24, [
    'Eb5:2@a r:2 C5:2@o Eb5:2@a r:8',
    'D5:2@a r:2 Bb4:2@o D5:2@a r:8',
    'G5:2@a r:2 F5:2@o G5:2@a r:8',
    'Eb5:2@a r:2 D5:2@o C5:2@a r:8',
    'C5:2@a Eb5:2@o Ab5:2@a Eb5:2@o C5:2@a Eb5:2@o Ab5:2@a Eb5:2@o',
    'D5:2@a F5:2@o Bb5:2@a F5:2@o D5:2@a F5:2@o Bb5:2@a F5:2@o',
    'G5:2@a Bb5:2@o D6:2@a Bb5:2@o G5:2@a Bb5:2@o D6:2@a Bb5:2@o',
    'Eb6:8!@ao r:8',
  ], { v: 0.8, legato: 0.8 });
  phrase(chop, 64, [
    'Eb5:2@a r:2 C5:2@o Eb5:2@a r:8',
    'D5:2@a r:2 Bb4:2@o D5:2@a r:8',
    'G5:2@a r:2 F5:2@o G5:2@a r:8',
    'Eb5:2@a r:2 D5:2@o C5:2@a r:8',
    'C5:2@a Eb5:2@o Ab5:2@a Eb5:2@o C5:2@a Eb5:2@o Ab5:2@a Eb5:2@o',
    'D5:2@a F5:2@o Bb5:2@a F5:2@o D5:2@a F5:2@o Bb5:2@a F5:2@o',
    'G5:2@a Bb5:2@o D6:2@a Bb5:2@o G5:2@a Bb5:2@o D6:2@a Bb5:2@o',
    'Eb6:8!@ao r:8',
  ], { v: 0.8, legato: 0.8 });

  // Pluck-Doppelung der Hook im Drop II (eine Oktave höher, leise)
  const pl = s.track('pluck', 'lead', pluck({ cutoff: 1400, env: 6000, decay: 0.1, ampDecay: 0.32, q: 1.5 }), {
    gain: -6,
    chart: { weight: 0.5 },
    fx: { reverb: 0.25, delay: 0.35, hp: 400, sidechain: 0.3 },
  });
  phrase(pl, 72, [...hookA.map(h => h.replace(/@[a-z]+/g, ''))], { transpose: 12, v: 0.7 });
  // Intro: Glocken-artiges Motiv aus der Hook (filtert langsam auf)
  const intro = s.track('intropluck', 'lead', pluck({ cutoff: 800, env: 3500, decay: 0.12, ampDecay: 0.6, q: 1.2 }), {
    gain: -2,
    fx: { reverb: 0.4, delay: 0.4, hp: 300, autoLp: [[0, 1200], [s.b(8), 9000]] },
  });
  phrase(intro, 0, [
    'Eb5:2 r:2 C5:2 Eb5:2 r:2 G5:2 F5:2 Eb5:2',
    'D5:4 r:2 Bb4:2 D5:2 F5:4 r:2',
    'G5:2 r:2 F5:2 G5:2 Bb5:4 G5:2 F5:2',
    'Eb5:6 D5:2 C5:8',
    'Eb5:2 r:2 C5:2 Eb5:2 r:2 Ab5:2 G5:2 Eb5:2',
    'F5:4 r:2 D5:2 F5:2 Bb5:4 r:2',
    'Bb5:2 r:2 G5:2 Bb5:2 C6:4 Bb5:2 G5:2',
    'G5:8 r:8',
  ], { v: 0.75 });
  return s;
}

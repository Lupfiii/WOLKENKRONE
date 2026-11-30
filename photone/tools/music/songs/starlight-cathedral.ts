// Starlight Cathedral – Trance, 138 BPM, H-Moll. Eigenkomposition PHOTONE Studio (CC0).
// Rollender 16tel-Sägezahnbass, gegatete Supersaw-Flächen, schnelle Arpeggios, euphorischer Klavier-Breakdown
// und eine große Supersaw-Hymne nach einem langen Aufbau.
import { clap, cymbal, downlifter, hat, impact, kick, pad, piano, pluck, reverseCymbal, riser, sawBass, shaker, snare, subBass, supersaw } from '../instruments';
import { Song, type Track } from '../song';

export default function compose(): Song {
  const s = new Song(
    {
      id: 'starlight-cathedral',
      title: 'Starlight Cathedral',
      artist: 'Elysian Tide',
      genre: 'Trance',
      blurb: 'Gegatete Flächen wie Buntglas, ein rollender Bass und eine Hymne, die bis unter die Sternenkuppel steigt.',
      palette: ['#7c4dff', '#18ffff', '#e1bee7'],
      cover: { motif: 'prism', seed: 138 },
      unlockLevel: 4,
      previewBar: 24,
      levels: [3, 6, 9, 12],
    },
    { bpm: 138, bars: 84, seed: 138, lufs: -10 },
  );
  s.section('Intro', 0, 0.35)
    .section('Groove', 8, 0.55)
    .section('Build', 16, 0.7)
    .section('Hymne', 24, 1)
    .section('Breakdown', 40, 0.3)
    .section('Aufbau', 52, 0.75)
    .section('Hymne II', 60, 1)
    .section('Outro', 76, 0.4);
  s.reverb({ decay: 3.2, damp: 7000, predelayMs: 30, size: 1.25, width: 1.15 });
  s.delay({ beats: 0.5, feedback: 0.38, lp: 6500, hp: 400 });

  const prog4 = ['Bm', 'G', 'D', 'A'];
  const prog8 = ['Bm', 'G', 'D', 'A', 'Em', 'G', 'A', 'F#'];

  // ---------------- Melodiematerial (je Zeile ein Takt, Dauern in 16teln)
  const anthemA = [
    'F#5:2! D5:1 B4:1 F#5:2 D5:1 B4:1 G5:2 F#5:2 E5:2 D5:2',
    'D5:3 E5:1 r:2 D5:2 B4:2 D5:2 G5:4',
    'F#5:2 D5:1 A4:1 F#5:2 D5:1 A4:1 A5:2 G5:2 F#5:2 E5:2',
    'E5:3 F#5:1 r:2 E5:2 C#5:2 E5:2 A5:4',
    'B5:2! G5:1 E5:1 B5:2 G5:1 E5:1 A5:2 G5:2 F#5:2 E5:2',
    'D5:3 E5:1 r:2 G5:2 B5:2 D6:2 B5:4',
    'C#6:2! A5:1 E5:1 C#6:2 A5:1 E5:1 D6:2 C#6:2 B5:2 A5:2',
    'A#5:6! r:2 C#6:2 B5:2 A#5:2 F#5:2',
  ];
  const anthemB = [
    ...anthemA.slice(0, 4),
    'B5:2! G5:1 E5:1 B5:2 G5:1 E5:1 B5:2 C#6:2 D6:2 E6:2',
    'D6:3 B5:1 r:2 G5:2 A5:2 B5:2 D6:4',
    'C#6:2! A5:1 E5:1 C#6:2 A5:1 E5:1 E6:2 D6:2 C#6:2 A5:2',
    'A#5:4 C#6:4 F#6:8!',
  ];
  const anthemC = [
    'F#5:2! D5:1 B4:1 F#5:2 D5:1 B4:1 G5:1 A5:1 B5:2 A5:2 F#5:2',
    'D5:3 E5:1 r:2 D5:2 B4:2 D5:2 G5:4',
    'F#5:2 D5:1 A4:1 F#5:2 D5:1 A4:1 A5:1 B5:1 C#6:2 B5:2 A5:2',
    'E5:3 F#5:1 r:2 E5:2 C#5:2 E5:2 A5:4!',
    ...anthemB.slice(4),
  ];
  // Klavierthema des Breakdowns: lange, gehaltene Töne (Holds auch in Leicht/Normal)
  const pianoTheme = [
    'F#5:10 D5:2 B4:4',
    'D5:2 E5:2 D5:12',
    'F#5:10 D5:2 A4:4',
    'E5:12 C#5:2 E5:2',
    'B5:6 A5:2 G5:4 E5:4',
    'D6:12 B5:2 G5:2',
    'C#6:6 B5:2 A5:4 E5:4',
    'C#6:8 A#5:8',
  ];
  const phrase = (t: Track, bar: number, lines: string[], o: { v?: number; transpose?: number } = {}): void => {
    lines.forEach((l, i) => t.melody(bar + i, l, o));
  };

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 50, start: 240, decay: 0.36, click: 0.5, drive: 2.1, hold: 0.03 }), { gain: 2 });
  k.hits('x...x...x...x...', 0, 40).hits('x...x...x...x...', 56, 84);
  k.clear(s.b(23) + 2, s.b(24));
  k.hits('x.x.x.x.x.x.xxxx', 59, 60, { skipLastBeat: true });
  k.clear(s.b(59) + 3, s.b(60));

  const cl = s.track('clap', 'clap', clap({ decay: 0.2, freq: 1300 }), { gain: -0.5, fx: { reverb: 0.3, hp: 300 } });
  cl.hits('....x.......x...', 8, 23).hits('....x.......x...', 24, 40).hits('....x.......x...', 60, 80);
  cl.hits('....x.......x.x.', 39, 40);

  const sn = s.track('snare', 'snare', snare({ tone: 0.4, noise: 0.95, decay: 0.14, tune: 210 }), { gain: -1, fx: { reverb: 0.35, hp: 200, volAuto: [[s.b(20), -12], [s.b(23.5), 0], [s.b(55), 0], [s.b(56), -14], [s.b(59.5), 0]] } });
  sn.roll(20, 24, { v0: 0.4, v1: 1, stages: [4, 8, 16, 32] });
  sn.roll(56, 60, { v0: 0.35, v1: 1, stages: [4, 8, 16, 32] });
  sn.clear(s.b(24) - 0.5, s.b(24)).clear(s.b(60) - 0.5, s.b(60));

  const oh = s.track('openhat', 'hat', hat({ decay: 0.22, cutoff: 9000 }), { gain: -1.5, pan: 0.12, fx: { sidechain: 0.25 } });
  oh.hits('..x...x...x...x.', 0, 40).hits('..x...x...x...x.', 56, 84);
  const ch = s.track('hats', 'hat', hat({ decay: 0.035, cutoff: 11000 }), { gain: -3, pan: -0.2 });
  ch.hits('x-x-x-x-x-x-x-x-', 8, 16).hits('xxx-xxx-xxx-xxx-', 16, 40).hits('xxx-xxx-xxx-xxx-', 56, 80);
  const ride = s.track('ride', 'hat', cymbal({ ride: true, decay: 0.55, cutoff: 7500 }), { gain: -3, pan: 0.3 });
  ride.hits('x.x.x.x.x.x.x.x.', 32, 40, { v: 0.75 }).hits('x.x.x.x.x.x.x.x.', 68, 76, { v: 0.75 });
  const sh = s.track('shaker', 'perc', shaker({ decay: 0.05, freq: 8000 }), { gain: -5, pan: -0.4 });
  sh.hits('-o-o-o-o-o-o-o-o', 16, 40).hits('-o-o-o-o-o-o-o-o', 60, 76);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.8 }), { gain: 0.5, fx: { reverb: 0.35 } });
  for (const b of [8, 16, 24, 32, 60, 68, 76]) cr.add(s.b(b), 1, 60, b === 24 || b === 60 ? 1 : 0.8);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: 0 });
  rc.add(s.b(22), 8, 60, 0.9).add(s.b(58), 8, 60, 0.95);
  const rs = s.track('riser', 'fx', riser({ from: 250, to: 11000, tone: 0.4 }), { gain: 0, fx: { reverb: 0.35, width: 1.4 } });
  rs.add(s.b(16), 32, 59, 0.9).add(s.b(52), 32, 59, 1);
  const dl = s.track('down', 'fx', downlifter({ from: 9000, to: 150 }), { gain: -2, fx: { reverb: 0.4 } });
  dl.add(s.b(40), 8, 60, 0.9);
  const im = s.track('impact', 'fx', impact({ tune: 41, decay: 3 }), { gain: 2, fx: { reverb: 0.5 } });
  im.add(s.b(24), 1, 60, 1).add(s.b(60), 1, 60, 1);

  // ---------------- Rollender Bass
  const bass = s.track('bass', 'bass', sawBass({ cutoff: 320, env: 1500, decay: 0.08, q: 1.5, sub: 0.55, drive: 1.7, detune: 0.06 }), {
    gain: -1.5,
    fx: { sidechain: 0.6, scRelease: 0.3, autoLp: [[0, 350], [s.b(8), 1800], [s.b(16), 3000], [s.b(40), 3000], [s.b(56), 700], [s.b(60), 3000], [s.b(80), 3000], [s.b(84), 500]] },
  });
  const roll = '.rrr.rrr.rrr.ror';
  bass.bass(0, 16, prog4, roll, { octave: 2 });
  bass.bass(16, 24, prog8, roll, { octave: 2 });
  bass.bass(24, 40, prog8, roll, { octave: 2 });
  bass.bass(56, 60, ['Em', 'G', 'A', 'F#'], roll, { octave: 2 });
  bass.bass(60, 76, prog8, roll, { octave: 2 });
  bass.bass(76, 84, prog4, roll, { octave: 2 });
  bass.clear(s.b(23) + 2, s.b(24)).clear(s.b(59) + 3, s.b(60));
  // Staccato-Rollen: die letzte 16tel vor jeder Kick ist sehr kurz, damit die Kick im Bassbereich frei durchschlägt
  bass.map(0, 84, n => ({ ...n, d: Math.round((n.b % 1) * 4) === 3 ? 0.1 : 0.16 }));
  const subb = s.track('sub', 'bass', subBass({ harm: 0.1 }), { gain: -7, fx: { sidechain: 0.6, lp: 120 } });
  subb.bass(24, 40, prog8, '..r_..r_..r_..r_', { octave: 1 });
  subb.bass(60, 76, prog8, '..r_..r_..r_..r_', { octave: 1 });
  subb.map(0, 84, n => ({ ...n, d: 0.2 }));

  // ---------------- Arpeggio (schnelle 16tel)
  const arp = s.track('arp', 'arp', pluck({ cutoff: 900, env: 4500, decay: 0.07, ampDecay: 0.2, q: 1.5 }), {
    gain: -1,
    pan: 0.1,
    chart: { weight: 0.8 },
    fx: { hp: 350, delay: 0.25, reverb: 0.25, sidechain: 0.3, autoLp: [[0, 1200], [s.b(8), 4000], [s.b(16), 9000], [s.b(40), 9000], [s.b(52), 2500], [s.b(60), 12000]] },
  });
  arp.arp(4, 16, prog4, { rate: 1, mode: 'pattern', pattern: [0, 1, 2, 3, 2, 1, 4, 3], octaves: 2, lo: 62, hi: 82, v: 0.7, accentEvery: 4 });
  arp.arp(16, 40, prog8, { rate: 1, mode: 'pattern', pattern: [0, 1, 2, 3, 2, 1, 4, 3], octaves: 2, lo: 62, hi: 82, v: 0.72, accentEvery: 4 });
  arp.arp(52, 60, ['Em', 'G', 'A', 'F#'], { rate: 1, mode: 'up', octaves: 2, lo: 62, hi: 82, v: 0.65, accentEvery: 4 });
  arp.arp(60, 80, prog8, { rate: 1, mode: 'pattern', pattern: [0, 2, 1, 3, 2, 4, 3, 5], octaves: 2, lo: 62, hi: 84, v: 0.72, accentEvery: 4 });

  // ---------------- Gegatete Supersaw-Flächen
  const gp = s.track('gatepad', 'chords', supersaw({ voices: 7, detune: 0.24, cutoff: 3500, env: 800, decay: 0.6, sustain: 0.9, attack: 0.02, release: 0.3 }), {
    gain: -0.5,
    fx: { hp: 220, gate: { rate: 4, depth: 0.85 }, reverb: 0.3, sidechain: 0.35, width: 1.35, autoLp: [[s.b(16), 1200], [s.b(24), 9000], [s.b(40), 9000], [s.b(52), 1500], [s.b(60), 10000]] },
  });
  gp.chords(16, 40, prog8, { lo: 59, hi: 79, size: 4, v: 0.8 });
  gp.chords(52, 60, ['Em', 'G', 'A', 'F#'], { lo: 59, hi: 79, size: 4, v: 0.8 });
  gp.chords(60, 76, prog8, { lo: 59, hi: 79, size: 4, v: 0.8 });

  // ---------------- Supersaw-Hymne (Lead)
  const ld = s.track('lead', 'lead', supersaw({ voices: 9, detune: 0.32, cutoff: 5800, env: 4500, decay: 0.22, sustain: 0.8, release: 0.3, spread: 0.95 }), {
    gain: 0.5,
    fx: {
      hp: 200, reverb: 0.32, delay: 0.2, sidechain: 0.3, eq: [{ type: 'highshelf', f: 6000, g: 2 }],
      autoLp: [[s.b(16), 1500], [s.b(23), 5000], [s.b(24), 16000], [s.b(40), 16000], [s.b(48), 2000], [s.b(52), 2200], [s.b(59), 8000], [s.b(60), 16000]],
    },
  });
  phrase(ld, 16, anthemA.slice(0, 4), { v: 0.75 });
  phrase(ld, 20, anthemA.slice(4, 7), { v: 0.8 });
  ld.melody(23, 'F#5:1! F#5:1 A#5:1 F#5:1 C#6:1 F#5:1 A#5:1 C#6:1 F#6:4! r:4');
  phrase(ld, 24, anthemA);
  phrase(ld, 32, anthemB);
  phrase(ld, 52, anthemA.slice(4, 8), { v: 0.8 });
  phrase(ld, 56, anthemA.slice(4, 7), { v: 0.85 });
  ld.melody(59, 'F#5:1! F#5:1 A#5:1 F#5:1 C#6:1 F#5:1 A#5:1 C#6:1 F#6:4! r:4');
  phrase(ld, 60, anthemA);
  phrase(ld, 68, anthemC);
  const hi = s.track('leadhi', 'lead', supersaw({ voices: 7, detune: 0.28, cutoff: 7500, env: 3000, decay: 0.2, sustain: 0.7, release: 0.3, octave: 1 }), {
    gain: -7.5,
    chart: { weight: 0 },
    fx: { hp: 700, reverb: 0.4, delay: 0.2, sidechain: 0.3, width: 1.4 },
  });
  phrase(hi, 32, anthemB, { v: 0.7 });
  phrase(hi, 60, anthemA, { v: 0.7 });
  phrase(hi, 68, anthemC, { v: 0.75 });

  // ---------------- Breakdown: Klavier + Fläche
  const pnoMel = s.track('piano', 'keys', piano({ bright: 1.25, decay: 3.2 }), { gain: 2.5, chart: { weight: 1 }, fx: { reverb: 0.4, delay: 0.18, hp: 160 } });
  phrase(pnoMel, 40, pianoTheme, { v: 0.8 });
  phrase(pnoMel, 48, pianoTheme.slice(0, 4), { v: 0.85, transpose: 12 });
  const pno = s.track('pianochords', 'keys', piano({ bright: 0.9, decay: 3.5 }), { gain: -2.5, chart: { weight: 0.3 }, fx: { reverb: 0.4, hp: 110 } });
  pno.chords(40, 48, prog8, { rhythm: 'x_______x_______', lo: 50, hi: 70, size: 4, v: 0.62 });
  pno.chords(48, 52, prog8, { rhythm: 'x_x_x_x_x_x_x_x_', lo: 50, hi: 70, size: 4, v: 0.58 });
  const pd = s.track('pad', 'pad', pad({ cutoff: 2400, attack: 1.4, release: 3, detune: 0.16, voices: 6 }), { gain: 0.5, fx: { reverb: 0.5, chorus: { mix: 0.45 }, hp: 150, width: 1.4 } });
  pd.chords(0, 16, prog4, { lo: 54, hi: 76, size: 4, v: 0.45 });
  pd.chords(40, 60, [...prog8, ...prog8, 'Em', 'G', 'A', 'F#'], { lo: 54, hi: 78, size: 4, v: 0.62 });
  pd.chords(76, 84, prog4, { lo: 54, hi: 76, size: 4, v: 0.45 });
  return s;
}

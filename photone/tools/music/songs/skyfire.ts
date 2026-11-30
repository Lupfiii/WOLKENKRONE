// Skyfire – EDM / Big Room-Progressive, 128 BPM, D-Moll. Eigenkomposition PHOTONE Studio (CC0).
// Pluck-Aufbau mit Snare-Wirbel und Riser, Impact auf dem Drop, breiter Supersaw-Lead mit eigener Hook,
// pumpende Sidechain-Akkorde, Klavier-Breakdown.
import { clap, cymbal, hat, impact, kick, pad, piano, pluck, reverseCymbal, riser, sawBass, shaker, snare, subBass, supersaw } from '../instruments';
import { Song, type Track } from '../song';

export default function compose(): Song {
  const s = new Song(
    {
      id: 'skyfire',
      title: 'Skyfire',
      artist: 'Aurelia Vox',
      genre: 'EDM',
      blurb: 'Festival-Feuerwerk: ein Pluck-Aufbau, der abhebt, und eine Supersaw-Hook, die den Himmel anzündet.',
      palette: ['#00e5ff', '#3d5afe', '#ff4081'],
      cover: { motif: 'helix', seed: 128 },
      unlockLevel: 0,
      previewBar: 24,
      levels: [3, 5, 8, 12],
    },
    { bpm: 128, bars: 80, seed: 128, lufs: -10 },
  );
  s.section('Intro', 0, 0.35)
    .section('Strophe', 8, 0.5)
    .section('Build', 16, 0.7)
    .section('Drop', 24, 1)
    .section('Break', 40, 0.3)
    .section('Build II', 48, 0.75)
    .section('Drop II', 56, 1)
    .section('Outro', 72, 0.4);
  s.reverb({ decay: 2.6, damp: 6500, predelayMs: 20, size: 1.15, width: 1.1 });
  s.delay({ beats: 0.75, feedback: 0.36, lp: 6000, hp: 350 });

  const prog = ['Dm', 'Bb', 'F', 'C'];
  const dropProg = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'Csus4', 'C'];
  const breakProg = ['Bb', 'F', 'C', 'Dm'];

  // ---------------- Melodiematerial (Hook in 8 Takten, jede Zeile = 1 Takt, Dauern in 16teln)
  const hookA = [
    'D5:2! r:1 D5:1 F5:2 A5:3 G5:1 F5:2 E5:2 F5:2',
    'D5:3 C5:1 D5:2 r:2 A4:2 C5:2 D5:4',
    'F5:2 r:1 F5:1 G5:2 A5:3 C6:1 A5:2 G5:2 F5:2',
    'G5:3 F5:1 E5:2 r:2 C5:2 E5:2 G5:4',
    'Bb5:2! r:1 A5:1 G5:2 D5:3 D5:1 G5:2 A5:2 Bb5:2',
    'A5:3 G5:1 F5:2 r:2 D5:2 F5:2 Bb5:4',
    'C6:2! r:1 Bb5:1 A5:2 G5:3 F5:1 G5:2 A5:2 G5:2',
    'E5:4 F5:2 G5:2! r:4 A4:2 C5:2',
  ];
  // Antwort: zweite Hälfte steigt höher und endet offen auf C6
  const hookB = [
    ...hookA.slice(0, 4),
    'Bb5:2! r:1 A5:1 Bb5:2 D6:3 C6:1 Bb5:2 A5:2 G5:2',
    'F5:3 G5:1 F5:2 r:2 D5:2 F5:2 Bb5:4',
    'C6:2! r:1 C6:1 D6:2 C6:3 Bb5:1 A5:2 G5:2 F5:2',
    'E5:2 F5:2 G5:2 E5:2 C6:6! r:2',
  ];
  // Drop II: Verzierungen, Anstieg in die hohe Lage
  const hookC = [
    'D5:2! r:1 D5:1 F5:2 A5:3 G5:1 F5:1 G5:1 A5:2 C6:2',
    'D6:3 C6:1 D6:2 r:2 A5:2 C6:2 D6:4!',
    hookA[2],
    'G5:3 F5:1 E5:2 r:2 C6:2 Bb5:2 G5:4',
    ...hookB.slice(4),
  ];
  const verse = [
    'A4:2 r:2 D5:2 r:2 F5:3 E5:1 D5:2 r:2',
    'D5:2 r:2 F5:2 r:2 D5:4 C5:2 r:2',
    'C5:2 r:2 F5:2 r:2 A5:3 G5:1 F5:2 r:2',
    'E5:6 D5:2 C5:4 r:4',
    'A4:2 r:2 D5:2 r:2 F5:3 E5:1 D5:2 r:2',
    'D5:2 r:2 F5:2 r:2 Bb5:4 A5:2 r:2',
    'C5:2 r:2 F5:2 r:2 A5:3 G5:1 F5:2 r:2',
    'G5:4 E5:4 C5:4 D5:4',
  ];
  const tension = [
    'D5:2 D5:2 F5:2 F5:2 G5:2 G5:2 A5:2 A5:2',
    'A5:1! A5:1 A5:1 A5:1 C6:1 C6:1 C6:1 C6:1 D6:1 D6:1 D6:1 D6:1 r:4',
  ];
  // lange, gehaltene Töne (Holds auch in Leicht/Normal)
  const pianoTheme = [
    'D5:10 F5:2 A5:4',
    'G5:2 F5:2 C5:12',
    'E5:10 F5:2 G5:4',
    'A5:4 F5:2 E5:2 D5:8',
  ];
  const phrase = (t: Track, bar: number, lines: string[], o: { v?: number; transpose?: number } = {}): void => {
    lines.forEach((l, i) => t.melody(bar + i, l, o));
  };

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 52, start: 230, decay: 0.42, click: 0.55, drive: 2.3, hold: 0.035 }), { gain: 0.5 });
  k.hits('x...x...x...x...', 0, 40).hits('x...x...x...x...', 48, 80);
  k.clear(s.b(22), s.b(24));
  k.hits('x...x...x...x...', 22, 23).hits('x.x.x.x.xxxxxxxx', 23, 24, { skipLastBeat: true, v: 0.85 });
  k.clear(s.b(54), s.b(56));
  k.hits('x...x...x...x...', 54, 55).hits('x.x.x.x.xxxxxxxx', 55, 56, { skipLastBeat: true, v: 0.85 });
  k.clear(s.b(39) + 2, s.b(40));

  const cl = s.track('clap', 'clap', clap({ decay: 0.22, freq: 1400 }), { gain: 0, fx: { reverb: 0.25, hp: 300 } });
  cl.hits('....x.......x...', 4, 22).hits('....x.......x...', 24, 40).hits('....x.......x...', 56, 76);
  cl.hits('....x.......x.xx', 31, 32).hits('....x.......x.xx', 63, 64);

  const sn = s.track('snare', 'snare', snare({ tone: 0.45, noise: 0.9, decay: 0.16, tune: 200 }), { gain: -1, fx: { reverb: 0.3, hp: 180, volAuto: [[s.b(18), -14], [s.b(23), 0], [s.b(49), 0], [s.b(50), -14], [s.b(55), 0]] } });
  sn.roll(18, 24, { v0: 0.4, v1: 1, stages: [4, 8, 16, 32] });
  sn.roll(50, 56, { v0: 0.4, v1: 1, stages: [4, 8, 16, 32] });
  sn.clear(s.b(24) - 0.5, s.b(24)).clear(s.b(56) - 0.5, s.b(56));
  sn.hits('....x.......x...', 24, 40, { v: 0.55 }).hits('....x.......x...', 56, 72, { v: 0.55 });

  const oh = s.track('openhat', 'hat', hat({ decay: 0.2, cutoff: 9500 }), { gain: -1, pan: 0.15, fx: { sidechain: 0.3 } });
  oh.hits('..x...x...x...x.', 0, 22).hits('..x...x...x...x.', 24, 40).hits('..x...x...x...x.', 48, 54).hits('..x...x...x...x.', 56, 80);
  const ch = s.track('hats', 'hat', hat({ decay: 0.04, cutoff: 10500 }), { gain: -2.5, pan: -0.2 });
  ch.hits('x-x-x-x-x-x-x-xx', 8, 22).hits('xxx-xxx-xxx-xxx-', 24, 40).hits('x-x-x-x-x-x-x-xx', 48, 54).hits('xxx-xxx-xxx-xxx-', 56, 72).hits('x-x-x-x-x-x-x-x-', 72, 78);
  const sh = s.track('shaker', 'perc', shaker({ decay: 0.06, freq: 7500 }), { gain: -4, pan: 0.35 });
  sh.hits('-o-o-o-o-o-o-o-o', 16, 22).hits('-o-o-o-o-o-o-o-o', 24, 40).hits('-o-o-o-o-o-o-o-o', 56, 72);
  const ride = s.track('ride', 'hat', cymbal({ ride: true, decay: 0.6, cutoff: 7000 }), { gain: -3, pan: -0.3 });
  ride.hits('..x...x...x...x.', 64, 72);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.6 }), { gain: 0.5, fx: { reverb: 0.3 } });
  for (const b of [8, 24, 32, 56, 64, 72]) cr.add(s.b(b), 1, 60, b === 24 || b === 56 ? 1 : 0.8);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: 0 });
  rc.add(s.b(22), 8, 60, 0.9).add(s.b(38), 8, 60, 0.7).add(s.b(54), 8, 60, 0.95);
  const rs = s.track('riser', 'fx', riser({ from: 300, to: 10000, tone: 0.45 }), { gain: -2, fx: { reverb: 0.3, width: 1.4 } });
  rs.add(s.b(16), 32, 62, 0.95).add(s.b(48), 32, 62, 1);
  const im = s.track('impact', 'fx', impact({ tune: 40, decay: 2.8 }), { gain: 2.5, fx: { reverb: 0.45 } });
  im.add(s.b(24), 1, 60, 1).add(s.b(56), 1, 60, 1);

  // ---------------- Bass
  const sub = s.track('sub', 'bass', subBass({ harm: 0.3, release: 0.03 }), { gain: 0, fx: { sidechain: 0.7, scRelease: 0.45 } });
  sub.bass(8, 16, prog, 'r_______r___r___', { octave: 2 });
  sub.bass(16, 22, prog, '..r_..r_..r_..r_', { octave: 2 });
  sub.bass(24, 40, dropProg, '..r_..r_..r_..r_', { octave: 2 });
  sub.bass(56, 72, dropProg, '..r_..r_..r_..r_', { octave: 2 });
  sub.bass(72, 76, prog, '..r_..r_..r_..r_', { octave: 2 });
  const sb = s.track('sawbass', 'bass', sawBass({ cutoff: 420, env: 1600, decay: 0.12, q: 1.4, sub: 0, drive: 1.8 }), { gain: -5, fx: { hp: 90, sidechain: 0.7, scRelease: 0.4 } });
  sb.bass(24, 40, dropProg, '..r...o...r...o.', { octave: 2 });
  sb.bass(56, 72, dropProg, '..r...o...r...o.', { octave: 2 });

  // ---------------- Akkorde
  const chd = s.track('chords', 'chords', supersaw({ voices: 7, detune: 0.2, cutoff: 3200, env: 1500, decay: 0.5, sustain: 0.85, attack: 0.01, release: 0.25 }), {
    gain: 0,
    fx: { hp: 200, sidechain: 0.8, scRelease: 0.55, reverb: 0.25, width: 1.3 },
  });
  chd.chords(24, 40, dropProg, { lo: 57, hi: 77, size: 4, v: 0.8 });
  chd.chords(56, 72, dropProg, { lo: 57, hi: 77, size: 4, v: 0.8 });

  const pl = s.track('pluckchords', 'chords', pluck({ cutoff: 700, env: 4200, decay: 0.1, ampDecay: 0.3, q: 1.2 }), {
    gain: -1,
    fx: { hp: 250, delay: 0.25, reverb: 0.2, sidechain: 0.35, autoLp: [[0, 900], [s.b(8), 3500], [s.b(16), 3500], [s.b(24), 12000]] },
  });
  pl.chords(0, 16, prog, { rhythm: '..x..x..x..x.x..', lo: 60, hi: 79, size: 3, v: 0.75 });
  pl.chords(72, 80, prog, { rhythm: '..x..x..x..x.x..', lo: 60, hi: 79, size: 3, v: 0.7 });

  // ---------------- Pluck-Lead (Strophe, Aufbau)
  const pk = s.track('pluck', 'lead', pluck({ cutoff: 800, env: 5200, decay: 0.16, ampDecay: 0.45, q: 1.6 }), {
    gain: -0.5,
    fx: { hp: 220, delay: 0.3, reverb: 0.22, sidechain: 0.3, autoLp: [[s.b(8), 2500], [s.b(16), 3000], [s.b(23), 14000], [s.b(48), 2500], [s.b(55), 14000]] },
  });
  phrase(pk, 8, verse);
  phrase(pk, 16, hookA.slice(0, 4));
  phrase(pk, 20, hookA.slice(0, 2));
  phrase(pk, 22, tension);
  phrase(pk, 48, hookA.slice(0, 4));
  phrase(pk, 52, hookA.slice(4, 6));
  phrase(pk, 54, tension);
  phrase(pk, 72, verse.slice(0, 4), { v: 0.7 });
  pk.melody(76, 'D5:16', { v: 0.6 });

  // ---------------- Supersaw-Lead (Drops)
  const leadSynth = supersaw({ voices: 9, detune: 0.3, cutoff: 5200, env: 5000, decay: 0.22, sustain: 0.78, release: 0.22, spread: 0.95 });
  const ld = s.track('lead', 'lead', leadSynth, { gain: 0.5, fx: { hp: 180, reverb: 0.25, delay: 0.14, sidechain: 0.3, eq: [{ type: 'highshelf', f: 6000, g: 2.5 }] } });
  phrase(ld, 24, hookA);
  phrase(ld, 32, hookB);
  phrase(ld, 56, hookA);
  phrase(ld, 64, hookC);
  const hi = s.track('leadhi', 'lead', supersaw({ voices: 7, detune: 0.25, cutoff: 7000, env: 3000, decay: 0.2, sustain: 0.7, release: 0.2, octave: 1 }), {
    gain: -7,
    chart: { weight: 0 },
    fx: { hp: 600, reverb: 0.3, sidechain: 0.3, width: 1.4 },
  });
  phrase(hi, 32, hookB, { v: 0.7 });
  phrase(hi, 56, hookA, { v: 0.7 });
  phrase(hi, 64, hookC, { v: 0.75 });
  const pd2 = s.track('leadpluck', 'lead', pluck({ cutoff: 1500, env: 6000, decay: 0.08, ampDecay: 0.2, q: 1 }), { gain: -7, chart: { weight: 0 }, fx: { hp: 400, sidechain: 0.2 } });
  phrase(pd2, 24, hookA, { transpose: 12, v: 0.7 });
  phrase(pd2, 32, hookB, { transpose: 12, v: 0.7 });
  phrase(pd2, 56, hookA, { transpose: 12, v: 0.7 });
  phrase(pd2, 64, hookC, { transpose: 12, v: 0.7 });

  // ---------------- Breakdown: Klavier + Fläche
  const pnoMel = s.track('piano', 'keys', piano({ bright: 1.2, decay: 3 }), { gain: 2.5, chart: { weight: 1 }, fx: { reverb: 0.35, delay: 0.15, hp: 150 } });
  phrase(pnoMel, 40, pianoTheme, { v: 0.8 });
  phrase(pnoMel, 44, pianoTheme, { v: 0.85, transpose: 12 });
  const pno = s.track('pianochords', 'keys', piano({ bright: 0.9, decay: 3.2 }), { gain: -2, chart: { weight: 0.3 }, fx: { reverb: 0.35, hp: 120 } });
  pno.chords(40, 44, breakProg, { rhythm: 'x_______x_______', lo: 50, hi: 70, size: 4, v: 0.65 });
  pno.chords(44, 48, breakProg, { rhythm: 'x_x_x_x_x_x_x_x_', lo: 50, hi: 70, size: 4, v: 0.6 });
  const pd = s.track('pad', 'pad', pad({ cutoff: 2200, attack: 1.2, release: 2.5, detune: 0.14, voices: 6 }), { gain: 0, fx: { reverb: 0.45, chorus: { mix: 0.4 }, hp: 160, width: 1.3 } });
  pd.chords(40, 48, breakProg, { lo: 55, hi: 79, size: 4, v: 0.6 });
  pd.chords(48, 56, ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'C*2'], { lo: 55, hi: 79, size: 4, v: 0.6 });
  pd.chords(16, 24, prog, { lo: 55, hi: 79, size: 4, v: 0.45 });
  return s;
}

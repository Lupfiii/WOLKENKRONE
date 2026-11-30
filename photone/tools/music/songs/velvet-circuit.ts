// Velvet Circuit – Deep House, 124 BPM, A-Moll. Eigenkomposition PHOTONE Studio (CC0).
import { Song } from '../song';
import { clap, cymbal, hat, kick, organ, pad, piano, pluck, reverseCymbal, rim, riser, shaker, subBass, vox, impact } from '../instruments';

export default function compose(): Song {
  const s = new Song(
    {
      id: 'velvet-circuit',
      title: 'Velvet Circuit',
      artist: 'Satin Arcade',
      genre: 'House',
      blurb: 'Samtige Pianoakkorde, ein rollender Bass und Vocal-Chops für die erste Nacht in der Stadt.',
      palette: ['#ff4f9a', '#6c3bff', '#ffd36e'],
      cover: { motif: 'rings', seed: 124 },
      unlockLevel: 0,
      previewBar: 40,
      levels: [2, 4, 7, 10],
    },
    { bpm: 124, bars: 80, seed: 124, lufs: -10.5 },
  );
  s.section('Intro', 0, 0.25).section('Groove', 8, 0.45).section('Strophe', 16, 0.55).section('Break', 32, 0.3).section('Drop', 40, 1).section('Bridge', 56, 0.5).section('Drop II', 64, 0.95).section('Outro', 76, 0.3);
  s.reverb({ decay: 2.2, damp: 6000, predelayMs: 22 });
  s.delay({ beats: 0.75, feedback: 0.35 });

  const prog = ['Am7', 'Dm9', 'G6', 'Cmaj7'];
  const progBreak = ['Fmaj7', 'G6', 'Am7', 'Am7'];

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 48, start: 190, decay: 0.38, click: 0.35, drive: 1.5 }), { gain: 0 });
  k.hits('x...x...x...x...', 0, 32).hits('x...x...x...x...', 40, 56).hits('x...x...x...x...', 56, 76).hits('x...x...x...x...', 76, 80);
  k.clear(s.b(39) + 2, s.b(40)); // Pause vor dem Drop

  const cl = s.track('clap', 'clap', clap({ decay: 0.2 }), { gain: 0, fx: { reverb: 0.22, hp: 300 } });
  cl.hits('....x.......x...', 8, 32).hits('....x.......x...', 40, 76);
  cl.roll(38, 40, { v0: 0.25, v1: 0.9, stages: [8, 16] });

  const oh = s.track('openhat', 'hat', hat({ decay: 0.2, cutoff: 9000 }), { gain: -1, pan: 0.15, fx: { sidechain: 0.3 } });
  oh.hits('..x...x...x...x.', 8, 32).hits('..x...x...x...x.', 40, 56).hits('..x...x...x...x.', 64, 76);

  const ch = s.track('hats', 'hat', hat({ decay: 0.045, cutoff: 9500 }), { gain: -2, pan: -0.2 });
  ch.hits('x-o-x-o-x-o-x-oo', 0, 32).hits('x-o-x-o-x-o-x-oo', 40, 80);

  const sh = s.track('shaker', 'perc', shaker({ decay: 0.06 }), { gain: -4, pan: 0.35 });
  sh.hits('-o-o-o-o-o-o-o-o', 16, 32).hits('-o-o-o-o-o-o-o-o', 40, 76);

  const rm = s.track('rim', 'perc', rim({ freq: 1650 }), { gain: -3, fx: { delay: 0.25, reverb: 0.1 } });
  rm.hits('...x..x....x.x..', 16, 32).hits('...x..x....x.x..', 56, 64);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.2 }), { gain: 0, fx: { reverb: 0.2 } });
  for (const b of [8, 16, 40, 48, 64, 72]) cr.add(s.b(b), 1, 60, 0.85);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: 0 });
  rc.add(s.b(38), 8, 60, 0.9).add(s.b(62), 8, 60, 0.8);
  const rs = s.track('riser', 'fx', riser({ from: 250, to: 8000 }), { gain: 0, fx: { reverb: 0.3 } });
  rs.add(s.b(36), 16, 57, 0.9);
  const im = s.track('impact', 'fx', impact({ tune: 44 }), { gain: 2, fx: { reverb: 0.35 } });
  im.add(s.b(40), 1, 60, 1).add(s.b(64), 1, 60, 0.8);

  // ---------------- Bass
  const bass = s.track('bass', 'bass', subBass({ harm: 0.35, release: 0.03 }), { gain: 0, fx: { sidechain: 0.55, scRelease: 0.45 } });
  const bassPat = 'r_..r_.r..r_.o.5';
  bass.bass(8, 32, prog, bassPat, { octave: 2 }).bass(40, 76, prog, bassPat, { octave: 2 });
  const org = s.track('organbass', 'bass', organ({ bars: [0.2, 1, 0.3, 0.5, 0.2, 0.1, 0], click: 0.2 }), { gain: -7, fx: { sidechain: 0.5, lp: 2400 } });
  org.bass(40, 56, prog, 'r_..r_.r..r_.o.5', { octave: 3, v: 0.7 }).bass(64, 76, prog, 'r_..r_.r..r_.o.5', { octave: 3, v: 0.7 });

  // ---------------- Harmonie
  const pno = s.track('piano', 'keys', piano({ bright: 1.15, decay: 2.4 }), {
    gain: 0,
    fx: { reverb: 0.25, delay: 0.12, sidechain: 0.35, eq: [{ type: 'highpass', f: 160 }, { type: 'peak', f: 2600, q: 1, g: 2 }], autoLp: [[0, 600], [s.b(8), 1600], [s.b(15), 7000], [s.b(16), 16000]] },
  });
  const stab = '..x..x...x..x...';
  pno.chords(0, 32, prog, { rhythm: stab, lo: 57, hi: 79, size: 4, v: 0.75, gap: 0.12 });
  pno.chords(32, 40, progBreak, { rhythm: 'x_______x_______', lo: 57, hi: 81, size: 4, v: 0.7 });
  pno.chords(40, 56, prog, { rhythm: 'x..x..x...x..x..', lo: 57, hi: 79, size: 4, v: 0.8, gap: 0.1 });
  pno.chords(64, 80, prog, { rhythm: 'x..x..x...x..x..', lo: 57, hi: 79, size: 4, v: 0.8, gap: 0.1 });

  const pd = s.track('pad', 'pad', pad({ cutoff: 1500, attack: 1.2, release: 2 }), { gain: 0, fx: { reverb: 0.4, chorus: { mix: 0.4 }, sidechain: 0.4 } });
  pd.chords(16, 40, [...prog], { lo: 52, hi: 76, size: 4, v: 0.6 });
  pd.chords(56, 64, prog, { lo: 52, hi: 76, size: 4, v: 0.55 });

  // ---------------- Vocal-Chops (Formant-Stimme)
  const vx = s.track('vox', 'vocal', vox({ vibrato: 0.2, breath: 0.05 }), { gain: 0, pan: 0.05, fx: { reverb: 0.3, delay: 0.25, hp: 250, sidechain: 0.25 } });
  const hook = 'E5:2@o r:2 E5:2@o G5:4@oa r:2 A5:2@a r:2';
  const hook2 = 'G5:2@a r:2 E5:2@o D5:4@oa r:2 C5:2@a r:2';
  for (let bar = 16; bar < 32; bar += 2) {
    vx.melody(bar, hook);
    vx.melody(bar + 1, hook2);
  }
  // Break: langgezogene Linie
  vx.melody(32, 'A5:8@a G5:4@ao E5:4@o D5:12@oa r:4 C5:8@a D5:4@a E5:4@ao A4:16@a', { v: 0.75 });

  // ---------------- Lead (Pluck) im Drop
  const ld = s.track('lead', 'lead', pluck({ cutoff: 900, env: 5200, decay: 0.14, ampDecay: 0.45, q: 1.6 }), { gain: 1, fx: { reverb: 0.22, delay: 0.3, sidechain: 0.3, hp: 200 } });
  const motif = [
    'E5:2 G5:2 A5:3 G5:1 E5:2 D5:2 C5:2 D5:2',
    'E5:4 r:2 A4:2 C5:2 D5:2 E5:4',
    'G5:2 A5:2 G5:2 E5:2 D5:3 E5:1 G5:2 E5:2',
    'A4:6 r:2 C5:2 D5:2 E5:2 G5:2',
  ];
  const motifB = [
    'C6:2 B5:2 A5:3 G5:1 E5:2 G5:2 A5:2 B5:2',
    'C6:4 r:2 A5:2 G5:2 E5:2 D5:4',
    'E5:2 G5:2 A5:2 C6:2 B5:3 A5:1 G5:2 E5:2',
    'A5:8! r:4 E5:2 G5:2',
  ];
  for (let bar = 40; bar < 56; bar += 4) {
    const m = bar < 48 ? motif : motifB;
    for (let i = 0; i < 4; i++) ld.melody(bar + i, m[i]);
  }
  for (let bar = 64; bar < 76; bar += 4) {
    const m = bar < 68 ? motif : motifB;
    for (let i = 0; i < 4; i++) ld.melody(bar + i, m[i]);
  }
  // Bridge: Pluck-Arpeggio
  const arp = s.track('arp', 'arp', pluck({ cutoff: 700, env: 3500, decay: 0.08, ampDecay: 0.25 }), { gain: -1, pan: -0.1, fx: { delay: 0.35, reverb: 0.2, sidechain: 0.3, hp: 300 } });
  arp.arp(56, 64, prog, { rate: 2, mode: 'updown', octaves: 2, lo: 64, hi: 84, v: 0.7 });
  return s;
}

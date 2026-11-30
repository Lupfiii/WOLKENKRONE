// Pixel Comet – Chiptune, 160 BPM, C-Dur (Bridge a-Moll), Schlussrefrain einen Ganzton höher (D-Dur).
// Eigenkomposition PHOTONE Studio (CC0).
import { Song, type Track } from '../song';
import { chipNoise, chipPulse, chipTri } from '../instruments';
import type { Instrument } from '../instruments';
import { SR } from '../dsp';

function phrase(t: Track, bar: number, bars: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  bars.forEach((src, i) => t.melody(bar + i, src, o));
}

/** 8-Bit-Kick: 4-Bit-Dreieck mit schnellem Tonhöhen-Sweep (wie der Dreieckskanal alter Konsolen). */
function chipKick(o: { from?: number; to?: number; decay?: number } = {}): Instrument {
  const from = o.from ?? 420;
  const to = o.to ?? 46;
  const decay = o.decay ?? 0.17;
  return (out, ev, ctx) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    if (s0 < 0) return;
    const n = Math.min(out.length - s0, Math.round(decay * 1.8 * SR));
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = to + (from - to) * Math.exp(-t / 0.022);
      ph += f / SR;
      if (ph >= 1) ph -= 1;
      const tri = ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph;
      const q = Math.round((tri + 1) * 7.5) / 7.5 - 1;
      const env = Math.round(Math.exp(-t / (decay * 0.45)) * 15) / 15;
      const v = q * env * ev.v * 0.9;
      out.L[s0 + i] += v;
      out.R[s0 + i] += v;
    }
  };
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'pixel-comet',
      title: 'Pixel Comet',
      artist: '8-Bit Comet',
      genre: 'Chiptune',
      blurb: 'Vier Kanäle, ein Komet: heldenhafte Pulsmelodien, sausende Arpeggios und ein Finale einen Ganzton höher.',
      palette: ['#76ff03', '#2962ff', '#ff4081'],
      cover: { motif: 'pixels', seed: 160 },
      unlockLevel: 2,
      previewBar: 32,
      levels: [2, 5, 8, 11],
    },
    { bpm: 160, bars: 104, seed: 160, lufs: -10.5 },
  );
  s.section('Intro', 0, 0.35)
    .section('Strophe', 8, 0.55)
    .section('Pre-Chorus', 24, 0.7)
    .section('Refrain', 32, 1)
    .section('Strophe II', 48, 0.6)
    .section('Bridge', 56, 0.45)
    .section('Bridge II', 64, 0.6)
    .section('Aufstieg', 72, 0.75)
    .section('Finale', 80, 1)
    .section('Outro', 96, 0.45);
  s.reverb({ decay: 1.2, damp: 5000, predelayMs: 10, size: 0.6 });
  s.delay({ beats: 0.75, feedback: 0.3, lp: 5000 });

  // Harmonie (C-Dur, Bridge a-Moll, Finale D-Dur)
  const progIntro = ['C', 'F', 'G', 'G'];
  const progVerse = ['C', 'Em', 'F', 'G'];
  const progPre = ['Dm', 'Em', 'F', 'G'];
  const progChorus = ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'];
  const progBridge = ['Am', 'F', 'Dm', 'E', 'Am', 'F', 'G', 'E'];
  const progBuildD = ['Em', 'F#m', 'G', 'A'];
  const progChorusD = ['G', 'A', 'F#m', 'Bm', 'Em', 'A', 'D', 'D'];
  const progOutroD = ['D', 'G', 'A', 'A', 'G', 'A'];

  // ---------------- Rauschkanal + Dreieck-Kick
  const k = s.track('kick', 'kick', chipKick({ to: 44, decay: 0.2 }), { gain: 2.5 });
  k.hits('x.......x.......', 4, 8, { v: 0.8 });
  k.hits('x.......x.......' + 'x.......x.x.....', 8, 24);
  k.hits('x...x...x...x...', 24, 32);
  k.hits('x.......x.x.....', 32, 48).hits('x.......x.......' + 'x.......x.x.....', 48, 56);
  k.hits('x...............', 56, 64, { v: 0.85 }).hits('x.......x.......', 64, 72);
  k.hits('x...x...x...x...', 72, 80).hits('x.......x.x.....', 80, 96).hits('x.......x.......', 96, 102);
  k.add(s.b(102), 1, 60, 1);
  for (const b of [32, 80]) k.map(b, b + 1, n => (n.b === s.b(b) ? { ...n, accent: true, v: 1 } : n));

  const sn = s.track('snare', 'snare', chipNoise({ decay: 0.16, period: 5 }), { gain: -1, fx: { reverb: 0.12, hp: 220, eq: [{ type: 'peak', f: 3800, q: 0.8, g: -3.5 }] } });
  sn.hits('....x.......x...', 4, 8, { v: 0.75 });
  sn.hits('....x.......x...', 8, 24).hits('....x.......x...', 24, 31);
  sn.hits('....x.......x...' + '....x.......x...' + '....x.......x...' + '....x.......x.xx', 32, 48);
  sn.hits('....x.......x...', 48, 56).hits('........x.......', 56, 64, { v: 0.85 }).hits('....x.......x...', 64, 72);
  sn.hits('....x.......x...', 72, 76);
  sn.hits('....x.......x...' + '....x.......x...' + '....x.......x...' + '....x.......x.xx', 80, 96).hits('....x.......x...', 96, 102);
  sn.roll(31, 32, { v0: 0.5, v1: 1, stages: [16] }).roll(76, 80, { v0: 0.3, v1: 1, stages: [4, 8, 16, 16] });
  sn.clear(s.b(79) + 3.5, s.b(80));

  const hh = s.track('hats', 'hat', chipNoise({ decay: 0.035, period: 1, short: true }), { gain: -2.5, pan: 0.15, fx: { lp: 12000 } });
  hh.hits('x.o.x.o.x.o.x.o.', 0, 8, { v: 0.85 });
  hh.hits('x.o.x.o.x.o.x.o.', 8, 24).hits('x-o-x-o-x-o-x-o-', 24, 32).hits('x-o-x-o-x-o-x-o-', 32, 48);
  hh.hits('x.o.x.o.x.o.x.o.', 48, 56).hits('x...o...x...o...', 56, 64).hits('x.o.x.o.x.o.x.o.', 64, 72);
  hh.hits('x-o-x-o-x-o-x-o-', 72, 80).hits('x-o-x-o-x-o-x-o-', 80, 96).hits('x.o.x.o.x.o.x.o.', 96, 102);

  const cr = s.track('crash', 'cymbal', chipNoise({ decay: 0.9, period: 2 }), { gain: -2, fx: { reverb: 0.2 } });
  for (const b of [8, 32, 40, 56, 80, 88, 96]) cr.add(s.b(b), 1, 60, 0.85);
  cr.add(s.b(102), 1, 60, 1);

  // ---------------- Dreieck-Bass
  const bs = s.track('bass', 'bass', chipTri(), { gain: 0 });
  const octBass = 'r_o_r_o_r_o_r_o_';
  bs.bass(4, 8, progIntro, 'r_______r_______', { octave: 2 });
  bs.bass(8, 24, progVerse, octBass, { octave: 2 });
  bs.bass(24, 32, progPre, 'r_r_o_r_r_o_r_o_', { octave: 2 });
  bs.bass(32, 48, progChorus, 'r_r_o_r_r_o_5_o_', { octave: 2 });
  bs.bass(48, 56, progVerse, octBass, { octave: 2 });
  bs.bass(56, 64, progBridge, 'r_______r___5___', { octave: 2 });
  bs.bass(64, 72, progBridge, 'r_o_r_o_r_o_5_o_', { octave: 2 });
  bs.bass(72, 80, progBuildD, 'r_r_o_r_r_o_r_o_', { octave: 2 });
  bs.bass(80, 96, progChorusD, 'r_r_o_r_r_o_5_o_', { octave: 2 });
  bs.bass(96, 102, progOutroD, octBass, { octave: 2 });
  bs.add(s.b(102), 6, 'D2', 0.95);

  // ---------------- Zweiter Pulskanal: schnelle Arpeggios
  const ar = s.track('arp', 'arp', chipPulse({ duty: 0.125, vibrato: 0, decay: 0.06, sustain: 0.35 }), { gain: -0.5, pan: -0.15, fx: { delay: 0.12, lp: 6500, eq: [{ type: 'peak', f: 3200, q: 0.9, g: -2.5 }] } });
  ar.arp(0, 8, progIntro, { rate: 1, mode: 'up', octaves: 2, lo: 60, hi: 76, v: 0.8 });
  ar.arp(8, 24, progVerse, { rate: 1, mode: 'updown', octaves: 2, lo: 60, hi: 76, v: 0.75 });
  ar.arp(24, 32, progPre, { rate: 1, mode: 'up', octaves: 2, lo: 62, hi: 79, v: 0.8 });
  ar.arp(32, 48, progChorus, { rate: 1, mode: 'up', octaves: 2, lo: 60, hi: 79, v: 0.85, accentEvery: 4 });
  ar.arp(48, 56, progVerse, { rate: 1, mode: 'updown', octaves: 2, lo: 60, hi: 76, v: 0.75 });
  ar.arp(56, 64, progBridge, { rate: 2, mode: 'updown', octaves: 2, lo: 57, hi: 76, v: 0.7 });
  ar.arp(64, 72, progBridge, { rate: 1, mode: 'updown', octaves: 2, lo: 57, hi: 76, v: 0.75 });
  ar.arp(72, 80, progBuildD, { rate: 1, mode: 'up', octaves: 2, lo: 62, hi: 81, v: 0.8 });
  ar.arp(80, 96, progChorusD, { rate: 1, mode: 'up', octaves: 2, lo: 62, hi: 81, v: 0.85, accentEvery: 4 });
  ar.arp(96, 102, progOutroD, { rate: 1, mode: 'up', octaves: 2, lo: 62, hi: 81, v: 0.75 });
  ar.add(s.b(102), 6, 'A5', 0.7).add(s.b(102), 6, 'F#5', 0.7);

  // ---------------- Lead-Kanäle (drei Duty-Cycles)
  const leadV = s.track('lead25', 'lead', chipPulse({ duty: 0.25, vibrato: 0.12, decay: 0.2, sustain: 0.7 }), { gain: 0, fx: { delay: 0.18, reverb: 0.1, lp: 6500, eq: [{ type: 'peak', f: 3000, q: 0.9, g: -2 }] } });
  const leadC = s.track('lead50', 'lead', chipPulse({ duty: 0.5, vibrato: 0.18, decay: 0.3, sustain: 0.75 }), { gain: 0, fx: { delay: 0.2, reverb: 0.12, lp: 6000, eq: [{ type: 'peak', f: 3000, q: 0.9, g: -2 }] } });
  const leadB = s.track('lead12', 'lead', chipPulse({ duty: 0.125, vibrato: 0.22, decay: 0.3, sustain: 0.7 }), { gain: 0, fx: { delay: 0.3, reverb: 0.15, lp: 7000, eq: [{ type: 'peak', f: 3000, q: 0.9, g: -2 }] } });

  const fanfare = [
    'G4:2 C5:2 E5:2 G5:6 E5:2 G5:2',
    'A5:4 F5:2 A5:2 C6:8',
    'B5:2 A5:2 G5:2 D5:2 G5:4 B5:4',
    'D6:12! r:4',
  ];
  phrase(leadC, 4, fanfare);

  const verseA = [
    'E5:2 r:2 E5:2 G5:2 C5:4 D5:2 E5:2',
    'B4:2 E5:2 G5:2 B5:4 A5:2 G5:2 E5:2',
    'F5:2 r:2 A5:2 F5:2 C5:4 F5:2 A5:2',
    'G5:8 r:4 D5:2 F5:2',
    'E5:2 r:2 E5:2 G5:2 C6:4 B5:2 G5:2',
    'B5:4 G5:2 E5:2 G5:4 r:4',
    'A5:4 F5:2 A5:2 C6:4 A5:4',
    'G5:2 F5:2 D5:2 B4:2 G4:8',
  ];
  const verseB = [
    'C5:2 E5:2 G5:2 C6:2 r:2 G5:2 E5:4',
    'E5:2 G5:2 B5:2 E6:2 r:2 B5:2 G5:4',
    'F5:2 A5:2 C6:2 F6:2 r:2 C6:2 A5:4',
    'G5:4 A5:4 B5:4 D6:4',
    'E6:6 D6:2 C6:4 G5:4',
    'B5:6 A5:2 G5:4 E5:4',
    'F5:4 A5:4 C6:4 A5:4',
    'B5:8 r:4 G5:2 B5:2',
  ];
  phrase(leadV, 8, [...verseA, ...verseB]);
  const pre = [
    'D5:2 F5:2 A5:2 r:2 A5:2 G5:2 F5:4',
    'E5:2 G5:2 B5:2 r:2 B5:2 A5:2 G5:4',
    'F5:2 A5:2 C6:2 r:2 C6:2 B5:2 A5:4',
    'G5:2 B5:2 D6:2 r:2 D6:8',
    'A5:4 F5:4 D6:4 A5:4',
    'B5:4 G5:4 E6:4 B5:4',
    'C6:4 A5:4 F6:4 C6:4',
    'D6:4 E6:4 F6:4 G6:4!',
  ];
  phrase(leadV, 24, pre);

  const chorus = [
    'A5:6! G5:2 A5:2 C6:2 F5:4',
    'G5:6 F5:2 G5:2 B5:2 D5:4',
    'E5:4 G5:4 B5:4 E6:4',
    'C6:8 B5:4 A5:4',
    'A5:6! G5:2 A5:2 D6:2 F5:4',
    'G5:4 B5:4 D6:4 F6:4',
    'E6:12! r:2 D6:2',
    'C6:4 G5:2 E5:2 C5:8',
    'A5:6! G5:2 A5:2 C6:2 F6:4',
    'D6:6 C6:2 B5:2 C6:2 D6:4',
    'E6:4 D6:4 B5:4 G5:4',
    'A5:8 C6:4 E6:4',
    'F6:6! E6:2 D6:2 C6:2 A5:4',
    'B5:4 D6:4 G6:8!',
    'E6:8! D6:2 C6:2 D6:4',
    'C6:12 r:4',
  ];
  phrase(leadC, 32, chorus);

  // Strophe II: dünner 12,5-%-Puls, Motiv variiert
  phrase(leadB, 48, [
    'E5:2 r:2 E5:2 G5:2 C6:4 B5:2 C6:2',
    'B5:2 G5:2 E5:2 G5:2 B5:4 r:4',
    'A5:2 r:2 A5:2 C6:2 F6:4 E6:2 C6:2',
    'D6:8 r:4 B5:2 D6:2',
    'E6:2 r:2 D6:2 C6:2 G5:4 E5:2 G5:2',
    'B5:4 G5:2 E5:2 B4:4 r:4',
    'C6:4 A5:2 F5:2 A5:4 C6:4',
    'B5:2 A5:2 G5:2 F5:2 E5:4 D5:4',
  ]);
  // Bridge (a-Moll)
  phrase(leadB, 56, [
    'A4:4 C5:4 E5:6 D5:2',
    'C5:4 A4:4 F4:8',
    'D5:4 F5:4 A5:6 G5:2',
    'G#5:12 r:4',
    'A5:4 G5:2 E5:2 C5:4 E5:4',
    'F5:6 E5:2 C5:4 A4:4',
    'B4:4 D5:4 G5:4 B5:4',
    'B5:8 G#5:4 E5:4',
  ]);
  phrase(leadV, 64, [
    'E6:4 C6:4 A5:6 B5:2',
    'C6:4 A5:4 F5:8',
    'F5:4 A5:4 D6:6 C6:2',
    'B5:12 r:4',
    'C6:4 B5:2 A5:2 E5:4 A5:4',
    'A5:6 G5:2 F5:4 C5:4',
    'D5:4 G5:4 B5:4 D6:4',
    'E6:8! D6:4 B5:4',
  ]);
  // Aufstieg: Pre-Chorus einen Ganzton höher -> D-Dur
  phrase(leadV, 72, pre, { transpose: 2 });
  // Finale in D-Dur
  phrase(leadC, 80, chorus, { transpose: 2 });
  // Outro: Fanfare in D, Schlussakkord
  phrase(leadC, 96, fanfare, { transpose: 2 });
  phrase(leadC, 100, ['G5:2 B5:2 D6:2 G6:6 F#6:2 E6:2', 'E6:4 C#6:4 A5:4 C#6:4']);
  leadC.add(s.b(102), 6, 'D6', 0.95, { accent: true });
  return s;
}

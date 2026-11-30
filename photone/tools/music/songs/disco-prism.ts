// Disco Prism – Nu-Disco/Funk, 118 BPM, G-Dorisch. Eigenkomposition PHOTONE Studio (CC0).
// Oktavspringender Disco-Bass, gedämpfte Sechzehntel-Funkgitarre (Karplus-Strong) rechts,
// Single-Note-„Pecking“ links, Streicher-Stabs und -Läufe, Clav, Claps, offene Hi-Hats auf den Offbeats,
// Formant-Gesang als Hook und ein Square-Synth-Riff für Intro/Breakdown/Outro.
import { Song, type Track } from '../song';
import { clap, cymbal, hat, impact, kick, pad, pluck, pluckString, reverseCymbal, riser, sawBass, shaker, snare, squareLead, tom, vox, fmEP } from '../instruments';
import { voiceLead } from '../theory';

// ---------------------------------------------------------------- Helfer

function sing(t: Track, bar: number, lines: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  lines.forEach((line, i) => {
    const sum = line.trim().split(/\s+/).reduce((a, tok) => a + parseFloat(tok.split(':')[1]), 0);
    if (Math.abs(sum - 16) > 1e-6) throw new Error(`disco-prism: Takt ${bar + i} hat ${sum}/16: ${line}`);
    t.melody(bar + i, line, o);
  });
}

/**
 * Funk-Gitarren-Chops über eine Akkordfolge (ein Akkord je Takt, zyklisch), Pattern in Sechzehnteln:
 *   X = Akzent-Anschlag, x = Anschlag, o = leiser Anschlag, - = abgedämpfter „Scratch“ (Ghost), . = Pause.
 */
function chop(t: Track, bpb: number, from: number, to: number, prog: string[], pat: string, o: { lo: number; hi: number; size?: number; v?: number; len?: number }): void {
  const steps = pat.replace(/\s+/g, '');
  let prev: number[] | null = null;
  const vm = o.v ?? 1;
  for (let bar = from; bar < to; bar++) {
    const voicing = voiceLead(prog[(bar - from) % prog.length], prev, o.lo, o.hi, o.size ?? 3);
    prev = voicing;
    for (let st = 0; st < 16; st++) {
      const c = steps[((bar - from) * 16 + st) % steps.length];
      if (!c || c === '.') continue;
      const b = bar * bpb + st * 0.25;
      if (c === '-') {
        voicing.forEach((p, i) => t.add(b + i * 0.004, 0.08, p, 0.42 * vm, { tag: 'mute' }));
      } else {
        const v = (c === 'X' ? 1 : c === 'x' ? 0.86 : 0.66) * vm;
        voicing.forEach((p, i) => t.add(b + i * 0.005, o.len ?? 0.18, p, v, c === 'X' && i === 0 ? { accent: true } : {}));
      }
    }
  }
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'disco-prism',
      title: 'Disco Prism',
      artist: 'Glitter Physics',
      genre: 'Nu-Disco',
      blurb: 'Spiegelkugel an, Bass springt in Oktaven, Gitarre zirpt in Sechzehnteln – Funk mit Streicher-Glitzer.',
      palette: ['#ffd740', '#d500f9', '#00e676'],
      cover: { motif: 'orbit', seed: 118 },
      unlockLevel: 5,
      previewBar: 28,
      levels: [3, 5, 8, 11],
    },
    { bpm: 118, bars: 76, seed: 118, lufs: -10.5, tail: 3 },
  );
  const bpb = 4;
  s.section('Intro', 0, 0.4)
    .section('Strophe', 8, 0.55)
    .section('Pre-Chorus', 24, 0.7)
    .section('Refrain', 28, 0.9)
    .section('Breakdown', 44, 0.45)
    .section('Build', 52, 0.7)
    .section('Finale', 56, 1)
    .section('Outro', 72, 0.5);
  s.reverb({ decay: 1.9, damp: 6500, predelayMs: 18 });
  s.delay({ beats: 0.75, feedback: 0.3 });

  const vamp = ['Gm7', 'C9'];
  const pre = ['Am7', 'Bbmaj7', 'C9', 'D7sus4'];
  const chorus = ['Bbmaj7', 'C9', 'Am7', 'Dm7'];

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 52, start: 190, decay: 0.32, click: 0.4, drive: 1.6 }), { gain: 0 });
  k.hits('x...x...x...x...', 0, 44).hits('x...x...x...x...', 48, 75);
  k.add(s.b(75), 1, 60, 1, { accent: true });
  for (const [a, b] of [[8, 24]]) k.map(a, b, n => ({ ...n, v: n.v * 0.88 }));

  const cl = s.track('clap', 'clap', clap({ decay: 0.2, freq: 1300 }), { gain: 0, fx: { reverb: 0.2, hp: 350 } });
  cl.hits('....x.......x...', 4, 44).hits('....x.......x...', 48, 75);
  cl.roll(55, 56, { v0: 0.4, v1: 0.95, stages: [8, 16] });
  cl.add(s.b(75), 1, 60, 1);
  for (const b of [28, 56]) cl.map(b, b + 1, n => ({ ...n, accent: true }));
  const sn = s.track('snare', 'snare', snare({ tune: 205, tone: 0.6, decay: 0.16, snap: 0.7 }), { gain: -4, fx: { reverb: 0.15 } });
  sn.hits('....x.......x...', 8, 44).hits('....x.......x...', 48, 75);
  sn.roll(27, 28, { v0: 0.3, v1: 0.8, stages: [8, 16] });

  const oh = s.track('openhat', 'hat', hat({ decay: 0.2, cutoff: 8500 }), { gain: 0, pan: 0.15 });
  oh.hits('..x...x...x...x.', 0, 44).hits('..x...x...x...x.', 48, 75);
  const ch = s.track('hats', 'hat', hat({ decay: 0.035, cutoff: 10000 }), { gain: -3, pan: -0.25 });
  ch.hits('x-.-x-.-x-.-x-.-', 0, 44).hits('x-.-x-.-x-.-x-.-', 48, 75);
  const tb = s.track('tambourine', 'perc', shaker({ decay: 0.08, freq: 7500 }), { gain: -2, pan: 0.4 });
  tb.hits('-o-x-o-x-o-x-o-x', 28, 44).hits('-o-x-o-x-o-x-o-x', 56, 72);

  const tm = s.track('toms', 'perc', tom({ decay: 0.32 }), { gain: 1, fx: { reverb: 0.25 } });
  const fill = (bar: number): void => {
    const p = [57, 57, 52, 52, 48, 48, 45, 45];
    for (let i = 0; i < 8; i++) tm.add(s.b(bar) + 2 + i * 0.25, 0.25, p[i], 0.75 + i * 0.03, { pan: 0.45 - i * 0.12 });
  };
  fill(7);
  fill(43);
  fill(71);

  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.2 }), { gain: -1, fx: { reverb: 0.2 } });
  for (const b of [8, 24, 28, 36, 44, 48, 56, 64, 72, 75]) cr.add(s.b(b), 1, 60, b === 28 || b === 56 ? 1 : 0.8);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: -1 });
  rc.add(s.b(26), 8, 60, 0.85).add(s.b(54), 8, 60, 0.9);
  const rs = s.track('riser', 'fx', riser({ from: 300, to: 8000, tone: 0.2 }), { gain: -3, fx: { reverb: 0.3 } });
  rs.add(s.b(52), 16, 60, 0.85);
  const im = s.track('impact', 'fx', impact({ tune: 49, decay: 1.8 }), { gain: -1, fx: { reverb: 0.3 } });
  im.add(s.b(28), 1, 60, 0.8).add(s.b(56), 1, 60, 0.95);

  // ---------------- Bass (Oktavsprünge)
  const bass = s.track('bass', 'bass', sawBass({ square: true, cutoff: 360, env: 1500, decay: 0.09, q: 1.6, sub: 0.8, drive: 1.6, detune: 0.04 }), {
    gain: 0,
    fx: { sidechain: 0.2, scRelease: 0.25, eq: [{ type: 'peak', f: 900, q: 1, g: 1.5 }, { type: 'lowshelf', f: 90, q: 0.7, g: 2.5 }] },
  });
  bass.bass(0, 8, vamp, 'r.o.r.o.r.o.r.o. r.o.r.o.r.oor.ob', { octave: 2 });
  bass.bass(8, 24, vamp, 'r.o.r.o.r.o.r.o. r.o.r.o.r.oor.ob', { octave: 2, v: 0.76 });
  bass.bass(24, 28, pre, 'r.o.r.o.r.o.r.o.', { octave: 2 });
  bass.bass(28, 44, chorus, 'r.o.r.o.r.o.rbo.', { octave: 2 });
  bass.bass(44, 48, vamp, 'r__.......r.o...', { octave: 2, v: 0.85 });
  bass.bass(48, 52, vamp, 'r.o.r.o.r.o.r.o. r.o.r.o.r.oor.ob', { octave: 2 });
  bass.bass(52, 56, pre, 'r.o.r.o.r.o.r.o.', { octave: 2 });
  bass.bass(56, 72, chorus, 'r.o.r.o.r.o.rbo.', { octave: 2 });
  bass.bass(72, 75, vamp, 'r.o.r.o.r.o.r.o. r.o.r.o.r.oor.ob', { octave: 2 });
  bass.add(s.b(75), 2, 'G1', 1);
  bass.clear(s.b(27) + 3, s.b(28)).clear(s.b(55) + 3, s.b(56));

  // ---------------- Funk-Gitarren (Karplus-Strong)
  const gtr = s.track('funkgtr', 'guitar', pluckString({ bright: 0.85, damp: 0.994, release: 0.03 }), {
    gain: -2.5,
    pan: 0.6,
    fx: { amp: { gain: 2.2, tone: 6500 }, hp: 300, comp: { threshold: -20, ratio: 4 }, eq: [{ type: 'peak', f: 2500, q: 1, g: 2 }] },
  });
  const FUNK = 'X-x-o-x--x-x-ox-';
  chop(gtr, bpb, 0, 8, vamp, FUNK, { lo: 62, hi: 77, size: 3, v: 0.9 });
  chop(gtr, bpb, 8, 24, vamp, FUNK, { lo: 62, hi: 77, size: 3, v: 0.75 });
  chop(gtr, bpb, 24, 28, pre, 'x-x-x-x-x-x-x-x-', { lo: 62, hi: 77, size: 3, v: 0.9 });
  chop(gtr, bpb, 28, 44, chorus, FUNK, { lo: 62, hi: 77, size: 3 });
  chop(gtr, bpb, 44, 52, vamp, FUNK, { lo: 62, hi: 77, size: 3, v: 0.85 });
  chop(gtr, bpb, 52, 56, pre, 'x-x-x-x-x-x-x-x-', { lo: 62, hi: 77, size: 3, v: 0.9 });
  chop(gtr, bpb, 56, 75, chorus, FUNK, { lo: 62, hi: 77, size: 3 });

  const peck = s.track('peckgtr', 'guitar', pluckString({ bright: 0.7, damp: 0.99, mute: true }), {
    gain: -4,
    pan: -0.55,
    fx: { amp: { gain: 1.8, tone: 5500 }, hp: 250, delay: 0.1 },
    chart: { weight: 0.3 },
  });
  peck.hits('x.xx.x.xx.x..x.x', 8, 24, { p: 'D4' });
  peck.hits('x.xx.x.xx.x..x.x', 28, 44, { p: 'F4' });
  peck.hits('x.xx.x.xx.x..x.x', 56, 72, { p: 'F4' });

  // ---------------- Clav & E-Piano
  const clav = s.track('clav', 'keys', pluck({ square: true, cutoff: 1000, env: 4200, decay: 0.05, ampDecay: 0.22, q: 2.4, detune: 0.05 }), {
    gain: -2,
    pan: -0.2,
    fx: { hp: 220, comp: { threshold: -18, ratio: 3 }, reverb: 0.08 },
  });
  clav.chords(8, 24, vamp, { rhythm: '..x..x.x..x..x.x', lo: 60, hi: 76, size: 3, v: 0.65, gap: 0.05 });
  clav.chords(28, 44, chorus, { rhythm: '..x..x.x..x..x.x', lo: 60, hi: 76, size: 3, v: 0.75, gap: 0.05 });
  clav.chords(44, 52, vamp, { rhythm: 'x..x..x.x..x..x.', lo: 60, hi: 76, size: 3, v: 0.82, gap: 0.05 });
  clav.chords(56, 72, chorus, { rhythm: '..x..x.x..x..x.x', lo: 60, hi: 76, size: 3, v: 0.75, gap: 0.05 });

  const ep = s.track('epiano', 'keys', fmEP({ bright: 0.8, decay: 1.8 }), { gain: -3, fx: { reverb: 0.3, chorus: { mix: 0.4 }, hp: 150 } });
  ep.chords(44, 52, vamp, { rhythm: 'x_______x_____x_', lo: 55, hi: 74, size: 4, v: 0.7 });

  // ---------------- Streicher
  const strPad = s.track('strings', 'pad', pad({ cutoff: 3600, attack: 0.25, release: 0.9, voices: 6, detune: 0.12, vibrato: 0.08 }), {
    gain: 0,
    fx: { reverb: 0.35, chorus: { mix: 0.35 }, hp: 300, width: 1.3 },
  });
  strPad.chords(24, 28, pre, { lo: 65, hi: 86, size: 4, v: 0.65 });
  strPad.chords(28, 44, chorus, { lo: 67, hi: 86, size: 4, v: 0.7 });
  strPad.chords(52, 56, pre, { lo: 65, hi: 86, size: 4, v: 0.7 });
  strPad.chords(56, 72, chorus, { lo: 67, hi: 86, size: 4, v: 0.75 });

  const stabs = s.track('stabs', 'chords', pad({ cutoff: 4200, attack: 0.004, release: 0.16, voices: 5, detune: 0.1 }), {
    gain: 0,
    pan: 0.1,
    fx: { reverb: 0.3, hp: 280, sidechain: 0.15, width: 1.2 },
  });
  stabs.chords(4, 8, vamp, { rhythm: 'x_.........x_...', lo: 64, hi: 82, size: 4, v: 0.75 });
  stabs.chords(28, 44, chorus, { rhythm: 'X_....x_..x_....', lo: 64, hi: 84, size: 4, v: 0.8 });
  stabs.chords(48, 52, vamp, { rhythm: 'x_.........x_...', lo: 64, hi: 82, size: 4, v: 0.75 });
  stabs.chords(56, 72, chorus, { rhythm: 'X_....x_..x_....', lo: 64, hi: 84, size: 4, v: 0.85 });
  stabs.chords(75, 76, ['Gm7'], { lo: 64, hi: 82, size: 4, v: 0.9 });
  // Streicher-Lauf (G-Dorisch aufwärts) in den Refrain
  const run = (bar: number): void => {
    ['G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'G5'].forEach((p, i) => stabs.add(s.b(bar) + 2 + i * 0.25, 0.22, p, 0.55 + i * 0.05));
  };
  run(27);
  run(55);

  // ---------------- Synth-Hook (Square-Lead)
  const syn = s.track('synth', 'lead', squareLead({ pw: 0.35, pwm: 0.1, vibrato: 0.14, cutoff: 3600, saw: 0.35, release: 0.08, attack: 0.004 }), {
    gain: 0,
    pan: 0.05,
    fx: { delay: 0.25, reverb: 0.2, hp: 250, chorus: { mix: 0.25 } },
  });
  const HOOK = [
    'D5:2 G5:2 r:2 G5:1 G5:1 Bb5:2 G5:2 F5:2 D5:2',
    'E5:2 G5:3 E5:1 D5:2 C5:2 Bb4:2 C5:4',
    'D5:2 G5:2 r:2 G5:1 G5:1 Bb5:2 C6:2 Bb5:2 G5:2',
    'A5:3 G5:3 E5:2 G5:8!',
  ];
  sing(syn, 4, HOOK, { v: 0.85 });
  sing(syn, 44, [...HOOK, ...HOOK], { v: 0.85 });
  sing(syn, 72, [...HOOK.slice(0, 3), 'G5:16!'], { v: 0.88 });
  syn.map(4, 5, n => (n.b === s.b(4) ? { ...n, accent: true } : n));
  syn.map(44, 45, n => (n.b === s.b(44) ? { ...n, accent: true } : n));

  // ---------------- Gesang
  const vx = s.track('vox', 'vocal', vox({ vibrato: 0.24, breath: 0.05, attack: 0.012, release: 0.1 }), {
    gain: 1,
    fx: { reverb: 0.22, delay: 0.15, hp: 200, eq: [{ type: 'peak', f: 3000, q: 1, g: 2 }], comp: { threshold: -18, ratio: 3 } },
  });
  const VERSE = [
    'r:4 D4:2@o F4:2@e G4:3@a G4:1@a F4:2@e G4:2@o',
    'Bb4:4@a A4:2@e G4:2@o E4:4@e r:4',
    'r:4 D4:2@o F4:2@e G4:2@a Bb4:2@a C5:2@e Bb4:2@a',
    'G4:6@o r:2 E4:2@e F4:2@e G4:4@a',
    'r:2 D5:2@a D5:2@a C5:2@e Bb4:3@a G4:1@o Bb4:2@a C5:2@e',
    'D5:4@o C5:2@e Bb4:2@a G4:8@ao',
    'r:2 Bb4:2@a C5:2@e D5:2@o F5:4@a D5:2@o C5:2@e',
    'E5:6@e D5:2@o C5:4@a r:4',
  ];
  const VERSE2 = [
    VERSE[0],
    'Bb4:4@a C5:2@e Bb4:2@o G4:4@e r:4',
    VERSE[2],
    VERSE[3],
    VERSE[4],
    VERSE[5],
    VERSE[6],
    'E5:4@e F5:4@a G5:8!@ao',
  ];
  const PRE = [
    'r:2 A4:2@a C5:2@e E5:4@a D5:2@o C5:4@a',
    'r:2 Bb4:2@a D5:2@o F5:4@a E5:2@e D5:4@o',
    'r:2 C5:2@a E5:2@e G5:4@a F5:2@e E5:4@e',
    'D5:4@o G5:4@a A5:8!@ao',
  ];
  const CH_A = [
    'F5:2!@i D5:2@o F5:2@i r:2 F5:2@a G5:2@e F5:2@a D5:2@o',
    'E5:4@e C5:2@a D5:2@o r:4 C5:2@a D5:2@o',
    'E5:2@i C5:2@o E5:2@i r:2 E5:2@a G5:2@e E5:2@a C5:2@o',
    'D5:8@ao r:4 A4:2@a C5:2@e',
    'F5:2!@i D5:2@o F5:2@i r:2 A5:4@a G5:2@e F5:2@a',
    'G5:4@e E5:2@a C5:2@o r:2 G5:2@a A5:2@e Bb5:2@a',
    'A5:4!@a G5:2@e E5:2@o r:2 E5:2@e D5:2@o C5:2@a',
    'D5:12@ao r:4',
  ];
  const CH_B = [
    ...CH_A.slice(0, 4),
    CH_A[4],
    CH_A[5],
    'A5:4!@a Bb5:2@e A5:2@o G5:2@e F5:2@a E5:2@e C5:2@o',
    'D5:16@ao',
  ];
  sing(vx, 8, [...VERSE, ...VERSE2], { v: 0.82 });
  sing(vx, 24, PRE, { v: 0.86 });
  sing(vx, 28, [...CH_A, ...CH_B], { v: 0.9 });
  sing(vx, 52, PRE, { v: 0.88 });
  sing(vx, 56, [...CH_A, ...CH_B], { v: 0.94 });

  // Chor-Terzen im Refrain (nur Klangfarbe)
  const bv = s.track('choir', 'vocal', vox({ vibrato: 0.15, breath: 0.08, attack: 0.05, release: 0.25 }), {
    gain: -7,
    pan: -0.1,
    fx: { reverb: 0.4, hp: 300, chorus: { mix: 0.5 }, width: 1.4 },
    chart: { weight: 0.2 },
  });
  bv.chords(28, 44, chorus, { rhythm: 'x_______x_______', lo: 65, hi: 79, size: 3, v: 0.5 });
  bv.chords(56, 72, chorus, { rhythm: 'x_______x_______', lo: 65, hi: 79, size: 3, v: 0.55 });
  return s;
}

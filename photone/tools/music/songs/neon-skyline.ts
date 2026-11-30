// Neon Skyline – Synthwave/Retrowave, 104 BPM, Fis-Moll. Eigenkomposition PHOTONE Studio (CC0).
// Einsteigerfreundlich: gleichmäßiger Four-on-the-floor, Achtel-Arpeggio-Bass, ruhige Lead-Linie mit
// langen Tönen (Holds). Gated-Reverb-Snare (großer Raum, hart abgeschnitten), chorus-breite Flächen,
// blechige Säge-Lead mit Vibrato.
import { Song, type Track } from '../song';
import { cymbal, hat, kick, pad, pluck, reverseCymbal, riser, sawBass, tom, impact } from '../instruments';
import type { Instrument } from '../instruments';
import { Osc, SR, SVF, TAU, adsr, mtof, softclip } from '../dsp';

// ---------------------------------------------------------------- eigene Instrumente

/** 80er-Gated-Reverb-Snare: Körper + Schnarren + dichter Rauschraum, der nach `gate` s abrupt endet. */
function gatedSnare(o: { tune?: number; body?: number; gate?: number; room?: number; color?: number } = {}): Instrument {
  const tune = o.tune ?? 185;
  const body = o.body ?? 0.8;
  const gate = o.gate ?? 0.3;
  const roomAmt = o.room ?? 0.9;
  const color = o.color ?? 3800;
  return (out, ev, ctx) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const n = Math.min(out.length - s0, Math.round((gate + 0.04) * SR));
    if (n <= 0) return;
    const rng = ctx.rng;
    const bpL = new SVF(), bpR = new SVF(), rmL = new SVF(), rmR = new SVF();
    bpL.set(color, 0.7);
    bpR.set(color * 1.06, 0.7);
    rmL.set(2300, 0.45);
    rmR.set(2600, 0.45);
    let p1 = 0, p2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const pe = 1 + 0.55 * Math.exp(-t / 0.012);
      p1 += (tune * pe) / SR;
      p2 += (tune * 1.6 * pe) / SR;
      const b = (Math.sin(TAU * p1) * 0.7 + Math.sin(TAU * p2) * 0.3) * Math.exp(-t / 0.08) * body;
      bpL.process(rng.bi());
      bpR.process(rng.bi());
      rmL.process(rng.bi());
      rmR.process(rng.bi());
      const snap = Math.exp(-t / 0.009) * 1.3 + Math.exp(-t / 0.06) * 0.45;
      const closing = t < gate ? 1 : Math.exp(-(t - gate) / 0.007);
      const room = (t < 0.015 ? t / 0.015 : Math.exp(-(t - 0.015) / 0.6)) * closing * roomAmt;
      const l = bpL.bp * snap + rmL.bp * room;
      const r = bpR.bp * snap + rmR.bp * room;
      out.L[s0 + i] += softclip((b + l) * 1.15) * ev.v * 0.72;
      out.R[s0 + i] += softclip((b + r) * 1.15) * ev.v * 0.72;
    }
  };
}

/** Blechige Säge-Lead: zwei verstimmte Sägezähne, Filter öffnet „bläserartig“, verzögertes Vibrato, Glide. */
function brassLead(o: { cutoff?: number; env?: number; detune?: number; vibrato?: number; release?: number; glideTime?: number } = {}): Instrument {
  const cutoff = o.cutoff ?? 900;
  const envAmt = o.env ?? 3200;
  const det = Math.pow(2, (o.detune ?? 0.09) / 12);
  const vib = o.vibrato ?? 0.2;
  const release = o.release ?? 0.2;
  const glideTime = o.glideTime ?? 0.05;
  return (out, ev, ctx, prev) => {
    const s0 = Math.round(ctx.beatToSample(ev.b));
    const gate = Math.round(ev.d * ctx.spb * SR);
    const n = Math.min(out.length - s0, gate + Math.round(release * SR));
    if (n <= 0) return;
    const a = new Osc(ctx.rng.next()), b = new Osc(ctx.rng.next()), c = new Osc(ctx.rng.next());
    const fL = new SVF(), fR = new SVF();
    const f1 = mtof(ev.p);
    const f0 = ev.glide && prev ? mtof(prev.p) : f1;
    const acc = 0.7 + 0.5 * ev.v;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vibAmt = t > 0.28 ? vib * Math.min(1, (t - 0.28) * 2.5) : 0;
      const fr = (f0 === f1 ? f1 : f1 + (f0 - f1) * Math.exp(-t / glideTime)) * Math.pow(2, (vibAmt * Math.sin(TAU * 5.6 * t)) / 12);
      if ((i & 15) === 0) {
        // Bläser-Hüllkurve: schnell auf, kurz über Sustain, dann ruhig
        const swell = t < 0.035 ? t / 0.035 : 0.55 + 0.45 * Math.exp(-(t - 0.035) / 0.22);
        const cf = cutoff + envAmt * acc * swell;
        fL.set(cf, 1.1);
        fR.set(cf * 1.04, 1.1);
      }
      const sA = a.saw(fr / det), sB = b.saw(fr * det), sC = c.square(fr * 0.5, 0.5) * 0.35;
      fL.process(sA * 0.7 + sB * 0.3 + sC);
      fR.process(sB * 0.7 + sA * 0.3 + sC);
      const env = adsr(i, gate, 0.01, 0.35, 0.82, release);
      out.L[s0 + i] += softclip(fL.lp * 1.2) * env * ev.v * 0.4;
      out.R[s0 + i] += softclip(fR.lp * 1.2) * env * ev.v * 0.4;
    }
  };
}

// ---------------------------------------------------------------- Helfer

function sing(t: Track, bar: number, lines: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  lines.forEach((line, i) => {
    const sum = line.trim().split(/\s+/).reduce((a, tok) => a + parseFloat(tok.split(':')[1]), 0);
    if (Math.abs(sum - 16) > 1e-6) throw new Error(`neon-skyline: Takt ${bar + i} hat ${sum}/16: ${line}`);
    t.melody(bar + i, line, o);
  });
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'neon-skyline',
      title: 'Neon Skyline',
      artist: 'Lumen Drive',
      genre: 'Synthwave',
      blurb: 'Mitternachtsfahrt unter Neonlicht: pulsierender Arpeggio-Bass, weite Flächen und eine Lead wie aus einem 80er-Film.',
      palette: ['#ff2bd6', '#2b1055', '#00f0ff'],
      cover: { motif: 'sun', seed: 104 },
      unlockLevel: 0,
      previewBar: 24,
      levels: [1, 3, 6, 9],
    },
    { bpm: 104, bars: 64, seed: 104, lufs: -10.5, tail: 3 },
  );
  s.section('Intro', 0, 0.3)
    .section('Strophe', 8, 0.45)
    .section('Refrain', 24, 0.8)
    .section('Bridge', 40, 0.35)
    .section('Finale', 48, 0.9)
    .section('Outro', 60, 0.3);
  s.reverb({ decay: 2.9, damp: 5200, predelayMs: 28, size: 1.1 });
  s.delay({ beats: 0.75, feedback: 0.38, lp: 4000 });

  const verse = ['F#m', 'Dmaj7', 'A', 'E'];
  const chorus = ['Dmaj7', 'E', 'C#m7', 'F#m'];
  const bridge = ['Bm7', 'Dmaj7', 'A', 'E', 'Bm7', 'Dmaj7', 'Esus4', 'E'];
  const outro = ['Dmaj7', 'E', 'F#m*2'];

  // ---------------- Drums
  const k = s.track('kick', 'kick', kick({ tune: 48, start: 170, decay: 0.42, click: 0.3, drive: 1.5 }), { gain: 0 });
  k.hits('x...x...x...x...', 0, 40);
  k.hits('x.......x.......', 44, 46);
  k.hits('x...x...x...x...', 46, 63);
  k.add(s.b(63), 1, 60, 1);
  k.map(0, 4, n => ({ ...n, v: n.v * 0.75 }));
  k.map(4, 24, n => ({ ...n, v: n.v * 0.85 }));

  const sn = s.track('snare', 'snare', gatedSnare({ gate: 0.3, room: 1 }), { gain: 0.5, fx: { reverb: 0.3, eq: [{ type: 'peak', f: 200, q: 1, g: 2 }] } });
  sn.hits('....x.......x...', 4, 24, { v: 0.85 });
  sn.hits('....x.......x...', 24, 40);
  sn.clear(s.b(23) + 2, s.b(24));
  sn.hits('........x.......', 44, 46);
  sn.hits('....x.......x...', 46, 47);
  sn.roll(47, 48, { v0: 0.4, v1: 1, stages: [4, 8] });
  sn.hits('....x.......x...', 48, 63);
  for (const b of [24, 48]) sn.map(b, b + 1, n => ({ ...n, accent: true }));

  const ch = s.track('hats', 'hat', hat({ decay: 0.05, cutoff: 9000 }), { gain: -1, pan: -0.2 });
  ch.hits('x.x.x.x.x.x.x.x.', 4, 24, { v: 0.85 });
  ch.hits('x-x-x-x-x-x-x-x-', 24, 40);
  ch.hits('x.x.x.x.x.x.x.x.', 46, 48);
  ch.hits('x-x-x-x-x-x-x-x-', 48, 63);
  const oh = s.track('openhat', 'hat', hat({ decay: 0.25, cutoff: 7500 }), { gain: -3, pan: 0.2 });
  oh.hits('..x...x...x...x.', 24, 40).hits('..x...x...x...x.', 48, 63);

  // Gated Toms (80er-Fills)
  const tm = s.track('toms', 'perc', tom({ decay: 0.5 }), { gain: 2, fx: { reverb: 0.35 } });
  const fill = (bar: number): void => {
    const p = [55, 55, 50, 50, 45, 45, 41, 41];
    k.clear(s.b(bar) + 2, s.b(bar + 1));
    sn.clear(s.b(bar) + 2, s.b(bar + 1));
    ch.clear(s.b(bar) + 2, s.b(bar + 1));
    for (let i = 0; i < 8; i++) tm.add(s.b(bar) + 2 + i * 0.25, 0.25, p[i], 0.78 + i * 0.03, { pan: 0.4 - i * 0.11 });
  };
  fill(7);
  fill(23);
  fill(39);
  fill(59);
  const cr = s.track('crash', 'cymbal', cymbal({ decay: 2.6 }), { gain: 0, fx: { reverb: 0.25 } });
  for (const b of [8, 16, 24, 32, 40, 48, 56, 60, 63]) cr.add(s.b(b), 1, 60, b === 24 || b === 48 ? 1 : 0.8);
  const rc = s.track('revcym', 'fx', reverseCymbal(), { gain: -1 });
  rc.add(s.b(22), 8, 60, 0.85).add(s.b(46), 8, 60, 0.9);
  const rs = s.track('riser', 'fx', riser({ from: 200, to: 7000, tone: 0.2 }), { gain: -3, fx: { reverb: 0.35 } });
  rs.add(s.b(44), 16, 60, 0.85);
  const im = s.track('impact', 'fx', impact({ tune: 43, decay: 2.6 }), { gain: 0, fx: { reverb: 0.4 } });
  im.add(s.b(24), 1, 60, 0.85).add(s.b(48), 1, 60, 1);

  // ---------------- Arpeggio-Bass (Achtel)
  const bass = s.track('bass', 'bass', sawBass({ cutoff: 260, env: 1500, decay: 0.13, q: 1.6, sub: 0.55, drive: 1.5, detune: 0.1 }), {
    gain: 0,
    fx: { sidechain: 0.35, scRelease: 0.35, autoLp: [[0, 700], [s.b(8), 4000], [s.b(9), 16000]] },
  });
  bass.bass(0, 24, verse, 'r_o_5_o_r_o_5_o_', { octave: 2, v: 0.7 });
  bass.bass(24, 40, chorus, 'r_o_r_o_r_o_r_o_', { octave: 2 });
  bass.bass(40, 44, bridge.slice(0, 4), 'r_______r_______', { octave: 2, v: 0.75 });
  bass.bass(44, 48, bridge.slice(4), 'r_o_5_o_r_o_5_o_', { octave: 2, v: 0.85 });
  bass.bass(48, 60, chorus, 'r_o_r_o_r_o_r_o_', { octave: 2 });
  bass.bass(60, 63, outro, 'r_o_5_o_r_o_5_o_', { octave: 2, v: 0.8 });
  bass.add(s.b(63), 4, 'F#1', 0.9);
  bass.clear(s.b(23) + 3, s.b(24)).clear(s.b(47) + 3, s.b(48));

  // ---------------- Flächen
  const pd = s.track('pad', 'pad', pad({ cutoff: 2000, attack: 0.7, release: 1.8, voices: 6, detune: 0.16, vibrato: 0.04 }), {
    gain: 1,
    fx: { reverb: 0.45, chorus: { mix: 0.55, depth: 4, rate: 0.5 }, width: 1.4, hp: 140, sidechain: 0.25 },
  });
  pd.chords(0, 24, verse, { lo: 54, hi: 76, size: 4, v: 0.5 });
  pd.chords(24, 40, chorus, { lo: 56, hi: 79, size: 4, v: 0.7 });
  pd.chords(40, 48, bridge, { lo: 54, hi: 78, size: 4, v: 0.75 });
  pd.chords(48, 60, chorus, { lo: 56, hi: 79, size: 4, v: 0.72 });
  pd.chords(60, 64, outro, { lo: 54, hi: 76, size: 4, v: 0.6 });

  // Synth-Stabs im Refrain (Viertel auf 2 und 4 nachschlagend, „Retro-Brass“)
  const stb = s.track('stabs', 'chords', pad({ cutoff: 2800, attack: 0.005, release: 0.18, voices: 4, detune: 0.1 }), {
    gain: -2,
    pan: -0.1,
    fx: { reverb: 0.3, delay: 0.12, hp: 250, sidechain: 0.2 },
  });
  stb.chords(24, 40, chorus, { rhythm: '....x_......x_..', lo: 60, hi: 79, size: 3, v: 0.75 });
  stb.chords(48, 60, chorus, { rhythm: '....x_......x_..', lo: 60, hi: 79, size: 3, v: 0.78 });

  // Glitzer-Arp (Achtel, Delay) im Refrain und in der Bridge
  const ar = s.track('arp', 'arp', pluck({ cutoff: 1300, env: 3800, decay: 0.08, ampDecay: 0.3, q: 1.5 }), {
    gain: -2,
    pan: 0.25,
    fx: { delay: 0.35, reverb: 0.25, hp: 400, sidechain: 0.2 },
  });
  ar.arp(24, 40, chorus, { rate: 2, mode: 'updown', octaves: 2, lo: 66, hi: 88, v: 0.6 });
  ar.arp(40, 48, bridge, { rate: 2, mode: 'up', octaves: 2, lo: 62, hi: 86, v: 0.65 });
  ar.arp(48, 60, chorus, { rate: 2, mode: 'updown', octaves: 2, lo: 66, hi: 88, v: 0.62 });

  // ---------------- Lead
  const ld = s.track('lead', 'lead', brassLead({ cutoff: 850, env: 3400, vibrato: 0.22 }), {
    gain: 0.5,
    pan: 0.05,
    fx: { reverb: 0.3, delay: 0.22, hp: 180, chorus: { mix: 0.25, depth: 2 }, eq: [{ type: 'peak', f: 1600, q: 0.9, g: 1.5 }] },
  });
  const INTRO = ['C#5:8! B4:4 A4:4', 'A4:12 r:4', 'E5:8 C#5:4 A4:4', 'B4:12 r:4'];
  const VERSE_A = [
    'F#4:4 A4:4 C#5:6 B4:2',
    'A4:12 r:4',
    'E4:4 A4:4 C#5:4 E5:4',
    'D5:8 C#5:4 B4:4',
    'F#4:4 A4:4 C#5:6 E5:2',
    'F#5:8 E5:4 C#5:4',
    'C#5:4 B4:4 A4:4 C#5:4',
    'B4:12 r:4',
  ];
  const VERSE_B = [
    'A4:4 C#5:4 F#5:6 E5:2',
    'C#5:12 r:4',
    'E5:4 C#5:4 A4:4 C#5:4',
    'B4:4 G#4:4 E4:8',
    'F#4:4 A4:4 C#5:6 E5:2',
    'F#5:8 A5:4 F#5:4',
    'E5:4 C#5:4 E5:4 A5:4',
    'G#5:8 E5:8',
  ];
  const CH_A = [
    'A5:6! F#5:2 E5:4 F#5:4',
    'G#5:6 E5:2 B4:8',
    'E5:6 C#5:2 G#4:4 C#5:4',
    'F#5:12 r:4',
    'A5:6! F#5:2 E5:4 F#5:4',
    'B5:6 A5:2 G#5:4 E5:4',
    'G#5:4 F#5:4 E5:4 C#5:4',
    'F#5:16!',
  ];
  const CH_B = [CH_A[0], CH_A[1], CH_A[2], 'A5:4 G#5:4 F#5:8', CH_A[4], CH_A[5], 'E5:4 G#5:4 B5:4 G#5:4', 'A5:8 F#5:8'];
  const BRIDGE = ['D5:16', 'C#5:8 A4:8', 'E5:16', 'B4:8 G#4:8', 'D5:8 F#5:8', 'E5:8 C#5:8', 'B4:4 E5:4 A5:8', 'G#5:12 r:4'];
  const OUTRO = ['A4:8 C#5:8', 'B4:8 G#4:8', 'F#4:16', 'r:16'];
  sing(ld, 4, INTRO, { v: 0.75 });
  sing(ld, 8, [...VERSE_A, ...VERSE_B], { v: 0.82 });
  sing(ld, 24, [...CH_A, ...CH_B], { v: 0.9 });
  sing(ld, 40, BRIDGE, { v: 0.8 });
  sing(ld, 48, [...CH_A, ...CH_B.slice(4, 7), 'F#5:16!'], { v: 0.95 });
  sing(ld, 60, OUTRO, { v: 0.75 });

  // Oktav-Doppelung im Finale (nur Klangfarbe, nicht für Charts)
  const ld2 = s.track('leadOct', 'lead', brassLead({ cutoff: 700, env: 2200, vibrato: 0.18, detune: 0.12 }), {
    gain: -6,
    pan: -0.25,
    fx: { reverb: 0.35, hp: 150, chorus: { mix: 0.4 } },
    chart: { weight: 0 },
  });
  sing(ld2, 48, [...CH_A, ...CH_B.slice(4, 7), 'F#5:16!'], { v: 0.8, transpose: -12 });
  return s;
}

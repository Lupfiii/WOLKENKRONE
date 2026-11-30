// Rainy Window – Lo-Fi Hip-Hop, 84 BPM, Es-Dur / c-Moll (Sept- und Nonakkorde). Eigenkomposition PHOTONE Studio (CC0).
import { Song, type Track } from '../song';
import { bell, fmEP, hat, kick, pad, rim, snare, subBass, vox } from '../instruments';
import type { Instrument } from '../instruments';
import { OnePole, Rng, SR, SVF, TAU } from '../dsp';

function phrase(t: Track, bar: number, bars: string[], o: { v?: number; transpose?: number; legato?: number } = {}): void {
  bars.forEach((src, i) => t.melody(bar + i, src, o));
}

/** Regen am Fenster + Vinyl-Knistern + Bandrauschen (reine Textur, kein Chart-Material). */
function vinylRain(o: { rain?: number; crackle?: number; hiss?: number; drops?: number } = {}): Instrument {
  const rainAmt = o.rain ?? 1;
  const crackAmt = o.crackle ?? 0.5;
  const hissAmt = o.hiss ?? 0.3;
  const dropRate = o.drops ?? 14;
  return (out, ev, ctx) => {
    const s0 = Math.max(0, Math.round(ctx.beatToSample(ev.b)));
    const n = Math.min(out.length - s0, Math.round(ev.d * ctx.spb * SR));
    const rng = new Rng(4242 + Math.round(ev.b * 7));
    const rL = new SVF(), rR = new SVF();
    rL.set(1700, 0.5);
    rR.set(2000, 0.5);
    const dL = new SVF(), dR = new SVF();
    dL.set(4800, 2.5);
    dR.set(4300, 2.5);
    const hsL = new OnePole(6500), hsR = new OnePole(6500);
    const ck = new OnePole(2200);
    const fade = 2 * SR;
    let drop = 0;
    let dropPan = 0;
    let click = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fe = Math.min(1, i / fade, (n - i) / fade);
      const gust = 0.75 + 0.25 * Math.sin(TAU * 0.05 * t) * Math.sin(TAU * 0.13 * t + 1.3);
      rL.process(rng.bi());
      rR.process(rng.bi());
      if (rng.next() < dropRate / SR) {
        drop = rng.range(0.25, 1);
        dropPan = rng.bi() * 0.8;
      }
      drop *= 0.9985;
      const dn = rng.bi() * drop;
      dL.process(dn * (1 - dropPan));
      dR.process(dn * (1 + dropPan));
      if (rng.next() < 4 / SR) click = rng.range(0.3, 1) * (rng.next() < 0.5 ? -1 : 1);
      const c = ck.hp(click);
      click *= 0.55;
      const l = (rL.bp * 0.5 * gust + dL.bp * 0.5) * rainAmt + c * crackAmt + hsL.hp(rng.bi()) * hissAmt * 0.08;
      const r = (rR.bp * 0.5 * gust + dR.bp * 0.5) * rainAmt + c * crackAmt + hsR.hp(rng.bi()) * hissAmt * 0.08;
      out.L[s0 + i] += l * fe * ev.v;
      out.R[s0 + i] += r * fe * ev.v;
    }
  };
}

export default function compose(): Song {
  const s = new Song(
    {
      id: 'rainy-window',
      title: 'Rainy Window',
      artist: 'Kaffee & Regen',
      genre: 'Lo-Fi Hip-Hop',
      blurb: 'Regen an der Scheibe, ein warmes E-Piano und eine Glockenmelodie – der ruhige Einstieg zum Mitwippen.',
      palette: ['#ffab91', '#4e342e', '#80cbc4'],
      cover: { motif: 'waves', seed: 84 },
      unlockLevel: 1,
      previewBar: 12,
      levels: [1, 3, 5, 8],
    },
    { bpm: 84, bars: 48, seed: 84, lufs: -12.5, tail: 4 },
  );
  s.section('Intro', 0, 0.25)
    .section('Thema', 4, 0.45)
    .section('Stimme', 12, 0.55)
    .section('Thema II', 20, 0.6)
    .section('Pause', 28, 0.3)
    .section('Stimme II', 32, 0.55)
    .section('Thema III', 40, 0.5)
    .section('Outro', 44, 0.25);
  s.reverb({ decay: 2.2, damp: 4500, predelayMs: 20, size: 0.9 });
  s.delay({ beats: 0.75, feedback: 0.35, lp: 3500, hp: 300 });

  const progA = ['Fm9', 'Bb9', 'Ebmaj9', 'Cm9'];
  const progB = ['Abmaj9', 'Gm7', 'Fm9', 'Bb7sus4'];
  const groove: Array<[number, number]> = [[4, 28], [32, 44]];

  // ---------------- Textur: Regen + Vinyl (Chart-Gewicht 0)
  const tex = s.track('rain', 'fx', vinylRain({ rain: 1, crackle: 0.55, hiss: 0.3 }), { gain: -5, chart: { weight: 0 }, fx: { lp: 9000, hp: 120 } });
  tex.add(0, s.b(48) + 6, 60, 0.9);

  // ---------------- Drums (Boom-Bap, Kick/Snare im Raster)
  const dusty = { lp: 7500, drive: 1.3 };
  const k = s.track('kick', 'kick', kick({ tune: 50, start: 150, decay: 0.45, click: 0.15, drive: 1.4 }), { gain: 0, fx: { ...dusty, lp: 4000 } });
  const kPat = 'x.........x.....' + 'x......x..x.....';
  for (const [a, b] of groove) k.hits(kPat, a, b);
  k.hits('x...............', 44, 46, { v: 0.7 });

  const sn = s.track('snare', 'snare', snare({ tone: 0.7, noise: 0.55, decay: 0.2, tune: 175, snap: 0.35 }), { gain: -0.5, fx: { ...dusty, reverb: 0.18, hp: 150 } });
  for (const [a, b] of groove) sn.hits('....x.......x...', a, b);
  const rm = s.track('rim', 'perc', rim({ freq: 1250, decay: 0.035 }), { gain: -1, fx: { ...dusty, reverb: 0.15 } });
  rm.hits('....x.......x...', 0, 4, { v: 0.8 }).hits('....x.......x...', 28, 32, { v: 0.75 }).hits('....x.......x...', 44, 47, { v: 0.6 });
  for (const [a, b] of groove) rm.hits('.......-.......-' + '..........-....-', a, b, { v: 0.8 });

  // Hats: Achtel im Raster (leise), dazu geswingte 16tel-Ghosts (nicht im Chart)
  const hh = s.track('hats', 'hat', hat({ decay: 0.05, cutoff: 7000, noise: 0.6 }), { gain: -1, pan: 0.2, fx: { lp: 9000 } });
  hh.hits('x.o.x.o.x.o.x.o.', 0, 4, { v: 0.75 });
  for (const [a, b] of groove) hh.hits('x.o.x.o.x.o.x.o.', a, b);
  hh.hits('x.o.x.o.x.o.x.o.', 28, 32, { v: 0.7 }).hits('x.o.x.o.x.o.x.o.', 44, 46, { v: 0.6 });
  const gh = s.track('hatghost', 'hat', hat({ decay: 0.035, cutoff: 7500, noise: 0.7 }), { gain: -5, pan: 0.3, chart: { weight: 0 }, fx: { lp: 9000 } });
  const swing = 0.045;
  for (const [a, b] of groove) {
    for (let beat = s.b(a); beat < s.b(b); beat++) {
      gh.add(beat + 0.25 + swing, 0.1, 60, 0.35).add(beat + 0.75 + swing, 0.1, 60, (beat % 2) ? 0.5 : 0.3);
    }
  }

  // ---------------- Bass (warm, gerundet)
  const bs = s.track('bass', 'bass', subBass({ harm: 0.5, release: 0.08, attack: 0.008 }), { gain: -0.5, fx: { lp: 600, sidechain: 0.2, scRelease: 0.4 } });
  const bassPat = 'r_______..r_____' + 'r_______..5___7_';
  bs.bass(4, 12, progA, bassPat, { octave: 2 }).bass(12, 20, progB, bassPat, { octave: 2 }).bass(20, 28, progA, bassPat, { octave: 2 });
  bs.bass(32, 40, progB, bassPat, { octave: 2 }).bass(40, 44, progA, bassPat, { octave: 2 });

  // ---------------- E-Piano (gefiltert)
  const ep = s.track('epiano', 'keys', fmEP({ bright: 0.75, decay: 2.4, release: 0.5 }), {
    gain: 0,
    fx: { lp: 3200, chorus: { mix: 0.45, depth: 3.5, rate: 0.5 }, reverb: 0.3, hp: 120, sidechain: 0.15, autoLp: [[0, 900], [s.b(4), 3000], [s.b(28), 1400], [s.b(32), 3000], [s.b(44), 2600], [s.b(48), 700]] },
  });
  const epR = 'x_______x_____x_';
  ep.chords(0, 12, progA, { rhythm: epR, lo: 55, hi: 74, size: 4, v: 0.7, gap: 0.05 });
  ep.chords(12, 20, progB, { rhythm: epR, lo: 55, hi: 74, size: 4, v: 0.7, gap: 0.05 });
  ep.chords(20, 28, progA, { rhythm: epR, lo: 55, hi: 74, size: 4, v: 0.7, gap: 0.05 });
  ep.chords(28, 32, progB, { rhythm: 'x_______________', lo: 55, hi: 74, size: 4, v: 0.65 });
  ep.chords(32, 40, progB, { rhythm: epR, lo: 55, hi: 74, size: 4, v: 0.7, gap: 0.05 });
  ep.chords(40, 48, progA, { rhythm: epR, lo: 55, hi: 74, size: 4, v: 0.65, gap: 0.05 });

  const pd = s.track('pad', 'pad', pad({ cutoff: 1100, attack: 1.4, release: 2.2, detune: 0.1, voices: 4 }), {
    gain: -2,
    fx: { reverb: 0.45, hp: 180, lp: 3000 },
  });
  pd.chords(12, 20, progB, { lo: 55, hi: 72, size: 3, v: 0.5 }).chords(28, 40, [...progB, ...progB, ...progB], { lo: 55, hi: 72, size: 3, v: 0.5 });

  // ---------------- Glockenmelodie (Thema) – ruhige Viertel und Halbe, für Einsteiger gut lesbar
  const bl = s.track('bell', 'lead', bell({ ratio: 3.5, index: 1.6, decay: 1.6 }), {
    gain: 0,
    fx: { reverb: 0.35, delay: 0.25, lp: 6500, hp: 250, sidechain: 0.1 },
  });
  const themeA = [
    'Ab4:4 C5:4 G5:6 F5:2',
    'F5:8 D5:4 C5:4',
    'Eb5:4 G5:4 Bb5:6 G5:2',
    'D5:12 r:4',
    'Ab4:4 C5:4 G5:6 F5:2',
    'F5:4 Ab5:4 C6:8',
    'Bb5:6 G5:2 F5:4 D5:4',
    'Eb5:16',
  ];
  const themeA2 = [
    'Ab4:4 C5:2 Eb5:2 G5:6 F5:2',
    'F5:8 D5:2 C5:2 D5:4',
    'Eb5:4 G5:2 Bb5:2 D6:6 Bb5:2',
    'C6:12 r:4',
    'Ab5:4 G5:4 F5:4 C5:4',
    'D5:4 F5:4 Ab5:8',
    'G5:6 F5:2 Eb5:4 D5:4',
    'Eb5:16',
  ];
  phrase(bl, 4, themeA);
  phrase(bl, 20, themeA2);
  phrase(bl, 40, themeA2.slice(0, 3));
  bl.melody(43, 'Eb5:16!');
  // Pause: einzelne Glockentöne
  phrase(bl, 28, ['C6:8 Bb5:8', 'G5:16', 'F5:8 Eb5:8', 'D5:16'], { v: 0.7 });
  bl.melody(46, 'Bb4:8 Eb5:8', { v: 0.6 });

  // ---------------- Weiche Stimme („uh/oh“) im B-Teil
  const vx = s.track('vox', 'vocal', vox({ vibrato: 0.18, breath: 0.1, attack: 0.03, release: 0.3 }), {
    gain: -0.5,
    fx: { reverb: 0.4, delay: 0.2, lp: 4500, hp: 220 },
  });
  const themeB = [
    'C5:8@o Eb5:8@u',
    'D5:8@o Bb4:8@u',
    'C5:6@o Ab4:2@u C5:4@o Eb5:4@o',
    'F5:12@ou r:4',
    'Eb5:8@o G5:8@u',
    'F5:8@o D5:8@u',
    'Ab5:6@o G5:2@u F5:4@o Eb5:4@u',
    'F5:16@ou',
  ];
  const themeB2 = [
    'Eb5:4@o C5:4@u Eb5:4@o G5:4@o',
    'F5:8@o D5:8@u',
    'C5:6@o Ab4:2@u C5:4@o F5:4@o',
    'Eb5:12@ou r:4',
    'G5:4@o Eb5:4@u G5:4@o Bb5:4@o',
    'Bb5:8@o F5:8@u',
    'Ab5:6@o G5:2@u F5:4@o Eb5:4@u',
    'F5:16@ou',
  ];
  phrase(vx, 12, themeB);
  phrase(vx, 32, themeB2);
  return s;
}

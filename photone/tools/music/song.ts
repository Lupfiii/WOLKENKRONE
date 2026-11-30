// PHOTONE Studio – Song-DSL: Spuren, Pattern, Melodien, Akkordfolgen, Arpeggios, Abschnitte.
import type { Instrument, NoteEv } from './instruments';
import { Rng } from './dsp';
import { chordBass, chordTones, note, voiceLead } from './theory';
import type { CoverSpec } from '../../src/core/types';

export type Role =
  | 'kick' | 'snare' | 'clap' | 'hat' | 'perc' | 'cymbal'
  | 'bass' | 'lead' | 'vocal' | 'chords' | 'pad' | 'arp' | 'keys' | 'guitar' | 'fx';

export interface EqBand {
  type: 'peak' | 'lowshelf' | 'highshelf' | 'highpass' | 'lowpass';
  f: number;
  q?: number;
  g?: number;
}

export interface TrackFx {
  hp?: number;
  lp?: number;
  eq?: EqBand[];
  /** Röhren-Sättigung (Drive-Faktor, 1 = sanft). */
  drive?: number;
  /** Gitarrenverstärker-Simulation. */
  amp?: { gain: number; tone?: number };
  crush?: { bits: number; down: number };
  comp?: { threshold: number; ratio: number; attack?: number; release?: number; makeup?: number };
  chorus?: { depth?: number; rate?: number; mix?: number };
  /** Stereobreite (0 = mono, 1 = unverändert, 1.5 = breiter). */
  width?: number;
  /** Sidechain-Ducking-Tiefe 0..1 (Quelle: Kick-Spur). */
  sidechain?: number;
  /** Erholzeit des Duckings in Beats. */
  scRelease?: number;
  /** Hall-Send 0..1. */
  reverb?: number;
  /** Delay-Send 0..1. */
  delay?: number;
  /** Tiefpass-Automation: [Beat, Hz]. */
  autoLp?: Array<[number, number]>;
  /** Hochpass-Automation: [Beat, Hz]. */
  autoHp?: Array<[number, number]>;
  /** Lautstärke-Automation: [Beat, dB]. */
  volAuto?: Array<[number, number]>;
  /** Tremolo/Gate: Rate in Zyklen pro Beat, Tiefe 0..1. */
  gate?: { rate: number; depth: number };
}

export interface ChartHints {
  /** Gewicht der Spur für die Chart-Erzeugung (0 = ignorieren). */
  weight?: number;
}

export interface TrackDef {
  id: string;
  role: Role;
  inst: Instrument;
  notes: NoteEv[];
  gain: number;
  pan: number;
  fx: TrackFx;
  chart: ChartHints;
  /** Spur wird nicht gerendert, nur für Charts genutzt (z. B. Rhythmus-Führung). */
  ghost?: boolean;
}

export interface SectionDef {
  bar: number;
  name: string;
  energy: number;
}

export interface SongMetaDef {
  id: string;
  title: string;
  artist: string;
  genre: string;
  blurb: string;
  palette: [string, string, string];
  cover: CoverSpec;
  unlockLevel: number;
  /** Takt, an dem die Vorschau beginnt. */
  previewBar: number;
  /** Ziel-Schwierigkeitsstufen (1..15) für Leicht/Normal/Schwer/Extrem. */
  levels: [number, number, number, number];
}

export interface BusDef {
  reverb: { decay: number; damp: number; size?: number; predelayMs?: number; width?: number };
  delay: { beats: number; feedback: number; lp?: number; hp?: number };
}

export interface SongDef {
  meta: SongMetaDef;
  bpm: number;
  beatsPerBar: number;
  bars: number;
  /** Stille vor Beat 0 in Sekunden. */
  leadIn: number;
  /** Ausklang nach dem letzten Takt in Sekunden. */
  tail: number;
  sections: SectionDef[];
  tracks: TrackDef[];
  bus: BusDef;
  master: { lufs: number; ceiling: number; glue: boolean };
  seed: number;
}

// ------------------------------------------------------------------ Builder

export class Track {
  readonly def: TrackDef;
  constructor(private readonly song: Song, def: TrackDef) {
    this.def = def;
  }

  get bpb(): number {
    return this.song.def.beatsPerBar;
  }

  /** Einzelne Note (Beat, Dauer in Beats, Tonhöhe als MIDI oder Name). */
  add(b: number, d: number, p: number | string, v = 0.9, extra: Partial<NoteEv> = {}): this {
    this.def.notes.push({ b, d, p: typeof p === 'string' ? note(p) : p, v, ...extra });
    return this;
  }

  /**
   * Schlag-Pattern (16 Schritte je Takt, mehrere Takte möglich), wiederholt von fromBar bis toBar (exklusiv).
   * x = 1.0, X = Akzent 1.0 (für Charts stärker), o = 0.7, - = 0.45 (Ghost), . = Pause.
   * Optional: Tonhöhe (Toms, Percussion) und Dauer in Schritten.
   */
  hits(pattern: string, fromBar: number, toBar: number, o: { p?: number | string; v?: number; steps?: number; len?: number; pan?: number; skipLastBeat?: boolean } = {}): this {
    const pat = pattern.replace(/\s+/g, '');
    const steps = o.steps ?? 16;
    const stepBeats = this.bpb / steps;
    const pitch = o.p === undefined ? 60 : typeof o.p === 'string' ? note(o.p) : o.p;
    const vm = o.v ?? 1;
    const barsInPat = Math.max(1, Math.round(pat.length / steps));
    for (let bar = fromBar; bar < toBar; bar++) {
      const off = ((bar - fromBar) % barsInPat) * steps;
      for (let s = 0; s < steps; s++) {
        const c = pat[off + s];
        if (!c || c === '.') continue;
        if (o.skipLastBeat && bar === toBar - 1 && s >= steps - steps / this.bpb) continue;
        const v = c === 'X' ? 1 : c === 'x' ? 0.92 : c === 'o' ? 0.68 : c === '-' ? 0.42 : 0.8;
        this.def.notes.push({ b: bar * this.bpb + s * stepBeats, d: (o.len ?? 1) * stepBeats, p: pitch, v: v * vm, ...(o.pan !== undefined ? { pan: o.pan } : {}), ...(c === 'X' ? { accent: true } : {}) });
      }
    }
    return this;
  }

  /**
   * Melodie-Notation ab Takt `bar` (Dauern in 16teln):
   *   "A4:2 C5:2 E5:4! r:2 ^D5:2 [C5,E5]:4 A4:2-"
   *   ! = Akzent, - = leise, ^ = Glide vom vorherigen Ton, r = Pause, [..] = Akkord.
   * Optionaler Vokal für Stimmen: "A4:4@o" bzw. Übergang "@ao".
   * Gibt das Ende (in Beats) zurück.
   */
  melody(bar: number, src: string, o: { v?: number; transpose?: number; legato?: number; step?: number } = {}): number {
    let b = bar * this.bpb;
    const step = o.step ?? 0.25;
    const vBase = o.v ?? 0.85;
    const legato = o.legato ?? 0.95;
    for (const tok of src.trim().split(/\s+/)) {
      if (!tok) continue;
      const m = /^(\^)?(\[[^\]]+\]|[A-Ga-g][#b]?-?\d|r):(\d+(?:\.\d+)?)([!-]?)(?:@([a-z]+))?$/.exec(tok);
      if (!m) throw new Error(`Ungültiges Melodie-Token "${tok}" in ${this.def.id}`);
      const dur = parseFloat(m[3]) * step;
      if (m[2] !== 'r') {
        const v = m[4] === '!' ? Math.min(1, vBase + 0.15) : m[4] === '-' ? vBase * 0.6 : vBase;
        const pitches = m[2].startsWith('[') ? m[2].slice(1, -1).split(',').map(s => note(s.trim())) : [note(m[2])];
        for (const p of pitches) {
          this.def.notes.push({ b, d: dur * legato, p: p + (o.transpose ?? 0), v, ...(m[1] ? { glide: true } : {}), ...(m[5] ? { tag: m[5] } : {}), ...(m[4] === '!' ? { accent: true } : {}) });
        }
      }
      b += dur;
    }
    return b;
  }

  /**
   * Akkordfolge: prog = ['Am', 'F*2', 'C*0.5', ...] (Takte je Akkord, Standard 1), wiederholt bis toBar.
   * rhythm: 16 Schritte je Takt; 'x' = Anschlag (klingt bis zum nächsten Anschlag oder '.'), '_' = halten.
   */
  chords(fromBar: number, toBar: number, prog: string[], o: { rhythm?: string; lo?: number; hi?: number; size?: number; v?: number; gap?: number; bassOctave?: number; addBass?: boolean } = {}): this {
    const rhythm = (o.rhythm ?? 'x_______________').replace(/\s+/g, '');
    const steps = 16;
    const sb = this.bpb / steps;
    const seq = expandProg(prog);
    let prev: number[] | null = this.song.lastVoicing.get(this.def.id) ?? null;
    let bar = fromBar;
    let pi = 0;
    while (bar < toBar) {
      const [sym, len] = seq[pi % seq.length];
      const voicing = voiceLead(sym, prev, o.lo ?? 55, o.hi ?? 79, o.size);
      prev = voicing;
      const startB = bar * this.bpb;
      const endB = Math.min(toBar, bar + len) * this.bpb;
      // Rhythmus über die Akkorddauer legen
      for (let b = startB, s = 0; b < endB - 1e-9; b += sb, s++) {
        const c = rhythm[s % rhythm.length];
        if (c !== 'x' && c !== 'X' && c !== 'o') continue;
        // Länge bis zum nächsten Nicht-'_'
        let k = s + 1;
        while (rhythm[k % rhythm.length] === '_' && startB + k * sb < endB - 1e-9) k++;
        const dur = Math.min(endB, startB + k * sb) - b - (o.gap ?? 0);
        const v = (o.v ?? 0.8) * (c === 'X' ? 1.1 : c === 'o' ? 0.75 : 1);
        for (const p of voicing) this.def.notes.push({ b, d: Math.max(0.05, dur), p, v });
        if (o.addBass) this.def.notes.push({ b, d: Math.max(0.05, dur), p: chordBass(sym, o.bassOctave ?? 3), v });
      }
      bar += len;
      pi++;
    }
    this.song.lastVoicing.set(this.def.id, prev ?? []);
    return this;
  }

  /**
   * Bassfigur über eine Akkordfolge. pattern (16 Schritte/Takt):
   *   r = Grundton, o = Oktave, 5 = Quinte, 3 = Terz, 7 = Septime, b = Ton darunter (Annäherung), _ = halten, . = Pause.
   */
  bass(fromBar: number, toBar: number, prog: string[], pattern: string, o: { octave?: number; v?: number; glide?: boolean } = {}): this {
    const pat = pattern.replace(/\s+/g, '');
    const steps = 16;
    const sb = this.bpb / steps;
    const seq = expandProg(prog);
    let bar = fromBar;
    let pi = 0;
    const barsInPat = Math.max(1, Math.round(pat.length / steps));
    while (bar < toBar) {
      const [sym, len] = seq[pi % seq.length];
      const root = chordBass(sym, o.octave ?? 2);
      const tones = chordTones(sym);
      const startB = bar * this.bpb;
      const endB = Math.min(toBar, bar + len) * this.bpb;
      for (let b = startB, s = 0; b < endB - 1e-9; b += sb, s++) {
        const globalStep = Math.round((b / this.bpb - fromBar) * steps);
        const idx = globalStep % (barsInPat * steps);
        const c = pat[idx];
        if (!c || c === '.' || c === '_') continue;
        let k = 1;
        while (pat[(idx + k) % pat.length] === '_' && b + k * sb < endB - 1e-9) k++;
        const dur = k * sb * 0.92;
        let p = root;
        const third = tones[1] !== undefined ? ((tones[1] - (root % 12) + 12) % 12) : 4;
        if (c === 'o') p = root + 12;
        else if (c === '5') p = root + 7;
        else if (c === '3') p = root + third;
        else if (c === '7') p = root + 10;
        else if (c === 'b') p = root - 1;
        this.def.notes.push({ b, d: dur, p, v: (o.v ?? 0.9) * (s % 4 === 0 ? 1 : 0.85), ...(o.glide && c !== 'r' ? { glide: true } : {}) });
      }
      bar += len;
      pi++;
    }
    return this;
  }

  /** Arpeggio über eine Akkordfolge. rate = 16tel je Note. */
  arp(fromBar: number, toBar: number, prog: string[], o: { rate?: number; mode?: 'up' | 'down' | 'updown' | 'random' | 'pattern'; pattern?: number[]; octaves?: number; lo?: number; hi?: number; v?: number; len?: number; accentEvery?: number } = {}): this {
    const rate = o.rate ?? 1;
    const sb = (this.bpb / 16) * rate;
    const seq = expandProg(prog);
    let bar = fromBar;
    let pi = 0;
    let prev: number[] | null = null;
    const rng = new Rng(this.def.id.length * 977 + fromBar);
    let step = 0;
    while (bar < toBar) {
      const [sym, len] = seq[pi % seq.length];
      const v = voiceLead(sym, prev, o.lo ?? 60, o.hi ?? 84, 3);
      prev = v;
      const pool: number[] = [];
      for (let oc = 0; oc < (o.octaves ?? 1); oc++) for (const p of v) pool.push(p + oc * 12);
      const order = o.mode === 'down' ? [...pool].reverse() : o.mode === 'updown' ? [...pool, ...pool.slice(1, -1).reverse()] : pool;
      const startB = bar * this.bpb;
      const endB = Math.min(toBar, bar + len) * this.bpb;
      for (let b = startB; b < endB - 1e-9; b += sb) {
        let p: number;
        if (o.mode === 'random') p = rng.pick(pool);
        else if (o.mode === 'pattern' && o.pattern) p = pool[o.pattern[step % o.pattern.length] % pool.length];
        else p = order[step % order.length];
        const acc = o.accentEvery && step % o.accentEvery === 0 ? 1.12 : 1;
        this.def.notes.push({ b, d: sb * (o.len ?? 0.9), p, v: Math.min(1, (o.v ?? 0.75) * acc) });
        step++;
      }
      bar += len;
      pi++;
    }
    return this;
  }

  /** Entfernt Noten in einem Beat-Bereich (für Breaks/Variationen). */
  clear(fromBeat: number, toBeat: number): this {
    this.def.notes = this.def.notes.filter(n => n.b < fromBeat || n.b >= toBeat);
    return this;
  }

  /** Transformiert Noten in einem Takt-Bereich (z. B. Lautstärke-Rampe). */
  map(fromBar: number, toBar: number, fn: (n: NoteEv) => NoteEv | null): this {
    const a = fromBar * this.bpb;
    const b = toBar * this.bpb;
    const out: NoteEv[] = [];
    for (const n of this.def.notes) {
      if (n.b >= a && n.b < b) {
        const r = fn(n);
        if (r) out.push(r);
      } else out.push(n);
    }
    this.def.notes = out;
    return this;
  }

  /** Snare-/Clap-Wirbel mit Verdichtung (1/4 -> 1/8 -> 1/16 -> 1/32) und Lautstärkeanstieg. */
  roll(fromBar: number, toBar: number, o: { p?: number | string; v0?: number; v1?: number; stages?: number[] } = {}): this {
    const stages = o.stages ?? [4, 8, 16, 32];
    const total = toBar - fromBar;
    const per = total / stages.length;
    const p = o.p === undefined ? 60 : typeof o.p === 'string' ? note(o.p) : o.p;
    for (let si = 0; si < stages.length; si++) {
      const div = stages[si];
      const sbeats = this.bpb / div;
      // Stufengrenzen auf das Raster der jeweiligen Unterteilung einrasten (sonst landen Schläge neben dem Beat)
      const snap = (x: number): number => Math.round((x * this.bpb) / sbeats) * sbeats;
      const startB = snap(fromBar + si * per);
      const endB = snap(fromBar + (si + 1) * per);
      for (let b = startB; b < endB - 1e-9; b += sbeats) {
        const x = (b / this.bpb - fromBar) / total;
        this.def.notes.push({ b, d: sbeats, p, v: (o.v0 ?? 0.35) + ((o.v1 ?? 1) - (o.v0 ?? 0.35)) * x, tag: 'roll' });
      }
    }
    return this;
  }
}

function expandProg(prog: string[]): Array<[string, number]> {
  return prog.map(s => {
    const [sym, mul] = s.split('*');
    return [sym, mul ? parseFloat(mul) : 1];
  });
}

export class Song {
  readonly def: SongDef;
  readonly lastVoicing = new Map<string, number[]>();

  constructor(meta: SongMetaDef, o: { bpm: number; bars: number; beatsPerBar?: number; leadIn?: number; tail?: number; seed?: number; lufs?: number }) {
    this.def = {
      meta,
      bpm: o.bpm,
      beatsPerBar: o.beatsPerBar ?? 4,
      bars: o.bars,
      leadIn: o.leadIn ?? 0.12,
      tail: o.tail ?? 3,
      sections: [],
      tracks: [],
      bus: { reverb: { decay: 2.4, damp: 5500, size: 1, predelayMs: 18, width: 1 }, delay: { beats: 0.75, feedback: 0.38, lp: 4500, hp: 250 } },
      master: { lufs: o.lufs ?? -10.5, ceiling: -1, glue: true },
      seed: o.seed ?? 1,
    };
  }

  section(name: string, bar: number, energy: number): this {
    this.def.sections.push({ name, bar, energy });
    this.def.sections.sort((a, b) => a.bar - b.bar);
    return this;
  }

  track(id: string, role: Role, inst: Instrument, o: { gain?: number; pan?: number; fx?: TrackFx; chart?: ChartHints; ghost?: boolean } = {}): Track {
    const def: TrackDef = { id, role, inst, notes: [], gain: o.gain ?? 0, pan: o.pan ?? 0, fx: o.fx ?? {}, chart: o.chart ?? {}, ghost: o.ghost };
    this.def.tracks.push(def);
    return new Track(this, def);
  }

  reverb(r: Partial<BusDef['reverb']>): this {
    Object.assign(this.def.bus.reverb, r);
    return this;
  }

  delay(d: Partial<BusDef['delay']>): this {
    Object.assign(this.def.bus.delay, d);
    return this;
  }

  /** Beat-Index eines Takts. */
  b(bar: number): number {
    return bar * this.def.beatsPerBar;
  }
}

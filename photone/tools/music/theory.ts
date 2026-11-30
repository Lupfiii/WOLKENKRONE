// PHOTONE Studio – Musiktheorie-Helfer: Notennamen, Skalen, Akkorde mit Stimmführung.

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'C4' -> 60, 'F#3' -> 54, 'Bb2' -> 46. */
export function note(name: string): number {
  const m = /^([A-Ga-g])([#b]*)(-?\d)$/.exec(name.trim());
  if (!m) throw new Error(`Ungültiger Notenname: ${name}`);
  let n = NOTE_INDEX[m[1].toUpperCase()];
  for (const c of m[2]) n += c === '#' ? 1 : -1;
  return n + (parseInt(m[3], 10) + 1) * 12;
}

/** Pitch-Klasse eines Grundtons ('C#' -> 1). */
export function pitchClass(root: string): number {
  const m = /^([A-Ga-g])([#b]*)$/.exec(root.trim());
  if (!m) throw new Error(`Ungültiger Grundton: ${root}`);
  let n = NOTE_INDEX[m[1].toUpperCase()];
  for (const c of m[2]) n += c === '#' ? 1 : -1;
  return ((n % 12) + 12) % 12;
}

export const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  pentaMinor: [0, 3, 5, 7, 10],
  pentaMajor: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
};

/** Skalenstufe (0-basiert, auch negativ/über Oktave) -> MIDI. */
export function degree(root: string, scale: keyof typeof SCALES, deg: number, octave = 4): number {
  const sc = SCALES[scale];
  const pc = pitchClass(root);
  const o = Math.floor(deg / sc.length);
  const idx = ((deg % sc.length) + sc.length) % sc.length;
  return (octave + 1 + o) * 12 + pc + sc[idx];
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  maj: [0, 4, 7],
  m: [0, 3, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '5': [0, 7, 12],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  mmaj7: [0, 3, 7, 11],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  '9': [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  '7sus4': [0, 5, 7, 10],
  m11: [0, 3, 7, 10, 14, 17],
};

export interface ChordInfo {
  root: number; // Pitch-Klasse
  intervals: number[];
  bass: number; // Pitch-Klasse des Basstons (Slash-Akkord)
}

/** 'Am7', 'F#m', 'Bbmaj7', 'C/E', 'Gsus4' */
export function parseChord(sym: string): ChordInfo {
  const [main, slash] = sym.split('/');
  const m = /^([A-G][#b]?)(.*)$/.exec(main.trim());
  if (!m) throw new Error(`Ungültiger Akkord: ${sym}`);
  const root = pitchClass(m[1]);
  const q = QUALITIES[m[2]];
  if (!q) throw new Error(`Unbekannte Akkordqualität: ${sym}`);
  return { root, intervals: q, bass: slash ? pitchClass(slash) : root };
}

/** Alle Kandidaten-Voicings im Bereich [lo, hi] (geschlossene Lagen und Umkehrungen). */
function candidates(info: ChordInfo, lo: number, hi: number, size: number): number[][] {
  const pcs = info.intervals.map(i => (info.root + i) % 12);
  const unique = [...new Set(pcs)].slice(0, Math.max(size, 3));
  const out: number[][] = [];
  for (let base = lo; base <= hi; base++) {
    if (!unique.includes(base % 12)) continue;
    // stapelt die Akkordtöne aufsteigend ab base
    const notes: number[] = [base];
    let cur = base;
    const start = unique.indexOf(base % 12);
    for (let k = 1; k < unique.length; k++) {
      const pc = unique[(start + k) % unique.length];
      let nx = cur + 1;
      while (nx % 12 !== pc) nx++;
      notes.push(nx);
      cur = nx;
    }
    while (notes.length < size) notes.push(notes[notes.length - unique.length] + 12);
    if (notes[notes.length - 1] <= hi) out.push(notes.slice(0, size));
  }
  return out;
}

/** Wählt das Voicing mit minimaler Stimmbewegung zum vorherigen Akkord. */
export function voiceLead(sym: string, prev: number[] | null, lo = 55, hi = 79, size?: number): number[] {
  const info = parseChord(sym);
  const n = size ?? Math.min(4, new Set(info.intervals.map(i => i % 12)).size);
  const cands = candidates(info, lo, hi, n);
  if (!cands.length) return info.intervals.slice(0, n).map(i => lo + ((info.root - lo) % 12 + 12) % 12 + i);
  if (!prev || !prev.length) {
    // Mitte des Bereichs bevorzugen
    const center = (lo + hi) / 2;
    return cands.reduce((best, c) => (Math.abs(avg(c) - center) < Math.abs(avg(best) - center) ? c : best));
  }
  let best = cands[0];
  let bestCost = Infinity;
  for (const c of cands) {
    let cost = 0;
    for (let k = 0; k < c.length; k++) cost += Math.abs(c[k] - (prev[k] ?? prev[prev.length - 1]));
    cost += Math.abs(avg(c) - avg(prev)) * 0.5;
    if (cost < bestCost) {
      bestCost = cost;
      best = c;
    }
  }
  return best;
}

const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;

/** Basston eines Akkords in einer Oktave (MIDI). */
export function chordBass(sym: string, octave = 2): number {
  const info = parseChord(sym);
  return (octave + 1) * 12 + info.bass;
}

/** Akkordtöne (Pitch-Klassen) – für Arpeggios und Melodie-Checks. */
export function chordTones(sym: string): number[] {
  const info = parseChord(sym);
  return info.intervals.map(i => (info.root + i) % 12);
}

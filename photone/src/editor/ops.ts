// Bearbeitungsoperationen auf Notenlisten (DOM-frei, unveränderliche Noten) und Undo/Redo-Stapel.
import type { ChartNote, DifficultyId, SwipeDir } from '../core/types';

export const EPS = 1e-4;
/** Raster-Teiler je Beat (1/1 … 1/8, Triolen 1/3, 1/6). */
export const SNAP_DIVS = [1, 2, 3, 4, 6, 8] as const;
export type SnapDiv = (typeof SNAP_DIVS)[number];

export const round4 = (x: number): number => Math.round(x * 10000) / 10000;

export function snapBeat(b: number, div: number): number {
  return round4(Math.round(b * div) / div);
}

export const noteEnd = (n: ChartNote): number => n.b + (n.type === 'hold' ? n.len ?? 0 : 0);

export function sortNotes(notes: ChartNote[]): ChartNote[] {
  return [...notes].sort((a, b) => a.b - b.b || a.lane - b.lane);
}

/** Belegt die Note `n` die Spur zu einem Zeitpunkt im Bereich [b0, b1]? */
function overlaps(n: ChartNote, lane: number, b0: number, b1: number): boolean {
  if (n.lane !== lane) return false;
  return n.b <= b1 + EPS && noteEnd(n) >= b0 - EPS;
}

/** Erste Note, die in `lane` den Bereich [b0, b1] berührt (außer `exclude`). */
export function findConflict(notes: readonly ChartNote[], lane: number, b0: number, b1: number, exclude?: ChartNote | null): ChartNote | null {
  for (const n of notes) if (n !== exclude && overlaps(n, lane, b0, b1)) return n;
  return null;
}

/** Note unter einem Punkt (Spur + Beat ± Toleranz). Holds treffen über ihre ganze Länge. */
export function noteAt(notes: readonly ChartNote[], lane: number, beat: number, tol: number): ChartNote | null {
  let best: ChartNote | null = null;
  let bestD = Infinity;
  for (const n of notes) {
    if (n.lane !== lane) continue;
    const end = noteEnd(n);
    if (beat < n.b - tol || beat > end + tol) continue;
    const d = beat < n.b ? n.b - beat : beat > end ? beat - end : Math.abs(beat - n.b) * 0.5;
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export interface OpResult {
  notes: ChartNote[];
  note: ChartNote | null;
  error?: string;
}

/** Größte erlaubte Hold-Länge ab `b` in `lane` bis vor die nächste Note (Abstand `gap`). */
export function maxHoldLen(notes: readonly ChartNote[], lane: number, b: number, gap: number, exclude?: ChartNote | null): number {
  let next = Infinity;
  for (const n of notes) if (n !== exclude && n.lane === lane && n.b > b + EPS && n.b < next) next = n.b;
  return next === Infinity ? 256 : Math.max(0, round4(next - gap - b));
}

function makeNote(n: ChartNote): ChartNote {
  const out: ChartNote = { b: round4(n.b), lane: n.lane, type: n.type };
  if (n.type === 'hold') out.len = round4(Math.max(EPS, n.len ?? 0));
  if (n.type === 'swipe') out.dir = n.dir ?? 'up';
  else if (n.type === 'hold' && n.dir) out.dir = n.dir;
  return out;
}

/** Fügt eine Note ein. Holds werden vor der nächsten Note derselben Spur gekürzt. */
export function addNote(notes: readonly ChartNote[], n: ChartNote, o: { lanes: number; minLen: number }): OpResult {
  if (n.lane < 0 || n.lane >= o.lanes) return { notes: [...notes], note: null, error: 'Ungültige Spur.' };
  if (n.b < -64) return { notes: [...notes], note: null, error: 'Zu früh.' };
  let note = makeNote(n);
  if (findConflict(notes, note.lane, note.b, note.b)) return { notes: [...notes], note: null, error: 'Hier liegt schon eine Note.' };
  if (note.type === 'hold') {
    const max = maxHoldLen(notes, note.lane, note.b, o.minLen);
    const len = Math.min(note.len ?? o.minLen, max, 256);
    if (len < o.minLen - EPS) return { notes: [...notes], note: null, error: 'Kein Platz für einen Hold.' };
    note = { ...note, len: round4(len) };
  }
  return { notes: sortNotes([...notes, note]), note };
}

export function removeNote(notes: readonly ChartNote[], n: ChartNote): ChartNote[] {
  return notes.filter(x => x !== n);
}

/** Ersetzt `old` durch `patch`-Änderungen; prüft Konflikte (außer mit sich selbst). */
export function updateNote(notes: readonly ChartNote[], old: ChartNote, patch: Partial<ChartNote>, o: { lanes: number; minLen: number }): OpResult {
  if (!notes.includes(old)) return { notes: [...notes], note: null, error: 'Note nicht gefunden.' };
  const merged: ChartNote = { ...old, ...patch };
  if (merged.type !== 'hold') delete merged.len;
  if (merged.type === 'tap') delete merged.dir;
  if (merged.type === 'hold' && !(merged.len && merged.len > 0)) merged.len = o.minLen;
  if (merged.type === 'swipe' && !merged.dir) merged.dir = 'up';
  if (merged.lane < 0 || merged.lane >= o.lanes) return { notes: [...notes], note: old, error: 'Ungültige Spur.' };
  if (merged.b < -64) return { notes: [...notes], note: old, error: 'Zu früh.' };
  let note = makeNote(merged);
  if (note.type === 'hold') {
    const max = maxHoldLen(notes, note.lane, note.b, o.minLen, old);
    const len = Math.min(note.len ?? o.minLen, max, 256);
    if (len < o.minLen - EPS) return { notes: [...notes], note: old, error: 'Kein Platz für den Hold.' };
    note = { ...note, len: round4(len) };
  }
  const conflict = findConflict(notes, note.lane, note.b, noteEnd(note), old);
  if (conflict) return { notes: [...notes], note: old, error: 'Überschneidung mit einer anderen Note.' };
  return { notes: sortNotes(notes.map(x => (x === old ? note : x))), note };
}

export function setDir(notes: readonly ChartNote[], n: ChartNote, dir: SwipeDir | undefined, o: { lanes: number; minLen: number }): OpResult {
  if (n.type === 'tap' && dir) return updateNote(notes, n, { type: 'swipe', dir }, o);
  return updateNote(notes, n, { dir }, o);
}

// ------------------------------------------------------------------ Undo / Redo

export interface NoteChange {
  diff: DifficultyId;
  before: ChartNote[];
  after: ChartNote[];
}

export interface UndoEntry {
  label: string;
  changes: NoteChange[];
}

export class UndoStack {
  private undoList: UndoEntry[] = [];
  private redoList: UndoEntry[] = [];
  constructor(private readonly limit = 200) {}

  push(e: UndoEntry): void {
    if (!e.changes.length) return;
    this.undoList.push(e);
    if (this.undoList.length > this.limit) this.undoList.shift();
    this.redoList = [];
  }

  undo(): UndoEntry | null {
    const e = this.undoList.pop() ?? null;
    if (e) this.redoList.push(e);
    return e;
  }

  redo(): UndoEntry | null {
    const e = this.redoList.pop() ?? null;
    if (e) this.undoList.push(e);
    return e;
  }

  clear(): void {
    this.undoList = [];
    this.redoList = [];
  }

  get canUndo(): boolean {
    return this.undoList.length > 0;
  }

  get canRedo(): boolean {
    return this.redoList.length > 0;
  }

  get undoLabel(): string {
    return this.undoList[this.undoList.length - 1]?.label ?? '';
  }

  get redoLabel(): string {
    return this.redoList[this.redoList.length - 1]?.label ?? '';
  }
}

/** Taktposition für die Anzeige: „Takt 12 · 3 + 1/2“. */
export function beatLabel(b: number, bpb: number): string {
  const bar = Math.floor(b / bpb);
  const inBar = b - bar * bpb;
  const beat = Math.floor(inBar + EPS);
  const frac = round4(inBar - beat);
  let f = '';
  if (frac > EPS && frac < 1 - EPS) {
    const fr: Array<[number, string]> = [[0.5, '½'], [0.25, '¼'], [0.75, '¾'], [1 / 3, '⅓'], [2 / 3, '⅔'], [0.125, '⅛'], [0.375, '⅜'], [0.625, '⅝'], [0.875, '⅞'], [1 / 6, '⅙'], [5 / 6, '⅚']];
    const hit = fr.find(([v]) => Math.abs(v - frac) < 0.002);
    f = hit ? ` ${hit[1]}` : ` +${frac.toFixed(2)}`;
  }
  return `Takt ${bar + 1} · ${Math.min(bpb, beat + 1)}${f}`;
}

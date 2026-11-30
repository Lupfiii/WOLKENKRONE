// Aufbereitung eines Charts für die Laufzeit (Sekunden statt Beats, Laufzeitzustand je Note).
import type { ChartDifficulty, DifficultyId, NoteType, SongFile, SwipeDir } from './types';
import { normalizeNotes } from './types';
import { TempoMap } from './tempo';
import type { Judgment } from './rules';

export type NoteState = 'pending' | 'holding' | 'tailPending' | 'done';
export type TailResult = 'none' | 'complete' | 'broken';

export interface RuntimeNote {
  id: number;
  lane: number;
  type: NoteType;
  beat: number;
  endBeat: number;
  /** Trefferzeit (s, Audio-Zeit). */
  t: number;
  /** Ende (Hold) bzw. = t. */
  end: number;
  dir?: SwipeDir;
  /** Teil eines Akkords (gleichzeitige Noten in mehreren Spuren). */
  chord: boolean;
  // ---- Laufzeitzustand ----
  state: NoteState;
  judgment: Judgment | null;
  offset: number;
  tail: TailResult;
  tailJudgment: Judgment | null;
  pointer: number;
  /** Bereits vergebene Hold-Ticks (Viertel-Beats). */
  ticks: number;
  /** Zeitpunkt des Trefferereignisses (für Effekte). */
  hitAt: number;
  /** Losgelassen bei (Hold, für Darstellung des abgebrochenen Rests). */
  releasedAt: number;
}

export interface RuntimeChart {
  songId: string;
  difficulty: DifficultyId;
  level: number;
  lanes: number;
  notes: RuntimeNote[];
  tempo: TempoMap;
  /** Zeit der letzten Notenaktivität (s). */
  lastNoteEnd: number;
  firstNoteTime: number;
}

export function makeRuntimeNotes(chart: Pick<ChartDifficulty, 'notes'>, tempo: TempoMap, idStart = 0): RuntimeNote[] {
  const notes = normalizeNotes(chart.notes);
  const out: RuntimeNote[] = notes.map((n, i) => {
    const endBeat = n.type === 'hold' ? n.b + (n.len ?? 0) : n.b;
    return {
      id: idStart + i,
      lane: n.lane,
      type: n.type,
      beat: n.b,
      endBeat,
      t: tempo.time(n.b),
      end: tempo.time(endBeat),
      dir: n.dir,
      chord: false,
      state: 'pending',
      judgment: null,
      offset: Number.NaN,
      tail: 'none',
      tailJudgment: null,
      pointer: -1,
      ticks: 0,
      hitAt: -1,
      releasedAt: -1,
    };
  });
  // Akkorde markieren (gleiche Zeit, verschiedene Spuren).
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length && Math.abs(out[j].t - out[i].t) < 0.004; j++) {
      out[i].chord = true;
      out[j].chord = true;
    }
  }
  return out;
}

export function buildRuntimeChart(song: SongFile, difficulty: DifficultyId): RuntimeChart {
  const chart = song.charts.find(c => c.id === difficulty) ?? song.charts[0];
  const tempo = new TempoMap(song.timing);
  const notes = makeRuntimeNotes(chart, tempo);
  return {
    songId: song.meta.id,
    difficulty: chart.id,
    level: chart.level,
    lanes: chart.lanes,
    notes,
    tempo,
    lastNoteEnd: notes.reduce((m, n) => Math.max(m, n.end), 0),
    firstNoteTime: notes.length ? notes[0].t : 0,
  };
}

/** Kennzahlen eines Charts für Bibliothek und Editor. */
export interface ChartStats {
  notes: number;
  taps: number;
  holds: number;
  swipes: number;
  chords: number;
  /** Durchschnittliche Noten pro Sekunde. */
  nps: number;
  /** Höchste Notendichte in einem 2-s-Fenster. */
  peakNps: number;
  lengthSec: number;
}

export function chartStats(chart: ChartDifficulty, tempo: TempoMap): ChartStats {
  const rn = makeRuntimeNotes(chart, tempo);
  const times = rn.map(n => n.t);
  let peak = 0;
  let j = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[i] - times[j] > 2) j++;
    peak = Math.max(peak, (i - j + 1) / 2);
  }
  const len = rn.length ? Math.max(...rn.map(n => n.end)) - rn[0].t : 0;
  return {
    notes: rn.length,
    taps: rn.filter(n => n.type === 'tap').length,
    holds: rn.filter(n => n.type === 'hold').length,
    swipes: rn.filter(n => n.type === 'swipe').length,
    chords: rn.filter(n => n.chord).length,
    nps: len > 0 ? rn.length / len : 0,
    peakNps: peak,
    lengthSec: len,
  };
}

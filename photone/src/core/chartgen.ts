// Automatische Beatmap-Erzeugung aus musikalischen Ereignissen.
// Quelle 1: Kompositionsdaten der eingebauten Songs (exakte Noten je Instrument).
// Quelle 2: Onset-Analyse importierter Audiodateien (Editor).
// Die Charts folgen pro Phrase der führenden Stimme (Lead/Vocal), betonen Akzente mit Swipes,
// legen gehaltene Töne als Holds an und übersetzen die Melodiekontur in Spurwechsel.
import type { ChartDifficulty, ChartNote, DifficultyId, SwipeDir } from './types';
import { DIFFICULTIES } from './types';

export interface GenCandidate {
  beat: number;
  /** Klingdauer in Beats. */
  dur: number;
  /** Tonhöhe (MIDI) oder Pseudo-Tonhöhe. */
  pitch: number;
  /** 0..1 */
  strength: number;
  source: string;
  /** Rollengewicht 0..1 (Lead/Vocal = 1). */
  weight: number;
  accent: boolean;
  /** Rolle (z. B. 'kick', 'lead') – optional. */
  role?: string;
}

export interface GenSection {
  beat: number;
  name: string;
  energy: number;
}

export interface GenInput {
  candidates: GenCandidate[];
  sections: GenSection[];
  beatsPerBar: number;
  totalBeats: number;
  bpm: number;
  seed: number;
  lanes?: number;
}

export interface GenParams {
  /** Raster in Beats. */
  grid: number;
  /** Ziel-Noten pro Beat bei Energie 1. */
  density: number;
  /** Mindestabstand zweier Noten (Beats). */
  minGap: number;
  /** Mindestabstand in derselben Spur (Beats). */
  laneGap: number;
  /** Mindestdauer eines Tons für einen Hold (Beats). */
  holdMin: number;
  swipeRate: number;
  chordRate: number;
  holdSwipeRate: number;
  /** Max. aufeinanderfolgende Noten im feinsten Raster. */
  maxRun: number;
  /** Mindest-Notenabstand in Sekunden (Spielbarkeit unabhängig vom Tempo). */
  minGapSec: number;
}

export const GEN_PARAMS: Record<DifficultyId, GenParams> = {
  easy: { grid: 1, density: 0.55, minGap: 1, laneGap: 1, holdMin: 2, swipeRate: 0.05, chordRate: 0, holdSwipeRate: 0, maxRun: 99, minGapSec: 0.42 },
  normal: { grid: 0.5, density: 0.95, minGap: 0.5, laneGap: 0.5, holdMin: 1.5, swipeRate: 0.08, chordRate: 0.02, holdSwipeRate: 0.1, maxRun: 6, minGapSec: 0.2 },
  hard: { grid: 0.25, density: 1.5, minGap: 0.25, laneGap: 0.5, holdMin: 1, swipeRate: 0.1, chordRate: 0.06, holdSwipeRate: 0.2, maxRun: 4, minGapSec: 0.11 },
  extreme: { grid: 0.25, density: 2.2, minGap: 0.25, laneGap: 0.25, holdMin: 1, swipeRate: 0.12, chordRate: 0.1, holdSwipeRate: 0.3, maxRun: 8, minGapSec: 0.085 },
};

class Rand {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 1;
  }
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 4294967296;
  }
}

interface Slot {
  beat: number;
  score: number;
  pitch: number;
  dur: number;
  accent: boolean;
  primary: boolean;
}

/** Metrische Gewichtung einer Position im Takt. */
function metric(beat: number, bpb: number): number {
  const inBar = ((beat % bpb) + bpb) % bpb;
  if (Math.abs(inBar) < 1e-6) return 1;
  if (Math.abs(inBar - Math.round(inBar)) < 1e-6) return Math.round(inBar) === bpb / 2 ? 0.85 : 0.75;
  const frac = inBar - Math.floor(inBar);
  if (Math.abs(frac - 0.5) < 1e-6) return 0.55;
  return 0.35;
}

/** Wählt je Phrase (4 Takte) die führende Quelle (Gewicht × Aktivität). */
function primarySources(input: GenInput, phraseBeats: number): Map<number, string> {
  const map = new Map<number, string>();
  const byPhrase = new Map<number, Map<string, { w: number; n: number }>>();
  for (const c of input.candidates) {
    const ph = Math.floor(c.beat / phraseBeats);
    let m = byPhrase.get(ph);
    if (!m) byPhrase.set(ph, (m = new Map()));
    const e = m.get(c.source) ?? { w: c.weight, n: 0 };
    e.n++;
    m.set(c.source, e);
  }
  for (const [ph, m] of byPhrase) {
    let best = '';
    let bestScore = -1;
    for (const [src, e] of m) {
      // Aktivität sättigt bei ~1 Note pro Beat; Gewicht dominiert.
      const act = Math.min(1, e.n / (phraseBeats * 0.6));
      const sc = e.w * (0.35 + 0.65 * act);
      if (sc > bestScore) {
        bestScore = sc;
        best = src;
      }
    }
    map.set(ph, best);
  }
  return map;
}

export interface GenOptions {
  /** Skaliert die Zieldichte (Neugenerierung nach QA). */
  densityScale?: number;
  /** Variante (verschiebt den deterministischen Zufall). */
  variant?: number;
  /** Nur Kandidaten ab dieser Mindeststärke (0..1). */
  minStrength?: number;
}

export function generateChart(input: GenInput, difficulty: DifficultyId, levelHint?: number, gopts: GenOptions = {}): ChartDifficulty {
  const P = GEN_PARAMS[difficulty];
  const lanes = input.lanes ?? 3;
  const bpb = input.beatsPerBar;
  const spb = 60 / input.bpm;
  const rand = new Rand(input.seed * 31 + DIFFICULTIES.indexOf(difficulty) * 7 + 3 + (gopts.variant ?? 0) * 1009);
  const phraseBeats = bpb * 4;
  const primary = primarySources(input, phraseBeats);
  // effektives Raster: nie feiner als minGapSec erlaubt
  let grid = P.grid;
  while (grid * spb < P.minGapSec * 0.999 && grid < 1) grid *= 2;
  const minGap = Math.max(P.minGap, grid);
  // Wiederholungen in derselben Spur („Jacks“) brauchen auf Touchscreens mindestens ~125 ms
  const laneGapBeats = Math.max(P.laneGap, 0.125 / spb);

  // 1) Kandidaten auf Raster quantisieren und Slots bewerten
  const slots = new Map<number, Slot>();
  for (const c of input.candidates) {
    if (gopts.minStrength && c.strength < gopts.minStrength && !c.accent) continue;
    const q = Math.round(c.beat / grid) * grid;
    if (Math.abs(q - c.beat) > grid * 0.34) continue; // zu weit vom Raster
    if (q < 0 || q > input.totalBeats) continue;
    const ph = Math.floor(c.beat / phraseBeats);
    const isPrimary = primary.get(ph) === c.source;
    const sc = c.strength * c.weight * (isPrimary ? 1.6 : 0.6) * (0.55 + 0.45 * metric(q, bpb)) + (c.accent ? 0.35 : 0);
    const key = Math.round(q * 1000);
    const s = slots.get(key);
    if (!s) slots.set(key, { beat: q, score: sc, pitch: c.pitch, dur: c.dur, accent: c.accent, primary: isPrimary });
    else {
      if (isPrimary && !s.primary) {
        s.pitch = c.pitch;
        s.dur = c.dur;
        s.primary = true;
      } else if (isPrimary === s.primary && c.dur > s.dur) s.dur = c.dur;
      s.score += sc * 0.5;
      s.accent ||= c.accent;
    }
  }
  const sorted = [...slots.values()].sort((a, b) => a.beat - b.beat);

  // 2) Auswahl pro Abschnitt: Top-Slots nach Score, Dichteziel nach Energie
  const chosen: Slot[] = [];
  const secs = input.sections.length ? input.sections : [{ beat: 0, name: '', energy: 0.7 }];
  for (let si = 0; si < secs.length; si++) {
    const a = secs[si].beat;
    const b = si + 1 < secs.length ? secs[si + 1].beat : input.totalBeats + 1;
    const inSec = sorted.filter(s => s.beat >= a - 1e-6 && s.beat < b - 1e-6);
    if (!inSec.length) continue;
    const energy = Math.max(0.15, secs[si].energy);
    const target = Math.round((b - a) * P.density * (gopts.densityScale ?? 1) * (0.35 + 0.65 * energy));
    const byScore = [...inSec].sort((x, y) => y.score - x.score || x.beat - y.beat);
    const picked: Slot[] = [];
    for (const s of byScore) {
      if (picked.length >= target) break;
      if (picked.some(p => Math.abs(p.beat - s.beat) < minGap - 1e-6)) continue;
      picked.push(s);
    }
    chosen.push(...picked.sort((x, y) => x.beat - y.beat));
  }
  chosen.sort((x, y) => x.beat - y.beat);

  // 3) Läufe begrenzen (zu viele Noten im feinsten Raster hintereinander)
  const filtered: Slot[] = [];
  let run = 0;
  for (const s of chosen) {
    const prev = filtered[filtered.length - 1];
    if (prev && s.beat - prev.beat <= grid + 1e-6) {
      run++;
      if (run >= P.maxRun) {
        continue;
      }
    } else run = 0;
    filtered.push(s);
  }

  // 4) Notentypen, Spuren
  const notes: ChartNote[] = [];
  let lane = Math.floor(lanes / 2);
  let lastPitch = filtered[0]?.pitch ?? 60;
  const laneFreeAt = new Array(lanes).fill(-Infinity); // Beat, ab dem die Spur frei ist (Holds)
  const laneLast = new Array(lanes).fill(-Infinity);
  const usage = new Array(lanes).fill(0);
  const recent: number[] = [];
  let trillDir = 1;
  let lastSwipe = -Infinity;
  let lastChord = -Infinity;
  const swipeGap = difficulty === 'easy' ? 16 : difficulty === 'normal' ? 8 : difficulty === 'hard' ? 4 : 2;
  const chordGap = difficulty === 'normal' ? 16 : difficulty === 'hard' ? 6 : 3;
  const accentScores = filtered.filter(x => x.accent).map(x => x.score).sort((a, b) => a - b);
  const strongAccent = accentScores.length ? accentScores[Math.floor(accentScores.length * 0.5)] : Infinity;
  let secIdx = 0;
  for (let i = 0; i < filtered.length; i++) {
    const s = filtered[i];
    const next = filtered[i + 1];
    while (secIdx + 1 < secs.length && secs[secIdx + 1].beat <= s.beat + 1e-6) secIdx++;
    const sectionStart = Math.abs(secs[secIdx].beat - s.beat) < 1e-6;
    const gapNext = next ? next.beat - s.beat : 8;
    // Spurwahl aus Melodiekontur
    const dp = s.pitch - lastPitch;
    let target = lane;
    if (dp >= 5) target = lane + (dp >= 9 && lanes > 3 ? 2 : 1);
    else if (dp >= 1) target = lane + 1;
    else if (dp <= -5) target = lane - (dp <= -9 && lanes > 3 ? 2 : 1);
    else if (dp <= -1) target = lane - 1;
    else if (s.beat - (filtered[i - 1]?.beat ?? -9) < 1.01) {
      // gleiche Tonhöhe in schneller Folge: Triller zwischen zwei Nachbarspuren (lesbar, kein Jack)
      if (lane + trillDir < 0 || lane + trillDir >= lanes) trillDir = -trillDir;
      target = lane + trillDir;
      trillDir = -trillDir;
    }
    if (target < 0) target = 1;
    if (target >= lanes) target = lanes - 2;
    // Balance über ein gleitendes Fenster: übernutzte Spur meiden, Richtung der Kontur beibehalten
    const win = recent.slice(-10);
    const share = (l: number): number => win.filter(x => x === l).length / Math.max(1, win.length);
    if (win.length >= 6 && share(target) > 0.36) {
      const cands = [...Array(lanes).keys()].filter(l => l !== target);
      const dirPref = dp > 0 ? 1 : dp < 0 ? -1 : 0;
      cands.sort((a, b) => share(a) - share(b) || (dirPref ? (b - target) * dirPref - (a - target) * dirPref : Math.abs(a - target) - Math.abs(b - target)));
      target = cands[0];
    }
    // belegte Spuren (Hold) und zu kurze Abstände in derselben Spur vermeiden
    const ok = (l: number): boolean => laneFreeAt[l] <= s.beat + 1e-6 && s.beat - laneLast[l] >= laneGapBeats - 1e-6;
    if (!ok(target)) {
      const alts = [...Array(lanes).keys()].filter(ok).sort((x, y) => Math.abs(x - target) - Math.abs(y - target));
      if (!alts.length) continue;
      target = alts[0];
    }
    // Typ bestimmen
    let type: ChartNote['type'] = 'tap';
    let len: number | undefined;
    let dir: SwipeDir | undefined;
    const holdLen = Math.min(s.dur, gapNext - minGap);
    const otherHold = laneFreeAt.some((f, l) => l !== target && f > s.beat + 1e-6);
    const canHold = holdLen >= P.holdMin && (!otherHold || difficulty === 'extreme');
    // Swipes nur auf echten musikalischen Akzenten (Crash, Impact, Drop-Beginn, stärkste Schläge) – nie zufällig
    const dropStart = sectionStart && secIdx > 0 && secs[secIdx].energy >= 0.8 && secs[secIdx].energy - secs[secIdx - 1].energy >= 0.2;
    const wantSwipe = ((s.accent && s.score >= strongAccent) || dropStart) && s.beat - lastSwipe >= swipeGap && gapNext >= Math.max(0.5, minGap);
    const nextSlot = filtered[i + 1];
    if (canHold && !(sectionStart && wantSwipe)) {
      type = 'hold';
      len = Math.max(P.holdMin, Math.floor(holdLen / grid) * grid);
      // Hold-Swipe: der gehaltene Ton mündet in einen Akzent bzw. einen neuen Abschnitt
      const endB = s.beat + len;
      const leadsIntoAccent = !!nextSlot && nextSlot.accent && nextSlot.beat - endB <= 1.01;
      const leadsIntoSection = secs.some(x => x.beat > s.beat && x.beat - endB <= 1.01 && x.beat >= endB - 1e-6);
      if (difficulty !== 'easy' && P.holdSwipeRate > 0 && (leadsIntoAccent || leadsIntoSection) && gapNext - len >= 1 && endB - lastSwipe >= swipeGap) {
        dir = target === 0 ? 'left' : target === lanes - 1 ? 'right' : 'up';
        lastSwipe = endB;
      }
    } else if (wantSwipe) {
      type = 'swipe';
      lastSwipe = s.beat;
      if (dp >= 3) dir = 'up';
      else if (dp <= -3) dir = target === 1 ? 'down' : target === 0 ? 'left' : 'right';
      else dir = target === 0 ? 'left' : target === lanes - 1 ? 'right' : 'up';
    }
    const n: ChartNote = { b: round4(s.beat), lane: target, type };
    if (len !== undefined) n.len = round4(len);
    if (dir) n.dir = dir;
    notes.push(n);
    usage[target]++;
    recent.push(target);
    laneLast[target] = s.beat + (len ?? 0);
    laneFreeAt[target] = s.beat + (len ?? 0) + (len ? minGap : 0);
    lane = target;
    lastPitch = s.pitch;
    // Doppel-Pad nur auf besonders kräftigen Akzenten (gleichzeitige starke Ereignisse / Drop-Beginn)
    if (P.chordRate > 0 && type === 'tap' && (dropStart || (s.accent && s.score >= strongAccent)) && s.beat - lastChord >= chordGap) {
      const mirror = lanes - 1 - target;
      const others = [mirror, ...[...Array(lanes).keys()]].filter((l, k, arr) => l !== target && arr.indexOf(l) === k && ok(l));
      if (others.length) {
        const l2 = others[0];
        notes.push({ b: round4(s.beat), lane: l2, type: 'tap' });
        usage[l2]++;
        laneLast[l2] = s.beat;
        lastChord = s.beat;
      }
    }
  }
  void rand;
  const patterned = applyPatterns(notes, bpb, lanes, laneGapBeats, minGap);
  const chart: ChartDifficulty = { id: difficulty, level: 1, lanes, notes: sanitize(patterned, lanes, minGap), author: 'PHOTONE Autochart 2' };
  chart.level = levelHint ?? estimateLevel(chart, input.bpm, difficulty);
  return chart;
}

/**
 * Pattern-System: Takte mit gleichem Rhythmus (Positionen + Notentypen) erhalten wiedererkennbare Spurfolgen.
 * Jede zweite Wiederholung wird gespiegelt (Abwechslung ohne Beliebigkeit). Verletzt eine Übernahme die
 * Spielbarkeit (Jacks, gehaltene Spuren), bleibt die ursprüngliche Folge erhalten.
 */
export function applyPatterns(notes: ChartNote[], bpb: number, lanes: number, laneGapBeats: number, minGap: number): ChartNote[] {
  const sorted = [...notes].sort((a, b) => a.b - b.b || a.lane - b.lane).map(n => ({ ...n }));
  const byBar = new Map<number, ChartNote[]>();
  for (const n of sorted) {
    const bar = Math.floor(n.b / bpb + 1e-6);
    let arr = byBar.get(bar);
    if (!arr) byBar.set(bar, (arr = []));
    arr.push(n);
  }
  const memory = new Map<string, { lanes: number[]; dirs: Array<SwipeDir | undefined>; count: number }>();
  const done: ChartNote[] = [];
  const valid = (cand: ChartNote[]): boolean => {
    const all = [...done.slice(-24), ...cand];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        if (a.lane !== b.lane) continue;
        const aEnd = a.b + (a.len ?? 0);
        const gap = b.b - aEnd;
        if (Math.abs(a.b - b.b) < 1e-6) return false;
        if (gap < (a.len ? Math.max(minGap, 0.5) : laneGapBeats) - 1e-6) return false;
      }
    }
    return true;
  };
  const mirrorDir = (d: SwipeDir | undefined): SwipeDir | undefined => (d === 'left' ? 'right' : d === 'right' ? 'left' : d);
  for (const bar of [...byBar.keys()].sort((a, b) => a - b)) {
    const arr = byBar.get(bar)!;
    const sig = arr.map(n => `${Math.round((n.b - bar * bpb) * 12)}${n.type[0]}${n.len ? Math.round(n.len * 4) : ''}`).join('|');
    const mem = arr.length >= 3 ? memory.get(sig) : undefined;
    if (mem) {
      mem.count++;
      const mirror = mem.count % 2 === 0;
      const cand = arr.map((n, k) => ({ ...n, lane: mirror ? lanes - 1 - mem.lanes[k] : mem.lanes[k], dir: n.dir ? (mirror ? mirrorDir(mem.dirs[k]) : mem.dirs[k]) : undefined }));
      for (const c of cand) if (c.dir === undefined) delete c.dir;
      if (valid(cand)) {
        done.push(...cand);
        continue;
      }
    } else if (arr.length >= 3) memory.set(sig, { lanes: arr.map(n => n.lane), dirs: arr.map(n => n.dir), count: 0 });
    done.push(...arr);
  }
  return done;
}

/** Spielbarkeits-Garantien: max. 2 gleichzeitige Berührungen, keine Noten in gehaltenen Spuren. */
export function sanitize(notes: ChartNote[], lanes: number, minGap: number): ChartNote[] {
  const sorted = [...notes].sort((a, b) => a.b - b.b || a.lane - b.lane);
  const out: ChartNote[] = [];
  for (const n of sorted) {
    if (n.lane < 0 || n.lane >= lanes) continue;
    const end = n.b + (n.len ?? 0);
    // Spur durch Hold belegt?
    const blocked = out.some(o => o.lane === n.lane && o.type === 'hold' && n.b < o.b + (o.len ?? 0) + Math.min(minGap, 0.5) - 1e-6 && n.b >= o.b - 1e-6);
    if (blocked) continue;
    // gleichzeitige Berührungen zählen (inkl. laufender Holds)
    const active = out.filter(o => (Math.abs(o.b - n.b) < 1e-6) || (o.type === 'hold' && o.b < n.b + 1e-6 && o.b + (o.len ?? 0) > n.b - 1e-6));
    if (active.length >= 2) continue;
    if (active.length === 1 && (n.type === 'swipe' || active[0].type === 'swipe') && Math.abs(active[0].b - n.b) < 1e-6) continue;
    // Hold, der über spätere Noten in derselben Spur reicht, kürzen
    if (n.type === 'hold') {
      const nextSame = sorted.find(o => o !== n && o.lane === n.lane && o.b > n.b + 1e-6);
      if (nextSame && end > nextSame.b - minGap) {
        const newLen = nextSame.b - minGap - n.b;
        if (newLen < 0.5) {
          out.push({ b: n.b, lane: n.lane, type: 'tap' });
          continue;
        }
        n.len = round4(newLen);
      }
    }
    out.push(n);
  }
  return out;
}

/** Schätzt eine Schwierigkeitsstufe 1..15 aus Dichte, Spitzen und Notentypen. */
export function estimateLevel(chart: ChartDifficulty, bpm: number, difficulty?: DifficultyId): number {
  const spb = 60 / bpm;
  const times = chart.notes.map(n => n.b * spb);
  if (!times.length) return 1;
  const len = Math.max(10, times[times.length - 1] - times[0]);
  const nps = chart.notes.length / len;
  let peak = 0;
  let j = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[i] - times[j] > 4) j++;
    peak = Math.max(peak, (i - j + 1) / 4);
  }
  const swipes = chart.notes.filter(n => n.type === 'swipe' || n.dir).length / chart.notes.length;
  const holds = chart.notes.filter(n => n.type === 'hold').length / chart.notes.length;
  let lvl = 0.6 + nps * 1.35 + peak * 0.55 + swipes * 4 + holds * 1.5;
  if (difficulty === 'easy') lvl = Math.min(lvl, 5);
  return Math.max(1, Math.min(15, Math.round(lvl)));
}

export function generateAll(input: GenInput, levels?: [number, number, number, number], gopts: GenOptions = {}): ChartDifficulty[] {
  const charts = DIFFICULTIES.map((d, i) => generateChart(input, d, levels?.[i], gopts));
  // Monotonie sicherstellen
  for (let i = 1; i < charts.length; i++) if (charts[i].level <= charts[i - 1].level) charts[i].level = Math.min(15, charts[i - 1].level + 1);
  return charts;
}

const round4 = (x: number): number => Math.round(x * 10000) / 10000;

/** Pseudo-Tonhöhen für Perkussion (für die Spurkontur). */
export const ROLE_PITCH: Record<string, number> = {
  kick: 40,
  snare: 55,
  clap: 57,
  hat: 72,
  perc: 64,
  cymbal: 76,
  fx: 60,
};

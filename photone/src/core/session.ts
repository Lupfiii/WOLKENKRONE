// GameSession: deterministische Spiellogik einer Runde.
// Eingaben kommen als semantische Gesten (press / swipe / release) mit Song-Zeit in Sekunden,
// bereits latenzkompensiert. Die Session kennt weder DOM noch Audio.
import type { DifficultyId, SwipeDir } from './types';
import type { RuntimeChart, RuntimeNote } from './chart';
import {
  ACCURACY_WEIGHT,
  DEFAULT_GESTURES,
  DEFAULT_WINDOWS,
  DIFFICULTY_RULES,
  SCORE,
  judgeOffset,
  starsFor,
  type DifficultyRules,
  type GestureRules,
  type Judgment,
  type TimingWindows,
} from './rules';

export interface SessionOptions {
  difficulty: DifficultyId;
  windows?: TimingWindows;
  gestures?: GestureRules;
  rules?: Partial<DifficultyRules>;
  /** Kein Scheitern bei 0 Leben (Training). */
  noFail?: boolean;
  /** Theoretische Höchstpunktzahl (für Sterne); wird sonst bei Bedarf berechnet. */
  maxScore?: number;
}

export type SessionEvent =
  | { type: 'judge'; note: RuntimeNote; judgment: Judgment; offset: number; part: 'head' | 'tail'; points: number; t: number }
  | { type: 'holdStart'; note: RuntimeNote; t: number }
  | { type: 'holdComplete'; note: RuntimeNote; t: number; points: number }
  | { type: 'holdBroken'; note: RuntimeNote; t: number }
  | { type: 'multiplier'; value: number; up: boolean; t: number }
  | { type: 'rushStart'; t: number; until: number }
  | { type: 'rushEnd'; t: number }
  | { type: 'life'; lives: number; delta: number; t: number }
  | { type: 'fail'; t: number }
  | { type: 'wrongSwipe'; lane: number; t: number };

export interface JudgeCounts {
  perfectPlus: number;
  perfect: number;
  good: number;
  miss: number;
}

export interface HitSample {
  /** Song-Zeit der Note (s). */
  t: number;
  /** Abweichung (s), NaN bei Miss. */
  o: number;
  j: Judgment;
}

export interface SessionResults {
  songId: string;
  difficulty: DifficultyId;
  score: number;
  maxScore: number;
  stars: number;
  accuracy: number;
  maxCombo: number;
  items: number;
  counts: JudgeCounts;
  early: number;
  late: number;
  meanOffsetMs: number;
  stdevOffsetMs: number;
  holdsCompleted: number;
  holdsBroken: number;
  holdsTotal: number;
  swipesHit: number;
  swipesTotal: number;
  fullCombo: boolean;
  allPerfect: boolean;
  allPerfectPlus: boolean;
  failed: boolean;
  failedAt: number;
  rushCount: number;
  minLives: number;
  timeline: HitSample[];
}

export class GameSession {
  readonly chart: RuntimeChart;
  readonly opts: SessionOptions;
  readonly windows: TimingWindows;
  readonly gestures: GestureRules;
  readonly rules: DifficultyRules;

  // ---- öffentlicher Zustand (für HUD/Renderer) ----
  score = 0;
  combo = 0;
  maxCombo = 0;
  multiplier = 1;
  perfectStreak = 0;
  lives: number;
  maxLives: number;
  minLives: number;
  /** Prisma-Ladung 0..1. */
  charge = 0;
  rushActive = false;
  rushUntil = 0;
  rushStartedAt = 0;
  rushCount = 0;
  failed = false;
  failedAt = -1;
  counts: JudgeCounts = { perfectPlus: 0, perfect: 0, good: 0, miss: 0 };
  holdsCompleted = 0;
  holdsBroken = 0;
  swipesHit = 0;
  early = 0;
  late = 0;
  lastJudgment: Judgment | null = null;
  lastJudgmentAt = -1;
  lastOffset = 0;
  /** Zuletzt verarbeitete Zeit. */
  now = -Infinity;

  private hitStreak = 0;
  private readonly laneNotes: RuntimeNote[][];
  private readonly laneHead: number[];
  private readonly pointerHold = new Map<number, RuntimeNote>();
  private readonly activeHolds = new Set<RuntimeNote>();
  private readonly tailPending = new Set<RuntimeNote>();
  private readonly timeline: HitSample[] = [];
  private offsetSum = 0;
  private offsetSqSum = 0;
  private offsetN = 0;
  private events: SessionEvent[] = [];
  private allNotes: RuntimeNote[];
  private maxScoreCache: number | undefined;

  constructor(chart: RuntimeChart, opts: SessionOptions) {
    this.chart = chart;
    this.opts = opts;
    this.windows = opts.windows ?? DEFAULT_WINDOWS;
    this.gestures = opts.gestures ?? DEFAULT_GESTURES;
    this.rules = { ...DIFFICULTY_RULES[opts.difficulty], ...opts.rules };
    this.lives = this.rules.lives;
    this.maxLives = this.rules.lives;
    this.minLives = this.rules.lives;
    this.maxScoreCache = opts.maxScore;
    this.allNotes = [...chart.notes];
    this.laneNotes = Array.from({ length: chart.lanes }, () => []);
    this.laneHead = new Array(chart.lanes).fill(0);
    for (const n of chart.notes) this.laneNotes[n.lane]?.push(n);
  }

  get notes(): readonly RuntimeNote[] {
    return this.allNotes;
  }

  /** Fügt Noten hinzu (Flow-Modus). Noten müssen zeitlich nach allen bisherigen offenen Noten ihrer Spur liegen. */
  addNotes(notes: RuntimeNote[]): void {
    for (const n of notes) {
      const arr = this.laneNotes[n.lane];
      if (!arr) continue;
      // sortiert einfügen (meist am Ende)
      let i = arr.length;
      while (i > this.laneHead[n.lane] && arr[i - 1].t > n.t) i--;
      arr.splice(i, 0, n);
      this.allNotes.push(n);
    }
    this.allNotes.sort((a, b) => a.t - b.t);
    this.maxScoreCache = undefined;
  }

  /** Eingesammelte Ereignisse abholen (Renderer/Audio-Feedback). */
  drainEvents(): SessionEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ------------------------------------------------------------------ Eingaben

  /** Finger setzt in einer Spur auf. Gibt die getroffene Note zurück (oder null). */
  press(pointerId: number, lane: number, t: number): RuntimeNote | null {
    if (this.failed) return null;
    const note = this.findPending(lane, t, n => n.type === 'tap' || n.type === 'hold');
    if (!note) return null;
    const offset = t - note.t;
    const j = judgeOffset(offset, this.windows)!;
    note.offset = offset;
    note.hitAt = t;
    if (note.type === 'hold') {
      note.state = 'holding';
      note.pointer = pointerId;
      this.pointerHold.set(pointerId, note);
      this.activeHolds.add(note);
      this.applyJudgment(note, j, offset, 'head', t);
      this.events.push({ type: 'holdStart', note, t });
    } else {
      note.state = 'done';
      this.applyJudgment(note, j, offset, 'head', t);
    }
    return note;
  }

  /** Erkannte Swipe-Geste (Richtung bereits klassifiziert). */
  swipe(pointerId: number, lane: number, dir: SwipeDir, t: number, gestureStart?: number): RuntimeNote | null {
    if (this.failed) return null;
    let tj = t;
    if (gestureStart !== undefined && gestureStart <= t) {
      tj = t - Math.min((t - gestureStart) * 0.5, this.gestures.flickCompensation);
    }
    // 1) Abschluss-Swipe eines gehaltenen Holds (eigener Finger) oder eines wartenden Hold-Endes.
    const held = this.pointerHold.get(pointerId);
    const tailCands: RuntimeNote[] = [];
    if (held && held.dir) tailCands.push(held);
    for (const n of this.tailPending) if (n.lane === lane || Math.abs(n.lane - lane) === 1) tailCands.push(n);
    for (const n of tailCands) {
      if (Math.abs(tj - n.end) <= this.windows.good) {
        if (n.dir !== dir) {
          this.events.push({ type: 'wrongSwipe', lane: n.lane, t });
          return null;
        }
        this.finishTail(n, tj);
        return n;
      }
    }
    // 2) Swipe-Note in der Spur (Fallback: Nachbarspur).
    let note = this.findPending(lane, tj, n => n.type === 'swipe');
    if (!note) {
      for (const l of [lane - 1, lane + 1]) {
        if (l < 0 || l >= this.chart.lanes) continue;
        const c = this.findPending(l, tj, n => n.type === 'swipe' && n.dir === dir);
        if (c && (!note || c.t < note.t)) note = c;
      }
    }
    if (!note) return null;
    if (note.dir !== dir) {
      this.events.push({ type: 'wrongSwipe', lane: note.lane, t });
      return null;
    }
    const offset = tj - note.t;
    const j = judgeOffset(offset, this.windows) ?? 'good';
    note.state = 'done';
    note.offset = offset;
    note.hitAt = t;
    this.swipesHit++;
    this.applyJudgment(note, j, offset, 'head', t);
    return note;
  }

  /** Finger hebt ab. */
  release(pointerId: number, t: number): void {
    const note = this.pointerHold.get(pointerId);
    this.pointerHold.delete(pointerId);
    if (!note || note.state !== 'holding') return;
    note.pointer = -1;
    note.releasedAt = t;
    this.activeHolds.delete(note);
    const len = note.end - note.t;
    const grace = Math.min(Math.max(this.gestures.holdReleaseGrace, len * this.gestures.holdReleaseGraceRatio), len * 0.45);
    if (t >= note.end - grace) {
      this.awardTicks(note, note.endBeat, t);
      if (note.dir) {
        note.state = 'tailPending';
        this.tailPending.add(note);
      } else {
        this.completeHold(note, t);
      }
    } else {
      this.breakHold(note, t);
    }
  }

  /** Fortschreiben der Zeit: automatische Misses, Hold-Ticks, Hold-Abschlüsse, PHOTON-RUSH. */
  update(t: number): void {
    if (t < this.now) t = this.now;
    this.now = t;
    const lateLimit = this.windows.good + 0.045; // Gnadenfrist für verspätet verarbeitete Eingaben
    // Misses
    for (let lane = 0; lane < this.laneNotes.length; lane++) {
      const arr = this.laneNotes[lane];
      let h = this.laneHead[lane];
      while (h < arr.length && arr[h].state !== 'pending') h++;
      this.laneHead[lane] = h;
      for (let i = h; i < arr.length; i++) {
        const n = arr[i];
        if (n.t > t - lateLimit) break;
        if (n.state !== 'pending') continue;
        this.missNote(n, t);
      }
    }
    // Aktive Holds
    for (const n of [...this.activeHolds]) {
      const curBeat = this.chart.tempo.beat(Math.min(t, n.end));
      this.awardTicks(n, curBeat, t);
      if (t >= n.end) {
        if (n.dir) {
          // Warten auf den Abschluss-Swipe, Finger bleibt gebunden.
          if (t > n.end + lateLimit) {
            this.activeHolds.delete(n);
            if (n.pointer >= 0) this.pointerHold.delete(n.pointer);
            n.pointer = -1;
            this.tailMiss(n, t);
          }
        } else {
          this.activeHolds.delete(n);
          if (n.pointer >= 0) this.pointerHold.delete(n.pointer);
          n.pointer = -1;
          this.completeHold(n, t);
        }
      }
    }
    for (const n of [...this.tailPending]) {
      if (t > n.end + lateLimit) this.tailMiss(n, t);
    }
    // PHOTON-RUSH Ende
    if (this.rushActive && t >= this.rushUntil) {
      this.rushActive = false;
      this.charge = 0;
      this.events.push({ type: 'rushEnd', t });
    }
  }

  /** Pause: laufende Holds großzügig abschließen (Finger werden beim Pausieren ohnehin gelöst). */
  suspendHolds(t: number): void {
    for (const n of [...this.activeHolds]) {
      this.activeHolds.delete(n);
      if (n.pointer >= 0) this.pointerHold.delete(n.pointer);
      n.pointer = -1;
      this.awardTicks(n, n.endBeat, t);
      if (n.dir) {
        n.state = 'tailPending';
        this.tailPending.add(n);
      } else this.completeHold(n, t);
    }
    this.pointerHold.clear();
  }

  /** Alle Finger lösen (z. B. touchcancel). */
  releaseAll(t: number): void {
    for (const id of [...this.pointerHold.keys()]) this.release(id, t);
  }

  isHolding(pointerId: number): boolean {
    return this.pointerHold.has(pointerId);
  }

  // ------------------------------------------------------------------ Auswertung

  get rushProgress(): number {
    if (!this.rushActive) return 0;
    const total = this.rushUntil - this.rushStartedAt;
    return total > 0 ? Math.max(0, Math.min(1, (this.rushUntil - this.now) / total)) : 0;
  }

  /** Anzahl bewertbarer Einheiten (Köpfe/Swipes + Hold-Körper). */
  get itemCount(): number {
    let n = 0;
    for (const note of this.allNotes) n += note.type === 'hold' ? 2 : 1;
    return n;
  }

  get judgedItems(): number {
    const c = this.counts;
    return c.perfectPlus + c.perfect + c.good + c.miss + this.holdsCompleted + this.holdsBroken;
  }

  get accuracy(): number {
    const c = this.counts;
    const n = this.judgedItems;
    if (n === 0) return 1;
    const w = c.perfectPlus * ACCURACY_WEIGHT.perfectPlus + c.perfect * ACCURACY_WEIGHT.perfect + c.good * ACCURACY_WEIGHT.good + this.holdsCompleted;
    return w / n;
  }

  get finished(): boolean {
    if (this.failed) return true;
    return this.allNotes.every(n => n.state === 'done');
  }

  maxScore(): number {
    if (this.maxScoreCache === undefined) this.maxScoreCache = computeMaxScore(this.chart, this.opts);
    return this.maxScoreCache;
  }

  results(): SessionResults {
    const holdsTotal = this.allNotes.filter(n => n.type === 'hold').length;
    const swipesTotal = this.allNotes.filter(n => n.type === 'swipe').length;
    const maxScore = this.maxScore();
    const mean = this.offsetN ? this.offsetSum / this.offsetN : 0;
    const variance = this.offsetN ? Math.max(0, this.offsetSqSum / this.offsetN - mean * mean) : 0;
    const c = this.counts;
    const noMiss = c.miss === 0 && this.holdsBroken === 0;
    return {
      songId: this.chart.songId,
      difficulty: this.chart.difficulty,
      score: Math.round(this.score),
      maxScore,
      stars: this.failed ? 0 : starsFor(this.score, maxScore),
      accuracy: this.accuracy,
      maxCombo: this.maxCombo,
      items: this.itemCount,
      counts: { ...c },
      early: this.early,
      late: this.late,
      meanOffsetMs: mean * 1000,
      stdevOffsetMs: Math.sqrt(variance) * 1000,
      holdsCompleted: this.holdsCompleted,
      holdsBroken: this.holdsBroken,
      holdsTotal,
      swipesHit: this.swipesHit,
      swipesTotal,
      fullCombo: !this.failed && noMiss && this.judgedItems === this.itemCount,
      allPerfect: !this.failed && noMiss && c.good === 0 && this.judgedItems === this.itemCount,
      allPerfectPlus: !this.failed && noMiss && c.good === 0 && c.perfect === 0 && this.judgedItems === this.itemCount,
      failed: this.failed,
      failedAt: this.failedAt,
      rushCount: this.rushCount,
      minLives: this.minLives,
      timeline: this.timeline.slice(),
    };
  }

  // ------------------------------------------------------------------ intern

  private findPending(lane: number, t: number, pred: (n: RuntimeNote) => boolean): RuntimeNote | null {
    const arr = this.laneNotes[lane];
    if (!arr) return null;
    const w = this.windows.good;
    for (let i = this.laneHead[lane]; i < arr.length; i++) {
      const n = arr[i];
      if (n.t > t + w) break;
      if (n.state !== 'pending' || !pred(n)) continue;
      if (Math.abs(t - n.t) <= w) return n;
    }
    return null;
  }

  private factor(): number {
    return this.rushActive ? SCORE.rushFactor : 1;
  }

  private addScore(base: number): number {
    const pts = base * this.multiplier * this.factor();
    this.score += pts;
    return pts;
  }

  private applyJudgment(note: RuntimeNote, j: Judgment, offset: number, part: 'head' | 'tail', t: number): void {
    const points = this.addScore(SCORE.base[j]);
    this.counts[j]++;
    if (part === 'head') note.judgment = j;
    else note.tailJudgment = j;
    this.lastJudgment = j;
    this.lastJudgmentAt = t;
    this.lastOffset = offset;
    this.timeline.push({ t: part === 'head' ? note.t : note.end, o: offset, j });
    this.offsetSum += offset;
    this.offsetSqSum += offset * offset;
    this.offsetN++;
    if (j !== 'perfectPlus') {
      if (offset < 0) this.early++;
      else this.late++;
    }
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const prevMult = this.multiplier;
    if (j === 'perfectPlus' || j === 'perfect') {
      this.perfectStreak++;
    } else {
      // GOOD: eine Multiplikator-Stufe zurück
      const lvl = Math.max(0, this.multiplier - 2);
      this.perfectStreak = lvl * this.rules.streakPerLevel;
    }
    this.updateMultiplier(prevMult, t);
    this.gainCharge(SCORE.charge[j], t);
    this.hitStreak++;
    if (this.hitStreak >= this.rules.regenStreak && this.lives < this.maxLives) {
      this.lives++;
      this.hitStreak = 0;
      this.events.push({ type: 'life', lives: this.lives, delta: 1, t });
    }
    this.events.push({ type: 'judge', note, judgment: j, offset, part, points, t });
  }

  private updateMultiplier(prev: number, t: number): void {
    this.multiplier = Math.min(this.rules.maxMultiplier, 1 + Math.floor(this.perfectStreak / this.rules.streakPerLevel));
    if (this.multiplier !== prev) this.events.push({ type: 'multiplier', value: this.multiplier, up: this.multiplier > prev, t });
  }

  private gainCharge(delta: number, t: number): void {
    if (this.rushActive) return;
    this.charge = Math.max(0, Math.min(1, this.charge + delta));
    if (this.charge >= 1) {
      this.rushActive = true;
      this.rushCount++;
      this.rushStartedAt = t;
      const startBeat = this.chart.tempo.beat(t);
      this.rushUntil = this.chart.tempo.time(startBeat + SCORE.rushBeats);
      this.events.push({ type: 'rushStart', t, until: this.rushUntil });
    }
  }

  private breakCombo(t: number): void {
    this.combo = 0;
    this.hitStreak = 0;
    const prev = this.multiplier;
    this.perfectStreak = 0;
    this.updateMultiplier(prev, t);
    if (!this.rushActive) this.charge = Math.max(0, this.charge + SCORE.charge.miss);
    this.loseLife(t);
  }

  private loseLife(t: number): void {
    this.lives = Math.max(0, this.lives - 1);
    this.minLives = Math.min(this.minLives, this.lives);
    this.events.push({ type: 'life', lives: this.lives, delta: -1, t });
    if (this.lives <= 0 && !this.opts.noFail && !this.failed) {
      this.failed = true;
      this.failedAt = t;
      this.events.push({ type: 'fail', t });
    }
  }

  private missNote(n: RuntimeNote, t: number): void {
    n.state = 'done';
    n.judgment = 'miss';
    n.hitAt = t;
    this.counts.miss++;
    this.lastJudgment = 'miss';
    this.lastJudgmentAt = t;
    this.timeline.push({ t: n.t, o: Number.NaN, j: 'miss' });
    this.events.push({ type: 'judge', note: n, judgment: 'miss', offset: Number.NaN, part: 'head', points: 0, t });
    if (n.type === 'hold') {
      // Kopf verpasst: Körper zählt als abgebrochen (ohne zusätzlichen Lebensverlust).
      n.tail = 'broken';
      this.holdsBroken++;
    }
    this.breakCombo(t);
  }

  private awardTicks(n: RuntimeNote, uptoBeat: number, _t: number): void {
    const total = Math.floor((Math.min(uptoBeat, n.endBeat) - n.beat) * 4 + 1e-6);
    while (n.ticks < total) {
      n.ticks++;
      this.addScore(SCORE.holdTickPerQuarterBeat);
    }
  }

  private completeHold(n: RuntimeNote, t: number): void {
    n.state = 'done';
    n.tail = 'complete';
    this.holdsCompleted++;
    const points = this.addScore(SCORE.holdComplete);
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.gainCharge(0.02, t);
    this.events.push({ type: 'holdComplete', note: n, t, points });
  }

  private breakHold(n: RuntimeNote, t: number): void {
    n.state = 'done';
    n.tail = 'broken';
    this.holdsBroken++;
    this.events.push({ type: 'holdBroken', note: n, t });
    this.breakCombo(t);
  }

  private finishTail(n: RuntimeNote, t: number): void {
    const offset = t - n.end;
    const j = judgeOffset(offset, this.windows) ?? 'good';
    this.activeHolds.delete(n);
    this.tailPending.delete(n);
    if (n.pointer >= 0) this.pointerHold.delete(n.pointer);
    n.pointer = -1;
    this.awardTicks(n, n.endBeat, t);
    n.state = 'done';
    n.tail = 'complete';
    this.holdsCompleted++;
    this.addScore(SCORE.holdComplete);
    this.applyJudgment(n, j, offset, 'tail', t);
    this.events.push({ type: 'holdComplete', note: n, t, points: 0 });
  }

  private tailMiss(n: RuntimeNote, t: number): void {
    this.tailPending.delete(n);
    this.activeHolds.delete(n);
    n.state = 'done';
    n.tail = 'broken';
    n.tailJudgment = 'miss';
    this.holdsBroken++;
    this.counts.miss++;
    this.timeline.push({ t: n.end, o: Number.NaN, j: 'miss' });
    this.events.push({ type: 'judge', note: n, judgment: 'miss', offset: Number.NaN, part: 'tail', points: 0, t });
    this.breakCombo(t);
  }
}

// ---------------------------------------------------------------------- Autoplay

export type AutoAction =
  | { kind: 'press'; t: number; lane: number; pointer: number }
  | { kind: 'swipe'; t: number; lane: number; dir: SwipeDir; pointer: number; start: number }
  | { kind: 'release'; t: number; pointer: number };

/** Erzeugt perfekte Eingaben für ein Chart (Demo, Training „Zuschauen“, Tests, Höchstpunktzahl). */
export function autoplayActions(notes: readonly RuntimeNote[], timingError = 0): AutoAction[] {
  const acts: AutoAction[] = [];
  let pid = 1000;
  for (const n of notes) {
    const p = pid++;
    const t = n.t + timingError;
    if (n.type === 'tap') {
      acts.push({ kind: 'press', t, lane: n.lane, pointer: p });
      acts.push({ kind: 'release', t: t + 0.06, pointer: p });
    } else if (n.type === 'swipe') {
      acts.push({ kind: 'swipe', t, lane: n.lane, dir: n.dir!, pointer: p, start: t });
      acts.push({ kind: 'release', t: t + 0.05, pointer: p });
    } else {
      acts.push({ kind: 'press', t, lane: n.lane, pointer: p });
      if (n.dir) {
        acts.push({ kind: 'swipe', t: n.end + timingError, lane: n.lane, dir: n.dir, pointer: p, start: n.end + timingError });
        acts.push({ kind: 'release', t: n.end + timingError + 0.05, pointer: p });
      } else acts.push({ kind: 'release', t: n.end + 0.02, pointer: p });
    }
  }
  // Stabil nach Zeit; bei Gleichstand Release vor Press (Finger-Recycling).
  const order = { release: 0, press: 1, swipe: 2 } as const;
  return acts.sort((a, b) => a.t - b.t || order[a.kind] - order[b.kind]);
}

export function applyAction(s: GameSession, a: AutoAction): void {
  s.update(a.t);
  if (a.kind === 'press') s.press(a.pointer, a.lane, a.t);
  else if (a.kind === 'swipe') s.swipe(a.pointer, a.lane, a.dir, a.t, a.start);
  else s.release(a.pointer, a.t);
}

function cloneChartFresh(chart: RuntimeChart): RuntimeChart {
  return {
    ...chart,
    notes: chart.notes.map(n => ({
      ...n,
      state: 'pending',
      judgment: null,
      offset: Number.NaN,
      tail: 'none',
      tailJudgment: null,
      pointer: -1,
      ticks: 0,
      hitAt: -1,
      releasedAt: -1,
    })),
  };
}

/** Höchstpunktzahl durch Simulation eines perfekten Durchlaufs. */
export function computeMaxScore(chart: RuntimeChart, opts: SessionOptions): number {
  const fresh = cloneChartFresh(chart);
  const s = new GameSession(fresh, { ...opts, noFail: true, maxScore: 1 });
  for (const a of autoplayActions(fresh.notes)) applyAction(s, a);
  s.update(fresh.lastNoteEnd + 2);
  return Math.round(s.score);
}

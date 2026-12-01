// GameController: verbindet Session (Regeln), SongPlayer (Audio-Uhr), Renderer, Eingabe und Hintergrund.
import { buildRuntimeChart, makeRuntimeNotes, type RuntimeChart, type RuntimeNote } from '../core/chart';
import { GameSession, autoplayActions, computeMaxScore, type AutoAction, type SessionEvent, type SessionResults } from '../core/session';
import { approachTime, type Settings } from '../core/settings';
import { TempoMap } from '../core/tempo';
import { DIFFICULTIES, type DifficultyId, type SongFile } from '../core/types';
import { audio } from '../audio/engine';
import { SongPlayer } from '../audio/player';
import type { Sfx } from '../audio/sfx';
import type { Background } from './background';
import { TouchInput } from './input';
import { GameRenderer } from './renderer';
import type { PlayMode } from '../core/progression';

export type GamePhase = 'intro' | 'playing' | 'paused' | 'countdown' | 'outro' | 'failing' | 'done';

export interface GameOptions {
  song: SongFile;
  buffer: AudioBuffer;
  difficulty: DifficultyId;
  mode: PlayMode;
  settings: Settings;
  /** Trainingsoptionen */
  rate?: number;
  noFail?: boolean;
  autoplay?: boolean;
  /** Start ab Songzeit (s) – Abschnittstraining. */
  startAt?: number;
  /** Ende (s) – Abschnittstraining/Schleife. */
  endAt?: number;
  loop?: boolean;
}

export interface GameCallbacks {
  onPhase(phase: GamePhase): void;
  onFinish(results: SessionResults, meta: { flowTier: number; playSeconds: number }): void;
  onCountdown(n: number): void;
  onFlowTier?(tier: number): void;
}

const INTRO_LEAD = 3.0;

export class GameController {
  readonly session: GameSession;
  readonly chart: RuntimeChart;
  readonly renderer: GameRenderer;
  private player: SongPlayer;
  private input: TouchInput | null = null;
  private raf = 0;
  private last = 0;
  private phase: GamePhase = 'done'; // bis start() aufgerufen wird
  private renderT = -Infinity;
  private frameMs = 16.7;
  private fpsAcc = 0;
  private fpsN = 0;
  private fps = 60;
  private auto: AutoAction[] = [];
  private autoIdx = 0;
  private lastMilestone = 0;
  private outroAt = 0;
  private destroyed = false;
  private startedAt = 0;
  private playSeconds = 0;
  private readonly offsetA: number;
  private readonly offsetV: number;
  private readonly approach: number;
  private readonly tempo: TempoMap;
  private readonly sections: Array<{ beat: number; energy: number }>;
  private energy = { bass: 0, mid: 0, high: 0, level: 0 };
  private bgFlash = 0;
  private bassAvg = 0;
  private lastBassPulse = 0;
  private dropTimes: number[] = [];
  private nextDrop = 0;
  private readonly startAt: number;
  private readonly endAt: number;
  // Flow-Modus
  private flowCharts: RuntimeNote[][] = [];
  private flowTier = 1;
  private flowPhraseLen = 0;
  private flowNextPhrase = 0;
  private flowStats = { hits: 0, miss: 0, good: 0 };
  private flowMaxTier = 1;
  private nextId = 100000;
  private visibilityHandler = (): void => {
    if (document.visibilityState === 'hidden') {
      this.pause();
      void audio.suspend();
    }
  };
  private pageHideHandler = (): void => this.pause();
  private stateUnsub: (() => void) | null = null;

  constructor(
    host: HTMLElement,
    canvas: HTMLCanvasElement,
    private readonly opts: GameOptions,
    private readonly cb: GameCallbacks,
    private readonly sfx: Sfx,
    private readonly bg: Background,
  ) {
    const song = opts.song;
    this.tempo = new TempoMap(song.timing);
    this.sections = (song.sections ?? []).map(s => ({ beat: s.beat, energy: s.energy }));
    // Drops: Abschnittswechsel mit Energiesprung auf hohe Energie (komponiert oder von der Strukturerkennung)
    for (let i = 1; i < this.sections.length; i++) {
      const a = this.sections[i - 1];
      const b = this.sections[i];
      if (b.energy >= 0.8 && b.energy - a.energy >= 0.25) this.dropTimes.push(this.tempo.time(b.beat));
    }
    this.offsetA = opts.settings.audioOffsetMs / 1000;
    this.offsetV = opts.settings.visualOffsetMs / 1000;
    this.approach = approachTime(opts.settings.noteSpeed) * (opts.rate ?? 1);
    this.startAt = opts.startAt ?? 0;
    this.endAt = opts.endAt ?? Infinity;
    if (opts.mode === 'flow') {
      // Flow: Noten werden phrasenweise aus dem passenden Schwierigkeitsgrad nachgeladen.
      this.chart = { ...buildRuntimeChart(song, 'normal'), notes: [] };
      this.chart.difficulty = 'normal';
      this.flowCharts = DIFFICULTIES.map(d => {
        const c = song.charts.find(x => x.id === d);
        return c ? makeRuntimeNotes(c, this.tempo, 0) : [];
      });
      this.flowPhraseLen = this.tempo.beatsPerBar * 4;
      this.flowTier = 1;
    } else {
      this.chart = buildRuntimeChart(song, opts.difficulty);
      if (this.startAt > 0 || Number.isFinite(this.endAt)) {
        this.chart.notes = this.chart.notes.filter(n => n.t >= this.startAt + 0.4 && n.end <= this.endAt);
      }
    }
    this.chart.lastNoteEnd = this.chart.notes.reduce((m, n) => Math.max(m, n.end), 0);
    this.chart.firstNoteTime = this.chart.notes[0]?.t ?? 0;
    const maxScore = opts.mode === 'flow' ? undefined : computeMaxScore(this.chart, { difficulty: this.chart.difficulty });
    this.session = new GameSession(this.chart, { difficulty: this.chart.difficulty, noFail: opts.noFail || opts.mode === 'training' && opts.noFail, maxScore });
    this.renderer = new GameRenderer(canvas, {
      lanes: this.chart.lanes,
      quality: opts.settings.quality,
      reduceMotion: opts.settings.reduceMotion,
      palette: song.meta.palette,
      hitLinePosition: opts.settings.hitLinePosition,
      showEarlyLate: opts.settings.showEarlyLate,
      showFps: opts.settings.showFps,
    });
    this.player = new SongPlayer(audio, opts.buffer);
    bg.setPalette(song.meta.palette);
    if (opts.autoplay) {
      this.auto = autoplayActions(this.chart.notes).map(a => ({ ...a, t: a.t + (Math.random() - 0.5) * 0.008 }));
    } else {
      this.input = new TouchInput(host, x => this.renderer.laneAtX(x), {
        press: (id, lane, ms) => this.onPress(id, lane, ms),
        swipe: (id, lane, dir, ms, start) => this.onSwipe(id, lane, dir, ms, start),
        release: (id, ms) => this.onRelease(id, ms),
      }, 26 / opts.settings.swipeSensitivity);
    }
    document.addEventListener('visibilitychange', this.visibilityHandler);
    window.addEventListener('pagehide', this.pageHideHandler);
    this.stateUnsub = audio.onState(st => {
      if ((st === 'interrupted' || st === 'suspended') && (this.phase === 'playing' || this.phase === 'intro')) this.pause();
    });
    window.addEventListener('resize', this.onResize);
    // Test-/Diagnose-Zugriff (E2E-Tests steuern damit Bot-Eingaben)
    (window as unknown as { __photoneGame?: GameController }).__photoneGame = this;
  }

  /** Songzeit (Bewertungsbasis) zu einem performance.now()-Zeitpunkt – für Tests/Diagnose. */
  judgeTimeAt(perfMs: number): number {
    return this.judgeTime(perfMs);
  }

  private onResize = (): void => {
    this.renderer.resize();
    this.bg.resize();
  };

  get currentPhase(): GamePhase {
    return this.phase;
  }

  get flowLevel(): number {
    return this.flowTier;
  }

  private wakeLock: { release: () => Promise<void> } | null = null;

  /** Bildschirm während des Spiels wach halten (Screen Wake Lock API, iOS 16.4+). */
  private async keepAwake(): Promise<void> {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (wl && !this.wakeLock && !this.destroyed) this.wakeLock = await wl.request('screen');
    } catch {
      /* nicht unterstützt oder abgelehnt */
    }
  }

  private releaseWake(): void {
    const w = this.wakeLock;
    this.wakeLock = null;
    void w?.release().catch(() => undefined);
  }

  start(): void {
    void this.keepAwake();
    const from = this.startAt > 0 ? Math.max(-INTRO_LEAD, this.startAt - 2.5) : -INTRO_LEAD;
    this.player.play(from, 0.08, this.opts.rate ?? 1);
    this.startedAt = performance.now();
    this.phase = 'intro';
    this.cb.onPhase('intro');
    this.last = performance.now();
    this.loop(this.last);
  }

  private setPhase(p: GamePhase): void {
    if (this.phase === p) return;
    this.phase = p;
    this.cb.onPhase(p);
  }

  // ------------------------------------------------------------------ Eingaben

  private judgeTime(perfMs: number): number {
    return this.player.songTime(perfMs) - this.offsetA;
  }

  private canInput(): boolean {
    return this.phase === 'playing' || this.phase === 'intro' || this.phase === 'outro';
  }

  private onPress(id: number, lane: number, ms: number): void {
    if (!this.canInput()) return;
    this.renderer.press(lane);
    const t = this.judgeTime(ms);
    this.session.press(id, lane, t);
    this.flushEvents();
  }

  private onSwipe(id: number, lane: number, dir: 'up' | 'down' | 'left' | 'right', ms: number, start: number): void {
    if (!this.canInput()) return;
    const t = this.judgeTime(ms);
    const t0 = this.judgeTime(start);
    this.session.swipe(id, lane, dir, t, t0);
    this.flushEvents();
  }

  private onRelease(id: number, ms: number): void {
    if (!this.canInput()) {
      this.session.release(id, this.player.pausedTime);
      return;
    }
    this.session.release(id, this.judgeTime(ms));
    this.flushEvents();
  }

  private flushEvents(): void {
    const evs = this.session.drainEvents();
    for (const ev of evs) this.handleEvent(ev);
  }

  private handleEvent(ev: SessionEvent): void {
    this.renderer.onEvent(ev);
    const hs = this.opts.settings.hitSound;
    switch (ev.type) {
      case 'judge':
        if (ev.judgment !== 'miss') {
          if (hs !== 'off') this.sfx.play(ev.note.type === 'swipe' ? 'swipe' : hs === 'click' ? 'tap' : 'tapSoft', { volume: hs === 'click' ? 0.9 : 0.6 });
          this.flowStats.hits++;
          if (ev.judgment === 'good') this.flowStats.good++;
        } else this.flowStats.miss++;
        if (this.session.combo > 0 && this.session.combo % 50 === 0 && this.session.combo !== this.lastMilestone) {
          this.lastMilestone = this.session.combo;
          this.renderer.comboMilestone(this.session.combo);
          this.bgFlash = 1;
        }
        break;
      case 'rushStart':
        this.sfx.play('rush', { volume: 0.7 });
        this.bgFlash = 1;
        break;
      case 'fail':
        this.beginFail();
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ Schleife

  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    // Bildintervall (gleitend): Grundlage der Display-Latenzkompensation
    if (dt > 0.003 && dt < 0.05) this.frameMs += (dt * 1000 - this.frameMs) * 0.1;
    this.last = now;
    this.fpsAcc += dt;
    this.fpsN++;
    if (this.fpsAcc > 0.5) {
      this.fps = this.fpsN / this.fpsAcc;
      this.fpsAcc = 0;
      this.fpsN = 0;
    }
    const active = this.phase === 'playing' || this.phase === 'intro' || this.phase === 'outro' || this.phase === 'failing';
    let tJudge: number;
    if (active) {
      this.player.sync(now);
      tJudge = this.player.songTime(now) - this.offsetA;
    } else tJudge = this.player.pausedTime - this.offsetA;
    // Darstellungszeit: monoton (kein Rückwärtszittern)
    // Display-Latenz: das Bild erscheint erst beim nächsten VSync -> Position für diesen Zeitpunkt berechnen
    const displayLead = Math.max(0.004, Math.min(0.034, this.frameMs / 1000));
    let tRender = (active ? this.player.songTime(now + displayLead * 1000) - this.offsetA : tJudge) - this.offsetV;
    if (active && tRender < this.renderT && this.renderT - tRender < 0.03) tRender = this.renderT;
    this.renderT = tRender;

    if (active && this.phase !== 'failing') {
      if (this.opts.mode === 'flow') this.flowStep(tJudge);
      // Autoplay
      while (this.autoIdx < this.auto.length && this.auto[this.autoIdx].t <= tJudge) {
        const a = this.auto[this.autoIdx++];
        this.session.update(a.t);
        if (a.kind === 'press') {
          this.renderer.press(a.lane);
          this.session.press(a.pointer, a.lane, a.t);
        } else if (a.kind === 'swipe') {
          this.renderer.press(a.lane);
          this.session.swipe(a.pointer, a.lane, a.dir, a.t, a.start);
        } else this.session.release(a.pointer, a.t);
      }
      this.session.update(tJudge);
      this.flushEvents();
      if (this.phase === 'intro' && tJudge >= Math.min(0, this.startAt) - 0.05) this.setPhase('playing');
      if (this.phase === 'intro' && this.startAt > 0 && tJudge >= this.startAt - 1.2) this.setPhase('playing');
      // Ende
      const lastEnd = this.chart.lastNoteEnd;
      const allDone = this.opts.mode === 'flow' ? this.flowNextPhrase * this.flowPhraseLen > this.tempo.beat(this.player.duration) && this.session.finished : this.session.finished;
      if (this.phase === 'playing' && (allDone && tJudge > lastEnd + 0.8 || tJudge > this.endAt + 0.6 || tJudge > this.player.duration + 0.2)) this.beginOutro(tJudge);
      if (this.phase === 'outro' && now - this.outroAt > 2600) this.finish();
    }
    // Hintergrund
    audio.energy(this.energy);
    // Bassschläge: Anstieg über den gleitenden Mittelwert -> Puls auf Bahn und Trefferlinie
    if (active) {
      const b = this.energy.bass;
      if (b > this.bassAvg * 1.25 + 0.05 && now - this.lastBassPulse > 110) {
        this.renderer.bassPulse(Math.min(1, (b - this.bassAvg) * 3));
        this.lastBassPulse = now;
      }
      this.bassAvg += (b - this.bassAvg) * 0.08;
      while (this.nextDrop < this.dropTimes.length && this.dropTimes[this.nextDrop] <= tRender) {
        if (tRender - this.dropTimes[this.nextDrop] < 0.3 && !this.opts.settings.reduceMotion) {
          this.renderer.dropHit();
          this.bgFlash = 1;
        }
        this.nextDrop++;
      }
    }
    const beat = this.tempo.beat(tRender);
    const secEnergy = this.sectionEnergy(beat);
    const P = this.bg.params;
    P.intensity = 0.35 + 0.65 * secEnergy;
    P.beatPhase = this.phase === 'paused' ? 1 : beat - Math.floor(beat);
    P.energy = [this.energy.bass, this.energy.mid, this.energy.high];
    P.rush += ((this.session.rushActive ? 1 : 0) - P.rush) * Math.min(1, dt * 4);
    P.flash = this.bgFlash;
    this.bgFlash *= Math.exp(-dt * 4);
    P.vanish = [0.5, 1 - (this.renderer.farY / Math.max(1, this.renderer.H))];
    P.grid = 0.45;
    this.bg.render(now / 1000, dt);
    // Spielfeld
    const reveal = this.startAt > 0 ? Math.min(1, Math.max(0, (tRender - (this.startAt - 2.5)) / 1.2)) : Math.min(1, Math.max(0, (tRender + 1.6) / 1.2));
    const first = this.chart.firstNoteTime;
    const progress = (tRender - first) / Math.max(1, this.chart.lastNoteEnd - first);
    this.renderer.draw({ t: tRender, dt, approach: this.approach, session: this.session, tempo: this.tempo, energy: this.energy.level, progress, reveal, fps: this.fps, paused: !active });
  };

  private sectionEnergy(beat: number): number {
    let e = 0.6;
    for (const s of this.sections) if (s.beat <= beat) e = s.energy;
    return e;
  }

  // ------------------------------------------------------------------ Flow-Modus

  private flowStep(tJudge: number): void {
    const lookahead = this.approach + 1.5;
    const tierNames: DifficultyId[] = ['easy', 'normal', 'hard', 'extreme'];
    while (true) {
      const phraseStartBeat = this.flowNextPhrase * this.flowPhraseLen;
      const phraseStartT = this.tempo.time(phraseStartBeat);
      if (phraseStartT > tJudge + lookahead) break;
      if (phraseStartT > this.player.duration + 1) break;
      // Stufe anpassen (auf Basis der vorherigen Phrase)
      if (this.flowNextPhrase > 0) {
        const st = this.flowStats;
        const total = st.hits + st.miss;
        if (total >= 4) {
          if (st.miss === 0 && st.good <= Math.max(1, total * 0.1) && this.flowTier < 3) this.flowTier++;
          else if (st.miss >= 3 && this.flowTier > 0) this.flowTier--;
        }
        this.flowStats = { hits: 0, miss: 0, good: 0 };
        this.flowMaxTier = Math.max(this.flowMaxTier, this.flowTier);
        this.cb.onFlowTier?.(this.flowTier);
      }
      const endBeat = phraseStartBeat + this.flowPhraseLen;
      const src = this.flowCharts[this.flowTier].length ? this.flowCharts[this.flowTier] : this.flowCharts[1];
      const lastByLane = new Map<number, number>();
      for (const n of this.session.notes) lastByLane.set(n.lane, Math.max(lastByLane.get(n.lane) ?? -Infinity, n.end));
      const add: RuntimeNote[] = [];
      for (const n of src) {
        if (n.beat < phraseStartBeat - 1e-6 || n.beat >= endBeat - 1e-6) continue;
        if ((lastByLane.get(n.lane) ?? -Infinity) > n.t - 0.12) continue; // Konflikt mit laufendem Hold
        add.push({ ...n, id: this.nextId++, state: 'pending', judgment: null, offset: Number.NaN, tail: 'none', tailJudgment: null, pointer: -1, ticks: 0, hitAt: -1, releasedAt: -1 });
        lastByLane.set(n.lane, n.end);
      }
      if (add.length) this.session.addNotes(add);
      this.chart.lastNoteEnd = Math.max(this.chart.lastNoteEnd, ...add.map(n => n.end));
      if (!this.chart.firstNoteTime && add.length) this.chart.firstNoteTime = add[0].t;
      this.flowNextPhrase++;
      void tierNames;
    }
  }

  // ------------------------------------------------------------------ Pause / Ende

  pause(): void {
    if (this.phase !== 'playing' && this.phase !== 'intro' && this.phase !== 'countdown') return;
    if (this.phase !== 'countdown') {
      const t = this.player.pause();
      this.session.suspendHolds(t - this.offsetA);
    }
    this.countdownTimers.forEach(clearTimeout);
    this.countdownTimers = [];
    this.input?.reset();
    this.playSeconds += (performance.now() - this.startedAt) / 1000;
    this.setPhase('paused');
  }

  private countdownTimers: number[] = [];

  /** In einer Nutzergeste aufrufen. */
  async resume(): Promise<void> {
    if (this.phase !== 'paused') return;
    await audio.unlock();
    this.setPhase('countdown');
    const step = Math.max(0.45, Math.min(0.75, 60 / this.tempo.bpmAt(this.tempo.beat(this.player.pausedTime))));
    for (let i = 3; i >= 1; i--) {
      this.countdownTimers.push(window.setTimeout(() => {
        this.cb.onCountdown(i);
        this.sfx.play('count');
      }, (3 - i) * step * 1000));
    }
    this.countdownTimers.push(window.setTimeout(() => {
      if (this.phase !== 'countdown') return;
      this.cb.onCountdown(0);
      this.player.play(this.player.pausedTime, 0.03, this.opts.rate ?? 1);
      this.wakeLock = null;
      void this.keepAwake();
      this.startedAt = performance.now();
      this.setPhase(this.player.pausedTime < 0 ? 'intro' : 'playing');
    }, 3 * step * 1000));
  }

  private beginOutro(t: number): void {
    this.setPhase('outro');
    this.outroAt = performance.now();
    const r = this.session.results();
    const label = r.allPerfectPlus ? 'PRISM PERFECT' : r.allPerfect ? 'ALL PERFECT' : r.fullCombo ? 'FULL COMBO' : 'CLEAR';
    this.renderer.bigBanner(label, ['#7cf6ff', '#b08bff', '#ff7ae0', '#ffd36e'], 2.4);
    this.sfx.play('clear', { volume: 0.8 });
    this.bgFlash = 1;
    void t;
  }

  private beginFail(): void {
    if (this.phase === 'failing' || this.phase === 'done') return;
    this.setPhase('failing');
    this.player.fadeOut(2.2, true);
    this.renderer.bigBanner('LICHT ERLOSCHEN', ['#ffb0c0', '#ff4d6d', '#b08bff'], 2.4);
    this.sfx.play('fail');
    this.input?.reset();
    window.setTimeout(() => this.finish(), 2500);
  }

  private finish(): void {
    if (this.phase === 'done') return;
    if (this.phase !== 'failing') this.player.fadeOut(1.4);
    this.playSeconds += (performance.now() - this.startedAt) / 1000;
    this.setPhase('done');
    const r = this.session.results();
    if (this.opts.mode === 'flow') {
      // Flow: Sterne nach Genauigkeit (keine feste Höchstpunktzahl)
      const acc = r.accuracy;
      r.stars = r.failed ? 0 : acc >= 0.97 ? 5 : acc >= 0.92 ? 4 : acc >= 0.85 ? 3 : acc >= 0.75 ? 2 : acc >= 0.6 ? 1 : 0;
      r.maxScore = Math.max(r.score, 1);
    }
    this.cb.onFinish(r, { flowTier: this.flowMaxTier, playSeconds: this.playSeconds });
  }

  /** Sofort beenden (Abbruch aus dem Pausenmenü). */
  destroy(): void {
    this.destroyed = true;
    this.releaseWake();
    const w = window as unknown as { __photoneGame?: GameController };
    if (w.__photoneGame === this) delete w.__photoneGame;
    cancelAnimationFrame(this.raf);
    this.countdownTimers.forEach(clearTimeout);
    this.input?.dispose();
    this.player.dispose();
    this.stateUnsub?.();
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    window.removeEventListener('pagehide', this.pageHideHandler);
    window.removeEventListener('resize', this.onResize);
    this.renderer.reset();
    this.bg.params.rush = 0;
    this.bg.params.flash = 0;
  }
}

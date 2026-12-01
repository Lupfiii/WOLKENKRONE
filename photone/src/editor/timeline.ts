// Zeitleiste des Editors (Canvas): Zeit läuft wie im Spiel nach oben (Zukunft oben), die Abspiellinie
// liegt unten. Links: Wellenform + Taktnummern (Ziehen = Scrollen), rechts: Übersicht (Tippen/Ziehen = Springen).
// Gesten: 1 Finger tippen = Werkzeug, ziehen = scrollen (Hold-Werkzeug: ziehen = Hold zeichnen, ausgewählte
// Note ziehen = verschieben), 2 Finger = Zoom + Scrollen. Rendering nur bei Bedarf bzw. während der Wiedergabe.
import { COLORS, noteSprite, roundRect, type NoteSprite } from '../game/sprites';
import type { ChartNote, SwipeDir } from '../core/types';
import { toast, ui } from '../ui/store';
import { addNote, noteAt, noteEnd, removeNote, snapBeat, updateNote } from './ops';
import { ed, PPB_MAX, PPB_MIN } from './state';
import { peakIn } from './waveform';
import { EVENT_COLORS, HOLD_WORTHY_SEC, buildSpectroTiles, drawSpectro, sectionColor, type SpectroTiles } from './layers';
import { EVENT_KINDS } from '../analysis/engine';

const WAVE = 42;
const SPEC_W = 22;
const EVR_W = 14;
const MINI = 22;
const PLAY_FRAC = 0.8;
const SLOP = 9;
const FONT = '"Outfit Variable", Outfit, system-ui, sans-serif';
const DISPLAY = '"Unbounded Variable", Unbounded, system-ui, sans-serif';

interface Ptr {
  x: number;
  y: number;
  x0: number;
  y0: number;
}

type Gesture =
  | { kind: 'pending'; id: number; lane: number; beat: number; hit: ChartNote | null }
  | { kind: 'scroll'; id: number; y0: number; s0: number; samples: Array<{ t: number; y: number }> }
  | { kind: 'seek'; id: number }
  | { kind: 'hold'; id: number; lane: number; start: number; end: number }
  | { kind: 'move'; id: number; note: ChartNote; grab: number; b: number; lane: number }
  | { kind: 'pinch'; a: number; b: number; d0: number; ppb0: number; beat0: number }
  | { kind: 'dead' };

const fmtClock = (sec: number): string => {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
};

export class Timeline {
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private W = 0;
  private H = 0;
  private laneW = 0;
  private playY = 0;
  private noteW = 0;
  private noteH = 0;
  private sprites: Record<'tap' | 'hold' | 'swipe', NoteSprite> | null = null;
  private raf = 0;
  private lastFrame = 0;
  private dirty = true;
  private ptrs = new Map<number, Ptr>();
  private g: Gesture | null = null;
  private vel = 0;
  private holdStart: { lane: number; b: number; diff: string } | null = null;
  private hintShown = false;
  /** Pulsierende Hold-Startmarke braucht Folgeframes. */
  private pulsing = false;
  private mini: { canvas: HTMLCanvasElement; notes: ChartNote[] | null; key: string } | null = null;
  /** Breite des linken Randes (Wellenform + optional Spektrogramm + Ereignis-Schiene). */
  private gw = WAVE;
  private spectro: { src: unknown; tiles: SpectroTiles | null } = { src: null, tiles: null };
  private sectionHits: Array<{ x: number; y: number; w: number; h: number; i: number }> = [];
  /** Wird beim Tippen auf ein Abschnittsetikett aufgerufen (Index in draft.sections). */
  onSection: ((i: number) => void) | null = null;
  private readonly ro: ResizeObserver;
  private readonly unsub: () => void;
  private destroyed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas nicht verfügbar');
    this.ctx = ctx;
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.prevent);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.unsub = ed.subscribe(() => {
      // Offener Hold-Anfang gilt nur für Hold-Werkzeug und aktuelle Schwierigkeit.
      if (this.holdStart && (ed.tool !== 'hold' || this.holdStart.diff !== ed.diff)) this.holdStart = null;
      if (this.gutterWidth() !== this.gw) this.resize(true);
      this.invalidate();
    });
    this.resize();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
    this.unsub();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onCancel);
    c.removeEventListener('wheel', this.onWheel);
    c.removeEventListener('contextmenu', this.prevent);
    this.sprites = null;
    this.mini = null;
  }

  /** y-Position (CSS-px) eines Beats und Höhe der Zeitleiste – für die Platzierung des Inspektors. */
  yOfBeat(b: number): number {
    return this.yAt(b);
  }

  get height(): number {
    return this.H;
  }

  /** Scrollt so, dass Beat `b` auf Höhe `y` (CSS-px) liegt. */
  revealAt(b: number, y: number): void {
    ed.scrollBeat = this.clampScroll(b - (this.playY - y) / ed.ppb);
    this.invalidate();
  }

  /** Rand-Breite (CSS-px) – für die Platzierung von Overlays. */
  get gutter(): number {
    return this.gw;
  }

  /** Zoom per Knopf (Faktor), Anker = Abspiellinie. */
  zoom(f: number): void {
    ed.ppb = Math.max(PPB_MIN, Math.min(PPB_MAX, ed.ppb * f));
    this.invalidate();
  }

  /** Scrollt um `beats` (Knöpfe/Tastatur). */
  scrollBy(beats: number): void {
    this.vel = 0;
    if (ed.playing === 'chart') ed.stopPlayback();
    ed.scrollBeat = this.clampScroll(ed.scrollBeat + beats);
    this.invalidate();
  }

  invalidate(): void {
    this.dirty = true;
    if (!this.raf && !this.destroyed) this.raf = requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ Geometrie
  private gutterWidth(): number {
    const eng = ed.analysis?.engine;
    if (!eng) return WAVE;
    return WAVE + (ed.showSpectro ? SPEC_W : 0) + (ed.showEvents ? EVR_W : 0);
  }

  private resize(force = false): void {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width));
    const H = Math.max(1, Math.round(r.height));
    if (!force && W === this.W && H === this.H && dpr === this.dpr) return;
    this.gw = this.gutterWidth();
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    const lanes = ed.draft ? ed.chart().lanes : 3;
    this.laneW = (W - this.gw - MINI) / lanes;
    this.playY = Math.round(H * PLAY_FRAC);
    this.noteW = Math.max(24, this.laneW * 0.8);
    this.noteH = Math.max(14, Math.min(22, this.laneW * 0.22));
    const w = Math.round(this.noteW * dpr);
    const h = Math.round(this.noteH * dpr);
    this.sprites = {
      tap: noteSprite(w, h, COLORS.tap, 'tap'),
      hold: noteSprite(w, h, COLORS.hold, 'hold'),
      swipe: noteSprite(w, h, COLORS.swipe, 'swipe'),
    };
    this.mini = null;
    this.invalidate();
  }

  private yAt(b: number): number {
    return this.playY - (b - ed.scrollBeat) * ed.ppb;
  }

  private beatAt(y: number): number {
    return ed.scrollBeat + (this.playY - y) / ed.ppb;
  }

  private laneAt(x: number): number {
    const lanes = ed.chart().lanes;
    return Math.max(0, Math.min(lanes - 1, Math.floor((x - this.gw) / this.laneW)));
  }

  private laneX(lane: number): number {
    return this.gw + (lane + 0.5) * this.laneW;
  }

  private region(x: number): 'gutter' | 'lanes' | 'mini' {
    if (x < this.gw) return 'gutter';
    if (x > this.W - MINI) return 'mini';
    return 'lanes';
  }

  private get minBeat(): number {
    return ed.tempo.beat(0) - 2;
  }

  private get maxBeat(): number {
    return ed.tempo.beat(ed.durationSec) + 1;
  }

  private clampScroll(b: number): number {
    return Math.max(this.minBeat, Math.min(this.maxBeat, b));
  }

  private miniY(t: number): number {
    return this.H - 8 - (t / ed.durationSec) * (this.H - 16);
  }

  private seekMini(y: number): void {
    const t = ((this.H - 8 - y) / (this.H - 16)) * ed.durationSec;
    ed.scrollBeat = this.clampScroll(ed.tempo.beat(Math.max(0, Math.min(ed.durationSec, t))));
    this.invalidate();
  }

  // ------------------------------------------------------------------ Eingabe
  private prevent = (e: Event): void => e.preventDefault();

  private local(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent): void => {
    if (!ed.draft) return;
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignorieren */
    }
    const p = this.local(e);
    this.ptrs.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y });
    this.vel = 0;
    if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.entries()];
      const d0 = Math.max(10, Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y));
      const midY = (a[1].y + b[1].y) / 2;
      if (ed.playing === 'chart') ed.stopPlayback();
      this.g = { kind: 'pinch', a: a[0], b: b[0], d0, ppb0: ed.ppb, beat0: this.beatAt(midY) };
      this.invalidate();
      return;
    }
    if (this.ptrs.size > 2) return;
    const secHit = this.sectionHits.find(h => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y - 6 && p.y <= h.y + h.h + 6);
    if (secHit && this.onSection) {
      this.g = { kind: 'dead' };
      this.onSection(secHit.i);
      return;
    }
    const reg = this.region(p.x);
    if (reg === 'mini') {
      if (ed.playing === 'chart') ed.stopPlayback();
      this.g = { kind: 'seek', id: e.pointerId };
      this.seekMini(p.y);
      return;
    }
    if (reg === 'gutter') {
      this.g = { kind: 'scroll', id: e.pointerId, y0: p.y, s0: ed.scrollBeat, samples: [{ t: e.timeStamp, y: p.y }] };
      return;
    }
    const lane = this.laneAt(p.x);
    const raw = this.beatAt(p.y);
    const tol = Math.max(14, this.noteH * 0.9) / ed.ppb;
    const hit = noteAt(ed.chart().notes, lane, raw, tol);
    this.g = { kind: 'pending', id: e.pointerId, lane, beat: raw, hit };
  };

  private onMove = (e: PointerEvent): void => {
    const ptr = this.ptrs.get(e.pointerId);
    if (!ptr || !ed.draft) return;
    const p = this.local(e);
    ptr.x = p.x;
    ptr.y = p.y;
    const g = this.g;
    if (!g) return;
    if (g.kind === 'pinch') {
      const a = this.ptrs.get(g.a);
      const b = this.ptrs.get(g.b);
      if (!a || !b) return;
      const d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
      ed.ppb = Math.max(PPB_MIN, Math.min(PPB_MAX, g.ppb0 * (d / g.d0)));
      const midY = (a.y + b.y) / 2;
      ed.scrollBeat = this.clampScroll(g.beat0 - (this.playY - midY) / ed.ppb);
      this.invalidate();
      return;
    }
    if ('id' in g && g.id !== e.pointerId) return;
    switch (g.kind) {
      case 'seek':
        this.seekMini(p.y);
        return;
      case 'scroll':
        this.scrollTo(g, p.y, e.timeStamp);
        return;
      case 'hold':
        g.end = Math.max(g.start + 1 / ed.snap, snapBeat(this.beatAt(p.y), ed.snap));
        this.invalidate();
        return;
      case 'move':
        g.b = snapBeat(this.beatAt(p.y) - g.grab, ed.snap);
        g.lane = this.laneAt(p.x);
        this.invalidate();
        return;
      case 'pending': {
        const dx = p.x - ptr.x0;
        const dy = p.y - ptr.y0;
        if (Math.hypot(dx, dy) < SLOP) return;
        if (g.hit && g.hit === ed.selected && ed.tool !== 'erase') {
          this.g = { kind: 'move', id: g.id, note: g.hit, grab: g.beat - g.hit.b, b: g.hit.b, lane: g.hit.lane };
          if (ed.playing === 'chart') ed.stopPlayback();
          this.invalidate();
          return;
        }
        if (ed.tool === 'hold' && !g.hit && Math.abs(dy) > Math.abs(dx) && dy < 0) {
          const start = snapBeat(g.beat, ed.snap);
          this.holdStart = null;
          if (ed.playing === 'chart') ed.stopPlayback();
          this.g = { kind: 'hold', id: g.id, lane: g.lane, start, end: Math.max(start + 1 / ed.snap, snapBeat(this.beatAt(p.y), ed.snap)) };
          this.invalidate();
          return;
        }
        const sg: Gesture = { kind: 'scroll', id: g.id, y0: ptr.y0, s0: ed.scrollBeat, samples: [{ t: e.timeStamp, y: p.y }] };
        this.g = sg;
        this.scrollTo(sg, p.y, e.timeStamp);
        return;
      }
    }
  };

  private scrollTo(g: Extract<Gesture, { kind: 'scroll' }>, y: number, t: number): void {
    if (ed.playing === 'chart') {
      ed.stopPlayback();
      g.s0 = ed.scrollBeat;
      g.y0 = y;
    }
    ed.scrollBeat = this.clampScroll(g.s0 + (y - g.y0) / ed.ppb);
    g.samples.push({ t, y });
    if (g.samples.length > 6) g.samples.shift();
    this.invalidate();
  }

  private onUp = (e: PointerEvent): void => {
    const had = this.ptrs.delete(e.pointerId);
    if (!had) return;
    const g = this.g;
    if (!g) return;
    if (g.kind === 'pinch') {
      this.g = this.ptrs.size ? { kind: 'dead' } : null;
      return;
    }
    if (g.kind === 'dead') {
      if (!this.ptrs.size) this.g = null;
      return;
    }
    if (g.id !== e.pointerId) return;
    this.g = null;
    switch (g.kind) {
      case 'scroll': {
        const s = g.samples;
        if (s.length >= 2) {
          const a = s[0];
          const b = s[s.length - 1];
          const dt = (b.t - a.t) / 1000;
          if (dt > 0 && e.timeStamp - b.t < 80) this.vel = (b.y - a.y) / dt / ed.ppb;
          if (Math.abs(this.vel) < 1.5) this.vel = 0;
        }
        this.invalidate();
        return;
      }
      case 'hold':
        this.commitHold(g.lane, g.start, g.end);
        return;
      case 'move':
        this.commitMove(g.note, g.b, g.lane);
        return;
      case 'pending':
        this.tapAt(g.lane, g.beat, g.hit);
        return;
      default:
        this.invalidate();
    }
  };

  private onCancel = (e: PointerEvent): void => {
    this.ptrs.delete(e.pointerId);
    this.g = this.ptrs.size ? { kind: 'dead' } : null;
    this.invalidate();
  };

  private onWheel = (e: WheelEvent): void => {
    if (!ed.draft) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      this.zoom(Math.exp(-e.deltaY * 0.01));
      return;
    }
    if (ed.playing === 'chart') ed.stopPlayback();
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    ed.scrollBeat = this.clampScroll(ed.scrollBeat - px / ed.ppb);
    this.invalidate();
  };

  // ------------------------------------------------------------------ Aktionen
  private inSong(b: number): boolean {
    const t = ed.tempo.time(b);
    return t >= -0.001 && t <= ed.durationSec + 0.001;
  }

  private opts(): { lanes: number; minLen: number } {
    return { lanes: ed.chart().lanes, minLen: 1 / ed.snap };
  }

  private tapAt(lane: number, raw: number, hit: ChartNote | null): void {
    const notes = ed.chart().notes;
    if (ed.tool === 'erase') {
      if (hit) {
        ed.apply(removeNote(notes, hit), 'Note gelöscht');
        ui('uiBack');
      }
      this.invalidate();
      return;
    }
    if (hit) {
      this.holdStart = null;
      ed.select(hit);
      ui('uiMove');
      return;
    }
    if (ed.selected) {
      ed.select(null);
      return;
    }
    const b = snapBeat(raw, ed.snap);
    if (!this.inSong(b)) {
      toast('Außerhalb des Songs', undefined, 'info', 1500);
      return;
    }
    if (ed.tool === 'hold') {
      const hs = this.holdStart;
      if (hs && hs.lane === lane && b > hs.b + 1e-6) {
        this.holdStart = null;
        this.commitHold(lane, hs.b, b);
        return;
      }
      this.holdStart = { lane, b, diff: ed.diff };
      if (!this.hintShown) {
        this.hintShown = true;
        toast('Hold-Anfang gesetzt', 'Zweiter Tipp in derselben Spur setzt das Ende – oder nach oben ziehen.', 'info', 3200);
      }
      this.invalidate();
      return;
    }
    const n: ChartNote = ed.tool === 'swipe' ? { b, lane, type: 'swipe', dir: ed.swipeDir } : { b, lane, type: 'tap' };
    const r = addNote(notes, n, this.opts());
    if (r.error || !r.note) {
      toast(r.error ?? 'Nicht möglich', undefined, 'info', 1600);
      return;
    }
    ed.apply(r.notes, ed.tool === 'swipe' ? 'Swipe gesetzt' : 'Tap gesetzt');
    ui('uiMove');
  }

  private commitHold(lane: number, start: number, end: number): void {
    const len = end - start;
    if (!this.inSong(start)) {
      toast('Außerhalb des Songs', undefined, 'info', 1500);
      this.invalidate();
      return;
    }
    const r = addNote(ed.chart().notes, { b: start, lane, type: 'hold', len }, this.opts());
    if (r.error || !r.note) {
      toast(r.error ?? 'Nicht möglich', undefined, 'info', 1600);
      this.invalidate();
      return;
    }
    ed.apply(r.notes, 'Hold gesetzt');
    ui('uiMove');
  }

  private commitMove(note: ChartNote, b: number, lane: number): void {
    if (Math.abs(b - note.b) < 1e-6 && lane === note.lane) {
      this.invalidate();
      return;
    }
    if (!this.inSong(b)) {
      toast('Außerhalb des Songs', undefined, 'info', 1500);
      this.invalidate();
      return;
    }
    const r = updateNote(ed.chart().notes, note, { b, lane }, this.opts());
    if (r.error || !r.note) {
      toast(r.error ?? 'Nicht möglich', undefined, 'info', 1600);
      this.invalidate();
      return;
    }
    ed.apply(r.notes, 'Note verschoben', r.note);
  }

  // ------------------------------------------------------------------ Darstellung
  private frame = (now: number): void => {
    this.raf = 0;
    if (this.destroyed) return;
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0.016;
    this.lastFrame = now;
    let animate = false;
    if (ed.playing === 'chart' && ed.playback) {
      ed.scrollBeat = ed.tempo.beat(ed.playback.time(now));
      animate = true;
    } else if (this.vel !== 0) {
      ed.scrollBeat += this.vel * dt;
      this.vel *= Math.exp(-dt * 3.2);
      const c = this.clampScroll(ed.scrollBeat);
      if (c !== ed.scrollBeat || Math.abs(this.vel) < 0.2) this.vel = 0;
      ed.scrollBeat = c;
      animate = true;
    }
    // Rand-Autoscroll beim Ziehen von Holds / Verschieben
    const g = this.g;
    if (g && (g.kind === 'hold' || g.kind === 'move')) {
      const p = this.ptrs.get(g.id);
      if (p) {
        let v = 0;
        if (p.y < 56) v = (56 - p.y) * 14;
        else if (p.y > this.H - 30) v = -(p.y - (this.H - 30)) * 14;
        if (v) {
          ed.scrollBeat = this.clampScroll(ed.scrollBeat + (v / ed.ppb) * dt);
          if (g.kind === 'hold') g.end = Math.max(g.start + 1 / ed.snap, snapBeat(this.beatAt(p.y), ed.snap));
          else g.b = snapBeat(this.beatAt(p.y) - g.grab, ed.snap);
          animate = true;
        }
      }
    }
    if (this.dirty || animate || this.pulsing) {
      this.dirty = false;
      this.pulsing = false;
      this.draw(now);
    }
    if (animate || this.pulsing) this.raf = requestAnimationFrame(this.frame);
    else this.lastFrame = 0;
  };

  private draw(now: number): void {
    const { ctx, W, H, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07061b';
    ctx.fillRect(0, 0, W, H);
    if (!ed.draft || !this.sprites) return;
    const chart = ed.chart();
    const lanes = chart.lanes;
    const tm = ed.tempo;
    const bpb = ed.beatsPerBar;
    const bLo = this.beatAt(H + 20);
    const bHi = this.beatAt(-20);
    const lanesR = W - MINI;
    const pal = ed.draft.meta.palette;

    // Spuren
    for (let l = 0; l < lanes; l++) {
      ctx.fillStyle = l % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.045)';
      ctx.fillRect(this.gw + l * this.laneW, 0, this.laneW, H);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    for (let l = 0; l <= lanes; l++) ctx.fillRect(Math.round(this.gw + l * this.laneW) - 0.5, 0, 1, H);

    // Außerhalb des Songs abdunkeln
    const y0 = this.yAt(tm.beat(0));
    const yEnd = this.yAt(tm.beat(ed.durationSec));
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    if (y0 < H) ctx.fillRect(this.gw, Math.max(0, y0), lanesR - this.gw, H - Math.max(0, y0));
    if (yEnd > 0) ctx.fillRect(this.gw, 0, lanesR - this.gw, Math.min(H, yEnd));

    // Abschnitte: Bänder, Randstreifen, antippbare Etiketten
    this.sectionHits = [];
    const secs = ed.draft.sections ?? [];
    ctx.font = `700 10px ${FONT}`;
    ctx.textBaseline = 'middle';
    for (let i = 0; i < secs.length; i++) {
      const s = secs[i];
      const end = i + 1 < secs.length ? secs[i + 1].beat : tm.beat(ed.durationSec);
      if (end < bLo || s.beat > bHi) continue;
      const col = sectionColor(s.name, pal[1]);
      const ya = Math.min(H, this.yAt(s.beat));
      const yb = Math.max(0, this.yAt(end));
      ctx.fillStyle = hexA(col, i % 2 ? 0.03 : 0.055);
      ctx.fillRect(this.gw, yb, lanesR - this.gw, ya - yb);
      ctx.fillStyle = hexA(col, 0.75);
      ctx.fillRect(this.gw, yb, 3, ya - yb);
      if (s.beat >= bLo && s.beat <= bHi) {
        const y = Math.round(this.yAt(s.beat));
        ctx.fillStyle = hexA(col, 0.6);
        ctx.fillRect(this.gw, y - 1, lanesR - this.gw, 2);
        const label = `${s.name} ▾`;
        const tw = ctx.measureText(label).width;
        const lw = tw + 16;
        const lh = 20;
        const lx = this.gw + 6;
        const ly = y - lh - 3;
        ctx.fillStyle = hexA(col, 0.92);
        roundRect(ctx, lx, ly, lw, lh, 10);
        ctx.fill();
        ctx.fillStyle = '#0b0620';
        ctx.fillText(label, lx + 8, ly + lh / 2 + 0.5);
        this.sectionHits.push({ x: lx, y: ly, w: lw, h: lh, i });
      }
    }

    // Stille Passagen
    const eng = ed.analysis?.engine;
    if (eng) {
      for (const [a, b] of eng.silences) {
        const ya = this.yAt(tm.beat(a));
        const yb = this.yAt(tm.beat(b));
        if (ya < 0 || yb > H) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(this.gw, yb, lanesR - this.gw, ya - yb);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(this.gw + 0.5, yb + 0.5, lanesR - this.gw - 1, ya - yb - 1);
        ctx.setLineDash([]);
        if (ya - yb > 24) {
          ctx.fillStyle = 'rgba(245,242,255,0.45)';
          ctx.font = `600 10px ${FONT}`;
          ctx.fillText('Stille', lanesR - 40, (ya + yb) / 2);
        }
      }
    }

    // Raster
    const div = ed.snap;
    const step = 1 / div;
    const subVisible = step * ed.ppb >= 7;
    const beatVisible = ed.ppb >= 9;
    const k0 = Math.ceil(bLo * div);
    const k1 = Math.floor(bHi * div);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.font = `700 11px ${DISPLAY}`;
    for (let k = k0; k <= k1 && k - k0 < 4000; k++) {
      const b = k / div;
      const isBeat = k % div === 0;
      const isBar = isBeat && (((b % bpb) + bpb) % bpb) === 0;
      if (!isBeat && !subVisible) continue;
      if (isBeat && !isBar && !beatVisible) continue;
      const y = Math.round(this.yAt(b)) + 0.5;
      if (isBar) {
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillRect(this.gw, y - 0.75, lanesR - this.gw, 1.5);
        const bar = Math.round(b / bpb) + 1;
        ctx.fillStyle = bar === 1 ? pal[0] : 'rgba(245,242,255,0.7)';
        ctx.fillText(String(bar), WAVE - 5, y);
      } else if (isBeat) {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(this.gw, y - 0.5, lanesR - this.gw, 1);
      } else {
        const trip = div % 3 === 0;
        ctx.fillStyle = trip ? 'rgba(255,207,90,0.09)' : 'rgba(255,255,255,0.055)';
        ctx.fillRect(this.gw, y - 0.5, lanesR - this.gw, 1);
      }
    }
    ctx.textAlign = 'left';

    // Wellenform (links)
    const pk = ed.peaks;
    if (pk) {
      const dd = ed.buffer ? ed.buffer.duration - ed.durationSec : 0;
      const cx = WAVE / 2 - 3;
      const half = WAVE / 2 - 8;
      ctx.fillStyle = hexA(pal[0], 0.5);
      for (let y = 0; y < H; y += 2) {
        const ta = tm.time(this.beatAt(y + 2)) + dd;
        const tb = tm.time(this.beatAt(y)) + dd;
        if (tb < 0 || ta > ed.durationSec + dd) continue;
        const v = peakIn(pk, ta, tb);
        if (v <= 0.01) continue;
        const w = Math.max(1, v * half);
        ctx.fillRect(cx - w, y, w * 2, 1.6);
      }
    }

    // Spektrogramm und Ereignis-Schiene
    if (eng) {
      const dd2 = ed.buffer ? ed.buffer.duration - ed.durationSec : 0;
      let x = WAVE;
      const tLo = tm.time(bLo);
      const tHi = tm.time(bHi);
      if (ed.showSpectro) {
        if (this.spectro.src !== eng.spectro) this.spectro = { src: eng.spectro, tiles: buildSpectroTiles(eng.spectro) };
        const tiles = this.spectro.tiles;
        if (tiles) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, 0, SPEC_W - 1, H);
          ctx.clip();
          ctx.imageSmoothingEnabled = true;
          drawSpectro(ctx, tiles, x, SPEC_W - 1, tLo + dd2, tHi + dd2, tb => this.yAt(tm.beat(tb - dd2)));
          ctx.restore();
        }
        x += SPEC_W;
      }
      if (ed.showEvents) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x, 0, EVR_W - 1, H);
        const colW = (EVR_W - 3) / EVENT_KINDS.length;
        for (const e of eng.events) {
          if (e.t + e.dur < tLo - 0.1 || e.t > tHi + 0.1) continue;
          const y = this.yAt(tm.beat(e.t));
          const col = EVENT_COLORS[e.kind];
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.min(1, e.strength));
          if (e.dur > HOLD_WORTHY_SEC) {
            const ye = this.yAt(tm.beat(e.t + Math.min(e.dur, 4)));
            const k = EVENT_KINDS.indexOf(e.kind);
            ctx.fillRect(x + 1 + k * colW, ye, Math.max(1.5, colW), y - ye);
          }
          ctx.fillRect(x + 1, y - 1, EVR_W - 3, 2);
        }
        ctx.globalAlpha = 1;
      }
    }

    // Noten
    const sel = ed.selected;
    const g = this.g;
    const moving = g && g.kind === 'move' ? g : null;
    const playT = ed.playing === 'chart' ? tm.time(ed.scrollBeat) : -1;
    for (const n of chart.notes) {
      const end = noteEnd(n);
      if (end < bLo - 1 || n.b > bHi + 1) continue;
      if (moving && moving.note === n) continue;
      this.drawNote(n, n === sel, 1);
      if (playT >= 0) {
        const dtp = playT - tm.time(n.b);
        if (dtp >= 0 && dtp < 0.18) this.flash(n.lane, 1 - dtp / 0.18, n.type);
      }
    }
    if (moving) this.drawNote({ ...moving.note, b: moving.b, lane: moving.lane }, true, 0.9);
    if (g && g.kind === 'hold') this.drawNote({ b: g.start, lane: g.lane, type: 'hold', len: g.end - g.start }, true, 0.75);
    if (this.holdStart) {
      const hs = this.holdStart;
      const pulse = 0.55 + 0.3 * Math.sin(now / 160);
      ctx.save();
      ctx.globalAlpha = pulse;
      this.drawNote({ b: hs.b, lane: hs.lane, type: 'hold', len: 1e-4 }, false, 1);
      ctx.restore();
      this.pulsing = true;
    }

    // Abspiellinie
    const py = this.playY;
    const grad = ctx.createLinearGradient(this.gw, 0, lanesR, 0);
    grad.addColorStop(0, '#5ff3ff');
    grad.addColorStop(0.5, '#8b6bff');
    grad.addColorStop(1, '#ff5fd2');
    ctx.fillStyle = 'rgba(139,107,255,0.18)';
    ctx.fillRect(this.gw, py - 6, lanesR - this.gw, 12);
    ctx.fillStyle = grad;
    ctx.fillRect(this.gw, py - 1, lanesR - this.gw, 2);
    // Zeit-Pille im Rand
    const label = fmtClock(tm.time(ed.scrollBeat));
    ctx.font = `700 9px ${DISPLAY}`;
    const tw = ctx.measureText(label).width;
    const pw = Math.min(WAVE - 3, tw + 10);
    ctx.fillStyle = '#f5f2ff';
    roundRect(ctx, 2, py - 9, pw, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#0b0620';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 2 + (pw - tw) / 2, py + 0.5);

    this.drawMini(chart.notes);
  }

  private flash(lane: number, a: number, type: ChartNote['type']): void {
    const ctx = this.ctx;
    const x = this.laneX(lane);
    const col = COLORS[type][1];
    ctx.save();
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    const r = this.noteW * 0.35 + (1 - a) * this.noteW * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, this.playY, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawNote(n: ChartNote, selected: boolean, alpha: number): void {
    const ctx = this.ctx;
    const sp = this.sprites![n.type];
    const x = this.laneX(n.lane);
    const y = this.yAt(n.b);
    const dpr = this.dpr;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (n.type === 'hold') {
      const ye = this.yAt(n.b + (n.len ?? 0));
      const bw = this.noteW * 0.36;
      const g = ctx.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
      g.addColorStop(0, hexA(COLORS.hold[2], 0.55));
      g.addColorStop(0.5, hexA(COLORS.hold[1], 0.8));
      g.addColorStop(1, hexA(COLORS.hold[2], 0.55));
      ctx.fillStyle = g;
      roundRect(ctx, x - bw / 2, ye, bw, Math.max(1, y - ye), bw / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242,233,255,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Ende
      ctx.fillStyle = COLORS.hold[0];
      roundRect(ctx, x - this.noteW * 0.3, ye - 3, this.noteW * 0.6, 6, 3);
      ctx.fill();
      if (n.dir) this.arrow(x, ye - 12, n.dir, 9, COLORS.swipe[1]);
      if (selected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        roundRect(ctx, x - bw / 2 - 3, ye - 5, bw + 6, y - ye + 10, bw / 2 + 3);
        ctx.stroke();
      }
    }
    const iw = sp.img.width / dpr;
    const ih = sp.img.height / dpr;
    ctx.drawImage(sp.img, x - iw / 2, y - ih / 2, iw, ih);
    if (n.type === 'swipe' && n.dir) this.arrow(x, y, n.dir, this.noteH * 0.42, '#3a1c00');
    if (selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = 'rgba(255,255,255,0.9)';
      ctx.shadowBlur = 10;
      roundRect(ctx, x - this.noteW / 2 - 4, y - this.noteH / 2 - 4, this.noteW + 8, this.noteH + 8, this.noteH / 2 + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private arrow(x: number, y: number, dir: SwipeDir, s: number, color: string): void {
    const ctx = this.ctx;
    const rot = dir === 'up' ? 0 : dir === 'right' ? Math.PI / 2 : dir === 'down' ? Math.PI : -Math.PI / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, s * 0.38);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.45);
    ctx.lineTo(0, -s * 0.55);
    ctx.lineTo(s, s * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  private drawMini(notes: ChartNote[]): void {
    const { ctx, W, H, dpr } = this;
    const x0 = W - MINI;
    const key = `${W}x${H}@${dpr}|${ed.durationSec.toFixed(2)}|${ed.draft!.timing.offsetSec}|${ed.bpm}|${ed.diff}`;
    if (!this.mini || this.mini.notes !== notes || this.mini.key !== key) {
      const c = this.mini?.canvas ?? document.createElement('canvas');
      c.width = Math.round(MINI * dpr);
      c.height = Math.round(H * dpr);
      const m = c.getContext('2d')!;
      m.setTransform(dpr, 0, 0, dpr, 0, 0);
      m.fillStyle = '#0d0a2a';
      m.fillRect(0, 0, MINI, H);
      const tm = ed.tempo;
      const pal = ed.draft!.meta.palette;
      // Abschnittsenergie als Balken links
      const secs = ed.draft!.sections ?? [];
      for (let i = 0; i < secs.length; i++) {
        const ta = tm.time(secs[i].beat);
        const tb = i + 1 < secs.length ? tm.time(secs[i + 1].beat) : ed.durationSec;
        const ya = this.miniY(ta);
        const yb = this.miniY(tb);
        m.fillStyle = hexA(pal[1], 0.15 + secs[i].energy * 0.35);
        m.fillRect(0, yb, 3, ya - yb);
      }
      // Wellenform-Hülle
      if (ed.peaks) {
        m.fillStyle = 'rgba(255,255,255,0.08)';
        const pk = ed.peaks;
        for (let y = 8; y < H - 8; y += 2) {
          const t1 = ((H - 8 - y) / (H - 16)) * ed.durationSec;
          const t0 = ((H - 8 - y - 2) / (H - 16)) * ed.durationSec;
          const v = peakIn(pk, Math.min(t0, t1), Math.max(t0, t1));
          m.fillRect(4, y, (MINI - 6) * v, 1.5);
        }
      }
      for (const n of notes) {
        const y = this.miniY(tm.time(n.b));
        m.fillStyle = COLORS[n.type][1];
        m.globalAlpha = 0.7;
        const lw = (MINI - 8) / 3;
        m.fillRect(5 + n.lane * lw, y - 0.5, lw - 1, 1);
      }
      m.globalAlpha = 1;
      this.mini = { canvas: c, notes, key };
    }
    ctx.drawImage(this.mini.canvas, x0, 0, MINI, H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x0, 0, 1, H);
    // Sichtbarer Bereich
    const tm = ed.tempo;
    const ya = this.miniY(Math.max(0, tm.time(this.beatAt(H))));
    const yb = this.miniY(Math.min(ed.durationSec, tm.time(this.beatAt(0))));
    ctx.strokeStyle = 'rgba(245,242,255,0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 1.5, Math.min(ya, yb) - 0.5, MINI - 3, Math.max(3, Math.abs(ya - yb)) + 1);
    const yp = this.miniY(tm.time(ed.scrollBeat));
    ctx.fillStyle = '#ff5fd2';
    ctx.fillRect(x0, yp - 1, MINI, 2);
  }
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

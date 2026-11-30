// Touch-Eingabe mit minimaler Latenz: Pointer-Events werden sofort im Handler verarbeitet und mit dem
// Hardware-Zeitstempel (event.timeStamp) bewertet – unabhängig von der Bildrate.
import type { SwipeDir } from '../core/types';

export interface InputSink {
  press(pointerId: number, lane: number, perfMs: number): void;
  swipe(pointerId: number, lane: number, dir: SwipeDir, perfMs: number, startPerfMs: number): void;
  release(pointerId: number, perfMs: number): void;
}

interface Track {
  lane: number;
  ax: number;
  ay: number;
  at: number;
  lastSwipeAt: number;
  startLane: number;
}

export class TouchInput {
  private tracks = new Map<number, Track>();
  enabled = true;
  private readonly onDown: (e: PointerEvent) => void;
  private readonly onMove: (e: PointerEvent) => void;
  private readonly onUp: (e: PointerEvent) => void;
  private readonly onTouch: (e: TouchEvent) => void;

  constructor(
    private readonly el: HTMLElement,
    private readonly laneAtX: (x: number) => number,
    private readonly sink: InputSink,
    private threshold = 26,
  ) {
    this.onDown = e => this.down(e);
    this.onMove = e => this.move(e);
    this.onUp = e => this.up(e);
    // iOS: Standardgesten (Scrollen, Lupe, Doppeltipp-Zoom) unterdrücken
    this.onTouch = e => {
      if (isUi(e.target)) return;
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener('pointerdown', this.onDown, { passive: false });
    el.addEventListener('pointermove', this.onMove, { passive: false });
    el.addEventListener('pointerup', this.onUp, { passive: false });
    el.addEventListener('pointercancel', this.onUp, { passive: false });
    el.addEventListener('lostpointercapture', this.onUp as EventListener);
    el.addEventListener('touchstart', this.onTouch, { passive: false });
    el.addEventListener('touchmove', this.onTouch, { passive: false });
  }

  setThreshold(px: number): void {
    this.threshold = px;
  }

  dispose(): void {
    const el = this.el;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    el.removeEventListener('lostpointercapture', this.onUp as EventListener);
    el.removeEventListener('touchstart', this.onTouch);
    el.removeEventListener('touchmove', this.onTouch);
    this.tracks.clear();
  }

  /** Alle aktiven Finger lösen (Pause/Unterbrechung). */
  reset(perfMs = performance.now()): void {
    for (const id of [...this.tracks.keys()]) this.sink.release(id, perfMs);
    this.tracks.clear();
  }

  private stamp(e: Event): number {
    const ts = e.timeStamp;
    const now = performance.now();
    // Manche Engines liefern Epoch-Zeitstempel; nur plausible Werte übernehmen.
    return ts > 0 && ts <= now + 5 && now - ts < 1000 ? ts : now;
  }

  private down(e: PointerEvent): void {
    if (isUi(e.target)) return;
    if (e.cancelable) e.preventDefault();
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = this.stamp(e);
    const lane = this.laneAtX(e.clientX);
    this.tracks.set(e.pointerId, { lane, ax: e.clientX, ay: e.clientY, at: t, lastSwipeAt: -1e9, startLane: lane });
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* ignorieren */
    }
    this.sink.press(e.pointerId, lane, t);
  }

  private move(e: PointerEvent): void {
    const tr = this.tracks.get(e.pointerId);
    if (!tr || !this.enabled) return;
    if (e.cancelable) e.preventDefault();
    const t = this.stamp(e);
    this.detect(e.pointerId, tr, e.clientX, e.clientY, t, 1);
  }

  private detect(id: number, tr: Track, x: number, y: number, t: number, factor: number): boolean {
    const dx = x - tr.ax;
    const dy = y - tr.ay;
    const dist = Math.hypot(dx, dy);
    if (dist < this.threshold * factor) {
      // Langsames Driften: Anker nachziehen, damit ein späterer Flick erkannt wird
      if (t - tr.at > 260) {
        tr.ax += dx * 0.5;
        tr.ay += dy * 0.5;
        tr.at = t - 120;
      }
      return false;
    }
    if (t - tr.lastSwipeAt < 70) return false;
    const dir: SwipeDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    this.sink.swipe(id, tr.lane, dir, t, tr.at);
    tr.lastSwipeAt = t;
    tr.ax = x;
    tr.ay = y;
    tr.at = t;
    tr.lane = this.laneAtX(x);
    return true;
  }

  private up(e: PointerEvent): void {
    const tr = this.tracks.get(e.pointerId);
    if (!tr) return;
    if (e.cancelable) e.preventDefault();
    const t = this.stamp(e);
    // Flick beim Abheben (letztes Stück Bewegung ohne move-Ereignis)
    if (e.type === 'pointerup' && this.enabled) this.detect(e.pointerId, tr, e.clientX, e.clientY, t, 0.7);
    this.tracks.delete(e.pointerId);
    this.sink.release(e.pointerId, t);
  }
}

/** Bedienelemente (Pause-Knopf, Overlays) sind mit data-ui markiert und keine Spieleingaben. */
function isUi(t: EventTarget | null): boolean {
  return !!(t && (t as Element).closest && (t as Element).closest('[data-ui]'));
}

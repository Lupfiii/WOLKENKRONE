// Abbildung performance.now() -> AudioContext-Zeit (hörbare Ausgabezeit), wie im SongPlayer.
import type { AudioEngine } from './engine';

export class ContextClock {
  private offset = NaN;
  constructor(private readonly engine: AudioEngine) {}

  sync(perfNow = performance.now()): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    let raw: number;
    const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
    if (ts && ts.performanceTime && ts.contextTime && ts.performanceTime > 0) raw = ts.contextTime - ts.performanceTime / 1000;
    else raw = ctx.currentTime - this.engine.reportedLatency() - perfNow / 1000;
    if (!Number.isFinite(this.offset) || Math.abs(raw - this.offset) > 0.04) this.offset = raw;
    else this.offset += (raw - this.offset) * 0.06;
  }

  /** Hörbare ctx-Zeit zu einem performance.now()-Zeitpunkt. */
  ctxAt(perfMs: number): number {
    if (!Number.isFinite(this.offset)) this.sync(perfMs);
    return perfMs / 1000 + this.offset;
  }
}

// SongPlayer: sample-genaue Wiedergabe eines AudioBuffers mit präziser Song-Uhr.
// Zeitreferenz ist die Audio-Hardware-Uhr (AudioContext), nicht die Bildrate:
//  * songTime(perfMs) bildet einen performance.now()-Zeitpunkt (z. B. event.timeStamp eines Touches) auf die
//    Audiodatei-Zeit ab, die zu diesem Moment hörbar ist.
//  * Abbildung perf -> ctx über getOutputTimestamp() (enthält die Ausgabelatenz), sonst über currentTime
//    mit Jitter-Filter und gemeldeter Latenz.
import type { AudioEngine } from './engine';

export class SongPlayer {
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode;
  /** ctx-Zeit, zu der Songzeit `startSong` erklingt (ohne Ausgabelatenz). */
  private startCtx = 0;
  private startSong = 0;
  private rate = 1;
  private playing = false;
  private pausedAt = 0;
  // perf->ctx Abbildung
  private offset = NaN; // ctxTime - perf/1000
  private lastRaw = NaN;
  private endedCb: (() => void) | null = null;

  constructor(private readonly engine: AudioEngine, readonly buffer: AudioBuffer) {
    const ctx = engine.ensure();
    this.gain = ctx.createGain();
    this.gain.connect(engine.music);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get duration(): number {
    return this.buffer.duration - this.engine.decoderDelay;
  }

  get playbackRate(): number {
    return this.rate;
  }

  onEnded(cb: () => void): void {
    this.endedCb = cb;
  }

  /**
   * Startet ab Songzeit `from` (darf negativ sein = Vorlauf). `delay` = Planungsvorlauf in s.
   * Gibt die ctx-Startzeit zurück.
   */
  play(from: number, delay = 0.06, rate = 1): number {
    this.stopSource();
    const ctx = this.engine.ensure();
    this.rate = rate;
    const when = ctx.currentTime + delay;
    this.startCtx = when;
    this.startSong = from;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = rate;
    src.connect(this.gain);
    const dd = this.engine.decoderDelay;
    if (from >= 0) src.start(when, Math.max(0, from + dd));
    else src.start(when + -from / rate, Math.max(0, dd));
    src.onended = () => {
      if (this.src === src && this.playing) {
        this.playing = false;
        this.endedCb?.();
      }
    };
    this.src = src;
    this.playing = true;
    this.gain.gain.cancelScheduledValues(when);
    this.gain.gain.setValueAtTime(1, when);
    this.offset = NaN;
    return when;
  }

  /** Pausiert und liefert die Songzeit der Pause. */
  pause(): number {
    const t = this.songTimeNowRaw();
    this.pausedAt = t;
    this.stopSource();
    this.playing = false;
    return t;
  }

  get pausedTime(): number {
    return this.pausedAt;
  }

  stop(): void {
    this.stopSource();
    this.playing = false;
  }

  /** Sanft ausblenden und stoppen (Ende/Scheitern). */
  fadeOut(sec: number, slowDown = false): void {
    const ctx = this.engine.ensure();
    const t = ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(this.gain.gain.value, t);
    this.gain.gain.linearRampToValueAtTime(0, t + sec);
    if (slowDown && this.src) {
      this.src.playbackRate.cancelScheduledValues(t);
      this.src.playbackRate.setValueAtTime(this.rate, t);
      this.src.playbackRate.linearRampToValueAtTime(this.rate * 0.35, t + sec);
    }
    const s = this.src;
    window.setTimeout(() => {
      if (this.src === s) this.stop();
    }, sec * 1000 + 50);
  }

  dispose(): void {
    this.stop();
    try {
      this.gain.disconnect();
    } catch {
      /* ignorieren */
    }
  }

  private stopSource(): void {
    if (this.src) {
      try {
        this.src.onended = null;
        this.src.stop();
      } catch {
        /* bereits gestoppt */
      }
      try {
        this.src.disconnect();
      } catch {
        /* ignorieren */
      }
      this.src = null;
    }
  }

  /** Songzeit ohne Latenz-Abbildung (für Pause). */
  private songTimeNowRaw(): number {
    const ctx = this.engine.ctx;
    if (!ctx || !this.playing) return this.pausedAt;
    return this.startSong + (ctx.currentTime - this.startCtx) * this.rate;
  }

  /** Aktualisiert die perf->ctx-Abbildung (einmal pro Frame aufrufen). */
  sync(perfNow: number): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    let raw: number;
    const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
    if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0 && ts.contextTime > 0) {
      raw = ts.contextTime - ts.performanceTime / 1000;
    } else {
      raw = ctx.currentTime - this.engine.reportedLatency() - perfNow / 1000;
    }
    this.lastRaw = raw;
    if (!Number.isFinite(this.offset) || Math.abs(raw - this.offset) > 0.04) this.offset = raw;
    else this.offset += (raw - this.offset) * 0.06;
  }

  /** Hörbare Songzeit zum performance.now()-Zeitpunkt `perfMs`. */
  songTime(perfMs: number): number {
    if (!this.playing) return this.pausedAt;
    if (!Number.isFinite(this.offset)) this.sync(perfMs);
    const ctxT = perfMs / 1000 + this.offset;
    return this.startSong + (ctxT - this.startCtx) * this.rate;
  }

  /** Diagnose: aktuelle Abbildung und Rohwert. */
  debug(): { offset: number; raw: number } {
    return { offset: this.offset, raw: this.lastRaw };
  }
}

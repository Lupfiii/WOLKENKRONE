// Editor-Wiedergabe: SongPlayer (gleiche Uhr/Decoder-Korrektur wie im Spiel) + vorausplanendes
// Metronom und Noten-Klicks über Web-Audio-Zeitplanung (ctx.currentTime), unabhängig von der Bildrate.
import { audio } from '../audio/engine';
import { SongPlayer } from '../audio/player';
import type { TempoMap } from '../core/tempo';
import { sfx } from '../ui/store';

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

export interface PlaybackOptions {
  tempo: TempoMap;
  beatsPerBar: number;
  metronome: boolean;
  /** Notenzeiten (s, sortiert) für Klicks – null = aus. */
  hits: number[] | null;
}

export class EditorPlayback {
  private player: SongPlayer;
  private timer = 0;
  private startCtx = 0;
  private startSong = 0;
  private nextBeat = 0;
  private hitIdx = 0;
  private opts: PlaybackOptions | null = null;
  private endCb: (() => void) | null = null;
  playing = false;

  constructor(readonly buffer: AudioBuffer) {
    this.player = new SongPlayer(audio, buffer);
    this.player.onEnded(() => {
      this.halt();
      this.endCb?.();
    });
  }

  get duration(): number {
    return this.player.duration;
  }

  onEnded(cb: () => void): void {
    this.endCb = cb;
  }

  /** Startet ab Songzeit `from` (s). Muss nach audio.unlock() (Geste) aufgerufen werden. */
  start(from: number, o: PlaybackOptions): void {
    this.halt();
    sfx.init();
    const t0 = Math.max(0, Math.min(from, Math.max(0, this.duration - 0.05)));
    this.opts = o;
    this.startSong = t0;
    this.startCtx = this.player.play(t0, 0.08);
    this.playing = true;
    this.resetCursors(t0);
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), TICK_MS);
  }

  /** Optionen während der Wiedergabe ändern (Metronom/Klicks an/aus, geänderte Noten). */
  update(o: Partial<PlaybackOptions>): void {
    if (!this.opts) return;
    this.opts = { ...this.opts, ...o };
    if (this.playing) this.resetCursors(this.ctxToSong((audio.ctx?.currentTime ?? 0) + LOOKAHEAD));
  }

  /** Stoppt und liefert die Songzeit der Unterbrechung. */
  stop(): number {
    if (!this.playing) return this.player.pausedTime;
    const t = this.player.pause();
    this.halt();
    return t;
  }

  /** Hörbare Songzeit zum performance.now()-Zeitpunkt. */
  time(perfMs: number): number {
    if (!this.playing) return this.player.pausedTime;
    this.player.sync(perfMs);
    return this.player.songTime(perfMs);
  }

  dispose(): void {
    this.halt();
    this.player.dispose();
    this.endCb = null;
  }

  private halt(): void {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
    if (this.playing) {
      this.playing = false;
      this.player.stop();
    }
  }

  private ctxToSong(ctxT: number): number {
    return this.startSong + (ctxT - this.startCtx);
  }

  private resetCursors(fromSong: number): void {
    const o = this.opts;
    if (!o) return;
    this.nextBeat = Math.ceil(o.tempo.beat(fromSong) - 1e-6);
    const hits = o.hits;
    let lo = 0;
    if (hits) {
      let hi = hits.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (hits[mid] < fromSong - 1e-6) lo = mid + 1;
        else hi = mid;
      }
    }
    this.hitIdx = lo;
  }

  private schedule(): void {
    const ctx = audio.ctx;
    const o = this.opts;
    if (!ctx || !o || !this.playing) return;
    const horizon = this.ctxToSong(ctx.currentTime + LOOKAHEAD);
    const now = this.ctxToSong(ctx.currentTime);
    if (o.metronome) {
      let guard = 0;
      for (;;) {
        const t = o.tempo.time(this.nextBeat);
        if (t > horizon || guard++ > 64) break;
        if (t >= now - 0.005 && t >= this.startSong - 0.001) {
          const bar = ((this.nextBeat % o.beatsPerBar) + o.beatsPerBar) % o.beatsPerBar === 0;
          sfx.play(bar ? 'metroHi' : 'metroLo', { when: this.startCtx + (t - this.startSong), volume: bar ? 0.9 : 0.7 });
        }
        this.nextBeat++;
      }
    } else {
      this.nextBeat = Math.ceil(o.tempo.beat(horizon) - 1e-6);
    }
    const hits = o.hits;
    if (hits) {
      let guard = 0;
      while (this.hitIdx < hits.length && hits[this.hitIdx] <= horizon && guard++ < 64) {
        const t = hits[this.hitIdx++];
        if (t >= now - 0.005) sfx.play('tapSoft', { when: this.startCtx + (t - this.startSong), volume: 1.4 });
      }
    }
  }
}

// Menümusik: Song-Vorschauen mit Überblendung (kleine Puffer, kein Streaming nötig).
import type { AudioEngine } from './engine';

export class PreviewPlayer {
  private cur: { src: AudioBufferSourceNode; gain: GainNode; key: string } | null = null;
  private wanted = '';

  constructor(private readonly engine: AudioEngine) {}

  get playingKey(): string {
    return this.cur?.key ?? '';
  }

  play(key: string, buffer: AudioBuffer, start = 0, volume = 0.75): void {
    const ctx = this.engine.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.cur?.key === key) return;
    this.wanted = key;
    this.stop(0.6);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const loopStart = Math.min(start, Math.max(0, buffer.duration - 2));
    src.loopStart = loopStart;
    src.loopEnd = buffer.duration;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.9);
    src.connect(gain);
    gain.connect(this.engine.music);
    src.start(ctx.currentTime + 0.02, loopStart);
    this.cur = { src, gain, key };
  }

  isWanted(key: string): boolean {
    return this.wanted === key;
  }

  stop(fade = 0.5): void {
    this.wanted = '';
    const c = this.cur;
    this.cur = null;
    const ctx = this.engine.ctx;
    if (!c || !ctx) return;
    const t = ctx.currentTime;
    c.gain.gain.cancelScheduledValues(t);
    c.gain.gain.setValueAtTime(c.gain.gain.value, t);
    c.gain.gain.linearRampToValueAtTime(0, t + fade);
    try {
      c.src.stop(t + fade + 0.05);
    } catch {
      /* bereits gestoppt */
    }
    c.src.onended = () => {
      try {
        c.gain.disconnect();
        c.src.disconnect();
      } catch {
        /* ignorieren */
      }
    };
  }
}

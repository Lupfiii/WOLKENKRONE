// Audio-Engine: ein AudioContext für das ganze Spiel, iOS-Freischaltung, Unterbrechungen, Busse, Analyser.
// iOS-Besonderheiten:
//  * AudioContext darf erst in einer Nutzergeste starten (resume()).
//  * navigator.audioSession.type = 'playback' (iOS 17+) spielt auch bei Stummschalter.
//    Fallback für ältere Versionen: stilles <audio>-Element in der Geste (schaltet die Audio-Session um).
//  * Zustand 'interrupted' (Anruf, Siri, App-Wechsel) -> Spiel pausieren, Fortsetzen nur per Geste.

type Listener = (state: string) => void;

interface AudioSessionLike {
  type: string;
}

const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  sfx!: GainNode;
  analyser!: AnalyserNode;
  /** Gemessener Versatz des MP3-Decoders (s): Audiodatei-Zeit t liegt im Puffer bei t + decoderDelay. */
  decoderDelay = 0;
  private listeners = new Set<Listener>();
  private silentEl: HTMLAudioElement | null = null;
  private unlocked = false;
  private freq: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private probeDone = false;

  get state(): string {
    return this.ctx?.state ?? 'locked';
  }

  get isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  onState(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const l of this.listeners) l(this.state);
  }

  /** Erzeugt den Kontext (falls nötig). Darf außerhalb von Gesten aufgerufen werden (bleibt dann 'suspended'). */
  ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const nav = navigator as Navigator & { audioSession?: AudioSessionLike };
    try {
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      /* ältere Safari-Versionen */
    }
    const Ctor: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.6;
    this.music.connect(this.analyser);
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.master.connect(ctx.destination);
    this.freq = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    ctx.addEventListener('statechange', () => this.emit());
    return ctx;
  }

  /** In einer Nutzergeste aufrufen (pointerup/click/touchend). */
  async unlock(): Promise<void> {
    const ctx = this.ensure();
    const nav = navigator as Navigator & { audioSession?: AudioSessionLike };
    if (!nav.audioSession && !this.silentEl && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      // Fallback (< iOS 17): stilles Media-Element schaltet die Session auf „playback“.
      try {
        const el = new Audio(SILENT_WAV);
        el.loop = true;
        el.setAttribute('playsinline', '');
        el.volume = 0.01;
        void el.play().catch(() => undefined);
        this.silentEl = el;
      } catch {
        /* ignorieren */
      }
    }
    // 1-Sample-Puffer abspielen: entsperrt die Ausgabe auf iOS zuverlässig.
    try {
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignorieren */
    }
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        /* wird beim nächsten Tap erneut versucht */
      }
    }
    this.unlocked = ctx.state === 'running';
    this.emit();
    if (this.unlocked && !this.probeDone) void this.measureDecoderDelay();
  }

  async suspend(): Promise<void> {
    if (this.ctx && this.ctx.state === 'running') {
      try {
        await this.ctx.suspend();
      } catch {
        /* ignorieren */
      }
    }
  }

  setVolumes(music: number, sfx: number): void {
    if (!this.ctx) this.ensure();
    const t = this.ctx!.currentTime;
    this.music.gain.setTargetAtTime(Math.max(0, Math.min(1.5, music)), t, 0.02);
    this.sfx.gain.setTargetAtTime(Math.max(0, Math.min(1.5, sfx)), t, 0.02);
  }

  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    const ctx = this.ensure();
    // Safari: Promise-Variante + Callback-Fallback
    return await new Promise<AudioBuffer>((resolve, reject) => {
      try {
        const p = ctx.decodeAudioData(data, resolve, reject);
        if (p && typeof (p as Promise<AudioBuffer>).then === 'function') (p as Promise<AudioBuffer>).then(resolve, reject);
      } catch (e) {
        reject(e as Error);
      }
    });
  }

  /**
   * Misst den Decoder-Versatz mit einer Klick-Probe, die exakt wie die Songs kodiert ist
   * (Klick bei 0,500 s). Manche Decoder entfernen das Encoder-Delay, andere nicht.
   */
  async measureDecoderDelay(url = 'audio/sync-probe.mp3'): Promise<number> {
    this.probeDone = true;
    try {
      const res = await fetch(url);
      if (!res.ok) return this.decoderDelay;
      const buf = await this.decode(await res.arrayBuffer());
      const ch = buf.getChannelData(0);
      let idx = -1;
      for (let i = 0; i < ch.length; i++) {
        if (Math.abs(ch[i]) > 0.45) {
          idx = i;
          break;
        }
      }
      if (idx >= 0) {
        const d = idx / buf.sampleRate - 0.5;
        // Plausibilitätsgrenze: ±80 ms
        if (Math.abs(d) < 0.08) this.decoderDelay = d;
      }
    } catch {
      /* Probe optional */
    }
    return this.decoderDelay;
  }

  /** Grobe Ausgabelatenz (s), falls der Browser sie meldet (Safari meist nicht). */
  reportedLatency(): number {
    const c = this.ctx as (AudioContext & { outputLatency?: number }) | null;
    if (!c) return 0;
    return (c.baseLatency || 0) + (c.outputLatency || 0);
  }

  /** Musikreaktive Energie: Bass, Mitten, Höhen (0..1). */
  energy(out: { bass: number; mid: number; high: number; level: number }): void {
    if (!this.ctx || !this.analyser) {
      out.bass = out.mid = out.high = out.level = 0;
      return;
    }
    this.analyser.getByteFrequencyData(this.freq);
    const f = this.freq;
    const n = f.length;
    const binHz = this.ctx.sampleRate / 2 / n;
    let b = 0, m = 0, h = 0, bn = 0, mn = 0, hn = 0;
    for (let i = 1; i < n; i++) {
      const hz = i * binHz;
      const v = f[i] / 255;
      if (hz < 160) { b += v; bn++; }
      else if (hz < 2500) { m += v; mn++; }
      else if (hz < 12000) { h += v; hn++; }
    }
    out.bass = bn ? b / bn : 0;
    out.mid = mn ? m / mn : 0;
    out.high = hn ? h / hn : 0;
    out.level = (out.bass * 0.5 + out.mid * 0.35 + out.high * 0.15);
  }
}

export const audio = new AudioEngine();

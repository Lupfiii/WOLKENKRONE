// Audio-Engine des TV (zentrale Audioquelle). Web Audio: Busse, Kompressor, Hall, SFX-Puffer, Synthese, Musik.
// Smartphones nutzen diese Engine nicht → keine parallele Wiedergabe auf vielen Geräten.
import type { AudioMood, AudioSettings } from '../contracts/index.js';
import { MusicDirector } from './music.js';

const files = import.meta.glob<string>('./sfx/*.mp3', { eager: true, import: 'default', query: '?url' });
// Lizenzierte Musik (CC0, OpenGameArt) – nur URLs; geladen wird erst bei Bedarf bzw. im Hintergrund.
const musicFiles = import.meta.glob<string>('./music/*.mp3', { eager: true, import: 'default', query: '?url' });
const musicUrls = Object.fromEntries(Object.entries(musicFiles).map(([path, url]) => [path.slice(8, -4), url])) as Partial<Record<AudioMood, string>>;
const SHOW_ORDER: AudioMood[] = ['lobby', 'intro', 'journey', 'tension', 'battle', 'triumph', 'finale', 'credits'];
const sample = { tick: 'menu-hover-tick-3', unroll: 'parchment-unroll-2', coins: 'coin-spill', ring: 'ring-equip', deny: 'magic-deny-2', rattle: 'invalid-rattle', compass: 'compass-turn-2', wings: 'raven-wing-flap-2' } as const;
export type Sample = keyof typeof sample;
export type Synth = 'buzz' | 'fanfare' | 'fanfare-short' | 'drumroll' | 'applause' | 'gong' | 'whoosh' | 'sparkle' | 'reveal' | 'go' | 'flag' | 'crown' | 'heartbeat';

export class AudioEngine {
  private ctx?: AudioContext;
  private master?: GainNode;
  private musicBus?: GainNode;
  private sfxBus?: GainNode;
  private reverbSend?: GainNode;
  private buffers = new Map<Sample, AudioBuffer>();
  private noise?: AudioBuffer;
  private music?: MusicDirector;
  private settings: AudioSettings = { master: 0.85, music: 0.6, sfx: 0.9, muted: false };
  private pendingMood: AudioMood = 'lobby';
  /** Kinosequenz: Musik kurz anheben (0…1 → bis +50 %). */
  private swellLevel = 0;
  /** Letzte Startzeit je Klang und Zeitversatz: verhindert Doppelauslösungen (z. B. doppelt empfangene Ereignisse). */
  private recent = new Map<string, number>();
  private voices = 0;
  private static readonly COOLDOWN_MS = 120;
  private static readonly MAX_VOICES = 24;

  /** false, wenn derselbe Klang gerade erst gestartet wurde oder zu viele Stimmen gleichzeitig laufen. */
  private admit(name: string, delay: number, seconds: number) {
    const key = `${name}@${Math.round(delay * 10)}`, now = performance.now();
    if (now - (this.recent.get(key) ?? -Infinity) < AudioEngine.COOLDOWN_MS) return false;
    if (this.voices >= AudioEngine.MAX_VOICES) return false;
    this.recent.set(key, now);
    this.voices++;
    setTimeout(() => { this.voices = Math.max(0, this.voices - 1); }, (delay + seconds) * 1000 + 50);
    return true;
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  /** Muss aus einer Benutzeraktion aufgerufen werden (Autoplay-Richtlinien der Browser). */
  async unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Context({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14; compressor.knee.value = 12; compressor.ratio.value = 3.5; compressor.attack.value = 0.004; compressor.release.value = 0.25;
      this.master = ctx.createGain(); this.master.connect(compressor); compressor.connect(ctx.destination);
      const reverb = ctx.createConvolver(); reverb.buffer = this.impulse(3.2, 2.4);
      const wet = ctx.createGain(); wet.gain.value = 0.32; reverb.connect(wet); wet.connect(this.master);
      this.reverbSend = ctx.createGain(); this.reverbSend.connect(reverb);
      this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
      this.noise = this.makeNoise(2);
      this.music = new MusicDirector(ctx, this.musicBus, this.reverbSend, this.noise, musicUrls);
      this.music.prefetch([this.pendingMood, ...SHOW_ORDER.filter(mood => mood !== this.pendingMood)]);
      this.apply();
      void this.preload();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => undefined);
    this.music?.setMood(this.pendingMood);
  }

  /** Lädt alle Soundeffekte vorab (Preloading), damit die erste Wiedergabe ohne Verzögerung erfolgt. */
  private async preload() {
    await Promise.all((Object.keys(sample) as Sample[]).map(async name => {
      const url = files[`./sfx/${sample[name]}.mp3`];
      if (!url || !this.ctx) return;
      try {
        const response = await fetch(url);
        this.buffers.set(name, await this.ctx.decodeAudioData(await response.arrayBuffer()));
      } catch { /* Fallback: Synthese */ }
    }));
  }

  setSettings(settings: AudioSettings) { this.settings = settings; this.apply(); }
  private apply() {
    if (!this.ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.master, t, 0.08);
    this.musicBus.gain.setTargetAtTime(this.musicBase(), t, 0.15);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfx, t, 0.05);
  }

  setMood(mood: AudioMood) { this.pendingMood = mood; if (this.ready) this.music?.setMood(mood); }
  /** 0…1: Spannung (z. B. ablaufender Timer) → dichtere Percussion, hellerer Filter. */
  setIntensity(value: number) { this.music?.setIntensity(value); }
  private musicBase() { return this.settings.music * 0.55 * (1 + this.swellLevel * 0.5); }
  /** Musik-Schwelle einer Kinosequenz: Pegel über `ms` Millisekunden auf 0…1 anheben bzw. zurückführen. */
  swell(value: number, ms = 1000) {
    this.swellLevel = Math.max(0, Math.min(1, value));
    if (!this.ctx || !this.musicBus) return;
    this.musicBus.gain.setTargetAtTime(this.musicBase(), this.ctx.currentTime, Math.max(0.05, ms / 3000));
  }
  /** Musik kurz absenken (Ducking), z. B. während Fanfaren. */
  duck(amount = 0.35, seconds = 1.6) {
    if (!this.ctx || !this.musicBus) return;
    const t = this.ctx.currentTime, gain = this.musicBus.gain, base = this.musicBase();
    gain.cancelScheduledValues(t); gain.setTargetAtTime(base * amount, t, 0.05); gain.setTargetAtTime(base, t + seconds, 0.4);
  }

  play(name: Sample, { gain = 1, rate = 1, at = 0, reverb = 0.25 }: { gain?: number; rate?: number; at?: number; reverb?: number } = {}) {
    const ctx = this.ctx, buffer = this.buffers.get(name);
    if (!ctx || !this.sfxBus || !this.ready) return;
    if (!this.admit(name, at, buffer?.duration ?? 1)) return;
    if (!buffer) { this.synth(name === 'coins' ? 'sparkle' : name === 'deny' || name === 'rattle' ? 'heartbeat' : 'whoosh'); return; }
    const source = ctx.createBufferSource(); source.buffer = buffer; source.playbackRate.value = rate;
    const amp = ctx.createGain(); amp.gain.value = gain;
    source.connect(amp); amp.connect(this.sfxBus);
    if (reverb > 0 && this.reverbSend) { const send = ctx.createGain(); send.gain.value = reverb; amp.connect(send); send.connect(this.reverbSend); }
    source.start(ctx.currentTime + Math.max(0, at));
  }

  /** Prozedurale Effekte (eigene Synthese, keine Fremdsamples). */
  synth(kind: Synth, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.ready) return;
    if (!this.admit(kind, delay, 3)) return;
    const t0 = ctx.currentTime + Math.max(0, delay);
    const out = ctx.createGain(); out.connect(this.sfxBus);
    if (this.reverbSend) { const send = ctx.createGain(); send.gain.value = 0.35; out.connect(send); send.connect(this.reverbSend); }
    const tone = (freq: number, start: number, length: number, type: OscillatorType, gain: number, glide?: number) => {
      const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, start);
      if (glide) osc.frequency.exponentialRampToValueAtTime(glide, start + length);
      const amp = ctx.createGain(); amp.gain.setValueAtTime(0.0001, start); amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(amp); amp.connect(out); osc.start(start); osc.stop(start + length + 0.05);
    };
    const brass = (freq: number, start: number, length: number, gain: number) => {
      for (const [ratio, type, level] of [[1, 'sawtooth', 1], [1.004, 'sawtooth', .7], [2, 'square', .18]] as const) {
        const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq * ratio, start);
        const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(600, start); filter.frequency.linearRampToValueAtTime(2600, start + 0.08); filter.frequency.exponentialRampToValueAtTime(1200, start + length);
        const amp = ctx.createGain(); amp.gain.setValueAtTime(0.0001, start); amp.gain.exponentialRampToValueAtTime(gain * level, start + 0.04);
        amp.gain.setValueAtTime(gain * level, start + length - 0.12); amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
        osc.connect(filter); filter.connect(amp); amp.connect(out); osc.start(start); osc.stop(start + length + 0.05);
      }
    };
    const noise = (start: number, length: number, gain: number, type: BiquadFilterType, freq: number, q = 0.8, toFreq?: number) => {
      const source = ctx.createBufferSource(); source.buffer = this.noise!; source.loop = true;
      const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.setValueAtTime(freq, start); filter.Q.value = q;
      if (toFreq) filter.frequency.exponentialRampToValueAtTime(toFreq, start + length);
      const amp = ctx.createGain(); amp.gain.setValueAtTime(0.0001, start); amp.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.08, length / 3));
      amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      source.connect(filter); filter.connect(amp); amp.connect(out); source.start(start, Math.random()); source.stop(start + length + 0.05);
    };
    const n = (semi: number) => 293.66 * Math.pow(2, semi / 12); // D4 als Bezug
    switch (kind) {
      case 'buzz': tone(196, t0, 0.5, 'sawtooth', 0.35, 180); tone(392, t0, 0.5, 'square', 0.12, 370); noise(t0, 0.25, 0.25, 'bandpass', 1800, 2); break;
      case 'go': tone(n(12), t0, 0.5, 'triangle', 0.4); tone(n(19), t0, 0.5, 'triangle', 0.25); tone(n(24), t0 + 0.02, 0.6, 'sine', 0.2); break;
      case 'fanfare-short': [0, 4, 7].forEach((semi, i) => brass(n(semi), t0 + i * 0.12, 0.5, 0.11)); brass(n(12), t0 + 0.36, 0.9, 0.13); this.duck(0.4, 1.4); break;
      case 'fanfare': {
        const line: [number, number, number][] = [[0, 0, .22], [0, .24, .14], [5, .4, .3], [7, .72, .2], [12, .94, 1.4]];
        for (const [semi, start, length] of line) { brass(n(semi), t0 + start, length, 0.1); brass(n(semi - 12), t0 + start, length, 0.06); }
        brass(n(16), t0 + 0.94, 1.4, 0.07); brass(n(19), t0 + 0.94, 1.4, 0.06);
        this.timpani(t0 + 0.94, 73.4, 0.5, out); this.duck(0.3, 2.6); break;
      }
      case 'drumroll': {
        for (let i = 0; i < 44; i++) { const time = t0 + i * 0.055; noise(time, 0.09, 0.08 + i * 0.004, 'bandpass', 900 + (i % 2) * 120, 1.2); }
        this.timpani(t0 + 2.45, 65.4, 0.8, out); this.duck(0.5, 2.8); break;
      }
      case 'applause': for (let i = 0; i < 90; i++) noise(t0 + Math.random() * 3.2, 0.06 + Math.random() * 0.05, 0.05 + Math.random() * 0.05, 'bandpass', 1500 + Math.random() * 2500, 1.5); break;
      case 'gong': {
        for (const [ratio, level] of [[1, .5], [1.48, .25], [2.13, .18], [2.94, .12], [3.76, .08]] as const) tone(98 * ratio, t0, 4.5, 'sine', level * 0.5);
        noise(t0, 1.2, 0.12, 'bandpass', 400, 0.6); this.duck(0.45, 2); break;
      }
      case 'whoosh': noise(t0, 1.1, 0.35, 'bandpass', 300, 1.2, 3200); break;
      case 'sparkle': for (let i = 0; i < 9; i++) tone(n(24 + [0, 4, 7, 12, 16, 19, 24, 19, 12][i]), t0 + i * 0.055, 0.6, 'sine', 0.07); break;
      case 'reveal': for (let i = 0; i < 12; i++) tone(n([0, 3, 7, 10, 12, 15, 19, 22, 24, 27, 31, 34][i]), t0 + i * 0.035, 1.2, 'triangle', 0.06); break;
      case 'flag': noise(t0, 0.7, 0.18, 'highpass', 1200, 0.5); tone(n(7), t0 + 0.4, 0.8, 'triangle', 0.12); tone(n(12), t0 + 0.5, 1, 'triangle', 0.12); break;
      case 'crown': [0, 4, 7, 11, 14].forEach((semi, i) => tone(n(semi + 12), t0 + i * 0.08, 3, 'sine', 0.08)); tone(n(-12), t0, 3, 'triangle', 0.12); break;
      case 'heartbeat': this.timpani(t0, 55, 0.6, out); this.timpani(t0 + 0.22, 52, 0.4, out); break;
    }
  }

  private timpani(start: number, freq: number, gain: number, out: AudioNode) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(freq * 1.6, start); osc.frequency.exponentialRampToValueAtTime(freq, start + 0.08);
    const amp = ctx.createGain(); amp.gain.setValueAtTime(0.0001, start); amp.gain.exponentialRampToValueAtTime(gain, start + 0.01); amp.gain.exponentialRampToValueAtTime(0.0001, start + 1.6);
    osc.connect(amp); amp.connect(out); osc.start(start); osc.stop(start + 1.7);
  }

  private makeNoise(seconds: number) {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
  /** Erzeugt eine Hall-Impulsantwort (exponentiell abklingendes Rauschen) – kein externes Sample nötig. */
  private impulse(seconds: number, decay: number) {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
    return buffer;
  }

  dispose() { this.music?.stop(); void this.ctx?.close(); this.ctx = undefined; }
}

export const audio = new AudioEngine();

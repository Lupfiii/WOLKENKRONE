// Prozedurale Showmusik (eigene Komposition per Web-Audio-Synthese, keine Fremdsamples).
// Je Stimmung: Tempo, Akkordfolge, Instrumentierung. Wechsel per Crossfade, Spannung per setIntensity().
// Platzhalter bis lizenzierte orchestrale Stems vorliegen (siehe ASSET_MANIFEST.md §5) – Schnittstelle bleibt gleich.
import type { AudioMood } from '../contracts/index.js';

type Chord = number[];
interface MoodSpec {
  bpm: number; chords: Chord[]; barsPerChord: number;
  pad: { cutoff: number; gain: number; bright?: boolean };
  bass?: 'whole' | 'quarters' | 'eighths';
  arp?: { every: 1 | 2 | 4; gain: number; octave: number; pattern?: number[] };
  bells?: number; // Wahrscheinlichkeit je Viertel
  drums?: { kick: number[]; snare: number[]; tick?: 1 | 2 | 4 };
  timpani?: boolean;
}

// Halbtonabstände relativ zu D3 (146,83 Hz)
const C = {
  Dm: [0, 3, 7], Bb: [-4, 0, 3], F: [3, 7, 10], Cmaj: [-2, 2, 5], Gm: [5, 8, 12], A: [7, 11, 14], D: [0, 4, 7], Bm: [-3, 2, 6], G: [5, 9, 12],
  Fmaj7: [3, 7, 10, 14], Em7: [2, 5, 9, 12], Dm7: [0, 3, 7, 10], Cmaj7: [-2, 2, 5, 9], Bbmaj7: [-4, 0, 3, 7], Dm9: [0, 3, 7, 10, 14], C6: [-2, 2, 5, 7],
  Dmb6: [0, 3, 8], GmD: [0, 5, 8], Asus: [7, 12, 14],
} satisfies Record<string, Chord>;

const moods: Record<Exclude<AudioMood, 'silence'>, MoodSpec> = {
  lobby: { bpm: 70, chords: [C.Dm9, C.Bbmaj7, C.Fmaj7, C.C6], barsPerChord: 2, pad: { cutoff: 1100, gain: .07 }, bass: 'whole', bells: .35 },
  journey: { bpm: 84, chords: [C.Dm, C.Bb, C.F, C.Cmaj], barsPerChord: 2, pad: { cutoff: 1500, gain: .065 }, bass: 'quarters', arp: { every: 2, gain: .05, octave: 12, pattern: [0, 2, 1, 2] }, timpani: true },
  tension: { bpm: 96, chords: [C.Dm, C.Dmb6, C.GmD, C.Asus], barsPerChord: 2, pad: { cutoff: 700, gain: .07 }, bass: 'quarters', drums: { kick: [0, 8], snare: [], tick: 2 }, timpani: true },
  battle: { bpm: 124, chords: [C.Dm, C.Cmaj, C.Bb, C.A], barsPerChord: 1, pad: { cutoff: 1300, gain: .05 }, bass: 'eighths', arp: { every: 1, gain: .045, octave: 12, pattern: [0, 1, 2, 1, 0, 2, 1, 2] }, drums: { kick: [0, 6, 8], snare: [4, 12], tick: 2 } },
  triumph: { bpm: 100, chords: [C.D, C.A, C.Bm, C.G], barsPerChord: 2, pad: { cutoff: 2400, gain: .065, bright: true }, bass: 'quarters', arp: { every: 2, gain: .045, octave: 24, pattern: [0, 1, 2, 1] }, bells: .4, timpani: true },
  finale: { bpm: 72, chords: [C.Dm, C.Bb, C.Gm, C.A], barsPerChord: 2, pad: { cutoff: 1800, gain: .085, bright: true }, bass: 'whole', drums: { kick: [0], snare: [], tick: 4 }, timpani: true, bells: .15 },
  credits: { bpm: 76, chords: [C.Fmaj7, C.Em7, C.Dm7, C.Cmaj7], barsPerChord: 2, pad: { cutoff: 1300, gain: .065 }, bass: 'whole', bells: .5 },
  intro: { bpm: 72, chords: [C.Dm, C.Bb, C.Gm, C.A], barsPerChord: 2, pad: { cutoff: 1600, gain: .08, bright: true }, bass: 'whole', timpani: true, bells: .2 },
};

const D3 = 146.83;
const hz = (semi: number) => D3 * Math.pow(2, semi / 12);

class MoodPlayer {
  readonly output: GainNode;
  private step = 0;
  private nextTime: number;
  private timer?: ReturnType<typeof setInterval>;
  intensity = 0;

  constructor(private ctx: AudioContext, private spec: MoodSpec, destination: AudioNode, private reverb: AudioNode, private noise: AudioBuffer) {
    this.output = ctx.createGain();
    this.output.gain.value = 0.0001;
    this.output.connect(destination);
    const send = ctx.createGain(); send.gain.value = 0.55; this.output.connect(send); send.connect(reverb);
    this.nextTime = ctx.currentTime + 0.1;
  }

  start(fade = 2.2) {
    const t = this.ctx.currentTime;
    this.output.gain.cancelScheduledValues(t);
    this.output.gain.setValueAtTime(Math.max(0.0001, this.output.gain.value), t);
    this.output.gain.exponentialRampToValueAtTime(1, t + fade);
    this.timer = setInterval(() => this.schedule(), 30);
  }
  stop(fade = 1.8) {
    const t = this.ctx.currentTime;
    this.output.gain.cancelScheduledValues(t);
    this.output.gain.setValueAtTime(Math.max(0.0001, this.output.gain.value), t);
    this.output.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => { clearInterval(this.timer); this.output.disconnect(); }, fade * 1000 + 300);
  }

  /** Lookahead-Scheduler: plant Ereignisse 0,2 s im Voraus auf dem Sechzehntel-Raster. */
  private schedule() {
    const sixteenth = 60 / this.spec.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      this.event(this.step, this.nextTime, sixteenth);
      this.nextTime += sixteenth;
      this.step++;
    }
  }

  private event(step: number, time: number, sixteenth: number) {
    const spec = this.spec;
    const stepsPerChord = 16 * spec.barsPerChord;
    const chord = spec.chords[Math.floor(step / stepsPerChord) % spec.chords.length];
    const inChord = step % stepsPerChord;
    const inBar = step % 16;
    const intensity = this.intensity;
    if (inChord === 0) this.pad(chord, time, stepsPerChord * sixteenth);
    if (spec.bass) {
      const every = spec.bass === 'whole' ? 16 : spec.bass === 'quarters' ? 4 : 2;
      if (inBar % every === 0) this.bass(chord[0] - 12, time, every * sixteenth * 0.95);
    }
    if (spec.arp && inBar % spec.arp.every === 0) {
      const pattern = spec.arp.pattern ?? [0, 1, 2];
      const note = chord[pattern[(inBar / spec.arp.every) % pattern.length] % chord.length] + spec.arp.octave;
      this.pluck(hz(note), time, spec.arp.gain * (0.8 + intensity * 0.5));
    }
    if (spec.bells && inBar % 4 === 0 && Math.random() < spec.bells) this.bell(hz(chord[Math.floor(Math.random() * chord.length)] + 24), time);
    if (spec.drums) {
      if (spec.drums.kick.includes(inBar)) this.kick(time, 0.5);
      if (spec.drums.snare.includes(inBar)) this.snare(time, 0.16);
      const tick = intensity > 0.7 ? 1 : intensity > 0.35 && spec.drums.tick ? Math.min(spec.drums.tick, 2) : spec.drums.tick;
      if (tick && inBar % tick === 0) this.tick(time, 0.035 + intensity * 0.04);
    }
    if (spec.timpani && inChord === 0 && Math.floor(step / stepsPerChord) % 2 === 0) this.timpani(time, hz(chord[0] - 24), 0.35);
    if (intensity > 0.6 && inBar % 8 === 0) this.timpani(time, hz(chord[0] - 24), 0.2 + intensity * 0.2);
  }

  private env(gain: GainNode, time: number, level: number, attack: number, hold: number, release: number) {
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + attack);
    gain.gain.setValueAtTime(level, time + Math.max(attack, hold));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(attack, hold) + release);
  }
  private pad(chord: Chord, time: number, length: number) {
    const ctx = this.ctx, spec = this.spec.pad;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(spec.cutoff * (1 + this.intensity * 0.8), time);
    filter.frequency.linearRampToValueAtTime(spec.cutoff * (1.3 + this.intensity), time + length * 0.5);
    filter.frequency.linearRampToValueAtTime(spec.cutoff * (1 + this.intensity * 0.8), time + length);
    const amp = ctx.createGain(); this.env(amp, time, spec.gain, 0.9, length - 0.4, 1.4);
    filter.connect(amp); amp.connect(this.output);
    for (const semi of chord) for (const [detune, type] of [[-7, 'sawtooth'], [7, spec.bright ? 'sawtooth' : 'triangle'], [0, 'sine']] as const) {
      const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = hz(semi); osc.detune.value = detune;
      osc.connect(filter); osc.start(time); osc.stop(time + length + 1.6);
    }
  }
  private bass(semi: number, time: number, length: number) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = hz(semi);
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = hz(semi - 12);
    const amp = ctx.createGain(); this.env(amp, time, 0.13, 0.02, length * 0.6, length * 0.5);
    osc.connect(amp); sub.connect(amp); amp.connect(this.output);
    osc.start(time); sub.start(time); osc.stop(time + length + 0.6); sub.stop(time + length + 0.6);
  }
  private pluck(freq: number, time: number, level: number) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = freq;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(4000, time); filter.frequency.exponentialRampToValueAtTime(600, time + 0.25);
    const amp = ctx.createGain(); this.env(amp, time, level, 0.005, 0.01, 0.32);
    osc.connect(filter); filter.connect(amp); amp.connect(this.output); osc.start(time); osc.stop(time + 0.4);
  }
  private bell(freq: number, time: number) {
    const ctx = this.ctx;
    for (const [ratio, level] of [[1, .05], [2.76, .018], [5.4, .008]] as const) {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq * ratio;
      const amp = ctx.createGain(); this.env(amp, time, level, 0.004, 0.01, 2.2 / ratio);
      osc.connect(amp); amp.connect(this.output); osc.start(time); osc.stop(time + 2.4);
    }
  }
  private kick(time: number, level: number) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(130, time); osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    const amp = ctx.createGain(); this.env(amp, time, level, 0.003, 0.02, 0.3);
    osc.connect(amp); amp.connect(this.output); osc.start(time); osc.stop(time + 0.4);
  }
  private noiseHit(time: number, level: number, type: BiquadFilterType, freq: number, length: number) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource(); source.buffer = this.noise;
    const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq;
    const amp = ctx.createGain(); this.env(amp, time, level, 0.002, 0.005, length);
    source.connect(filter); filter.connect(amp); amp.connect(this.output); source.start(time, Math.random()); source.stop(time + length + 0.05);
  }
  private snare(time: number, level: number) { this.noiseHit(time, level, 'bandpass', 1800, 0.14); }
  private tick(time: number, level: number) { this.noiseHit(time, level, 'highpass', 7500, 0.035); }
  private timpani(time: number, freq: number, level: number) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(freq * 1.5, time); osc.frequency.exponentialRampToValueAtTime(freq, time + 0.07);
    const amp = ctx.createGain(); this.env(amp, time, level, 0.006, 0.02, 1.4);
    osc.connect(amp); amp.connect(this.output); osc.start(time); osc.stop(time + 1.6);
    this.noiseHit(time, level * 0.25, 'lowpass', 400, 0.3);
  }
}

/** Lizenzierte Musikdatei (CC0) als Schleife; Spannung öffnet einen Tiefpass und hebt die Lautstärke leicht an. */
class TrackPlayer {
  private gain: GainNode;
  private filter: BiquadFilterNode;
  private source?: AudioBufferSourceNode;
  constructor(private ctx: AudioContext, private buffer: AudioBuffer, destination: AudioNode) {
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 20000;
    this.gain = ctx.createGain(); this.gain.gain.value = 0.0001;
    this.filter.connect(this.gain); this.gain.connect(destination);
  }
  set intensity(value: number) {
    const t = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(value > 0 ? 2500 + value * 17500 : 20000, t, 0.4);
    this.gain.gain.setTargetAtTime(0.85 + value * 0.15, t, 0.4);
  }
  start(fade = 2) {
    const source = this.ctx.createBufferSource(); source.buffer = this.buffer; source.loop = true;
    source.connect(this.filter); source.start();
    this.source = source;
    const t = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t); this.gain.gain.setValueAtTime(0.0001, t); this.gain.gain.exponentialRampToValueAtTime(0.85, t + fade);
  }
  stop(fade = 1.8) {
    const t = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t); this.gain.gain.setValueAtTime(Math.max(0.0001, this.gain.gain.value), t); this.gain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    this.source?.stop(t + fade + 0.1);
  }
}

type Player = { start(fade?: number): void; stop(fade?: number): void; intensity: number };

/**
 * Steuert die Musik je Stimmung: lizenzierte Titel (packages/audio/music, CC0) mit Crossfade; solange ein Titel lädt
 * oder falls er nicht geladen werden kann, spielt die prozedurale Musik und wird danach nahtlos übergeblendet.
 */
export class MusicDirector {
  private current?: Player;
  private mood?: AudioMood;
  private intensity = 0;
  private token = 0;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  constructor(private ctx: AudioContext, private destination: AudioNode, private reverb: AudioNode, private noise: AudioBuffer, private urls: Partial<Record<AudioMood, string>> = {}) {}

  private load(mood: AudioMood) {
    const url = this.urls[mood];
    if (!url) return Promise.resolve(null);
    if (!this.buffers.has(mood)) this.buffers.set(mood, fetch(url).then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status))))
      .then(data => this.ctx.decodeAudioData(data)).catch(() => null));
    return this.buffers.get(mood)!;
  }
  /** Lädt weitere Titel im Hintergrund vor (Reihenfolge = erwarteter Showablauf). */
  prefetch(moods: AudioMood[]) { void moods.reduce((chain, mood) => chain.then(() => this.load(mood)).then(() => undefined), Promise.resolve()); }

  setMood(mood: AudioMood) {
    if (mood === this.mood) return;
    this.mood = mood;
    const token = ++this.token;
    this.current?.stop();
    this.current = undefined;
    if (mood === 'silence') return;
    const pending = this.load(mood);
    const procedural = new MoodPlayer(this.ctx, moods[mood], this.destination, this.reverb, this.noise);
    procedural.intensity = this.intensity;
    let settled = false;
    void pending.then(buffer => {
      settled = true;
      if (!buffer || token !== this.token) return;
      const track = new TrackPlayer(this.ctx, buffer, this.destination);
      track.intensity = this.intensity;
      if (this.current === procedural) procedural.stop(1.5);
      this.current = track;
      track.start(1.5);
    });
    // Kurze Gnadenfrist: ist der Titel schon im Cache, startet er direkt ohne prozeduralen Vorlauf.
    setTimeout(() => { if (!settled && token === this.token && !this.current) { this.current = procedural; procedural.start(); } }, 120);
  }
  setIntensity(value: number) {
    this.intensity = Math.max(0, Math.min(1, value));
    if (this.current) this.current.intensity = this.intensity;
  }
  stop() { this.current?.stop(0.4); this.current = undefined; this.mood = undefined; }
}

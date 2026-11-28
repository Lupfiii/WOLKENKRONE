// Persönliche Rückmeldeklänge für Smartphones: kurz, leise, prozedural (keine Dateien, kein Lizenzthema).
// Bewusst keine Musik und keine Show-Effekte – die große Klangkulisse kommt ausschließlich vom TV.
export type FeedbackSound = 'tap' | 'sent' | 'buzz' | 'charge' | 'turn' | 'success' | 'fail' | 'win';

const STORAGE_KEY = 'wk-phone-sound';
const COOLDOWN_MS = 90;

class PhoneFeedback {
  private ctx?: AudioContext;
  private out?: GainNode;
  private last = new Map<FeedbackSound, number>();
  enabled = readEnabled();

  /** Aus einer Benutzeraktion aufrufen (iOS/Android: AudioContext erst nach Interaktion). */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return;
      this.ctx = new Context({ latencyHint: 'interactive' });
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.32;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  setEnabled(value: boolean) {
    this.enabled = value;
    try { localStorage.setItem(STORAGE_KEY, value ? '1' : '0'); } catch { /* ignorieren */ }
    if (value) { this.unlock(); this.play('tap'); }
  }

  play(sound: FeedbackSound) {
    const ctx = this.ctx, out = this.out;
    if (!this.enabled || !ctx || !out || ctx.state !== 'running' || document.hidden) return;
    const now = performance.now();
    if (now - (this.last.get(sound) ?? 0) < COOLDOWN_MS) return; // Mehrfachauslösung (Doppeltipp, Re-Render) abfangen
    this.last.set(sound, now);
    const t = ctx.currentTime + 0.005;
    const tone = (freq: number, start: number, length: number, gain = 0.5, type: OscillatorType = 'sine', glide?: number) => {
      const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, start);
      if (glide) osc.frequency.exponentialRampToValueAtTime(glide, start + length);
      const amp = ctx.createGain(); amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(gain, start + 0.008); amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(amp); amp.connect(out); osc.start(start); osc.stop(start + length + 0.02);
    };
    switch (sound) {
      case 'tap': tone(1320, t, 0.05, 0.25, 'triangle'); break;
      case 'sent': tone(880, t, 0.08, 0.4, 'triangle'); tone(1320, t + 0.07, 0.12, 0.35, 'triangle'); break;
      case 'buzz': tone(220, t, 0.18, 0.6, 'square', 160); break;
      case 'charge': tone(440, t, 0.35, 0.35, 'sawtooth', 1760); tone(1760, t + 0.33, 0.2, 0.3, 'triangle'); break;
      case 'turn': tone(988, t, 0.09, 0.35); tone(1480, t + 0.1, 0.14, 0.3); break;
      case 'success': [523, 659, 784].forEach((freq, i) => tone(freq, t + i * 0.07, 0.18, 0.35, 'triangle')); break;
      case 'fail': tone(330, t, 0.16, 0.35, 'triangle', 247); break;
      case 'win': [523, 659, 784, 1047].forEach((freq, i) => tone(freq, t + i * 0.09, i === 3 ? 0.5 : 0.18, 0.38, 'triangle')); break;
    }
  }
}

function readEnabled() {
  try { return typeof localStorage === 'undefined' || localStorage.getItem(STORAGE_KEY) !== '0'; } catch { return true; }
}

export const phoneSound = new PhoneFeedback();

// Einstellungen mit Defaults und Validierung.
export type HitSound = 'off' | 'soft' | 'click';
export type Quality = 'high' | 'balanced' | 'low';

export interface Settings {
  version: 1;
  musicVolume: number;
  sfxVolume: number;
  hitSound: HitSound;
  /** Audio-/Eingabe-Versatz (ms): positiv = Spieler:in tippt später als die Uhr (Ausgabelatenz). */
  audioOffsetMs: number;
  /** Feinabgleich der Darstellung (ms): positiv = Noten erscheinen später. */
  visualOffsetMs: number;
  /** Notengeschwindigkeit 1..12 (Sichtbarkeit der Noten in Sekunden). */
  noteSpeed: number;
  quality: Quality;
  reduceMotion: boolean;
  showEarlyLate: boolean;
  showFps: boolean;
  /** Hintergrund-Abdunklung im Spiel 0..0.8. */
  backgroundDim: number;
  /** Untere Bildschirmzone (Anteil) als Trefferlinie. */
  hitLinePosition: number;
  /** Swipe-Empfindlichkeit 0.6..1.6 (größer = kürzerer Weg). */
  swipeSensitivity: number;
  /** Audio-Offset nach jeder Runde vorsichtig aus den Trefferabweichungen nachführen. */
  autoCalibrate: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  musicVolume: 0.9,
  sfxVolume: 0.7,
  hitSound: 'off',
  audioOffsetMs: 0,
  visualOffsetMs: 0,
  noteSpeed: 6,
  quality: 'high',
  reduceMotion: false,
  showEarlyLate: true,
  showFps: false,
  backgroundDim: 0.25,
  hitLinePosition: 0.8,
  swipeSensitivity: 1,
  autoCalibrate: true,
};

const n = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const d = DEFAULT_SETTINGS;
  return {
    version: 1,
    musicVolume: n(r.musicVolume, d.musicVolume, 0, 1),
    sfxVolume: n(r.sfxVolume, d.sfxVolume, 0, 1),
    hitSound: r.hitSound === 'soft' || r.hitSound === 'click' || r.hitSound === 'off' ? r.hitSound : d.hitSound,
    audioOffsetMs: Math.round(n(r.audioOffsetMs, d.audioOffsetMs, -300, 500)),
    visualOffsetMs: Math.round(n(r.visualOffsetMs, d.visualOffsetMs, -200, 200)),
    noteSpeed: n(r.noteSpeed, d.noteSpeed, 1, 12),
    quality: r.quality === 'balanced' || r.quality === 'low' || r.quality === 'high' ? r.quality : d.quality,
    reduceMotion: typeof r.reduceMotion === 'boolean' ? r.reduceMotion : d.reduceMotion,
    showEarlyLate: typeof r.showEarlyLate === 'boolean' ? r.showEarlyLate : d.showEarlyLate,
    showFps: typeof r.showFps === 'boolean' ? r.showFps : d.showFps,
    backgroundDim: n(r.backgroundDim, d.backgroundDim, 0, 0.8),
    hitLinePosition: n(r.hitLinePosition, d.hitLinePosition, 0.7, 0.88),
    swipeSensitivity: n(r.swipeSensitivity, d.swipeSensitivity, 0.6, 1.6),
    autoCalibrate: typeof r.autoCalibrate === 'boolean' ? r.autoCalibrate : d.autoCalibrate,
  };
}

/** Sichtbare Vorlaufzeit der Noten (s) aus der Geschwindigkeitsstufe. */
export function approachTime(noteSpeed: number): number {
  // Stufe 1 ≈ 2,4 s, Stufe 6 ≈ 1,15 s, Stufe 12 ≈ 0,55 s
  return 2.4 * Math.pow(0.88, noteSpeed - 1) * (noteSpeed > 6 ? Math.pow(0.97, noteSpeed - 6) : 1);
}

/**
 * Automatische Kalibrierung: Aus einer Runde mit genügend Treffern und gleichmäßigem Timing wird ein Teil der
 * mittleren Abweichung in den Audio-Offset übernommen (gedämpft, max. ±15 ms je Runde). Gibt die Änderung in ms zurück.
 */
export function autoCalibrationStep(meanOffsetMs: number, stdevOffsetMs: number, hits: number): number {
  if (hits < 60 || !Number.isFinite(meanOffsetMs) || stdevOffsetMs > 45 || Math.abs(meanOffsetMs) < 6) return 0;
  return Math.round(Math.max(-15, Math.min(15, meanOffsetMs * 0.4)));
}

// Spielregeln als konfigurierbare Defaults (eigene Gestaltung, an Genre-Konventionen angelehnt).
import type { DifficultyId } from './types';

export type Judgment = 'perfectPlus' | 'perfect' | 'good' | 'miss';
export const JUDGMENTS: readonly Judgment[] = ['perfectPlus', 'perfect', 'good', 'miss'];

export const JUDGMENT_LABEL: Record<Judgment, string> = {
  perfectPlus: 'PERFECT+',
  perfect: 'PERFECT',
  good: 'GOOD',
  miss: 'MISS',
};

export interface TimingWindows {
  /** Halbe Fensterbreiten in Sekunden. */
  perfectPlus: number;
  perfect: number;
  good: number;
}

export const DEFAULT_WINDOWS: TimingWindows = {
  perfectPlus: 0.032,
  perfect: 0.068,
  good: 0.115,
};

export interface DifficultyRules {
  /** Maximaler Multiplikator (×). */
  maxMultiplier: number;
  /** Perfekte Treffer in Folge je Multiplikator-Stufe. */
  streakPerLevel: number;
  /** Startleben (= Maximum). */
  lives: number;
  /** Treffer in Folge ohne Miss, um ein Leben zurückzugewinnen. */
  regenStreak: number;
}

export const DIFFICULTY_RULES: Record<DifficultyId, DifficultyRules> = {
  easy: { maxMultiplier: 2, streakPerLevel: 8, lives: 8, regenStreak: 16 },
  normal: { maxMultiplier: 3, streakPerLevel: 10, lives: 6, regenStreak: 20 },
  hard: { maxMultiplier: 4, streakPerLevel: 10, lives: 5, regenStreak: 25 },
  extreme: { maxMultiplier: 5, streakPerLevel: 12, lives: 4, regenStreak: 30 },
};

export const DIFFICULTY_LABEL: Record<DifficultyId, string> = {
  easy: 'Leicht',
  normal: 'Normal',
  hard: 'Schwer',
  extreme: 'Extrem',
};

export const SCORE = {
  /** Basispunkte je Bewertung (Tap, Swipe, Hold-Kopf, Hold-Swipe-Ende). */
  base: { perfectPlus: 100, perfect: 90, good: 50, miss: 0 } as Record<Judgment, number>,
  /** Hold: Punkte je gehaltenem Viertel-Beat. */
  holdTickPerQuarterBeat: 6,
  /** Hold: Abschlussbonus. */
  holdComplete: 40,
  /** Prisma-Ladung je Bewertung (0..1 = voll). */
  charge: { perfectPlus: 0.045, perfect: 0.025, good: 0, miss: -0.12 } as Record<Judgment, number>,
  /** Dauer des PHOTON-RUSH in Beats. */
  rushBeats: 16,
  /** Zusätzlicher Faktor während des PHOTON-RUSH. */
  rushFactor: 2,
};

/** Sternschwellen als Anteil der theoretischen Höchstpunktzahl. */
export const STAR_THRESHOLDS = [0.3, 0.5, 0.7, 0.85, 0.95] as const;

/** Genauigkeitsgewichte für die Prozentanzeige. */
export const ACCURACY_WEIGHT: Record<Judgment, number> = {
  perfectPlus: 1,
  perfect: 0.92,
  good: 0.55,
  miss: 0,
};

export interface GestureRules {
  /** Mindestweg eines Swipes in CSS-Pixeln. */
  swipeMinDistance: number;
  /** Maximale Winkelabweichung zur Sollrichtung (Grad). */
  swipeMaxAngle: number;
  /** Hold darf so viel früher losgelassen werden und gilt trotzdem als komplett (s). */
  holdReleaseGrace: number;
  /** Anteil der Hold-Länge, der als Toleranz zusätzlich zählt. */
  holdReleaseGraceRatio: number;
  /** Bei schnellen Flicks wird die Bewertungszeit maximal so weit in Richtung Touch-Beginn verschoben (s). */
  flickCompensation: number;
}

export const DEFAULT_GESTURES: GestureRules = {
  swipeMinDistance: 26,
  swipeMaxAngle: 55,
  holdReleaseGrace: 0.14,
  holdReleaseGraceRatio: 0.12,
  flickCompensation: 0.035,
};

export function judgeOffset(offsetSec: number, w: TimingWindows = DEFAULT_WINDOWS): Judgment | null {
  const a = Math.abs(offsetSec);
  if (a <= w.perfectPlus) return 'perfectPlus';
  if (a <= w.perfect) return 'perfect';
  if (a <= w.good) return 'good';
  return null;
}

export function starsFor(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  const r = score / maxScore;
  let s = 0;
  for (const t of STAR_THRESHOLDS) if (r >= t - 1e-9) s++;
  return s;
}

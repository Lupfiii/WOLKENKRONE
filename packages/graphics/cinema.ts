// Cinematic-Timelines: deklarative Abläufe je Szene (Kamera, Farbe, Partikel, Letterbox, Musik-Schwellen).
// Reine Daten + Abfragen; abgespielt vom TV (apps/tv/Cinema.tsx), gesteuert von der Regie (Überspringen, Wiederholen,
// Anhalten, Fortsetzen). Die Szenen selbst behalten ihre CSS-Choreografie; die Timeline legt die Kinoebenen darüber
// und bestimmt die Gesamtdauer (danach gilt die Szene als „gesehen“).
import type { FxKind, Phase } from '../contracts/index.js';

/** Ereignisse, die den Beginn einer Szene markieren (Engine-Fx) – für „bereits gesehen“ und die Regieanzeige. */
export const SCENE_FX: Partial<Record<Phase, FxKind[]>> = {
  INTRO: ['intro'], TEAM_INTRO: ['teams'], WORLD_MAP: ['map'], ISLAND_INTRO: ['island'], CHALLENGE_INTRO: ['challenge'], TIEBREAK: ['tiebreak'],
  CHALLENGE_RESULT: ['trial-won', 'trial-tie'], TERRITORY_CAPTURE: ['capture'], REWARD: ['reward'], FINAL_UNLOCK: ['final-unlock'], WINNER_REVEAL: ['winner'],
};

export type CameraMove = 'rest' | 'push' | 'pull' | 'drift' | 'shake' | 'rise';
export type Grade = 'neutral' | 'dawn' | 'night' | 'gold' | 'ember' | 'frost' | 'royal' | 'mono';
export type Cue =
  | { at: number; kind: 'camera'; move: CameraMove; ms: number }
  | { at: number; kind: 'grade'; grade: Grade; ms: number }
  | { at: number; kind: 'particles'; particles: 'gold' | 'confetti' | 'embers'; density: number; team?: boolean }
  | { at: number; kind: 'letterbox'; on: boolean }
  | { at: number; kind: 'flash'; color: string }
  | { at: number; kind: 'music'; swell: number; ms: number }
  | { at: number; kind: 'caption'; text: string; ms: number };
export type CueKind = Cue['kind'];
export interface Timeline { id: string; label: string; duration: number; cues: Cue[] }

const timeline = (id: string, label: string, duration: number, cues: Cue[]): Timeline => ({ id, label, duration, cues: [...cues].sort((a, b) => a.at - b.at) });

/** Kinosequenzen je Phase. Zeiten in Millisekunden ab Szenenbeginn. */
export const TIMELINES: Partial<Record<Phase, Timeline>> = {
  INTRO: timeline('intro', 'Eröffnung', 11_000, [
    { at: 0, kind: 'letterbox', on: true }, { at: 0, kind: 'grade', grade: 'night', ms: 0 }, { at: 0, kind: 'camera', move: 'pull', ms: 0 },
    { at: 200, kind: 'camera', move: 'drift', ms: 7000 }, { at: 900, kind: 'grade', grade: 'dawn', ms: 5200 },
    { at: 3200, kind: 'music', swell: 0.35, ms: 3000 }, { at: 6200, kind: 'flash', color: '#fff3d0' }, { at: 6200, kind: 'particles', particles: 'gold', density: 1.1 },
    { at: 6300, kind: 'grade', grade: 'gold', ms: 1600 }, { at: 6400, kind: 'camera', move: 'push', ms: 2400 }, { at: 9000, kind: 'music', swell: 0, ms: 2000 },
    { at: 10_400, kind: 'letterbox', on: false }, { at: 10_400, kind: 'grade', grade: 'neutral', ms: 600 },
  ]),
  TEAM_INTRO: timeline('teams', 'Teamvorstellung', 8_000, [
    { at: 0, kind: 'letterbox', on: true }, { at: 0, kind: 'grade', grade: 'royal', ms: 800 }, { at: 0, kind: 'camera', move: 'rise', ms: 3600 },
    { at: 1300, kind: 'particles', particles: 'embers', density: 0.6 }, { at: 4200, kind: 'camera', move: 'drift', ms: 3600 },
    { at: 7400, kind: 'letterbox', on: false }, { at: 7400, kind: 'grade', grade: 'neutral', ms: 600 },
  ]),
  WORLD_MAP: timeline('map', 'Weltkarte', 4_500, [
    { at: 0, kind: 'camera', move: 'pull', ms: 0 }, { at: 100, kind: 'camera', move: 'rest', ms: 2600 }, { at: 0, kind: 'grade', grade: 'dawn', ms: 400 }, { at: 2400, kind: 'grade', grade: 'neutral', ms: 1800 },
  ]),
  ISLAND_INTRO: timeline('island', 'Inselvorstellung', 6_000, [
    { at: 0, kind: 'letterbox', on: true }, { at: 300, kind: 'music', swell: 0.25, ms: 1600 }, { at: 1800, kind: 'particles', particles: 'gold', density: 0.5 },
    { at: 4200, kind: 'music', swell: 0, ms: 1500 }, { at: 5600, kind: 'letterbox', on: false },
  ]),
  CHALLENGE_INTRO: timeline('arena', 'Prüfungsvorstellung', 4_000, [
    { at: 0, kind: 'grade', grade: 'ember', ms: 600 }, { at: 0, kind: 'camera', move: 'push', ms: 3600 }, { at: 600, kind: 'particles', particles: 'embers', density: 0.8 },
    { at: 3600, kind: 'grade', grade: 'neutral', ms: 400 },
  ]),
  TIEBREAK: timeline('tiebreak', 'Stechen', 4_500, [
    { at: 0, kind: 'flash', color: '#ff7a5c' }, { at: 0, kind: 'camera', move: 'shake', ms: 700 }, { at: 0, kind: 'grade', grade: 'ember', ms: 300 },
    { at: 800, kind: 'camera', move: 'push', ms: 3200 }, { at: 1000, kind: 'music', swell: 0.5, ms: 1200 }, { at: 4000, kind: 'music', swell: 0, ms: 500 },
  ]),
  CHALLENGE_RESULT: timeline('result', 'Prüfungsergebnis', 3_500, [
    { at: 0, kind: 'flash', color: '#fff3d0' }, { at: 100, kind: 'camera', move: 'push', ms: 1400 }, { at: 1600, kind: 'camera', move: 'rest', ms: 1500 },
  ]),
  TERRITORY_CAPTURE: timeline('capture', 'Eroberung', 6_500, [
    { at: 0, kind: 'letterbox', on: true }, { at: 400, kind: 'grade', grade: 'gold', ms: 1200 }, { at: 1600, kind: 'flash', color: '#ffffff' },
    { at: 1600, kind: 'camera', move: 'shake', ms: 500 }, { at: 1700, kind: 'particles', particles: 'confetti', density: 1, team: true }, { at: 1700, kind: 'music', swell: 0.4, ms: 800 },
    { at: 5200, kind: 'music', swell: 0, ms: 1200 }, { at: 5800, kind: 'grade', grade: 'neutral', ms: 700 }, { at: 6000, kind: 'letterbox', on: false },
  ]),
  REWARD: timeline('reward', 'Belohnung', 7_000, [
    { at: 0, kind: 'grade', grade: 'gold', ms: 900 }, { at: 0, kind: 'camera', move: 'rise', ms: 3000 }, { at: 2600, kind: 'flash', color: '#fff0c4' },
    { at: 2700, kind: 'particles', particles: 'gold', density: 1.2 }, { at: 6200, kind: 'grade', grade: 'neutral', ms: 800 },
  ]),
  FINAL_UNLOCK: timeline('final', 'Finalfreischaltung', 8_000, [
    { at: 0, kind: 'letterbox', on: true }, { at: 0, kind: 'grade', grade: 'night', ms: 600 }, { at: 600, kind: 'camera', move: 'push', ms: 5200 },
    { at: 900, kind: 'music', swell: 0.6, ms: 4500 }, { at: 3000, kind: 'grade', grade: 'royal', ms: 2400 }, { at: 5600, kind: 'flash', color: '#ffffff' },
    { at: 5600, kind: 'camera', move: 'shake', ms: 600 }, { at: 5700, kind: 'particles', particles: 'gold', density: 1.4 }, { at: 7000, kind: 'music', swell: 0, ms: 1000 },
    { at: 7400, kind: 'letterbox', on: false }, { at: 7400, kind: 'grade', grade: 'neutral', ms: 600 },
  ]),
  WINNER_REVEAL: timeline('winner', 'Krönung', 12_000, [
    { at: 0, kind: 'letterbox', on: true }, { at: 0, kind: 'grade', grade: 'night', ms: 500 }, { at: 400, kind: 'camera', move: 'push', ms: 3500 },
    { at: 600, kind: 'music', swell: 0.7, ms: 3200 }, { at: 3800, kind: 'flash', color: '#ffffff' }, { at: 3800, kind: 'grade', grade: 'gold', ms: 900 },
    { at: 3800, kind: 'camera', move: 'shake', ms: 600 }, { at: 3900, kind: 'particles', particles: 'confetti', density: 1.4, team: true },
    { at: 4200, kind: 'particles', particles: 'gold', density: 1 }, { at: 4500, kind: 'camera', move: 'drift', ms: 7000 }, { at: 9000, kind: 'music', swell: 0, ms: 2500 },
    { at: 11_500, kind: 'letterbox', on: false },
  ]),
  GAME_OVER: timeline('credits', 'Abspann', 6_000, [
    { at: 0, kind: 'grade', grade: 'royal', ms: 1500 }, { at: 0, kind: 'camera', move: 'drift', ms: 6000 }, { at: 1500, kind: 'particles', particles: 'embers', density: 0.4 },
  ]),
};

export const timelineFor = (phase: Phase): Timeline | undefined => TIMELINES[phase];

/** Zustand aller Ebenen zum Zeitpunkt t (für Sprünge: Überspringen, Wiederholen, Reconnect). */
export interface CinemaFrame { camera: { move: CameraMove; ms: number; since: number }; grade: { grade: Grade; ms: number }; letterbox: boolean; swell: { value: number; ms: number } }
export const restingFrame: CinemaFrame = { camera: { move: 'rest', ms: 0, since: 0 }, grade: { grade: 'neutral', ms: 0 }, letterbox: false, swell: { value: 0, ms: 0 } };
export function frameAt(timeline: Timeline, t: number): CinemaFrame {
  const frame: CinemaFrame = structuredClone(restingFrame);
  for (const cue of timeline.cues) {
    if (cue.at > t) break;
    if (cue.kind === 'camera') frame.camera = { move: cue.move, ms: cue.ms, since: cue.at };
    if (cue.kind === 'grade') frame.grade = { grade: cue.grade, ms: cue.ms };
    if (cue.kind === 'letterbox') frame.letterbox = cue.on;
    if (cue.kind === 'music') frame.swell = { value: cue.swell, ms: cue.ms };
  }
  // Einmal-Bewegungen (Wackeln) enden nach ihrer Dauer.
  if (frame.camera.move === 'shake' && t > frame.camera.since + frame.camera.ms) frame.camera = { move: 'rest', ms: 300, since: frame.camera.since + frame.camera.ms };
  return frame;
}

/** Ereignis-Cues (Blitz, Partikel, Einblendung) im Halboffenen Intervall (from, to]. */
export function eventsBetween(timeline: Timeline, from: number, to: number): Cue[] {
  return timeline.cues.filter(cue => (cue.kind === 'flash' || cue.kind === 'particles' || cue.kind === 'caption') && cue.at > from && cue.at <= to);
}

/** Prüft eine Timeline (für Tests und künftige Editoren). */
export function timelineIssues(item: Timeline): string[] {
  const issues: string[] = [];
  if (item.duration < 500 || item.duration > 60_000) issues.push(`${item.id}: Dauer außerhalb 0,5–60 s`);
  for (const cue of item.cues) {
    if (cue.at < 0 || cue.at > item.duration) issues.push(`${item.id}: Cue ${cue.kind} bei ${cue.at} ms liegt außerhalb der Dauer`);
    if ('ms' in cue && (cue.ms < 0 || cue.ms > 20_000)) issues.push(`${item.id}: Cue ${cue.kind} mit ungültiger Dauer`);
  }
  const final = frameAt(item, item.duration);
  if (final.letterbox) issues.push(`${item.id}: Letterbox bleibt am Ende geschlossen`);
  if (final.swell.value !== 0) issues.push(`${item.id}: Musik-Schwelle bleibt am Ende offen`);
  return issues;
}

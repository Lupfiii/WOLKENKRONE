// Fortschritt: XP, Level, Rekorde, Freischaltungen, Erfolge. DOM-frei und vollständig testbar.
import type { DifficultyId } from './types';
import type { SessionResults } from './session';

export const PROFILE_VERSION = 2;

export interface SongRecord {
  score: number;
  stars: number;
  accuracy: number;
  maxCombo: number;
  fc: boolean;
  ap: boolean;
  app: boolean;
  plays: number;
  clears: number;
  bestAt: number;
  lastAt: number;
}

export interface HistoryEntry {
  songId: string;
  difficulty: DifficultyId;
  score: number;
  stars: number;
  accuracy: number;
  failed: boolean;
  at: number;
  meanOffsetMs: number;
  mode: PlayMode;
}

export type PlayMode = 'normal' | 'training' | 'flow' | 'custom' | 'tutorial';

export interface ProfileStats {
  plays: number;
  clears: number;
  fails: number;
  notesHit: number;
  perfectPlus: number;
  perfect: number;
  good: number;
  miss: number;
  playSeconds: number;
  bestCombo: number;
  rushes: number;
  fullCombos: number;
  allPerfects: number;
  holdsCompleted: number;
  swipesHit: number;
  customPlays: number;
  flowMaxTier: number;
}

export interface Profile {
  version: number;
  name: string;
  createdAt: number;
  xp: number;
  stats: ProfileStats;
  records: Record<string, Partial<Record<DifficultyId, SongRecord>>>;
  favorites: string[];
  achievements: Record<string, number>;
  history: HistoryEntry[];
  tutorialDone: boolean;
  calibrated: boolean;
  editorSongsCreated: number;
  /** Bereits angekündigte Freischaltungen (Song-IDs). */
  seenUnlocks: string[];
}

export function emptyStats(): ProfileStats {
  return {
    plays: 0, clears: 0, fails: 0, notesHit: 0, perfectPlus: 0, perfect: 0, good: 0, miss: 0, playSeconds: 0,
    bestCombo: 0, rushes: 0, fullCombos: 0, allPerfects: 0, holdsCompleted: 0, swipesHit: 0, customPlays: 0, flowMaxTier: 0,
  };
}

export function newProfile(now = Date.now()): Profile {
  return {
    version: PROFILE_VERSION,
    name: 'Spieler:in',
    createdAt: now,
    xp: 0,
    stats: emptyStats(),
    records: {},
    favorites: [],
    achievements: {},
    history: [],
    tutorialDone: false,
    calibrated: false,
    editorSongsCreated: 0,
    seenUnlocks: [],
  };
}

// ------------------------------------------------------------------ Level

/** XP, die für das Erreichen von Level n+1 ab Level n nötig sind. */
export function xpForNext(level: number): number {
  return Math.round(600 + 220 * Math.pow(level - 1, 1.25));
}

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (level < 99 && rest >= xpForNext(level)) {
    rest -= xpForNext(level);
    level++;
  }
  return { level, into: rest, need: xpForNext(level) };
}

const DIFF_XP: Record<DifficultyId, number> = { easy: 0.8, normal: 1, hard: 1.35, extreme: 1.7 };

export interface XpBreakdown {
  base: number;
  stars: number;
  firstClear: number;
  fullCombo: number;
  total: number;
}

export function xpForResult(r: SessionResults, mode: PlayMode, firstClear: boolean): XpBreakdown {
  const hits = r.counts.perfectPlus + r.counts.perfect + r.counts.good + r.holdsCompleted;
  const mult = DIFF_XP[r.difficulty] * (mode === 'training' ? 0.4 : mode === 'tutorial' ? 0.5 : 1);
  const base = Math.round(hits * 1.6 * mult + (r.failed ? 0 : 60 * mult));
  const stars = r.failed ? 0 : Math.round(r.stars * 45 * mult);
  const fc = r.fullCombo ? Math.round(120 * mult) : 0;
  const first = firstClear && !r.failed && mode !== 'training' ? Math.round(150 * mult) : 0;
  return { base, stars, firstClear: first, fullCombo: fc, total: base + stars + fc + first };
}

// ------------------------------------------------------------------ Freischaltungen

export function difficultyUnlocked(p: Profile, songId: string, d: DifficultyId, level: number): boolean {
  if (d === 'easy' || d === 'normal') return true;
  const rec = p.records[songId] ?? {};
  if (d === 'hard') return level >= 4 || (rec.normal?.clears ?? 0) > 0 || (rec.hard?.plays ?? 0) > 0 || (rec.extreme?.plays ?? 0) > 0;
  return level >= 8 || (rec.hard?.clears ?? 0) > 0 || (rec.extreme?.plays ?? 0) > 0;
}

export function songUnlocked(unlockLevel: number | undefined, level: number): boolean {
  return (unlockLevel ?? 0) <= level;
}

// ------------------------------------------------------------------ Ergebnis anwenden

export interface ApplyOutcome {
  xp: XpBreakdown;
  levelBefore: number;
  levelAfter: number;
  newRecord: boolean;
  previousBest: number;
  firstClear: boolean;
  newAchievements: string[];
}

export interface AchievementContext {
  totalSongs: number;
  genresBySong: Record<string, string>;
  now: number;
}

export function applyResult(p: Profile, r: SessionResults, mode: PlayMode, ctx: AchievementContext): ApplyOutcome {
  const levelBefore = levelFromXp(p.xp).level;
  const songRecs = (p.records[r.songId] ??= {});
  const prev = songRecs[r.difficulty];
  const firstClear = !r.failed && (prev?.clears ?? 0) === 0;
  const counts = mode !== 'training' && mode !== 'tutorial';
  let newRecord = false;
  const previousBest = prev?.score ?? 0;
  if (counts) {
    const rec: SongRecord = prev ?? { score: 0, stars: 0, accuracy: 0, maxCombo: 0, fc: false, ap: false, app: false, plays: 0, clears: 0, bestAt: 0, lastAt: 0 };
    rec.plays++;
    rec.lastAt = ctx.now;
    if (!r.failed) {
      rec.clears++;
      if (r.score > rec.score) {
        newRecord = rec.score > 0 || rec.clears === 1;
        rec.score = r.score;
        rec.bestAt = ctx.now;
      }
      rec.stars = Math.max(rec.stars, r.stars);
      rec.accuracy = Math.max(rec.accuracy, r.accuracy);
      rec.maxCombo = Math.max(rec.maxCombo, r.maxCombo);
      rec.fc ||= r.fullCombo;
      rec.ap ||= r.allPerfect;
      rec.app ||= r.allPerfectPlus;
    }
    songRecs[r.difficulty] = rec;
  }
  const s = p.stats;
  s.plays++;
  if (r.failed) s.fails++;
  else s.clears++;
  s.notesHit += r.counts.perfectPlus + r.counts.perfect + r.counts.good;
  s.perfectPlus += r.counts.perfectPlus;
  s.perfect += r.counts.perfect;
  s.good += r.counts.good;
  s.miss += r.counts.miss;
  s.bestCombo = Math.max(s.bestCombo, r.maxCombo);
  s.rushes += r.rushCount;
  s.holdsCompleted += r.holdsCompleted;
  s.swipesHit += r.swipesHit;
  if (r.fullCombo) s.fullCombos++;
  if (r.allPerfect) s.allPerfects++;
  if (mode === 'custom') s.customPlays++;
  const xp = xpForResult(r, mode, firstClear);
  p.xp += xp.total;
  p.history.unshift({ songId: r.songId, difficulty: r.difficulty, score: r.score, stars: r.stars, accuracy: r.accuracy, failed: r.failed, at: ctx.now, meanOffsetMs: r.meanOffsetMs, mode });
  if (p.history.length > 60) p.history.length = 60;
  const newAchievements = evaluateAchievements(p, r, mode, ctx);
  return { xp, levelBefore, levelAfter: levelFromXp(p.xp).level, newRecord: newRecord && counts, previousBest, firstClear: firstClear && counts, newAchievements };
}

// ------------------------------------------------------------------ Erfolge

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  /** Prüft nach einem Ergebnis (r) oder global (r = null). */
  test: (p: Profile, r: SessionResults | null, mode: PlayMode | null, ctx: AchievementContext) => boolean;
}

const totalStars = (p: Profile): number => Object.values(p.records).reduce((s, recs) => s + Object.values(recs).reduce((a, x) => a + (x?.stars ?? 0), 0), 0);
const songsWithStars = (p: Profile, min: number): number => Object.values(p.records).filter(recs => Object.values(recs).some(x => (x?.stars ?? 0) >= min)).length;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-light', title: 'Erstes Licht', desc: 'Schließe deinen ersten Song ab.', icon: 'spark', test: p => p.stats.clears >= 1 },
  { id: 'tutorial', title: 'Lichtschule', desc: 'Schließe das Tutorial ab.', icon: 'school', test: p => p.tutorialDone },
  { id: 'calibrated', title: 'Im Takt', desc: 'Kalibriere Audio und Eingabe.', icon: 'tune', test: p => p.calibrated },
  { id: 'combo-100', title: 'Kettenreaktion', desc: 'Erreiche eine Combo von 100.', icon: 'chain', test: p => p.stats.bestCombo >= 100 },
  { id: 'combo-300', title: 'Lichtgeschwindigkeit', desc: 'Erreiche eine Combo von 300.', icon: 'bolt', test: p => p.stats.bestCombo >= 300 },
  { id: 'combo-600', title: 'Unaufhaltsam', desc: 'Erreiche eine Combo von 600.', icon: 'comet', test: p => p.stats.bestCombo >= 600 },
  { id: 'full-combo', title: 'Lückenlos', desc: 'Spiele einen Song ohne Fehler (Full Combo).', icon: 'shield', test: p => p.stats.fullCombos >= 1 },
  { id: 'all-perfect', title: 'Makellos', desc: 'Nur PERFECT oder besser in einem Song.', icon: 'gem', test: p => p.stats.allPerfects >= 1 },
  { id: 'prism-perfect', title: 'Reines Prisma', desc: 'Ausschließlich PERFECT+ in einem Song.', icon: 'prism', test: p => Object.values(p.records).some(r => Object.values(r).some(x => x?.app)) },
  { id: 'five-star', title: 'Fünf Sterne', desc: 'Erhalte 5 Sterne in einem Song.', icon: 'star', test: p => songsWithStars(p, 5) >= 1 },
  { id: 'five-star-5', title: 'Sternbild', desc: 'Erhalte 5 Sterne in 5 verschiedenen Songs.', icon: 'stars', test: p => songsWithStars(p, 5) >= 5 },
  { id: 'stars-100', title: 'Milchstraße', desc: 'Sammle insgesamt 100 Sterne.', icon: 'galaxy', test: p => totalStars(p) >= 100 },
  { id: 'rush-1', title: 'PHOTON RUSH', desc: 'Löse den PHOTON RUSH aus.', icon: 'rush', test: p => p.stats.rushes >= 1 },
  { id: 'rush-50', title: 'Überlichtschnell', desc: 'Löse 50 PHOTON RUSHES aus.', icon: 'rush', test: p => p.stats.rushes >= 50 },
  { id: 'plays-10', title: 'Stammgast', desc: 'Spiele 10 Songs.', icon: 'disc', test: p => p.stats.plays >= 10 },
  { id: 'plays-100', title: 'Dauerbrenner', desc: 'Spiele 100 Songs.', icon: 'flame', test: p => p.stats.plays >= 100 },
  { id: 'notes-10k', title: 'Zehntausend Photonen', desc: 'Triff 10.000 Noten.', icon: 'photon', test: p => p.stats.notesHit >= 10000 },
  { id: 'hard-clear', title: 'Härtetest', desc: 'Schließe einen Song auf Schwer ab.', icon: 'mountain', test: (p, r) => !!r && !r.failed && r.difficulty === 'hard' },
  { id: 'extreme-clear', title: 'Extremist', desc: 'Schließe einen Song auf Extrem ab.', icon: 'crown', test: (p, r) => !!r && !r.failed && r.difficulty === 'extreme' },
  { id: 'accuracy-98', title: 'Präzisionsinstrument', desc: 'Erreiche 98 % Genauigkeit (Normal oder schwerer).', icon: 'target', test: (p, r) => !!r && !r.failed && r.accuracy >= 0.98 && r.difficulty !== 'easy' },
  { id: 'last-light', title: 'Mit letztem Licht', desc: 'Schließe einen Song mit nur einem Leben ab.', icon: 'heart', test: (p, r) => !!r && !r.failed && r.minLives === 1 },
  { id: 'genres-all', title: 'Genre-Reisende:r', desc: 'Schließe Songs aus 8 verschiedenen Genres ab.', icon: 'globe', test: (p, _r, _m, ctx) => new Set(Object.entries(p.records).filter(([, rec]) => Object.values(rec).some(x => (x?.clears ?? 0) > 0)).map(([id]) => ctx.genresBySong[id]).filter(Boolean)).size >= 8 },
  { id: 'all-songs', title: 'Komplette Diskografie', desc: 'Schließe jeden eingebauten Song ab.', icon: 'library', test: (p, _r, _m, ctx) => ctx.totalSongs > 0 && Object.keys(ctx.genresBySong).every(id => Object.values(p.records[id] ?? {}).some(x => (x?.clears ?? 0) > 0)) },
  { id: 'favorites', title: 'Lieblingsstücke', desc: 'Markiere 3 Songs als Favorit.', icon: 'heart', test: p => p.favorites.length >= 3 },
  { id: 'creator', title: 'Klangarchitekt:in', desc: 'Erstelle einen eigenen Song im Editor.', icon: 'edit', test: p => p.editorSongsCreated >= 1 },
  { id: 'custom-play', title: 'Eigenes Werk', desc: 'Spiele einen eigenen Song.', icon: 'play', test: p => p.stats.customPlays >= 1 },
  { id: 'flow-extreme', title: 'Im Flow', desc: 'Erreiche im Flow-Modus die Stufe Extrem.', icon: 'wave', test: p => p.stats.flowMaxTier >= 3 },
  { id: 'night-owl', title: 'Nachtschwärmer', desc: 'Spiele einen Song zwischen 0 und 4 Uhr.', icon: 'moon', test: (_p, r, _m, ctx) => !!r && new Date(ctx.now).getHours() < 4 },
  { id: 'marathon', title: 'Marathon', desc: 'Spiele insgesamt 60 Minuten.', icon: 'clock', test: p => p.stats.playSeconds >= 3600 },
  { id: 'level-10', title: 'Lichtgestalt', desc: 'Erreiche Level 10.', icon: 'level', test: p => levelFromXp(p.xp).level >= 10 },
];

export function evaluateAchievements(p: Profile, r: SessionResults | null, mode: PlayMode | null, ctx: AchievementContext): string[] {
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (p.achievements[a.id]) continue;
    let ok: boolean;
    try {
      ok = a.test(p, r, mode, ctx);
    } catch {
      ok = false;
    }
    if (ok) {
      p.achievements[a.id] = ctx.now;
      out.push(a.id);
    }
  }
  return out;
}

// ------------------------------------------------------------------ Validierung/Migration

const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** Lädt einen gespeicherten Spielstand robust (unbekannte/kaputte Felder werden ersetzt). */
export function migrateProfile(raw: unknown, now = Date.now()): Profile {
  const base = newProfile(now);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Profile> & { version?: number };
  const p: Profile = { ...base };
  p.name = typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 24) : base.name;
  p.createdAt = num(r.createdAt, now, 0);
  p.xp = num(r.xp, 0, 0, 1e9);
  const st = (r.stats ?? {}) as Partial<ProfileStats>;
  p.stats = { ...emptyStats() };
  for (const k of Object.keys(p.stats) as Array<keyof ProfileStats>) p.stats[k] = num(st[k], 0, 0, 1e12);
  p.records = {};
  if (r.records && typeof r.records === 'object') {
    for (const [id, recs] of Object.entries(r.records)) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id) || !recs || typeof recs !== 'object') continue;
      const out: Partial<Record<DifficultyId, SongRecord>> = {};
      for (const d of ['easy', 'normal', 'hard', 'extreme'] as DifficultyId[]) {
        const x = (recs as Record<string, Partial<SongRecord>>)[d];
        if (!x || typeof x !== 'object') continue;
        out[d] = {
          score: num(x.score, 0, 0), stars: num(x.stars, 0, 0, 5), accuracy: num(x.accuracy, 0, 0, 1), maxCombo: num(x.maxCombo, 0, 0),
          fc: !!x.fc, ap: !!x.ap, app: !!x.app, plays: num(x.plays, 0, 0), clears: num(x.clears, 0, 0), bestAt: num(x.bestAt, 0, 0), lastAt: num(x.lastAt, 0, 0),
        };
      }
      p.records[id] = out;
    }
  }
  p.favorites = Array.isArray(r.favorites) ? r.favorites.filter((x): x is string => typeof x === 'string').slice(0, 500) : [];
  p.achievements = {};
  if (r.achievements && typeof r.achievements === 'object') {
    for (const [k, v] of Object.entries(r.achievements)) if (ACHIEVEMENTS.some(a => a.id === k)) p.achievements[k] = num(v, now, 0);
  }
  p.history = Array.isArray(r.history)
    ? r.history.filter(h => h && typeof h === 'object' && typeof (h as HistoryEntry).songId === 'string').slice(0, 60).map(h => ({
        songId: h.songId, difficulty: (['easy', 'normal', 'hard', 'extreme'].includes(h.difficulty) ? h.difficulty : 'normal') as DifficultyId,
        score: num(h.score, 0, 0), stars: num(h.stars, 0, 0, 5), accuracy: num(h.accuracy, 0, 0, 1), failed: !!h.failed, at: num(h.at, 0, 0),
        meanOffsetMs: num(h.meanOffsetMs, 0, -1000, 1000), mode: (['normal', 'training', 'flow', 'custom', 'tutorial'].includes(h.mode) ? h.mode : 'normal') as PlayMode,
      }))
    : [];
  p.tutorialDone = !!r.tutorialDone;
  p.calibrated = !!r.calibrated;
  p.editorSongsCreated = num(r.editorSongsCreated, 0, 0);
  p.seenUnlocks = Array.isArray(r.seenUnlocks) ? r.seenUnlocks.filter((x): x is string => typeof x === 'string') : [];
  // v1 -> v2: v1 hatte noch keine seenUnlocks/flowMaxTier (Defaults greifen oben)
  p.version = PROFILE_VERSION;
  return p;
}

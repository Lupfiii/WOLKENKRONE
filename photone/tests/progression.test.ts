import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  ACHIEVEMENTS,
  applyResult,
  difficultyUnlocked,
  levelFromXp,
  migrateProfile,
  newProfile,
  songUnlocked,
  xpForNext,
} from '../src/core/progression';
import { DEFAULT_SETTINGS, approachTime, sanitizeSettings } from '../src/core/settings';
import { parseSave } from '../src/data/save';
import type { SessionResults } from '../src/core/session';
import { makeRuntimeNotes } from '../src/core/chart';
import { TempoMap } from '../src/core/tempo';
import { validateSongFile, type SongFile } from '../src/core/types';

function result(over: Partial<SessionResults> = {}): SessionResults {
  return {
    songId: 'velvet-circuit', difficulty: 'normal', score: 50000, maxScore: 60000, stars: 3, accuracy: 0.9, maxCombo: 120, items: 200,
    counts: { perfectPlus: 120, perfect: 50, good: 20, miss: 10 }, early: 30, late: 40, meanOffsetMs: 4, stdevOffsetMs: 20,
    holdsCompleted: 10, holdsBroken: 2, holdsTotal: 12, swipesHit: 15, swipesTotal: 16, fullCombo: false, allPerfect: false,
    allPerfectPlus: false, failed: false, failedAt: -1, rushCount: 2, minLives: 3, timeline: [], ...over,
  };
}
const ctx = { totalSongs: 2, genresBySong: { 'velvet-circuit': 'House', 'iron-pulse': 'Techno' }, now: Date.UTC(2026, 10, 30, 15) };

describe('Level & XP', () => {
  it('Levelkurve ist monoton und konsistent', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(xpForNext(1)).level).toBe(2);
    expect(levelFromXp(xpForNext(1) - 1).level).toBe(1);
    for (let l = 1; l < 30; l++) expect(xpForNext(l + 1)).toBeGreaterThan(xpForNext(l));
  });
});

describe('Ergebnisse anwenden', () => {
  it('speichert Rekorde, zählt Runden und vergibt XP', () => {
    const p = newProfile();
    const o1 = applyResult(p, result(), 'normal', ctx);
    expect(o1.firstClear).toBe(true);
    expect(o1.xp.total).toBeGreaterThan(0);
    expect(p.records['velvet-circuit'].normal?.score).toBe(50000);
    expect(p.stats.plays).toBe(1);
    const o2 = applyResult(p, result({ score: 40000, stars: 2 }), 'normal', ctx);
    expect(o2.newRecord).toBe(false);
    expect(p.records['velvet-circuit'].normal?.score).toBe(50000);
    expect(p.records['velvet-circuit'].normal?.stars).toBe(3);
    const o3 = applyResult(p, result({ score: 55000, stars: 4 }), 'normal', ctx);
    expect(o3.newRecord).toBe(true);
    expect(o3.previousBest).toBe(50000);
    expect(p.records['velvet-circuit'].normal?.plays).toBe(3);
  });

  it('gescheiterte Runden setzen keinen Rekord, Training zählt nicht als Rekord', () => {
    const p = newProfile();
    applyResult(p, result({ failed: true, stars: 0 }), 'normal', ctx);
    expect(p.records['velvet-circuit'].normal?.score ?? 0).toBe(0);
    expect(p.stats.fails).toBe(1);
    applyResult(p, result({ score: 99999 }), 'training', ctx);
    expect(p.records['velvet-circuit'].normal?.score ?? 0).toBe(0);
  });

  it('vergibt Erfolge genau einmal', () => {
    const p = newProfile();
    const o = applyResult(p, result({ fullCombo: true, maxCombo: 150, difficulty: 'hard' }), 'normal', ctx);
    expect(o.newAchievements).toEqual(expect.arrayContaining(['first-light', 'combo-100', 'full-combo', 'hard-clear', 'rush-1']));
    const o2 = applyResult(p, result({ fullCombo: true, maxCombo: 150, difficulty: 'hard' }), 'normal', ctx);
    expect(o2.newAchievements).not.toContain('first-light');
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(ACHIEVEMENTS.length);
  });

  it('Gleichstand beim Punktestand ist kein neuer Rekord', () => {
    const p = newProfile();
    applyResult(p, result(), 'normal', ctx);
    expect(applyResult(p, result(), 'normal', ctx).newRecord).toBe(false);
  });
});

describe('Freischaltungen', () => {
  it('Schwer/Extrem nach Abschluss oder Level', () => {
    const p = newProfile();
    expect(difficultyUnlocked(p, 'x', 'normal', 1)).toBe(true);
    expect(difficultyUnlocked(p, 'x', 'hard', 1)).toBe(false);
    expect(difficultyUnlocked(p, 'x', 'hard', 4)).toBe(true);
    p.records.x = { normal: { score: 1, stars: 1, accuracy: 0.5, maxCombo: 1, fc: false, ap: false, app: false, plays: 1, clears: 1, bestAt: 0, lastAt: 0 } };
    expect(difficultyUnlocked(p, 'x', 'hard', 1)).toBe(true);
    expect(difficultyUnlocked(p, 'x', 'extreme', 1)).toBe(false);
    expect(difficultyUnlocked(p, 'x', 'extreme', 8)).toBe(true);
    expect(songUnlocked(3, 2)).toBe(false);
    expect(songUnlocked(undefined, 1)).toBe(true);
  });
});

describe('Spielstand-Migration und Validierung', () => {
  it('übersteht kaputte und bösartige Daten', () => {
    for (const raw of [null, 42, 'x', [], { xp: -5, name: 123, records: { 'BAD ID!': {} }, favorites: [1, 'a'], achievements: { hack: 1 } }]) {
      const p = migrateProfile(raw);
      expect(p.xp).toBeGreaterThanOrEqual(0);
      expect(typeof p.name).toBe('string');
      expect(Object.keys(p.records)).not.toContain('BAD ID!');
      expect(p.achievements.hack).toBeUndefined();
    }
    expect(migrateProfile({ favorites: [1, 'a'] }).favorites).toEqual(['a']);
  });

  it('parseSave lehnt fremde Formate ab und übernimmt gültige', () => {
    expect(parseSave('{kaputt')).toBeNull();
    expect(parseSave(JSON.stringify({ format: 'anders' }))).toBeNull();
    const ok = parseSave(JSON.stringify({ format: 'photone.save', profile: { xp: 1234, name: 'Lu' }, settings: { noteSpeed: 99, hitSound: 'laut' } }));
    expect(ok?.profile.xp).toBe(1234);
    expect(ok?.settings.noteSpeed).toBe(12);
    expect(ok?.settings.hitSound).toBe(DEFAULT_SETTINGS.hitSound);
  });

  it('Einstellungen werden begrenzt', () => {
    const s = sanitizeSettings({ audioOffsetMs: 9999, musicVolume: -1, quality: 'ultra' });
    expect(s.audioOffsetMs).toBe(500);
    expect(s.musicVolume).toBe(0);
    expect(s.quality).toBe('high');
    expect(approachTime(1)).toBeGreaterThan(approachTime(12));
  });
});

describe('Eingebaute Songs: Daten- und Spielbarkeits-Invarianten', () => {
  const dir = join(__dirname, '../public/songs');
  const ids = existsSync(dir) ? readdirSync(dir).filter(d => existsSync(join(dir, d, 'song.json'))) : [];
  it('mindestens 10 Songs vorhanden', () => {
    expect(ids.length).toBeGreaterThanOrEqual(10);
  });
  it.each(ids)('%s ist gültig und spielbar', id => {
    const song = JSON.parse(readFileSync(join(dir, id, 'song.json'), 'utf8')) as SongFile;
    expect(validateSongFile(song)).toEqual([]);
    expect(song.charts.map(c => c.id)).toEqual(['easy', 'normal', 'hard', 'extreme']);
    const tm = new TempoMap(song.timing);
    let prevCount = 0;
    for (const c of song.charts) {
      expect(c.notes.length).toBeGreaterThan(prevCount);
      prevCount = c.notes.length;
      const notes = makeRuntimeNotes(c, tm);
      for (const n of notes) {
        const active = notes.filter(o => o !== n && (Math.abs(o.t - n.t) < 0.004 || (o.type === 'hold' && o.t < n.t + 0.004 && o.end > n.t - 0.004)));
        expect(active.length).toBeLessThan(2);
        expect(active.some(o => o.lane === n.lane && o.type === 'hold' && o.t < n.t - 0.004)).toBe(false);
      }
      expect(notes[0].t).toBeLessThan(15);
      expect(notes[notes.length - 1].end).toBeLessThan(song.meta.durationSec);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { buildRuntimeChart } from '../src/core/chart';
import { GameSession, applyAction, autoplayActions, computeMaxScore } from '../src/core/session';
import { TempoMap } from '../src/core/tempo';
import { judgeOffset, starsFor, DEFAULT_WINDOWS } from '../src/core/rules';
import type { ChartNote, SongFile } from '../src/core/types';
import { validateSongFile } from '../src/core/types';

function song(notes: ChartNote[], bpm = 120, offsetSec = 1): SongFile {
  return {
    format: 'photone.song',
    version: 1,
    meta: {
      id: 'test-song',
      title: 'Test',
      artist: 'Test',
      genre: 'Test',
      bpm,
      durationSec: 60,
      audio: 'x.mp3',
      previewStartSec: 0,
      palette: ['#112233', '#445566', '#778899'],
      cover: { motif: 'rings', seed: 1 },
      license: 'test',
      credits: 'test',
    },
    timing: { offsetSec, tempo: [{ beat: 0, bpm }], beatsPerBar: 4 },
    charts: [{ id: 'normal', level: 3, lanes: 3, notes }],
  };
}

const taps = (n: number, step = 1): ChartNote[] => Array.from({ length: n }, (_, i) => ({ b: i * step, lane: i % 3, type: 'tap' as const }));

describe('TempoMap', () => {
  it('rechnet Beats in Sekunden um (inkl. Tempowechsel)', () => {
    const tm = new TempoMap({ offsetSec: 0.5, beatsPerBar: 4, tempo: [{ beat: 0, bpm: 120 }, { beat: 8, bpm: 60 }] });
    expect(tm.time(0)).toBeCloseTo(0.5);
    expect(tm.time(4)).toBeCloseTo(2.5);
    expect(tm.time(8)).toBeCloseTo(4.5);
    expect(tm.time(10)).toBeCloseTo(6.5);
    expect(tm.beat(6.5)).toBeCloseTo(10);
    expect(tm.beat(tm.time(3.37))).toBeCloseTo(3.37);
    expect(tm.bpmAt(9)).toBe(60);
  });
});

describe('Bewertung', () => {
  it('ordnet Abweichungen den Fenstern zu', () => {
    expect(judgeOffset(0)).toBe('perfectPlus');
    expect(judgeOffset(-0.03)).toBe('perfectPlus');
    expect(judgeOffset(0.05)).toBe('perfect');
    expect(judgeOffset(-0.1)).toBe('good');
    expect(judgeOffset(DEFAULT_WINDOWS.good + 0.001)).toBeNull();
  });
  it('vergibt Sterne nach Schwellen', () => {
    expect(starsFor(0, 100)).toBe(0);
    expect(starsFor(30, 100)).toBe(1);
    expect(starsFor(96, 100)).toBe(5);
  });
});

describe('Songvalidierung', () => {
  it('akzeptiert gültige Dateien und lehnt kaputte ab', () => {
    expect(validateSongFile(song(taps(4)))).toEqual([]);
    const bad = song([{ b: 0, lane: 7, type: 'tap' }]);
    expect(validateSongFile(bad).length).toBeGreaterThan(0);
    expect(validateSongFile({ format: 'x' }).length).toBeGreaterThan(0);
    const badHold = song([{ b: 0, lane: 0, type: 'hold' }]);
    expect(validateSongFile(badHold).join()).toMatch(/len/);
  });
});

describe('GameSession – Taps', () => {
  it('perfekter Durchlauf ergibt Full Combo, 5 Sterne und Höchstpunktzahl', () => {
    const chart = buildRuntimeChart(song(taps(40, 0.5)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    for (const a of autoplayActions(chart.notes)) applyAction(s, a);
    s.update(100);
    const r = s.results();
    expect(r.counts.perfectPlus).toBe(40);
    expect(r.fullCombo).toBe(true);
    expect(r.allPerfectPlus).toBe(true);
    expect(r.score).toBe(r.maxScore);
    expect(r.stars).toBe(5);
    expect(r.maxCombo).toBe(40);
    expect(s.multiplier).toBe(3);
  });

  it('Tap außerhalb des Fensters wird ignoriert (kein Ghost-Tap-Malus)', () => {
    const chart = buildRuntimeChart(song(taps(1)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    expect(s.press(1, 0, chart.notes[0].t - 0.3)).toBeNull();
    expect(s.lives).toBe(6);
    expect(s.press(2, 0, chart.notes[0].t + 0.05)?.judgment).toBe('perfect');
  });

  it('doppelter Tap trifft dieselbe Note nicht zweimal', () => {
    const chart = buildRuntimeChart(song(taps(1)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const t = chart.notes[0].t;
    expect(s.press(1, 0, t)).not.toBeNull();
    expect(s.press(2, 0, t + 0.01)).toBeNull();
    expect(s.counts.perfectPlus).toBe(1);
  });

  it('falsche Spur trifft nicht', () => {
    const chart = buildRuntimeChart(song(taps(1)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    expect(s.press(1, 2, chart.notes[0].t)).toBeNull();
  });

  it('verpasste Noten kosten Leben und Combo; 0 Leben = gescheitert', () => {
    const chart = buildRuntimeChart(song(taps(10)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    s.press(1, 0, chart.notes[0].t);
    expect(s.combo).toBe(1);
    s.update(chart.notes[9].t + 1);
    expect(s.combo).toBe(0);
    expect(s.counts.miss).toBe(9);
    expect(s.lives).toBe(0);
    expect(s.failed).toBe(true);
    expect(s.results().stars).toBe(0);
    const ev = s.drainEvents();
    expect(ev.filter(e => e.type === 'fail').length).toBe(1);
  });

  it('No-Fail verhindert das Scheitern', () => {
    const chart = buildRuntimeChart(song(taps(10)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal', noFail: true });
    s.update(100);
    expect(s.failed).toBe(false);
    expect(s.finished).toBe(true);
  });

  it('Leben regenerieren nach einer Trefferserie', () => {
    const notes = taps(30, 0.5);
    const chart = buildRuntimeChart(song(notes), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    s.update(chart.notes[0].t + 1); // erste Note(n) verpasst
    const livesAfterMiss = s.lives;
    expect(livesAfterMiss).toBeLessThan(6);
    for (const n of chart.notes) if (n.state === 'pending') { s.update(n.t); s.press(n.id + 1, n.lane, n.t); }
    expect(s.lives).toBeGreaterThan(livesAfterMiss);
  });

  it('GOOD senkt den Multiplikator um eine Stufe, Miss setzt ihn zurück', () => {
    const chart = buildRuntimeChart(song(taps(40, 0.5)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    for (let i = 0; i < 25; i++) { const n = chart.notes[i]; s.update(n.t); s.press(i, n.lane, n.t); }
    expect(s.multiplier).toBe(3);
    const g = chart.notes[25];
    s.update(g.t);
    s.press(99, g.lane, g.t + 0.1);
    expect(s.counts.good).toBe(1);
    expect(s.multiplier).toBe(2);
    s.update(chart.notes[27].t + 0.5); // 26, 27 verpasst
    expect(s.multiplier).toBe(1);
    expect(s.combo).toBe(0);
  });

  it('PHOTON-RUSH startet bei voller Ladung und endet nach 16 Beats', () => {
    const chart = buildRuntimeChart(song(taps(60, 0.5)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    let started = -1;
    for (const n of chart.notes) {
      s.update(n.t);
      s.press(n.id, n.lane, n.t);
      if (s.rushActive && started < 0) started = n.t;
    }
    expect(started).toBeGreaterThan(0);
    expect(s.rushCount).toBeGreaterThanOrEqual(1);
    s.update(started + 8.1); // 16 Beats bei 120 BPM = 8 s
    expect(s.rushActive).toBe(false);
  });
});

describe('GameSession – Holds', () => {
  const holdSong = () => song([{ b: 0, lane: 1, type: 'hold', len: 4 }]);

  it('gehaltener Hold wird automatisch abgeschlossen und gibt Tick-Punkte', () => {
    const chart = buildRuntimeChart(holdSong(), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    s.press(1, 1, n.t);
    expect(n.state).toBe('holding');
    s.update(n.t + 1);
    const mid = s.score;
    expect(mid).toBeGreaterThan(100);
    s.update(n.end + 0.01);
    expect(n.state).toBe('done');
    expect(n.tail).toBe('complete');
    expect(s.holdsCompleted).toBe(1);
    expect(s.combo).toBe(2);
    expect(s.results().fullCombo).toBe(true);
  });

  it('zu frühes Loslassen bricht den Hold ab', () => {
    const chart = buildRuntimeChart(holdSong(), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    s.press(1, 1, n.t);
    s.update(n.t + 0.5);
    s.release(1, n.t + 0.5);
    expect(n.tail).toBe('broken');
    expect(s.combo).toBe(0);
    expect(s.lives).toBe(5);
  });

  it('Loslassen kurz vor dem Ende zählt als komplett', () => {
    const chart = buildRuntimeChart(holdSong(), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    s.press(1, 1, n.t);
    s.update(n.end - 0.1);
    s.release(1, n.end - 0.1);
    expect(n.tail).toBe('complete');
  });

  it('Hold mit Abschluss-Swipe verlangt den Swipe am Ende', () => {
    const chart = buildRuntimeChart(song([{ b: 0, lane: 0, type: 'hold', len: 2, dir: 'up' }]), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    s.press(5, 0, n.t);
    s.update(n.end);
    expect(n.state).toBe('holding');
    expect(s.swipe(5, 0, 'down', n.end)).toBeNull(); // falsche Richtung
    expect(s.swipe(5, 0, 'up', n.end + 0.01)?.tailJudgment).toBe('perfectPlus');
    expect(n.tail).toBe('complete');
    expect(s.combo).toBe(2);
  });

  it('Hold-Swipe ohne Swipe wird zum Miss', () => {
    const chart = buildRuntimeChart(song([{ b: 0, lane: 0, type: 'hold', len: 2, dir: 'right' }]), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    s.press(5, 0, n.t);
    s.update(n.end + 0.5);
    expect(n.tail).toBe('broken');
    expect(n.tailJudgment).toBe('miss');
  });

  it('verpasster Hold-Kopf zählt Miss und abgebrochenen Körper', () => {
    const chart = buildRuntimeChart(holdSong(), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    s.update(100);
    const r = s.results();
    expect(r.counts.miss).toBe(1);
    expect(r.holdsBroken).toBe(1);
    expect(s.lives).toBe(5);
    expect(s.finished).toBe(true);
  });

  it('Pause schließt laufende Holds großzügig ab', () => {
    const chart = buildRuntimeChart(holdSong(), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    s.press(1, 1, n.t);
    s.update(n.t + 0.3);
    s.suspendHolds(n.t + 0.3);
    expect(n.tail).toBe('complete');
    s.release(1, n.t + 0.4); // späteres pointerup ohne Wirkung
    expect(s.holdsBroken).toBe(0);
  });
});

describe('GameSession – Swipes', () => {
  it('Swipe in richtiger Richtung trifft, falsche Richtung nicht', () => {
    const chart = buildRuntimeChart(song([{ b: 0, lane: 2, type: 'swipe', dir: 'left' }, { b: 2, lane: 2, type: 'swipe', dir: 'up' }]), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const [a, b] = chart.notes;
    expect(s.press(1, 2, a.t)).toBeNull(); // Aufsetzen allein trifft keinen Swipe
    expect(s.swipe(1, 2, 'up', a.t + 0.02)).toBeNull();
    expect(s.swipe(1, 2, 'left', a.t + 0.03)?.judgment).toBe('perfectPlus');
    expect(s.swipe(2, 1, 'up', b.t)?.id).toBe(b.id); // Nachbarspur-Toleranz
    expect(s.swipesHit).toBe(2);
  });

  it('Flick-Kompensation verschiebt die Bewertung Richtung Touch-Beginn', () => {
    const chart = buildRuntimeChart(song([{ b: 0, lane: 0, type: 'swipe', dir: 'up' }]), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    const n = chart.notes[0];
    const hit = s.swipe(1, 0, 'up', n.t + 0.06, n.t + 0.0);
    expect(hit).not.toBeNull();
    expect(n.offset).toBeCloseTo(0.06 - 0.03, 3);
  });
});

describe('Höchstpunktzahl', () => {
  it('ist deterministisch und gleich einem Autoplay-Durchlauf', () => {
    const notes: ChartNote[] = [...taps(30, 0.5), { b: 16, lane: 0, type: 'hold', len: 3 }, { b: 20, lane: 1, type: 'swipe', dir: 'up' }, { b: 22, lane: 2, type: 'hold', len: 2, dir: 'left' }];
    const chart = buildRuntimeChart(song(notes), 'normal');
    const m1 = computeMaxScore(chart, { difficulty: 'normal' });
    const m2 = computeMaxScore(chart, { difficulty: 'normal' });
    expect(m1).toBe(m2);
    const s = new GameSession(chart, { difficulty: 'normal' });
    for (const a of autoplayActions(chart.notes)) applyAction(s, a);
    s.update(1000);
    expect(Math.round(s.score)).toBe(m1);
    expect(s.results().stars).toBe(5);
    expect(s.results().accuracy).toBe(1);
  });

  it('leicht verspätetes Spiel ergibt weniger Punkte und Genauigkeit', () => {
    const chart = buildRuntimeChart(song(taps(40, 0.5)), 'normal');
    const s = new GameSession(chart, { difficulty: 'normal' });
    for (const a of autoplayActions(chart.notes, 0.05)) applyAction(s, a);
    s.update(1000);
    const r = s.results();
    expect(r.counts.perfect).toBe(40);
    expect(r.late).toBe(40);
    expect(r.meanOffsetMs).toBeCloseTo(50, 0);
    expect(r.score).toBeLessThan(r.maxScore);
    expect(r.accuracy).toBeCloseTo(0.92, 2);
  });
});

import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import type { Onset } from '../src/analysis/audio';
import { validateSongFile, type ChartNote, type SongFile } from '../src/core/types';
import { analyzeChannels } from '../src/editor/analyze';
import { autoCharts, regenerateRange, buildCandidates, centroidToPitch, deriveSections, normalizeOffset, sustainSec, tapTempo, totalBeatsOf, type AnalysisData } from '../src/editor/autochart';
import { createDraft, ensureAllCharts, prepareForSave } from '../src/editor/draft';
import { addNote, noteAt, updateNote, UndoStack, snapBeat, beatLabel } from '../src/editor/ops';
import { exportChartJson, exportPackage, extForAudio, importPackage, sanitizeSong, withNewId } from '../src/editor/package';
import { makeSongId, slugify, SONG_ID_RE, stripControl, titleFromFileName } from '../src/editor/slug';
import { readId3 } from '../src/editor/tags';
import { computePeaks, peakIn } from '../src/editor/waveform';
import { sectionColor, spectroLut, EVENT_COLORS } from '../src/editor/layers';

// ------------------------------------------------------------------ Hilfen

/** Synthetische Analyse: Onsets im 8tel-Raster bei `bpm`, RMS mit leiser erster und lauter zweiter Hälfte. */
function syntheticAnalysis(bpm = 120, offset = 0.25, seconds = 64): AnalysisData {
  const hopSec = 512 / 44100;
  const frames = Math.floor(seconds / hopSec);
  const rms = new Float32Array(frames);
  for (let i = 0; i < frames; i++) rms[i] = i * hopSec < seconds / 2 ? 0.05 : 0.3;
  const onsets: Onset[] = [];
  const half = 30 / bpm;
  let k = 0;
  for (let t = offset; t < seconds - 0.2; t += half, k++) {
    const strong = k % 8 === 0;
    onsets.push({ t, strength: strong ? 1 : k % 2 === 0 ? 0.6 : 0.3, centroid: 300 + (k % 7) * 600 });
  }
  return { onsets, rms, hopSec, rmsStart: 0, durationSec: seconds };
}

function buildSong(): SongFile {
  const a = syntheticAnalysis();
  const draft = createDraft({ title: 'Prisma Test', artist: 'Synth', genre: 'Electronic', durationSec: a.durationSec, bpm: 120, offsetSec: 0.25, suffix: 'ab12', seed: 42, fileName: 'prisma.mp3' });
  const res = autoCharts(a, draft.timing, 42);
  const withCharts: SongFile = { ...draft, sections: res.sections, charts: res.charts };
  const chk = prepareForSave(withCharts, a.durationSec);
  expect(chk.errors).toEqual([]);
  return chk.song;
}

function clickTrack(bpm: number, seconds: number, phase: number, sr = 22050): Float32Array {
  const out = new Float32Array(Math.round(seconds * sr));
  const period = 60 / bpm;
  let k = 0;
  for (let t = phase; t < seconds - 0.1; t += period, k++) {
    const s0 = Math.round(t * sr);
    const amp = k % 4 === 0 ? 0.9 : 0.45;
    for (let i = 0; i < 1500 && s0 + i < out.length; i++) out[s0 + i] += Math.sin((2 * Math.PI * (k % 4 === 0 ? 220 : 1200) * i) / sr) * amp * Math.exp(-i / 260);
  }
  return out;
}

// ------------------------------------------------------------------ Slug / ID

describe('Slug und Song-ID', () => {
  it('erzeugt lesbare Slugs (Umlaute, Sonderzeichen)', () => {
    expect(slugify('Über Größe – Ärger!')).toBe('ueber-groesse-aerger');
    expect(slugify('  Café   del Mar  ')).toBe('cafe-del-mar');
    expect(slugify('Rock & Roll')).toBe('rock-und-roll');
    expect(slugify('***')).toBe('');
    expect(slugify('a'.repeat(200)).length).toBeLessThanOrEqual(52);
  });

  it('IDs passen immer zum Validierungsmuster', () => {
    const titles = ['Neon Skyline', '', '   ', '🔥🔥', 'ÄÖÜß', 'x'.repeat(300), '-lead-dash-', '日本語のタイトル', 'Track 01 (Remix) [2024]'];
    for (const t of titles) {
      const id = makeSongId(t);
      expect(id, t).toMatch(SONG_ID_RE);
      expect(id.length).toBeLessThanOrEqual(64);
    }
    expect(makeSongId('Neon Skyline', 'k3x9')).toBe('neon-skyline-k3x9');
    expect(makeSongId('', 'zz00')).toBe('song-zz00');
    // Zufallssuffix -> unterschiedliche IDs
    const ids = new Set(Array.from({ length: 50 }, () => makeSongId('Gleicher Titel')));
    expect(ids.size).toBeGreaterThan(45);
  });

  it('leitet Titel aus Dateinamen ab und entfernt Steuerzeichen', () => {
    expect(titleFromFileName('01_my_track.mp3')).toBe('01 my track');
    expect(titleFromFileName('.m4a')).toBe('Eigener Song');
    expect(stripControl('a\u0000b\u001fc\u007fd')).toBe('a b c d');
  });
});

// ------------------------------------------------------------------ Autochart

describe('Autochart aus Onsets', () => {
  it('bildet Spektralschwerpunkt logarithmisch auf 48..84 ab', () => {
    expect(centroidToPitch(100)).toBe(48);
    expect(centroidToPitch(20000)).toBe(84);
    expect(centroidToPitch(0)).toBe(66);
    expect(centroidToPitch(1000)).toBeLessThan(centroidToPitch(3000));
  });

  it('baut gültige Kandidaten (Beats, Stärke, Akzente)', () => {
    const a = syntheticAnalysis();
    const timing = { offsetSec: 0.25, tempo: [{ beat: 0, bpm: 120 }], beatsPerBar: 4 };
    const c = buildCandidates(a, timing);
    expect(c.length).toBe(a.onsets.length);
    for (const x of c) {
      expect(Math.abs(x.beat * 2 - Math.round(x.beat * 2))).toBeLessThan(1e-3); // 8tel-Raster
      expect(x.pitch).toBeGreaterThanOrEqual(48);
      expect(x.pitch).toBeLessThanOrEqual(84);
      expect(x.strength).toBeGreaterThanOrEqual(0);
      expect(x.strength).toBeLessThanOrEqual(1);
      expect(x.weight).toBe(1);
    }
    const accents = c.filter(x => x.accent).length;
    expect(accents).toBeGreaterThan(0);
    expect(accents / c.length).toBeLessThan(0.2);
    expect(c[0].beat).toBeCloseTo(0, 4);
  });

  it('schätzt Haltedauer nur bei anhaltender Energie', () => {
    const hopSec = 0.01;
    const rms = new Float32Array(400);
    for (let i = 0; i < 400; i++) rms[i] = i < 200 ? 0.5 : 0.5 * Math.exp(-(i - 200) / 5);
    const a: AnalysisData = { onsets: [], rms, hopSec, rmsStart: 0, durationSec: 4 };
    expect(sustainSec(a, 0.1, 1.6)).toBeCloseTo(1.5, 5); // Energie bleibt hoch
    expect(sustainSec(a, 2.0, 3.5)).toBe(0); // klingt ab
    expect(sustainSec(a, 0.1, 0.2)).toBe(0); // zu kurz
  });

  it('erzeugt vier gültige Charts (validateSongFile)', () => {
    const song = buildSong();
    expect(validateSongFile(song)).toEqual([]);
    expect(song.charts.map(c => c.id)).toEqual(['easy', 'normal', 'hard', 'extreme']);
    const counts = song.charts.map(c => c.notes.length);
    for (const n of counts) expect(n).toBeGreaterThan(10);
    expect(counts[3]).toBeGreaterThanOrEqual(counts[0]);
    for (let i = 1; i < 4; i++) expect(song.charts[i].level).toBeGreaterThan(song.charts[i - 1].level);
    expect(song.meta.custom).toBe(true);
    expect(song.meta.audio).toBe(`audio:${song.meta.id}`);
    expect(song.meta.license).toMatch(/Rechte beim Nutzer/);
  });

  it('leitet Abschnittsenergie aus 8-Takt-Fenstern ab', () => {
    const a = syntheticAnalysis(120, 0, 64); // 128 Beats = 32 Takte -> 4 Fenster
    const timing = { offsetSec: 0, tempo: [{ beat: 0, bpm: 120 }], beatsPerBar: 4 };
    const secs = deriveSections(a, timing, totalBeatsOf(timing, 64));
    expect(secs).toEqual([
      { beat: 0, name: 'Teil 1', energy: 0.2 },
      { beat: 64, name: 'Teil 2', energy: 1 },
    ]);
    // Konstante Energie -> ein Abschnitt mit Standardenergie
    const flat = deriveSections({ rms: new Float32Array(6000).fill(0.2), hopSec: a.hopSec, rmsStart: 0 }, timing, 128);
    expect(flat).toEqual([{ beat: 0, name: 'Teil 1', energy: 0.7 }]);
    // Drei Stufen
    const rms = new Float32Array(a.rms.length);
    for (let i = 0; i < rms.length; i++) rms[i] = i * a.hopSec < 16 ? 0.1 : i * a.hopSec < 48 ? 0.2 : 0.4;
    const three = deriveSections({ rms, hopSec: a.hopSec, rmsStart: 0 }, timing, 128);
    expect(three.map(s => s.beat)).toEqual([0, 32, 96]);
    expect(three.map(s => s.energy)).toEqual([0.2, 0.47, 1]);
  });

  it('Tap-Tempo und Taktanfang', () => {
    const taps = [1.1, 1.6, 2.1, 2.6, 3.1, 3.6];
    const r = tapTempo(taps)!;
    expect(r.bpm).toBeCloseTo(120, 1);
    expect(r.phase).toBeCloseTo(0.1, 3);
    expect(tapTempo([1, 1.5, 2])).toBeNull();
    // ausgelassener Schlag stört nicht
    expect(tapTempo([0, 0.5, 1.5, 2.0, 2.5])!.bpm).toBeCloseTo(120, 1);
    expect(normalizeOffset(2.3, 120, 4)).toBeCloseTo(0.3, 6);
    expect(normalizeOffset(-0.2, 120, 4)).toBeCloseTo(1.8, 6);
  });

  it('analysiert synthetisches Audio Ende-zu-Ende', async () => {
    const sr = 22050;
    const x = clickTrack(120, 24, 0.35, sr);
    const res = await analyzeChannels([x], sr, { yieldEvery: 0 });
    const ratio = res.tempo.bpm / 120;
    expect([0.5, 1, 2].some(r => Math.abs(ratio - r) < 0.01)).toBe(true);
    const bar = (60 / res.tempo.bpm) * 4;
    expect(res.tempo.offsetSec).toBeGreaterThanOrEqual(0);
    expect(res.tempo.offsetSec).toBeLessThan(bar);
    const period = 60 / res.tempo.bpm;
    const d = (((res.tempo.offsetSec - 0.35) % period) + period) % period;
    expect(Math.min(d, period - d)).toBeLessThan(0.03);
    expect(res.data.onsets.length).toBeGreaterThan(20);
    const timing = { offsetSec: res.tempo.offsetSec, tempo: [{ beat: 0, bpm: res.tempo.bpm }], beatsPerBar: 4 };
    const auto = autoCharts(res.data, timing, 7);
    const draft = createDraft({ title: 'Klick', durationSec: 24, bpm: res.tempo.bpm, offsetSec: res.tempo.offsetSec, suffix: 'q1', seed: 7 });
    const chk = prepareForSave({ ...draft, charts: auto.charts, sections: auto.sections }, 24);
    expect(chk.errors).toEqual([]);
  });

  it('lehnt Stille und zu kurze Dateien ab', async () => {
    await expect(analyzeChannels([new Float32Array(22050 * 10)], 22050)).rejects.toThrow(/stumm/);
    await expect(analyzeChannels([new Float32Array(22050 * 2).fill(0.3)], 22050)).rejects.toThrow(/kurz/);
  });
});

// ------------------------------------------------------------------ Pakete

describe('.photone-Paket', () => {
  const audioBytes = new Uint8Array(4096).map((_, i) => (i * 37) & 255);

  it('Round-Trip: Export -> Import ergibt dieselbe SongFile', () => {
    const song = buildSong();
    const zip = exportPackage(song, { bytes: audioBytes, ext: 'mp3' });
    const imp = importPackage(zip);
    expect(imp.song).toEqual(song);
    expect(Array.from(imp.audio)).toEqual(Array.from(audioBytes));
    expect(imp.ext).toBe('mp3');
    expect(imp.mime).toBe('audio/mpeg');
    // Chart-JSON ist erneut einlesbar
    expect(sanitizeSong(JSON.parse(exportChartJson(song)))).toEqual(song);
  });

  it('bereinigt unbekannte Felder und kürzt Texte', () => {
    const song = buildSong();
    const raw = JSON.parse(JSON.stringify(song)) as SongFile & { evil?: string };
    raw.evil = 'x';
    (raw.meta as unknown as Record<string, unknown>).script = '<script>';
    raw.meta.title = `T\u0007${'x'.repeat(200)}`;
    (raw.charts[0].notes[0] as ChartNote & { extra?: number }).extra = 5;
    raw.meta.audio = 'audio.mp3';
    const zip = zipSync({ 'song.json': strToU8(JSON.stringify(raw)), 'audio.mp3': audioBytes });
    const imp = importPackage(zip);
    expect((imp.song as unknown as Record<string, unknown>).evil).toBeUndefined();
    expect((imp.song.meta as unknown as Record<string, unknown>).script).toBeUndefined();
    expect(imp.song.meta.title.length).toBeLessThanOrEqual(80);
    expect(imp.song.meta.title.startsWith('T x')).toBe(true);
    expect(Object.keys(imp.song.charts[0].notes[0])).not.toContain('extra');
    expect(imp.song.meta.audio).toBe(`audio:${imp.song.meta.id}`);
    expect(validateSongFile(imp.song)).toEqual([]);
  });

  it('lehnt ungültige Pakete ab', () => {
    const song = buildSong();
    expect(() => importPackage(new Uint8Array(0))).toThrow(/Leere/);
    expect(() => importPackage(strToU8('kein zip'))).toThrow(/ZIP/);
    expect(() => importPackage(zipSync({ 'audio.mp3': audioBytes }))).toThrow(/song.json fehlt/);
    expect(() => importPackage(zipSync({ 'song.json': strToU8('{kaputt'), 'audio.mp3': audioBytes }))).toThrow(/kein gültiges JSON/);
    expect(() => importPackage(zipSync({ 'song.json': strToU8(JSON.stringify(song)) }))).toThrow(/Audiodatei fehlt/);
    const bad = { ...song, meta: { ...song.meta, bpm: 9999 } };
    expect(() => importPackage(zipSync({ 'song.json': strToU8(JSON.stringify(bad)), 'audio.mp3': audioBytes }))).toThrow(/bpm/);
    const badId = { ...song, meta: { ...song.meta, id: '../../etc' } };
    expect(() => importPackage(zipSync({ 'song.json': strToU8(JSON.stringify(badId)), 'audio.mp3': audioBytes }))).toThrow(/id/);
    const dup = { ...song, charts: [song.charts[0], song.charts[0]] };
    expect(() => importPackage(zipSync({ 'song.json': strToU8(JSON.stringify(dup)), 'audio.mp3': audioBytes }))).toThrow(/doppelt/);
  });

  it('vergibt bei Kollision eine neue ID', () => {
    const song = buildSong();
    const copy = withNewId(song, 'prisma-test-zz99');
    expect(copy.meta.id).toBe('prisma-test-zz99');
    expect(copy.meta.audio).toBe('audio:prisma-test-zz99');
    expect(() => withNewId(song, 'Bad ID')).toThrow();
  });

  it('ordnet Dateiendungen zu', () => {
    expect(extForAudio('audio/mpeg')).toBe('mp3');
    expect(extForAudio('audio/x-m4a')).toBe('m4a');
    expect(extForAudio('', 'song.flac')).toBe('flac');
    expect(extForAudio('application/octet-stream')).toBe('bin');
  });
});

// ------------------------------------------------------------------ Entwurf / Bearbeitung

describe('Entwurf und Bearbeitung', () => {
  it('Speichervorbereitung prüft Pflichtfelder und lässt leere Schwierigkeiten aus', () => {
    const draft = ensureAllCharts(createDraft({ title: 'Leer', durationSec: 30, bpm: 128, offsetSec: 0.1, suffix: 'aa', seed: 1 }));
    const chk = prepareForSave(draft, 30);
    expect(chk.errors.join()).toMatch(/Mindestens eine/);
    draft.charts[1].notes = [{ b: 4, lane: 1, type: 'tap' }];
    draft.meta.title = '   ';
    expect(prepareForSave(draft, 30).errors.join()).toMatch(/Titel/);
    draft.meta.title = 'Leer';
    const ok = prepareForSave(draft, 30);
    expect(ok.errors).toEqual([]);
    expect(ok.dropped).toEqual(['easy', 'hard', 'extreme']);
    expect(ok.song.charts.map(c => c.id)).toEqual(['normal']);
  });

  it('Noten setzen, Konflikte, Holds kürzen, verschieben', () => {
    const o = { lanes: 3, minLen: 0.25 };
    let r = addNote([], { b: 4, lane: 1, type: 'tap' }, o);
    expect(r.notes).toHaveLength(1);
    expect(addNote(r.notes, { b: 4, lane: 1, type: 'tap' }, o).error).toBeTruthy(); // doppelt
    expect(addNote(r.notes, { b: 4, lane: 3, type: 'tap' }, o).error).toBeTruthy(); // Spur ungültig
    // Hold vor der nächsten Note gekürzt
    r = addNote(r.notes, { b: 2, lane: 1, type: 'hold', len: 8 }, o);
    const hold = r.note!;
    expect(hold.len).toBe(1.75);
    // Note im Hold-Körper abgelehnt
    expect(addNote(r.notes, { b: 3, lane: 1, type: 'tap' }, o).error).toBeTruthy();
    // Swipe bekommt Richtung
    const s = addNote(r.notes, { b: 6, lane: 0, type: 'swipe' }, o);
    expect(s.note!.dir).toBe('up');
    // Verschieben in Konflikt -> Fehler, frei -> ok
    const tap = s.notes.find(n => n.b === 4)!;
    expect(updateNote(s.notes, tap, { b: 2.5 }, o).error).toBeTruthy();
    const mv = updateNote(s.notes, tap, { b: 5, lane: 2 }, o);
    expect(mv.error).toBeUndefined();
    expect(mv.notes.find(n => n.b === 5)?.lane).toBe(2);
    // Typwechsel Tap -> Hold -> Tap entfernt len/dir
    const h = updateNote(mv.notes, mv.note!, { type: 'hold', len: 1 }, o).note!;
    expect(h.len).toBe(1);
    const back = updateNote(mv.notes, mv.note!, { type: 'tap', dir: undefined }, o).note!;
    expect(back).toEqual({ b: 5, lane: 2, type: 'tap' });
    // Treffertest über die Hold-Länge
    expect(noteAt(r.notes, 1, 3.2, 0.1)).toBe(hold);
    expect(noteAt(r.notes, 0, 3.2, 0.1)).toBeNull();
  });

  it('Raster und Taktanzeige', () => {
    expect(snapBeat(1.13, 4)).toBe(1.25);
    expect(snapBeat(1.3, 3)).toBe(1.3333);
    expect(beatLabel(0, 4)).toBe('Takt 1 · 1');
    expect(beatLabel(5.5, 4)).toBe('Takt 2 · 2 ½');
  });

  it('Undo/Redo-Stapel (inkl. Limit und Redo-Verwurf)', () => {
    const u = new UndoStack(3);
    const e = (label: string) => ({ label, changes: [{ diff: 'easy' as const, before: [], after: [] }] });
    u.push(e('a'));
    u.push(e('b'));
    expect(u.undo()?.label).toBe('b');
    expect(u.canRedo).toBe(true);
    expect(u.redo()?.label).toBe('b');
    u.undo();
    u.push(e('c')); // verwirft Redo
    expect(u.canRedo).toBe(false);
    u.push(e('d'));
    u.push(e('e'));
    expect([u.undo()?.label, u.undo()?.label, u.undo()?.label, u.undo()]).toEqual(['e', 'd', 'c', null]);
    u.push({ label: 'leer', changes: [] });
    expect(u.canUndo).toBe(false);
  });
});

// ------------------------------------------------------------------ Metadaten / Wellenform

describe('ID3 und Wellenform', () => {
  it('liest ID3v2.3-Titel/Artist/Genre', () => {
    const frame = (id: string, text: string): number[] => {
      const body = [3, ...new TextEncoder().encode(text)];
      const n = body.length;
      return [...id].map(c => c.charCodeAt(0)).concat([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, 0, 0], body);
    };
    const frames = [...frame('TIT2', 'Nachtflug'), ...frame('TPE1', 'Lumen'), ...frame('TCON', '(52)Electronic')];
    const size = frames.length + 10;
    const hdr = [0x49, 0x44, 0x33, 3, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127];
    const tags = readId3(new Uint8Array([...hdr, ...frames, ...new Array(10).fill(0), 0xff, 0xfb]));
    expect(tags).toEqual({ title: 'Nachtflug', artist: 'Lumen', genre: 'Electronic' });
    expect(readId3(new Uint8Array([1, 2, 3]))).toEqual({});
    // beschädigte Größe -> kein Absturz
    expect(readId3(new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 127, 127, 127, 127, 0x54]))).toEqual({});
  });

  it('berechnet normierte Spitzen', () => {
    const sr = 1000;
    const ch = new Float32Array(2000);
    ch[1500] = -0.5;
    ch[200] = 0.125;
    const p = computePeaks([ch], sr, 10);
    expect(p.data.length).toBe(20);
    expect(p.max).toBeCloseTo(0.5, 6);
    expect(peakIn(p, 1.5, 1.6)).toBeCloseTo(1, 6);
    expect(peakIn(p, 0.2, 0.3)).toBeCloseTo(0.5, 6);
    expect(peakIn(p, 5, 6)).toBe(0);
  });
});

// ------------------------------------------------------------------ Abschnitt neu erzeugen / Ebenen

describe('Abschnitt neu erzeugen und Ebenen', () => {
  it('regenerateRange ändert nur Noten im Bereich und bleibt gültig', () => {
    const a = syntheticAnalysis();
    const song = buildSong();
    const timing = song.timing;
    const sections = song.sections ?? [];
    for (const chart of song.charts) {
      const from = 32;
      const to = 64;
      const out = regenerateRange(a, timing, sections, chart, from, to, 999);
      const key = (n: ChartNote): string => `${n.b}|${n.lane}|${n.type}|${n.len ?? ''}|${n.dir ?? ''}`;
      const outside = (n: ChartNote): boolean => n.b < from - 1 || n.b >= to + 1;
      // außerhalb (mit Sicherheitsabstand für Spielbarkeits-Bereinigung an den Grenzen) unverändert
      expect(out.notes.filter(outside).map(key)).toEqual(chart.notes.filter(outside).map(key));
      expect(out.notes.some(n => n.b >= from && n.b < to)).toBe(true);
      expect(out.id).toBe(chart.id);
      expect(out.level).toBe(chart.level);
      expect(validateSongFile({ ...song, charts: [out] })).toEqual([]);
    }
    // leerer Bereich: nichts ändert sich
    const c = song.charts[1];
    expect(regenerateRange(a, timing, sections, c, 5000, 6000, 1).notes.map(n => n.b)).toEqual(c.notes.map(n => n.b));
  });

  it('Farben für Abschnitte und Ereignisse', () => {
    expect(sectionColor('Drop 2')).toBe(sectionColor('Drop'));
    expect(sectionColor('Break')).not.toBe(sectionColor('Drop'));
    expect(sectionColor('Teil 3', '#123456')).toBe('#123456');
    expect(Object.keys(EVENT_COLORS).sort()).toEqual(['bass', 'hat', 'kick', 'melody', 'snare']);
    const lut = spectroLut();
    expect(lut.length).toBe(768);
    expect(lut[255 * 3]).toBeGreaterThan(lut[0]); // hell bei hoher Energie
  });
});

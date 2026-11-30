// Editor-Sitzung als Modul-Singleton: Der Editor-Bildschirm wird beim Testspiel abgebaut (Play-Screen liegt
// darüber). Entwurf, dekodierter Puffer, Original-Blob, Ansicht, Scrollposition und Undo-Stapel liegen deshalb
// hier und überleben das Unmounten. Es wird nie mehr als ein dekodierter Song-Puffer gehalten.
import { useEffect, useState } from 'preact/hooks';
import { audio } from '../audio/engine';
import { TempoMap } from '../core/tempo';
import { type ChartDifficulty, type ChartNote, type DifficultyId, type SongFile, type SongMeta, type SwipeDir } from '../core/types';
import { idb } from '../data/idb';
import { invalidateSong, releaseSongAudio } from '../data/catalog';
import { checkGlobalAchievements, nav, preview, refreshCatalog, setPalette, store, toast, type PlayParams } from '../ui/store';
import { AnalysisCancelled, analyzeChannels, type TempoSuggestion } from './analyze';
import { autoCharts, deriveSections, normalizeOffset, regenerateChart, suggestPreviewStart, tapTempo, totalBeatsOf, type AnalysisData } from './autochart';
import { createDraft, draftEntry, ensureAllCharts, prepareForSave, TEXT_LIMITS } from './draft';
import { AUDIO_EXTS, MAX_AUDIO_BYTES, MAX_PACKAGE_BYTES, exportChartJson, exportPackage, extForAudio, extOf, importPackage, mimeForExt, sanitizeSong, withNewId, type ImportedPackage } from './package';
import { EditorPlayback } from './playback';
import { makeSongId, randomSuffix, titleFromFileName } from './slug';
import { readId3 } from './tags';
import { computePeaks, type Peaks } from './waveform';
import { UndoStack, type NoteChange, type SnapDiv } from './ops';

export type EditorView = 'overview' | 'draft';
export type DraftTab = 'song' | 'chart';
export type Tool = 'tap' | 'hold' | 'swipe' | 'erase';
export type PlayingMode = 'none' | 'chart' | 'check';

export interface BusyInfo {
  title: string;
  detail: string;
  progress: number;
  cancellable: boolean;
}

export const PPB_MIN = 18;
export const PPB_MAX = 360;

const errMsg = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e);
  if (/quota/i.test(m) || (e as { name?: string })?.name === 'QuotaExceededError') return 'Der Gerätespeicher ist voll.';
  return m || 'Unbekannter Fehler';
};

class EditorSession {
  private listeners = new Set<() => void>();
  rev = 0;

  view: EditorView = 'overview';
  tab: DraftTab = 'song';
  busy: BusyInfo | null = null;
  private cancelFlag = false;
  saving = false;
  saveErrors: string[] = [];
  /** Paket wartet auf Entscheidung (ID existiert bereits). */
  pendingImport: ImportedPackage | null = null;

  // ---- Entwurf
  draft: SongFile | null = null;
  isNew = true;
  dirty = false;
  suffix = '';
  seed = 1;
  fileName = '';
  blob: Blob | null = null;
  buffer: AudioBuffer | null = null;
  peaks: Peaks | null = null;
  analysis: AnalysisData | null = null;
  suggestion: TempoSuggestion | null = null;
  warnings: string[] = [];
  /** Tempo/Versatz geändert, nachdem Noten existieren. */
  timingChanged = false;

  // ---- Ansicht / Werkzeuge
  diff: DifficultyId = 'normal';
  tool: Tool = 'tap';
  snap: SnapDiv = 4;
  swipeDir: SwipeDir = 'up';
  ppb = 84;
  scrollBeat = 0;
  selected: ChartNote | null = null;
  metronome = false;
  hitsounds = true;
  /** Prüfposition (s) für das Metronom im Song-Tab. */
  checkPos = 0;
  readonly undo = new UndoStack(200);

  // ---- Wiedergabe
  playback: EditorPlayback | null = null;
  playing: PlayingMode = 'none';
  private taps: number[] = [];
  private lastTapPerf = 0;
  tapCount = 0;

  private tempoCache: { timing: SongFile['timing'] | null; map: TempoMap | null } = { timing: null, map: null };

  // ------------------------------------------------------------------ Beobachtung
  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  emit(): void {
    this.rev++;
    for (const l of this.listeners) l();
  }

  // ------------------------------------------------------------------ Abgeleitete Werte
  get tempo(): TempoMap {
    const t = this.draft?.timing ?? null;
    if (!t) return new TempoMap({ offsetSec: 0, tempo: [{ beat: 0, bpm: 120 }], beatsPerBar: 4 });
    if (this.tempoCache.timing !== t || !this.tempoCache.map) this.tempoCache = { timing: t, map: new TempoMap(t) };
    return this.tempoCache.map!;
  }

  get bpm(): number {
    return this.draft?.timing.tempo[0]?.bpm ?? 120;
  }

  get beatsPerBar(): number {
    return this.draft?.timing.beatsPerBar ?? 4;
  }

  /** Songlänge in Songzeit (s). */
  get durationSec(): number {
    if (this.buffer) return Math.max(1, this.buffer.duration - audio.decoderDelay);
    return this.draft?.meta.durationSec ?? 60;
  }

  chart(d: DifficultyId = this.diff): ChartDifficulty {
    const c = this.draft?.charts.find(x => x.id === d);
    if (!c) throw new Error('Kein Chart');
    return c;
  }

  get hasNotes(): boolean {
    return !!this.draft?.charts.some(c => c.notes.length > 0);
  }

  // ------------------------------------------------------------------ Busy-Overlay
  private setBusy(title: string, detail: string, progress = 0, cancellable = false): void {
    this.busy = { title, detail, progress, cancellable };
    this.emit();
  }

  private setProgress(detail: string, progress: number): void {
    if (!this.busy) return;
    this.busy = { ...this.busy, detail, progress };
    this.emit();
  }

  cancelBusy(): void {
    this.cancelFlag = true;
  }

  // ------------------------------------------------------------------ Lebenszyklus
  /** Entwurf schließen, Puffer/Wiedergabe freigeben, zurück zur Übersicht. */
  closeDraft(): void {
    this.stopPlayback();
    this.playback?.dispose();
    this.playback = null;
    this.draft = null;
    this.buffer = null;
    this.blob = null;
    this.peaks = null;
    this.analysis = null;
    this.suggestion = null;
    this.warnings = [];
    this.saveErrors = [];
    this.selected = null;
    this.undo.clear();
    this.dirty = false;
    this.timingChanged = false;
    this.view = 'overview';
    this.tab = 'song';
    this.taps = [];
    this.tapCount = 0;
    this.tempoCache = { timing: null, map: null };
    setPalette(store.state.palette);
    this.emit();
  }

  /** Editor ganz verlassen. */
  close(): void {
    this.cancelFlag = true;
    this.pendingImport = null;
    this.closeDraft();
  }

  /** Beim Unmount des Bildschirms (z. B. Testspiel): nur Wiedergabe anhalten, alles andere behalten. */
  suspend(): void {
    this.stopPlayback();
  }

  private resetView(): void {
    this.diff = 'normal';
    this.tool = 'tap';
    this.selected = null;
    this.scrollBeat = 0;
    this.undo.clear();
    this.saveErrors = [];
    this.timingChanged = false;
    this.taps = [];
    this.tapCount = 0;
  }

  // ------------------------------------------------------------------ Import einer Audiodatei
  async importAudio(file: File): Promise<void> {
    if (this.busy) return;
    if (!file.size) return toast('Leere Datei', 'Die gewählte Datei enthält keine Daten.', 'info');
    if (file.size > MAX_AUDIO_BYTES) return toast('Datei zu groß', `Maximal ${MAX_AUDIO_BYTES / 1024 / 1024} MB.`, 'info', 4500);
    const ext = extOf(file.name);
    const typeOk = /^(audio|video)\//.test(file.type) || (AUDIO_EXTS as readonly string[]).includes(ext);
    if (!typeOk) return toast('Kein Audioformat', 'Unterstützt: MP3, M4A, AAC, WAV, OGG, FLAC.', 'info', 4500);
    if (this.draft) this.closeDraft();
    this.cancelFlag = false;
    releaseSongAudio();
    preview.stop(0.3);
    this.setBusy('Audio importieren', 'Datei lesen …', 0.02, true);
    let buffer: AudioBuffer | null = null;
    try {
      const bytes = await file.arrayBuffer();
      if (this.cancelFlag) throw new AnalysisCancelled();
      const mime = file.type && /^audio\//.test(file.type) ? file.type : mimeForExt(ext);
      // Eigene Kopie für die Speicherung (Dateien aus der Dateien-App können später unlesbar werden).
      const blob = new Blob([bytes], { type: mime });
      const tags = readId3(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 4 * 1024 * 1024 + 10)));
      this.setProgress('Dekodieren …', 0.06);
      try {
        // decodeAudioData löst den ArrayBuffer ab – der Blob hält die Originaldaten.
        buffer = await audio.decode(bytes);
      } catch {
        throw new Error('Das Format wird auf diesem Gerät nicht unterstützt oder die Datei ist beschädigt.');
      }
      if (this.cancelFlag) throw new AnalysisCancelled();
      if (buffer.duration > 20 * 60) throw new Error('Die Datei ist zu lang (max. 20 Minuten).');
      if (buffer.duration < 5) throw new Error('Die Datei ist zu kurz (mind. 5 Sekunden).');
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer!.getChannelData(i));
      this.peaks = computePeaks(channels, buffer.sampleRate);
      this.setProgress('Rhythmus analysieren …', 0.1);
      const res = await analyzeChannels(channels, buffer.sampleRate, {
        shiftSec: audio.decoderDelay,
        isCancelled: () => this.cancelFlag,
        onProgress: p => this.setProgress(p < 0.9 ? 'Rhythmus analysieren …' : 'Tempo bestimmen …', 0.1 + p * 0.88),
      });
      const suffix = randomSuffix();
      const seed = Math.floor(Math.random() * 1e9);
      const durationSec = Math.max(1, buffer.duration - audio.decoderDelay);
      const draft = createDraft({
        title: tags.title || titleFromFileName(file.name),
        artist: tags.artist,
        genre: tags.genre,
        durationSec,
        bpm: res.tempo.bpm,
        offsetSec: res.tempo.offsetSec,
        suffix,
        seed,
        fileName: file.name,
      });
      const sections = deriveSections(res.data, draft.timing, totalBeatsOf(draft.timing, durationSec));
      draft.sections = sections;
      draft.meta.previewStartSec = suggestPreviewStart(sections, draft.timing, durationSec);
      this.resetView();
      this.draft = draft;
      this.isNew = true;
      this.dirty = true;
      this.suffix = suffix;
      this.seed = seed;
      this.fileName = file.name;
      this.blob = blob;
      this.buffer = buffer;
      this.analysis = res.data;
      this.suggestion = res.tempo;
      this.warnings = res.warnings;
      this.checkPos = draft.meta.previewStartSec;
      this.scrollBeat = Math.max(0, Math.floor(this.tempo.beat(draft.meta.previewStartSec)));
      this.tab = 'song';
      this.view = 'draft';
      setPalette(draft.meta.palette);
    } catch (e) {
      buffer = null;
      this.buffer = null;
      this.peaks = null;
      if (e instanceof AnalysisCancelled) toast('Import abgebrochen', undefined, 'close');
      else toast('Import fehlgeschlagen', errMsg(e), 'info', 5500);
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  // ------------------------------------------------------------------ Gespeicherten Song öffnen
  async openSaved(id: string): Promise<void> {
    if (this.busy) return;
    if (this.draft) this.closeDraft();
    this.cancelFlag = false;
    preview.stop(0.3);
    this.setBusy('Song öffnen', 'Beatmap laden …', 0.1);
    try {
      const raw = await idb.get<SongFile>('songs', id);
      if (!raw) throw new Error('Song nicht gefunden.');
      const song = sanitizeSong(raw);
      const blob = await idb.get<Blob>('audio', (raw.meta && raw.meta.audio) || `audio:${id}`);
      if (!blob) throw new Error('Die Audiodatei dieses Songs fehlt.');
      this.setProgress('Audio dekodieren …', 0.4);
      releaseSongAudio(); // höchstens ein dekodierter Song im Speicher
      let buffer: AudioBuffer;
      try {
        buffer = await audio.decode(await blob.arrayBuffer());
      } catch {
        throw new Error('Die Audiodatei kann auf diesem Gerät nicht dekodiert werden.');
      }
      if (this.cancelFlag) throw new AnalysisCancelled();
      this.setProgress('Wellenform …', 0.9);
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
      this.peaks = computePeaks(channels, buffer.sampleRate);
      this.resetView();
      this.draft = ensureAllCharts(song);
      this.isNew = false;
      this.dirty = false;
      this.suffix = '';
      this.seed = song.meta.cover.seed;
      this.fileName = '';
      this.blob = blob;
      this.buffer = buffer;
      this.analysis = null;
      this.suggestion = null;
      this.warnings = [];
      this.checkPos = song.meta.previewStartSec;
      const first = song.charts.find(c => c.id === 'normal' && c.notes.length) ?? song.charts.find(c => c.notes.length);
      this.diff = first?.id ?? 'normal';
      const fn = this.chart().notes[0];
      this.scrollBeat = fn ? Math.max(0, Math.floor(fn.b) - 1) : 0;
      this.tab = 'chart';
      this.view = 'draft';
      setPalette(song.meta.palette);
    } catch (e) {
      this.buffer = null;
      this.peaks = null;
      if (!(e instanceof AnalysisCancelled)) toast('Öffnen fehlgeschlagen', errMsg(e), 'info', 5000);
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  // ------------------------------------------------------------------ Analyse bei Bedarf (gespeicherte Songs)
  async ensureAnalysis(): Promise<AnalysisData | null> {
    if (this.analysis) return this.analysis;
    if (!this.buffer || this.busy) return null;
    this.stopPlayback();
    this.cancelFlag = false;
    this.setBusy('Analyse', 'Rhythmus analysieren …', 0.02, true);
    const buf = this.buffer;
    try {
      const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
      const res = await analyzeChannels(channels, buf.sampleRate, {
        shiftSec: audio.decoderDelay,
        isCancelled: () => this.cancelFlag,
        onProgress: p => this.setProgress('Rhythmus analysieren …', p),
      });
      if (this.buffer !== buf) return null;
      this.analysis = res.data;
      this.suggestion = res.tempo;
      this.warnings = res.warnings;
      return res.data;
    } catch (e) {
      if (!(e instanceof AnalysisCancelled)) toast('Analyse fehlgeschlagen', errMsg(e), 'info', 5000);
      return null;
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  // ------------------------------------------------------------------ Tempo / Raster
  private markTiming(): void {
    if (this.hasNotes) this.timingChanged = true;
    this.dirty = true;
    if (this.playback && this.playing !== 'none') this.playback.update({ tempo: this.tempo, hits: this.playing === 'chart' && this.hitsounds ? this.hitTimes() : null });
    this.emit();
  }

  setBpm(bpm: number): void {
    if (!this.draft || !Number.isFinite(bpm)) return;
    const b = Math.round(Math.max(40, Math.min(300, bpm)) * 100) / 100;
    if (b === this.bpm) return;
    this.draft = { ...this.draft, meta: { ...this.draft.meta, bpm: b }, timing: { ...this.draft.timing, tempo: [{ beat: 0, bpm: b }] } };
    this.markTiming();
  }

  setOffset(sec: number): void {
    if (!this.draft || !Number.isFinite(sec)) return;
    const o = Math.round(Math.max(0, Math.min(59, sec)) * 10000) / 10000;
    if (o === this.draft.timing.offsetSec) return;
    this.draft = { ...this.draft, timing: { ...this.draft.timing, offsetSec: o } };
    this.markTiming();
  }

  nudgeOffset(ms: number): void {
    if (!this.draft) return;
    this.setOffset(this.draft.timing.offsetSec + ms / 1000);
  }

  /** Taktanfang um ganze Schläge verschieben (bleibt im ersten Takt ≥ 0 s). */
  shiftDownbeat(beats: number): void {
    if (!this.draft) return;
    const spb = 60 / this.bpm;
    this.setOffset(normalizeOffset(this.draft.timing.offsetSec + beats * spb, this.bpm, this.beatsPerBar));
  }

  /** Tippen im Takt. Läuft die Prüf-Wiedergabe, wird auch die Phase (Versatz) übernommen. */
  tap(perfMs: number): void {
    if (!this.draft) return;
    if (perfMs - this.lastTapPerf > 2200) this.taps = [];
    this.lastTapPerf = perfMs;
    const playingCheck = this.playing !== 'none' && this.playback;
    const t = playingCheck ? this.playback!.time(perfMs) : perfMs / 1000;
    this.taps.push(t);
    if (this.taps.length > 16) this.taps.shift();
    this.tapCount = this.taps.length;
    const r = tapTempo(this.taps);
    if (r) {
      this.setBpm(r.bpm);
      if (playingCheck) {
        const period = 60 / this.bpm;
        const old = this.draft.timing.offsetSec;
        const k = Math.round((old - r.phase) / period);
        this.setOffset(normalizeOffset(r.phase + k * period, this.bpm, this.beatsPerBar));
      }
    }
    this.emit();
  }

  // ------------------------------------------------------------------ Metadaten
  setMeta(patch: Partial<SongMeta>): void {
    if (!this.draft) return;
    const meta = { ...this.draft.meta, ...patch };
    if (patch.title !== undefined) meta.title = patch.title.slice(0, TEXT_LIMITS.title);
    if (patch.artist !== undefined) meta.artist = patch.artist.slice(0, TEXT_LIMITS.artist);
    if (patch.genre !== undefined) meta.genre = patch.genre.slice(0, TEXT_LIMITS.genre);
    if (this.isNew && patch.title !== undefined) {
      meta.id = makeSongId(meta.title, this.suffix || randomSuffix());
      meta.audio = `audio:${meta.id}`;
    }
    this.draft = { ...this.draft, meta };
    if (patch.palette) setPalette(meta.palette);
    this.dirty = true;
    this.saveErrors = [];
    this.emit();
  }

  setLevel(d: DifficultyId, level: number): void {
    if (!this.draft) return;
    const c = this.chart(d);
    c.level = Math.max(1, Math.min(15, Math.round(level)));
    this.dirty = true;
    this.emit();
  }

  // ------------------------------------------------------------------ Noten bearbeiten (mit Undo)
  apply(after: ChartNote[], label: string, select: ChartNote | null = null, d: DifficultyId = this.diff): void {
    if (!this.draft) return;
    const c = this.chart(d);
    this.undo.push({ label, changes: [{ diff: d, before: c.notes, after }] });
    c.notes = after;
    this.selected = select;
    this.afterNotesChanged();
  }

  private afterNotesChanged(): void {
    this.dirty = true;
    this.saveErrors = [];
    if (this.playback && this.playing === 'chart') this.playback.update({ hits: this.hitsounds ? this.hitTimes() : null });
    this.emit();
  }

  private applyChanges(changes: NoteChange[], useAfter: boolean): void {
    for (const ch of changes) {
      const c = this.draft?.charts.find(x => x.id === ch.diff);
      if (c) c.notes = useAfter ? ch.after : ch.before;
    }
    if (changes.length === 1 && changes[0].diff !== this.diff) this.diff = changes[0].diff;
    this.selected = null;
    this.afterNotesChanged();
  }

  doUndo(): void {
    const e = this.undo.undo();
    if (e) {
      this.applyChanges(e.changes, false);
      toast('Rückgängig', e.label, 'refresh', 1400);
    }
  }

  doRedo(): void {
    const e = this.undo.redo();
    if (e) {
      this.applyChanges(e.changes, true);
      toast('Wiederholt', e.label, 'refresh', 1400);
    }
  }

  select(n: ChartNote | null): void {
    if (this.selected === n) return;
    this.selected = n;
    this.emit();
  }

  setDiff(d: DifficultyId): void {
    if (this.diff === d) return;
    this.diff = d;
    this.selected = null;
    if (this.playback && this.playing === 'chart') this.playback.update({ hits: this.hitsounds ? this.hitTimes() : null });
    this.emit();
  }

  set<K extends 'tool' | 'snap' | 'swipeDir' | 'tab'>(k: K, v: EditorSession[K]): void {
    const self = this as EditorSession;
    if (self[k] === v) return;
    self[k] = v;
    if (k === 'tab') this.stopPlayback();
    this.emit();
  }

  // ------------------------------------------------------------------ Autochart
  private nextSeed(): number {
    this.seed = (Math.imul(this.seed ^ 0x9e3779b9, 2654435761) >>> 0) % 1_000_000_007 || 1;
    return this.seed;
  }

  async generateAll(): Promise<void> {
    if (!this.draft) return;
    const a = await this.ensureAnalysis();
    if (!a || !this.draft) return;
    const res = autoCharts(a, this.draft.timing, this.nextSeed());
    if (!res.candidates) {
      toast('Keine Ereignisse', 'Die Analyse hat keine verwertbaren Onsets gefunden – bitte von Hand charten.', 'info', 5000);
      return;
    }
    const changes: NoteChange[] = [];
    for (const g of res.charts) {
      const c = this.chart(g.id);
      changes.push({ diff: g.id, before: c.notes, after: g.notes });
      c.notes = g.notes;
      c.level = g.level;
      c.author = g.author;
    }
    this.undo.push({ label: 'Autochart (alle)', changes });
    this.draft = { ...this.draft, sections: res.sections };
    this.timingChanged = false;
    this.tab = 'chart';
    this.selected = null;
    const counts = res.charts.map(c => c.notes.length).join(' / ');
    toast('Charts erzeugt', `Noten: ${counts}`, 'wand');
    this.afterNotesChanged();
  }

  async regenerate(d: DifficultyId): Promise<void> {
    if (!this.draft) return;
    const a = await this.ensureAnalysis();
    if (!a || !this.draft) return;
    const sections = this.draft.sections?.length ? this.draft.sections : deriveSections(a, this.draft.timing, totalBeatsOf(this.draft.timing, a.durationSec));
    const g = regenerateChart(a, this.draft.timing, sections, d, this.nextSeed());
    const c = this.chart(d);
    this.undo.push({ label: `Neu generiert (${d})`, changes: [{ diff: d, before: c.notes, after: g.notes }] });
    c.notes = g.notes;
    c.level = g.level;
    c.author = g.author;
    this.selected = null;
    toast('Neu generiert', `${g.notes.length} Noten · Level ${g.level}`, 'wand', 2200);
    this.afterNotesChanged();
  }

  // ------------------------------------------------------------------ Wiedergabe
  private getPlayback(): EditorPlayback | null {
    if (!this.buffer) return null;
    if (!this.playback || this.playback.buffer !== this.buffer) {
      this.playback?.dispose();
      const pb = new EditorPlayback(this.buffer);
      pb.onEnded(() => {
        if (this.playback !== pb) return;
        if (this.playing === 'chart') this.scrollBeat = this.tempo.beat(this.durationSec);
        this.playing = 'none';
        this.emit();
      });
      this.playback = pb;
    }
    return this.playback;
  }

  /** Notenzeiten (Songzeit, sortiert, ohne Duplikate) der aktuellen Schwierigkeit. */
  hitTimes(): number[] {
    if (!this.draft) return [];
    const tm = this.tempo;
    const out: number[] = [];
    for (const n of this.chart().notes) {
      const t = tm.time(n.b);
      if (!out.length || Math.abs(out[out.length - 1] - t) > 0.004) out.push(t);
    }
    return out.sort((a, b) => a - b);
  }

  async playChart(): Promise<void> {
    if (!this.draft) return;
    await audio.unlock();
    preview.stop(0.2);
    const pb = this.getPlayback();
    if (!pb) return;
    let t = this.tempo.time(this.scrollBeat);
    if (t >= this.durationSec - 0.1) {
      t = 0;
      this.scrollBeat = this.tempo.beat(0);
    }
    pb.start(Math.max(0, t), { tempo: this.tempo, beatsPerBar: this.beatsPerBar, metronome: this.metronome, hits: this.hitsounds ? this.hitTimes() : null });
    this.playing = 'chart';
    this.emit();
  }

  async toggleCheck(): Promise<void> {
    if (this.playing !== 'none') {
      this.stopPlayback();
      return;
    }
    if (!this.draft) return;
    await audio.unlock();
    preview.stop(0.2);
    const pb = this.getPlayback();
    if (!pb) return;
    pb.start(Math.max(0, Math.min(this.checkPos, this.durationSec - 1)), { tempo: this.tempo, beatsPerBar: this.beatsPerBar, metronome: true, hits: null });
    this.playing = 'check';
    this.taps = [];
    this.tapCount = 0;
    this.emit();
  }

  stopPlayback(): void {
    if (this.playing === 'none' || !this.playback) {
      this.playing = 'none';
      return;
    }
    const t = this.playback.stop();
    if (this.playing === 'chart' && this.draft) this.scrollBeat = this.tempo.beat(t);
    this.playing = 'none';
    this.emit();
  }

  setMetronome(on: boolean): void {
    this.metronome = on;
    if (this.playback && this.playing === 'chart') this.playback.update({ metronome: on });
    this.emit();
  }

  setHitsounds(on: boolean): void {
    this.hitsounds = on;
    if (this.playback && this.playing === 'chart') this.playback.update({ hits: on ? this.hitTimes() : null });
    this.emit();
  }

  // ------------------------------------------------------------------ Testspiel
  testPlay(): void {
    if (!this.draft || !this.buffer) return;
    const c = this.chart();
    if (!c.notes.length) {
      toast('Keine Noten', 'Diese Schwierigkeit ist noch leer.', 'info');
      return;
    }
    const chk = prepareForSave(this.draft, this.durationSec);
    if (chk.errors.length) {
      this.saveErrors = chk.errors;
      this.emit();
      toast('Test nicht möglich', chk.errors[0], 'info', 4500);
      return;
    }
    this.stopPlayback();
    const params: PlayParams = { entry: draftEntry(chk.song), difficulty: this.diff, mode: 'custom', song: chk.song, buffer: this.buffer, returnTo: 'editor' };
    nav.push('play', params);
  }

  // ------------------------------------------------------------------ Speichern
  async save(): Promise<boolean> {
    if (this.saving || !this.draft || !this.blob) return false;
    let chk = prepareForSave(this.draft, this.durationSec);
    if (chk.errors.length) {
      this.saveErrors = chk.errors;
      this.emit();
      toast('Speichern nicht möglich', chk.errors[0], 'info', 4500);
      return false;
    }
    this.saving = true;
    this.emit();
    try {
      if (this.isNew) {
        // ID-Kollision mit einem anderen gespeicherten Song vermeiden
        for (let i = 0; i < 5 && (await idb.get<SongFile>('songs', chk.song.meta.id)); i++) {
          this.suffix = randomSuffix(5);
          this.setMeta({ title: this.draft.meta.title });
          chk = prepareForSave(this.draft, this.durationSec);
        }
      }
      const song = chk.song;
      const wasNew = this.isNew;
      try {
        await (navigator.storage as StorageManager | undefined)?.persist?.();
      } catch {
        /* optional */
      }
      if (wasNew) await idb.put('audio', song.meta.audio, this.blob);
      await idb.put('songs', song.meta.id, song);
      this.isNew = false;
      this.dirty = false;
      this.saveErrors = [];
      // Entwurf behält leere Schwierigkeiten zum Weiterbearbeiten
      this.draft = { ...this.draft, meta: { ...song.meta }, timing: song.timing, sections: song.sections };
      invalidateSong({ path: `custom:${song.meta.id}` });
      await refreshCatalog();
      if (wasNew) {
        store.updateSave(s => {
          s.profile.editorSongsCreated++;
        }, true);
        checkGlobalAchievements();
      }
      toast('Gespeichert', chk.dropped.length ? `Leere Schwierigkeiten ausgelassen: ${chk.dropped.length}` : `„${song.meta.title}“ ist in der Bibliothek.`, 'check');
      return true;
    } catch (e) {
      toast('Speichern fehlgeschlagen', errMsg(e), 'info', 5000);
      return false;
    } finally {
      this.saving = false;
      this.emit();
    }
  }

  // ------------------------------------------------------------------ Übersicht: Löschen, Export, Paket-Import
  async deleteSong(id: string): Promise<void> {
    try {
      const raw = await idb.get<SongFile>('songs', id);
      const audioKey = raw?.meta && typeof raw.meta.audio === 'string' ? raw.meta.audio : `audio:${id}`;
      await idb.delete('songs', id);
      await idb.delete('audio', audioKey);
      invalidateSong({ path: `custom:${id}` });
      releaseSongAudio();
      await refreshCatalog();
      toast('Gelöscht', raw?.meta?.title ? `„${raw.meta.title}“ wurde entfernt.` : undefined, 'trash');
    } catch (e) {
      toast('Löschen fehlgeschlagen', errMsg(e), 'info');
    }
    this.emit();
  }

  async exportSong(id: string, kind: 'package' | 'json'): Promise<void> {
    if (this.busy) return;
    this.setBusy('Export', 'Paket schnüren …', 0.3);
    try {
      const raw = await idb.get<SongFile>('songs', id);
      if (!raw) throw new Error('Song nicht gefunden.');
      const song = sanitizeSong(raw);
      if (kind === 'json') {
        downloadBlob(new Blob([exportChartJson(song)], { type: 'application/json' }), `${song.meta.id}.json`);
      } else {
        const blob = await idb.get<Blob>('audio', raw.meta.audio);
        if (!blob) throw new Error('Die Audiodatei fehlt.');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const zip = exportPackage(song, { bytes, ext: extForAudio(blob.type) });
        downloadBlob(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }), `${song.meta.id}.photone`);
      }
      toast('Export bereit', kind === 'json' ? 'Chart als JSON gespeichert.' : 'Songpaket (.photone) erstellt.', 'download');
    } catch (e) {
      toast('Export fehlgeschlagen', errMsg(e), 'info', 5000);
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  async importPackageFile(file: File): Promise<void> {
    if (this.busy) return;
    if (file.size > MAX_PACKAGE_BYTES) return toast('Paket zu groß', `Maximal ${MAX_PACKAGE_BYTES / 1024 / 1024} MB.`, 'info');
    this.cancelFlag = false;
    this.setBusy('Paket importieren', 'Paket prüfen …', 0.1);
    try {
      const pkg = importPackage(new Uint8Array(await file.arrayBuffer()));
      this.setProgress('Audio prüfen …', 0.5);
      releaseSongAudio();
      let dur = 0;
      try {
        // Kopie dekodieren (decodeAudioData löst den Puffer ab); Puffer danach sofort verwerfen.
        const probe = await audio.decode(pkg.audio.slice().buffer as ArrayBuffer);
        dur = probe.duration - audio.decoderDelay;
      } catch {
        throw new Error('Die Audiodatei im Paket kann auf diesem Gerät nicht abgespielt werden.');
      }
      if (dur > 0 && Math.abs(dur - pkg.song.meta.durationSec) > 1) pkg.song.meta.durationSec = Math.round(Math.min(1200, dur) * 100) / 100;
      const exists = await idb.get<SongFile>('songs', pkg.song.meta.id);
      if (exists) {
        this.pendingImport = pkg;
        return;
      }
      await this.storeImported(pkg, false);
    } catch (e) {
      toast('Import fehlgeschlagen', errMsg(e), 'info', 5500);
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  /** Geprüftes Paket speichern (optional unter neuer ID). */
  async storeImported(pkg: ImportedPackage, rename: boolean): Promise<void> {
    this.pendingImport = null;
    try {
      let song = pkg.song;
      if (rename) {
        let id = makeSongId(song.meta.title);
        for (let i = 0; i < 5 && (await idb.get('songs', id)); i++) id = makeSongId(song.meta.title, randomSuffix(6));
        song = withNewId(song, id);
        const t = `${song.meta.title} (Kopie)`;
        if (t.length <= TEXT_LIMITS.title) song = { ...song, meta: { ...song.meta, title: t } };
      }
      await idb.put('audio', song.meta.audio, new Blob([pkg.audio as Uint8Array<ArrayBuffer>], { type: pkg.mime }));
      await idb.put('songs', song.meta.id, song);
      invalidateSong({ path: `custom:${song.meta.id}` });
      releaseSongAudio();
      await refreshCatalog();
      toast('Paket importiert', `„${song.meta.title}“ ist in der Bibliothek.`, 'check');
    } catch (e) {
      toast('Import fehlgeschlagen', errMsg(e), 'info', 5000);
    }
    this.emit();
  }

  dismissImport(): void {
    this.pendingImport = null;
    this.emit();
  }
}

/** Datei über eine Blob-URL herunterladen (iOS: Teilen-Blatt / Dateien-App). */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const ed = new EditorSession();
export type { EditorSession };

/** Preact-Hook: rendert bei jeder Änderung der Sitzung neu. */
export function useEditor(): EditorSession {
  const [, force] = useState(0);
  useEffect(() => ed.subscribe(() => force(x => x + 1)), []);
  return ed;
}

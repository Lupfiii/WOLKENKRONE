// Ein-Tipp-Import: Datei wählen -> dekodieren -> Analyse-Engine 2.0 -> vier Beatmaps mit Qualitätsschleife
// -> lokal speichern (IndexedDB) -> sofort spielbar in der Bibliothek. Kein Editor-Schritt nötig.
import { audio } from '../audio/engine';
import { idb } from '../data/idb';
import { invalidateSong } from '../data/catalog';
import type { QualityReport } from '../core/chartquality';
import type { SongFile } from '../core/types';
import { analyzeChannels, AnalysisCancelled } from './analyze';
import { autoCharts, suggestPreviewStart } from './autochart';
import { createDraft, prepareForSave } from './draft';
import { randomSuffix, titleFromFileName } from './slug';
import { readId3 } from './tags';

export const MAX_IMPORT_BYTES = 80 * 1024 * 1024;
export const ACCEPT_AUDIO = 'audio/*,.mp3,.m4a,.aac,.wav,.aif,.aiff,.caf,.flac,.ogg,.opus';

export interface QuickImportResult {
  song: SongFile;
  reports: QualityReport[];
  analysisMs: number;
}

export interface QuickImportOptions {
  onStep: (label: string, progress: number) => void;
  isCancelled?: () => boolean;
}

export async function quickImport(file: File, o: QuickImportOptions): Promise<QuickImportResult> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Die Datei ist zu groß (max. 80 MB).');
  if (file.size < 1024) throw new Error('Die Datei ist leer oder beschädigt.');
  o.onStep('Datei lesen …', 0.02);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const tags = (() => {
    try {
      return readId3(bytes);
    } catch {
      return {} as ReturnType<typeof readId3>;
    }
  })();
  const blob = new Blob([bytes], { type: file.type || 'audio/mpeg' });
  o.onStep('Audio dekodieren …', 0.06);
  let buffer: AudioBuffer;
  try {
    // decodeAudioData löst den ArrayBuffer ab – daher eine Kopie übergeben.
    buffer = await audio.decode(bytes.slice().buffer);
  } catch {
    throw new Error('Dieses Format kann das Gerät nicht dekodieren (MP3, M4A/AAC und WAV werden auf dem iPhone unterstützt).');
  }
  if (buffer.duration < 20) throw new Error('Die Datei ist zu kurz (mindestens 20 Sekunden).');
  if (buffer.duration > 15 * 60) throw new Error('Die Datei ist zu lang (höchstens 15 Minuten).');
  const t0 = performance.now();
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const res = await analyzeChannels(channels, buffer.sampleRate, {
    shiftSec: audio.decoderDelay,
    isCancelled: o.isCancelled,
    onProgress: p => o.onStep(p < 0.45 ? 'Spektrum berechnen …' : p < 0.7 ? 'Schlagzeug, Bass und Gesang trennen …' : p < 0.9 ? 'Musikalische Ereignisse erkennen …' : 'Tempo und Takt bestimmen …', 0.1 + p * 0.7),
  });
  const analysisMs = performance.now() - t0;
  if (o.isCancelled?.()) throw new AnalysisCancelled();
  const durationSec = Math.max(1, buffer.duration - audio.decoderDelay);
  const seed = Math.floor(Math.random() * 1e9);
  const draft = createDraft({
    title: tags.title || titleFromFileName(file.name),
    artist: tags.artist,
    genre: tags.genre,
    durationSec,
    bpm: res.tempo.bpm,
    offsetSec: res.tempo.offsetSec,
    suffix: randomSuffix(5),
    seed,
    fileName: file.name,
  });
  if (res.data.engine && res.data.engine.tempo.length > 1) draft.timing.tempo = res.data.engine.tempo;
  o.onStep('Beatmaps erzeugen und prüfen …', 0.84);
  await new Promise(r => setTimeout(r, 0));
  const auto = autoCharts(res.data, draft.timing, seed, draft.meta.genre);
  if (auto.candidates < 16) throw new Error('Es wurden kaum musikalische Ereignisse erkannt – bitte im Editor von Hand charten.');
  draft.charts = auto.charts;
  draft.sections = auto.sections;
  draft.meta.previewStartSec = suggestPreviewStart(auto.sections, draft.timing, durationSec);
  draft.meta.blurb = `Automatisch importiert · ${res.tempo.bpm} BPM · Qualität ${auto.reports.map(r => r.score).join('/')}`;
  let chk = prepareForSave(draft, durationSec);
  if (chk.errors.length) throw new Error(chk.errors[0]);
  for (let i = 0; i < 5 && (await idb.get<SongFile>('songs', chk.song.meta.id)); i++) {
    draft.meta.id = `${chk.song.meta.id.slice(0, 56)}-${randomSuffix(4)}`;
    draft.meta.audio = `audio:${draft.meta.id}`;
    chk = prepareForSave(draft, durationSec);
  }
  o.onStep('Lokal speichern …', 0.95);
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* optional */
  }
  await idb.put('audio', chk.song.meta.audio, blob);
  await idb.put('songs', chk.song.meta.id, chk.song);
  invalidateSong({ path: `custom:${chk.song.meta.id}` });
  o.onStep('Fertig', 1);
  return { song: chk.song, reports: auto.reports, analysisMs };
}

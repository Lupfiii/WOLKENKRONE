// Editor-Übersicht: Import (Audio / Paket) und Liste der eigenen Songs mit Bearbeiten, Testen, Export, Löschen.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { DIFFICULTIES, type DifficultyId } from '../../core/types';
import type { CatalogEntry } from '../../data/catalog';
import { CoverCanvas, DIFF_COLORS, fmtTime } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { confirmModal, nav, refreshCatalog, ui, useStore } from '../../ui/store';
import { ed } from '../state';
import { Sheet } from './common';

const AUDIO_ACCEPT = 'audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac';

function pickDifficulty(e: CatalogEntry): DifficultyId | null {
  if (e.levels.normal) return 'normal';
  return DIFFICULTIES.find(d => e.levels[d]) ?? null;
}

export function Overview(): JSX.Element {
  const st = useStore();
  const songs = [...st.custom].sort((a, b) => a.title.localeCompare(b.title, 'de'));
  const audioRef = useRef<HTMLInputElement>(null);
  const pkgRef = useRef<HTMLInputElement>(null);
  const [exportFor, setExportFor] = useState<CatalogEntry | null>(null);

  useEffect(() => {
    void refreshCatalog();
  }, []);

  const onAudio = (e: Event): void => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) void ed.importAudio(f);
  };
  const onPkg = (e: Event): void => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) void ed.importPackageFile(f);
  };
  const test = (s: CatalogEntry): void => {
    const d = pickDifficulty(s);
    if (!d) return;
    ui('uiSelect');
    nav.push('play', { entry: s, difficulty: d, mode: 'custom', returnTo: 'editor' });
  };
  const del = (s: CatalogEntry): void => {
    ui('uiMove');
    confirmModal({
      title: 'Song löschen?',
      text: `„${s.title}“ und die zugehörige Audiodatei werden von diesem Gerät entfernt. Das lässt sich nicht rückgängig machen.`,
      confirm: 'Endgültig löschen',
      danger: true,
      onConfirm: () => void ed.deleteSong(s.id),
    });
  };

  return (
    <>
      <div class={`ed-hero glass${songs.length ? ' compact' : ''}`}>
        <div class="ed-hero-glow" aria-hidden="true" />
        {songs.length === 0 && (
          <>
            <div class="ed-hero-icon" aria-hidden="true">
              <Icon name="wave" size={26} />
            </div>
            <h2>Deine Musik als Beatmap</h2>
            <p class="muted">PHOTONE erkennt Tempo und Takt, erzeugt vier Schwierigkeitsgrade – und du feilst im Editor an jeder Note.</p>
          </>
        )}
        <div class={songs.length ? 'ed-hero-row' : 'col'}>
          <button class={`btn primary block${songs.length ? '' : ' big'}`} onClick={() => { ui('uiSelect'); audioRef.current?.click(); }}>
            <Icon name="upload" size={20} /> Audio importieren
          </button>
          <button class="btn block" onClick={() => { ui('uiSelect'); pkgRef.current?.click(); }}>
            <Icon name="file" size={20} /> {songs.length ? 'Paket' : 'Paket importieren'}
          </button>
        </div>
        <small class="dim ed-hero-hint">MP3 · M4A · AAC · WAV · OGG · FLAC · max. 60 MB. Verwende nur Musik, an der du die Rechte hast – alles bleibt auf diesem Gerät.</small>
        <input ref={audioRef} class="ed-file" type="file" accept={AUDIO_ACCEPT} onChange={onAudio} tabIndex={-1} aria-hidden="true" />
        <input ref={pkgRef} class="ed-file" type="file" onChange={onPkg} tabIndex={-1} aria-hidden="true" />
      </div>

      <div class="section-title">Eigene Songs · {songs.length}</div>
      {songs.length === 0 ? (
        <div class="ed-empty glass card">
          <Icon name="music" size={30} />
          <b>Noch keine eigenen Songs</b>
          <span class="muted">Importiere eine Audiodatei oder ein .photone-Paket, um loszulegen.</span>
        </div>
      ) : (
        <div class="col ed-songs stagger">
          {songs.map(s => (
            <div key={s.path} class="ed-song">
              <div class="ed-song-top">
                <div class="ed-thumb">
                  <CoverCanvas spec={s.cover} palette={s.palette} size={64} fps={8} />
                </div>
                <div class="ed-song-meta">
                  <b>{s.title}</b>
                  <div class="sub">{s.artist}</div>
                  <div class="info mono">
                    {s.bpm} BPM · {fmtTime(s.durationSec)}
                  </div>
                  <div class="ed-levels" aria-label="Level">
                    {DIFFICULTIES.map(d => (
                      <span key={d} class={s.levels[d] ? '' : 'off'} style={{ '--dc': DIFF_COLORS[d][0] }} title={DIFFICULTY_LABEL[d]}>
                        {s.levels[d] ?? '–'}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div class="ed-song-actions">
                <button class="ed-act" onClick={() => { ui('uiSelect'); void ed.openSaved(s.id); }}>
                  <Icon name="edit" size={19} />
                  <span>Bearbeiten</span>
                </button>
                <button class="ed-act" onClick={() => test(s)} disabled={!pickDifficulty(s)}>
                  <Icon name="play" size={19} />
                  <span>Testen</span>
                </button>
                <button class="ed-act" onClick={() => { ui('uiMove'); setExportFor(s); }}>
                  <Icon name="download" size={19} />
                  <span>Export</span>
                </button>
                <button class="ed-act danger" onClick={() => del(s)}>
                  <Icon name="trash" size={19} />
                  <span>Löschen</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {exportFor && (
        <Sheet title="Exportieren" onClose={() => setExportFor(null)}>
          <p class="muted ed-sheet-text">„{exportFor.title}“ als Datei sichern oder weitergeben.</p>
          <button class="ed-option" onClick={() => { const id = exportFor.id; setExportFor(null); void ed.exportSong(id, 'package'); }}>
            <span class="ed-option-ic"><Icon name="layers" /></span>
            <span>
              <b>Songpaket (.photone)</b>
              <small>Beatmaps + Audiodatei – auf einem anderen Gerät importierbar.</small>
            </span>
          </button>
          <button class="ed-option" onClick={() => { const id = exportFor.id; setExportFor(null); void ed.exportSong(id, 'json'); }}>
            <span class="ed-option-ic"><Icon name="file" /></span>
            <span>
              <b>Nur Chart (JSON)</b>
              <small>Beatmaps und Metadaten ohne Audio.</small>
            </span>
          </button>
        </Sheet>
      )}

      {ed.pendingImport && (
        <Sheet title="Song existiert bereits" onClose={() => ed.dismissImport()}>
          <p class="muted ed-sheet-text">
            Ein Song mit der Kennung „{ed.pendingImport.song.meta.id}“ ist schon auf diesem Gerät gespeichert. Das Paket kann als Kopie unter neuer Kennung importiert werden.
          </p>
          <div class="col">
            <button class="btn primary block" onClick={() => { const p = ed.pendingImport; if (p) void ed.storeImported(p, true); }}>
              <Icon name="copy" size={20} /> Als Kopie importieren
            </button>
            <button class="btn block ghost" onClick={() => ed.dismissImport()}>
              Abbrechen
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

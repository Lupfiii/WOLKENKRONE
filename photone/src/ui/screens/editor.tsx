// Song- & Beatmap-Editor: Übersicht eigener Songs, Import + Analyse, Tempo/Metadaten, Zeitleisten-Editor,
// Testspiel, Speichern, Paket-Export/-Import. Arbeitszustand liegt im Modul-Singleton `ed` (src/editor/state.ts),
// damit ein Testspiel (Play-Screen darüber, Editor abgebaut) nichts verliert.
import '../editor.css';
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Segmented, TopBar } from '../components';
import { Icon } from '../icons';
import { confirmModal, nav, preview, setPalette, ui } from '../store';
import { ed, useEditor, type DraftTab } from '../../editor/state';
import { BusyOverlay } from '../../editor/ui/common';
import { Overview } from '../../editor/ui/overview';
import { SongPanel } from '../../editor/ui/songpanel';
import { ChartPanel } from '../../editor/ui/chartpanel';

interface EditorParams {
  /** Optional: gespeicherten eigenen Song direkt öffnen. */
  edit?: string;
}

function leaveDraft(): void {
  if (ed.dirty) {
    confirmModal({
      title: 'Ungespeicherte Änderungen',
      text: ed.isNew
        ? 'Dieser Song wurde noch nicht gespeichert. Import, Tempo und Noten gehen verloren.'
        : 'Deine Änderungen seit dem letzten Speichern gehen verloren.',
      confirm: 'Verwerfen',
      cancel: 'Weiter bearbeiten',
      danger: true,
      onConfirm: () => {
        ui('uiBack');
        ed.closeDraft();
      },
    });
    return;
  }
  ui('uiBack');
  ed.closeDraft();
}

function DraftView(): JSX.Element | null {
  const d = ed.draft;
  if (!d) return null;
  const save = (): void => {
    ui('uiSelect');
    void ed.save();
  };
  return (
    <div class={`ed-draft${ed.tab === 'chart' ? ' fill' : ''}`}>
      <TopBar
        title={d.meta.title || 'Ohne Titel'}
        onBack={leaveDraft}
        right={
          <button class={`btn primary ed-save${ed.dirty ? ' dirty' : ''}`} onClick={save} disabled={ed.saving} aria-label={ed.dirty ? 'Speichern (ungespeicherte Änderungen)' : 'Speichern'}>
            <Icon name={ed.dirty ? 'download' : 'check'} size={18} />
            <span>{ed.saving ? '…' : ed.dirty ? 'Speichern' : 'Gespeichert'}</span>
          </button>
        }
      />
      {ed.saveErrors.length > 0 && (
        <div class="ed-note warn ed-errors" role="alert">
          <Icon name="info" size={18} />
          <span>
            <b>Bitte prüfen:</b> {ed.saveErrors.slice(0, 3).join(' · ')}
            {ed.saveErrors.length > 3 ? ` (+${ed.saveErrors.length - 3})` : ''}
          </span>
        </div>
      )}
      <div class="ed-tabs">
        <Segmented<DraftTab>
          value={ed.tab}
          options={[
            { v: 'song', label: 'Song & Takt' },
            { v: 'chart', label: 'Chart-Editor' },
          ]}
          onChange={v => ed.set('tab', v)}
        />
      </div>
      {ed.tab === 'song' ? <SongPanel /> : <ChartPanel />}
    </div>
  );
}

export function EditorScreen({ params }: { params?: unknown }): JSX.Element {
  useEditor();
  const rootRef = useRef<HTMLDivElement>(null);
  const p = (params ?? {}) as EditorParams;

  useEffect(() => {
    preview.stop(0.4);
    if (ed.draft) setPalette(ed.draft.meta.palette);
    else if (typeof p.edit === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(p.edit)) void ed.openSaved(p.edit);
    const beforeUnload = (e: BeforeUnloadEvent): void => {
      if (ed.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      // Testspiel / Navigation: Wiedergabe stoppen, Arbeitszustand bleibt im Singleton.
      ed.suspend();
    };
  }, []);

  // Im Chart-Editor scrollt nur die Zeitleiste, nicht der Bildschirm.
  const lock = ed.view === 'draft' && ed.tab === 'chart';
  useEffect(() => {
    const screen = rootRef.current?.closest('.screen');
    if (!screen) return;
    screen.classList.toggle('ed-lock', lock);
    if (lock) screen.scrollTop = 0;
    return () => screen.classList.remove('ed-lock');
  }, [lock]);

  return (
    <>
      <div ref={rootRef} class="ed-anchor" aria-hidden="true" />
      {ed.view === 'draft' && ed.draft ? (
        <DraftView />
      ) : (
        <>
          <TopBar
            title="Song-Editor"
            onBack={() => {
              ed.close();
              nav.back();
            }}
          />
          <Overview />
        </>
      )}
      <BusyOverlay />
    </>
  );
}

// „Was ist neu?“-Fenster (einmal je neuer Version) und Darstellung von Patch Notes.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SECTION_INFO, SECTION_ORDER, formatDate, type VersionEntry } from '../core/version';
import { markVersionSeen } from '../pwa/updates';
import { Icon } from './icons';
import { nav, sfx, store, ui, useStore } from './store';

/** Kleine animierte Vorschau je Update-Thema (reines CSS, kein Video). */
function Preview({ kind }: { kind?: string }): JSX.Element | null {
  if (kind === 'engine') {
    return (
      <div class="wn-preview" aria-hidden="true">
        <div class="wn-spec">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 0.07) % 0.9}s` }} />)}</div>
        <div class="wn-lanes">
          {[0, 1, 2].map(l => <span key={l} class="wn-lane">{[0, 1].map(k => <b key={k} style={{ animationDelay: `${l * 0.37 + k * 0.9}s` }} />)}</span>)}
        </div>
        <div class="wn-line" />
      </div>
    );
  }
  if (kind === 'updates') {
    return (
      <div class="wn-preview wn-preview-updates" aria-hidden="true">
        <div class="wn-card c1"><Icon name="spark" size={18} /><i /><i /></div>
        <div class="wn-card c2"><Icon name="clock" size={18} /><i /><i /></div>
        <div class="wn-card c3"><Icon name="check" size={18} /><i /><i /></div>
      </div>
    );
  }
  return null;
}

export function PatchNotes({ e, open = true }: { e: VersionEntry; open?: boolean }): JSX.Element {
  return (
    <div class="wn-notes">
      {SECTION_ORDER.filter(k => e.sections[k]?.length).map(k => (
        <details key={k} class="wn-section" open={open}>
          <summary>
            <span class="wn-sicon"><Icon name={SECTION_INFO[k].icon} size={16} /></span>
            {SECTION_INFO[k].title}
            <small class="dim">{e.sections[k]!.length}</small>
          </summary>
          <ul>{e.sections[k]!.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </details>
      ))}
    </div>
  );
}

export function WhatsNew(): JSX.Element | null {
  const st = useStore();
  const entries = st.whatsNew;
  const [idx, setIdx] = useState(0);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (entries?.length) {
      setIdx(0);
      setClosing(false);
      sfx.play('levelUp', { volume: 0.55 });
    }
  }, [entries]);
  if (!entries?.length) return null;
  const e = entries[Math.min(idx, entries.length - 1)];
  const close = (play: boolean): void => {
    ui('uiSelect');
    markVersionSeen();
    setClosing(true);
    window.setTimeout(() => {
      store.set({ whatsNew: null });
      if (play) nav.push('library');
    }, 380);
  };
  return (
    <div class={`wn-overlay${closing ? ' out' : ''}`} role="dialog" aria-modal="true" aria-label={`Neu in Version ${e.version}`}>
      <div class="wn-bg" aria-hidden="true">
        <div class="wn-aurora" />
        {Array.from({ length: 18 }, (_, i) => <span key={i} class="wn-spark" style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i * 0.37) % 4}s`, animationDuration: `${4 + (i % 5)}s` }} />)}
      </div>
      <div class="wn-panel" key={e.version}>
        <div class="wn-kicker">NEU IN PHOTONE</div>
        <div class="wn-version">v{e.version}</div>
        <h2 class="wn-name">{e.name}</h2>
        <div class="wn-date dim">{formatDate(e.date)}</div>
        <Preview kind={e.preview} />
        <p class="wn-summary">{e.summary}</p>
        <div class="wn-highlights">
          {e.highlights.map((h, i) => (
            <div key={i} class="wn-hl" style={{ animationDelay: `${0.5 + i * 0.12}s` }}>
              <div class="wn-hicon"><Icon name={h.icon} size={20} /></div>
              <div>
                <b>{h.title}</b>
                <small>{h.text}</small>
              </div>
            </div>
          ))}
        </div>
        <PatchNotes e={e} open={false} />
        {entries.length > 1 && (
          <div class="row" style={{ justifyContent: 'center', gap: '8px', margin: '10px 0 0' }}>
            {entries.map((x, i) => (
              <button key={x.version} class={`chip${i === idx ? ' on' : ''}`} onClick={() => { ui('uiMove'); setIdx(i); }}>v{x.version}</button>
            ))}
          </div>
        )}
        <div class="wn-actions">
          <button class="btn primary big block" onClick={() => close(true)}>
            <Icon name="play" fill size={18} /> JETZT SPIELEN
          </button>
          <button class="btn ghost block" onClick={() => close(false)}>Schließen</button>
        </div>
      </div>
    </div>
  );
}

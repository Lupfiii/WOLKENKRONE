// Update-Historie: alle Versionen mit Patch Notes, manuelle Update-Suche.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { APP_VERSION, CHANGELOG, formatDate } from '../../core/version';
import { checkForUpdate, onUpdateReady, tryActivate } from '../../pwa/updates';
import { TopBar } from '../components';
import { Icon } from '../icons';
import { store, toast, ui } from '../store';
import { PatchNotes } from '../whatsnew';

export function UpdatesScreen(): JSX.Element {
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(false);
  useEffect(() => onUpdateReady(setReady), []);
  const check = async (): Promise<void> => {
    ui('uiSelect');
    setChecking(true);
    const r = await checkForUpdate();
    setChecking(false);
    if (r === 'ready') toast('Update bereit', 'Die neue Version wird jetzt installiert.', 'download');
    else if (r === 'none') toast('Aktuell', `Du spielst bereits die neueste Version ${APP_VERSION}.`, 'check');
    else toast('Update-Suche nicht möglich', 'Offline oder im Browser ohne Service Worker.', 'info');
  };
  return (
    <>
      <TopBar title="Update-Historie" />
      <div class="glass card row" style={{ gap: '12px', marginBottom: '6px' }}>
        <div style={{ flex: 1 }}>
          <small class="muted">Installierte Version</small>
          <div class="display" style={{ fontSize: '22px', fontWeight: 800 }}>v{APP_VERSION}</div>
          <small class="dim">{ready ? 'Neue Version geladen – wird nach dem Song aktiviert.' : 'Updates werden automatisch geladen.'}</small>
        </div>
        {ready ? (
          <button class="btn primary" onClick={() => tryActivate()}>Jetzt aktualisieren</button>
        ) : (
          <button class="btn" onClick={() => void check()} disabled={checking}>
            <Icon name="refresh" size={18} /> {checking ? 'Suche …' : 'Prüfen'}
          </button>
        )}
      </div>
      <button class="btn block ghost" style={{ marginBottom: '6px' }} onClick={() => { ui('uiSelect'); store.set({ whatsNew: CHANGELOG.slice(0, 1) }); }}>
        <Icon name="spark" size={18} /> „Was ist neu?“ erneut anzeigen
      </button>
      <div class="col stagger">
        {CHANGELOG.map(e => (
          <div key={e.version} class="glass card">
            <div class="row" style={{ alignItems: 'baseline' }}>
              <b class="display" style={{ fontSize: '17px' }}>v{e.version}</b>
              <span class="spacer" />
              <small class="dim">{formatDate(e.date)}</small>
            </div>
            <div style={{ fontWeight: 600, marginTop: '2px' }}>{e.name}</div>
            <p class="muted" style={{ fontSize: '14px', lineHeight: 1.45, margin: '6px 0 8px' }}>{e.summary}</p>
            <PatchNotes e={e} open={e.version === APP_VERSION} />
          </div>
        ))}
      </div>
      <div style={{ height: '16px' }} />
    </>
  );
}

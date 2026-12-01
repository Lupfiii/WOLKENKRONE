// Titelbildschirm: Tippen entsperrt Audio (iOS-Pflicht) und startet die Menümusik.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { APP_VERSION } from '../../core/version';
import { maybeShowWhatsNew, nav, sfx, store, useStore } from '../store';

export function TitleScreen(): JSX.Element {
  const st = useStore();
  const [busy, setBusy] = useState(false);
  const start = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    await audio.unlock();
    const s = st.save.settings;
    audio.setVolumes(s.musicVolume, s.sfxVolume);
    sfx.init();
    sfx.play('uiSelect');
    store.set({ audioReady: audio.isUnlocked });
    nav.reset('home');
    window.setTimeout(maybeShowWhatsNew, 450);
  };
  return (
    <div class="col" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', width: '100%', position: 'relative' }} onClick={() => void start()}>
      <div class="title-ring" />
      <div class="logo" aria-label="PHOTONE">
        {'PHOTONE'.split('').map((ch, i) => (
          <span key={i} style={{ animationDelay: `0s, ${0.08 * i}s` }}>
            {ch}
          </span>
        ))}
      </div>
      <div class="tagline">Spiel das Licht der Musik</div>
      <div class="tap-start">{busy ? 'LÄDT …' : 'TIPPEN ZUM STARTEN'}</div>
      {st.catalogError && <p class="muted" style={{ marginTop: '24px', maxWidth: '300px' }}>Songkatalog konnte nicht geladen werden: {st.catalogError}</p>}
      <p class="dim" style={{ position: 'absolute', bottom: 'calc(var(--safe-bottom) + 16px)', fontSize: '11px', letterSpacing: '0.1em' }}>
        Kopfhörer empfohlen · v{APP_VERSION}
      </p>
    </div>
  );
}

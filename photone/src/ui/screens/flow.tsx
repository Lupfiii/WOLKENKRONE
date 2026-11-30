// Flow-Modus: dynamische Schwierigkeit – die Notendichte passt sich phrasenweise an die Leistung an.
import type { JSX } from 'preact';
import { CoverCanvas, TopBar } from '../components';
import { Icon } from '../icons';
import { allSongs, nav, playerLevel, ui, useStore } from '../store';

export function FlowScreen(): JSX.Element {
  const st = useStore();
  const level = playerLevel();
  const songs = allSongs().filter(s => s.unlockLevel <= level);
  return (
    <>
      <TopBar title="Flow-Modus" />
      <div class="glass card" style={{ marginBottom: '12px' }}>
        <b class="display">Dynamische Schwierigkeit</b>
        <p class="muted" style={{ lineHeight: 1.45, fontSize: '14px' }}>
          Alle vier Takte bewertet PHOTONE deine Leistung: Fehlerfreie Phrasen steigern die Notendichte bis Extrem, mehrere Fehler nehmen
          Tempo heraus. Sterne gibt es hier nach Genauigkeit. Höchste erreichte Stufe bisher: <b>{['Leicht', 'Normal', 'Schwer', 'Extrem'][st.save.profile.stats.flowMaxTier] ?? 'Normal'}</b>.
        </p>
      </div>
      <div class="song-list stagger">
        {songs.map(s => (
          <button key={s.path} class="song-card" onClick={() => { ui('uiSelect'); nav.push('play', { entry: s, difficulty: 'normal', mode: 'flow' }); }}>
            <div class="thumb"><CoverCanvas spec={s.cover} palette={s.palette} size={74} fps={10} /></div>
            <div class="meta">
              <b>{s.title}</b>
              <div class="sub">{s.artist} · {s.genre}</div>
            </div>
            <Icon name="wave" />
          </button>
        ))}
      </div>
    </>
  );
}

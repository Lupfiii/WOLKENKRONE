// Hauptmenü: Profil, empfohlener Song, Modi.
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { levelFromXp } from '../../core/progression';
import { CoverCanvas, LevelRing } from '../components';
import { Icon } from '../icons';
import { nav, playPreview, playerLevel, setPalette, ui, useStore } from '../store';
import type { CatalogEntry } from '../../data/catalog';

export function HomeScreen(): JSX.Element {
  const st = useStore();
  const p = st.save.profile;
  const lv = levelFromXp(p.xp);
  const level = playerLevel();
  const featured: CatalogEntry | undefined = useMemo(() => {
    const unlocked = st.builtin.filter(s => s.unlockLevel <= level);
    const last = p.history.find(h => unlocked.some(u => u.id === h.songId));
    if (last) return unlocked.find(u => u.id === last.songId);
    // Neu hier: der zugänglichste Song (niedrigste Stufe auf Leicht)
    return [...unlocked].sort((a, b) => (a.levels.easy ?? 9) - (b.levels.easy ?? 9) || a.bpm - b.bpm)[0];
  }, [st.builtin.length, level, p.history.length]);
  useEffect(() => {
    if (featured) {
      setPalette(featured.palette);
      void playPreview(featured);
    }
  }, [featured?.id, st.audioReady]);
  const go = (name: Parameters<typeof nav.push>[0], params?: unknown): void => {
    ui('uiSelect');
    nav.push(name, params);
  };
  const newUnlocks = st.builtin.filter(s => s.unlockLevel <= level && s.unlockLevel > 0 && !p.seenUnlocks.includes(s.id)).length;
  return (
    <div class="col stagger" style={{ gap: '14px' }}>
      <div class="row" style={{ marginTop: '4px' }}>
        <button class="profile-chip glass" onClick={() => go('profile')} aria-label="Profil">
          <LevelRing level={lv.level} frac={lv.into / lv.need} />
          <div style={{ textAlign: 'left' }}>
            <b style={{ display: 'block', fontSize: '15px' }}>{p.name}</b>
            <small class="muted mono">{lv.into} / {lv.need} XP</small>
          </div>
        </button>
        <div class="spacer" />
        <button class="icon-btn" aria-label="Erfolge" onClick={() => go('achievements')}>
          <Icon name="trophy" />
        </button>
        <button class="icon-btn" aria-label="Einstellungen" onClick={() => go('settings')}>
          <Icon name="settings" />
        </button>
      </div>

      {featured ? (
        <button class="hero glass" style={{ textAlign: 'left', border: 'none' }} onClick={() => go('song', { id: featured.id })}>
          <CoverCanvas spec={featured.cover} palette={featured.palette} size={360} fps={40} energy />
          <span class="kicker">{p.history.length ? 'Weiterspielen' : 'Dein erster Song'}</span>
          <h2>{featured.title}</h2>
          <span class="muted">{featured.artist} · {featured.genre} · {featured.bpm} BPM</span>
          <div class="row" style={{ marginTop: '14px' }}>
            <span class="btn primary" style={{ height: '44px' }}>
              <Icon name="play" fill size={18} /> SPIELEN
            </span>
          </div>
        </button>
      ) : (
        <div class="hero glass" style={{ alignItems: 'center', justifyContent: 'center' }}>
          {st.catalogError ? <p class="muted">Keine Songs verfügbar: {st.catalogError}</p> : <div class="loading-ring" />}
        </div>
      )}

      <div class="tiles">
        <button class="tile" style={{ '--glow': 'rgba(95,243,255,0.35)' }} onClick={() => go('library')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#5ff3ff,#8b6bff)' }}><Icon name="disc" /></div>
          <div>
            <b>Songs</b>
            <small>{st.builtin.length + st.custom.length} Titel{newUnlocks ? ` · ${newUnlocks} neu` : ''}</small>
          </div>
        </button>
        <button class="tile" style={{ '--glow': 'rgba(255,95,210,0.35)' }} onClick={() => go('flow')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#ff5fd2,#ffcf5a)' }}><Icon name="wave" /></div>
          <div>
            <b>Flow</b>
            <small>Passt sich dir an</small>
          </div>
        </button>
        <button class="tile" style={{ '--glow': 'rgba(125,255,176,0.3)' }} onClick={() => go('training')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#7dffb0,#5ff3ff)' }}><Icon name="target" /></div>
          <div>
            <b>Training</b>
            <small>Tempo, Abschnitte, No-Fail</small>
          </div>
        </button>
        <button class="tile" style={{ '--glow': 'rgba(255,207,90,0.3)' }} onClick={() => go('tutorial')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#ffcf5a,#ff8a5c)' }}><Icon name="school" /></div>
          <div>
            <b>Tutorial</b>
            <small>{p.tutorialDone ? 'Wiederholen' : 'Hier starten!'}</small>
          </div>
        </button>
        <button class="tile wide" style={{ '--glow': 'rgba(139,107,255,0.4)' }} onClick={() => go('editor')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#8b6bff,#ff5fd2)' }}><Icon name="edit" /></div>
          <div>
            <b>Song-Editor</b>
            <small>Eigene Musik importieren, Beatmaps erstellen</small>
          </div>
        </button>
        <button class="tile" onClick={() => go('profile')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#a9b4ff,#5ff3ff)' }}><Icon name="chart" /></div>
          <div>
            <b>Statistik</b>
            <small>Profil & Verlauf</small>
          </div>
        </button>
        <button class="tile" onClick={() => go('calibration')}>
          <div class="ticon" style={{ background: 'linear-gradient(135deg,#ffffff,#a9b4ff)' }}><Icon name="tune" /></div>
          <div>
            <b>Kalibrierung</b>
            <small>{p.calibrated ? `${st.save.settings.audioOffsetMs} ms` : 'Empfohlen'}</small>
          </div>
        </button>
      </div>
      {!p.tutorialDone && (
        <div class="glass card row">
          <Icon name="info" />
          <span class="muted" style={{ fontSize: '14px' }}>Neu hier? Das Tutorial erklärt Tap, Hold und Swipe in zwei Minuten.</span>
        </div>
      )}
    </div>
  );
}

// Songdetail: animiertes Cover, Schwierigkeitswahl, Rekorde, Chart-Kennzahlen, Vorschau.
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { chartStats } from '../../core/chart';
import { difficultyUnlocked } from '../../core/progression';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { TempoMap } from '../../core/tempo';
import { DIFFICULTIES, type DifficultyId, type SongFile } from '../../core/types';
import { loadSong } from '../../data/catalog';
import { CoverCanvas, DIFF_COLORS, Stars, TopBar, fmtTime } from '../components';
import { Icon } from '../icons';
import { allSongs, checkGlobalAchievements, nav, playPreview, playerLevel, setPalette, store, toast, ui, useStore } from '../store';
import { formatScore } from '../../game/renderer';

export function SongScreen({ params }: { params?: unknown }): JSX.Element {
  const st = useStore();
  const id = (params as { id: string }).id;
  const entry = allSongs().find(s => s.id === id);
  const p = st.save.profile;
  const level = playerLevel();
  const lastDiff = (p.history.find(h => h.songId === id)?.difficulty ?? 'normal') as DifficultyId;
  const [diff, setDiff] = useState<DifficultyId>(lastDiff);
  const [song, setSong] = useState<SongFile | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!entry) return;
    setPalette(entry.palette);
    void playPreview(entry);
    loadSong(entry).then(setSong, e => setErr((e as Error).message));
  }, [entry?.path]);
  const stats = useMemo(() => {
    if (!song) return null;
    const ch = song.charts.find(c => c.id === diff);
    return ch ? chartStats(ch, new TempoMap(song.timing)) : null;
  }, [song, diff]);
  if (!entry) {
    return (
      <>
        <TopBar title="Song" />
        <p class="muted">Song nicht gefunden.</p>
      </>
    );
  }
  const fav = p.favorites.includes(entry.id);
  const rec = p.records[entry.id]?.[diff];
  const unlocked = difficultyUnlocked(p, entry.id, diff, level);
  const toggleFav = (): void => {
    ui('uiToggle');
    store.updateSave(s => {
      const f = s.profile.favorites;
      const i = f.indexOf(entry.id);
      if (i >= 0) f.splice(i, 1);
      else f.push(entry.id);
    });
    checkGlobalAchievements();
  };
  const play = (): void => {
    if (!unlocked) {
      ui('uiBack');
      toast('Noch gesperrt', diff === 'hard' ? 'Schließe Normal ab oder erreiche Level 4.' : 'Schließe Schwer ab oder erreiche Level 8.', 'lock');
      return;
    }
    ui('uiSelect');
    nav.push('play', { entry, difficulty: diff, mode: entry.custom ? 'custom' : 'normal' });
  };
  return (
    <>
      <TopBar
        title=""
        right={
          <button class={`icon-btn${fav ? ' on' : ''}`} aria-label={fav ? 'Favorit entfernen' : 'Als Favorit markieren'} onClick={toggleFav}>
            <Icon name="heart" fill={fav} />
          </button>
        }
      />
      <div class="detail-cover" style={{ '--glowc': `${entry.palette[1]}88` }}>
        <CoverCanvas spec={entry.cover} palette={entry.palette} size={330} fps={45} energy />
      </div>
      <div class="detail-title">
        <h2>{entry.title}</h2>
        <p>{entry.artist}</p>
        <p class="dim" style={{ fontSize: '13px' }}>
          {entry.genre} · {entry.bpm} BPM · {fmtTime(entry.durationSec)}
        </p>
        {entry.blurb && <p class="muted" style={{ fontSize: '14px', marginTop: '10px', lineHeight: 1.4 }}>{entry.blurb}</p>}
      </div>
      <div class="diff-tabs" role="radiogroup" aria-label="Schwierigkeit">
        {DIFFICULTIES.map(d => {
          const lv = entry.levels[d];
          const ok = difficultyUnlocked(p, entry.id, d, level);
          const cleared = (p.records[entry.id]?.[d]?.clears ?? 0) > 0;
          return (
            <button
              key={d}
              role="radio"
              aria-checked={d === diff}
              class={`diff-tab${d === diff ? ' on' : ''}${ok ? '' : ' locked'}`}
              style={{ '--dc': DIFF_COLORS[d][0], '--dcs': DIFF_COLORS[d][1] }}
              onClick={() => {
                ui('uiMove');
                setDiff(d);
              }}
            >
              <b>{ok ? lv ?? '–' : <Icon name="lock" size={18} />}</b>
              <small>{DIFFICULTY_LABEL[d]}{cleared ? ' ✓' : ''}</small>
            </button>
          );
        })}
      </div>
      {err && <p class="muted">Fehler: {err}</p>}
      <div class="glass card" style={{ marginBottom: '10px' }}>
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <small class="muted">Bestwert</small>
            <div class="display mono" style={{ fontSize: '24px', fontWeight: 700 }}>{rec ? formatScore(rec.score) : '—'}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <Stars n={rec?.stars ?? 0} />
            <div class="row" style={{ gap: '6px', justifyContent: 'flex-end', marginTop: '6px' }}>
              {rec?.app ? <span class="badge app">PRISM</span> : rec?.ap ? <span class="badge ap">AP</span> : rec?.fc ? <span class="badge fc">FC</span> : null}
              {rec && <span class="dim" style={{ fontSize: '12px' }}>{(rec.accuracy * 100).toFixed(1)} %</span>}
            </div>
          </div>
        </div>
      </div>
      {stats && (
        <div class="stat-grid">
          <div class="stat"><b class="mono">{stats.notes}</b><small>Noten</small></div>
          <div class="stat"><b class="mono">{stats.holds}/{stats.swipes}</b><small>Holds/Swipes</small></div>
          <div class="stat"><b class="mono">{stats.nps.toFixed(1)}</b><small>Noten/s</small></div>
        </div>
      )}
      {entry.custom && (
        <button class="btn block" style={{ marginTop: '10px' }} onClick={() => { ui('uiSelect'); nav.push('editor', { edit: entry.id }); }}>
          <Icon name="edit" size={18} /> Im Editor öffnen
        </button>
      )}
      <div class="sticky-actions">
        <button class="btn ghost" style={{ flex: '0 0 auto' }} onClick={() => { ui('uiSelect'); nav.push('training', { id: entry.id, difficulty: diff }); }} aria-label="Training">
          <Icon name="target" />
        </button>
        <button class="btn primary big" style={{ flex: 1 }} onClick={play} disabled={!song}>
          <Icon name={unlocked ? 'play' : 'lock'} fill={unlocked} size={20} /> {unlocked ? 'SPIELEN' : 'GESPERRT'}
        </button>
      </div>
    </>
  );
}

// Trainingsmodus: Song, Schwierigkeit, Tempo, Abschnitt, No-Fail, Demo (Autoplay).
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { TempoMap } from '../../core/tempo';
import { DIFFICULTIES, type DifficultyId, type SongFile } from '../../core/types';
import { loadSong } from '../../data/catalog';
import { difficultyUnlocked } from '../../core/progression';
import { Segmented, Toggle, TopBar, fmtTime } from '../components';
import { Icon } from '../icons';
import { allSongs, nav, playerLevel, setPalette, ui, useStore } from '../store';

export function TrainingScreen({ params }: { params?: unknown }): JSX.Element {
  const st = useStore();
  const level = playerLevel();
  const pre = (params ?? {}) as { id?: string; difficulty?: DifficultyId };
  const songs = allSongs().filter(s => s.unlockLevel <= level);
  const [id, setId] = useState(pre.id ?? songs[0]?.id ?? '');
  const [diff, setDiff] = useState<DifficultyId>(pre.difficulty ?? 'normal');
  const [rate, setRate] = useState(1);
  const [noFail, setNoFail] = useState(true);
  const [autoplay, setAutoplay] = useState(false);
  const [section, setSection] = useState(0);
  const [song, setSong] = useState<SongFile | null>(null);
  const entry = songs.find(s => s.id === id);
  useEffect(() => {
    if (!entry) return;
    setPalette(entry.palette);
    setSong(null);
    setSection(0);
    loadSong(entry).then(setSong, () => setSong(null));
  }, [entry?.path]);
  const tm = song ? new TempoMap(song.timing) : null;
  const sections = song?.sections ?? [];
  const startAt = tm && section > 0 ? tm.time(sections[section].beat) : 0;
  const start = (): void => {
    if (!entry) return;
    ui('uiSelect');
    nav.push('play', { entry, difficulty: diff, mode: 'training', rate, noFail, autoplay, startAt: startAt > 0 ? startAt : undefined });
  };
  return (
    <>
      <TopBar title="Training" />
      <div class="section-title">Song</div>
      <div class="chips" style={{ flexWrap: 'nowrap' }}>
        {songs.map(s => (
          <button key={s.path} class={`chip${s.id === id ? ' on' : ''}`} onClick={() => { ui('uiToggle'); setId(s.id); }}>
            {s.title}
          </button>
        ))}
      </div>
      <div class="section-title">Schwierigkeit</div>
      <Segmented
        value={diff}
        options={DIFFICULTIES.filter(d => entry && difficultyUnlocked(st.save.profile, entry.id, d, level)).map(d => ({ v: d, label: `${DIFFICULTY_LABEL[d]} ${entry?.levels[d] ?? ''}` }))}
        onChange={setDiff}
      />
      <div class="section-title">Tempo</div>
      <Segmented value={rate} options={[{ v: 0.5, label: '50 %' }, { v: 0.75, label: '75 %' }, { v: 0.9, label: '90 %' }, { v: 1, label: '100 %' }]} onChange={setRate} />
      <p class="dim" style={{ fontSize: '12px', margin: '6px 4px 0' }}>Langsameres Tempo senkt auch die Tonhöhe (Übungshilfe).</p>
      <div class="section-title">Startabschnitt</div>
      <div class="glass">
        {sections.length ? (
          sections.map((s, i) => (
            <button key={i} class="setting" style={{ width: '100%', background: i === section ? 'rgba(255,255,255,0.08)' : 'none', border: 'none', textAlign: 'left' }} onClick={() => { ui('uiToggle'); setSection(i); }}>
              <div class="label">
                <b>{s.name}</b>
                <small>{tm ? fmtTime(tm.time(s.beat)) : ''} · Energie {Math.round(s.energy * 100)} %</small>
              </div>
              {i === section && <Icon name="check" />}
            </button>
          ))
        ) : (
          <div class="setting"><div class="label"><b>Ganzer Song</b></div></div>
        )}
      </div>
      <div class="section-title">Optionen</div>
      <div class="glass">
        <div class="setting">
          <div class="label"><b>No-Fail</b><small>Kein Scheitern bei 0 Leben</small></div>
          <Toggle on={noFail} label="No-Fail" onChange={setNoFail} />
        </div>
        <div class="setting">
          <div class="label"><b>Demo ansehen</b><small>Das Spiel spielt perfekt vor (Autoplay)</small></div>
          <Toggle on={autoplay} label="Demo" onChange={setAutoplay} />
        </div>
      </div>
      <div class="sticky-actions">
        <button class="btn primary big block" onClick={start} disabled={!entry || !song}>
          <Icon name={autoplay ? 'eye' : 'play'} fill={!autoplay} size={20} /> {autoplay ? 'DEMO STARTEN' : 'TRAINING STARTEN'}
        </button>
      </div>
    </>
  );
}

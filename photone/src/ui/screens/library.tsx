// Songbibliothek: Suche, Filter (Favoriten, Genres, Eigene), Sortierung, Freischaltstatus.
import type { JSX } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { CoverCanvas, Stars, TopBar, fmtTime } from '../components';
import { Icon } from '../icons';
import { allSongs, checkGlobalAchievements, nav, playerLevel, refreshCatalog, store, toast, ui, useStore } from '../store';
import type { CatalogEntry } from '../../data/catalog';
import { DIFFICULTIES } from '../../core/types';

type Sort = 'unlock' | 'title' | 'bpm' | 'best';

export function LibraryScreen(): JSX.Element {
  const st = useStore();
  const p = st.save.profile;
  const level = playerLevel();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [sort, setSort] = useState<Sort>('unlock');
  const [imp, setImp] = useState<{ label: string; p: number } | null>(null);
  const cancelRef = useRef(false);
  const startImport = (): void => {
    ui('uiSelect');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*,.mp3,.m4a,.aac,.wav,.aif,.aiff,.caf,.flac,.ogg,.opus';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      cancelRef.current = false;
      setImp({ label: 'Vorbereiten …', p: 0 });
      try {
        const { quickImport } = await import('../../editor/quick');
        const res = await quickImport(file, { onStep: (label, p) => setImp({ label, p }), isCancelled: () => cancelRef.current });
        await refreshCatalog();
        store.updateSave(sv => {
          sv.profile.editorSongsCreated++;
        }, true);
        checkGlobalAchievements();
        setImp(null);
        toast('Song importiert', `${res.song.meta.title} · ${res.song.meta.bpm} BPM · Qualität ${res.reports.map(r => r.score).join('/')}`, 'music', 4000);
        nav.push('song', { id: res.song.meta.id });
      } catch (e) {
        setImp(null);
        toast('Import fehlgeschlagen', (e as Error).message || String(e), 'info', 5500);
      }
    };
    input.click();
  };
  const songs = allSongs();
  const genres = useMemo(() => [...new Set(st.builtin.map(s => s.genre))].sort(), [st.builtin.length]);
  const bestStars = (s: CatalogEntry): number => Math.max(0, ...DIFFICULTIES.map(d => p.records[s.id]?.[d]?.stars ?? 0));
  const list = useMemo(() => {
    let l = songs.filter(s => {
      if (q && !`${s.title} ${s.artist} ${s.genre}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (filter === 'fav') return p.favorites.includes(s.id);
      if (filter === 'custom') return !!s.custom;
      if (filter === 'new') return s.unlockLevel <= level && !Object.keys(p.records[s.id] ?? {}).length;
      if (filter !== 'all') return s.genre === filter;
      return true;
    });
    l = [...l].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'de');
      if (sort === 'bpm') return a.bpm - b.bpm;
      if (sort === 'best') return bestStars(b) - bestStars(a);
      return Number(!!a.custom) - Number(!!b.custom) || a.unlockLevel - b.unlockLevel || a.title.localeCompare(b.title, 'de');
    });
    return l;
  }, [songs.length, q, filter, sort, p.favorites.length, level]);
  const open = (s: CatalogEntry): void => {
    if (s.unlockLevel > level) {
      ui('uiBack');
      return;
    }
    ui('uiSelect');
    if (!p.seenUnlocks.includes(s.id)) store.updateSave(sv => sv.profile.seenUnlocks.push(s.id));
    nav.push('song', { id: s.id });
  };
  const chips: Array<[string, string]> = [['all', 'Alle'], ['fav', '♥ Favoriten'], ['new', 'Neu'], ...genres.map(g => [g, g] as [string, string]), ['custom', 'Eigene']];
  return (
    <>
      <TopBar title="Songs" right={<button class="icon-btn" aria-label="Sortierung" onClick={() => setSort(sort === 'unlock' ? 'title' : sort === 'title' ? 'bpm' : sort === 'bpm' ? 'best' : 'unlock')}><Icon name="layers" /></button>} />
      <button class="btn block" style={{ marginBottom: '10px' }} onClick={startImport} aria-label="Eigenen Song importieren">
        <Icon name="upload" size={18} /> Eigenen Song importieren
      </button>
      {imp && (
        <div class="overlay">
          <div class="modal glass col" style={{ alignItems: 'center', textAlign: 'center' }}>
            <div class="loading-ring" />
            <h2 style={{ marginTop: '10px' }}>Song wird analysiert</h2>
            <p class="muted" style={{ margin: 0 }}>{imp.label}</p>
            <div class="bar" style={{ width: '100%' }}><i style={{ width: `${Math.round(imp.p * 100)}%` }} /></div>
            <small class="dim">Tempo, Takt, Kick, Snare, Hi-Hats, Bass und Gesang werden erkannt; daraus entstehen vier geprüfte Beatmaps.</small>
            <button class="btn ghost block" onClick={() => { cancelRef.current = true; }}>Abbrechen</button>
          </div>
        </div>
      )}
      <div class="search" style={{ marginBottom: '10px' }}>
        <Icon name="search" size={18} />
        <input placeholder="Titel, Artist, Genre …" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
      </div>
      <div class="chips">
        {chips.map(([k, label]) => (
          <button key={k} class={`chip${filter === k ? ' on' : ''}`} onClick={() => { ui('uiToggle'); setFilter(k); }}>
            {label}
          </button>
        ))}
      </div>
      <div class="muted" style={{ fontSize: '12px', margin: '0 4px 8px' }}>
        Sortiert nach {sort === 'unlock' ? 'Freischaltung' : sort === 'title' ? 'Titel' : sort === 'bpm' ? 'Tempo' : 'Sternen'} · {list.length} Songs
      </div>
      <div class="song-list stagger">
        {list.map(s => {
          const locked = s.unlockLevel > level;
          const isNew = !locked && s.unlockLevel > 0 && !p.seenUnlocks.includes(s.id);
          const recs = p.records[s.id] ?? {};
          return (
            <button key={s.path} class={`song-card${locked ? ' locked' : ''}`} onClick={() => open(s)}>
              <div class="thumb">
                <CoverCanvas spec={s.cover} palette={s.palette} size={74} fps={10} />
                {locked && (
                  <div class="lock-badge">
                    <Icon name="lock" size={18} />
                    LV {s.unlockLevel}
                  </div>
                )}
              </div>
              <div class="meta">
                <b>{s.title} {isNew && <span class="badge new">NEU</span>}</b>
                <div class="sub">{s.artist}</div>
                <div class="info">
                  <span>{s.genre}</span>·<span class="mono">{s.bpm} BPM</span>·<span class="mono">{fmtTime(s.durationSec)}</span>
                </div>
                <div class="row" style={{ marginTop: '6px', gap: '8px' }}>
                  <Stars n={bestStars(s)} />
                  <div class="diff-dots" aria-hidden="true">
                    {DIFFICULTIES.map((d, i) => <i key={d} class={(recs[d]?.clears ?? 0) > 0 ? `s${i + 1}` : ''} />)}
                  </div>
                </div>
              </div>
              {p.favorites.includes(s.id) && <Icon name="heart" fill size={18} style={{ color: 'var(--magenta)' }} />}
            </button>
          );
        })}
        {!list.length && <p class="muted" style={{ textAlign: 'center', marginTop: '30px' }}>Keine Songs gefunden.</p>}
      </div>
    </>
  );
}

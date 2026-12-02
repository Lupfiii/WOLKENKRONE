// Food-Bibliothek (Raster, Liste, Kalender, Timeline) mit Suche, Filtern, Sortierung – und das Ranking.
import { CalendarDays, ChevronLeft, ChevronRight, GanttChart, Grid2x2, Heart, List, Search, SlidersHorizontal, Trophy, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { roundScore } from '../core/scoring';
import { RANKINGS, formatEuro, formatMinutes, monthLabel, ranking, type Scored } from '../core/stats';
import { formatScore } from '../core/scoring';
import { useAppState, useMe } from '../data/store';
import { useCategories, useScored } from '../app/derived';
import { navigate, useRoute } from '../app/router';
import { Avatar, Cover, Empty, Segmented, Sheet, TopBar } from '../ui/components';
import { haptic } from '../ui/feedback';
import { GridTile, ListRow, PhotoCard, coverOf } from './shared';

type View = 'grid' | 'list' | 'calendar' | 'timeline';
type Sort = 'date-desc' | 'date-asc' | 'score-desc' | 'score-asc';
interface Filters { category: string | null; minScore: number | null; maxCost: number | null; maxMinutes: number | null; favorites: boolean; archived: boolean; unrated: boolean }
const noFilters: Filters = { category: null, minScore: null, maxCost: null, maxMinutes: null, favorites: false, archived: false, unrated: false };

function loadPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function LibraryScreen() {
  const { all, me } = useScored();
  const categories = useCategories();
  const [view, setViewState] = useState<View>(() => loadPref('fd-lib-view', 'grid'));
  const [sort, setSort] = useState<Sort>('date-desc');
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filters>(noFilters);
  const [sheet, setSheet] = useState(false);
  const setView = (v: View) => {
    setViewState(v);
    localStorage.setItem('fd-lib-view', JSON.stringify(v));
  };

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = all.filter(s => (f.archived ? s.entry.archived : !s.entry.archived));
    if (needle)
      out = out.filter(s =>
        [s.entry.title, s.entry.description, s.entry.category, s.entry.cuisine, s.entry.origin, s.entry.memories, ...s.entry.ingredients.map(i => i.name)].join(' ').toLowerCase().includes(needle),
      );
    if (f.category) out = out.filter(s => s.entry.category === f.category);
    if (f.minScore != null) out = out.filter(s => s.score != null && roundScore(s.score) >= f.minScore!);
    if (f.maxCost != null) out = out.filter(s => s.costPerServing != null && s.costPerServing <= f.maxCost!);
    if (f.maxMinutes != null) out = out.filter(s => s.entry.prepMinutes != null && s.entry.prepMinutes <= f.maxMinutes!);
    if (f.favorites) out = out.filter(s => s.entry.favoriteBy.length > 0);
    if (f.unrated) out = out.filter(s => s.result.state !== 'revealed' && s.result.state !== 'solo');
    const byDate = (a: Scored, b: Scored) => a.entry.date.localeCompare(b.entry.date) || a.entry.createdAt - b.entry.createdAt;
    const byScore = (a: Scored, b: Scored) => (a.score ?? -1) - (b.score ?? -1) || byDate(a, b);
    out = [...out].sort(sort === 'date-asc' ? byDate : sort === 'date-desc' ? (a, b) => byDate(b, a) : sort === 'score-asc' ? byScore : (a, b) => byScore(b, a));
    return out;
  }, [all, q, f, sort]);

  const activeFilters = [f.category, f.minScore, f.maxCost, f.maxMinutes].filter(x => x != null).length + (f.favorites ? 1 : 0) + (f.archived ? 1 : 0) + (f.unrated ? 1 : 0);

  return (
    <div className="page">
      <TopBar
        title="Bibliothek"
        kicker={`${all.filter(s => !s.entry.archived).length} Gerichte`}
        right={<button className="icon-btn" onClick={() => navigate('/library/ranking')} aria-label="Ranking"><Trophy size={20} color="var(--gold)" /></button>}
      />
      <div className="stack">
        <div className="row">
          <div className="input-adorn grow">
            <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Gerichte, Zutaten, Küchen …" aria-label="Suche" style={{ paddingLeft: 44 }} />
            <Search size={18} style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)' }} className="muted" />
          </div>
          <button className="icon-btn" style={{ width: 50, height: 50, position: 'relative' }} onClick={() => setSheet(true)} aria-label="Filter">
            <SlidersHorizontal size={20} />
            {activeFilters > 0 && <span className="pill accent" style={{ position: 'absolute', top: -4, right: -4, padding: '1px 7px', background: 'var(--terracotta)', color: '#fff' }}>{activeFilters}</span>}
          </button>
        </div>
        <div className="chips">
          <button className={`chip${!f.category ? ' on' : ''}`} onClick={() => setF({ ...f, category: null })}>Alle</button>
          <button className={`chip${f.favorites ? ' on' : ''}`} onClick={() => setF({ ...f, favorites: !f.favorites })}><Heart size={14} /> Favoriten</button>
          {categories.map(c => <button key={c} className={`chip${f.category === c ? ' on' : ''}`} onClick={() => setF({ ...f, category: f.category === c ? null : c })}>{c}</button>)}
        </div>
        <Segmented<View> value={view} onChange={setView} options={[
          { value: 'grid', label: <><Grid2x2 size={15} /> Raster</> },
          { value: 'list', label: <><List size={15} /> Liste</> },
          { value: 'calendar', label: <><CalendarDays size={15} /></> },
          { value: 'timeline', label: <><GanttChart size={15} /></> },
        ]} />

        {list.length === 0 ? (
          <Empty art={q || activeFilters ? '🔎' : '📖'} title={q || activeFilters ? 'Nichts gefunden' : 'Noch keine Gerichte'} text={q || activeFilters ? 'Probiere andere Suchbegriffe oder Filter.' : 'Lege euren ersten Food-Trend an.'}
            action={q || activeFilters ? <button className="btn small" onClick={() => { setQ(''); setF(noFilters); }}>Filter zurücksetzen</button> : <button className="btn primary small" onClick={() => navigate('/new')}>Neuer Eintrag</button>} />
        ) : view === 'grid' ? (
          <div className="grid-2 wide-3">{list.map(s => <GridTile key={s.entry.id} s={s} />)}</div>
        ) : view === 'list' ? (
          <div className="stack-s">{list.map(s => <ListRow key={s.entry.id} s={s} right={personalAndDuo(s, me)} />)}</div>
        ) : view === 'calendar' ? (
          <CalendarView list={list} />
        ) : (
          <TimelineView list={list} />
        )}
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} label="Filter und Sortierung">
        <div className="stack">
          <div className="row-between"><h2>Filter</h2><button className="link-btn" onClick={() => setF(noFilters)}>Zurücksetzen</button></div>
          <FilterGroup label="Sortierung">
            {([['date-desc', 'Neueste'], ['date-asc', 'Älteste'], ['score-desc', 'Beste Bewertung'], ['score-asc', 'Schwächste']] as const).map(([v, l]) => (
              <button key={v} className={`chip${sort === v ? ' on' : ''}`} onClick={() => setSort(v)}>{l}</button>
            ))}
          </FilterGroup>
          <FilterGroup label="Bewertung mindestens">
            {[null, 5, 7, 8, 9].map(v => <button key={String(v)} className={`chip${f.minScore === v ? ' on' : ''}`} onClick={() => setF({ ...f, minScore: v })}>{v == null ? 'egal' : `${v},0+`}</button>)}
          </FilterGroup>
          <FilterGroup label="Kosten pro Portion bis">
            {[null, 2, 4, 6, 10].map(v => <button key={String(v)} className={`chip${f.maxCost === v ? ' on' : ''}`} onClick={() => setF({ ...f, maxCost: v })}>{v == null ? 'egal' : formatEuro(v)}</button>)}
          </FilterGroup>
          <FilterGroup label="Zubereitungszeit bis">
            {[null, 15, 30, 60, 120].map(v => <button key={String(v)} className={`chip${f.maxMinutes === v ? ' on' : ''}`} onClick={() => setF({ ...f, maxMinutes: v })}>{v == null ? 'egal' : formatMinutes(v)}</button>)}
          </FilterGroup>
          <FilterGroup label="Anzeigen">
            <button className={`chip${f.unrated ? ' on' : ''}`} onClick={() => setF({ ...f, unrated: !f.unrated })}>Nur offene Bewertungen</button>
            <button className={`chip${f.archived ? ' on' : ''}`} onClick={() => setF({ ...f, archived: !f.archived })}>Archiv</button>
          </FilterGroup>
          <button className="btn primary block" onClick={() => setSheet(false)}>{list.length} Gerichte anzeigen</button>
        </div>
      </Sheet>
    </div>
  );
}

function personalAndDuo(s: Scored, me: string) {
  const mine = s.result.personal[me];
  if (s.score == null && mine == null) return undefined;
  return (
    <div className="stack-s" style={{ alignItems: 'flex-end', gap: 2 }}>
      {s.score != null && <span className="score-badge">★ {formatScore(s.score)}</span>}
      {mine != null && <span className="tiny muted">Du: {formatScore(mine)}</span>}
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="stack-s">
      <span className="label">{label}</span>
      <div className="chips wrap">{children}</div>
    </div>
  );
}

function CalendarView({ list }: { list: Scored[] }) {
  const { duo } = useAppState();
  const [cursor, setCursor] = useState(() => {
    const d = list[0]?.entry.date ?? new Date().toISOString().slice(0, 10);
    return d.slice(0, 7);
  });
  const [y, m] = cursor.split('-').map(Number) as [number, number];
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const byDay = new Map<number, Scored[]>();
  for (const s of list) if (s.entry.date.startsWith(cursor)) {
    const d = Number(s.entry.date.slice(8, 10));
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }
  const today = new Date();
  const move = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    haptic();
  };
  const monthItems = list.filter(s => s.entry.date.startsWith(cursor));
  return (
    <div className="stack">
      <div className="row-between">
        <button className="icon-btn" onClick={() => move(-1)} aria-label="Vorheriger Monat"><ChevronLeft size={20} /></button>
        <h3>{monthLabel(cursor)}</h3>
        <button className="icon-btn" onClick={() => move(1)} aria-label="Nächster Monat"><ChevronRight size={20} /></button>
      </div>
      <div className="cal">
        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => <div key={d} className="dow">{d}</div>)}
        {Array.from({ length: offset }).map((_, i) => <div key={`o${i}`} className="day out" />)}
        {Array.from({ length: days }).map((_, i) => {
          const d = i + 1;
          const items = byDay.get(d);
          const isToday = today.getFullYear() === y && today.getMonth() + 1 === m && today.getDate() === d;
          const first = items?.[0];
          return (
            <button key={d} className={`day${items ? ' has' : ''}${isToday ? ' today' : ''}`} onClick={() => first && navigate(`/entry/${first.entry.id}`)} disabled={!first} aria-label={first ? `${d}. – ${first.entry.title}` : `${d}.`}>
              {first && <Cover duoId={duo?.id} photoId={coverOf(first)} title={first.entry.title} category={first.entry.category} style={{ position: 'absolute', inset: 0 }} />}
              <span className="n">{d}</span>
              {items && items.length > 1 && <span className="pill" style={{ position: 'absolute', bottom: 2, right: 2, padding: '0 5px', fontSize: 10 }}>+{items.length - 1}</span>}
            </button>
          );
        })}
      </div>
      {monthItems.length > 0 && <div className="stack-s">{monthItems.map(s => <ListRow key={s.entry.id} s={s} />)}</div>}
    </div>
  );
}

function TimelineView({ list }: { list: Scored[] }) {
  const groups = new Map<string, Scored[]>();
  for (const s of list) {
    const k = s.entry.date.slice(0, 7);
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  return (
    <div className="timeline">
      {[...groups.entries()].map(([k, items]) => (
        <div key={k} className="stack-s" style={{ marginBottom: 18 }}>
          <div className="kicker" style={{ marginLeft: -26, paddingLeft: 0, background: 'var(--bg)', position: 'relative' }}>{monthLabel(k)}</div>
          {items.map(s => (
            <div key={s.entry.id} className="tl-item">
              <ListRow s={s} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ───────────── Ranking ─────────────
export function RankingScreen() {
  const { all, me, partner } = useScored();
  const { member, partner: partnerMember } = useMe();
  const { query } = useRoute();
  const [cat, setCat] = useState(query.get('c') ?? 'overall');
  const [podium, setPodium] = useState(true);
  const def = RANKINGS.find(r => r.id === cat) ?? RANKINGS[0]!;
  const rows = useMemo(() => ranking(cat, all, me, partner), [cat, all, me, partner]);
  const fmt = (v: number) =>
    def.unit === 'euro' ? formatEuro(v) : def.unit === 'minutes' ? formatMinutes(v) : def.unit === 'diff' ? `Δ ${formatScore(v)}` : def.unit === 'surprise' ? `${v >= 0 ? '+' : ''}${formatScore(v)}` : formatScore(v);
  const available = RANKINGS.filter(r => (r.id === 'partner' || r.id === 'disagree' ? !!partner : true));
  const top = rows.slice(0, 3);
  const showPodium = podium && top.length === 3;

  return (
    <div className="page">
      <TopBar back="/library" title="Ranking" kicker="Eure Bestenliste" right={<button className={`chip${podium ? ' on' : ''}`} onClick={() => setPodium(!podium)}>Podest</button>} />
      <div className="chips" style={{ marginBottom: 16 }}>
        {available.map(r => <button key={r.id} className={`chip${cat === r.id ? ' on' : ''}`} onClick={() => { haptic(); setCat(r.id); }}>{r.emoji} {r.title === 'Partner-Favoriten' && partnerMember ? `${partnerMember.displayName}s Favoriten` : r.title === 'Meine Favoriten' && member ? 'Meine Favoriten' : r.title}</button>)}
      </div>
      <p className="small muted" style={{ marginBottom: 14 }}>{def.description}</p>
      {rows.length === 0 ? (
        <Empty art="🏁" title="Noch keine Daten" text="Sobald ihr Gerichte gemeinsam bewertet habt, erscheint hier eure Bestenliste." />
      ) : (
        <div className="stack" key={cat}>
          {showPodium && (
            <div className="podium" aria-label="Siegerpodest">
              {[1, 0, 2].map((idx, col) => {
                const r = top[idx]!;
                const h = [150, 110, 84][idx]!;
                return (
                  <div key={r.scored.entry.id} className="stack-s" style={{ alignItems: 'stretch' }}>
                    <button className="who" style={{ animationDelay: `${0.5 + col * 0.15}s` }} onClick={() => navigate(`/entry/${r.scored.entry.id}`)}>
                      <PodiumPhoto s={r.scored} size={idx === 0 ? 86 : 70} />
                      <span className="small clamp-2" style={{ fontWeight: 800 }}>{r.scored.entry.title}</span>
                      <span className="pill accent">{fmt(r.value)}</span>
                    </button>
                    <div className="step" style={{ height: h, animationDelay: `${col * 0.12}s`, background: idx === 0 ? 'linear-gradient(var(--gold), color-mix(in srgb, var(--gold) 70%, var(--orange)))' : idx === 1 ? 'linear-gradient(#b9b2a6, #958d80)' : 'linear-gradient(#c98f63, #a86f45)' }}>
                      {idx + 1}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {(showPodium ? rows.slice(3) : rows).slice(0, 50).map((r, i) => (
            <div key={r.scored.entry.id} className="row fade-up" style={{ animationDelay: `${Math.min(i, 10) * 0.04}s` }}>
              <span className="big-num" style={{ width: 30, textAlign: 'center', fontSize: 20, color: 'var(--muted)' }}>{(showPodium ? 4 : 1) + i}</span>
              <div className="grow"><ListRow s={r.scored} right={<span className="score-badge">{fmt(r.value)}</span>} /></div>
            </div>
          ))}
          {cat === 'overall' && rows[0] && !showPodium && <PhotoCard s={rows[0].scored} kicker="Platz 1" />}
          {(cat === 'mine' || cat === 'partner') && <div className="row small muted" style={{ justifyContent: 'center' }}><Avatar member={cat === 'mine' ? member : partnerMember} size={24} /> persönliche Bewertungen</div>}
          {cat === 'overall' && <button className="btn ghost small" onClick={() => setCat('fails')}><X size={14} /> Größte Food-Fails ansehen</button>}
        </div>
      )}
    </div>
  );
}

function PodiumPhoto({ s, size }: { s: Scored; size: number }) {
  const { duo } = useAppState();
  return <Cover duoId={duo?.id} photoId={coverOf(s)} title={s.entry.title} category={s.entry.category} style={{ width: size, height: size, borderRadius: '50%', boxShadow: 'var(--shadow-2)', border: '3px solid var(--surface)' }} />;
}

// Wiederverwendbare Eintragsdarstellungen.
import { Clock, Coins, Eye, Heart, Hourglass, Lock } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import type { Scored } from '../core/stats';
import { formatDate, formatEuro, formatMinutes } from '../core/stats';
import { useAppState } from '../data/store';
import { navigate } from '../app/router';
import { Cover, ScoreBadge } from '../ui/components';

// ───── „Enthüllung gesehen“ je Benutzer und Gerät ─────
const seenSubs = new Set<() => void>();
function seenKey(uid: string) {
  return `fd-reveal-seen-${uid}`;
}
let seenCache: { uid: string; raw: string } = { uid: '', raw: '[]' };
function readSeen(uid: string): string {
  if (seenCache.uid !== uid) seenCache = { uid, raw: localStorage.getItem(seenKey(uid)) ?? '[]' };
  return seenCache.raw;
}
export function markRevealSeen(uid: string, entryId: string) {
  const set = new Set<string>(JSON.parse(readSeen(uid)) as string[]);
  if (set.has(entryId)) return;
  set.add(entryId);
  const raw = JSON.stringify([...set].slice(-2000));
  localStorage.setItem(seenKey(uid), raw);
  seenCache = { uid, raw };
  seenSubs.forEach(f => f());
}
export function useRevealSeen(uid: string): Set<string> {
  const raw = useSyncExternalStore(
    f => {
      seenSubs.add(f);
      return () => seenSubs.delete(f);
    },
    () => readSeen(uid),
  );
  return new Set(JSON.parse(raw) as string[]);
}

export function coverOf(s: Scored): string | null {
  return s.entry.coverId ?? s.entry.photoIds[0] ?? null;
}

export function StatusPill({ s, onPhoto }: { s: Scored; onPhoto?: boolean }) {
  const cls = onPhoto ? 'pill glass' : 'pill';
  switch (s.result.state) {
    case 'needMine':
      return <span className={`${cls}${onPhoto ? '' : ' accent'}`}><Lock size={12} /> Deine Bewertung fehlt</span>;
    case 'waitingPartner':
      return <span className={cls}><Hourglass size={12} /> Wartet auf Partner</span>;
    case 'revealPending':
      return <span className={cls}><Eye size={12} /> Enthüllung …</span>;
    case 'unrated':
      return <span className={cls}>Noch nicht bewertet</span>;
    default:
      return null;
  }
}

/** Große Fotokarte mit Verlauf und Text. */
export function PhotoCard({ s, height = 260, width, kicker }: { s: Scored; height?: number; width?: number | string; kicker?: string }) {
  const { duo, user } = useAppState();
  const fav = s.entry.favoriteBy.includes(user?.uid ?? '');
  return (
    <div className="photo-card" style={{ height, width }} onClick={() => navigate(`/entry/${s.entry.id}`)} role="link" aria-label={s.entry.title}>
      <Cover duoId={duo?.id} photoId={coverOf(s)} title={s.entry.title} category={s.entry.category} className="ph" variant={height > 300 ? 'full' : 'thumb'} />
      <div style={{ position: 'absolute', top: 12, left: 12, right: 12, display: 'flex', justifyContent: 'space-between', gap: 6 }}>
        <span className="row" style={{ gap: 6 }}>
          {s.entry.demo && <span className="pill demo">Demo</span>}
          {kicker && <span className="pill glass">{kicker}</span>}
        </span>
        {s.score != null ? <ScoreBadge value={s.score} onPhoto /> : <StatusPill s={s} onPhoto />}
      </div>
      <div className="content">
        <div className="tiny" style={{ opacity: 0.85, fontWeight: 700 }}>{s.entry.category}{s.entry.cuisine ? ` · ${s.entry.cuisine}` : ''}</div>
        <h3 className="clamp-2" style={{ marginTop: 3 }}>{s.entry.title}</h3>
        <div className="row small" style={{ marginTop: 6, opacity: 0.9, gap: 12 }}>
          <span>{formatDate(s.entry.date, { day: 'numeric', month: 'short' })}</span>
          {s.entry.prepMinutes != null && <span className="row" style={{ gap: 4 }}><Clock size={13} />{formatMinutes(s.entry.prepMinutes)}</span>}
          {fav && <Heart size={14} fill="#fff" />}
        </div>
      </div>
    </div>
  );
}

/** Kompakte Rasterkachel. */
export function GridTile({ s }: { s: Scored }) {
  const { duo } = useAppState();
  return (
    <button className="card tappable" style={{ padding: 0, overflow: 'hidden', textAlign: 'left' }} onClick={() => navigate(`/entry/${s.entry.id}`)}>
      <Cover duoId={duo?.id} photoId={coverOf(s)} title={s.entry.title} category={s.entry.category} style={{ aspectRatio: '1 / 1' }}>
        <div style={{ position: 'absolute', top: 8, right: 8 }}>{s.score != null && <ScoreBadge value={s.score} onPhoto />}</div>
        {s.entry.demo && <span className="pill demo" style={{ position: 'absolute', top: 8, left: 8 }}>Demo</span>}
      </Cover>
      <div style={{ padding: '10px 12px 12px' }}>
        <div className="ellipsis" style={{ fontWeight: 800, fontSize: 14.5 }}>{s.entry.title}</div>
        <div className="tiny muted ellipsis" style={{ marginTop: 2 }}>{formatDate(s.entry.date, { day: 'numeric', month: 'short', year: '2-digit' })} · {s.entry.category}</div>
      </div>
    </button>
  );
}

/** Listenzeile. */
export function ListRow({ s, right }: { s: Scored; right?: React.ReactNode }) {
  const { duo } = useAppState();
  return (
    <button className="card tappable row" style={{ padding: 10, textAlign: 'left', width: '100%' }} onClick={() => navigate(`/entry/${s.entry.id}`)}>
      <Cover duoId={duo?.id} photoId={coverOf(s)} title={s.entry.title} category={s.entry.category} style={{ width: 64, height: 64, borderRadius: 14, flexShrink: 0 }} />
      <div className="grow">
        <div className="ellipsis" style={{ fontWeight: 800 }}>{s.entry.title}</div>
        <div className="tiny muted ellipsis" style={{ marginTop: 3 }}>
          {formatDate(s.entry.date, { day: 'numeric', month: 'short', year: 'numeric' })} · {s.entry.category}
        </div>
        <div className="row tiny muted" style={{ marginTop: 4, gap: 10 }}>
          {s.costPerServing != null && <span className="row" style={{ gap: 3 }}><Coins size={12} />{formatEuro(s.costPerServing)}/P.</span>}
          {s.entry.prepMinutes != null && <span className="row" style={{ gap: 3 }}><Clock size={12} />{formatMinutes(s.entry.prepMinutes)}</span>}
          {s.entry.demo && <span className="pill demo">Demo</span>}
        </div>
      </div>
      {right ?? (s.score != null ? <ScoreBadge value={s.score} /> : <StatusPill s={s} />)}
    </button>
  );
}

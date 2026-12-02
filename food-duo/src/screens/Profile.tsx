// Profil, Statistiken, Erfolge und Food Wrapped.
import { Award, BarChart3, ChevronRight, Download, Film, Settings, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { currentChallenges } from '../core/achievements';
import { formatScore } from '../core/scoring';
import { formatEuro, formatMinutes, monthLabel, overview } from '../core/stats';
import { buildWrapped, periodLabel, wrappedPeriods, type WrappedCard } from '../core/wrapped';
import { imageAsBlob } from '../data/images';
import { friendlyError } from '../data/repo';
import { useAppState, useMe } from '../data/store';
import { useAchievements, useCriteria, useScored } from '../app/derived';
import { goBack, navigate, useRoute } from '../app/router';
import { BadgeIcon } from '../ui/badges';
import { renderCard, shareOrDownload } from '../ui/canvasCards';
import { Avatar, Cover, Empty, Portal, ScoreRing, TopBar } from '../ui/components';
import { haptic } from '../ui/feedback';
import { toast } from '../ui/toast';

export function ProfileScreen() {
  const s = useAppState();
  const { uid, member, partner } = useMe();
  const { all, partner: partnerUid } = useScored();
  const criteria = useCriteria();
  const ach = useAchievements();
  const o = useMemo(() => overview(all, uid, partnerUid, criteria), [all, uid, partnerUid, criteria]);
  const unlocked = ach.filter(a => a.unlocked);

  return (
    <div className="page stack-l">
      <TopBar title="Profil" kicker={s.duo?.name} right={<button className="icon-btn" aria-label="Einstellungen" onClick={() => navigate('/settings')}><Settings size={20} /></button>} />
      <section className="card stack center" style={{ alignItems: 'center', paddingTop: 24 }}>
        <div className="avatar-pair">
          <Avatar member={member} size={84} />
          {partner && <Avatar member={partner} size={84} />}
        </div>
        <h2>{member?.displayName}{partner ? ` & ${partner.displayName}` : ''}</h2>
        <p className="small muted">{s.user?.email}</p>
        <div className="grid-3" style={{ width: '100%', marginTop: 6 }}>
          <Stat label="Gerichte" value={String(o.tested)} />
          <Stat label="Ø Bewertung" value={formatScore(o.avgScore)} />
          <Stat label="Erfolge" value={`${unlocked.length}/${ach.length}`} />
        </div>
      </section>

      <section className="stack-s">
        <NavRow icon={<BarChart3 size={20} />} title="Statistiken" sub="Ausgaben, Tendenzen, Entwicklung" to="/profile/stats" />
        <NavRow icon={<Award size={20} />} title="Erfolge & Challenges" sub={`${unlocked.length} freigeschaltet`} to="/profile/achievements" />
        <NavRow icon={<Film size={20} />} title="Food Wrapped" sub="Monats- & Jahresrückblick" to="/profile/wrapped" />
        <NavRow icon={<Trophy size={20} />} title="Ranking" sub="Eure Bestenliste" to="/library/ranking" />
        <NavRow icon={<Settings size={20} />} title="Einstellungen" sub="Profil, Gewichtung, Daten, Updates" to="/settings" />
      </section>

      {unlocked.length > 0 && (
        <section>
          <div className="section-title"><h2>Zuletzt erreicht</h2></div>
          <div className="hscroll">
            {[...unlocked].sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? '')).slice(0, 6).map((a, i) => (
              <div key={a.def.id} className="badge-tile" style={{ width: 120 }}>
                <BadgeIcon icon={a.def.icon} index={i} size={58} />
                <strong className="small">{a.def.title}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stack-s" style={{ alignItems: 'center', gap: 2 }}>
      <strong className="big-num" style={{ fontSize: 24 }}>{value}</strong>
      <span className="tiny muted">{label}</span>
    </div>
  );
}

export function NavRow({ icon, title, sub, to, onClick }: { icon: React.ReactNode; title: string; sub?: string; to?: string; onClick?: () => void }) {
  return (
    <button className="card tappable row" style={{ textAlign: 'left', width: '100%', padding: 14 }} onClick={onClick ?? (() => to && navigate(to))}>
      <span className="list-row ico" style={{ border: 0, padding: 0, minHeight: 0 }}>{icon}</span>
      <div className="grow"><div style={{ fontWeight: 800 }}>{title}</div>{sub && <div className="small muted">{sub}</div>}</div>
      <ChevronRight size={18} className="muted" />
    </button>
  );
}

// ───────────── Statistiken ─────────────
export function StatsScreen() {
  const { uid, member, partner } = useMe();
  const { all, partner: partnerUid } = useScored();
  const criteria = useCriteria();
  const ach = useAchievements();
  const [range, setRange] = useState<'monthly' | 'yearly'>('monthly');
  const o = useMemo(() => overview(all, uid, partnerUid, criteria), [all, uid, partnerUid, criteria]);
  const series = (range === 'monthly' ? o.monthly.slice(-12) : o.yearly);
  const maxCount = Math.max(1, ...series.map(x => x.count));

  if (!o.tested) return <div className="page"><TopBar back="/profile" title="Statistiken" /><Empty art="📊" title="Noch keine Statistik" text="Nach den ersten Gerichten erscheint hier eure Auswertung." /></div>;

  return (
    <div className="page stack-l">
      <TopBar back="/profile" title="Statistiken" kicker="Eure Zahlen" />
      <div className="grid-2">
        <Kpi label="Getestete Gerichte" value={String(o.tested)} />
        <Kpi label="Ø Bewertung" value={formatScore(o.avgScore)} />
        <Kpi label="Gesamtausgaben" value={formatEuro(o.totalSpend)} />
        <Kpi label="Ø pro Gericht" value={formatEuro(o.avgCost)} />
        <Kpi label="Ø pro Portion" value={formatEuro(o.avgCostPerServing)} />
        <Kpi label="Ø Zubereitung" value={formatMinutes(o.avgPrep)} />
        <Kpi label="Erfolge" value={`${ach.filter(a => a.unlocked).length} / ${ach.length}`} />
        <Kpi label="Geschmacks-Match" value={o.agreement != null ? `${o.agreement} %` : '–'} />
      </div>

      <section className="card stack">
        <div className="row-between"><h3>Entwicklung</h3>
          <div className="segmented" style={{ width: 180 }}>
            <button className={range === 'monthly' ? 'on' : ''} onClick={() => setRange('monthly')}>Monate</button>
            <button className={range === 'yearly' ? 'on' : ''} onClick={() => setRange('yearly')}>Jahre</button>
          </div>
        </div>
        <svg viewBox={`0 0 ${Math.max(series.length, 1) * 40} 150`} width="100%" height="170" role="img" aria-label="Gerichte und Durchschnittsbewertung pro Zeitraum">
          {series.map((x, i) => {
            const h = (x.count / maxCount) * 100;
            return (
              <g key={x.key}>
                <rect x={i * 40 + 8} y={115 - h} width="24" height={h} rx="7" fill="var(--terracotta)" opacity="0.85">
                  <animate attributeName="height" from="0" to={h} dur="0.8s" fill="freeze" />
                  <animate attributeName="y" from="115" to={115 - h} dur="0.8s" fill="freeze" />
                </rect>
                <text x={i * 40 + 20} y={110 - h} textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--text)">{x.count}</text>
                {x.avg != null && <circle cx={i * 40 + 20} cy={115 - (x.avg / 10) * 100} r="3.5" fill="var(--olive)" />}
                <text x={i * 40 + 20} y="134" textAnchor="middle" fontSize="9.5" fill="var(--muted)">{range === 'monthly' ? monthLabel(x.key, true) : x.key}</text>
              </g>
            );
          })}
          <polyline fill="none" stroke="var(--olive)" strokeWidth="2" points={series.map((x, i) => (x.avg != null ? `${i * 40 + 20},${115 - (x.avg / 10) * 100}` : '')).filter(Boolean).join(' ')} />
        </svg>
        <div className="row tiny muted" style={{ gap: 14 }}><span className="row" style={{ gap: 4 }}><i className="dot" /> Anzahl</span><span className="row" style={{ gap: 4 }}><i className="dot" style={{ background: 'var(--olive)' }} /> Ø Bewertung</span></div>
      </section>

      <section className="card stack">
        <h3>Lieblingskategorien</h3>
        {o.categories.slice(0, 6).map(c => (
          <div key={c.name} className="stack-s" style={{ gap: 4 }}>
            <div className="row-between small"><strong>{c.name}</strong><span className="muted">{c.count}× · Ø {formatScore(c.avg)}</span></div>
            <div className="bar"><i style={{ width: `${(c.count / o.categories[0]!.count) * 100}%` }} /></div>
          </div>
        ))}
      </section>

      {o.ingredients.length > 0 && (
        <section className="card stack">
          <h3>Häufigste Zutaten</h3>
          <div className="chips wrap">{o.ingredients.map(i => <span key={i.name} className="pill">{i.name} · {i.count}×</span>)}</div>
        </section>
      )}

      {partner && (
        <section className="card stack">
          <h3>Bewertungstendenzen</h3>
          <div className="row" style={{ justifyContent: 'space-around' }}>
            {[{ m: member, u: uid }, { m: partner, u: partnerUid! }].map(x => (
              <div key={x.u} className="stack-s" style={{ alignItems: 'center' }}>
                <ScoreRing value={o.perPerson[x.u]?.avg ?? null} size={92} stroke={8} color={x.m?.accent} />
                <strong className="small">{x.m?.displayName}</strong>
                <span className="tiny muted">{o.perPerson[x.u]?.count ?? 0} Bewertungen</span>
              </div>
            ))}
          </div>
          {o.perPerson[uid]?.avg != null && o.perPerson[partnerUid!]?.avg != null && (
            <p className="small muted center">
              {Math.abs(o.perPerson[uid]!.avg! - o.perPerson[partnerUid!]!.avg!) < 0.3
                ? 'Ihr bewertet ähnlich streng. 🤝'
                : `${(o.perPerson[uid]!.avg! > o.perPerson[partnerUid!]!.avg! ? member : partner)?.displayName} ist im Schnitt großzügiger.`}
            </p>
          )}
          {criteria.map(c => (
            <div key={c.id} className="stack-s" style={{ gap: 4 }}>
              <div className="small"><strong>{c.emoji} {c.label}</strong></div>
              {[{ m: member, u: uid }, { m: partner, u: partnerUid! }].map(x => {
                const v = o.perPerson[x.u]?.criteria[c.id];
                return (
                  <div key={x.u} className="row" style={{ gap: 8 }}>
                    <div className="bar grow"><i style={{ width: `${(v ?? 0) * 10}%`, background: x.m?.accent }} /></div>
                    <span className="tiny" style={{ width: 28, textAlign: 'right', fontWeight: 800 }}>{formatScore(v)}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card stack-s" style={{ gap: 4 }}>
      <span className="tiny muted" style={{ fontWeight: 700 }}>{label}</span>
      <strong className="big-num" style={{ fontSize: 24 }}>{value}</strong>
    </div>
  );
}

// ───────────── Erfolge ─────────────
export function AchievementsScreen() {
  const s = useAppState();
  const ach = useAchievements();
  const { all } = useScored();
  const challenges = useMemo(() => (s.duo ? currentChallenges(all, s.duo.id) : []), [all, s.duo]);
  return (
    <div className="page stack-l">
      <TopBar back="/profile" title="Erfolge" kicker={`${ach.filter(a => a.unlocked).length} von ${ach.length}`} />
      {s.duo?.prefs.challenges !== false && (
        <section className="stack-s">
          <div className="section-title"><h2>Aktuelle Challenges</h2><span className="small muted">ohne Zeitdruck</span></div>
          {challenges.map(c => (
            <div key={c.period} className="card row">
              <span style={{ fontSize: 30 }}>{c.def.emoji}</span>
              <div className="grow stack-s" style={{ gap: 4 }}>
                <div className="row-between"><strong>{c.def.title}</strong><span className="pill">{c.period === 'week' ? 'Diese Woche' : 'Dieser Monat'}</span></div>
                <span className="small muted">{c.def.description}</span>
                <div className="bar"><i style={{ width: `${(c.progress / c.def.target) * 100}%`, background: c.done ? 'var(--olive)' : undefined }} /></div>
              </div>
            </div>
          ))}
        </section>
      )}
      <div className="grid-3">
        {ach.map((a, i) => (
          <div key={a.def.id} className={`badge-tile${a.unlocked ? ' shine' : ' locked'}`} title={a.def.description}>
            <BadgeIcon icon={a.def.icon} index={i} size={60} />
            <strong className="small" style={{ lineHeight: 1.2 }}>{a.def.title}</strong>
            <span className="tiny muted" style={{ lineHeight: 1.25 }}>{a.def.description}</span>
            {a.unlocked ? (
              <span className="pill olive">{a.unlockedAt ? new Date(a.unlockedAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: '2-digit' }) : '✓'}</span>
            ) : (
              <span className="tiny muted">{a.progress}/{a.def.target}</span>
            )}
          </div>
        ))}
      </div>
      <p className="tiny muted center">Demo-Einträge zählen nicht für Erfolge.</p>
    </div>
  );
}

// ───────────── Food Wrapped ─────────────
export function WrappedScreen() {
  const s = useAppState();
  const { uid, member, partner, partnerUid } = useMe();
  const { all } = useScored();
  const ach = useAchievements();
  const criteria = useCriteria();
  const { query } = useRoute();
  const periods = useMemo(() => wrappedPeriods(all), [all]);
  const period = query.get('p');
  const cards = useMemo(
    () => (period ? buildWrapped(period, all, ach, { me: member?.displayName ?? 'Du', partner: partner?.displayName ?? null, duo: s.duo?.name ?? 'FOOD DUO' }, { me: uid, partner: partnerUid }, criteria) : []),
    [period, all, ach, member, partner, s.duo, uid, partnerUid, criteria],
  );
  if (period && cards.length) return <StoryViewer cards={cards} period={period} onClose={() => goBack('/profile/wrapped')} />;
  return (
    <div className="page stack-l">
      <TopBar back="/profile" title="Food Wrapped" kicker="Eure Rückblicke" />
      {periods.length === 0 ? (
        <Empty art="🎞️" title="Noch kein Rückblick" text="Sobald ihr Gerichte getestet habt, entsteht hier euer persönliches Food Wrapped." />
      ) : (
        <div className="stack-s">
          {periods.map((p, i) => (
            <button key={p} className="card tappable row" style={{ textAlign: 'left', padding: 16, background: p.length === 4 ? 'linear-gradient(135deg, #3a2a21, #17100c)' : undefined, color: p.length === 4 ? '#f8eee3' : undefined, animationDelay: `${i * 0.04}s` }} onClick={() => navigate(`/profile/wrapped?p=${p}`)}>
              <span style={{ fontSize: 28 }}>{p.length === 4 ? '🏆' : '🎞️'}</span>
              <div className="grow"><div style={{ fontWeight: 800 }}>{periodLabel(p)}</div><div className="small" style={{ opacity: 0.7 }}>{all.filter(x => !x.entry.demo && x.entry.date.startsWith(p)).length} Gerichte</div></div>
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const STORY_MS = 5200;
const THEME_BG: Record<WrappedCard['theme'], string> = {
  terracotta: 'linear-gradient(160deg, #d2694a, #a9472b)', olive: 'linear-gradient(160deg, #8d9b57, #5c6a35)', orange: 'linear-gradient(160deg, #f2a54f, #d0702a)',
  espresso: 'linear-gradient(160deg, #3a2a21, #120c09)', cream: 'linear-gradient(160deg, #fbf3e6, #ecd6bd)',
};

function StoryViewer({ cards, period, onClose }: { cards: WrappedCard[]; period: string; onClose: () => void }) {
  const s = useAppState();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const raf = useRef(0);
  const card = cards[i]!;
  const dark = card.theme !== 'cream';

  useEffect(() => {
    setProgress(0);
    let start = performance.now();
    let acc = 0;
    const step = (t: number) => {
      if (paused) {
        start = t - acc;
      } else {
        acc = t - start;
        const p = Math.min(1, acc / STORY_MS);
        setProgress(p);
        if (p >= 1) {
          if (i < cards.length - 1) setI(i + 1);
          return;
        }
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [i, paused, cards.length]);

  async function exportCard() {
    setBusy(true);
    try {
      const photo = card.photoId && s.duo ? await imageAsBlob(s.duo.id, card.photoId) : null;
      const blob = await renderCard({ theme: card.theme, photo, kicker: `Wrapped · ${periodLabel(period)}`, title: card.title, big: card.big, sub: [card.kicker, card.sub].filter(Boolean).join(' – '), lines: card.lines });
      const r = await shareOrDownload(blob, `food-duo-wrapped-${period}-${card.id}.png`, 'Food Wrapped');
      if (r === 'downloaded') toast('Karte gespeichert', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Portal>
      <div className="story" style={{ background: THEME_BG[card.theme], color: dark ? '#fff8f0' : '#2b211b' }}>
        <div className="story-bars">{cards.map((c, k) => <i key={c.id}><b style={{ transform: `scaleX(${k < i ? 1 : k === i ? progress : 0})` }} /></i>)}</div>
        <div style={{ position: 'absolute', top: 'calc(var(--safe-top) + 24px)', right: 14, zIndex: 4, display: 'flex', gap: 8 }}>
          <button className="icon-btn on-photo" onClick={exportCard} aria-label="Karte als Bild exportieren" disabled={busy}><Download size={19} /></button>
          <button className="icon-btn on-photo" onClick={onClose} aria-label="Schließen"><X size={20} /></button>
        </div>
        <div
          style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 2fr', zIndex: 2 }}
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerLeave={() => setPaused(false)}
        >
          <button aria-label="Zurück" onClick={() => { haptic(); setI(Math.max(0, i - 1)); }} />
          <button aria-label="Weiter" onClick={() => { haptic(); if (i < cards.length - 1) setI(i + 1); else onClose(); }} />
        </div>
        <div key={card.id} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'calc(var(--safe-top) + 70px) 28px calc(var(--safe-bottom) + 40px)', gap: 14, position: 'relative', zIndex: 1, pointerEvents: 'none' }}>
          <div className="kicker fade-up" style={{ color: 'inherit', opacity: 0.75 }}>{card.kicker}</div>
          {card.photoId && <Cover duoId={s.duo?.id} photoId={card.photoId} title={card.title} variant="full" className="fade-up delay-1" style={{ height: '34vh', borderRadius: 28, boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }} />}
          <h1 className="fade-up delay-1" style={{ fontSize: 40, color: 'inherit' }}>{card.title}</h1>
          {card.big && <div className="big-num fade-up delay-2" style={{ fontSize: card.photoId ? 72 : 112, lineHeight: 1, color: dark ? '#ffd9a8' : 'var(--terracotta)' }}>{card.big}</div>}
          {card.sub && <p className="fade-up delay-3" style={{ fontSize: 18, fontWeight: 600, opacity: 0.85 }}>{card.sub}</p>}
          {card.lines?.map((l, k) => <div key={l} className={`fade-up delay-${Math.min(6, 3 + k)}`} style={{ fontSize: 18, fontWeight: 700 }}>{l}</div>)}
        </div>
      </div>
    </Portal>
  );
}

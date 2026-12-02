// Startseite: Begrüßung, Duo-Kennzahlen, Champion, offene Bewertungen, Verlauf, Planung, Challenges, Zufallsvorschlag.
import { ArrowRight, CalendarDays, Dices, Plus, RefreshCw, Scale, Sparkles, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { currentChallenges } from '../core/achievements';
import { BUCKET_STATUS_LABEL } from '../core/model';
import { formatScore, scoreTier } from '../core/scoring';
import { formatDate, formatEuro, overview } from '../core/stats';
import { useAppState, useMe } from '../data/store';
import { greeting, useCriteria, useScored } from '../app/derived';
import { navigate } from '../app/router';
import { Avatar, Cover, Empty, ScoreRing } from '../ui/components';
import { InviteCard } from './Onboarding';
import { PhotoCard, useRevealSeen } from './shared';

export function HomeScreen() {
  const s = useAppState();
  const { uid, member, partner } = useMe();
  const criteria = useCriteria();
  const { all, active, partner: partnerUid } = useScored();
  const seen = useRevealSeen(uid);
  const o = useMemo(() => overview(all, uid, partnerUid, criteria), [all, uid, partnerUid, criteria]);
  const challenges = useMemo(() => (s.duo ? currentChallenges(all, s.duo.id) : []), [all, s.duo]);
  const [seed, setSeed] = useState(() => Math.random());

  const toReveal = active.filter(x => x.result.state === 'revealed' && !seen.has(x.entry.id));
  const needMine = active.filter(x => x.result.state === 'needMine' || (x.result.state === 'unrated' && x.entry.createdAt > 0));
  const waiting = active.filter(x => x.result.state === 'waitingPartner' || x.result.state === 'revealPending');
  const recent = active.slice(0, 8);
  const planned = s.bucket
    .filter(b => (b.status === 'planned' || b.status === 'bought') && !b.entryId)
    .sort((a, b) => (a.plannedDate ?? '9999').localeCompare(b.plannedDate ?? '9999'));
  const ideas = s.bucket.filter(b => !b.entryId && b.status !== 'tried' && b.status !== 'rated');
  const suggestion = ideas.length ? ideas[Math.floor(seed * ideas.length) % ideas.length] : null;
  const best = o.best;
  const solo = (s.duo?.members.length ?? 0) < 2;

  return (
    <div className="page stack-l">
      <header className="row-between">
        <div className="grow">
          <div className="kicker">{s.duo?.name}</div>
          <h1 style={{ marginTop: 4 }}>{greeting()}, {member?.displayName ?? 'du'}</h1>
        </div>
        <button className="avatar-pair" onClick={() => navigate('/profile')} aria-label="Profil">
          <Avatar member={member} size={44} />
          {partner && <Avatar member={partner} size={44} />}
        </button>
      </header>

      {s.duo?.pendingCriteria && s.duo.pendingCriteria.by !== uid && (
        <button className="banner accent" onClick={() => navigate('/settings/weights')}>
          <Scale size={18} /> <span className="grow" style={{ textAlign: 'left' }}>{partner?.displayName ?? 'Dein Partner'} schlägt neue Gewichtungen vor.</span> <ArrowRight size={16} />
        </button>
      )}

      {/* Kennzahlen-Held */}
      <section
        className="card"
        style={{
          padding: 20,
          background: 'linear-gradient(140deg, var(--terracotta) 0%, color-mix(in srgb, var(--terracotta) 55%, var(--orange)) 100%)',
          color: 'var(--on-accent)',
          boxShadow: '0 18px 40px color-mix(in srgb, var(--terracotta) 30%, transparent)',
        }}
      >
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="kicker" style={{ color: 'inherit', opacity: 0.8 }}>Gemeinsam getestet</div>
            <div className="big-num" style={{ fontSize: 64, lineHeight: 1, marginTop: 6 }}>{o.tested}</div>
            <div style={{ fontWeight: 700, opacity: 0.9 }}>Food-Trends</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.16)', borderRadius: '50%', padding: 6 }}>
            <ScoreRing value={o.avgScore} size={104} stroke={9} label="Ø Bewertung" color="#fff7ec" />
          </div>
        </div>
        <div className="row mt" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="pill glass">{formatEuro(o.totalSpend)} investiert</span>
          {o.agreement != null && <span className="pill glass">{o.agreement} % Geschmacks-Match</span>}
          {needMine.length > 0 && <span className="pill glass">{needMine.length} offen</span>}
        </div>
      </section>

      {solo && <InviteCard compact />}

      {toReveal.length > 0 && (
        <section className="stack-s">
          <div className="section-title"><h2>Enthüllung bereit ✨</h2></div>
          {toReveal.slice(0, 3).map(x => (
            <button key={x.entry.id} className="card tappable row" onClick={() => navigate(`/entry/${x.entry.id}/reveal`)} style={{ textAlign: 'left', background: 'color-mix(in srgb, var(--orange) 14%, var(--surface))' }}>
              <span style={{ fontSize: 30 }}>🎁</span>
              <div className="grow"><div style={{ fontWeight: 800 }}>{x.entry.title}</div><div className="small muted">Ihr habt beide bewertet – wer hatte recht?</div></div>
              <ArrowRight size={18} />
            </button>
          ))}
        </section>
      )}

      {(needMine.length > 0 || waiting.length > 0) && (
        <section>
          <div className="section-title"><h2>Offene Bewertungen</h2><span className="small muted">{needMine.length + waiting.length}</span></div>
          <div className="hscroll">
            {[...needMine, ...waiting].slice(0, 10).map(x => (
              <PhotoCard key={x.entry.id} s={x} height={210} width={170} kicker={x.result.state === 'needMine' ? 'Du bist dran' : x.result.state === 'unrated' ? 'Neu' : 'Partner fehlt'} />
            ))}
          </div>
        </section>
      )}

      {best && best.score != null && (
        <section>
          <div className="section-title"><h2>Euer Champion</h2><button className="link-btn" onClick={() => navigate('/library/ranking')}>Ranking</button></div>
          <PhotoCard s={best} height={330} kicker={`🏆 ${scoreTier(best.score).label}`} />
        </section>
      )}

      {recent.length > 0 ? (
        <section>
          <div className="section-title"><h2>Zuletzt getestet</h2><button className="link-btn" onClick={() => navigate('/library')}>Alle</button></div>
          <div className="hscroll">
            {recent.map(x => <PhotoCard key={x.entry.id} s={x} height={230} width={190} />)}
          </div>
        </section>
      ) : (
        <Empty
          art="🍳"
          title="Euer Food-Tagebuch ist noch leer"
          text="Legt euren ersten Food-Trend an – mit Fotos, Rezept und Kosten. Danach bewertet ihr blind."
          action={<button className="btn primary" onClick={() => navigate('/new')}><Plus size={18} /> Ersten Eintrag anlegen</button>}
        />
      )}

      {s.duo?.prefs.challenges !== false && challenges.length > 0 && (
        <section>
          <div className="section-title"><h2>Eure Challenges</h2><span className="small muted">freiwillig</span></div>
          <div className="grid-2">
            {challenges.map(c => (
              <div key={c.period} className="card stack-s" style={{ background: c.done ? 'color-mix(in srgb, var(--olive) 16%, var(--surface))' : undefined }}>
                <div className="row-between"><span style={{ fontSize: 28 }}>{c.def.emoji}</span><span className="pill">{c.period === 'week' ? 'Woche' : 'Monat'}</span></div>
                <div style={{ fontWeight: 800 }}>{c.def.title}</div>
                <div className="small muted">{c.def.description}</div>
                <div className="bar mt-s"><i style={{ width: `${(c.progress / c.def.target) * 100}%`, background: c.done ? 'var(--olive)' : undefined }} /></div>
                <div className="tiny muted">{c.done ? 'Geschafft! 🎉' : `${c.progress} / ${c.def.target}`}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {planned.length > 0 && (
        <section>
          <div className="section-title"><h2>Geplant</h2><button className="link-btn" onClick={() => navigate('/discover')}>Bucketlist</button></div>
          <div className="stack-s">
            {planned.slice(0, 4).map(b => (
              <button key={b.id} className="card tappable row" style={{ padding: 10, textAlign: 'left' }} onClick={() => navigate(`/bucket/${b.id}`)}>
                <Cover duoId={s.duo?.id} photoId={b.photoId} title={b.title} category={b.category} style={{ width: 56, height: 56, borderRadius: 14, flexShrink: 0 }} />
                <div className="grow">
                  <div style={{ fontWeight: 800 }} className="ellipsis">{b.title}</div>
                  <div className="tiny muted row" style={{ gap: 6, marginTop: 3 }}>
                    <CalendarDays size={12} /> {b.plannedDate ? formatDate(b.plannedDate, { weekday: 'short', day: 'numeric', month: 'short' }) : 'ohne Datum'} · {BUCKET_STATUS_LABEL[b.status]}
                  </div>
                </div>
                <ArrowRight size={16} className="muted" />
              </button>
            ))}
          </div>
        </section>
      )}

      {suggestion && (
        <section className="card stack" style={{ background: 'color-mix(in srgb, var(--olive) 12%, var(--surface))' }}>
          <div className="row-between">
            <div className="row"><Sparkles size={18} color="var(--olive)" /><span className="kicker" style={{ color: 'var(--olive-2)' }}>Wie wäre es mit …</span></div>
            <button className="icon-btn ghost" aria-label="Neuer Vorschlag" onClick={() => setSeed(Math.random())}><RefreshCw size={18} /></button>
          </div>
          <div className="row" key={suggestion.id}>
            <Cover duoId={s.duo?.id} photoId={suggestion.photoId} title={suggestion.title} category={suggestion.category} style={{ width: 76, height: 76, borderRadius: 18, flexShrink: 0 }} />
            <div className="grow fade-up">
              <h3>{suggestion.title}</h3>
              <div className="small muted mt-s">{[suggestion.category, suggestion.estCost != null ? `ca. ${formatEuro(suggestion.estCost)}` : null].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div className="row">
            <button className="btn olive small grow" onClick={() => navigate(`/bucket/${suggestion.id}`)}>Ansehen</button>
            <button className="btn outline small grow" onClick={() => navigate('/discover/roulette')}><Dices size={16} /> Roulette</button>
          </div>
        </section>
      )}

      {o.tested > 0 && (
        <button className="card tappable row" onClick={() => navigate('/profile/wrapped')} style={{ textAlign: 'left' }}>
          <Trophy size={22} color="var(--gold)" />
          <div className="grow"><div style={{ fontWeight: 800 }}>Euer Food Wrapped</div><div className="small muted">Monats- und Jahresrückblick als Story · Ø {formatScore(o.avgScore)}</div></div>
          <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}

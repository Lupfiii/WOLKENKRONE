// Blind-Bewertung und animierte Enthüllung.
import { Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { personalScore, scoreTier, weightPercents } from '../core/scoring';
import { friendlyError, revealIfReady, submitRating } from '../data/repo';
import { useMe } from '../data/store';
import { useCriteria, useScored } from '../app/derived';
import { goBack, navigate } from '../app/router';
import { AnimatedScore, Avatar, Empty, ScoreRing, TopBar, fireConfetti } from '../ui/components';
import { haptic, sound } from '../ui/feedback';
import { toast } from '../ui/toast';
import { ResultsBlock } from './EntryDetail';
import { markRevealSeen } from './shared';

export function RateScreen({ id }: { id: string }) {
  const { uid, partner } = useMe();
  const criteria = useCriteria();
  const { all } = useScored();
  const sc = all.find(x => x.entry.id === id);
  const existing = sc?.result.mine;
  const [scores, setScores] = useState<Record<string, number>>(() => existing?.scores ?? Object.fromEntries(criteria.map(c => [c.id, 5])));
  const [touched, setTouched] = useState<Set<string>>(() => new Set(existing ? Object.keys(existing.scores) : []));
  const [verdict, setVerdict] = useState(existing?.verdict ?? '');
  const pct = useMemo(() => weightPercents(criteria), [criteria]);
  const preview = useMemo(() => personalScore(Object.fromEntries(Object.entries(scores).filter(([k]) => touched.has(k))), criteria), [scores, touched, criteria]);

  if (!sc) return <div className="page no-nav"><Empty art="🔍" title="Eintrag nicht gefunden" /></div>;
  if (existing?.revealed) {
    return (
      <div className="page no-nav">
        <TopBar back={`/entry/${id}`} title="Bewertung" />
        <Empty art="🔒" title="Bewertung ist fest" text="Nach der Enthüllung lassen sich die Punkte nicht mehr ändern – das Fazit schon." action={<button className="btn" onClick={() => navigate(`/entry/${id}`, { replace: true })}>Zum Gericht</button>} />
      </div>
    );
  }

  function submit() {
    if (touched.size === 0) return toast('Bewege mindestens einen Regler.', 'info');
    try {
      const chosen = Object.fromEntries(Object.entries(scores).filter(([k]) => touched.has(k)));
      submitRating(id, chosen, verdict);
      haptic('success');
      const partnerDone = sc!.entry.ratedBy.some(u => u !== uid);
      if (partnerDone) navigate(`/entry/${id}/reveal`, { replace: true });
      else {
        toast(partner ? `Gespeichert! ${partner.displayName} sieht deine Punkte erst nach der eigenen Bewertung.` : 'Bewertung gespeichert.', 'success', 4200);
        navigate(`/entry/${id}`, { replace: true });
      }
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  }

  return (
    <div className="page no-nav">
      <TopBar back={`/entry/${id}`} kicker="Blind Rating" title={sc.entry.title} />
      <div className="banner mt-s" style={{ marginBottom: 18 }}>
        <Lock size={17} /> <span className="small">Deine Punkte bleiben für {partner?.displayName ?? 'deinen Partner'} verborgen, bis ihr beide abgegeben habt.</span>
      </div>
      <div className="row" style={{ justifyContent: 'center', marginBottom: 18 }}>
        <ScoreRing value={preview} size={130} stroke={11} ms={300} label={preview != null ? scoreTier(preview).label : 'Regler bewegen'} />
      </div>
      <div className="stack">
        {criteria.map(c => {
          const v = scores[c.id] ?? 5;
          const on = touched.has(c.id);
          return (
            <div key={c.id} className="slider-row" style={{ opacity: on ? 1 : 0.8 }}>
              <div className="row-between">
                <strong>{c.emoji} {c.label}</strong>
                <span className="big-num" style={{ fontSize: 22, color: on ? 'var(--text)' : 'var(--muted)' }}>{on ? v.toLocaleString('de-DE') : '–'}</span>
              </div>
              <input
                className="range"
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={v}
                aria-label={c.label}
                style={{ ['--fill' as string]: `${v * 10}%` }}
                onChange={e => {
                  const nv = Number(e.target.value);
                  if (Math.round(nv) !== Math.round(v)) haptic();
                  setScores(s => ({ ...s, [c.id]: nv }));
                  setTouched(t => new Set(t).add(c.id));
                }}
                onPointerDown={() => setTouched(t => new Set(t).add(c.id))}
              />
              <div className="row-between tiny muted"><span>{c.hintLow}</span><span>{Math.round(pct[c.id] ?? 0)} % Gewicht</span><span>{c.hintHigh}</span></div>
            </div>
          );
        })}
        <label className="field">
          <span>Kurzes Fazit (optional)</span>
          <textarea className="textarea" value={verdict} maxLength={600} onChange={e => setVerdict(e.target.value)} placeholder="Was bleibt hängen?" />
        </label>
        <button className="btn primary block" onClick={submit}>{existing ? 'Bewertung aktualisieren' : 'Bewertung abgeben'}</button>
      </div>
    </div>
  );
}

export function RevealScreen({ id }: { id: string }) {
  const { uid, member, partner, partnerUid } = useMe();
  const criteria = useCriteria();
  const { all } = useScored();
  const sc = all.find(x => x.entry.id === id);
  const [opened, setOpened] = useState(false);
  const state = sc?.result.state;

  useEffect(() => {
    if (state === 'revealPending' || state === 'waitingPartner') revealIfReady();
  }, [state, sc?.entry.updatedAt]);

  useEffect(() => {
    if (!opened || state !== 'revealed' || !sc) return;
    markRevealSeen(uid, id);
    const v = sc.result.duo ?? 0;
    const t = setTimeout(() => {
      sound.reveal();
      haptic('success');
      if (v >= 8) {
        fireConfetti(v >= 9.95 ? 3 : v >= 9 ? 2 : 1);
        sound.win();
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [opened, state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sc) return <div className="page no-nav"><Empty art="🔍" title="Eintrag nicht gefunden" /></div>;

  if (state !== 'revealed') {
    return (
      <div className="reveal-stage">
        <div className="envelope">⏳</div>
        <h2>{state === 'waitingPartner' ? `Warte auf ${partner?.displayName ?? 'deinen Partner'} …` : 'Enthüllung wird vorbereitet …'}</h2>
        <p className="muted" style={{ maxWidth: 300 }}>{state === 'waitingPartner' ? 'Sobald beide bewertet haben, geht es hier automatisch weiter.' : 'Einen Moment – die Bewertungen werden serverseitig freigegeben.'}</p>
        <button className="btn ghost" onClick={() => goBack(`/entry/${id}`)}>Später ansehen</button>
      </div>
    );
  }

  if (!opened) {
    return (
      <div className="reveal-stage" onClick={() => { haptic('medium'); sound.pop(); setOpened(true); }} role="button" aria-label="Enthüllen">
        <div className="kicker">{sc.entry.title}</div>
        <div className="envelope">🎁</div>
        <h1>Bereit für die Wahrheit?</h1>
        <div className="row" style={{ gap: 0 }}>
          <Avatar member={member} size={54} />
          <Avatar member={partner} size={54} style={{ marginLeft: -14 }} />
        </div>
        <p className="muted">Ihr habt beide blind bewertet.</p>
        <button className="btn primary" style={{ minWidth: 220 }}>Tippen zum Enthüllen</button>
      </div>
    );
  }

  return (
    <div className="page no-nav">
      <TopBar back={() => navigate(`/entry/${id}`, { replace: true })} kicker="Enthüllung" title={sc.entry.title} />
      <div className="row fade-up" style={{ justifyContent: 'space-around', marginBottom: 18 }}>
        {[{ m: member, v: sc.result.personal[uid] }, { m: partner, v: partnerUid ? sc.result.personal[partnerUid] : undefined }].map((p, i) => (
          <div key={i} className={`stack-s fade-up delay-${i + 1}`} style={{ alignItems: 'center' }}>
            <Avatar member={p.m} size={58} />
            <AnimatedScore value={p.v ?? 0} ms={1100} className="big-num" style={{ fontSize: 34 }} />
            <span className="small muted">{p.m?.displayName}</span>
          </div>
        ))}
      </div>
      {partnerUid && <ResultsBlock sc={sc} criteria={criteria} uid={uid} partnerUid={partnerUid} me={member} partner={partner} animate />}
      <button className="btn primary block mt-l fade-up delay-6" onClick={() => navigate(`/entry/${id}`, { replace: true })}>Zum Gericht</button>
    </div>
  );
}

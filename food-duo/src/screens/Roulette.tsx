// Food Roulette: Filter wählen, Rad drehen, Ergebnis direkt planen oder kochen.
import { CalendarPlus, ChefHat, RotateCw, ShoppingCart, Volume2, VolumeX } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { pickRandom, rouletteCandidates, type RouletteCandidate, type RouletteFilter, type RouletteMode } from '../core/misc';
import { formatScore } from '../core/scoring';
import { recipeToShopping } from '../core/shopping';
import { formatEuro, formatMinutes } from '../core/stats';
import { addToShopping, friendlyError, patchBucket } from '../data/repo';
import { useAppState } from '../data/store';
import { useCategories, useScored } from '../app/derived';
import { navigate } from '../app/router';
import { Cover, Empty, Segmented, TopBar, fireConfetti } from '../ui/components';
import { getPrefs, haptic, setPrefs, sound } from '../ui/feedback';
import { toast } from '../ui/toast';
import { DiscoverTabs } from './Discover';

const COLORS = ['#c65d3b', '#e8913a', '#75844a', '#d9a25a', '#a94a2c', '#8d9b57'];
const SPIN_MS = 4600;

export function RouletteScreen() {
  const s = useAppState();
  const { all, me } = useScored();
  const categories = useCategories();
  const [filter, setFilter] = useState<RouletteFilter>({ maxBudget: null, maxMinutes: null, category: null, mode: 'untested' });
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<RouletteCandidate | null>(null);
  const [wheel, setWheel] = useState<RouletteCandidate[]>([]);
  const [soundOn, setSoundOn] = useState(getPrefs().sounds);
  const tickTimer = useRef<number | null>(null);

  const candidates = useMemo(() => rouletteCandidates(filter, s.bucket, all, me), [filter, s.bucket, all, me]);
  const shown = wheel.length ? wheel : candidates.slice(0, 10);

  function spin() {
    const winner = pickRandom(candidates);
    if (!winner || spinning) return;
    // Bis zu 10 Felder: Gewinner + zufällige weitere Kandidaten
    const others = candidates.filter(c => c !== winner).sort(() => Math.random() - 0.5).slice(0, 9);
    const segs = [winner, ...others].sort(() => Math.random() - 0.5);
    const idx = segs.indexOf(winner);
    const seg = 360 / segs.length;
    // Zeiger oben (0°): Segment idx muss nach der Drehung oben stehen
    const target = 360 * 6 + (360 - (idx * seg + seg / 2)) + (Math.random() - 0.5) * seg * 0.6;
    setWheel(segs);
    setResult(null);
    setSpinning(true);
    haptic('medium');
    const base = angle - (angle % 360);
    requestAnimationFrame(() => setAngle(base + target));
    // Ticks, die langsamer werden
    let t = 0;
    const tick = (delay: number) => {
      tickTimer.current = window.setTimeout(() => {
        sound.tick();
        if (t % 3 === 0) haptic();
        t++;
        if (delay < 420) tick(delay * 1.13);
      }, delay);
    };
    tick(45);
    window.setTimeout(() => {
      if (tickTimer.current) clearTimeout(tickTimer.current);
      setSpinning(false);
      setResult(winner);
      haptic('success');
      sound.win();
      fireConfetti(1);
    }, SPIN_MS + 80);
  }

  const seg = shown.length ? 360 / shown.length : 360;
  const r = 150;
  const path = (i: number) => {
    if (shown.length === 1) return `M ${r} ${r} m -${r} 0 a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 -${2 * r} 0`;
    const a0 = ((i * seg - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
    const large = seg > 180 ? 1 : 0;
    return `M ${r} ${r} L ${r + r * Math.cos(a0)} ${r + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${r + r * Math.cos(a1)} ${r + r * Math.sin(a1)} Z`;
  };

  return (
    <div className="page">
      <TopBar title="Food Roulette" kicker="Lasst den Zufall entscheiden" right={
        <button className="icon-btn" aria-label={soundOn ? 'Ton aus' : 'Ton an'} onClick={() => { setPrefs({ sounds: !soundOn }); setSoundOn(!soundOn); }}>{soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
      } />
      <DiscoverTabs active="roulette" />
      <div className="stack-l">
        <div className="stack">
          <Segmented<RouletteMode> value={filter.mode} onChange={mode => { setFilter({ ...filter, mode }); setWheel([]); setResult(null); }} options={[
            { value: 'untested', label: 'Ungetestet' }, { value: 'favorites', label: 'Favoriten' }, { value: 'all', label: 'Alle' },
          ]} />
          <div className="chips">
            {[null, 5, 10, 20, 40].map(v => <button key={String(v)} className={`chip${filter.maxBudget === v ? ' on' : ''}`} onClick={() => { setFilter({ ...filter, maxBudget: v }); setWheel([]); }}>{v == null ? 'Budget egal' : `bis ${formatEuro(v)}`}</button>)}
          </div>
          <div className="chips">
            {[null, 15, 30, 60].map(v => <button key={String(v)} className={`chip${filter.maxMinutes === v ? ' on' : ''}`} onClick={() => { setFilter({ ...filter, maxMinutes: v }); setWheel([]); }}>{v == null ? 'Zeit egal' : `bis ${v} Min.`}</button>)}
          </div>
          <div className="chips">
            <button className={`chip${!filter.category ? ' on' : ''}`} onClick={() => { setFilter({ ...filter, category: null }); setWheel([]); }}>Alle Kategorien</button>
            {categories.map(c => <button key={c} className={`chip${filter.category === c ? ' on' : ''}`} onClick={() => { setFilter({ ...filter, category: c }); setWheel([]); }}>{c}</button>)}
          </div>
        </div>

        {candidates.length === 0 ? (
          <Empty art="🎲" title="Keine passenden Gerichte" text={filter.mode === 'untested' ? 'Füllt eure Bucketlist oder lockert die Filter.' : 'Lockert die Filter oder bewertet mehr Gerichte.'} />
        ) : (
          <>
            <div className="wheel-wrap">
              <svg className="wheel-pointer" width="34" height="40" viewBox="0 0 34 40" aria-hidden><path d="M17 40L2 8a15 15 0 0 1 30 0z" fill="var(--text)" /><circle cx="17" cy="12" r="5" fill="var(--bg)" /></svg>
              <svg viewBox="0 0 300 300" width="100%" height="100%" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.12, 1)` : 'none', filter: 'drop-shadow(0 18px 30px rgba(60,35,20,0.25))' }} role="img" aria-label="Roulette-Rad">
                {shown.map((c, i) => {
                  const mid = ((i + 0.5) * seg - 90) * (Math.PI / 180);
                  const label = c.title.length > 16 ? `${c.title.slice(0, 15)}…` : c.title;
                  return (
                    <g key={`${c.kind}-${c.id}`}>
                      <path d={path(i)} fill={COLORS[i % COLORS.length]} stroke="var(--bg)" strokeWidth="2" />
                      <text x={r + Math.cos(mid) * r * 0.6} y={r + Math.sin(mid) * r * 0.6} fill="#fff8f0" fontSize={shown.length > 7 ? 10.5 : 13} fontWeight="800" textAnchor="middle" dominantBaseline="middle"
                        transform={`rotate(${(i + 0.5) * seg} ${r + Math.cos(mid) * r * 0.6} ${r + Math.sin(mid) * r * 0.6})`} style={{ fontFamily: 'var(--font-body)' }}>
                        {label}
                      </text>
                    </g>
                  );
                })}
                <circle cx={r} cy={r} r="30" fill="var(--bg)" />
                <circle cx={r} cy={r} r="22" fill="var(--terracotta)" />
              </svg>
            </div>
            <p className="center small muted">{candidates.length} passende {candidates.length === 1 ? 'Idee' : 'Ideen'}</p>
            <button className="btn primary block" onClick={spin} disabled={spinning}><RotateCw size={18} /> {spinning ? 'Dreht …' : result ? 'Nochmal drehen' : 'Drehen!'}</button>
          </>
        )}

        {result && !spinning && <ResultCard c={result} />}
      </div>
    </div>
  );
}

function ResultCard({ c }: { c: RouletteCandidate }) {
  const s = useAppState();
  const bucket = c.kind === 'bucket' ? s.bucket.find(b => b.id === c.id) : undefined;
  const entry = c.kind === 'entry' ? s.entries.find(e => e.id === c.id) : undefined;
  return (
    <div className="card stack" style={{ animation: 'pop-in 0.5s var(--spring) both' }}>
      <div className="kicker">Heute gibt es …</div>
      <div className="row">
        <Cover duoId={s.duo?.id} photoId={c.photoId} title={c.title} category={c.category} style={{ width: 84, height: 84, borderRadius: 20, flexShrink: 0 }} />
        <div className="grow">
          <h2>{c.title}</h2>
          <div className="small muted mt-s">{[c.category, c.cost != null ? formatEuro(c.cost) : null, c.minutes != null ? formatMinutes(c.minutes) : null, c.score != null ? `★ ${formatScore(c.score)}` : null].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      {bucket && (
        <div className="row wrap">
          <button className="btn primary grow small" onClick={() => navigate(`/new?fromBucket=${bucket.id}&roulette=1`)}><ChefHat size={16} /> Jetzt kochen</button>
          <button className="btn outline grow small" onClick={() => { patchBucket(bucket.id, { status: 'planned', plannedDate: bucket.plannedDate ?? new Date().toISOString().slice(0, 10) }); toast('Geplant!', 'success'); }}><CalendarPlus size={16} /> Planen</button>
        </div>
      )}
      {entry && (
        <div className="row wrap">
          <button className="btn primary grow small" onClick={() => navigate(`/entry/${entry.id}`)}>Rezept ansehen</button>
          {entry.ingredients.length > 0 && (
            <button className="btn outline grow small" onClick={async () => {
              try {
                const n = await addToShopping(recipeToShopping(entry, entry.servings));
                toast(`${n} Positionen auf der Einkaufsliste`, 'success');
              } catch (e) {
                toast(friendlyError(e), 'error');
              }
            }}><ShoppingCart size={16} /> Einkaufen</button>
          )}
        </div>
      )}
    </div>
  );
}

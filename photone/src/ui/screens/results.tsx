// Ergebnisbildschirm: hochzählende Punkte, Sterne nacheinander, Bewertungsbalken, Timing-Grafik, XP & Level.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { levelFromXp } from '../../core/progression';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { formatScore } from '../../game/renderer';
import { LevelRing, TopBar } from '../components';
import { Icon, STAR_PATH } from '../icons';
import { nav, setPalette, sfx, store, toast, ui, type ResultParams } from '../store';
import type { HitSample } from '../../core/session';

export function ResultsScreen({ params }: { params?: unknown }): JSX.Element {
  const { results: r, play, outcome } = params as ResultParams;
  const [shown, setShown] = useState(0);
  const [stars, setStars] = useState(0);
  const [barsOn, setBarsOn] = useState(false);
  const save = store.state.save;
  const lvAfter = levelFromXp(save.profile.xp);
  useEffect(() => {
    setPalette(play.entry.palette);
    const start = performance.now();
    const dur = 1400;
    let raf = 0;
    const step = (now: number): void => {
      const k = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(r.score * e));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const timers: number[] = [];
    timers.push(window.setTimeout(() => setBarsOn(true), 300));
    for (let i = 1; i <= r.stars; i++) {
      timers.push(window.setTimeout(() => {
        setStars(i);
        sfx.play('star', { volume: 0.55, rate: 1 + i * 0.06 });
      }, 1300 + i * 260));
    }
    if (outcome?.newRecord) timers.push(window.setTimeout(() => sfx.play('record', { volume: 0.7 }), 1300 + r.stars * 260 + 300));
    if (outcome && outcome.levelAfter > outcome.levelBefore) {
      timers.push(window.setTimeout(() => {
        sfx.play('levelUp', { volume: 0.7 });
        toast(`Level ${outcome.levelAfter}!`, 'Neue Inhalte freigeschaltet.', 'level', 3200);
        const fresh = store.state.builtin.filter(e => e.unlockLevel > outcome.levelBefore && e.unlockLevel <= outcome.levelAfter);
        for (const e of fresh) {
          sfx.play('unlock', { volume: 0.6 });
          toast(`Neuer Song: ${e.title}`, `${e.artist} · ${e.genre}`, 'music', 3200);
        }
      }, 2400 + r.stars * 260));
    }
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, []);
  const total = r.counts.perfectPlus + r.counts.perfect + r.counts.good + r.counts.miss || 1;
  const rank = r.failed ? 'GESCHEITERT' : r.allPerfectPlus ? 'PRISM PERFECT' : r.allPerfect ? 'ALL PERFECT' : r.fullCombo ? 'FULL COMBO' : 'GESCHAFFT';
  const offsetHint = !r.failed && Math.abs(r.meanOffsetMs) > 16 && r.counts.perfectPlus + r.counts.perfect + r.counts.good > 30 && !play.autoplay;
  const applyOffset = (): void => {
    const delta = Math.round(r.meanOffsetMs);
    store.updateSave(s => {
      s.settings.audioOffsetMs = Math.max(-300, Math.min(500, s.settings.audioOffsetMs + delta));
    }, true);
    ui('uiSelect');
    toast('Offset angepasst', `Neuer Audio-Offset: ${store.state.save.settings.audioOffsetMs} ms`, 'tune');
  };
  const retry = (): void => {
    ui('uiSelect');
    nav.replace('play', { ...play });
  };
  const done = (): void => {
    ui('uiBack');
    nav.back();
  };
  return (
    <>
      <TopBar title={play.mode === 'training' ? 'Training' : play.mode === 'flow' ? 'Flow' : 'Ergebnis'} onBack={done} />
      <div class="result-head">
        <div class="result-rank" style={{ color: r.failed ? 'var(--red)' : undefined }}>{rank}</div>
        <div class="result-score mono">{formatScore(shown)}</div>
        <div class="muted" style={{ fontSize: '14px' }}>
          {play.entry.title} · {play.mode === 'flow' ? 'Flow' : DIFFICULTY_LABEL[r.difficulty]}
          {play.autoplay ? ' · Demo' : ''}
        </div>
        <div class="result-stars" aria-label={`${r.stars} Sterne`}>
          {[1, 2, 3, 4, 5].map(i => (
            <svg viewBox="0 0 24 24" key={i}>
              <path d={STAR_PATH} class={`s${i <= stars ? ' on' : ''}`} />
            </svg>
          ))}
        </div>
        {outcome?.newRecord && <div class="new-record">NEUER REKORD</div>}
      </div>

      <div class="glass card" style={{ marginTop: '14px' }}>
        <JudgeRow label="PERFECT+" n={r.counts.perfectPlus} total={total} color="linear-gradient(90deg,#5ff3ff,#b08bff,#ff7ae0,#ffd36e)" on={barsOn} />
        <JudgeRow label="PERFECT" n={r.counts.perfect} total={total} color="#7cf6ff" on={barsOn} />
        <JudgeRow label="GOOD" n={r.counts.good} total={total} color="#7dffb0" on={barsOn} />
        <JudgeRow label="MISS" n={r.counts.miss} total={total} color="#ff4d6d" on={barsOn} />
      </div>

      <div class="stat-grid" style={{ marginTop: '10px' }}>
        <div class="stat"><b class="mono">{(r.accuracy * 100).toFixed(2)}%</b><small>Genauigkeit</small></div>
        <div class="stat"><b class="mono">{r.maxCombo}</b><small>Max. Combo</small></div>
        <div class="stat"><b class="mono">{r.holdsCompleted}/{r.holdsTotal}</b><small>Holds</small></div>
        <div class="stat"><b class="mono">{r.swipesHit}/{r.swipesTotal}</b><small>Swipes</small></div>
        <div class="stat"><b class="mono">{r.early}/{r.late}</b><small>Früh/Spät</small></div>
        <div class="stat"><b class="mono">{r.rushCount}</b><small>PHOTON RUSH</small></div>
      </div>

      <div class="section-title">Timing</div>
      <div class="glass card">
        <TimingGraph samples={r.timeline} />
        <div class="row" style={{ justifyContent: 'space-between', fontSize: '12px', marginTop: '6px' }}>
          <span class="muted">Ø {r.meanOffsetMs >= 0 ? '+' : ''}{r.meanOffsetMs.toFixed(1)} ms</span>
          <span class="muted">Streuung ±{r.stdevOffsetMs.toFixed(1)} ms</span>
        </div>
        {offsetHint && (
          <div class="row" style={{ marginTop: '10px', gap: '10px' }}>
            <Icon name="tune" />
            <span style={{ flex: 1, fontSize: '13px' }} class="muted">
              Du triffst im Schnitt {Math.abs(r.meanOffsetMs).toFixed(0)} ms {r.meanOffsetMs > 0 ? 'zu spät' : 'zu früh'}.
            </span>
            <button class="btn" style={{ height: '36px', fontSize: '13px', padding: '0 12px' }} onClick={applyOffset}>Ausgleichen</button>
          </div>
        )}
      </div>

      {outcome && (
        <>
          <div class="section-title">Fortschritt</div>
          <div class="glass card xp-box">
            <LevelRing level={lvAfter.level} frac={lvAfter.into / lvAfter.need} size={54} />
            <div style={{ flex: 1 }}>
              <b class="display" style={{ fontSize: '18px' }}>+{outcome.xp.total} XP</b>
              <div class="dim" style={{ fontSize: '12px' }}>
                Treffer {outcome.xp.base} · Sterne {outcome.xp.stars}
                {outcome.xp.fullCombo ? ` · FC ${outcome.xp.fullCombo}` : ''}
                {outcome.xp.firstClear ? ` · Erstabschluss ${outcome.xp.firstClear}` : ''}
              </div>
              <div class="bar" style={{ marginTop: '8px' }}><i style={{ width: `${(lvAfter.into / lvAfter.need) * 100}%` }} /></div>
            </div>
          </div>
          {outcome.previousBest > 0 && !r.failed && (
            <p class="dim" style={{ fontSize: '12px', textAlign: 'center' }}>
              Bisheriger Bestwert: {formatScore(outcome.previousBest)} ({r.score >= outcome.previousBest ? '+' : ''}{formatScore(r.score - outcome.previousBest)})
            </p>
          )}
        </>
      )}

      <div class="sticky-actions" style={{ marginTop: '18px' }}>
        <button class="btn" style={{ flex: 1 }} onClick={retry}>
          <Icon name="refresh" size={18} /> Nochmal
        </button>
        <button class="btn primary" style={{ flex: 1.4 }} onClick={done}>
          Weiter <Icon name="next" size={18} />
        </button>
      </div>
    </>
  );
}

function JudgeRow({ label, n, total, color, on }: { label: string; n: number; total: number; color: string; on: boolean }): JSX.Element {
  return (
    <div class="judge-row">
      <span class="jl" style={{ color: label === 'MISS' ? '#ff8aa0' : label === 'GOOD' ? '#a8ffcb' : '#e9e4ff' }}>{label}</span>
      <span class="jb">
        <i style={{ width: on ? `${(n / total) * 100}%` : '0%', background: color }} />
      </span>
      <span class="jn mono">{n}</span>
    </div>
  );
}

function TimingGraph({ samples }: { samples: HitSample[] }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth || 320;
    const H = c.clientHeight || 120;
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const range = 0.12;
    const mid = H / 2;
    // Fenster-Bänder
    const band = (w: number, col: string): void => {
      ctx.fillStyle = col;
      const h = (w / range) * (H / 2);
      ctx.fillRect(0, mid - h, W, h * 2);
    };
    band(0.115, 'rgba(125,255,176,0.06)');
    band(0.068, 'rgba(95,243,255,0.08)');
    band(0.032, 'rgba(176,139,255,0.12)');
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, mid - 0.5, W, 1);
    if (!samples.length) return;
    const t0 = samples[0].t;
    const t1 = samples[samples.length - 1].t;
    const span = Math.max(1, t1 - t0);
    for (const s of samples) {
      const x = ((s.t - t0) / span) * (W - 8) + 4;
      if (s.j === 'miss') {
        ctx.fillStyle = 'rgba(255,77,109,0.7)';
        ctx.fillRect(x - 0.5, 4, 1, H - 8);
        continue;
      }
      const y = mid + Math.max(-1, Math.min(1, s.o / range)) * (H / 2 - 4);
      ctx.fillStyle = s.j === 'perfectPlus' ? '#d8c4ff' : s.j === 'perfect' ? '#7cf6ff' : '#7dffb0';
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '10px Outfit Variable, system-ui';
    ctx.fillText('früh', 4, 12);
    ctx.fillText('spät', 4, H - 4);
  }, [samples]);
  return <canvas ref={ref} class="timing-canvas" aria-label="Timing-Verlauf" />;
}

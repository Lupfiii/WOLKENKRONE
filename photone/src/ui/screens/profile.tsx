// Profil & Statistiken: Name, Level, Kennzahlen, Genauigkeitsverlauf, Bestleistungen, Verlauf.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { levelFromXp } from '../../core/progression';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { formatScore } from '../../game/renderer';
import { LevelRing, Stars, TopBar, fmtTime } from '../components';
import { allSongs, nav, store, ui, useStore } from '../store';

export function ProfileScreen(): JSX.Element {
  const st = useStore();
  const p = st.save.profile;
  const s = p.stats;
  const lv = levelFromXp(p.xp);
  const [editing, setEditing] = useState(false);
  const songs = allSongs();
  const judged = s.perfectPlus + s.perfect + s.good + s.miss;
  const acc = judged ? (s.perfectPlus + s.perfect * 0.92 + s.good * 0.55) / judged : 0;
  const totalStars = Object.values(p.records).reduce((a, r) => a + Object.values(r).reduce((b, x) => b + (x?.stars ?? 0), 0), 0);
  const best = Object.entries(p.records)
    .flatMap(([id, recs]) => Object.entries(recs).map(([d, r]) => ({ id, d, r: r! })))
    .filter(x => x.r.score > 0)
    .sort((a, b) => b.r.score - a.r.score)
    .slice(0, 6);
  const genres = new Map<string, number>();
  for (const h of p.history) {
    const g = songs.find(x => x.id === h.songId)?.genre ?? 'Eigene';
    genres.set(g, (genres.get(g) ?? 0) + 1);
  }
  return (
    <>
      <TopBar title="Profil" />
      <div class="glass card row" style={{ gap: '16px' }}>
        <LevelRing level={lv.level} frac={lv.into / lv.need} size={68} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {editing ? (
            <input
              class="text-input"
              maxLength={24}
              value={p.name}
              autoFocus
              onBlur={() => setEditing(false)}
              onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              onInput={e => store.updateSave(sv => { sv.profile.name = (e.target as HTMLInputElement).value.slice(0, 24) || 'Spieler:in'; })}
            />
          ) : (
            <button style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }} onClick={() => setEditing(true)} aria-label="Namen ändern">
              <b class="display" style={{ fontSize: '20px' }}>{p.name} ✎</b>
            </button>
          )}
          <div class="muted mono" style={{ fontSize: '13px' }}>Level {lv.level} · {p.xp.toLocaleString('de-DE')} XP gesamt</div>
          <div class="bar" style={{ marginTop: '8px' }}><i style={{ width: `${(lv.into / lv.need) * 100}%` }} /></div>
        </div>
      </div>

      <div class="section-title">Kennzahlen</div>
      <div class="kpi">
        <div><b class="mono">{s.plays}</b><small>Gespielte Songs</small></div>
        <div><b class="mono">{s.clears}</b><small>Abgeschlossen</small></div>
        <div><b class="mono">{(acc * 100).toFixed(1)}%</b><small>Ø Genauigkeit</small></div>
        <div><b class="mono">{s.bestCombo}</b><small>Beste Combo</small></div>
        <div><b class="mono">{s.notesHit.toLocaleString('de-DE')}</b><small>Noten getroffen</small></div>
        <div><b class="mono">{s.perfectPlus.toLocaleString('de-DE')}</b><small>PERFECT+</small></div>
        <div><b class="mono">{totalStars}</b><small>Sterne</small></div>
        <div><b class="mono">{fmtTime(s.playSeconds)}</b><small>Spielzeit (min:s)</small></div>
        <div><b class="mono">{s.fullCombos}</b><small>Full Combos</small></div>
        <div><b class="mono">{s.rushes}</b><small>PHOTON RUSHES</small></div>
      </div>

      <div class="section-title">Genauigkeit (letzte Runden)</div>
      <div class="glass card">
        {p.history.length > 1 ? <Spark values={[...p.history].reverse().map(h => h.accuracy)} /> : <p class="muted">Spiele ein paar Songs, um deinen Verlauf zu sehen.</p>}
      </div>

      {best.length > 0 && (
        <>
          <div class="section-title">Bestleistungen</div>
          <div class="glass card">
            {best.map(b => {
              const e = songs.find(x => x.id === b.id);
              return (
                <button key={`${b.id}-${b.d}`} class="history-item" style={{ width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }} onClick={() => e && (ui('uiSelect'), nav.push('song', { id: b.id }))}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e?.title ?? b.id}</b>
                    <small class="muted">{DIFFICULTY_LABEL[b.d as keyof typeof DIFFICULTY_LABEL]}</small>
                  </div>
                  <Stars n={b.r.stars} />
                  <span class="mono display" style={{ fontSize: '13px', minWidth: '90px', textAlign: 'right' }}>{formatScore(b.r.score)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {genres.size > 0 && (
        <>
          <div class="section-title">Lieblingsgenres</div>
          <div class="glass card col" style={{ gap: '8px' }}>
            {[...genres.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g, n]) => (
              <div key={g} class="row">
                <span style={{ width: '110px', fontSize: '14px' }}>{g}</span>
                <div class="bar" style={{ flex: 1 }}><i style={{ width: `${(n / p.history.length) * 100}%` }} /></div>
                <span class="mono dim" style={{ width: '28px', textAlign: 'right', fontSize: '13px' }}>{n}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div class="section-title">Verlauf</div>
      <div class="glass card">
        {p.history.slice(0, 15).map((h, i) => (
          <div key={i} class="history-item">
            <div style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{songs.find(x => x.id === h.songId)?.title ?? h.songId}</b>
              <small class="dim">
                {new Date(h.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {DIFFICULTY_LABEL[h.difficulty]}
                {h.mode !== 'normal' ? ` · ${h.mode === 'training' ? 'Training' : h.mode === 'flow' ? 'Flow' : h.mode === 'custom' ? 'Eigener Song' : h.mode}` : ''}
              </small>
            </div>
            <span class="mono" style={{ fontSize: '13px', color: h.failed ? 'var(--red)' : 'var(--muted)' }}>{h.failed ? '✕' : `${(h.accuracy * 100).toFixed(1)}%`}</span>
          </div>
        ))}
        {!p.history.length && <p class="muted">Noch keine Runden gespielt.</p>}
      </div>
      <div style={{ height: '16px' }} />
    </>
  );
}

function Spark({ values }: { values: number[] }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth;
    const H = c.clientHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const v = values.slice(-30);
    const lo = Math.max(0, Math.min(...v) - 0.05);
    const hi = 1;
    const x = (i: number): number => 8 + (i / Math.max(1, v.length - 1)) * (W - 16);
    const y = (a: number): number => H - 10 - ((a - lo) / Math.max(0.01, hi - lo)) * (H - 20);
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#5ff3ff');
    g.addColorStop(1, '#ff5fd2');
    const fill = ctx.createLinearGradient(0, 0, 0, H);
    fill.addColorStop(0, 'rgba(139,107,255,0.35)');
    fill.addColorStop(1, 'rgba(139,107,255,0)');
    ctx.beginPath();
    v.forEach((a, i) => (i ? ctx.lineTo(x(i), y(a)) : ctx.moveTo(x(i), y(a))));
    ctx.lineTo(x(v.length - 1), H);
    ctx.lineTo(x(0), H);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.beginPath();
    v.forEach((a, i) => (i ? ctx.lineTo(x(i), y(a)) : ctx.moveTo(x(i), y(a))));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '10px Outfit Variable, system-ui';
    ctx.fillText(`${Math.round(hi * 100)} %`, 4, 10);
    ctx.fillText(`${Math.round(lo * 100)} %`, 4, H - 2);
  }, [values.join()]);
  return <canvas ref={ref} class="spark" />;
}

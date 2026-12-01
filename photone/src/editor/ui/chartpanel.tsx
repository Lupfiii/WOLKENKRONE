// Chart-Tab: Schwierigkeiten, Werkzeuge, Raster, Zeitleiste (Canvas), Noten-Inspektor, Transport.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { chartStats } from '../../core/chart';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { DIFFICULTIES, type ChartNote, type NoteType, type SwipeDir } from '../../core/types';
import { DIFF_COLORS } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { confirmModal, toast, ui } from '../../ui/store';
import { SNAP_DIVS, beatLabel, removeNote, round4, updateNote, type SnapDiv } from '../ops';
import { ed, type Tool } from '../state';
import { Timeline } from '../timeline';
import { Sheet, Stepper } from './common';
import { QualityPanel } from './quality';
import { EVENT_COLORS, EVENT_LABEL, sectionColor } from '../layers';
import { EVENT_KINDS } from '../../analysis/engine';
import { fmtTime } from '../../ui/components';
import { Toggle } from '../../ui/components';

const RATES = [1, 0.75, 0.5] as const;

const TOOLS: Array<{ v: Tool; label: string; icon: string }> = [
  { v: 'tap', label: 'Tap', icon: 'hand' },
  { v: 'hold', label: 'Hold', icon: 'layers' },
  { v: 'swipe', label: 'Swipe', icon: 'swipe' },
  { v: 'erase', label: 'Löschen', icon: 'trash' },
];

const DIRS: Array<{ v: SwipeDir; label: string; rot: number }> = [
  { v: 'up', label: 'Hoch', rot: -90 },
  { v: 'down', label: 'Runter', rot: 90 },
  { v: 'left', label: 'Links', rot: 180 },
  { v: 'right', label: 'Rechts', rot: 0 },
];

function DirIcon({ dir, size = 18 }: { dir: SwipeDir; size?: number }): JSX.Element {
  const rot = DIRS.find(d => d.v === dir)?.rot ?? 0;
  return <Icon name="swipe" size={size} style={{ transform: `rotate(${rot}deg)` }} />;
}

function Inspector({ note, bottom }: { note: ChartNote; bottom: boolean }): JSX.Element {
  const lanes = ed.chart().lanes;
  const step = 1 / ed.snap;
  const o = { lanes, minLen: step };
  const patch = (p: Partial<ChartNote>, label: string): void => {
    const r = updateNote(ed.chart().notes, note, p, o);
    if (r.error || !r.note) {
      toast(r.error ?? 'Nicht möglich', undefined, 'info', 1600);
      return;
    }
    ui('uiToggle');
    ed.apply(r.notes, label, r.note);
  };
  const types: Array<{ v: NoteType; label: string }> = [
    { v: 'tap', label: 'Tap' },
    { v: 'hold', label: 'Hold' },
    { v: 'swipe', label: 'Swipe' },
  ];
  return (
    <div class={`ed-inspector glass${bottom ? ' bottom' : ''}`} role="dialog" aria-label="Note bearbeiten">
      <div class="ed-insp-head">
        <b class="mono">{beatLabel(note.b, ed.beatsPerBar)}</b>
        <span class="spacer" />
        <button class="icon-btn ed-sm danger" aria-label="Note löschen" onClick={() => { ui('uiBack'); ed.apply(removeNote(ed.chart().notes, note), 'Note gelöscht'); }}>
          <Icon name="trash" size={18} />
        </button>
        <button class="icon-btn ed-sm" aria-label="Auswahl aufheben" onClick={() => ed.select(null)}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div class="ed-insp-row">
        <div class="seg ed-mini-seg" role="radiogroup" aria-label="Notentyp">
          {types.map(t => (
            <button key={t.v} role="radio" aria-checked={note.type === t.v} class={note.type === t.v ? 'on' : ''} onClick={() => note.type !== t.v && patch({ type: t.v, dir: t.v === 'swipe' ? note.dir ?? ed.swipeDir : t.v === 'tap' ? undefined : note.dir, len: t.v === 'hold' ? note.len ?? Math.max(step, 1) : undefined }, `Typ: ${t.label}`)}>
              {t.label}
            </button>
          ))}
        </div>
        <div class="seg ed-mini-seg" role="radiogroup" aria-label="Spur">
          {Array.from({ length: lanes }, (_, l) => (
            <button key={l} role="radio" aria-checked={note.lane === l} aria-label={`Spur ${l + 1}`} class={note.lane === l ? 'on' : ''} onClick={() => note.lane !== l && patch({ lane: l }, 'Spur geändert')}>
              {l + 1}
            </button>
          ))}
        </div>
      </div>
      <div class="ed-insp-row ed-insp-nums">
        <span class="ed-insp-lab">Zeit</span>
        <button class="icon-btn ed-sm" aria-label="Früher" onClick={() => patch({ b: round4(note.b - step) }, 'Note verschoben')}>
          <Icon name="minus" size={18} />
        </button>
        <button class="icon-btn ed-sm" aria-label="Später" onClick={() => patch({ b: round4(note.b + step) }, 'Note verschoben')}>
          <Icon name="plus" size={18} />
        </button>
        {note.type === 'hold' && (
          <>
            <span class="ed-insp-lab">Länge</span>
            <button class="icon-btn ed-sm" aria-label="Kürzer" disabled={(note.len ?? 0) <= step + 1e-6} onClick={() => patch({ len: round4((note.len ?? step) - step) }, 'Hold gekürzt')}>
              <Icon name="minus" size={18} />
            </button>
            <b class="mono ed-insp-val">{(note.len ?? 0).toFixed(2).replace(/\.?0+$/, '')}</b>
            <button class="icon-btn ed-sm" aria-label="Länger" onClick={() => patch({ len: round4((note.len ?? 0) + step) }, 'Hold verlängert')}>
              <Icon name="plus" size={18} />
            </button>
          </>
        )}
      </div>
      {note.type !== 'tap' && (
        <div class="ed-insp-row">
          <span class="ed-insp-lab">{note.type === 'hold' ? 'End-Swipe' : 'Richtung'}</span>
          <div class="seg ed-mini-seg ed-dirseg" role="radiogroup" aria-label="Richtung">
            {note.type === 'hold' && (
              <button role="radio" aria-checked={!note.dir} aria-label="Kein End-Swipe" class={!note.dir ? 'on' : ''} onClick={() => note.dir && patch({ dir: undefined }, 'End-Swipe entfernt')}>
                –
              </button>
            )}
            {DIRS.map(d => (
              <button key={d.v} role="radio" aria-checked={note.dir === d.v} aria-label={d.label} class={note.dir === d.v ? 'on' : ''} onClick={() => note.dir !== d.v && patch({ dir: d.v }, 'Richtung geändert')}>
                <DirIcon dir={d.v} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ChartPanel(): JSX.Element | null {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tlRef = useRef<Timeline | null>(null);
  const lastTest = useRef(0);
  const [diffSheet, setDiffSheet] = useState(false);
  const [inspBottom, setInspBottom] = useState(false);
  const [secMenu, setSecMenu] = useState<number | null>(null);
  const [layers, setLayers] = useState(false);
  const d = ed.draft;
  const selNow = ed.selected;

  // Inspektor so platzieren, dass er die ausgewählte Note nicht verdeckt; notfalls die Note in den freien Bereich holen.
  useEffect(() => {
    const tl = tlRef.current;
    if (!selNow || !tl || !tl.height) return;
    const H = tl.height;
    const y = tl.yOfBeat(selNow.b);
    const ih = selNow.type === 'tap' ? 150 : 205;
    if (y > ih + 16 && y < H - 4) setInspBottom(false);
    else if (y < H - ih - 16 && y > 4) setInspBottom(true);
    else {
      if (ed.playing !== 'chart') tl.revealAt(selNow.b, Math.max(28, (H - ih) / 2));
      setInspBottom(true);
    }
  }, [selNow]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const tl = new Timeline(c);
    tl.onSection = i => {
      ui('uiMove');
      if (ed.playing === 'chart' && !ed.sectionPlay) ed.stopPlayback();
      setSecMenu(i);
    };
    tlRef.current = tl;
    return () => {
      tl.destroy();
      tlRef.current = null;
    };
  }, []);

  // Tastatur (Desktop / iPad mit Tastatur)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) ed.doRedo();
        else ed.doUndo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        ed.doRedo();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (ed.playing === 'chart') ed.stopPlayback();
        else void ed.playChart();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && ed.selected) {
        e.preventDefault();
        ed.apply(removeNote(ed.chart().notes, ed.selected), 'Note gelöscht');
      } else if (e.key === 'Escape') ed.select(null);
      else if (e.key === 'ArrowUp') tlRef.current?.scrollBy(1 / ed.snap);
      else if (e.key === 'ArrowDown') tlRef.current?.scrollBy(-1 / ed.snap);
      else if (e.key === '+' || e.key === '=') tlRef.current?.zoom(1.25);
      else if (e.key === '-') tlRef.current?.zoom(0.8);
      else if (!mod && ['1', '2', '3', '4'].includes(e.key)) ed.set('tool', TOOLS[Number(e.key) - 1].v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const chart = d ? ed.chart() : null;
  const notes = chart?.notes;
  const stats = useMemo(() => (chart ? chartStats(chart, ed.tempo) : null), [notes, d?.timing]);
  if (!d || !chart) return null;

  const playing = ed.playing === 'chart';
  const test = (): void => {
    const now = Date.now();
    if (now - lastTest.current < 900) return;
    lastTest.current = now;
    ui('uiSelect');
    ed.testPlay();
  };
  const sel = ed.selected && chart.notes.includes(ed.selected) ? ed.selected : null;

  return (
    <div class="ed-chart">
      <div class="ed-diffs" role="radiogroup" aria-label="Schwierigkeit">
        {DIFFICULTIES.map(id => {
          const c = d.charts.find(x => x.id === id)!;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={ed.diff === id}
              class={`ed-diff${ed.diff === id ? ' on' : ''}`}
              style={{ '--dc': DIFF_COLORS[id][0], '--dcs': DIFF_COLORS[id][1] }}
              onClick={() => { ui('uiMove'); ed.setDiff(id); }}
            >
              <b>{DIFFICULTY_LABEL[id]}</b>
              <small class="mono">{c.notes.length ? `Lv ${c.level} · ${c.notes.length}` : 'leer'}</small>
            </button>
          );
        })}
      </div>

      <div class="ed-toolbar">
        <div class="seg ed-tools" role="radiogroup" aria-label="Werkzeug">
          {TOOLS.map(t => (
            <button key={t.v} role="radio" aria-checked={ed.tool === t.v} aria-label={t.label} class={ed.tool === t.v ? 'on' : ''} onClick={() => { ui('uiToggle'); ed.set('tool', t.v); }}>
              <Icon name={t.icon} size={17} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <label class="ed-snap" title="Raster (Teil eines Schlags)">
          <Icon name="grid" size={16} />
          <select aria-label="Raster" value={String(ed.snap)} onChange={e => { ui('uiToggle'); ed.set('snap', Number((e.target as HTMLSelectElement).value) as SnapDiv); }}>
            {SNAP_DIVS.map(v => (
              <option key={v} value={String(v)}>
                1/{v}
              </option>
            ))}
          </select>
        </label>
        {ed.analysis?.engine && (
          <button class="icon-btn ed-sm" aria-label="Ebenen und Legende" onClick={() => { ui('uiMove'); setLayers(true); }}>
            <Icon name="layers" size={19} />
          </button>
        )}
        <button class="icon-btn ed-sm" aria-label="Schwierigkeit: Optionen" onClick={() => { ui('uiMove'); setDiffSheet(true); }}>
          <Icon name="wand" size={19} />
        </button>
      </div>

      <div class="ed-canvas-wrap">
        <canvas ref={canvasRef} class="ed-canvas" aria-label="Zeitleiste: tippen setzt Noten, ziehen scrollt, zwei Finger zoomen" />
        {!sel && (
          <div class="ed-zoom">
            <button class="icon-btn ed-sm" aria-label="Hineinzoomen" onClick={() => tlRef.current?.zoom(1.3)}>
              <Icon name="plus" size={18} />
            </button>
            <button class="icon-btn ed-sm" aria-label="Herauszoomen" onClick={() => tlRef.current?.zoom(1 / 1.3)}>
              <Icon name="minus" size={18} />
            </button>
          </div>
        )}
        {sel ? (
          <Inspector note={sel} bottom={inspBottom} />
        ) : (
          <>
            {ed.tool === 'swipe' && (
              <div class="ed-dirpick glass" role="radiogroup" aria-label="Swipe-Richtung">
                {DIRS.map(x => (
                  <button key={x.v} role="radio" aria-checked={ed.swipeDir === x.v} aria-label={x.label} class={ed.swipeDir === x.v ? 'on' : ''} onClick={() => { ui('uiToggle'); ed.set('swipeDir', x.v); }}>
                    <DirIcon dir={x.v} />
                  </button>
                ))}
              </div>
            )}
            {stats && ed.tool !== 'swipe' && (
              <div class="ed-stat-pill mono" aria-live="off">
                {stats.notes} Noten · {stats.nps.toFixed(1)}/s · H{stats.holds} S{stats.swipes}
              </div>
            )}
          </>
        )}
        {!(sel && !inspBottom) && (
          <button
            class={`ed-rate mono${ed.rate !== 1 ? ' on' : ''}`}
            aria-label={`Wiedergabe-Tempo ${Math.round(ed.rate * 100)} Prozent – ändern`}
            onClick={() => { ui('uiToggle'); void ed.setRate(RATES[(RATES.indexOf(ed.rate as (typeof RATES)[number]) + 1) % RATES.length]); }}
          >
            {Math.round(ed.rate * 100)} %
          </button>
        )}
        {ed.analysis?.engine && ed.showEvents && !(sel && inspBottom) && (
          <div class="ed-legend" aria-hidden="true">
            {EVENT_KINDS.map(k => (
              <span key={k}>
                <i style={{ background: EVENT_COLORS[k] }} />
                {EVENT_LABEL[k]}
              </span>
            ))}
          </div>
        )}
        {!chart.notes.length && (
          <div class="ed-empty-hint">
            <p>
              <b>{DIFFICULTY_LABEL[chart.id]} ist noch leer.</b>
              <br />
              Tippe in eine Spur, um Noten zu setzen – oder lass den Autochart arbeiten.
            </p>
            <button class="btn" onClick={() => { ui('uiSelect'); void ed.regenerate(chart.id); }}>
              <Icon name="wand" size={18} /> Autochart
            </button>
          </div>
        )}
      </div>

      <div class="ed-transport">
        <button class={`ed-play${playing ? ' on' : ''}`} aria-label={playing ? 'Pause' : 'Abspielen ab Abspiellinie'} onClick={() => (playing ? ed.stopPlayback() : void ed.playChart())}>
          <Icon name={playing ? 'pause' : 'play'} fill={!playing} size={22} />
        </button>
        <button class={`icon-btn ed-sm${ed.metronome ? ' ed-on' : ''}`} aria-pressed={ed.metronome} aria-label="Metronom" onClick={() => { ui('uiToggle'); ed.setMetronome(!ed.metronome); }}>
          <Icon name="metronome" size={19} />
        </button>
        <button class={`icon-btn ed-sm${ed.hitsounds ? ' ed-on' : ''}`} aria-pressed={ed.hitsounds} aria-label="Noten-Klicks" onClick={() => { ui('uiToggle'); ed.setHitsounds(!ed.hitsounds); }}>
          <Icon name="volume" size={19} />
        </button>
        <span class="spacer" />
        <button class="icon-btn ed-sm" aria-label={`Rückgängig${ed.undo.undoLabel ? `: ${ed.undo.undoLabel}` : ''}`} disabled={!ed.undo.canUndo} onClick={() => ed.doUndo()}>
          <Icon name="refresh" size={19} style={{ transform: 'scaleX(-1)' }} />
        </button>
        <button class="icon-btn ed-sm" aria-label={`Wiederholen${ed.undo.redoLabel ? `: ${ed.undo.redoLabel}` : ''}`} disabled={!ed.undo.canRedo} onClick={() => ed.doRedo()}>
          <Icon name="refresh" size={19} />
        </button>
        <button class="btn primary ed-test" onClick={test} disabled={!chart.notes.length}>
          <Icon name="play" fill size={16} /> Testen
        </button>
      </div>

      {diffSheet && (
        <Sheet title={`${DIFFICULTY_LABEL[chart.id]} – Optionen`} onClose={() => setDiffSheet(false)}>
          <div class="ed-sheet-row">
            <span>
              <b>Level</b>
              <small class="muted">Anzeige-Stufe 1–15</small>
            </span>
            <Stepper value={chart.level} label="Level" min={1} max={15} onChange={v => ed.setLevel(chart.id, v)} />
          </div>
          {stats && (
            <div class="stat-grid ed-sheet-stats">
              <div class="stat"><b class="mono">{stats.notes}</b><small>Noten</small></div>
              <div class="stat"><b class="mono">{stats.holds}/{stats.swipes}</b><small>Holds/Swipes</small></div>
              <div class="stat"><b class="mono">{stats.peakNps.toFixed(1)}</b><small>Spitze N/s</small></div>
            </div>
          )}
          <div class="ed-sub">Qualität</div>
          <QualityPanel only={chart.id} />
          <div class="col">
            <button class="btn block" onClick={() => { setDiffSheet(false); void ed.regenerateSection(chart.id); }}>
              <Icon name="wand" size={20} /> Abschnitt an der Abspiellinie neu
            </button>
            <button class="btn primary block" onClick={() => { setDiffSheet(false); void ed.regenerate(chart.id); }}>
              <Icon name="wand" size={20} /> Neu generieren
            </button>
            <button
              class="btn block danger"
              disabled={!chart.notes.length}
              onClick={() => {
                setDiffSheet(false);
                confirmModal({
                  title: `${DIFFICULTY_LABEL[chart.id]} leeren?`,
                  text: 'Alle Noten dieser Schwierigkeit werden entfernt (rückgängig möglich).',
                  confirm: 'Leeren',
                  danger: true,
                  onConfirm: () => ed.apply([], `${DIFFICULTY_LABEL[chart.id]} geleert`, null, chart.id),
                });
              }}
            >
              <Icon name="trash" size={20} /> Alle Noten löschen
            </button>
          </div>
        </Sheet>
      )}

      {secMenu !== null && d.sections?.[secMenu] && (() => {
        const secs = d.sections!;
        const s0 = secs[secMenu];
        const endBeat = secMenu + 1 < secs.length ? secs[secMenu + 1].beat : ed.tempo.beat(ed.durationSec);
        const tA = Math.max(0, ed.tempo.time(s0.beat));
        const tB = Math.min(ed.durationSec, ed.tempo.time(endBeat));
        const inSec = chart.notes.filter(n => n.b >= s0.beat - 1e-6 && n.b < endBeat - 1e-6).length;
        const close = (): void => setSecMenu(null);
        return (
          <Sheet title={s0.name} onClose={close}>
            <div class="ed-sec-info" style={{ '--sc': sectionColor(s0.name, d.meta.palette[1]) }}>
              <i />
              <span class="mono">
                {fmtTime(tA)} – {fmtTime(tB)} · Takt {Math.floor(s0.beat / ed.beatsPerBar) + 1}–{Math.max(Math.floor(s0.beat / ed.beatsPerBar) + 1, Math.ceil(endBeat / ed.beatsPerBar))} · Energie {Math.round(s0.energy * 100)} % · {inSec} Noten ({DIFFICULTY_LABEL[chart.id]})
              </span>
            </div>
            <div class="ed-sheet-row">
              <span>
                <b>Schleife</b>
                <small class="muted">Abschnitt wiederholt abspielen</small>
              </span>
              <Toggle on={ed.loopSection} label="Schleife" onChange={v => ed.setLoopSection(v)} />
            </div>
            <div class="col">
              <button class="btn primary block" onClick={() => { close(); void ed.playSection(s0.beat, endBeat); }}>
                <Icon name="play" fill size={18} /> Abschnitt abspielen{ed.rate !== 1 ? ` (${Math.round(ed.rate * 100)} %)` : ''}
              </button>
              <button class="btn block" onClick={() => { close(); ed.stopPlayback(); ed.scrollBeat = s0.beat; void ed.regenerateSection(chart.id); }}>
                <Icon name="wand" size={20} /> Abschnitt neu erzeugen
              </button>
              <button class="btn block ghost" onClick={() => { close(); ed.stopPlayback(); ed.scrollBeat = s0.beat; ed.emit(); }}>
                <Icon name="next" size={20} /> Zum Abschnitt springen
              </button>
            </div>
          </Sheet>
        );
      })()}

      {layers && (
        <Sheet title="Ebenen" onClose={() => setLayers(false)}>
          <div class="ed-sheet-row">
            <span>
              <b>Spektrogramm</b>
              <small class="muted">Frequenzen 30 Hz – 11 kHz (links tief, rechts hoch)</small>
            </span>
            <Toggle on={ed.showSpectro} label="Spektrogramm" onChange={v => ed.setLayer('showSpectro', v)} />
          </div>
          <div class="ed-sheet-row">
            <span>
              <b>Klangereignisse</b>
              <small class="muted">Striche = Anschläge, Balken = Hold-taugliche Töne (&gt; 0,3 s)</small>
            </span>
            <Toggle on={ed.showEvents} label="Klangereignisse" onChange={v => ed.setLayer('showEvents', v)} />
          </div>
          <div class="ed-legend-list">
            {EVENT_KINDS.map(k => (
              <span key={k}>
                <i style={{ background: EVENT_COLORS[k] }} />
                {EVENT_LABEL[k]}
              </span>
            ))}
            <span>
              <i class="sil" />
              Stille
            </span>
          </div>
        </Sheet>
      )}
    </div>
  );
}

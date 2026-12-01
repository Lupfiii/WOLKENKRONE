// Song-Tab: Tempo/Takt prüfen und korrigieren (Metronom, Tap-Tempo), Metadaten, Autochart.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { CoverCanvas, Segmented, SliderSetting, fmtTime } from '../../ui/components';
import { QualityPanel } from './quality';
import { Icon } from '../../ui/icons';
import { confirmModal, ui } from '../../ui/store';
import { GENRE_SUGGESTIONS, MOTIFS, MOTIF_LABEL, PALETTES, TEXT_LIMITS } from '../draft';
import { ed } from '../state';

/** Taktanzeige (Punkte je Schlag), läuft per rAF während der Prüf-Wiedergabe – ohne Re-Render. */
function BeatDots(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const bpb = ed.beatsPerBar;
  useEffect(() => {
    let raf = 0;
    let last = -999;
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      const el = ref.current;
      if (!el) return;
      let idx = -1;
      let bar = 0;
      if (ed.playing === 'check' && ed.playback) {
        const b = ed.tempo.beat(ed.playback.time(now));
        const k = Math.floor(b + 0.02);
        idx = ((k % bpb) + bpb) % bpb;
        bar = Math.floor(k / bpb) + 1;
        const frac = b - k;
        el.style.setProperty('--beat-flash', String(Math.max(0, 1 - frac * 3)));
      }
      const key = idx * 10000 + bar;
      if (key === last) return;
      last = key;
      el.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === idx));
      const lab = el.querySelector('span');
      if (lab) lab.textContent = idx >= 0 ? (bar >= 1 ? `Takt ${bar}` : 'Auftakt') : '—';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bpb]);
  return (
    <div class="ed-dots" ref={ref} aria-hidden="true">
      {Array.from({ length: bpb }, (_, i) => (
        <i key={i} class={i === 0 ? 'one' : ''} />
      ))}
      <span>—</span>
    </div>
  );
}

export function SongPanel(): JSX.Element | null {
  const d = ed.draft;
  if (!d) return null;
  const m = d.meta;
  const bpm = ed.bpm;
  const sug = ed.suggestion;
  const offsetMs = Math.round(d.timing.offsetSec * 1000);
  const checking = ed.playing === 'check';
  const dur = ed.durationSec;

  const generate = (): void => {
    ui('uiSelect');
    if (ed.hasNotes) {
      confirmModal({
        title: 'Charts neu erzeugen?',
        text: 'Die Noten aller vier Schwierigkeiten werden durch neue Autocharts ersetzt. Mit „Rückgängig“ im Chart-Editor lässt sich das zurücknehmen.',
        confirm: 'Neu erzeugen',
        onConfirm: () => void ed.generateAll(),
      });
    } else void ed.generateAll();
  };

  return (
    <div class="col ed-panel">
      {ed.warnings.map(w => (
        <div key={w} class="ed-note warn">
          <Icon name="info" size={18} />
          <span>{w}</span>
        </div>
      ))}

      <section class="glass card ed-card" aria-labelledby="ed-tempo-h">
        <div class="ed-card-head">
          <Icon name="metronome" />
          <b id="ed-tempo-h">Tempo &amp; Takt</b>
          {sug && <span class={`ed-conf${sug.confidence >= 0.6 ? ' hi' : sug.confidence >= 0.3 ? ' mid' : ''}`}>Sicherheit {Math.round(sug.confidence * 100)} %</span>}
        </div>

        <div class="ed-bpm">
          <button class="ed-nudge" onClick={() => ed.setBpm(bpm - 1)} aria-label="BPM minus 1">−1</button>
          <button class="ed-nudge" onClick={() => ed.setBpm(bpm - 0.1)} aria-label="BPM minus 0,1">−.1</button>
          <div class="ed-bpm-val">
            <b class="display mono">{bpm.toFixed(2)}</b>
            <small>BPM</small>
          </div>
          <button class="ed-nudge" onClick={() => ed.setBpm(bpm + 0.1)} aria-label="BPM plus 0,1">+.1</button>
          <button class="ed-nudge" onClick={() => ed.setBpm(bpm + 1)} aria-label="BPM plus 1">+1</button>
        </div>
        <div class="ed-chiprow">
          <button class="chip" onClick={() => { ui('uiToggle'); ed.setBpm(bpm / 2); }}>÷2</button>
          <button class="chip" onClick={() => { ui('uiToggle'); ed.setBpm(bpm * 2); }}>×2</button>
          {sug?.candidates
            .filter((c, i, all) => c.score >= (all[0]?.score ?? 0) * 0.35 && all.findIndex(x => Math.abs(x.bpm - c.bpm) < 1) === i)
            .slice(0, 4)
            .map(c => (
            <button key={c.bpm} class={`chip${Math.abs(c.bpm - bpm) < 0.05 ? ' on' : ''}`} onClick={() => { ui('uiToggle'); ed.setBpm(c.bpm); }}>
              {Number.isInteger(c.bpm) ? c.bpm : c.bpm.toFixed(1)}
            </button>
          ))}
        </div>

        <button
          class={`ed-tap${ed.tapCount ? ' active' : ''}`}
          onPointerDown={e => {
            e.preventDefault();
            ed.tap(e.timeStamp || performance.now());
          }}
        >
          <b class="display">TAP</b>
          <small>{ed.tapCount >= 4 ? `${ed.tapCount} Taps · übernommen${checking ? ' (inkl. Phase)' : ''}` : ed.tapCount ? `noch ${4 - ed.tapCount} …` : 'Im Takt tippen – während der Prüfung setzt das auch die Phase'}</small>
        </button>

        <div class="ed-sub">Taktanfang (Beat 1)</div>
        <div class="ed-bpm">
          <button class="ed-nudge" onClick={() => ed.nudgeOffset(-5)} aria-label="Versatz minus 5 ms">−5</button>
          <button class="ed-nudge" onClick={() => ed.nudgeOffset(-1)} aria-label="Versatz minus 1 ms">−1</button>
          <div class="ed-bpm-val">
            <b class="display mono">{offsetMs}</b>
            <small>ms</small>
          </div>
          <button class="ed-nudge" onClick={() => ed.nudgeOffset(1)} aria-label="Versatz plus 1 ms">+1</button>
          <button class="ed-nudge" onClick={() => ed.nudgeOffset(5)} aria-label="Versatz plus 5 ms">+5</button>
        </div>
        <div class="ed-shift">
          <button class="chip" onClick={() => { ui('uiToggle'); ed.shiftDownbeat(-1); }}>
            <Icon name="back" size={16} /> Schlag
          </button>
          <span class="dim">Takt-Eins verschieben</span>
          <button class="chip" onClick={() => { ui('uiToggle'); ed.shiftDownbeat(1); }}>
            Schlag <Icon name="next" size={16} />
          </button>
        </div>

        <div class="ed-check">
          <BeatDots />
          <div class="ed-rate-row">
            <span class="ed-insp-lab">Tempo</span>
            <Segmented<number>
              value={ed.rate}
              options={[
                { v: 0.5, label: '50 %' },
                { v: 0.75, label: '75 %' },
                { v: 1, label: '100 %' },
              ]}
              onChange={v => void ed.setRate(v)}
            />
          </div>
          <button class={`btn block ${checking ? '' : 'primary'}`} onClick={() => void ed.toggleCheck()}>
            <Icon name={checking ? 'pause' : 'metronome'} size={20} /> {checking ? 'Prüfung stoppen' : 'Mit Metronom anhören'}
          </button>
          <SliderSetting
            label="Prüfen ab"
            hint="Startpunkt der Metronom-Prüfung"
            value={Math.min(ed.checkPos, Math.max(0, dur - 1))}
            min={0}
            max={Math.max(1, Math.floor(dur - 1))}
            step={0.5}
            format={fmtTime}
            onInput={v => {
              ed.checkPos = v;
              ed.emit();
            }}
          />
        </div>

        {(ed.analysis?.engine?.tempo.length ?? 0) > 1 && (
          <div class="ed-note warn">
            <Icon name="info" size={18} />
            <span>
              Tempowechsel erkannt ({ed.analysis!.engine!.tempo.map(t => `${Math.round(t.bpm * 10) / 10}`).join(' → ')} BPM). Der Editor arbeitet mit einem festen Tempo – das Raster kann in Teilen des Songs abweichen.
            </span>
          </div>
        )}
        {ed.timingChanged && (
          <div class="ed-note">
            <Icon name="info" size={18} />
            <span>Tempo oder Taktanfang geändert – vorhandene Noten bleiben auf ihren Beats. Für passende Charts neu erzeugen.</span>
          </div>
        )}
      </section>

      <section class="glass card ed-card" aria-labelledby="ed-meta-h">
        <div class="ed-card-head">
          <Icon name="music" />
          <b id="ed-meta-h">Songdaten</b>
        </div>
        <label class="ed-field">
          <span>Titel</span>
          <input class="text-input" value={m.title} maxLength={TEXT_LIMITS.title} onInput={e => ed.setMeta({ title: (e.target as HTMLInputElement).value })} />
        </label>
        <label class="ed-field">
          <span>Artist</span>
          <input class="text-input" value={m.artist} maxLength={TEXT_LIMITS.artist} onInput={e => ed.setMeta({ artist: (e.target as HTMLInputElement).value })} />
        </label>
        <label class="ed-field">
          <span>Genre</span>
          <input class="text-input" value={m.genre} maxLength={TEXT_LIMITS.genre} onInput={e => ed.setMeta({ genre: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="chips ed-genres">
          {GENRE_SUGGESTIONS.map(g => (
            <button key={g} class={`chip${m.genre === g ? ' on' : ''}`} onClick={() => { ui('uiToggle'); ed.setMeta({ genre: g }); }}>
              {g}
            </button>
          ))}
        </div>
        <label class="ed-field">
          <span>Beschreibung (optional)</span>
          <textarea class="text-input ed-textarea" value={m.blurb ?? ''} maxLength={TEXT_LIMITS.blurb} rows={2} onInput={e => ed.setMeta({ blurb: (e.target as HTMLTextAreaElement).value })} />
        </label>
        <div class="ed-id dim mono">ID: {m.id}{ed.isNew ? ' (folgt dem Titel bis zum ersten Speichern)' : ''}</div>
      </section>

      <section class="glass card ed-card" aria-labelledby="ed-look-h">
        <div class="ed-card-head">
          <Icon name="prism" />
          <b id="ed-look-h">Look</b>
        </div>
        <div class="ed-look">
          <div class="ed-cover-prev">
            <CoverCanvas spec={m.cover} palette={m.palette} size={112} fps={24} />
          </div>
          <div class="ed-palettes" role="radiogroup" aria-label="Farbpalette">
            {PALETTES.map(p => {
              const on = p.colors.join() === m.palette.join();
              return (
                <button
                  key={p.name}
                  role="radio"
                  aria-checked={on}
                  aria-label={p.name}
                  title={p.name}
                  class={`ed-swatch${on ? ' on' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${p.colors[0]} 0%, ${p.colors[1]} 55%, ${p.colors[2]} 100%)` }}
                  onClick={() => { ui('uiToggle'); ed.setMeta({ palette: [...p.colors] as [string, string, string] }); }}
                />
              );
            })}
          </div>
        </div>
        <div class="ed-sub">Cover-Motiv</div>
        <div class="chips">
          {MOTIFS.map(mo => (
            <button key={mo} class={`chip${m.cover.motif === mo ? ' on' : ''}`} onClick={() => { ui('uiToggle'); ed.setMeta({ cover: { ...m.cover, motif: mo } }); }}>
              {MOTIF_LABEL[mo]}
            </button>
          ))}
          <button class="chip" aria-label="Variante würfeln" onClick={() => { ui('uiToggle'); ed.setMeta({ cover: { ...m.cover, seed: Math.floor(Math.random() * 100000) } }); }}>
            <Icon name="refresh" size={16} /> Variante
          </button>
        </div>
        <SliderSetting
          label="Vorschau ab"
          hint="Ausschnitt für die Bibliothek"
          value={Math.min(m.previewStartSec, Math.max(0, dur - 5))}
          min={0}
          max={Math.max(1, Math.floor(dur - 5))}
          step={1}
          format={fmtTime}
          onInput={v => ed.setMeta({ previewStartSec: v })}
        />
      </section>

      <section class="glass card ed-card" aria-labelledby="ed-auto-h">
        <div class="ed-card-head">
          <Icon name="wand" />
          <b id="ed-auto-h">Autochart</b>
        </div>
        <p class="muted ed-card-text">
          Erzeugt aus den erkannten Klangereignissen vier Schwierigkeiten – Leicht bis Extrem. Danach feilst du im Chart-Editor an jeder Note.
        </p>
        <button class="btn primary big block" onClick={generate} disabled={!!ed.busy}>
          <Icon name="wand" size={20} /> {ed.hasNotes ? 'Charts neu erzeugen' : 'Charts erzeugen'}
        </button>
        {ed.hasNotes && (
          <>
            <div class="ed-sub">Qualität</div>
            <QualityPanel />
          </>
        )}
        {ed.hasNotes && (
          <button class="btn block" onClick={() => { ui('uiSelect'); ed.set('tab', 'chart'); }}>
            <Icon name="edit" size={20} /> Zum Chart-Editor
          </button>
        )}
      </section>
    </div>
  );
}

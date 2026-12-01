// Qualitätsanzeige: Punktzahl und Kennzahlen je Schwierigkeit (aus Autochart oder „Qualität prüfen“).
import type { JSX } from 'preact';
import type { QualityReport } from '../../core/chartquality';
import { DIFFICULTY_LABEL } from '../../core/rules';
import type { DifficultyId } from '../../core/types';
import { DIFF_COLORS } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { ui } from '../../ui/store';
import { ed } from '../state';

const pct = (x: number): string => `${Math.round(x * 100)} %`;

export function scoreClass(score: number): string {
  return score >= 80 ? 'good' : score >= 60 ? 'mid' : 'bad';
}

function ReportRow({ r, open }: { r: QualityReport; open: boolean }): JSX.Element {
  return (
    <div class="ed-q-row" style={{ '--dc': DIFF_COLORS[r.difficulty][0] }}>
      <div class="ed-q-head">
        <span class="ed-q-diff">{DIFFICULTY_LABEL[r.difficulty]}</span>
        <span class="ed-q-notes mono">{r.notes} Noten</span>
        <span class={`ed-q-score display ${scoreClass(r.score)}`}>{Math.round(r.score)}</span>
      </div>
      <div class="ed-q-metrics mono">
        <span title="Noten ≤ 25 ms an einem erkannten Onset">
          <b>{pct(r.syncRate)}</b>
          <small>Sync</small>
        </span>
        <span title="Noten pro Sekunde (Spitze)">
          <b>{r.nps.toFixed(1)}</b>
          <small>N/s · max {r.peakNps.toFixed(1)}</small>
        </span>
        <span title="Noten auf 1/4- oder 1/3-Raster">
          <b>{pct(r.gridRate)}</b>
          <small>Raster</small>
        </span>
        <span title="Größter Anteil einer Spur">
          <b>{pct(r.maxLaneShare)}</b>
          <small>Spur max</small>
        </span>
      </div>
      {open && (
        <ul class="ed-q-issues">
          {r.issues.length ? (
            r.issues.slice(0, 6).map(i => (
              <li key={i}>
                <Icon name="info" size={14} /> {i}
              </li>
            ))
          ) : (
            <li class="ok">
              <Icon name="check" size={14} /> Keine Auffälligkeiten
            </li>
          )}
          {(r.inSilence > 0 || r.playabilityErrors > 0) && (
            <li>
              <Icon name="info" size={14} /> {r.inSilence} Noten in Stille · {r.playabilityErrors} Spielbarkeitsfehler
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** Bewertungsliste; `only` beschränkt auf eine Schwierigkeit. */
export function QualityPanel({ only }: { only?: DifficultyId }): JSX.Element {
  const all = ed.quality ?? [];
  const list = only ? all.filter(r => r.difficulty === only) : all;
  return (
    <div class="ed-quality">
      {list.length ? (
        <>
          <div class="ed-q-src dim">{ed.qualitySource === 'auto' ? 'Bewertung beim Autochart' : 'Bewertung des aktuellen Stands'}</div>
          {list.map(r => (
            <ReportRow key={r.difficulty} r={r} open={!!only || r.difficulty === ed.diff || list.length === 1} />
          ))}
        </>
      ) : (
        <p class="muted ed-card-text">Noch keine Bewertung{only ? ' für diese Schwierigkeit' : ''}. Prüfe Sync, Dichte und Spielbarkeit deiner Charts.</p>
      )}
      <button class="btn block" disabled={!!ed.busy || !ed.hasNotes} onClick={() => { ui('uiSelect'); void ed.checkQuality(); }}>
        <Icon name="chart" size={20} /> Qualität prüfen
      </button>
    </div>
  );
}

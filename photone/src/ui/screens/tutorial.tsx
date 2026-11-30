// Interaktives Tutorial: sechs Lektionen (Tap, Hold, Swipe, Hold-Swipe, Akkorde, Finale) über einem live
// synthetisierten Groove. Jede Lektion wird erst bei ≥ 70 % Treffern bestanden, sonst wiederholt.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../../audio/engine';
import type { SessionResults } from '../../core/session';
import { SONG_FORMAT, type ChartNote, type SongFile } from '../../core/types';
import { GameController, type GamePhase } from '../../game/controller';
import { pauseCovers } from '../cover';
import { Icon } from '../icons';
import { background, bgState, checkGlobalAchievements, nav, preview, sfx, store, ui } from '../store';
import type { CatalogEntry } from '../../data/catalog';

const BPM = 96;
const LEAD_BEATS = 8;

interface Lesson {
  title: string;
  text: string;
  notes: ChartNote[];
}

const n = (b: number, lane: number, type: ChartNote['type'] = 'tap', extra: Partial<ChartNote> = {}): ChartNote => ({ b: b + LEAD_BEATS, lane, type, ...extra });

const LESSONS: Lesson[] = [
  {
    title: '1 · Tap',
    text: 'Tippe die Spur an, sobald die leuchtende Kapsel die Prisma-Linie erreicht. Hör auf den Beat – der Ton ist wichtiger als das Bild.',
    notes: [n(0, 1), n(2, 1), n(4, 0), n(6, 2), n(8, 1), n(9, 0), n(10, 2), n(12, 1), n(13, 1), n(14, 0), n(15, 2)],
  },
  {
    title: '2 · Hold',
    text: 'Violette Noten haben einen Lichtstrahl: Tippe am Anfang und halte gedrückt, bis der Strahl zu Ende ist.',
    notes: [n(0, 1, 'hold', { len: 2 }), n(4, 0, 'hold', { len: 3 }), n(8, 2, 'hold', { len: 2 }), n(12, 1, 'hold', { len: 3 })],
  },
  {
    title: '3 · Swipe',
    text: 'Goldene Noten zeigen einen Pfeil. Wische genau im Takt in diese Richtung – ein kurzer Flick genügt.',
    notes: [n(0, 1, 'swipe', { dir: 'up' }), n(3, 0, 'swipe', { dir: 'left' }), n(6, 2, 'swipe', { dir: 'right' }), n(9, 1, 'swipe', { dir: 'down' }), n(12, 1, 'swipe', { dir: 'up' }), n(14, 2, 'swipe', { dir: 'right' })],
  },
  {
    title: '4 · Hold + Swipe',
    text: 'Manche Holds enden mit einem Pfeil: Halte gedrückt und wische am Ende in die angezeigte Richtung.',
    notes: [n(0, 1, 'hold', { len: 2, dir: 'up' }), n(5, 0, 'hold', { len: 2, dir: 'left' }), n(10, 2, 'hold', { len: 2, dir: 'right' })],
  },
  {
    title: '5 · Akkorde',
    text: 'Mit einer Linie verbundene Noten kommen gleichzeitig: Tippe mit zwei Fingern.',
    notes: [n(0, 0), n(0, 2), n(2, 1), n(4, 0), n(4, 1), n(6, 2), n(8, 1), n(8, 2), n(10, 0), n(12, 0), n(12, 2)],
  },
  {
    title: '6 · Finale',
    text: 'Combo: Treffer in Folge. PERFECT-Serien erhöhen den Multiplikator (×). PERFECT+ lädt die Prisma-Leiste – ist sie voll, startet PHOTON RUSH mit doppelten Punkten. Jeder Miss kostet ein Leben (oben links).',
    notes: [
      n(0, 1), n(1, 0), n(2, 2), n(3, 1), n(4, 0, 'hold', { len: 2 }), n(4.5, 2), n(5.5, 2), n(7, 1, 'swipe', { dir: 'up' }),
      n(8, 0), n(8, 2), n(9, 1), n(10, 0), n(10.5, 1), n(11, 2), n(12, 1, 'hold', { len: 2, dir: 'up' }), n(15, 0, 'swipe', { dir: 'left' }),
      n(16, 2), n(17, 1), n(18, 0), n(19, 1), n(20, 2, 'swipe', { dir: 'right' }),
    ],
  },
];

/** Synthetisiert einen Groove (Kick, Hats, Clap, Pad) als AudioBuffer. */
function grooveBuffer(beats: number): AudioBuffer {
  const ctx = audio.ensure();
  const sr = ctx.sampleRate;
  const spb = 60 / BPM;
  const offset = 0.1;
  const len = Math.ceil((offset + beats * spb + 2) * sr);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed / 0x7fffffff) * 2 - 1;
  };
  const add = (i: number, v: number, pan = 0): void => {
    if (i < 0 || i >= len) return;
    L[i] += v * (1 - pan);
    R[i] += v * (1 + pan);
  };
  const chords = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]];
  for (let b = 0; b < beats; b++) {
    const s0 = Math.round((offset + b * spb) * sr);
    // Kick
    let ph = 0;
    for (let i = 0; i < sr * 0.35; i++) {
      const t = i / sr;
      ph += (48 + 140 * Math.exp(-t / 0.04)) / sr;
      add(s0 + i, Math.sin(2 * Math.PI * ph) * Math.exp(-t / 0.13) * 0.7);
    }
    // Clap auf 2 und 4
    if (b % 2 === 1) {
      for (let i = 0; i < sr * 0.2; i++) {
        const t = i / sr;
        add(s0 + i, rnd() * (Math.exp(-t / 0.05) * 0.22 + (t < 0.012 ? 0.15 : 0)), 0.1);
      }
    }
    // Offbeat-Hat
    const h0 = s0 + Math.round(spb * 0.5 * sr);
    let prev = 0;
    for (let i = 0; i < sr * 0.06; i++) {
      const x = rnd();
      const hp = x - prev;
      prev = x;
      add(h0 + i, hp * Math.exp(-(i / sr) / 0.015) * 0.12, -0.2);
    }
    // Pad (ein Akkord pro Takt)
    if (b % 4 === 0) {
      const ch = chords[(b / 4) % chords.length];
      for (let i = 0; i < Math.round(spb * 4 * sr); i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.3) * Math.min(1, (spb * 4 - t) / 0.3);
        let v = 0;
        for (const m of ch) {
          const f = 440 * Math.pow(2, (m - 69) / 12);
          v += Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 2.002 * t) * 0.12;
        }
        add(s0 + i, v * env * 0.05);
      }
    }
  }
  // Normieren
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0.9) {
    const g = 0.9 / peak;
    for (let i = 0; i < len; i++) {
      L[i] *= g;
      R[i] *= g;
    }
  }
  return buf;
}

function lessonSong(lesson: Lesson): SongFile {
  const lastBeat = Math.max(...lesson.notes.map(x => x.b + (x.len ?? 0)));
  return {
    format: SONG_FORMAT,
    version: 1,
    meta: {
      id: 'tutorial',
      title: 'Tutorial',
      artist: 'PHOTONE',
      genre: 'Tutorial',
      bpm: BPM,
      durationSec: (lastBeat + 6) * (60 / BPM),
      audio: 'generated',
      previewStartSec: 0,
      palette: ['#5ff3ff', '#8b5cff', '#ffcf5a'],
      cover: { motif: 'prism', seed: 1 },
      license: 'CC0',
      credits: 'PHOTONE',
    },
    timing: { offsetSec: 0.1, tempo: [{ beat: 0, bpm: BPM }], beatsPerBar: 4 },
    sections: [{ beat: 0, name: 'Lektion', energy: 0.6 }],
    charts: [{ id: 'easy', level: 1, lanes: 3, notes: lesson.notes }],
  };
}

const ENTRY: CatalogEntry = {
  id: 'tutorial', path: 'tutorial', title: 'Tutorial', artist: 'PHOTONE', genre: 'Tutorial', bpm: BPM, durationSec: 30,
  palette: ['#5ff3ff', '#8b5cff', '#ffcf5a'], cover: { motif: 'prism', seed: 1 }, unlockLevel: 0, levels: { easy: 1 }, previewStartSec: 0,
};

export function TutorialScreen(): JSX.Element {
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<'explain' | 'play' | 'result' | 'done'>('explain');
  const [result, setResult] = useState<{ ok: boolean; hit: number; total: number } | null>(null);
  const [gamePhase, setGamePhase] = useState<GamePhase>('intro');
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctrl = useRef<GameController | null>(null);
  const lesson = LESSONS[idx];

  useEffect(() => {
    bgState.menu = false;
    pauseCovers(true);
    preview.stop(0.3);
    return () => {
      bgState.menu = true;
      pauseCovers(false);
      ctrl.current?.destroy();
    };
  }, []);

  const startLesson = async (): Promise<void> => {
    ui('uiSelect');
    await audio.unlock();
    setPhase('play');
    const song = lessonSong(lesson);
    const lastBeat = Math.max(...lesson.notes.map(x => x.b + (x.len ?? 0)));
    const buf = grooveBuffer(Math.ceil(lastBeat) + 6);
    // Canvas ist erst nach dem Rendern vorhanden
    requestAnimationFrame(() => {
      if (!hostRef.current || !canvasRef.current || !background) return;
      ctrl.current?.destroy();
      const settings = { ...store.state.save.settings, noteSpeed: Math.min(store.state.save.settings.noteSpeed, 5) };
      ctrl.current = new GameController(hostRef.current, canvasRef.current, { song, buffer: buf, difficulty: 'easy', mode: 'tutorial', settings, noFail: true }, {
        onPhase: p => setGamePhase(p),
        onCountdown: () => undefined,
        onFinish: (r: SessionResults) => {
          const total = r.items;
          const hit = r.counts.perfectPlus + r.counts.perfect + r.counts.good + r.holdsCompleted;
          const ok = hit / Math.max(1, total) >= 0.7;
          ctrl.current?.destroy();
          ctrl.current = null;
          setResult({ ok, hit, total });
          setPhase('result');
          sfx.play(ok ? 'clear' : 'uiBack', { volume: 0.7 });
        },
      }, sfx, background);
      ctrl.current.start();
    });
  };

  const next = (): void => {
    ui('uiSelect');
    if (idx + 1 >= LESSONS.length) {
      store.updateSave(s => {
        s.profile.tutorialDone = true;
        s.profile.xp += 150;
      }, true);
      checkGlobalAchievements();
      setPhase('done');
      return;
    }
    setIdx(idx + 1);
    setResult(null);
    setPhase('explain');
  };

  return (
    <div class="play-root" ref={hostRef}>
      <canvas ref={canvasRef} class="game" style={{ visibility: phase === 'play' ? 'visible' : 'hidden' }} />
      {phase === 'play' && (
        <>
          <div class="tut-panel glass" data-ui style={{ pointerEvents: 'none', top: 'calc(var(--safe-top) + 84px)', opacity: gamePhase === 'intro' ? 1 : 0.55, transition: 'opacity 0.6s' }}>
            <h3>{lesson.title}</h3>
            <p>{lesson.text}</p>
          </div>
          <button class="icon-btn pause-btn" data-ui aria-label="Lektion abbrechen" onClick={() => { ctrl.current?.destroy(); ctrl.current = null; setPhase('explain'); }}>
            <Icon name="close" />
          </button>
        </>
      )}
      {phase !== 'play' && (
        <div class="overlay" data-ui style={{ background: 'rgba(3,2,14,0.35)' }}>
          <div class="modal glass">
            {phase === 'explain' && (
              <>
                <small class="muted display" style={{ letterSpacing: '0.2em', fontSize: '11px' }}>LEKTION {idx + 1} / {LESSONS.length}</small>
                <h2 style={{ marginTop: '6px' }}>{lesson.title.replace(/^\d · /, '')}</h2>
                <p class="muted" style={{ lineHeight: 1.5 }}>{lesson.text}</p>
                <div class="tut-progress">{LESSONS.map((_, i) => <i key={i} class={i <= idx ? 'on' : ''} />)}</div>
                <div class="col" style={{ marginTop: '16px' }}>
                  <button class="btn primary big block" onClick={() => void startLesson()}>
                    <Icon name="play" fill size={18} /> Los geht's
                  </button>
                  <button class="btn block ghost" onClick={() => { ui('uiBack'); nav.back(); }}>Tutorial verlassen</button>
                </div>
              </>
            )}
            {phase === 'result' && result && (
              <>
                <h2>{result.ok ? 'Stark!' : 'Fast!'}</h2>
                <p class="muted">{result.hit} von {result.total} getroffen. {result.ok ? 'Weiter zur nächsten Lektion.' : 'Versuch es noch einmal – mindestens 70 % sind nötig.'}</p>
                <div class="col" style={{ marginTop: '16px' }}>
                  {result.ok ? (
                    <button class="btn primary big block" onClick={next}>Weiter</button>
                  ) : (
                    <button class="btn primary big block" onClick={() => void startLesson()}>Nochmal</button>
                  )}
                  {result.ok && <button class="btn block ghost" onClick={() => void startLesson()}>Lektion wiederholen</button>}
                </div>
              </>
            )}
            {phase === 'done' && (
              <>
                <h2>Tutorial geschafft! 🎉</h2>
                <p class="muted" style={{ lineHeight: 1.5 }}>Du kennst jetzt alle Notentypen. Tipp: Kalibriere einmal mit deinen Kopfhörern, damit PERFECT+ exakt sitzt. +150 XP</p>
                <div class="col" style={{ marginTop: '16px' }}>
                  <button class="btn primary big block" onClick={() => { ui('uiSelect'); nav.replace('calibration'); }}>Jetzt kalibrieren</button>
                  <button class="btn block" onClick={() => { ui('uiSelect'); nav.replace('library'); }}>Zu den Songs</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export const TUTORIAL_ENTRY = ENTRY;

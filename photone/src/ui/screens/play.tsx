// Spielbildschirm: Laden, Kino-Intro, Spiel, Pause/Countdown, Ergebnisübergabe.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { applyResult } from '../../core/progression';
import { DIFFICULTY_LABEL } from '../../core/rules';
import { autoCalibrationStep } from '../../core/settings';
import type { SongFile } from '../../core/types';
import { audio } from '../../audio/engine';
import { loadSong, loadSongAudio } from '../../data/catalog';
import { writeSave } from '../../data/save';
import { GameController, type GamePhase } from '../../game/controller';
import { CoverCanvas } from '../components';
import { pauseCovers } from '../cover';
import { Icon } from '../icons';
import { announceAchievement, background, bgState, nav, preview, sfx, store, toast, ui, type PlayParams } from '../store';

export function PlayScreen({ params }: { params?: unknown }): JSX.Element {
  const play = params as PlayParams;
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctrlRef = useRef<GameController | null>(null);
  const [phase, setPhase] = useState<GamePhase | 'loading' | 'error' | 'tap'>('loading');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [count, setCount] = useState(-1);
  const [song, setSong] = useState<SongFile | null>(play.song ?? null);
  const [run, setRun] = useState(0);
  const [flowTier, setFlowTier] = useState(1);
  const settings = store.state.save.settings;

  useEffect(() => {
    bgState.menu = false;
    pauseCovers(true);
    preview.stop(0.4);
    return () => {
      bgState.menu = true;
      pauseCovers(false);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    (async () => {
      try {
        if (!audio.isUnlocked) await audio.unlock();
        const s = play.song ?? (await loadSong(play.entry));
        if (cancelled) return;
        setSong(s);
        const buf = play.buffer ?? (await loadSongAudio(play.entry, s, p => setProgress(p)));
        if (cancelled || !hostRef.current || !canvasRef.current || !background) return;
        const ctrl = new GameController(
          hostRef.current,
          canvasRef.current,
          { song: s, buffer: buf, difficulty: play.difficulty, mode: play.mode, settings, rate: play.rate, noFail: play.noFail, autoplay: play.autoplay, startAt: play.startAt, endAt: play.endAt },
          {
            onPhase: ph => setPhase(ph),
            onCountdown: n => setCount(n),
            onFlowTier: t => setFlowTier(t),
            onFinish: (results, meta) => {
              const st = store.state;
              const genres: Record<string, string> = {};
              for (const e of st.builtin) genres[e.id] = e.genre;
              let outcome = null;
              const prof = st.save.profile;
              const editorTest = play.returnTo === 'editor' && !!play.song;
              if (play.mode !== 'tutorial' && !play.autoplay && !editorTest) {
                outcome = applyResult(prof, results, play.mode, { totalSongs: st.builtin.length, genresBySong: genres, now: Date.now() });
              }
              prof.stats.playSeconds += meta.playSeconds;
              // Automatische Kalibrierung (nur echte Runden, nicht Demo/Tutorial/Editor-Test)
              const hits = results.counts.perfectPlus + results.counts.perfect + results.counts.good;
              const stepMs = st.save.settings.autoCalibrate && !play.autoplay && play.mode !== 'tutorial' && !editorTest ? autoCalibrationStep(results.meanOffsetMs, results.stdevOffsetMs, hits) : 0;
              if (stepMs) {
                st.save.settings.audioOffsetMs = Math.max(-300, Math.min(500, st.save.settings.audioOffsetMs + stepMs));
                window.setTimeout(() => toast('Timing nachkalibriert', `Audio-Offset ${stepMs > 0 ? '+' : ''}${stepMs} ms → ${st.save.settings.audioOffsetMs} ms`, 'tune', 3000), 5200);
              }
              if (play.mode === 'flow') prof.stats.flowMaxTier = Math.max(prof.stats.flowMaxTier, meta.flowTier);
              writeSave(st.save);
              store.set({ save: { ...st.save } });
              for (const id of outcome?.newAchievements ?? []) window.setTimeout(() => announceAchievement(id), 3600);
              nav.replace('results', { results, play, outcome, playSeconds: meta.playSeconds });
            },
          },
          sfx,
          background,
        );
        ctrlRef.current = ctrl;
        if (audio.ctx?.state === 'running') ctrl.start();
        else setPhase('tap'); // iOS: Audio erst nach einer Berührung
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message || String(e));
          setPhase('error');
        }
      }
    })();
    return () => {
      cancelled = true;
      ctrlRef.current?.destroy();
      ctrlRef.current = null;
    };
  }, [run]);

  const pause = (): void => {
    ui('uiMove');
    ctrlRef.current?.pause();
  };
  const resume = (): void => {
    ui('uiSelect');
    void ctrlRef.current?.resume();
  };
  const restart = (): void => {
    ui('uiSelect');
    ctrlRef.current?.destroy();
    ctrlRef.current = null;
    setCount(-1);
    setRun(r => r + 1);
  };
  const quit = (): void => {
    ctrlRef.current?.destroy();
    ctrlRef.current = null;
    ui('uiBack');
    if (play.returnTo === 'editor') nav.back();
    else nav.back();
  };

  const entry = play.entry;
  const showIntro = phase === 'intro' && (play.startAt ?? 0) <= 0;
  return (
    <div class="play-root" ref={hostRef}>
      <div class="dim-layer" style={{ opacity: settings.backgroundDim }} />
      <canvas ref={canvasRef} class="game" />
      {showIntro && song && (
        <div class="intro-card" style={{ '--glowc': entry.palette[1] }}>
          <div class="sweep" />
          <div class="ic-cover">
            <CoverCanvas spec={entry.cover} palette={entry.palette} size={220} fps={60} />
          </div>
          <h2>{song.meta.title}</h2>
          <p>{song.meta.artist}</p>
          <div class="ic-diff" style={{ color: 'var(--p1)' }}>
            {play.mode === 'flow' ? 'FLOW-MODUS' : `${DIFFICULTY_LABEL[play.difficulty].toUpperCase()} · LV ${song.charts.find(c => c.id === play.difficulty)?.level ?? ''}`}
            {play.autoplay ? ' · DEMO' : ''}
            {play.rate && play.rate !== 1 ? ` · ${Math.round(play.rate * 100)} %` : ''}
          </div>
        </div>
      )}
      {play.mode === 'flow' && (phase === 'playing' || phase === 'intro') && <div class="flow-tier">FLOW · {DIFFICULTY_LABEL[(['easy', 'normal', 'hard', 'extreme'] as const)[flowTier]].toUpperCase()}</div>}
      {(phase === 'playing' || phase === 'intro') && (
        <button class="icon-btn pause-btn" data-ui aria-label="Pause" onClick={pause}>
          <Icon name="pause" />
        </button>
      )}
      {phase === 'loading' && (
        <div class="overlay" data-ui style={{ background: 'rgba(3,2,14,0.4)' }}>
          <div class="col" style={{ alignItems: 'center' }}>
            <div class="loading-ring" />
            <p class="muted mono">{Math.round(progress * 100)} %</p>
          </div>
        </div>
      )}
      {phase === 'tap' && (
        <div class="overlay" data-ui onClick={() => { void audio.unlock().then(() => ctrlRef.current?.start()); }}>
          <div class="col" style={{ alignItems: 'center', gap: '14px' }}>
            <Icon name="play" fill size={40} />
            <b class="display" style={{ letterSpacing: '0.2em', fontSize: '14px' }}>TIPPEN ZUM STARTEN</b>
            <small class="muted">Audio wurde vom System pausiert.</small>
          </div>
        </div>
      )}
      {phase === 'error' && (
        <div class="overlay" data-ui>
          <div class="modal glass">
            <h2>Song konnte nicht starten</h2>
            <p class="muted">{error}</p>
            <button class="btn block" onClick={quit}>Zurück</button>
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div class="overlay" data-ui>
          <div class="pause-menu">
            <h2>PAUSE</h2>
            <p class="muted" style={{ textAlign: 'center', marginTop: '-6px' }}>{song?.meta.title}</p>
            <button class="btn primary big block" onClick={resume}>
              <Icon name="play" fill size={18} /> Fortsetzen
            </button>
            <button class="btn block" onClick={restart}>
              <Icon name="refresh" size={18} /> Neustart
            </button>
            <button class="btn block ghost" onClick={quit}>
              <Icon name="close" size={18} /> Beenden
            </button>
          </div>
        </div>
      )}
      {phase === 'countdown' && count > 0 && (
        <div class="countdown">
          <span key={count}>{count}</span>
        </div>
      )}
    </div>
  );
}

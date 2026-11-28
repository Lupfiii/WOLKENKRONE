// TV Show Display: bildschirmfüllende 16:9-Bühne, zentrale Audioquelle, nur lesend (schreibt ausschließlich die eigene Präsenz).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { qualitySchema, type Fx, type Quality } from '../../packages/contracts/index.js';
import type { PublicState } from '../../packages/core/index.js';
import { audio } from '../../packages/audio/engine.js';
import { playFx } from '../../packages/audio/cues.js';
import { preload3D } from '../../packages/graphics/Scene3D.js';
import { skyArt } from '../../packages/graphics/scenery.js';
import { serverNow } from '../../packages/net/clock.js';
import { isRoomCode, normalizeRoomCode } from '../../packages/net/paths.js';
import { Button, Field, Icon, TeamCrest, TeamIconProvider, TextInput, cx, preloadSprites, type Style } from '../../packages/ui/index.js';
import { ErrorScreen, Loading, SetupHint } from '../shared/components.js';
import {
  initialRoom, rememberRoom, timerView, useTeamIcons, useAnonymousUser, useConnection, useFxQueue, usePlayers, usePresence, usePublic, useServerNow, useWakeLock,
} from '../shared/hooks.js';
import { phaseLabel } from '../shared/labels.js';
import {
  ArenaScene, ChallengeScene, CreditsScene, FinalUnlockScene, IntroScene, JokerBadge, LobbyScene, MapScene, RewardScene, ResultScene, SceneOverlay, ScoreBar,
  TeamsScene, WinnerScene, type SceneProps,
} from './scenes.js';
import { CinemaLayers, useCinema } from './Cinema.js';
import { SCENE_FX } from '../../packages/graphics/cinema.js';
import '../../packages/graphics/atlas.css';
import './tv.css';

const ROOM_KEY = 'wk-tv-room';
const QUALITY_KEY = 'wk-tv-quality';
const params = new URLSearchParams(location.search);
const preview = params.get('preview') === '1';

export function Tv() {
  const { user, error: authError } = useAnonymousUser();
  const [code, setCode] = useState<string | null>(() => { const value = initialRoom(ROOM_KEY); return value && isRoomCode(value) ? value : null; });
  const { state, error } = usePublic(code, !!user);
  const players = usePlayers(code, !!user);
  const teamIcons = useTeamIcons(code, !!user);
  const online = useConnection();
  // Nach Reload/Absturz ohne erneuten Klick weiterlaufen (Ton folgt beim nächsten Klick/Tastendruck).
  const [armed, setArmed] = useState(() => { try { return preview || sessionStorage.getItem('wk-tv-armed') === '1'; } catch { return preview; } });
  const [soundLocked, setSoundLocked] = useState(!preview);
  useEffect(() => {
    if (!armed || preview) return;
    const unlock = () => { void audio.unlock().then(() => setSoundLocked(!audio.ready)); };
    addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
    return () => { removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  }, [armed]);
  const [windowed, setWindowed] = useState(false);
  usePresence(code, user?.uid, 'tv', armed && !preview && !!state);
  useWakeLock(armed && !preview);

  const open = (value: string | null) => { setCode(value); if (!preview) rememberRoom(ROOM_KEY, value); };
  const start = async () => {
    await audio.unlock().catch(() => undefined);
    setSoundLocked(!audio.ready);
    try { await enterFullscreen(); } catch { setWindowed(true); }
    try { sessionStorage.setItem('wk-tv-armed', '1'); } catch { /* ignorieren */ }
    setArmed(true);
  };

  if (authError) return <SetupHint error={authError} />;
  if (!user) return <Loading label="Show-Display verbindet …" />;
  if (!code) return <RoomEntry onEnter={open} />;
  if (error) return <SetupHint error={error} />;
  if (state === undefined) return <Loading label={`Raum ${code} wird geladen …`} />;
  if (state === null) return <ErrorScreen title="Raum nicht gefunden" message={`Zum Code ${code} existiert keine Show (mehr).`} action={<Button onClick={() => open(null)}>Anderen Code eingeben</Button>} />;
  if (!armed) return <Activation state={state} code={code} onStart={() => void start()} />;
  return <TeamIconProvider value={teamIcons}><Theatre state={state} players={players} code={code} online={online} windowed={windowed} soundLocked={soundLocked && !preview} /></TeamIconProvider>;
}

async function enterFullscreen() {
  const element = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  if (document.fullscreenElement) return;
  if (element.requestFullscreen) await element.requestFullscreen({ navigationUI: 'hide' });
  else if (element.webkitRequestFullscreen) await element.webkitRequestFullscreen();
  else throw new Error('Vollbild nicht verfügbar');
}

function RoomEntry({ onEnter }: { onEnter: (code: string) => void }) {
  const [value, setValue] = useState('');
  const code = normalizeRoomCode(value);
  const submit = (event: FormEvent) => { event.preventDefault(); if (isRoomCode(code)) onEnter(code); };
  return <main className="tv-gate">
    <form className="tv-gate__panel wk-panel wk-panel--header wk-frame" onSubmit={submit}>
      <h1 className="wk-display wk-gilded">Show-Display</h1>
      <p>Öffne am besten den Link „TV öffnen“ aus der Regie. Alternativ hier den Raumcode eingeben:</p>
      <Field label="Raumcode"><TextInput value={code} onChange={event => setValue(event.target.value)} maxLength={8} autoFocus autoComplete="off" placeholder="z. B. K7QF2M" /></Field>
      <Button type="submit" variant="ember" size="l" block disabled={!isRoomCode(code)} icon="eye">Display verbinden</Button>
    </form>
  </main>;
}

/** Einmalige Aktivierung: Browser erlauben Ton und Vollbild nur nach einer Benutzeraktion. */
function Activation({ state, code, onStart }: { state: PublicState; code: string; onStart: () => void }) {
  useEffect(() => {
    preloadSprites(['window', 'window_header', 'panel_gold', 'boss_back', 'boss_fill', 'boss_frame', 'title_ribbon']);
    preload3D(['chest-' + (state.islands[0]?.chest ?? 'classic'), 'coin', 'dungeon-wall', 'dungeon-brazier']);
  }, [state.islands]);
  return <main className="tv-gate tv-gate--hero" style={{ backgroundImage: `url(${skyArt()})` }}>
    <div className="tv-gate__panel tv-gate__panel--start">
      <p className="wk-eyebrow">NEXUS STUDIO · Raum {code}</p>
      <h1 className="wk-display wk-gilded tv-gate__logo">{state.title}</h1>
      <p className="wk-muted">Dieses Gerät ist die Bühne: Bild und Ton der Show. Ein Klick startet Ton und Vollbild.</p>
      <Button variant="ember" size="l" icon="play" onClick={onStart} autoFocus data-testid="tv-start">Show starten</Button>
      <p className="wk-muted tv-gate__hint"><Icon name="info" size={16} /> Tipp: Bildschirm auf 16:9, Ruhemodus deaktivieren, Lautstärke am TV/Beamer regeln.</p>
    </div>
  </main>;
}

/** Merkt, welche Szenen bereits live liefen. Nach Reload/Reconnect wird der Endzustand ohne Eröffnung gezeigt. */
function useSettled(code: string, key: string, fx: Fx[], kinds: Fx['kind'][]) {
  return useMemo(() => {
    const storageKey = `wk-scenes-${code}`;
    let played: string[] = [];
    try { played = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]') as string[]; } catch { /* leer */ }
    const before = played.includes(key);
    const latest = [...fx].reverse().find(item => kinds.includes(item.kind));
    const fresh = !!latest && serverNow() - latest.at < 12_000;
    if (!before) { try { sessionStorage.setItem(storageKey, JSON.stringify([...played, key].slice(-80))); } catch { /* ignorieren */ } }
    return kinds.length > 0 && (before || !fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, key]);
}

const sceneFx = SCENE_FX;

function Theatre({ state, players, code, online, windowed, soundLocked }: { state: PublicState; players: SceneProps['players']; code: string; online: boolean; windowed: boolean; soundLocked: boolean }) {
  const stage = useRef<HTMLElement>(null);
  const [quality, setQuality] = useQuality(state);
  const now = useServerNow(state.phase === 'CHALLENGE_ACTIVE' ? 200 : 1000);
  const [overlay, setOverlay] = useState<{ fx: Fx; until: number } | null>(null);
  const [idle, setIdle] = useState(false);
  const sceneKey = state.scene;
  const seen = useSettled(code, sceneKey, state.fx, sceneFx[state.phase] ?? []) || quality === 'static';
  const cinema = useCinema(state, quality, seen, !preview);
  const settled = cinema.skipped;

  // Bühnenmaß: --u = 1 % der Bühnenbreite → identische Komposition auf Laptop, Beamer und 4K-TV.
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const apply = () => { element.style.setProperty('--u', `${element.clientWidth / 100}px`); element.style.setProperty('--ss', String(element.clientWidth / 1920)); };
    apply();
    const observer = new ResizeObserver(apply); observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Audio: Regie steuert Pegel und Stimmung; Spannung steigt mit ablaufendem Timer.
  useEffect(() => { if (!preview) audio.setSettings(state.audio); }, [state.audio]);
  useEffect(() => { if (!preview) audio.setMood(state.paused ? 'silence' : state.mood); }, [state.mood, state.paused]);
  const timer = timerView(state, now);
  // Kritische Zeitphase: Ticks in den letzten fünf Sekunden (je Sekunde genau einmal).
  const critical = !preview && state.phase === 'CHALLENGE_ACTIVE' && timer.running && timer.countdown <= 0 && timer.seconds > 0 && timer.seconds <= 5 ? timer.seconds : 0;
  useEffect(() => { if (critical) audio.play('tick', { gain: critical <= 2 ? 1.3 : 0.9, rate: critical <= 2 ? 1.25 : 1, reverb: 0.05 }); }, [critical]);
  // Lobby: dezenter Klang, wenn jemand beitritt (nicht beim ersten Laden).
  const playerCount = Object.values(players).filter(player => !player.kicked).length;
  const lastCount = useRef<number | null>(null);
  useEffect(() => {
    if (!preview && lastCount.current !== null && playerCount > lastCount.current && state.phase === 'LOBBY') audio.synth('sparkle');
    lastCount.current = playerCount;
  }, [playerCount]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!preview) audio.setIntensity(state.phase === 'CHALLENGE_ACTIVE' && timer.running ? 1 - timer.fraction : 0); }, [state.phase, timer.running, Math.round(timer.fraction * 20)]);// eslint-disable-line react-hooks/exhaustive-deps

  const onFx = useCallback((fx: Fx) => {
    if (!preview) playFx(audio, fx, serverNow(), state.challenge?.startsAt);
    if (fx.kind === 'joker' || fx.kind === 'buzz' || fx.kind === 'correct' || fx.kind === 'wrong' || fx.kind === 'score') {
      setOverlay({ fx, until: Date.now() + (fx.kind === 'joker' ? 4200 : fx.kind === 'buzz' ? 2200 : 2600) });
    }
  }, [state.challenge?.startsAt]);
  useFxQueue(code, state.fx, onFx);
  useEffect(() => {
    if (!overlay) return;
    const timeout = setTimeout(() => setOverlay(null), Math.max(0, overlay.until - Date.now()));
    return () => clearTimeout(timeout);
  }, [overlay]);

  // Nächste Truhe/Szenenmodelle vorladen.
  useEffect(() => {
    const island = state.islands[state.islandIndex];
    if (quality === 'cinema' && island) preload3D([`chest-${island.chest}`, 'coin', 'coin-pile', 'goblet', 'dungeon-wall', 'dungeon-brazier', ...(island.isFinal ? ['chest-royal-key', 'crown'] : [])]);
  }, [state.islandIndex, state.islands, quality]);

  // Mauszeiger nach Inaktivität ausblenden.
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), 2500);
    const wake = () => { setIdle(false); clearTimeout(timer); timer = setTimeout(() => setIdle(true), 2500); };
    addEventListener('pointermove', wake);
    return () => { clearTimeout(timer); removeEventListener('pointermove', wake); };
  }, []);

  const props: SceneProps = { state, players, quality, settled, now, code };
  const scene = (() => {
    switch (state.phase) {
      case 'LOBBY': return <LobbyScene {...props} />;
      case 'INTRO': return <IntroScene {...props} />;
      case 'TEAM_INTRO': return <TeamsScene {...props} />;
      case 'WORLD_MAP': case 'ISLAND_INTRO': case 'TERRITORY_CAPTURE': return <MapScene {...props} />;
      case 'CHALLENGE_INTRO': case 'TIEBREAK': return <ArenaScene {...props} />;
      case 'CHALLENGE_ACTIVE': return <ChallengeScene {...props} />;
      case 'CHALLENGE_RESULT': return <ResultScene {...props} />;
      case 'REWARD': return <RewardScene {...props} />;
      case 'FINAL_UNLOCK': return <FinalUnlockScene {...props} />;
      case 'WINNER_REVEAL': return <WinnerScene {...props} />;
      case 'GAME_OVER': return <CreditsScene {...props} />;
    }
  })();
  const showScores = !['LOBBY', 'INTRO', 'TEAM_INTRO', 'WINNER_REVEAL', 'GAME_OVER'].includes(state.phase);
  return <main className={cx('tv-theatre', idle && !preview && 'is-idle', preview && 'is-preview')}>
    <section ref={stage} className={cx('tv-stage', `q-${quality}`, `phase-${state.phase.toLowerCase()}`, state.paused && 'is-paused', cinema.held && 'is-held')}
      style={{ '--trim': state.scenery.accent, '--intensity': state.scenery.atmosphere, '--cycle': `${state.scenery.motionSeconds}s`, '--sky': `url(${skyArt()})`, '--teams': state.teamOrder.length } as Style}
      aria-label={`Show-Bühne · ${phaseLabel[state.phase]}`} data-phase={state.phase} data-teams={state.teamOrder.length}>
      <div className="tv-sky" aria-hidden="true" />
      <div className="tv-atmosphere" aria-hidden="true"><i className="tv-rays" /><i className="tv-fog" /><i className="tv-fog tv-fog--near" /></div>
      <div className="tv-scene-host" key={`${sceneKey}#${cinema.take}`}>
        <div className="tv-camera" data-camera={cinema.frame.camera.move} style={{ '--cam-ms': `${cinema.frame.camera.ms}ms` } as Style}>{scene}</div>
      </div>
      <CinemaLayers view={cinema} state={state} quality={quality} />
      {showScores && !state.overlay && <ScoreBar state={state} />}
      {state.overlay && <SceneOverlay state={state} key={state.overlay} />}
      <div className="tv-frame" aria-hidden="true" />
      <div className="tv-brand" aria-hidden="true"><span className="tv-brand__crown" />NEXUS STUDIO</div>
      {overlay && !(state.overlay === 'standings' && overlay.fx.kind === 'score') && <FxOverlay fx={overlay.fx} state={state} quality={quality} key={overlay.fx.id} />}
      {state.paused && <div className="tv-status tv-status--pause" role="status"><Icon name="pause" size={60} /><span>Kurze Pause</span></div>}
      {!online && <div className="tv-status" role="status"><span className="wk-spinner" /> Verbindung wird wiederhergestellt …</div>}
      {windowed && !preview && <div className="tv-hint" role="status">Fenstermodus – Vollbild über die Bildschirmoptionen</div>}
      {soundLocked && <div className="tv-hint tv-hint--sound" role="status"><Icon name="mute" size={18} /> Ton aus – einmal klicken oder Taste drücken</div>}
      {!preview && <ScreenMenu quality={quality} onQuality={setQuality} />}
    </section>
  </main>;
}

function useQuality(state: PublicState): [Quality, (value: string) => void] {
  const [local, setLocal] = useState(() => { try { return localStorage.getItem(QUALITY_KEY) ?? 'project'; } catch { return 'project'; } });
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parsed = qualitySchema.safeParse(local);
  const quality: Quality = preview ? 'low' : reduced ? 'static' : parsed.success ? parsed.data : state.scenery.quality;
  const set = (value: string) => { try { localStorage.setItem(QUALITY_KEY, value); } catch { /* ignorieren */ } setLocal(value); };
  return [quality, set];
}

function FxOverlay({ fx, state, quality }: { fx: Fx; state: PublicState; quality: Quality }) {
  const team = fx.teamId ? state.teams[fx.teamId] : undefined;
  if (fx.kind === 'joker' && fx.jokerId && team) {
    const def = state.jokerDefs.find(item => item.id === fx.jokerId);
    return <div className="tv-overlay tv-overlay--joker"><JokerBadge jokerId={fx.jokerId} team={team} name={def?.name ?? 'Joker'} effect={def?.description} quality={quality} /></div>;
  }
  if (fx.kind === 'buzz' && team) {
    return <div className="tv-overlay tv-overlay--buzz" style={{ '--team': team.color } as Style} />;
  }
  if ((fx.kind === 'correct' || fx.kind === 'wrong') && team) {
    return <div className={`tv-overlay tv-overlay--${fx.kind}`} style={{ '--team': team.color } as Style}>
      <Icon name={fx.kind === 'correct' ? 'check' : 'cross'} size={220} /><span>{fx.kind === 'correct' ? `Richtig! Punkt für ${team.name}` : `Falsch – ${team.name} ist gesperrt`}</span>
    </div>;
  }
  if (fx.kind === 'score' && team) {
    return <div className="tv-overlay tv-overlay--score" style={{ '--team': team.color } as Style}>
      <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={70} /><span>{team.name}</span><b className="wk-num">{(fx.points ?? 0) > 0 ? '+' : ''}{fx.points}</b>
    </div>;
  }
  return null;
}

function ScreenMenu({ quality, onQuality }: { quality: Quality; onQuality: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return <div className={cx('tv-menu', open && 'is-open')}>
    <button className="tv-menu__toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Bildschirmoptionen"><Icon name="gear" size={26} /></button>
    {open && <div className="tv-menu__panel wk-panel wk-panel--plain wk-frame">
      <label className="wk-field"><span>Grafikprofil</span>
        <select value={quality} onChange={event => onQuality(event.target.value)} className="tv-menu__select">
          <option value="cinema">Kino (3D, alle Effekte)</option><option value="low">Sparsam (2D)</option><option value="static">Standbild</option>
        </select></label>
      <Button icon="eye" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : enterFullscreen()).catch(() => undefined)}>Vollbild wechseln</Button>
      <Button icon="sound" onClick={() => { void audio.unlock(); audio.synth('fanfare-short'); }}>Ton testen</Button>
    </div>}
  </div>;
}

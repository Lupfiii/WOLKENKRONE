// TV-Präsentation „Eigenes Spiel“: Spielvorstellung, Regeln, Live-Punktetafel, Ambiente, externer Bildschirm,
// Ergebnisenthüllung. Alles aus dem öffentlichen Zustand – nach Reload/Eingangswechsel sofort wieder korrekt.
import { FLOW_LABEL, TIMER_LABEL, WINNER_LABEL, type Quality, type TeamId } from '../../packages/contracts/index.js';
import type { PublicGame, PublicState } from '../../packages/core/index.js';
import { Particles } from '../../packages/graphics/Particles.js';
import { artwork } from '../../packages/graphics/scenery.js';
import { CountUp, GameIcon, Icon, Pips, TeamCrest, cx, type Style } from '../../packages/ui/index.js';
import { timerView } from '../shared/hooks.js';
import { pointsLabel } from '../shared/labels.js';

const JOKER_NAME = { time: 'Zeitkristall', oracle: 'Orakel', second: 'Zweite Chance', double: 'Doppelkrone' } as const;
const gameStyle = (game: PublicGame): Style => ({ '--game': game.color, '--game-accent': game.accent ?? '#f6d98f' });
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;

/** Siegbedingung in einem Satz (Publikum). */
export function winCondition(game: PublicGame): string {
  switch (game.flow.model) {
    case 'bestOf': return `Best of ${game.flow.rounds} – ${Math.floor(game.flow.rounds / 2) + 1} Rundensiege gewinnen.`;
    case 'target': return `Wer zuerst ${game.flow.target} ${game.scoring.unit} erreicht, gewinnt.`;
    case 'elimination': return 'Das letzte verbleibende Team gewinnt.';
    default: return `${WINNER_LABEL[game.winner.rule]} gewinnt.`;
  }
}

/** Große Spielvorstellung (Prüfungsvorstellung und Ansicht „Spielvorstellung“). */
export function CustomIntro({ state, game, quality, compact = false }: { state: PublicState; game: PublicGame; quality: Quality; compact?: boolean }) {
  const island = state.islands[state.islandIndex];
  return <div className={cx('tv-cg-intro', `tv-cg-intro--${game.av.intro}`, compact && 'is-compact')} style={gameStyle(game)}>
    {!compact && quality === 'cinema' && game.av.intro === 'epic' && <Particles kind="embers" density={0.7} />}
    <div className="tv-cg-intro__emblem"><GameIcon name={game.icon} size={compact ? 120 : 170} /></div>
    <p className="tv-eyebrow">{island?.name} · Eigenes Spiel{game.subtitle ? ` · ${game.subtitle}` : ''}</p>
    <h1 className="wk-display tv-cg-intro__title">{game.name}</h1>
    <p className="tv-cg-intro__desc">{game.description}</p>
    <ul className="tv-cg-intro__facts">
      {game.flow.model !== 'bestOf' && game.flow.model !== 'target' && game.flow.model !== 'elimination' && <li><Icon name="flag" size={30} /> {FLOW_LABEL[game.flow.model]}{['rounds', 'alternating', 'simultaneous'].includes(game.flow.model) ? ` · ${game.flow.rounds} Runden` : ''}</li>}
      {game.timer.mode !== 'none' && <li><Icon name="hourglass" size={30} /> {TIMER_LABEL[game.timer.mode]}{game.timer.mode !== 'stopwatch' ? ` · ${clock(game.timer.seconds)}` : ''}</li>}
      <li><Icon name="trophy" size={30} /> {winCondition(game)}</li>
      {island && <li><Icon name="coin" size={30} /> Belohnung: {pointsLabel(island.points)}</li>}
    </ul>
    {game.materials.length > 0 && !compact && <p className="tv-cg-intro__materials">Material: {game.materials.join(' · ')}</p>}
    <div className="tv-cg-intro__teams">{state.teamOrder.map(id => { const team = state.teams[id]!; return <span key={id} style={{ '--team': team.color } as Style}><TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={compact ? 50 : 70} />{team.name}</span>; })}</div>
  </div>;
}

/** Laufendes eigenes Spiel: Ansicht nach Regievorgabe. */
export function CustomScene({ state, now, quality, answered, total }: { state: PublicState; now: number; quality: Quality; answered: number; total: number }) {
  const game = state.trial?.game;
  const challenge = state.challenge;
  const custom = challenge?.custom;
  if (!game || !challenge || !custom) return null;
  const timer = timerView(state, now);
  const stopwatch = game.timer.mode === 'stopwatch';
  const elapsed = Math.max(0, Math.round(state.timer.durationMs / 1000) - timer.seconds);
  const shownSeconds = stopwatch ? (state.timer.status === 'idle' ? Math.round((custom.elapsedMs ?? 0) / 1000) : elapsed) : timer.seconds;
  const warn = !stopwatch && timer.running && game.timer.warnAtSec.some(limit => timer.seconds <= limit);
  const showScores = game.scoring.mode !== 'none' || game.winner.rule === 'vote';
  const ranked = [...state.teamOrder].sort((a, b) => (challenge.scores[b] ?? 0) - (challenge.scores[a] ?? 0));
  const lower = ['lowest', 'fastest', 'fewestErrors', 'placement'].includes(game.winner.rule);
  const leader = showScores ? (lower ? ranked.at(-1) : ranked[0]) : undefined;
  const timerBox = game.timer.mode !== 'none' && <div className={cx('tv-cg-timer', warn && 'is-warn', state.timer.status === 'paused' && 'is-paused')} role="timer">
    <span>{stopwatch ? 'Stoppuhr' : state.timer.status === 'paused' ? 'Pause' : 'Zeit'}</span><b className="wk-num">{clock(shownSeconds)}</b>
  </div>;
  const banners = <>
    {custom.notice && <p className="tv-cg-notice" key={custom.noticeAt}><Icon name="chat" size={34} /> {custom.notice}</p>}
    {custom.manualOpen.map(item => <p key={`${item.teamId}-${item.jokerId}`} className="tv-cg-joker" style={{ '--team': state.teams[item.teamId]?.color } as Style}>
      <Icon name="gem" size={30} /> {state.teams[item.teamId]?.name} setzt {JOKER_NAME[item.jokerId]} ein</p>)}
  </>;
  const countdown = timer.countdown > 0 && <div className="tv-countdown" key={timer.countdown} aria-live="assertive"><span className="wk-num">{timer.countdown}</span></div>;

  if (custom.view === 'external') return <div className="tv-scene tv-cg tv-cg--external" style={gameStyle(game)}>
    <div className="tv-cg-external">
      <GameIcon name={game.icon} size={90} />
      <p className="tv-eyebrow">Externes Spiel läuft</p>
      <h1 className="wk-display">{game.name}</h1>
      <p className="tv-sub">WOLKENKRONE wartet im Hintergrund – Stand, Zeit und Joker werden weiter geführt.</p>
      <div className="tv-cg-mini">{state.teamOrder.map(id => <span key={id} style={{ '--team': state.teams[id]!.color } as Style}><TeamCrest teamId={state.teams[id]!.id} crest={state.teams[id]!.crest} color={state.teams[id]!.color} shape={state.teams[id]!.shape} size={40} />
        {showScores ? <b className="wk-num">{challenge.scores[id] ?? 0}</b> : <b className="wk-num">{custom.roundWins[id] ?? 0}</b>}</span>)}</div>
      {timerBox}
    </div>
    {banners}
  </div>;

  if (custom.view === 'intro' || custom.view === 'rules') return <div className="tv-scene tv-cg" style={gameStyle(game)}>
    {custom.view === 'intro' ? <CustomIntro state={state} game={game} quality={quality} compact />
      : <article className="tv-cg-rules wk-panel wk-frame"><p className="tv-eyebrow">Spielregeln</p><h1 className="wk-display">{game.name}</h1>
        <p className="tv-cg-rules__text">{game.rules || game.description}</p>{game.quickHelp && <p className="tv-cg-rules__quick"><Icon name="info" size={30} /> {game.quickHelp}</p>}</article>}
    {banners}{countdown}
  </div>;

  if (custom.view === 'ambient') {
    const realm = game.backdrop === 'island' ? state.islands[state.islandIndex]?.realm : game.backdrop;
    return <div className="tv-scene tv-cg tv-cg--ambient" style={gameStyle(game)}>
      {realm && <img className="tv-cg-ambient__island" src={artwork(realm)} alt="" />}
      {quality !== 'static' && <Particles kind={game.av.particles === 'embers' ? 'embers' : 'gold'} density={0.35} />}
      <div className="tv-cg-ambient__panel">
        <b className="wk-display">{game.name}</b>
        <div className="tv-cg-mini">{state.teamOrder.map(id => <span key={id} style={{ '--team': state.teams[id]!.color } as Style}><TeamCrest teamId={state.teams[id]!.id} crest={state.teams[id]!.crest} color={state.teams[id]!.color} shape={state.teams[id]!.shape} size={34} />
          <b className="wk-num">{showScores ? challenge.scores[id] ?? 0 : custom.roundWins[id] ?? 0}</b></span>)}</div>
        {timerBox}
      </div>
      {banners}{countdown}
    </div>;
  }

  // Live-Punktetafel
  return <div className="tv-scene tv-cg tv-cg--board" style={gameStyle(game)}>
    <header className="tv-cg-board__head">
      <GameIcon name={game.icon} size={70} />
      <div><p className="tv-eyebrow">{custom.extra ? 'Stechen' : `Runde ${custom.round}${custom.planned ? ` von ${custom.planned}` : ''}`}{state.stechen ? ` · Stechen ${state.stechen.round}/${state.stechen.max}` : ''}</p><h1 className="wk-display">{game.name}</h1></div>
      {timerBox}
    </header>
    {custom.voting ? <div className="tv-cg-vote"><Icon name="group" size={80} /><h2 className="wk-display">Abstimmung läuft</h2><p className="tv-sub">Stimmt auf euren Smartphones für das beste Team – nicht für das eigene.</p>
      <p className="tv-answered"><b className="wk-num">{answered}</b> / {total} abgestimmt</p></div>
      : <div className={cx('tv-cg-board', `tv-cg-board--${state.teamOrder.length}`)}>
        {state.teamOrder.map(id => {
          const team = state.teams[id]!;
          const out = custom.eliminated.includes(id);
          return <section key={id} className={cx('tv-cg-team', leader === id && !out && 'is-leading', custom.turn === id && 'is-turn', out && 'is-out')} style={{ '--team': team.color } as Style}>
            <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={130} />
            <h2 className="wk-display">{team.name}</h2>
            {showScores && <p className="tv-cg-team__score"><CountUp value={challenge.scores[id] ?? 0} /><small>{game.scoring.unit}</small></p>}
            {(custom.planned ?? 0) > 1 || game.winner.rule === 'mostRounds' ? <Pips total={Math.max(1, game.flow.model === 'bestOf' ? Math.floor(game.flow.rounds / 2) + 1 : custom.planned ?? 1)} filled={custom.roundWins[id] ?? 0} color={team.color} label={`${team.name}: ${custom.roundWins[id] ?? 0} Rundensiege`} />
              : null}
            {custom.turn === id && <p className="tv-cg-team__turn">Am Zug</p>}
            {out && <p className="tv-cg-team__turn">Ausgeschieden</p>}
          </section>;
        })}
      </div>}
    <p className="tv-cg-board__rule"><Icon name="trophy" size={30} /> {winCondition(game)}</p>
    {banners}{countdown}
  </div>;
}

/** Ergebnisenthüllung eines eigenen Spiels: interner Endstand (hochzählend), dann Sieger. */
export function CustomResultBoard({ state }: { state: PublicState }) {
  const info = state.lastResult?.custom;
  if (!info) return null;
  const order = [...state.teamOrder].sort((a: TeamId, b: TeamId) => (info.scores[b] ?? 0) - (info.scores[a] ?? 0));
  return <div className="tv-cg-result">
    {order.map((id, index) => { const team = state.teams[id]!; return <span key={id} className={cx(state.lastResult?.winner === id && 'is-winner')} style={{ '--team': team.color, '--delay': `${0.6 + index * 0.5}s` } as Style}>
      <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={56} />
      <b>{team.name}</b>
      {info.showScores ? <><CountUp value={info.scores[id] ?? 0} ms={1800} /><small>{info.unit}</small></> : <small>{info.roundWins[id] ?? 0} Rundensiege</small>}
    </span>; })}
  </div>;
}

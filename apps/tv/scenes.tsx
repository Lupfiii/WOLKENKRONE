// TV-Szenen je Spielphase. Alle Größen relativ zur 16:9-Bühne (--u = 1 % der Bühnenbreite).
// „settled“ = Szene war bereits zu sehen (Reload/Reconnect) → Endzustand ohne erneute Eröffnungsanimation.
import { credits } from '../../packages/assets/registry.js';
import { CustomIntro, CustomResultBoard, CustomScene } from './CustomScenes.js';
import { useEffect, useState, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { JokerId, Quality, TeamId } from '../../packages/contracts/index.js';
import type { PublicState, PublicTeam } from '../../packages/core/index.js';
import { Atlas } from '../../packages/graphics/Atlas.js';
import { Particles } from '../../packages/graphics/Particles.js';
import { Scene3D } from '../../packages/graphics/Scene3D.js';
import { artwork } from '../../packages/graphics/scenery.js';
import type { Players } from '../../packages/net/room.js';
import { Icon, Pips, TeamCrest, cx, type Style, CountUp } from '../../packages/ui/index.js';
import { appUrl, timerView, useAnswered } from '../shared/hooks.js';
import { formatNumber, jokerIcon, kindHowTo, kindIcon, kindLabel, optionLetter, pointsLabel } from '../shared/labels.js';

export interface SceneProps { state: PublicState; players: Players; quality: Quality; settled: boolean; now: number; code: string }

const teamStyle = (color: string): Style => ({ '--team': color });
const chestFor = (state: PublicState, islandId?: string) => state.islands.find(island => island.id === islandId)?.chest ?? 'classic';

// ── Gemeinsame Elemente ─────────────────────────────────────────────────────
export function ScoreBar({ state }: { state: PublicState }) {
  return <footer className="tv-scorebar">
    {state.teamOrder.map(id => {
      const team = state.teams[id]!;
      return <div key={id} className="tv-scorebar__team" style={teamStyle(team.color)}>
        <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={44} />
        <span className="tv-scorebar__name">{team.name}</span>
        <span className="tv-scorebar__keys" aria-label={`${team.captured.length} Gebiete`}>{team.captured.map(id => <i key={id} />)}</span>
        <CountUp value={team.score} data-testid={`tv-score-${id}`} />
      </div>;
    })}
  </footer>;
}

function SceneTitle({ eyebrow, title, sub, settled }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; settled?: boolean }) {
  return <header className={cx('tv-title', settled && 'is-settled')}>
    {eyebrow && <p className="tv-eyebrow">{eyebrow}</p>}
    <h1 className="wk-display wk-gilded">{title}</h1>
    {sub && <p className="tv-sub">{sub}</p>}
  </header>;
}

// ── Lobby ───────────────────────────────────────────────────────────────────
export function LobbyScene({ state, players, code }: SceneProps) {
  const url = appUrl('play/', { room: code });
  const final = state.islands.at(-1);
  return <div className="tv-scene tv-lobby">
    <div className="tv-lobby__art" aria-hidden="true">
      {final && <img className="tv-lobby__isle" src={artwork(final.realm)} alt="" />}
      {state.islands[0] && <img className="tv-lobby__isle tv-lobby__isle--far" src={artwork(state.islands[0].realm)} alt="" />}
    </div>
    <div className="tv-lobby__brand">
      <p className="tv-eyebrow">NEXUS STUDIO präsentiert</p>
      <h1 className="wk-display wk-gilded tv-logo">{state.title}</h1>
      {state.tagline && <p className="tv-sub">{state.tagline}</p>}
      <div className="tv-join wk-panel wk-panel--gold wk-frame">
        <div className="tv-join__qr"><QRCodeSVG value={url} size={512} marginSize={2} bgColor="#fff8e6" fgColor="#120f16" title="QR-Code zum Mitspielen" /></div>
        <div className="tv-join__text">
          <p className="tv-eyebrow">Mitspielen</p>
          <p>QR-Code scannen oder Raumcode eingeben:</p>
          <p className="tv-join__code" data-testid="tv-room-code">{code}</p>
          <p className="tv-join__url">{url.replace(/^https?:\/\//, '').split('?')[0]}</p>
        </div>
      </div>
    </div>
    <div className="tv-lobby__teams">
      {state.teamOrder.map(id => {
        const team = state.teams[id]!;
        const members = Object.entries(players).filter(([, player]) => player.teamId === id && !player.kicked);
        return <section key={id} className="tv-roster" style={teamStyle(team.color)}>
          <header><TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={56} /><h2 className="wk-display">{team.name}</h2><b className="wk-num">{members.length}</b></header>
          <ul>{members.map(([uid, player]) => <li key={uid} className={cx(player.ready && 'is-ready')}>
            <span>{player.name}</span>{player.ready && <Icon name="check" size={22} label="bereit" />}
          </li>)}</ul>
          {members.length === 0 && <p className="tv-roster__empty">Wartet auf Mitstreiter …</p>}
        </section>;
      })}
    </div>
  </div>;
}

// ── Intro ───────────────────────────────────────────────────────────────────
export function IntroScene({ state, settled }: SceneProps) {
  return <div className={cx('tv-scene tv-intro', settled && 'is-settled')}>
    <div className="tv-intro__map"><Atlas islands={state.islands.map(island => ({ ...island, unlocked: true, owner: undefined }))} teams={state.teams} phase="WORLD_MAP" islandIndex={0} scenery={state.scenery} settled={settled} /></div>
    <div className="tv-intro__veil" />
    <div className="tv-intro__copy">
      <p className="tv-intro__line">Hoch über den Wolken schweben {state.islands.length} Reiche.</p>
      <p className="tv-intro__line">Nur ein Team wird sie alle vereinen.</p>
      <h1 className="wk-display wk-gilded tv-logo tv-intro__logo">{state.title}</h1>
      <p className="tv-eyebrow tv-intro__powered">powered by NEXUS STUDIO</p>
      <div className="tv-intro__teams">{state.teamOrder.map(id => { const team = state.teams[id]!; return <TeamCrest key={id} teamId={id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={64} />; })}</div>
    </div>
  </div>;
}

export function TeamsScene({ state, players, settled }: SceneProps) {
  return <div className={cx('tv-scene tv-teams', settled && 'is-settled')}>
    <SceneTitle eyebrow="Die Anwärter auf die Krone" title="Die Teams" settled={settled} />
    <div className="tv-heralds">
      {state.teamOrder.map((id, index) => {
        const team = state.teams[id]!;
        const members = Object.values(players).filter(player => player.teamId === id && !player.kicked);
        return <section key={id} className="tv-herald" style={{ ...teamStyle(team.color), '--delay': `${0.4 + index * 0.9}s` } as Style}>
          <div className="tv-herald__banner"><TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={150} /></div>
          <h2 className="wk-display">{team.name}</h2>
          {team.motto && <p className="tv-herald__motto">„{team.motto}“</p>}
          <p>{members.map(member => member.name).join(' · ') || '—'}</p>
        </section>;
      })}
    </div>
  </div>;
}

// ── Weltkarte, Inselintro, Eroberung ────────────────────────────────────────
export function MapScene({ state, settled }: SceneProps) {
  const island = state.islands[state.islandIndex];
  const focus = state.phase === 'ISLAND_INTRO' || state.phase === 'TERRITORY_CAPTURE';
  const owner = island?.owner ? state.teams[island.owner] : undefined;
  return <div className={cx('tv-scene tv-map', settled && 'is-settled')}>
    <Atlas islands={state.islands} teams={state.teams} phase={state.phase} islandIndex={state.islandIndex} scenery={state.scenery}
      focus={focus} hoist={state.phase === 'TERRITORY_CAPTURE'} settled={settled} />
    {state.phase === 'WORLD_MAP' && <SceneTitle eyebrow={state.title} title="Atlas der Reiche" sub={island ? `Nächstes Ziel: ${island.name} · ${pointsLabel(island.points)}` : undefined} settled={settled} />}
    {state.phase === 'ISLAND_INTRO' && island && <div className="tv-island-card wk-panel wk-panel--header wk-frame" key={island.id}>
      <p className="tv-eyebrow">{island.isFinal ? 'Das Finale' : `Reich ${state.islandIndex + 1} von ${state.islands.length}`}</p>
      <h1 className="wk-display wk-gilded">{island.name}</h1>
      {island.lore && <p className="tv-lore">{island.lore}</p>}
      <div className="tv-island-card__facts">
        <span><Icon name="coin" size={34} /> {pointsLabel(island.points)}</span>
        <span><Icon name="trophy" size={34} /> Best of {island.trialCount}</span>
        {island.doubled?.map(id => <span key={id} style={teamStyle(state.teams[id]!.color)} className="tv-doubled"><Icon name="crown" size={34} /> Doppelkrone: {state.teams[id]!.name}</span>)}
      </div>
    </div>}
    {state.phase === 'TERRITORY_CAPTURE' && owner && island && <div className="tv-capture" style={teamStyle(owner.color)}>
      <p className="tv-eyebrow">Gebiet erobert</p>
      <TeamCrest teamId={owner.id} crest={owner.crest} color={owner.color} secondary={owner.secondary} shape={owner.shape} size={110} className="tv-capture__crest" />
      <h1 className="wk-display">{owner.name}</h1>
      <p className="tv-sub">erobert {island.name}</p>
    </div>}
    {state.phase === 'TERRITORY_CAPTURE' && owner && !settled && <Particles kind="confetti" colors={[owner.color, '#fff0c4', '#e6c98a']} burst density={0.9} />}
  </div>;
}

// ── Prüfungsvorstellung (Arena) ─────────────────────────────────────────────
export function ArenaScene({ state, quality, settled }: SceneProps) {
  const trial = state.trial;
  const island = state.islands[state.islandIndex];
  if (!trial) return null;
  const tiebreak = state.phase === 'TIEBREAK' || trial.isTiebreak;
  return <div className={cx('tv-scene tv-arena', settled && 'is-settled')}>
    <Scene3D kind="arena" quality={quality} settled={settled} className="tv-3d" fallback={<div className="tv-arena__fallback" />} />
    <div className="tv-arena__vignette" />
    {state.phase === 'TIEBREAK' ? <div className="tv-tiebreak">
      <p className="tv-eyebrow">Gleichstand nach dem Finale</p>
      <h1 className="wk-display wk-gilded">Die Entscheidung</h1>
      <p className="tv-sub">Eine letzte Prüfung vergibt die Wolkenkrone.</p>
    </div> : trial.game ? <CustomIntro state={state} game={trial.game} quality={quality} /> : <article className="tv-scroll" key={`${trial.id}-${trial.attempt}`}>
      <p className="tv-eyebrow">{tiebreak ? 'Entscheidungsprüfung' : `${island?.name} · Prüfung ${trial.index + 1} von ${trial.count}`}{state.stechen ? ` · Stechen ${state.stechen.round} von ${state.stechen.max}` : trial.attempt > 1 ? ` · Versuch ${trial.attempt}` : ''}</p>
      <div className="tv-scroll__kind"><Icon name={kindIcon[trial.kind]} size={64} /><span>{kindLabel[trial.kind]}</span></div>
      <h1 className="wk-display">{trial.title}</h1>
      <p className="tv-scroll__intro">{trial.intro || kindHowTo[trial.kind]}</p>
      {trial.goal && <p className="tv-scroll__goal"><Icon name="flag" size={30} /> {trial.goal}</p>}
      <p className="tv-scroll__meta">
        <span><Icon name="hourglass" size={30} /> {trial.timeLimitSec} Sekunden{trial.kind !== 'challenge' ? ' je Frage' : ''}</span>
        {trial.kind !== 'challenge' && <span><Icon name="scroll" size={30} /> {trial.questionCount} {trial.questionCount === 1 ? 'Frage' : 'Fragen'}</span>}
        {trial.target && <span><Icon name="target" size={30} /> {trial.target} Treffer gewinnen</span>}
      </p>
    </article>}
    {!tiebreak && <BestOf state={state} />}
  </div>;
}

function BestOf({ state }: { state: PublicState }) {
  const trial = state.trial;
  if (!trial || trial.isTiebreak) return null;
  return <div className="tv-bestof">
    {state.teamOrder.map(id => <span key={id} style={teamStyle(state.teams[id]!.color)}>
      <TeamCrest teamId={state.teams[id]!.id} crest={state.teams[id]!.crest} color={state.teams[id]!.color} secondary={state.teams[id]!.secondary} shape={state.teams[id]!.shape} size={36} />
      <Pips total={trial.winsNeeded} filled={trial.wins[id] ?? 0} color={state.teams[id]!.color} label={`${state.teams[id]!.name}: ${trial.wins[id] ?? 0} Siege`} />
    </span>)}
  </div>;
}

// ── Laufende Prüfung ────────────────────────────────────────────────────────
export function ChallengeScene({ state, now, code, players, quality }: SceneProps) {
  const challenge = state.challenge;
  const trial = state.trial;
  const answered = useAnswered(code, challenge?.akey);
  if (!challenge || !trial) return null;
  const timer = timerView(state, now);
  const question = challenge.question;
  const reveal = challenge.stage === 'revealed' ? challenge.reveal : undefined;
  const total = Object.values(players).filter(player => !player.kicked).length;
  const urgent = timer.running && timer.seconds <= 5;
  if (challenge.kind === 'custom') return <CustomScene state={state} now={now} quality={quality} answered={answered} total={total} />;
  return <div className={cx('tv-scene tv-challenge', `tv-challenge--${challenge.kind}`)}>
    <header className="tv-challenge__head">
      <span className="tv-chip"><Icon name={kindIcon[trial.kind]} size={34} />{trial.title}</span>
      {question && <span className="tv-chip">Frage {question.index + 1} / {question.count}</span>}
      <span className="tv-chip tv-chip--scores">{state.teamOrder.map(id => <b key={id} style={teamStyle(state.teams[id]!.color)}>{challenge.scores[id] ?? 0}</b>)}</span>
    </header>

    {timer.countdown > 0 ? <div className="tv-countdown" key={timer.countdown} aria-live="assertive"><span className="wk-num">{timer.countdown}</span></div> : <>
      {challenge.kind === 'challenge' ? <div className="tv-live">
        <p className="tv-eyebrow">Live-Challenge</p>
        <h1 className="wk-display">{trial.goal}</h1>
        <p className={cx('tv-live__clock wk-num', urgent && 'is-urgent')}>{Math.floor(timer.seconds / 60)}:{String(timer.seconds % 60).padStart(2, '0')}</p>
        {challenge.stage !== 'open' && <p className="tv-sub">Zeit abgelaufen – die Spielleitung entscheidet.</p>}
      </div> : <div className="tv-question wk-panel wk-frame" key={`${challenge.key}-${question?.index}`}>
        <p className="tv-question__prompt">{question?.prompt}</p>
        {challenge.kind === 'quiz' && question?.options && <ol className="tv-options">
          {question.options.map((option, index) => <li key={index} className={cx(reveal && (reveal.correct === index ? 'is-correct' : 'is-wrong'))}>
            <b>{optionLetter(index)}</b><span>{option}</span>
          </li>)}
        </ol>}
        {challenge.kind === 'vote' && question?.options && <VoteOptions options={question.options} tally={reveal?.tally} majority={reveal?.majority} />}
        {challenge.kind === 'vote' && !reveal && <p className="tv-vote-hint"><Icon name="group" size={34} /> Geheim abstimmen – die Mehrheit im Raum zählt</p>}
        {challenge.kind === 'estimate' && !reveal && <p className="tv-estimate-hint"><Icon name="target" size={40} /> Schätzt auf euren Smartphones{question?.unit ? ` (in ${question.unit})` : ''}</p>}
        {challenge.kind === 'buzzer' && !reveal && <BuzzerState state={state} />}
        {reveal && <Reveal state={state} />}
      </div>}
      {challenge.kind !== 'challenge' && <div className="tv-progress">
        {challenge.akey && !reveal && <span className="tv-answered"><Icon name="group" size={34} /> <b className="wk-num">{answered}</b> / {total} {challenge.kind === 'vote' ? 'abgestimmt' : 'geantwortet'}</span>}
        {challenge.kind === 'buzzer' && <span className="tv-answered"><Icon name="target" size={34} /> Ziel: {trial.target} Treffer</span>}
      </div>}
      {challenge.kind !== 'challenge' && challenge.stage !== 'revealed' && challenge.stage !== 'buzzed' && <TimerBar fraction={timer.fraction} seconds={timer.seconds} urgent={urgent} paused={state.timer.status === 'paused'} />}
    </>}
  </div>;
}

function TimerBar({ fraction, seconds, urgent, paused }: { fraction: number; seconds: number; urgent: boolean; paused: boolean }) {
  return <div className={cx('tv-timer', urgent && 'is-urgent', paused && 'is-paused')} style={{ '--value': fraction } as Style} role="timer" aria-label={`${seconds} Sekunden`}>
    <i className="tv-timer__back" /><i className="tv-timer__ghost" /><i className="tv-timer__fill" /><i className="tv-timer__frame" />
    <b className="wk-num">{paused ? 'Pause' : seconds}</b>
  </div>;
}

function BuzzerState({ state }: { state: PublicState }) {
  const challenge = state.challenge!;
  const winner = challenge.buzzWinner;
  const locked = Object.keys(challenge.locked ?? {}) as TeamId[];
  if (winner) {
    const team = state.teams[winner.teamId]!;
    return <div className="tv-buzzed" style={teamStyle(team.color)}>
      <Icon name="bolt" size={80} />
      <div><p className="tv-eyebrow">Buzzer!</p><h2 className="wk-display">{winner.name}</h2><p>{team.name}</p></div>
    </div>;
  }
  return <div className="tv-buzzer-open">
    <span className="tv-buzzer-open__dot" />
    <span>Buzzer frei!</span>
    {locked.map(id => <span key={id} className="tv-locked" style={teamStyle(state.teams[id]!.color)}><Icon name="lock" size={30} /> {state.teams[id]!.name} gesperrt</span>)}
  </div>;
}

/** Optionen der Mehrheitsfrage; nach der Auszählung mit Stimmenbalken und hervorgehobener Mehrheit. */
function VoteOptions({ options, tally, majority = [] }: { options: string[]; tally?: number[]; majority?: number[] }) {
  const total = tally?.reduce((sum, count) => sum + count, 0) ?? 0;
  return <ol className={cx('tv-options tv-options--vote', tally && 'is-counted')}>
    {options.map((option, index) => {
      const count = tally?.[index] ?? 0;
      const share = total ? count / total : 0;
      return <li key={index} className={cx(tally && (majority.includes(index) ? 'is-majority' : 'is-minority'))} style={{ '--share': share, '--delay': `${index * 0.18}s` } as Style}>
        {tally && <i className="tv-options__bar" aria-hidden="true" />}
        <b>{optionLetter(index)}</b><span>{option}</span>
        {tally && <em className="wk-num">{count} · {Math.round(share * 100)} %</em>}
      </li>;
    })}
  </ol>;
}

function Reveal({ state }: { state: PublicState }) {
  const challenge = state.challenge!;
  const reveal = challenge.reveal!;
  const winner = reveal.winner ? state.teams[reveal.winner] : undefined;
  return <div className="tv-reveal">
    {reveal.numeric !== undefined && <p className="tv-reveal__number"><span className="tv-eyebrow">Lösung</span><b className="wk-num">{formatNumber(reveal.numeric)}</b> {reveal.unit}</p>}
    {reveal.answer && <p className="tv-reveal__answer"><span className="tv-eyebrow">Antwort</span><b>{reveal.answer}</b></p>}
    <div className="tv-reveal__teams">{state.teamOrder.map(id => {
      const team = state.teams[id]!;
      const entry = reveal.perTeam[id];
      return <div key={id} className={cx('tv-reveal__team', reveal.winner === id && 'is-winner')} style={teamStyle(team.color)}>
        <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={40} /><span>{team.name}</span>
        {entry && reveal.correct !== undefined && <b className="wk-num">{entry.correct}/{entry.total} richtig</b>}
        {entry && reveal.tally && <b className="wk-num">{entry.correct}/{entry.total} mit der Mehrheit</b>}
        {entry?.value !== undefined && <b className="wk-num">Median {formatNumber(entry.value)} · ±{formatNumber(entry.delta ?? 0)}</b>}
        {entry && reveal.numeric !== undefined && entry.value === undefined && <b>keine Schätzung</b>}
      </div>;
    })}</div>
    <p className="tv-reveal__verdict">{winner ? <><Icon name="star" size={40} /> Punkt für {winner.name}</> : 'Kein Punkt in dieser Runde'}</p>
    {reveal.explanation && <p className="tv-reveal__explain">{reveal.explanation}</p>}
  </div>;
}

// ── Prüfungsergebnis ────────────────────────────────────────────────────────
export function ResultScene({ state, quality, settled }: SceneProps) {
  const winner = state.lastResult?.winner ? state.teams[state.lastResult.winner] : undefined;
  return <div className={cx('tv-scene tv-result', settled && 'is-settled')}>
    {winner && <Scene3D kind="trophy" quality={quality} color={winner.color} settled={settled} className="tv-3d tv-3d--side" fallback={<div className="tv-trophy-fallback"><Icon name="trophy" size={260} /></div>} />}
    <div className="tv-result__copy" style={winner ? teamStyle(winner.color) : undefined}>
      <p className="tv-eyebrow">{state.lastResult?.trialTitle}</p>
      <h1 className="wk-display wk-gilded">{winner ? (state.lastResult?.custom ? 'Spiel gewonnen' : 'Prüfung gewonnen') : 'Unentschieden'}</h1>
      <CustomResultBoard state={state} />
      {winner && <p className="tv-result__team"><TeamCrest teamId={winner.id} crest={winner.crest} color={winner.color} secondary={winner.secondary} shape={winner.shape} size={72} /> {winner.name}</p>}
      <BestOf state={state} />
    </div>
    {winner && !settled && quality !== 'static' && <Particles kind={state.lastResult?.custom?.particles === 'confetti' ? 'confetti' : state.lastResult?.custom?.particles === 'embers' ? 'embers' : 'gold'} colors={state.lastResult?.custom?.particles === 'confetti' ? [winner.color, '#fff0c4', '#e6c98a'] : undefined} density={0.6} />}
  </div>;
}

// ── Belohnung ───────────────────────────────────────────────────────────────
export function RewardScene({ state, quality, settled }: SceneProps) {
  const island = state.islands[state.islandIndex];
  const owner = island?.owner ? state.teams[island.owner] : undefined;
  const doubled = !!(island?.owner && island.doubled?.includes(island.owner));
  const points = (island?.points ?? 0) * (doubled ? 2 : 1);
  const [count, setCount] = useState(settled ? points : 0);
  useEffect(() => {
    if (settled) { setCount(points); return; }
    let value = 0;
    const start = setTimeout(() => {
      const timer = setInterval(() => { value++; setCount(value); if (value >= points) clearInterval(timer); }, Math.max(60, 900 / Math.max(1, points)));
    }, 1800);
    return () => clearTimeout(start);
  }, [points, settled]);
  if (!island || !owner) return null;
  return <div className={cx('tv-scene tv-reward', settled && 'is-settled')}>
    <Scene3D kind="reward" quality={quality} chest={chestFor(state, island.id)} color={owner.color} settled={settled} className="tv-3d"
      fallback={<div className="tv-chest-fallback"><Icon name="chest" size={300} /></div>} />
    <div className="tv-reward__copy" style={teamStyle(owner.color)}>
      <p className="tv-eyebrow">Schatz von {island.name}</p>
      <p className="tv-reward__points wk-num">+{count}</p>
      <p className="tv-sub">{pointsLabel(points)} für {owner.name}{doubled ? ' · Doppelkrone ×2' : ''}</p>
    </div>
    {!settled && quality !== 'static' && <Particles kind="gold" density={0.8} />}
  </div>;
}

export function FinalUnlockScene({ state, quality, settled }: SceneProps) {
  const island = state.islands[state.islandIndex];
  return <div className={cx('tv-scene tv-final', settled && 'is-settled')}>
    <Scene3D kind="final-unlock" quality={quality} settled={settled} className="tv-3d" fallback={<div className="tv-chest-fallback"><Icon name="key" size={300} /></div>} />
    <div className="tv-final__copy">
      <p className="tv-eyebrow">Das letzte Reich öffnet sich</p>
      <h1 className="wk-display wk-gilded">{island?.name ?? 'Finale'}</h1>
      <p className="tv-sub">{island ? `${pointsLabel(island.points)} · Best of ${island.trialCount}` : ''}</p>
    </div>
  </div>;
}

// ── Siegerehrung und Abspann ────────────────────────────────────────────────
export function WinnerScene({ state, quality, settled }: SceneProps) {
  const [stage, setStage] = useState<'drum' | 'reveal'>(settled ? 'reveal' : 'drum');
  useEffect(() => { if (settled) { setStage('reveal'); return; } const timer = setTimeout(() => setStage('reveal'), 2700); return () => clearTimeout(timer); }, [settled]);
  const winner = state.winner ? state.teams[state.winner] : undefined;
  const keys = winner ? winner.captured.map(id => chestFor(state, id)) : [];
  return <div className={cx('tv-scene tv-winner', stage === 'reveal' && 'is-revealed', settled && 'is-settled')}>
    {stage === 'reveal' && <Scene3D kind="crown" quality={quality} color={winner?.color ?? '#e6c98a'} keys={keys} settled={settled} className="tv-3d"
      fallback={<div className="tv-crown-fallback"><Icon name="crown" size={340} /></div>} />}
    {stage === 'drum' ? <div className="tv-drum"><p className="tv-eyebrow">Die Wolkenkrone geht an …</p></div> : <div className="tv-winner__copy" style={winner ? teamStyle(winner.color) : undefined}>
      <p className="tv-eyebrow">{winner ? 'Träger der Wolkenkrone' : 'Geteilte Krone'}</p>
      <h1 className="wk-display wk-gilded tv-winner__name" data-testid="tv-winner">{winner ? winner.name : 'Unentschieden'}</h1>
      <ol className="tv-ranking">{state.ranking.map((id, index) => <li key={id} style={teamStyle(state.teams[id]!.color)}>
        <span className="wk-num">{index + 1}.</span><TeamCrest teamId={state.teams[id]!.id} crest={state.teams[id]!.crest} color={state.teams[id]!.color} secondary={state.teams[id]!.secondary} shape={state.teams[id]!.shape} size={40} />
        <strong>{state.teams[id]!.name}</strong><b className="wk-num">{state.teams[id]!.score}</b>
      </li>)}</ol>
    </div>}
    {stage === 'reveal' && quality !== 'static' && <Particles kind="confetti" colors={[winner?.color ?? '#e6c98a', '#fff0c4', '#ffc266', '#e6c98a']} density={settled ? 0.5 : 1.2} />}
  </div>;
}

export function CreditsScene({ state, quality }: SceneProps) {
  const winner = state.winner ? state.teams[state.winner] : undefined;
  return <div className="tv-scene tv-credits">
    <Scene3D kind="vault" quality={quality} color={winner?.color ?? '#e6c98a'} className="tv-3d" fallback={<div className="tv-chest-fallback"><Icon name="chest" size={260} /></div>} />
    <div className="tv-credits__copy">
      <h1 className="wk-display wk-gilded">{state.title}</h1>
      <p className="tv-sub">{winner ? `${winner.name} trägt die Wolkenkrone` : 'Die Krone wird geteilt'}</p>
    </div>
    <div className="tv-credits__roll">
        <p><span>Eine Show von</span> NEXUS STUDIO</p>
        {credits().map(([role, text]) => <p key={role}><span>{role}</span> {text}</p>)}
        <p><span>Danke fürs Mitspielen!</span></p>
    </div>
  </div>;
}

/** Von der Regie eingeblendete Zusatzszene (Zwischenstand, Weltkarte, Logo) über dem laufenden Bild. */
export function SceneOverlay({ state }: { state: PublicState }) {
  if (!state.overlay) return null;
  if (state.overlay === 'logo') return <div className="tv-overlay-scene tv-overlay-scene--logo">
    <p className="tv-eyebrow">NEXUS STUDIO präsentiert</p>
    <h1 className="wk-display wk-gilded tv-logo">{state.title}</h1>
    {state.tagline && <p className="tv-sub">{state.tagline}</p>}
  </div>;
  if (state.overlay === 'map') return <div className="tv-overlay-scene tv-overlay-scene--map">
    <Atlas islands={state.islands} teams={state.teams} phase={state.phase === 'LOBBY' ? 'WORLD_MAP' : state.phase} islandIndex={state.islandIndex} scenery={state.scenery} settled />
    <SceneTitle eyebrow="Zwischenstand der Reise" title="Atlas der Reiche" />
  </div>;
  return <div className="tv-overlay-scene tv-overlay-scene--standings">
    <SceneTitle eyebrow="Zwischenstand" title="Die Wertung" />
    <ol className="tv-standings">{state.ranking.map((id, index) => {
      const team = state.teams[id]!;
      return <li key={id} style={teamStyle(team.color)}>
        <span className="tv-standings__rank wk-num">{index + 1}</span>
        <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={64} />
        <div><h2 className="wk-display">{team.name}</h2>
          <p>{team.captured.length ? team.captured.map(islandId => state.islands.find(island => island.id === islandId)?.name).join(' · ') : 'Noch kein Gebiet'}</p></div>
        <b className="wk-num">{team.score}</b>
      </li>;
    })}</ol>
  </div>;
}

/** Eigene Identität je Joker: Farbe, Effektebene, Partikel. Inhaltliche Wirkung kommt aus der Joker-Definition. */
const jokerLook: Record<JokerId, { color: string; particles: string[] }> = {
  time: { color: '#6fe3ff', particles: ['#6fe3ff', '#d9f7ff', '#ffffff'] },
  oracle: { color: '#c49bff', particles: ['#c49bff', '#efe2ff', '#8f6bff'] },
  second: { color: '#7fe3a0', particles: ['#7fe3a0', '#e0ffe9', '#3fbf7a'] },
  double: { color: '#ffcf5a', particles: ['#ffc266', '#fff0c4', '#e6a63a'] },
};

export function JokerBadge({ jokerId, team, name, effect, quality = 'cinema' }: { jokerId: JokerId; team: Pick<PublicTeam, 'name' | 'color' | 'secondary' | 'shape'> & { crest?: PublicTeam['crest']; id?: string }; name: string; effect?: string; quality?: Quality }) {
  const look = jokerLook[jokerId];
  return <div className={cx('tv-joker', `tv-joker--${jokerId}`)} style={{ ...teamStyle(team.color), '--joker': look.color } as Style}>
    <div className="tv-joker__fx" aria-hidden="true">
      {jokerId === 'time' && <><i className="tv-joker__ring" /><i className="tv-joker__ring tv-joker__ring--b" /><i className="tv-joker__ring tv-joker__ring--c" /></>}
      {jokerId === 'oracle' && <><i className="tv-joker__wave" /><i className="tv-joker__wave" /><i className="tv-joker__wave" /></>}
      {jokerId === 'second' && <i className="tv-joker__rewind" />}
      {jokerId === 'double' && <><i className="tv-joker__rays" /><b className="tv-joker__times">×2</b></>}
      <i className="tv-joker__flash" />
    </div>
    {quality !== 'static' && <Particles kind={jokerId === 'double' ? 'gold' : 'embers'} colors={look.particles} burst density={quality === 'low' ? 0.4 : 0.8} />}
    <div className="tv-joker-card">
      <div className="tv-joker-card__face wk-slot wk-frame wk-slot--legendary"><Icon name={jokerIcon[jokerId]} size={150} /></div>
      <p className="tv-eyebrow">Joker aktiviert</p>
      <h2 className="wk-display">{name}</h2>
      <p className="tv-joker-card__team">{team.crest && <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={44} />}{team.name}</p>
      {effect && <p className="tv-joker-card__effect">{effect}</p>}
    </div>
  </div>;
}

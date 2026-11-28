// Player Controller: Beitritt per Raumcode/QR, Team, Bereitschaft, Buzzer, Antworten, Schätzungen, Joker.
// Zeigt ausschließlich die Bedienelemente der aktuellen Phase. Smartphones bleiben stumm (Audio nur am TV), nutzen Haptik.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { phoneSound } from '../../packages/audio/feedback.js';
import { onValue, ref } from 'firebase/database';
import type { JokerId, TeamId } from '../../packages/contracts/index.js';
import type { PublicState, PublicTeam } from '../../packages/core/index.js';
import { explainError, firebase } from '../../packages/net/firebase.js';
import { isRoomCode, normalizeRoomCode, paths } from '../../packages/net/paths.js';
import { buzz, changeTeam, joinRoom, leaveRoom, requestJoker, setReady, submitAnswer } from '../../packages/net/room.js';
import { Bar, Button, CountUp, Field, Icon, Panel, Pips, TeamCrest, TeamIconProvider, TextInput, cx, useUi, type Style } from '../../packages/ui/index.js';
import { ConnectionBadge, ErrorScreen, Loading, SetupHint } from '../shared/components.js';
import { TeamIconEditor } from '../shared/TeamIconEditor.js';
import {
  initialRoom, rememberRoom, timerView, useAnonymousUser, useConnection, usePlayers, usePresence, usePublic, useServerNow, useWakeLock,
  useTeamIcons, useIconPolicy,
} from '../shared/hooks.js';
import { formatNumber, jokerIcon, jokerRarity, jokerWhen, kindHowTo, kindIcon, kindLabel, optionLetter, phaseLabel, pointsLabel } from '../shared/labels.js';
import './play.css';

const ROOM_KEY = 'wk-play-room';
const NAME_KEY = 'wk-player-name';
const vibrate = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern); } catch { /* nicht unterstützt */ } };

export function Play() {
  const { user, error: authError } = useAnonymousUser();
  const [code, setCode] = useState<string | null>(() => { const value = initialRoom(ROOM_KEY); return value && isRoomCode(value) ? value : null; });
  const { state, error } = usePublic(code, !!user);
  const players = usePlayers(code, !!user);
  const teamIcons = useTeamIcons(code, !!user);
  const online = useConnection();
  const me = user ? players[user.uid] : undefined;
  usePresence(code, user?.uid, 'player', !!me && !me.kicked);
  useWakeLock(!!me && !me.kicked);

  const enter = (value: string | null) => { setCode(value); rememberRoom(ROOM_KEY, value); };

  if (authError) return <SetupHint error={authError} />;
  if (!user) return <Loading label="Anmeldung …" />;
  if (!code) return <EnterCode onEnter={enter} />;
  if (error) return <SetupHint error={error} />;
  if (state === undefined) return <Loading label={`Raum ${code} wird geladen …`} />;
  if (state === null) return <ErrorScreen title="Raum nicht gefunden" message={`Zum Code ${code} gibt es keine laufende Show. Bitte den Code auf dem Bildschirm prüfen.`}
    action={<Button variant="ember" onClick={() => enter(null)}>Anderen Code eingeben</Button>} />;
  if (me?.kicked) return <ErrorScreen title="Entfernt" message="Die Spielleitung hat dich aus dieser Show entfernt." action={<Button onClick={() => enter(null)}>Anderen Raum betreten</Button>} />;

  const team = me ? state.teams[me.teamId] : undefined;
  return <TeamIconProvider value={teamIcons}><div className="play" style={team ? { '--team': team.color } as Style : undefined}>
    <header className="play-top">
      <div className="play-top__brand"><span className="wk-display wk-gilded">Wolkenkrone</span><span className="wk-eyebrow">{code}</span></div>
      <div className="play-top__tools">
        <SoundToggle />
        <ConnectionBadge online={online} label={online ? undefined : 'Offline'} />
      </div>
    </header>
    {!me ? <Join state={state} code={code} uid={user.uid} players={players} onLeave={() => enter(null)} />
      : <Controller state={state} code={code} uid={user.uid} name={me.name} teamId={me.teamId} ready={me.ready} players={players} onLeave={() => enter(null)} />}
    {!online && <div className="play-offline" role="alert">Verbindung unterbrochen – deine Eingaben bleiben erhalten, wir verbinden automatisch neu.</div>}
  </div></TeamIconProvider>;
}

function EnterCode({ onEnter }: { onEnter: (code: string) => void }) {
  const [value, setValue] = useState('');
  const code = normalizeRoomCode(value);
  const submit = (event: FormEvent) => { event.preventDefault(); if (isRoomCode(code)) onEnter(code); };
  return <main className="play play--center">
    <form className="play-enter" onSubmit={submit}>
      <div className="wk-crest" aria-hidden="true" />
      <h1 className="wk-display wk-gilded play-title">Wolkenkrone</h1>
      <p className="wk-muted">Gib den Raumcode vom Bildschirm ein – oder scanne den QR-Code.</p>
      <Field label="Raumcode">
        <TextInput value={code} onChange={event => setValue(event.target.value)} inputMode="text" autoCapitalize="characters" autoComplete="off"
          spellCheck={false} maxLength={8} placeholder="z. B. K7QF2M" className="play-code-input" aria-invalid={code.length === 6 && !isRoomCode(code)} />
      </Field>
      {code.length === 6 && !isRoomCode(code) && <p className="play-warn">Codes enthalten keine I, O, 0 oder 1.</p>}
      <Button type="submit" variant="ember" size="l" block disabled={!isRoomCode(code)} icon="play">Weiter</Button>
    </form>
  </main>;
}

function Join({ state, code, uid, players, onLeave }: { state: PublicState; code: string; uid: string; players: Record<string, { teamId: TeamId; kicked?: boolean }>; onLeave: () => void }) {
  const { toast } = useUi();
  const [name, setName] = useState(() => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const [teamId, setTeamId] = useState<TeamId | null>(null);
  const [busy, setBusy] = useState(false);
  const counts = useMemo(() => {
    const result: Partial<Record<TeamId, number>> = {};
    for (const player of Object.values(players)) if (!player.kicked) result[player.teamId] = (result[player.teamId] ?? 0) + 1;
    return result;
  }, [players]);
  const open = (state.phase === 'LOBBY' || state.lateJoin) && !state.lobbyLocked;
  if (!open) return <ErrorScreen title="Beitritt geschlossen" message={state.lobbyLocked ? 'Die Spielleitung hat die Lobby gesperrt.' : 'Die Show läuft bereits. Ein Beitritt ist erst in der nächsten Lobby möglich.'}
    action={<Button onClick={onLeave}>Zurück</Button>} />;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!teamId || !name.trim() || busy) return;
    setBusy(true);
    try {
      localStorage.setItem(NAME_KEY, name.trim());
      await joinRoom(code, uid, name, teamId);
      vibrate(30);
    } catch (error) {
      toast(explainError(error), 'error');
    } finally { setBusy(false); }
  };
  return <main className="play-main">
    <form onSubmit={submit} className="play-join">
      <p className="wk-eyebrow">{state.title}</p>
      <h1 className="wk-display play-h1">Schließe dich einem Team an</h1>
      <Field label="Dein Name"><TextInput value={name} onChange={event => setName(event.target.value.slice(0, 24))} maxLength={24} required autoComplete="nickname" placeholder="Name" /></Field>
      <div className="play-teams" role="radiogroup" aria-label="Team wählen">
        {state.teamOrder.map(id => {
          const team = state.teams[id]!;
          return <button type="button" key={id} role="radio" aria-checked={teamId === id} className={cx('play-team-card', teamId === id && 'is-selected')}
            style={{ '--team': team.color } as Style} onClick={() => { setTeamId(id); vibrate(15); }}>
            <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={54} />
            <strong>{team.name}</strong>
            <span className="wk-muted">{counts[id] ?? 0} {counts[id] === 1 ? 'Mitglied' : 'Mitglieder'}</span>
          </button>;
        })}
      </div>
      <Button type="submit" variant="ember" size="l" block busy={busy} disabled={!teamId || !name.trim()} icon="flag">Beitreten</Button>
      <Button variant="ghost" block onClick={onLeave}>Anderen Raum wählen</Button>
    </form>
  </main>;
}

interface ControllerProps {
  state: PublicState; code: string; uid: string; name: string; teamId: TeamId; ready: boolean;
  players: Record<string, { name: string; teamId: TeamId; ready: boolean; kicked?: boolean }>; onLeave: () => void;
}

/** Persönliche Rückmeldeklänge an/aus (pro Gerät gespeichert). Musik und Show-Effekte kommen nur vom TV. */
function SoundToggle() {
  const [on, setOn] = useState(phoneSound.enabled);
  useEffect(() => {
    const unlock = () => phoneSound.unlock();
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);
  return <button type="button" className={cx('play-sound', on && 'is-on')} aria-pressed={on} aria-label={on ? 'Rückmeldetöne aus' : 'Rückmeldetöne an'}
    onClick={() => { phoneSound.setEnabled(!on); setOn(!on); }}><Icon name={on ? 'sound' : 'mute'} size={18} /></button>;
}

/** Klänge zu Zustandswechseln – nie für den ersten Stand nach einem (Re-)Connect, jeder Wechsel genau einmal. */
function usePhoneCues(state: PublicState, teamId: TeamId) {
  const seen = useRef<string | null>(null);
  const challenge = state.challenge;
  const key = challenge ? `${challenge.key}:${challenge.question?.index ?? 0}:${challenge.stage}` : `${state.phase}:${state.winner ?? ''}`;
  useEffect(() => {
    if (seen.current === null || seen.current === key) { seen.current = key; return; }
    seen.current = key;
    if (challenge?.stage === 'open' && challenge.open) phoneSound.play('turn');
    else if (challenge?.stage === 'revealed' && challenge.reveal?.winner) phoneSound.play(challenge.reveal.winner === teamId ? 'success' : 'fail');
    else if (state.phase === 'WINNER_REVEAL' && state.winner === teamId) phoneSound.play('win');
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Controller(props: ControllerProps) {
  usePhoneCues(props.state, props.teamId);
  const { state, teamId, name } = props;
  const team = state.teams[teamId];
  const now = useServerNow(200);
  if (!team) return <ErrorScreen message="Dein Team existiert in dieser Show nicht mehr. Bitte neu beitreten." action={<Button onClick={() => void leaveRoom(props.code, props.uid).catch(() => undefined)}>Neu beitreten</Button>} />;
  return <main className="play-main">
    <section className="play-identity" aria-label="Dein Team">
      <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={44} />
      <div><strong>{name}</strong><span>{team.name}</span></div>
      <div className="play-identity__score"><span className="wk-eyebrow">Punkte</span><CountUp value={team.score} /></div>
    </section>
    {state.phase !== 'LOBBY' && <TeamIconSection state={state} code={props.code} uid={props.uid} teamId={teamId} />}
    {state.paused ? <Panel variant="header" title="Pause" icon="pause" className="play-card"><p>Die Show ist kurz pausiert. Gleich geht es weiter.</p></Panel>
      : <PhaseView {...props} team={team} now={now} />}
    <JokerTray state={state} code={props.code} uid={props.uid} teamId={teamId} name={name} />
    <JokerBurst state={state} teamId={teamId} />
  </main>;
}

function PhaseView(props: ControllerProps & { team: PublicTeam; now: number }) {
  const { state, team } = props;
  const island = state.islands[state.islandIndex];
  switch (state.phase) {
    case 'LOBBY': return <Lobby {...props} />;
    case 'INTRO': case 'TEAM_INTRO':
      return <Panel variant="header" title="Die Show beginnt" icon="crown" className="play-card play-card--hero"><p>Blickt auf den großen Bildschirm – gleich werden die Teams vorgestellt.</p></Panel>;
    case 'WORLD_MAP': case 'FINAL_UNLOCK':
      return <Panel variant="header" title={state.phase === 'FINAL_UNLOCK' ? 'Das Finale ist offen' : 'Weltkarte'} icon="map" className="play-card">
        <ol className="play-route">{state.islands.filter(item => item.unlocked).map(item => {
          const owner = item.owner ? state.teams[item.owner] : undefined;
          return <li key={item.id} style={owner ? { '--team': owner.color } as Style : undefined} className={cx(item.current && 'is-current', owner && 'is-owned')}>
            <span>{item.name}</span><small>{owner ? `erobert · ${owner.name}` : pointsLabel(item.points)}</small>
          </li>;
        })}</ol>
      </Panel>;
    case 'ISLAND_INTRO':
      return <Panel variant="header" title={island.name} icon={island.isFinal ? 'crown' : 'flag'} className="play-card play-card--hero">
        <p className="wk-serif">{island.lore}</p>
        <p><strong>{pointsLabel(island.points)}</strong> · Best of {island.trialCount}</p>
        {team.jokers.double?.open && <p className="play-hint"><Icon name="crown" size={18} /> Jetzt ist die Doppelkrone möglich – unten im Jokerfach.</p>}
      </Panel>;
    case 'CHALLENGE_INTRO': case 'TIEBREAK': {
      const trial = state.trial;
      if (!trial) return null;
      return <Panel variant="header" title={state.phase === 'TIEBREAK' ? 'Gleichstand – Entscheidung!' : trial.title} icon={kindIcon[trial.kind]} className="play-card play-card--hero">
        <p className="wk-eyebrow">{kindLabel[trial.kind]}{trial.isTiebreak ? ' · Entscheidung' : ` · Prüfung ${trial.index + 1} von ${trial.count}`}{state.stechen ? ` · Stechen ${state.stechen.round}/${state.stechen.max}` : ''}</p>
        <p className="wk-serif">{trial.game ? trial.game.description : trial.intro || kindHowTo[trial.kind]}</p>
        {trial.goal && <p><strong>Ziel:</strong> {trial.goal}</p>}
        {trial.game && <>
          {trial.game.quickHelp && <p className="play-hint"><Icon name="info" size={18} /> {trial.game.quickHelp}</p>}
          {trial.game.materials.length > 0 && <p className="wk-muted">Material: {trial.game.materials.join(', ')}</p>}
        </>}
        <TrialProgress state={state} />
      </Panel>;
    }
    case 'CHALLENGE_ACTIVE': return <Active {...props} />;
    case 'CHALLENGE_RESULT': {
      const winner = state.lastResult?.winner ? state.teams[state.lastResult.winner] : undefined;
      const mine = state.lastResult?.winner === props.teamId;
      return <Panel variant={mine ? 'ember' : 'header'} title={winner ? (mine ? (state.lastResult?.custom ? 'Spiel gewonnen!' : 'Prüfung gewonnen!') : `Sieg für ${winner.name}`) : 'Unentschieden'} icon="trophy" className="play-card play-card--hero">
        <p>{state.lastResult?.trialTitle}</p>
        <TrialProgress state={state} />
        {team.jokers.second?.open && <p className="play-hint"><Icon name="refresh" size={18} /> Ihr könnt jetzt die „Zweite Chance“ einsetzen.</p>}
      </Panel>;
    }
    case 'TERRITORY_CAPTURE': case 'REWARD': {
      const owner = island.owner ? state.teams[island.owner] : undefined;
      const mine = island.owner === props.teamId;
      return <Panel variant={mine ? 'ember' : 'header'} title={mine ? `${island.name} gehört euch!` : `${owner?.name ?? ''} erobert ${island.name}`} icon="flag" className="play-card play-card--hero">
        <p className="play-big wk-num">+{island.points * (island.doubled?.includes(island.owner!) ? 2 : 1)}</p>
        <p>{pointsLabel(island.points)}{island.doubled?.includes(island.owner!) ? ' · Doppelkrone ×2' : ''}</p>
      </Panel>;
    }
    case 'WINNER_REVEAL': case 'GAME_OVER': {
      const winner = state.winner ? state.teams[state.winner] : undefined;
      const mine = state.winner === props.teamId;
      return <Panel variant={mine ? 'ember' : 'header'} title={state.winner === undefined ? 'Die Krone wird vergeben …' : winner ? (mine ? 'Ihr tragt die Wolkenkrone!' : `${winner.name} gewinnt`) : 'Geteilte Krone'} icon="crown" className="play-card play-card--hero">
        <ol className="play-ranking">{state.ranking.map((id, index) => <li key={id} style={{ '--team': state.teams[id]!.color } as Style}>
          <span>{index + 1}.</span><strong>{state.teams[id]!.name}</strong><b className="wk-num">{state.teams[id]!.score}</b>
        </li>)}</ol>
        {state.phase === 'GAME_OVER' && <p className="wk-muted">Danke fürs Mitspielen!</p>}
      </Panel>;
    }
  }
}

function TrialProgress({ state }: { state: PublicState }) {
  const trial = state.trial;
  if (!trial || trial.isTiebreak) return null;
  return <div className="play-progress">{state.teamOrder.map(id => <span key={id} style={{ '--team': state.teams[id]!.color } as Style}>
    {state.teams[id]!.name} <Pips total={trial.winsNeeded} filled={trial.wins[id] ?? 0} color={state.teams[id]!.color} />
  </span>)}</div>;
}

function Lobby({ state, code, uid, teamId, ready, players, onLeave }: ControllerProps) {
  const { toast, confirm } = useUi();
  const [busy, setBusy] = useState(false);
  const mates = Object.entries(players).filter(([, player]) => player.teamId === teamId && !player.kicked);
  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try { await setReady(code, uid, !ready); vibrate(ready ? 10 : [20, 40, 20]); } catch (error) { toast(explainError(error), 'error'); } finally { setBusy(false); }
  };
  return <Panel variant="header" title="Lobby" icon="group" className="play-card">
    <button type="button" className={cx('play-ready', ready && 'is-ready')} onClick={() => void toggle()} disabled={busy} aria-pressed={ready}>
      <Icon name={ready ? 'check' : 'hourglass'} size={34} />
      <span>{ready ? 'Bereit!' : 'Ich bin bereit'}</span>
      <small>{ready ? 'Tippen zum Zurücknehmen' : 'Tippen, sobald du startklar bist'}</small>
    </button>
    <h3 className="wk-eyebrow play-sub">Dein Team</h3>
    <TeamIconSection state={state} code={code} uid={uid} teamId={teamId} />
    <ul className="play-mates">{mates.map(([id, player]) => <li key={id}><Icon name={player.ready ? 'check' : 'hourglass'} size={16} tone={player.ready ? 'gold' : 'white'} />{player.name}{id === uid ? ' (du)' : ''}</li>)}</ul>
    <div className="play-row">
      {state.teamOrder.filter(id => id !== teamId).map(id => <Button key={id} icon="refresh" teamColor={state.teams[id]!.color}
        onClick={() => void changeTeam(code, uid, id).catch(error => toast(explainError(error), 'error'))}>Zu {state.teams[id]!.name}</Button>)}
      <Button variant="ghost" icon="exit" onClick={() => void confirm({ title: 'Raum verlassen?', body: 'Du verlässt die Show und kannst neu beitreten.', confirm: 'Verlassen' })
        .then(async ok => { if (ok) { await leaveRoom(code, uid); onLeave(); } }).catch(error => toast(explainError(error), 'error'))}>Verlassen</Button>
    </div>
  </Panel>;
}

/** Team-Icon des eigenen Teams ändern – nur wenn die Regie es erlaubt (die Security Rules prüfen zusätzlich). */
function TeamIconSection({ state, code, uid, teamId }: { state: PublicState; code: string; uid: string; teamId: TeamId }) {
  const policy = useIconPolicy(code);
  const [open, setOpen] = useState(false);
  const team = state.teams[teamId];
  const allowed = policy === 'members' || (policy === 'lobby' && state.phase === 'LOBBY');
  if (!team || !allowed) return null;
  return <div className="play-icon">
    {open ? <TeamIconEditor code={code} uid={uid} team={team} onDone={() => setOpen(false)} />
      : <Button icon="quill" onClick={() => setOpen(true)} data-testid="team-icon-open">Team-Icon ändern (Foto)</Button>}
  </div>;
}

/** Eigene Antwort zur aktuellen Frage (aus der Datenbank → übersteht Reloads). */
function useMyAnswer(code: string, qkey: string | undefined, uid: string) {
  const [value, setValue] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    setValue(undefined);
    if (!qkey) return;
    return onValue(ref(firebase().db, paths.answers(code, qkey, uid)), snapshot => setValue(snapshot.exists() ? Number((snapshot.val() as { v: number }).v) : null));
  }, [code, qkey, uid]);
  return value;
}
function useBuzzWinner(code: string, bkey: string | undefined) {
  const [winner, setWinner] = useState<{ uid: string; name: string; teamId: TeamId } | null>(null);
  useEffect(() => {
    setWinner(null);
    if (!bkey) return;
    return onValue(ref(firebase().db, `${paths.buzz(code, bkey)}/winner`), snapshot => setWinner(snapshot.val() as never));
  }, [code, bkey]);
  return winner;
}

function Active({ state, code, uid, teamId, name, team, now }: ControllerProps & { team: PublicTeam; now: number }) {
  const { toast } = useUi();
  const challenge = state.challenge!;
  const trial = state.trial!;
  const timer = timerView(state, now);
  const myAnswer = useMyAnswer(code, challenge.akey, uid);
  const [answerOverride, setAnswerOverride] = useState<{ key: string; value: number } | null>(null);
  const [estimate, setEstimate] = useState('');
  const [busy, setBusy] = useState(false);
  const buzzWinner = useBuzzWinner(code, challenge.bkey);
  const answered = myAnswer ?? (answerOverride && answerOverride.key === challenge.akey ? answerOverride.value : null);
  const removed = challenge.oracle[teamId] ?? [];
  const hint = challenge.hints[teamId];
  const question = challenge.question;

  const send = async (value: number) => {
    if (!challenge.qkey || busy || answered !== null && answered !== undefined) return;
    setBusy(true);
    try {
      await submitAnswer(code, challenge.qkey, uid, teamId, value);
      setAnswerOverride({ key: challenge.qkey, value });
      vibrate(25);
      phoneSound.play('sent');
    } catch (error) {
      phoneSound.play('fail');
      toast(/abgelehnt/.test(explainError(error)) ? 'Zu spät – die Antwortzeit ist vorbei.' : explainError(error), 'error');
    } finally { setBusy(false); }
  };
  const press = async () => {
    if (!challenge.bkey || busy) return;
    setBusy(true);
    vibrate(60);
    phoneSound.play('buzz');
    const won = await buzz(code, challenge.bkey, uid, teamId, name);
    if (won) { vibrate([80, 40, 120]); phoneSound.play('success'); }
    setBusy(false);
  };

  if (challenge.kind === 'custom' && trial.game && challenge.custom) return <CustomCompanion state={state} teamId={teamId} team={team} now={now} answered={answered ?? null} busy={busy} onVote={value => void send(value)} />;

  const header = <div className="play-active-head">
    <span className="wk-chip"><Icon name={kindIcon[trial.kind]} size={16} />{kindLabel[trial.kind]}</span>
    {question && <span className="wk-eyebrow">Frage {question.index + 1}/{question.count}</span>}
    <TimerOrb fraction={timer.fraction} seconds={timer.seconds} paused={state.timer.status === 'paused'} />
  </div>;

  if (timer.countdown > 0) return <Panel variant="header" title={trial.title} icon={kindIcon[trial.kind]} className="play-card play-card--hero">
    <p className="play-countdown wk-num" aria-live="assertive">{timer.countdown}</p><p className="wk-muted">Gleich geht’s los …</p>
  </Panel>;

  if (challenge.stage === 'revealed' && challenge.reveal) {
    const reveal = challenge.reveal;
    const won = reveal.winner === teamId;
    const own = reveal.perTeam[teamId];
    return <Panel variant={won ? 'ember' : 'header'} title={reveal.winner ? (won ? 'Punkt für euch!' : `Punkt für ${state.teams[reveal.winner]!.name}`) : 'Kein Punkt'} icon="star" className="play-card">
      {header}
      {question && <p className="wk-serif play-question">{question.prompt}</p>}
      {reveal.correct !== undefined && question?.options && <p className="play-solution">Richtig: <strong>{optionLetter(reveal.correct)} · {question.options[reveal.correct]}</strong>
        {answered !== null && answered !== undefined && <span className={answered === reveal.correct ? 'is-right' : 'is-wrong'}>{answered === reveal.correct ? ' – du lagst richtig!' : ' – leider daneben.'}</span>}</p>}
      {reveal.tally && question?.options && <VoteResult tally={reveal.tally} majority={reveal.majority ?? []} options={question.options} mine={answered ?? null} />}
      {reveal.numeric !== undefined && <p className="play-solution">Lösung: <strong>{formatNumber(reveal.numeric)} {reveal.unit ?? ''}</strong>
        {own?.value !== undefined && <span> · euer Median {formatNumber(own.value)}</span>}</p>}
      {reveal.answer && <p className="play-solution">Antwort: <strong>{reveal.answer}</strong></p>}
      {reveal.explanation && <p className="wk-muted">{reveal.explanation}</p>}
      {own && (reveal.correct !== undefined || reveal.tally) && <Bar value={own.total ? own.correct / own.total : 0} label={reveal.tally ? 'Mehrheitsquote eures Teams' : 'Trefferquote eures Teams'} />}
    </Panel>;
  }

  switch (challenge.kind) {
    case 'quiz': return <Panel variant="header" title={trial.title} icon="scroll" className="play-card">
      {header}
      <p className="wk-serif play-question">{question?.prompt}</p>
      <div className="play-options" role="group" aria-label="Antwortmöglichkeiten">
        {question?.options?.map((option, index) => {
          const gone = removed.includes(index);
          const chosen = answered === index;
          return <button type="button" key={index} className={cx('play-option', chosen && 'is-chosen', gone && 'is-removed')}
            disabled={gone || answered !== null && answered !== undefined || !challenge.open || busy} onClick={() => void send(index)}>
            <b>{optionLetter(index)}</b><span>{option}</span>{chosen && <Icon name="check" size={20} />}
          </button>;
        })}
      </div>
      {answered !== null && answered !== undefined ? <p className="play-status"><Icon name="check" size={18} /> Antwort gesendet – warte auf die Auflösung.</p>
        : !challenge.open ? <p className="play-status">Die Antwortzeit ist vorbei.</p> : null}
    </Panel>;
    case 'vote': return <Panel variant="header" title={trial.title} icon="group" className="play-card">
      {header}
      <p className="wk-serif play-question">{question?.prompt}</p>
      <p className="play-hint"><Icon name="group" size={18} /> Geheim und ohne Absprache – die Mehrheit im Raum zählt.</p>
      <div className="play-options" role="group" aria-label="Abstimmung">
        {question?.options?.map((option, index) => {
          const chosen = answered === index;
          return <button type="button" key={index} className={cx('play-option', chosen && 'is-chosen')}
            disabled={answered !== null && answered !== undefined || !challenge.open || busy} onClick={() => void send(index)}>
            <b>{optionLetter(index)}</b><span>{option}</span>{chosen && <Icon name="check" size={20} />}
          </button>;
        })}
      </div>
      {answered !== null && answered !== undefined ? <p className="play-status"><Icon name="check" size={18} /> Stimme abgegeben – warte auf die Auszählung.</p>
        : !challenge.open ? <p className="play-status">Die Abstimmung ist geschlossen.</p> : null}
    </Panel>;
    case 'estimate': return <Panel variant="header" title={trial.title} icon="target" className="play-card">
      {header}
      <p className="wk-serif play-question">{question?.prompt}</p>
      {hint && <p className="play-hint"><Icon name="eye" size={18} /> Orakel: {hint}</p>}
      {answered !== null && answered !== undefined ? <p className="play-status"><Icon name="check" size={18} /> Deine Schätzung: <strong>{formatNumber(answered)} {question?.unit ?? ''}</strong></p>
        : <form className="play-estimate" onSubmit={event => { event.preventDefault(); const value = Number(estimate.replace(',', '.')); if (Number.isFinite(value)) void send(value); }}>
          <TextInput inputMode="decimal" value={estimate} onChange={event => setEstimate(event.target.value.replace(/[^0-9.,-]/g, '').slice(0, 14))}
            placeholder={question?.unit ? `Wert in ${question.unit}` : 'Deine Schätzung'} aria-label="Deine Schätzung" disabled={!challenge.open} />
          <Button type="submit" variant="ember" size="l" block busy={busy} disabled={!challenge.open || estimate.trim() === '' || !Number.isFinite(Number(estimate.replace(',', '.')))} icon="check">Schätzung abgeben</Button>
        </form>}
    </Panel>;
    case 'buzzer': {
      const locked = !!challenge.locked?.[teamId];
      const winner = buzzWinner ?? challenge.buzzWinner ?? null;
      const mine = winner?.uid === uid;
      return <Panel variant="header" title={trial.title} icon="bolt" className="play-card">
        {header}
        <p className="wk-serif play-question">{question?.prompt}</p>
        {winner ? <div className={cx('play-buzzed', mine && 'is-mine')} style={{ '--team': state.teams[winner.teamId]?.color } as Style}>
          <Icon name="bolt" size={28} /><strong>{mine ? 'Du warst zuerst!' : `${winner.name} (${state.teams[winner.teamId]?.name}) war schneller`}</strong>
          {mine && <span>Sag deine Antwort laut!</span>}
        </div>
          : <button type="button" className={cx('play-buzzer', locked && 'is-locked')} disabled={locked || !challenge.open || busy} onPointerDown={() => void press()}
            aria-label={locked ? 'Euer Team ist für diese Frage gesperrt' : 'Buzzer'}>
            <span>{locked ? 'Gesperrt' : 'Buzz!'}</span>
          </button>}
        {hint && <p className="play-hint"><Icon name="eye" size={18} /> {hint}</p>}
        <p className="play-status wk-num">{state.teamOrder.map(id => `${state.teams[id]!.name} ${challenge.scores[id] ?? 0}`).join(' · ')} · Ziel {trial.target}</p>
      </Panel>;
    }
    case 'challenge': return <Panel variant="header" title={trial.title} icon="flag" className="play-card play-card--hero">
      {header}
      <p className="wk-serif">{trial.goal}</p>
      {hint && <p className="play-hint"><Icon name="eye" size={18} /> {hint}</p>}
      <p className="play-big wk-num">{Math.floor(timer.seconds / 60)}:{String(timer.seconds % 60).padStart(2, '0')}</p>
      <p className="wk-muted">Live-Challenge – folgt den Anweisungen der Spielleitung.</p>
    </Panel>;
  }
  return <Panel className="play-card">{team.name}</Panel>;
}

/** Auszählung der Mehrheitsfrage auf dem Smartphone. */
function VoteResult({ tally, majority, options, mine }: { tally: number[]; majority: number[]; options: string[]; mine: number | null }) {
  const total = tally.reduce((sum, count) => sum + count, 0);
  if (!total) return <p className="play-solution">Es wurden keine Stimmen abgegeben.</p>;
  return <>
    <p className="play-solution">Die Mehrheit wählte <strong>{majority.map(index => `${optionLetter(index)} · ${options[index]}`).join(' / ')}</strong>
      {mine !== null && <span className={majority.includes(mine) ? 'is-right' : 'is-wrong'}>{majority.includes(mine) ? ' – du hast mit der Mehrheit gestimmt!' : ' – du lagst nicht bei der Mehrheit.'}</span>}</p>
    <ul className="play-tally">{options.map((option, index) => <li key={index} className={cx(majority.includes(index) && 'is-majority', mine === index && 'is-mine')}>
      <span>{optionLetter(index)} · {option}</span><b className="wk-num">{tally[index] ?? 0}</b>
      <i style={{ '--share': (tally[index] ?? 0) / total } as Style} />
    </li>)}</ul>
  </>;
}

/** Smartphone-Begleiter für eigene Spiele: nur die von der Regie aktivierten Funktionen – nie eine leere Ansicht. */
function CustomCompanion({ state, teamId, team, now, answered, busy, onVote }: { state: PublicState; teamId: TeamId; team: PublicTeam; now: number; answered: number | null; busy: boolean; onVote: (value: number) => void }) {
  const game = state.trial!.game!;
  const challenge = state.challenge!;
  const custom = challenge.custom!;
  const has = (feature: (typeof game.phone.features)[number]) => game.phone.features.includes(feature);
  const timer = timerView(state, now);
  const stopwatch = game.timer.mode === 'stopwatch';
  const elapsed = Math.max(0, Math.round(state.timer.durationMs / 1000) - timer.seconds);
  const showScores = game.scoring.mode !== 'none' || game.winner.rule === 'vote';
  const myTurn = custom.turn === teamId;
  const out = custom.eliminated.includes(teamId);
  if (timer.countdown > 0) return <Panel variant="header" title={game.name} icon="star" className="play-card play-card--hero">
    <p className="play-countdown wk-num" aria-live="assertive">{timer.countdown}</p><p className="wk-muted">{custom.voting ? 'Gleich wird abgestimmt …' : 'Gleich geht’s los …'}</p>
  </Panel>;
  if (custom.voting && has('vote')) return <Panel variant="ember" title="Abstimmung" icon="group" className="play-card play-card--hero">
    <p>Welches Team war am besten? Für das eigene Team kann man nicht stimmen.</p>
    <div className="play-vote">{state.teamOrder.map((id, index) => {
      const other = state.teams[id]!;
      return <button key={id} type="button" className={cx('play-option', answered === index && 'is-picked')} style={{ '--team': other.color } as Style}
        disabled={busy || id === teamId || answered !== null || !challenge.qkey} onClick={() => onVote(index)} data-testid={`vote-team-${id}`}>
        <TeamCrest teamId={other.id} crest={other.crest} color={other.color} secondary={other.secondary} shape={other.shape} size={30} /> {other.name}{id === teamId ? ' (ihr)' : ''}
      </button>;
    })}</div>
    {answered !== null && <p className="play-hint"><Icon name="check" size={18} /> Stimme abgegeben.</p>}
  </Panel>;
  return <Panel variant={myTurn ? 'ember' : 'header'} title={game.name} icon="star" className="play-card play-companion" style={{ '--game': game.color } as Style}>
    <div className="play-active-head">
      <span className="wk-chip">{custom.extra ? 'Stechen' : `Runde ${custom.round}${custom.planned ? `/${custom.planned}` : ''}`}</span>
      {has('timer') && game.timer.mode !== 'none' && <span className="play-companion__clock wk-num" role="timer">{state.timer.status === 'paused' ? 'II ' : ''}{Math.floor((stopwatch ? elapsed : timer.seconds) / 60)}:{String((stopwatch ? elapsed : timer.seconds) % 60).padStart(2, '0')}</span>}
    </div>
    {has('hints') && custom.notice && <p className="play-hint play-companion__notice" key={custom.noticeAt}><Icon name="chat" size={18} /> {custom.notice}</p>}
    {has('status') && <p className={cx('play-companion__status', myTurn && 'is-turn')}>{out ? 'Euer Team ist ausgeschieden – feuert die anderen an!' : myTurn ? 'Ihr seid am Zug!' : custom.turn ? `${state.teams[custom.turn]!.name} ist am Zug.` : challenge.stage === 'open' ? 'Das Spiel läuft – gebt alles!' : challenge.stage === 'revealed' ? 'Runde gewertet – gleich geht es weiter.' : 'Gleich startet die nächste Runde.'}</p>}
    {has('score') && <ul className="play-companion__scores">{state.teamOrder.map(id => <li key={id} className={cx(id === teamId && 'is-own')} style={{ '--team': state.teams[id]!.color } as Style}>
      <span>{state.teams[id]!.name}</span>{showScores && <b className="wk-num">{challenge.scores[id] ?? 0}</b>}<small>{custom.roundWins[id] ?? 0} Rundensiege</small>
    </li>)}</ul>}
    {has('rules') && <details className="play-companion__rules"><summary>Regeln</summary>{game.quickHelp && <p><b>{game.quickHelp}</b></p>}<p>{game.rules || game.description}</p></details>}
    {!game.phone.features.some(feature => feature !== 'jokers') && <p className="wk-muted">Dieses Spiel findet vor Ort statt – schaut auf den Bildschirm und die Spielleitung.</p>}
    <p className="wk-muted play-companion__team">Du spielst für <b style={{ color: team.color }}>{team.name}</b>.</p>
  </Panel>;
}

function TimerOrb({ fraction, seconds, paused }: { fraction: number; seconds: number; paused: boolean }) {
  return <span className={cx('play-orb', seconds <= 5 && fraction > 0 && 'is-urgent', paused && 'is-paused')} style={{ '--value': fraction } as Style} role="timer" aria-label={`${seconds} Sekunden`}>
    <i className="play-orb__back" /><i className="play-orb__fill" /><i className="play-orb__glass" /><i className="play-orb__frame" />
    <b className="wk-num">{paused ? 'II' : seconds}</b>
  </span>;
}

/** Joker-Inszenierung auf dem Smartphone: sobald ein Joker für das eigene Team wirkt (Engine-Effekt „joker“). */
function JokerBurst({ state, teamId }: { state: PublicState; teamId: TeamId }) {
  const [active, setActive] = useState<{ id: string; jokerId: JokerId } | null>(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = state.fx.filter(fx => fx.kind === 'joker' && fx.teamId === teamId && fx.jokerId);
    if (seen.current === null) { seen.current = new Set(ids.map(fx => fx.id)); return; } // Stand nach (Re-)Connect nicht erneut zeigen
    const fresh = ids.find(fx => !seen.current!.has(fx.id));
    for (const fx of ids) seen.current.add(fx.id);
    if (!fresh?.jokerId) return;
    setActive({ id: fresh.id, jokerId: fresh.jokerId });
    vibrate([60, 40, 60, 40, 180]);
    phoneSound.play('win');
    const timer = setTimeout(() => setActive(null), 3200);
    return () => clearTimeout(timer);
  }, [state.fx, teamId]);
  if (!active) return null;
  const def = state.jokerDefs.find(item => item.id === active.jokerId);
  return <div className={`play-burst play-burst--${active.jokerId}`} role="status" key={active.id}>
    <i className="play-burst__ring" /><i className="play-burst__ring play-burst__ring--late" />
    <span className="play-burst__icon"><Icon name={jokerIcon[active.jokerId]} size={96} /></span>
    {state.teams[teamId] && <TeamCrest teamId={teamId} crest={state.teams[teamId]!.crest} color={state.teams[teamId]!.color} secondary={state.teams[teamId]!.secondary} shape={state.teams[teamId]!.shape} size={64} />}
    <b className="wk-display">{def?.name ?? 'Joker'}</b>
    <small>{def?.description}</small>
  </div>;
}

function JokerTray({ state, code, uid, teamId, name }: { state: PublicState; code: string; uid: string; teamId: TeamId; name: string }) {
  const { confirm, toast } = useUi();
  const [pending, setPending] = useState<JokerId | null>(null);
  const team = state.teams[teamId]!;
  const waiting = state.pendingJokers.filter(item => item.teamId === teamId);
  const waitingKey = waiting.map(item => item.jokerId).sort().join(',');
  const usedKey = state.jokerDefs.map(def => team.jokers[def.id]?.left ?? 0).join(',');
  // Wartezustand endet, sobald die Anfrage verarbeitet ist (bestätigt → verbraucht, abgelehnt → verschwunden).
  useEffect(() => {
    if (!pending || waitingKey.split(',').includes(pending)) return;
    const timer = setTimeout(() => setPending(null), 2500);
    return () => clearTimeout(timer);
  }, [pending, waitingKey]);
  useEffect(() => { setPending(null); }, [usedKey]);
  if (!state.jokerDefs.length || state.phase === 'LOBBY' || state.phase === 'GAME_OVER') return null;
  // Eigenes Spiel ohne Joker-Funktion: Jokerfach ausblenden (Regie hat Joker für dieses Spiel nicht vorgesehen).
  if (state.trial?.game && ['CHALLENGE_INTRO', 'CHALLENGE_ACTIVE'].includes(state.phase) && !state.trial.game.phone.features.includes('jokers')) return null;
  const use = async (jokerId: JokerId) => {
    const def = state.jokerDefs.find(item => item.id === jokerId)!;
    if (!await confirm({ title: `${def.name} einsetzen?`, body: <><p>{def.description}</p><p className="wk-muted">Jeder Joker gilt einmal pro Show. Die Spielleitung bestätigt den Einsatz.</p></>, confirm: 'Joker einsetzen' })) return;
    try {
      await requestJoker(code, uid, teamId, name, jokerId);
      setPending(jokerId);
      vibrate([30, 30, 30]);
      phoneSound.play('charge');
    } catch (error) { toast(/abgelehnt/.test(explainError(error)) ? 'Dieser Joker ist gerade nicht einsetzbar.' : explainError(error), 'error'); }
  };
  return <section className="play-jokers" aria-label="Jokerfach eures Teams">
    <h3 className="wk-eyebrow">Jokerfach</h3>
    <div className="play-jokers__grid">
      {state.jokerDefs.map(def => {
        const info = team.jokers[def.id];
        const left = info?.left ?? 0;
        const isWaiting = left > 0 && (waiting.some(item => item.jokerId === def.id) || pending === def.id);
        return <button key={def.id} type="button" className={cx('play-joker wk-slot wk-frame', left > 0 ? `wk-slot--${jokerRarity[def.id]}` : 'wk-slot--used', info?.open && left > 0 && 'is-open', isWaiting && 'is-waiting')}
          disabled={!info?.open || left <= 0 || isWaiting} onClick={() => void use(def.id)}
          aria-label={`${def.name}: ${left > 0 ? (info?.open ? 'jetzt einsetzbar' : `einsetzbar ${jokerWhen[def.id]}`) : 'verbraucht'}`}>
          <Icon name={jokerIcon[def.id]} size={30} tone={left > 0 ? 'gold' : 'white'} />
          <span>{def.name}</span>
          {isWaiting && <small>Anfrage läuft …</small>}
        </button>;
      })}
    </div>
  </section>;
}

export { phaseLabel };

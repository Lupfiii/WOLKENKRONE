// Regiepult eines Raums: Hauptaktion („Weiter“), kontextabhängige Steuerung, Punkte, Joker, Spieler, Geräte, Audio, Protokoll.
import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { QRCodeSVG } from 'qrcode.react';
import type { GameState, TeamId, Trial } from '../../packages/contracts/index.js';
import { currentIsland, currentTrial, islandOutcome, nextAction, scores, stechenInfo, tieOpen, toPublic } from '../../packages/core/index.js';
import type { HostRuntime } from '../../packages/net/host.js';
import { Button, Check, Icon, Panel, Pips, TeamCrest, TeamIconProvider, cx, useUi, type Style } from '../../packages/ui/index.js';
import { ConnectionBadge, ErrorScreen, Loading } from '../shared/components.js';
import { appUrl, timerView, useAnswered, useConnection, usePlayers, usePresenceMap, useServerNow, usePresence, useTeamIcons } from '../shared/hooks.js';
import { formatNumber, kindIcon, kindLabel, optionLetter, phaseLabel, pointsLabel } from '../shared/labels.js';
import { AudioDesk, CinemaDesk, DangerZone, Devices, JokerDesk, LogPanel, PlayersPanel, SceneDesk, ScoreDesk, ShowEditor } from './ControlPanels.js';
import { NoticeCenter } from './NoticeCenter.js';
import { CustomDesk } from './CustomDesk.js';
import { GamePreview } from './GameStudio.js';
import { useAct, useHost } from './useHost.js';

export function Control({ code, user, onExit }: { code: string; user: User; onExit: () => void }) {
  const { runtime, state, error } = useHost(code, user.uid);
  const online = useConnection();
  const teamIcons = useTeamIcons(code);
  usePresence(code, user.uid, 'host', !!state);
  if (error) return <ErrorScreen title={`Raum ${code}`} message={error} action={<Button onClick={onExit}>Zur Raumübersicht</Button>} />;
  if (!state) return <Loading label={`Raum ${code} wird geladen …`} />;
  return <TeamIconProvider value={teamIcons}><Desk code={code} runtime={runtime} state={state} online={online} onExit={onExit} /></TeamIconProvider>;
}

function Desk({ code, runtime, state, online, onExit }: { code: string; runtime: HostRuntime; state: GameState; online: boolean; onExit: () => void }) {
  const { confirm } = useUi();
  const { act, busy } = useAct();
  const players = usePlayers(code);
  const presence = usePresenceMap(code);
  const answered = useAnswered(code, state.phase === 'CHALLENGE_ACTIVE' ? state.challenge?.questionKey : undefined);
  const next = nextAction(state);
  const view = useMemo(() => toPublic(state), [state]);
  const tvUrl = appUrl('tv/', { room: code });
  const [preview, setPreview] = useState(true);

  const primary = async () => {
    if (!next) return;
    if (next.type === 'advance' && state.phase === 'WINNER_REVEAL' && !await confirm({ title: 'Show beenden?', body: 'Die Siegerehrung endet und der Abspann beginnt.', confirm: 'Show beenden' })) return;
    await act(() => runtime.run(next.type));
  };

  return <div className="desk">
    <header className="desk-top">
      <div className="desk-top__id">
        <button className="desk-back" onClick={onExit} aria-label="Zur Raumübersicht"><Icon name="home" size={22} /></button>
        <div><span className="wk-eyebrow">Raum</span><b className="admin-code">{code}</b></div>
        <div className="desk-top__title"><span className="wk-eyebrow">{state.project.name}</span><b>{phaseLabel[state.phase]}{state.paused ? ' · pausiert' : ''}</b></div>
      </div>
      <div className="desk-top__actions">
        <ConnectionBadge online={online} />
        <span className="wk-chip wk-num" title="Revision des Spielstands">Rev {state.rev}</span>
        <NoticeCenter state={state} runtime={runtime} players={players} presence={presence} answered={answered} act={act} busy={busy} />
        <Button icon="eye" onClick={() => window.open(tvUrl, 'wolkenkrone-tv')}>TV öffnen</Button>
        <Button icon={state.paused ? 'play' : 'pause'} disabled={busy || ['LOBBY', 'GAME_OVER'].includes(state.phase)}
          onClick={() => void act(() => runtime.dispatch({ type: state.paused ? 'resume' : 'pause' }))}>{state.paused ? 'Fortsetzen' : 'Pause'}</Button>
        <Button icon="refresh" disabled={busy || state.rev <= (state.epoch ?? 1)} onClick={() => void confirm({ title: 'Letzte Aktion rückgängig machen?', body: 'Der vorherige Spielstand wird wiederhergestellt. Spielereingaben (Antworten, Buzzer) bleiben gespeichert.', confirm: 'Rückgängig' })
          .then(ok => ok && act(() => runtime.undo(), 'Rückgängig gemacht.'))}>Rückgängig</Button>
      </div>
    </header>

    <div className="desk-grid">
      <aside className="desk-col desk-col--left">
        <Rundown state={state} />
        <ScoreDesk state={state} runtime={runtime} act={act} busy={busy} />
      </aside>

      <main className="desk-col desk-col--center">
        <section className="desk-stage" aria-label="Live-Vorschau">
          <div className="desk-stage__bar">
            <span className="wk-eyebrow">Live-Vorschau TV</span>
            <Check toggle label="Anzeigen" checked={preview} onChange={event => setPreview(event.target.checked)} />
          </div>
          {preview ? <div className="desk-preview"><iframe title="TV-Vorschau" src={appUrl('tv/', { room: code, preview: '1' })} loading="lazy" /></div>
            : <div className="desk-preview desk-preview--off">Vorschau ausgeblendet</div>}
        </section>
        <section className="desk-primary" aria-label="Nächster Schritt">
          {next ? <Button key={next.label} variant="ember" size="l" block busy={busy} onClick={() => void primary()} icon="play" className="desk-primary__btn" data-testid="primary-action">{next.label}</Button>
            : <p className="desk-primary__hint">{state.phase === 'GAME_OVER' ? 'Die Show ist beendet.' : 'Bitte unten eine Entscheidung treffen.'}</p>}
          {next?.hint && <p className="wk-muted desk-primary__hint">{next.hint}</p>}
        </section>
        <Context state={state} runtime={runtime} code={code} act={act} busy={busy} players={players} />
        <JokerDesk state={state} runtime={runtime} act={act} busy={busy} />
        <CinemaDesk state={state} runtime={runtime} act={act} busy={busy} />
        {state.phase !== 'LOBBY' && <SceneDesk state={state} runtime={runtime} act={act} busy={busy} />}
      </main>

      <aside className="desk-col desk-col--right">
        {state.phase === 'LOBBY' && <Invite code={code} readyCount={Object.values(players).filter(player => player.ready && !player.kicked).length} total={Object.values(players).filter(player => !player.kicked).length} locked={state.lobbyLocked}
          onLock={locked => void act(() => runtime.dispatch({ type: 'lobby.lock', locked }))} />}
        <PlayersPanel state={state} runtime={runtime} players={players} presence={presence} view={view} />
        <Devices presence={presence} players={players} />
      </aside>
    </div>

    <div className="desk-bottom">
      <AudioDesk state={state} runtime={runtime} act={act} />
      <LogPanel code={code} />
      <ShowEditor state={state} runtime={runtime} act={act} />
      <DangerZone state={state} runtime={runtime} act={act} onExit={onExit} />
    </div>
  </div>;
}

function Invite({ code, readyCount, total, locked, onLock }: { code: string; readyCount: number; total: number; locked: boolean; onLock: (locked: boolean) => void }) {
  const url = appUrl('play/', { room: code });
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  return <Panel variant="header" title="Spieler einladen" icon="group" className="desk-invite">
    <div className="desk-invite__qr"><QRCodeSVG value={url} size={176} marginSize={2} bgColor="#fff8e6" fgColor="#120f16" title="QR-Code zum Mitspielen" /></div>
    <p className="desk-invite__code"><span className="wk-eyebrow">Raumcode</span><b className="admin-code">{code}</b></p>
    <p className="desk-invite__url"><a href={url} target="_blank" rel="noreferrer">{url}</a></p>
    {local && <p className="desk-warn"><Icon name="info" size={16} /> Diese Regie läuft unter „{location.hostname}“. Smartphones erreichen das nicht – im LAN die Regie über die IP-Adresse öffnen.</p>}
    <p className="wk-num">{readyCount} von {total} bereit</p>
    <Check toggle label="Lobby sperren (keine neuen Beitritte)" checked={locked} onChange={event => onLock(event.target.checked)} />
  </Panel>;
}

function Rundown({ state }: { state: GameState }) {
  const totals = scores(state);
  return <Panel variant="header" title="Reiseroute" icon="map" className="desk-rundown">
    <ol>{state.project.islands.map((island, index) => {
      const owner = state.captures[island.id] ? state.project.teams.find(team => team.id === state.captures[island.id]) : undefined;
      const results = (state.results[island.id] ?? []).filter(result => !result.voided);
      const current = index === state.islandIndex && !['LOBBY', 'INTRO', 'TEAM_INTRO'].includes(state.phase);
      return <li key={island.id} className={cx(current && 'is-current', owner && 'is-owned', index > state.islandIndex && 'is-locked')} style={owner ? { '--team': owner.color } as Style : undefined}>
        <i className="desk-node" aria-hidden="true" />
        <div>
          <b>{island.name}</b>
          <small>{pointsLabel(island.points)} · Best of {island.trials.length}{(state.doubled[island.id] ?? []).length ? ' · ×2' : ''}</small>
          {current && <ul className="desk-trials">{island.trials.map((trial, trialIndex) => {
            const result = results[trialIndex];
            const winner = result?.winner ? state.project.teams.find(team => team.id === result.winner) : undefined;
            return <li key={trial.id} className={cx(trialIndex === state.trialIndex && !state.tiebreak && 'is-active')}>
              <Icon name={kindIcon[trial.kind]} size={14} /> {trial.title}
              {result && <span className="desk-result" style={winner ? { '--team': winner.color } as Style : undefined}>{winner ? winner.name : 'Unentsch.'}</span>}
            </li>;
          })}</ul>}
        </div>
        {owner && <span className="desk-flag" title={`erobert von ${owner.name}`} />}
      </li>;
    })}</ol>
    <p className="wk-muted desk-totals">{state.project.teams.map(team => `${team.name}: ${totals[team.id]}`).join(' · ')}</p>
  </Panel>;
}

type Act = ReturnType<typeof useAct>['act'];

function Context({ state, runtime, code, act, busy, players }: { state: GameState; runtime: HostRuntime; code: string; act: Act; busy: boolean; players: Record<string, { teamId: TeamId; kicked?: boolean }> }) {
  const { confirm } = useUi();
  const now = useServerNow(250, state.phase === 'CHALLENGE_ACTIVE');
  const view = useMemo(() => toPublic(state), [state]);
  const answered = useAnswered(code, state.challenge?.questionKey);
  const teams = state.project.teams;
  if (!['ISLAND_INTRO', 'CHALLENGE_INTRO', 'CHALLENGE_ACTIVE', 'CHALLENGE_RESULT', 'TIEBREAK'].includes(state.phase)) return null;
  const trial = currentTrial(state);
  const challenge = state.challenge;
  const timer = timerView(view, now);
  const activePlayers = Object.values(players).filter(player => !player.kicked).length;
  const decide = (winner: TeamId | null) => void confirm({
    title: winner ? `Sieg für ${teams.find(team => team.id === winner)!.name}?` : 'Prüfung unentschieden werten?',
    body: state.phase === 'CHALLENGE_RESULT' ? 'Das Ergebnis der letzten Prüfung wird überschrieben (protokolliert).' : 'Die Prüfung wird mit diesem Ergebnis beendet.', confirm: 'Festlegen',
  }).then(ok => ok && act(() => runtime.dispatch({ type: 'trial.decide', winner })));

  return <Panel variant="header" title={`${state.tiebreak ? 'Entscheidung' : `Prüfung ${state.trialIndex + 1}/${currentIsland(state).trials.length}`} · ${trial.title}`} icon={kindIcon[trial.kind]} className="desk-context">
    <p className="desk-meta"><span className="wk-chip"><Icon name={kindIcon[trial.kind]} size={14} />{kindLabel[trial.kind]}</span>
      <span className="wk-chip">Versuch {state.attempt}</span><span className="wk-chip">{trial.timeLimitSec} s</span>
      {state.phase === 'CHALLENGE_ACTIVE' && challenge && <span className="wk-chip">Phase: {stageLabel[challenge.stage]}</span>}</p>

    {trial.kind === 'custom' && state.phase === 'CHALLENGE_INTRO' && <details className="cg-desk__intro" open><summary>Spiel vorbereiten</summary>
      <GamePreview game={trial.game} />
      {trial.game.hostNotes && <p className="desk-crib"><Icon name="lock" size={16} /> {trial.game.hostNotes}</p>}
      {trial.game.materials.length > 0 && <p className="wk-muted">Material: {trial.game.materials.join(', ')}</p>}
    </details>}
    {state.phase === 'CHALLENGE_ACTIVE' && challenge && trial.kind === 'custom' && challenge.custom && <CustomDesk state={state} view={view} now={now} trial={trial} runtime={runtime} act={act} busy={busy} />}
    {state.phase === 'CHALLENGE_ACTIVE' && challenge && trial.kind !== 'custom' && <>
      <Crib state={state} />
      <div className="desk-live">
        <div className="desk-timer" data-urgent={timer.seconds <= 5 && timer.running}>
          <span className="wk-eyebrow">{timer.countdown > 0 ? 'Countdown' : 'Zeit'}</span>
          <b className="wk-num">{timer.countdown > 0 ? timer.countdown : `${Math.floor(timer.seconds / 60)}:${String(timer.seconds % 60).padStart(2, '0')}`}</b>
        </div>
        {challenge.questionKey && <div className="desk-answers"><span className="wk-eyebrow">Antworten</span><b className="wk-num">{answered} / {activePlayers}</b></div>}
        <div className="desk-trial-score">{teams.map(team => <span key={team.id} style={{ '--team': team.color } as Style}><TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={20} />{challenge.scores[team.id] ?? 0}</span>)}</div>
      </div>
      <div className="admin-row">
        <Button size="s" disabled={busy || state.timer.status === 'idle'} onClick={() => void act(() => runtime.dispatch({ type: 'timer.add', seconds: -10 }))}>−10 s</Button>
        <Button size="s" disabled={busy || state.timer.status === 'idle'} onClick={() => void act(() => runtime.dispatch({ type: 'timer.add', seconds: 10 }))}>+10 s</Button>
        <Button size="s" disabled={busy || state.timer.status === 'idle'} onClick={() => void act(() => runtime.dispatch({ type: 'timer.add', seconds: 30 }))}>+30 s</Button>
        <Button icon={state.timer.status === 'paused' ? 'play' : 'pause'} disabled={busy || state.timer.status === 'idle' || challenge.stage === 'buzzed'}
          onClick={() => void act(() => runtime.dispatch({ type: 'timer.toggle' }))}>{state.timer.status === 'paused' ? 'Timer weiter' : 'Timer anhalten'}</Button>
      </div>
      {challenge.stage === 'buzzed' && challenge.buzzWinner && <div className="desk-buzz" style={{ '--team': teams.find(team => team.id === challenge.buzzWinner!.teamId)?.color } as Style}>
        <p><Icon name="bolt" size={20} /> <b>{challenge.buzzWinner.name}</b> ({teams.find(team => team.id === challenge.buzzWinner!.teamId)?.name}) hat gebuzzert.</p>
        <div className="admin-row">
          <Button variant="ember" icon="check" busy={busy} onClick={() => void act(() => runtime.dispatch({ type: 'buzzer.judge', correct: true }))} data-testid="judge-correct">Richtig</Button>
          <Button danger icon="cross" busy={busy} onClick={() => void act(() => runtime.dispatch({ type: 'buzzer.judge', correct: false }))} data-testid="judge-wrong">Falsch</Button>
        </div>
      </div>}
      {challenge.kind === 'challenge' && <div className="desk-decide">
        <span className="wk-eyebrow">Sieger der Live-Challenge</span>
        <div className="admin-row">{teams.map(team => <Button key={team.id} teamColor={team.color} disabled={busy} onClick={() => decide(team.id)} data-testid={`decide-${team.id}`}>{team.name}</Button>)}
          <Button variant="ghost" disabled={busy} onClick={() => decide(null)}>Unentschieden</Button></div>
      </div>}
    </>}

    {state.phase === 'CHALLENGE_RESULT' && <ResultControls state={state} runtime={runtime} act={act} busy={busy} decide={decide} />}

    {['CHALLENGE_ACTIVE', 'CHALLENGE_RESULT'].includes(state.phase) && <details className="desk-override">
      <summary>Regie-Eingriff</summary>
      <div className="admin-row">
        {state.phase === 'CHALLENGE_ACTIVE' && challenge?.kind !== 'challenge' && challenge?.kind !== 'custom' && teams.map(team => <Button key={team.id} variant="ghost" teamColor={team.color} disabled={busy} onClick={() => decide(team.id)}>Sieg {team.name}</Button>)}
        <Button variant="ghost" icon="refresh" disabled={busy} onClick={() => void confirm({ title: trial.kind === 'custom' ? 'Spiel abbrechen und neu starten?' : 'Prüfung wiederholen?', body: 'Die Prüfung startet erneut (Versuch +1). Ein bereits gewertetes Ergebnis wird annulliert.', confirm: 'Wiederholen' })
          .then(ok => ok && act(() => runtime.dispatch({ type: 'trial.replay' })))}>Prüfung wiederholen</Button>
      </div>
    </details>}
  </Panel>;
}

const stageLabel = { ready: 'bereit', open: 'offen', buzzed: 'Buzzer', closed: 'geschlossen', revealed: 'aufgelöst' } as const;

/** Spickzettel: Lösung der aktuellen Frage – nur in der Regie sichtbar (Host-Zustand). */
function Crib({ state }: { state: GameState }) {
  const trial = currentTrial(state);
  const challenge = state.challenge!;
  if (trial.kind === 'challenge') return <p className="desk-crib"><Icon name="flag" size={16} /> Ziel: {trial.goal}</p>;
  if (trial.kind === 'custom') return null;
  const question = trial.questions[challenge.qIndex];
  return <div className="desk-crib">
    <p className="wk-eyebrow">Frage {challenge.qIndex + 1} von {trial.questions.length} · nur für die Regie</p>
    <p className="wk-serif">{question.prompt}</p>
    <p className="desk-crib__answer"><Icon name="key" size={16} /> {cribAnswer(trial, challenge.qIndex)}</p>
    {trial.kind === 'vote' && challenge.stage === 'revealed' && (() => {
      const result = challenge.questionResults.find(item => item.qIndex === challenge.qIndex);
      return result?.tally ? <p className="wk-muted">Stimmen: {trial.questions[challenge.qIndex].options.map((option, index) => `${optionLetter(index)} ${result.tally![index] ?? 0}`).join(' · ')}</p> : null;
    })()}
    {challenge.questionResults.length > 0 && <p className="wk-muted">Bisher: {challenge.questionResults.map(result => result.winner ? state.project.teams.find(team => team.id === result.winner)?.name : '–').join(' · ')}</p>}
  </div>;
}

function cribAnswer(trial: Exclude<Trial, { kind: 'challenge' | 'custom' }>, qIndex: number): string {
  switch (trial.kind) {
    case 'quiz': { const question = trial.questions[qIndex]; return `${optionLetter(question.correct)} · ${question.options[question.correct]}`; }
    case 'estimate': { const question = trial.questions[qIndex]; return `${formatNumber(question.answer)} ${question.unit ?? ''}`.trim(); }
    case 'buzzer': return trial.questions[qIndex].answer;
    case 'vote': return 'Keine feste Lösung – die Mehrheit der Stimmen gilt als richtig.';
  }
}

/** Warum ein Stechen läuft, welche Runde, wie viele bleiben und welche Schlussregel greift. */
function TiebreakStatus({ state }: { state: GameState }) {
  const { round, max, left } = stechenInfo(state);
  const what = state.tiebreak ? 'Gesamtgleichstand nach dem Finale' : 'Gleichstand der Prüfungssiege auf dieser Insel';
  return <div className="desk-tiebreak" role="status">
    <p><b>Stechen</b> · {what}</p>
    <p className="wk-num">Gespielt: {round} von {max} · verbleibend: {left}</p>
    <p className="wk-muted">{left > 0
      ? 'Hauptaktion startet das nächste Stechen. Ist danach noch Gleichstand, ' + (left === 1 ? 'entscheidet die Spielleitung.' : 'folgt ein weiteres Stechen.')
      : state.tiebreak ? 'Höchstzahl erreicht: Sieger per „Korrektur“ festlegen, dann „Sieger enthüllen“.' : 'Höchstzahl erreicht: Inselsieger unten festlegen.'}</p>
  </div>;
}

function ResultControls({ state, runtime, act, busy, decide }: { state: GameState; runtime: HostRuntime; act: Act; busy: boolean; decide: (winner: TeamId | null) => void }) {
  const { confirm } = useUi();
  const outcome = islandOutcome(state);
  const island = currentIsland(state);
  const results = (state.results[state.tiebreak ? '_tiebreak' : island.id] ?? []).filter(result => !result.voided);
  const last = results.at(-1);
  return <div className="desk-result-box">
    <p>Ergebnis: <b>{last?.winner ? state.project.teams.find(team => team.id === last.winner)?.name : 'Unentschieden'}</b>
      {last?.decidedBy === 'host' && <span className="wk-chip wk-chip--warn">Regieentscheid</span>}</p>
    {!state.tiebreak && <p className="wk-muted">{state.project.teams.map(team => <span key={team.id} className="desk-pips"><b>{team.name}</b> <Pips total={Math.floor(island.trials.length / 2) + 1} filled={results.filter(result => result.winner === team.id).length} color={team.color} /></span>)}</p>}
    <div className="admin-row">
      {state.project.teams.map(team => <Button key={team.id} size="s" teamColor={team.color} disabled={busy || last?.winner === team.id} onClick={() => decide(team.id)}>Korrektur: {team.name}</Button>)}
    </div>
    {tieOpen(state) && <TiebreakStatus state={state} />}
    {!state.tiebreak && outcome.needsDecision && <div className="desk-decide">
      <p className="desk-warn"><Icon name="info" size={16} /> {stechenInfo(state).left > 0 ? 'Keine Mehrheit nach allen Prüfungen – Stechen (Hauptaktion) oder Inselsieger bestimmen:' : 'Alle Stechen gespielt – bitte den Inselsieger bestimmen:'}</p>
      <div className="admin-row">{state.project.teams.map(team => <Button key={team.id} teamColor={team.color} disabled={busy}
        onClick={() => void confirm({ title: `${island.name} an ${team.name} vergeben?`, body: 'Die Insel wird ohne weitere Prüfung erobert (protokolliert).', confirm: 'Insel vergeben' })
          .then(ok => ok && act(() => runtime.dispatch({ type: 'island.decide', winner: team.id })))}>{team.name} erobert</Button>)}</div>
    </div>}
  </div>;
}


// Universelles Regiepanel „Eigenes Spiel“: passt sich der Spielkonfiguration an (Runden, Timer, Wertung, Sieg, Stechen,
// Joker, TV-Ansicht, Hinweise). Alle Aktionen laufen als Engine-Befehle (protokolliert, rückgängig machbar).
import { useState } from 'react';
import { FLOW_LABEL, TV_VIEW_LABEL, WINNER_LABEL, type GameState, type TeamId, type Trial, type TvView } from '../../packages/contracts/index.js';
import { customWinner, plannedRounds, type PublicState } from '../../packages/core/index.js';
import type { HostRuntime } from '../../packages/net/host.js';
import { Button, GameIcon, Icon, TeamCrest, TextInput, cx, useUi, type Style } from '../../packages/ui/index.js';
import { timerView } from '../shared/hooks.js';
import type { useAct } from './useHost.js';

type Act = ReturnType<typeof useAct>['act'];
type CustomTrial = Extract<Trial, { kind: 'custom' }>;
const JOKER_NAME = { time: 'Zeitkristall', oracle: 'Orakel', second: 'Zweite Chance', double: 'Doppelkrone' } as const;
const VIEW_ICON: Record<TvView, 'scroll' | 'book' | 'trophy' | 'leaf' | 'eye'> = { intro: 'scroll', rules: 'book', scoreboard: 'trophy', ambient: 'leaf', external: 'eye' };

export function CustomDesk({ state, view, now, trial, runtime, act, busy }: { state: GameState; view: PublicState; now: number; trial: CustomTrial; runtime: HostRuntime; act: Act; busy: boolean }) {
  const { confirm } = useUi();
  const [notice, setNotice] = useState('');
  const [values, setValues] = useState<Partial<Record<TeamId, string>>>({});
  const game = trial.game;
  const challenge = state.challenge!;
  const runtimeState = challenge.custom!;
  const teams = state.project.teams;
  const team = (id?: TeamId | null) => teams.find(item => item.id === id);
  const timer = timerView(view, now);
  const stopwatch = game.timer.mode === 'stopwatch';
  const elapsed = Math.max(0, Math.round((state.timer.durationMs - (timer.seconds * 1000)) / 1000));
  const planned = plannedRounds(game);
  const send = (command: Parameters<HostRuntime['dispatch']>[0], message?: string) => void act(() => runtime.dispatch(command), message);
  const scoring = game.scoring.mode !== 'none' || game.winner.rule === 'vote';
  const preview = game.winner.rule === 'manual' ? null : customWinner(game, challenge.scores, runtimeState, teams.map(item => item.id));
  const decide = (winner: TeamId) => void confirm({ title: `${team(winner)!.name} gewinnt das Spiel?`, body: 'Das Spiel wird mit dieser Entscheidung beendet. Danach folgt die Inseleroberung.', confirm: 'Gewinner festlegen' })
    .then(ok => ok && act(() => runtime.dispatch({ type: 'trial.decide', winner })));
  const live = challenge.stage === 'open';
  const openManual = runtimeState.manual.filter(item => item.status === 'open');

  return <div className="cg-desk" style={{ '--game': game.color } as Style}>
    <div className="cg-desk__head">
      <GameIcon name={game.icon} size={40} />
      <div>
        <b>{game.name}</b>
        <p className="desk-meta">
          <span className="wk-chip">{runtimeState.extra ? 'Stechen-Runde' : `Runde ${runtimeState.round}${planned ? `/${planned}` : ''}`}</span>
          <span className="wk-chip">{FLOW_LABEL[game.flow.model]}</span>
          <span className="wk-chip">Sieg: {WINNER_LABEL[game.winner.rule]}</span>
          {runtimeState.turn && <span className="wk-chip" style={{ '--team': team(runtimeState.turn)?.color } as Style}>Am Zug: {team(runtimeState.turn)?.name}</span>}
          {state.stechen ? <span className="wk-chip">Stechen {state.stechen}/{game.tiebreak.max}</span> : null}
        </p>
      </div>
    </div>

    {openManual.map(item => <div key={item.id} className="cg-desk__joker" role="alert" style={{ '--team': team(item.teamId)?.color } as Style}>
      <p><Icon name="gem" size={18} /> <b>{JOKER_NAME[item.jokerId]}</b> für {team(item.teamId)?.name} – bitte umsetzen:</p>
      <p className="wk-serif">{game.jokers.instructions[item.jokerId] ?? defaultInstruction(item.jokerId)}</p>
      <div className="admin-row">
        <Button size="s" variant="ember" icon="check" disabled={busy} onClick={() => send({ type: 'custom.joker', id: item.id, done: true }, 'Joker umgesetzt.')} data-testid="manual-joker-done">Umgesetzt</Button>
        <Button size="s" variant="ghost" disabled={busy} onClick={() => send({ type: 'custom.joker', id: item.id, done: false }, 'Joker zurückerstattet.')}>Nicht umgesetzt (zurückerstatten)</Button>
      </div>
    </div>)}

    <div className="cg-desk__row">
      <div className="desk-timer" data-urgent={!stopwatch && timer.running && timer.seconds <= 5}>
        <span className="wk-eyebrow">{timer.countdown > 0 ? 'Vorbereitung' : game.timer.mode === 'none' ? 'Kein Timer' : stopwatch ? 'Stoppuhr' : 'Zeit'}</span>
        <b className="wk-num">{timer.countdown > 0 ? timer.countdown : game.timer.mode === 'none' ? '–' : clock(stopwatch ? (state.timer.status === 'idle' ? Math.round((runtimeState.elapsedMs ?? 0) / 1000) : elapsed) : timer.seconds)}</b>
      </div>
      <div className="admin-row cg-desk__timer">
        <Button size="s" disabled={busy || state.timer.status === 'idle'} onClick={() => send({ type: 'timer.add', seconds: -30 })}>−30 s</Button>
        <Button size="s" disabled={busy || state.timer.status === 'idle'} onClick={() => send({ type: 'timer.add', seconds: 30 })}>+30 s</Button>
        <Button size="s" icon={state.timer.status === 'paused' ? 'play' : 'pause'} disabled={busy || state.timer.status === 'idle'} onClick={() => send({ type: 'timer.toggle' })}>{state.timer.status === 'paused' ? 'Weiter' : 'Anhalten'}</Button>
      </div>
    </div>

    <table className="cg-desk__scores" aria-label="Live-Punktetabelle">
      <thead><tr><th>Team</th><th title="Rundensiege">Runden</th><th>{game.scoring.unit}</th>{scoring && <th>Ändern</th>}</tr></thead>
      <tbody>{teams.map(item => {
        const out = runtimeState.eliminated.includes(item.id);
        return <tr key={item.id} className={cx(out && 'is-out', preview === item.id && 'is-leading')} style={{ '--team': item.color } as Style}>
          <th><TeamCrest teamId={item.id} crest={item.crest} color={item.color} secondary={item.secondary} shape={item.shape} size={24} /> {item.name}{out ? ' (raus)' : ''}</th>
          <td className="wk-num">{runtimeState.roundWins[item.id] ?? 0}</td>
          <td className="wk-num cg-desk__value" data-testid={`custom-score-${item.id}`}>{challenge.scores[item.id] ?? 0}</td>
          {scoring && <td><div className="cg-desk__quick">
            {game.scoring.quick.map(step => <Button key={step} size="s" disabled={busy || out} onClick={() => send({ type: 'custom.score', teamId: item.id, delta: step })} data-testid={`custom-add-${item.id}-${step}`}>{step > 0 ? `+${step}` : step}</Button>)}
            <TextInput inputMode="numeric" value={values[item.id] ?? ''} placeholder="Wert" aria-label={`Wert ${item.name}`} onChange={event => setValues({ ...values, [item.id]: event.target.value.replace(/[^0-9-]/g, '').slice(0, 7) })} />
            <Button size="s" variant="ghost" disabled={busy || !values[item.id] || Number.isNaN(Number(values[item.id]))} onClick={() => { send({ type: 'custom.set', teamId: item.id, value: Number(values[item.id]) }, 'Wert gesetzt.'); setValues({ ...values, [item.id]: '' }); }}>Setzen</Button>
            {game.flow.model === 'elimination' && !out && <Button size="s" variant="ghost" danger disabled={busy} onClick={() => void confirm({ title: `${item.name} ausscheiden lassen?`, body: 'Das Team nimmt an weiteren Runden nicht teil.', confirm: 'Ausscheiden', danger: true }).then(ok => ok && act(() => runtime.dispatch({ type: 'custom.eliminate', teamId: item.id })))}>Raus</Button>}
          </div></td>}
        </tr>;
      })}</tbody>
    </table>
    {preview && <p className="wk-muted">Aktuell vorn: <b>{team(preview)?.name}</b> ({WINNER_LABEL[game.winner.rule]})</p>}

    <div className="cg-desk__round">
      {challenge.stage === 'ready' && <Button variant="ember" icon="play" disabled={busy} onClick={() => send({ type: 'question.open' })} data-testid="custom-round-start">{runtimeState.extra ? 'Stechen-Runde starten' : `Runde ${runtimeState.round} starten`}</Button>}
      {live && !runtimeState.voting && game.timer.mode !== 'none' && <Button disabled={busy} onClick={() => send({ type: 'question.close' })}>{stopwatch ? 'Stoppuhr anhalten' : 'Runde stoppen'}</Button>}
      {runtimeState.voting && <Button variant="ember" disabled={busy} onClick={() => void act(() => runtime.reveal())} data-testid="custom-vote-count">Stimmen auszählen</Button>}
      {challenge.stage !== 'revealed' && !runtimeState.voting && <div className="cg-desk__winners">
        <span className="wk-eyebrow">{runtimeState.extra ? 'Sieger der Stechen-Runde' : 'Rundensieger'}</span>
        <div className="admin-row">{teams.filter(item => !runtimeState.eliminated.includes(item.id)).map(item => <Button key={item.id} size="s" teamColor={item.color} disabled={busy} onClick={() => send({ type: 'custom.round', winner: item.id })} data-testid={`custom-round-${item.id}`}>{item.name}</Button>)}
          <Button size="s" variant="ghost" disabled={busy} onClick={() => send({ type: 'custom.round', winner: null })} data-testid="custom-round-none">Runde ohne Sieger beenden</Button></div>
      </div>}
      {runtimeState.extra && game.tiebreak.question && <p className="desk-crib"><Icon name="key" size={16} /> Stechfrage: {game.tiebreak.question.prompt} – Lösung: <b>{game.tiebreak.question.answer}</b></p>}
    </div>

    <div className="cg-desk__finish">
      {game.phone.features.includes('vote') && !runtimeState.voting && challenge.stage !== 'open' && <Button icon="group" disabled={busy} onClick={() => send({ type: 'custom.vote' })} data-testid="custom-vote">Abstimmung per Smartphone starten</Button>}
      {game.winner.rule !== 'manual' && !runtimeState.voting && <Button variant="ember" icon="trophy" disabled={busy || live} onClick={() => void confirm({ title: 'Spiel jetzt auswerten?', body: preview ? `Nach „${WINNER_LABEL[game.winner.rule]}“ gewinnt ${team(preview)?.name}.` : 'Aktuell Gleichstand – es greift die Stechen-Regel dieses Spiels.', confirm: 'Auswerten' })
        .then(ok => ok && act(() => runtime.dispatch({ type: 'trial.finish' })))} data-testid="custom-finish">Spiel auswerten</Button>}
      <span className="wk-eyebrow">Gewinner festlegen</span>
      <div className="admin-row">{teams.map(item => <Button key={item.id} size="s" teamColor={item.color} disabled={busy} onClick={() => decide(item.id)} data-testid={`custom-decide-${item.id}`}>{item.name}</Button>)}</div>
    </div>

    <div className="cg-desk__views" role="group" aria-label="TV-Ansicht">
      <span className="wk-eyebrow">TV-Ansicht</span>
      <div className="admin-row">{(Object.keys(TV_VIEW_LABEL) as TvView[]).map(id => <Button key={id} size="s" icon={VIEW_ICON[id]} aria-pressed={runtimeState.view === id} className={runtimeState.view === id ? 'is-active' : undefined}
        disabled={busy} onClick={() => send({ type: 'custom.view', view: id })} data-testid={`custom-view-${id}`}>{TV_VIEW_LABEL[id]}</Button>)}</div>
      {runtimeState.view === 'external' && <p className="desk-warn"><Icon name="info" size={16} /> Externer Bildschirm: TV-Eingang kann jetzt umgeschaltet werden. Regie, Timer und Punkte laufen weiter; beim Zurückschalten zeigt der TV sofort den aktuellen Stand.</p>}
    </div>

    <form className="cg-desk__notice" onSubmit={event => { event.preventDefault(); send({ type: 'custom.notify', text: notice.trim() }, notice.trim() ? 'Hinweis gesendet.' : 'Hinweis ausgeblendet.'); setNotice(''); }}>
      <TextInput value={notice} maxLength={140} onChange={event => setNotice(event.target.value)} placeholder={runtimeState.notice ? `Aktuell: ${runtimeState.notice}` : 'Hinweis an TV und Smartphones …'} aria-label="Hinweis an alle" />
      <Button type="submit" size="s" icon="chat" disabled={busy}>{notice.trim() ? 'Senden' : 'Ausblenden'}</Button>
    </form>

    {game.hostNotes && <details className="cg-desk__notes"><summary><Icon name="lock" size={14} /> Regienotizen (geheim)</summary><p>{game.hostNotes}</p></details>}
    {game.rules && <details className="cg-desk__notes"><summary><Icon name="book" size={14} /> Regeln</summary><p>{game.rules}</p></details>}
  </div>;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
function defaultInstruction(jokerId: keyof typeof JOKER_NAME): string {
  switch (jokerId) {
    case 'time': return 'Gebt dem Team zusätzliche Zeit im laufenden Spiel.';
    case 'oracle': return 'Gebt dem Team einen Hinweis oder Vorteil nach eigenem Ermessen.';
    case 'second': return 'Das Team darf den letzten Versuch wiederholen.';
    case 'double': return 'Doppelte Wertung für das Team in dieser Runde.';
  }
}

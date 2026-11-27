import { LobbyInvite } from './LobbyInvite.js';
import type { Live } from '../web/live.js';
import { phases, Scoreboard } from '../web/shared.js';
import { trialLimit } from '../../packages/core/index.js';
import { Atlas } from '../../packages/graphics/Atlas.js';

export function Director({ live }: { live: Live }) {
  const { view, busy, connected, command } = live;
  if (!view) return null;
  const { session } = view;
  const island = session.project.islands[session.active];
  const judging = session.phase === 'trial' || session.phase === 'decider';
  const advanceLabel = {
    lobby: 'Intro starten', intro: 'Karte öffnen', map: 'Prüfungen starten',
    capture: session.active === session.project.islands.length - 1 ? 'Gesamtwertung öffnen' : 'Nächste Insel freischalten',
    ceremony: 'Show beenden', trial: '', decider: '', end: '',
  }[session.phase];
  return <>
    <h1>Director Studio</h1>
    <Scoreboard view={view} />
    <div className="director-grid">
      <section className="glass panel">
        <h2>{phases[session.phase]}</h2>
        {session.phase === 'lobby' && <LobbyInvite view={view}/>}
        {session.phase === 'trial' && <p>{island.name} · Prüfung {session.trials.length + 1} von {trialLimit(session)}</p>}
        <fieldset disabled={busy || !connected}>
          <legend>Regie</legend>
          <button onClick={() => {
            if (window.confirm('Neue Lobby starten? Die aktuelle Sitzung endet. Punkte, Eroberungen und Spielerzuordnungen werden zurückgesetzt.')) {
              void command({ type: 'new', confirmed: true });
            }
          }}>Neue Lobby starten</button>
          {advanceLabel && <button className="primary" disabled={session.paused} onClick={() => void command({ type: 'advance' })}>{advanceLabel}</button>}
          {!['lobby', 'end'].includes(session.phase) && <button onClick={() => void command({ type: 'pause' })}>{session.paused ? 'Fortsetzen' : 'Pausieren'}</button>}
          {judging && (['a', 'b'] as const).map(team => <button key={team} disabled={session.paused}
            onClick={() => void command({ type: 'result', team })}>Sieg für {session.project.teams[team].name}</button>)}
          {judging && <button disabled={session.paused} onClick={() => void command({ type: 'repeat' })}>Gleichstand · Prüfung wiederholen</button>}
        </fieldset>
      </section>
      <div className="director-atlas profile-low"><Atlas key={session.id} scene={session}/></div>
    </div>
  </>;
}

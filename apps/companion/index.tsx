import { useState } from 'react';
import type { TeamId } from '../../packages/contracts/index.js';
import type { Live } from '../web/live.js';
import { phases, Scoreboard } from '../web/shared.js';

export function Companion({ live }: { live: Live }) {
  const [name, setName] = useState('');
  const [team, setTeam] = useState<TeamId>('a');
  const [code, setCode] = useState(() => {
    const invite = new URLSearchParams(location.hash.slice(1));
    const value = invite.get('code') ?? '';
    return invite.get('session') === live.view?.session.id && /^\d{6}$/.test(value) ? value : '';
  });
  const { view } = live;
  if (!view) return null;
  const { player, session } = view;
  return <>
    <h1>{session.project.name}</h1>
    <Scoreboard view={view} />
    <section className="glass panel">
      {player ? <>
        <h2>{player.name}</h2>
        <p>{session.project.teams[player.team].name} · {session.paused ? 'Pausiert' : phases[session.phase]}</p>
        {session.phase === 'lobby' && <button className="primary" disabled={!live.connected || live.busy}
          onClick={() => void live.command({ type: 'ready', value: !player.ready })}>{player.ready ? 'Bereit · zurücknehmen' : 'Ich bin bereit'}</button>}
      </> : session.phase === 'lobby' ? <>
        <h2>Show beitreten</h2>
        <form onSubmit={event => { event.preventDefault(); void live.command({ type: 'join', code, name, team }); }}>
          <label>Dein Name<input value={name} required maxLength={64} onChange={event => setName(event.target.value)} /></label>
          <label>Team<select value={team} onChange={event => setTeam(event.target.value === 'b' ? 'b' : 'a')}>
            <option value="a">{session.project.teams.a.name}</option><option value="b">{session.project.teams.b.name}</option>
          </select></label>
          <label>Session-Code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value)} /></label>
          <button className="primary" disabled={!live.connected || live.busy}>Beitreten</button>
        </form>
      </> : <p>Die Show läuft. Der nächste Beitritt ist in der Lobby möglich.</p>}
    </section>
  </>;
}

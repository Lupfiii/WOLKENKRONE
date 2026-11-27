import type { View } from '../../packages/contracts/index.js';
import { trialLimit } from '../../packages/core/index.js';
import { WorldMap } from '../../packages/graphics/index.js';
import { phases, Scoreboard } from '../web/shared.js';

export function Show({ view }: { view: View }) {
  const { session } = view;
  const island = session.project.islands[session.active];
  const owner = session.captures[island.id];
  const title = {
    lobby: 'Das Abenteuer beginnt', intro: 'Die Krone wartet', map: 'Die schwebenden Reiche',
    trial: island.name, capture: island.name + ' erobert', decider: 'Die letzte Entscheidung',
    ceremony: session.winner ? session.project.teams[session.winner].name + ' gewinnt' : 'Unentschieden',
    end: 'Die Reise endet',
  }[session.phase];
  const subtitle = session.paused ? 'Die Show pausiert' :
    session.phase === 'trial' ? `Prüfung ${session.trials.length + 1} von ${trialLimit(session)}` :
    session.phase === 'capture' && owner ? `${session.project.teams[owner].name} · +${island.points} Inselpunkte` :
    phases[session.phase];
  return <>
    <section className={`show-title ${session.phase === 'intro' ? 'cinematic' : ''}`} key={session.phase}>
      <p>{session.project.name}</p><h1>{title}</h1><div>{subtitle}</div>
    </section>
    <Scoreboard view={view} />
    <WorldMap key={session.id} scene={session} />
  </>;
}

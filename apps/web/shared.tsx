import type { CSSProperties } from 'react';
import type { View } from '../../packages/contracts/index.js';

export const phases = {
  lobby: 'Lobby', intro: 'Intro', map: 'Weltkarte', trial: 'Prüfung',
  capture: 'Eroberung', decider: 'Entscheidungsprüfung', ceremony: 'Siegerehrung', end: 'Show beendet',
};

export function Scoreboard({ view }: { view: View }) {
  return <section className="scoreboard" aria-label="Inselpunkte">
    {(['a', 'b'] as const).map(id => {
      const team = view.session.project.teams[id];
      return <div className="score glass" key={id} style={{ '--team': team.color } as CSSProperties}>
        <span className="crest" aria-hidden="true">◆</span><span>{team.name}</span><strong>{view.scores[id]}</strong>
      </div>;
    })}
  </section>;
}

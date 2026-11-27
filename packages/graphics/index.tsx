import { useState, type ComponentType, type CSSProperties } from 'react';
import type { Session } from '../contracts/index.js';

export type MapScene = Pick<Session, 'project' | 'captures' | 'active' | 'phase'>;
export type MapRenderer = ComponentType<{ scene: MapScene; selected: string; onSelect: (id: string) => void }>;

const CssIslands: MapRenderer = ({ scene, selected, onSelect }) => (
  <div className="island-route" aria-label="Reiseroute">
    {scene.project.islands.map((island, index) => {
      const locked = index > scene.active || ['lobby', 'intro'].includes(scene.phase);
      const owner = scene.captures[island.id];
      const color = owner ? scene.project.teams[owner].color : undefined;
      return (
        <button key={island.id} className={`map-node ${island.realm} ${locked ? 'locked' : ''}`}
          aria-pressed={selected === island.id} onClick={() => onSelect(island.id)}
          style={{ '--flag': color, '--height': index % 3 } as CSSProperties}>
          <span className="island-art" aria-hidden="true">
            <span className="island-halo" />
            <span className="island-rock" />
            <span className="island-top" />
            <span className="island-castle" />
            {owner && <span className="island-flag" />}
          </span>
          <strong>{locked ? (index === scene.project.islands.length - 1 ? 'Finale' : 'Unentdeckte Insel') : island.name}</strong>
          <span>{locked ? 'Gesperrt' : `${island.points} ${island.points === 1 ? 'Inselpunkt' : 'Inselpunkte'}`}</span>
        </button>
      );
    })}
  </div>
);

export function WorldMap({ scene, renderer: Renderer = CssIslands }: { scene: MapScene; renderer?: MapRenderer }) {
  const [selection, setSelection] = useState<string>();
  const index = scene.project.islands.findIndex(island => island.id === selection);
  const island = scene.project.islands[index < 0 ? scene.active : index];
  const available = index <= scene.active && !['lobby', 'intro'].includes(scene.phase);
  const owner = scene.captures[island.id];
  return (
    <section className="world glass" aria-label="Weltkarte">
      <Renderer scene={scene} selected={island.id} onSelect={setSelection} />
      <p className="map-detail" aria-live="polite">{available
        ? owner ? `${island.name} · Erobert von ${scene.project.teams[owner].name}` : `${island.name} · ${island.id === scene.project.islands.at(-1)?.id ? 'Fünf Prüfungen' : 'Drei Prüfungen'}`
        : 'Diese Insel ist noch gesperrt.'}</p>
    </section>
  );
}

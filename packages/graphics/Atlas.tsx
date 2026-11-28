// Atlas der schwebenden Reiche: gemeinsame Kamera für Inseln, Reiseroute und Flaggen (2D, ohne WebGL).
import './atlas.css';
import type { CSSProperties } from 'react';
import type { Phase, Scenery, TeamId } from '../contracts/index.js';
import type { PublicIsland, PublicTeam } from '../core/index.js';
import { artwork, motifs, position } from './scenery.js';
import { TeamCrest } from '../ui/index.js';

type Style = CSSProperties & Record<`--${string}`, string | number>;

export interface AtlasProps {
  islands: PublicIsland[];
  teams: Partial<Record<TeamId, PublicTeam>>;
  phase: Phase;
  islandIndex: number;
  scenery: Scenery;
  /** Kamera fährt an die aktuelle Insel heran. */
  focus?: boolean;
  /** Flagge der aktuellen Insel wird gehisst (Eroberung). */
  hoist?: boolean;
  /** Ruhige Darstellung ohne Animationen (bereits gesehen / Standbild). */
  settled?: boolean;
}

function Route({ points, travelled }: { points: { x: number; y: number }[]; travelled: number }) {
  return <svg className="atlas-routes" viewBox="0 0 1000 562.5" preserveAspectRatio="none" aria-hidden="true">
    {points.slice(1).map((end, i) => {
      const start = points[i], mid = (start.x + end.x) * 5;
      return <path key={i} className={i < travelled ? 'travelled' : ''}
        d={`M${start.x * 10},${start.y * 5.625} C${mid},${start.y * 5.625 + 45} ${mid},${end.y * 5.625 + 45} ${end.x * 10},${end.y * 5.625}`} />;
    })}
  </svg>;
}

export function Atlas({ islands, teams, phase, islandIndex, scenery, focus = false, hoist = false, settled = false }: AtlasProps) {
  const points = islands.map((island, i) => position(island, i, islands.length));
  const target = points[islandIndex] ?? { x: 50, y: 50 };
  const width = (i: number) => (islands.length < 5 ? 30 : islands.length > 8 ? 16 : 21) * (i === islands.length - 1 ? 1.18 : 1);
  const zoom = Math.min(scenery.zoom * (hoist ? 1.1 : 1), 56 / width(islandIndex));
  const style: Style = {
    transform: focus ? `translate(${50 - target.x * zoom}%, ${56 - target.y * zoom}%) scale(${zoom})` : 'translate(0%, 0%) scale(1)',
    '--camera-ms': `${settled ? 0 : scenery.cameraMs}ms`, '--flag-ms': `${scenery.flagMs}ms`,
  };
  const hidden = phase === 'LOBBY' || phase === 'INTRO' || phase === 'TEAM_INTRO';
  return <div className={`atlas ${focus ? 'atlas-close' : ''} ${settled ? 'atlas-settled' : ''}`} aria-label="Weltkarte" role="img">
    <div className="atlas-camera" style={style}>
      <Route points={points} travelled={hidden ? 0 : islandIndex} />
      {islands.map((island, i) => {
        const owner = island.owner ? teams[island.owner] : undefined;
        const locked = !island.unlocked;
        const visible = !focus || i === islandIndex;
        const style: Style = {
          left: `${points[i].x}%`, top: `${points[i].y}%`, zIndex: Math.round(points[i].y), width: `${width(i)}%`,
          '--hue': `${island.hue ?? 0}deg`, '--aura': island.accent ?? motifs[island.realm].color, '--delay': `${-i * 1.83}s`,
          '--island-ink': owner?.color ?? 'transparent',
        };
        return <div key={island.id} className={`realm ${locked ? 'veiled' : ''} ${owner ? 'claimed' : ''} ${island.current && !hidden ? 'is-current' : ''} ${visible ? '' : 'is-dimmed'}`} style={style}>
          <span className="realm-float">
            <i className="realm-light" aria-hidden="true" />
            <img src={artwork(island.realm)} alt="" draggable={false} />
            {i === islandIndex && !locked && <i className="stone-glint" aria-hidden="true" style={{ '--cutout': `url("${artwork(island.realm)}")` } as Style} />}
            {owner && <i className={`standard ${hoist && i === islandIndex && !settled ? 'hoist' : ''}`} aria-label={`Flagge ${owner.name}`}>
              <TeamCrest teamId={owner.id} crest={owner.crest} color={owner.color} secondary={owner.secondary} shape={owner.shape} size={28} className="standard__emblem" />
            </i>}
            {island.doubled?.length ? <i className="realm-double" aria-label="Doppelkrone aktiv" /> : null}
          </span>
          {!focus && <span className="realm-caption">{locked ? (island.isFinal ? 'Finale' : '◇') : island.name}<small>{locked ? '' : `${island.points}`}</small></span>}
        </div>;
      })}
    </div>
  </div>;
}

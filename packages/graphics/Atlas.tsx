import './atlas.css';
import { useState, type CSSProperties } from 'react';
import { defaultScenery, type Session } from '../contracts/index.js';
import { artwork, motifs, position } from './scenery.js';

export type Scene = Pick<Session, 'project'|'active'|'phase'|'captures'>;
type Style = CSSProperties & Record<`--${string}`, string | number>;

// Routes share the islands' coordinate system and follow the same camera transform.
function Route({ points, active }: { points: {x:number;y:number}[]; active:number }) {
  return <svg className="atlas-routes" viewBox="0 0 1000 562.5" preserveAspectRatio="none" aria-hidden="true">
    {points.slice(1).map((end,i) => {
      const start=points[i], mid=(start.x+end.x)*5;
      return <path key={i} className={i<active ? 'travelled' : ''}
        d={`M${start.x*10},${start.y*5.625} C${mid},${start.y*5.625+45} ${mid},${end.y*5.625+45} ${end.x*10},${end.y*5.625}`} />;
    })}
  </svg>;
}

export function Atlas({ scene }: { scene: Scene }) {
  const [inspect,setInspect]=useState<{active:number; index:number}>();
  const { islands, teams }=scene.project;
  const config=scene.project.scenery ?? defaultScenery;
  const points=islands.map((item,i)=>position(item,i,islands.length));
  const close=scene.phase==='trial'||scene.phase==='capture';
  const target=points[scene.active];
  const width=(i:number) => (islands.length<5 ? 30 : islands.length>8 ? 16 : 21) * (i===islands.length-1 ? 1.18 : 1);
  const zoom=Math.min(config.zoom * (scene.phase === 'capture' ? 1.1 : 1), 56 / width(scene.active));
  const style:Style={
    transform: close ? `translate(${50-target.x*zoom}%, ${56-target.y*zoom}%) scale(${zoom})` : 'translate(0%, 0%) scale(1)',
    '--camera-ms': config.cameraMs+'ms', '--flag-ms':config.flagMs+'ms',
  };
  const selected=inspect?.active === scene.active ? inspect.index : scene.active;
  return <div className={'atlas '+(close?'atlas-close':'')} aria-label="Weltkarte">
    <div className="atlas-camera" style={style}>
      <Route points={points} active={scene.active} />
      {islands.map((island,i)=>{
        const owner=Object.hasOwn(scene.captures,island.id) ? scene.captures[island.id] : undefined;
        const locked=i>scene.active || scene.phase==='lobby'||scene.phase==='intro';
        const visible=!close || i===scene.active;
        const style:Style={ left: points[i].x+'%', top: points[i].y+'%', zIndex: Math.round(points[i].y),
          width: width(i)+'%',
          '--hue':(island.hue ?? 0)+'deg', '--aura':island.accent ?? motifs[island.realm].color, '--delay':(-i*1.83)+'s',
          '--island-ink':owner ? teams[owner].color : 'transparent' };
        return <button key={island.id} className={`realm ${locked?'veiled':''} ${owner?'claimed':''}`}
          style={style} aria-label={locked?'Verborgenes Königreich':island.name} aria-pressed={selected===i}
          disabled={locked||!visible} onClick={()=>setInspect({active:scene.active,index:i})}>
          <span className="realm-float">
            <i className="realm-light" aria-hidden="true" />
            <img src={artwork(island.realm)} alt="" draggable={false} />
            {i===scene.active && !locked && <i className="stone-glint" aria-hidden="true"
              style={{'--cutout':`url("${artwork(island.realm)}")`} as Style}/>}
            {owner && <i className={'standard '+(scene.phase==='capture'&&i===scene.active?'hoist':'')} aria-label={'Flagge '+teams[owner].name} />}
          </span>
          {!close && <span className="realm-caption">{locked ? '◇' : island.name}</span>}
        </button>;
      })}
    </div>
    {scene.phase==='map' && <div className="atlas-detail" aria-live="polite">
      {islands[selected].name} <span>·</span> {islands[selected].points} {islands[selected].points===1?'Inselpunkt':'Inselpunkte'}
    </div>}
  </div>;
}

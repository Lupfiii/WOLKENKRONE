import { defaultScenery, qualitySchema, realmSchema, type Project } from '../../packages/contracts/index.js';
import { motifs, position, type Island } from '../../packages/graphics/scenery.js';

export function IslandArtFields({ island, index, count, update }: {
  island: Island; index: number; count: number; update: (change: Partial<Island>) => void;
}) {
  const point = position(island, index, count);
  return <details><summary>Darstellung von {island.name}</summary><div className="form-grid">
    <label>Bauwerk<select value={island.realm} onChange={e => update({ realm: realmSchema.parse(e.target.value) })}>
      {realmSchema.options.map(key => <option value={key} key={key}>{motifs[key].name}</option>)}
    </select></label>
    <label>Insellicht<input type="color" value={island.accent ?? motifs[island.realm].color} onChange={e => update({ accent: e.target.value })} /></label>
    <label>Motivfarbton · {island.hue ?? 0}°<input type="range" min="-180" max="180" value={island.hue ?? 0}
      onChange={e=>update({ hue:e.target.valueAsNumber })} /></label>
    {(['x','y'] as const).map(axis => <label key={axis}>Kartenposition {axis.toUpperCase()} · {Math.round(point[axis])} %
      <input type="range" min={axis === 'x' ? 8 : 18} max={axis === 'x' ? 92 : 75} value={point[axis]}
        onChange={e => update({ position: { ...point, [axis]: e.target.valueAsNumber } })} /></label>)}
  </div></details>;
}

export function SceneryEditor({ project, update }: { project: Project; update: (value: Partial<Project>) => void }) {
  const scenery=project.scenery ?? defaultScenery;
  function change(fields: Partial<typeof scenery>) { update({ scenery: { ...scenery, ...fields } }); }
  return <fieldset><legend>Inszenierung</legend><div className="form-grid">
    <label>Grafikprofil<select value={scenery.quality} onChange={e=>change({ quality: qualitySchema.parse(e.target.value) })}>
      <option value="cinema">Kino</option><option value="low">Sparsam</option><option value="static">Standbild</option>
    </select></label>
    <label>Schmuckfarbe<input type="color" value={scenery.accent} onChange={e=>change({ accent:e.target.value })} /></label>
    <label>Kamerafahrt · {scenery.cameraMs} ms<input type="range" min="200" max="5000" step="100" value={scenery.cameraMs} onChange={e=>change({ cameraMs:e.target.valueAsNumber })} /></label>
    <label>Teamauftritt · {scenery.revealMs} ms<input type="range" min="200" max="5000" step="100" value={scenery.revealMs} onChange={e=>change({ revealMs:e.target.valueAsNumber })} /></label>
    <label>Flaggenhissung · {scenery.flagMs} ms<input type="range" min="200" max="5000" step="100" value={scenery.flagMs} onChange={e=>change({ flagMs:e.target.valueAsNumber })} /></label>
    <label>Nahaufnahme · {scenery.zoom}×<input type="range" min="1.2" max="4" step=".05" value={scenery.zoom} onChange={e=>change({ zoom:e.target.valueAsNumber })} /></label>
    <label>Atmosphäre · {Math.round(scenery.atmosphere*100)} %<input type="range" min="0" max="1" step=".05" value={scenery.atmosphere} onChange={e=>change({ atmosphere:e.target.valueAsNumber })} /></label>
    <label>Schwebezyklus · {scenery.motionSeconds} s<input type="range" min="4" max="60" value={scenery.motionSeconds} onChange={e=>change({ motionSeconds:e.target.valueAsNumber })} /></label>
  </div></fieldset>;
}

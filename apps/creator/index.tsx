import { IslandArtFields, SceneryEditor } from './SceneryEditor.js';
import { useState } from 'react';
import { projectSchema, type Project } from '../../packages/contracts/index.js';
import type { Live } from '../web/live.js';

export function Creator({ live }: { live: Live }) {
  const [draft, setDraft] = useState<Project>();
  const [message, setMessage] = useState('');
  const projects = live.view?.projects ?? [];
  const project = draft ?? projects[0];
  if (!project || !live.view) return null;
  const editable = live.connected && !live.busy;
  function update(change: Partial<Project>) { setDraft({ ...project, ...change }); setMessage(''); }

  async function save() {
    const parsed = projectSchema.safeParse(project);
    if (!parsed.success) { setMessage(parsed.error.issues[0].message); return; }
    if (await live.command({ type: 'save', project: parsed.data })) {
      setDraft(parsed.data);
      setMessage('Projektvorlage gespeichert.');
    }
  }

  return <>
    <h1>Creator Studio</h1>
    <div className="creator-grid">
      <aside className="glass panel">
        <h2>Projekte</h2>
        <div className="project-list">{projects.map(item => <button key={item.id} aria-pressed={item.id === project.id}
          onClick={() => { setDraft(item); setMessage(''); }}>{item.name} · {item.islands.length} Reiche</button>)}</div>
        <button onClick={() => update({ id: 'projekt-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join(''), name: project.name.slice(0, 56) + ' (Kopie)' })}>Als Kopie bearbeiten</button>
      </aside>
      <form className="glass panel" onSubmit={event => { event.preventDefault(); void save(); }}>
        <h2>Projektvorlage</h2>
        <label>Showname<input required maxLength={64} value={project.name} onChange={event => update({ name: event.target.value })} /></label>
        <div className="form-grid">{(['a', 'b'] as const).map((id, index) => <div className="team-form" key={id}>
          <label>Team {index + 1}<input required maxLength={64} value={project.teams[id].name} onChange={event => update({
            teams: { ...project.teams, [id]: { ...project.teams[id], name: event.target.value } },
          })} /></label>
          <label>Farbe<input type="color" value={project.teams[id].color} onChange={event => update({
            teams: { ...project.teams, [id]: { ...project.teams[id], color: event.target.value } },
          })} /></label>
        </div>)}</div>
        <h2>Reiseroute</h2>
        {project.islands.map((island, index) => <fieldset key={island.id}><legend>{island.name}</legend><div className="form-grid">
          <label>{index === project.islands.length - 1 ? 'Finale' : 'Insel'}<input required maxLength={64} value={island.name}
            onChange={event => update({ islands: project.islands.map((item, i) => i === index ? { ...item, name: event.target.value } : item) })} /></label>
          <label>Inselpunkte<input type="number" required min={1} max={1000} value={Number.isNaN(island.points) ? '' : island.points}
            onChange={event => update({ islands: project.islands.map((item, i) => i === index ? { ...item, points: event.target.valueAsNumber } : item) })} /></label>
        </div><IslandArtFields island={island} index={index} count={project.islands.length}
          update={change => update({ islands: project.islands.map((item,i) => i === index ? { ...item,...change } : item) })} /></fieldset>)}
        <SceneryEditor project={project} update={update} />
        <fieldset><legend>Prototyp-Defaults</legend>
          <label className="inline"><input type="checkbox" checked={project.rules.earlyCapture} onChange={event => update({ rules: { ...project.rules, earlyCapture: event.target.checked } })} /> Bei sicherer Mehrheit direkt erobern</label>
          <label>Gesamtgleichstand<select value={project.rules.overallTie} onChange={event => update({
            rules: { ...project.rules, overallTie: event.target.value === 'draw' ? 'draw' : 'decider' },
          })}><option value="decider">Entscheidungsprüfung</option><option value="draw">Unentschieden</option></select></label>
        </fieldset>
        <div className="actions">
          <button className="primary" disabled={!editable}>Vorlage speichern</button>
          <button type="button" disabled={!editable || !projects.some(item => item.id === project.id) || !['lobby', 'end'].includes(live.view.session.phase)}
            onClick={() => {
              if (window.confirm('Neue Lobby aus der gespeicherten Vorlage starten? Der bisherige Spielstand und Beitritte werden ersetzt.')) {
                void live.command({ type: 'new', projectId: project.id }).then(accepted => { if (accepted) setMessage('Neue Lobby gestartet.'); });
              }
            }}>Neue Lobby starten</button>
        </div>
        {message && <p role="status">{message}</p>}
      </form>
    </div>
  </>;
}

import { useState, type CSSProperties } from 'react';
import { defaultScenery, qualitySchema, type View } from '../../packages/contracts/index.js';
import { trialLimit } from '../../packages/core/index.js';
import { Atlas } from '../../packages/graphics/Atlas.js';
import { artwork } from '../../packages/graphics/scenery.js';
import './cinema.css';

type Quality = typeof qualitySchema._type;
type Style = CSSProperties & Record<`--${string}`, string | number>;

function Crown() {
  return <span aria-hidden="true" className="crown-mark"><i/><b/></span>;
}

function Atmosphere() {
  return <div className="weather" aria-hidden="true">
    <i className="sun-rays"/><i className="fog-bank"/><i className="fog-bank bank-near"/>
    <div className="sparks">{Array.from({length:28},(_,i)=><i key={i} style={{
      left:(i*37%100)+'%',top:(i*59%95)+'%',animationDelay:(-i*.93)+'s',
    }} />)}</div>
  </div>;
}

function TeamBanners({ view }: { view:View }) {
  return <section className="team-reveal" aria-label="Teamvorstellung">
    <h1>Die Anwärter</h1>
    <div className="banners">{(['a','b'] as const).map((id,i)=>{
      const team=view.session.project.teams[id];
      return <div key={id} className="herald" style={{'--team':team.color,'--delay':(i*.75)+'s'} as Style}>
        <div className="pennon"><span>{i===0?'✦':'☾'}</span></div><h2>{team.name}</h2>
      </div>;
    })}</div>
  </section>;
}

async function enterFullscreen() {
  const el=document.documentElement as HTMLElement & { webkitRequestFullscreen?:()=>void };
  if (el.requestFullscreen) await el.requestFullscreen();
  else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  else throw new Error('Vollbild im Browsermenü wählen.');
}

function ScreenSettings({ quality, onChange }: { quality: string; onChange:(value:string)=>void }) {
  const [hint,setHint]=useState('');
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await enterFullscreen();
    } catch { setHint('Vollbild im Browsermenü wählen.'); }
  }
  return <details className="screen-settings"><summary aria-label="Bildschirmoptionen" title="Bildschirmoptionen"><i/></summary>
    <div><label>Grafikprofil<select value={quality} onChange={event=>onChange(event.target.value)}>
      <option value="project">Projektvorgabe</option><option value="cinema">Kino</option>
      <option value="low">Sparsam</option><option value="static">Standbild</option>
    </select></label><button onClick={()=>void fullscreen()}>Vollbild wechseln</button>{hint && <p>{hint}</p>}</div>
  </details>;
}

export function Show({ view, connected }: { view:View; connected:boolean }) {
  const { session }=view, {project,phase}=session;
  const [armed,setArmed]=useState(false);
  const [windowed,setWindowed]=useState(false);
  const [localProfile,setLocalProfile]=useState(()=>localStorage.getItem('nexus-screen-profile') ?? 'project');
  const config=project.scenery ?? defaultScenery;
  const parsed=qualitySchema.safeParse(localProfile);
  const quality:Quality=parsed.success ? parsed.data : config.quality;
  const island=project.islands[session.active], owner=session.captures[island.id];
  const first=project.islands[0], last=project.islands.at(-1)!;
  const victory=phase==='ceremony'||phase==='end';
  const cover=phase==='lobby'||victory;
  const title=project.name.toLocaleLowerCase('de')==='wolkenkrone' ? 'Wolkenkrone' : project.name;
  const style:Style={'--trim':config.accent,'--intensity':config.atmosphere,'--cycle':config.motionSeconds+'s',
    '--camera-ms':config.cameraMs+'ms', '--reveal-ms':config.revealMs+'ms'};
  return <main className="theatre"><section className={`stage profile-${quality} phase-${phase} ${armed?'armed':''} ${session.paused?'paused':''}`} style={style} aria-label="Show Screen">
    <div className="sky-plate" aria-hidden="true"/><div className="disc" aria-hidden="true"><i/><b/></div>
    {cover && <div className="title-landscape" aria-hidden="true">
      <img className="far-island" src={artwork(first.realm)} style={{'--hue':(first.hue ?? 0)+'deg'} as Style} alt=""/>
      <img className="near-island" src={artwork(last.realm)} style={{'--hue':(last.hue ?? 0)+'deg'} as Style} alt=""/>
    </div>}
    <Atmosphere/><div className="screen-edge" aria-hidden="true"/>
    <div className="studio-sign"><Crown/>NEXUS STUDIO</div>
    <ScreenSettings quality={parsed.success?localProfile:'project'} onChange={value=>{
      localStorage.setItem('nexus-screen-profile',value);setLocalProfile(value);
    }}/>
    {cover && <section className="title-copy" key={phase}>
      <div className="regalia" aria-hidden="true"><i/><Crown/><i/></div>
      <h1 className={(victory ? 'victor ' : '')+(title.length>20?'long-title':'')}>{victory ?
        session.winner ? project.teams[session.winner].name : 'Unentschieden' : title}</h1>
      <p>{victory ? session.winner ? 'Träger der Wolkenkrone' : 'Geteilte Krone' : `${project.islands.length} Königreiche · Eine Krone`}</p>
      {phase==='lobby' && (armed ? <div className="await-director" role="status">Bereit für das Intro der Regie{windowed && ' · Fenstermodus'}</div> :
        <button className="begin" onClick={()=>{ setArmed(true); void enterFullscreen().catch(()=>setWindowed(true)); }}><span aria-hidden="true">▷</span> Präsentation starten</button>)}
    </section>}
    {phase==='intro' && <TeamBanners view={view}/>}
    {!cover && phase!=='intro' && <>
      <div className="scene-heading" key={phase+island.id}><p>{phase==='map' ? project.name : phase==='capture' ? 'Gebiet erobert' : phase==='trial' ?
        `Prüfung ${session.trials.length+1} von ${trialLimit(session)}` : project.name}</p>
        <h1>{phase==='map' ? 'Atlas der Reiche' : phase==='decider' ? 'Die Entscheidung' : island.name}</h1>
        {phase==='capture' && owner && <strong>{project.teams[owner].name} · +{island.points} {island.points===1?'Inselpunkt':'Inselpunkte'}</strong>}
      </div>
      <Atlas key={session.id} scene={session}/>
    </>}
    <footer className="screen-footer">
      {phase==='lobby' || phase==='intro' ? <span className="footer-engraving">◆ <i/> ◆</span> :
        (['a','b'] as const).map(id=><div className="screen-score" key={id} style={{'--team':project.teams[id].color} as Style}>
          <i/>{project.teams[id].name}<b>{view.scores[id]}</b></div>)}
    </footer>
    {(!connected||session.paused) && <div className="screen-status" role="status">{connected?'Show pausiert':'Verbindung wird wiederhergestellt'}</div>}
  </section></main>;
}

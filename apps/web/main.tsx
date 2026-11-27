import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Creator } from '../creator/index.js';
import { Director } from '../director/index.js';
import { Show } from '../show/index.js';
import { Companion } from '../companion/index.js';
import { useLive } from './live.js';
import './style.css';

const route = location.pathname.split('/')[1] || 'creator';
const studio = route === 'creator' || route === 'director';
const nav = { creator: 'Creator', director: 'Director', show: 'Show Screen', companion: 'Companion' };

function App() {
  const live = useLive(studio, route === 'companion');
  const [key, setKey] = useState('');
  const { view } = live;
  if (route === 'show') return view ? <Show key={view.session.id} view={view} connected={live.connected} /> :
    <main className="theatre" role="status">Verbindung zur Regie wird aufgebaut …</main>;
  return <div className={`app app-${route}`}>
    <header>
      <a className="brand" href="/creator"><span aria-hidden="true">◇</span> NEXUS STUDIO</a>
      {studio && <nav aria-label="Oberflächen">{Object.entries(nav).map(([path, label]) =>
        <a key={path} aria-current={route === path ? 'page' : undefined} href={'/' + path}>{label}</a>)}</nav>}
      <div className="header-actions">
        <span className={`connection ${live.connected ? 'online' : ''}`} role="status">{live.connected ? 'Live' : 'Verbindung wird aufgebaut'}</span>

      </div>
    </header>
    <main>
      {live.error && <p className="notice" role="alert">{live.error}</p>}
      {studio && view && view.role !== 'operator' && <form className="glass panel login" onSubmit={event => {
        event.preventDefault();
        live.authenticate(key.trim());
      }}>
        <h1>{route === 'creator' ? 'Creator Studio' : 'Director Studio'}</h1>
        <label>Regieschlüssel<input type="password" required maxLength={128} value={key} onChange={event => setKey(event.target.value)} /></label>
        <p>Der Schlüssel steht im Terminal des lokalen Servers.</p>
        <button className="primary">Studio öffnen</button>
      </form>}
      {view?.role === 'operator' && route === 'creator' && <Creator live={live} />}
      {view?.role === 'operator' && route === 'director' && <Director live={live} />}
      {view && route === 'companion' && <Companion key={view.session.id} live={live} />}
    </main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);

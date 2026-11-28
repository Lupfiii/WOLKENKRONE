// Startseite: Rollenwahl (Show-Display, Regie, Mitspielen) und Raumcode-Eingabe.
import { StrictMode, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { isRoomCode, normalizeRoomCode } from '../../packages/net/paths.js';
import { Button, Field, Icon, Panel, TextInput, UiProvider, type IconName } from '../../packages/ui/index.js';
import { skyArt } from '../../packages/graphics/scenery.js';
import { appUrl } from '../shared/hooks.js';
import './landing.css';

function Landing() {
  const [value, setValue] = useState('');
  const code = normalizeRoomCode(value);
  const join = (event: FormEvent) => { event.preventDefault(); if (isRoomCode(code)) location.href = appUrl('play/', { room: code }); };
  const roles: { href: string; icon: IconName; title: string; text: string }[] = [
    { href: appUrl('tv/'), icon: 'eye', title: 'Show-Display', text: 'Für Fernseher oder Beamer. Zeigt die Show im Vollbild und ist die einzige Tonquelle.' },
    { href: appUrl('admin/'), icon: 'crown', title: 'Regie', text: 'Gamemaster Control Center: Räume anlegen, Show steuern, Punkte und Joker verwalten.' },
    { href: appUrl('play/'), icon: 'person', title: 'Mitspielen', text: 'Smartphone-Controller: beitreten, Team wählen, buzzern, antworten, Joker einsetzen.' },
  ];
  return <main className="landing" style={{ backgroundImage: `url(${skyArt()})` }}>
    <div className="landing__veil" />
    <header className="landing__head">
      <p className="wk-eyebrow">NEXUS STUDIO präsentiert</p>
      <h1 className="wk-display wk-gilded landing__logo">Wolkenkrone</h1>
      <p className="landing__tag">Die interaktive Gameshow über den Wolken – sieben Reiche, zwei Teams, eine Krone.</p>
    </header>
    <form className="landing__join" onSubmit={join}>
      <Field label="Raumcode zum Mitspielen"><TextInput value={code} onChange={event => setValue(event.target.value)} maxLength={8} autoComplete="off" placeholder="z. B. K7QF2M" /></Field>
      <Button type="submit" variant="ember" size="l" icon="play" disabled={!isRoomCode(code)}>Beitreten</Button>
    </form>
    <div className="landing__roles">{roles.map(role => <a key={role.title} href={role.href} className="landing__role">
      <Panel variant="header" title={role.title} icon={role.icon}><p>{role.text}</p><span className="landing__go">Öffnen <Icon name="play" size={16} /></span></Panel>
    </a>)}</div>
    <footer className="landing__foot wk-muted">© NEXUS STUDIO · UI: Cinder UI by Ashbloom Games · Modelle: ZatAmazer, CHERIAT · Wappen: game-icons.net (Lorc, Delapouite u. a., CC BY 3.0) · Details im Asset-Manifest</footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><UiProvider><Landing /></UiProvider></StrictMode>);

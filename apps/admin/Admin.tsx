// Gamemaster Control Center – Einstieg: Anmeldung, Admin-Prüfung (serverseitige Allowlist), Räume, Show-Auswahl.
import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { get, onValue, ref, remove, serverTimestamp, set } from 'firebase/database';
import { projectSchema, type Project } from '../../packages/contracts/index.js';
import { templates } from '../../packages/content/wolkenkrone.js';
import { HostRuntime } from '../../packages/net/host.js';
import { explainError, firebase, grantEmulatorAdmin, isEmulator, logout, registerAdmin, resetPassword, rulesLookUnpublished, signInAdmin } from '../../packages/net/firebase.js';
import { isRoomCode, paths } from '../../packages/net/paths.js';
import { Button, Field, Icon, Panel, TextArea, TextInput, cx, useUi } from '../../packages/ui/index.js';
import { Loading, RulesHint } from '../shared/components.js';
import { initialRoom, rememberRoom, useAuthUser } from '../shared/hooks.js';
import { Control } from './Control.js';
import { QuestionManager } from './QuestionManager.js';
import { IslandCreator } from './IslandCreator.js';
import { FlowEditor } from './FlowEditor.js';
import { AssetBrowser } from './AssetBrowser.js';
import { GameStudio } from './GameStudio.js';
import './admin.css';

const ROOM_KEY = 'wk-admin-room';

export function Admin() {
  const user = useAuthUser();
  if (user === undefined) return <Loading label="Anmeldung wird geprüft …" />;
  if (!user || user.isAnonymous) return <Login />;
  return <AdminGate user={user} />;
}

function Login() {
  const { toast } = useUi();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') await signInAdmin(email, password); else await registerAdmin(email, password);
    } catch (error) { toast(explainError(error), 'error'); } finally { setBusy(false); }
  };
  return <main className="admin-center">
    <form className="admin-login" onSubmit={submit}>
      <div className="wk-crest" aria-hidden="true" />
      <p className="wk-eyebrow">NEXUS STUDIO</p>
      <h1 className="wk-display wk-gilded admin-login__title">Regie</h1>
      <Panel variant="header" title={mode === 'login' ? 'Spielleitung anmelden' : 'Konto anlegen'} icon="key">
        <Field label="E-Mail"><TextInput type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} /></Field>
        <Field label="Passwort"><TextInput type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={event => setPassword(event.target.value)} /></Field>
        <Button type="submit" variant="ember" size="l" block busy={busy} icon={mode === 'login' ? 'unlock' : 'person'}>{mode === 'login' ? 'Anmelden' : 'Konto anlegen'}</Button>
        <div className="admin-login__links">
          <button type="button" className="admin-link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Neues Konto anlegen' : 'Zur Anmeldung'}</button>
          {mode === 'login' && <button type="button" className="admin-link" onClick={() => email ? void resetPassword(email).then(() => toast('E-Mail zum Zurücksetzen gesendet.', 'ok')).catch(error => toast(explainError(error), 'error')) : toast('Bitte zuerst die E-Mail eintragen.')}>Passwort vergessen</button>}
        </div>
      </Panel>
      <p className="wk-muted admin-note">Ein Konto allein verleiht keine Regierechte: Die Freischaltung erfolgt serverseitig über die Allowlist <code>/admins</code>.</p>
    </form>
  </main>;
}

function AdminGate({ user }: { user: User }) {
  const { toast } = useUi();
  const [allowed, setAllowed] = useState<boolean | undefined>(undefined);
  const [error, setError] = useState('');
  const [code, setCode] = useState<string | null>(() => { const value = initialRoom(ROOM_KEY); return value && isRoomCode(value) ? value : null; });
  useEffect(() => onValue(ref(firebase().db, paths.admin(user.uid)), snapshot => setAllowed(snapshot.val() === true), reason => setError(explainError(reason))), [user.uid]);
  const open = (value: string | null) => { setCode(value); rememberRoom(ROOM_KEY, value); };
  const rulesProblem = rulesLookUnpublished() && /Sicherheitsregeln/.test(error);
  if (error) return <main className="admin-center"><Panel variant="header" title={rulesProblem ? 'Regeln noch nicht veröffentlicht' : 'Keine Verbindung zur Datenbank'} icon="info" className="admin-narrow">
    {rulesProblem ? <RulesHint />
      : <><p>{error}</p><p className="wk-muted">Ist die Realtime Database angelegt und sind die Regeln veröffentlicht? Siehe <code>docs/FIREBASE_SETUP.md</code>.</p></>}
    <Button onClick={() => location.reload()} icon="refresh">Erneut versuchen</Button>
  </Panel></main>;
  if (allowed === undefined) return <Loading label="Regierechte werden geprüft …" />;
  if (!allowed) return <main className="admin-center"><Panel variant="header" title="Noch keine Regierechte" icon="lock" className="admin-narrow">
    <p>Du bist als <strong>{user.email}</strong> angemeldet, aber dieses Konto ist nicht als Spielleitung freigeschaltet.</p>
    <p>Freischaltung in der Firebase-Konsole → Realtime Database → Daten: Knoten <code>admins</code> → Eintrag <code>{user.uid}</code> mit Wert <code>true</code>.</p>
    <div className="admin-row">
      <Button icon="save" onClick={() => void navigator.clipboard.writeText(user.uid).then(() => toast('UID kopiert.', 'ok'))}>UID kopieren</Button>
      {isEmulator() && <Button variant="ember" icon="unlock" onClick={() => void grantEmulatorAdmin(user.uid).then(() => toast('Im Emulator freigeschaltet.', 'ok')).catch(reason => toast(explainError(reason), 'error'))}>Im Emulator freischalten</Button>}
      <Button variant="ghost" icon="exit" onClick={() => void logout()}>Abmelden</Button>
    </div>
  </Panel></main>;
  if (code) return <Control code={code} user={user} onExit={() => open(null)} />;
  return <Studio user={user} onOpen={open} />;
}

const STUDIO_TABS = [['shows', 'Shows & Räume', 'crown'], ['welten', 'Insel-Studio', 'map'], ['spiele', 'Spiele-Studio', 'star'], ['ablauf', 'Ablauf-Editor', 'quest'], ['fragen', 'Fragenmanager', 'scroll'], ['assets', 'Assets', 'chest']] as const;
type StudioTab = (typeof STUDIO_TABS)[number][0];
const tabFromHash = (): StudioTab => (STUDIO_TABS.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'shows');

/** NEXUS STUDIO: Startbereich der Regie mit Shows/Räumen und Werkzeugen. */
function Studio({ user, onOpen }: { user: User; onOpen: (code: string) => void }) {
  const [tab, setTab] = useState<StudioTab>(tabFromHash);
  useEffect(() => { const sync = () => setTab(tabFromHash()); window.addEventListener('hashchange', sync); return () => window.removeEventListener('hashchange', sync); }, []);
  const go = (next: StudioTab) => { history.replaceState(null, '', next === 'shows' ? location.pathname + location.search : `#${next}`); setTab(next); };
  return <>
    <nav className="studio-tabs" aria-label="Bereiche">
      {STUDIO_TABS.map(([id, label, icon]) => <button key={id} type="button" className={cx('studio-tab', tab === id && 'is-active')} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
        <Icon name={icon} size={18} />{label}</button>)}
    </nav>
    {tab === 'fragen' ? <main className="admin-home"><QuestionManager user={user} /></main>
      : tab === 'spiele' ? <main className="admin-home admin-home--wide"><GameStudio user={user} /></main>
      : tab === 'assets' ? <main className="admin-home admin-home--wide"><AssetBrowser /></main>
      : tab === 'ablauf' ? <main className="admin-home admin-home--wide"><FlowEditor user={user} /></main>
      : tab === 'welten' ? <main className="admin-home admin-home--wide"><IslandCreator user={user} /></main>
      : <Lobbies user={user} onOpen={onOpen} />}
  </>;
}

function Lobbies({ user, onOpen }: { user: User; onOpen: (code: string) => void }) {
  const { toast, confirm } = useUi();
  const [rooms, setRooms] = useState<{ code: string; createdAt: number }[]>([]);
  const [custom, setCustom] = useState<Project[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [json, setJson] = useState('');
  const [manual, setManual] = useState('');
  useEffect(() => onValue(ref(firebase().db, paths.hostRooms(user.uid)), snapshot => {
    const list: { code: string; createdAt: number }[] = [];
    snapshot.forEach(child => { if (child.key) list.push({ code: child.key, createdAt: Number(child.val()) || 0 }); });
    setRooms(list.sort((a, b) => b.createdAt - a.createdAt));
  }), [user.uid]);
  useEffect(() => onValue(ref(firebase().db, paths.hostProjects(user.uid)), snapshot => {
    const list: Project[] = [];
    snapshot.forEach(child => { try { const parsed = projectSchema.safeParse(JSON.parse((child.val() as { json: string }).json)); if (parsed.success) list.push(parsed.data); } catch { /* ungültig */ } });
    setCustom(list);
  }), [user.uid]);

  const create = async (project: Project) => {
    setBusy(project.id);
    try { onOpen(await HostRuntime.createRoom(project, user.uid)); }
    catch (error) { toast(explainError(error), 'error'); }
    finally { setBusy(null); }
  };
  const importJson = async () => {
    try {
      const parsed = projectSchema.safeParse(JSON.parse(json));
      if (!parsed.success) { toast(`Vorlage ungültig: ${parsed.error.issues[0]?.path.join('.')} – ${parsed.error.issues[0]?.message}`, 'error'); return; }
      await set(ref(firebase().db, `${paths.hostProjects(user.uid)}/${parsed.data.id}`), { json: JSON.stringify(parsed.data), updatedAt: serverTimestamp() });
      setJson('');
      toast(`Vorlage „${parsed.data.name}“ gespeichert.`, 'ok');
    } catch (error) { toast(error instanceof SyntaxError ? 'Kein gültiges JSON.' : explainError(error), 'error'); }
  };
  const removeRoom = async (code: string) => {
    if (!await confirm({ title: `Raum ${code} löschen?`, body: 'Spielstand, Spieler und Protokoll dieses Raums werden endgültig gelöscht.', confirm: 'Endgültig löschen', danger: true })) return;
    try {
      const meta = await get(ref(firebase().db, paths.meta(code)));
      if (meta.exists()) await remove(ref(firebase().db, paths.room(code)));
      await remove(ref(firebase().db, `${paths.hostRooms(user.uid)}/${code}`));
      toast(`Raum ${code} gelöscht.`, 'ok');
    } catch (error) { toast(explainError(error), 'error'); }
  };

  return <main className="admin-home">
    <header className="admin-home__head">
      <div><p className="wk-eyebrow">NEXUS STUDIO · Regie</p><h1 className="wk-display wk-gilded">Wolkenkrone</h1></div>
      <div className="admin-row"><span className="wk-muted">{user.email}</span><Button variant="ghost" icon="exit" onClick={() => void logout()}>Abmelden</Button></div>
    </header>
    <div className="admin-home__grid">
      <Panel variant="header" title="Neue Show anlegen" icon="crown">
        <div className="admin-templates">
          {[...templates, ...custom].map((project, index) => <article key={`${index}-${project.id}`} className="admin-template">
            <div>
              <h3>{project.name}</h3>
              <p className="wk-muted">{project.tagline ?? ''}</p>
              <p className="admin-template__meta">{project.islands.length} Reiche · {project.islands.reduce((sum, island) => sum + island.trials.length, 0)} Prüfungen · {project.teams.map(team => team.name).join(' vs. ')}</p>
            </div>
            <Button variant="ember" icon="play" busy={busy === project.id} disabled={busy !== null} onClick={() => void create(project)}>Raum anlegen</Button>
          </article>)}
        </div>
        <details className="admin-import">
          <summary>Eigene Vorlage importieren (JSON, Schema 2)</summary>
          <TextArea value={json} onChange={event => setJson(event.target.value)} placeholder='{"schemaVersion": 2, …}' rows={6} aria-label="Vorlagen-JSON" />
          <Button icon="save" disabled={!json.trim()} onClick={() => void importJson()}>Prüfen und speichern</Button>
        </details>
      </Panel>
      <Panel variant="header" title="Meine Räume" icon="home">
        {rooms.length === 0 ? <p className="wk-muted">Noch keine Räume. Lege links eine Show an.</p> : <ul className="admin-rooms">
          {rooms.map(room => <li key={room.code}>
            <span className="admin-code">{room.code}</span>
            <span className="wk-muted">{room.createdAt ? new Date(room.createdAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : ''}</span>
            <Button icon="play" onClick={() => onOpen(room.code)}>Öffnen</Button>
            <Button variant="ghost" danger icon="trash" onClick={() => void removeRoom(room.code)} aria-label={`Raum ${room.code} löschen`}>Löschen</Button>
          </li>)}
        </ul>}
        <form className="admin-row" onSubmit={event => { event.preventDefault(); const value = manual.trim().toUpperCase(); if (isRoomCode(value)) onOpen(value); else toast('Ungültiger Raumcode.', 'error'); }}>
          <TextInput value={manual} onChange={event => setManual(event.target.value)} placeholder="Raumcode" aria-label="Raumcode öffnen" maxLength={6} />
          <Button type="submit" icon="search">Öffnen</Button>
        </form>
        <p className="wk-muted admin-note"><Icon name="info" size={16} /> Räume bleiben gespeichert, bis du sie löschst – ein abgebrochener Abend lässt sich jederzeit fortsetzen.</p>
      </Panel>
    </div>
  </main>;
}

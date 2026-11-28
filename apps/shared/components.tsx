// Oberflächenübergreifende Bausteine (Wappen, Status, Lade-/Fehler-/Einrichtungsansichten).
import type { ReactNode } from 'react';
import { Button, Icon, Panel, Spinner, TeamCrest, cx, type Style } from '../../packages/ui/index.js';
import type { TrialKind } from '../../packages/contracts/index.js';
import type { PublicState, PublicTeam } from '../../packages/core/index.js';
import { consoleUrl } from '../../packages/net/config.js';
import { isEmulator, rulesLookUnpublished } from '../../packages/net/firebase.js';
import { kindIcon } from './labels.js';
import './shared.css';

export function Loading({ label = 'Verbindung zur Wolkenkrone …' }: { label?: string }) {
  return <main className="wk-center"><div className="wk-stack"><Spinner label={label} /><p className="wk-muted">{label}</p></div></main>;
}

export function ErrorScreen({ title = 'Etwas ist schiefgelaufen', message, action }: { title?: string; message: ReactNode; action?: ReactNode }) {
  return <main className="wk-center">
    <Panel variant="header" title={title} icon="info" className="wk-error-panel">
      <div className="wk-error-body">{typeof message === 'string' ? <p>{message}</p> : message}</div>
      {action && <div className="wk-error-actions">{action}</div>}
    </Panel>
  </main>;
}

/** Anleitung, falls die Datenbank existiert, die WOLKENKRONE-Regeln aber noch nicht veröffentlicht sind. */
export function RulesHint() {
  return <>
    <p>Die Datenbank ist angelegt, aber die <b>Sicherheitsregeln der WOLKENKRONE sind noch nicht veröffentlicht</b> (neue Datenbanken starten gesperrt).</p>
    <ol className="wk-setup-steps">
      <li><a href={consoleUrl('database')} target="_blank" rel="noreferrer">Firebase-Konsole → Realtime Database</a> → Registerkarte <b>Regeln</b>.</li>
      <li>Den gesamten Inhalt durch die Datei <code>database.rules.json</code> aus dem Repository ersetzen → <b>Veröffentlichen</b>.</li>
      <li>Diese Seite neu laden.</li>
    </ol>
  </>;
}

/** Hilfe, wenn das Firebase-Projekt (noch) nicht eingerichtet ist. */
export function SetupHint({ error }: { error: string }) {
  // Nur wenn die Startprüfung fremde (gesperrte Standard-)Regeln fand – sonst ist eine Ablehnung ein normaler Regelentscheid.
  const rules = rulesLookUnpublished() && /Sicherheitsregeln/.test(error);
  return <ErrorScreen title={rules ? 'Regeln noch nicht veröffentlicht' : 'Verbindung nicht möglich'} message={rules ? <RulesHint /> : <>
    <p>{error}</p>
    {!isEmulator() && <p className="wk-muted">Einrichtung: <code>docs/FIREBASE_SETUP.md</code> im Repository (Realtime Database anlegen, Anmeldung „Anonym“ und „E-Mail/Passwort“ aktivieren, Regeln veröffentlichen).</p>}
  </>} action={<Button variant="ember" icon="refresh" onClick={() => location.reload()}>Erneut versuchen</Button>} />;
}

/** Das Firebase-Projekt hat noch keine Realtime Database – Schritt-für-Schritt-Anleitung statt endlosem Laden. */
export function DatabaseMissing() {
  return <ErrorScreen title="Firebase noch nicht eingerichtet" message={<>
    <p>Die Realtime Database des Projekts existiert noch nicht. Ohne sie können TV, Regie und Smartphones keine Show austauschen.</p>
    <ol className="wk-setup-steps">
      <li><a href={consoleUrl('database')} target="_blank" rel="noreferrer">Firebase-Konsole → Realtime Database</a> → <b>Datenbank erstellen</b> (Region am besten <i>europe-west1</i>, Start im <i>gesperrten Modus</i>).</li>
      <li>Registerkarte <b>Regeln</b>: Inhalt der Datei <code>database.rules.json</code> aus dem Repository einfügen → <b>Veröffentlichen</b>.</li>
      <li><a href={consoleUrl('authentication/providers')} target="_blank" rel="noreferrer">Authentication → Anmeldemethoden</a>: <b>Anonym</b> und <b>E-Mail/Passwort</b> aktivieren.</li>
      <li>Regie öffnen, Konto anlegen, UID kopieren und in der Datenbank unter <code>admins/&lt;UID&gt;</code> den Wert <code>true</code> eintragen.</li>
    </ol>
    <p className="wk-muted">Ausführlich: <code>docs/FIREBASE_SETUP.md</code>. Danach diese Seite neu laden.</p>
  </>} action={<Button variant="ember" icon="refresh" onClick={() => location.reload()}>Erneut prüfen</Button>} />;
}

export function TeamChip({ team, children }: { team: Pick<PublicTeam, 'name' | 'color' | 'crest' | 'secondary' | 'shape'> & { id?: string }; children?: ReactNode }) {
  return <span className="wk-chip wk-chip--team" style={{ '--team': team.color } as Style}>
    <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={20} />{team.name}{children}
  </span>;
}

export function ConnectionBadge({ online, label }: { online: boolean; label?: string }) {
  return <span className={cx('wk-chip', online ? 'wk-chip--ok' : 'wk-chip--danger')} role="status">
    <i className={cx('wk-dot', online ? 'wk-dot--on' : 'wk-dot--off')} />{label ?? (online ? 'Live' : 'Offline – verbindet neu …')}
  </span>;
}

export function ScoreStrip({ state, compact }: { state: PublicState; compact?: boolean }) {
  return <div className={cx('wk-score-strip', compact && 'wk-score-strip--compact')}>
    {state.teamOrder.map(id => {
      const team = state.teams[id]!;
      return <div key={id} className="wk-score-strip__team" style={{ '--team': team.color } as Style}>
        <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={compact ? 26 : 34} />
        <span className="wk-score-strip__name">{team.name}</span>
        <strong className="wk-num">{team.score}</strong>
      </div>;
    })}
  </div>;
}

export function KindBadge({ kind, label }: { kind: TrialKind; label: string }) {
  return <span className="wk-chip"><Icon name={kindIcon[kind]} size={16} />{label}</span>;
}

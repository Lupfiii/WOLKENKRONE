// Module des Regiepults: Punkte, Joker, Spieler, Geräte, Audio, Protokoll, Show-Editor, Gefahrenzone.
import { useEffect, useMemo, useState } from 'react';
import { ref, serverTimestamp, set } from 'firebase/database';
import { ALL_CRESTS, CRESTS, audioMoodSchema, type AudioMood, type Crest, type CrestShape, type GameState, type JokerId, type Player, type Presence, type Project, type TeamId } from '../../packages/contracts/index.js';
import { jokerWindow, jokersLeft, sceneKey, scores, type PublicState } from '../../packages/core/index.js';
import { SCENE_FX, timelineFor } from '../../packages/graphics/cinema.js';
import { useIconPolicy, useServerNow } from '../shared/hooks.js';
import { TeamIconEditor } from '../shared/TeamIconEditor.js';
import { ICON_POLICY_LABEL, setIconPolicy, type IconPolicy } from '../../packages/net/teamIcons.js';
import { parseBackup, planRestore } from '../../packages/net/restore.js';
import type { DispatchResult, HostRuntime } from '../../packages/net/host.js';
import { explainError, firebase } from '../../packages/net/firebase.js';
import { paths } from '../../packages/net/paths.js';
import { Button, Check, Field, Icon, Panel, Select, TeamCrest, TextInput, cx, useUi, type Style } from '../../packages/ui/index.js';
import { CATEGORIES, fillProject, verification, type CategoryId } from '../../packages/content/bank/index.js';
import { ICON_CRESTS } from '../../packages/ui/crests/catalog.js';
import { colorIssues } from '../shared/colors.js';
import { forgetUsed, readUsed, rememberUsed, useHostQuestions } from './questions.js';
import { jokerIcon, jokerWhen } from '../shared/labels.js';
import { useLog } from './useHost.js';

type Act = (task: () => Promise<DispatchResult | void>, success?: string) => Promise<boolean>;

export function ScoreDesk({ state, runtime, act, busy }: { state: GameState; runtime: HostRuntime; act: Act; busy: boolean }) {
  const { toast } = useUi();
  const totals = scores(state);
  const [editing, setEditing] = useState<TeamId | null>(null);
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const submit = async () => {
    const value = Number(delta);
    if (!editing || !Number.isInteger(value) || value === 0) { toast('Bitte eine ganze Zahl ungleich 0 eingeben.', 'error'); return; }
    if (!reason.trim()) { toast('Bitte einen Grund angeben (erscheint im Protokoll).', 'error'); return; }
    if (await act(() => runtime.dispatch({ type: 'score.adjust', teamId: editing, delta: value, reason: reason.trim().slice(0, 80) }), 'Punkte angepasst.')) { setEditing(null); setReason(''); setDelta('1'); }
  };
  return <Panel variant="header" title="Punkte" icon="coin" className="desk-scores">
    {state.project.teams.map(team => <div key={team.id} className="desk-score" style={{ '--team': team.color } as Style}>
      <TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={34} />
      <b className="desk-score__name" title={team.name}>{team.name}</b>
      <small className="wk-muted desk-score__meta">{state.project.islands.filter(island => state.captures[island.id] === team.id).map(island => island.name).join(', ') || 'noch kein Gebiet'}</small>
      <strong className="wk-num" data-testid={`score-${team.id}`}>{totals[team.id]}</strong>
      <Button size="s" disabled={busy} onClick={() => setEditing(editing === team.id ? null : team.id)} aria-expanded={editing === team.id}>Korrigieren</Button>
    </div>)}
    {editing && <div className="desk-adjust">
      <Field label="Punkte (+/−)"><TextInput inputMode="numeric" value={delta} onChange={event => setDelta(event.target.value.replace(/[^0-9-]/g, '').slice(0, 5))} /></Field>
      <Field label="Grund (Protokoll)"><TextInput value={reason} maxLength={80} onChange={event => setReason(event.target.value)} placeholder="z. B. Fehlwertung korrigiert" /></Field>
      <Button variant="ember" busy={busy} onClick={() => void submit()}>Übernehmen</Button>
    </div>}
    {state.adjustments.length > 0 && <details className="desk-adjustments"><summary>{state.adjustments.length} Korrekturen</summary>
      <ul>{state.adjustments.map(item => <li key={item.id}>{state.project.teams.find(team => team.id === item.teamId)?.name} {item.delta > 0 ? '+' : ''}{item.delta} · {item.reason}</li>)}</ul></details>}
  </Panel>;
}

export function JokerDesk({ state, runtime, act, busy }: { state: GameState; runtime: HostRuntime; act: Act; busy: boolean }) {
  const { confirm } = useUi();
  if (!state.project.jokers.length || state.phase === 'LOBBY') return null;
  const name = (id: JokerId) => state.project.jokers.find(joker => joker.id === id)?.name ?? id;
  return <Panel variant="header" title="Joker" icon="gem" className="desk-jokers">
    {state.pendingJokers.length > 0 && <ul className="desk-pending" aria-live="polite">
      {state.pendingJokers.map(request => {
        const team = state.project.teams.find(item => item.id === request.teamId)!;
        return <li key={request.id} style={{ '--team': team.color } as Style}>
          <Icon name={jokerIcon[request.jokerId]} size={26} />
          <div><b>{name(request.jokerId)}</b><small>{team.name} · angefragt von {request.name}</small></div>
          <Button variant="ember" icon="check" busy={busy} onClick={() => void act(() => runtime.dispatch({ type: 'joker.approve', requestId: request.id }), `${name(request.jokerId)} bestätigt.`)} data-testid="joker-approve">Bestätigen</Button>
          <Button variant="ghost" icon="cross" disabled={busy} onClick={() => void act(() => runtime.dispatch({ type: 'joker.reject', requestId: request.id }))}>Ablehnen</Button>
        </li>;
      })}
    </ul>}
    <table className="desk-joker-table">
      <thead><tr><th>Team</th>{state.project.jokers.map(joker => <th key={joker.id} title={`${joker.description} (${jokerWhen[joker.id]})`}><Icon name={jokerIcon[joker.id]} size={20} /> {joker.name}</th>)}</tr></thead>
      <tbody>{state.project.teams.map(team => {
        const left = jokersLeft(state, team.id);
        const window = jokerWindow(state, team.id);
        return <tr key={team.id} style={{ '--team': team.color } as Style}>
          <th><TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={20} /> {team.name}</th>
          {state.project.jokers.map(joker => <td key={joker.id}>
            <span className={cx('desk-joker-left', left[joker.id] === 0 && 'is-used')}>{left[joker.id]}×</span>
            <Button size="s" disabled={busy || !window[joker.id]} onClick={() => void confirm({ title: `${joker.name} für ${team.name} einsetzen?`, body: joker.description, confirm: 'Einsetzen' })
              .then(ok => ok && act(() => runtime.dispatch({ type: 'joker.use', teamId: team.id, jokerId: joker.id })))}>Einsetzen</Button>
          </td>)}
        </tr>;
      })}</tbody>
    </table>
  </Panel>;
}

export function PlayersPanel({ state, runtime, players, presence, view }: { state: GameState; runtime: HostRuntime; players: Record<string, Player>; presence: Record<string, Presence>; view: PublicState }) {
  const { confirm, toast } = useUi();
  const [editing, setEditing] = useState<TeamId | null>(null);
  const policy = useIconPolicy(runtime.code);
  const groups = useMemo(() => state.project.teams.map(team => ({ team, members: Object.entries(players).filter(([, player]) => player.teamId === team.id).sort((a, b) => a[1].name.localeCompare(b[1].name, 'de')) })), [players, state.project.teams]);
  const run = (task: Promise<void>, message: string) => void task.then(() => toast(message, 'ok')).catch(error => toast(explainError(error), 'error'));
  return <Panel variant="header" title={`Spieler (${Object.values(players).filter(player => !player.kicked).length})`} icon="group" className="desk-players">
    <label className="desk-icon-policy"><span className="wk-eyebrow">Team-Icons ändern dürfen</span>
      <Select value={policy} onChange={event => void setIconPolicy(runtime.code, event.target.value as IconPolicy).then(() => toast('Gespeichert.', 'ok')).catch(error => toast(explainError(error), 'error'))} aria-label="Team-Icon-Berechtigung" data-testid="icon-policy">
        {(Object.keys(ICON_POLICY_LABEL) as IconPolicy[]).map(id => <option key={id} value={id}>{ICON_POLICY_LABEL[id]}</option>)}
      </Select></label>
    {groups.map(({ team, members }) => <div key={team.id} className="desk-team" style={{ '--team': team.color } as Style}>
      <h3><TeamCrest teamId={team.id} crest={team.crest} color={team.color} secondary={team.secondary} shape={team.shape} size={22} /> {team.name} <span className="wk-muted">({members.filter(([, player]) => !player.kicked).length})</span>
        <Button size="s" variant="ghost" icon="quill" onClick={() => setEditing(editing === team.id ? null : team.id)} aria-expanded={editing === team.id} data-testid={`host-icon-${team.id}`}>Team-Icon</Button></h3>
      {editing === team.id && <TeamIconEditor code={runtime.code} uid={runtime.uid} team={team} onDone={() => setEditing(null)} />}
      {members.length === 0 && <p className="wk-muted">Noch niemand.</p>}
      <ul>{members.map(([uid, player]) => {
        const online = presence[uid]?.online;
        return <li key={uid} className={cx(player.kicked && 'is-kicked')}>
          <i className={cx('wk-dot', online ? 'wk-dot--on' : 'wk-dot--off')} title={online ? 'verbunden' : 'getrennt'} />
          <span className="desk-player-name">{player.name}</span>
          {state.phase === 'LOBBY' && <Icon name={player.ready ? 'check' : 'hourglass'} size={16} tone={player.ready ? 'gold' : 'white'} label={player.ready ? 'bereit' : 'nicht bereit'} />}
          {player.kicked ? <Button size="s" onClick={() => run(runtime.readmit(uid), `${player.name} wieder zugelassen.`)}>Zulassen</Button> : <>
            {view.teamOrder.filter(id => id !== player.teamId).map(id => <Button key={id} size="s" teamColor={view.teams[id]!.color} onClick={() => run(runtime.movePlayer(uid, id), `${player.name} → ${view.teams[id]!.name}`)} aria-label={`${player.name} zu ${view.teams[id]!.name}`}>→ {view.teams[id]!.name}</Button>)}
            <Button size="s" danger onClick={() => void confirm({ title: `${player.name} entfernen?`, body: 'Die Person kann in dieser Show nichts mehr eingeben.', confirm: 'Entfernen', danger: true })
              .then(ok => ok && run(runtime.kick(uid), `${player.name} entfernt.`))}>Entfernen</Button>
          </>}
        </li>;
      })}</ul>
    </div>)}
  </Panel>;
}

export function Devices({ presence, players }: { presence: Record<string, Presence>; players: Record<string, Player> }) {
  const tvs = Object.entries(presence).filter(([, item]) => item.role === 'tv');
  const hosts = Object.entries(presence).filter(([, item]) => item.role === 'host');
  const playersOnline = Object.entries(presence).filter(([uid, item]) => item.role === 'player' && item.online && players[uid] && !players[uid].kicked).length;
  return <Panel variant="header" title="Geräte" icon="eye" className="desk-devices">
    <ul>
      {tvs.length === 0 && <li className="wk-muted">Kein TV verbunden – „TV öffnen“ oben rechts.</li>}
      {tvs.map(([uid, item], index) => <li key={uid}><i className={cx('wk-dot', item.online ? 'wk-dot--on' : 'wk-dot--off')} />TV {index + 1} · {item.online ? 'verbunden' : `getrennt seit ${new Date(item.lastSeen).toLocaleTimeString('de-DE')}`}</li>)}
      {hosts.map(([uid, item]) => <li key={uid}><i className={cx('wk-dot', item.online ? 'wk-dot--on' : 'wk-dot--off')} />Regie · {item.online ? 'verbunden' : 'getrennt'}</li>)}
      <li><i className="wk-dot wk-dot--on" />{playersOnline} Smartphones verbunden</li>
    </ul>
  </Panel>;
}

const moodNames: Record<AudioMood, string> = { silence: 'Stille', lobby: 'Lobby', journey: 'Reise', tension: 'Spannung', battle: 'Duell', triumph: 'Triumph', finale: 'Finale', credits: 'Abspann', intro: 'Intro' };
export function AudioDesk({ state, runtime, act }: { state: GameState; runtime: HostRuntime; act: Act }) {
  const [local, setLocal] = useState(state.audio);
  useEffect(() => setLocal(state.audio), [state.audio]);
  useEffect(() => {
    if (JSON.stringify(local) === JSON.stringify(state.audio)) return;
    const timer = setTimeout(() => void act(() => runtime.dispatch({ type: 'audio.set', audio: local })), 450);
    return () => clearTimeout(timer);
  }, [local, state.audio, runtime, act]);
  const slider = (key: 'master' | 'music' | 'sfx', label: string) => <label className="desk-slider"><span>{label}</span>
    <input className="wk-range" type="range" min={0} max={1} step={0.05} value={local[key]} onChange={event => setLocal({ ...local, [key]: event.target.valueAsNumber })} />
    <b className="wk-num">{Math.round(local[key] * 100)}</b></label>;
  return <Panel variant="header" title="Audio (TV)" icon="sound" className="desk-audio">
    {slider('master', 'Gesamt')}{slider('music', 'Musik')}{slider('sfx', 'Effekte')}
    <div className="admin-row">
      <Check toggle label="Stumm" checked={local.muted} onChange={event => setLocal({ ...local, muted: event.target.checked })} />
      <Select value={local.mood ?? ''} onChange={event => setLocal({ ...local, mood: event.target.value ? audioMoodSchema.parse(event.target.value) : undefined })} aria-label="Musikstimmung">
        <option value="">Musik: automatisch je Phase</option>
        {audioMoodSchema.options.map(mood => <option key={mood} value={mood}>Musik: {moodNames[mood]}</option>)}
      </Select>
    </div>
    <div className="desk-cues">{(['fanfare', 'drumroll', 'applause', 'gong', 'whoosh', 'sparkle'] as const).map(cue =>
      <Button key={cue} size="s" onClick={() => void act(() => runtime.dispatch({ type: 'fx.cue', cue }))}>{({ fanfare: 'Fanfare', drumroll: 'Trommelwirbel', applause: 'Applaus', gong: 'Gong', whoosh: 'Wusch', sparkle: 'Glitzer' })[cue]}</Button>)}</div>
    <p className="wk-muted">Ton kommt nur vom TV. Smartphones bleiben stumm.</p>
  </Panel>;
}

export function LogPanel({ code }: { code: string }) {
  const entries = useLog(code);
  return <Panel variant="header" title="Aktionsprotokoll" icon="book" className="desk-log">
    <ol>{entries.map(entry => <li key={entry.id} className={cx(entry.actor === 'system' && 'is-system')}>
      <time className="wk-num">{new Date(entry.at).toLocaleTimeString('de-DE')}</time>
      <span className="wk-num">#{entry.rev}</span>
      <span>{entry.summary}</span>
      {entry.actor === 'system' && <span className="wk-chip">Automatik</span>}
    </li>)}</ol>
  </Panel>;
}

/** Wappen nach Themen: klassische Atlas-Symbole und die Bibliothek aus game-icons.net. */
const crestGroups: [string, { id: Crest; label: string }[]][] = [
  ['Klassisch', CRESTS.map(id => ({ id, label: id }))],
  ...Object.entries(ICON_CRESTS.reduce<Record<string, { id: Crest; label: string }[]>>((map, entry) => ({ ...map, [entry.group]: [...(map[entry.group] ?? []), { id: entry.id, label: entry.label }] }), {})),
];

const shapeLabel: Record<CrestShape, string> = { diamond: 'Raute', shield: 'Wappenschild', circle: 'Medaillon', hex: 'Sechseck' };

/** Teamgestaltung mit Live-Vorschau: Name, Farben, Schildform, Symbol (Raster), Motto. */
function TeamDesigner({ item, onChange }: { item: Project['teams'][number]; onChange: (patch: Partial<Project['teams'][number]>) => void }) {
  const [filter, setFilter] = useState('');
  const shape = item.shape ?? 'diamond';
  return <fieldset className="team-designer" style={{ '--team': item.color } as Style}>
    <legend>Team {item.id.toUpperCase()}</legend>
    <div className="team-designer__preview" aria-label="Vorschau">
      <TeamCrest teamId={item.id} crest={item.crest} color={item.color} secondary={item.secondary} shape={shape} size={84} />
      <div><b className="wk-display">{item.name || 'Teamname'}</b>{item.motto && <i>„{item.motto}“</i>}</div>
    </div>
    <Field label="Name"><TextInput value={item.name} maxLength={32} onChange={event => onChange({ name: event.target.value })} /></Field>
    <Field label="Motto (optional)"><TextInput value={item.motto ?? ''} maxLength={60} placeholder="z. B. Wir greifen nach den Sternen" onChange={event => onChange({ motto: event.target.value || undefined })} /></Field>
    <div className="admin-row">
      <label className="desk-color">Farbe <input type="color" value={item.color} onChange={event => onChange({ color: event.target.value })} /></label>
      <label className="desk-color">Zweitfarbe <input type="color" value={item.secondary ?? item.color} onChange={event => onChange({ secondary: event.target.value })} /></label>
      {item.secondary && <Button size="s" variant="ghost" onClick={() => onChange({ secondary: undefined })}>Ohne Zweitfarbe</Button>}
    </div>
    <div className="team-designer__shapes" role="radiogroup" aria-label="Schildform">
      {(Object.keys(shapeLabel) as CrestShape[]).map(value => <button key={value} type="button" role="radio" aria-checked={shape === value} title={shapeLabel[value]}
        className={cx('team-designer__pick', shape === value && 'is-active')} onClick={() => onChange({ shape: value })}>
        <TeamCrest teamId={item.id} crest={item.crest} color={item.color} secondary={item.secondary} shape={value} size={34} /></button>)}
    </div>
    <TextInput value={filter} onChange={event => setFilter(event.target.value.toLowerCase())} placeholder={`Symbol suchen (${ALL_CRESTS.length}), z. B. „Wolf“`} aria-label="Symbol suchen" />
    <div className="team-designer__icons" role="radiogroup" aria-label="Wappensymbol">
      {crestGroups.map(([group, items]) => {
        const visible = items.filter(entry => !filter || entry.label.toLowerCase().includes(filter) || entry.id.includes(filter));
        return visible.length ? <div key={group} className="team-designer__group"><p className="wk-eyebrow">{group}</p><div>
          {visible.map(entry => <button key={entry.id} type="button" role="radio" aria-checked={item.crest === entry.id} title={entry.label} aria-label={entry.label}
            className={cx('team-designer__pick', item.crest === entry.id && 'is-active')} onClick={() => onChange({ crest: entry.id })}>
            <TeamCrest crest={entry.id} color={item.color} secondary={item.secondary} shape={shape} size={34} /></button>)}
        </div></div> : null;
      })}
    </div>
  </fieldset>;
}
export function ShowEditor({ state, runtime, act }: { state: GameState; runtime: HostRuntime; act: Act }) {
  const { confirm, toast } = useUi();
  const [draft, setDraft] = useState<Project>(state.project);
  // Nur bei inhaltlicher Änderung des Projekts zurücksetzen – sonst gingen Entwürfe bei jedem Spielstand-Update verloren.
  const projectJson = useMemo(() => JSON.stringify(state.project), [state.project]);
  useEffect(() => setDraft(JSON.parse(projectJson) as Project), [projectJson]);
  const changed = JSON.stringify(draft) !== projectJson;
  const lobby = state.phase === 'LOBBY';
  const team = (id: TeamId, patch: Partial<Project['teams'][number]>) => setDraft({ ...draft, teams: draft.teams.map(item => item.id === id ? { ...item, ...patch } : item) });
  const [bankUsed, setBankUsed] = useState<string[]>([]);
  const apply = async () => {
    if (!await confirm({ title: 'Änderungen übernehmen?', body: lobby ? 'Die Lobby wird mit der geänderten Vorlage neu aufgesetzt. Spieler bleiben verbunden.' : 'Achtung: Die laufende Show wird beendet und mit der geänderten Vorlage neu gestartet.', confirm: 'Übernehmen', danger: !lobby })) return;
    if (await act(() => runtime.newShow(draft), 'Vorlage übernommen.') && bankUsed.length) { rememberUsed(runtime.uid, bankUsed); setBankUsed([]); }
  };
  const save = async () => {
    try {
      await set(ref(firebase().db, `${paths.hostProjects(runtime.uid)}/${draft.id}`), { json: JSON.stringify(draft), updatedAt: serverTimestamp() });
      toast('Als eigene Vorlage gespeichert.', 'ok');
    } catch (error) { toast(explainError(error), 'error'); }
  };
  const download = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = `${draft.id}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return <Panel variant="header" title="Show bearbeiten" icon="quill" className="desk-editor">
    <details open={lobby}>
      <summary>Teams, Regeln, Vorlage</summary>
      <Field label="Showname"><TextInput value={draft.name} maxLength={48} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field>
      <div className="desk-editor__teams">{draft.teams.map(item => <TeamDesigner key={item.id} item={item} onChange={patch => team(item.id, patch)} />)}</div>
      {colorIssues(draft.teams).map(issue => <p key={issue.message} className="desk-warn" role="status"><Icon name="info" size={16} /> {issue.message}</p>)}
      <BankFiller uid={runtime.uid} draft={draft} onFill={(project, used) => { setDraft(project); setBankUsed(used); }} />
      <div className="desk-editor__rules">
        <Check label="Vorzeitige Eroberung bei sicherer Mehrheit" checked={draft.rules.earlyCapture} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, earlyCapture: event.target.checked } })} />
        <Check label="Spätbeitritt erlauben" checked={draft.rules.lateJoin} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, lateJoin: event.target.checked } })} />
        <Check label="Joker automatisch bestätigen" checked={draft.rules.jokerApproval === 'auto'} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, jokerApproval: event.target.checked ? 'auto' : 'host' } })} />
        <Check label="Doppelkrone auch im Finale" checked={draft.rules.doubleOnFinal} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, doubleOnFinal: event.target.checked } })} />
        <Field label="Gesamtgleichstand"><Select value={draft.rules.overallTie} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, overallTie: event.target.value === 'draw' ? 'draw' : 'decider' } })}>
          <option value="decider">Entscheidungsprüfung</option><option value="draw">Geteilte Krone</option></Select></Field>
        <Field label="Countdown vor Fragen (s)"><TextInput inputMode="numeric" value={String(draft.rules.countdownSec)} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, countdownSec: Math.max(0, Math.min(10, Number(event.target.value) || 0)) } })} /></Field>
        <Field label="Höchstzahl Stechen (danach Regieentscheidung)"><TextInput inputMode="numeric" value={String(draft.rules.maxTiebreaks)} onChange={event => setDraft({ ...draft, rules: { ...draft.rules, maxTiebreaks: Math.max(0, Math.min(9, Number(event.target.value) || 0)) } })} /></Field>
      </div>
      <div className="admin-row">
        <Button variant="ember" disabled={!changed} onClick={() => void apply()}>Übernehmen{lobby ? '' : ' (Neustart)'}</Button>
        <Button icon="save" onClick={() => void save()}>Als Vorlage speichern</Button>
        <Button variant="ghost" icon="scroll" onClick={download}>JSON exportieren</Button>
        {changed && <Button variant="ghost" onClick={() => setDraft(state.project)}>Verwerfen</Button>}
      </div>
    </details>
  </Panel>;
}

/** Prüfungen der Show aus der Fragendatenbank befüllen (Themen, eigene Fragen, Wiederholungsschutz). */
function BankFiller({ uid, draft, onFill }: { uid: string; draft: Project; onFill: (project: Project, used: string[]) => void }) {
  const { toast } = useUi();
  const { entries } = useHostQuestions(uid);
  const [topics, setTopics] = useState<CategoryId[]>([]);
  const [own, setOwn] = useState(false);
  const [report, setReport] = useState<string[]>([]);
  const fill = () => {
    const active = entries.filter(entry => entry.question.status === 'active' && (own || entry.verified));
    const result = fillProject(draft, active.map(entry => entry.question), verification, {
      categories: topics.length ? topics : undefined, includeUnverified: own, usedIds: readUsed(uid), seed: Date.now() & 0x7fffffff,
    });
    onFill(result.project, result.used);
    setReport(result.shortages);
    toast(`${result.filled} Fragen eingesetzt – mit „Übernehmen“ aktivieren.`, 'ok');
  };
  const toggle = (id: CategoryId) => setTopics(topics.includes(id) ? topics.filter(item => item !== id) : [...topics, id]);
  return <details className="bank-filler">
    <summary><Icon name="scroll" size={16} /> Fragen aus der Datenbank ziehen ({entries.filter(entry => entry.verified && entry.question.status === 'active').length} geprüfte verfügbar)</summary>
    <p className="wk-muted">Ersetzt die Fragen aller Quiz-, Schätz- und Buzzer-Prüfungen. Schwierigkeit steigt über die Reise; bereits gespielte Fragen werden übersprungen.</p>
    <div className="bank-filler__topics" role="group" aria-label="Themen (leer = alle)">
      {(Object.keys(CATEGORIES) as CategoryId[]).map(id => <button key={id} type="button" className={cx('bank-filler__topic', topics.includes(id) && 'is-active')} aria-pressed={topics.includes(id)} onClick={() => toggle(id)}>{CATEGORIES[id]}</button>)}
    </div>
    <Check label="Auch eigene (nicht automatisch geprüfte) Fragen verwenden" checked={own} onChange={event => setOwn(event.target.checked)} />
    <div className="admin-row">
      <Button variant="ember" icon="refresh" onClick={fill}>Fragen neu ziehen</Button>
      <Button variant="ghost" onClick={() => { forgetUsed(uid); toast('Wiederholungsschutz zurückgesetzt.', 'ok'); }}>Gespielte Fragen vergessen ({readUsed(uid).length})</Button>
    </div>
    {report.map(line => <p key={line} className="desk-warn"><Icon name="info" size={16} /> {line}</p>)}
  </details>;
}

export function SceneDesk({ state, runtime, act, busy }: { state: GameState; runtime: HostRuntime; act: Act; busy: boolean }) {
  const options = [['standings', 'Zwischenstand', 'trophy'], ['map', 'Weltkarte', 'map'], ['logo', 'Logo / Pausenbild', 'crown']] as const;
  return <Panel variant="header" title="Szene einblenden" icon="eye" className="desk-scenes">
    <div className="admin-row">
      {options.map(([value, label, icon]) => <Button key={value} size="s" icon={icon} aria-pressed={state.overlay === value} disabled={busy}
        className={state.overlay === value ? 'is-active' : undefined}
        onClick={() => void act(() => runtime.dispatch({ type: 'scene.overlay', overlay: state.overlay === value ? 'none' : value }))}>{label}</Button>)}
      {state.overlay && <Button size="s" icon="cross" disabled={busy} onClick={() => void act(() => runtime.dispatch({ type: 'scene.overlay', overlay: 'none' }))}>Ausblenden</Button>}
    </div>
    <p className="wk-muted">Legt die Szene über das laufende TV-Bild; endet automatisch beim nächsten „Weiter“.</p>
  </Panel>;
}

/** Kinosequenz der aktuellen Szene: Fortschritt (geschätzt aus Szenenbeginn), Cue-Spuren, Regiesteuerung. */
export function CinemaDesk({ state, runtime, act, busy }: { state: GameState; runtime: HostRuntime; act: Act; busy: boolean }) {
  const now = useServerNow(250);
  const timeline = timelineFor(state.phase);
  if (!timeline) return null;
  const control = state.cinema?.scene === sceneKey(state) ? state.cinema : undefined;
  const kinds = SCENE_FX[state.phase] ?? [];
  const begun = Math.max(0, ...state.fx.filter(item => kinds.includes(item.kind)).map(item => item.at), control?.action === 'replay' ? control.at : 0);
  const elapsed = control?.action === 'skip' ? timeline.duration : control?.action === 'hold' ? control.at - begun : now - begun;
  const progress = begun ? Math.min(1, Math.max(0, elapsed / timeline.duration)) : 1;
  const status = control?.action === 'skip' ? 'übersprungen' : control?.action === 'hold' ? 'angehalten' : progress >= 1 ? 'beendet' : 'läuft';
  const send = (action: 'skip' | 'replay' | 'hold' | 'play') => void act(() => runtime.dispatch({ type: 'cinema.control', action }));
  const tracks = ['camera', 'grade', 'letterbox', 'particles', 'flash', 'music'] as const;
  const trackLabel = { camera: 'Kamera', grade: 'Farbe', letterbox: 'Kino', particles: 'Partikel', flash: 'Blitz', music: 'Musik' };
  return <Panel variant="header" title={`Kinosequenz: ${timeline.label}`} icon="eye" className="desk-cinema">
    <div className="desk-cinema__timeline" aria-label={`Fortschritt ${Math.round(progress * 100)} %`}>
      {tracks.map(track => <div key={track} className="desk-cinema__track"><span>{trackLabel[track]}</span><div>
        {timeline.cues.filter(cue => cue.kind === track).map((cue, index) => <i key={index} className={`is-${track}`} style={{ left: `${cue.at / timeline.duration * 100}%`, width: 'ms' in cue && cue.ms ? `${Math.max(0.8, cue.ms / timeline.duration * 100)}%` : undefined }} title={`${(cue.at / 1000).toFixed(1)} s`} />)}
      </div></div>)}
      <b className="desk-cinema__head" style={{ left: `calc(64px + (100% - 64px) * ${progress})` }} />
    </div>
    <p className="wk-muted">{(timeline.duration / 1000).toFixed(1)} s · {status}{begun && progress < 1 ? ` · ca. ${(Math.max(0, elapsed) / 1000).toFixed(1)} s` : ''}</p>
    <div className="admin-row">
      <Button size="s" icon="arrow" disabled={busy || control?.action === 'skip'} onClick={() => send('skip')} data-testid="cinema-skip">Überspringen</Button>
      <Button size="s" icon="refresh" disabled={busy} onClick={() => send('replay')} data-testid="cinema-replay">Wiederholen</Button>
      {control?.action === 'hold'
        ? <Button size="s" icon="play" disabled={busy} onClick={() => send('play')}>Fortsetzen</Button>
        : <Button size="s" icon="pause" disabled={busy || progress >= 1} onClick={() => send('hold')}>Anhalten</Button>}
    </div>
  </Panel>;
}

/** Sichert Spielstand, Spieler und Projekt als JSON-Datei (Nachweis/Backup). */
function exportState(runtime: HostRuntime) {
  const payload = { exportedAt: new Date().toISOString(), roomCode: runtime.code, state: runtime.state, players: runtime.players };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = `wolkenkrone-${runtime.code}-rev${runtime.state?.rev ?? 0}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function DangerZone({ state, runtime, act, onExit }: { state: GameState; runtime: HostRuntime; act: Act; onExit: () => void }) {
  const { confirm, toast } = useUi();
  const restoreFile = async (file: File) => {
    const { backup, error } = parseBackup(await file.text());
    if (!backup) { toast(error ?? 'Datei ungültig.', 'error'); return; }
    const plan = planRestore(backup, runtime.code, state.rev, Date.now());
    if (!await confirm({ title: 'Spielstand wiederherstellen?', body: `${plan.summary}. Der aktuelle Stand wird ersetzt (bleibt im Protokoll); die Show startet angehalten – mit „Fortsetzen“ weiter.${plan.warnings.length ? ' Hinweise: ' + plan.warnings.join(' ') : ''}`, confirm: 'Wiederherstellen', danger: true })) return;
    await act(() => runtime.restore(backup), 'Spielstand wiederhergestellt – Show ist angehalten.');
  };
  return <Panel variant="header" title="Show-Steuerung" icon="skull" className="desk-danger">
    <div className="admin-row">
      <Button icon="save" onClick={() => exportState(runtime)}>Spielstand sichern (JSON)</Button>
      <label className="wk-btn wk-frame desk-file">Spielstand wiederherstellen …
        <input type="file" accept="application/json,.json" data-testid="restore-file" onChange={event => { const file = event.target.files?.[0]; if (file) void restoreFile(file); event.target.value = ''; }} /></label>
      <Button disabled={['LOBBY', 'WINNER_REVEAL', 'GAME_OVER'].includes(state.phase)} onClick={() => void confirm({ title: 'Direkt zur Siegerehrung?', body: 'Die laufende Prüfung wird abgebrochen. Es zählt der aktuelle Punktestand.', confirm: 'Zur Siegerehrung', danger: true })
        .then(ok => ok && act(() => runtime.dispatch({ type: 'show.finish' })))}>Zur Siegerehrung springen</Button>
      <Button onClick={() => void confirm({ title: 'Neue Show in diesem Raum?', body: 'Punkte, Eroberungen und Joker werden zurückgesetzt. Spieler bleiben im Raum und müssen erneut „bereit“ melden.', confirm: 'Neue Show starten', danger: true })
        .then(ok => ok && act(() => runtime.newShow(), 'Neue Show gestartet.'))}>Neue Show im Raum</Button>
      <Button danger onClick={() => void confirm({ title: `Raum ${runtime.code} schließen?`, body: 'Alle Daten des Raums werden gelöscht. Verbundene Geräte verlieren die Show.', confirm: 'Raum löschen', danger: true })
        .then(ok => ok && act(async () => { await runtime.closeRoom(); onExit(); }))}>Raum schließen</Button>
    </div>
  </Panel>;
}

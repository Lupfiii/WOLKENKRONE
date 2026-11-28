// Ablauf-Editor (Creator Engine): Shows als Knotengraph per Drag-and-Drop bauen.
// Palette → Leinwand ziehen, Knoten verschieben, Ausgang (●) auf einen anderen Knoten ziehen = verbinden,
// Verbindung anklicken = auswählen/löschen. Der Graph wird live in ein Projekt übersetzt (compileFlow) und geprüft.
import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { User } from 'firebase/auth';
import { onValue, ref, serverTimestamp, set } from 'firebase/database';
import { TRIAL_KINDS, chestSchema, projectSchema, realmSchema, type Project, type TrialKind } from '../../packages/contracts/index.js';
import { defaultJokers, templates } from '../../packages/content/wolkenkrone.js';
import { sternenfahrtFlow } from '../../packages/content/shows/sternenfahrt.js';
import { CHEST_LABEL, DEFAULT_TIME_SEC, KIND_LABEL, REALM_ACCENT, REALM_LABEL, placeholderCount, placeholderTrial } from '../../packages/content/generator.js';
import { compileFlow, connect, freshNodeId, parseFlow, projectToFlow, type Flow, type FlowNode, type FlowNodeType } from '../../packages/content/flow.js';
import { artwork } from '../../packages/graphics/scenery.js';
import { explainError, firebase } from '../../packages/net/firebase.js';
import { paths } from '../../packages/net/paths.js';
import { Button, Field, Icon, Panel, Select, TextArea, TextInput, cx, useUi, type Style } from '../../packages/ui/index.js';
import { useHistory } from './history.js';
import { DRAFT_KEY as CREATOR_DRAFT_KEY, TrialEditor } from './IslandCreator.js';

const FLOW_KEY = (uid: string) => `wk-flow-draft:${uid}`;
const NODE_W = 200, NODE_H = 62, PORT_Y = 30, CANVAS = { w: 3200, h: 1600 };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
type PaletteItem = { key: string; label: string; type: FlowNodeType; kind?: TrialKind; icon: 'map' | 'crown' | 'flag' | 'question' | 'bolt' | 'target' | 'group' | 'star' | 'scroll' };
const PALETTE: PaletteItem[] = [
  { key: 'island', label: 'Insel', type: 'island', icon: 'map' },
  ...TRIAL_KINDS.map(kind => ({ key: `trial-${kind}`, label: `Prüfung: ${KIND_LABEL[kind]}`, type: 'trial' as const, kind, icon: ({ quiz: 'question', buzzer: 'bolt', estimate: 'target', challenge: 'star', vote: 'group', custom: 'crown' } as const)[kind] })),
  { key: 'decider', label: 'Entscheidung (Gleichstand)', type: 'decider', kind: 'estimate', icon: 'scroll' },
  { key: 'start', label: 'Start', type: 'start', icon: 'flag' },
  { key: 'end', label: 'Ziel (Krönung)', type: 'end', icon: 'crown' },
];
const TYPE_LABEL: Record<FlowNodeType, string> = { start: 'Start', end: 'Ziel · Krönung', island: 'Insel', trial: 'Prüfung', decider: 'Entscheidung' };

function readFlow(uid: string): Flow | null {
  try { const raw = localStorage.getItem(FLOW_KEY(uid)); return raw ? parseFlow(raw).flow ?? null : null; } catch { return null; }
}
function download(name: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' })); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function makeNode(flow: Flow, item: PaletteItem, x: number, y: number): FlowNode {
  const position = { x: Math.round(clamp(x, 0, CANVAS.w - NODE_W)), y: Math.round(clamp(y, 0, CANVAS.h - 80)) };
  switch (item.type) {
    case 'start': return { id: freshNodeId(flow, 'start'), type: 'start', ...position };
    case 'end': return { id: freshNodeId(flow, 'ziel'), type: 'end', ...position };
    case 'island': {
      const id = freshNodeId(flow, 'insel');
      const points = Math.max(0, ...flow.nodes.map(node => node.type === 'island' ? node.data.points : 0)) + 1;
      return { id, type: 'island', ...position, data: { id, name: 'Neue Insel', realm: 'forest', chest: 'classic', points: Math.min(1000, points), accent: REALM_ACCENT.forest } };
    }
    case 'trial': case 'decider': {
      const kind = item.kind ?? 'quiz';
      const id = freshNodeId(flow, item.type === 'decider' ? 'entscheidung' : kind);
      const data = placeholderTrial(kind, id, item.type === 'decider' ? 'Entscheidung' : `${KIND_LABEL[kind]}-Prüfung`, item.type === 'decider' ? 'Gleichstand! Diese Prüfung entscheidet.' : 'Beschreibung für das Publikum.', DEFAULT_TIME_SEC[kind]);
      return item.type === 'decider' ? { id, type: 'decider', ...position, data } : { id, type: 'trial', ...position, data };
    }
  }
}
const nodeTitle = (node: FlowNode) => node.type === 'island' ? node.data.name || 'Insel' : node.type === 'trial' || node.type === 'decider' ? node.data.title || 'Prüfung' : TYPE_LABEL[node.type];

export function FlowEditor({ user }: { user: User }) {
  const { toast, confirm } = useUi();
  const history = useHistory<Flow>(() => readFlow(user.uid) ?? sternenfahrtFlow(defaultJokers));
  const flow = history.value;
  const [selected, setSelected] = useState<string | null>(null);
  const [edge, setEdge] = useState<number | null>(null);
  const [custom, setCustom] = useState<Project[]>([]);
  const [link, setLink] = useState<{ from: string; x: number; y: number } | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const compiled = useMemo(() => compileFlow(flow), [flow]);
  const byId = useMemo(() => new Map(flow.nodes.map(node => [node.id, node])), [flow.nodes]);
  const faulty = useMemo(() => new Set(compiled.issues.map(issue => issue.node).filter(Boolean)), [compiled.issues]);
  const node = selected ? byId.get(selected) : undefined;

  useEffect(() => onValue(ref(firebase().db, paths.hostProjects(user.uid)), snapshot => {
    const list: Project[] = [];
    snapshot.forEach(child => { try { const parsed = projectSchema.safeParse(JSON.parse((child.val() as { json: string }).json)); if (parsed.success) list.push(parsed.data); } catch { /* ungültig */ } });
    setCustom(list);
  }), [user.uid]);
  useEffect(() => { const timer = setTimeout(() => { try { localStorage.setItem(FLOW_KEY(user.uid), JSON.stringify(flow)); } catch { /* gesperrt */ } }, 600); return () => clearTimeout(timer); }, [flow, user.uid]);

  const removeSelection = () => {
    if (edge !== null) { history.set({ ...flow, edges: flow.edges.filter((_, index) => index !== edge) }); setEdge(null); return; }
    if (!selected) return;
    history.set({ ...flow, nodes: flow.nodes.filter(item => item.id !== selected), edges: flow.edges.filter(item => item.from !== selected && item.to !== selected) });
    setSelected(null);
  };
  const { undo, redo } = history;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest('input, textarea, select')) return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && (selected || edge !== null)) { event.preventDefault(); removeSelection(); }
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      if (event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const toCanvas = (clientX: number, clientY: number) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };
  const add = (item: PaletteItem, x?: number, y?: number) => {
    const box = canvas.current!.parentElement!;
    const created = makeNode(flow, item, x ?? box.scrollLeft + 80 + Math.random() * 60, y ?? box.scrollTop + 80 + Math.random() * 60);
    history.set({ ...flow, nodes: [...flow.nodes, created] });
    setSelected(created.id); setEdge(null);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    const item = PALETTE.find(entry => entry.key === event.dataTransfer.getData('application/x-wk-node'));
    if (!item) return;
    const point = toCanvas(event.clientX, event.clientY);
    add(item, point.x - NODE_W / 2, point.y - PORT_Y);
  };
  const setNode = (next: FlowNode) => history.set({ ...flow, nodes: flow.nodes.map(item => item.id === next.id ? next : item) });

  // Knoten verschieben (ein Rückgängig-Schritt je Zug).
  const move = useRef<{ id: string; dx: number; dy: number; start: Flow; moved: boolean } | null>(null);
  const grab = (event: ReactPointerEvent, item: FlowNode) => {
    if ((event.target as HTMLElement).closest('.flow-port')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toCanvas(event.clientX, event.clientY);
    move.current = { id: item.id, dx: point.x - item.x, dy: point.y - item.y, start: flow, moved: false };
    setSelected(item.id); setEdge(null);
  };
  const drag = (event: ReactPointerEvent) => {
    const state = move.current;
    if (!state) return;
    const point = toCanvas(event.clientX, event.clientY);
    state.moved = true;
    history.replace({ ...flow, nodes: flow.nodes.map(item => item.id === state.id ? { ...item, x: Math.round(clamp(point.x - state.dx, 0, CANVAS.w - NODE_W)), y: Math.round(clamp(point.y - state.dy, 0, CANVAS.h - 80)) } : item) });
  };
  const drop = () => { if (move.current?.moved) history.settle(move.current.start); move.current = null; };

  // Verbinden: vom Ausgang ziehen und über einem Knoten loslassen.
  const startLink = (event: ReactPointerEvent, item: FlowNode) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setLink({ from: item.id, ...toCanvas(event.clientX, event.clientY) });
  };
  const moveLink = (event: ReactPointerEvent) => { if (link) setLink({ ...link, ...toCanvas(event.clientX, event.clientY) }); };
  const endLink = (event: ReactPointerEvent) => {
    if (!link) return;
    const target = document.elementsFromPoint(event.clientX, event.clientY).map(element => element.closest<HTMLElement>('[data-node]')).find(Boolean)?.dataset.node;
    if (target && target !== link.from) {
      const next = connect(flow, link.from, target);
      if (next === flow) toast('Diese Verbindung ist nicht erlaubt (oder würde einen Kreis bilden).', 'error');
      else history.set(next);
    }
    setLink(null);
  };

  const load = async (project: Project) => {
    if (!await confirm({ title: `„${project.name}“ als Ablauf laden?`, body: 'Der aktuelle Graph wird ersetzt (rückgängig möglich).', confirm: 'Laden' })) return;
    history.set(projectToFlow(project)); setSelected(null); setEdge(null);
  };
  const tidy = () => {
    if (!compiled.project) { toast('Automatisch anordnen geht nur bei fehlerfreiem Ablauf.', 'error'); return; }
    history.set(projectToFlow(compiled.project));
  };
  const restage = () => {
    // Punkte entlang der aktuellen Route 1, 2, 3 … (bzw. vorhandene Werte aufsteigend) neu verteilen.
    const order: string[] = [];
    let current = flow.edges.find(item => byId.get(item.from)?.type === 'start' && byId.get(item.to)?.type === 'island')?.to;
    while (current && !order.includes(current)) { order.push(current); current = flow.edges.find(item => item.from === current && byId.get(item.to)?.type === 'island')?.to; }
    const values = order.map(id => (byId.get(id) as Extract<FlowNode, { type: 'island' }>).data.points).sort((a, b) => a - b).map((value, index) => Math.max(value, index + 1));
    for (let index = 1; index < values.length; index++) if (values[index] <= values[index - 1]) values[index] = values[index - 1] + 1;
    history.set({ ...flow, nodes: flow.nodes.map(item => item.type === 'island' && order.includes(item.id) ? { ...item, data: { ...item.data, points: Math.min(1000, values[order.indexOf(item.id)]) } } : item) });
  };
  const publish = async () => {
    const project = compiled.project;
    if (!project) return;
    const placeholders = placeholderCount(project);
    if (!await confirm({ title: 'Als Vorlage veröffentlichen?', body: `${placeholders ? `Achtung: ${placeholders} Platzhalterfragen. ` : ''}„${project.name}“ erscheint unter „Neue Show anlegen“.`, confirm: 'Veröffentlichen', danger: placeholders > 0 })) return;
    try {
      await set(ref(firebase().db, `${paths.hostProjects(user.uid)}/${project.id}`), { json: JSON.stringify(project), updatedAt: serverTimestamp() });
      toast(`„${project.name}“ veröffentlicht.`, 'ok');
    } catch (error) { toast(explainError(error), 'error'); }
  };
  const toCreator = async () => {
    if (!compiled.project) return;
    if (!await confirm({ title: 'Ins Insel-Studio übernehmen?', body: 'Der Entwurf im Insel-Studio wird durch diesen Ablauf ersetzt.', confirm: 'Übernehmen' })) return;
    try { localStorage.setItem(CREATOR_DRAFT_KEY(user.uid), JSON.stringify({ project: compiled.project, savedAt: Date.now() })); } catch { /* gesperrt */ }
    location.hash = '#welten';
  };
  const importRef = useRef<HTMLInputElement>(null);
  const importFile = async (file: File) => {
    const text = await file.text();
    const graph = parseFlow(text);
    if (graph.flow) { history.set(graph.flow); toast('Ablauf importiert.', 'ok'); return; }
    // Auch Show-Vorlagen (Schema 2) werden akzeptiert und in einen Graph umgewandelt.
    try {
      const project = projectSchema.safeParse(JSON.parse(text));
      if (project.success) { history.set(projectToFlow(project.data)); toast('Vorlage als Ablauf importiert.', 'ok'); return; }
    } catch { /* fällt auf Fehlermeldung */ }
    toast(`Datei ungültig: ${graph.error}`, 'error');
  };

  const out = (item: FlowNode) => ({ x: item.x + NODE_W, y: item.y + PORT_Y });
  const inn = (item: FlowNode) => ({ x: item.x, y: item.y + PORT_Y });
  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const bend = Math.max(40, Math.abs(b.x - a.x) / 2);
    return `M${a.x},${a.y} C${a.x + bend},${a.y} ${b.x - bend},${b.y} ${b.x},${b.y}`;
  };
  /** Prüfungsketten senkrecht (unten → oben), Reiseroute waagerecht (rechts → links). */
  const path = (from: FlowNode, to: FlowNode) => to.type === 'trial'
    ? (() => { const a = { x: from.x + NODE_W / 2, y: from.y + NODE_H }, b = { x: to.x + NODE_W / 2, y: to.y }; const bend = Math.max(30, Math.abs(b.y - a.y) / 2); return `M${a.x},${a.y} C${a.x},${a.y + bend} ${b.x},${b.y - bend} ${b.x},${b.y}`; })()
    : curve(out(from), inn(to));
  const route = compiled.project;

  return <div className="flow">
    <header className="creator__head">
      <div>
        <p className="wk-eyebrow">Ablauf-Editor · Knoten</p>
        <div className="creator__title">
          <TextInput value={flow.settings.name} maxLength={48} aria-label="Showname" onChange={event => history.set({ ...flow, settings: { ...flow.settings, name: event.target.value } })} />
          <TextInput value={flow.settings.id} maxLength={48} aria-label="Vorlagen-ID" className="flow__id" onChange={event => history.set({ ...flow, settings: { ...flow.settings, id: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') } })} />
          <span className={cx('wk-chip', route ? 'creator__state--live' : 'creator__state--draft')} data-testid="flow-state">{route ? `spielbar · ${route.islands.length} Inseln · ${route.islands.reduce((sum, island) => sum + island.trials.length, 0)} Prüfungen` : `${compiled.issues.length} Fehler`}</span>
        </div>
      </div>
      <div className="admin-row creator__tools">
        <Button size="s" disabled={!history.canUndo} onClick={history.undo}>Rückgängig</Button>
        <Button size="s" disabled={!history.canRedo} onClick={history.redo}>Wiederholen</Button>
        <Select value="" aria-label="Vorlage laden" onChange={event => { const next = [...templates, ...custom].find(item => item.id === event.target.value); if (next) void load(next); }}>
          <option value="">Vorlage laden …</option>
          {[...templates, ...custom.filter(item => !templates.some(t => t.id === item.id))].map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Button size="s" onClick={tidy}>Anordnen</Button>
        <Button size="s" onClick={restage}>Punkte staffeln</Button>
        <Button size="s" icon="scroll" onClick={() => importRef.current?.click()}>Importieren</Button>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ''; }} />
        <Button size="s" variant="ghost" icon="save" onClick={() => download(`${flow.settings.id || 'ablauf'}.flow.json`, JSON.stringify(flow, null, 2))}>Ablauf exportieren</Button>
        <Button size="s" disabled={!route} onClick={() => void toCreator()}>Ins Insel-Studio</Button>
        <Button variant="ember" icon="crown" disabled={!route} onClick={() => void publish()} data-testid="flow-publish">Veröffentlichen</Button>
      </div>
    </header>
    <div className="flow__body">
      <aside className="flow__palette" aria-label="Bausteine">
        <p className="wk-eyebrow">Bausteine ziehen</p>
        {PALETTE.map(item => <button key={item.key} type="button" draggable className="flow__brick" data-testid={`flow-brick-${item.key}`}
          onDragStart={event => { event.dataTransfer.setData('application/x-wk-node', item.key); event.dataTransfer.effectAllowed = 'copy'; }}
          onClick={() => add(item)} title="Auf die Leinwand ziehen oder anklicken">
          <Icon name={item.icon} size={18} /> {item.label}
        </button>)}
        <p className="wk-muted flow__help">Ausgang ● auf einen Knoten ziehen = verbinden. Erlaubt: Start → Insel → … → Ziel; Insel → erste Prüfung → nächste Prüfung; Entscheidung → Ziel. Entf löscht die Auswahl.</p>
      </aside>
      <div className="flow__viewport">
        <div ref={canvas} className="flow__canvas" style={{ width: CANVAS.w, height: CANVAS.h }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }} onDrop={onDrop}
          onPointerDown={event => { if (event.target === event.currentTarget) { setSelected(null); setEdge(null); } }} data-testid="flow-canvas">
          <svg className="flow__edges" width={CANVAS.w} height={CANVAS.h}>
            {flow.edges.map((item, index) => {
              const from = byId.get(item.from), to = byId.get(item.to);
              if (!from || !to) return null;
              const kind = to.type === 'trial' ? 'is-trial' : from.type === 'decider' ? 'is-decider' : 'is-route';
              return <g key={`${item.from}-${item.to}`} className={cx('flow__edge', kind, edge === index && 'is-active')} onPointerDown={event => { event.stopPropagation(); setEdge(index); setSelected(null); }}>
                <path d={path(from, to)} className="flow__edge-hit" />
                <path d={path(from, to)} />
              </g>;
            })}
            {link && byId.get(link.from) && <path className="flow__edge-temp" d={curve(out(byId.get(link.from)!), link)} />}
          </svg>
          {flow.nodes.map(item => <div key={item.id} data-node={item.id} data-testid={`flow-node-${item.id}`}
            className={cx('flow-node', `flow-node--${item.type}`, selected === item.id && 'is-active', faulty.has(item.id) && 'is-faulty')}
            style={{ left: item.x, top: item.y, width: NODE_W, '--aura': item.type === 'island' ? item.data.accent ?? REALM_ACCENT[item.data.realm] : undefined } as Style}
            onPointerDown={event => grab(event, item)} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
            {item.type !== 'start' && <i className="flow-port flow-port--in" aria-hidden="true" />}
            <div className="flow-node__head">
              {item.type === 'island' ? <img src={artwork(item.data.realm)} alt="" draggable={false} /> : <Icon name={item.type === 'start' ? 'flag' : item.type === 'end' ? 'crown' : item.type === 'decider' ? 'scroll' : 'quest'} size={18} />}
              <span><small>{item.type === 'trial' || item.type === 'decider' ? `${TYPE_LABEL[item.type]} · ${KIND_LABEL[item.data.kind]}` : item.type === 'island' ? `Insel · ${item.data.points} P` : TYPE_LABEL[item.type]}</small><b>{nodeTitle(item)}</b></span>
            </div>
            {item.type !== 'end' && <button type="button" className="flow-port flow-port--out" aria-label={`Von ${nodeTitle(item)} verbinden`} data-testid={`flow-out-${item.id}`}
              onPointerDown={event => startLink(event, item)} onPointerMove={moveLink} onPointerUp={endLink} onPointerCancel={() => setLink(null)} />}
          </div>)}
        </div>
      </div>
      <aside className="flow__side">
        {edge !== null && flow.edges[edge] && <Panel variant="header" title="Verbindung" icon="arrow">
          <p>{nodeTitle(byId.get(flow.edges[edge].from)!)} → {nodeTitle(byId.get(flow.edges[edge].to)!)}</p>
          <Button danger icon="trash" onClick={removeSelection}>Verbindung lösen</Button>
        </Panel>}
        {node && <Panel variant="header" title={TYPE_LABEL[node.type]} icon="quill" className="flow__inspector">
          {node.type === 'island' && <>
            <Field label="Name"><TextInput value={node.data.name} maxLength={40} data-testid="flow-island-name" onChange={event => setNode({ ...node, data: { ...node.data, name: event.target.value } })} /></Field>
            <Field label="Insel-ID"><TextInput value={node.data.id} maxLength={48} onChange={event => setNode({ ...node, data: { ...node.data, id: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') } })} /></Field>
            <div className="creator__grid">
              <Field label="Reich"><Select value={node.data.realm} onChange={event => { const realm = realmSchema.parse(event.target.value); setNode({ ...node, data: { ...node.data, realm, accent: REALM_ACCENT[realm] } }); }}>
                {realmSchema.options.map(realm => <option key={realm} value={realm}>{REALM_LABEL[realm]}</option>)}</Select></Field>
              <Field label="Truhe"><Select value={node.data.chest} onChange={event => setNode({ ...node, data: { ...node.data, chest: chestSchema.parse(event.target.value) } })}>
                {chestSchema.options.map(chest => <option key={chest} value={chest}>{CHEST_LABEL[chest]}</option>)}</Select></Field>
              <Field label="Punkte"><TextInput inputMode="numeric" value={String(node.data.points)} onChange={event => setNode({ ...node, data: { ...node.data, points: clamp(Math.round(Number(event.target.value) || 1), 1, 1000) } })} /></Field>
            </div>
            <Field label="Sage"><TextArea rows={2} maxLength={280} value={node.data.lore ?? ''} onChange={event => setNode({ ...node, data: { ...node.data, lore: event.target.value || undefined } })} /></Field>
          </>}
          {(node.type === 'trial' || node.type === 'decider') && <TrialEditor trial={node.data} onChange={data => setNode({ ...node, data })} uid={user.uid} />}
          {(node.type === 'start' || node.type === 'end') && <p className="wk-muted">{node.type === 'start' ? 'Beginn der Reise: mit der ersten Insel verbinden.' : 'Krönung: letzte Insel und optional die Entscheidungsprüfung hierher verbinden.'}</p>}
          <Button danger variant="ghost" icon="trash" onClick={removeSelection}>Knoten löschen</Button>
        </Panel>}
        <Panel variant="header" title={compiled.issues.length ? `Prüfung: ${compiled.issues.length} Fehler` : 'Prüfung: spielbar'} icon={compiled.issues.length ? 'info' : 'check'} className="creator__issues">
          {route && <ol className="flow__summary">{route.islands.map(island => <li key={island.id}><b>{island.name}</b> ({island.points} P): {island.trials.map(trial => trial.title).join(' → ')}</li>)}
            {route.decider && <li>Bei Gleichstand: {route.decider.title}</li>}</ol>}
          <ul>{compiled.issues.slice(0, 25).map((issue, index) => <li key={index} className="is-error">
            <button type="button" onClick={() => { if (issue.node) { setSelected(issue.node); setEdge(null); const target = byId.get(issue.node); const box = canvas.current?.parentElement; if (target && box) box.scrollTo({ left: target.x - 120, top: target.y - 80, behavior: 'smooth' }); } }}>{issue.message}</button>
          </li>)}</ul>
          {route && placeholderCount(route) > 0 && <p className="desk-warn"><Icon name="info" size={16} /> {placeholderCount(route)} Platzhalterfragen – im Insel-Studio aus der Datenbank ziehen.</p>}
        </Panel>
      </aside>
    </div>
  </div>;
}

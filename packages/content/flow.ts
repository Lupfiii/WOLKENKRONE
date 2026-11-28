// Creator Engine: deklaratives, knotenbasiertes Showformat („wolkenkrone-flow“, Version 1).
// Ein Graph aus Knoten (Start, Insel, Prüfung, Entscheidung, Ziel) und Kanten beschreibt den Ablauf einer Show.
// compileFlow() übersetzt ihn in ein Projekt (Schema 2) für die bestehende Engine; projectToFlow() ist die Umkehrung.
// Garantie (Unit-Test): compileFlow(projectToFlow(p)) ergibt wieder p. Importierte Graphen sind reine Daten –
// Texte werden nie als HTML/JS ausgeführt; alles läuft durch Zod-Schemas.
import { z } from 'zod';
import { islandSchema, projectSchema, trialSchema, type Island, type Project, type Trial } from '../contracts/index.js';

export const FLOW_FORMAT = 'wolkenkrone-flow';
export const FLOW_VERSION = 1;

const nodeId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const point = { x: z.number().finite().min(-5000).max(20000), y: z.number().finite().min(-5000).max(20000) };

export const flowNodeSchema = z.discriminatedUnion('type', [
  z.object({ id: nodeId, type: z.literal('start'), ...point }),
  z.object({ id: nodeId, type: z.literal('end'), ...point }),
  z.object({ id: nodeId, type: z.literal('island'), ...point, data: islandSchema.omit({ trials: true }) }),
  z.object({ id: nodeId, type: z.literal('trial'), ...point, data: trialSchema }),
  z.object({ id: nodeId, type: z.literal('decider'), ...point, data: trialSchema }),
]);
export type FlowNode = z.infer<typeof flowNodeSchema>;
export type FlowNodeType = FlowNode['type'];
export const flowEdgeSchema = z.object({ from: nodeId, to: nodeId });
export type FlowEdge = z.infer<typeof flowEdgeSchema>;

/** Einstellungen außerhalb des Ablaufs (Teams, Regeln, Joker, Bühne) – werden unverändert übernommen. */
const settingsSchema = z.object({
  id: z.string(), name: z.string(), tagline: z.string().optional(),
  teams: z.array(z.unknown()), jokers: z.array(z.unknown()).optional(), rules: z.unknown(), scenery: z.unknown(),
});
export const flowSchema = z.object({
  format: z.literal(FLOW_FORMAT), version: z.literal(FLOW_VERSION),
  settings: settingsSchema,
  nodes: z.array(flowNodeSchema).max(200),
  edges: z.array(flowEdgeSchema).max(400),
});
export type Flow = z.infer<typeof flowSchema>;

export interface FlowIssue { node?: string; message: string }
export interface CompileResult { project?: Project; issues: FlowIssue[] }

/** Erlaubte Verbindungen: Start→Insel, Insel→Insel|Ziel, Insel→Prüfung (erste), Prüfung→Prüfung, Entscheidung→Ziel. */
export function canConnect(from: FlowNode | undefined, to: FlowNode | undefined): boolean {
  if (!from || !to || from.id === to.id) return false;
  switch (from.type) {
    case 'start': return to.type === 'island';
    case 'island': return to.type === 'island' || to.type === 'end' || to.type === 'trial';
    case 'trial': return to.type === 'trial';
    case 'decider': return to.type === 'end';
    case 'end': return false;
  }
}

/** Verbindung hinzufügen; ersetzt bestehende Ausgänge gleicher Rolle (ein Nachfolger je Rolle) und Eingänge des Ziels. */
export function connect(flow: Flow, from: string, to: string): Flow {
  const byId = new Map(flow.nodes.map(node => [node.id, node]));
  const source = byId.get(from), target = byId.get(to);
  if (!canConnect(source, target)) return flow;
  const role = (node: FlowNode | undefined) => node?.type === 'trial' ? 'trial' : node?.type === 'decider' ? 'decider' : 'route';
  const edges = flow.edges.filter(edge => {
    if (edge.from === from && role(byId.get(edge.to)) === role(target)) return false; // alter Nachfolger gleicher Rolle
    if (edge.to === to && target!.type !== 'end') return false; // Ziel hat nur einen Vorgänger
    if (edge.to === to && target!.type === 'end' && role(byId.get(edge.from)) === role(source)) return false;
    return true;
  });
  // Kreise verhindern: Ist from von to aus erreichbar, wird nicht verbunden.
  const next = new Map<string, string[]>();
  for (const edge of edges) next.set(edge.from, [...(next.get(edge.from) ?? []), edge.to]);
  const stack = [to], seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === from) return flow;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(next.get(id) ?? []));
  }
  return { ...flow, edges: [...edges, { from, to }] };
}

export function compileFlow(flow: Flow): CompileResult {
  const issues: FlowIssue[] = [];
  const byId = new Map<string, FlowNode>();
  for (const node of flow.nodes) {
    if (byId.has(node.id)) issues.push({ node: node.id, message: `Knoten-ID „${node.id}“ ist doppelt.` });
    byId.set(node.id, node);
  }
  const out = (id: string, type?: FlowNodeType) => flow.edges.filter(edge => edge.from === id && byId.has(edge.to) && (!type || byId.get(edge.to)!.type === type)).map(edge => byId.get(edge.to)!);
  const into = (id: string) => flow.edges.filter(edge => edge.to === id && byId.has(edge.from)).map(edge => byId.get(edge.from)!);
  for (const edge of flow.edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) issues.push({ message: `Verbindung ${edge.from} → ${edge.to} zeigt ins Leere.` });
    else if (!canConnect(byId.get(edge.from), byId.get(edge.to))) issues.push({ node: edge.from, message: `Verbindung ${edge.from} → ${edge.to} ist nicht erlaubt.` });
  }
  const starts = flow.nodes.filter(node => node.type === 'start');
  const ends = flow.nodes.filter(node => node.type === 'end');
  if (starts.length !== 1) issues.push({ message: starts.length ? 'Nur ein Startknoten erlaubt.' : 'Startknoten fehlt.' });
  if (ends.length !== 1) issues.push({ message: ends.length ? 'Nur ein Zielknoten erlaubt.' : 'Zielknoten (Krönung) fehlt.' });
  if (issues.length) return { issues };

  // Reiseroute: Start → Insel → … → Ziel
  const route: Extract<FlowNode, { type: 'island' }>[] = [];
  const visited = new Set<string>();
  let current: FlowNode | undefined = out(starts[0].id, 'island')[0];
  if (!current) issues.push({ node: starts[0].id, message: 'Start ist mit keiner Insel verbunden.' });
  while (current && current.type === 'island') {
    if (visited.has(current.id)) { issues.push({ node: current.id, message: 'Die Route enthält einen Kreis.' }); break; }
    visited.add(current.id);
    route.push(current);
    const nextIsland = out(current.id, 'island');
    const toEnd = out(current.id, 'end');
    if (nextIsland.length + toEnd.length > 1) issues.push({ node: current.id, message: `„${current.data.name}“ hat mehrere Nachfolger – die Route muss eindeutig sein.` });
    if (into(current.id).filter(node => node.type === 'island' || node.type === 'start').length > 1) issues.push({ node: current.id, message: `„${current.data.name}“ hat mehrere Vorgänger.` });
    if (toEnd.length) break;
    current = nextIsland[0];
    if (!current) issues.push({ node: route[route.length - 1].id, message: `Route endet bei „${route[route.length - 1].data.name}“ ohne Verbindung zum Ziel.` });
  }
  const islands: Island[] = route.map(node => {
    const trials: Trial[] = [];
    const seen = new Set<string>();
    let trial: FlowNode | undefined = out(node.id, 'trial')[0];
    if (out(node.id, 'trial').length > 1) issues.push({ node: node.id, message: `„${node.data.name}“: nur eine erste Prüfung verbinden, weitere hintereinander.` });
    while (trial && trial.type === 'trial') {
      if (seen.has(trial.id)) { issues.push({ node: trial.id, message: 'Prüfungskette enthält einen Kreis.' }); break; }
      seen.add(trial.id); visited.add(trial.id);
      trials.push(trial.data);
      const following = out(trial.id, 'trial');
      if (following.length > 1) issues.push({ node: trial.id, message: `„${trial.data.title}“ hat mehrere Nachfolger.` });
      trial = following[0];
    }
    if (!trials.length) issues.push({ node: node.id, message: `„${node.data.name}“ hat keine Prüfung.` });
    return { ...node.data, trials };
  });
  const deciders = flow.nodes.filter(node => node.type === 'decider');
  if (deciders.length > 1) issues.push({ node: deciders[1].id, message: 'Nur eine Entscheidungsprüfung erlaubt.' });
  const decider = deciders.find(node => out(node.id, 'end').length);
  for (const node of deciders) if (node !== decider) issues.push({ node: node.id, message: 'Entscheidungsprüfung ist nicht mit dem Ziel verbunden.' });
  if (decider) visited.add(decider.id);
  for (const node of flow.nodes) {
    if ((node.type === 'island' || node.type === 'trial') && !visited.has(node.id)) {
      issues.push({ node: node.id, message: `„${node.type === 'island' ? node.data.name : node.data.title}“ ist nicht in den Ablauf eingebunden.` });
    }
  }
  const s = flow.settings;
  const candidate = {
    schemaVersion: 2, id: s.id, name: s.name, ...(s.tagline ? { tagline: s.tagline } : {}), teams: s.teams, islands,
    ...(decider && decider.type === 'decider' ? { decider: decider.data } : {}), jokers: s.jokers ?? [], rules: s.rules, scenery: s.scenery,
  };
  const parsed = projectSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [key, index, , trialIndex] = issue.path;
      const node = key === 'islands' && typeof index === 'number'
        ? (issue.path[2] === 'trials' && typeof trialIndex === 'number' ? findTrialNode(flow, route[index], trialIndex, out) : route[index]?.id)
        : key === 'decider' ? decider?.id : undefined;
      issues.push({ node, message: `${issue.path.join('.')}: ${issue.message}` });
    }
  }
  if (issues.length) return { issues };
  return { project: parsed.success ? parsed.data : undefined, issues };
}

function findTrialNode(flow: Flow, island: FlowNode | undefined, index: number, out: (id: string, type?: FlowNodeType) => FlowNode[]): string | undefined {
  if (!island) return undefined;
  let node = out(island.id, 'trial')[0];
  for (let i = 0; node && i < index; i++) node = out(node.id, 'trial')[0];
  return node?.id;
}

/** Projekt → Graph mit automatischer Anordnung (Inseln in einer Reihe, Prüfungen darunter). */
export const GRID = { x: 260, y: 150, top: 40, left: 40 };
export function projectToFlow(project: Project): Flow {
  const nodes: FlowNode[] = [{ id: 'start', type: 'start', x: GRID.left, y: GRID.top }];
  const edges: FlowEdge[] = [];
  let previous = 'start';
  project.islands.forEach((island, index) => {
    const id = `insel-${index + 1}`;
    const { trials, ...data } = island;
    nodes.push({ id, type: 'island', x: GRID.left + (index + 1) * GRID.x, y: GRID.top, data });
    edges.push({ from: previous, to: id });
    let before = id;
    trials.forEach((trial, t) => {
      const trialNode = `${id}-p${t + 1}`;
      nodes.push({ id: trialNode, type: 'trial', x: GRID.left + (index + 1) * GRID.x, y: GRID.top + (t + 1) * GRID.y, data: trial });
      edges.push({ from: before, to: trialNode });
      before = trialNode;
    });
    previous = id;
  });
  const endX = GRID.left + (project.islands.length + 1) * GRID.x;
  nodes.push({ id: 'ziel', type: 'end', x: endX, y: GRID.top });
  edges.push({ from: previous, to: 'ziel' });
  if (project.decider) {
    nodes.push({ id: 'entscheidung', type: 'decider', x: endX, y: GRID.top + GRID.y, data: project.decider });
    edges.push({ from: 'entscheidung', to: 'ziel' });
  }
  const { id, name, tagline, teams, jokers, rules, scenery } = project;
  return { format: FLOW_FORMAT, version: FLOW_VERSION, settings: { id, name, ...(tagline ? { tagline } : {}), teams, jokers, rules, scenery }, nodes, edges };
}

/** Graph-Datei (JSON-Text) einlesen; Fehler als lesbare Meldung. */
export function parseFlow(text: string): { flow?: Flow; error?: string } {
  try {
    const parsed = flowSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return { error: `${parsed.error.issues[0]?.path.join('.')} – ${parsed.error.issues[0]?.message}` };
    return { flow: parsed.data };
  } catch { return { error: 'Kein gültiges JSON.' }; }
}

/** Neue, eindeutige Knoten-ID. */
export function freshNodeId(flow: Flow, base: string): string {
  const taken = new Set(flow.nodes.map(node => node.id));
  let n = 1;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { templates, sternenfahrt, defaultJokers } from '../../packages/content/wolkenkrone.js';
import { bank, verification } from '../../packages/content/bank/index.js';
import { generateWorld } from '../../packages/content/generator.js';
import { canConnect, compileFlow, connect, parseFlow, projectToFlow, type Flow } from '../../packages/content/flow.js';
import { sternenfahrtFlow } from '../../packages/content/shows/sternenfahrt.js';
import { projectSchema } from '../../packages/contracts/index.js';

test('Knotenformat: Export → Reimport ergibt dasselbe Projekt (alle Vorlagen und generierte Welten)', () => {
  const projects = [...templates, ...[3, 8, 21].map(seed => generateWorld(templates[0], { seed, islands: 4 + seed % 8 }, bank, verification).project)];
  for (const project of projects) {
    const flow = projectToFlow(project);
    const text = JSON.stringify(flow);
    const { flow: reread, error } = parseFlow(text);
    assert.ok(reread, error);
    const { project: back, issues } = compileFlow(reread!);
    assert.deepEqual(issues, [], project.id);
    assert.deepEqual(back, projectSchema.parse(project), project.id);
  }
});

test('Beispielshow Sternenfahrt: gültig, 4 Inseln, Entscheidung, nur Datenbankfragen', () => {
  assert.equal(sternenfahrt.islands.length, 4);
  assert.ok(sternenfahrt.decider);
  assert.equal(sternenfahrt.teams.length, 3);
  const flow = sternenfahrtFlow(defaultJokers);
  assert.deepEqual(compileFlow(flow).project, sternenfahrt);
});

test('Knotenformat: Fehler werden mit Knoten gemeldet', () => {
  const flow = projectToFlow(templates[1]);
  // Insel 2 abtrennen → Route endet bei Insel 1, Insel 2/3 hängen lose.
  const cut: Flow = { ...flow, edges: flow.edges.filter(edge => !(edge.from === 'insel-1' && edge.to === 'insel-2')) };
  const result = compileFlow(cut);
  assert.equal(result.project, undefined);
  assert.ok(result.issues.some(issue => issue.node === 'insel-1' && /ohne Verbindung zum Ziel/.test(issue.message)));
  assert.ok(result.issues.some(issue => issue.node === 'insel-2' && /nicht in den Ablauf eingebunden/.test(issue.message)));
  // Insel ohne Prüfung
  const empty: Flow = { ...flow, edges: flow.edges.filter(edge => edge.from !== 'insel-2' || edge.to !== 'insel-2-p1') };
  assert.ok(compileFlow(empty).issues.some(issue => issue.node === 'insel-2' && /keine Prüfung/.test(issue.message)));
  // Schemafehler auf Prüfungsknoten zurückgeführt
  const badTitle: Flow = { ...flow, nodes: flow.nodes.map(node => node.id === 'insel-1-p2' && node.type === 'trial' ? { ...node, data: { ...node.data, title: '' } } : node) };
  assert.ok(compileFlow(badTitle).issues.some(issue => issue.node === 'insel-1-p2'));
  // Fehlender Start
  assert.ok(compileFlow({ ...flow, nodes: flow.nodes.filter(node => node.type !== 'start') }).issues.some(issue => /Startknoten fehlt/.test(issue.message)));
});

test('Knotenformat: Verbindungsregeln, Ersetzen und Kreisschutz', () => {
  const flow = projectToFlow(templates[1]);
  const node = (id: string) => flow.nodes.find(item => item.id === id);
  assert.ok(canConnect(node('start'), node('insel-2')));
  assert.ok(!canConnect(node('insel-1-p1'), node('insel-2')), 'Prüfung → Insel verboten');
  assert.ok(!canConnect(node('ziel'), node('insel-1')));
  // Start auf Insel 2 umhängen ersetzt die alte Kante (ein Nachfolger).
  const moved = connect(flow, 'start', 'insel-2');
  assert.equal(moved.edges.filter(edge => edge.from === 'start').length, 1);
  // Kreis: Insel 3 → Insel 1 würde einen Kreis schließen → abgelehnt.
  assert.equal(connect(flow, 'insel-3', 'insel-1'), flow);
  // Reihenfolge tauschen: Start → 2 → 1 → 3
  let swapped = connect(flow, 'start', 'insel-2');
  swapped = connect(swapped, 'insel-2', 'insel-1');
  swapped = connect(swapped, 'insel-1', 'insel-3');
  // Neue Reihenfolge wird übernommen; Punkte (1 nach 2) verletzen dann die Steigerungsregel → Fehler an Insel 1.
  const compiled = compileFlow(swapped);
  assert.ok(compiled.issues.some(issue => issue.node === 'insel-1' && /points/.test(issue.message)), JSON.stringify(compiled.issues));
  const restaged: Flow = { ...swapped, nodes: swapped.nodes.map(item => item.type === 'island' ? { ...item, data: { ...item.data, points: ({ 'insel-2': 1, 'insel-1': 2, 'insel-3': 3 } as Record<string, number>)[item.id] } } : item) };
  assert.deepEqual(compileFlow(restaged).project?.islands.map(island => island.id), ['asgard', 'avalon', 'himmelszitadelle']);
});

test('Knotenformat: unsichere oder fremde Daten werden abgelehnt', () => {
  assert.ok(parseFlow('{"format":"anders","version":1}').error);
  assert.ok(parseFlow('kein json').error);
  const flow = projectToFlow(templates[1]);
  const evil = JSON.stringify({ ...flow, nodes: [...flow.nodes, { id: 'x', type: 'script', x: 0, y: 0, code: 'alert(1)' }] });
  assert.ok(parseFlow(evil).error);
});

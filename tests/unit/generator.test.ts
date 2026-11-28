import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectSchema } from '../../packages/contracts/index.js';
import { templates } from '../../packages/content/wolkenkrone.js';
import { bank, verification } from '../../packages/content/bank/index.js';
import { generateIslands, generateWorld, layoutFor, placeholderCount, pointsFor, restagePoints } from '../../packages/content/generator.js';
import { projectIssues, where } from '../../packages/content/issues.js';
import { commit, createHistory, redo, undo } from '../../apps/admin/history.js';
import { random } from '../../packages/content/bank/index.js';

const base = templates[0];

test('Generator: gleicher Seed → gleiche Welt, anderer Seed → andere Welt', () => {
  const a = generateIslands({ seed: 42, islands: 7 });
  assert.deepEqual(a, generateIslands({ seed: 42, islands: 7 }));
  assert.notDeepEqual(a.map(island => island.name), generateIslands({ seed: 43, islands: 7 }).map(island => island.name));
});

test('Generator: jede Kombination ergibt ein gültiges Projekt', () => {
  for (const islands of [2, 3, 6, 9, 12]) for (const layout of ['wave', 'arc', 'scatter'] as const) for (const points of ['linear', 'tens', 'steep'] as const) {
    for (const seed of [1, 7, 99, 123456]) {
      const generated = generateIslands({ seed, islands, layout, points, trials: [1, 4], timeScale: seed % 2 ? 0.5 : 2 });
      const parsed = projectSchema.safeParse({ ...base, islands: generated });
      assert.ok(parsed.success, `${islands}/${layout}/${points}/${seed}: ${parsed.success ? '' : JSON.stringify(parsed.error.issues[0])}`);
      assert.equal(generated.length, islands);
      assert.equal(new Set(generated.map(island => island.name)).size, islands, 'Namen eindeutig');
      for (const island of generated) {
        assert.ok(island.position!.x >= 8 && island.position!.x <= 92 && island.position!.y >= 18 && island.position!.y <= 75);
      }
      assert.equal(generated[islands - 1].realm, 'citadel');
    }
  }
});

test('Generator: nur gewählte Prüfungsarten, Finale mit Zusatzprüfung', () => {
  const generated = generateIslands({ seed: 5, islands: 5, kinds: ['quiz', 'vote'], trials: [2, 2] });
  assert.ok(generated.every(island => island.trials.every(trial => trial.kind === 'quiz' || trial.kind === 'vote')));
  assert.equal(generated[4].trials.length, 3);
  assert.ok(generated.slice(0, 4).every(island => island.trials.length === 2));
});

test('Generator: Befüllung aus der Datenbank ersetzt alle Platzhalter (bei genug Fragen)', () => {
  const raw = generateIslands({ seed: 11, islands: 6 });
  assert.ok(placeholderCount({ islands: raw }) > 0);
  const result = generateWorld(base, { seed: 11, islands: 6 }, bank, verification);
  assert.equal(result.placeholders, 0, result.shortages.join('; '));
  assert.equal(result.used.length, new Set(result.used).size, 'keine Frage doppelt');
  assert.deepEqual(result.project.teams, base.teams);
  assert.deepEqual(result.project.rules, base.rules);
});

test('Punktekurven steigen streng, Layouts halten Abstand', () => {
  for (const curve of ['linear', 'tens', 'steep'] as const) {
    const values = pointsFor(curve, 12);
    assert.ok(values.every((value, index) => index === 0 || value > values[index - 1]), curve);
    assert.ok(values.every(value => value >= 1 && value <= 1000));
  }
  const scattered = layoutFor('scatter', 8, random(3));
  for (let i = 0; i < scattered.length; i++) for (let j = i + 1; j < scattered.length; j++) {
    assert.ok(Math.hypot(scattered[i].x - scattered[j].x, scattered[i].y - scattered[j].y) > 4, 'Inseln überlappen nicht');
  }
  const restaged = restagePoints([...base.islands].reverse());
  assert.deepEqual(restaged.map(island => island.points), [1, 2, 3, 4, 5, 6, 7]);
});

test('Validierung: deutsche Ortsangaben und Warnungen', () => {
  const broken = structuredClone(base);
  broken.islands[1].points = 1;
  broken.islands[2].name = '';
  const issues = projectIssues(broken);
  assert.ok(issues.some(issue => issue.level === 'error' && issue.where.startsWith('Insel 2') && issue.where.includes('Punkte')));
  assert.ok(issues.some(issue => issue.level === 'error' && issue.where.startsWith('Insel 3') && issue.message === 'darf nicht leer sein'));
  assert.equal(where(base, ['islands', 0, 'trials', 1, 'questions', 2, 'prompt']), 'Insel 1 „Avalon“ › Prüfung 2 › Frage 3 › Frage');
  const placeholder = projectIssues({ ...base, islands: generateIslands({ seed: 2, islands: 3 }) });
  assert.ok(placeholder.some(issue => issue.level === 'warning' && /Platzhalter/.test(issue.message)));
  assert.ok(!placeholder.some(issue => issue.level === 'error'));
});

test('Verlauf: Rückgängig/Wiederholen, gleiche Zustände nicht gestapelt, Grenze', () => {
  let history = createHistory(1);
  history = commit(history, 2); history = commit(history, 2); history = commit(history, 3);
  assert.deepEqual(history.past, [1, 2]);
  history = undo(history); assert.equal(history.present, 2);
  history = undo(undo(history)); assert.equal(history.present, 1);
  history = redo(history); assert.equal(history.present, 2);
  history = commit(history, 9); assert.deepEqual(history.future, []);
  let long = createHistory(0);
  for (let i = 1; i <= 100; i++) long = commit(long, i, 10);
  assert.equal(long.past.length, 10);
});

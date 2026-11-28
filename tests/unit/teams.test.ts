import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRESTS, projectSchema } from '../../packages/contracts/index.js';
import { iconNames } from '../../packages/ui/sprites/sprites.js';
import { kurzshow } from '../../packages/content/wolkenkrone.js';
import { toPublic, createGame } from '../../packages/core/index.js';
import { colorIssues, contrast, distance } from '../../apps/shared/colors.js';

test('Wappensymbole sind lizenzierte Atlas-Icons; alte Shows bleiben gültig', () => {
  for (const crest of CRESTS) assert((iconNames as readonly string[]).includes(crest), `${crest} fehlt im Icon-Atlas`);
  assert.equal(new Set(CRESTS).size, CRESTS.length);
  assert(CRESTS.length >= 40);
  // Schema 2 ohne neue Felder (Bestandsvorlage) und mit neuen Feldern.
  assert(projectSchema.safeParse(kurzshow).success);
  const styled = { ...kurzshow, teams: kurzshow.teams.map((team, index) => ({ ...team, crest: index ? 'skull' : 'gem', shape: index ? 'hex' : 'shield', secondary: '#203040', motto: 'Für die Krone!' })) };
  assert(projectSchema.safeParse(styled).success);
  assert(!projectSchema.safeParse({ ...kurzshow, teams: kurzshow.teams.map(team => ({ ...team, shape: 'stern' })) }).success, 'Unbekannte Schildform abgewiesen');
  const view = toPublic(createGame(projectSchema.parse(styled), 'WKRZNE', 1));
  assert.equal(view.teams.a!.shape, 'shield');
  assert.equal(view.teams.b!.motto, 'Für die Krone!');
});

test('Farbprüfung: zu dunkel und zu ähnlich werden gemeldet, gute Paare nicht', () => {
  assert(contrast('#ffffff') > 15);
  assert(contrast('#1a1a1a') < 1.5);
  assert(distance('#71c5df', '#e8a66a') > 40);
  assert.deepEqual(colorIssues([{ name: 'Morgenwacht', color: '#71c5df' }, { name: 'Sonnenbund', color: '#e8a66a' }]), []);
  const issues = colorIssues([{ name: 'A', color: '#202020' }, { name: 'B', color: '#71c5df' }, { name: 'C', color: '#74c2dc' }]);
  assert.equal(issues.length, 2);
  assert.match(issues[0].message, /kaum sichtbar/);
  assert.match(issues[1].message, /schwer zu unterscheiden/);
});

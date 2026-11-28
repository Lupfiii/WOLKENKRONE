// Szenengalerie: erzeugt mit der echten Engine jeden Show-Zustand der 7-Reiche-Vorlage, schreibt ihn in den
// Datenbank-Emulator und fotografiert das TV. Für visuelle Abnahme und Design-Iteration ohne Durchspielen.
// Voraussetzung: laufende Emulatoren (npm run emulators) und Vorschau des Builds (npx vite preview --port 4173).
// Aufruf: node --import tsx tools/dev/scene-gallery.ts [--quality cinema|low] [--width 1920] [--teams 2|3|4] [--only name,name]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import type { Command, GameState, Project, Team } from '../../packages/contracts/index.js';
import { apply, createGame, currentTrial, toPublic } from '../../packages/core/index.js';
import { wolkenkrone } from '../../packages/content/wolkenkrone.js';

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : fallback; };
const quality = option('quality', 'cinema');
const width = Number(option('width', '1920'));
const base = option('base', 'http://127.0.0.1:4173');
const db = option('db', '127.0.0.1:9000');
const CODE = 'GALERY'.replace('O', 'Q');
// Zusätzliche Beispielteams für die Prüfung der Inszenierung mit 3–4 Teams (nur Galerie, nicht Teil der Vorlagen).
const extraTeams: Team[] = [{ id: 'c', name: 'Sternenkreis', color: '#b892f2', crest: 'gi-dragon-head', shape: 'shield' }, { id: 'd', name: 'Flammenorden', color: '#e5705a', crest: 'gi-wolf-howl', shape: 'hex', motto: 'Wir heulen mit den Sternen' }];
const teamCount = Math.min(4, Math.max(2, Number(option('teams', '2'))));
const project: Project = { ...wolkenkrone, teams: [...wolkenkrone.teams, ...extraTeams].slice(0, teamCount) };
const teamIdsUsed = project.teams.map(team => team.id);
const ns = 'demo-wolkenkrone-default-rtdb';
const out = resolve('.nexus-test-visual/gallery');
mkdirSync(out, { recursive: true });

let seq = 0;
const run = (state: GameState, ...commands: Command[]) => {
  for (const command of commands) { state = apply(state, command, { now: Date.now(), id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}` }); state.rev++; }
  return state;
};
const put = async (path: string, value: unknown) => {
  const response = await fetch(`http://${db}/${path}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(value) });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
};
const publish = (state: GameState) => put(`rooms/${CODE}/public`, JSON.parse(JSON.stringify(toPublic(state))));

const players = Object.fromEntries(['Ada', 'Cleo', 'Emil', 'Frida', 'Ben', 'Dario', 'Greta', 'Hugo'].map((name, index) => [`p${index}`, { name, teamId: teamIdsUsed[Math.floor(index / (8 / teamIdsUsed.length)) % teamIdsUsed.length], ready: index !== 3, joinedAt: Date.now() }]));
await put(`rooms/${CODE}`, null);
await put(`rooms/${CODE}/meta`, { hostUid: 'gallery', createdAt: Date.now(), schemaVersion: 2, title: wolkenkrone.name });
await put(`rooms/${CODE}/players`, players);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height: Math.round(width * 9 / 16) }, deviceScaleFactor: 1 });
await context.addInitScript(([value]) => { localStorage.setItem('wk-tv-quality', value); sessionStorage.setItem('wk-tv-armed', '1'); }, [quality]);
const page = await context.newPage();
page.on('pageerror', error => console.error('Seitenfehler:', error.message));

let state = createGame(project, CODE, Date.now());
state.rev = 1;
await publish(state);
await page.goto(`${base}/tv/?room=${CODE}&emulator=${db.split(':')[0]}`);
await page.locator('.tv-stage').waitFor();

let shot = 0;
const only = option('only', '');
async function scene(name: string, next: GameState, wait = 3500) {
  state = next;
  shot++;
  if (only && !only.split(',').some(part => name.includes(part))) return;
  await publish(state);
  await page.waitForTimeout(wait);
  const file = resolve(out, `${String(shot).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('📸', file);
}
const advance: Command = { type: 'advance' };
await scene('lobby', state, 2500);
await scene('intro', run(state, advance), 8500);
await scene('teams', run(state, advance), 3000 + (teamCount - 2) * 1000);
await scene('weltkarte', run(state, advance), 2500);
// Zwei Inseln erobern, dann die dritte ansteuern
for (const winner of ['a', 'b'] as const) {
  state = run(state, advance, advance);
  while (state.phase !== 'TERRITORY_CAPTURE') {
    state = run(state, advance);
    state = run(state, { type: 'trial.decide', winner });
    state = run(state, advance);
  }
  state = run(state, advance, advance);
}
await scene('weltkarte-erobert', state, 3000);
for (const overlay of ['standings', 'map', 'logo'] as const) await scene(`einblendung-${overlay}`, run(state, { type: 'scene.overlay', overlay }), 2500);
state = run(state, { type: 'scene.overlay', overlay: 'none' });
await scene('inselintro', run(state, advance, { type: 'joker.use', teamId: 'b', jokerId: 'double' }), 1700);
await scene('pruefung-intro', run(state, advance), 4000);
state = run(state, advance);
await scene('quiz-countdown', state, 600);
await scene('quiz-offen', state, 3000);
await scene('joker-zeit', run(state, { type: 'joker.use', teamId: 'a', jokerId: 'time' }), 1700);
await scene('joker-orakel', run(state, { type: 'joker.use', teamId: 'b', jokerId: 'oracle' }), 1700);
const correct = (currentTrial(state) as { questions: { correct: number }[] }).questions[0].correct;
const sizes = Object.fromEntries(teamIdsUsed.map(id => [id, Object.values(players).filter(player => player.teamId === id).length]));
await scene('quiz-aufloesung', run(state, { type: 'question.close' }, { type: 'question.reveal', teamSizes: sizes,
  answers: Object.entries(players).map(([uid, player], index) => ({ uid, teamId: player.teamId, value: index % 3 === 0 ? correct : (correct + 1) % 4, at: Date.now() })) }), 2500);
while (state.phase === 'CHALLENGE_ACTIVE') state = run(state, state.challenge?.stage === 'revealed' && currentTrial(state).kind !== 'challenge' && state.challenge.qIndex < (currentTrial(state) as { questions: unknown[] }).questions.length - 1 ? { type: 'question.next' } : { type: 'trial.decide', winner: 'b' });
await scene('pruefung-ergebnis', state, 4000);
state = run(state, advance, advance);
const buzzer = currentTrial(state).kind === 'buzzer';
await scene(buzzer ? 'buzzer-offen' : 'pruefung-2', state, 3000);
if (buzzer) await scene('buzzer-gedrueckt', run(state, { type: 'buzzer.claim', claim: { uid: 'p5', teamId: 'b', name: 'Dario', at: Date.now() } }), 2500);
while (state.phase !== 'TERRITORY_CAPTURE') {
  if (state.phase === 'CHALLENGE_ACTIVE') state = run(state, { type: 'trial.decide', winner: 'b' });
  else state = run(state, advance);
}
await scene('eroberung', state, 3500);
await scene('belohnung', run(state, advance), 5500);
// Restliche Inseln bis zur Finalfreischaltung
state = run(state, advance);
while (state.phase !== 'FINAL_UNLOCK') {
  if (state.phase === 'CHALLENGE_ACTIVE') state = run(state, { type: 'trial.decide', winner: 'a' });
  else state = run(state, advance);
}
await scene('finale-freigeschaltet', state, 6500);
state = run(state, advance, advance, advance);
await scene('finale-live', state, 3000);
while (state.phase !== 'WINNER_REVEAL' && state.phase !== 'TIEBREAK') {
  if (state.phase === 'CHALLENGE_ACTIVE') state = run(state, { type: 'trial.decide', winner: 'a' });
  else state = run(state, advance);
}
await scene('siegerehrung', state, 12000);
await scene('abspann', run(state, advance), 5000);
await browser.close();

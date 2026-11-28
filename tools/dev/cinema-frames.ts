// Fotografiert eine Kinosequenz (Intro) zu mehreren Zeitpunkten – visuelle Abnahme der Cinematic-Timeline.
// Voraussetzung wie scene-gallery.ts (Emulatoren + vite preview auf 4173). Aufruf: node --import tsx tools/dev/cinema-frames.ts [--phase intro|capture]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import type { Command, GameState } from '../../packages/contracts/index.js';
import { apply, createGame, toPublic } from '../../packages/core/index.js';
import { wolkenkrone } from '../../packages/content/wolkenkrone.js';

const CODE = 'KXNQAB', ns = 'demo-wolkenkrone-default-rtdb', db = '127.0.0.1:9000';
const out = resolve('.nexus-test-visual/cinema');
mkdirSync(out, { recursive: true });
let seq = 0;
const run = (state: GameState, command: Command) => { const next = apply(state, command, { now: Date.now(), id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}` }); next.rev++; return next; };
const put = async (path: string, value: unknown) => { await fetch(`http://${db}/${path}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(value) }); };
await put(`rooms/${CODE}`, null);
await put(`rooms/${CODE}/meta`, { hostUid: 'kino', createdAt: Date.now(), schemaVersion: 2, title: wolkenkrone.name });
let state = createGame(wolkenkrone, CODE, Date.now()); state.rev = 1;
await put(`rooms/${CODE}/public`, JSON.parse(JSON.stringify(toPublic(state))));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await context.addInitScript(() => { localStorage.setItem('wk-tv-quality', 'cinema'); sessionStorage.setItem('wk-tv-armed', '1'); });
const page = await context.newPage();
page.on('pageerror', error => console.error('Seitenfehler:', error.message));
await page.goto(`http://127.0.0.1:4173/tv/?room=${CODE}&emulator=127.0.0.1`);
await page.locator('.tv-stage').waitFor();
state = run(state, { type: 'advance' });
await put(`rooms/${CODE}/public`, JSON.parse(JSON.stringify(toPublic(state))));
const started = Date.now();
for (const at of [500, 2500, 4500, 6600, 8000, 9500, 12000]) {
  await page.waitForTimeout(Math.max(0, at - (Date.now() - started)));
  await page.screenshot({ path: resolve(out, `intro-${String(at).padStart(5, '0')}.png`) });
  if (process.env.PROBE) console.log(at, await page.evaluate(() => { const el = document.querySelector('.tv-intro__logo'); const cs = el && getComputedStyle(el); const host = document.querySelector('.tv-intro'); return [host?.className, cs?.opacity, cs?.animationName, cs?.transform, cs?.filter, document.querySelector('.tv-camera')?.getAttribute('data-camera')].join(' | '); }));
}
console.log('Bilder in', out);
await browser.close();

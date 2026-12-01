// PHOTONE E2E-Suite (Playwright/Chromium, iPhone-13-Emulation) gegen den Produktionsbuild.
//   npm run build && npm run e2e            (Screenshots: .e2e/)
//   E2E_QUICK=1 npm run e2e                 (ohne Langzeittest)
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(root, '.e2e');
mkdirSync(outDir, { recursive: true });
const PORT = 4187;
const BASE = `http://localhost:${PORT}/`;
const QUICK = !!process.env.E2E_QUICK;
const botSrc = readFileSync(join(root, 'tools/e2e/bot.js'), 'utf8');

const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
server.stderr.on('data', d => process.stderr.write(d));
process.on('exit', () => server.kill('SIGTERM'));
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('Preview-Server startet nicht')), 20000);
  server.stdout.on('data', d => {
    if (String(d).includes(String(PORT))) {
      clearTimeout(t);
      res();
    }
  });
});

const results = [];
let failed = 0;
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const info = await fn();
    results.push({ name, ok: true, ms: Date.now() - t0, info });
    console.log(`✔ ${name}${info ? ` – ${info}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    failed++;
    results.push({ name, ok: false, ms: Date.now() - t0, error: String(e?.message ?? e) });
    console.log(`✖ ${name}: ${e?.message ?? e}`);
  }
}
const assert = (c, msg) => {
  if (!c) throw new Error(msg);
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const context = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, serviceWorkers: 'allow' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => {
  if (m.type() === 'error' && !/favicon|GL Driver/.test(m.text())) errors.push(m.text());
});
const shot = name => page.screenshot({ path: join(outDir, `${name}.png`) });
const state = () => page.evaluate(() => {
  const s = window.__photone.store.state;
  return { screen: s.stack[s.stack.length - 1].name, plays: s.save.profile.stats.plays, history: s.save.profile.history.slice(0, 3), songs: s.builtin.length };
});
const phase = () => page.evaluate(() => window.__photoneGame?.currentPhase ?? null);
async function playWithBot(songId, opts) {
  await page.evaluate(([id, o]) => {
    const { store, nav } = window.__photone;
    const entry = store.state.builtin.find(s => s.id === id);
    nav.push('play', { entry, difficulty: o.difficulty ?? 'normal', mode: o.mode ?? 'normal', rate: o.rate, autoplay: o.autoplay, noFail: o.noFail });
  }, [songId, opts]);
  if (!opts.autoplay) await page.evaluate(src => { if (!window.__runBot) (0, eval)(src); }, botSrc);
  const bot = opts.autoplay ? null : page.evaluate(o => window.__runBot(o), { jitterMs: opts.jitterMs ?? 0, missEvery: opts.missEvery ?? 0 });
  return bot;
}
async function waitResults(timeout = 400000) {
  await page.waitForSelector('.result-score', { timeout });
  await page.waitForTimeout(800);
}

await step('Start & Titel', async () => {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.logo');
  await shot('01-title');
  await page.mouse.click(195, 420);
  await page.waitForSelector('.hero');
  await page.waitForTimeout(800);
  await shot('02-home');
  const s = await state();
  assert(s.screen === 'home', `Screen ${s.screen}`);
  assert(s.songs >= 10, `nur ${s.songs} Songs im Katalog`);
  return `${s.songs} Songs`;
});

await step('Navigation aller Bildschirme', async () => {
  const visit = async (name, params, file) => {
    await page.evaluate(([n, p]) => window.__photone.nav.push(n, p), [name, params]);
    await page.waitForTimeout(900);
    await shot(file);
    const s = await state();
    assert(s.screen === name, `erwartet ${name}, ist ${s.screen}`);
    await page.evaluate(() => window.__photone.nav.back());
    await page.waitForTimeout(300);
  };
  await visit('library', undefined, '03-library');
  await visit('song', { id: 'velvet-circuit' }, '04-song');
  await visit('settings', undefined, '05-settings');
  await visit('profile', undefined, '06-profile');
  await visit('achievements', undefined, '07-achievements');
  await visit('training', { id: 'velvet-circuit' }, '08-training');
  await visit('flow', undefined, '09-flow');
  await visit('calibration', undefined, '10-calibration');
  await visit('credits', undefined, '11-credits');
  await visit('tutorial', undefined, '12-tutorial');
  await visit('editor', undefined, '13-editor');
  return '11 Bildschirme';
});

await step('Gameplay mit Touch-Bot (Rainy Window, Normal, Originaltempo)', async () => {
  const before = (await state()).plays;
  const bot = playWithBot('rainy-window', { difficulty: 'normal' });
  await page.waitForTimeout(9000);
  await shot('14-gameplay');
  const b = await bot;
  await waitResults();
  await page.waitForTimeout(2500);
  await shot('15-results');
  const s = await state();
  assert(s.plays === before + 1, 'Spiel wurde nicht gezählt');
  const h = s.history[0];
  assert(!h.failed && h.accuracy > 0.9, `Genauigkeit ${h.accuracy}`);
  await page.evaluate(() => window.__photone.nav.back());
  return `Genauigkeit ${(h.accuracy * 100).toFixed(1)} %, Ø Versatz ${h.meanOffsetMs.toFixed(1)} ms (Bot-Verzug ${b.meanLateMs.toFixed(1)} ms), ${h.stars} Sterne`;
});

await step('Pause, Fortsetzen und iOS-Hintergrund (visibilitychange)', async () => {
  const bot = playWithBot('velvet-circuit', { difficulty: 'easy', mode: 'training', rate: 1.5 });
  await page.waitForTimeout(7000);
  await page.click('.pause-btn');
  await page.waitForTimeout(400);
  assert((await phase()) === 'paused', 'nicht pausiert nach Pause-Knopf');
  await shot('16-pause');
  await page.waitForTimeout(1500);
  await page.getByText('Fortsetzen').click();
  await page.waitForTimeout(500);
  assert((await phase()) === 'countdown', 'kein Countdown');
  await page.waitForTimeout(3000);
  assert((await phase()) === 'playing', 'läuft nach Countdown nicht weiter');
  // App in den Hintergrund (wie Home-Taste/Anruf auf dem iPhone)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  assert((await phase()) === 'paused', 'Hintergrund pausiert nicht');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByText('Fortsetzen').click();
  await page.waitForTimeout(3500);
  assert((await phase()) === 'playing', 'Fortsetzen nach Hintergrund fehlgeschlagen');
  await waitResults();
  await bot;
  const h = (await state()).history[0];
  await page.evaluate(() => window.__photone.nav.back());
  return `beendet, Genauigkeit ${(h.accuracy * 100).toFixed(1)} %`;
});

await step('Scheitern bei 0 Leben', async () => {
  void playWithBot('skyfire', { difficulty: 'normal', missEvery: 1 });
  await waitResults(120000);
  await shot('17-failed');
  const h = (await state()).history[0];
  assert(h.failed, 'Song nicht als gescheitert markiert');
  await page.evaluate(() => window.__photone.nav.back());
  return 'GESCHEITERT erkannt';
});

await step('Persistenz nach Neuladen', async () => {
  const before = await state();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.logo');
  const after = await page.evaluate(() => window.__photone.store.state.save.profile.stats.plays);
  assert(after === before.plays, `plays ${after} != ${before.plays}`);
  await page.mouse.click(195, 420);
  await page.waitForSelector('.hero');
  return `${after} Runden gespeichert`;
});

if (!QUICK) {
  await step('Langzeit: 4 Songs nacheinander (Autoplay, 2× Tempo) + Speicher', async () => {
    const cdp = await context.newCDPSession(page);
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.waitForTimeout(300);
      return page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
    };
    const songs = ['neon-skyline', 'pixel-comet', 'liquid-velocity', 'iron-pulse'];
    const mem = [await heap()];
    for (const id of songs) {
      await playWithBot(id, { difficulty: 'hard', mode: 'training', rate: 2, autoplay: true });
      await waitResults();
      await page.evaluate(() => window.__photone.nav.back());
      await page.waitForTimeout(500);
      mem.push(await heap());
    }
    const mb = mem.map(m => (m / 1048576).toFixed(1));
    const growth = (mem[mem.length - 1] - mem[1]) / 1048576;
    assert(growth < 25, `Heap wächst um ${growth.toFixed(1)} MB`);
    return `JS-Heap nach GC: ${mb.join(' → ')} MB`;
  });
}

await step('„Was ist neu?“ erscheint einmal je Version', async () => {
  await page.evaluate(() => localStorage.removeItem('photone.lastSeenVersion'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.logo');
  await page.mouse.click(195, 420);
  await page.waitForSelector('.wn-panel', { timeout: 8000 });
  await page.waitForTimeout(1400);
  await shot('18-whats-new');
  const text = await page.textContent('.wn-panel');
  const version = JSON.parse(readFileSync(join(root, 'changelog.json'), 'utf8')).versions[0].version;
  assert(text.includes(`v${version}`), 'Versionsnummer fehlt');
  await page.getByText('Schließen').click();
  await page.waitForTimeout(600);
  assert(!(await page.$('.wn-panel')), 'Fenster schließt nicht');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.logo');
  await page.mouse.click(195, 420);
  await page.waitForTimeout(1500);
  assert(!(await page.$('.wn-panel')), 'Fenster erscheint erneut für dieselbe Version');
  await page.evaluate(() => window.__photone.nav.push('updates'));
  await page.waitForTimeout(900);
  await shot('19-update-history');
  return `v${version} angezeigt, danach nicht erneut`;
});

await step('Offline-Start (Service Worker)', async () => {
  const hasSw = await page.evaluate(() =>
    Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise(r => setTimeout(() => r(false), 20000))]),
  );
  assert(hasSw, 'kein Service Worker registriert');
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.logo', { timeout: 15000 });
  await page.mouse.click(195, 420);
  await page.waitForSelector('.hero', { timeout: 15000 });
  const n = (await state()).songs;
  await context.setOffline(false);
  assert(n >= 10, 'Katalog offline nicht verfügbar');
  return `App + Katalog offline geladen (${n} Songs)`;
});

await step('Update wird nicht während eines Songs aktiviert', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.logo');
  await page.mouse.click(195, 420);
  await page.waitForSelector('.hero');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(800);
  if (await page.$('.wn-panel')) await page.getByText('Schließen').click();
  await page.evaluate(() => { window.__e2eMarker = 1; });
  await playWithBot('neon-skyline', { difficulty: 'easy', mode: 'training', autoplay: true });
  await page.waitForTimeout(2000);
  // Neue Version „veröffentlichen“
  const swPath = join(root, 'dist/sw.js');
  const original = readFileSync(swPath, 'utf8');
  appendFileSync(swPath, `\n// e2e-update ${Date.now()}\n`);
  try {
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(6000);
    const during = await page.evaluate(() => ({ marker: window.__e2eMarker === 1, phase: window.__photoneGame?.currentPhase ?? null }));
    assert(during.marker && during.phase, 'Seite wurde während des Songs neu geladen');
    await page.evaluate(() => window.__photone.nav.back());
    await page.waitForFunction(() => window.__e2eMarker === undefined, null, { timeout: 15000 });
  } finally {
    writeFileSync(swPath, original);
  }
  await page.waitForSelector('.logo', { timeout: 10000 });
  return 'neue Version erst nach dem Song aktiviert, Spielstand erhalten';
});

writeFileSync(join(outDir, 'report.json'), JSON.stringify({ results, errors }, null, 1));
if (errors.length) console.log(`Konsolenfehler (${errors.length}):\n  ${[...new Set(errors)].slice(0, 10).join('\n  ')}`);
await browser.close();
server.kill();
console.log(failed ? `\n${failed} Schritt(e) fehlgeschlagen.` : `\nAlle ${results.length} E2E-Schritte bestanden.`);
process.exit(failed ? 1 : 0);

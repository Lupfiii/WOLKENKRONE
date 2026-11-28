// Ende-zu-Ende „Eigenes Spiel“: Spiel im Spiele-Studio erstellen und speichern, im Insel-Studio zwei Inseln zuweisen,
// als Vorlage veröffentlichen, Raum anlegen und vollständig spielen (TV, Regie, 2 Smartphones) – inkl. manuellem Joker,
// externem Bildschirm mit TV-Reload, Regie-Korrektur, Eroberung genau einmal je Insel.
// Start: npm run build && npm run test:e2e
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { preview } from 'vite';

const DB_HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000';
const NS = 'demo-wolkenkrone-default-rtdb';
const EMULATOR = `emulator=${DB_HOST.split(':')[0]}`;
const out = resolve('.nexus-test-visual');
mkdirSync(out, { recursive: true });
const errors: string[] = [];
const started = Date.now();
const log = (message: string) => console.log(`[${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s] ${message}`);
const db = async <T = unknown>(path: string): Promise<T> => (await fetch(`http://${DB_HOST}/${path}.json?ns=${NS}`, { headers: { Authorization: 'Bearer owner' } })).json() as Promise<T>;
async function until<T>(check: () => Promise<T | undefined | null | false> | T | undefined | null | false, label: string, timeout = 15_000): Promise<T> {
  const end = Date.now() + timeout;
  let last: unknown;
  while (Date.now() < end) {
    try { const value = await check(); if (value) return value as T; last = value; } catch (error) { last = error; }
    await new Promise(done => setTimeout(done, 150));
  }
  throw new Error(`Zeitüberschreitung: ${label} (zuletzt: ${String(last)})`);
}

const server = await preview({ configFile: resolve('vite.config.ts'), preview: { host: '127.0.0.1', port: 4181, strictPort: false } });
const base = (server.resolvedUrls?.local[0] ?? 'http://127.0.0.1:4181/').replace(/\/$/, '');
const browser = await chromium.launch(process.env.NEXUS_CHROME ? { executablePath: process.env.NEXUS_CHROME } : {});
const contexts: BrowserContext[] = [];
async function device(name: string, viewport: { width: number; height: number }, mobile = false) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, locale: 'de-DE' });
  contexts.push(context);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error' && !/PERMISSION_DENIED|permission_denied|net::ERR_ABORTED|favicon/i.test(message.text())) errors.push(`${name}: ${message.text()}`); });
  return page;
}
async function confirmDialog(page: Page, name: RegExp | string) {
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor();
  await dialog.getByRole('button', { name }).click();
}

try {
  // ── Regie anmelden ──────────────────────────────────────────────────────
  const admin = await device('Regie', { width: 1440, height: 900 });
  await admin.goto(`${base}/admin/?${EMULATOR}`);
  await admin.getByRole('button', { name: 'Neues Konto anlegen' }).click();
  await admin.getByLabel('E-Mail').fill(`custom-${Date.now()}@example.test`);
  await admin.getByLabel('Passwort').fill('geheim123');
  await admin.getByRole('button', { name: 'Konto anlegen' }).click();
  await admin.getByRole('button', { name: 'Im Emulator freischalten' }).click();

  // ── 1. Spiel erstellen und speichern ───────────────────────────────────
  await admin.getByRole('button', { name: 'Spiele-Studio' }).click();
  await admin.getByTestId('game-new').click();
  await admin.getByTestId('game-name').fill('Becherturm-Duell');
  await admin.locator('.gs__step', { hasText: 'Ablauf' }).click();
  await admin.getByRole('button', { name: 'Best of …' }).click();
  await admin.getByTestId('game-rounds').fill('3');
  await admin.locator('.gs__step', { hasText: 'Wertung' }).click();
  await admin.getByTestId('game-winner-rule').selectOption('mostRounds');
  await admin.locator('.gs__step', { hasText: 'Stechen' }).click();
  await admin.getByRole('combobox', { name: 'Orakel Modus' }).selectOption('manual');
  await admin.locator('.gs__jokers tr', { hasText: 'Orakel' }).getByPlaceholder('Handlungsanweisung für die Regie').fill('Das Team darf einen Becher neu aufstellen.');
  await admin.locator('.gs-preview__ok').waitFor();
  await admin.screenshot({ path: resolve(out, 'custom-01-wizard.png') });
  await admin.getByTestId('game-save').click();
  await admin.locator('.gs__card', { hasText: 'Becherturm-Duell' }).waitFor();
  type Hosts = Record<string, { games?: Record<string, { json: string }> }>;
  const entry = await until(async () => Object.values(await db<Hosts>('hosts') ?? {}).find(host => host.games?.['becherturm-duell'])?.games?.['becherturm-duell'], 'Spiel in Firebase');
  const saved = JSON.parse(entry.json) as { game: { flow: { model: string; rounds: number } } };
  assert.deepEqual([saved.game.flow.model, saved.game.flow.rounds], ['bestOf', 3]);
  // Erneut laden: Seite neu laden, Spiel ist noch in der Bibliothek.
  await admin.reload();
  await admin.getByRole('button', { name: 'Spiele-Studio' }).click();
  await admin.locator('.gs__card', { hasText: 'Becherturm-Duell' }).getByText('Eigenes Spiel').waitFor();
  log('Spiel erstellt, gespeichert und nach Neuladen wieder in der Bibliothek');

  // ── 2. Zwei Inseln zuweisen, veröffentlichen ───────────────────────────
  await admin.getByRole('button', { name: 'Insel-Studio' }).click();
  await admin.getByRole('combobox', { name: 'Vorlage laden' }).selectOption('testshow');
  await confirmDialog(admin, 'Laden');
  for (const island of ['Quizinsel', 'Buzzerinsel']) {
    await admin.locator('.creator__list button', { hasText: island }).click();
    const trial = admin.locator('.creator__trial').first();
    await trial.locator('select').first().selectOption('custom');
    await trial.getByTestId('custom-game-select').selectOption('becherturm-duell');
    await trial.getByText('Becherturm-Duell').first().waitFor();
  }
  await admin.getByRole('textbox', { name: 'Showname' }).fill('Custom-Testshow');
  await admin.locator('.creator__issues').getByText('Prüfung: spielbereit').waitFor();
  await admin.getByTestId('creator-publish').click();
  await confirmDialog(admin, /Veröffentlichen/);
  await admin.getByTestId('creator-state').getByText('Veröffentlicht').waitFor();
  log('Spiel zwei Inseln zugewiesen, Show veröffentlicht');

  // ── 3. Raum, TV, Spieler ───────────────────────────────────────────────
  await admin.getByRole('button', { name: 'Shows & Räume' }).click();
  await admin.locator('.admin-template', { hasText: 'Custom-Testshow' }).getByRole('button', { name: 'Raum anlegen' }).click();
  const code = (await admin.locator('.desk-top .admin-code').textContent({ timeout: 15_000 }))!.trim();
  const rev = async () => (await db<{ rev: number }>(`rooms/${code}/public`)).rev;
  const phase = async () => db<string>(`rooms/${code}/public/phase`);
  const primaryButton = admin.getByTestId('primary-action');
  async function primary(label: RegExp, expectPhase?: string) {
    await until(async () => label.test((await primaryButton.textContent()) ?? '') && await primaryButton.isEnabled(), `Hauptaktion ${label}`);
    const before = await rev();
    await primaryButton.click();
    const dialog = admin.getByRole('alertdialog');
    if (await dialog.isVisible().catch(() => false)) await dialog.getByRole('button').last().click();
    await until(async () => (await rev()) > before, `Revision nach ${label}`);
    if (expectPhase) await until(async () => (await phase()) === expectPhase, `Phase ${expectPhase}`);
  }
  const click = async (testId: string) => { const before = await rev(); await admin.getByTestId(testId).click(); const dialog = admin.getByRole('alertdialog'); if (await dialog.isVisible().catch(() => false)) await dialog.getByRole('button').last().click(); await until(async () => (await rev()) > before, testId); };
  const tv = await device('TV', { width: 1600, height: 900 });
  await tv.context().addInitScript(() => { try { localStorage.setItem('wk-tv-quality', 'low'); } catch { /* ignorieren */ } });
  await tv.goto(`${base}/tv/?room=${code}&${EMULATOR}`);
  await tv.getByTestId('tv-start').click();
  const phones: Record<string, Page> = {};
  for (const [name, team] of [['Ada', 'Morgenwacht'], ['Ben', 'Sonnenbund']] as const) {
    const page = await device(name, { width: 390, height: 844 }, true);
    await page.goto(`${base}/play/?room=${code}&${EMULATOR}`);
    await page.getByPlaceholder('Name').fill(name);
    await page.getByRole('radio', { name: new RegExp(team) }).click();
    await page.getByRole('button', { name: 'Beitreten' }).click();
    await page.getByRole('button', { name: /Ich bin bereit/ }).click();
    phones[name] = page;
  }
  await until(async () => Object.keys(await db<Record<string, unknown>>(`rooms/${code}/players`) ?? {}).length === 2, '2 Spieler');

  // ── Team-Icons: Foto vom Smartphone (Galerie), Zuschnitt, Kompression, Echtzeit auf TV; Regie ändert/entfernt fremdes Icon ──
  await phones.Ada.getByTestId('team-icon-open').click();
  await phones.Ada.getByTestId('icon-file').setInputFiles(resolve('packages/graphics/art/sky.png'));
  const cropBox = await phones.Ada.getByTestId('icon-crop').boundingBox();
  await phones.Ada.getByRole('slider', { name: 'Zoom' }).fill('1.6');
  await phones.Ada.mouse.move(cropBox!.x + 130, cropBox!.y + 130); await phones.Ada.mouse.down();
  await phones.Ada.mouse.move(cropBox!.x + 90, cropBox!.y + 110, { steps: 4 }); await phones.Ada.mouse.up();
  await phones.Ada.getByTestId('icon-save').click();
  const iconA = await until(async () => db<{ data: string; by: string } | null>(`rooms/${code}/teamIcons/a`), 'Team-Icon a gespeichert');
  const bytes = Math.floor(iconA.data.split(',')[1].length * 3 / 4);
  assert.ok(/^data:image\/(webp|jpeg);base64,/.test(iconA.data) && bytes <= 150 * 1024, `Komprimiert: ${Math.round(bytes / 1024)} KB`);
  await tv.locator('.tv-lobby .wk-team-crest--photo').first().waitFor();
  await admin.locator('.desk-players .wk-team-crest--photo').first().waitFor();
  log(`Team-Icon per Smartphone: ${Math.round(bytes / 1024)} KB, in Echtzeit auf TV und Regie`);
  await admin.getByTestId('host-icon-b').click();
  await admin.getByTestId('icon-file').setInputFiles(resolve('packages/graphics/art/forest.png'));
  await admin.getByTestId('icon-save').click();
  await until(async () => db(`rooms/${code}/teamIcons/b`), 'Team-Icon b durch die Regie');
  await phones.Ben.locator('.wk-team-crest--photo').first().waitFor();
  await admin.getByTestId('host-icon-b').click();
  await admin.getByTestId('icon-remove').click();
  await confirmDialog(admin, 'Entfernen');
  await until(async () => (await db(`rooms/${code}/teamIcons/b`)) === null, 'Team-Icon b entfernt');
  await tv.screenshot({ path: resolve(out, 'icons-01-tv-lobby.png') });
  await phones.Ada.screenshot({ path: resolve(out, 'icons-02-phone.png') });
  log('Regie ändert und entfernt fremdes Team-Icon; Standardwappen wieder aktiv');
  for (const [label, next] of [[/Intro starten/, 'INTRO'], [/Teams vorstellen/, 'TEAM_INTRO'], [/Weltkarte öffnen/, 'WORLD_MAP'], [/Kurs auf Quizinsel/, 'ISLAND_INTRO'], [/Prüfung 1: Becherturm-Duell/, 'CHALLENGE_INTRO']] as const) await primary(label, next);
  await tv.locator('.tv-cg-intro', { hasText: 'Becherturm-Duell' }).waitFor();
  await phones.Ada.getByText('Becherturm-Duell').first().waitFor();
  await tv.waitForTimeout(2500);
  await tv.screenshot({ path: resolve(out, 'custom-02-tv-intro.png') });
  log('Spielvorstellung auf TV und Smartphone');

  // ── 4. Insel 1 spielen ─────────────────────────────────────────────────
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE');
  await click('custom-round-start');
  await tv.locator('.tv-cg--ambient').waitFor();
  assert.equal(await phones.Ada.getByTestId('team-icon-open').count(), 0, 'Nach der Lobby: Mitglieder dürfen (Standard) nicht mehr ändern'); // Standardansicht des Spiels (aus der Vorlage „Komplett freies Spiel“)
  await phones.Ben.locator('.play-companion').waitFor();
  // Manueller Joker: Ada fragt das Orakel an, Regie bestätigt, setzt manuell um.
  await phones.Ada.getByRole('button', { name: /Orakel: jetzt einsetzbar/ }).click();
  await confirmDialog(phones.Ada, 'Joker einsetzen');
  await admin.locator('.notice--action', { hasText: 'JOKER ANGEFRAGT' }).getByRole('button', { name: 'Bestätigen' }).click();
  await admin.locator('.cg-desk__joker', { hasText: 'Das Team darf einen Becher neu aufstellen.' }).waitFor();
  await tv.locator('.tv-cg-joker').waitFor();
  await click('manual-joker-done');
  log('Manueller Joker: angefragt, bestätigt, Handlungsanweisung, umgesetzt');
  // Externer Bildschirm + TV-Reload: Zustand bleibt erhalten.
  await click('custom-view-external');
  await tv.locator('.tv-cg--external').waitFor();
  await tv.reload();
  await tv.locator('.tv-cg--external').waitFor({ timeout: 15_000 });
  await click('custom-view-scoreboard');
  await tv.locator('.tv-cg-board').waitFor();
  await tv.waitForTimeout(1200);
  await tv.screenshot({ path: resolve(out, 'custom-02b-tv-board.png') });
  log('Externer Bildschirm, TV-Reload, Rückkehr zur Punktetafel');
  // Fehlerkorrektur: falscher Rundensieger → Rückgängig.
  await click('custom-round-b');
  assert.equal((await db<Record<string, number>>(`rooms/${code}/public/challenge/custom/roundWins`))?.b, 1);
  await admin.getByRole('button', { name: 'Rückgängig' }).first().click();
  await confirmDialog(admin, 'Rückgängig');
  await until(async () => !(await db<Record<string, number> | null>(`rooms/${code}/public/challenge/custom/roundWins`))?.b, 'Korrektur per Rückgängig');
  await click('custom-round-a');
  await primary(/Runde 2\/3 starten/);
  await click('custom-round-a');
  assert.equal((await db<Record<string, number>>(`rooms/${code}/public/challenge/custom/roundWins`))?.a, 2);
  await phones.Ada.locator('.play-companion').getByText('Runde gewertet').waitFor(); // Funktion „Teamstatus“ aktiv, „Spielstand“ bewusst aus
  await primary(/Spiel auswerten/, 'CHALLENGE_RESULT');
  await tv.locator('.tv-cg-result').waitFor();
  await tv.waitForTimeout(3000);
  await tv.screenshot({ path: resolve(out, 'custom-03-tv-result.png') });
  await primary(/Quizinsel erobern/, 'TERRITORY_CAPTURE');
  assert.equal(await db(`rooms/${code}/public/teams/a/score`), 1, 'Inselpunkte genau einmal');
  await tv.waitForTimeout(2500);
  await tv.screenshot({ path: resolve(out, 'icons-03-tv-capture.png') });
  await primary(/Belohnung öffnen/, 'REWARD');
  assert.equal(await db(`rooms/${code}/public/teams/a/score`), 1);
  log('Insel 1: Best of 3 gewonnen, erobert, Belohnung genau einmal');

  // ── 5. Dasselbe Spiel auf Insel 2 (andere Belohnung) ───────────────────
  await primary(/Zur Weltkarte|Finale freischalten/);
  await primary(/Kurs auf Buzzerinsel/, 'ISLAND_INTRO');
  await primary(/Prüfung 1: Becherturm-Duell/, 'CHALLENGE_INTRO');
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE');
  await click('custom-round-start');
  await click('custom-round-b');
  await primary(/Runde 2\/3 starten/);
  await click('custom-round-b');
  await primary(/Spiel auswerten/, 'CHALLENGE_RESULT');
  await primary(/Buzzerinsel erobern/, 'TERRITORY_CAPTURE');
  assert.equal(await db(`rooms/${code}/public/teams/b/score`), 2);
  assert.equal(await db(`rooms/${code}/public/teams/a/score`), 1);
  log('Insel 2: gleiches Spiel, Team b erobert (2 Punkte)');
  await phones.Ben.screenshot({ path: resolve(out, 'custom-04-phone.png') });

  assert.deepEqual(errors, [], `Konsolenfehler:\n${errors.join('\n')}`);
  log('E2E „Eigenes Spiel“ erfolgreich');
} catch (error) {
  console.log('Fehler:', errors.slice(0, 5));
  // Fehlersuche: Bildschirmfotos aller Geräte.
  for (const [index, context] of contexts.entries()) for (const page of context.pages()) await page.screenshot({ path: resolve(out, `custom-fail-${index}.png`) }).catch(() => undefined);
  throw error;
} finally {
  for (const context of contexts) await context.close().catch(() => undefined);
  await browser.close();
  await new Promise<void>(done => server.httpServer.close(() => done()));
}

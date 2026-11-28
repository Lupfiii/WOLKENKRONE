// Ende-zu-Ende-Test eines kompletten Showabends gegen Firebase-Emulatoren und den Produktionsbuild.
// Geräte: 1 TV (1920×1080), 1 Regie (1440×900), 4 Spieler + 1 Nachzüglerin (Smartphone 390×844), je eigener Browser-Kontext.
// Start: npm run build && npm run test:e2e   (Screenshots: .nexus-test-visual/)
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { preview } from 'vite';

const DB_HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const NS = 'demo-wolkenkrone-default-rtdb';
const EMULATOR = `emulator=${DB_HOST.split(':')[0]}`;
const out = resolve('.nexus-test-visual');
mkdirSync(out, { recursive: true });

const errors: string[] = [];
const started = Date.now();
const log = (message: string) => console.log(`[${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s] ${message}`);

async function db<T = unknown>(path: string): Promise<T> {
  const response = await fetch(`http://${DB_HOST}/${path}.json?ns=${NS}`, { headers: { Authorization: 'Bearer owner' } });
  return response.json() as Promise<T>;
}
async function until<T>(check: () => Promise<T | undefined | null | false> | T | undefined | null | false, label: string, timeout = 15_000): Promise<T> {
  const end = Date.now() + timeout;
  let last: unknown;
  while (Date.now() < end) {
    try { const value = await check(); if (value) return value as T; last = value; } catch (error) { last = error; }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`Zeitüberschreitung: ${label} (zuletzt: ${String(last)})`);
}
function watch(page: Page, name: string) {
  page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // Erwartete Ablehnungen (Regeltests im UI) und Ressourcen-Abbrüche beim Seitenwechsel sind kein Fehler.
    if (/PERMISSION_DENIED|permission_denied|net::ERR_ABORTED|Failed to load resource.*(favicon)/i.test(text)) return;
    errors.push(`${name}: ${text}`);
  });
}

const contexts: BrowserContext[] = [];
async function device(name: string, viewport: { width: number; height: number }, mobile = false) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, locale: 'de-DE' });
  contexts.push(context);
  const page = await context.newPage();
  watch(page, name);
  return page;
}

const server = await preview({ configFile: resolve('vite.config.ts'), preview: { host: '127.0.0.1', port: 4180, strictPort: false } });
const base = (server.resolvedUrls?.local[0] ?? 'http://127.0.0.1:4180/').replace(/\/$/, '');
const browser: Browser = await chromium.launch(process.env.NEXUS_CHROME ? { executablePath: process.env.NEXUS_CHROME } : {});

try {
  // ── Layout: kein horizontales Überlaufen auf kleinen Displays ───────────
  for (const path of ['/', '/admin/', '/play/', '/tv/']) {
    for (const width of [320, 390]) {
      const page = await device(`Layout ${path} ${width}`, { width, height: 760 }, true);
      await page.goto(`${base}${path}?${EMULATOR}`);
      await page.waitForTimeout(400);
      const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth }));
      assert(scroll <= inner, `${path} läuft bei ${width} px horizontal über (${scroll} > ${inner})`);
      await page.close();
    }
  }
  log('Layout ohne horizontales Überlaufen (320/390 px)');

  // ── Regie: Konto, Freischaltung (nur Emulator), Raum ────────────────────
  const admin = await device('Regie', { width: 1440, height: 900 });
  await admin.goto(`${base}/admin/?${EMULATOR}`);
  await admin.getByRole('button', { name: 'Neues Konto anlegen' }).click();
  await admin.getByLabel('E-Mail').fill(`regie-${Date.now()}@example.test`);
  await admin.getByLabel('Passwort').fill('geheim123');
  await admin.getByRole('button', { name: 'Konto anlegen' }).click();
  await admin.getByText('Noch keine Regierechte').waitFor();
  await admin.getByRole('button', { name: 'Im Emulator freischalten' }).click();
  // Fragenmanager: suchen, Testmodus, eigene Fassung speichern (Firebase-Regel hosts/{uid}/questions).
  await admin.getByRole('button', { name: 'Fragenmanager' }).click();
  await admin.getByLabel('Fragen durchsuchen').fill('Australiens');
  await admin.getByRole('button', { name: /Wie heißt die Hauptstadt Australiens/ }).click();
  await admin.locator('.qm__option', { hasText: 'Canberra' }).click();
  await admin.locator('.qm__option.is-correct', { hasText: 'Canberra' }).waitFor();
  await admin.getByRole('button', { name: 'Eigene Fassung bearbeiten' }).click();
  await admin.getByLabel('Erklärung bei der Auflösung').fill('Canberra ist seit 1913 als Hauptstadt geplant worden – Testfassung aus dem E2E-Lauf.');
  await admin.getByRole('button', { name: 'Speichern', exact: true }).click();
  await admin.getByText('Gespeichert.').waitFor();
  await admin.locator('.qm__row', { hasText: 'Wie heißt die Hauptstadt Australiens' }).getByText('Eigene Fassung').waitFor();
  log('Fragenmanager: Suche, Testmodus, eigene Fassung gespeichert');
  // Insel-Studio: Welt per Seed erzeugen, Insel ziehen, Rückgängig, umbenennen, veröffentlichen → erscheint als Vorlage.
  await admin.getByRole('button', { name: 'Insel-Studio' }).click();
  await admin.getByText('Weltengenerator').click();
  await admin.getByTestId('creator-seed').fill('4711');
  await admin.getByTestId('creator-generate').click();
  await confirmDialog(admin, 'Erzeugen');
  await admin.getByTestId('creator-token-5').waitFor();
  const token = admin.getByTestId('creator-token-1');
  const tokenStart = await token.boundingBox();
  await token.hover(); await admin.mouse.down(); await admin.mouse.move(tokenStart!.x + 160, tokenStart!.y + 40, { steps: 6 }); await admin.mouse.up();
  await until(async () => Math.abs(((await token.boundingBox())?.x ?? 0) - tokenStart!.x) > 60, 'Insel verschoben');
  await admin.getByRole('button', { name: /Rückgängig/ }).click();
  await until(async () => Math.abs(((await token.boundingBox())?.x ?? 0) - tokenStart!.x) < 2, 'Verschieben rückgängig');
  await admin.getByTestId('creator-island-name').fill('Testinsel Nord');
  await admin.getByRole('textbox', { name: 'Showname' }).fill('Generierte Testwelt');
  await admin.getByTestId('creator-publish').click();
  await confirmDialog(admin, /Veröffentlichen/);
  await admin.getByTestId('creator-state').getByText('Veröffentlicht').waitFor();
  await admin.screenshot({ path: resolve(out, 'insel-studio.png'), fullPage: true });
  await admin.getByRole('button', { name: 'TV-Vorschau' }).click();
  await admin.locator('.creator__preview .atlas').waitFor();
  await admin.locator('.creator__stage').screenshot({ path: resolve(out, 'insel-studio-vorschau.png') });
  await admin.getByRole('button', { name: 'Shows & Räume' }).click();
  await admin.locator('.admin-template', { hasText: 'Generierte Testwelt' }).waitFor();
  log('Insel-Studio: Welt erzeugt (Seed 4711), Insel verschoben/rückgängig, veröffentlicht');
  // Ablauf-Editor: Beispielshow als Knotengraph, Baustein ziehen, Verbindung umhängen, Rückgängig, veröffentlichen.
  await admin.getByRole('button', { name: 'Ablauf-Editor' }).click();
  const flowState = admin.getByTestId('flow-state');
  await flowState.getByText(/spielbar · 4 Inseln · 9 Prüfungen/).waitFor();
  await admin.getByTestId('flow-brick-island').dragTo(admin.getByTestId('flow-canvas'), { targetPosition: { x: 400, y: 620 } });
  await admin.getByTestId('flow-node-insel-1').waitFor();
  await flowState.getByText(/Fehler/).waitFor();
  await admin.keyboard.press('Delete');
  await flowState.getByText(/spielbar/).waitFor();
  await admin.getByTestId('flow-out-start').dragTo(admin.getByTestId('flow-node-tierwald'));
  await flowState.getByText(/Fehler/).waitFor();
  await admin.getByRole('button', { name: 'Rückgängig' }).click();
  await flowState.getByText(/spielbar · 4 Inseln/).waitFor();
  await admin.getByTestId('flow-node-mondhafen').click();
  await admin.getByTestId('flow-island-name').fill('Mondhafen Nord');
  await admin.getByRole('textbox', { name: 'Vorlagen-ID' }).fill('sternenfahrt-e2e');
  await admin.getByRole('textbox', { name: 'Showname' }).fill('Sternenfahrt E2E');
  await admin.screenshot({ path: resolve(out, 'ablauf-editor.png') });
  await admin.getByTestId('flow-publish').click();
  await confirmDialog(admin, 'Veröffentlichen');
  await admin.getByRole('button', { name: 'Shows & Räume' }).click();
  await admin.locator('.admin-template', { hasText: 'Sternenfahrt E2E' }).waitFor();
  log('Ablauf-Editor: Baustein gezogen, Verbindung umgehängt/rückgängig, als Vorlage veröffentlicht');
  await admin.getByRole('button', { name: 'Assets' }).click();
  await admin.locator('.assets__pack', { hasText: 'game-icons.net' }).getByText('Pflicht').waitFor();
  await admin.locator('.assets__pack.is-pending', { hasText: 'ZatAmazer' }).waitFor();
  await admin.screenshot({ path: resolve(out, 'assets.png') });
  await admin.getByRole('button', { name: 'Shows & Räume' }).click();
  log('Asset-Registry: Lizenzen und offener Lizenzpunkt angezeigt');
  await admin.getByRole('button', { name: 'Shows & Räume' }).click();
  await admin.locator('.admin-template', { hasText: 'Testshow' }).getByRole('button', { name: 'Raum anlegen' }).click();
  const code = (await admin.locator('.desk-top .admin-code').textContent({ timeout: 15_000 }))!.trim();
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  log(`Raum ${code} angelegt`);
  const rev = async () => (await db<{ rev: number }>(`rooms/${code}/public`)).rev;
  const phase = async () => (await db<string>(`rooms/${code}/public/phase`));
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
  async function confirmDialog(page: Page, name: RegExp | string) {
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor();
    await dialog.getByRole('button', { name }).click();
  }

  // ── TV ──────────────────────────────────────────────────────────────────
  const tvWidth = Number(process.env.E2E_TV_WIDTH ?? 1920);
  const tv = await device('TV', { width: tvWidth, height: Math.round(tvWidth * 9 / 16) });
  // Ohne GPU rendert Chromium WebGL nur per Software: Funktions-E2E standardmäßig im Profil „Sparsam“ (2D-Fallbacks).
  const tvQuality = process.env.E2E_TV_QUALITY ?? 'low';
  await tv.context().addInitScript(quality => { try { localStorage.setItem('wk-tv-quality', quality); } catch { /* ignorieren */ } }, tvQuality);
  await tv.goto(`${base}/tv/?room=${code}&${EMULATOR}`);
  await tv.getByTestId('tv-start').click();
  await tv.locator('.tv-stage[data-phase="LOBBY"]').waitFor();
  assert.equal((await tv.getByTestId('tv-room-code').textContent())?.trim(), code);
  const tvPhase = (value: string) => tv.locator(`.tv-stage[data-phase="${value}"]`).waitFor({ timeout: 15_000 });
  const snap = async (page: Page, name: string, wait = 0) => { if (wait) await page.waitForTimeout(wait); await page.screenshot({ path: resolve(out, `${name}.png`) }); };

  // Unautorisierter Client (anonym, kein Admin) versucht Spielstand und Punkte zu schreiben.
  const signup = await (await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  })).json() as { idToken: string };
  for (const [path, body] of [[`rooms/${code}/public/phase`, '"GAME_OVER"'], [`rooms/${code}/public/teams/a/score`, '99'], [`admins/attacker`, 'true']] as const) {
    // Hinweis: Der Emulator behandelt jeden „Authorization: Bearer“-Header als Owner; Nutzer-Tokens gehen per ?auth=.
    const response = await fetch(`http://${DB_HOST}/${path}.json?ns=${NS}&auth=${signup.idToken}`, { method: 'PUT', body });
    assert.equal(response.status, 401, `Unautorisierter Schreibzugriff auf ${path} muss scheitern`);
  }
  log('Unautorisierte Schreibversuche abgewiesen');

  // ── Spieler ─────────────────────────────────────────────────────────────
  const roster = [['Ada', 'Morgenwacht'], ['Ben', 'Sonnenbund'], ['Cleo', 'Morgenwacht'], ['Dario', 'Sonnenbund'], ['Eve', 'Sonnenbund']] as const;
  const phones: Record<string, Page> = {};
  for (const [name, team] of roster) {
    const page = await device(name, { width: 390, height: 844 }, true);
    await page.goto(`${base}/play/?room=${code}&${EMULATOR}`);
    await page.getByPlaceholder('Name').fill(name);
    await page.getByRole('radio', { name: new RegExp(team) }).click();
    await page.getByRole('button', { name: 'Beitreten' }).click();
    await page.getByRole('button', { name: /Ich bin bereit/ }).click();
    phones[name] = page;
  }
  await until(async () => Object.keys(await db<Record<string, unknown>>(`rooms/${code}/players`) ?? {}).length === 5, '5 Spieler');
  await until(async () => Object.values(await db<Record<string, { online: boolean; role: string }>>(`rooms/${code}/presence`) ?? {}).filter(item => item.online && item.role === 'player').length === 5, 'Präsenz 5 Smartphones');
  await until(async () => (await tv.locator('.tv-roster li.is-ready').count()) === 5, 'TV zeigt 5 bereite Spieler');
  // Nachzüglerin Eve wird entfernt.
  await admin.locator('.desk-team li', { hasText: 'Eve' }).getByRole('button', { name: 'Entfernen' }).click();
  await confirmDialog(admin, 'Entfernen');
  await phones.Eve.getByText('Die Spielleitung hat dich aus dieser Show entfernt.').waitFor();
  await snap(tv, 'e2e-01-tv-lobby', 600);
  await snap(phones.Ada, 'e2e-01-phone-lobby');
  await snap(admin, 'e2e-01-admin-lobby');
  log('Lobby: 4 Spieler bereit, Eve entfernt');

  // ── Intro, Teams, Karte ─────────────────────────────────────────────────
  await primary(/Intro starten/, 'INTRO'); await tvPhase('INTRO');
  // Kinosequenz: Letterbox läuft, Regie hält an, überspringt (Endzustand) und wiederholt.
  await tv.locator('.tv-letterbox.is-on').waitFor();
  await admin.getByText('Kinosequenz: Eröffnung').waitFor();
  await admin.getByRole('button', { name: 'Anhalten' }).click();
  await tv.locator('.tv-stage.is-held').waitFor();
  await admin.getByTestId('cinema-skip').click();
  await until(async () => !(await tv.locator('.tv-stage.is-held').count()) && !(await tv.locator('.tv-letterbox.is-on').count()) && await tv.locator('.tv-intro.is-settled').count() > 0, 'Kinosequenz übersprungen');
  await admin.getByTestId('cinema-replay').click();
  await tv.locator('.tv-letterbox.is-on').waitFor();
  await until(async () => (await tv.locator('.tv-intro.is-settled').count()) === 0, 'Kinosequenz wiederholt');
  log('Kinosequenz: Anhalten, Überspringen, Wiederholen auf dem TV');
  await snap(tv, 'e2e-02-tv-intro', 6800);
  await primary(/Teams vorstellen/, 'TEAM_INTRO'); await tvPhase('TEAM_INTRO'); await snap(tv, 'e2e-03-tv-teams', 2600);
  await primary(/Weltkarte öffnen/, 'WORLD_MAP'); await tvPhase('WORLD_MAP'); await snap(tv, 'e2e-04-tv-map', 2200);
  await primary(/Kurs auf Quizinsel/, 'ISLAND_INTRO'); await tvPhase('ISLAND_INTRO');

  // Doppelkrone per Smartphone anfragen, Regie bestätigt.
  await phones.Ada.getByRole('button', { name: /Doppelkrone: jetzt einsetzbar/ }).click();
  await confirmDialog(phones.Ada, 'Joker einsetzen');
  // Globale Regie-Benachrichtigung: Aktionskarte mit Buttons, unabhängig von der Scrollposition.
  const jokerCard = admin.locator('.notice--action', { hasText: 'JOKER ANGEFRAGT' });
  await jokerCard.waitFor();
  assert(await jokerCard.getByRole('button', { name: 'Bestätigen' }).isVisible(), 'Bestätigen direkt in der Meldung');
  await admin.getByTestId('joker-approve').click();
  await jokerCard.waitFor({ state: 'detached' });
  await admin.locator('.notice--success', { hasText: 'JOKER AKTIVIERT' }).waitFor();
  await until(async () => (await db<string[]>(`rooms/${code}/public/islands/0/doubled`))?.[0] === 'a', 'Doppelkrone aktiv');
  await tv.locator('.tv-overlay--joker').waitFor();
  await snap(tv, 'e2e-05-tv-joker', 900);
  await phones.Ada.locator('.play-burst--double').waitFor();
  await phones.Ada.screenshot({ path: resolve(out, 'e2e-05-phone-joker.png') });
  log('Joker Doppelkrone angefragt, bestätigt, auf TV und Smartphone inszeniert; Regie-Meldungen korrekt');

  // ── Insel 1: Quiz ───────────────────────────────────────────────────────
  await primary(/Prüfung 1: Schnellquiz/, 'CHALLENGE_INTRO'); await tvPhase('CHALLENGE_INTRO'); await snap(tv, 'e2e-06-tv-arena', 2600);
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE'); await tvPhase('CHALLENGE_ACTIVE');
  const answer = async (name: string, option: string, double = false) => {
    const button = phones[name].getByRole('button', { name: new RegExp(option) });
    await button.waitFor({ timeout: 10_000 });
    await until(() => button.isEnabled(), `${name} kann antworten`);
    if (double) await button.dblclick(); // Mehrfachklick: es darf nur eine Antwort entstehen
    else await button.click();
    await phones[name].getByText(/Antwort gesendet/).waitFor();
  };
  await answer('Ada', 'Blau', true);
  await answer('Cleo', 'Blau');
  await answer('Ben', 'Blau');
  await answer('Dario', 'Grün');
  const qkey = await db<string>(`rooms/${code}/public/challenge/akey`);
  const answers = await db<Record<string, { v: number }>>(`rooms/${code}/answers/${qkey}`);
  assert.equal(Object.keys(answers).length, 4, 'Doppelklick erzeugt keine zweite Antwort');
  await until(async () => /4/.test((await tv.locator('.tv-answered').first().textContent()) ?? ''), 'TV zählt 4 Antworten');
  await snap(tv, 'e2e-07-tv-quiz'); await snap(phones.Ada, 'e2e-07-phone-quiz');
  await primary(/Antworten schließen/);
  await primary(/Auflösen/);
  await tv.locator('.tv-options li.is-correct').waitFor();
  await snap(tv, 'e2e-08-tv-reveal', 800); await snap(phones.Dario, 'e2e-08-phone-reveal');
  await primary(/Prüfungsergebnis zeigen/, 'CHALLENGE_RESULT'); await snap(tv, 'e2e-09-tv-result', 2200);
  await primary(/Quizinsel erobern/, 'TERRITORY_CAPTURE'); await snap(tv, 'e2e-10-tv-capture', 2600);
  await primary(/Belohnung öffnen/, 'REWARD'); await snap(tv, 'e2e-11-tv-reward', 4200);
  assert.equal(await db<number>(`rooms/${code}/public/teams/a/score`), 2, 'Doppelkrone verdoppelt die Inselpunkte');
  await until(async () => (await tv.getByTestId('tv-score-a').textContent()) === '2', 'TV-Punktestand 2');
  log('Insel 1 erobert (Morgenwacht, 2 Punkte mit Doppelkrone)');

  // Verbindungsabbruch/Reload: Spieler und TV laden neu und stellen den Stand wieder her.
  await phones.Dario.reload();
  await phones.Dario.getByText('Dario', { exact: true }).waitFor();
  await tv.reload();
  await tvPhase('REWARD');
  assert.equal(await tv.locator('.tv-scene.is-settled').count(), 1, 'Nach Reload: Endzustand ohne erneute Eröffnungsanimation');
  log('Reload von Spieler und TV ohne Datenverlust');

  // ── Insel 2: Buzzer ─────────────────────────────────────────────────────
  await primary(/Zur Weltkarte/, 'WORLD_MAP');
  await primary(/Kurs auf Buzzerinsel/, 'ISLAND_INTRO');
  await primary(/Prüfung 1: Schnellbuzzer/, 'CHALLENGE_INTRO');
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE');
  const buzzers = [phones.Ada, phones.Ben].map(page => page.getByRole('button', { name: 'Buzzer' }));
  await until(async () => (await Promise.all(buzzers.map(button => button.isEnabled()))).every(Boolean), 'Buzzer frei', 10_000);
  await Promise.all(buzzers.map(button => button.dispatchEvent('pointerdown')));
  const firstKey = await db<string>(`rooms/${code}/host/state/challenge/buzzKey`);
  const first = await until(async () => db<{ uid: string; teamId: string; name: string }>(`rooms/${code}/buzz/${firstKey}/winner`), 'Buzzer-Sieger');
  assert(['Ada', 'Ben'].includes(first.name), 'Genau ein Buzzer gewinnt');
  await admin.getByTestId('judge-wrong').waitFor();
  await snap(tv, 'e2e-12-tv-buzz', 400);
  await admin.getByTestId('judge-wrong').click();
  await until(async () => (await db<Record<string, boolean>>(`rooms/${code}/public/challenge/locked`))?.[first.teamId], 'Team gesperrt');
  const other = first.name === 'Ada' ? phones.Ben : phones.Ada;
  const lockedPhone = first.name === 'Ada' ? phones.Ada : phones.Ben;
  assert.equal(await lockedPhone.getByRole('button', { name: /gesperrt/ }).isDisabled(), true, 'Gesperrtes Team kann nicht buzzern');
  await until(() => other.getByRole('button', { name: 'Buzzer' }).isEnabled(), 'Buzzer für das andere Team');
  await other.getByRole('button', { name: 'Buzzer' }).dispatchEvent('pointerdown');
  await admin.getByTestId('judge-correct').click();
  const buzzWinnerTeam = first.teamId === 'a' ? 'b' : 'a';
  await primary(/Prüfungsergebnis zeigen/, 'CHALLENGE_RESULT');
  await primary(/Buzzerinsel erobern/, 'TERRITORY_CAPTURE');
  await primary(/Belohnung öffnen/, 'REWARD');
  log(`Insel 2 erobert durch Team ${buzzWinnerTeam}`);

  // Punktekorrektur mit Begründung und Undo.
  const before = await db<number>(`rooms/${code}/public/teams/b/score`);
  await admin.locator('.desk-score', { hasText: 'Sonnenbund' }).getByRole('button', { name: 'Korrigieren' }).click();
  await admin.getByLabel('Punkte (+/−)').fill('3');
  await admin.getByLabel('Grund (Protokoll)').fill('E2E-Korrektur');
  await admin.getByRole('button', { name: 'Übernehmen' }).first().click();
  await until(async () => (await db<number>(`rooms/${code}/public/teams/b/score`)) === before + 3, 'Korrektur +3');
  await tv.locator('.tv-overlay--score').waitFor();
  await admin.getByRole('button', { name: 'Rückgängig' }).click();
  await confirmDialog(admin, 'Rückgängig');
  await until(async () => (await db<number>(`rooms/${code}/public/teams/b/score`)) === before, 'Undo stellt Punkte wieder her');
  log('Korrektur +3 und Rückgängig geprüft');

  // Regie blendet den Zwischenstand ein und sichert den Spielstand; „Weiter“ beendet die Einblendung.
  await admin.getByRole('button', { name: 'Zwischenstand', exact: true }).click();
  await tv.locator('.tv-overlay-scene--standings').waitFor();
  await snap(tv, 'e2e-12b-tv-standings', 1200);
  const [download] = await Promise.all([admin.waitForEvent('download'), admin.getByRole('button', { name: 'Spielstand sichern (JSON)' }).click()]);
  const backup = JSON.parse(readFileSync(await download.path(), 'utf8')) as { roomCode: string; state: { phase: string; overlay?: string; rev: number } };
  assert.equal(backup.roomCode, code, 'Sicherung gehört zum Raum');
  assert.equal(backup.state.phase, 'REWARD', 'Sicherung enthält den aktuellen Spielstand');
  assert.equal(backup.state.overlay, 'standings');
  assert.equal(backup.state.rev, await rev(), 'Sicherung entspricht der aktuellen Revision');
  log('Einblendung Zwischenstand und JSON-Sicherung geprüft');
  // Wiederherstellung: Punkte ändern, Sicherung einspielen → alter Stand, Show angehalten, danach fortsetzen.
  const scoreBefore = await db<number>(`rooms/${code}/public/teams/a/score`);
  await admin.getByRole('button', { name: 'Korrigieren' }).first().click();
  await admin.getByLabel('Punkte (+/−)').fill('7');
  await admin.getByLabel('Grund (Protokoll)').fill('Vor Wiederherstellung');
  await admin.getByRole('button', { name: 'Übernehmen' }).first().click();
  await until(async () => (await db<number>(`rooms/${code}/public/teams/a/score`)) === scoreBefore + 7, 'Korrektur vor Wiederherstellung');
  await admin.getByTestId('restore-file').setInputFiles(await download.path());
  await confirmDialog(admin, 'Wiederherstellen');
  await until(async () => (await db<number>(`rooms/${code}/public/teams/a/score`)) === scoreBefore && (await db<boolean>(`rooms/${code}/public/paused`)) === true, 'Sicherung wiederhergestellt (angehalten)');
  assert.equal(await phase(), 'REWARD');
  await admin.getByRole('button', { name: 'Fortsetzen', exact: true }).click();
  await until(async () => (await db<boolean>(`rooms/${code}/public/paused`)) === false, 'Fortgesetzt nach Wiederherstellung');
  log('Spielstand aus JSON-Sicherung wiederhergestellt und fortgesetzt');

  // ── Finale ──────────────────────────────────────────────────────────────
  await primary(/Finale freischalten/, 'FINAL_UNLOCK'); await snap(tv, 'e2e-13-tv-final-unlock', 4800);
  assert.equal(await db(`rooms/${code}/public/overlay`), null, '„Weiter“ beendet die Einblendung');
  assert.equal(await tv.locator('.tv-overlay-scene').count(), 0, 'TV zeigt wieder die laufende Szene');
  await primary(/Finale betreten/, 'ISLAND_INTRO');
  await primary(/Prüfung 1: Schnellschätzung/, 'CHALLENGE_INTRO');
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE');
  // Pause: Eingaben gesperrt, Timer eingefroren.
  await admin.getByRole('button', { name: 'Pause', exact: true }).click();
  await until(async () => (await db<boolean>(`rooms/${code}/public/paused`)) === true, 'pausiert');
  await tv.locator('.tv-status--pause').waitFor();
  await phones.Ada.getByText('Die Show ist kurz pausiert').waitFor();
  await snap(tv, 'e2e-14-tv-pause', 500);
  await admin.getByRole('button', { name: 'Fortsetzen', exact: true }).click();
  await until(async () => (await db<boolean>(`rooms/${code}/public/paused`)) === false, 'fortgesetzt');
  const endsAt = await db<number>(`rooms/${code}/public/timer/endsAt`);
  await admin.getByRole('button', { name: '+10 s' }).click();
  await until(async () => (await db<number>(`rooms/${code}/public/timer/endsAt`)) === endsAt + 10_000, 'Timer +10 s');
  const estimate = async (name: string, value: string) => {
    const input = phones[name].getByLabel('Deine Schätzung');
    await until(() => input.isEnabled(), `${name} kann schätzen`);
    await input.fill(value);
    await phones[name].getByRole('button', { name: 'Schätzung abgeben' }).click();
    await phones[name].getByText('Deine Schätzung:').waitFor();
  };
  await estimate('Ada', '9'); await estimate('Cleo', '11'); await estimate('Ben', '20'); await estimate('Dario', '30');
  await primary(/Antworten schließen/);
  await primary(/Auflösen/);
  await snap(tv, 'e2e-15-tv-estimate', 900);
  await primary(/Prüfungsergebnis zeigen/, 'CHALLENGE_RESULT');
  await primary(/Prüfung 2: Livechallenge/, 'CHALLENGE_INTRO');
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE');
  await snap(tv, 'e2e-16-tv-live', 1600);
  await admin.getByTestId('decide-b').click();
  await confirmDialog(admin, 'Festlegen');
  await until(async () => (await phase()) === 'CHALLENGE_RESULT', 'Live-Challenge entschieden');
  // Mehrheitsfrage: 3 Stimmen „Ans Meer“, 1 Stimme „In die Berge“ → Morgenwacht 2/2, Sonnenbund 1/2 mit der Mehrheit.
  await primary(/Prüfung 3: Letzte Abstimmung/, 'CHALLENGE_INTRO');
  await primary(/Prüfung starten/, 'CHALLENGE_ACTIVE');
  const vote = async (name: string, option: string) => {
    const button = phones[name].getByRole('button', { name: new RegExp(option) });
    await button.waitFor({ timeout: 10_000 });
    await until(() => button.isEnabled(), `${name} kann abstimmen`);
    await button.click();
    await phones[name].getByText(/Stimme abgegeben/).waitFor();
  };
  await vote('Ada', 'Ans Meer'); await vote('Cleo', 'Ans Meer'); await vote('Ben', 'Ans Meer'); await vote('Dario', 'In die Berge');
  await until(async () => /4/.test((await tv.locator('.tv-answered').first().textContent()) ?? ''), 'TV zählt 4 Stimmen');
  await primary(/Abstimmung schließen/);
  await primary(/Stimmen auszählen/);
  await tv.locator('.tv-options--vote li.is-majority').waitFor();
  assert.deepEqual(await db<number[]>(`rooms/${code}/public/challenge/reveal/tally`), [3, 1], 'Auszählung 3 : 1');
  await phones.Ada.getByText(/mit der Mehrheit gestimmt/).waitFor();
  await phones.Dario.getByText(/nicht bei der Mehrheit/).waitFor();
  await snap(tv, 'e2e-16b-tv-vote', 1800); await snap(phones.Dario, 'e2e-16b-phone-vote');
  await primary(/Prüfungsergebnis zeigen/, 'CHALLENGE_RESULT');
  log('Mehrheitsfrage ausgezählt (3 : 1)');
  await primary(/Testzitadelle erobern/, 'TERRITORY_CAPTURE');
  await primary(/Belohnung öffnen/, 'REWARD');
  const scores = { a: await db<number>(`rooms/${code}/public/teams/a/score`), b: await db<number>(`rooms/${code}/public/teams/b/score`) };
  const expected = { a: 2 + 3 + (buzzWinnerTeam === 'a' ? 2 : 0), b: buzzWinnerTeam === 'b' ? 2 : 0 };
  assert.deepEqual(scores, expected, 'Gesamtpunkte entsprechen der manuellen Rechnung');
  log(`Finale: Morgenwacht ${scores.a} : ${scores.b} Sonnenbund`);

  // ── Siegerehrung und Abspann ────────────────────────────────────────────
  await primary(/Gesamtwertung/, 'WINNER_REVEAL');
  await tvPhase('WINNER_REVEAL');
  await until(async () => (await tv.getByTestId('tv-winner').textContent()) === 'Morgenwacht', 'TV zeigt Sieger', 12_000);
  await snap(tv, 'e2e-17-tv-winner', 3500);
  await phones.Cleo.getByText('Ihr tragt die Wolkenkrone!').waitFor();
  await snap(phones.Cleo, 'e2e-17-phone-winner');
  await primary(/Show beenden/, 'GAME_OVER');
  await tvPhase('GAME_OVER');
  await snap(tv, 'e2e-18-tv-credits', 3000);
  await snap(admin, 'e2e-18-admin-end');
  const logEntries = Object.values(await db<Record<string, { type: string }>>(`rooms/${code}/log`));
  assert(logEntries.length > 40, 'Aktionsprotokoll vollständig');
  assert(logEntries.some(entry => entry.type === 'undo'), 'Undo protokolliert');
  log(`Aktionsprotokoll: ${logEntries.length} Einträge`);

  assert.deepEqual(errors, [], 'Keine Konsolen- oder Laufzeitfehler auf den Geräten');
  log('E2E erfolgreich: kompletter Showabend mit TV, Regie und 4 Spielern');
} finally {
  for (const context of contexts) await context.close().catch(() => undefined);
  await browser?.close();
  await new Promise<void>(resolve => server.httpServer.close(() => resolve()));
}

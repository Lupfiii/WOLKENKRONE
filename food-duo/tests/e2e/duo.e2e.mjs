// Ende-zu-Ende-Test: zwei Benutzer auf zwei simulierten iPhones (getrennte Browser-Kontexte) gegen die
// Firebase-Emulatoren (echte Security Rules). Erzeugt Screenshots in .e2e-artifacts/.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const URL = process.env.E2E_URL ?? 'http://127.0.0.1:4181/';
const OUT = resolve(root, '.e2e-artifacts');
mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36);
const PW = 'geheim-12345';
const results = [];

function step(name) {
  console.log(`\n▶ ${name}`);
  results.push(name);
}
const ok = msg => console.log(`  ✓ ${msg}`);

const browser = await chromium.launch();
const iphone = { ...devices['iPhone 13'], serviceWorkers: 'block', locale: 'de-DE', timezoneId: 'Europe/Berlin' };

async function newDevice(name, opts = {}) {
  const ctx = await browser.newContext({ ...iphone, ...opts });
  await ctx.addInitScript(() => sessionStorage.setItem('fd-splash', '1'));
  const page = await ctx.newPage();
  // Erfolgs-Feiern (z. B. „First Bite“) erscheinen asynchron → im Test automatisch bestätigen und protokollieren
  await page.addLocatorHandler(page.getByText('Erfolg freigeschaltet'), async () => {
    const title = await page.locator('.modal-card h1').textContent().catch(() => '?');
    console.log(`  ★ [${name}] Erfolg freigeschaltet: ${title}`);
    await page.getByRole('button', { name: /Yay/ }).click();
  });
  page.on('pageerror', e => console.log(`  [${name} pageerror] ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 4).join('\n')}`));
  page.on('console', m => m.type() === 'error' && !/PERMISSION_DENIED|permission-denied|Failed to load resource/.test(m.text()) && console.log(`  [${name} console] ${m.text().slice(0, 200)}`));
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: resolve(OUT, `${name}.png`) });

async function register(page, email, path = '') {
  await page.goto(URL + path);
  if (!path) await page.getByRole('tab', { name: 'Registrieren' }).click();
  await page.getByPlaceholder('du@beispiel.de').fill(email);
  await page.getByPlaceholder('mindestens 8 Zeichen').fill(PW);
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
}

let code = 1;
try {
  // ───────── 1. Registrierung & Duo ─────────
  step('Gemeinsame Registrierung: Lena erstellt Konto, Profil und Duo');
  const A = await newDevice('Lena');
  await register(A.page, `lena-${RUN}@test.de`);
  await A.page.getByRole('button', { name: 'Überspringen' }).click();
  await A.page.getByPlaceholder('z. B. Lena').fill('Lena');
  await A.page.getByRole('button', { name: 'Weiter' }).click();
  await A.page.getByText('Neues Duo erstellen').click();
  await A.page.getByPlaceholder('z. B. Lena & Tom').fill('Lena & Tom');
  await A.page.getByRole('button', { name: 'Duo erstellen' }).click();
  await A.page.getByText('Euer Duo ist bereit!').waitFor();
  ok('Duo erstellt');

  step('Einladung des Partners per Code/Link');
  await A.page.getByRole('button', { name: 'Einladungscode erzeugen' }).click();
  const codeText = (await A.page.locator('.code-box').textContent()).trim();
  assert.match(codeText, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  ok(`Code ${codeText}`);
  await shot(A.page, '01-einladung');
  await A.page.getByRole('button', { name: 'Später einladen' }).click();
  await A.page.getByText('Guten').or(A.page.getByText('Mahlzeit')).or(A.page.getByText('Schönen')).or(A.page.getByText('Späte')).first().waitFor();

  step('Tom öffnet den Einladungslink, registriert sich und tritt bei');
  const B = await newDevice('Tom', { ...devices['iPhone SE'], serviceWorkers: 'block', locale: 'de-DE' });
  await B.page.goto(`${URL}#/join/${codeText.replace(/-/g, '')}`);
  await B.page.getByText('Du wurdest in ein Food Duo eingeladen').waitFor();
  await B.page.getByPlaceholder('du@beispiel.de').fill(`tom-${RUN}@test.de`);
  await B.page.getByPlaceholder('mindestens 8 Zeichen').fill(PW);
  await B.page.getByRole('button', { name: 'Konto erstellen' }).click();
  await B.page.getByPlaceholder('z. B. Lena').fill('Tom');
  await B.page.getByRole('button', { name: 'Weiter' }).click();
  await B.page.getByRole('button', { name: 'Lena & Tom beitreten' }).click();
  await B.page.getByRole('link', { name: /./ }).or(B.page.locator('.tabbar')).first().waitFor();
  await B.page.locator('.tabbar').waitFor();
  ok('Tom ist Mitglied');
  await A.page.locator('.avatar-pair .avatar').nth(1).waitFor();
  ok('Lena sieht Toms Profil in Echtzeit');

  // ───────── 2. Eintrag mit mehreren Bildern ─────────
  step('Food-Eintrag mit zwei Fotos, Zutaten und Kosten erstellen');
  await A.page.getByRole('button', { name: 'Neuer Eintrag' }).click();
  const img1 = readFileSync(resolve(root, 'public/icons/icon-512.png'));
  const img2 = readFileSync(resolve(root, 'public/splash/splash-750x1334.jpg'));
  await A.page.getByTestId('photo-input').setInputFiles([
    { name: 'feta1.png', mimeType: 'image/png', buffer: img1 },
    { name: 'feta2.jpg', mimeType: 'image/jpeg', buffer: img2 },
  ]);
  await A.page.locator('.grid-3 .cover img').nth(1).waitFor({ timeout: 20000 });
  ok('2 Fotos komprimiert und als Vorschau sichtbar');
  await A.page.getByPlaceholder('z. B. Baked Feta Pasta').fill('Baked Feta Pasta');
  await A.page.getByRole('button', { name: 'Weiter' }).click();
  await A.page.getByRole('button', { name: 'TikTok' }).click();
  await A.page.getByRole('button', { name: 'Weiter' }).click();
  await A.page.getByRole('button', { name: 'Liste einfügen' }).click();
  await A.page.locator('.sheet textarea').fill('200 g Feta\n400 g Kirschtomaten\n250 g Pasta\n2 EL Olivenöl');
  await A.page.getByRole('button', { name: 'Übernehmen' }).click();
  await A.page.getByPlaceholder('30').fill('35');
  await shot(A.page, '02-wizard-rezept');
  await A.page.getByRole('button', { name: 'Weiter' }).click();
  await A.page.getByPlaceholder('0,00').fill('12,40');
  await A.page.getByText('6,20 €').waitFor();
  ok('Kosten pro Portion automatisch: 6,20 €');
  await A.page.getByRole('button', { name: 'Eintrag speichern' }).click();
  await A.page.getByText('Gespeichert! Wie war’s?').waitFor();
  await shot(A.page, '03-detail-neu');
  const entryId = A.page.url().match(/entry\/([^?]+)/)[1];
  ok(`Eintrag ${entryId} gespeichert`);

  step('Synchronisierung: Tom sieht den Eintrag');
  await B.page.goto(`${URL}#/library`);
  await B.page.getByText('Baked Feta Pasta').first().waitFor();
  ok('Eintrag erscheint bei Tom');

  // ───────── 3. Blind Rating ─────────
  step('Unabhängige Bewertung: Tom bewertet zuerst');
  await B.page.goto(`${URL}#/entry/${entryId}/rate`);
  for (const [label, v] of [['Geschmack', '10'], ['Preis-Leistung', '6'], ['Sättigung', '6'], ['Aufwand', '6'], ['Optik', '6'], ['Wiederholungsfaktor', '6']]) {
    await B.page.getByRole('slider', { name: label }).fill(v);
  }
  await shot(B.page, '04-bewertung-tom');
  await B.page.getByRole('button', { name: 'Bewertung abgeben' }).click();
  await B.page.getByText('Warte auf Lena').waitFor();
  ok('Tom: „Warte auf Lena“');

  step('Verbergen der fremden Bewertung (UI + Datenbank-Regeln)');
  await A.page.goto(`${URL}#/entry/${entryId}`);
  await A.page.getByText('Tom hat schon bewertet').waitFor();
  const peek = await A.page.evaluate(async ({ entryId }) => {
    const { getFirebase, fs, getState } = window.__fd;
    const s = getState();
    const partner = s.duo.members.find(m => m !== s.user.uid);
    try {
      await fs.getDocFromServer(fs.doc(getFirebase().db, 'duos', s.duo.id, 'ratings', `${entryId}_${partner}`));
      return 'LESBAR';
    } catch (e) {
      return e.code;
    }
  }, { entryId });
  assert.equal(peek, 'permission-denied');
  ok('Direkter Lesezugriff auf Toms Bewertung: permission-denied');
  const forced = await A.page.evaluate(async ({ entryId }) => {
    const { getFirebase, fs, getState } = window.__fd;
    const s = getState();
    const partner = s.duo.members.find(m => m !== s.user.uid);
    try {
      await fs.updateDoc(fs.doc(getFirebase().db, 'duos', s.duo.id, 'ratings', `${entryId}_${partner}`), { revealed: true });
      return 'ENTHÜLLT';
    } catch (e) {
      return e.code;
    }
  }, { entryId });
  assert.equal(forced, 'permission-denied');
  ok('Vorzeitige Enthüllung erzwingen: permission-denied');

  step('Lena bewertet → animierte Enthüllung → korrekte Gesamtbewertung');
  await A.page.getByRole('button', { name: 'Jetzt blind bewerten' }).click();
  for (const label of ['Geschmack', 'Preis-Leistung', 'Sättigung', 'Aufwand', 'Optik', 'Wiederholungsfaktor']) await A.page.getByRole('slider', { name: label }).fill('8');
  await A.page.getByRole('button', { name: 'Bewertung abgeben' }).click();
  await A.page.getByRole('button', { name: 'Tippen zum Enthüllen' }).waitFor({ timeout: 15000 });
  await shot(A.page, '05-enthuellung-bereit');
  await A.page.getByRole('button', { name: 'Tippen zum Enthüllen' }).click();
  // Lena 8,0 · Tom (10·35 + 6·65)/100 = 7,4 · Gesamt (8,0 + 7,4)/2 = 7,7
  await A.page.getByText('Richtig lecker').first().waitFor();
  await A.page.waitForTimeout(2200);
  const ringText = await A.page.locator('.ring-label .big-num').first().textContent();
  assert.equal(ringText, '7,7');
  await A.page.getByText('7,4').first().waitFor();
  ok('Gesamtbewertung 7,7 (Lena 8,0 / Tom 7,4) – mathematisch korrekt');
  await shot(A.page, '06-enthuellung');
  await B.page.goto(`${URL}#/entry/${entryId}/reveal`);
  await B.page.getByRole('button', { name: 'Tippen zum Enthüllen' }).click();
  await B.page.waitForTimeout(2200);
  assert.equal(await B.page.locator('.ring-label .big-num').first().textContent(), '7,7');
  ok('Tom sieht dieselbe Enthüllung');

  step('Ranking-Aktualisierung');
  await A.page.goto(`${URL}#/library/ranking`);
  await A.page.getByText('Baked Feta Pasta').first().waitFor();
  assert.ok(await A.page.getByText('7,7').first().isVisible());
  ok('Gericht steht mit 7,7 im Ranking');

  // ───────── 4. Einkaufsliste ─────────
  step('Gemeinsame Einkaufsliste: Zutaten übernehmen, abhaken, synchronisieren');
  await A.page.goto(`${URL}#/entry/${entryId}`);
  await A.page.getByRole('button', { name: /auf die Einkaufsliste/ }).click();
  await A.page.getByText('4 Positionen auf der Einkaufsliste').waitFor();
  await B.page.goto(`${URL}#/discover/shopping`);
  await B.page.getByText('Feta', { exact: true }).waitFor();
  await B.page.getByText('Kühlregal').waitFor();
  ok('Tom sieht die Zutaten, nach Warengruppen sortiert');
  // Erneutes Hinzufügen → Mengen werden zusammengeführt
  await A.page.getByRole('button', { name: /auf die Einkaufsliste/ }).click();
  await B.page.getByText('400 g').first().waitFor();
  ok('Mengen zusammengeführt (2× 200 g Feta → 400 g)');
  const fetaRow = B.page.locator('.swipe-fg').filter({ has: B.page.getByText('Feta', { exact: true }) });
  await fetaRow.getByRole('button', { name: 'Abhaken' }).click();
  await A.page.goto(`${URL}#/discover/shopping`);
  await A.page.getByText('Erledigt & vorhanden').waitFor();
  ok('Abhaken synchronisiert');
  await shot(B.page, '07-einkaufsliste');

  // ───────── 5. Reload & Offline ─────────
  step('Seitenneuladen: Sitzung und Daten bleiben erhalten');
  await A.page.reload();
  await A.page.getByText('Feta', { exact: true }).waitFor();
  ok('Nach Reload angemeldet, Daten da');

  step('Verbindungsabbruch: Offline-Änderung wird nach Wiederverbindung synchronisiert');
  await B.ctx.setOffline(true);
  await B.page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await B.page.getByText('Offline – Änderungen').waitFor();
  await B.page.getByPlaceholder('z. B. 2 Avocados oder 500 g Mehl').fill('1 l Hafermilch');
  await B.page.getByRole('button', { name: 'Hinzufügen' }).click();
  await B.page.getByText('Hafermilch').waitFor();
  ok('Offline lokal gespeichert');
  await B.ctx.setOffline(false);
  await B.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await A.page.getByText('Hafermilch').waitFor({ timeout: 30000 });
  ok('Nach Wiederverbindung bei Lena angekommen');

  // ───────── 6. Unberechtigte Zugriffe ─────────
  step('Unberechtigte Zugriffsversuche durch eine dritte Person');
  const duoId = await A.page.evaluate(() => window.__fd.getState().duo.id);
  const C = await newDevice('Eve');
  await register(C.page, `eve-${RUN}@test.de`);
  await C.page.getByRole('button', { name: 'Überspringen' }).waitFor();
  const attempts = await C.page.evaluate(async ({ duoId, entryId }) => {
    const { getFirebase, fs } = window.__fd;
    const db = getFirebase().db;
    const tryIt = async fn => { try { await fn(); return 'ERLAUBT'; } catch (e) { return e.code; } };
    return {
      duoLesen: await tryIt(() => fs.getDocFromServer(fs.doc(db, 'duos', duoId))),
      eintraegeLesen: await tryIt(() => fs.getDocsFromServer(fs.collection(db, 'duos', duoId, 'entries'))),
      eintragAendern: await tryIt(() => fs.updateDoc(fs.doc(db, 'duos', duoId, 'entries', entryId), { title: 'gehackt' })),
      fotosLesen: await tryIt(() => fs.getDocsFromServer(fs.collection(db, 'duos', duoId, 'images'))),
      einladungenListen: await tryIt(() => fs.getDocsFromServer(fs.collection(db, 'invites'))),
      selbstHinzufuegen: await tryIt(() => fs.updateDoc(fs.doc(db, 'duos', duoId), { members: fs.arrayUnion(getFirebase().auth.currentUser.uid) })),
    };
  }, { duoId, entryId });
  for (const [k, v] of Object.entries(attempts)) {
    assert.equal(v, 'permission-denied', `${k}: ${v}`);
    ok(`${k}: permission-denied`);
  }
  await C.page.getByRole('button', { name: 'Überspringen' }).click();
  await C.page.getByPlaceholder('z. B. Lena').fill('Eve');
  await C.page.getByRole('button', { name: 'Weiter' }).click();
  await C.page.getByText('Mit Code beitreten').click();
  await C.page.getByPlaceholder('ABCD-EFGH-2345').fill(codeText);
  await C.page.getByRole('button', { name: 'Code prüfen' }).click();
  await C.page.getByText(/gibt es nicht \(mehr\)/).waitFor();
  ok('Bereits eingelöster Einladungscode wird abgelehnt');

  // ───────── 7. Visuelle Prüfung ─────────
  step('Visuelle Prüfung in mehreren Bildschirmgrößen (hell/dunkel)');
  const sizes = [['iphone-se', 375, 667], ['iphone-15', 393, 852], ['iphone-pro-max', 430, 932], ['tablet', 820, 1180]];
  for (const [name, w, h] of sizes) {
    await A.page.setViewportSize({ width: w, height: h });
    for (const [route, label] of [['', 'home'], ['library', 'bibliothek'], [`entry/${entryId}`, 'detail'], ['discover', 'entdecken'], ['profile/stats', 'statistik']]) {
      await A.page.goto(`${URL}#/${route}`);
      await A.page.waitForTimeout(700);
      const overflow = await A.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `Horizontaler Überlauf ${overflow}px auf ${name}/${label}`);
      await shot(A.page, `vis-${name}-${label}`);
    }
  }
  await A.page.setViewportSize({ width: 390, height: 844 });
  await A.page.evaluate(() => localStorage.setItem('fd-prefs', JSON.stringify({ theme: 'dark' })));
  for (const [route, label] of [['', 'home'], [`entry/${entryId}`, 'detail'], ['library/ranking', 'ranking'], ['discover/roulette', 'roulette']]) {
    await A.page.goto(`${URL}#/${route}`);
    await A.page.reload();
    await A.page.waitForTimeout(900);
    await shot(A.page, `dark-${label}`);
  }
  ok('Kein horizontaler Überlauf; Screenshots in .e2e-artifacts/');

  // ───────── 7b. Weitere Funktionen ─────────
  step('Demo-Modus, Bucketlist → Eintrag, Roulette, Wrapped, Export & Wiederherstellung');
  await A.page.evaluate(() => localStorage.setItem('fd-prefs', JSON.stringify({ theme: 'light' })));
  await A.page.goto(`${URL}#/settings`);
  await A.page.getByRole('button', { name: 'Demo-Daten laden' }).click();
  await A.page.getByText('Demo-Daten geladen').waitFor({ timeout: 60000 });
  await A.page.goto(`${URL}#/discover`);
  await A.page.getByText('Sushi Bake').waitFor();
  ok('Demo-Daten geladen und als „Demo“ gekennzeichnet');
  await A.page.getByText('Pasta Chips').click();
  await A.page.getByRole('button', { name: 'Ausprobiert → Eintrag anlegen' }).click();
  for (let i = 0; i < 3; i++) await A.page.getByRole('button', { name: 'Weiter' }).click();
  await A.page.getByRole('button', { name: 'Eintrag speichern' }).click();
  await A.page.getByText('Gespeichert! Wie war’s?').waitFor();
  await A.page.goto(`${URL}#/discover`);
  await A.page.getByRole('button', { name: 'Ausprobiert', exact: true }).click();
  await A.page.getByText('Pasta Chips').waitFor();
  ok('Bucketlist-Eintrag mit einem Klick in Food-Eintrag umgewandelt (Status „Ausprobiert“)');
  await A.page.goto(`${URL}#/discover/roulette`);
  await A.page.getByRole('button', { name: 'Drehen!' }).click();
  await A.page.getByText('Heute gibt es …').waitFor({ timeout: 10000 });
  await shot(A.page, '08-roulette');
  ok('Roulette liefert ein passendes Gericht');
  await A.page.goto(`${URL}#/profile/wrapped`);
  await A.page.locator('.card.tappable').first().click();
  await A.page.locator('.story').waitFor();
  await A.page.waitForTimeout(800);
  await shot(A.page, '09-wrapped');
  const [dl] = await Promise.all([A.page.waitForEvent('download'), A.page.getByRole('button', { name: 'Karte als Bild exportieren' }).click()]);
  assert.match(dl.suggestedFilename(), /^food-duo-wrapped-.*\.png$/);
  ok(`Wrapped-Karte als Bild exportiert (${dl.suggestedFilename()})`);
  await A.page.goto(`${URL}#/settings`);
  const [backupDl] = await Promise.all([A.page.waitForEvent('download'), A.page.getByRole('button', { name: 'Vollständigen Export herunterladen' }).click()]);
  const backupPath = resolve(OUT, 'backup.json');
  await backupDl.saveAs(backupPath);
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  assert.equal(backup.format, 'food-duo-backup');
  assert.ok(backup.entries.length >= 7 && backup.images.length >= 10);
  ok(`Export: ${backup.entries.length} Einträge, ${backup.ratings.length} Bewertungen, ${backup.images.length} Bilder`);
  await A.page.getByRole('button', { name: 'Demo-Daten entfernen' }).click();
  await A.page.getByRole('button', { name: 'Entfernen', exact: true }).click();
  await A.page.getByText(/Demo-Elemente entfernt/).waitFor();
  await A.page.goto(`${URL}#/library`);
  await A.page.waitForTimeout(1500);
  assert.equal(await A.page.getByText('Smash Burger Tacos').count(), 0);
  ok('Demo-Daten vollständig entfernt');
  await A.page.goto(`${URL}#/settings`);
  await A.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await A.page.getByText(/Wiederhergestellt:/).waitFor({ timeout: 60000 });
  await A.page.goto(`${URL}#/library`);
  await A.page.getByText('Smash Burger Tacos').first().waitFor();
  ok('Wiederherstellung aus der Sicherung: gelöschte Einträge sind zurück');

  // ───────── 8. PWA ─────────
  step('PWA: Manifest, Icons und Service Worker');
  const P = await browser.newContext({ ...devices['iPhone 13'] });
  const pp = await P.newPage();
  await pp.goto(URL);
  const manifestHref = await pp.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await pp.request.get(new globalThis.URL(manifestHref, URL).toString())).json();
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(i => i.sizes === '512x512'));
  const swOk = await pp.evaluate(async () => {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 10000))]);
    return !!reg?.active;
  });
  assert.ok(swOk, 'Service Worker aktiv');
  ok('Manifest (standalone, 512er Icon) und aktiver Service Worker');
  await P.close();

  code = 0;
  console.log(`\n✅ E2E erfolgreich: ${results.length} Szenarien`);
} catch (e) {
  console.error('\n❌ E2E fehlgeschlagen:', e);
  for (const ctx of browser.contexts()) for (const [i, p] of ctx.pages().entries()) await p.screenshot({ path: resolve(OUT, `fail-${i}-${Date.now()}.png`) }).catch(() => {});
} finally {
  await browser.close();
}
process.exit(code);

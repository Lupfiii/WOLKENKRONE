// Erzeugt App-Icons, Favicon und iOS-Startbildschirme aus dem FOOD-DUO-Logo (eigene Grafik).
// Rendering über das vorinstallierte Chromium (Playwright). Aufruf: npm run icons
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = resolve(root, 'public');
mkdirSync(resolve(pub, 'icons'), { recursive: true });
mkdirSync(resolve(pub, 'splash'), { recursive: true });

const logo = (size, id = 'a') => `
<svg width="${size}" height="${size}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9714b"/><stop offset="1" stop-color="#b9502f"/></linearGradient>
    <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2a54f"/><stop offset="1" stop-color="#de7f2c"/></linearGradient>
    <clipPath id="${id}c"><circle cx="46" cy="64" r="31"/></clipPath>
  </defs>
  <g fill="none" stroke="#75844a" stroke-width="5" stroke-linecap="round"><path d="M50 30c-5-6 5-9 0-16"/><path d="M70 30c-5-6 5-9 0-16"/></g>
  <circle cx="46" cy="64" r="31" fill="url(#${id}l)"/>
  <circle cx="74" cy="64" r="31" fill="url(#${id}r)"/>
  <circle cx="74" cy="64" r="31" fill="#fff4e6" clip-path="url(#${id}c)"/>
  <path d="M60 56c2.2-4.6 9-3.4 9 1.6 0 4.6-6.4 8-9 10.6-2.6-2.6-9-6-9-10.6 0-5 6.8-6.2 9-1.6z" fill="#c65d3b"/>
</svg>`;

// Favicon (SVG, direkt)
writeFileSync(resolve(pub, 'favicon.svg'), logo(120, 'f').trim() + '\n');

const icon = (size, pad) => `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;
  background:radial-gradient(120% 120% at 30% 20%, #fffaf2 0%, #f6e7d3 55%, #efd8bc 100%)">${logo(Math.round(size * (1 - pad * 2)))}</body></html>`;

const splash = (w, h) => `<!doctype html><html><head><style>
  @font-face{font-family:F;src:url('file://${resolve(root, 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2')}') format('woff2');font-weight:100 900}
  body{margin:0;width:${w}px;height:${h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:radial-gradient(120% 90% at 50% 30%, #fff8ee 0%, #f4e5d2 60%, #ecd6bd 100%);font-family:F,Georgia,serif;color:#2b211b}
  .w{font-size:${Math.round(w * 0.085)}px;font-weight:700;letter-spacing:.06em;margin-top:${Math.round(w * 0.04)}px}
  .w span{color:#c65d3b}</style></head><body>${logo(Math.round(w * 0.32))}<div class="w">FOOD <span>DUO</span></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(html, w, h, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(file, await page.screenshot({ ...(file.endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : { type: 'png' }), clip: { x: 0, y: 0, width: w, height: h } }));
  console.log('✓', file.replace(root + '/', ''));
}
await shot(icon(192, 0.1), 192, 192, resolve(pub, 'icons/icon-192.png'));
await shot(icon(512, 0.1), 512, 512, resolve(pub, 'icons/icon-512.png'));
await shot(icon(512, 0.2), 512, 512, resolve(pub, 'icons/maskable-512.png'));
await shot(icon(180, 0.1), 180, 180, resolve(pub, 'icons/apple-touch-icon.png'));
for (const [w, h] of [[1290, 2796], [1179, 2556], [1170, 2532], [1284, 2778], [1125, 2436], [1206, 2622], [1320, 2868], [750, 1334]]) {
  await shot(splash(w, h), w, h, resolve(pub, `splash/splash-${w}x${h}.jpg`));
}
await browser.close();

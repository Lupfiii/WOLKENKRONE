// Erzeugt App-Icons und iOS-Startbildschirme (PNG) aus einer eigenen SVG-Gestaltung via Playwright.
//   npm run icons   -> public/icons/*
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(root, 'public/icons');
mkdirSync(out, { recursive: true });

// Icon: drei konvergierende Lichtspuren + Photon-Kern mit Prisma-Ring
const iconSvg = (pad = 0) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%">
  <defs>
    <radialGradient id="bg" cx="50%" cy="38%" r="75%">
      <stop offset="0" stop-color="#2a1670"/><stop offset="0.55" stop-color="#0d0836"/><stop offset="1" stop-color="#05041a"/>
    </radialGradient>
    <linearGradient id="prism" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="#5ff3ff"/><stop offset="0.35" stop-color="#8b6bff"/><stop offset="0.7" stop-color="#ff5fd2"/><stop offset="1" stop-color="#ffcf5a"/>
    </linearGradient>
    <linearGradient id="lane" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#bfe9ff" stop-opacity="0.9"/>
    </linearGradient>
    <radialGradient id="core" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="#c9b6ff"/><stop offset="1" stop-color="#8b6bff" stop-opacity="0"/>
    </radialGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="translate(${pad} ${pad}) scale(${(1024 - pad * 2) / 1024})">
    <g opacity="0.9">
      <path d="M512 250 L250 930 L330 930 Z" fill="url(#lane)" opacity="0.55"/>
      <path d="M512 250 L470 930 L554 930 Z" fill="url(#lane)" opacity="0.75"/>
      <path d="M512 250 L694 930 L774 930 Z" fill="url(#lane)" opacity="0.55"/>
    </g>
    <rect x="200" y="742" width="624" height="18" rx="9" fill="url(#prism)"/>
    <rect x="200" y="732" width="624" height="38" rx="19" fill="url(#prism)" filter="url(#glow)" opacity="0.9"/>
    <circle cx="512" cy="430" r="196" fill="none" stroke="url(#prism)" stroke-width="30"/>
    <circle cx="512" cy="430" r="196" fill="none" stroke="url(#prism)" stroke-width="44" filter="url(#glow)" opacity="0.8"/>
    <circle cx="512" cy="430" r="150" fill="url(#core)"/>
    <rect x="392" y="592" width="240" height="72" rx="36" fill="url(#prism)"/>
    <rect x="392" y="592" width="240" height="72" rx="36" fill="none" stroke="#ffffff" stroke-width="10" opacity="0.85"/>
  </g>
</svg>`;

const splashHtml = (w, h) => `<!doctype html><html><head><style>
html,body{margin:0;width:${w}px;height:${h}px;background:#05041a;overflow:hidden}
.bg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 30%,#2a1670 0%,#0d0836 45%,#05041a 100%)}
.icon{position:absolute;left:50%;top:40%;width:${Math.round(w * 0.36)}px;height:${Math.round(w * 0.36)}px;transform:translate(-50%,-50%);border-radius:22%;overflow:hidden;box-shadow:0 0 ${Math.round(w * 0.12)}px rgba(139,107,255,.55)}
.word{position:absolute;left:0;right:0;top:${Math.round(h * 0.58)}px;text-align:center;font:800 ${Math.round(w * 0.11)}px/1 system-ui,sans-serif;letter-spacing:.08em;
background:linear-gradient(100deg,#5ff3ff,#8b6bff 35%,#ff5fd2 68%,#ffcf5a);-webkit-background-clip:text;color:transparent}
</style></head><body><div class="bg"></div><div class="icon">${iconSvg(0)}</div><div class="word">PHOTONE</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function shot(html, w, h, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: join(out, file), omitBackground: false });
  console.log('✔', file);
}
const iconHtml = (s, pad) => `<!doctype html><html><body style="margin:0;width:${s}px;height:${s}px">${iconSvg(pad)}</body></html>`;
await shot(iconHtml(512, 0), 512, 512, 'icon-512.png');
await shot(iconHtml(192, 0), 192, 192, 'icon-192.png');
await shot(iconHtml(180, 0), 180, 180, 'apple-touch-icon.png');
await shot(iconHtml(512, 110), 512, 512, 'icon-maskable-512.png');
await shot(iconHtml(64, 0), 64, 64, 'favicon-64.png');
// iOS-Startbildschirme (Hochformat, physische Pixel)
const SPLASH = [
  [1320, 2868], [1206, 2622], [1290, 2796], [1179, 2556], [1284, 2778], [1170, 2532], [1125, 2436], [1242, 2688], [828, 1792], [750, 1334], [1242, 2208],
];
for (const [w, h] of SPLASH) await shot(splashHtml(w, h), w, h, `splash-${w}x${h}.png`);
await browser.close();

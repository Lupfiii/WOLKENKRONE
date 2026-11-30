// Erzeugt aus dist/ eine Einstiegsseite für eine gehostete Vorschau (claude.ai-Artefakt) und die Dateiliste.
// Die Seite enthält nur Kopf-/Körperinhalt (die Plattform ergänzt das Dokumentgerüst); Service Worker sind dort
// nicht verfügbar – die App läuft ohne (Offline-/Installationsfunktionen nur über GitHub Pages).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const js = /src="\.\/(assets\/index-[^"]+\.js)"/.exec(html)?.[1];
const css = /href="\.\/(assets\/index-[^"]+\.css)"/.exec(html)?.[1];
if (!js || !css) throw new Error('Einstiegsdateien im Build nicht gefunden');
const page = `<title>PHOTONE</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="theme-color" content="#05041a">
<link rel="stylesheet" href="${css}">
<style>html,body{background:#05041a;margin:0;height:100%;color-scheme:dark}#boot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#8b6bff;font:600 13px system-ui;letter-spacing:.3em}</style>
<div id="app"><div id="boot">PHOTONE</div></div>
<script type="module" src="${js}"></script>
`;
writeFileSync(join(dist, 'artifact.html'), page);

function walk(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk(dist)
  .map(p => relative(dist, p).split('\\').join('/'))
  .filter(f => !['index.html', 'artifact.html', 'sw.js'].includes(f))
  .filter(f => !/^icons\/splash-/.test(f))
  .filter(f => !/\.woff2?$/.test(f) || /(latin|latin-ext)-wght/.test(f));
const total = files.reduce((a, f) => a + statSync(join(dist, f)).size, 0);
writeFileSync(join(dist, 'artifact-files.json'), JSON.stringify(files));
console.log(`artifact.html + ${files.length} Dateien, ${(total / 1048576).toFixed(1)} MB`);

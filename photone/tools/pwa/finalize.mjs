// Nach `vite build`: erzeugt dist/sw.js mit Precache-Liste und Versionshash, prüft Größen.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const files = walk(dist).map(p => relative(dist, p).split('\\').join('/'));
const precache = files.filter(f => {
  if (f === 'sw.js') return false;
  if (/^songs\/[^/]+\/(audio|preview)\.mp3$/.test(f)) return false; // Laufzeit-Cache (groß)
  if (/^icons\/splash-/.test(f)) return false; // nur bei der Installation benötigt
  if (/\.woff2?$/.test(f) && !/(latin|latin-ext)-wght/.test(f)) return false; // nur lateinische Schriftsubsets
  if (/\.map$/.test(f)) return false;
  return true;
});
const hash = createHash('sha256');
for (const f of precache.sort()) hash.update(f).update(readFileSync(join(dist, f)));
const version = hash.digest('hex').slice(0, 12);
// Songs-Cache-Version: ändert sich nur, wenn sich Audiodateien ändern (dann werden alte Offline-Kopien verworfen)
const songHash = createHash('sha256');
for (const f of files.filter(x => /^songs\/.+\.mp3$/.test(x)).sort()) songHash.update(f).update(readFileSync(join(dist, f)));
const songsVersion = songHash.digest('hex').slice(0, 10);
const appVersion = JSON.parse(readFileSync(join(root, 'changelog.json'), 'utf8')).versions[0].version;
const list = ['./', ...precache.filter(f => f !== 'index.html'), 'index.html'];
const sw = readFileSync(join(root, 'tools/pwa/sw-template.js'), 'utf8').replace('__VERSION__', `${appVersion}-${version}`).replace('__SONGS__', songsVersion).replace('= __PRECACHE__;', `= ${JSON.stringify(list)};`);
if (/const PRECACHE = __PRECACHE__|'__VERSION__'|__SONGS__/.test(sw)) throw new Error('sw.js: Platzhalter nicht ersetzt');
new Function(sw.replace(/self\./g, 'globalThis.')); // Syntaxprüfung
writeFileSync(join(dist, 'sw.js'), sw);

const size = fs => fs.reduce((a, f) => a + statSync(join(dist, f)).size, 0);
const mb = b => `${(b / 1024 / 1024).toFixed(2)} MB`;
const js = files.filter(f => f.endsWith('.js') && f !== 'sw.js');
console.log(`Service Worker: App ${appVersion} (${version}), Songs ${songsVersion}, ${list.length} Dateien vorab (${mb(size(precache))})`);
console.log(`JavaScript: ${js.length} Dateien, ${mb(size(js))} · Gesamt dist: ${mb(size(files))}`);
const biggest = js.map(f => [f, statSync(join(dist, f)).size]).sort((a, b) => b[1] - a[1])[0];
if (biggest && biggest[1] > 400 * 1024) console.warn(`Warnung: großes JS-Bundle ${biggest[0]} (${mb(biggest[1])})`);

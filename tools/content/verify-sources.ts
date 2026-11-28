// Automatische Quellprüfung der Fragendatenbank.
// Lädt je Frage den ersten Quellartikel (Wikipedia-Wikitext über ?action=raw, mit Weiterleitungen, Cache, Drosselung)
// und prüft, ob alle `check`-Begriffe darin vorkommen. Ergebnis: packages/content/bank/verification.ts.
// Aufruf: node --import tsx tools/content/verify-sources.ts [--only id1,id2] [--refresh]
// Hinweis: Das ist ein Quellabgleich der Schlüsselbegriffe, kein Ersatz für redaktionelles Lesen.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { EnvHttpProxyAgent, fetch as proxiedFetch } from 'undici';
import { rawBank } from '../../packages/content/bank/packs.js';
import { bankQuestionSchema, type Verification } from '../../packages/content/bank/schema.js';

const args = process.argv.slice(2);
const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const refresh = args.includes('--refresh');
const cacheDir = resolve('tools/content/.cache');
mkdirSync(cacheDir, { recursive: true });
const outFile = resolve('packages/content/bank/verification.ts');
const UA = 'WolkenkroneQuizFactCheck/1.0 (quiz source verification; low volume)';

const previous: Record<string, Verification> = existsSync(outFile)
  ? JSON.parse(readFileSync(outFile, 'utf8').replace(/^[\s\S]*?= /, '').replace(/;\s*$/, '')) : {};

// Hinter einem HTTPS-Proxy (Cloud-Sandbox, CI) muss fetch den Proxy aus der Umgebung nutzen.
const dispatcher = new EnvHttpProxyAgent();
let lastFetch = 0;
async function fetchRaw(url: string, depth = 0): Promise<string> {
  const file = resolve(cacheDir, createHash('sha1').update(url).digest('hex') + '.txt');
  if (!refresh && existsSync(file)) return readFileSync(file, 'utf8');
  let response;
  for (let attempt = 0; ; attempt++) {
    const wait = 2500 - (Date.now() - lastFetch);
    if (wait > 0) await new Promise(done => setTimeout(done, wait));
    lastFetch = Date.now();
    response = await proxiedFetch(`${url}?action=raw`, { headers: { 'User-Agent': UA }, dispatcher });
    if (response.status !== 429 || attempt >= 4) break;
    await new Promise(done => setTimeout(done, 15000 * (attempt + 1))); // Drosselung von Wikimedia respektieren
  }
  if (response.status === 404) throw new Error('Artikel nicht gefunden');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  const redirect = /^#(?:REDIRECT|WEITERLEITUNG)\s*\[\[([^\]|#]+)/i.exec(text.trim());
  if (redirect && depth < 3) {
    const base = url.slice(0, url.indexOf('/wiki/') + 6);
    const target = await fetchRaw(base + encodeURIComponent(redirect[1].trim().replace(/ /g, '_')), depth + 1);
    writeFileSync(file, target);
    return target;
  }
  writeFileSync(file, text);
  return text;
}

const normalize = (text: string) => text.toLowerCase()
  .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, ' ')
  .replace(/\{\{(?:formatnum|zahl|fn)[:|]([^}]+)\}\}/gi, '$1')
  .replace(/(\d)[.,' ](?=\d{3}(?!\d))/g, '$1')
  .replace(/['[\]{}|=]/g, ' ')
  .replace(/\s+/g, ' ');

const result: Record<string, Verification> = { ...previous };
let ok = 0, failed = 0, invalid = 0;
const today = new Date().toISOString().slice(0, 10);
for (const raw of rawBank) {
  const parsed = bankQuestionSchema.safeParse(raw);
  const id = (raw as { id?: string }).id ?? '?';
  if (only && !only.has(id)) continue;
  if (!parsed.success) { invalid++; result[id] = { checkedAt: today, ok: false, error: `Schema: ${parsed.error.issues[0]?.message}` }; console.log(`✖ ${id}: Schemafehler ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`); continue; }
  const question = parsed.data;
  const source = question.sources[0].url;
  try {
    const text = normalize(await fetchRaw(source));
    const missing = question.check.filter(term => !text.includes(normalize(term).trim()));
    result[id] = missing.length ? { checkedAt: today, ok: false, missing } : { checkedAt: today, ok: true };
    if (missing.length) { failed++; console.log(`✖ ${id}: fehlt in ${source}: ${missing.join(', ')}`); } else ok++;
  } catch (error) {
    failed++;
    result[id] = { checkedAt: today, ok: false, error: (error as Error).message };
    console.log(`✖ ${id}: ${source} → ${(error as Error).message}`);
  }
}
const ids = new Set(rawBank.map(item => (item as { id: string }).id));
const sorted = Object.fromEntries(Object.entries(result).filter(([id]) => ids.has(id)).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(outFile, `// Automatisch erzeugt von tools/content/verify-sources.ts – nicht von Hand bearbeiten.\nimport type { Verification } from './schema.js';\n\nexport const verification: Record<string, Verification> = ${JSON.stringify(sorted, null, 1)};\n`);
console.log(`Quellprüfung: ${ok} bestanden, ${failed} nicht bestanden, ${invalid} ungültig (geprüft ${ok + failed + invalid}).`);

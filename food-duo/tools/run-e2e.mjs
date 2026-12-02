// Baut die App im Emulator-Modus, startet `vite preview` und führt die Playwright-E2E-Tests aus.
// Wird von `npm run test:e2e` innerhalb von `firebase emulators:exec` aufgerufen.
import { spawn, execSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
execSync('npx vite build --mode emulator --outDir dist-e2e', { cwd: root, stdio: 'inherit' });
const preview = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', 'dist-e2e', '--port', '4181', '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
let code = 1;
try {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch('http://127.0.0.1:4181/');
      if (r.ok) break;
    } catch { /* noch nicht bereit */ }
    await new Promise(r => setTimeout(r, 200));
  }
  code = await new Promise(res => {
    const t = spawn(process.execPath, [resolve(root, 'tests/e2e/duo.e2e.mjs')], { cwd: root, stdio: 'inherit', env: { ...process.env, E2E_URL: 'http://127.0.0.1:4181/' } });
    t.on('exit', c => res(c ?? 1));
  });
} finally {
  preview.kill();
}
process.exit(code);

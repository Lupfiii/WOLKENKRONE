import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_VERSION, CHANGELOG, compareSemver, unseenEntries, validateChangelog } from '../src/core/version';

describe('Versionierung & Changelog (dauerhafte Entwicklungsregel)', () => {
  it('Changelog ist gültig: SemVer, absteigend, Datum, nicht leer', () => {
    expect(validateChangelog(CHANGELOG)).toEqual([]);
  });

  it('package.json-Version entspricht dem neuesten Changelog-Eintrag', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe(APP_VERSION);
  });

  it('Semver-Vergleich und ungesehene Einträge', () => {
    expect(compareSemver('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('2.0.10', '2.0.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(unseenEntries(APP_VERSION)).toEqual([]);
    expect(unseenEntries('1.0.0').map(e => e.version)).toEqual(CHANGELOG.filter(e => e.version !== '1.0.0').map(e => e.version));
    expect(unseenEntries(null)).toHaveLength(1);
  });

  it('Version 2.0.0 (Music Engine & Rhythm Gameplay 2.0) ist vollständig hinterlegt', () => {
    const e = CHANGELOG.find(x => x.version === '2.0.0')!;
    expect(e.name).toMatch(/Music Engine/);
    for (const k of ['features', 'gameplay', 'songs', 'graphics', 'performance', 'fixes'] as const) expect(e.sections[k]?.length).toBeGreaterThan(0);
  });
});

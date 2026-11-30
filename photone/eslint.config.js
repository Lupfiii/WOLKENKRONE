// PHOTONE – eigene Lint-Konfiguration (ESLint sucht ab v10 die Konfiguration vom Verzeichnis der Datei aus).
// Wichtig: Die typescript-eslint-Konfiguration wird über das „raw plugin“ eingebunden. Der Zugriff über
// `tseslint.configs.*` würde dieses Verzeichnis als tsconfigRootDir-Kandidat registrieren und dadurch den
// Lint des übergeordneten WOLKENKRONE-Projekts im selben ESLint-Lauf brechen.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tsRaw from '@typescript-eslint/eslint-plugin/use-at-your-own-risk/raw-plugin';
import globals from 'globals';

const here = import.meta.dirname;
const tsRecommended = (tsRaw.default ?? tsRaw).flatConfigs['flat/recommended'];

export default defineConfig(
  globalIgnores(['dist/**', 'node_modules/**', '.e2e/**', 'tools/music/.out/**', 'public/**']),
  js.configs.recommended,
  ...tsRecommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node }, parserOptions: { tsconfigRootDir: here } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);

/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Relative Basis: derselbe Build läuft lokal, im LAN und unter einem Unterpfad (z. B. GitHub Pages /WOLKENKRONE/photone/).
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: {
    outDir: 'dist',
    target: ['es2022', 'safari16'],
    assetsInlineLimit: 0,
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
  server: { host: true, port: 5180 },
  preview: { host: true, port: 4180 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

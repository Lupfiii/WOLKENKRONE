import { defineConfig } from 'vite';

// Multi-Page-Build: eigene Einstiege je Rolle → Code-Splitting und Direktaufrufe (/tv/, /admin/, /play/) ohne Server-Rewrite.
// Relative Basis ('./') → derselbe Build läuft unter https://lupfiii.github.io/WOLKENKRONE/, lokal und im LAN.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist/web',
    target: 'es2022',
    // Keine Base64-Einbettung: Sprites bleiben einzeln cachebar, JS/CSS bleiben schlank.
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { index: 'index.html', tv: 'tv/index.html', admin: 'admin/index.html', play: 'play/index.html', notFound: '404.html' },
      output: {
        manualChunks: id => {
          if (id.includes('node_modules/three/')) return 'three';
          if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) return 'firebase';
          if (id.includes('node_modules/react')) return 'react';
          return undefined;
        },
      },
    },
  },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
});

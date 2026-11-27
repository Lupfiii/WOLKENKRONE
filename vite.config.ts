import { defineConfig } from 'vite';

export default defineConfig({
  build: { outDir: 'dist/web' },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    fs: {
      // Keep Vite's default exclusions alongside private local show data.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/.nexus-test-*/**', '**/.npm-cache/**'],
    },
    proxy: {
      '/health': 'http://127.0.0.1:3000',
      '/socket.io': { target: 'http://127.0.0.1:3000', ws: true },
    },
  },
});

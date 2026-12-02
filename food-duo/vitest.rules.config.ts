import { defineConfig } from 'vitest/config';

// Security-Rules-Tests gegen den Firestore-Emulator (über `npm run test:rules`).
export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});

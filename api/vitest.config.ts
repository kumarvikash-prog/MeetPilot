import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    // db.test.ts requires migrations to be applied first; smoke tests run always
    include: ['tests/**/*.test.ts'],
    // Allow longer timeout for Neon cold-start (D25)
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});

import { defineConfig } from 'vitest/config';

// Unit tests only — no live DB required, so this stays the fast default
// `npm test` run. DB-touching tests live under test/integration and run via
// `npm run test:integration` (see vitest.integration.config.ts).
export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    exclude: ['**/node_modules/**', 'test/integration/**', 'dist/**'],
  },
});

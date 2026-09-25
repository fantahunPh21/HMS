import { defineConfig } from 'vitest/config';

// Integration tests — require a real, reachable Postgres via DATABASE_URL
// (migrated fresh by globalSetup below). Run separately from the unit suite
// so local `npm test` never depends on a live DB. See guide Section 9.
export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    globalSetup: ['./test/integration/globalSetup.ts'],
    setupFiles: ['./vitest.setup.ts'],
    // Integration tests share one migrated DB and a seeded staff row —
    // run them sequentially to avoid cross-test interference.
    fileParallelism: false,
  },
});

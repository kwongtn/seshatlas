import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'server',
    include: ['src/**/*.test.ts'],
    testTimeout: 20_000,
    // the facade's test hooks (docs/handoffs/m11-contracts.md 4.3): a transaction body that lets the event loop turn
    // fails with TX_YIELDED; one held for 10 s fails with TX_HELD_TOO_LONG instead of hanging the suite
    env: {
      SESHATLAS_TX_STRICT: '1',
      SESHATLAS_TX_FAIL_MS: '10000',
      // this project is SQLite: a developer's PostgreSQL settings must not reach db/backend.ts (empty counts as unset)
      SESHATLAS_DATABASE_URL: '',
      SESHATLAS_DATABASE_URL_FILE: '',
    },
  },
});

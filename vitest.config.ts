import { defineConfig } from 'vitest/config';

// Each workspace package that has tests contributes a project; packages add their own vitest.config.ts.
export default defineConfig({
  test: { projects: ['apps/*', 'packages/*', 'scripts'] },
});

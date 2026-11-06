import { defineConfig } from 'drizzle-kit';

// `corepack pnpm --filter @seshatlas/server exec drizzle-kit generate` after editing src/db/schema.ts.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
});

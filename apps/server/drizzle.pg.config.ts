import { defineConfig } from 'drizzle-kit';

// The PostgreSQL twin of drizzle.config.ts (ADR-0139). Do not run it alone: `corepack pnpm db:generate` (repository root)
// generates the SQLite migration, regenerates src/db/schema.pg.ts and writes the matching migration here.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.pg.ts',
  out: './drizzle-pg',
});

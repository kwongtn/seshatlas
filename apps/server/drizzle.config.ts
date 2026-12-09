import { defineConfig } from 'drizzle-kit';

// `corepack pnpm db:generate` after editing src/db/schema.sqlite.ts (the hand-written schema; schema.ts and schema.pg.ts are
// generated from it, ADR-0139 and ADR-0146). Never point this at schema.ts: that is the backend switch.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.sqlite.ts',
  out: './drizzle',
});

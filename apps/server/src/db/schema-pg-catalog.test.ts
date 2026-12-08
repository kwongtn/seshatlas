// The PostgreSQL baseline migration builds the tables the SQLite migrations build, and the generated tables map values
// both ways (ADR-0139). Needs a PostgreSQL 19 server: skipped unless SESHATLAS_TEST_DATABASE_URL is set; it creates its
// own scratch database there and drops it. The same proof runs by hand: `tsx scripts/pg-parity.ts <url>`.
import { describe, expect, it } from 'vitest';
import { runParity } from '../../scripts/pg-parity.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;

describe.skipIf(!url)('PostgreSQL baseline migration (SESHATLAS_TEST_DATABASE_URL)', () => {
  it('matches the SQLite catalog and round-trips one row per table', async () => {
    const r = await runParity(url as string);
    expect(r.server).toMatch(/^19\./);
    // Left out on purpose: the migrations table and the FTS5 search tables (PostgreSQL search tables come in M11.2).
    expect(r.excluded).toEqual([
      '__drizzle_migrations',
      'entities_fts',
      'entities_fts_config',
      'entities_fts_content',
      'entities_fts_data',
      'entities_fts_docsize',
      'entities_fts_idx',
      'readings_fts',
      'readings_fts_config',
      'readings_fts_content',
      'readings_fts_data',
      'readings_fts_docsize',
      'readings_fts_idx',
      'sqlite_sequence',
    ]);
    expect(r.tables).toBeGreaterThan(35);
    expect(r.differences).toEqual([]);
    expect(r.roundTrip.problems).toEqual([]);
    expect(r.roundTrip.facts.join('\n')).toMatch(
      /readings\.seq: explicit \d+, setval, next default/,
    );
    expect(r.roundTrip.facts.join('\n')).toMatch(
      /entities: \d+ nullable columns stored as SQL NULL/,
    );
  }, 120_000);
});

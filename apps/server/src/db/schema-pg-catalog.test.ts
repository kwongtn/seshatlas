// The PostgreSQL migrations build the tables the SQLite migrations build, and the generated tables map values both ways
// (ADR-0139); the search tables are PostgreSQL's own (ADR-0140, ADR-0150). Needs a PostgreSQL 19 server: skipped unless
// SESHATLAS_TEST_DATABASE_URL is set; it creates its own scratch databases there and drops them. The same proof runs by
// hand: `tsx scripts/pg-parity.ts <url>`.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PG_MIGRATIONS, runParity, withScratchDatabase } from '../../scripts/pg-parity.js';
import { migratePg } from './migrate-pg.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;

const text = { type: 'text', notNull: true, default: null, identity: null };
const searchTable = (columns: string[]) => ({
  columns: Object.fromEntries([
    ['seq', { type: 'bigint', notNull: true, default: null, identity: null }],
    ...columns.map((c) => [c, text]),
  ]),
  order: ['seq', ...columns],
  pk: ['seq'],
  fks: [],
  indexes: [expect.stringMatching(/_doc_trgm \(doc\)$/)],
});

describe.skipIf(!url)('PostgreSQL migrations (SESHATLAS_TEST_DATABASE_URL)', () => {
  let r: Awaited<ReturnType<typeof runParity>>;
  beforeAll(async () => {
    r = await runParity(url as string);
  }, 120_000);

  it('match the SQLite catalog and round-trip one row per table', () => {
    expect(r.server).toMatch(/^19\./);
    // Left out on purpose: the migrations table and the FTS5 search tables, whose PostgreSQL side is below.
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
  });

  it('build the search tables of ADR-0140: the FTS5 columns plus doc, keyed by seq, a pg_trgm GIN index on doc', () => {
    expect(r.pgExcluded).toEqual(['entities_search', 'readings_search']);
    expect(r.pgOnly.tables).toEqual({
      readings_search: searchTable([
        'question',
        'context_notes',
        'tags',
        'cards',
        'interpretations',
        'entities',
        'doc',
      ]),
      entities_search: searchTable(['name', 'aliases', 'summary', 'stories', 'doc']),
    });
    expect(r.pgOnly.indexes).toEqual([
      'CREATE INDEX entities_search_doc_trgm ON public.entities_search USING gin (doc gin_trgm_ops)',
      'CREATE UNIQUE INDEX entities_search_pkey ON public.entities_search USING btree (seq)',
      'CREATE INDEX readings_search_doc_trgm ON public.readings_search USING gin (doc gin_trgm_ops)',
      'CREATE UNIQUE INDEX readings_search_pkey ON public.readings_search USING btree (seq)',
    ]);
  });

  it('migratePg adds the search tables to a database at the baseline, and builds everything on a fresh one', async () => {
    // the folder as the baseline build shipped it: the journal stops at 0000_baseline
    const baseline = mkdtempSync(join(tmpdir(), 'seshatlas-pg-baseline-'));
    try {
      cpSync(PG_MIGRATIONS, baseline, { recursive: true });
      const journal = join(baseline, 'meta/_journal.json');
      const j = JSON.parse(readFileSync(journal, 'utf8'));
      j.entries = j.entries.slice(0, 1);
      writeFileSync(journal, JSON.stringify(j));
      const searchTables = async (pool: { query: (q: string) => Promise<{ rows: unknown[] }> }) =>
        (
          await pool.query(
            `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%\\_search' ORDER BY 1`,
          )
        ).rows;
      await withScratchDatabase(url as string, async (pool, at) => {
        expect(await migratePg({ connectionString: at }, { dir: baseline })).toEqual({
          applied: ['0000_baseline'],
        });
        expect(await searchTables(pool)).toEqual([]);
        expect(await migratePg({ connectionString: at })).toEqual({ applied: ['0001_search'] });
        expect(await searchTables(pool)).toEqual([
          { t: 'entities_search' },
          { t: 'readings_search' },
        ]);
        expect(await migratePg({ connectionString: at })).toEqual({ applied: [] });
      });
      await withScratchDatabase(url as string, async (pool, fresh) => {
        expect(await migratePg({ connectionString: fresh })).toEqual({
          applied: ['0000_baseline', '0001_search'],
        });
        expect(await searchTables(pool)).toEqual([
          { t: 'entities_search' },
          { t: 'readings_search' },
        ]);
      });
    } finally {
      rmSync(baseline, { recursive: true, force: true });
    }
  }, 120_000);
});

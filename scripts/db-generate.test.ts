import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { BASELINE, driftProblems, pairingProblems } from './db-generate.mjs';

const PG_OUT = fileURLToPath(new URL('../apps/server/drizzle-pg', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'db-generate-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const base = { sqlite: '0002_b', pg: '0000_baseline' };

describe('db-generate pairing of the SQLite and PostgreSQL histories', () => {
  it('is in step when every SQLite migration after the baseline has a twin with the same suffix', () => {
    expect(pairingProblems(['0000_a', '0001_x', '0002_b'], ['0000_baseline'], base)).toEqual([]);
    expect(
      pairingProblems(
        ['0000_a', '0001_x', '0002_b', '0003_add_c', '0004_drop_d'],
        ['0000_baseline', '0001_add_c', '0002_drop_d'],
        base,
      ),
    ).toEqual([]);
  });

  it('names a SQLite migration without a twin, a twin without SQLite, and a wrong order', () => {
    expect(pairingProblems(['0002_b', '0003_add_c'], ['0000_baseline'], base)).toEqual([
      'SQLite migration 0003_add_c has no PostgreSQL twin at position 1 (expected drizzle-pg/0001_add_c.sql)',
    ]);
    expect(pairingProblems(['0002_b'], ['0000_baseline', '0001_add_c'], base)).toEqual([
      'PostgreSQL migration 0001_add_c has no SQLite twin at position 1',
    ]);
    expect(
      pairingProblems(['0002_b', '0003_c', '0004_d'], ['0000_baseline', '0001_d', '0002_c'], base),
    ).toHaveLength(4);
  });

  it('refuses a history without the baseline', () => {
    expect(pairingProblems(['0000_a'], ['0000_baseline'], base)[0]).toMatch(/has no 0002_b/);
    expect(pairingProblems(['0002_b'], ['0000_other'], base)[0]).toMatch(/must start with/);
  });

  it('the committed baseline names the real journals', () => {
    const journal = (dir: string) =>
      JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8')).entries.map(
        (e: { tag: string }) => e.tag,
      );
    expect(journal(PG_OUT)[0]).toBe(BASELINE.pg);
    expect(journal(join(PG_OUT, '../drizzle'))).toContain(BASELINE.sqlite);
  });
});

describe('db-generate drift probe (drizzle-kit against a temporary copy)', () => {
  // drizzle-kit runs as a child process: give it room under a loaded full-suite run.
  it('finds no drift in the committed drizzle-pg', () => {
    expect(driftProblems()).toEqual([]);
  }, 120_000);

  it('reports the migration drizzle-kit would write when drizzle-pg lags schema.pg.ts', () => {
    const lagging = join(tmp, 'drizzle-pg');
    cpSync(PG_OUT, lagging, { recursive: true });
    const snapshot = join(lagging, 'meta/0000_snapshot.json');
    const json = JSON.parse(readFileSync(snapshot, 'utf8'));
    delete json.tables['public.tags'];
    writeFileSync(snapshot, JSON.stringify(json));
    const problems: string[] = driftProblems({ pgOut: lagging });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/would write a new PostgreSQL migration:\n.*CREATE TABLE "tags"/s);
  }, 120_000);
});

import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import {
  BASELINE,
  driftProblems,
  PG_ONLY,
  pairingProblems,
  schemaProblems,
} from './db-generate.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const PG_OUT = join(REPO, 'apps/server/drizzle-pg');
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

  it('leaves the PostgreSQL-only migrations out of the pairing, and names one that is not listed', () => {
    const pgOnly = ['0001_search'];
    expect(pairingProblems(['0002_b'], ['0000_baseline', '0001_search'], base, pgOnly)).toEqual([]);
    expect(
      pairingProblems(
        ['0002_b', '0003_add_c'],
        ['0000_baseline', '0001_search', '0002_add_c'],
        base,
        pgOnly,
      ),
    ).toEqual([]);
    expect(
      pairingProblems(['0002_b', '0003_add_c'], ['0000_baseline', '0001_search'], base, pgOnly),
    ).toEqual([
      'SQLite migration 0003_add_c has no PostgreSQL twin at position 1 (expected drizzle-pg/0002_add_c.sql)',
    ]);
    expect(pairingProblems(['0002_b'], ['0000_baseline', '0001_search'], base, [])).toEqual([
      'PostgreSQL migration 0001_search has no SQLite twin at position 1',
    ]);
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
    for (const tag of PG_ONLY) expect(journal(PG_OUT)).toContain(tag);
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
    const newest = readdirSync(join(lagging, 'meta'))
      .filter((f) => f.endsWith('_snapshot.json'))
      .sort()
      .at(-1) as string; // drizzle-kit compares the schema with the newest snapshot
    const snapshot = join(lagging, 'meta', newest);
    const json = JSON.parse(readFileSync(snapshot, 'utf8'));
    delete json.tables['public.tags'];
    writeFileSync(snapshot, JSON.stringify(json));
    const problems: string[] = driftProblems({ pgOut: lagging });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/would write a new PostgreSQL migration:\n.*CREATE TABLE "tags"/s);
  }, 120_000);
});

describe('db-generate generated schema files (schema.pg.ts and the backend switch schema.ts)', () => {
  const dir = 'apps/server/src/db';
  /** A repository of three files: copies of the committed schema.sqlite.ts, schema.pg.ts and schema.ts. */
  const copy = () => {
    const root = mkdtempSync(join(tmp, 'root-'));
    mkdirSync(join(root, dir), { recursive: true });
    for (const name of ['schema.sqlite.ts', 'schema.pg.ts', 'schema.ts'])
      cpSync(join(REPO, dir, name), join(root, dir, name));
    return root;
  };
  const append = (root: string, name: string, text: string) =>
    writeFileSync(join(root, dir, name), readFileSync(join(root, dir, name), 'utf8') + text);

  it('are in step in the committed repository and in a copy of it', () => {
    expect(schemaProblems()).toEqual([]);
    expect(schemaProblems(copy())).toEqual([]);
  });

  it('name the switch when it is edited by hand', () => {
    const root = copy();
    append(root, 'schema.ts', '// edited by hand\n');
    expect(schemaProblems(root)).toEqual([
      `${dir}/schema.ts is stale (run: corepack pnpm schemas:pg --check for the diff)`,
    ]);
  });

  it('name the PostgreSQL twin when it is edited by hand', () => {
    const root = copy();
    append(root, 'schema.pg.ts', '// edited by hand\n');
    expect(schemaProblems(root)).toEqual([
      `${dir}/schema.pg.ts is stale (run: corepack pnpm schemas:pg --check for the diff)`,
    ]);
  });

  it('name both when a table is added to schema.sqlite.ts without regenerating', () => {
    const root = copy();
    append(
      root,
      'schema.sqlite.ts',
      "\nexport const extras = sqliteTable('extras', { id: text('id').primaryKey() });\n",
    );
    expect(schemaProblems(root).map((p) => p.split(' ')[0])).toEqual([
      `${dir}/schema.pg.ts`,
      `${dir}/schema.ts`,
    ]);
  });

  it('name an export the switch cannot classify', () => {
    const root = copy();
    append(root, 'schema.sqlite.ts', '\nexport const ALIAS = users;\n');
    const problems: string[] = schemaProblems(root);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(
      /schema\.sqlite\.ts cannot be generated:\n.*export ALIAS is neither/s,
    );
  });

  it('name a missing generated file', () => {
    const root = copy();
    rmSync(join(root, dir, 'schema.ts'));
    expect(schemaProblems(root)).toHaveLength(1);
  });
});

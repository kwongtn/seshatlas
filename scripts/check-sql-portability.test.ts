import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { check, PATTERNS, scan } from './check-sql-portability.mjs';

type Baseline = {
  adapters?: { file: string; patterns: string[]; reason: string }[];
  entries?: { file: string; pattern: string; max: number; reason: string }[];
};

function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'sqlport-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}
const SRC = 'apps/server/src/x.ts';
const reason = 'a sentence that says why this cannot be portable yet';

describe('SQL portability guard', () => {
  it('catches the sample line of every pattern', () => {
    for (const p of PATTERNS as { id: string; sample: string; only?: RegExp }[]) {
      const path = p.only ? 'apps/server/src/db/schema.ts' : SRC;
      const counts = scan(tree({ [path]: p.sample }));
      expect([...counts.keys()], p.id).toContain(`${path}\t${p.id}`);
    }
  });

  it('fails on a new SQLite-only construct and says how to fix or justify it', () => {
    const root = tree({
      'apps/server/drizzle/0012_new.sql': 'CREATE VIRTUAL TABLE `t_fts` USING fts5(a);',
    });
    const { problems } = check(root, {});
    expect(problems.join('\n')).toMatch(/0012_new\.sql: fts-table x3 \(baseline allows 0\)/);
    expect(problems.join('\n')).toMatch(
      /fix: .*\n.*or justify: in scripts\/sql-portability-baseline\.json/,
    );
    expect(problems.join('\n')).toContain('"max": 3');
  });

  it('allows up to the baseline, notes a lower count, fails above', () => {
    const root = tree({ [SRC]: "a(sql`json_extract(a, '$.x')`);\nb(sql`json_each(c)`);" });
    const base = (max: number): Baseline => ({
      entries: [{ file: SRC, pattern: 'json-fn', max, reason }],
    });
    expect(check(root, base(2))).toMatchObject({ problems: [], notes: [] });
    expect(check(root, base(3)).notes[0]).toMatch(/down to 2; lower "max".*from 3 to 2/);
    expect(check(root, base(1)).problems[0]).toMatch(/json-fn x2 \(baseline allows 1\)/);
  });

  it('exempts adapter modules and ignores the informational patterns', () => {
    const root = tree({
      [SRC]:
        "client.pragma('journal_mode = WAL');\nconst r = db.select().from(t).get();\ndb.transaction((tx) => {});",
    });
    const adapter = { file: SRC, patterns: ['pragma'], reason };
    expect(check(root, { adapters: [adapter] }).problems).toEqual([]);
    expect(check(root, {}).problems).toHaveLength(1);
    expect([...check(root, { adapters: [adapter] }).info.keys()]).toEqual([
      'sync-call',
      'sync-transaction',
    ]);
  });

  it('rejects a baseline entry without a reason or with an unknown pattern', () => {
    const root = tree({ [SRC]: 'const a = 1;' });
    const bad = check(root, {
      entries: [
        { file: SRC, pattern: 'rowid', max: 1, reason: 'todo' },
        { file: SRC, pattern: 'nope', max: 1, reason },
      ],
    });
    expect(bad.problems).toHaveLength(2);
  });

  it('skips comments, tests, test helpers and look-alikes', () => {
    const root = tree({
      [SRC]: [
        '// SELECT rowid FROM t, json_extract(a, b), PRAGMA x',
        ' * WITHOUT ROWID',
        "const h = { pragma: 'no-cache' };",
        "const m = new Date('1980-01-01T00:00:00Z');",
        'const q = { limit: 30, ...rest };',
        'const m2 = /a/.exec(text);',
        'const e = x.changes();',
        'run(sql`SELECT 1 FROM t LIMIT 5`); // MATCH in a trailing comment',
      ].join('\n'),
      'apps/server/src/x.test.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/src/mcp/testing.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/src/mcp/fixtures-a.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/src/test/harness.ts': 'db.$client.prepare("PRAGMA x");',
      'apps/server/drizzle/0013.sql': '-- WITHOUT ROWID is not used\nCREATE TABLE `a` (`id` text);',
    });
    const real = [...scan(root).keys()].filter((k) => !/sync-/.test(k));
    expect(real).toEqual([]);
  });

  it('gates PostgreSQL driver imports outside the PostgreSQL adapters, present or not', () => {
    const imports = [
      "import pg from 'pg';",
      "import type { PoolClient } from 'pg';",
      "import Cursor from 'pg-cursor';",
      "import postgres from 'postgres';",
      "import { drizzle } from 'drizzle-orm/node-postgres';",
      "import { pgTable } from 'drizzle-orm/pg-core';",
      "export { drizzle } from 'drizzle-orm/postgres-js';",
      "import 'pg';",
      "const { Pool } = await import('pg');",
    ].join('\n');
    const lookAlikes = [
      "import { openPgDb } from './db/pg.js';",
      "import { pgvector } from 'pgvector';",
      "import { schemaPg } from '../db/schema.pg.js';",
      "const s = 'from pg';",
    ].join('\n');
    const adapters = [
      'apps/server/src/db/pg.ts',
      'apps/server/src/db/migrate-pg.ts',
      'apps/server/src/db/pg-locks.ts',
      'apps/server/src/db/pg-codecs.ts',
      'apps/server/src/db/schema.pg.ts',
      'apps/server/src/dbtool/copy/engine.ts',
    ];
    const root = tree({
      [SRC]: imports,
      'apps/server/src/y.ts': lookAlikes,
      ...Object.fromEntries(adapters.map((f) => [f, imports])),
    });
    expect(scan(root).get(`${SRC}\tpg-driver-import`)).toBe(9);
    expect(scan(root).has('apps/server/src/y.ts\tpg-driver-import')).toBe(false);
    const { problems, notes } = check(root, {});
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(
      /^apps\/server\/src\/x\.ts: pg-driver-import x9 \(baseline allows 0\)/,
    );
    expect(notes).toEqual([]);
    // the allowlist is on the pattern: adapters that do not exist yet need no baseline line and print no note
    expect(check(tree({ [SRC]: 'const a = 1;' }), {})).toMatchObject({ problems: [], notes: [] });
  });

  it('gates ILIKE, ilike( and notIlike( apart from LIKE, which keeps like( and gains notLike(', () => {
    const root = tree({
      [SRC]: [
        "sql`SELECT id FROM people WHERE name ILIKE '%a%'`;",
        "sql`SELECT id FROM people WHERE name NOT ILIKE '%a%'`;",
        'where(ilike(people.name, q));',
        'where(notIlike(people.name, q));',
      ].join('\n'),
      'apps/server/src/y.ts': [
        "sql`SELECT id FROM people WHERE name LIKE '%a%'`;",
        'where(like(people.name, q));',
        'where(notLike(people.name, q));',
        "const s = 'I like it'; const unlike = 1; isLike(x);",
      ].join('\n'),
    });
    const counts = scan(root);
    expect(counts.get(`${SRC}\tilike`)).toBe(4);
    expect(counts.has(`${SRC}\tlike`)).toBe(false);
    expect(counts.get('apps/server/src/y.ts\tlike')).toBe(3);
    expect(counts.has('apps/server/src/y.ts\tilike')).toBe(false);
    expect(check(root, {}).problems.map((p: string) => p.split('\n')[0])).toEqual([
      'apps/server/src/x.ts: ilike x4 (baseline allows 0)',
      'apps/server/src/y.ts: like x3 (baseline allows 0)',
    ]);
  });

  it('applies the schema patterns to schema.ts or schema.sqlite.ts, never to the generated schema.pg.ts', () => {
    const body = [
      "import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';",
      "export const t = sqliteTable('t', { seq: integer('seq').primaryKey({ autoIncrement: true }), data: blob('data'),",
      "  tags: text('tags').default(sql`'[]'`) });",
    ].join('\n');
    const files = ['schema.ts', 'schema.sqlite.ts', 'schema.pg.ts'].map(
      (f) => `apps/server/src/db/${f}`,
    );
    const counts = scan(tree(Object.fromEntries(files.map((f) => [f, body]))));
    for (const f of files.slice(0, 2))
      for (const id of [
        'schema-column-type',
        'schema-default-sql',
        'driver-import',
        'autoincrement',
      ])
        expect(counts.has(`${f}\t${id}`), `${f} ${id}`).toBe(true);
    expect(counts.has(`${files[2]}\tschema-column-type`)).toBe(false);
    expect(counts.has(`${files[2]}\tschema-default-sql`)).toBe(false);
    // after the M11.0 rename the SQLite schema keeps its driver import and seq keys without a baseline line
    const renamed = tree({
      [files[1]]: [
        "import { integer, sqliteTable } from 'drizzle-orm/sqlite-core';",
        "export const t = sqliteTable('t', { seq: integer('seq').primaryKey({ autoIncrement: true }) });",
      ].join('\n'),
    });
    expect(check(renamed, {}).problems).toEqual([]);
  });

  it('passes on the real repository', () => {
    const { problems } = check(join(import.meta.dirname, '..'));
    expect(problems).toEqual([]);
  });
});

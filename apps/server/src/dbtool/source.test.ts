// Where rows come from (ADR-0145 decisions 6, 7, 8): key order checked on every read, a PostgreSQL bigint beyond 2^53
// named by table and row, and a dump file read from the key a resume continues after. Stub readers stand in for the
// PostgreSQL side; the real one is in pg.verify.test.ts (the bigint) and pg.copy.test.ts (the key order).
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type SQL, sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it } from 'vitest';
import { type Db, DbError } from '../db/exec.js';
import { openSqliteDb } from '../db/sqlite.js';
import type { Reader } from './backend.js';
import { TABLES, type TableSpec } from './columns.js';
import { exportDump } from './export.js';
import { fillAllTables } from './fixtures-dbtool.js';
import { type Row, readManifest } from './format.js';
import { dbBatches, dumpBatches, lines } from './source.js';

const MARKER = 'SECRET-MARKER';
const pg = new PgDialect();
const text = (q: SQL) => pg.sqlToQuery(q).sql;

const table = (kind: 'text' | 'int'): TableSpec => ({
  name: 't',
  columns: [
    { name: 'id', kind: 'text', notNull: true, pk: 1, identity: false },
    { name: 'n', kind, notNull: true, pk: 0, identity: false },
  ],
  key: ['id'],
  parents: [],
  selfReference: false,
});
const drain = async (g: AsyncGenerator<Row[]>) => {
  const all: Row[][] = [];
  for await (const batch of g) all.push(batch);
  return all;
};
const reader = (rawRows: (q: SQL) => Promise<unknown[]>): Reader => ({
  kind: 'pg',
  rawRows: rawRows as Reader['rawRows'],
  rawRow: async () => undefined,
});

describe('key order', () => {
  it('stops a read whose rows are not in byte order of the key, naming the row and not the key', async () => {
    // what a database with a linguistic collation hands over: "b" before "a"
    const out = reader(async () => [
      { id: `b-${MARKER}`, n: 'x' },
      { id: `a-${MARKER}`, n: 'x' },
    ]);
    const err = await drain(dbBatches(out, table('text'))).catch((e: Error) => e);
    expect(err).toMatchObject({ code: 'KEY_ORDER' });
    expect((err as Error).message).toMatch(/^t: row 2 does not come after the row before it/);
    expect((err as Error).message).not.toContain(MARKER);
  });

  it('collects the problem instead of stopping when the caller only reports (the fitness scan)', async () => {
    const found: string[] = [];
    const out = reader(async () => [
      { id: 'b', n: 'x' },
      { id: 'a', n: 'x' },
    ]);
    await drain(dbBatches(out, table('text'), { report: (p) => found.push(p) }));
    expect(found).toHaveLength(1);
  });
});

describe('a PostgreSQL bigint beyond 2^53', () => {
  const refused = (code: string) =>
    new DbError({ kind: 'other', code, backend: 'pg', message: 'refused' });

  it('is named by table and row, without the value, after the driver refused the whole result', async () => {
    const queries: string[] = [];
    const out = reader(async (q) => {
      queries.push(text(q));
      if (!text(q).includes('__t')) throw refused('INT8_RANGE');
      return [
        { id: 'a', n__t: '41' },
        { id: 'b', n__t: '9007199254740993' },
      ];
    });
    const err = await drain(dbBatches(out, table('int'))).catch((e: Error) => e);
    expect(err).toMatchObject({ code: 'UNFIT' });
    expect((err as Error).message).toMatch(/^t row 2 in key order \(id b\): n is not an integer/);
    expect((err as Error).message).not.toMatch(/9007199254740/);
    // the second read casts the integers to text under another name, and still orders by the column itself
    expect(queries).toHaveLength(2);
    expect(queries[1]).toContain('CAST("n" AS text) AS "n__t"');
    expect(queries[1]).toContain('ORDER BY "id"');
  });

  it('reads a batch with safe values normally after the second look, and lets other errors through', async () => {
    const out = reader(async (q) => {
      if (!text(q).includes('__t')) throw refused('INT8_RANGE');
      return [{ id: 'a', n__t: '41' }];
    });
    expect(await drain(dbBatches(out, table('int')))).toEqual([[['a', 41]]]);
    const broken = reader(async () => {
      throw refused('08006');
    });
    await expect(drain(dbBatches(broken, table('int')))).rejects.toMatchObject({ code: '08006' });
  });

  it('stops a collecting scan at a row whose key is unfit, because the next page cannot be asked for', async () => {
    const found: string[] = [];
    const out = reader(async () => [
      { id: 'a', n: 1 },
      { id: `b\0${MARKER}`, n: 2 },
    ]);
    const batches = await drain(
      dbBatches(out, table('int'), { size: 2, report: (p) => found.push(p) }),
    );
    expect(batches).toHaveLength(1);
    expect(found.join('\n')).toMatch(/t row 2 in key order .*: id holds a NUL/);
    expect(found.join('\n')).toMatch(
      /the scan of this table stops after row 2, whose key is unfit/,
    );
    expect(found.join('\n')).not.toContain(MARKER);
  });
});

describe('a key that holds NULL (review R-dbtool S1)', () => {
  // SQLite lets a composite primary key hold NULL; the spec of such a table would say notNull false for its key columns
  const loose: TableSpec = {
    name: 'loose',
    columns: [
      { name: 'a', kind: 'text', notNull: false, pk: 1, identity: false },
      { name: 'b', kind: 'text', notNull: false, pk: 2, identity: false },
    ],
    key: ['a', 'b'],
    parents: [],
    selfReference: false,
  };
  const looseDb = async () => {
    const db = await openSqliteDb(':memory:');
    await db.rawExec(sql`CREATE TABLE loose (a text, b text, PRIMARY KEY (a, b))`);
    await db.rawExec(sql`INSERT INTO loose (a, b) VALUES (NULL, '1'), (NULL, '2'), (NULL, '3')`);
    return db;
  };

  it('refuses a read whose page ends on a NULL key, instead of silently stopping there', async () => {
    const db = await looseDb();
    try {
      await expect(drain(dbBatches(db, loose, { size: 2 }))).rejects.toMatchObject({
        code: 'UNFIT',
        message: expect.stringMatching(/^loose: the scan of this table stops after row 2/),
      });
    } finally {
      await db.close();
    }
  });

  it('still collects it, and stops, when the caller only reports (the fitness scan)', async () => {
    const db = await looseDb();
    try {
      const found: string[] = [];
      await drain(dbBatches(db, loose, { size: 2, report: (p) => found.push(p) }));
      expect(found).toEqual([
        expect.stringMatching(/^loose: the scan of this table stops after row 2/),
      ]);
    } finally {
      await db.close();
    }
  });
});

describe('lines of a dump file (review R-dbtool N8)', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = undefined;
  });
  const fileWith = async (content: string) => {
    dir = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
    const file = join(dir, 'some.ndjson');
    await writeFile(file, content);
    return file;
  };
  const all = async (g: AsyncGenerator<string>) => {
    const out: string[] = [];
    for await (const l of g) out.push(l);
    return out;
  };

  it('returns a line that is far longer than a read chunk intact, and splits on \\n only', async () => {
    const long = `${'a'.repeat(300_000)}\u{2028}${'b'.repeat(200_000)}`;
    const file = await fileWith(`${long}\nshort\r\n\nlast`);
    expect(await all(lines(file))).toEqual([long, 'short\r', '', 'last']);
  });

  it('refuses a line over the limit while it is still being read, naming the file and showing none of it', async () => {
    const file = await fileWith(`ok\n${'secret-'.repeat(1000)}\nafter\n`);
    const seen: string[] = [];
    const err = await (async () => {
      for await (const l of lines(file, 1000)) seen.push(l);
    })().catch((e: Error) => e);
    expect(err).toMatchObject({ code: 'DUMP', message: expect.stringContaining('some.ndjson') });
    expect((err as Error).message).not.toContain('secret');
    expect(seen).toEqual(['ok']);
  });
});

describe('a dump file', () => {
  let dir: string | undefined;
  let db: Db | undefined;
  afterEach(async () => {
    await db?.close();
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = db = undefined;
  });

  it('is read from the key a resume continues after, in batches of the size asked for', async () => {
    db = await openSqliteDb(':memory:');
    await fillAllTables(db, 5);
    dir = join(await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-')), 'dump');
    await exportDump(db, dir);
    const manifest = await readManifest(join(dir, 'manifest.json'));
    const spec = TABLES.find((t) => t.name === 'tags') as TableSpec;
    const all = (await drain(dumpBatches(dir, manifest, spec))).flat();
    expect(all).toHaveLength(5);
    const rest = await drain(
      dumpBatches(dir, manifest, spec, {
        after: [all[1]?.[0] as string, all[1]?.[1] as string],
        size: 2,
      }),
    );
    expect(rest.map((b) => b.length)).toEqual([2, 1]);
    expect(rest.flat()).toEqual(all.slice(2));
  });
});

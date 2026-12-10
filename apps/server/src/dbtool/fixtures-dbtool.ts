// Test data for the dump and copy tests: `rows` rows in every table of a schema module (SQLite's or PostgreSQL's), written
// through the facade. The values are the ones `scripts/pg-parity.ts` uses for its one-row-per-table proof (its `sample` is
// not exported): text with Chinese, integers past 2^41, booleans both ways, 0.1 + 0.2, JSON whose key order is not
// sorted. No randomness.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { getTableColumns, getTableName, is, type SQL, sql } from 'drizzle-orm';
import { PgTable, getTableConfig as pgTableConfig } from 'drizzle-orm/pg-core';
import {
  SQLiteSyncDialect,
  SQLiteTable,
  getTableConfig as sqliteTableConfig,
} from 'drizzle-orm/sqlite-core';
import type { Db, Exec, TxOptions } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { PROGRESS_TABLE, sqliteSchema } from './backend.js';
import { type AnyColumn, columnKind } from './columns.js';
import { copyOrder } from './order.js';

type AnyTable = SQLiteTable | PgTable;

/** Columns that the app itself parses (the rebuild of the search index reads them): the shape it expects, not the generic document. */
const SHAPED: Record<string, unknown> = { 'readings.mentions': [] };

function sample(col: AnyColumn, table: string, n: number): unknown {
  const shaped = SHAPED[`${table}.${col.name}`];
  if (shaped !== undefined) return shaped;
  if (col.enumValues?.length) return col.enumValues[0];
  switch (columnKind(table, col)) {
    case 'text':
      return `${table}.${col.name} 灯塔 ${n}`;
    case 'int':
      return 2 ** 41 + n;
    case 'bool':
      return n % 2 === 0;
    case 'real':
      return 0.1 + 0.2;
    case 'json-text':
      return { z: n, a: ['灯塔', null, true, 1.5], nested: { y: 'x', b: [] } };
  }
}

const tablesOf = (schema: Record<string, unknown>) =>
  new Map(
    Object.values(schema)
      .filter((t): t is AnyTable => is(t, SQLiteTable) || is(t, PgTable))
      .map((t) => [getTableName(t), t]),
  );

interface ForeignKey {
  reference(): {
    columns: { name: string }[];
    foreignTable: AnyTable;
    foreignColumns: { name: string }[];
  };
}
const foreignKeysOf = (t: AnyTable): ForeignKey[] =>
  (is(t, SQLiteTable) ? sqliteTableConfig(t) : pgTableConfig(t as PgTable))
    .foreignKeys as unknown as ForeignKey[];

/**
 * Fills every table (sessions included) with `rows` rows, parents first; row i of a child points at row i of each
 * parent. `schema` is the module whose table objects are written (the SQLite one by default; give `schema.pg` for a
 * database that PostgreSQL's own builders must fill). Returns the number of rows written.
 */
export async function fillAllTables(
  db: Db,
  rows = 1,
  schema: Record<string, unknown> = sqliteSchema,
  /** Only these tables (they must have no parents): to plant a row where a copy has not been yet. */
  only?: readonly string[],
): Promise<number> {
  const tables = tablesOf(schema);
  const written = new Map<string, Record<string, unknown>[]>(); // table -> rows by column name
  let n = 0;
  let total = 0;
  for (const spec of copyOrder({ keepSessions: true })) {
    if (only && !only.includes(spec.name)) continue;
    const table = tables.get(spec.name) as AnyTable;
    const fks = foreignKeysOf(table);
    const out: Record<string, unknown>[] = [];
    for (let i = 0; i < rows; i++) {
      const target = new Map<string, unknown>();
      for (const f of fks) {
        const r = f.reference();
        const parent = written.get(getTableName(r.foreignTable))?.[i];
        r.columns.forEach((c, j) => {
          target.set(c.name, parent?.[r.foreignColumns[j]?.name ?? '']);
        });
      }
      const row: Record<string, unknown> = {};
      const named: Record<string, unknown> = {};
      for (const [key, col] of Object.entries(getTableColumns(table))) {
        const v = target.has(col.name) ? target.get(col.name) : sample(col, spec.name, ++n);
        row[key] = v;
        named[col.name] = v;
      }
      await db.exec(db.insert(table as never).values(row as never));
      out.push(named);
      total++;
    }
    written.set(spec.name, out);
  }
  return total;
}

const forward = <T extends object>(target: T, prop: string | symbol, receiver: unknown) => {
  const v = Reflect.get(target, prop, receiver);
  return typeof v === 'function' ? v.bind(target) : v;
};

/** A source that refuses every write: the library must only read it. */
export function readOnly<T extends Db>(db: T): T {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (
        ['exec', 'rawExec', 'tx', 'insert', 'update', 'delete', 'checkpoint'].includes(String(prop))
      )
        return () => {
          throw new Error(`the source was written to (${String(prop)})`);
        };
      return forward(target, prop, receiver);
    },
  });
}

/**
 * A database whose keyset pages after the first come back empty: the reader defect of review R-dbtool's mutation M1
 * (`raw.length <= size` in `dbBatches`), which stops every table after its first page, the same way in the copy and in
 * verify's own reads. Counts and other queries pass through.
 */
export function firstPageOnly<T extends Db>(db: T): T {
  const dialect = new SQLiteSyncDialect();
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'rawRows')
        return (q: SQL) =>
          /\bWHERE\b.* > .*\bORDER BY\b.*\bLIMIT\b/s.test(dialect.sqlToQuery(q).sql)
            ? Promise.resolve([])
            : target.rawRows(q);
      return forward(target, prop, receiver);
    },
  });
}

/**
 * A target whose `nth` write of the progress table inside a transaction throws: a process killed between a batch's rows
 * and its progress row. Whatever the batch wrote must roll back with it.
 */
export function dieAtProgress<T extends Db>(db: T, nth: number): T {
  const dialect = new SQLiteSyncDialect();
  let seen = 0;
  const watched = (tx: Exec): Exec =>
    new Proxy(tx, {
      get(target, prop, receiver) {
        if (prop === 'rawExec')
          return (q: SQL) => {
            if (dialect.sqlToQuery(q).sql.includes(PROGRESS_TABLE) && ++seen === nth)
              throw new Error('killed by the test');
            return target.rawExec(q);
          };
        return forward(target, prop, receiver);
      },
    });
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'tx')
        return <R>(fn: (tx: Exec) => Promise<R>, opts?: TxOptions) =>
          target.tx((tx) => fn(watched(tx)), opts);
      return forward(target, prop, receiver);
    },
  });
}

/**
 * Gives every attachment row of `db` the address of a real file in `folder` (`attachments/<sha[0:2]>/<sha>.webp`, the layout of
 * attachments/files.ts; the sha is the id's, so it is the same on every run): `fillAllTables` writes text that is no address, and
 * the tool checks that each row's file exists and sizes the backup by `bytes` (which is 2^41 there). Portable: runs on either backend. Returns the paths it wrote.
 */
export async function realAttachments(db: Db, folder: string): Promise<string[]> {
  const written: string[] = [];
  for (const { id } of await db.rawRows<{ id: string }>(
    sql`SELECT id FROM attachments ORDER BY id`,
  )) {
    const sha = createHash('sha256').update(id).digest('hex');
    await db.rawExec(
      sql`UPDATE attachments SET sha256 = ${sha}, ext = 'webp', bytes = ${id.length} WHERE id = ${id}`,
    );
    const file = join(folder, 'attachments', sha.slice(0, 2), `${sha}.webp`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, id);
    written.push(file);
  }
  return written;
}

/**
 * A data folder as a diary leaves it: a SQLite journal with `rows` rows in every table, and the files that its attachment rows
 * name. `plant` gets the raw handle before the journal is closed, to put in what a test needs (a refused cell, a missing migration).
 */
export async function fillFolder(
  folder: string,
  rows = 2,
  plant?: (raw: ReturnType<typeof sqliteClient>) => void,
): Promise<void> {
  await mkdir(folder, { recursive: true });
  const db = await openSqliteDb(join(folder, 'db.sqlite'));
  try {
    await fillAllTables(db, rows);
    await realAttachments(db, folder);
    plant?.(sqliteClient(db));
  } finally {
    await db.close();
  }
}

/** A plain better-sqlite3 handle on `file`, to hold a journal open or to plant and read a cell (the CLI package has no types for the driver). */
export const rawHandle = (file: string) => new Database(file);

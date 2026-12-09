// The few things the tool asks of each backend in its own SQL (ADR-0145): the live catalog, the identity sequences, the
// text order. Everything else (reading rows, inserting them, the progress table) is portable SQL through the facade.
import { sql } from 'drizzle-orm';
import { type Exec, isDbError } from '../db/exec.js';
import * as pgSchema from '../db/schema.pg.js';
// The SQLite schema module. The only import of it in dbtool: the tool never uses the backend switch (ADR-0145).
import * as sqliteSchema from '../db/schema.sqlite.js';
import type { Kind, TableSpec } from './columns.js';
import type { Backend } from './format.js';

/** What the tool reads with: the database or a transaction on it, never written (the source of a copy is only this). */
export type Reader = Pick<Exec, 'kind' | 'rawRows' | 'rawRow'>;

/** Tables of the migration tools themselves: the Drizzle journal and the copy's progress table. */
export const PROGRESS_TABLE = '_seshatlas_migrate';
const BOOKKEEPING = new Set(['__drizzle_migrations', PROGRESS_TABLE]);

/** The catalog type each neutral kind is stored as. */
export const STORAGE: Record<Backend, Record<Kind, string>> = {
  sqlite: { text: 'text', 'json-text': 'text', int: 'integer', bool: 'integer', real: 'real' },
  pg: {
    text: 'text',
    'json-text': 'text',
    int: 'bigint',
    bool: 'boolean',
    real: 'double precision',
  },
};

export interface LiveColumn {
  table: string;
  column: string;
  /** As the catalog names it, lower case. */
  type: string;
  notNull: boolean;
  pk: number;
}

export { pgSchema, sqliteSchema };

const kept = (table: string) => !BOOKKEEPING.has(table);

/** Every column of every table in the live database, except bookkeeping and (SQLite) FTS5 tables. */
export async function liveColumns(db: Reader): Promise<LiveColumn[]> {
  if (db.kind === 'pg') {
    const cols = await db.rawRows<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(sql`SELECT c.table_name, c.column_name, c.data_type, c.is_nullable
      FROM information_schema.columns c JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = current_schema() AND t.table_type = 'BASE TABLE'`);
    // pg_catalog, not information_schema.table_constraints: that view shows a constraint only to a role that owns the
    // table or holds a privilege other than SELECT on it, so a SELECT-only source role would see no primary keys at all
    const pks = await db.rawRows<{
      table_name: string;
      column_name: string;
      ordinal_position: number | string;
    }>(sql`SELECT c.relname AS table_name, a.attname AS column_name, k.ord AS ordinal_position
      FROM pg_catalog.pg_constraint con
        JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
      WHERE con.contype = 'p' AND n.nspname = current_schema()`);
    const pk = new Map(
      pks.map((p) => [`${p.table_name}.${p.column_name}`, Number(p.ordinal_position)]),
    );
    return cols
      .filter((c) => kept(c.table_name))
      .map((c) => ({
        table: c.table_name,
        column: c.column_name,
        type: c.data_type.toLowerCase(),
        notNull: c.is_nullable === 'NO',
        pk: pk.get(`${c.table_name}.${c.column_name}`) ?? 0,
      }));
  }
  const tables = await db.rawRows<{ name: string; sql: string | null }>(
    sql`SELECT name, sql FROM sqlite_master WHERE type = 'table'`,
  );
  // FTS5 virtual tables and their shadow tables (name_data, name_idx, ...) are derived search data
  const virtual = tables
    .filter((t) => /^CREATE VIRTUAL TABLE/i.test(t.sql ?? ''))
    .map((t) => t.name);
  const out: LiveColumn[] = [];
  for (const { name } of tables) {
    if (
      !kept(name) ||
      name.startsWith('sqlite_') ||
      virtual.some((v) => name === v || name.startsWith(`${v}_`))
    )
      continue;
    const cols = await db.rawRows<{ name: string; type: string; notnull: number; pk: number }>(
      sql`SELECT name, type, "notnull", pk FROM pragma_table_info(${name})`,
    );
    for (const c of cols)
      out.push({
        table: name,
        column: c.name,
        type: c.type.toLowerCase(),
        notNull: c.notnull === 1,
        pk: c.pk,
      });
  }
  return out;
}

/** Whether a base table of this name exists (the progress table is looked up before anything is created in a target). */
export async function hasTable(db: Reader, name: string): Promise<boolean> {
  const found =
    db.kind === 'pg'
      ? await db.rawRow(
          sql`SELECT 1 AS x FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ${name} AND table_type = 'BASE TABLE'`,
        )
      : await db.rawRow(
          sql`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ${name}`,
        );
  return found !== undefined;
}

const identities = (tables: readonly TableSpec[]) =>
  tables.flatMap((t) => t.columns.filter((c) => c.identity).map((c) => ({ t, c })));

/**
 * After a load: PostgreSQL moves every identity sequence past the largest value loaded (or back to 1 for an empty
 * table); SQLite needs nothing, because `sqlite_sequence` follows explicitly inserted ids (verify checks both).
 */
export async function afterLoad(db: Exec, tables: readonly TableSpec[]): Promise<void> {
  if (db.kind !== 'pg') return;
  for (const { t, c } of identities(tables)) {
    const col = sql.identifier(c.name);
    const table = sql.identifier(t.name);
    await db.rawRow(
      sql`SELECT setval(pg_get_serial_sequence(${t.name}, ${c.name}), COALESCE((SELECT max(${col}) FROM ${table}), 1), EXISTS (SELECT 1 FROM ${table}))`,
    );
  }
}

/**
 * The last value an identity sequence has handed out (0 when it has handed none). PostgreSQL: the sequence is read as
 * itself, `last_value` and `is_called` (`setval(seq, n, false)` leaves `n` to be handed out next); it needs SELECT on the
 * sequence, and a role without it fails with 42501, which the caller names. SQLite: its `sqlite_sequence` row.
 */
async function lastHandedOut(db: Reader, table: string, column: string): Promise<number> {
  if (db.kind !== 'pg')
    return Number(
      (
        await db.rawRow<{ v: number }>(
          sql`SELECT seq AS v FROM sqlite_sequence WHERE name = ${table}`,
        )
      )?.v ?? 0,
    );
  const seq = await db.rawRow<{ schema: string; name: string }>(
    sql`SELECT n.nspname AS schema, c.relname AS name FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = pg_get_serial_sequence(${table}, ${column})::regclass`,
  );
  if (!seq) return 0;
  const now = await db.rawRow<{ last: number | string; called: boolean }>(
    sql`SELECT last_value AS last, is_called AS called FROM ${sql.identifier(seq.schema)}.${sql.identifier(seq.name)}`,
  );
  return Number(now?.last) - (now?.called ? 0 : 1);
}

/** An identity sequence below the largest value of its column would hand out an id that is taken. */
export async function sequenceProblems(
  db: Reader,
  tables: readonly TableSpec[],
): Promise<string[]> {
  const problems: string[] = [];
  for (const { t, c } of identities(tables)) {
    const max = Number(
      (
        await db.rawRow<{ m: number | string | null }>(
          sql`SELECT max(${sql.identifier(c.name)}) AS m FROM ${sql.identifier(t.name)}`,
        )
      )?.m ?? 0,
    );
    let seq: number;
    try {
      seq = await lastHandedOut(db, t.name, c.name);
    } catch (e) {
      if (!isDbError(e)) throw e;
      problems.push(`${t.name}.${c.name}: cannot read the sequence (SQLSTATE ${e.code})`);
      continue;
    }
    if (seq < max)
      problems.push(
        `${t.name}.${c.name}: the sequence stands at ${seq}, below the largest value ${max}`,
      );
  }
  return problems;
}

/**
 * Rows are read and compared in key order, and that order must be byte order on both ends (ADR-0145). SQLite compares
 * text with BINARY, which is byte order. A PostgreSQL database must use the builtin provider (C, C.UTF-8 or
 * PG_UNICODE_FAST, all code point order) or the libc C locale. PostgreSQL 19 has no `lc_collate` setting, and
 * `datcollate` keeps the image's libc name under the builtin provider, so the provider decides. The database must also
 * be UTF8: the driver reads text as UTF-8 and the tool was proved on nothing else, so a SQL_ASCII (or LATIN1) database,
 * which takes any bytes unconverted, is refused too.
 */
export async function localeProblem(db: Reader): Promise<string | undefined> {
  if (db.kind !== 'pg') return undefined;
  const d = await db.rawRow<{
    provider: string;
    locale: string | null;
    libc_order: string | null;
    encoding: string;
  }>(
    sql`SELECT datlocprovider AS provider, datlocale AS locale, datcollate AS libc_order, pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = current_database()`,
  );
  if (d?.encoding !== 'UTF8')
    return 'the PostgreSQL database is not UTF8 encoded: create it with ENCODING UTF8 (scripts/pg.mjs does)';
  const ok =
    (d?.provider === 'b' && ['C', 'C.UTF-8', 'PG_UNICODE_FAST'].includes(d.locale ?? '')) ||
    (d?.provider === 'c' && ['C', 'POSIX'].includes(d.libc_order ?? ''));
  return ok
    ? undefined
    : 'the PostgreSQL database does not sort text in byte order: create it with the builtin C.UTF-8 locale (scripts/pg.mjs does)';
}

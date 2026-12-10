// Proof that the PostgreSQL baseline (drizzle-pg) builds what the SQLite migrations (drizzle) build, and that the generated
// tables map values both ways (ADR-0139). Not part of the server: a tool and the body of src/db/schema-pg-catalog.test.ts.
//
//   corepack pnpm --filter @seshatlas/server exec tsx scripts/pg-parity.ts [postgres://user:pass@host:port/db]
//
// The URL defaults to SESHATLAS_TEST_DATABASE_URL. A scratch database is created in that server and dropped at the end.
// Column order is reported, not compared: SQLite's ALTER TABLE ADD appends, the baseline follows declaration order, so a
// copy between the two must go by column name.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { eq, getTableColumns, getTableName, is } from 'drizzle-orm';
import { drizzle as liteDrizzle } from 'drizzle-orm/better-sqlite3';
import { migrate as liteMigrate } from 'drizzle-orm/better-sqlite3/migrator';
import { drizzle as pgDrizzle } from 'drizzle-orm/node-postgres';
import { migrate as pgMigrate } from 'drizzle-orm/node-postgres/migrator';
import { getTableConfig, type PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { getTableConfig as liteConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import pg from 'pg';
import { migrationsDir } from '../src/db/open.js';
import * as pgSchema from '../src/db/schema.pg.js';
import * as liteSchema from '../src/db/schema.sqlite.js';

export const PG_MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '../drizzle-pg');

/**
 * PostgreSQL tables with no SQLite twin, by design: the search tables (drizzle-pg/0001_search.sql, ADR-0140, ADR-0150),
 * whose SQLite side is the FTS5 tables left out of the SQLite catalog. Not compared; `runParity` reports their shape.
 */
export const PG_ONLY_TABLES = ['entities_search', 'readings_search'];

type ColumnInfo = {
  type: string;
  notNull: boolean;
  default: string | null;
  identity: string | null;
};
type TableInfo = {
  columns: Record<string, ColumnInfo>;
  order: string[];
  pk: string[];
  fks: string[];
  indexes: string[];
};
export type Catalog = Record<string, TableInfo>;

const normDefault = (d: string | null, type: string): string | null => {
  if (d === null) return null;
  const v = d.replace(/::[a-z ]+$/i, '').trim();
  if (type === 'boolean') return v === '1' ? 'true' : v === '0' ? 'false' : v.toLowerCase();
  return v;
};
const normPredicate = (s: string) =>
  s
    .replace(/[`"()]/g, '')
    .replace(/\b\w+\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const index = (name: string, unique: boolean, cols: string[], where: string | null) =>
  `${name}${unique ? ' unique' : ''} (${cols.join(', ')})${where ? ` where ${normPredicate(where)}` : ''}`;
const fk = (cols: string[], table: string, to: string[], onDelete: string, onUpdate: string) =>
  `(${cols.join(', ')}) -> ${table}(${to.join(', ')}) on delete ${onDelete.toLowerCase()} on update ${onUpdate.toLowerCase()}`;

/** SQLite affinity plus the Drizzle column class (booleans are INTEGER in SQLite) to the PostgreSQL type it must become. */
function expectedType(sqliteType: string, columnType: string | undefined): string {
  const t = sqliteType.toLowerCase();
  if (t === 'integer' && columnType === 'SQLiteBoolean') return 'boolean';
  if (t === 'integer' && columnType === 'SQLiteInteger') return 'bigint';
  if (t === 'real' && columnType === 'SQLiteReal') return 'double precision';
  if (t === 'text' && (columnType === 'SQLiteText' || columnType === 'SQLiteTextJson'))
    return 'text';
  return `${t} (schema.sqlite.ts says ${columnType ?? 'nothing'})`;
}

/** A SQLite database built by the real SQLite migrations, read back from its catalog. FTS5 tables are left out. */
export function sqliteCatalog(): { catalog: Catalog; excluded: string[] } {
  const kinds = new Map<string, string>();
  for (const t of Object.values(liteSchema))
    if (is(t, SQLiteTable)) {
      const cfg = liteConfig(t);
      for (const c of cfg.columns) kinds.set(`${cfg.name}.${c.name}`, c.columnType);
    }
  const client = new Database(':memory:');
  try {
    liteMigrate(liteDrizzle({ client }), { migrationsFolder: migrationsDir() });
    const all = client
      .prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name`)
      .all() as { name: string; sql: string }[];
    const virtual = all.filter((t) => /^CREATE VIRTUAL TABLE/i.test(t.sql)).map((t) => t.name);
    const excluded = all
      .filter(
        (t) =>
          t.name === '__drizzle_migrations' ||
          t.name.startsWith('sqlite_') ||
          virtual.some((v) => t.name === v || t.name.startsWith(`${v}_`)),
      )
      .map((t) => t.name);
    const catalog: Catalog = {};
    for (const { name, sql } of all) {
      if (excluded.includes(name)) continue;
      const cols = client.prepare(`PRAGMA table_info("${name}")`).all() as {
        name: string;
        type: string;
        notnull: number;
        dflt_value: string | null;
        pk: number;
      }[];
      const auto = /[`"]?(\w+)[`"]?\s+integer\s+PRIMARY\s+KEY\s+AUTOINCREMENT/i.exec(sql)?.[1];
      const columns: Record<string, ColumnInfo> = {};
      for (const c of cols) {
        const type = expectedType(c.type, kinds.get(`${name}.${c.name}`));
        columns[c.name] = {
          type,
          notNull: c.notnull === 1,
          default: normDefault(c.dflt_value, type),
          identity: c.name === auto ? 'BY DEFAULT' : null,
        };
      }
      const fks = new Map<
        number,
        { table: string; from: string[]; to: string[]; del: string; upd: string }
      >();
      for (const f of client.prepare(`PRAGMA foreign_key_list("${name}")`).all() as {
        id: number;
        table: string;
        from: string;
        to: string;
        on_delete: string;
        on_update: string;
      }[]) {
        const e = fks.get(f.id) ?? {
          table: f.table,
          from: [],
          to: [],
          del: f.on_delete,
          upd: f.on_update,
        };
        e.from.push(f.from);
        e.to.push(f.to);
        fks.set(f.id, e);
      }
      const indexes = (
        client.prepare(`PRAGMA index_list("${name}")`).all() as {
          name: string;
          unique: number;
          origin: string;
        }[]
      )
        .filter((i) => i.origin !== 'pk')
        .map((i) => {
          const icols = (
            client.prepare(`PRAGMA index_info("${i.name}")`).all() as {
              seqno: number;
              name: string;
            }[]
          )
            .sort((a, b) => a.seqno - b.seqno)
            .map((c) => c.name);
          const isql = (
            client.prepare(`SELECT sql FROM sqlite_master WHERE name = ?`).get(i.name) as
              | { sql: string | null }
              | undefined
          )?.sql;
          const where = isql ? (/\bWHERE\b([\s\S]*)$/i.exec(isql)?.[1] ?? null) : null;
          return index(i.name, i.unique === 1, icols, where);
        });
      catalog[name] = {
        columns,
        order: cols.map((c) => c.name),
        pk: cols
          .filter((c) => c.pk > 0)
          .sort((a, b) => a.pk - b.pk)
          .map((c) => c.name),
        fks: [...fks.values()].map((f) => fk(f.from, f.table, f.to, f.del, f.upd)).sort(),
        indexes: indexes.sort(),
      };
    }
    return { catalog, excluded };
  } finally {
    client.close();
  }
}

const FK_ACTIONS: Record<string, string> = {
  a: 'no action',
  r: 'restrict',
  c: 'cascade',
  n: 'set null',
  d: 'set default',
};

/** The `public` schema of a PostgreSQL database, read from information_schema and pg_catalog. */
export async function pgCatalog(client: pg.Pool | pg.Client): Promise<Catalog> {
  const catalog: Catalog = {};
  const cols = await client.query<{
    table_name: string;
    column_name: string;
    data_type: string;
    is_nullable: string;
    column_default: string | null;
    identity_generation: string | null;
  }>(`SELECT table_name, column_name, data_type, is_nullable, column_default, identity_generation
      FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`);
  for (const c of cols.rows) {
    catalog[c.table_name] ??= { columns: {}, order: [], pk: [], fks: [], indexes: [] };
    const t = catalog[c.table_name] as TableInfo;
    t.order.push(c.column_name);
    t.columns[c.column_name] = {
      type: c.data_type,
      notNull: c.is_nullable === 'NO',
      default: normDefault(c.column_default, c.data_type),
      identity: c.identity_generation,
    };
  }
  const attnames = (rel: string, keys: string) =>
    `(SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(${keys}) WITH ORDINALITY k(n, ord)
      JOIN pg_attribute a ON a.attrelid = ${rel} AND a.attnum = k.n)`;
  const cons = await client.query<{
    tbl: string;
    contype: string;
    cols: string[];
    ref: string | null;
    refcols: string[] | null;
    del: string;
    upd: string;
  }>(`SELECT t.relname AS tbl, c.contype, ${attnames('c.conrelid', 'c.conkey')} AS cols,
        r.relname AS ref, ${attnames('c.confrelid', 'c.confkey')} AS refcols, c.confdeltype AS del, c.confupdtype AS upd
      FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid LEFT JOIN pg_class r ON r.oid = c.confrelid
      JOIN pg_namespace ns ON ns.oid = t.relnamespace
      WHERE ns.nspname = 'public' AND c.contype IN ('p', 'f')`);
  for (const c of cons.rows) {
    const t = catalog[c.tbl];
    if (!t) continue;
    if (c.contype === 'p') t.pk = c.cols;
    else
      t.fks.push(
        fk(
          c.cols,
          c.ref ?? '?',
          c.refcols ?? [],
          FK_ACTIONS[c.del] ?? c.del,
          FK_ACTIONS[c.upd] ?? c.upd,
        ),
      );
  }
  const idx = await client.query<{
    tbl: string;
    name: string;
    uniq: boolean;
    cols: string[];
    pred: string | null;
  }>(
    `SELECT t.relname AS tbl, i.relname AS name, x.indisunique AS uniq, ${attnames('x.indrelid', 'x.indkey::int2[]')} AS cols,
        pg_get_expr(x.indpred, x.indrelid) AS pred
      FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_class t ON t.oid = x.indrelid
      JOIN pg_namespace ns ON ns.oid = t.relnamespace
      WHERE ns.nspname = 'public' AND NOT x.indisprimary`,
  );
  for (const i of idx.rows) catalog[i.tbl]?.indexes.push(index(i.name, i.uniq, i.cols, i.pred));
  for (const t of Object.values(catalog)) {
    t.fks.sort();
    t.indexes.sort();
  }
  return catalog;
}

/** Differences that matter (tables, columns, types, nullability, defaults, identity, keys, FKs, indexes) and the order notes. */
export function compareCatalogs(lite: Catalog, pgc: Catalog) {
  const differences: string[] = [];
  const orderNotes: string[] = [];
  const sameSet = (what: string, a: string[], b: string[]) => {
    for (const x of a) if (!b.includes(x)) differences.push(`${what}: only in SQLite: ${x}`);
    for (const x of b) if (!a.includes(x)) differences.push(`${what}: only in PostgreSQL: ${x}`);
  };
  for (const name of [...new Set([...Object.keys(lite), ...Object.keys(pgc)])].sort()) {
    const a = lite[name];
    const b = pgc[name];
    if (!a && PG_ONLY_TABLES.includes(name)) continue;
    if (!a || !b) {
      differences.push(`table ${name}: only in ${a ? 'SQLite' : 'PostgreSQL'}`);
      continue;
    }
    sameSet(`${name} columns`, a.order, b.order);
    for (const col of a.order) {
      const x = a.columns[col];
      const y = b.columns[col];
      if (x && y && JSON.stringify(x) !== JSON.stringify(y))
        differences.push(
          `${name}.${col}: SQLite ${JSON.stringify(x)}, PostgreSQL ${JSON.stringify(y)}`,
        );
    }
    if (a.order.join() !== b.order.join())
      orderNotes.push(
        `${name}: SQLite (${a.order.join(', ')}); PostgreSQL (${b.order.join(', ')})`,
      );
    if (a.pk.join() !== b.pk.join())
      differences.push(
        `${name} primary key: SQLite (${a.pk.join(', ')}), PostgreSQL (${b.pk.join(', ')})`,
      );
    sameSet(`${name} foreign keys`, a.fks, b.fks);
    sameSet(`${name} indexes`, a.indexes, b.indexes);
  }
  return { differences, orderNotes };
}

/** Tables in foreign-key order (parents first). */
function byDependency(tables: PgTable[]): PgTable[] {
  const byName = new Map(tables.map((t) => [getTableName(t), t]));
  const done = new Set<string>();
  const out: PgTable[] = [];
  const visit = (t: PgTable) => {
    const name = getTableName(t);
    if (done.has(name)) return;
    done.add(name);
    for (const f of getTableConfig(t).foreignKeys) {
      const parent = byName.get(getTableName(f.reference().foreignTable));
      if (parent && parent !== t) visit(parent);
    }
    out.push(t);
  };
  for (const t of tables) visit(t);
  return out;
}

/** A valid value of the column's type; bigint past 2^31, double precision that a float4 would round, JSON with key order. */
function sample(col: PgColumn, table: string, n: number): unknown {
  if (col.enumValues?.length) return col.enumValues[0];
  switch (col.columnType) {
    case 'PgText':
      return `${table}.${col.name} 灯塔 ${n}`;
    case 'PgBigInt53':
      return 2 ** 41 + n;
    case 'PgBoolean':
      return n % 2 === 0;
    case 'PgDoublePrecision':
      return 0.1 + 0.2;
    case 'PgCustomColumn':
      return { z: n, a: ['灯塔', null, true, 1.5], nested: { y: 'x', b: [] } };
    default:
      throw new Error(`pg-parity: no sample for ${table}.${col.name} (${col.columnType})`);
  }
}

/** One row per table through the Drizzle pg-core builders, read back through Drizzle and raw `pg`. */
export async function roundTrip(pool: pg.Pool): Promise<{ problems: string[]; facts: string[] }> {
  const db = pgDrizzle({ client: pool });
  const problems: string[] = [];
  const facts: string[] = [];
  const rows = new Map<string, Record<string, unknown>>(); // table name -> values by column name
  let n = 0;
  const tables = byDependency(
    (Object.values(pgSchema) as unknown[]).filter((t): t is PgTable => is(t, PgTable)),
  );
  for (const table of tables) {
    const cfg = getTableConfig(table);
    const target = new Map<string, unknown>();
    for (const f of cfg.foreignKeys) {
      const r = f.reference();
      r.columns.forEach((c, i) => {
        target.set(
          c.name,
          rows.get(getTableName(r.foreignTable))?.[r.foreignColumns[i]?.name ?? ''],
        );
      });
    }
    const row: Record<string, unknown> = {};
    const byName: Record<string, unknown> = {};
    for (const [key, col] of Object.entries(getTableColumns(table))) {
      const value = target.has(col.name) ? target.get(col.name) : sample(col, cfg.name, ++n);
      row[key] = value;
      byName[col.name] = value;
    }
    rows.set(cfg.name, byName);
    try {
      await db.insert(table).values(row as never);
    } catch (e) {
      problems.push(`${cfg.name}: insert failed: ${(e as Error).message}`);
      continue;
    }
    const back = await db.select().from(table);
    if (JSON.stringify(back) !== JSON.stringify([row]))
      problems.push(
        `${cfg.name}: read back ${JSON.stringify(back)} instead of ${JSON.stringify([row])}`,
      );
    const raw = (await pool.query(`SELECT * FROM "${cfg.name}"`)).rows[0] as Record<
      string,
      unknown
    >;
    for (const col of cfg.columns) {
      const want = byName[col.name];
      const got = raw[col.name];
      const ok =
        col.columnType === 'PgCustomColumn'
          ? got === JSON.stringify(want)
          : col.columnType === 'PgBigInt53'
            ? got === String(want) // node-postgres returns int8 as a string; the column maps it to a number
            : got === want;
      if (!ok)
        problems.push(
          `${cfg.name}.${col.name}: raw ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`,
        );
    }
  }
  facts.push(`${tables.length} tables, one row each, read back equal through Drizzle and raw pg`);

  // Identity BY DEFAULT: the explicit seq values above (past 2^41) were accepted; after setval the next default follows them.
  // The second row also leaves every nullable column null: SQL NULL must come back as null, never the JSON text 'null'.
  for (const table of [pgSchema.readings, pgSchema.entities] as (PgTable & { seq: PgColumn })[]) {
    const name = getTableName(table);
    const first = rows.get(name) ?? {};
    await pool.query(
      `SELECT setval(pg_get_serial_sequence($1, 'seq'), (SELECT max(seq) FROM "${name}"))`,
      [name],
    );
    const fkCols = new Set(
      getTableConfig(table).foreignKeys.flatMap((f) => f.reference().columns.map((c) => c.name)),
    );
    const second: Record<string, unknown> = {};
    const nullable: string[] = [];
    for (const [key, col] of Object.entries(getTableColumns(table))) {
      if (key === 'seq') continue;
      if (!col.notNull) nullable.push(col.name);
      second[key] = !col.notNull
        ? null
        : col.columnType === 'PgText' && !col.enumValues && !fkCols.has(col.name)
          ? `${first[col.name]}-2`
          : first[col.name];
    }
    const [res] = (await db
      .insert(table)
      .values(second as never)
      .returning({ seq: table.seq })) as {
      seq: number;
    }[];
    if (res?.seq !== (first.seq as number) + 1)
      problems.push(`${name}.seq: identity gave ${res?.seq} after setval to ${first.seq}`);
    else facts.push(`${name}.seq: explicit ${first.seq}, setval, next default ${res.seq}`);
    const [back] = await db
      .select()
      .from(table)
      .where(eq(table.seq, res?.seq ?? 0));
    if (JSON.stringify(back) !== JSON.stringify({ seq: res?.seq, ...second }))
      problems.push(`${name}: the row with nulls read back as ${JSON.stringify(back)}`);
    const raw = (await pool.query(`SELECT * FROM "${name}" WHERE seq = $1`, [res?.seq])).rows[0];
    const notNull = nullable.filter((c) => raw?.[c] !== null);
    if (notNull.length)
      problems.push(`${name}: not SQL NULL after inserting null: ${notNull.join(', ')}`);
    else
      facts.push(
        `${name}: ${nullable.length} nullable columns stored as SQL NULL and read back as null`,
      );
  }
  return { problems, facts };
}

/** Runs `fn` against a new database in the server at `url` (also given its URL); the database is dropped afterwards, also on failure. */
export async function withScratchDatabase<T>(
  url: string,
  fn: (pool: pg.Pool, scratchUrl: string) => Promise<T>,
): Promise<T> {
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  const name = `seshatlas_schema_${process.pid}_${Date.now()}`;
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    const scratch = new URL(url);
    scratch.pathname = `/${name}`;
    const pool = new pg.Pool({ connectionString: scratch.toString(), max: 2 });
    // DROP ... WITH (FORCE) can end a client that pool.end() is still closing: that FATAL (57P01) is expected here, and an event
    // nobody listens to would fail the whole run even when every test passed
    pool.on('error', () => {});
    try {
      return await fn(pool, scratch.toString());
    } finally {
      await pool.end();
    }
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.end();
  }
}

/** The whole proof: catalog parity after the baseline migration, then the value round trip. */
export async function runParity(url: string) {
  const { catalog: lite, excluded } = sqliteCatalog();
  return withScratchDatabase(url, async (pool) => {
    await pgMigrate(pgDrizzle({ client: pool }), { migrationsFolder: PG_MIGRATIONS });
    const server = (await pool.query<{ server_version: string }>('SHOW server_version')).rows[0]
      ?.server_version;
    const pgc = await pgCatalog(pool);
    const pgExcluded = Object.keys(pgc).filter((t) => PG_ONLY_TABLES.includes(t));
    const indexdefs = await pool.query<{ def: string }>(
      `SELECT indexdef AS def FROM pg_indexes WHERE schemaname = 'public' AND tablename = ANY($1) ORDER BY indexname`,
      [PG_ONLY_TABLES],
    );
    return {
      server,
      tables: Object.keys(pgc).length - pgExcluded.length,
      excluded,
      pgExcluded,
      /** The PostgreSQL-only tables as the catalog reads them, and every index definition on them. */
      pgOnly: {
        tables: Object.fromEntries(pgExcluded.map((t) => [t, pgc[t]])),
        indexes: indexdefs.rows.map((r) => r.def),
      },
      ...compareCatalogs(lite, pgc),
      roundTrip: await roundTrip(pool),
    };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv[2] ?? process.env.SESHATLAS_TEST_DATABASE_URL;
  if (!url) {
    console.error('pg-parity: pass a postgres:// URL or set SESHATLAS_TEST_DATABASE_URL');
    process.exit(2);
  }
  const r = await runParity(url);
  console.log(`PostgreSQL ${r.server}: ${r.tables} tables after drizzle-pg`);
  console.log(`left out on SQLite (FTS5, migrations table): ${r.excluded.join(', ')}`);
  console.log(`left out on PostgreSQL (search tables): ${r.pgExcluded.join(', ')}`);
  console.log(
    `column order differs (by name is fine) in ${r.orderNotes.length} tables:\n  ${r.orderNotes.join('\n  ')}`,
  );
  for (const f of r.roundTrip.facts) console.log(`ok: ${f}`);
  const problems = [...r.differences, ...r.roundTrip.problems];
  for (const p of problems) console.error(`DIFFERENCE: ${p}`);
  console.log(
    problems.length
      ? `pg-parity: ${problems.length} differences`
      : 'pg-parity: catalogs match, values round-trip',
  );
  process.exit(problems.length ? 1 : 0);
}

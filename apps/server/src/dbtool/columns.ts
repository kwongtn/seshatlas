// The table set of the dump and the copy (ADR-0145), described in neutral terms from the Drizzle schema of either dialect:
// column names and kinds, the key rows are read in, the identity column, the parent tables. Everything below addresses
// columns by NAME: a migrated SQLite database and the PostgreSQL baseline order the columns of 8 tables differently.
import { getTableName, is } from 'drizzle-orm';
import { type PgColumn, PgTable, getTableConfig as pgTableConfig } from 'drizzle-orm/pg-core';
import {
  type SQLiteColumn,
  SQLiteTable,
  getTableConfig as sqliteTableConfig,
} from 'drizzle-orm/sqlite-core';
import { sqliteSchema } from './backend.js';

/** The neutral column kinds; both schema modules map onto exactly these. */
export type Kind = 'text' | 'int' | 'bool' | 'real' | 'json-text';

export interface ColumnSpec {
  name: string;
  kind: Kind;
  notNull: boolean;
  /** 1-based position in the primary key, 0 when the column is not part of it. */
  pk: number;
  /** The `seq` keys: SQLite AUTOINCREMENT, PostgreSQL identity BY DEFAULT. */
  identity: boolean;
}

export interface TableSpec {
  name: string;
  /** In schema declaration order: the order of the values in a dump row. */
  columns: ColumnSpec[];
  /** Rows are read and compared in this order: the primary key, or the first unique index over NOT NULL columns. */
  key: string[];
  /** Tables this one references (foreign keys), without itself. */
  parents: string[];
  /** Whether a foreign key points back at the table itself (refused by the copy order). */
  selfReference: boolean;
}

const KINDS: Record<string, Kind> = {
  SQLiteText: 'text',
  SQLiteTextJson: 'json-text',
  SQLiteInteger: 'int',
  SQLiteBoolean: 'bool',
  SQLiteReal: 'real',
  PgText: 'text',
  // the only custom column of schema.pg.ts is jsonText() (db/pg-codecs.ts), JSON kept as text
  PgCustomColumn: 'json-text',
  PgBigInt53: 'int',
  PgBoolean: 'bool',
  PgDoublePrecision: 'real',
};

export type AnyColumn = SQLiteColumn | PgColumn;
type Config = ReturnType<typeof sqliteTableConfig> | ReturnType<typeof pgTableConfig>;

/** The neutral kind of a Drizzle column of either dialect; any other column class stops the tool, naming the column. */
export function columnKind(table: string, c: AnyColumn): Kind {
  const kind = KINDS[c.columnType];
  if (!kind || (c.columnType === 'PgCustomColumn' && c.getSQLType() !== 'text'))
    throw new Error(`dbtool: no neutral kind for ${table}.${c.name} (${c.columnType})`);
  return kind;
}

function specOf(cfg: Config): TableSpec {
  const composite = cfg.primaryKeys[0]?.columns.map((c) => c.name) ?? [];
  const single = (cfg.columns as AnyColumn[]).filter((c) => c.primary).map((c) => c.name);
  const pk = single.length ? single : composite;
  const columns = (cfg.columns as AnyColumn[]).map((c) => ({
    name: c.name,
    kind: columnKind(cfg.name, c),
    notNull: c.notNull,
    pk: pk.indexOf(c.name) + 1,
    // SQLite: an integer primary key is the rowid, which the two `seq` keys make auto-increment; PostgreSQL: identity
    identity:
      (c.columnType === 'SQLiteInteger' && c.primary) ||
      (c as { generatedIdentity?: unknown }).generatedIdentity !== undefined,
  }));
  const notNull = new Set(columns.filter((c) => c.notNull).map((c) => c.name));
  // Rows are read by keyset pagination, which cannot go past a NULL key (SQLite lets a composite primary key hold NULL)
  const loose = pk.find((k) => !notNull.has(k));
  if (loose) throw new Error(`dbtool: ${cfg.name}.${loose} is a key column that is not NOT NULL`);
  const unique = cfg.indexes
    .map((i) => i.config)
    .find(
      (i) =>
        i.unique &&
        !i.where &&
        i.columns.every((c) => 'name' in c && notNull.has(c.name as string)),
    );
  const key = pk.length ? pk : (unique?.columns.map((c) => (c as { name: string }).name) ?? []);
  if (!key.length)
    throw new Error(`dbtool: ${cfg.name} has no primary key and no unique NOT NULL index`);
  const refs = cfg.foreignKeys.map((f) => getTableName(f.reference().foreignTable));
  return {
    name: cfg.name,
    columns,
    key,
    parents: [...new Set(refs.filter((r) => r !== cfg.name))].sort(),
    selfReference: refs.includes(cfg.name),
  };
}

/** Every table of a Drizzle schema module (SQLite or PostgreSQL), sorted by name. */
export function tableSpecs(schema: Record<string, unknown>): TableSpec[] {
  const specs: TableSpec[] = [];
  for (const t of Object.values(schema)) {
    if (is(t, SQLiteTable)) specs.push(specOf(sqliteTableConfig(t)));
    else if (is(t, PgTable)) specs.push(specOf(pgTableConfig(t)));
  }
  return specs.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * The tool's table set. Taken from the SQLite schema module; `columns.test.ts` proves the PostgreSQL module
 * (`schema.pg.ts`) gives exactly the same specs, so one list serves both backends.
 */
export const TABLES: readonly TableSpec[] = tableSpecs(sqliteSchema);

export const tableSpec = (name: string): TableSpec => {
  const spec = TABLES.find((t) => t.name === name);
  if (!spec) throw new Error(`dbtool: unknown table ${name}`);
  return spec;
};

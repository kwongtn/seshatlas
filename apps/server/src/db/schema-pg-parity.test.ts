// The generated PostgreSQL twin matches the SQLite schema it is generated from (ADR-0139), compared in process through
// Drizzle's own table metadata: no database needed. The catalog of a real PostgreSQL 19 database after the baseline
// migration is compared in schema-pg-catalog.test.ts.
import { type Column, getTableColumns, getTableName, is, SQL, StringChunk } from 'drizzle-orm';
import { PgTable, getTableConfig as pgConfig } from 'drizzle-orm/pg-core';
import { getTableConfig as liteConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';
import * as pg from './schema.pg.js';
import * as lite from './schema.sqlite.js';

/** SQLite column class to PostgreSQL column class and SQL type: the mapping rules of ADR-0139. */
const MAPPING: Record<string, [string, string]> = {
  SQLiteText: ['PgText', 'text'],
  SQLiteInteger: ['PgBigInt53', 'bigint'],
  SQLiteBoolean: ['PgBoolean', 'boolean'],
  SQLiteReal: ['PgDoublePrecision', 'double precision'],
  SQLiteTextJson: ['PgCustomColumn', 'text'],
};
const MAX_IDENT_BYTES = 63;

/** An `sql` fragment as text, columns by name: comparable across the dialects. */
const render = (s: unknown): unknown =>
  is(s, SQL)
    ? s.queryChunks
        .map((c) => (is(c, StringChunk) ? c.value.join('') : (c as Column).name))
        .join('')
    : s;

function columnShape(c: Column) {
  return {
    name: c.name,
    notNull: c.notNull,
    primary: c.primary,
    unique: c.isUnique ? c.uniqueName : false,
    hasDefault: c.hasDefault,
    default: render(c.default),
    enumValues: c.enumValues ?? null,
  };
}

const liteTables = Object.entries(lite).filter(([, v]) => is(v, SQLiteTable)) as [
  string,
  SQLiteTable,
][];

describe('generated schema.pg.ts', () => {
  it('has the same exports: tables for tables, identical constants', () => {
    expect(Object.keys(pg).sort()).toEqual(Object.keys(lite).sort());
    for (const [key, value] of Object.entries(lite)) {
      const twin = (pg as Record<string, unknown>)[key];
      if (is(value, SQLiteTable)) expect(is(twin, PgTable), key).toBe(true);
      else expect(twin, key).toEqual(value);
    }
    expect(liteTables.length).toBeGreaterThan(35);
  });

  it.each(liteTables)(
    '%s keeps names, keys, constraints and indexes, with the mapped types',
    (key, table) => {
      const twinTable = (pg as unknown as Record<string, PgTable>)[key] as PgTable;
      const l = liteConfig(table);
      const p = pgConfig(twinTable);
      expect(p.name).toBe(l.name);
      // Column keys (the JavaScript names) in declaration order.
      expect(Object.keys(getTableColumns(twinTable))).toEqual(Object.keys(getTableColumns(table)));
      expect(p.columns.map(columnShape)).toEqual(l.columns.map(columnShape));
      l.columns.forEach((c, i) => {
        const twin = p.columns[i] as Column;
        expect([twin.columnType, twin.getSQLType()], `${l.name}.${c.name}`).toEqual(
          MAPPING[c.columnType],
        );
        // `integer().primaryKey({ autoIncrement: true })` (the two `seq` keys) is an identity column BY DEFAULT.
        const autoIncrement = (c as Column & { autoIncrement?: boolean }).autoIncrement === true;
        const identity = (twin as Column & { generatedIdentity?: { type: string } })
          .generatedIdentity;
        expect(identity?.type ?? null, `${l.name}.${c.name} identity`).toBe(
          autoIncrement ? 'byDefault' : null,
        );
      });
      const pks = (cfg: typeof l | typeof p) =>
        cfg.primaryKeys.map((k) => ({ name: k.getName(), columns: k.columns.map((c) => c.name) }));
      expect(pks(p)).toEqual(pks(l));
      const fks = (cfg: typeof l | typeof p) =>
        cfg.foreignKeys.map((fk) => {
          const r = fk.reference();
          return {
            name: fk.getName(),
            columns: r.columns.map((c) => c.name),
            table: getTableName(r.foreignTable),
            foreignColumns: r.foreignColumns.map((c) => c.name),
            onDelete: fk.onDelete ?? 'no action',
            onUpdate: fk.onUpdate ?? 'no action',
          };
        });
      expect(fks(p)).toEqual(fks(l));
      const indexes = (cfg: typeof l | typeof p) =>
        cfg.indexes.map(({ config }) => ({
          name: config.name,
          unique: config.unique,
          columns: config.columns.map((c) => (c as Column).name),
          where: render(config.where) ?? null,
        }));
      expect(indexes(p)).toEqual(indexes(l));
      expect([p.uniqueConstraints, p.checks]).toEqual([[], []]);
      expect([l.uniqueConstraints, l.checks]).toEqual([[], []]);
      // PostgreSQL silently truncates longer identifiers, so two long names could collide.
      const names = [
        p.name,
        ...p.columns.map((c) => c.name),
        ...p.columns.filter((c) => c.isUnique).map((c) => c.uniqueName ?? ''),
        ...pks(p).map((k) => k.name),
        ...fks(p).map((k) => k.name),
        ...indexes(p).map((i) => i.name ?? ''),
      ];
      for (const n of names) expect(Buffer.byteLength(n), n).toBeLessThanOrEqual(MAX_IDENT_BYTES);
    },
  );

  it('renders the partial unique index predicate the same way', () => {
    const where = pgConfig(pg.userAnnotations).indexes.find(
      (i) => i.config.name === 'user_annotations_any_locale',
    )?.config.where;
    expect(render(where)).toBe('locale IS NULL');
  });
});

// Compile-time proof that both table sets carry the same row types (select and insert), so the same Drizzle builder code
// type-checks against either. `corepack pnpm --filter @seshatlas/server typecheck` fails if a table differs.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Rows<T> = T extends { $inferSelect: infer S; $inferInsert: infer I } ? [S, I] : never;
type Lite = typeof lite;
type Pg = typeof pg;
type TableKey = { [K in keyof Lite]: Lite[K] extends SQLiteTable ? K : never }[keyof Lite];
type Mismatch = {
  [K in TableKey]: Same<Rows<Lite[K]>, Rows<Pg[K]>> extends true ? never : K;
}[TableKey];
const sameRowTypes: [Mismatch] extends [never] ? true : Mismatch = true;
void sameRowTypes;

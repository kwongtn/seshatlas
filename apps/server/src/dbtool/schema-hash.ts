// The schema hash (plan 3.2 step 2, ADR-0145): sha256 over the sorted lines (table, column, kind, nullability, primary
// key position) of every table. The SQLite and the PostgreSQL schema modules give the same hash, and so does the live
// catalog of a database at the same migration. Column position is not in it: 8 tables order their columns differently.

import { liveColumns, type Reader, STORAGE } from './backend.js';
import { sha256Hex } from './checksum.js';
import { type ColumnSpec, TABLES, type TableSpec } from './columns.js';
import { DbToolError } from './format.js';
import { DERIVED } from './order.js';

const line = (table: string, column: string, kind: string, notNull: boolean, pk: number) =>
  `${table}\t${column}\t${kind}\t${notNull ? 'not null' : 'null'}\t${pk}`;

/** The hash lines of a set of table specs (a schema module). */
export const schemaLines = (specs: readonly TableSpec[] = TABLES): string[] =>
  specs.flatMap((t) => t.columns.map((c) => line(t.name, c.name, c.kind, c.notNull, c.pk))).sort();

export const hashLines = (lines: readonly string[]): string => sha256Hex(lines.join('\n'));

/** The tool's own schema hash. */
export const schemaHash = (specs: readonly TableSpec[] = TABLES): string =>
  hashLines(schemaLines(specs));

/**
 * The hash lines of a live database. The catalog cannot tell a JSON column from text, nor (on SQLite) a boolean from an
 * integer, so a column whose storage type is the one its schema kind is stored as gets that kind; any other column,
 * and any table or column the schema does not know, gets `?<catalog type>` and so changes the hash.
 */
export async function catalogLines(
  db: Reader,
  specs: readonly TableSpec[] = TABLES,
): Promise<string[]> {
  const byName = new Map<string, ColumnSpec>();
  for (const t of specs) for (const c of t.columns) byName.set(`${t.name}.${c.name}`, c);
  return (await liveColumns(db))
    .filter((c) => !(c.table in DERIVED))
    .map((c) => {
      const spec = byName.get(`${c.table}.${c.column}`);
      const kind = spec && STORAGE[db.kind][spec.kind] === c.type ? spec.kind : `?${c.type}`;
      return line(c.table, c.column, kind, c.notNull, c.pk);
    })
    .sort();
}

/** Readable differences between two sets of hash lines (identifiers only). */
export function schemaDiff(expected: readonly string[], actual: readonly string[]): string[] {
  const a = new Set(actual);
  const e = new Set(expected);
  const show = (l: string) => {
    const [t, c, kind, nullable, pk] = l.split('\t');
    return `${t}.${c} ${kind} ${nullable}${pk === '0' ? '' : ` (primary key ${pk})`}`;
  };
  return [
    ...expected.filter((l) => !a.has(l)).map((l) => `expected but missing: ${show(l)}`),
    ...actual.filter((l) => !e.has(l)).map((l) => `present but not expected: ${show(l)}`),
  ];
}

/** Refuses a database whose catalog does not match the tool's schema (it must be at the tool's migration). */
export async function assertSchema(db: Reader, role: 'source' | 'target'): Promise<void> {
  const diff = schemaDiff(schemaLines(), await catalogLines(db));
  if (diff.length)
    throw new DbToolError(
      'SCHEMA',
      `the ${role} database is not at this version's schema (start this version of Seshatlas on it once so it migrates): ${diff.slice(0, 10).join('; ')}${diff.length > 10 ? `; and ${diff.length - 10} more` : ''}`,
    );
}

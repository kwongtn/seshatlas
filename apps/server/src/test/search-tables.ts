// The search index of the running backend, read straight from its tables (test support, ADR-0140 and ADR-0150). SQLite keeps
// FTS5 tables (`readings_fts`, `entities_fts`; the row id is `rowid`), PostgreSQL plain ones (`readings_search`, `entities_search`;
// the key is `seq`). Both are keyed by the owner's `seq`; these helpers join it back to the owner's id, so a test says "the row of
// this reading" and never a number. A test that reads an index through them runs on both backends.
import { sql } from 'drizzle-orm';
import { backend } from '../db/backend.js';
import type { Exec } from '../db/exec.js';
import { ftsRowids } from '../search/fts.js';

export type SearchKind = 'readings' | 'entities';

/** The indexed text columns, in the order of the FTS5 tables (the PostgreSQL tables add `doc`, the folded text). */
export const SEARCH_COLUMNS = {
  readings: ['question', 'context_notes', 'tags', 'cards', 'interpretations', 'entities'],
  entities: ['name', 'aliases', 'summary', 'stories'],
} as const;

const KEY = backend === 'pg' ? 'seq' : 'rowid';

/** The table that holds the index of `kind` on this backend. */
export const searchTable = (kind: SearchKind): string =>
  backend === 'pg' ? `${kind}_search` : `${kind}_fts`;

/** The indexed columns of the reading or entity `id`, or undefined when it has no row. */
export async function searchRowOf(
  db: Exec,
  kind: SearchKind,
  id: string,
): Promise<Record<string, string> | undefined> {
  const columns = sql.join(
    SEARCH_COLUMNS[kind].map((c) => sql`f.${sql.identifier(c)}`),
    sql`, `,
  );
  // scope: by id, in a test, to read what the write path indexed for it
  return await db.rawRow<Record<string, string>>(
    sql`SELECT ${columns} FROM ${sql.raw(searchTable(kind))} f
        JOIN ${sql.raw(kind)} o ON o.seq = f.${sql.raw(KEY)} WHERE o.id = ${id}`,
  );
}

/** The `seq` of every row of the index, ascending (bigint comes back as text from PostgreSQL). */
export async function searchSeqs(db: Exec, kind: SearchKind): Promise<number[]> {
  return (
    await db.rawRows<{ seq: number | string }>(
      sql`SELECT ${sql.raw(KEY)} AS seq FROM ${sql.raw(searchTable(kind))} ORDER BY ${sql.raw(KEY)}`,
    )
  ).map((r) => Number(r.seq));
}

/** The `seq` of every reading or entity (all accounts), ascending: what `searchSeqs` holds when nothing is stale. */
export async function ownerSeqs(db: Exec, kind: SearchKind): Promise<number[]> {
  // scope: every account's rows, on purpose: the index has no owner column to compare with
  return (
    await db.rawRows<{ seq: number | string }>(sql`SELECT seq FROM ${sql.raw(kind)} ORDER BY seq`)
  ).map((r) => Number(r.seq));
}

/** The `seq` of every row that holds every token of `q`, as `ftsRowids` hands it to the callers; none when `q` has no token. */
export async function searchFinds(db: Exec, kind: SearchKind, q: string): Promise<number[]> {
  const found = ftsRowids(kind === 'readings' ? 'readings_fts' : 'entities_fts', q);
  if (!found) return [];
  return (
    await db.rawRows<{ seq: number | string }>(
      sql`SELECT f.rowid AS seq FROM (${found.sql}) f ORDER BY f.rowid`,
    )
  ).map((r) => Number(r.seq));
}

/** Every row of the index as stored, by key (all columns, `doc` included on PostgreSQL): for "this text is nowhere in it". */
export async function searchRows(db: Exec, kind: SearchKind): Promise<Record<string, unknown>[]> {
  return await db.rawRows<Record<string, unknown>>(
    backend === 'pg'
      ? sql`SELECT * FROM ${sql.raw(searchTable(kind))} ORDER BY seq`
      : sql`SELECT rowid, * FROM ${sql.raw(searchTable(kind))} ORDER BY rowid`,
  );
}

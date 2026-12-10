// Full-text search over readings_fts (SPEC §8.5, ADR-0008). The MATCH expression is built only from
// quoted, escaped tokens, so FTS5 syntax in user text (`"`, `*`, `NEAR`, `OR`, `col:`) is literal.
// Tokens of 3+ characters use the trigram index; shorter ones (common in Chinese) use LIKE on the
// same table, which handles two-character words that a unicode61 index could not split out.
// On PostgreSQL (ADR-0140, ADR-0150) the same functions read and write the plain tables readings_search and
// entities_search: a `doc` column folded in TypeScript (`searchDocument`), and query tokens folded the same way
// (`foldTokens`), matched by `strpos` below 3 code points and by an escaped `LIKE` from 3 (the pg_trgm index serves those).
// This file is the one place that writes the SQL of either; search/index.ts is the interface the write paths call.
import {
  likePattern as escapeLike, // core's: the token escaped, WITHOUT the % around it (the private likePattern below adds them)
  foldTokens,
  matchRanges,
  type Snippet,
  searchDocument,
} from '@seshatlas/core';
import { type SQL, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { backend } from '../db/backend.js';
import type { Exec } from '../db/exec.js';

export type SnippetView = z.infer<typeof Snippet>;

const READING_COLUMNS = [
  'question',
  'context_notes',
  'tags',
  'cards',
  'interpretations',
  'entities',
] as const;
const ENTITY_COLUMNS = ['name', 'aliases', 'summary', 'stories'] as const;
const FTS = {
  readings_fts: READING_COLUMNS,
  entities_fts: ENTITY_COLUMNS,
} as const;
type Table = keyof typeof FTS;
/** The PostgreSQL search table of each FTS5 table (drizzle-pg/0001_search.sql); its `seq` is the FTS5 `rowid`. */
const PG_TABLE = { readings_fts: 'readings_search', entities_fts: 'entities_search' } as const;
/** The FTS5 table of each kind of row, as search/index.ts names them. */
const TABLE_OF = { readings: 'readings_fts', entities: 'entities_fts' } as const;

export interface QueryTokens {
  long: string[];
  short: string[];
}

export function tokenize(q: string): QueryTokens {
  const parts = q
    .normalize('NFC')
    .split(/[\s\p{Z}]+/u)
    .map((t) => t.replace(/\p{Cc}/gu, ''))
    .filter(Boolean)
    .slice(0, 16);
  const unique = [...new Set(parts)];
  return {
    long: unique.filter((t) => [...t].length >= 3),
    short: unique.filter((t) => [...t].length < 3),
  };
}

/** `"tok"` with inner quotes doubled: an FTS5 string, never an operator. */
export function ftsString(token: string): string {
  return `"${token.replaceAll('"', '""')}"`;
}

const likePattern = (t: string) => `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** SQL fragment selecting `rowid` (= readings.seq / entities.seq) for every row matching all tokens. */
export function ftsRowids(table: Table, q: string): { sql: SQL; ranked: boolean } | undefined {
  if (backend === 'pg') return pgRowids(table, q);
  const { long, short } = tokenize(q);
  if (!long.length && !short.length) return undefined;
  const t = sql.raw(table); // one of two fixed names, never user input
  const where: SQL[] = [];
  if (long.length) where.push(sql`${t} MATCH ${long.map(ftsString).join(' AND ')}`);
  for (const tok of short) {
    const p = likePattern(tok);
    where.push(
      sql`(${sql.join(
        FTS[table].map((c) => sql`${sql.identifier(c)} LIKE ${p} ESCAPE '\\'`),
        sql` OR `,
      )})`,
    );
  }
  return {
    sql: sql`SELECT rowid${long.length ? sql`, bm25(${t}) AS rank` : sql`, 0 AS rank`} FROM ${t} WHERE ${sql.join(where, sql` AND `)}`,
    ranked: long.length > 0,
  };
}

/**
 * PostgreSQL (ADR-0140 decisions 2 and 5): every folded token must occur in `doc`, `rank` is 0 (relevance is computed in
 * TypeScript by the caller). A token of 1 or 2 code points is `strpos` (no trigram to serve it, so no plan may choose the
 * index); from 3 it is `LIKE` with the token escaped. Values are bound, never inlined, and Drizzle on node-postgres sends
 * unnamed statements, planned with the values (a statement prepared by name gets a generic plan: a full GIN scan).
 */
function pgRowids(table: Table, q: string): { sql: SQL; ranked: boolean } | undefined {
  const tokens = foldTokens(q);
  if (!tokens.length) return undefined;
  const where = tokens.map((t) =>
    [...t].length < 3
      ? sql`strpos(s.doc, ${t}) > 0`
      : sql`s.doc LIKE '%' || ${escapeLike(t)} || '%' ESCAPE '\\'`,
  );
  return {
    sql: sql`SELECT s.seq AS rowid, 0 AS rank FROM ${sql.raw(PG_TABLE[table])} s WHERE ${sql.join(where, sql` AND `)}`,
    ranked: false,
  };
}

/**
 * How many matches the PostgreSQL relevance order scores (ADR-0140 decision 7, ADR-0150 decision 12): the newest ones, after
 * every filter. `searchScore` runs in TypeScript over each candidate's whole folded `doc`, so a request costs the candidates'
 * text, and the fetch holds the root gate: no write of any account starts meanwhile. Measured on 10,000 readings whose documents
 * average 16.7 KB, worst p95 of three 1 or 2 character words that most readings hold: 10,000 candidates take 349 ms, 3,000 take
 * 137, 2,000 take 103 to 112 (three runs) and 1,000 take 90; a selective 2-character word costs 115 whatever the cap (`strpos`
 * has no index), and 2,000 is the largest round number that keeps the broad words under that. A query with at most this many
 * matches is ranked exactly; a broader one ranks its newest matches, and the date sorts still page through every match. SQLite
 * ranks in SQL (`bm25`, LIMIT) and has no cap.
 * shortcut: a count of readings, not of bytes: this many readings of 100 KB each would still move 200 MB; upgrade by bounding the
 * running sum of `octet_length(doc)` in the candidate statement.
 */
export const RELEVANCE_CANDIDATES = 2_000;

/**
 * Replaces the search row of `seq` with `values`, in the column order of its FTS5 table (FTS). SQLite: the FTS5 row deleted and
 * inserted again, in one transaction (a savepoint under the caller's). PostgreSQL: one upsert, which two concurrent
 * reindexes of one row cannot break (a DELETE then INSERT can meet a unique violation under READ COMMITTED); the text
 * columns lose U+0000, which PostgreSQL text refuses, and `doc` is the folded fields (ADR-0140 decisions 3 and 6).
 */
export async function writeIndex(
  db: Exec,
  kind: keyof typeof TABLE_OF,
  seq: number,
  values: readonly string[],
): Promise<void> {
  const table = TABLE_OF[kind];
  const cols = FTS[table].map((c) => sql.identifier(c));
  if (backend === 'pg') {
    const text = values.map((v) => sql`${v.replaceAll('\0', '')}`);
    await db.rawExec(
      sql`INSERT INTO ${sql.raw(PG_TABLE[table])} (seq, ${sql.join(cols, sql`, `)}, doc)
          VALUES (${seq}, ${sql.join(text, sql`, `)}, ${searchDocument(values)})
          ON CONFLICT (seq) DO UPDATE SET ${sql.join(
            [...cols, sql.identifier('doc')].map((c) => sql`${c} = excluded.${c}`),
            sql`, `,
          )}`,
    );
    return;
  }
  const t = sql.raw(table);
  await db.tx(async (tx) => {
    await tx.rawExec(sql`DELETE FROM ${t} WHERE rowid = ${seq}`);
    await tx.rawExec(
      sql`INSERT INTO ${t}(rowid, ${sql.join(cols, sql`, `)}) VALUES (${seq}, ${sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      )})`,
    );
  });
}

/** Drops one search row (`rowid` / `seq` = readings.seq or entities.seq). */
const dropRow = async (db: Exec, table: Table, seq: number) =>
  await db.rawExec(
    backend === 'pg'
      ? sql`DELETE FROM ${sql.raw(PG_TABLE[table])} WHERE seq = ${seq}`
      : sql`DELETE FROM ${sql.raw(table)} WHERE rowid = ${seq}`,
  );

/**
 * Drops one reading's search row (`rowid` = readings.seq); FTS5 secure-delete then erases its tokens. On PostgreSQL the
 * DELETE only marks the row dead, and a vacuum frees its space without overwriting it: the erase of a purge is the rewrite
 * (REPACK) of `readings_search` and `entities_search` that follows it (ADR-0157, db/purge-tables.ts).
 */
export const dropReadingIndex = async (db: Exec, seq: number) =>
  await dropRow(db, 'readings_fts', seq);

/** Drops one entity's search row (`rowid` = entities.seq). */
export const dropEntityIndex = async (db: Exec, seq: number) =>
  await dropRow(db, 'entities_fts', seq);

/** Drops the search rows whose reading or entity no longer exists (rebuildSearch, after re-indexing every row). */
export async function dropOrphans(db: Exec): Promise<void> {
  // scope: every account's rows, on purpose: a search row whose reading or entity is gone belongs to nobody
  for (const [table, owner] of [
    ['readings_fts', 'readings'],
    ['entities_fts', 'entities'],
  ] as const)
    await db.rawExec(
      backend === 'pg'
        ? sql`DELETE FROM ${sql.raw(PG_TABLE[table])} WHERE seq NOT IN (SELECT seq FROM ${sql.raw(owner)})`
        : sql`DELETE FROM ${sql.raw(table)} WHERE rowid NOT IN (SELECT seq FROM ${sql.raw(owner)})`,
    );
}

/** The `interpretations` (b) and `entities` (e) columns of one reading's search row, read back for its snippet. */
export const indexedTextOf = (readingId: string): SQL =>
  // scope: by reading id; the caller (readings/list.ts) passes an item of the user's own page
  backend === 'pg'
    ? sql`SELECT interpretations AS b, entities AS e FROM readings_search WHERE seq = (SELECT seq FROM readings WHERE id = ${readingId})`
    : sql`SELECT interpretations AS b, entities AS e FROM readings_fts WHERE rowid = (SELECT seq FROM readings WHERE id = ${readingId})`;

/** Readings matching all tokens (`readings_fts.rowid` = readings.seq). */
export const matchingRowids = (q: string) => ftsRowids('readings_fts', q);

/** Whether index `i` of `t` lies between the two halves of a surrogate pair (an emoji, a rare Han character). */
const splitsPair = (t: string, i: number) =>
  (t.charCodeAt(i - 1) & 0xfc00) === 0xd800 && (t.charCodeAt(i) & 0xfc00) === 0xdc00;

/**
 * The first field (in this order) mentioning a token, as an excerpt with every token match marked. The matches are the
 * folded tokens' ranges in the ORIGINAL text, on both backends (ADR-0140 decision 8): `cafe` marks `Café`, `ss` marks `ß`,
 * `ガイド` marks `ｶﾞｲﾄﾞ`. Only a match that lies wholly inside the excerpt is marked. An edge of the window that falls
 * inside a surrogate pair steps out of it, so the excerpt never starts or ends on half a character.
 */
export function snippet(
  q: string,
  fields: readonly (readonly [SnippetView['field'], string])[],
  width = 160,
): SnippetView | null {
  const tokens = foldTokens(q);
  if (!tokens.length) return null;
  for (const [field, text] of fields) {
    const found = matchRanges(text, tokens);
    const first = found[0];
    if (!first) continue;
    const from = Math.max(0, first[0] - Math.floor(width / 3));
    const start = splitsPair(text, from) ? from - 1 : from;
    const to = Math.min(text.length, start + width);
    const end = splitsPair(text, to) ? to - 1 : to;
    const lead = start > 0 ? '…' : '';
    const excerpt = `${lead}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
    const highlights = found
      .filter(([a, b]) => a >= start && b <= end)
      .map(([a, b]): [number, number] => [a - start + lead.length, b - start + lead.length]);
    return { field, text: excerpt, highlights };
  }
  return null;
}

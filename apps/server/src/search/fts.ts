// Full-text search over readings_fts (SPEC §8.5, ADR-0008). The MATCH expression is built only from
// quoted, escaped tokens, so FTS5 syntax in user text (`"`, `*`, `NEAR`, `OR`, `col:`) is literal.
// Tokens of 3+ characters use the trigram index; shorter ones (common in Chinese) use LIKE on the
// same table, which handles two-character words that a unicode61 index could not split out.
import type { Snippet } from '@seshatlas/core';
import { type SQL, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { Exec } from '../db/open.js';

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
export function ftsRowids(
  table: keyof typeof FTS,
  q: string,
): { sql: SQL; ranked: boolean } | undefined {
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

/** Drops one reading's search row (`rowid` = readings.seq); FTS5 secure-delete then erases its tokens. */
export const dropReadingIndex = /*@m11*/async (db: Exec, seq: number) =>
  await db.rawExec(sql`DELETE FROM readings_fts WHERE rowid = ${seq}`);

/** Drops one entity's search row (`rowid` = entities.seq). */
export const dropEntityIndex = /*@m11*/async (db: Exec, seq: number) =>
  await db.rawExec(sql`DELETE FROM entities_fts WHERE rowid = ${seq}`);

/** Readings matching all tokens (`readings_fts.rowid` = readings.seq). */
export const matchingRowids = (q: string) => ftsRowids('readings_fts', q);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first field (in this order) mentioning a token, as an excerpt with every token match marked. */
export function snippet(
  q: string,
  fields: readonly [SnippetView['field'], string][],
  width = 160,
): SnippetView | null {
  const { long, short } = tokenize(q);
  const toks = [...long, ...short].sort((a, b) => b.length - a.length);
  if (!toks.length) return null;
  const re = new RegExp(toks.map(escapeRe).join('|'), 'giu');
  for (const [field, text] of fields) {
    re.lastIndex = 0;
    const first = re.exec(text);
    if (!first) continue;
    const start = Math.max(0, first.index - Math.floor(width / 3));
    const end = Math.min(text.length, start + width);
    const lead = start > 0 ? '…' : '';
    const excerpt = `${lead}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
    const highlights: [number, number][] = [];
    re.lastIndex = 0;
    const body = text.slice(start, end);
    for (let m = re.exec(body); m; m = re.exec(body)) {
      if (m[0].length === 0) break;
      highlights.push([m.index + lead.length, m.index + lead.length + m[0].length]);
    }
    return { field, text: excerpt, highlights };
  }
  return null;
}

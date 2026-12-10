// Timeline and filtered lists (SPEC §8.5, domain/filter.ts). Every filter is a bound parameter or an
// EXISTS over a related table; `q` goes through search/fts.ts. Cursors are opaque, bound to the sort
// and filter they were made with.
import {
  AppError,
  epochMs,
  foldTokens,
  type PersonalNames,
  type Reading,
  type ReadingFilter,
  type ReadingListQuery,
  searchScore,
} from '@seshatlas/core';
import { inArray, type SQL, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { personalNames } from '../annotations/names.js';
import { sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import { backend } from '../db/backend.js';
import { jsonAt } from '../db/fragments.js';
import { readings } from '../db/schema.js';
import {
  indexedTextOf,
  matchingRowids,
  RELEVANCE_CANDIDATES,
  type SnippetView,
  snippet,
} from '../search/fts.js';
import { castSearchText } from './method-context.js';
import { cardNames, toReading } from './store.js';

type ListQuery = z.output<typeof ReadingListQuery>;
type FilterFields = Omit<ListQuery, 'cursor' | 'limit' | 'sort'>;

interface Cursor {
  s: ListQuery['sort'];
  f: string;
  /** Keyset for occurred sorts: [occurred_ms, id]; offset for relevance. */
  k?: [number, string];
  o?: number;
}

function filterHash(f: FilterFields): string {
  const entries = Object.entries(f)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return sha256Hex(JSON.stringify(entries)).slice(0, 16);
}

function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

function decodeCursor(raw: string, sort: ListQuery['sort'], hash: string): Cursor {
  let c: Cursor | undefined;
  try {
    c = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Cursor;
  } catch {
    c = undefined;
  }
  // The cursor is made by the server, so a U+0000 in its key means it was edited (and PostgreSQL text cannot hold one: 22021 on the bound id).
  const keysetOk =
    c?.k === undefined ||
    (Array.isArray(c.k) &&
      Number.isSafeInteger(c.k[0]) &&
      typeof c.k[1] === 'string' &&
      !c.k[1].includes('\u0000'));
  const offsetOk = c?.o === undefined || (Number.isSafeInteger(c.o) && c.o >= 0);
  if (!c || c.s !== sort || c.f !== hash || !keysetOk || !offsetOk)
    throw new AppError('BAD_REQUEST', { detail: 'The cursor does not belong to this query' });
  return c;
}

const many = <T>(v: T[] | undefined) => (v?.length ? v : undefined);

/** On `r` = readings: the entity is the querent, the reader or mentioned. */
export const involves = (entityId: string): SQL =>
  sql`(r.querent_key = ${entityId} OR ${jsonAt(sql`r.reader`, 'id')} = ${entityId} OR EXISTS (SELECT 1 FROM reading_mentions m WHERE m.reading_id = r.id AND m.entity_id = ${entityId}))`;

/**
 * WHERE conditions for a filter, on `r` = readings. Usable by lists, history bundles and stats.
 * Not `q`: callers add the full-text match themselves (`matchingRowids`).
 */
export function filterConditions(
  userId: string,
  f: Partial<ReadingFilter> & { deleted?: 'exclude' | 'only' },
): SQL[] {
  const w: SQL[] = [sql`r.user_id = ${userId}`];
  w.push(f.deleted === 'only' ? sql`r.deleted_at IS NOT NULL` : sql`r.deleted_at IS NULL`);
  const kinds = many(f.kind);
  if (kinds) w.push(sql`r.kind IN ${kinds}`);
  if (f.status) w.push(sql`r.status = ${f.status}`);
  if (f.method) w.push(sql`r.method = ${f.method}`);
  if (f.deck_id) w.push(sql`r.deck_id = ${f.deck_id}`);
  if (f.spread_id) w.push(sql`r.spread_id = ${f.spread_id}`);
  for (const c of f.canonical ?? [])
    w.push(
      sql`EXISTS (SELECT 1 FROM placements p WHERE p.reading_id = r.id AND p.canonical = ${c})`,
    );
  for (const c of f.card_ref ?? [])
    w.push(
      sql`EXISTS (SELECT 1 FROM placements p WHERE p.reading_id = r.id AND p.card_ref = ${c})`,
    );
  if (f.orientation_key)
    w.push(
      sql`EXISTS (SELECT 1 FROM placements p WHERE p.reading_id = r.id AND p.orientation_key = ${f.orientation_key})`,
    );
  if (f.querent) w.push(sql`r.querent_key = ${f.querent}`);
  if (f.mentions_entity_id)
    w.push(
      sql`EXISTS (SELECT 1 FROM reading_mentions m WHERE m.reading_id = r.id AND m.entity_id = ${f.mentions_entity_id})`,
    );
  if (f.entity_id) w.push(involves(f.entity_id));
  for (const t of f.tags ?? [])
    w.push(sql`EXISTS (SELECT 1 FROM reading_tags t WHERE t.reading_id = r.id AND t.name = ${t})`);
  if (f.question_category) w.push(sql`r.question_category = ${f.question_category}`);
  if (f.from) w.push(sql`r.occurred_ms >= ${epochMs(f.from)}`);
  if (f.to) w.push(sql`r.occurred_ms < ${epochMs(f.to)}`);
  // scope: correlated to r.id; the outer query carries the user filter in where[]
  const photo = sql`EXISTS (SELECT 1 FROM attachments a WHERE a.owner_type = 'reading' AND a.owner_id = r.id AND a.deleted_at IS NULL)`;
  if (f.has_photo !== undefined) w.push(f.has_photo ? photo : sql`NOT ${photo}`);
  const followup = sql`EXISTS (SELECT 1 FROM followups fu WHERE fu.reading_id = r.id AND fu.deleted_at IS NULL)`;
  if (f.has_followup !== undefined) w.push(f.has_followup ? followup : sql`NOT ${followup}`);
  const outcomes = many(f.outcome);
  if (outcomes)
    w.push(
      sql`EXISTS (SELECT 1 FROM followups fu WHERE fu.reading_id = r.id AND fu.deleted_at IS NULL AND fu.outcome IN ${outcomes})`,
    );
  // P10: only accepted, non-deleted interpretations count.
  const accepted = sql`i.reading_id = r.id AND i.status = 'accepted' AND i.deleted_at IS NULL`;
  if (f.author_type)
    w.push(
      sql`EXISTS (SELECT 1 FROM interpretations i WHERE ${accepted} AND i.author_type = ${f.author_type})`,
    );
  if (f.provider)
    w.push(
      sql`EXISTS (SELECT 1 FROM interpretations i WHERE ${accepted} AND i.provider = ${f.provider})`,
    );
  return w;
}

export interface ListResult {
  items: Reading[];
  next_cursor: string | null;
  snippets: Map<string, SnippetView>;
}

/** SnippetView fields of a reading, in the order the contract lists them. */
async function snippetFields(
  app: AppContext,
  userId: string,
  r: Reading,
  bodies: string,
  entityNames: string,
  own: PersonalNames,
): Promise<[SnippetView['field'], string][]> {
  return [
    ['question', r.question],
    ['context_notes', r.context_notes],
    ['interpretation', bodies],
    ['tags', r.tags.join(', ')],
    [
      'card',
      [
        ...r.placements.flatMap((p) =>
          cardNames(app, p.deck_override ?? r.deck_ref, p.card_ref, own).slice(0, 2),
        ),
        ...(await castSearchText(app, userId, r)).split('\n').filter(Boolean),
      ].join(', '),
    ],
    ['entities', entityNames.split('\n').join(', ')],
  ];
}

/**
 * PostgreSQL relevance order (ADR-0140 decision 7): there is no `bm25`, so the candidates (the readings that pass EVERY filter,
 * the user's among them, and hold every token; the newest `RELEVANCE_CANDIDATES` of them, cut in SQL after the filters) are
 * fetched with their folded document, scored in TypeScript by `searchScore` and ordered by score, then recency, then id: a total
 * order, so while the matching set and the scores do not change (no reading written or edited between two pages) an offset
 * cursor never repeats or skips a reading. A page past the candidates is empty, and `next_cursor` ends at the last of them: the
 * list never claims more than it ranked. `where` is the caller's, built by `filterConditions(userId, ...)` (P7): the user filter
 * is part of the candidate query.
 */
async function relevanceRows(
  app: AppContext,
  from: SQL,
  where: SQL[],
  q: string,
  offset: number,
  take: number,
): Promise<{ id: string; occurred_ms: number }[]> {
  const tokens = foldTokens(q);
  // scope: where[] is filterConditions(userId, ...) built by the caller
  const found = await app.db.rawRows<{ id: string; occurred_ms: number | string; doc: string }>(
    sql`SELECT r.id AS id, r.occurred_ms AS occurred_ms, d.doc AS doc FROM ${from}
        JOIN readings_search d ON d.seq = r.seq WHERE ${sql.join(where, sql` AND `)}
        ORDER BY r.occurred_ms DESC, r.id DESC LIMIT ${RELEVANCE_CANDIDATES}`,
  );
  return found
    .map((r) => ({
      id: r.id,
      occurred_ms: Number(r.occurred_ms),
      score: searchScore(r.doc, tokens),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.occurred_ms - a.occurred_ms ||
        (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
    )
    .slice(offset, offset + take)
    .map(({ id, occurred_ms }) => ({ id, occurred_ms }));
}

export async function listReadings(
  app: AppContext,
  userId: string,
  q: ListQuery,
): Promise<ListResult> {
  const { cursor, limit, sort, ...filter } = q;
  const own = await personalNames(app, userId);
  const hash = filterHash(filter);
  const c = cursor ? decodeCursor(cursor, sort, hash) : undefined;
  const where = filterConditions(userId, filter);
  const fts = filter.q ? matchingRowids(filter.q) : undefined;
  if (filter.q && !fts) return { items: [], next_cursor: null, snippets: new Map() };
  const from = fts ? sql`readings r JOIN (${fts.sql}) f ON f.rowid = r.seq` : sql`readings r`;
  const desc = sort !== 'occurred_asc';
  if (c?.k && sort !== 'relevance')
    where.push(
      desc
        ? sql`(r.occurred_ms < ${c.k[0]} OR (r.occurred_ms = ${c.k[0]} AND r.id < ${c.k[1]}))`
        : sql`(r.occurred_ms > ${c.k[0]} OR (r.occurred_ms = ${c.k[0]} AND r.id > ${c.k[1]}))`,
    );
  const order =
    sort === 'relevance'
      ? sql`f.rank ASC, r.occurred_ms DESC, r.id DESC`
      : desc
        ? sql`r.occurred_ms DESC, r.id DESC`
        : sql`r.occurred_ms ASC, r.id ASC`;
  const offset = sort === 'relevance' ? (c?.o ?? 0) : 0;
  // SQLite ranks in SQL (bm25, above); PostgreSQL has no rank to sort by and scores the candidates here
  const rows =
    fts && filter.q && sort === 'relevance' && backend === 'pg'
      ? await relevanceRows(app, from, where, filter.q, offset, limit + 1)
      : await app.db.rawRows<{ id: string; occurred_ms: number }>(
          sql`SELECT r.id AS id, r.occurred_ms AS occurred_ms FROM ${from} WHERE ${sql.join(where, sql` AND `)}
        ORDER BY ${order} LIMIT ${limit + 1} OFFSET ${offset}`,
        );
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const next: Cursor | undefined =
    rows.length > limit && last
      ? sort === 'relevance'
        ? { s: sort, f: hash, o: offset + limit }
        : { s: sort, f: hash, k: [last.occurred_ms, last.id] }
      : undefined;
  // scope: ids come from the page selected with the user filter above
  const byId = new Map(
    page.length
      ? await Promise.all(
          (
            await app.db.rows(
              app.db
                .select()
                .from(readings)
                .where(
                  inArray(
                    readings.id,
                    page.map((r) => r.id),
                  ),
                ),
            )
          ).map(async (row) => [row.id, await toReading(app.db, row, false)] as const),
        )
      : [],
  );
  const items = page.flatMap((r) => byId.get(r.id) ?? []);
  const snippets = new Map<string, SnippetView>();
  if (filter.q)
    for (const r of items) {
      // scope: rowid of an item of the caller's own page
      const row = await app.db.rawRow<{ b: string | null; e: string | null }>(indexedTextOf(r.id));
      const s = snippet(
        filter.q,
        await snippetFields(app, userId, r, row?.b ?? '', row?.e ?? '', own),
      );
      if (s) snippets.set(r.id, s);
    }
  return { items, next_cursor: next ? encodeCursor(next) : null, snippets };
}

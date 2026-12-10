// Entity lists and `@` suggestions. Live entities only unless the trash is asked for (`deleted=only`).
import {
  AppError,
  type EntityListQuery,
  type EntitySuggestion,
  type EntitySuggestQuery,
  type EntitySummary,
} from '@seshatlas/core';
import { and, count, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import { entities, entityStories } from '../db/schema.js';
import { ftsRowids } from '../search/fts.js';
import { foldName } from './mentions.js';
import { aliasesOf, consentStatus, mentionTargets, readingCounts } from './store.js';

type ListQuery = z.output<typeof EntityListQuery>;

interface Cursor {
  f: string;
  k: [string, string];
}

function decodeCursor(raw: string, hash: string): Cursor {
  let c: Cursor | undefined;
  try {
    c = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Cursor;
  } catch {
    c = undefined;
  }
  if (
    !c ||
    c.f !== hash ||
    !Array.isArray(c.k) ||
    typeof c.k[0] !== 'string' ||
    typeof c.k[1] !== 'string' ||
    c.k[0].includes('\0') || // a NUL means somebody edited the cursor: refused, never cleaned (ADR-0156)
    c.k[1].includes('\0')
  )
    throw new AppError('BAD_REQUEST', { detail: 'The cursor does not belong to this query' });
  return c;
}

export async function listEntities(
  app: AppContext,
  userId: string,
  query: ListQuery,
): Promise<{ items: EntitySummary[]; next_cursor: string | null }> {
  const { cursor, limit, ...filter } = query;
  const hash = sha256Hex(JSON.stringify(Object.entries(filter).sort())).slice(0, 16);
  const where: SQL[] = [
    sql`e.user_id = ${userId}`,
    filter.deleted === 'only' ? sql`e.deleted_at IS NOT NULL` : sql`e.deleted_at IS NULL`,
  ];
  if (filter.type?.length) where.push(sql`e.type IN ${filter.type}`);
  if (filter.is_client !== undefined) where.push(sql`e.is_client = ${filter.is_client ? 1 : 0}`);
  if (filter.q) {
    const fts = ftsRowids('entities_fts', filter.q);
    if (!fts) return { items: [], next_cursor: null };
    where.push(sql`e.seq IN (SELECT rowid FROM (${fts.sql}))`);
  }
  if (cursor) {
    const [name, id] = decodeCursor(cursor, hash).k;
    where.push(sql`(e.name_key > ${name} OR (e.name_key = ${name} AND e.id > ${id}))`);
  }
  // scope: where[] starts with e.user_id = userId (built above)
  const keys = await app.db.rawRows<{ id: string; name_key: string }>(
    sql`SELECT e.id AS id, e.name_key AS name_key FROM entities e WHERE ${sql.join(where, sql` AND `)}
        ORDER BY e.name_key ASC, e.id ASC LIMIT ${limit + 1}`,
  );
  const last = keys.slice(0, limit).at(-1);
  const ids = keys.slice(0, limit).map((r) => r.id);
  // scope: ids come from the user-filtered key query above
  const byId = new Map(
    ids.length
      ? (await app.db.rows(app.db.select().from(entities).where(inArray(entities.id, ids)))).map(
          (r) => [r.id, r],
        )
      : [],
  );
  const page = ids.flatMap((id) => byId.get(id) ?? []);
  const aliases = await aliasesOf(app.db, ids);
  const readingsOf = await readingCounts(app.db, userId, ids);
  const stories = new Map(
    ids.length
      ? (
          await app.db.rows(
            app.db
              .select({ id: entityStories.entity_id, n: count() })
              .from(entityStories)
              .where(and(inArray(entityStories.entity_id, ids), isNull(entityStories.deleted_at)))
              .groupBy(entityStories.entity_id),
          )
        ).map((s) => [s.id, s.n])
      : [],
  );
  return {
    items: page.map((r) => ({
      id: r.id,
      type: r.type,
      name: r.name,
      aliases: aliases.get(r.id) ?? [],
      relationship: r.relationship,
      pseudonym: r.pseudonym,
      is_client: r.is_client,
      consent_status: consentStatus(r),
      story_count: stories.get(r.id) ?? 0,
      reading_count: readingsOf.get(r.id) ?? 0,
      created_at: r.created_at,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
    next_cursor:
      keys.length > limit && last
        ? Buffer.from(JSON.stringify({ f: hash, k: [last.name_key, last.id] })).toString(
            'base64url',
          )
        : null,
  };
}

/**
 * `@` autocomplete: live entities whose folded name or alias starts with (first) or contains the
 * folded query; without a query, the most recently updated.
 */
export async function suggestEntities(
  app: AppContext,
  userId: string,
  query: z.output<typeof EntitySuggestQuery>,
): Promise<EntitySuggestion[]> {
  const q = foldName(query.q ?? '');
  const rows = await app.db.rows(
    app.db
      .select({ id: entities.id, type: entities.type, updated_at: entities.updated_at })
      .from(entities)
      .where(and(eq(entities.user_id, userId), isNull(entities.deleted_at))),
  );
  const meta = new Map(rows.map((r) => [r.id, r]));
  const scored = (await mentionTargets(app.db, userId)).flatMap((t) => {
    const keys = [t.name, ...t.aliases].map(foldName);
    const rank = !q
      ? 2
      : keys[0]?.startsWith(q)
        ? 0
        : keys.some((k) => k.startsWith(q))
          ? 1
          : keys.some((k) => k.includes(q))
            ? 2
            : -1;
    return rank < 0 ? [] : [{ t, rank, updated: meta.get(t.id)?.updated_at ?? '' }];
  });
  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      (q ? foldName(a.t.name).localeCompare(foldName(b.t.name)) : 0) ||
      (a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0) ||
      (a.t.id < b.t.id ? -1 : 1),
  );
  return scored.slice(0, query.limit).map(({ t }) => ({
    id: t.id,
    type: meta.get(t.id)?.type ?? 'other',
    name: t.name,
    aliases: [...t.aliases],
  }));
}

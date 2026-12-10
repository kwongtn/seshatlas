// The pending queue (SPEC §8.6) and the audit log: session routes only. An agent's interpretation is
// invisible to every other surface until the person accepts it here (P10). A bearer token never
// reaches these handlers: the dispatcher authenticates `/api` by cookie session alone.
import {
  AppError,
  type AuditEventView,
  extractTrailer,
  type PendingItem,
  predictionDrafts,
} from '@seshatlas/core';
import { and, asc, count, desc, eq, gt, isNull, like, or, sql } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { jsonAt } from '../db/fragments.js';
import { auditEvents, interpretations, oauthClients, predictions, readings } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { acceptedPredictionRows } from '../llm/records.js';
import { recordAudit } from '../oauth/audit.js';
import { loadReading, reindexReading } from '../readings/store.js';
import { interpretationView, inventedCards, predictionView } from '../readings/views.js';
import { reqNow } from '../time.js';

type Row = typeof interpretations.$inferSelect;

/** Pending items of live readings of the user: the badge and the list share this condition. */
const waiting = (userId: string) =>
  and(
    eq(interpretations.status, 'pending'),
    eq(interpretations.channel, 'mcp'),
    isNull(interpretations.deleted_at),
    eq(readings.user_id, userId),
    isNull(readings.deleted_at),
  );

export async function pendingCount(app: AppContext, userId: string): Promise<number> {
  return (
    (
      await app.db.row(
        app.db
          .select({ n: count() })
          .from(interpretations)
          .innerJoin(readings, eq(readings.id, interpretations.reading_id))
          .where(waiting(userId)),
      )
    )?.n ?? 0
  );
}

async function view(app: AppContext, row: Row): Promise<PendingItem | undefined> {
  const reading = await loadReading(app.db, row.reading_id);
  if (!reading || reading.deleted_at !== null) return undefined;
  const clientId = row.author.type === 'llm' ? row.author.client_id : null;
  // scope: client of the caller's own pending interpretation (author.client_id)
  const client = clientId
    ? await app.db.row(app.db.select().from(oauthClients).where(eq(oauthClients.id, clientId)))
    : undefined;
  // Stored at queue time; items from an older mirror have none, so compute from the draw now.
  const invented = row.invented_cards ?? inventedCards(app, reading, row.structured);
  const stale = row.reading_revision < reading.revision;
  return {
    id: row.id,
    reading: {
      id: reading.id,
      occurred_at: reading.occurred_at,
      tz: reading.tz,
      question: reading.question,
      revision: reading.revision,
    },
    stale,
    reading_revision: row.reading_revision,
    author: row.author,
    client: client ? { id: client.id, name: client.name, status: client.status } : null,
    received_at: row.created_at,
    body_markdown: row.body_markdown,
    structured: row.structured,
    trailer_error: row.trailer_error,
    language: row.language,
    predictions: row.structured
      ? predictionDrafts(row.structured, { occurred_at: reading.occurred_at, tz: reading.tz })
      : [],
    invented_cards: invented,
    warnings: [
      ...(invented.length ? (['invented_card'] as const) : []),
      ...(row.trailer_error ? (['trailer_error'] as const) : []),
      ...(!row.structured && !row.trailer_error ? (['no_trailer'] as const) : []),
      ...(stale ? (['stale_reading'] as const) : []),
    ],
  };
}

const encode = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function decode<T>(raw: string): T {
  try {
    // a NUL in any text means somebody edited the cursor: refused, never cleaned (ADR-0156)
    return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'), (_key, v: unknown) => {
      if (typeof v === 'string' && v.includes('\0')) throw new Error('NUL');
      return v;
    }) as T;
  } catch {
    throw new AppError('BAD_REQUEST', { detail: 'Invalid cursor' });
  }
}

async function pendingRow(app: AppContext, userId: string, id: string): Promise<Row> {
  const r = (
    await app.db.row(
      app.db
        .select({ i: interpretations })
        .from(interpretations)
        .innerJoin(readings, eq(readings.id, interpretations.reading_id))
        .where(
          and(
            eq(interpretations.id, id),
            eq(interpretations.channel, 'mcp'),
            isNull(interpretations.deleted_at),
            eq(readings.user_id, userId),
            isNull(readings.deleted_at),
          ),
        ),
    )
  )?.i;
  if (!r) throw new AppError('NOT_FOUND', { detail: 'Interpretation not found' });
  if (r.status !== 'pending') throw new AppError('INTERPRETATION_NOT_PENDING');
  return r;
}

export const queueHandlers = {
  'GET /api/pending/count': async (_i, req) => ({ count: await pendingCount(req.app, uid(req)) }),

  'GET /api/pending': async ({ query }, req) => {
    const { app } = req;
    const userId = uid(req);
    const cur = query.cursor ? decode<{ t: string; id: string }>(query.cursor) : undefined;
    const where = [waiting(userId)];
    if (query.client_id)
      where.push(sql`${jsonAt(interpretations.author, 'client_id')} = ${query.client_id}`);
    if (cur)
      where.push(
        or(
          gt(interpretations.created_at, cur.t),
          and(eq(interpretations.created_at, cur.t), gt(interpretations.id, cur.id)),
        ),
      );
    const rows = (
      await app.db.rows(
        app.db
          .select({ i: interpretations })
          .from(interpretations)
          .innerJoin(readings, eq(readings.id, interpretations.reading_id))
          .where(and(...where))
          .orderBy(asc(interpretations.created_at), asc(interpretations.id))
          .limit(query.limit + 1),
      )
    ).map((r) => r.i);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: (await Promise.all(page.map((r) => view(app, r)))).flatMap((v) => v ?? []),
      next_cursor:
        rows.length > query.limit && last ? encode({ t: last.created_at, id: last.id }) : null,
    };
  },

  'POST /api/interpretations/:id/accept': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const row = await pendingRow(app, userId, params.id);
    const reading = await loadReading(app.db, row.reading_id);
    if (!reading) throw new AppError('NOT_FOUND');
    const now = await reqNow(req);
    // An edited text may carry its own trailer; otherwise the one the person saw in the queue stands.
    let set: Partial<Row> = {};
    let structured = row.structured;
    if (body.body_markdown !== undefined) {
      const t = extractTrailer(body.body_markdown);
      structured = t.structured ?? row.structured;
      set = {
        body_markdown: t.body,
        structured,
        trailer_error: t.structured ? null : row.trailer_error,
      };
    }
    const preds = acceptedPredictionRows(row.id, reading, structured, now);
    await app.db.tx(async (tx) => {
      const claimed = (
        await tx.exec(
          tx
            .update(interpretations)
            .set({ ...set, status: 'accepted', status_changed_at: now, updated_at: now })
            .where(and(eq(interpretations.id, row.id), eq(interpretations.status, 'pending'))),
        )
      ).changes;
      if (claimed !== 1) throw new AppError('INTERPRETATION_NOT_PENDING');
      if (preds.length) await tx.exec(tx.insert(predictions).values(preds));
      await reindexReading(app, tx, row.reading_id);
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'interpretation.accepted',
        targetType: 'interpretation',
        targetId: row.id,
        details: {
          client_id: row.author.type === 'llm' ? row.author.client_id : null,
          edited: body.body_markdown !== undefined,
          predictions: preds.length,
        },
      });
    });
    const stored = await app.db.row(
      app.db.select().from(interpretations).where(eq(interpretations.id, row.id)),
    );
    if (!stored) throw new AppError('INTERNAL');
    return {
      interpretation: interpretationView(app, reading, stored),
      predictions: preds.map(predictionView),
    };
  },

  'POST /api/interpretations/:id/reject': async ({ params }, req) => {
    const { app } = req;
    const userId = uid(req);
    const row = await pendingRow(app, userId, params.id);
    const now = await reqNow(req);
    await app.db.tx(async (tx) => {
      const claimed = (
        await tx.exec(
          tx
            .update(interpretations)
            .set({ status: 'rejected', status_changed_at: now, updated_at: now })
            .where(and(eq(interpretations.id, row.id), eq(interpretations.status, 'pending'))),
        )
      ).changes;
      if (claimed !== 1) throw new AppError('INTERPRETATION_NOT_PENDING');
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'interpretation.rejected',
        targetType: 'interpretation',
        targetId: row.id,
        details: { client_id: row.author.type === 'llm' ? row.author.client_id : null },
      });
    });
    return { id: row.id, status: 'rejected' as const, status_changed_at: now };
  },

  'GET /api/audit-events': async ({ query }, req) => {
    const { app } = req;
    const userId = uid(req);
    const cur = query.cursor ? decode<{ t: string; id: string }>(query.cursor) : undefined;
    const where = [eq(auditEvents.user_id, userId)];
    if (query.actor)
      where.push(
        query.actor.endsWith(':')
          ? like(auditEvents.actor, `${query.actor.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
          : eq(auditEvents.actor, query.actor),
      );
    if (query.action) where.push(eq(auditEvents.action, query.action));
    if (query.target_type) where.push(eq(auditEvents.target_type, query.target_type));
    if (cur)
      where.push(
        sql`(${auditEvents.created_at} < ${cur.t} OR (${auditEvents.created_at} = ${cur.t} AND ${auditEvents.id} < ${cur.id}))`,
      );
    // scope: where[] starts with eq(auditEvents.user_id, userId) (built above)
    const rows = await app.db.rows(
      app.db
        .select()
        .from(auditEvents)
        .where(and(...where))
        .orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
        .limit(query.limit + 1),
    );
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const items: AuditEventView[] = page.map((e) => ({
      id: e.id,
      actor: e.actor,
      action: e.action,
      target_type: e.target_type,
      target_id: e.target_id,
      details: e.details,
      created_at: e.created_at,
    }));
    return {
      items,
      next_cursor:
        rows.length > query.limit && last ? encode({ t: last.created_at, id: last.id }) : null,
    };
  },
} satisfies Partial<Handlers>;

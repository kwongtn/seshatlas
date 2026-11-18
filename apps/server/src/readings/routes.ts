// Readings: list, create, detail, edit (revisions), trash, restore, purge.
import { AppError, newId, shortId } from '@seshatlas/core';
import { and, asc, count, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { personalNames } from '../annotations/names.js';
import { removeUnreferencedFiles } from '../attachments/files.js';
import { deleteSnapshots } from '../context/snapshots.js';
import {
  attachments,
  auditEvents,
  followups,
  interpretations,
  predictions,
  readings,
  revisions,
  tombstones,
} from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { localeChain } from '../settings/store.js';
import { serverNow } from '../time.js';
import { listReadings } from './list.js';
import { createReading, loadReading, patchReading, readingRow } from './store.js';
import { readingDetail, readingSummaries } from './views.js';

const chain = (req: Req) => localeChain(req.app, uid(req));

/** The caller's reading (trashed ones too unless `live`); NOT_FOUND otherwise. */
export function ownReading(req: Req, id: string, live = false) {
  const row = readingRow(req.app.db, id);
  if (!row || row.user_id !== uid(req) || (live && row.deleted_at !== null))
    throw notFound('Reading');
  return row;
}

function setDeleted(req: Req, id: string, deleted: boolean) {
  ownReading(req, id);
  const deleted_at = deleted ? serverNow(req.app) : null;
  // scope: by id after ownReading(req, id)
  req.app.db.update(readings).set({ deleted_at }).where(eq(readings.id, id)).run();
  return { id, deleted_at };
}

export const readingHandlers = {
  'GET /api/readings': ({ query }, req) => {
    const res = listReadings(req.app, uid(req), query);
    return {
      items: readingSummaries(
        req.app,
        res.items,
        chain(req),
        res.snippets,
        personalNames(req.app, uid(req)),
      ),
      next_cursor: res.next_cursor,
    };
  },

  'POST /api/readings': async ({ body }, req) => {
    const id = await createReading(req.app, uid(req), body);
    const reading = loadReading(req.app.db, id);
    if (!reading) throw new AppError('INTERNAL');
    return readingDetail(req.app, reading, chain(req), uid(req));
  },

  'GET /api/readings/:id': ({ params }, req) => {
    ownReading(req, params.id);
    const reading = loadReading(req.app.db, params.id);
    if (!reading) throw notFound('Reading');
    return readingDetail(req.app, reading, chain(req), uid(req));
  },

  'PATCH /api/readings/:id': async ({ params, body }, req) => {
    ownReading(req, params.id, true);
    const current = loadReading(req.app.db, params.id);
    if (!current) throw notFound('Reading');
    await patchReading(req.app, current, uid(req), body);
    const after = loadReading(req.app.db, params.id);
    if (!after) throw new AppError('INTERNAL');
    return readingDetail(req.app, after, chain(req), uid(req));
  },

  'DELETE /api/readings/:id': ({ params }, req) => setDeleted(req, params.id, true),
  'POST /api/readings/:id/restore': ({ params }, req) => setDeleted(req, params.id, false),

  'GET /api/readings/:id/revisions': ({ params }, req) => {
    ownReading(req, params.id);
    return req.app.db
      .select()
      .from(revisions)
      .where(eq(revisions.reading_id, params.id))
      .orderBy(asc(revisions.revision))
      .all();
  },

  'POST /api/readings/:id/purge': async ({ params, body }, req) => {
    const { app } = req;
    const row = ownReading(req, params.id);
    if (row.deleted_at === null) throw new AppError('READING_NOT_DELETED');
    if (body.confirm.trim().toLowerCase() !== shortId(row.id))
      throw new AppError('PURGE_CONFIRMATION_MISMATCH');
    const n = (
      table: typeof revisions | typeof interpretations | typeof predictions | typeof followups,
    ) =>
      app.db.select({ n: count() }).from(table).where(eq(table.reading_id, row.id)).get()?.n ?? 0;
    const owned = or(
      and(eq(attachments.owner_type, 'reading'), eq(attachments.owner_id, row.id)),
      and(
        eq(attachments.owner_type, 'interpretation'),
        inArray(
          attachments.owner_id,
          app.db
            .select({ id: interpretations.id })
            .from(interpretations)
            .where(eq(interpretations.reading_id, row.id)),
        ),
      ),
    );
    // scope: owned: attachments of the reading ownReading returned
    const purged = {
      revisions: n(revisions),
      interpretations: n(interpretations),
      predictions: n(predictions),
      followups: n(followups),
      attachments: app.db.select({ n: count() }).from(attachments).where(owned).get()?.n ?? 0,
    };
    // scope: owned: attachments of the reading ownReading returned
    const shas = app.db
      .select({ sha: attachments.sha256, ext: attachments.ext })
      .from(attachments)
      .where(owned)
      .all();
    const now = serverNow(app);
    app.db.transaction((tx) => {
      tx.run(sql`DELETE FROM readings_fts WHERE rowid = ${row.seq}`); // rowid = readings.seq
      // scope: owned: attachments of the reading ownReading returned
      tx.delete(attachments).where(owned).run();
      deleteSnapshots(tx, { type: 'reading', id: row.id });
      // Tag names are journal text too: drop the ones no other reading uses (mirror, backups).
      tx.run(sql`DELETE FROM tags WHERE user_id = ${row.user_id}
        AND name IN (SELECT name FROM reading_tags WHERE reading_id = ${row.id})
        AND name NOT IN (SELECT name FROM reading_tags WHERE reading_id <> ${row.id})`);
      // scope: by id of the reading ownReading returned
      tx.delete(readings)
        .where(and(eq(readings.id, row.id), isNotNull(readings.deleted_at)))
        .run();
      tx.insert(tombstones)
        .values({
          id: newId(),
          record_type: 'reading',
          record_id: row.id,
          purged_at: now,
          user_id: row.user_id,
        })
        .run();
      tx.insert(auditEvents)
        .values({
          id: newId(),
          user_id: row.user_id,
          actor: 'user',
          action: 'reading.purge',
          target_type: 'reading',
          target_id: row.id,
          details: purged,
          created_at: now,
        })
        .run();
    });
    await removeUnreferencedFiles(app, shas);
    // The WAL still holds the pre-purge pages; fold the zeroed ones in and empty it.
    app.db.$client.pragma('wal_checkpoint(TRUNCATE)');
    return { id: row.id, purged };
  },
} satisfies Partial<Handlers>;

// Readings: list, create, detail, edit (revisions), trash, restore, purge.
import { AppError, shortId } from '@seshatlas/core';
import { asc, eq } from 'drizzle-orm';
import { personalNames } from '../annotations/names.js';
import { readings, revisions } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { localeChain } from '../settings/store.js';
import { reqNow } from '../time.js';
import { listReadings } from './list.js';
import { purgeReading } from './purge.js';
import { createReading, loadReading, patchReading, ReadingChanged, readingRow } from './store.js';
import { readingDetail, readingSummaries } from './views.js';

const chain = async (req: Req) => await localeChain(req.app, uid(req));

/** The caller's reading (trashed ones too unless `live`); NOT_FOUND otherwise. */
export async function ownReading(req: Req, id: string, live = false) {
  const row = await readingRow(req.app.db, id);
  if (!row || row.user_id !== uid(req) || (live && row.deleted_at !== null))
    throw notFound('Reading');
  return row;
}

async function setDeleted(req: Req, id: string, deleted: boolean) {
  await ownReading(req, id);
  const deleted_at = deleted ? await reqNow(req) : null;
  // scope: by id after ownReading(req, id)
  const hit = await req.app.db.exec(
    req.app.db.update(readings).set({ deleted_at }).where(eq(readings.id, id)),
  );
  // A purge that committed after ownReading took the row: the serial answer is the 404 ownReading would give.
  if (hit.changes !== 1) throw notFound('Reading');
  return { id, deleted_at };
}

export const readingHandlers = {
  'GET /api/readings': async ({ query }, req) => {
    const res = await listReadings(req.app, uid(req), query);
    return {
      items: await readingSummaries(
        req.app,
        res.items,
        await chain(req),
        res.snippets,
        await personalNames(req.app, uid(req)),
      ),
      next_cursor: res.next_cursor,
    };
  },

  'POST /api/readings': async ({ body }, req) => {
    const id = await createReading(req.app, uid(req), body);
    const reading = await loadReading(req.app.db, id);
    if (!reading) throw new AppError('INTERNAL');
    return await readingDetail(req.app, reading, await chain(req), uid(req));
  },

  'GET /api/readings/:id': async ({ params }, req) => {
    await ownReading(req, params.id);
    const reading = await loadReading(req.app.db, params.id);
    if (!reading) throw notFound('Reading');
    return await readingDetail(req.app, reading, await chain(req), uid(req));
  },

  'PATCH /api/readings/:id': async ({ params, body }, req) => {
    await ownReading(req, params.id, true);
    // A write that lands between the load and the transaction (a patch of other fields, a photo) makes patchReading throw
    // ReadingChanged: load again and merge on top of it, as if this patch had run after it (H-H4b-02). Three tries, then the
    // conflict (the safe failure) for a reading that other writes keep moving.
    for (let attempt = 1; ; attempt++) {
      const current = await loadReading(req.app.db, params.id);
      if (!current || current.deleted_at !== null) throw notFound('Reading');
      try {
        await patchReading(req.app, current, uid(req), body);
        break;
      } catch (e) {
        if (!(e instanceof ReadingChanged)) throw e;
        if (attempt === 3) throw new AppError('REVISION_CONFLICT');
      }
    }
    const after = await loadReading(req.app.db, params.id);
    if (!after) throw new AppError('INTERNAL');
    return await readingDetail(req.app, after, await chain(req), uid(req));
  },

  'DELETE /api/readings/:id': async ({ params }, req) => await setDeleted(req, params.id, true),
  'POST /api/readings/:id/restore': async ({ params }, req) =>
    await setDeleted(req, params.id, false),

  'GET /api/readings/:id/revisions': async ({ params }, req) => {
    await ownReading(req, params.id);
    return await req.app.db.rows(
      req.app.db
        .select()
        .from(revisions)
        .where(eq(revisions.reading_id, params.id))
        .orderBy(asc(revisions.revision)),
    );
  },

  'POST /api/readings/:id/purge': async ({ params, body }, req) => {
    const row = await ownReading(req, params.id);
    if (row.deleted_at === null) throw new AppError('READING_NOT_DELETED');
    if (body.confirm.trim().toLowerCase() !== shortId(row.id))
      throw new AppError('PURGE_CONFIRMATION_MISMATCH');
    return purgeReading(req.app, row, await reqNow(req));
  },
} satisfies Partial<Handlers>;

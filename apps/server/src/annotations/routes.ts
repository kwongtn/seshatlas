// `/api/annotations` (ADR-0043): the person's own wording, note and review flag on pack content.
import { AppError } from '@seshatlas/core';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { userAnnotations } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { reindexReading } from '../readings/store.js';
import { localeChain } from '../settings/store.js';
import { reqNow } from '../time.js';
import {
  type AnnotationRow,
  annotationView,
  labelFor,
  listAnnotations,
  saveAnnotation,
} from './store.js';

const chain = (req: Req) => localeChain(req.app, uid(req));

/** Names feed the reading search index, so readings that show the changed target are indexed again. */
function reindexFor(req: Req, kind: string, packId: string, ref: string): void {
  const { app } = req;
  const userId = uid(req);
  const ids =
    kind === 'card'
      ? await app.db.rawRows<{ id: string }>(
          sql`SELECT DISTINCT r.id FROM readings r JOIN placements p ON p.reading_id = r.id
              WHERE r.user_id = ${userId} AND p.card_ref = ${`${packId}/${ref}`}`,
        )
      : kind === 'hexagram' || kind === 'trigram'
        ? await app.db.rawRows<{ id: string }>(
            sql`SELECT id FROM readings WHERE user_id = ${userId} AND method = ${app.packs.resolve('method', packId)?.loaded.manifest.adapter ?? packId}`,
          )
        : [];
  for (const { id } of ids) reindexReading(app, app.db, id);
}

function log(req: Req, action: string, r: AnnotationRow): void {
  // Counts and flags only: never the wording, the note or the review note.
  audit(req.app, {
    userId: uid(req),
    actor: 'user',
    action,
    target_type: 'annotation',
    target_id: r.id,
    details: {
      kind: r.kind,
      review: r.review,
      has_name: r.name !== null,
      has_note: r.note !== null,
    },
  });
}

function own(req: Req, id: string, deleted: boolean): AnnotationRow {
  const row = await req.app.db.row(req.app.db
    .select()
    .from(userAnnotations)
    .where(
      and(
        eq(userAnnotations.id, id),
        eq(userAnnotations.user_id, uid(req)),
        deleted
          ? isNotNull(userAnnotations.deleted_at)
          : sql`${userAnnotations.deleted_at} IS NULL`,
      ),
    ));
  if (!row) throw notFound('Annotation');
  return row;
}

export const annotationHandlers = {
  'GET /api/annotations': ({ query }, req) => {
    const c = chain(req);
    return {
      items: listAnnotations(req.app, uid(req), query).map((r) => annotationView(req.app, r, c)),
    };
  },

  'PUT /api/annotations': ({ body }, req) => {
    if (labelFor(req.app, body.kind, body.pack_id, body.ref, chain(req)) === null)
      throw new AppError('NOT_FOUND', { detail: 'That pack or item is not installed' });
    const { row, nameChanged } = saveAnnotation(req.app, uid(req), body);
    log(req, 'annotation.saved', row);
    if (nameChanged) reindexFor(req, row.kind, row.pack_id, row.ref);
    return annotationView(req.app, row, chain(req));
  },

  'DELETE /api/annotations/:id': ({ params }, req) => {
    const row = own(req, params.id, false);
    const deleted_at = reqNow(req);
    // scope: by id of the row own(req, id) just returned
    await req.app.db.exec(req.app.db
      .update(userAnnotations)
      .set({ deleted_at })
      .where(eq(userAnnotations.id, row.id)));
    log(req, 'annotation.deleted', row);
    if (row.name !== null) reindexFor(req, row.kind, row.pack_id, row.ref);
    return { id: row.id, deleted_at };
  },

  'POST /api/annotations/:id/restore': ({ params }, req) => {
    const row = own(req, params.id, true);
    // scope: by id of the row own(req, id, true) just returned
    await req.app.db.exec(req.app.db
      .update(userAnnotations)
      .set({ deleted_at: null })
      .where(eq(userAnnotations.id, row.id)));
    log(req, 'annotation.restored', row);
    if (row.name !== null) reindexFor(req, row.kind, row.pack_id, row.ref);
    return annotationView(req.app, { ...row, deleted_at: null }, chain(req));
  },
} satisfies Partial<Handlers>;

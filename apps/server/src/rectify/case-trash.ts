// MRE case trash (docs/handoffs/mre-contracts.md section 6, brief D2): move to the trash, restore, and purge for good. Purge is a hard delete of
// the case and its saved versions; only a tombstone and a counts-only audit row remain. Nothing here logs a title, note, answer or place.
import { AppError, newId, shortId } from '@seshatlas/core';
import { and, count, eq, isNotNull } from 'drizzle-orm';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  tombstones,
} from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { audit } from '../jobs/audit.js';
import { serverNow } from '../time.js';
import { ownCase } from './store.js';

const cases = rectificationCases;
const revisions = rectificationCaseRevisions;

/** Idempotent: trashing a trashed case keeps its first time, restoring a live one changes nothing (and neither is audited twice). */
async function setTrashed(req: Req, id: string, trashed: boolean) {
  const row = await ownCase(req, id);
  const deleted_at = trashed ? (row.deleted_at ?? serverNow(req.app)) : null;
  if (deleted_at !== row.deleted_at) {
    // scope: by id after ownCase(req, id)
    req.app.db.update(cases).set({ deleted_at }).where(eq(cases.id, row.id)).run();
    audit(req.app, {
      userId: row.user_id,
      actor: 'user',
      action: trashed ? 'rectify.case.delete' : 'rectify.case.restore',
      target_type: 'rectification_case',
      target_id: row.id,
      details: {},
    });
  }
  return { id: row.id, deleted_at };
}

export const caseTrashHandlers = {
  'DELETE /api/rectify/cases/:id': ({ params }, req) => setTrashed(req, params.id, true),

  'POST /api/rectify/cases/:id/restore': ({ params }, req) => setTrashed(req, params.id, false),

  'POST /api/rectify/cases/:id/purge': async ({ params, body }, req) => {
    const { app } = req;
    const row = await ownCase(req, params.id);
    if (row.deleted_at === null)
      throw new AppError('VALIDATION_FAILED', {
        errors: [
          {
            code: 'CASE_NOT_DELETED',
            detail: 'Move the case to the trash before purging it.',
            pointer: '/params/id',
          },
        ],
      });
    if (body.confirm.trim().toLowerCase() !== shortId(row.id))
      throw new AppError('PURGE_CONFIRMATION_MISMATCH');
    const now = serverNow(app);
    const purged = app.db.transaction((tx) => {
      const n =
        tx.select({ n: count() }).from(revisions).where(eq(revisions.case_id, row.id)).get()?.n ??
        0;
      // Explicit, though the foreign key cascades: the same code must work on a database without that pragma.
      tx.delete(revisions).where(eq(revisions.case_id, row.id)).run();
      // scope: by id of the case ownCase returned, after its revisions
      tx.delete(cases)
        .where(and(eq(cases.id, row.id), isNotNull(cases.deleted_at)))
        .run();
      tx.insert(tombstones)
        .values({
          id: newId(),
          record_type: 'rectification_case',
          record_id: row.id,
          purged_at: now,
          user_id: row.user_id,
        })
        .run();
      const counts = { revisions: n };
      tx.insert(auditEvents)
        .values({
          id: newId(),
          user_id: row.user_id,
          actor: 'user',
          action: 'rectify.case.purge',
          target_type: 'rectification_case',
          target_id: row.id,
          details: counts,
          created_at: now,
        })
        .run();
      return counts;
    });
    // The WAL still holds the pre-purge pages; fold the zeroed ones in and empty it (as the reading purge does).
    app.db.$client.pragma('wal_checkpoint(TRUNCATE)');
    return { id: row.id, purged };
  },
} satisfies Partial<Handlers>;

// MRE case trash (docs/handoffs/mre-contracts.md section 6, brief D2): move to the trash, restore, and purge for good. Purge is a hard delete of
// the case and its saved versions; only a tombstone and a counts-only audit row remain. Nothing here logs a title, note, answer or place.
import { AppError, newId, shortId } from '@seshatlas/core';
import { and, count, eq, isNotNull, isNull } from 'drizzle-orm';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  tombstones,
} from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { checkpointWal } from '../readings/purge.js';
import { reqNow } from '../time.js';
import { caseRow } from './store.js';

const cases = rectificationCases;
const revisions = rectificationCaseRevisions;

const notDeleted = () =>
  new AppError('VALIDATION_FAILED', {
    errors: [
      {
        code: 'CASE_NOT_DELETED',
        detail: 'Move the case to the trash before purging it.',
        pointer: '/params/id',
      },
    ],
  });

/**
 * Idempotent: trashing a trashed case keeps its first time, restoring a live one changes nothing (and neither is audited twice). One
 * conditional UPDATE per direction, in one transaction: only the request that changes the state audits it. A case that is already in
 * that state is read again in the same transaction; one that is gone (a purge came first) is NOT_FOUND.
 */
async function setTrashed(req: Req, id: string, trashed: boolean) {
  const userId = uid(req);
  return await req.app.db.tx(async (tx) => {
    const deleted_at = trashed ? await reqNow(req) : null;
    const hit = await tx.exec(
      tx
        .update(cases)
        .set({ deleted_at })
        .where(
          and(
            eq(cases.id, id),
            eq(cases.user_id, userId),
            trashed ? isNull(cases.deleted_at) : isNotNull(cases.deleted_at),
          ),
        ),
    );
    if (hit.changes === 1) {
      await audit(req.app, {
        userId,
        actor: 'user',
        action: trashed ? 'rectify.case.delete' : 'rectify.case.restore',
        target_type: 'rectification_case',
        target_id: id,
        details: {},
      });
      return { id, deleted_at };
    }
    const row = await caseRow(tx, id);
    if (!row || row.user_id !== userId) throw notFound('Case');
    return { id: row.id, deleted_at: row.deleted_at };
  });
}

export const caseTrashHandlers = {
  'DELETE /api/rectify/cases/:id': ({ params }, req) => setTrashed(req, params.id, true),

  'POST /api/rectify/cases/:id/restore': ({ params }, req) => setTrashed(req, params.id, false),

  'POST /api/rectify/cases/:id/purge': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const purged = await app.db.tx(async (tx) => {
      // The checks run in the transaction that deletes, in this order: a restore or a purge that committed first is seen here (CASE_NOT_DELETED,
      // NOT_FOUND), so the case is never left live without its saved versions and with a tombstone.
      const row = await caseRow(tx, params.id);
      if (!row || row.user_id !== userId) throw notFound('Case');
      if (row.deleted_at === null) throw notDeleted();
      if (body.confirm.trim().toLowerCase() !== shortId(row.id))
        throw new AppError('PURGE_CONFIRMATION_MISMATCH');
      const now = await reqNow(req);
      const n =
        (
          await tx.row(
            tx.select({ n: count() }).from(revisions).where(eq(revisions.case_id, row.id)),
          )
        )?.n ?? 0;
      // Explicit, though the foreign key cascades: the same code must work on a database without that pragma.
      await tx.exec(tx.delete(revisions).where(eq(revisions.case_id, row.id)));
      const gone = await tx.exec(
        tx
          .delete(cases)
          .where(and(eq(cases.id, row.id), eq(cases.user_id, userId), isNotNull(cases.deleted_at))),
      );
      // A claim. In one process the check above ran in this transaction, so it holds; a second writer (PostgreSQL) could have restored the case.
      if (gone.changes !== 1) throw notDeleted();
      await tx.exec(
        tx.insert(tombstones).values({
          id: newId(),
          record_type: 'rectification_case',
          record_id: row.id,
          purged_at: now,
          user_id: row.user_id,
        }),
      );
      const counts = { revisions: n };
      await tx.exec(
        tx.insert(auditEvents).values({
          id: newId(),
          user_id: row.user_id,
          actor: 'user',
          action: 'rectify.case.purge',
          target_type: 'rectification_case',
          target_id: row.id,
          details: counts,
          created_at: now,
        }),
      );
      return counts;
    });
    await checkpointWal(app, 'case'); // the purged text is still in the storage: empty or rewrite it, as the reading purge does
    return { id: params.id, purged };
  },
} satisfies Partial<Handlers>;

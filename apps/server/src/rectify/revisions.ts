// MRE saved versions (docs/handoffs/mre-contracts.md section 6.1, brief D2): list, save, read and restore. The numbering, the cap and the drop order
// live in D1's `writeRevision`; this file only routes to it. A restore never touches the person's birth data (Adopt's undo does).
import type { CaseRevisionSnapshot } from '@seshatlas/core';
import { and, desc, eq } from 'drizzle-orm';
import type { Exec } from '../db/exec.js';
import { rectificationCaseRevisions, rectificationCases } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { notFound, uid } from '../http/util.js';
import { reqNow } from '../time.js';
import { answerCount, caseRow, caseView, ownCase, writeRevision } from './store.js';

const cases = rectificationCases;
const revisions = rectificationCaseRevisions;
type RevisionRow = typeof revisions.$inferSelect;

const summaryOf = (r: RevisionRow) => ({
  revision: r.revision,
  reason: r.reason,
  engine_version: r.snapshot.engine_version,
  answer_count: answerCount(r.snapshot.answers),
  created_at: r.created_at,
});

const revisionRow = async (tx: Exec, caseId: string, revision: number): Promise<RevisionRow> => {
  const r = await tx.row(
    tx
      .select()
      .from(revisions)
      .where(and(eq(revisions.case_id, caseId), eq(revisions.revision, revision))),
  );
  if (!r) throw notFound('Revision');
  return r;
};

/** The case read again inside the transaction, so that two tabs never write over each other (an edit needs a live case). */
const liveRow = async (tx: Exec, userId: string, id: string) => {
  const row = await caseRow(tx, id);
  if (!row || row.user_id !== userId || row.deleted_at !== null) throw notFound('Case');
  return row;
};

export const revisionsHandlers = {
  // shortcut: each snapshot is parsed for its counts (no JSON query is allowed); at most max_revisions_per_case rows, upgrade if lists get slow.
  'GET /api/rectify/cases/:id/revisions': async ({ params }, req) => {
    const row = await ownCase(req, params.id);
    const items = (
      await req.app.db.rows(
        req.app.db
          .select()
          .from(revisions)
          .where(eq(revisions.case_id, row.id))
          .orderBy(desc(revisions.revision)),
      )
    ).map(summaryOf);
    return { items };
  },

  'POST /api/rectify/cases/:id/revisions': async ({ params, body }, req) => {
    const { app } = req;
    const row = await ownCase(req, params.id, { live: true });
    return await app.db.tx(async (tx) => {
      const n = await writeRevision(app, tx, await liveRow(tx, uid(req), row.id), body.reason);
      return summaryOf(await revisionRow(tx, row.id, n));
    });
  },

  'GET /api/rectify/cases/:id/revisions/:revision': async ({ params }, req) => {
    const row = await ownCase(req, params.id);
    const r = await revisionRow(req.app.db, row.id, params.revision);
    return { ...summaryOf(r), snapshot: r.snapshot };
  },

  'POST /api/rectify/cases/:id/revisions/:revision/restore': async ({ params }, req) => {
    const { app } = req;
    const row = await ownCase(req, params.id, { live: true });
    const out = await app.db.tx(async (tx) => {
      const snap: CaseRevisionSnapshot = (await revisionRow(tx, row.id, params.revision)).snapshot;
      // The snapshot is read first: keeping the current state may drop the oldest `leave` revision, which could be this one.
      await writeRevision(app, tx, await liveRow(tx, uid(req), row.id), 'before_restore');
      // scope: by id after ownCase(req, id, { live: true })
      await tx.exec(
        tx
          .update(cases)
          .set({
            answers: snap.answers,
            settings: snap.settings,
            packs: snap.packs,
            selection: snap.selection,
            engine_version: snap.engine_version,
            summary: null,
            input_hash: null,
            updated_at: await reqNow(req),
            updated_ms: app.clock(),
          })
          .where(eq(cases.id, row.id)),
      );
      const after = await caseRow(tx, row.id);
      if (!after) throw notFound('Case');
      return after;
    });
    return caseView(app, out);
  },
} satisfies Partial<Handlers>;

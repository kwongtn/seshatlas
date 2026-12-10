// The hard delete of a reading (SPEC §8.3, security review D1), lifted out of its route handler (MU.5b) so the removal of a
// whole account runs exactly the same code: search row, owned photos, snapshots, tag names, the row and everything under it.
import { AppError, newId } from '@seshatlas/core';
import { and, count, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { removeUnreferencedFiles } from '../attachments/files.js';
import { deleteSnapshots } from '../context/snapshots.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { REWRITE_HELD, rewriteAfterPurge } from '../db/purge-rewrite.js';
import { PURGE_TABLES, type PurgeKind } from '../db/purge-tables.js';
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
import { notFound } from '../http/util.js';
import { dropReadingIndex } from '../search/fts.js';
import { type ReadingRow, readingRow } from './store.js';

/** The photos a reading owns itself or through one of its interpretations (a mirror can carry those). */
const ownedBy = (db: Exec, readingId: string) =>
  or(
    and(eq(attachments.owner_type, 'reading'), eq(attachments.owner_id, readingId)),
    and(
      eq(attachments.owner_type, 'interpretation'),
      inArray(
        attachments.owner_id,
        db
          .select({ id: interpretations.id })
          .from(interpretations)
          .where(eq(interpretations.reading_id, readingId)),
      ),
    ),
  );

export type ReadingPurged = {
  revisions: number;
  interpretations: number;
  predictions: number;
  followups: number;
  attachments: number;
};

/** What a purge will remove: the counts for the audit line (the files to remove come back from `deleteReadingRows`). */
export async function readingPurgePlan(
  db: Exec,
  row: ReadingRow,
): Promise<{ purged: ReadingPurged; files: { sha: string; ext: string }[] }> {
  const n = async (
    table: typeof revisions | typeof interpretations | typeof predictions | typeof followups,
  ) =>
    (await db.row(db.select({ n: count() }).from(table).where(eq(table.reading_id, row.id))))?.n ??
    0;
  const owned = ownedBy(db, row.id);
  // scope: owned: attachments of the reading the caller already proved to be theirs
  const files = await db.rows(
    db.select({ sha: attachments.sha256, ext: attachments.ext }).from(attachments).where(owned),
  );
  return {
    purged: {
      revisions: await n(revisions),
      interpretations: await n(interpretations),
      predictions: await n(predictions),
      followups: await n(followups),
      attachments: files.length,
    },
    files,
  };
}

/**
 * The deletes of a purge, in the caller's transaction. `trashedOnly` keeps the reading's own row unless it is in the trash (the
 * route's belt and braces); `sweepTags` drops the tag names no other reading uses (an account purge deletes every tag instead).
 * Returns the stored files of the photos it deleted, for the caller to remove after the commit.
 */
export async function deleteReadingRows(
  tx: Exec,
  row: ReadingRow,
  o: { trashedOnly: boolean; sweepTags: boolean } = { trashedOnly: true, sweepTags: true },
): Promise<{ sha: string; ext: string }[]> {
  await dropReadingIndex(tx, row.seq);
  // scope: owned: attachments of the reading the caller already proved to be theirs
  const files = await tx.rows(
    tx
      .delete(attachments)
      .where(ownedBy(tx, row.id))
      .returning({ sha: attachments.sha256, ext: attachments.ext }),
  );
  await deleteSnapshots(tx, { type: 'reading', id: row.id });
  // Tag names are journal text too: drop the ones no other reading uses (mirror, backups).
  if (o.sweepTags)
    await tx.rawExec(sql`DELETE FROM tags WHERE user_id = ${row.user_id}
        AND name IN (SELECT name FROM reading_tags WHERE reading_id = ${row.id})
        AND name NOT IN (SELECT name FROM reading_tags WHERE reading_id <> ${row.id})`);
  // scope: by id of the reading the caller already proved to be theirs
  await tx.exec(
    tx
      .delete(readings)
      .where(
        and(eq(readings.id, row.id), o.trashedOnly ? isNotNull(readings.deleted_at) : undefined),
      ),
  );
  return files;
}

/**
 * What a purge does once its delete has committed, so that the purged text does not stay in the storage. `kind` names the tables it touched
 * (`PURGE_TABLES`, db/purge-tables.ts). The purge has committed, so none of this is an error of it: a rewrite that is held back or fails is a
 * warning, and the line carries nothing of the purged rows (no table, no value).
 *  - SQLite: the WAL still holds the pre-purge pages; fold the zeroed ones in and empty it. A reader in another process that began before the
 *    purge (an export, `seshatctl`) can hold it back: the purged text is still readable in the -wal file until a later checkpoint empties it (the
 *    database asks for one by itself: three retries here, and one when a read-only transaction ends, in whichever process), so say so.
 *  - PostgreSQL: the delete left the old row versions in the files of the tables it touched. Those tables are rewritten, one at a time, into new
 *    files (db/purge-rewrite.ts, ADR-0157). An older snapshot of another session defeats that, so then nothing is rewritten, the warning says
 *    so, and the rewrite is tried again after 1 s, 3 s and 10 s (and by the next purge).
 */
export async function checkpointWal(app: AppContext, kind: PurgeKind): Promise<void> {
  if (app.db.kind === 'pg') {
    const rewritten = await rewriteAfterPurge(app.db, PURGE_TABLES[kind], { log: app.log });
    if (!rewritten.done)
      app.log.warn(rewritten.code ? { code: rewritten.code } : {}, REWRITE_HELD[rewritten.reason]);
    return;
  }
  if (!(await app.db.checkpoint()))
    app.log.warn(
      'the write-ahead log still holds purged text: a reader in another process holds it back; the first checkpoint after that read ends empties it',
    );
}

/**
 * `POST /api/readings/:id/purge` after its checks: delete, leave a tombstone and an audit line (ids and counts), clean the files.
 * The route's checks read the row before this transaction (H-H4b-01): the row is read again inside it, so a restore or a second
 * purge that committed in between is a 409 or a 404 (the serial answers), and the plan and the file list are those of the rows
 * deleted here. The files are removed after the commit.
 */
export async function purgeReading(
  app: AppContext,
  row: ReadingRow,
  now: string,
): Promise<{ id: string; purged: ReadingPurged }> {
  const { purged, files } = await app.db.tx(async (tx) => {
    const current = await readingRow(tx, row.id);
    if (!current || current.user_id !== row.user_id) throw notFound('Reading');
    if (current.deleted_at === null) throw new AppError('READING_NOT_DELETED');
    const { purged } = await readingPurgePlan(tx, current);
    const files = await deleteReadingRows(tx, current);
    await tx.exec(
      tx.insert(tombstones).values({
        id: newId(),
        record_type: 'reading',
        record_id: row.id,
        purged_at: now,
        user_id: row.user_id,
      }),
    );
    await tx.exec(
      tx.insert(auditEvents).values({
        id: newId(),
        user_id: row.user_id,
        actor: 'user',
        action: 'reading.purge',
        target_type: 'reading',
        target_id: row.id,
        details: purged,
        created_at: now,
      }),
    );
    return { purged, files };
  });
  await removeUnreferencedFiles(app, files);
  await checkpointWal(app, 'reading');
  return { id: row.id, purged };
}

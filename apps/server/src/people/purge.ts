// Removing an account for good (MU.5b, docs/handoffs/mu-contracts.md 3.14, plan 3.2 "Delete", threats T14 and T18). One transaction
// deletes everything the account holds, the reading purge being the code of `POST /api/readings/:id/purge`; then the stored files no
// row needs, the account's mirror folder and the WAL. The entity delete is lean on purpose: no scrub, no replacement of a name,
// because nothing of any other account mentions these people. Called by `DELETE /api/people/:id` (an administrator, the second step
// after disabling), `DELETE /api/me` (the person) and `seshatctl users delete` (the operator).
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { AppError } from '@seshatlas/core';
import { and, count, eq, isNull } from 'drizzle-orm';
import { removeUnreferencedFiles } from '../attachments/files.js';
import { ADMINS_LOCKED, assertNotLastAdmin } from '../auth/accounts.js';
import { resetTarget } from '../auth/invites.js';
import { clearChartCache } from '../context/charts.js';
import { deleteSnapshots } from '../context/snapshots.js';
import type { AppContext } from '../context.js';
import {
  attachments,
  auditEvents,
  consentTexts,
  entities,
  exportRecords,
  invites,
  oauthClients,
  oauthRequests,
  readings,
  rectificationCases,
  reports,
  tombstones,
  users,
} from '../db/schema.js';
import { safeJoin } from '../fs.js';
import type { SessionRef } from '../http/request.js';
import { inQueue, mirrorFolderOf } from '../mirror/export.js';
import { checkpointWal, deleteReadingRows } from '../readings/purge.js';
import { dropEntityIndex } from '../search/fts.js';
import { writeAudit } from './audit.js';
import { assertStillAdmin } from './step-up.js';

/** What went, as counts: the one line an administrator's audit keeps. */
export interface AccountPurged {
  readings: number;
  entities: number;
  attachments: number;
  reports: number;
  cases: number;
  apps: number;
}

/**
 * The account's plain-file mirror: its person folder, and the mirror at the top of `mirror/` when that is the account's own (the
 * one-account layout, which holds its user id in `settings.yaml`). Dot entries stay: a mirror kept under git keeps its `.git`.
 */
async function removeMirrorOf(app: AppContext, id: string, folder: string): Promise<void> {
  const root = app.paths.mirror;
  // At the top of `mirror/` there is either one person's whole mirror (the one-account layout: `journal/`, `entities/`, ... are its own
  // folders, and a person named `journal` must not take them away) or the folders of persons.
  const flatMirror = await stat(join(root, 'index.yaml')).then(
    (f) => f.isFile(),
    () => false,
  );
  if (!flatMirror) await rm(safeJoin(root, folder), { recursive: true, force: true });
  const flat = await readFile(join(root, 'settings.yaml'), 'utf8').catch(() => '');
  if (flat.includes(id) && flatMirror)
    for (const entry of await readdir(root))
      if (!entry.startsWith('.')) await rm(join(root, entry), { recursive: true, force: true });
}

/**
 * Deletes the account `userId` and all it holds. `by` is the administrator who asked: their audit gets one `account.purged`
 * line with the account's id and these counts, never a name. The person's own audit rows go with them. A photo file another
 * account also holds stays for it (content-addressed; plan T14). Backups keep their copy until they rotate.
 */
export async function purgeAccount(
  app: AppContext,
  userId: string,
  o: { by?: string; requireDisabled?: boolean; caller?: SessionRef | null } = {},
): Promise<AccountPurged> {
  // The checks and the reads are the first statements of the transaction: another request can change the account, the
  // administrators or the photos at any await before it (c3 H-H1-01 to -04, -10).
  const { account, files, purged } = await app.db.tx(async (tx) => {
    if (o.caller !== undefined) await assertStillAdmin(tx, o.caller); // the admin route: its caller after the step-up
    const account = await tx.row(tx.select().from(users).where(eq(users.id, userId)));
    if (!account) throw new AppError('NOT_FOUND', { detail: 'Account not found' });
    if (o.requireDisabled && account.status !== 'disabled')
      throw new AppError('VALIDATION_FAILED', {
        detail: 'Disable the account before removing it.',
      });
    await assertNotLastAdmin(tx, userId);
    // What nothing can be read from once the rows are gone: the files to look at afterwards.
    const files = new Map(
      (
        await tx.rows(
          tx
            .select({ sha: attachments.sha256, ext: attachments.ext })
            .from(attachments)
            .where(eq(attachments.user_id, userId)),
        )
      ).map((f) => [`${f.sha}.${f.ext}`, f]),
    );
    const n = async (t: typeof reports | typeof rectificationCases | typeof oauthClients) =>
      (await tx.row(tx.select({ n: count() }).from(t).where(eq(t.user_id, userId))))?.n ?? 0;
    const mine = await tx.rows(tx.select().from(readings).where(eq(readings.user_id, userId)));
    const people = await tx.rows(
      tx
        .select({ id: entities.id, seq: entities.seq })
        .from(entities)
        .where(eq(entities.user_id, userId)),
    );
    const counts: AccountPurged = {
      readings: mine.length,
      entities: people.length,
      attachments: files.size,
      reports: await n(reports),
      cases: await n(rectificationCases),
      apps: await n(oauthClients),
    };
    // Authorization requests this account opened have no foreign key. An app nobody approved that only this account looked at
    // goes too: its name was shown on this account's consent page.
    const asked = await tx.rows(
      tx
        .select({ client: oauthRequests.client_id })
        .from(oauthRequests)
        .where(eq(oauthRequests.user_id, userId)),
    );
    await tx.exec(tx.delete(oauthRequests).where(eq(oauthRequests.user_id, userId)));
    const askedByOthers = async (client: string) =>
      // scope: a request of any account keeps the app; only one nobody else asked about goes
      await tx.row(
        tx
          .select({ id: oauthRequests.id })
          .from(oauthRequests)
          .where(eq(oauthRequests.client_id, client)),
      );
    for (const { client } of new Map(asked.map((r) => [r.client, r])).values())
      if (!(await askedByOthers(client)))
        // scope: an app with no owner (nobody approved it) whose last request was this account's
        await tx.exec(
          tx
            .delete(oauthClients)
            .where(and(eq(oauthClients.id, client), isNull(oauthClients.user_id))),
        );
    await tx.exec(tx.delete(oauthClients).where(eq(oauthClients.user_id, userId))); // its grants, tokens, codes, requests and usage with it
    await tx.exec(tx.delete(rectificationCases).where(eq(rectificationCases.user_id, userId))); // revisions with them
    for (const r of mine) await deleteReadingRows(tx, r, { trashedOnly: false, sweepTags: false });
    await tx.exec(tx.delete(reports).where(eq(reports.user_id, userId)));
    for (const p of people) {
      await dropEntityIndex(tx, p.seq);
      await deleteSnapshots(tx, { type: 'entity', id: p.id });
    }
    await tx.exec(tx.delete(attachments).where(eq(attachments.user_id, userId)));
    await tx.exec(tx.delete(entities).where(eq(entities.user_id, userId))); // aliases, stories, links, consents, mentions with them
    await tx.exec(tx.delete(exportRecords).where(eq(exportRecords.user_id, userId)));
    await tx.exec(tx.delete(consentTexts).where(eq(consentTexts.user_id, userId)));
    await tx.exec(tx.delete(tombstones).where(eq(tombstones.user_id, userId)));
    await tx.exec(tx.delete(auditEvents).where(eq(auditEvents.user_id, userId))); // the foreign key would only null them
    // Invitations the account made or used, and reset links aimed at it (the kind and the target live in the id).
    for (const i of await tx.rows(tx.select().from(invites)))
      if (i.created_by === userId || i.used_by === userId || resetTarget(i.id) === userId)
        await tx.exec(tx.delete(invites).where(eq(invites.id, i.id)));
    // Sessions, settings, tags, overlays, annotations, prompts, pseudonym counters and identities go by their foreign keys.
    await tx.exec(tx.delete(users).where(eq(users.id, userId)));
    if (o.by)
      await writeAudit(tx, app, {
        userId: o.by,
        action: 'account.purged',
        targetId: userId,
        details: { ...counts },
      });
    return { account, files, purged: counts };
  }, ADMINS_LOCKED);

  await removeUnreferencedFiles(app, [...files.values()]);
  const folder = mirrorFolderOf({ id: account.id, username: account.username });
  // After any export already writing this folder (it swaps its finished tree in last): else the person's journal would come back.
  await inQueue(() => removeMirrorOf(app, account.id, folder));
  clearChartCache(); // computed charts kept in memory hold birth data (ADR-0047)
  await checkpointWal(app, 'person');
  app.log.info({ user: userId, ...purged }, 'account purged');
  return purged;
}

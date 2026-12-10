// Entity transfer import (ET.2, ADR-0117 section 4.6): the commit. It runs the plan again on the same bytes (the account may
// have changed since the dry run), refuses a plan with a blocking issue, computes the derived context, copies the photo
// files, and then writes everything in ONE transaction in the mirror import's order: entries, then their links, then the
// readings and the rows under them. The transaction starts by checking that what the plan read of the account is still so
// (`planHolds`, and the quota): the plan, the charts and the file copies awaited, so another request could have changed a merge
// target meanwhile, and a plan that no longer holds is refused (decision 15), never written back over the newer value. A file
// this import copied is removed again when the transaction fails. The audit line holds counts only.
import { createHash } from 'node:crypto';
import {
  AppError,
  type ContextSnapshot,
  newId,
  type TransferImportCommitted,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import {
  assertDiskRoom,
  assertQuota,
  attachmentPath,
  removeUnreferencedFiles,
  withFileLock,
} from '../../attachments/files.js';
import { chartSource, verifiedEntitySnapshots } from '../../context/charts.js';
import { freshSnapshots, providerOptions, writeSnapshots } from '../../context/snapshots.js';
import type { AppContext } from '../../context.js';
import { type Exec, isUniqueViolation } from '../../db/exec.js';
import {
  auditEvents,
  consentRecords,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
} from '../../db/schema.js';
import { exists, writeAtomic } from '../../fs.js';
import {
  insertAttachments,
  insertFollowups,
  insertInterpretations,
  insertPredictions,
  insertReading,
} from '../../mirror/import.js';
import { reindexReading } from '../../readings/store.js';
import { userNow } from '../../time.js';
import { lunarDateOf } from '../birth.js';
import { foldName } from '../mentions.js';
import {
  allocatePseudonym,
  type EntityRow,
  mentionTargets,
  reindexEntity,
  reindexReadingsOf,
} from '../store.js';
import { type ParsedOptions, type Plan, type PlannedEntity, plan, planHolds } from './plan.js';
import { readTransferZip } from './zip-read.js';

const CHANGED = 'Something in this account changed while the import ran. Check again.';

/** One lock per photo file, taken in sorted order, so a purge cannot remove a file between its copy and the rows that use it. */
async function withLocks<T>(shas: readonly string[], fn: () => Promise<T>): Promise<T> {
  const [first, ...rest] = shas;
  return first === undefined ? fn() : withFileLock(first, () => withLocks(rest, fn));
}

/** The next free "Person A" that is no name or alias of this account or of this import (a redaction would swap a name for itself). */
async function freshPseudonym(
  tx: Exec,
  userId: string,
  type: EntityRow['type'],
  taken: ReadonlySet<string>,
): Promise<string> {
  for (;;) {
    const label = await allocatePseudonym(tx, userId, type);
    if (!taken.has(foldName(label))) return label;
  }
}

async function writeAliases(tx: Exec, id: string, aliases: readonly string[]): Promise<void> {
  await tx.exec(tx.delete(entityAliases).where(eq(entityAliases.entity_id, id)));
  if (aliases.length)
    await tx.exec(
      tx
        .insert(entityAliases)
        .values(aliases.map((alias, position) => ({ entity_id: id, alias, position }))),
    );
}

/** Writes the entries: creates first (links wait until every row exists), then the merges. Returns the ids to re-index. */
async function writeEntities(
  app: AppContext,
  tx: Exec,
  userId: string,
  planned: readonly PlannedEntity[],
  now: string,
  charts: ReadonlyMap<string, ContextSnapshot[]>,
): Promise<{ indexed: Set<string>; renamed: Set<string> }> {
  const taken = new Set<string>();
  for (const t of await mentionTargets(tx, userId))
    for (const n of [t.name, ...t.aliases]) taken.add(foldName(n));
  for (const p of planned) {
    if (p.create) for (const n of [p.name, ...p.create.aliases]) taken.add(foldName(n));
    if (p.merge)
      for (const n of [p.merge.result.next.name, ...p.merge.result.next.aliases])
        taken.add(foldName(n));
  }
  const indexed = new Set<string>();
  const renamed = new Set<string>();

  for (const p of planned) {
    const c = p.create;
    if (!c || !p.finalId) continue;
    const e = p.incoming;
    const id = p.finalId;
    const pseudonym = await freshPseudonym(tx, userId, e.type, taken);
    await tx.exec(
      tx.insert(entities).values({
        id,
        user_id: userId,
        type: e.type,
        name: p.name,
        name_key: foldName(p.name),
        relationship: c.relationship,
        summary: c.summary,
        pseudonym,
        pseudonym_key: foldName(pseudonym),
        privacy_class: c.privacy_class,
        is_client: c.is_client,
        // a refusal of the file stays; a grant was reset to null by the plan
        consent: c.consent,
        gender: c.gender,
        spellings: c.spellings,
        birth: c.birth,
        birth_lunar: c.birth ? lunarDateOf(c.birth) : null,
        property: c.property,
        client: c.client,
        created_at: e.created_at,
        updated_at: e.updated_at,
        deleted_at: null,
      }),
    );
    await writeAliases(tx, id, c.aliases);
    for (const s of c.stories) await tx.exec(tx.insert(entityStories).values(s));
    for (const r of c.consents) await tx.exec(tx.insert(consentRecords).values(r));
    indexed.add(id);
  }
  for (const p of planned)
    if (p.create && p.finalId)
      for (const [position, l] of p.create.links.entries())
        await tx.exec(
          tx.insert(entityLinks).values({
            entity_id: p.finalId,
            target_id: l.target_id,
            relation: l.relation,
            note: l.note,
            position,
          }),
        );

  for (const p of planned) {
    if (!p.merge?.result.changed) continue;
    const { target, result: r } = p.merge;
    const id = target.id;
    const set = {
      ...(r.patch.name !== undefined
        ? { name: r.patch.name, name_key: foldName(r.patch.name) }
        : {}),
      ...(r.patch.relationship !== undefined ? { relationship: r.patch.relationship } : {}),
      ...(r.patch.summary !== undefined ? { summary: r.patch.summary } : {}),
      ...(r.patch.gender !== undefined ? { gender: r.patch.gender } : {}),
      ...(r.patch.spellings !== undefined ? { spellings: r.patch.spellings } : {}),
      ...(r.patch.birth !== undefined
        ? { birth: r.patch.birth, birth_lunar: r.patch.birth ? lunarDateOf(r.patch.birth) : null }
        : {}),
      ...(r.patch.property !== undefined ? { property: r.patch.property } : {}),
      ...(r.patch.privacy_class !== undefined ? { privacy_class: r.patch.privacy_class } : {}),
      updated_at: now,
    };
    await tx.exec(
      tx
        .update(entities)
        .set(set)
        .where(and(eq(entities.id, id), eq(entities.user_id, userId))),
    );
    if (r.aliasesChanged) await writeAliases(tx, id, r.next.aliases);
    for (const s of r.storyAdds)
      await tx.exec(tx.insert(entityStories).values({ ...s, entity_id: id }));
    for (const s of r.storyEdits)
      await tx.exec(
        tx
          .update(entityStories)
          .set({ date: s.date, text: s.text, tags: s.tags, updated_at: now })
          .where(and(eq(entityStories.id, s.id), eq(entityStories.entity_id, id))),
      );
    for (const l of r.linkAdds)
      await tx.exec(
        tx.insert(entityLinks).values({
          entity_id: id,
          target_id: l.target_id,
          relation: l.relation,
          note: l.note,
          position: l.position,
        }),
      );
    for (const l of r.linkNotes)
      await tx.exec(
        tx
          .update(entityLinks)
          .set({ note: l.note })
          .where(
            and(
              eq(entityLinks.entity_id, id),
              eq(entityLinks.target_id, l.target_id),
              eq(entityLinks.relation, l.relation),
            ),
          ),
      );
    indexed.add(id);
    if (r.patch.name !== undefined || r.aliasesChanged) renamed.add(id);
  }

  for (const [id, snaps] of charts) await writeSnapshots(tx, { type: 'entity', id }, snaps);
  for (const id of indexed) await reindexEntity(tx, id);
  for (const id of renamed) await reindexReadingsOf(app, tx, userId, id);
  return { indexed, renamed };
}

/** Writes a plan with no blocking issue. Throws before the first write when a derived value cannot be computed. */
export async function commitPlan(
  app: AppContext,
  userId: string,
  p: Plan,
): Promise<TransferImportCommitted> {
  const { work, report } = p;
  const now = await userNow(app, userId);

  // Derived context first (P3): it awaits, and nothing is written yet.
  const charts = new Map<string, ContextSnapshot[]>();
  for (const pe of work.entities) {
    // `type` and `property` belong to the Feng Shui chart (MM.7), `spellings` to numerology and gematria (MM.3c): a facing or a spelling
    // changed by a merge refreshes the chart like a birth does.
    const { patch, next } = pe.merge?.result ?? {};
    const subject = pe.create
      ? {
          birth: pe.create.birth,
          gender: pe.create.gender,
          type: pe.incoming.type,
          property: pe.create.property,
          spellings: pe.create.spellings,
        }
      : pe.merge &&
          next &&
          (patch?.birth !== undefined ||
            patch?.gender !== undefined ||
            patch?.property !== undefined ||
            patch?.spellings !== undefined)
        ? {
            birth: next.birth,
            gender: next.gender,
            type: pe.merge.target.type,
            property: next.property,
            spellings: next.spellings,
          }
        : undefined;
    if (!subject || !pe.finalId) continue;
    charts.set(
      pe.finalId,
      (await verifiedEntitySnapshots(app, await chartSource(app, userId), subject, [])).snapshots,
    );
  }
  const context = new Map<string, ContextSnapshot[]>();
  for (const r of work.readings) {
    const f = r.front;
    context.set(
      f.id,
      (
        await freshSnapshots(
          app,
          { occurred_at: f.occurred_at, tz: f.tz, location: f.location ?? null },
          await providerOptions(app, userId),
          [],
          false,
          undefined,
          now,
        )
      ).snapshots,
    );
  }

  const files = [...work.files.values()].sort((a, b) => (a.sha < b.sha ? -1 : 1));
  if (files.length) await assertDiskRoom(app);
  // files that were not there before this import wrote them: the only ones it may take away again
  const created: { sha: string; ext: string }[] = [];
  const result = {
    entities_created: work.entities.filter((e) => e.create).length,
    entities_merged: work.entities.filter((e) => e.merge).length,
    readings_imported: work.readings.length,
    attachments_added: work.attachmentRows,
  };
  try {
    await withLocks([...new Set(files.map((f) => f.sha))], async () => {
      for (const f of files) {
        const to = attachmentPath(app, f.sha, f.ext);
        const had = await exists(to);
        // Always written, as an upload does (T14): how long the import takes must not say whether someone already holds these bytes.
        await writeAtomic(to, f.data);
        if (!had) created.push({ sha: f.sha, ext: f.ext });
      }
      // Nothing awaits from here to the end of the transaction.
      await app.db.tx(async (tx) => {
        // The plan was made before the awaits above: a merge target changed, trashed or removed meanwhile, a name that has become
        // a pseudonym, or a quota filled by another upload is refused, not written over.
        if (!(await planHolds(tx, userId, work)))
          throw new AppError('TRANSFER_BLOCKED', { detail: CHANGED });
        if (work.attachmentBytes > 0)
          try {
            await assertQuota(app, userId, work.attachmentBytes, tx);
          } catch (e) {
            // an AppError after the statements ran, not a failed statement: the transaction is intact. The answer of a blocked plan.
            if ((e as { code?: string }).code !== 'QUOTA_EXCEEDED') throw e;
            throw new AppError('TRANSFER_BLOCKED', {
              errors: [{ code: 'QUOTA_EXCEEDED', detail: 'See the dry run.', pointer: '/issues' }],
            });
          }
        await writeEntities(app, tx, userId, work.entities, now, charts);
        for (const r of work.readings)
          await insertReading(app, tx, userId, r, context.get(r.front.id) ?? []);
        await insertInterpretations(
          tx,
          work.readings.flatMap((r) => r.interpretations),
        );
        await insertPredictions(
          tx,
          work.readings.flatMap((r) => r.predictions),
        );
        await insertFollowups(
          tx,
          work.readings.flatMap((r) => r.followups),
        );
        await insertAttachments(
          tx,
          userId,
          work.readings.flatMap((r) => r.attachments),
        );
        for (const r of work.readings) await reindexReading(app, tx, r.front.id);
        await tx.exec(
          tx.insert(auditEvents).values({
            id: newId(),
            user_id: userId,
            actor: 'user',
            action: 'entity.transfer_import',
            target_type: 'entity',
            target_id: work.rootId,
            // counts only: never a name, a text or a placeholder name
            details: {
              ...result,
              entities_skipped: work.entities.filter((e) => e.action === 'skip').length,
              placeholders: work.entities.filter((e) => e.incoming.role === 'placeholder').length,
              readings_in_file: report.readings.in_zip,
              already_here: report.readings.already_here,
              unresolved: report.readings.unresolved,
              bytes: work.attachmentBytes,
              sha256: work.zipSha256,
            },
            created_at: now,
          }),
        );
      });
    });
  } catch (e) {
    // under the file lock and only where no row of any account uses the file (another upload may have claimed it meanwhile)
    await removeUnreferencedFiles(app, created);
    // an id taken while the import ran: the person checks again, as for any other change
    if (isUniqueViolation(e)) throw new AppError('TRANSFER_BLOCKED', { detail: CHANGED, cause: e });
    throw e;
  }
  app.log.info(result, 'entity transfer imported');
  // Whether an incoming id was kept is visible here, and in the id of every entry this import created: "keep the id when free"
  // cannot hide it (compare `root_id`, or any new row's id, with the id in the file). It tells something only to a caller who
  // already holds the id (a free id is kept, a held one is replaced), so it is no way to find an id. The dry run never shows it
  // (its report holds no final id), and `root_id` is needed to take the person to the entry; ADR-0117 records it.
  return { root_id: work.rootId, ...result };
}

/** Reads the zip, plans, and (when `dryRun` is false) writes. The answer is the plan's report in both modes. */
export async function runImport(
  app: AppContext,
  userId: string,
  bytes: Uint8Array,
  options: ParsedOptions,
  dryRun: boolean,
) {
  const p = await plan(
    app,
    userId,
    await readTransferZip(bytes, { photos: options.readings === 'import' }),
    options,
    dryRun,
    createHash('sha256').update(bytes).digest('hex'),
  );
  if (dryRun) return p.report;
  if (p.report.blocking)
    throw new AppError('TRANSFER_BLOCKED', {
      errors: [
        ...p.report.issues
          .filter((i) => i.severity === 'blocking')
          .map((i) => ({ code: i.code, detail: 'See the dry run.', pointer: '/issues' })),
        ...p.report.entities.flatMap((e) =>
          e.issues
            .filter((i) => i.severity === 'blocking')
            .map((i) => ({
              code: i.code,
              detail: 'See the dry run.',
              pointer: `/entities/${e.id}`,
            })),
        ),
      ],
    });
  return { ...p.report, dry_run: false, committed: await commitPlan(app, userId, p) };
}

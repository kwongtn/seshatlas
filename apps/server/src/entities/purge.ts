// Entity purge (SPEC P7 "per-entity deletion", §13; ADR-0017, ADR-0024): the hard delete of a trashed
// entity. Same approach as the reading purge (docs/security-review.md D1): `secure_delete` zeroes freed
// pages, FTS5 secure-delete drops the entity's tokens, the WAL is checkpointed and emptied, and only a
// tombstone and an AuditEvent with ids and counts remain.
//
// Where the person is the querent or reader of a reading, the purge replaces them (a placeholder derived
// from the id and a per-install secret, or "anonymous"), in the reading, in every revision snapshot, and
// drops the id from export records. Optionally it also rewrites `@Name` (and plain name) text. That
// rewrites history, an explicit and irreversible exception to P3 the person confirms by typing; the plan
// is computed first, so the preview route shows exactly the counts the purge then produces, and the checks,
// the plan and every write run in one transaction (nothing can change between them; a failure leaves
// nothing half-purged). Only the stored files and the checkpoint come after the commit.
//
// A client (M9, D10): every report of the client goes (a frozen report holds the name, whatever the scrub
// says), and the text of its sessions (`session.client_visible_summary`, `session.booking_ref`) is rewritten
// like the question and notes of any reading: only while the scrub is on. The tombstone and the audit row stay.
// The same scrub reaches the M9 text of the OTHER people: a client's intake notes and referral source, and the
// frozen reports of other clients (security review G1). A contact is ciphertext and is never opened here.
import {
  AppError,
  type ClientStored,
  type EntityPurgePreview,
  type EntityPurgeResult,
  type Horizon,
  newId,
  type PurgeReplacement,
  type PurgeScrub,
  type ReadingCore,
  type ReportContent,
  shortId,
  spellingTerms,
  type Trailer,
} from '@seshatlas/core';
import { and, count, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { removeUnreferencedFiles } from '../attachments/files.js';
import { hmac, sha256Hex } from '../auth/crypto.js';
import { clearChartCache } from '../context/charts.js';
import { deleteSnapshots } from '../context/snapshots.js';
import type { Exec } from '../db/exec.js';
import { jsonArrayHas, jsonAt } from '../db/fragments.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  contextSnapshots,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
  exportRecords,
  followups,
  interpretations,
  placements,
  predictions,
  readingMentions,
  readings,
  reports,
  revisions,
  tombstones,
} from '../db/schema.js';
import type { Req } from '../http/request.js';
import { notFound } from '../http/util.js';
import { checkpointWal } from '../readings/purge.js';
import { reindexReading } from '../readings/store.js';
import { applyCasePurge, type CasePurgePlan, planCasePurge } from '../rectify/purge.js';
import { dropEntityIndex } from '../search/index.js';
import { reqNow } from '../time.js';
import {
  scrubCast,
  scrubClient,
  scrubHorizon,
  scrubReadingFields,
  type TextScrubber,
  textScrubber,
} from './scrub.js';
import { type EntityRow, ownEntity, reindexEntity } from './store.js';

const PLACEHOLDER_PURPOSE = 'purge-placeholder:v1';

/**
 * The 8 hex characters that stand for a purged person: SHA-256 over the entity id mixed with a salt
 * derived from the install's secret (HMAC with a purpose label, as the ICS token is, ADR-0007). The name
 * is never hashed: names are guessable. Without the secret nobody can recompute it from an id.
 */
export function placeholderFor(secret: Uint8Array, entityId: string): string {
  return sha256Hex(`${hmac(secret, PLACEHOLDER_PURPOSE)}:${entityId.toLowerCase()}`).slice(0, 8);
}

type Changed = EntityPurgePreview['changes'];

/** A planned write: the row's key and only the columns that change. */
interface Plan {
  replacement: string;
  changes: Changed;
  removed: EntityPurgePreview['removed'];
  readings: { id: string; set: Partial<typeof readings.$inferInsert> }[];
  notes: { id: string; note: string }[];
  revisions: { id: string; snapshot: ReadingCore; reason: string | null }[];
  interpretations: { id: string; reading: string; body: string; structured: Trailer | null }[];
  predictions: { id: string; text: string; horizon: Horizon }[];
  followups: { id: string; text: string }[];
  captions: { id: string; caption: string }[];
  entities: {
    id: string;
    summary: string;
    relationship: string | null;
    /** Set only when a text of the client block changes. */
    client?: ClientStored;
  }[];
  reports: { id: string; content: ReportContent }[];
  stories: { id: string; text: string }[];
  notesOfLinks: { entity_id: string; target_id: string; relation: string; note: string }[];
  /** Readings whose search row needs rewriting (changed rows, notes and interpretations). */
  reindexReadings: Set<string>;
  reindexEntities: Set<string>;
  files: { sha: string; ext: string }[];
  /** MRE cases of the person: detached, and their own words scrubbed with the rest. */
  cases: CasePurgePlan;
}

/** `db` is the transaction that applies the plan (purge), or the read-only one of the preview (ADR-0149): the plan only reads. */
async function plan(
  db: Exec,
  req: Req,
  row: EntityRow,
  replace: PurgeReplacement,
  scrub: PurgeScrub,
): Promise<Plan> {
  const { app } = req;
  const id = row.id;
  const user = row.user_id;
  const replacement = replace === 'anonymous' ? 'anonymous' : placeholderFor(app.secret, id);
  const anonymous = { type: 'anonymous' as const, label: replacement };

  // Names of everyone else (live or trashed): shared terms are left alone, longer names are guarded.
  const others = (
    await db.rows(
      db
        .select({ n: entities.name, p: entities.pseudonym, a: entityAliases.alias })
        .from(entities)
        .leftJoin(entityAliases, eq(entityAliases.entity_id, entities.id))
        .where(and(eq(entities.user_id, user), ne(entities.id, id))),
    )
  ).flatMap((r) => [r.n, r.p, ...(r.a ? [r.a] : [])]);
  const spelled = (
    await db.rows(
      db
        .select({ s: entities.spellings })
        .from(entities)
        .where(and(eq(entities.user_id, user), ne(entities.id, id))),
    )
  ).flatMap((r) => spellingTerms(r.s));
  const aliases = (
    await db.rows(
      db
        .select({ alias: entityAliases.alias })
        .from(entityAliases)
        .where(eq(entityAliases.entity_id, id))
        .orderBy(entityAliases.position),
    )
  ).map((a) => a.alias);
  const fix: TextScrubber = textScrubber(
    { name: row.name, aliases, spellings: spellingTerms(row.spellings), pseudonym: row.pseudonym },
    [...new Set([...others, ...spelled])],
    replacement,
    scrub,
  );
  const text = (s: string) => (fix.idle ? s : fix.text(s));

  const out: Plan = {
    replacement,
    changes: {
      readings: 0,
      as_querent: 0,
      as_reader: 0,
      mentioned_in: 0,
      revisions: 0,
      interpretations: 0,
      predictions: 0,
      followups: 0,
      other_entities: 0,
      stories: 0,
      captions: 0,
      skipped_terms: fix.skipped,
    },
    removed: { stories: 0, links: 0, consent_records: 0, snapshots: 0, attachments: 0 },
    readings: [],
    notes: [],
    revisions: [],
    interpretations: [],
    predictions: [],
    followups: [],
    captions: [],
    entities: [],
    reports: [],
    stories: [],
    notesOfLinks: [],
    reindexReadings: new Set(),
    reindexEntities: new Set(),
    files: [],
    cases: await planCasePurge(db, user, id, fix),
  };
  const mine = db.select({ id: readings.id }).from(readings).where(eq(readings.user_id, user));
  const touched = new Set<string>();
  const reindex = new Set<string>();

  // Readings: the person replaced where querent or reader, unlinked where mentioned, text scrubbed.
  const refers = or(
    eq(readings.querent_key, id),
    sql`${jsonAt(readings.reader, 'id')} = ${id}`,
    jsonArrayHas(readings.mentions, id),
  );
  for (const r of await db.rows(
    db
      .select({
        id: readings.id,
        querent: readings.querent,
        reader: readings.reader,
        mentions: readings.mentions,
        question: readings.question,
        question_category: readings.question_category,
        context_notes: readings.context_notes,
        cast: readings.cast,
        session: readings.session,
      })
      .from(readings)
      .where(and(eq(readings.user_id, user), fix.idle ? refers : undefined)),
  )) {
    const set: Plan['readings'][number]['set'] = {};
    if (r.querent.type === 'entity' && r.querent.id === id) {
      set.querent = anonymous;
      set.querent_key = 'anonymous';
      out.changes.as_querent++;
    }
    if (r.reader.type === 'entity' && r.reader.id === id) {
      set.reader = anonymous;
      out.changes.as_reader++;
    }
    if (r.mentions.includes(id)) {
      set.mentions = r.mentions.filter((m) => m !== id);
      out.changes.mentioned_in++;
    }
    // Question, notes, category, the cast note and a session's own words (shared with the transfer export).
    const next = scrubReadingFields(text, r);
    if (next.question !== r.question) set.question = next.question;
    if (next.context_notes !== r.context_notes) set.context_notes = next.context_notes;
    if (next.question_category !== r.question_category)
      set.question_category = next.question_category;
    if (JSON.stringify(next.cast) !== JSON.stringify(r.cast)) set.cast = next.cast;
    if (JSON.stringify(next.session) !== JSON.stringify(r.session)) set.session = next.session;
    if (Object.keys(set).length) {
      out.readings.push({ id: r.id, set });
      touched.add(r.id);
    }
  }

  if (!fix.idle) {
    for (const p of await db.rows(
      db
        .select({ id: placements.id, reading: placements.reading_id, note: placements.note })
        .from(placements)
        .where(and(isNotNull(placements.note), inArray(placements.reading_id, mine))),
    )) {
      const note = text(p.note ?? '');
      if (note === p.note) continue;
      out.notes.push({ id: p.id, note });
      touched.add(p.reading);
    }
  }

  // Every revision snapshot: the querent (a revision may hold it after the reading moved on) and, when
  // scrubbing, the question and card notes. Revision rows are history; this is the P3 exception.
  for (const v of await db.rows(
    db
      .select()
      .from(revisions)
      .where(
        and(
          inArray(revisions.reading_id, mine),
          fix.idle ? sql`${jsonAt(revisions.snapshot, 'querent', 'id')} = ${id}` : undefined,
        ),
      ),
  )) {
    const s = v.snapshot;
    const snapshot: ReadingCore = {
      ...s,
      querent: s.querent.type === 'entity' && s.querent.id === id ? anonymous : s.querent,
      question: text(s.question),
      placements: s.placements.map((p) => (p.note === null ? p : { ...p, note: text(p.note) })),
      ...(s.cast ? { cast: scrubCast(text, s.cast) } : {}),
    };
    const reason = v.reason === null ? null : text(v.reason);
    if (JSON.stringify(snapshot) === JSON.stringify(s) && reason === v.reason) continue;
    out.revisions.push({ id: v.id, snapshot, reason });
    out.changes.revisions++;
  }

  if (!fix.idle) {
    for (const i of await db.rows(
      db
        .select({
          id: interpretations.id,
          reading: interpretations.reading_id,
          body: interpretations.body_markdown,
          structured: interpretations.structured,
        })
        .from(interpretations)
        .where(inArray(interpretations.reading_id, mine)),
    )) {
      const body = text(i.body);
      const structured = i.structured && fix.json(i.structured);
      if (body === i.body && JSON.stringify(structured) === JSON.stringify(i.structured)) continue;
      out.interpretations.push({ id: i.id, reading: i.reading, body, structured });
      reindex.add(i.reading);
      touched.add(i.reading);
      out.changes.interpretations++;
    }
    for (const r of await db.rows(
      db
        .select({ id: predictions.id, text: predictions.text, horizon: predictions.horizon })
        .from(predictions)
        .where(inArray(predictions.reading_id, mine)),
    )) {
      const next = text(r.text);
      // The horizon's own phrase ("after Alex returns") is free text too.
      const horizon = scrubHorizon(text, r.horizon);
      if (next === r.text && horizon.relative === r.horizon.relative) continue;
      out.predictions.push({ id: r.id, text: next, horizon });
      out.changes.predictions++;
    }
    for (const r of await db.rows(
      db
        .select({ id: followups.id, text: followups.text })
        .from(followups)
        .where(inArray(followups.reading_id, mine)),
    )) {
      const next = text(r.text);
      if (next === r.text) continue;
      out.followups.push({ id: r.id, text: next });
      out.changes.followups++;
    }
    for (const a of await db.rows(
      db
        .select({ id: attachments.id, caption: attachments.caption })
        .from(attachments)
        .where(
          and(
            eq(attachments.user_id, user),
            inArray(attachments.owner_type, ['reading', 'interpretation']),
            isNotNull(attachments.caption),
          ),
        ),
    )) {
      const caption = text(a.caption ?? '');
      if (caption === a.caption) continue;
      out.captions.push({ id: a.id, caption });
      out.changes.captions++;
    }

    // Other entries: summary, relationship, stories and link notes.
    const changedEntities = new Set<string>();
    for (const e of await db.rows(
      db
        .select({
          id: entities.id,
          summary: entities.summary,
          relationship: entities.relationship,
          client: entities.client,
        })
        .from(entities)
        .where(and(eq(entities.user_id, user), ne(entities.id, id))),
    )) {
      const summary = text(e.summary);
      const relationship = e.relationship === null ? null : text(e.relationship);
      // A client's free text (M9): who sent them and what they said at intake. `contact` stays as the ciphertext it is.
      const was = e.client;
      const client = was && scrubClient(text, was);
      const clientChanged =
        was && JSON.stringify(client) !== JSON.stringify(was) ? client : undefined;
      if (summary === e.summary && relationship === e.relationship && !clientChanged) continue;
      out.entities.push({
        id: e.id,
        summary,
        relationship,
        ...(clientChanged ? { client: clientChanged } : {}),
      });
      changedEntities.add(e.id);
    }
    // The frozen reports of OTHER clients are text the person wrote or ticked, so a name in them goes too.
    for (const r of await db.rows(
      db
        .select({ id: reports.id, content: reports.content })
        .from(reports)
        .where(and(eq(reports.user_id, user), ne(reports.entity_id, id))),
    )) {
      const c = r.content;
      const content: ReportContent = {
        ...c,
        title: text(c.title),
        summary: c.summary === null ? null : text(c.summary),
        interpretations: c.interpretations.map((i) => ({ ...i, body: text(i.body) })),
        ...(c.followups ? { followups: c.followups.map((f) => ({ text: text(f.text) })) } : {}),
      };
      if (JSON.stringify(content) !== JSON.stringify(c)) out.reports.push({ id: r.id, content });
    }
    if (out.reports.length) out.changes.reports = out.reports.length;
    for (const s of await db.rows(
      db
        .select({ id: entityStories.id, entity: entityStories.entity_id, text: entityStories.text })
        .from(entityStories)
        .innerJoin(entities, eq(entities.id, entityStories.entity_id))
        .where(and(eq(entities.user_id, user), ne(entities.id, id))),
    )) {
      const next = text(s.text);
      if (next === s.text) continue;
      out.stories.push({ id: s.id, text: next });
      changedEntities.add(s.entity);
      out.changes.stories++;
    }
    // scope: entity_links has no user_id column (so scripts/check-user-scope.mjs cannot see this statement): only the notes of links between
    // the person's own entries are read, a row that has another account at either end is never touched (P7, review R2 S1).
    const own = db.select({ id: entities.id }).from(entities).where(eq(entities.user_id, user));
    for (const l of await db.rows(
      db
        .select()
        .from(entityLinks)
        .where(
          and(
            inArray(entityLinks.entity_id, own),
            inArray(entityLinks.target_id, own),
            ne(entityLinks.entity_id, id),
            ne(entityLinks.target_id, id),
            isNotNull(entityLinks.note),
          ),
        ),
    )) {
      const note = text(l.note ?? '');
      if (note === l.note) continue;
      out.notesOfLinks.push({
        entity_id: l.entity_id,
        target_id: l.target_id,
        relation: l.relation,
        note,
      });
      changedEntities.add(l.entity_id);
    }
    out.changes.other_entities = changedEntities.size;
    out.reindexEntities = changedEntities;
  }

  out.changes.readings = touched.size;
  out.reindexReadings = new Set([...touched, ...reindex]);

  const n = async (t: typeof entityStories | typeof consentRecords) =>
    (await db.row(db.select({ n: count() }).from(t).where(eq(t.entity_id, id))))?.n ?? 0;
  const owned = and(eq(attachments.owner_type, 'entity'), eq(attachments.owner_id, id));
  // scope: owner_id is the entity ownEntity returned for the caller
  out.files = await db.rows(
    db.select({ sha: attachments.sha256, ext: attachments.ext }).from(attachments).where(owned),
  );
  out.removed = {
    stories: await n(entityStories),
    links:
      (
        await db.row(
          db
            .select({ n: count() })
            .from(entityLinks)
            .where(or(eq(entityLinks.entity_id, id), eq(entityLinks.target_id, id))),
        )
      )?.n ?? 0,
    consent_records: await n(consentRecords),
    reports:
      (
        await db.row(
          db
            .select({ n: count() })
            .from(reports)
            .where(and(eq(reports.entity_id, id), eq(reports.user_id, user))),
        )
      )?.n ?? 0,
    snapshots:
      (
        await db.row(
          db
            .select({ n: count() })
            .from(contextSnapshots)
            .where(
              and(eq(contextSnapshots.owner_type, 'entity'), eq(contextSnapshots.owner_id, id)),
            ),
        )
      )?.n ?? 0,
    attachments: out.files.length,
    cases_detached: out.cases.detached,
  };
  return out;
}

export async function previewPurge(
  req: Req,
  id: string,
  scrub: PurgeScrub,
): Promise<EntityPurgePreview> {
  // One read-only snapshot (ADR-0149): the counts come from one state of the database, also against another process, and
  // the plan cannot write (a write is `TX_READ_ONLY`).
  return await req.app.db.tx(
    async (tx) => {
      const row = await ownEntity(req, id, false, tx);
      if (row.deleted_at === null) throw new AppError('ENTITY_NOT_DELETED');
      const p = await plan(tx, req, row, 'placeholder', scrub);
      return {
        id: row.id,
        placeholder: placeholderFor(req.app.secret, row.id),
        changes: p.changes,
        removed: p.removed,
      };
    },
    { readOnly: true },
  );
}

export async function purgeEntity(
  req: Req,
  id: string,
  body: { confirm: string; replace_with: PurgeReplacement; scrub: PurgeScrub },
): Promise<EntityPurgeResult> {
  const { app } = req;
  // One transaction from the first check to the tombstone (H-H4a-01): what the plan read cannot change before it is applied, a
  // second purge finds the entity gone (404) and a restore that committed first makes this one a refusal (409). Files and the
  // checkpoint come after the commit.
  const { row, p, files } = await app.db.tx(async (tx) => {
    const row = await ownEntity(req, id, false, tx);
    if (row.deleted_at === null) throw new AppError('ENTITY_NOT_DELETED');
    if (body.confirm.trim().toLowerCase() !== shortId(row.id))
      throw new AppError('PURGE_CONFIRMATION_MISMATCH');
    const p = await plan(tx, req, row, body.replace_with, body.scrub);
    const now = await reqNow(req);
    const owned = and(eq(attachments.owner_type, 'entity'), eq(attachments.owner_id, row.id));
    // scope: by id; plan() selected these rows with user_id above
    for (const r of p.readings)
      await tx.exec(tx.update(readings).set(r.set).where(eq(readings.id, r.id)));
    for (const x of p.notes)
      await tx.exec(tx.update(placements).set({ note: x.note }).where(eq(placements.id, x.id)));
    for (const x of p.revisions)
      await tx.exec(
        tx
          .update(revisions)
          .set({ snapshot: x.snapshot, reason: x.reason })
          .where(eq(revisions.id, x.id)),
      );
    for (const x of p.interpretations)
      await tx.exec(
        tx
          .update(interpretations)
          .set({ body_markdown: x.body, structured: x.structured })
          .where(eq(interpretations.id, x.id)),
      );
    for (const x of p.predictions)
      await tx.exec(
        tx
          .update(predictions)
          .set({ text: x.text, horizon: x.horizon })
          .where(eq(predictions.id, x.id)),
      );
    for (const x of p.followups)
      await tx.exec(tx.update(followups).set({ text: x.text }).where(eq(followups.id, x.id)));
    // scope: by id; plan() selected these captions with attachments.user_id above
    for (const x of p.captions)
      await tx.exec(
        tx.update(attachments).set({ caption: x.caption }).where(eq(attachments.id, x.id)),
      );
    // scope: by id; plan() selected these entities with entities.user_id above
    for (const x of p.entities)
      await tx.exec(
        tx
          .update(entities)
          .set({
            summary: x.summary,
            relationship: x.relationship,
            ...(x.client ? { client: x.client } : {}),
          })
          .where(eq(entities.id, x.id)),
      );
    // scope: by id; plan() selected these reports with reports.user_id above
    for (const x of p.reports)
      await tx.exec(
        tx
          .update(reports)
          .set({ title: x.content.title, content: x.content })
          .where(eq(reports.id, x.id)),
      );
    for (const x of p.stories)
      await tx.exec(
        tx.update(entityStories).set({ text: x.text }).where(eq(entityStories.id, x.id)),
      );
    // scope: entity_links has no user_id; the plan selected these notes through entities.user_id and the update repeats it
    const own = tx
      .select({ id: entities.id })
      .from(entities)
      .where(eq(entities.user_id, row.user_id));
    for (const x of p.notesOfLinks)
      await tx.exec(
        tx
          .update(entityLinks)
          .set({ note: x.note })
          .where(
            and(
              inArray(entityLinks.entity_id, own),
              inArray(entityLinks.target_id, own),
              eq(entityLinks.entity_id, x.entity_id),
              eq(entityLinks.target_id, x.target_id),
              eq(entityLinks.relation, x.relation),
            ),
          ),
      );
    // The id leaves the export records too: a record naming "entities in this bundle" must not outlive them.
    // In JavaScript, so both backends store the same compact list: the records that name it are found with the
    // "array contains" fragment, and each gets the rest of its list back (one row at a time, in this transaction).
    for (const rec of await tx.rows(
      tx
        .select({ id: exportRecords.id, ids: exportRecords.entity_ids })
        .from(exportRecords)
        .where(
          and(
            eq(exportRecords.user_id, row.user_id),
            jsonArrayHas(exportRecords.entity_ids, row.id),
          ),
        ),
    ))
      await tx.exec(
        tx
          .update(exportRecords)
          .set({ entity_ids: rec.ids.filter((x) => x !== row.id) })
          .where(and(eq(exportRecords.id, rec.id), eq(exportRecords.user_id, row.user_id))),
      );
    await tx.exec(tx.delete(readingMentions).where(eq(readingMentions.entity_id, row.id)));
    await deleteSnapshots(tx, { type: 'entity', id: row.id });
    clearChartCache(); // computed charts kept in memory hold the birth data too (ADR-0047)
    // scope: owner_id is the entity ownEntity returned for the caller
    const files = await tx.rows(
      tx
        .delete(attachments)
        .where(owned)
        .returning({ sha: attachments.sha256, ext: attachments.ext }),
    );
    await tx.exec(
      tx
        .delete(reports)
        .where(and(eq(reports.entity_id, row.id), eq(reports.user_id, row.user_id))),
    );
    await applyCasePurge(tx, p.cases); // before the row goes, so the link is cut by us and not only by ON DELETE SET NULL
    await dropEntityIndex(tx, row.seq);
    // Stories, aliases, links (both directions) and consent records go with the row (ON DELETE CASCADE).
    // scope: by id of the entity ownEntity returned for the caller
    const gone = await tx.exec(
      tx.delete(entities).where(and(eq(entities.id, row.id), isNotNull(entities.deleted_at))),
    );
    // The claim: the checks above ran in this transaction, so it holds in one process; it guards another writer (PostgreSQL).
    if (gone.changes !== 1) throw notFound('Entity');
    for (const e of p.reindexEntities) await reindexEntity(tx, e);
    for (const readingId of p.reindexReadings) await reindexReading(app, tx, readingId);
    await tx.exec(
      tx.insert(tombstones).values({
        id: newId(),
        record_type: 'entity',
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
        action: 'entity.purge',
        target_type: 'entity',
        target_id: row.id,
        // Counts and the two choices only: nothing the person wrote and no name.
        details: {
          ...p.removed,
          readings_unlinked: p.changes.mentioned_in,
          replace_with: body.replace_with,
          scrub: body.scrub,
          changed: p.changes,
        },
        created_at: now,
      }),
    );
    return { row, p, files };
  });
  await removeUnreferencedFiles(app, files);
  await checkpointWal(app, 'entity'); // the purged text is still in the storage (SQLite's WAL, PostgreSQL's table files): empty or rewrite it (and warn when a reader holds it back)
  return {
    id: row.id,
    replaced_with: p.replacement,
    purged: { ...p.removed, readings_unlinked: p.changes.mentioned_in },
    changed: p.changes,
  };
}

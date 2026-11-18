// Entity purge (SPEC P7 "per-entity deletion", §13; ADR-0017, ADR-0024): the hard delete of a trashed
// entity. Same approach as the reading purge (docs/security-review.md D1): `secure_delete` zeroes freed
// pages, FTS5 secure-delete drops the entity's tokens, the WAL is checkpointed and emptied, and only a
// tombstone and an AuditEvent with ids and counts remain.
//
// Where the person is the querent or reader of a reading, the purge replaces them (a placeholder derived
// from the id and a per-install secret, or "anonymous"), in the reading, in every revision snapshot, and
// drops the id from export records. Optionally it also rewrites `@Name` (and plain name) text. That
// rewrites history, an explicit and irreversible exception to P3 the person confirms by typing; the plan
// is computed first, so the preview route shows exactly the counts the purge then produces, and every
// write runs in one transaction (a failure leaves nothing half-purged).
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
  newId,
  type PurgeReplacement,
  type PurgeScrub,
  type ReadingCore,
  type ReportContent,
  shortId,
  type Trailer,
} from '@seshatlas/core';
import { and, count, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { removeUnreferencedFiles } from '../attachments/files.js';
import { hmac, sha256Hex } from '../auth/crypto.js';
import { clearChartCache } from '../context/charts.js';
import { deleteSnapshots } from '../context/snapshots.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  contextSnapshots,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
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
import { reindexReading } from '../readings/store.js';
import { applyCasePurge, type CasePurgePlan, planCasePurge } from '../rectify/purge.js';
import { serverNow } from '../time.js';
import { type TextScrubber, textScrubber } from './scrub.js';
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
  predictions: { id: string; text: string }[];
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

function plan(req: Req, row: EntityRow, replace: PurgeReplacement, scrub: PurgeScrub): Plan {
  const { app } = req;
  const db = app.db;
  const id = row.id;
  const user = row.user_id;
  const replacement = replace === 'anonymous' ? 'anonymous' : placeholderFor(app.secret, id);
  const anonymous = { type: 'anonymous' as const, label: replacement };

  // Names of everyone else (live or trashed): shared terms are left alone, longer names are guarded.
  const others = db
    .select({ n: entities.name, p: entities.pseudonym, a: entityAliases.alias })
    .from(entities)
    .leftJoin(entityAliases, eq(entityAliases.entity_id, entities.id))
    .where(and(eq(entities.user_id, user), ne(entities.id, id)))
    .all()
    .flatMap((r) => [r.n, r.p, ...(r.a ? [r.a] : [])]);
  const aliases = db
    .select({ alias: entityAliases.alias })
    .from(entityAliases)
    .where(eq(entityAliases.entity_id, id))
    .orderBy(entityAliases.position)
    .all()
    .map((a) => a.alias);
  const fix: TextScrubber = textScrubber(
    { name: row.name, aliases, pseudonym: row.pseudonym },
    [...new Set(others)],
    replacement,
    scrub,
  );
  const text = (s: string) => (fix.idle ? s : fix.text(s));
  const scrubCast = <T extends Record<string, unknown> | null>(cast: T): T =>
    cast && typeof cast.note === 'string' ? { ...cast, note: text(cast.note) } : cast;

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
    cases: planCasePurge(db, user, id, fix),
  };
  const mine = db.select({ id: readings.id }).from(readings).where(eq(readings.user_id, user));
  const touched = new Set<string>();
  const reindex = new Set<string>();

  // Readings: the person replaced where querent or reader, unlinked where mentioned, text scrubbed.
  const refers = or(
    eq(readings.querent_key, id),
    sql`json_extract(${readings.reader}, '$.id') = ${id}`,
    sql`EXISTS (SELECT 1 FROM json_each(${readings.mentions}) j WHERE j.value = ${id})`,
  );
  for (const r of db
    .select({
      id: readings.id,
      querent: readings.querent,
      reader: readings.reader,
      mentions: readings.mentions,
      question: readings.question,
      category: readings.question_category,
      notes: readings.context_notes,
      cast: readings.cast,
      session: readings.session,
    })
    .from(readings)
    .where(and(eq(readings.user_id, user), fix.idle ? refers : undefined))
    .all()) {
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
    const question = text(r.question);
    if (question !== r.question) set.question = question;
    const notes = text(r.notes);
    if (notes !== r.notes) set.context_notes = notes;
    const category = r.category === null ? null : text(r.category);
    if (category !== r.category) set.question_category = category;
    // An I Ching reading's own note about the cast is free text too (M5).
    const cast = scrubCast(r.cast);
    if (JSON.stringify(cast) !== JSON.stringify(r.cast)) set.cast = cast;
    // A session's own words (M9): the summary the client sees and the booking reference are free text too.
    if (r.session) {
      const { client_visible_summary: summary, booking_ref: booking } = r.session;
      const session = {
        ...r.session,
        client_visible_summary: summary === null ? null : text(summary),
        booking_ref: booking === null ? null : text(booking),
      };
      if (JSON.stringify(session) !== JSON.stringify(r.session)) set.session = session;
    }
    if (Object.keys(set).length) {
      out.readings.push({ id: r.id, set });
      touched.add(r.id);
    }
  }

  if (!fix.idle) {
    for (const p of db
      .select({ id: placements.id, reading: placements.reading_id, note: placements.note })
      .from(placements)
      .where(and(isNotNull(placements.note), inArray(placements.reading_id, mine)))
      .all()) {
      const note = text(p.note ?? '');
      if (note === p.note) continue;
      out.notes.push({ id: p.id, note });
      touched.add(p.reading);
    }
  }

  // Every revision snapshot: the querent (a revision may hold it after the reading moved on) and, when
  // scrubbing, the question and card notes. Revision rows are history; this is the P3 exception.
  for (const v of db
    .select()
    .from(revisions)
    .where(
      and(
        inArray(revisions.reading_id, mine),
        fix.idle ? sql`json_extract(${revisions.snapshot}, '$.querent.id') = ${id}` : undefined,
      ),
    )
    .all()) {
    const s = v.snapshot;
    const snapshot: ReadingCore = {
      ...s,
      querent: s.querent.type === 'entity' && s.querent.id === id ? anonymous : s.querent,
      question: text(s.question),
      placements: s.placements.map((p) => (p.note === null ? p : { ...p, note: text(p.note) })),
      ...(s.cast ? { cast: scrubCast(s.cast) } : {}),
    };
    const reason = v.reason === null ? null : text(v.reason);
    if (JSON.stringify(snapshot) === JSON.stringify(s) && reason === v.reason) continue;
    out.revisions.push({ id: v.id, snapshot, reason });
    out.changes.revisions++;
  }

  if (!fix.idle) {
    for (const i of db
      .select({
        id: interpretations.id,
        reading: interpretations.reading_id,
        body: interpretations.body_markdown,
        structured: interpretations.structured,
      })
      .from(interpretations)
      .where(inArray(interpretations.reading_id, mine))
      .all()) {
      const body = text(i.body);
      const structured = i.structured && fix.json(i.structured);
      if (body === i.body && JSON.stringify(structured) === JSON.stringify(i.structured)) continue;
      out.interpretations.push({ id: i.id, reading: i.reading, body, structured });
      reindex.add(i.reading);
      touched.add(i.reading);
      out.changes.interpretations++;
    }
    for (const r of db
      .select({ id: predictions.id, text: predictions.text })
      .from(predictions)
      .where(inArray(predictions.reading_id, mine))
      .all()) {
      const next = text(r.text);
      if (next === r.text) continue;
      out.predictions.push({ id: r.id, text: next });
      out.changes.predictions++;
    }
    for (const r of db
      .select({ id: followups.id, text: followups.text })
      .from(followups)
      .where(inArray(followups.reading_id, mine))
      .all()) {
      const next = text(r.text);
      if (next === r.text) continue;
      out.followups.push({ id: r.id, text: next });
      out.changes.followups++;
    }
    for (const a of db
      .select({ id: attachments.id, caption: attachments.caption })
      .from(attachments)
      .where(
        and(
          eq(attachments.user_id, user),
          inArray(attachments.owner_type, ['reading', 'interpretation']),
          isNotNull(attachments.caption),
        ),
      )
      .all()) {
      const caption = text(a.caption ?? '');
      if (caption === a.caption) continue;
      out.captions.push({ id: a.id, caption });
      out.changes.captions++;
    }

    // Other entries: summary, relationship, stories and link notes.
    const changedEntities = new Set<string>();
    for (const e of db
      .select({
        id: entities.id,
        summary: entities.summary,
        relationship: entities.relationship,
        client: entities.client,
      })
      .from(entities)
      .where(and(eq(entities.user_id, user), ne(entities.id, id)))
      .all()) {
      const summary = text(e.summary);
      const relationship = e.relationship === null ? null : text(e.relationship);
      // A client's free text (M9): who sent them and what they said at intake. `contact` stays as the ciphertext it is.
      const was = e.client;
      const client = was && {
        ...was,
        intake_notes: was.intake_notes === null ? null : text(was.intake_notes),
        referral_source: was.referral_source === null ? null : text(was.referral_source),
      };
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
    for (const r of db
      .select({ id: reports.id, content: reports.content })
      .from(reports)
      .where(and(eq(reports.user_id, user), ne(reports.entity_id, id)))
      .all()) {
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
    for (const s of db
      .select({ id: entityStories.id, entity: entityStories.entity_id, text: entityStories.text })
      .from(entityStories)
      .innerJoin(entities, eq(entities.id, entityStories.entity_id))
      .where(and(eq(entities.user_id, user), ne(entities.id, id)))
      .all()) {
      const next = text(s.text);
      if (next === s.text) continue;
      out.stories.push({ id: s.id, text: next });
      changedEntities.add(s.entity);
      out.changes.stories++;
    }
    for (const l of db
      .select()
      .from(entityLinks)
      .where(
        and(
          ne(entityLinks.entity_id, id),
          ne(entityLinks.target_id, id),
          isNotNull(entityLinks.note),
        ),
      )
      .all()) {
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

  const n = (t: typeof entityStories | typeof consentRecords) =>
    db.select({ n: count() }).from(t).where(eq(t.entity_id, id)).get()?.n ?? 0;
  const owned = and(eq(attachments.owner_type, 'entity'), eq(attachments.owner_id, id));
  // scope: owner_id is the entity ownEntity returned for the caller
  out.files = db
    .select({ sha: attachments.sha256, ext: attachments.ext })
    .from(attachments)
    .where(owned)
    .all();
  out.removed = {
    stories: n(entityStories),
    links:
      db
        .select({ n: count() })
        .from(entityLinks)
        .where(or(eq(entityLinks.entity_id, id), eq(entityLinks.target_id, id)))
        .get()?.n ?? 0,
    consent_records: n(consentRecords),
    reports:
      db
        .select({ n: count() })
        .from(reports)
        .where(and(eq(reports.entity_id, id), eq(reports.user_id, user)))
        .get()?.n ?? 0,
    snapshots:
      db
        .select({ n: count() })
        .from(contextSnapshots)
        .where(and(eq(contextSnapshots.owner_type, 'entity'), eq(contextSnapshots.owner_id, id)))
        .get()?.n ?? 0,
    attachments: out.files.length,
    cases_detached: out.cases.detached,
  };
  return out;
}

export function previewPurge(req: Req, id: string, scrub: PurgeScrub): EntityPurgePreview {
  const row = ownEntity(req, id);
  if (row.deleted_at === null) throw new AppError('ENTITY_NOT_DELETED');
  const p = plan(req, row, 'placeholder', scrub);
  return {
    id: row.id,
    placeholder: placeholderFor(req.app.secret, row.id),
    changes: p.changes,
    removed: p.removed,
  };
}

export async function purgeEntity(
  req: Req,
  id: string,
  body: { confirm: string; replace_with: PurgeReplacement; scrub: PurgeScrub },
): Promise<EntityPurgeResult> {
  const { app } = req;
  const row = ownEntity(req, id);
  if (row.deleted_at === null) throw new AppError('ENTITY_NOT_DELETED');
  if (body.confirm.trim().toLowerCase() !== shortId(row.id))
    throw new AppError('PURGE_CONFIRMATION_MISMATCH');
  const p = plan(req, row, body.replace_with, body.scrub);
  const now = serverNow(app);
  const owned = and(eq(attachments.owner_type, 'entity'), eq(attachments.owner_id, row.id));
  app.db.transaction((tx) => {
    // scope: by id; plan() selected these rows with user_id above
    for (const r of p.readings) tx.update(readings).set(r.set).where(eq(readings.id, r.id)).run();
    for (const x of p.notes)
      tx.update(placements).set({ note: x.note }).where(eq(placements.id, x.id)).run();
    for (const x of p.revisions)
      tx.update(revisions)
        .set({ snapshot: x.snapshot, reason: x.reason })
        .where(eq(revisions.id, x.id))
        .run();
    for (const x of p.interpretations)
      tx.update(interpretations)
        .set({ body_markdown: x.body, structured: x.structured })
        .where(eq(interpretations.id, x.id))
        .run();
    for (const x of p.predictions)
      tx.update(predictions).set({ text: x.text }).where(eq(predictions.id, x.id)).run();
    for (const x of p.followups)
      tx.update(followups).set({ text: x.text }).where(eq(followups.id, x.id)).run();
    // scope: by id; plan() selected these captions with attachments.user_id above
    for (const x of p.captions)
      tx.update(attachments).set({ caption: x.caption }).where(eq(attachments.id, x.id)).run();
    // scope: by id; plan() selected these entities with entities.user_id above
    for (const x of p.entities)
      tx.update(entities)
        .set({
          summary: x.summary,
          relationship: x.relationship,
          ...(x.client ? { client: x.client } : {}),
        })
        .where(eq(entities.id, x.id))
        .run();
    // scope: by id; plan() selected these reports with reports.user_id above
    for (const x of p.reports)
      tx.update(reports)
        .set({ title: x.content.title, content: x.content })
        .where(eq(reports.id, x.id))
        .run();
    for (const x of p.stories)
      tx.update(entityStories).set({ text: x.text }).where(eq(entityStories.id, x.id)).run();
    for (const x of p.notesOfLinks)
      tx.update(entityLinks)
        .set({ note: x.note })
        .where(
          and(
            eq(entityLinks.entity_id, x.entity_id),
            eq(entityLinks.target_id, x.target_id),
            eq(entityLinks.relation, x.relation),
          ),
        )
        .run();
    // The id leaves the export records too: a record naming "entities in this bundle" must not outlive them.
    tx.run(sql`UPDATE export_records
      SET entity_ids = (SELECT json_group_array(j.value) FROM json_each(export_records.entity_ids) j WHERE j.value <> ${row.id})
      WHERE user_id = ${row.user_id}
        AND EXISTS (SELECT 1 FROM json_each(export_records.entity_ids) j WHERE j.value = ${row.id})`);
    tx.delete(readingMentions).where(eq(readingMentions.entity_id, row.id)).run();
    deleteSnapshots(tx, { type: 'entity', id: row.id });
    clearChartCache(); // computed charts kept in memory hold the birth data too (ADR-0047)
    // scope: owner_id is the entity ownEntity returned for the caller
    tx.delete(attachments).where(owned).run();
    tx.delete(reports)
      .where(and(eq(reports.entity_id, row.id), eq(reports.user_id, row.user_id)))
      .run();
    applyCasePurge(tx, p.cases); // before the row goes, so the link is cut by us and not only by ON DELETE SET NULL
    tx.run(sql`DELETE FROM entities_fts WHERE rowid = ${row.seq}`); // rowid = entities.seq
    // Stories, aliases, links (both directions) and consent records go with the row (ON DELETE CASCADE).
    // scope: by id of the entity ownEntity returned for the caller
    tx.delete(entities)
      .where(and(eq(entities.id, row.id), isNotNull(entities.deleted_at)))
      .run();
    for (const e of p.reindexEntities) reindexEntity(tx, e);
    for (const readingId of p.reindexReadings) reindexReading(app, tx, readingId);
    tx.insert(tombstones)
      .values({
        id: newId(),
        record_type: 'entity',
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
      })
      .run();
  });
  await removeUnreferencedFiles(app, p.files);
  // The WAL still holds the pre-purge pages; fold the zeroed ones in and empty it.
  app.db.$client.pragma('wal_checkpoint(TRUNCATE)');
  return {
    id: row.id,
    replaced_with: p.replacement,
    purged: { ...p.removed, readings_unlinked: p.changes.mentioned_in },
    changed: p.changes,
  };
}

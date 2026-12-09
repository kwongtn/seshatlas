// Subject access (M9, docs/handoffs/m9-contracts.md section 7; SPEC 13): everything held about ONE client as a zip,
// written for the person it is about. It reuses the mirror's reading renderer and the zip layer of the per-entity
// export, adds the decrypted contact, the consent history with the texts it cites, the frozen reports as standalone
// HTML and the per-client audit. Recorded as `entity.subject_export` with counts and the zip's hash only.
//
// What stays out: other users' data and other clients' data (every query is scoped to the caller, the readings are
// the live ones that name this client as querent or mention), and the NAMES of other people who are not linked to the
// client, which are replaced by their pseudonyms as in the owner's pseudonymized export (decision 13; the same
// matcher, `nameReplacer`). "Linked" = the client's own entity links, either direction; the client and those people
// keep their names. Emails and phone numbers in free text are not stripped: they may be the client's own.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import {
  AppError,
  type NameTerm,
  nameReplacer,
  newId,
  pseudonymOf,
  type RedactableEntity,
  type ReportContent,
  shortId,
  spellingTerms,
} from '@seshatlas/core';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { type Zippable, zipSync } from 'fflate';
import { aboutInfo } from '../about.js';
import { attachmentPath } from '../attachments/files.js';
import { decryptField, FieldDecryptError } from '../auth/field-crypto.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  consentTexts,
  entities,
  entityLinks,
  entityStories,
  readingMentions,
  readings,
  reports,
} from '../db/schema.js';
import { aliasesOf, ownEntity } from '../entities/store.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { collectStrings, relevantNameOnly } from '../llm/relevant.js';
import { entityFront, entityPaths } from '../mirror/entity-file.js';
import { renderJournal, slugOf } from '../mirror/export.js';
import { fromYaml, toYaml } from '../mirror/format.js';
import { reqNow } from '../time.js';
import { auditCsv, clientTimeline } from './client-audit.js';
import { renderReportHtml } from './report-html.js';

/** Fixed, so the same data gives the same zip bytes. */
const MTIME = new Date('1980-01-01T00:00:00Z');
/** Keys whose strings are identifiers, instants or file names, never prose: left as they are. */
const NOT_PROSE = new Set([
  'id',
  'entity_id',
  'schema',
  'text_hash',
  'file',
  'date',
  'exported_at',
  'created_at',
  'updated_at',
  'deleted_at',
  'recorded_at',
]);

/** The reading file's front matter and its id (`---\n<yaml>---\n…`). */
function frontOf(text: string): { yaml: string; id: string } {
  const end = text.indexOf('\n---\n', 4);
  const yaml = text.slice(4, end + 1);
  const id = (fromYaml(yaml, 'reading file') as { id?: unknown } | null)?.id;
  if (end < 0 || typeof id !== 'string') throw new Error('A reading file without front matter');
  return { yaml, id };
}

/** Every prose string of a JSON value through `fn` (keys, ids and enums are left alone). */
function mapProse<T>(value: T, fn: (s: string) => string): T {
  const walk = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return NOT_PROSE.has(key) ? v : fn(v);
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return walk(value, '') as T;
}

const redactReport = (c: ReportContent, fn: (s: string) => string): ReportContent => ({
  ...c,
  title: fn(c.title),
  summary: c.summary === null ? null : fn(c.summary),
  interpretations: c.interpretations.map((i) => ({ ...i, body: fn(i.body) })),
  ...(c.followups ? { followups: c.followups.map((f) => ({ text: fn(f.text) })) } : {}),
});

/** The export reads one snapshot (ADR-0149). */
const SNAPSHOT = { readOnly: true } as const;

export async function subjectExport(req: Req, id: string): Promise<Response> {
  // A GET carries no CSRF token: refuse requests another site started (a link or form elsewhere).
  const site = req.c.req.header('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') throw new AppError('CSRF_FAILED');
  const { app } = req;
  const db = app.db;
  const userId = uid(req);
  // One snapshot (H-H3-07): the people who keep their name, the people who do not, and every text that names them are read in one
  // transaction, so a person created or linked while the export is built is in both or in neither, and the counts agree. The
  // files are read after it. The transaction holds the write gate while the journal is rendered (every row of the account is
  // loaded, then the client's readings are rendered), so a large diary stalls other requests of this server for that long. It
  // is read-only (ADR-0149): another process is not held up by it, and on PostgreSQL the snapshot holds against another
  // process's commits too.
  const {
    row,
    aliases,
    links,
    stories,
    consents,
    photos,
    reportRows,
    texts,
    aliasesBy,
    kept,
    others,
    journal,
    timeline,
  } = await db.tx(async (tx) => {
    const row = await ownEntity(req, id, false, tx); // 404 for a foreign or missing id, before anything else is said
    if (!row.is_client) throw new AppError('NOT_A_CLIENT');

    // ---- the client's own rows ----
    const aliases = (await aliasesOf(tx, [row.id])).get(row.id) ?? [];
    const links = await tx.rows(
      tx
        .select()
        .from(entityLinks)
        .where(eq(entityLinks.entity_id, row.id))
        .orderBy(asc(entityLinks.position)),
    );
    const stories = await tx.rows(
      tx
        .select()
        .from(entityStories)
        .where(eq(entityStories.entity_id, row.id))
        .orderBy(asc(entityStories.date), asc(entityStories.created_at), asc(entityStories.id)),
    );
    const consents = await tx.rows(
      tx
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.entity_id, row.id))
        .orderBy(asc(consentRecords.created_at), asc(consentRecords.id)),
    );
    const photos = await tx.rows(
      tx
        .select()
        .from(attachments)
        .where(
          and(
            eq(attachments.user_id, userId),
            eq(attachments.owner_type, 'entity'),
            eq(attachments.owner_id, row.id),
          ),
        )
        .orderBy(asc(attachments.created_at), asc(attachments.id)),
    );
    const reportRows = await tx.rows(
      tx
        .select()
        .from(reports)
        .where(
          and(
            eq(reports.user_id, userId),
            eq(reports.entity_id, row.id),
            isNull(reports.deleted_at),
          ),
        )
        .orderBy(asc(reports.created_at), asc(reports.id)),
    );
    const cited = [
      ...new Set(consents.flatMap((c) => (c.text_version === null ? [] : [c.text_version]))),
    ];
    const texts = cited.length
      ? await tx.rows(
          tx
            .select()
            .from(consentTexts)
            .where(and(eq(consentTexts.user_id, userId), inArray(consentTexts.version, cited)))
            .orderBy(asc(consentTexts.version)),
        )
      : [];

    // ---- who keeps their name: the client and the people linked to it ----
    const linked = new Set([
      ...links.map((l) => l.target_id),
      ...(
        await tx.rows(
          tx
            .select({ id: entityLinks.entity_id })
            .from(entityLinks)
            .where(eq(entityLinks.target_id, row.id)),
        )
      ).map((l) => l.id),
    ]);
    const people = await tx.rows(
      tx
        .select({
          id: entities.id,
          type: entities.type,
          name: entities.name,
          pseudonym: entities.pseudonym,
          relationship: entities.relationship,
          spellings: entities.spellings,
        })
        .from(entities)
        .where(eq(entities.user_id, userId)),
    );
    const aliasesBy = await aliasesOf(
      tx,
      people.map((p) => p.id),
    );
    const keeps = (id: string) => id === row.id || linked.has(id);
    const kept = people.filter((p) => keeps(p.id));
    const others = people.filter((p) => !keeps(p.id));

    // ---- the readings: live ones with the client as querent or mention ----
    const asQuerent = new Set(
      (
        await tx.rows(
          tx
            .select({ id: readings.id })
            .from(readings)
            .where(
              and(
                eq(readings.user_id, userId),
                isNull(readings.deleted_at),
                eq(readings.querent_key, row.id),
              ),
            ),
        )
      ).map((r) => r.id),
    );
    const mine = new Set([
      ...asQuerent,
      ...(
        await tx.rows(
          tx
            .select({ id: readingMentions.reading_id })
            .from(readingMentions)
            .innerJoin(readings, eq(readings.id, readingMentions.reading_id))
            .where(
              and(
                eq(readings.user_id, userId),
                isNull(readings.deleted_at),
                eq(readingMentions.entity_id, row.id),
              ),
            ),
        )
      ).map((r) => r.id),
    ]);
    // The `Querent: [[entities/…]]` line of a reading file names people by path: others get their pseudonym's.
    const paths = new Map([
      ...entityPaths(kept),
      ...others.map(
        (p) =>
          [p.id, `entities/${slugOf(null, p.pseudonym) || `entity-${shortId(p.id)}`}`] as const,
      ),
    ]);
    // A reading that only mentions the client (its querent is someone else, maybe another client) keeps its text, with
    // other people's names replaced, but not its `session` block (fee, booking reference, summary) or its photos (G3).
    const journal = await renderJournal(
      app,
      userId,
      paths,
      (readingId) => mine.has(readingId),
      (readingId) => !asQuerent.has(readingId),
    );
    const timeline = await clientTimeline(app, userId, row.id);
    return {
      row,
      aliases,
      links,
      stories,
      consents,
      photos,
      reportRows,
      texts,
      aliasesBy,
      kept,
      others,
      journal,
      timeline,
    };
  }, SNAPSHOT);
  const readingFiles = [...journal.files.values()].map((text) => ({ text, ...frontOf(text) }));

  // ---- the client document ----
  const contactKey = app.config.fieldKey;
  let contact: string | null = null;
  let contactStatus = 'none stored';
  if (row.client?.contact) {
    if (!contactKey)
      contactStatus =
        'locked: SESHATLAS_FIELD_KEY is not set on this server, so the stored contact cannot be decrypted';
    else
      try {
        contact = decryptField(contactKey, row.client.contact);
        contactStatus = 'decrypted';
      } catch (e) {
        if (!(e instanceof FieldDecryptError)) throw e;
        contactStatus =
          'locked: SESHATLAS_FIELD_KEY does not match the key the contact was stored with';
      }
  }
  const front: Record<string, unknown> = {
    ...entityFront(row, { aliases, links, stories, consents }, true),
  };
  delete front.client; // the client block below carries it (decrypted), never the ciphertext
  const clientDoc = {
    schema: 'seshatlas/subject-export/v1',
    exported_at: await reqNow(req),
    entity: front,
    client: {
      contact_status: contactStatus,
      preferred_language: row.client?.preferred_language ?? null,
      intake_notes: row.client?.intake_notes ?? null,
      referral_source: row.client?.referral_source ?? null,
      purge_after_months: row.client?.purge_after_months ?? null,
    },
    consent_history: consents.map((c) => ({
      id: c.id,
      llm_export: c.llm_export,
      redaction_min: c.redaction_min,
      recorded_at: c.recorded_at,
      channel: c.channel,
      text_version: c.text_version,
      text_hash: c.text_hash,
      note: c.note,
      created_at: c.created_at,
    })),
    // Soft-deleted stories are still held, so they are part of what the client may see.
    trashed_stories: stories
      .filter((x) => x.deleted_at !== null)
      .map((x) => ({
        id: x.id,
        date: x.date,
        text: x.text,
        tags: x.tags,
        deleted_at: x.deleted_at,
      })),
    photos: photos.map((a) => ({
      file: `attachments/${a.sha256}.${a.ext}`,
      kind: a.kind,
      caption: a.caption,
      created_at: a.created_at,
      deleted_at: a.deleted_at,
    })),
  };

  // ---- redaction of the people who are not linked to the client ----
  const haystack = [
    ...collectStrings(clientDoc),
    ...readingFiles.map((f) => f.text),
    ...reportRows.flatMap((r) => collectStrings(r.content)),
  ].join('\n');
  const hit = relevantNameOnly(
    others.map<RedactableEntity>((p) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      aliases: aliasesBy.get(p.id) ?? [],
      spellings: p.spellings,
      relationship: p.relationship,
      pseudonym: p.pseudonym,
    })),
    haystack,
  );
  const named = (name: string, to: string | null, alias = false): NameTerm => ({
    text: name,
    replacement: to,
    alias,
  });
  // Real names first (privacy wins a clash), then guards so "Alex" does not cut into the client's "Alex Wong".
  const redact = hit.length
    ? nameReplacer([
        ...hit.flatMap((e) => [
          named(e.name, pseudonymOf(e)),
          ...(e.aliases ?? []).map((a) => named(a, pseudonymOf(e), true)),
          ...spellingTerms(e.spellings).map((a) => named(a, pseudonymOf(e), true)),
        ]),
        ...kept.flatMap((p) => [
          named(p.name, null),
          ...(aliasesBy.get(p.id) ?? []).map((a) => named(a, null, true)),
          ...spellingTerms(p.spellings).map((a) => named(a, null, true)),
        ]),
        ...hit.map((e) => named(pseudonymOf(e), pseudonymOf(e))),
      ])
    : (s: string) => s;
  const shown = mapProse(clientDoc, redact);

  // ---- the zip ----
  const entries = new Map<string, Uint8Array>();
  const copies = new Map<string, string>();
  const put = (path: string, text: string) => entries.set(path, Buffer.from(text));
  put(
    'client.yaml',
    toYaml({ ...shown, client: { contact, ...shown.client } }), // the contact is the client's own data: not redacted
  );
  for (const t of texts)
    put(
      `consent-texts/v${t.version}.md`,
      `# ${t.title}\n\nVersion ${t.version}, written ${t.created_at}. SHA-256 of the text: ${t.text_hash}\n\n${t.body}\n`,
    );
  // shortcut: the whole reading file is redacted, front matter and context machine fields included, so a person
  // named like a provider id ("Moon") would rewrite it there too; scope it to the prose blocks if that ever bites.
  for (const f of readingFiles) {
    put(`readings/${f.id}.yaml`, redact(f.yaml));
    put(`readings/${f.id}.md`, redact(f.text));
  }
  for (const r of reportRows)
    put(`reports/${r.id}.html`, renderReportHtml(redactReport(r.content, redact)));
  for (const [path, from] of journal.copies) copies.set(`attachments/${basename(path)}`, from);
  for (const a of photos)
    copies.set(`attachments/${a.sha256}.${a.ext}`, attachmentPath(app, a.sha256, a.ext));
  let missing = 0;
  for (const [path, from] of copies) {
    const bytes = await readFile(from).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    });
    if (bytes) entries.set(path, bytes);
    else missing++;
  }
  const attachmentCount = copies.size - missing;
  put('audit.csv', auditCsv(timeline));
  const info = aboutInfo(app);
  put(
    'README.txt',
    [
      `Everything Seshatlas ${info.version} holds about ${row.name}, exported ${clientDoc.exported_at}.`,
      '',
      'client.yaml          your record: the details, the consent you gave (with the version and hash of the text) and your photos',
      `consent-texts/       the consent texts your consent records cite (${texts.length})`,
      `readings/            the readings and sessions that name you, as a YAML file and a Markdown file each (${readingFiles.length}); where you are only mentioned, session details and photos are left out`,
      `reports/             the reports written for you, as standalone web pages (${reportRows.length})`,
      `attachments/         photos of your record and of those readings (${attachmentCount})`,
      `audit.csv            when your data was exported, read by a connected app, reported on or reviewed (${timeline.length} entries)`,
      '',
      `Contact: ${contactStatus}.`,
      `Names of other people who are not linked to you in the record are replaced by pseudonyms (${hit.length} found).`,
      ...(missing ? [`${missing} photo file(s) listed in the record were not found on disk.`] : []),
      '',
    ].join('\n'),
  );
  const zipped: Zippable = {};
  for (const [path, data] of [...entries].sort(([a], [b]) => (a < b ? -1 : 1)))
    zipped[path] = [data, { level: path.startsWith('attachments/') ? 0 : 6 }];
  const zip = zipSync(zipped, { mtime: MTIME });
  const sha256 = createHash('sha256').update(zip).digest('hex');
  await db.exec(
    db.insert(auditEvents).values({
      id: newId(),
      user_id: userId,
      actor: 'user',
      action: 'entity.subject_export',
      target_type: 'entity',
      target_id: row.id,
      // Counts only: nothing the person wrote and no name.
      details: {
        readings: readingFiles.length,
        reports: reportRows.length,
        consent_texts: texts.length,
        attachments: attachmentCount,
        attachments_missing: missing,
        redacted_people: hit.length,
        audit_entries: timeline.length,
        bytes: zip.byteLength,
        sha256,
      },
      created_at: await reqNow(req),
    }),
  );
  return new Response(zip, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="seshatlas-subject-${shortId(row.id)}.zip"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

// Entity-transfer export (ET.1, ADR-0117): ONE entry of "People and things", with the readings it appears in, as a zip another
// instance or account can import (`seshatlas/entity-transfer/v1`, docs/handoffs/et-contracts.md sections 2 and 3).
//   transfer.yaml                   the manifest
//   entities/<entity-id>.md         the root, the entries brought along whole, and one stub per placeholder
//   readings/<reading-id>.md        live readings of the root; ids only in every file name (a slug would leak the question)
//   attachments/<xx>/<sha256>.<ext> their photos
// A related entry the person does not bring is a placeholder: a stub named by the person, with an id derived from the pair of
// ids (placeholders.ts); its real name, aliases, pseudonym and id are replaced in every record that travels. Revision history,
// export records, snapshots, trashed rows and audit events do not travel. The audit row holds counts and the zip's hash only.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  AppError,
  type Entity,
  newId,
  type Reading,
  shortId,
  spellingTerms,
  TRANSFER_LIMITS,
  TRANSFER_SCHEMA,
  type TransferExportRequest,
  TransferManifest,
  type TransferRelatedEntity,
  toReadingFile,
} from '@seshatlas/core';
import { and, asc, inArray, isNull } from 'drizzle-orm';
import { type Zippable, zipSync } from 'fflate';
import type { z } from 'zod';
import { attachmentPath } from '../../attachments/files.js';
import { auditEvents, followups, predictions } from '../../db/schema.js';
import type { Req } from '../../http/request.js';
import { uid } from '../../http/util.js';
import { type EntityParts, entityFront, renderEntityFile } from '../../mirror/entity-file.js';
import { type EntityDoc, entityDocs } from '../../mirror/export.js';
import { type ReadingParts, renderReadingFile, toYaml } from '../../mirror/format.js';
import { toReading } from '../../readings/store.js';
import { reqNow } from '../../time.js';
import { foldName } from '../mentions.js';
import { scrubClient, scrubHorizon, scrubReadingFields, textScrubber } from '../scrub.js';
import type { EntityRow } from '../store.js';
import { placeholderId } from './placeholders.js';
import { relatedOf, travellingAttachments, travellingInterpretations } from './related.js';

type ExportBody = z.output<typeof TransferExportRequest>;

/** Fixed, so the same data gives the same zip bytes. */
const MTIME = new Date('1980-01-01T00:00:00Z');
/** A placeholder name may be 200 characters; the fields it lands in are shorter. */
const cut = (s: string, max: number) => [...s].slice(0, max).join('');
const BY_PATH = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : 1);
/** Private-use characters: one stands in for a placeholder's own name while the text is checked, one marks a name that was found. */
const MASK = '\uE000';
const MARK = '\uE001';
const sum = (sizes: readonly number[]) => sizes.reduce((n, b) => n + b, 0);

/** True when a zip of these files would be refused by the importer (TRANSFER_LIMITS): one place for both sides. */
export function overLimits(files: number, text: readonly number[], photos: readonly number[]) {
  return (
    files > TRANSFER_LIMITS.files ||
    text.some((b) => b > TRANSFER_LIMITS.text_bytes) ||
    sum(text) > TRANSFER_LIMITS.text_total_bytes ||
    photos.some((b) => b > TRANSFER_LIMITS.attachment_bytes) ||
    sum(text) + sum(photos) > TRANSFER_LIMITS.total_bytes
  );
}

interface Placeholder {
  entity: TransferRelatedEntity;
  doc: EntityDoc;
  /** The id in the zip. */
  id: string;
  name: string;
}

export interface TransferZip {
  zip: Uint8Array<ArrayBuffer>;
  /** Names the scrub could not replace: terms another entry shares, plus hits the final check found in fields nobody listed. */
  skipped: number;
  counts: {
    entities: number;
    brought: number;
    placeholders: number;
    readings: number;
    attachments: number;
  };
}

/** Builds the zip. Reads only; the caller records the audit row. */
export async function buildTransfer(
  req: Req,
  root: EntityRow,
  body: ExportBody,
): Promise<TransferZip> {
  const { app } = req;
  const db = app.db;
  const userId = uid(req);
  const rel = await relatedOf(app, userId, root, body.include_readings);
  // The importer refuses a zip over TRANSFER_LIMITS, so refuse to make one, with the importer's own answer.
  const tooLarge = () =>
    new AppError('TRANSFER_INVALID', { detail: 'Too much to move in one file' });
  if (
    rel.readings.length > TRANSFER_LIMITS.readings ||
    rel.entities.length >= TRANSFER_LIMITS.entities
  )
    throw tooLarge();
  const listed = new Map(rel.entities.map((e) => [e.id, e]));
  // A choice may name only an entry `related` lists: another account's id and an unknown one are the same answer.
  const unknown = Object.keys(body.related).filter((id) => !listed.has(id));
  if (unknown.length)
    throw new AppError('REFERENCE_INVALID', {
      errors: unknown.map((id) => ({
        code: 'ENTITY_UNKNOWN',
        detail: 'No such entry is connected to this one',
        pointer: `/body/related/${id}`,
      })),
    });

  const docs = new Map((await entityDocs(app, userId)).map((d) => [d.row.id, d]));
  const rootDoc = docs.get(root.id);
  if (!rootDoc) throw new AppError('NOT_FOUND');
  const brought: EntityDoc[] = [];
  const stubs: Placeholder[] = [];
  for (const entity of rel.entities) {
    const doc = docs.get(entity.id);
    if (!doc) continue;
    const choice = body.related[entity.id];
    if (choice?.mode === 'bring') brought.push(doc);
    else
      stubs.push({
        entity,
        doc,
        id: placeholderId(app.secret, root.id, entity.id),
        name: choice?.name ?? entity.pseudonym,
      });
  }

  // A placeholder name must not be, or look like, a real name in the file: not another placeholder's, not the root's or a
  // brought entry's name, alias or pseudonym.
  const real = new Set(
    [rootDoc, ...brought].flatMap((d) =>
      [d.row.name, d.row.pseudonym, ...d.parts.aliases, ...spellingTerms(d.row.spellings)].map(
        foldName,
      ),
    ),
  );
  const named = new Set<string>();
  const taken = stubs.filter((p) => {
    const key = foldName(p.name);
    const bad = real.has(key) || named.has(key);
    named.add(key);
    return bad;
  });
  if (taken.length)
    throw new AppError('PLACEHOLDER_NAME_TAKEN', {
      errors: taken.map((p) => ({
        code: 'PLACEHOLDER_NAME_TAKEN',
        detail: 'Another entry in this file already has this name',
        pointer: `/body/related/${p.entity.id}/name`,
      })),
    });

  // The scrub: one scrubber per placeholder, over the names of every other entry of the account (a term two entries share
  // is left alone and counted). shortcut: they run one after the other, so a placeholder name that equals another
  // placeholder's real name is replaced twice; fine while names must differ from the real ones in the file only.
  const everyone = [...docs.values()].map((d) => ({
    id: d.row.id,
    terms: [d.row.name, d.row.pseudonym, ...d.parts.aliases, ...spellingTerms(d.row.spellings)],
  }));
  const targets = stubs.map((p) => ({
    // The spellings of an entry that becomes a placeholder are scrubbed from every record like its name, and the stub
    // file itself carries none (`renderEntityFile` of a type and a name below).
    target: {
      name: p.doc.row.name,
      aliases: p.doc.parts.aliases,
      spellings: spellingTerms(p.doc.row.spellings),
      pseudonym: p.doc.row.pseudonym,
    },
    others: [...new Set(everyone.filter((o) => o.id !== p.entity.id).flatMap((o) => o.terms))],
  }));
  const fixes = targets.map((t, i) =>
    textScrubber(t.target, t.others, stubs[i]?.name ?? '', { mentions: true, plain_names: true }),
  );
  const skipped = fixes.reduce((n, f) => n + f.skipped, 0);
  // The final check: the same matcher, with a marker for a replacement, over the finished text of every file (a field nobody
  // listed). A placeholder's own name is masked first, so the stand-in a person chose never counts against itself.
  const probes = targets.map((t) =>
    textScrubber(t.target, t.others, MARK, { mentions: false, plain_names: true }),
  );
  const standIns = stubs.map((p) => p.name).sort((a, b) => b.length - a.length);
  let residual = 0;
  const found = (content: string) => {
    const masked = standIns.reduce((t, n) => t.replaceAll(n, MASK), content);
    residual += probes.reduce((n, f) => n + f.text(masked).split(MARK).length - 1, 0);
  };
  const text = (s: string) => fixes.reduce((t, f) => f.text(t), s);
  const json = <T>(v: T): T => fixes.reduce((t, f) => f.json(t), v);
  const orNull = (s: string | null) => (s === null ? null : text(s));
  // Tags are lower case, at most 64 characters, once each.
  const tagsOf = (tags: readonly string[]) => [
    ...new Set(tags.map((t) => cut(text(t).toLowerCase(), 64))),
  ];

  // Entity ids: the stub's for a placeholder; an entry that is not in the zip leaves the record (anonymous, or dropped).
  const stubOf = new Map(stubs.map((p) => [p.entity.id, p.id]));
  const inZip = new Set([root.id, ...brought.map((d) => d.row.id), ...stubOf.keys()]);
  const ref = (id: string) => stubOf.get(id) ?? id;
  const person = (q: Reading['querent']): Reading['querent'] =>
    q.type === 'entity'
      ? inZip.has(q.id)
        ? { type: 'entity', id: ref(q.id) }
        : { type: 'anonymous', label: 'anonymous' }
      : q.type === 'anonymous'
        ? { type: 'anonymous', label: cut(text(q.label), 100) }
        : q;

  // Readings and what hangs off them: live rows only, no revisions, export records or snapshots.
  const readingIds = rel.readings.map((r) => r.id);
  const interpretationRows = await travellingInterpretations(app, readingIds);
  const readingOfInterpretation = new Map(interpretationRows.map((i) => [i.id, i.reading_id]));
  const kept = new Set(readingOfInterpretation.keys());
  const attachmentRows = await travellingAttachments(app, userId, readingIds, [...kept]);
  // A photo shared by two rows is one file in the zip.
  const photos = new Map(attachmentRows.map((a) => [a.sha256, a.bytes]));
  if (
    overLimits(2 + rel.entities.length + readingIds.length + photos.size, [], [...photos.values()])
  )
    throw tooLarge();
  const predictionRows = readingIds.length
    ? (
        await db.rows(
          db
            .select()
            .from(predictions)
            .where(and(inArray(predictions.reading_id, readingIds), isNull(predictions.deleted_at)))
            .orderBy(asc(predictions.created_at), asc(predictions.id)),
        )
      ).filter((p) => kept.has(p.interpretation_id))
    : [];
  const keptPredictions = new Set(predictionRows.map((p) => p.id));
  const followupRows = readingIds.length
    ? await db.rows(
        db
          .select()
          .from(followups)
          .where(and(inArray(followups.reading_id, readingIds), isNull(followups.deleted_at)))
          .orderBy(asc(followups.recorded_ms), asc(followups.id)),
      )
    : [];
  const sha = new Map(attachmentRows.map((a) => [a.id, a.sha256]));
  const out = new Map<string, string | Uint8Array>();
  const stubIds = [...stubOf].map(([from, to]) => ({ from, to }));
  // Safety net behind the structured rewrite: an id that slipped into a field no schema names is replaced as text.
  const noIds = (s: string) => stubIds.reduce((t, i) => t.replaceAll(i.from, i.to), s);
  const put = (path: string, content: string) => {
    found(content);
    out.set(path, noIds(content));
  };
  const entityPath = (id: string) => `entities/${id}`;
  const paths = new Map([...inZip].map((id) => [ref(id), entityPath(ref(id))]));

  for (const row of rel.readings) {
    const full = await toReading(db, row, false);
    const prose = scrubReadingFields(text, full);
    const reading: Reading = {
      ...prose,
      querent: person(prose.querent),
      reader: person(prose.reader),
      mentions: prose.mentions.filter((m) => inZip.has(m)).map(ref),
      location:
        prose.location?.name === undefined
          ? prose.location
          : { ...prose.location, name: text(prose.location.name) },
      tags: tagsOf(prose.tags),
      placements: prose.placements.map((p) => (p.note === null ? p : { ...p, note: text(p.note) })),
    };
    const mine = (r: { reading_id: string }) => r.reading_id === row.id;
    const parts: ReadingParts = {
      interpretations: interpretationRows
        .filter(mine)
        .map(({ author_type: _t, provider: _p, ...i }) => ({
          ...i,
          author: {
            ...i.author,
            name: cut(text(i.author.name), 100),
          },
          body_markdown: text(i.body_markdown),
          structured: i.structured && json(i.structured),
          trailer_error: orNull(i.trailer_error),
          export_record_id: null, // what was sent to an LLM stays on the instance that sent it
        })),
      predictions: predictionRows.filter(mine).map(({ check_in_ms: _c, ...p }) => ({
        ...p,
        text: text(p.text),
        horizon: scrubHorizon(text, p.horizon),
      })),
      followups: followupRows.filter(mine).map(({ recorded_ms: _r, ...f }) => ({
        ...f,
        text: text(f.text),
        prediction_id:
          f.prediction_id !== null && keptPredictions.has(f.prediction_id) ? f.prediction_id : null,
      })),
      revisions: [],
      exports: [],
      attachments: attachmentRows
        .filter((a) => (readingOfInterpretation.get(a.owner_id) ?? a.owner_id) === row.id)
        .map(({ user_id: _u, ...a }) => ({ ...a, caption: orNull(a.caption) })),
      snapshots: [],
    };
    const title =
      reading.question
        .split('\n')
        .map((l) => l.trim())
        .find(Boolean)
        ?.slice(0, 120) ?? `${reading.kind} ${reading.occurred_at.slice(0, 16).replace('T', ' ')}`;
    const link = (id: string) => `[[${paths.get(id)}]]`;
    const querent =
      reading.querent.type === 'entity' ? link(reading.querent.id) : reading.querent.type;
    const mentions = reading.mentions.length
      ? ` · Mentions: ${reading.mentions.map(link).join(', ')}`
      : '';
    put(
      `readings/${row.id}.md`,
      renderReadingFile(
        toReadingFile(reading, (id) => sha.get(id) ?? ''),
        title,
        parts,
        `Querent: ${querent}${mentions}`,
      ),
    );
  }
  for (const a of attachmentRows) {
    const path = `attachments/${a.sha256.slice(0, 2)}/${a.sha256}.${a.ext}`;
    if (!out.has(path)) out.set(path, await readFile(attachmentPath(app, a.sha256, a.ext)));
  }

  const scrubBirth = (b: NonNullable<Entity['birth']>) => ({
    ...b,
    ...(b.source === undefined ? {} : { source: text(b.source) }),
    ...(b.location?.name === undefined
      ? {}
      : { location: { ...b.location, name: text(b.location.name) } }),
  });

  // Entries: the root and the ones brought along whole (links only to what is in the zip), then the stubs.
  const wholeFile = ({ row, parts }: EntityDoc): string => {
    const p: EntityParts = {
      aliases: parts.aliases,
      links: parts.links
        .filter((l) => inZip.has(l.target_id))
        .map((l) => ({
          ...l,
          target_id: ref(l.target_id),
          relation: text(l.relation),
          note: orNull(l.note),
        })),
      stories: parts.stories
        .filter((s) => s.deleted_at === null)
        .map((s) => ({ ...s, text: text(s.text), tags: tagsOf(s.tags) })),
      consents: parts.consents.map((c) => ({ ...c, note: orNull(c.note) })),
    };
    const front = entityFront(row, p);
    const scrubbed: Entity = {
      ...front,
      summary: text(front.summary ?? ''),
      relationship: front.relationship == null ? null : text(front.relationship),
      ...(front.client ? { client: scrubClient(text, front.client) } : {}),
      ...(front.consent?.note === undefined
        ? {}
        : { consent: { ...front.consent, note: text(front.consent.note) } }),
      ...(front.birth ? { birth: scrubBirth(front.birth) } : {}),
    };
    return renderEntityFile(scrubbed, p, paths);
  };
  for (const d of [rootDoc, ...brought]) put(`${entityPath(d.row.id)}.md`, wholeFile(d));
  const empty: EntityParts = { aliases: [], links: [], stories: [], consents: [] };
  for (const p of stubs)
    put(
      `${entityPath(p.id)}.md`,
      renderEntityFile(
        { schema: 'seshatlas/entity/v1', id: p.id, type: p.entity.type, name: p.name },
        empty,
        paths,
      ),
    );

  const manifest = TransferManifest.parse({
    schema: TRANSFER_SCHEMA,
    exported_at: await reqNow(req),
    root: root.id,
    entities: [
      { id: root.id, role: 'root' },
      ...[
        ...brought.map((d) => ({ id: d.row.id, role: 'bring' as const })),
        ...stubs.map((p) => ({ id: p.id, role: 'placeholder' as const })),
      ].sort((a, b) => (a.id < b.id ? -1 : 1)),
    ],
    readings: readingIds,
  });
  put('transfer.yaml', toYaml(manifest));
  const sized = [...out.values()];
  if (
    overLimits(
      out.size,
      sized.filter((c) => typeof c === 'string').map((c) => Buffer.byteLength(c)),
      sized.filter((c) => typeof c !== 'string').map((c) => c.byteLength),
    )
  )
    throw tooLarge();
  const files: Zippable = {};
  for (const [path, content] of [...out].sort(BY_PATH))
    files[path] =
      typeof content === 'string' ? [Buffer.from(content), { level: 6 }] : [content, { level: 0 }]; // photos are already compressed
  const zip = zipSync(files, { mtime: MTIME });
  // The importer refuses an upload over this size, so a file it could not take is never handed out.
  if (zip.byteLength > TRANSFER_LIMITS.upload_bytes) throw tooLarge();
  return {
    zip,
    skipped: skipped + residual,
    counts: {
      entities: 1 + brought.length + stubs.length,
      brought: brought.length,
      placeholders: stubs.length,
      readings: readingIds.length,
      attachments: attachmentRows.length,
    },
  };
}

export async function exportTransfer(
  req: Req,
  root: EntityRow,
  body: ExportBody,
): Promise<Response> {
  const built = await buildTransfer(req, root, body);
  const sha256 = createHash('sha256').update(built.zip).digest('hex');
  await req.app.db.exec(
    req.app.db.insert(auditEvents).values({
      id: newId(),
      user_id: uid(req),
      actor: 'user',
      action: 'entity.transfer_export',
      target_type: 'entity',
      target_id: root.id,
      // Counts and the zip's hash only: no name, no text, no placeholder name.
      details: { ...built.counts, bytes: built.zip.byteLength, sha256 },
      created_at: await reqNow(req),
    }),
  );
  return new Response(built.zip, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="seshatlas-transfer-${shortId(root.id)}.zip"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-seshatlas-scrub-skipped': String(built.skipped),
    },
  });
}

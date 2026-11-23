// Entity transfer import (ET.2, ADR-0117): reads and validates a transfer zip. The file is untrusted: it comes from another
// person or another instance. The structural checks (CRC-32, sizes, overlaps, encryption, Zip64, symlinks, the ratio cap,
// duplicates) are the pack reader's, with the transfer's own names and limits; then every record is validated with the
// mirror's schemas. A refusal names the file by its id and never carries a path or any content.
import { createHash } from 'node:crypto';
import {
  type ClientStored,
  CreateEntity,
  Entity,
  type EntityBirth,
  type EntityType,
  FollowUp,
  invalidPath,
  type PackLimits,
  PackReadError,
  Prediction,
  ReadingFile,
  readZipEntries,
  sniffImage,
  TagList,
  TRANSFER_LIMITS,
  TransferManifest,
  type TransferRole,
  type ZipPolicy,
} from '@seshatlas/core';
import { z } from 'zod';
import { parseEntityFile } from '../../mirror/entity-file.js';
import { fromYaml, parseReadingFile } from '../../mirror/format.js';
import {
  AttachmentRecord,
  ConsentRecord,
  InterpretationRecord,
  type ParsedReading,
  StoryRecord,
} from '../../mirror/import.js';
import { readableBirth } from '../birth.js';

export type TransferInvalidReason =
  | 'NOT_A_ZIP' // the container: structure, limits, names
  | 'NO_MANIFEST' // an ordinary entity export (or something else): no transfer.yaml
  | 'MANIFEST'
  | 'FILE' // one entity or reading file does not fit its format
  | 'MISMATCH' // ids or files that do not agree with each other
  | 'REFERENCE' // a reading names an entry the file does not hold
  | 'ATTACHMENT';

/** The file cannot be imported. `file` is the id of the offending entity or reading file, when there is one. */
export class TransferInvalid extends Error {
  override readonly name = 'TransferInvalid';
  constructor(
    readonly reason: TransferInvalidReason,
    readonly file?: string,
  ) {
    super(reason);
  }
}

const MiB = 1024 * 1024;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** The only names a transfer zip may hold, byte for byte: no other case, no backslash, no dot segment, no extra file. */
const ALLOWED = [
  /^transfer\.yaml$/,
  new RegExp(`^entities/${UUID}\\.md$`),
  new RegExp(`^readings/${UUID}\\.md$`),
  /^attachments\/[0-9a-f]{2}\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/,
];

const LIMITS: PackLimits = {
  maxFiles: TRANSFER_LIMITS.files,
  maxFileBytes: TRANSFER_LIMITS.attachment_bytes,
  maxTextFileBytes: TRANSFER_LIMITS.text_bytes,
  maxTotalBytes: TRANSFER_LIMITS.total_bytes,
  maxCompressionRatio: TRANSFER_LIMITS.ratio,
  ratioMinBytes: MiB,
};

/** A policy for one read; `seen.manifest` tells an ordinary entity export (no transfer.yaml) from a damaged transfer file. */
function policy(seen: { manifest: boolean }): ZipPolicy {
  return {
    limits: LIMITS,
    // A folder entry holds nothing and is skipped by the reader; a file must have one of the four names.
    path(name, shown) {
      if (name === 'transfer.yaml') seen.manifest = true;
      return name.endsWith('/') || ALLOWED.some((re) => re.test(name)) ? name : invalidPath(shown);
    },
    allow: () => undefined,
    checkSize(path, size) {
      const cap = path.startsWith('attachments/')
        ? TRANSFER_LIMITS.attachment_bytes
        : TRANSFER_LIMITS.text_bytes;
      if (size > cap) throw new TransferInvalid('NOT_A_ZIP');
    },
  };
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
function text(bytes: Uint8Array, reason: TransferInvalidReason, file?: string): string {
  try {
    return utf8.decode(bytes);
  } catch {
    throw new TransferInvalid(reason, file);
  }
}

function parse<S extends z.ZodType>(
  schema: S,
  raw: unknown,
  reason: TransferInvalidReason,
  file?: string,
): z.output<S> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new TransferInvalid(reason, file);
  return r.data;
}

/** Runs a parser of the mirror and turns any failure into a refusal that names only the file's id. */
function guarded<T>(reason: TransferInvalidReason, file: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    throw e instanceof TransferInvalid ? e : new TransferInvalid(reason, file);
  }
}

/**
 * A marker block (`<!-- type ... -->` to `<!-- /type -->`) never holds a line that starts with `<!-` (the format escapes it),
 * so openers and closers must alternate. Checked in one linear pass before the format's regular expression runs: that one
 * scans on to the end of the file for every opener, which a hostile file of unclosed markers turns into minutes of CPU.
 */
function assertMarkersBalanced(body: string, file: string): void {
  let open: string | null = null;
  for (const line of body.split('\n')) {
    if (!line.startsWith('<!-')) continue;
    const m = /^<!-- (\/)?([a-z]+)(?: .*)? -->$/.exec(line);
    if (!m) throw new TransferInvalid('FILE', file);
    if (m[1]) {
      if (open !== m[2]) throw new TransferInvalid('FILE', file);
      open = null;
    } else {
      if (open !== null) throw new TransferInvalid('FILE', file);
      open = m[2] ?? null;
    }
  }
  if (open !== null) throw new TransferInvalid('FILE', file);
}

const AliasText = z
  .string()
  .trim()
  .normalize('NFC')
  .min(1)
  .max(100)
  .regex(/^[^\p{Cc}]+$/u);

type StoryOut = z.output<typeof StoryRecord>;
type ConsentOut = z.output<typeof ConsentRecord>;

/** An entity of the zip as the plan reads it: validated, normalised like a create, live stories only. */
export interface TransferEntity {
  id: string;
  role: TransferRole;
  type: EntityType;
  name: string;
  aliases: string[];
  /** Aliases that did not fit the alias rules and were left out (counted, never listed). */
  invalidAliases: number;
  relationship: string | null;
  summary: string;
  gender: 'female' | 'male' | 'other' | null;
  birth: EntityBirth | null;
  privacy_class: 'private' | 'client' | 'public_figure';
  is_client: boolean;
  /** As stored: `contact` is still `enc:v1:` ciphertext. */
  client: ClientStored | null;
  links: { entity_id: string; relation: string; note: string | null }[];
  stories: StoryOut[];
  consents: ConsentOut[];
  /** The file had a current consent or a history: the import resets it. */
  hadConsent: boolean;
  created_at: string;
  updated_at: string;
}

const NameFields = CreateEntity.pick({
  type: true,
  name: true,
  relationship: true,
  summary: true,
  privacy_class: true,
  gender: true,
});

function readEntity(
  id: string,
  role: TransferRole,
  source: string,
  exportedAt: string,
): TransferEntity {
  const file = `entities/${id}.md`;
  assertMarkersBalanced(source, id);
  const doc = guarded('FILE', id, () => parseEntityFile(source, file));
  const front = parse(Entity, doc.front, 'FILE', id);
  if (front.id !== id) throw new TransferInvalid('MISMATCH', id);
  const at = front.created_at ?? front.updated_at ?? exportedAt;
  const base = {
    id,
    role,
    created_at: at,
    updated_at: front.updated_at ?? at,
  };
  if (role === 'placeholder') {
    // A stub is a type and a name: whatever else a hostile file puts in it is never read.
    const f = parse(
      NameFields,
      { type: front.type, name: front.name, privacy_class: 'private', gender: null },
      'FILE',
      id,
    );
    return {
      ...base,
      type: f.type,
      name: f.name,
      aliases: [],
      invalidAliases: 0,
      relationship: null,
      summary: '',
      gender: null,
      birth: null,
      privacy_class: 'private',
      is_client: false,
      client: null,
      links: [],
      stories: [],
      consents: [],
      hadConsent: false,
    };
  }
  const f = parse(
    NameFields,
    {
      type: front.type,
      name: front.name,
      relationship: front.relationship ?? null,
      summary: front.summary ?? '',
      privacy_class: front.privacy_class ?? 'private',
      gender: front.gender ?? null,
    },
    'FILE',
    id,
  );
  const aliases: string[] = [];
  let invalidAliases = 0;
  for (const a of front.aliases ?? []) {
    const r = AliasText.safeParse(a);
    if (r.success) aliases.push(r.data);
    else invalidAliases++;
  }
  if (front.birth)
    guarded('FILE', id, () => {
      // as the mirror: a date the calendars cannot read would break the stored charts
      readableBirth(front.birth as EntityBirth);
    });
  const inline = (front.stories ?? []).map((st) => ({
    id: st.id,
    entity_id: id,
    date: st.date,
    text: st.text,
    tags: st.tags ?? [],
    created_at: at,
    updated_at: at,
    deleted_at: null,
  }));
  const stories = [...doc.stories, ...inline]
    .map((st) => parse(StoryRecord, st, 'FILE', id))
    .filter((st) => st.deleted_at === null);
  const consents = doc.consents.map((c) => parse(ConsentRecord, c, 'FILE', id));
  if (consents.some((c) => c.entity_id !== id)) throw new TransferInvalid('MISMATCH', id);
  if (stories.some((st) => st.entity_id !== id)) throw new TransferInvalid('MISMATCH', id);
  return {
    ...base,
    type: f.type,
    name: f.name,
    aliases,
    invalidAliases,
    relationship: f.relationship,
    summary: f.summary,
    gender: f.gender,
    birth: front.birth ?? null,
    privacy_class: f.privacy_class,
    is_client: front.is_client ?? false,
    // client data exists only while the flag does (CLIENT_REQUIRED on every write path)
    client: front.is_client ? (front.client ?? null) : null,
    links: (front.links ?? []).map((l) => ({
      entity_id: l.entity_id,
      relation: l.relation,
      note: l.note ?? null,
    })),
    stories,
    consents,
    hadConsent: front.consent !== undefined || consents.length > 0,
  };
}

function readReading(id: string, source: string, entityIds: ReadonlySet<string>): ParsedReading {
  const file = `readings/${id}.md`;
  assertMarkersBalanced(source, id);
  const doc = guarded('FILE', id, () => parseReadingFile(source, file));
  const front = parse(ReadingFile, doc.front, 'FILE', id);
  if (front.id !== id) throw new TransferInvalid('MISMATCH', id);
  const tags = parse(TagList, front.tags ?? [], 'FILE', id);
  const mentions = front.mentions ?? [];
  if (mentions.length > 100) throw new TransferInvalid('FILE', id);
  const refs = [
    ...(front.querent.type === 'entity' ? [front.querent.id] : []),
    ...(front.reader?.type === 'entity' ? [front.reader.id] : []),
    ...mentions,
  ];
  if (refs.some((r) => !entityIds.has(r))) throw new TransferInvalid('REFERENCE', id);

  const each = <S extends z.ZodType>(schema: S, rows: unknown[]) =>
    rows.map((r) => parse(schema, r, 'FILE', id));
  const interpretations = each(InterpretationRecord, doc.parts.interpretations).map((i) => ({
    ...i,
    // export records (what was sent to an LLM) do not travel
    export_record_id: null,
  }));
  const predictions = each(Prediction, doc.parts.predictions);
  const followups = each(FollowUp, doc.parts.followups);
  const attachments = each(AttachmentRecord, doc.parts.attachments);

  const interpretationIds = new Set(interpretations.map((i) => i.id));
  const predictionIds = new Set(predictions.map((p) => p.id));
  if (
    interpretations.some((i) => i.reading_id !== front.id || i.reading_revision > front.revision) ||
    predictions.some(
      (p) => p.reading_id !== front.id || !interpretationIds.has(p.interpretation_id),
    ) ||
    followups.some(
      (x) =>
        x.reading_id !== front.id ||
        (x.prediction_id !== null && !predictionIds.has(x.prediction_id)),
    ) ||
    attachments.some(
      (a) =>
        (a.owner_type === 'reading' && a.owner_id !== front.id) ||
        (a.owner_type === 'interpretation' && !interpretationIds.has(a.owner_id)) ||
        a.owner_type === 'entity' ||
        a.kind !== 'photo',
    )
  )
    throw new TransferInvalid('MISMATCH', id);
  return {
    file,
    front: { ...front, tags },
    deletedAt: null,
    // history, export records and derived context are not carried; the commit recomputes the context
    revisions: [],
    interpretations,
    predictions,
    followups,
    exports: [],
    attachments,
    snapshots: [],
  };
}

export interface TransferFile {
  sha: string;
  ext: string;
  data: Uint8Array;
}

export interface TransferZip {
  manifest: TransferManifest;
  /** In manifest order. */
  entities: TransferEntity[];
  /** In manifest order. */
  readings: ParsedReading[];
  /** Photo files by `<sha256>.<ext>`: hashed, sized and sniffed, and each used by a record. */
  files: Map<string, TransferFile>;
}

/** The ids of every table must be new to the file: one id used twice would make two rows of one. */
function assertUnique(
  readings: readonly ParsedReading[],
  entities: readonly TransferEntity[],
): void {
  const seen = new Set<string>();
  const add = (id: string, file: string) => {
    if (seen.has(id)) throw new TransferInvalid('MISMATCH', file);
    seen.add(id);
  };
  for (const e of entities) {
    add(e.id, e.id);
    for (const s of e.stories) add(s.id, e.id);
    for (const c of e.consents) add(c.id, e.id);
  }
  for (const r of readings) {
    const f = r.front.id;
    add(f, f);
    for (const x of [
      ...r.front.placements,
      ...r.interpretations,
      ...r.predictions,
      ...r.followups,
      ...r.attachments,
    ])
      add(x.id, f);
  }
}

function checkPhotos(
  readings: readonly ParsedReading[],
  entries: ReadonlyMap<string, Uint8Array>,
): Map<string, TransferFile> {
  const files = new Map<string, TransferFile>();
  const kinds = new Map<string, string>();
  for (const r of readings)
    for (const a of r.attachments) {
      const key = `${a.sha256}.${a.ext}`;
      let file = files.get(key);
      if (!file) {
        const data = entries.get(`attachments/${a.sha256.slice(0, 2)}/${key}`);
        if (!data || createHash('sha256').update(data).digest('hex') !== a.sha256)
          throw new TransferInvalid('ATTACHMENT', r.front.id);
        file = { sha: a.sha256, ext: a.ext, data };
        files.set(key, file);
        kinds.set(key, sniffImage(data) ?? '');
      }
      // Served inline from this origin with the row's `mime`: the bytes must be the image the row says, in an extension that
      // says so, and `bytes` is what the quota counts, so it must be the file's size.
      const kind = kinds.get(key);
      if (
        !kind ||
        file.data.length !== a.bytes ||
        a.mime !== `image/${kind}` ||
        !(kind === 'jpeg' ? ['jpg', 'jpeg'] : [kind]).includes(a.ext)
      )
        throw new TransferInvalid('ATTACHMENT', r.front.id);
    }
  // a file no record uses is a file this import would never say it brought
  for (const path of entries.keys())
    if (path.startsWith('attachments/') && !files.has(path.slice(path.lastIndexOf('/') + 1)))
      throw new TransferInvalid('ATTACHMENT');
  return files;
}

/** Reads, checks and parses a transfer zip. Throws `TransferInvalid`; nothing is written. */
export function readTransferZip(bytes: Uint8Array): TransferZip {
  const seen = { manifest: false };
  let entries: Map<string, Uint8Array>;
  try {
    entries = readZipEntries(bytes, policy(seen));
  } catch (e) {
    if (e instanceof TransferInvalid) throw e;
    // only names refused and no transfer.yaml: an ordinary export of one entry, not a damaged transfer file
    if (e instanceof PackReadError)
      throw new TransferInvalid(
        !seen.manifest && e.issues.every((i) => i.code === 'PATH_INVALID')
          ? 'NO_MANIFEST'
          : 'NOT_A_ZIP',
      );
    throw e;
  }
  const rawManifest = entries.get('transfer.yaml');
  if (!rawManifest) throw new TransferInvalid('NO_MANIFEST');
  const manifest = parse(
    TransferManifest,
    guarded('MANIFEST', '', () => fromYaml(text(rawManifest, 'MANIFEST'), 'transfer.yaml')),
    'MANIFEST',
  );
  const ids = (folder: string) =>
    new Set(
      [...entries.keys()]
        .filter((p) => p.startsWith(`${folder}/`))
        .map((p) => p.slice(folder.length + 1, -3)),
    );
  const entityIds = new Set(manifest.entities.map((e) => e.id));
  const readingIds = new Set(manifest.readings);
  const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
    a.size === b.size && [...a].every((x) => b.has(x));
  if (
    entityIds.size !== manifest.entities.length ||
    readingIds.size !== manifest.readings.length ||
    !same(entityIds, ids('entities')) ||
    !same(readingIds, ids('readings')) ||
    manifest.entities.filter((e) => e.role === 'root').length !== 1 ||
    manifest.entities.find((e) => e.role === 'root')?.id !== manifest.root
  )
    throw new TransferInvalid('MANIFEST');

  const entities = manifest.entities.map((e) =>
    readEntity(
      e.id,
      e.role,
      text(entries.get(`entities/${e.id}.md`) as Uint8Array, 'FILE', e.id),
      manifest.exported_at,
    ),
  );
  const readings = manifest.readings.map((id) =>
    readReading(id, text(entries.get(`readings/${id}.md`) as Uint8Array, 'FILE', id), entityIds),
  );
  assertUnique(readings, entities);
  return { manifest, entities, readings, files: checkPhotos(readings, entries) };
}

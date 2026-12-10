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
  type EntityConsent,
  type EntityProperty,
  type EntityType,
  FollowUp,
  invalidPath,
  type PackLimits,
  PackReadError,
  Prediction,
  ReadingFile,
  readZipEntries,
  type Spellings,
  spellingsOrNull,
  TagList,
  TRANSFER_LIMITS,
  TransferManifest,
  type TransferRole,
  wellFormed,
  wellFormedDeep,
  type ZipPolicy,
} from '@seshatlas/core';
import { z } from 'zod';
import { reencode } from '../../attachments/image.js';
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

/**
 * A policy for one read; `seen.manifest` tells an ordinary entity export (no transfer.yaml) from a damaged transfer file. Everything
 * here is decided from the DECLARED sizes, before anything is inflated: each text file against `text_bytes`, all text together
 * against `text_total_bytes`, and every file together against the zip's own size (many small files make a bomb too).
 */
function policy(seen: { manifest: boolean }): ZipPolicy {
  let textTotal = 0;
  return {
    limits: LIMITS,
    // A folder entry holds nothing and is skipped by the reader; a file must have one of the four names.
    path(name, shown) {
      if (name === 'transfer.yaml') seen.manifest = true;
      return name.endsWith('/') || ALLOWED.some((re) => re.test(name)) ? name : invalidPath(shown);
    },
    allow: () => undefined,
    checkSize(path, size) {
      if (path.startsWith('attachments/')) {
        if (size > TRANSFER_LIMITS.attachment_bytes) throw new TransferInvalid('NOT_A_ZIP');
        return;
      }
      textTotal += size;
      if (size > TRANSFER_LIMITS.text_bytes || textTotal > TRANSFER_LIMITS.text_total_bytes)
        throw new TransferInvalid('NOT_A_ZIP');
    },
    totalRatio: { minBytes: MiB, max: TRANSFER_LIMITS.ratio },
  };
}

/** Values nested deeper than this are refused: a `cast` 700 levels down is no cast, and it overflows the stack of every later export. */
const MAX_DEPTH = 32;

/** The deepest nesting of a parsed JSON or YAML value is at most MAX_DEPTH (walked without recursion). */
function assertShallow(value: unknown, file: string, reason: TransferInvalidReason = 'FILE'): void {
  const stack: [unknown, number][] = [[value, 1]];
  while (stack.length) {
    const [v, depth] = stack.pop() as [unknown, number];
    if (typeof v !== 'object' || v === null) continue;
    if (depth > MAX_DEPTH) throw new TransferInvalid(reason, file);
    for (const child of Array.isArray(v) ? v : Object.values(v)) stack.push([child, depth + 1]);
  }
}

/** Lets the event loop serve other requests between two files: parsing is synchronous and a hostile file is slow. */
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

const utf8 = new TextDecoder('utf-8', { fatal: true });
function text(bytes: Uint8Array, reason: TransferInvalidReason, file?: string): string {
  try {
    return wellFormed(utf8.decode(bytes)); // the input rule (ADR-0156): a raw NUL is valid UTF-8; the decode is fatal, so no lone surrogate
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
  // the input rule (ADR-0156): an escape in the YAML or in a JSON attribute spells a NUL or a surrogate half only once parsed
  const r = schema.safeParse(wellFormedDeep(raw));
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
  /** MM.3c.1: typed spellings, as saved. A placeholder never carries them: a stub is a type and a name. */
  spellings: Spellings | null;
  birth: EntityBirth | null;
  /** Numbers only (MM.7.1). A placeholder never carries them; `Entity` already refused them on another type. */
  property: EntityProperty | null;
  privacy_class: 'private' | 'client' | 'public_figure';
  is_client: boolean;
  /** As stored: `contact` is still `enc:v1:` ciphertext. */
  client: ClientStored | null;
  links: { entity_id: string; relation: string; note: string | null }[];
  stories: StoryOut[];
  consents: ConsentOut[];
  /**
   * The consent in force in the file: its current one, else (for a refusal only) the latest record of its history. A GRANT is reset
   * on import; a REFUSAL is kept (the account would otherwise treat the entry as one that never refused).
   */
  consent: EntityConsent | null;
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

/** The latest consent record, as the current consent, when it is a refusal (a file whose current consent is missing). */
function latestRefusal(consents: readonly ConsentOut[]): EntityConsent | null {
  const last = [...consents]
    .sort((x, y) =>
      x.created_at === y.created_at ? (x.id < y.id ? -1 : 1) : x.created_at < y.created_at ? -1 : 1,
    )
    .at(-1);
  if (!last || last.llm_export) return null;
  return {
    llm_export: false,
    ...(last.redaction_min ? { redaction_min: last.redaction_min } : {}),
    recorded_at: last.recorded_at,
    ...(last.note ? { note: last.note } : {}),
  };
}

function readEntity(
  id: string,
  role: TransferRole,
  source: string,
  exportedAt: string,
): TransferEntity {
  const file = `entities/${id}.md`;
  assertMarkersBalanced(source, id);
  const doc = guarded('FILE', id, () => parseEntityFile(source, file));
  assertShallow([doc.front, doc.stories, doc.consents], id);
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
      spellings: null,
      birth: null,
      property: null,
      privacy_class: 'private',
      is_client: false,
      client: null,
      links: [],
      stories: [],
      consents: [],
      consent: null,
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
    spellings: spellingsOrNull(front.spellings),
    birth: front.birth ?? null,
    property: front.property ?? null,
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
    consent: front.consent ?? latestRefusal(consents),
  };
}

function readReading(id: string, source: string, entityIds: ReadonlySet<string>): ParsedReading {
  const file = `readings/${id}.md`;
  assertMarkersBalanced(source, id);
  const doc = guarded('FILE', id, () => parseReadingFile(source, file));
  assertShallow([doc.front, doc.parts], id);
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
  /** The photo files as they will be stored, by `<sha256>.webp` of the re-encoded bytes the records now name. */
  files: Map<string, TransferFile>;
  /** Photos that could not be decoded and were left out, by reading id. */
  skipped: Map<string, number>;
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

interface Stored {
  sha: string;
  data: Buffer;
  width: number;
  height: number;
}

/** A photo through the pipeline of the upload route (sniff, decode under the pixel cap, WebP, metadata stripped); null when it cannot be read. */
async function restore(data: Uint8Array): Promise<Stored | null> {
  try {
    const out = await reencode(Buffer.from(data.buffer, data.byteOffset, data.byteLength), false);
    return {
      sha: createHash('sha256').update(out.data).digest('hex'),
      data: out.data,
      width: out.width,
      height: out.height,
    };
  } catch {
    return null;
  }
}

/**
 * Every photo is checked against the hash its record gives, then decoded and re-encoded exactly as an upload is, and the record
 * takes its hash, size, type, extension, dimensions and `exif_stripped` from the OUTPUT: nothing the file says about a photo is
 * believed (GPS data can sit in a file whose record says it is stripped). A photo that cannot be decoded is left out and counted;
 * its reading still comes in. Decoding is the dry run's check too, and it writes nothing.
 */
async function processPhotos(
  readings: readonly ParsedReading[],
  entries: Map<string, Uint8Array>,
): Promise<{
  readings: ParsedReading[];
  files: Map<string, TransferFile>;
  skipped: Map<string, number>;
}> {
  // a file no record uses is a file this import would never say it brought
  const wanted = new Set(readings.flatMap((r) => r.attachments.map((a) => `${a.sha256}.${a.ext}`)));
  for (const path of entries.keys())
    if (path.startsWith('attachments/') && !wanted.has(path.slice(path.lastIndexOf('/') + 1)))
      throw new TransferInvalid('ATTACHMENT');
  const files = new Map<string, TransferFile>();
  const done = new Map<string, Stored | null>();
  const skipped = new Map<string, number>();
  const out: ParsedReading[] = [];
  for (const r of readings) {
    const kept: ParsedReading['attachments'] = [];
    for (const a of r.attachments) {
      const key = `${a.sha256}.${a.ext}`;
      let stored = done.get(key);
      if (stored === undefined) {
        const path = `attachments/${a.sha256.slice(0, 2)}/${key}`;
        const data = entries.get(path);
        if (!data || createHash('sha256').update(data).digest('hex') !== a.sha256)
          throw new TransferInvalid('ATTACHMENT', r.front.id);
        await tick();
        stored = await restore(data);
        done.set(key, stored);
        entries.delete(path); // the original is not needed again
      }
      if (!stored) {
        skipped.set(r.front.id, (skipped.get(r.front.id) ?? 0) + 1);
        continue;
      }
      files.set(`${stored.sha}.webp`, { sha: stored.sha, ext: 'webp', data: stored.data });
      kept.push({
        ...a,
        sha256: stored.sha,
        bytes: stored.data.length,
        mime: 'image/webp',
        ext: 'webp',
        width: stored.width,
        height: stored.height,
        exif_stripped: true,
      });
    }
    out.push({ ...r, attachments: kept });
  }
  return { readings: out, files, skipped };
}

/** Reads, checks and parses a transfer zip. Throws `TransferInvalid`; nothing is written. */
export async function readTransferZip(
  bytes: Uint8Array,
  /** `photos: false` (the readings are left out of this import): the photos are not decoded, and no reading's photo is used. */
  o: { photos?: boolean } = {},
): Promise<TransferZip> {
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
    guarded('MANIFEST', '', () => {
      const raw = fromYaml(text(rawManifest, 'MANIFEST'), 'transfer.yaml');
      assertShallow(raw, '', 'MANIFEST');
      return raw;
    }),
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

  // one file at a time, giving the event loop a turn between two (a hostile YAML file is slow to parse)
  const entities: TransferEntity[] = [];
  for (const e of manifest.entities) {
    await tick();
    const source = text(entries.get(`entities/${e.id}.md`) as Uint8Array, 'FILE', e.id);
    entries.delete(`entities/${e.id}.md`);
    entities.push(readEntity(e.id, e.role, source, manifest.exported_at));
  }
  const readings: ParsedReading[] = [];
  for (const id of manifest.readings) {
    await tick();
    const source = text(entries.get(`readings/${id}.md`) as Uint8Array, 'FILE', id);
    entries.delete(`readings/${id}.md`);
    readings.push(readReading(id, source, entityIds));
  }
  assertUnique(readings, entities);
  const photos =
    o.photos === false
      ? { readings, files: new Map<string, TransferFile>(), skipped: new Map<string, number>() }
      : await processPhotos(readings, entries);
  return {
    manifest,
    entities,
    readings: photos.readings,
    files: photos.files,
    skipped: photos.skipped,
  };
}

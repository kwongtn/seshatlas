// Mirror import (SPEC §14.3, P5, ADR-0009): rebuilds an empty database from a mirror. Everything is
// read and validated first; packs are installed through the normal install path; attachment files
// are verified by hash and copied; then every row goes in with one transaction and each reading is
// re-indexed. Values are inserted as written (validated, not re-serialised) so JSON key order, and
// with it the next mirror, stays byte-identical.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, mkdir, readdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  AnnotationRecord,
  Attachment,
  AuditEvent,
  ConsentRecordView,
  ConsentText,
  ContextSnapshot,
  Entity,
  EntityStoryView,
  ExportRecord,
  epochMs,
  FollowUp,
  foldUsername,
  Id,
  Interpretation,
  isUsername,
  newId,
  PackKind,
  PersonalLimits,
  PersonalOverlayInput,
  PersonalPrompts,
  Prediction,
  pseudonymOf,
  ReadingFile,
  Revision,
  SettingsInput,
  spellingsOrNull,
  Tag,
  Timestamp,
  USERNAME_RULE,
  wellFormed,
  wellFormedDeep,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { attachmentPath } from '../attachments/files.js';
import { hasAnyUser, SETUP_LOCKED } from '../auth/accounts.js';
import { assertRoom, ROOM_LOCKED } from '../auth/invites.js';
import { verifiedEntitySnapshots } from '../context/charts.js';
import { freshSnapshots, writeSnapshots } from '../context/snapshots.js';
import type { AppContext } from '../context.js';
import { type Exec, uniqueViolationOn } from '../db/exec.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  consentTexts,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
  exportRecords,
  followups,
  interpretations,
  packOverlays,
  packs,
  placements,
  predictions,
  pseudonymCounters,
  readingMentions,
  readings,
  readingTags,
  revisions,
  settings,
  tags,
  tombstones,
  userAnnotations,
  userPrompts,
  users,
} from '../db/schema.js';
import { lunarDateOf, readableBirth } from '../entities/birth.js';
import { foldName } from '../entities/mentions.js';
import { reindexEntity } from '../entities/store.js';
import { exists, safeJoin } from '../fs.js';
import { installPackFiles } from '../packs/install.js';
import { derivePlacement } from '../readings/adapter.js';
import { entityRefs, reindexReading } from '../readings/store.js';
import { type ParsedCase, parseCases, writeCases } from '../rectify/mirror.js';
import { saveInstance } from '../settings/instance.js';
import { serverNow } from '../time.js';
import { parseEntityFile } from './entity-file.js';
import { fromYaml, MIRROR_SCHEMA, MirrorError, parseReadingFile } from './format.js';

const IndexFile = z.object({
  schema: z.literal(MIRROR_SCHEMA),
  exported_at: Timestamp,
  packs: z.array(
    z.object({
      ref: z.string(),
      kind: PackKind,
      source: z.enum(['builtin', 'import', 'user']),
      enabled: z.boolean(),
      installed_at: Timestamp,
      checksum: z.string(),
      path: z.string(),
      /** `false`: a deck or diagram pack that is not shared (SPEC 14.3); its folder holds a stub, not the pack. Absent: shared. */
      shared: z.boolean().optional(),
    }),
  ),
  trashed: z.array(z.object({ id: Id, deleted_at: Timestamp })),
  tombstones: z.array(
    z.object({ id: Id, record_type: z.string(), record_id: z.string(), purged_at: Timestamp }),
  ),
});

const SettingsFile = z.object({
  user: z.object({ id: Id, created_at: Timestamp, updated_at: Timestamp }).nullable(),
  settings: z.object({ updated_at: Timestamp, data: SettingsInput }).nullable(),
  tags: z.array(Tag),
  personal_overlays: z.array(
    z.object({ deck_id: z.string().min(1), updated_at: Timestamp, doc: PersonalOverlayInput }),
  ),
  /** M5; absent until the person saves a prompt block or template. */
  personal_prompts: z
    .object({
      updated_at: Timestamp,
      // The API refuses a document over the limit; a mirror file must not get past it (a block may hold many locales).
      doc: PersonalPrompts.refine(
        (d) => Buffer.byteLength(JSON.stringify(d), 'utf8') <= PersonalLimits.doc_bytes,
        'The personal prompt pack is larger than the limit.',
      ),
    })
    .optional(),
  /** ADR-0043; absent until the person writes an annotation. One row per target, as the table has it. */
  personal_annotations: z
    .array(AnnotationRecord)
    .max(20_000)
    .superRefine((rows, ctx) => {
      const seen = new Set<string>();
      for (const [i, r] of rows.entries()) {
        for (const key of [r.id, JSON.stringify([r.kind, r.pack_id, r.ref, r.locale])]) {
          if (seen.has(key))
            ctx.addIssue({ code: 'custom', path: [i], message: 'Duplicate annotation' });
          seen.add(key);
        }
      }
    })
    .optional(),
  /** M9; absent until a consent text is written. Immutable policy text that consent records cite by version and hash. */
  consent_texts: z.array(ConsentText).optional(),
  /** M3; absent in older mirrors. */
  pseudonym_counters: z.array(z.object({ type: z.string(), next: z.int().min(0) })).optional(),
});

export const StoryRecord = EntityStoryView;
export const ConsentRecord = ConsentRecordView.extend({ entity_id: Id });

export const AttachmentRecord = Attachment.extend({ ext: z.string().regex(/^[a-z0-9]{1,8}$/) });
export const InterpretationRecord = Interpretation.extend({ export_record_id: Id.nullable() });

const RecordsFile = z.object({
  export_records: z.array(ExportRecord),
  attachments: z.array(AttachmentRecord),
  audit_events: z.array(AuditEvent.extend({ user_id: Id.nullable() })),
});

/**
 * Validates `raw` and returns it (typed as the schema's output): parse output would reorder keys of JSON values, and the mirror must
 * survive a round trip byte for byte. Cleaned first, in place, by the input rule (ADR-0156): a YAML or JSON escape in a file spells a
 * NUL or an unpaired surrogate only once parsed, and a value kept as it is stands for a person's typing, which PostgreSQL refuses.
 */
export function check<S extends z.ZodType>(schema: S, raw: unknown, where: string): z.output<S> {
  const clean = wellFormedDeep(raw);
  const r = schema.safeParse(clean);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new MirrorError(`${where}: ${i?.path.join('/') || '(root)'}: ${i?.message ?? 'invalid'}`);
  }
  return clean as z.output<S>;
}

/** A file of the mirror as text, a raw U+0000 dropped (the escapes are cleaned once parsed, in `check`). */
const readText = async (path: string) => wellFormed(await readFile(path, 'utf8'));

async function yamlFile(dir: string, name: string): Promise<unknown> {
  let text: string;
  try {
    text = await readText(join(dir, name));
  } catch {
    throw new MirrorError(`${name} is missing; is ${dir} a Seshatlas mirror?`);
  }
  return fromYaml(text, name);
}

async function markdownFiles(dir: string, folder: string): Promise<string[]> {
  const root = join(dir, folder);
  if (!(await exists(root))) return [];
  const names = await readdir(root, { recursive: true });
  return names
    .filter((n) => n.endsWith('.md'))
    .map((n) => `${folder}/${n.split('\\').join('/')}`)
    .sort();
}

async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

const querentKey = (q: ReadingFile['querent']) =>
  q.type === 'entity' ? (q.id ?? 'entity') : q.type;
const packIdOf = (ref: string | null) => (ref ? ref.slice(0, ref.lastIndexOf('@')) : null);

/** Kind order for installing: overlays, spreads and prompts are checked against decks; guides come last (their targets only warn). */
const INSTALL_ORDER: PackKind[] = ['deck', 'method', 'overlay', 'spread', 'prompts', 'guide'];

export interface MirrorImportResult {
  readings: number;
  entities: number;
  packs: {
    installed: string[];
    unchanged: string[];
    /** Packs the mirror lists with `shared: false`: nothing was installed for them (SPEC 14.3). Restore them from a backup. */
    not_installed: string[];
  };
  attachments: number;
  /** MRE cases (ADR-0104). */
  cases: number;
  /** Things imported with a change, named by short id only (never a title). */
  warnings: string[];
}

export interface ParsedEntity {
  file: string;
  front: Entity;
  stories: z.output<typeof StoryRecord>[];
  consents: z.output<typeof ConsentRecord>[];
}

export interface ParsedReading {
  file: string;
  front: ReadingFile;
  deletedAt: string | null;
  revisions: z.output<typeof Revision>[];
  interpretations: z.output<typeof InterpretationRecord>[];
  predictions: z.output<typeof Prediction>[];
  followups: z.output<typeof FollowUp>[];
  exports: z.output<typeof ExportRecord>[];
  attachments: z.output<typeof AttachmentRecord>[];
  /** Carried derived context; kept only while still current (see `freshSnapshots`). */
  snapshots: ContextSnapshot[];
}

/** Refuses unless the database has no user and no readings (built-in packs are fine). */
async function assertEmpty(db: Exec): Promise<void> {
  const n = async (t: typeof users | typeof readings) =>
    (await db.row(db.select({ n: count() }).from(t)))?.n ?? 0;
  if ((await n(users)) > 0 || (await n(readings)) > 0)
    throw new MirrorError(
      'The database is not empty (it has a user or readings). Import a mirror into a new, empty data directory.',
    );
}

export interface MirrorImportOptions {
  /**
   * Import into a database that already has accounts, as a NEW account with this username (MU.5): the account is a member
   * with no passphrase, every id stays as in the file, and nothing of any other account (rows, settings, instance
   * settings, packs) is read or changed. Without it the database must be empty, as before.
   */
  as?: string;
}

/** The folded username of the new account, or why `--as` cannot have it. */
async function newUsername(app: AppContext, raw: string): Promise<string> {
  const name = foldUsername(raw);
  if (!isUsername(name)) throw new MirrorError(`--as: the username must be ${USERNAME_RULE}.`);
  if (
    await app.db.row(
      app.db.select({ id: users.id }).from(users).where(eq(users.username_key, name)),
    )
  )
    throw new MirrorError('--as: an account with this username already exists in this database.');
  return name;
}

/** Everything `--as` can refuse before a file is copied: the mirror's account must be new here, and there must be room for it. */
async function assertNewAccount(app: AppContext, db: Exec, userId: string): Promise<void> {
  if (await db.row(db.select({ id: users.id }).from(users).where(eq(users.id, userId))))
    throw new MirrorError(
      'This mirror belongs to an account that already exists in this database (the same user id). Nothing was imported.',
    );
  try {
    await assertRoom(app, db);
  } catch {
    throw new MirrorError(
      `SESHATLAS_MAX_USERS is ${app.config.maxUsers}: this instance has no room for another account. Raise it for this command and try again.`,
    );
  }
}

/** `UNIQUE constraint failed: <table>.id` names the kind of record whose id is taken; never the content. */
function idCollision(e: unknown): MirrorError | undefined {
  const table = uniqueViolationOn(e, 'id');
  if (table)
    return new MirrorError(
      `An id in this mirror is already used by another record in this database (${table}). An account can be imported once, and only from a mirror whose ids are new here. Nothing was imported.`,
    );
  return undefined;
}

/**
 * Into a database with other accounts, no child row may point at a record that is not this mirror's: an interpretation,
 * prediction, follow-up or revision at its own reading, an attachment at a reading, interpretation or person of the mirror
 * (an orphan whose owner is nowhere stays as the file has it). A hand-edited file that names a record another account
 * holds is refused before anything is written.
 */
async function assertOnlyOwnRecords(
  db: Exec,
  parsed: readonly ParsedReading[],
  people: ReadonlySet<string>,
  loose: readonly z.output<typeof AttachmentRecord>[],
): Promise<void> {
  const owners = new Set([
    ...people,
    ...parsed.flatMap((r) => [r.front.id, ...r.interpretations.map((i) => i.id)]),
  ]);
  for (const r of parsed) {
    for (const [what, rows] of [
      ['interpretation', r.interpretations],
      ['prediction', r.predictions],
      ['follow-up', r.followups],
      ['revision', r.revisions],
    ] as const)
      if (rows.some((x) => x.reading_id !== r.front.id))
        throw new MirrorError(`${r.file}: a ${what} belongs to another reading`);
  }
  // scope: asks whether the id is held by ANY account, which is exactly what makes it foreign
  const held = async (id: string) => {
    for (const t of [readings, interpretations, entities])
      if ((await db.row(db.select({ id: t.id }).from(t).where(eq(t.id, id)))) !== undefined)
        return true;
    return false;
  };
  for (const a of [...parsed.flatMap((r) => r.attachments), ...loose])
    if (!owners.has(a.owner_id) && (await held(a.owner_id)))
      throw new MirrorError('An attachment names a record of another account');
}

export async function importMirror(
  app: AppContext,
  dir: string,
  opts: MirrorImportOptions = {},
): Promise<MirrorImportResult> {
  if (opts.as !== undefined && !(await hasAnyUser(app.db)))
    throw new MirrorError(
      '--as adds a mirror to a database that already has accounts; this one has none. Import without --as.',
    );
  const as = opts.as === undefined ? undefined : await newUsername(app, opts.as);
  if (as === undefined) await assertEmpty(app.db);
  const index = check(IndexFile, await yamlFile(dir, 'index.yaml'), 'index.yaml');
  const prefs = check(SettingsFile, await yamlFile(dir, 'settings.yaml'), 'settings.yaml');
  const records = check(RecordsFile, await yamlFile(dir, 'records.yaml'), 'records.yaml');

  // Reading files: journal/ for live readings, trash/ for trashed ones (deleted_at in index.yaml).
  const trashed = new Map(index.trashed.map((t) => [t.id, t.deleted_at]));
  const purged = new Set(index.tombstones.map((t) => `${t.record_type}:${t.record_id}`));
  const parsed: ParsedReading[] = [];
  const seen = new Set<string>();
  const snapshotIds = new Set<string>();
  for (const folder of ['journal', 'trash'] as const) {
    for (const file of await markdownFiles(dir, folder)) {
      const raw = parseReadingFile(await readText(join(dir, file)), file);
      const front = check(ReadingFile, raw.front, `${file} front matter`);
      if (seen.has(front.id)) throw new MirrorError(`${file}: reading ${front.id} appears twice`);
      // A stale copy of a purged reading (an old file synced back in) must not resurrect it.
      if (purged.has(`reading:${front.id}`))
        throw new MirrorError(`${file}: reading ${front.id} was purged (index.yaml tombstones)`);
      seen.add(front.id);
      const deletedAt = trashed.get(front.id) ?? null;
      if ((folder === 'trash') !== (deletedAt !== null))
        throw new MirrorError(
          `${file}: ${folder === 'trash' ? 'not listed under trashed in index.yaml' : 'listed as trashed but not under trash/'}`,
        );
      const p = raw.parts;
      const each = <S extends z.ZodType>(schema: S, rows: unknown[], what: string) =>
        rows.map((r, i) => check(schema, r, `${file} ${what} ${i + 1}`));
      const exports = each(ExportRecord, p.exports, 'export');
      for (const e of exports)
        if (e.reading_id !== front.id)
          throw new MirrorError(`${file}: export ${e.id} names another reading`);
      const snapshots = each(ContextSnapshot, p.snapshots, 'context snapshot');
      for (const x of snapshots) {
        if (snapshotIds.has(x.id))
          throw new MirrorError(`${file}: context snapshot ${x.id} appears twice`);
        snapshotIds.add(x.id);
      }
      parsed.push({
        file,
        front,
        deletedAt,
        revisions: each(Revision, p.revisions, 'revision'),
        interpretations: each(InterpretationRecord, p.interpretations, 'interpretation'),
        predictions: each(Prediction, p.predictions, 'prediction'),
        followups: each(FollowUp, p.followups, 'follow-up'),
        exports,
        attachments: each(AttachmentRecord, p.attachments, 'attachment'),
        snapshots,
      });
    }
  }
  for (const id of trashed.keys())
    if (!seen.has(id))
      throw new MirrorError(`index.yaml: trashed reading ${id} has no file under trash/`);

  const people = await parseEntities(dir, purged, snapshotIds);
  const known = new Set(people.map((e) => e.front.id));
  for (const e of people)
    for (const l of e.front.links ?? [])
      if (!known.has(l.entity_id))
        throw new MirrorError(
          `${e.file}: links to entity ${l.entity_id}, which is not in the mirror`,
        );
  for (const r of parsed)
    for (const id of entityRefs({
      querent: r.front.querent,
      reader: r.front.reader ?? { type: 'self' },
      mentions: r.front.mentions ?? [],
    }))
      if (!known.has(id))
        throw new MirrorError(`${r.file}: names entity ${id}, which is not in the mirror`);
  const { cases, warnings } = parseCases(
    await Promise.all(
      (await markdownFiles(dir, 'cases')).map(async (file) => ({
        file,
        text: await readText(join(dir, file)),
      })),
    ),
    { purged, people: known },
  );
  const user = prefs.user;
  if (as !== undefined) {
    if (!user)
      throw new MirrorError('--as needs the mirror of an account: settings.yaml has no user');
    await assertNewAccount(app, app.db, user.id);
    await assertOnlyOwnRecords(app.db, parsed, known, records.attachments);
  }
  if (
    !user &&
    (parsed.length ||
      people.length ||
      cases.length ||
      records.attachments.length ||
      records.export_records.length)
  )
    throw new MirrorError('settings.yaml: records exist but there is no user');

  // Attachment files: every record's file must be in the mirror with the recorded hash.
  const allAttachments = [...parsed.flatMap((r) => r.attachments), ...records.attachments];
  const files = new Map<string, { sha: string; ext: string; from: string }>();
  for (const a of allAttachments) {
    const key = `${a.sha256}.${a.ext}`;
    if (files.has(key)) continue;
    const from = safeJoin(dir, 'attachments', a.sha256.slice(0, 2), key);
    let actual: string;
    try {
      actual = await sha256File(from);
    } catch {
      throw new MirrorError(`attachments/${a.sha256.slice(0, 2)}/${key} is missing`);
    }
    if (actual !== a.sha256)
      throw new MirrorError(`attachments/${a.sha256.slice(0, 2)}/${key} does not match its sha256`);
    files.set(key, { sha: a.sha256, ext: a.ext, from });
  }

  // Packs through the normal install path. `builtin` skips image re-encoding and audit rows, so the
  // installed files are the mirror's bytes; the original source and dates are restored below.
  const installed: string[] = [];
  const unchanged: string[] = [];
  const notInstalled: string[] = [];
  for (const kind of INSTALL_ORDER)
    for (const p of index.packs.filter((x) => x.kind === kind)) {
      if (p.shared === false) {
        notInstalled.push(p.ref); // a stub: no files to read, no checksum to compare
        continue;
      }
      let packDir: string;
      try {
        packDir = safeJoin(dir, p.path);
      } catch {
        throw new MirrorError(`index.yaml: bad pack path ${p.path}`);
      }
      // Into a database with other accounts, a pack that is already here stays exactly as it is: other people's readings pin it.
      const here = as === undefined ? undefined : app.packs.byRef(p.ref);
      if (here) {
        if (here.checksum !== p.checksum)
          throw new MirrorError(
            `${p.ref} is installed here with different content; an import as a new account never replaces a pack.`,
          );
        unchanged.push(p.ref);
        continue;
      }
      const result = await installPackFiles(app, await readPackDir(packDir), {
        source: 'builtin',
        onConflict: 'replace',
      });
      installed.push(...result.installed.map((r) => `${r.pack_id}@${r.version}`));
      unchanged.push(...result.unchanged);
      const row = app.packs.byRef(p.ref);
      if (!row || row.kind !== p.kind || row.checksum !== p.checksum)
        throw new MirrorError(
          `${p.path}: the files do not match ${p.ref} (checksum ${p.checksum})`,
        );
    }

  // Copy attachment files (content-addressed: an existing file is the same file).
  const created: string[] = [];
  try {
    for (const f of files.values()) {
      const to = attachmentPath(app, f.sha, f.ext);
      if (await exists(to)) continue;
      await mkdir(dirname(to), { recursive: true, mode: 0o700 });
      const tmp = `${to}.${newId()}.tmp`;
      await copyFile(f.from, tmp);
      await chmod(tmp, 0o600);
      await rename(tmp, to);
      created.push(to);
    }
    // Derived context (P3, ADR-0018): a carried snapshot is kept (same id and created_at) while its
    // provider version and input hash are still current; a missing or stale one is recomputed.
    const opts = { late_zi_next_day: prefs.settings?.data.late_zi_next_day ?? false };
    const snapshots = new Map<string, ContextSnapshot[]>();
    const stamp = await serverNow(app, prefs.settings?.data.tz); // a snapshot computed now carries the person's zone
    for (const r of parsed) {
      const f = r.front;
      const input = { occurred_at: f.occurred_at, tz: f.tz, location: f.location ?? null };
      snapshots.set(
        `reading:${f.id}`,
        (await freshSnapshots(app, input, opts, r.snapshots, false, app.config.providers, stamp))
          .snapshots,
      );
    }
    // The charts are read as of today in the zone of the settings being imported (ADR-0047).
    const chartSettings = prefs.settings?.data ?? {
      tz: app.config.defaultTz,
      late_zi_next_day: false,
      ui_locale: app.config.uiLocale,
    };
    for (const e of people) {
      snapshots.set(
        `entity:${e.front.id}`,
        (
          await verifiedEntitySnapshots(
            app,
            chartSettings,
            {
              birth: e.front.birth ?? null,
              gender: e.front.gender ?? null,
              type: e.front.type,
              property: e.front.property ?? null,
              // normalised as the row will be written (points removed from a Hebrew spelling), so the chart is the one the row gives
              spellings: spellingsOrNull(e.front.spellings),
            },
            e.front.derived_charts ?? [],
          )
        ).snapshots,
      );
    }
    await writeRows(app, index, prefs, records, parsed, people, snapshots, cases, as, installed);
  } catch (e) {
    for (const path of created) await rm(path, { force: true });
    throw (as !== undefined && idCollision(e)) || e;
  }
  await app.packs.reload();
  const result = {
    readings: parsed.length,
    entities: people.length,
    packs: { installed, unchanged, not_installed: notInstalled },
    attachments: allAttachments.length,
    cases: cases.length,
    warnings,
  };
  app.log.info(result, 'mirror imported');
  return result;
}

/** `entities/*.md`: front matter (entity/v1) plus story and consent blocks; tombstoned ids refused. */
async function parseEntities(
  dir: string,
  purged: Set<string>,
  snapshotIds: Set<string>,
): Promise<ParsedEntity[]> {
  const out: ParsedEntity[] = [];
  const seen = new Set<string>();
  for (const file of await markdownFiles(dir, 'entities')) {
    const raw = parseEntityFile(await readText(join(dir, file)), file);
    // `Entity` is strict: a key it does not know is refused, so a build older than `property` (MM.7.1) or `spellings`
    // (MM.3c.1) cannot read a newer mirror that carries one. Say so before importing a mirror into an older build.
    // `property` on another type is refused too, and `spellings` are normalised on the way in (points removed).
    const front = check(Entity, raw.front, `${file} front matter`);
    if (seen.has(front.id)) throw new MirrorError(`${file}: entity ${front.id} appears twice`);
    if (purged.has(`entity:${front.id}`))
      throw new MirrorError(`${file}: entity ${front.id} was purged (index.yaml tombstones)`);
    seen.add(front.id);
    const at = front.created_at ?? front.updated_at;
    if (!at) throw new MirrorError(`${file}: created_at is required`);
    // The SPEC §9 YAML form keeps stories in the front matter; this mirror writes them as blocks.
    const inline = (front.stories ?? []).map((st) => ({
      id: st.id,
      entity_id: front.id,
      date: st.date,
      text: st.text,
      tags: st.tags ?? [],
      created_at: at,
      updated_at: at,
      deleted_at: null,
    }));
    const stories = [...raw.stories, ...inline].map((st, i) =>
      check(StoryRecord, st, `${file} story ${i + 1}`),
    );
    if (new Set(stories.map((st) => st.id)).size !== stories.length)
      throw new MirrorError(`${file}: a story id appears twice`);
    if (front.birth)
      try {
        readableBirth(front.birth);
      } catch {
        throw new MirrorError(`${file}: birth has an invalid datetime or tz`);
      }
    for (const x of front.derived_charts ?? []) {
      if (snapshotIds.has(x.id))
        throw new MirrorError(`${file}: context snapshot ${x.id} appears twice`);
      snapshotIds.add(x.id);
    }
    out.push({
      file,
      front,
      stories,
      consents: raw.consents.map((c, i) => check(ConsentRecord, c, `${file} consent ${i + 1}`)),
    });
  }
  return out;
}

async function writeEntities(tx: Exec, userId: string, people: ParsedEntity[]): Promise<void> {
  for (const { front: e, stories, consents } of people) {
    const created = e.created_at ?? e.updated_at ?? '';
    const pseudonym = pseudonymOf(e);
    await tx.exec(
      tx.insert(entities).values({
        id: e.id,
        user_id: userId,
        type: e.type,
        name: e.name,
        name_key: foldName(e.name),
        relationship: e.relationship ?? null,
        summary: e.summary ?? '',
        pseudonym,
        pseudonym_key: foldName(pseudonym),
        privacy_class: e.privacy_class ?? 'private',
        is_client: e.is_client ?? false,
        consent: e.consent ?? null,
        gender: e.gender ?? null,
        spellings: spellingsOrNull(e.spellings),
        birth: e.birth ?? null,
        birth_lunar: e.birth ? lunarDateOf(e.birth) : null,
        property: e.property ?? null,
        client: e.client ?? null,
        created_at: created,
        updated_at: e.updated_at ?? created,
        deleted_at: e.deleted_at ?? null,
      }),
    );
    for (const [position, alias] of (e.aliases ?? []).entries())
      await tx.exec(tx.insert(entityAliases).values({ entity_id: e.id, alias, position }));
    for (const st of stories) await tx.exec(tx.insert(entityStories).values(st));
    for (const c of consents) await tx.exec(tx.insert(consentRecords).values(c));
  }
  // Links once every entity exists (they reference each other).
  for (const { front: e } of people)
    for (const [position, l] of (e.links ?? []).entries())
      await tx.exec(
        tx.insert(entityLinks).values({
          entity_id: e.id,
          target_id: l.entity_id,
          relation: l.relation,
          note: l.note ?? null,
          position,
        }),
      );
  for (const { front: e } of people) await reindexEntity(tx, e.id);
}

/**
 * One reading row and the rows that hang off it alone (placements, tags, mentions, snapshots, revisions), in the caller's
 * transaction. The rows that point at each other across readings (interpretations onwards) are the functions below.
 */
export async function insertReading(
  app: AppContext,
  tx: Exec,
  userId: string,
  r: ParsedReading,
  snapshots: readonly ContextSnapshot[],
): Promise<void> {
  const f = r.front;
  const deckRef = f.deck_ref ?? null;
  const spreadRef = f.spread_ref ?? null;
  const createdAt = f.created_at ?? f.occurred_at;
  await tx.exec(
    tx.insert(readings).values({
      id: f.id,
      user_id: userId,
      kind: f.kind,
      status: f.status ?? 'complete',
      method: f.method,
      occurred_at: f.occurred_at,
      occurred_ms: epochMs(f.occurred_at),
      tz: f.tz,
      location: f.location ?? null,
      querent: f.querent,
      querent_key: querentKey(f.querent),
      reader: f.reader ?? { type: 'self' },
      question: f.question ?? '',
      question_category: f.question_category ?? null,
      context_notes: f.context_notes ?? '',
      deck_ref: deckRef,
      deck_id: packIdOf(deckRef),
      spread_ref: spreadRef,
      spread_id: packIdOf(spreadRef),
      cast: f.cast ?? null,
      method_pack: f.method_pack ?? null,
      mentions: f.mentions ?? [],
      privacy: f.privacy ?? 'private',
      session: f.session ?? null,
      revision: f.revision,
      created_at: createdAt,
      updated_at: f.updated_at ?? createdAt,
      deleted_at: r.deletedAt,
    }),
  );
  for (const p of f.placements) {
    // P3: orientation is re-derived from the pinned deck when it is installed.
    const derived = derivePlacement(app, p.deck_override ?? deckRef, p.card_ref, p.rotation_deg);
    await tx.exec(
      tx.insert(placements).values({
        id: p.id,
        reading_id: f.id,
        role: p.role,
        position_key: p.position_key ?? null,
        clarifies: p.clarifies ?? null,
        card_ref: p.card_ref,
        deck_override: p.deck_override ?? null,
        rotation_deg: p.rotation_deg,
        orientation_key: derived?.orientation_key ?? p.orientation_key ?? 'upright',
        canonical: derived?.canonical ?? null,
        sequence: p.sequence,
        face_down: p.face_down ?? false,
        note: p.note ?? null,
      }),
    );
  }
  for (const [position, name] of (f.tags ?? []).entries()) {
    await tx.exec(
      tx
        .insert(tags)
        .values({ user_id: userId, name, color: null, description: null })
        .onConflictDoNothing(),
    );
    await tx.exec(tx.insert(readingTags).values({ reading_id: f.id, name, position }));
  }
  for (const [position, entity_id] of (f.mentions ?? []).entries())
    await tx.exec(tx.insert(readingMentions).values({ reading_id: f.id, entity_id, position }));
  await writeSnapshots(tx, { type: 'reading', id: f.id }, snapshots);
  for (const v of r.revisions) await tx.exec(tx.insert(revisions).values(v));
}

type Author = ParsedReading['interpretations'][number]['author'];

/**
 * The author document as the database may keep it. The file is the person's (a mirror, an entity file) and is not otherwise
 * bounded in its two free strings (provider and model are held to an id pattern); PostgreSQL's jsonb refuses U+0000 and an
 * unpaired surrogate anywhere in the document, and one pending row of it fails the per-app cap and the connected-apps count of
 * every account. An honest document comes back unchanged, key order included.
 */
const wellFormedAuthor = (a: Author): Author => ({
  ...a,
  name: wellFormed(a.name),
  ...(a.type === 'llm' && a.client_id !== null ? { client_id: wellFormed(a.client_id) } : {}),
});

export async function insertInterpretations(
  tx: Exec,
  rows: readonly ParsedReading['interpretations'][number][],
): Promise<void> {
  for (const i of rows)
    await tx.exec(
      tx.insert(interpretations).values({
        ...i,
        author: wellFormedAuthor(i.author),
        author_type: i.author.type,
        provider: i.author.type === 'llm' ? i.author.provider : null,
      }),
    );
}

export async function insertPredictions(
  tx: Exec,
  rows: readonly ParsedReading['predictions'][number][],
): Promise<void> {
  for (const p of rows)
    await tx.exec(
      tx
        .insert(predictions)
        .values({ ...p, check_in_ms: p.check_in_at === null ? null : epochMs(p.check_in_at) }),
    );
}

export async function insertFollowups(
  tx: Exec,
  rows: readonly ParsedReading['followups'][number][],
): Promise<void> {
  for (const fu of rows)
    await tx.exec(tx.insert(followups).values({ ...fu, recorded_ms: epochMs(fu.recorded_at) }));
}

export async function insertAttachments(
  tx: Exec,
  userId: string,
  rows: readonly ParsedReading['attachments'][number][],
): Promise<void> {
  for (const a of rows) await tx.exec(tx.insert(attachments).values({ ...a, user_id: userId }));
}

async function writeRows(
  app: AppContext,
  index: z.output<typeof IndexFile>,
  prefs: z.output<typeof SettingsFile>,
  records: z.output<typeof RecordsFile>,
  parsed: ParsedReading[],
  people: ParsedEntity[],
  snapshots: ReadonlyMap<string, ContextSnapshot[]>,
  cases: readonly ParsedCase[],
  /** The new account's username (import --as), else undefined: an import into an empty database. */
  as: string | undefined,
  installedPacks: readonly string[],
): Promise<void> {
  // An import into an empty instance claims the first account like the setup does, so it takes the same lock: on PostgreSQL
  // the recheck below is then exact against a setup in another process (ADR-0149). `--as` adds an account: it takes the room.
  const lock = as === undefined ? SETUP_LOCKED : ROOM_LOCKED;
  await app.db.tx(async (tx) => {
    const userId = prefs.user?.id ?? '';
    if (as === undefined)
      await assertEmpty(tx); // again: setup may have run while files were read
    else if (prefs.user) await assertNewAccount(app, tx, userId);
    if (prefs.user)
      await tx.exec(
        tx.insert(users).values({
          ...prefs.user,
          // POST /api/setup sets the passphrase of a first account; a new account gets one through a reset link
          passphrase_hash: null,
          ...(as === undefined
            ? {}
            : { username: as, username_key: as, role: 'member', status: 'active' }),
        }),
      );
    if (prefs.user && prefs.settings)
      await tx.exec(
        tx.insert(settings).values({
          user_id: userId,
          data: prefs.settings.data,
          ics_feed_id: null,
          updated_at: prefs.settings.updated_at,
        }),
      );
    // The nightly schedule and the default zone and language are the instance's (MU.1): the first account's settings seed them.
    if (as === undefined && prefs.user && prefs.settings) {
      const d = prefs.settings.data;
      await saveInstance(app, {
        backup_enabled: d.backup_enabled,
        backup_time: d.backup_time,
        backup_keep: d.backup_keep,
        default_tz: d.tz,
        default_locale: d.ui_locale,
      });
    }
    for (const t of prefs.tags) await tx.exec(tx.insert(tags).values({ user_id: userId, ...t }));
    for (const o of prefs.personal_overlays)
      await tx.exec(tx.insert(packOverlays).values({ user_id: userId, ...o }));
    for (const a of prefs.personal_annotations ?? [])
      await tx.exec(tx.insert(userAnnotations).values({ user_id: userId, ...a }));
    if (prefs.personal_prompts)
      await tx.exec(tx.insert(userPrompts).values({ user_id: userId, ...prefs.personal_prompts }));
    for (const t of prefs.consent_texts ?? [])
      await tx.exec(tx.insert(consentTexts).values({ user_id: userId, ...t }));
    for (const c of prefs.pseudonym_counters ?? [])
      await tx.exec(tx.insert(pseudonymCounters).values({ user_id: userId, ...c }));
    await writeEntities(tx, userId, people);
    for (const e of people)
      await writeSnapshots(
        tx,
        { type: 'entity', id: e.front.id },
        snapshots.get(`entity:${e.front.id}`) ?? [],
      );
    await writeCases(tx, userId, cases); // after the entities: a case points at one

    for (const r of parsed)
      await insertReading(app, tx, userId, r, snapshots.get(`reading:${r.front.id}`) ?? []);
    // Rows that reference each other go in dependency order across all readings.
    for (const e of [...parsed.flatMap((r) => r.exports), ...records.export_records])
      await tx.exec(tx.insert(exportRecords).values({ ...e, user_id: userId }));
    await insertInterpretations(
      tx,
      parsed.flatMap((r) => r.interpretations),
    );
    await insertPredictions(
      tx,
      parsed.flatMap((r) => r.predictions),
    );
    await insertFollowups(
      tx,
      parsed.flatMap((r) => r.followups),
    );
    await insertAttachments(tx, userId, [
      ...parsed.flatMap((r) => r.attachments),
      ...records.attachments,
    ]);
    // Into a database with other accounts only this account's own rows come in: the instance's rows (a backup) and any
    // other account's are not its to have.
    // scope: the mirror's own account (with --as only rows carrying its user id), never another account's
    for (const a of records.audit_events)
      if (as === undefined || a.user_id === userId) await tx.exec(tx.insert(auditEvents).values(a));
    for (const t of index.tombstones)
      await tx.exec(tx.insert(tombstones).values({ ...t, user_id: prefs.user?.id ?? null }));
    // A pack that was already here keeps its source, switch and date (they are the instance's).
    // (a stub is not installed: its ref must not touch a pack of the same ref that is already here)
    for (const p of index.packs.filter(
      (x) => x.shared !== false && (as === undefined || installedPacks.includes(x.ref)),
    )) {
      const at = p.ref.lastIndexOf('@');
      await tx.exec(
        tx
          .update(packs)
          .set({ source: p.source, enabled: p.enabled, installed_at: p.installed_at })
          .where(
            and(eq(packs.pack_id, p.ref.slice(0, at)), eq(packs.version, p.ref.slice(at + 1))),
          ),
      );
    }
    for (const r of parsed) await reindexReading(app, tx, r.front.id);
  }, lock);
}

// Mirror export (SPEC §14.3, ADR-0009): the whole database as plain files. Everything is read
// synchronously (one consistent view), rendered in memory, written to a sibling temp directory and
// swapped in, so readers never see half a mirror. Same database -> byte-identical files, except
// index.yaml's exported_at.
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import {
  type MirrorExportResult,
  newId,
  type PackKind,
  type Reading,
  shortId,
  toReadingFile,
  wallClock,
} from '@seshatlas/core';
import { asc, eq, getTableColumns } from 'drizzle-orm';
import { attachmentPath } from '../attachments/files.js';
import { snapshotView } from '../context/snapshots.js';
import type { AppContext } from '../context.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  consentTexts,
  contextSnapshots,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
  exportRecords,
  followups,
  interpretations,
  packOverlays,
  predictions,
  pseudonymCounters,
  readings,
  revisions,
  settings,
  tags,
  tombstones,
  userAnnotations,
  userPrompts,
  users,
} from '../db/schema.js';
import { toReading } from '../readings/store.js';
import { renderCaseFiles } from '../rectify/mirror.js';
import { backupFieldsOf, instanceDoc } from '../settings/instance.js';
import { userNow } from '../time.js';
import {
  type EntityParts,
  entityFront,
  entityPaths,
  renderEntityFile,
  wikilink,
} from './entity-file.js';
import {
  fromYaml,
  MIRROR_SCHEMA,
  MirrorError,
  type ReadingParts,
  renderReadingFile,
  toYaml,
} from './format.js';

export const PACK_FOLDERS: Record<PackKind, string> = {
  deck: 'decks',
  overlay: 'overlays',
  spread: 'spreads',
  prompts: 'prompts',
  method: 'methods',
  guide: 'guides',
};

interface Rendered {
  files: Map<string, string>;
  /** Mirror path -> absolute source (pack directories and attachment files). */
  copies: Map<string, string>;
  counts: MirrorExportResult['counts'];
  userId: string | null;
}

function groupBy<T>(rows: T[], key: (r: T) => string | null): Map<string | null, T[]> {
  const out = new Map<string | null, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = out.get(k);
    if (list) list.push(r);
    else out.set(k, [r]);
  }
  return out;
}

/** `YYYY-MM-DDTHH:mm:ss` in the reading's zone; the written offset if the zone is unknown. */
function wall(ts: string, tz: string): string {
  try {
    return wallClock(ts, tz);
  } catch {
    return ts.slice(0, 19);
  }
}

/** ASCII slug of the spread id and question; empty when neither has ASCII letters or digits. */
export function slugOf(spreadRef: string | null, question: string): string {
  const spread = spreadRef ? spreadRef.slice(0, spreadRef.lastIndexOf('@')) : '';
  return `${spread} ${question}`
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

const without = <T extends object, K extends keyof T>(row: T, key: K): Omit<T, K> => {
  const { [key]: _drop, ...rest } = row;
  return rest;
};

type EntityPathMap = ReadonlyMap<string, string>;

/** `Querent: self · Mentions: [[entities/a]]` (Appendix C); wikilinks for entities in the mirror. */
function refsLine(r: Reading, paths: EntityPathMap): string {
  const link = (id: string) => wikilink(paths.get(id)) || id;
  const q = r.querent.type === 'entity' ? link(r.querent.id) : r.querent.type;
  const m = r.mentions.length ? ` · Mentions: ${r.mentions.map(link).join(', ')}` : '';
  return `Querent: ${q}${m}`;
}

interface Journal {
  /** Mirror path -> text of each reading file. */
  files: Map<string, string>;
  /** Mirror path -> absolute source of each attachment file the kept readings use. */
  copies: Map<string, string>;
  trashed: { id: string; deleted_at: string }[];
  readings: number;
  /** Rows not attached to a kept reading (records.yaml). */
  looseExports: Omit<typeof exportRecords.$inferSelect, 'user_id'>[];
  looseAttachments: Omit<typeof attachments.$inferSelect, 'user_id'>[];
  allAttachments: number;
}

/**
 * Reading files for the readings `keep` accepts (default all), with their interpretations, follow-ups,
 * predictions, revisions, exports and attachments. Shared by the mirror and the per-entity export.
 * shortcut: loads every related row and filters in memory; fine for one journal, page it if a
 * subject export ever gets slow. A `bare` reading keeps its text and loses its `session` block and every photo
 * (the subject export, for a reading that only mentions the client: security review G3).
 */
export function renderJournal(
  app: AppContext,
  paths: EntityPathMap,
  keep: (readingId: string) => boolean = () => true,
  bare: (readingId: string) => boolean = () => false,
): Journal {
  const db = app.db;
  const files = new Map<string, string>();
  const copies = new Map<string, string>();
  // scope: single-user assumption, MU.5: reads every reading; the mirror refuses a second user
  const readingRows = db
    .select()
    .from(readings)
    .orderBy(asc(readings.occurred_ms), asc(readings.id))
    .all()
    .filter((r) => keep(r.id));
  const readingIds = new Set(readingRows.map((r) => r.id));
  // scope: single-user assumption, MU.5: reads every attachment row
  const attachmentRows = db
    .select()
    .from(attachments)
    .orderBy(asc(attachments.created_at), asc(attachments.id))
    .all();
  const interpretationRows = db
    .select()
    .from(interpretations)
    .orderBy(asc(interpretations.created_at), asc(interpretations.id))
    .all();
  const readingOfInterpretation = new Map(interpretationRows.map((i) => [i.id, i.reading_id]));
  const sha = new Map(attachmentRows.map((a) => [a.id, a.sha256]));
  // Attachments of a reading or of one of its interpretations go in the reading file; the rest
  // (entities, orphans) in records.yaml.
  const attachmentsBy = groupBy(attachmentRows, (a) => {
    const reading =
      a.owner_type === 'reading'
        ? a.owner_id
        : a.owner_type === 'interpretation'
          ? readingOfInterpretation.get(a.owner_id)
          : undefined;
    return reading !== undefined && readingIds.has(reading) ? reading : null;
  });
  for (const [reading, rows] of attachmentsBy)
    if (reading !== null && !bare(reading)) for (const a of rows) copyAttachment(app, copies, a);
  const interpretationsBy = groupBy(interpretationRows, (i) => i.reading_id);
  const predictionsBy = groupBy(
    db.select().from(predictions).orderBy(asc(predictions.created_at), asc(predictions.id)).all(),
    (p) => p.reading_id,
  );
  const followupsBy = groupBy(
    db.select().from(followups).orderBy(asc(followups.recorded_ms), asc(followups.id)).all(),
    (f) => f.reading_id,
  );
  const revisionsBy = groupBy(
    db.select().from(revisions).orderBy(asc(revisions.reading_id), asc(revisions.revision)).all(),
    (r) => r.reading_id,
  );
  // scope: single-user assumption, MU.5: reads every export record
  const exportsBy = groupBy(
    db
      .select()
      .from(exportRecords)
      .orderBy(asc(exportRecords.created_at), asc(exportRecords.id))
      .all(),
    (e) => (e.reading_id !== null && readingIds.has(e.reading_id) ? e.reading_id : null),
  );
  // Every stored row, whichever providers are on now: the importer decides what is still current.
  const snapshotsBy = groupBy(
    db
      .select()
      .from(contextSnapshots)
      .where(eq(contextSnapshots.owner_type, 'reading'))
      .orderBy(asc(contextSnapshots.owner_id), asc(contextSnapshots.provider_id))
      .all(),
    (x) => x.owner_id,
  );

  const trashed: { id: string; deleted_at: string }[] = [];
  for (const row of readingRows) {
    const full = toReading(db, row);
    const reading = bare(row.id) ? { ...full, session: null, attachments: [] } : full;
    const front = toReadingFile(reading, (id) => sha.get(id) ?? '');
    const at = wall(row.occurred_at, row.tz);
    const folder = row.deleted_at ? 'trash' : 'journal';
    if (row.deleted_at) trashed.push({ id: row.id, deleted_at: row.deleted_at });
    const slug = slugOf(row.spread_ref, row.question);
    const base = `${folder}/${at.slice(0, 4)}/${at.slice(0, 10)}-${at.slice(11, 13)}${at.slice(14, 16)}${slug ? `-${slug}` : ''}`;
    const path = [`${base}.md`, `${base}-${shortId(row.id)}.md`, `${base}-${row.id}.md`].find(
      (p) => !files.has(p),
    );
    if (!path) throw new MirrorError(`No free file name for reading ${row.id}`);
    const title =
      row.question
        .split('\n')
        .map((l) => l.trim())
        .find(Boolean)
        ?.slice(0, 120) ?? `${row.kind} ${at.slice(0, 16).replace('T', ' ')}`;
    const parts: ReadingParts = {
      interpretations: (interpretationsBy.get(row.id) ?? []).map(
        ({ author_type: _t, provider: _p, ...i }) => i,
      ),
      predictions: (predictionsBy.get(row.id) ?? []).map((p) => without(p, 'check_in_ms')),
      followups: (followupsBy.get(row.id) ?? []).map((f) => without(f, 'recorded_ms')),
      revisions: revisionsBy.get(row.id) ?? [],
      exports: (exportsBy.get(row.id) ?? []).map((e) => without(e, 'user_id')),
      attachments: bare(row.id)
        ? []
        : (attachmentsBy.get(row.id) ?? []).map((a) => without(a, 'user_id')),
      snapshots: (snapshotsBy.get(row.id) ?? []).map(snapshotView),
    };
    files.set(path, renderReadingFile(front, title, parts, refsLine(reading, paths)));
  }
  return {
    files,
    copies,
    trashed,
    readings: readingRows.length,
    looseExports: (exportsBy.get(null) ?? []).map((e) => without(e, 'user_id')),
    looseAttachments: (attachmentsBy.get(null) ?? []).map((a) => without(a, 'user_id')),
    allAttachments: attachmentRows.length,
  };
}

function copyAttachment(
  app: AppContext,
  copies: Map<string, string>,
  a: { sha256: string; ext: string },
) {
  const to = `attachments/${a.sha256.slice(0, 2)}/${a.sha256}.${a.ext}`;
  if (!copies.has(to)) copies.set(to, attachmentPath(app, a.sha256, a.ext));
}

export interface EntityDoc {
  row: typeof entities.$inferSelect;
  parts: EntityParts;
}

/**
 * Every entity (trashed ones too) with its aliases, links, stories and consent history; `withCharts`
 * adds the stored derived charts (the mirror carries them, the per-entity export does not).
 */
export function entityDocs(app: AppContext, withCharts = false): EntityDoc[] {
  const db = app.db;
  // scope: single-user assumption, MU.5: reads every entity
  const rows = db.select().from(entities).orderBy(asc(entities.created_at), asc(entities.id)).all();
  const aliases = groupBy(
    db.select().from(entityAliases).orderBy(asc(entityAliases.position)).all(),
    (a) => a.entity_id,
  );
  const links = groupBy(
    db.select().from(entityLinks).orderBy(asc(entityLinks.position)).all(),
    (l) => l.entity_id,
  );
  const stories = groupBy(
    db
      .select()
      .from(entityStories)
      .orderBy(asc(entityStories.date), asc(entityStories.created_at), asc(entityStories.id))
      .all(),
    (s) => s.entity_id,
  );
  const consents = groupBy(
    db
      .select()
      .from(consentRecords)
      .orderBy(asc(consentRecords.created_at), asc(consentRecords.id))
      .all(),
    (c) => c.entity_id,
  );
  const charts = withCharts
    ? groupBy(
        db
          .select()
          .from(contextSnapshots)
          .where(eq(contextSnapshots.owner_type, 'entity'))
          .orderBy(asc(contextSnapshots.owner_id), asc(contextSnapshots.provider_id))
          .all(),
        (x) => x.owner_id,
      )
    : null;
  return rows.map((row) => ({
    row,
    parts: {
      aliases: (aliases.get(row.id) ?? []).map((a) => a.alias),
      links: links.get(row.id) ?? [],
      stories: stories.get(row.id) ?? [],
      consents: consents.get(row.id) ?? [],
      ...(charts ? { charts: (charts.get(row.id) ?? []).map(snapshotView) } : {}),
    },
  }));
}

function render(app: AppContext, exportedAt: string): Rendered {
  const db = app.db;
  const userRows = db.select().from(users).all();
  if (userRows.length > 1) throw new MirrorError('More than one user; the v1 mirror holds one');
  const user = userRows[0] ?? null;
  // scope: single-user assumption, MU.5: the mirror holds one settings row
  const settingsRow = db.select().from(settings).all()[0];
  const docs = entityDocs(app, true);
  const paths = entityPaths(docs.map((d) => d.row));
  const journal = renderJournal(app, paths);
  const files = journal.files;
  const copies = journal.copies;
  for (const a of journal.looseAttachments) copyAttachment(app, copies, a);
  for (const d of docs)
    files.set(
      `${paths.get(d.row.id)}.md`,
      renderEntityFile(entityFront(d.row, d.parts), d.parts, paths),
    );
  for (const [path, text] of renderCaseFiles(app, paths)) files.set(path, text); // MRE cases (ADR-0104)

  const packRows = app.packs.all();
  const packList = packRows.map((r) => {
    const prefix = `packs/${r.kind}/`;
    if (!r.dir.startsWith(prefix)) throw new MirrorError(`Pack ${r.pack_id} has an unexpected dir`);
    const path = `packs/${PACK_FOLDERS[r.kind]}/${r.dir.slice(prefix.length)}`;
    copies.set(path, join(app.paths.data, ...r.dir.split('/')));
    return {
      ref: `${r.pack_id}@${r.version}`,
      kind: r.kind,
      source: r.source,
      enabled: r.enabled,
      installed_at: r.installed_at,
      checksum: r.checksum,
      path,
    };
  });
  // scope: single-user assumption, MU.5: the mirror lists every tombstone (the file keeps its four columns, not user_id)
  const tombstoneRows = db
    .select()
    .from(tombstones)
    .orderBy(asc(tombstones.purged_at), asc(tombstones.id))
    .all()
    .map(({ user_id: _owner, ...t }) => t);
  const counts = {
    readings: journal.readings,
    entities: docs.length,
    packs: packRows.length,
    attachments: journal.allAttachments,
    tombstones: tombstoneRows.length,
  };

  files.set(
    'index.yaml',
    toYaml({
      schema: MIRROR_SCHEMA,
      exported_at: exportedAt,
      counts,
      packs: packList,
      trashed: journal.trashed,
      tombstones: tombstoneRows,
    }),
  );
  // scope: single-user assumption, MU.5: reads every personal prompt row
  const personalPrompts = db
    .select({ updated_at: userPrompts.updated_at, doc: userPrompts.doc })
    .from(userPrompts)
    .get();
  // Own wording, notes and review flags (ADR-0043), deleted ones included so an undo survives a restore.
  const { user_id: _owner, ...annotationColumns } = getTableColumns(userAnnotations);
  // scope: single-user assumption, MU.5: reads every annotation
  const personalAnnotations = db
    .select(annotationColumns)
    .from(userAnnotations)
    .orderBy(
      asc(userAnnotations.pack_id),
      asc(userAnnotations.kind),
      asc(userAnnotations.ref),
      asc(userAnnotations.locale),
    )
    .all();
  // scope: single-user assumption, MU.5: reads every consent text
  const consentTextRows = db
    .select({
      id: consentTexts.id,
      version: consentTexts.version,
      title: consentTexts.title,
      body: consentTexts.body,
      text_hash: consentTexts.text_hash,
      created_at: consentTexts.created_at,
    })
    .from(consentTexts)
    .orderBy(asc(consentTexts.version))
    .all();
  // scope: single-user assumption, MU.5: reads every tag, overlay and pseudonym counter
  files.set(
    'settings.yaml',
    toYaml({
      user: user ? { id: user.id, created_at: user.created_at, updated_at: user.updated_at } : null,
      // Never the ICS feed id (a feed credential) nor the passphrase hash (ADR-0007).
      // `backup_*` are the instance's since MU.1; the file keeps carrying them (the stored copy may be stale).
      settings: settingsRow
        ? {
            updated_at: settingsRow.updated_at,
            data: { ...settingsRow.data, ...backupFieldsOf(instanceDoc(app)) },
          }
        : null,
      tags: db
        .select({ name: tags.name, color: tags.color, description: tags.description })
        .from(tags)
        .orderBy(asc(tags.name))
        .all(),
      personal_overlays: db
        .select({
          deck_id: packOverlays.deck_id,
          updated_at: packOverlays.updated_at,
          doc: packOverlays.doc,
        })
        .from(packOverlays)
        .orderBy(asc(packOverlays.deck_id))
        .all(),
      // The personal prompt pack (ADR-0041); absent until the person saves a block or a template.
      ...(personalPrompts ? { personal_prompts: personalPrompts } : {}),
      ...(personalAnnotations.length ? { personal_annotations: personalAnnotations } : {}),
      // M9: the library of consent texts the consent records cite (policy, not personal data: D5). Absent until one exists.
      ...(consentTextRows.length ? { consent_texts: consentTextRows } : {}),
      // A rebuilt journal must not hand a purged entity's pseudonym to someone new.
      pseudonym_counters: db
        .select({ type: pseudonymCounters.type, next: pseudonymCounters.next })
        .from(pseudonymCounters)
        .orderBy(asc(pseudonymCounters.type))
        .all(),
    }),
  );
  // scope: single-user assumption, MU.5: reads every audit event
  files.set(
    'records.yaml',
    toYaml({
      export_records: journal.looseExports,
      attachments: journal.looseAttachments,
      audit_events: db
        .select()
        .from(auditEvents)
        .orderBy(asc(auditEvents.created_at), asc(auditEvents.id))
        .all(),
    }),
  );
  return { files, copies, counts, userId: user?.id ?? null };
}

/** Refuses to swap away a directory that is not a mirror (a mistyped CLI path must not be lost). */
async function assertReplaceable(dir: string): Promise<boolean> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw e;
  }
  if (names.length === 0) return true;
  const index = await readFile(join(dir, 'index.yaml'), 'utf8').catch(() => null);
  const schema =
    index === null ? undefined : (fromYaml(index, 'index.yaml') as { schema?: unknown })?.schema;
  if (schema !== MIRROR_SCHEMA)
    throw new MirrorError(`${dir} exists and is not a Seshatlas mirror; refusing to replace it`);
  return true;
}

async function writeTree(root: string, r: Rendered): Promise<void> {
  await mkdir(root, { mode: 0o700 });
  for (const [path, text] of r.files) {
    const abs = join(root, ...path.split('/'));
    await mkdir(dirname(abs), { recursive: true, mode: 0o700 });
    await writeFile(abs, text, { mode: 0o600, flag: 'wx' });
  }
  for (const [path, from] of r.copies) {
    const abs = join(root, ...path.split('/'));
    await mkdir(dirname(abs), { recursive: true, mode: 0o700 });
    // errorOnExist + force:false: a missing source or a clash fails the export instead of hiding it.
    await cp(from, abs, { recursive: true, errorOnExist: true, force: false });
  }
}

let queue: Promise<unknown> = Promise.resolve();

export interface MirrorRunOptions {
  /** Who started it (the audit log says so); the nightly job is `system`. */
  actor?: 'user' | 'system';
  trigger?: 'schedule' | 'manual';
  /** The scheduled slot (epoch ms) a nightly run answers, so a restart does not repeat it. */
  slot?: number;
}

/** Writes the mirror to `dir` (replacing a previous mirror there) and records `mirror.export`. */
export function exportMirror(
  app: AppContext,
  dir: string,
  opts: MirrorRunOptions = {},
): Promise<MirrorExportResult> {
  const run = queue.then(() => exportNow(app, resolve(dir), opts));
  queue = run.catch(() => undefined);
  return run;
}

async function exportNow(
  app: AppContext,
  dir: string,
  opts: MirrorRunOptions,
): Promise<MirrorExportResult> {
  const exists = await assertReplaceable(dir);
  // The v1 mirror holds one account (MU.5 makes it one per account): its zone stamps the files and the audit row.
  // scope: single-user assumption, MU.5: the v1 mirror is that of the one account
  const exportedAt = userNow(app, app.db.select({ id: users.id }).from(users).all()[0]?.id);
  const rendered = render(app, exportedAt);
  const id = newId();
  const tmp = join(dirname(dir), `.${basename(dir)}.tmp-${id}`);
  const old = join(dirname(dir), `.${basename(dir)}.old-${id}`);
  try {
    await mkdir(dirname(dir), { recursive: true, mode: 0o700 });
    await writeTree(tmp, rendered);
    if (exists) await rename(dir, old);
    try {
      await rename(tmp, dir);
    } catch (e) {
      if (exists) await rename(old, dir);
      throw e;
    }
  } catch (e) {
    await rm(tmp, { recursive: true, force: true });
    throw e;
  }
  await rm(old, { recursive: true, force: true });

  const rel = relative(app.paths.data, dir);
  const path =
    rel === '' || rel.startsWith('..') || isAbsolute(rel) ? dir : rel.split('\\').join('/');
  app.db
    .insert(auditEvents)
    .values({
      id: newId(),
      user_id: rendered.userId,
      actor: opts.actor ?? 'user',
      action: 'mirror.export',
      target_type: 'mirror',
      target_id: null,
      details: {
        path,
        counts: rendered.counts,
        ...(opts.trigger ? { trigger: opts.trigger } : {}),
        ...(opts.slot === undefined ? {} : { slot: opts.slot }),
      },
      created_at: exportedAt,
    })
    .run();
  app.log.info({ path, counts: rendered.counts }, 'mirror exported');
  return { path, exported_at: exportedAt, counts: rendered.counts };
}

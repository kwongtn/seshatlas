// Mirror export (SPEC §14.3, ADR-0009): the whole database as plain files. Everything is read
// in one transaction (one consistent view), rendered in memory, written to a sibling temp directory and
// swapped in, so readers never see half a mirror. Same database -> byte-identical files, except
// index.yaml's exported_at.
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import {
  CHART_PROVIDER_IDS,
  enabledChartIds,
  type MirrorExportResult,
  newId,
  type PackKind,
  type Reading,
  shortId,
  toReadingFile,
  wallClock,
} from '@seshatlas/core';
import { and, asc, count, eq, getTableColumns, isNull, or } from 'drizzle-orm';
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
import { diagramOutlineMissing } from '../diagrams/installed.js';
import { toReading } from '../readings/store.js';
import { renderCaseFiles } from '../rectify/mirror.js';
import { backupFieldsOf, instanceDoc } from '../settings/instance.js';
import { settingsDoc } from '../settings/store.js';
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
import { NOT_SHARED_FILE, packIsShared } from './shared.js';

export const PACK_FOLDERS: Record<PackKind, string> = {
  deck: 'decks',
  overlay: 'overlays',
  spread: 'spreads',
  prompts: 'prompts',
  method: 'methods',
  guide: 'guides',
};

export interface Rendered {
  files: Map<string, string>;
  /** Mirror path -> absolute source (pack directories and attachment files). */
  copies: Map<string, string>;
  /**
   * `NOT-SHARED.yaml` of each pack that is left out (mirror path -> text). Apart from `files` on purpose: the account export takes `files`
   * and holds no pack file, a stub included; `writeTree` writes these beside the rest.
   */
  stubs: Map<string, string>;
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
export async function renderJournal(
  app: AppContext,
  userId: string,
  paths: EntityPathMap,
  keep: (readingId: string) => boolean = () => true,
  bare: (readingId: string) => boolean = () => false,
): Promise<Journal> {
  const db = app.db;
  const files = new Map<string, string>();
  const copies = new Map<string, string>();
  // The children of a reading carry no user id of their own: each is read through its reading's owner.
  const readingRows = (
    await db.rows(
      db
        .select()
        .from(readings)
        .where(eq(readings.user_id, userId))
        .orderBy(asc(readings.occurred_ms), asc(readings.id)),
    )
  ).filter((r) => keep(r.id));
  const readingIds = new Set(readingRows.map((r) => r.id));
  const attachmentRows = await db.rows(
    db
      .select()
      .from(attachments)
      .where(eq(attachments.user_id, userId))
      .orderBy(asc(attachments.created_at), asc(attachments.id)),
  );
  const interpretationRows = await db.rows(
    db
      .select(getTableColumns(interpretations))
      .from(interpretations)
      .innerJoin(readings, eq(readings.id, interpretations.reading_id))
      .where(eq(readings.user_id, userId))
      .orderBy(asc(interpretations.created_at), asc(interpretations.id)),
  );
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
    await db.rows(
      db
        .select(getTableColumns(predictions))
        .from(predictions)
        .innerJoin(readings, eq(readings.id, predictions.reading_id))
        .where(eq(readings.user_id, userId))
        .orderBy(asc(predictions.created_at), asc(predictions.id)),
    ),
    (p) => p.reading_id,
  );
  const followupsBy = groupBy(
    await db.rows(
      db
        .select(getTableColumns(followups))
        .from(followups)
        .innerJoin(readings, eq(readings.id, followups.reading_id))
        .where(eq(readings.user_id, userId))
        .orderBy(asc(followups.recorded_ms), asc(followups.id)),
    ),
    (f) => f.reading_id,
  );
  const revisionsBy = groupBy(
    await db.rows(
      db
        .select(getTableColumns(revisions))
        .from(revisions)
        .innerJoin(readings, eq(readings.id, revisions.reading_id))
        .where(eq(readings.user_id, userId))
        .orderBy(asc(revisions.reading_id), asc(revisions.revision)),
    ),
    (r) => r.reading_id,
  );
  const exportsBy = groupBy(
    await db.rows(
      db
        .select()
        .from(exportRecords)
        .where(eq(exportRecords.user_id, userId))
        .orderBy(asc(exportRecords.created_at), asc(exportRecords.id)),
    ),
    (e) => (e.reading_id !== null && readingIds.has(e.reading_id) ? e.reading_id : null),
  );
  // Every stored row, whichever providers are on now: the importer decides what is still current.
  const snapshotsBy = groupBy(
    await db.rows(
      db
        .select(getTableColumns(contextSnapshots))
        .from(contextSnapshots)
        .innerJoin(
          readings,
          and(eq(readings.id, contextSnapshots.owner_id), eq(readings.user_id, userId)),
        )
        .where(eq(contextSnapshots.owner_type, 'reading'))
        .orderBy(asc(contextSnapshots.owner_id), asc(contextSnapshots.provider_id)),
    ),
    (x) => x.owner_id,
  );

  const trashed: { id: string; deleted_at: string }[] = [];
  for (const row of readingRows) {
    const full = await toReading(db, row);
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
 * One account's entities (trashed ones too) with their aliases, links, stories and consent history; `withCharts`
 * adds the stored derived charts (the mirror carries them, the per-entity export does not). Children carry no user id:
 * each is read through its entity's owner.
 */
export async function entityDocs(
  app: AppContext,
  userId: string,
  withCharts = false,
): Promise<EntityDoc[]> {
  const db = app.db;
  const rows = await db.rows(
    db
      .select()
      .from(entities)
      .where(eq(entities.user_id, userId))
      .orderBy(asc(entities.created_at), asc(entities.id)),
  );
  const aliases = groupBy(
    await db.rows(
      db
        .select(getTableColumns(entityAliases))
        .from(entityAliases)
        .innerJoin(entities, eq(entities.id, entityAliases.entity_id))
        .where(eq(entities.user_id, userId))
        .orderBy(asc(entityAliases.position)),
    ),
    (a) => a.entity_id,
  );
  const links = groupBy(
    await db.rows(
      db
        .select(getTableColumns(entityLinks))
        .from(entityLinks)
        .innerJoin(entities, eq(entities.id, entityLinks.entity_id))
        .where(eq(entities.user_id, userId))
        .orderBy(asc(entityLinks.position)),
    ),
    (l) => l.entity_id,
  );
  const stories = groupBy(
    await db.rows(
      db
        .select(getTableColumns(entityStories))
        .from(entityStories)
        .innerJoin(entities, eq(entities.id, entityStories.entity_id))
        .where(eq(entities.user_id, userId))
        .orderBy(asc(entityStories.date), asc(entityStories.created_at), asc(entityStories.id)),
    ),
    (s) => s.entity_id,
  );
  const consents = groupBy(
    await db.rows(
      db
        .select(getTableColumns(consentRecords))
        .from(consentRecords)
        .innerJoin(entities, eq(entities.id, consentRecords.entity_id))
        .where(eq(entities.user_id, userId))
        .orderBy(asc(consentRecords.created_at), asc(consentRecords.id)),
    ),
    (c) => c.entity_id,
  );
  // A stored snapshot of a chart system that is switched off is never exported (SPEC §5.13): it is left out here, whatever
  // the table still holds, until the next write of the entity's snapshots drops it.
  const on = new Set<string>(enabledChartIds((await settingsDoc(app, userId)).charts));
  const off = new Set<string>(CHART_PROVIDER_IDS.filter((id) => !on.has(id)));
  const charts = withCharts
    ? groupBy(
        (
          await db.rows(
            db
              .select(getTableColumns(contextSnapshots))
              .from(contextSnapshots)
              .innerJoin(
                entities,
                and(eq(entities.id, contextSnapshots.owner_id), eq(entities.user_id, userId)),
              )
              .where(eq(contextSnapshots.owner_type, 'entity'))
              .orderBy(asc(contextSnapshots.owner_id), asc(contextSnapshots.provider_id)),
          )
        ).filter((x) => !off.has(x.provider_id)),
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

/**
 * One account's mirror, in memory: every read is filtered by `userId` (`null`: an instance with no account yet gets an empty
 * mirror). On an instance with exactly one account the rows that belong to no account (a backup's audit line, a purge
 * tombstone written before accounts existed) are the instance's and stay in that one person's mirror, as they always were;
 * with more accounts they are in nobody's.
 *
 * The whole render is one transaction, so every file is made from one state of the database (a version saved or a reading purged
 * meanwhile is in all of the mirror or in none of it; the importer refuses a mirror that mixes the two). The body reads and computes:
 * no file is read or written in it, `copyAttachment` only fills a map, and every copy and write happens after the commit. Other requests
 * of this server wait for the render, as they did when it was one synchronous stretch (one connection, one gate).
 *
 * It is a read-only transaction (ADR-0149): another process, `seshatctl`, can write while it runs instead of waiting for it and
 * failing with a busy database (SQLite), and on PostgreSQL the render reads one snapshot even of another process's commits.
 * Nothing in the render may write: a write is `TX_READ_ONLY`. Called inside a write transaction, the option is ignored.
 */
export function renderMirror(
  app: AppContext,
  forUser: string | null,
  exportedAt: string,
): Promise<Rendered> {
  return app.db.tx(() => readMirror(app, forUser, exportedAt), { readOnly: true });
}

async function readMirror(
  app: AppContext,
  forUser: string | null,
  exportedAt: string,
): Promise<Rendered> {
  const db = app.db;
  const userId = forUser ?? ''; // no user id is empty: nothing matches
  const sole = ((await db.row(db.select({ n: count() }).from(users)))?.n ?? 0) === 1;
  const user = (await db.row(db.select().from(users).where(eq(users.id, userId)))) ?? null;
  const settingsRow = await db.row(db.select().from(settings).where(eq(settings.user_id, userId)));
  const docs = await entityDocs(app, userId, true);
  const paths = entityPaths(docs.map((d) => d.row));
  const journal = await renderJournal(app, userId, paths);
  const files = journal.files;
  const copies = journal.copies;
  for (const a of journal.looseAttachments) copyAttachment(app, copies, a);
  for (const d of docs)
    files.set(
      `${paths.get(d.row.id)}.md`,
      renderEntityFile(entityFront(d.row, d.parts), d.parts, paths),
    );
  for (const [path, text] of await renderCaseFiles(app, userId, paths)) files.set(path, text); // MRE cases (ADR-0104)

  const stubs = new Map<string, string>();
  const packRows = app.packs.all();
  const packList = packRows.map((r) => {
    const prefix = `packs/${r.kind}/`;
    if (!r.dir.startsWith(prefix)) throw new MirrorError(`Pack ${r.pack_id} has an unexpected dir`);
    const path = `packs/${PACK_FOLDERS[r.kind]}/${r.dir.slice(prefix.length)}`;
    const ref = `${r.pack_id}@${r.version}`;
    // A deck or diagram pack that is not shared is left out: a stub in its folder, `shared: false` in its entry (SPEC 14.3).
    const share = packIsShared(ref, r.loaded, { outlineMissing: diagramOutlineMissing() });
    if (share.shared) copies.set(path, join(app.paths.data, ...r.dir.split('/')));
    else stubs.set(`${path}/${NOT_SHARED_FILE}`, toYaml(share.stub));
    return {
      ref,
      kind: r.kind,
      source: r.source,
      enabled: r.enabled,
      installed_at: r.installed_at,
      checksum: r.checksum,
      path,
      ...(share.shared ? {} : { shared: false }),
    };
  });
  const tombstoneRows = (
    await db.rows(
      db
        .select()
        .from(tombstones)
        .where(
          sole
            ? or(eq(tombstones.user_id, userId), isNull(tombstones.user_id))
            : eq(tombstones.user_id, userId),
        )
        .orderBy(asc(tombstones.purged_at), asc(tombstones.id)),
    )
  ).map(({ user_id: _owner, ...t }) => t);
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
  const personalPrompts = await db.row(
    db
      .select({ updated_at: userPrompts.updated_at, doc: userPrompts.doc })
      .from(userPrompts)
      .where(eq(userPrompts.user_id, userId)),
  );
  // Own wording, notes and review flags (ADR-0043), deleted ones included so an undo survives a restore.
  const { user_id: _owner, ...annotationColumns } = getTableColumns(userAnnotations);
  const personalAnnotations = await db.rows(
    db
      .select(annotationColumns)
      .from(userAnnotations)
      .where(eq(userAnnotations.user_id, userId))
      .orderBy(
        asc(userAnnotations.pack_id),
        asc(userAnnotations.kind),
        asc(userAnnotations.ref),
        asc(userAnnotations.locale),
      ),
  );
  const consentTextRows = await db.rows(
    db
      .select({
        id: consentTexts.id,
        version: consentTexts.version,
        title: consentTexts.title,
        body: consentTexts.body,
        text_hash: consentTexts.text_hash,
        created_at: consentTexts.created_at,
      })
      .from(consentTexts)
      .where(eq(consentTexts.user_id, userId))
      .orderBy(asc(consentTexts.version)),
  );
  // (a variable, not `files.set(...)`: the user-scope guard reads a `.set(` call as a drizzle update)
  const settingsFile = toYaml({
    user: user ? { id: user.id, created_at: user.created_at, updated_at: user.updated_at } : null,
    // Never the ICS feed id (a feed credential) nor the passphrase hash (ADR-0007).
    // `backup_*` are the instance's since MU.1; the file keeps carrying them (the stored copy may be stale).
    settings: settingsRow
      ? {
          updated_at: settingsRow.updated_at,
          data: { ...settingsRow.data, ...backupFieldsOf(await instanceDoc(app)) },
        }
      : null,
    tags: await db.rows(
      db
        .select({ name: tags.name, color: tags.color, description: tags.description })
        .from(tags)
        .where(eq(tags.user_id, userId))
        .orderBy(asc(tags.name)),
    ),
    personal_overlays: await db.rows(
      db
        .select({
          deck_id: packOverlays.deck_id,
          updated_at: packOverlays.updated_at,
          doc: packOverlays.doc,
        })
        .from(packOverlays)
        .where(eq(packOverlays.user_id, userId))
        .orderBy(asc(packOverlays.deck_id)),
    ),
    // The personal prompt pack (ADR-0041); absent until the person saves a block or a template.
    ...(personalPrompts ? { personal_prompts: personalPrompts } : {}),
    ...(personalAnnotations.length ? { personal_annotations: personalAnnotations } : {}),
    // M9: the library of consent texts the consent records cite (policy, not personal data: D5). Absent until one exists.
    ...(consentTextRows.length ? { consent_texts: consentTextRows } : {}),
    // A rebuilt journal must not hand a purged entity's pseudonym to someone new.
    pseudonym_counters: await db.rows(
      db
        .select({ type: pseudonymCounters.type, next: pseudonymCounters.next })
        .from(pseudonymCounters)
        .where(eq(pseudonymCounters.user_id, userId))
        .orderBy(asc(pseudonymCounters.type)),
    ),
  });
  files.set('settings.yaml', settingsFile);
  const recordsFile = toYaml({
    export_records: journal.looseExports,
    attachments: journal.looseAttachments,
    audit_events: await db.rows(
      db
        .select()
        .from(auditEvents)
        .where(
          sole
            ? or(eq(auditEvents.user_id, userId), isNull(auditEvents.user_id))
            : eq(auditEvents.user_id, userId),
        )
        .orderBy(asc(auditEvents.created_at), asc(auditEvents.id)),
    ),
  });
  files.set('records.yaml', recordsFile);
  return { files, copies, stubs, counts, userId: user?.id ?? null };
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

export async function writeTree(
  root: string,
  r: Pick<Rendered, 'files' | 'copies'> & Partial<Pick<Rendered, 'stubs'>>,
): Promise<void> {
  await mkdir(root, { mode: 0o700 });
  for (const [path, text] of [...r.files, ...(r.stubs ?? [])]) {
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

/** One export or layout change at a time per process: they swap directories. Exported for the purge of an account, which must not interleave with a swap. */
export function inQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => undefined);
  return run;
}

export interface MirrorRunOptions {
  /** Who started it (the audit log says so); the nightly job is `system`. */
  actor?: 'user' | 'system';
  trigger?: 'schedule' | 'manual';
  /** The scheduled slot (epoch ms) a nightly run answers, so a restart does not repeat it. */
  slot?: number;
  /** Whose mirror this is: the one account of the instance when it has only one, else required. */
  userId?: string;
}

/**
 * Writes one account's mirror to `dir` (replacing a previous mirror there) and records `mirror.export` for it. The layout
 * under the instance's `mirror/` is `mirrorTargets`' business; this writes the one directory it is given.
 */
export function exportMirror(
  app: AppContext,
  dir: string,
  opts: MirrorRunOptions = {},
): Promise<MirrorExportResult> {
  return inQueue(() => exportNow(app, resolve(dir), opts));
}

// ---- the layout under the instance's mirror directory ----

/** The folder of a person in the per-person layout: the username as a file name (a leading dot would hide it), else the id. */
export function mirrorFolderOf(a: { id: string; username: string | null }): string {
  const name = (a.username ?? '').replace(/[^a-z0-9._-]/g, '_').replace(/^\./, '%2E');
  return name || a.id;
}

export interface MirrorTarget {
  userId: string;
  dir: string;
}

const mirrorSchemaOf = async (dir: string): Promise<unknown> => {
  const index = await readFile(join(dir, 'index.yaml'), 'utf8').catch(() => null);
  return index === null
    ? undefined
    : (fromYaml(index, 'index.yaml') as { schema?: unknown })?.schema;
};

/** True when `root` holds person folders (and no mirror of its own at the top): the layout of an instance with several accounts. */
async function holdsPersonFolders(root: string): Promise<boolean> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return false; // missing, or not a directory: the plain export reports it
  }
  if (entries.some((e) => e.name === 'index.yaml')) return false;
  for (const e of entries)
    if (
      e.isDirectory() &&
      (await mirrorSchemaOf(join(root, e.name)).catch(() => null)) === MIRROR_SCHEMA
    )
      return true;
  return false;
}

/**
 * Where each active account's mirror goes. With exactly one account the layout is the old one: the mirror is `root`
 * itself. From the second account on every person has `root/<username>/` (once the folders exist the layout stays, so
 * an account that is deleted later does not turn it back and strand the others). The first time the second account
 * is seen, the one-account mirror at the top of `root` is moved whole into its owner's folder in one rename (the owner
 * is the user id in its `settings.yaml`; a mirror of nobody who exists any more is removed), so no file is left at the
 * top. The owner's folder is then replaced by its own export like every other.
 */
export function mirrorTargets(app: AppContext, root: string): Promise<MirrorTarget[]> {
  return inQueue(async () => {
    const accounts = await app.db.rows(
      app.db
        .select({ id: users.id, username: users.username, status: users.status })
        .from(users)
        .orderBy(asc(users.created_at), asc(users.id)),
    );
    const active = accounts.filter((a) => a.status === 'active');
    const flat = (await mirrorSchemaOf(root).catch(() => null)) === MIRROR_SCHEMA;
    if (accounts.length <= 1 && !(await holdsPersonFolders(root)))
      return active.map((a) => ({ userId: a.id, dir: root }));
    if (flat) {
      const settingsText = await readFile(join(root, 'settings.yaml'), 'utf8').catch(() => null);
      let ownerId: unknown;
      try {
        ownerId = (
          fromYaml(settingsText ?? '', 'settings.yaml') as { user?: { id?: unknown } } | null
        )?.user?.id;
      } catch {
        // an unreadable file has no owner we can name: the flat mirror is replaced, never allowed to stop everybody's
      }
      const owner = accounts.find((a) => a.id === ownerId);
      const old = join(dirname(root), `.${basename(root)}.old-${newId()}`);
      await rename(root, old);
      await mkdir(root, { mode: 0o700 });
      if (owner) await rename(old, join(root, mirrorFolderOf(owner)));
      else await rm(old, { recursive: true, force: true });
    }
    return active.map((a) => ({ userId: a.id, dir: join(root, mirrorFolderOf(a)) }));
  });
}

async function exportNow(
  app: AppContext,
  dir: string,
  opts: MirrorRunOptions,
): Promise<MirrorExportResult> {
  const accounts = await app.db.rows(app.db.select({ id: users.id }).from(users));
  if (opts.userId !== undefined && !accounts.some((a) => a.id === opts.userId))
    throw new MirrorError('No such account.');
  if (opts.userId === undefined && accounts.length > 1)
    throw new MirrorError('There is more than one account: say whose mirror to write.');
  const userId = opts.userId ?? accounts[0]?.id ?? null;
  const exists = await assertReplaceable(dir);
  const exportedAt = await userNow(app, userId ?? undefined);
  const rendered = await renderMirror(app, userId, exportedAt);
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
  await app.db.exec(
    app.db.insert(auditEvents).values({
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
    }),
  );
  // The path holds the username in the per-person layout; the log keeps the id.
  app.log.info({ userId: rendered.userId, counts: rendered.counts }, 'mirror exported');
  return { path, exported_at: exportedAt, counts: rendered.counts };
}

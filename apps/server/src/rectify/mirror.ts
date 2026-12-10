// MRE cases in the plain-file mirror (docs/handoffs/mre-contracts.md 4.8, ADR-0104, SPEC 14.3). One file per case under `cases/`: YAML
// front matter, the notes and the answers (history included) and every saved version as marker blocks. The answers are the only stored
// truth: the summary cache and candidate windows are NEVER written, so an imported case shows `no_summary` and is derived again.
// Rendering and parsing sit side by side so each field written is read back the same way.
import {
  AnswersMap,
  CasePacks,
  CaseRevisionSnapshot,
  CaseSelection,
  CaseSettings,
  CaseStatus,
  canonicalJson,
  epochMs,
  Id,
  RECTIFY_LIMITS,
  RevisionReason,
  Sha256Hex,
  shortId,
  Timestamp,
  wellFormedDeep,
} from '@seshatlas/core';
import { asc, eq, getTableColumns } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { rectificationCaseRevisions, rectificationCases } from '../db/schema.js';
import { wikilink } from '../mirror/entity-file.js';
import { slugOf } from '../mirror/export.js';
import {
  block,
  escapeText,
  fromYaml,
  MirrorError,
  parseBlocks,
  toYaml,
  unescapeText,
} from '../mirror/format.js';

export const CASE_SCHEMA = 'seshatlas/rectify-case/v1';

type VersionRow = typeof rectificationCaseRevisions.$inferSelect;

// ------------------------------------------------------------------------------------------------ render

/** A fenced YAML block. `escapeText` keeps `<!-` out of it (a note may hold anything); the text ends in a newline, so the region ends in "\n```". */
const yamlFence = (value: unknown) => `\`\`\`yaml\n${escapeText(toYaml(value))}\`\`\``;

function unfence(region: string, where: string): unknown {
  if (!region.startsWith('```yaml\n') || !region.endsWith('\n```'))
    throw new MirrorError(`${where}: expected a fenced yaml block`);
  return fromYaml(unescapeText(region.slice(8, -3)), where);
}

/**
 * `cases/<date>-<slug>-<shortid>.md` per case (trashed ones too, with `deleted_at`), keyed by mirror path. `entityPaths` is the map of
 * `entities/<slug>` the entity files were given, so the person link is an Obsidian wikilink as well as an id.
 */
export async function renderCaseFiles(
  app: AppContext,
  userId: string,
  entityPaths: ReadonlyMap<string, string>,
): Promise<Map<string, string>> {
  const db = app.db;
  const rows = await db.rows(
    db
      .select()
      .from(rectificationCases)
      .where(eq(rectificationCases.user_id, userId))
      .orderBy(asc(rectificationCases.created_at), asc(rectificationCases.id)),
  );
  const versions = new Map<string, VersionRow[]>();
  for (const v of await db.rows(
    db
      .select(getTableColumns(rectificationCaseRevisions))
      .from(rectificationCaseRevisions)
      .innerJoin(rectificationCases, eq(rectificationCases.id, rectificationCaseRevisions.case_id))
      .where(eq(rectificationCases.user_id, userId))
      .orderBy(asc(rectificationCaseRevisions.case_id), asc(rectificationCaseRevisions.revision)),
  ))
    versions.set(v.case_id, [...(versions.get(v.case_id) ?? []), v]);

  const files = new Map<string, string>();
  for (const row of rows) {
    const base = `cases/${row.created_at.slice(0, 10)}-${slugOf(null, row.title) || 'case'}`;
    const path = [`${base}-${shortId(row.id)}.md`, `${base}-${row.id}.md`].find(
      (p) => !files.has(p),
    );
    if (!path) throw new MirrorError(`No free file name for case ${row.id}`);
    // Summary and windows are derived and personal: not written. input_hash stays, so an import can be checked against a fresh derive.
    const front = {
      schema: CASE_SCHEMA,
      id: row.id,
      entity: (row.entity_id && wikilink(entityPaths.get(row.entity_id))) || null,
      entity_id: row.entity_id,
      title: row.title,
      status: row.status,
      settings: row.settings,
      engine_version: row.engine_version,
      packs: row.packs,
      selection: row.selection,
      input_hash: row.input_hash,
      revision: row.revision,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at,
    };
    const saved = (versions.get(row.id) ?? []).slice(-RECTIFY_LIMITS.max_revisions_per_case);
    const out = [
      `---\n${toYaml(front)}---\n\n# ${escapeText(row.title.replace(/\s+/g, ' '))}\n\n`,
      `## Notes\n\n${block('notes', {}, escapeText(row.notes))}\n\n`,
      `## Answers\n\n${block('answers', {}, yamlFence(row.answers))}\n\n`,
      saved.length
        ? `## Versions\n\n${saved
            .map((v) =>
              block(
                'version',
                { id: v.id, revision: v.revision, reason: v.reason, created: v.created_at },
                yamlFence(v.snapshot),
              ),
            )
            .join('\n\n')}\n\n`
        : '',
    ].join('');
    files.set(path, `${out.trimEnd()}\n`);
  }
  return files;
}

// ------------------------------------------------------------------------------------------------ parse

const CaseFront = z.strictObject({
  schema: z.literal(CASE_SCHEMA),
  id: Id,
  /** The wikilink is for readers; the id rules. */
  entity: z.string().nullable().optional(),
  entity_id: Id.nullable(),
  title: z.string().min(1).max(RECTIFY_LIMITS.max_title_chars),
  status: CaseStatus,
  settings: CaseSettings,
  engine_version: z.string().min(1).max(64),
  packs: CasePacks,
  selection: CaseSelection.nullable(),
  input_hash: Sha256Hex.nullable(),
  revision: z.int().min(0),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});

const VersionHead = z.strictObject({
  id: Id,
  revision: z.int().min(1),
  reason: RevisionReason.nullable(),
  created_at: Timestamp,
});

/**
 * Validates `raw`. Returns it as written when validation added nothing (so key order, and with it the next mirror, stays byte-identical),
 * else the parsed value (a hand-written file that leaves out a default still gets a whole object).
 */
function check<S extends z.ZodType>(schema: S, raw: unknown, where: string): z.output<S> {
  const clean = wellFormedDeep(raw); // the input rule (ADR-0156): an escape in the file spells a NUL or a lone surrogate once parsed
  const r = schema.safeParse(clean);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new MirrorError(`${where}: ${i?.path.join('/') || '(root)'}: ${i?.message ?? 'invalid'}`);
  }
  return canonicalJson(r.data) === canonicalJson(clean) ? (clean as z.output<S>) : r.data;
}

export interface ParsedCase {
  file: string;
  front: z.output<typeof CaseFront>;
  notes: string;
  answers: z.output<typeof AnswersMap>;
  versions: (z.output<typeof VersionHead> & { snapshot: z.output<typeof CaseRevisionSnapshot> })[];
}

/**
 * Reads the `cases/*.md` files (path and text, in path order). A file that fails validation is refused with `MirrorError` naming the file
 * (never its content); a tombstoned case is refused like a purged reading; a person missing from the mirror is dropped from the case with
 * a warning that names the case by short id only (a title is personal and ends up in logs).
 */
export function parseCases(
  files: readonly { file: string; text: string }[],
  ctx: { purged: ReadonlySet<string>; people: ReadonlySet<string> },
): { cases: ParsedCase[]; warnings: string[] } {
  const cases: ParsedCase[] = [];
  const warnings: string[] = [];
  const ids = new Set<string>();
  const versionIds = new Set<string>();
  for (const { file, text } of files) {
    if (!text.startsWith('---\n')) throw new MirrorError(`${file}: missing YAML front matter`);
    const end = text.indexOf('\n---\n', 3);
    if (end < 0) throw new MirrorError(`${file}: unterminated YAML front matter`);
    const front = check(CaseFront, fromYaml(text.slice(4, end + 1), file), `${file} front matter`);
    if (ids.has(front.id)) throw new MirrorError(`${file}: case ${front.id} appears twice`);
    if (ctx.purged.has(`rectification_case:${front.id}`))
      throw new MirrorError(`${file}: case ${front.id} was purged (index.yaml tombstones)`);
    ids.add(front.id);
    let entityId = front.entity_id;
    if (entityId && !ctx.people.has(entityId)) {
      warnings.push(
        `case ${shortId(front.id)}: its person is not in the mirror; imported without the link`,
      );
      entityId = null;
    }

    const lineOffset = text.slice(0, end + 5).split('\n').length - 1;
    let notes: string | null = null;
    let answers: ParsedCase['answers'] | null = null;
    const versions: ParsedCase['versions'] = [];
    for (const b of parseBlocks(text.slice(end + 5), file, lineOffset)) {
      const at = `${file}:${b.line}`;
      if (b.type === 'notes') {
        if (notes !== null) throw new MirrorError(`${at}: notes appear twice`);
        notes = unescapeText(b.region);
        if (notes.length > RECTIFY_LIMITS.max_notes_chars)
          throw new MirrorError(`${at}: notes are longer than ${RECTIFY_LIMITS.max_notes_chars}`);
      } else if (b.type === 'answers') {
        if (answers !== null) throw new MirrorError(`${at}: answers appear twice`);
        answers = check(AnswersMap, unfence(b.region, at), `${at} answers`);
      } else if (b.type === 'version') {
        const head = check(
          VersionHead,
          {
            id: b.attrs.id,
            revision: b.attrs.revision === undefined ? undefined : Number(b.attrs.revision),
            reason: b.attrs.reason ?? null,
            created_at: b.attrs.created,
          },
          `${at} version`,
        );
        if (versionIds.has(head.id))
          throw new MirrorError(`${at}: version ${head.id} appears twice`);
        versionIds.add(head.id);
        versions.push({
          ...head,
          snapshot: check(CaseRevisionSnapshot, unfence(b.region, at), `${at} version`),
        });
      } else throw new MirrorError(`${at}: unknown marker ${b.type}`);
    }
    if (notes === null) throw new MirrorError(`${file}: the notes block is missing`);
    if (answers === null) throw new MirrorError(`${file}: the answers block is missing`);
    if (versions.length > RECTIFY_LIMITS.max_revisions_per_case)
      throw new MirrorError(`${file}: more than ${RECTIFY_LIMITS.max_revisions_per_case} versions`);
    // Numbers are never reused, and the next one is `revision + 1`: a clash would break the next save.
    if (new Set(versions.map((v) => v.revision)).size !== versions.length)
      throw new MirrorError(`${file}: a version number appears twice`);
    if (versions.some((v) => v.revision > front.revision))
      throw new MirrorError(`${file}: a version is newer than the case's revision`);
    cases.push({ file, front: { ...front, entity_id: entityId }, notes, answers, versions });
  }
  return { cases, warnings };
}

// ------------------------------------------------------------------------------------------------ write

/** Inside the import transaction, after the entities (a case points at one). The cache is not carried: `summary` is null. */
export async function writeCases(
  tx: Exec,
  userId: string,
  cases: readonly ParsedCase[],
): Promise<void> {
  for (const c of cases) {
    const f = c.front;
    await tx.exec(
      tx.insert(rectificationCases).values({
        id: f.id,
        user_id: userId,
        entity_id: f.entity_id,
        title: f.title,
        answers: c.answers,
        settings: f.settings,
        engine_version: f.engine_version,
        packs: f.packs,
        selection: f.selection,
        notes: c.notes,
        status: f.status,
        summary: null,
        input_hash: f.input_hash,
        revision: f.revision,
        created_at: f.created_at,
        updated_at: f.updated_at,
        updated_ms: epochMs(f.updated_at),
        deleted_at: f.deleted_at,
      }),
    );
    for (const v of c.versions)
      await tx.exec(
        tx.insert(rectificationCaseRevisions).values({
          id: v.id,
          case_id: f.id,
          revision: v.revision,
          snapshot: v.snapshot,
          reason: v.reason,
          created_at: v.created_at,
        }),
      );
  }
}

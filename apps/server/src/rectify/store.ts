// The MRE case repository (docs/handoffs/mre-contracts.md sections 4 to 6, ADR-0103). Every case belongs to one user and every read goes through
// `ownCase`; a case of another user is a uniform NOT_FOUND. A write has a human origin (cookie session, P10). Titles, notes, answers, places
// and tz strings are personal data: they never go into a log line, an error message or an audit detail (only ids and counts do).
import {
  type AnswerEntry,
  type AnswerInput,
  type AnswerKey,
  type AnswerSnapshot,
  type AnswersMap,
  AppError,
  type CaseListQuery,
  type CasePacks,
  type CasePage,
  type CaseRevisionSnapshot,
  CaseSettings,
  type CaseSummary,
  type CaseView,
  type CreateCase,
  canonicalJson,
  newId,
  type PatchCase,
  PREDICATE_VALUE_KINDS,
  type ProblemDetail,
  type QuestionPack,
  RECTIFY_ENGINE_VERSION,
  RECTIFY_LIMITS,
  type RevisionReason,
} from '@seshatlas/core';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import type { z } from 'zod';
import { sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { entities, rectificationCaseRevisions, rectificationCases } from '../db/schema.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { userNow } from '../time.js';
import { currentPackHash, isRetiredRef, loadQuestionPack } from './pack.js';
import { activePackRef } from './pack-choice.js';

export type CaseRow = typeof rectificationCases.$inferSelect;
type ListQuery = z.output<typeof CaseListQuery>;
type Page = z.output<typeof CasePage>;
type Reason = z.output<typeof RevisionReason>;
type CreateBody = z.output<typeof CreateCase>;
type PatchBody = z.output<typeof PatchCase>;
type AnswersPatch = Readonly<Record<string, AnswerInput>>;

const cases = rectificationCases;
const revisions = rectificationCaseRevisions;

export async function caseRow(db: Exec, id: string): Promise<CaseRow | undefined> {
  // scope: by-id helper; every caller compares user_id (ownCase, undoAnswer, patchCase)
  return await db.row(db.select().from(cases).where(eq(cases.id, id)));
}

/**
 * The caller's case; NOT_FOUND for an unknown id and for another user's case alike. A trashed case is returned unless `live` (the trash
 * is for viewing, restoring and purging; every edit passes `live: true`).
 */
export async function ownCase(req: Req, id: string, o: { live?: boolean } = {}): Promise<CaseRow> {
  const row = await req.app.db.row(
    req.app.db
      .select()
      .from(cases)
      .where(and(eq(cases.id, id), eq(cases.user_id, uid(req)))),
  );
  if (!row || (o.live && row.deleted_at !== null)) throw notFound('Case');
  return row;
}

// ------------------------------------------------------------------------------------------------ views

/** Answers the person gave (state `answered`); a skipped, unknown, declined or cleared one is not counted. */
export const answerCount = (answers: AnswersMap): number =>
  Object.values(answers).filter((a) => a.state === 'answered').length;

/**
 * Why the cached summary no longer describes the case, computed on read and never trusted from the cache (contracts 4.3). The pack counts
 * only when it is installed and its hash differs from the recorded one, or when the recorded pack is a retired built-in (ADR-0114).
 */
export function staleOf(
  app: AppContext,
  row: Pick<CaseRow, 'engine_version' | 'packs' | 'summary'>,
): CaseSummary['stale'] {
  const out: CaseSummary['stale'] = [];
  if (row.engine_version !== RECTIFY_ENGINE_VERSION) out.push('engine');
  const rec = row.packs.rectification;
  const now = rec ? currentPackHash(app, rec.ref) : null;
  if (rec && ((now !== null && now !== rec.hash) || isRetiredRef(rec.ref))) out.push('pack');
  if (!row.summary) out.push('no_summary');
  return out;
}

export function caseSummary(app: AppContext, row: CaseRow): CaseSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    entity_id: row.entity_id,
    answer_count: answerCount(row.answers),
    summary: row.summary,
    stale: staleOf(app, row),
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

export function caseView(app: AppContext, row: CaseRow): CaseView {
  return {
    ...caseSummary(app, row),
    answers: row.answers,
    settings: row.settings,
    packs: row.packs,
    engine_version: row.engine_version,
    selection: row.selection,
    notes: row.notes,
    revision: row.revision,
    input_hash: row.input_hash,
  };
}

// ------------------------------------------------------------------------------------------------ validation

const refused = (code: 'VALIDATION_FAILED' | 'REFERENCE_INVALID', errors: ProblemDetail[]) => {
  if (errors.length) throw new AppError(code, { errors });
};

/**
 * Findings for answers the case's pack cannot take: a value kind the predicate does not accept (`PREDICATE_VALUE_KINDS`) and a
 * `choice` outside the question's `options`. An answer to a question the pack lacks is KEPT (the pack may change); a soft question's
 * kinds are SO1's, so only its `choice` is checked. No pack, no findings. Details never repeat the value.
 */
export function validateAnswers(patch: AnswersPatch, pack: QuestionPack | null): ProblemDetail[] {
  if (!pack) return [];
  const byId = new Map(pack.questions.map((q) => [q.id, q]));
  const out: ProblemDetail[] = [];
  for (const [key, a] of Object.entries(patch)) {
    const q = byId.get(key.split('#')[0] ?? key);
    if (!q || a.state !== 'answered' || !a.value) continue;
    const pointer = `/body/answers/${key}/value`;
    if (q.predicate.kind !== 'technique_rule') {
      const takes: readonly string[] = PREDICATE_VALUE_KINDS[q.predicate.kind];
      if (!takes.includes(a.value.kind))
        out.push({
          code: 'ANSWER_VALUE_KIND',
          detail: `This question does not take a value of kind ${a.value.kind}`,
          pointer,
        });
    }
    if (a.value.kind === 'choice' && q.options && !q.options.includes(a.value.option))
      out.push({
        code: 'ANSWER_OPTION_UNKNOWN',
        detail: 'The option is not one of the question’s options',
        pointer,
      });
  }
  return out;
}

/** A range outside the measured span is refused (contracts 6.1); ISO dates compare as text. */
function rangeProblems(settings: CaseSettings): ProblemDetail[] {
  const { from, to } = RECTIFY_LIMITS.span;
  const r = settings.range;
  return r && (r.from < from || r.to > to)
    ? [
        {
          code: 'RANGE_OUT_OF_SPAN',
          detail: `The range must lie within ${from} to ${to}`,
          pointer: '/body/settings/range',
        },
      ]
    : [];
}

/** `entity_id` must be a person (live or trashed) of this user. */
async function entityProblems(
  db: Exec,
  userId: string,
  id: string | null | undefined,
): Promise<ProblemDetail[]> {
  if (!id) return [];
  // scope: by id; the owner is compared on the next line
  const e = await db.row(
    db.select({ user_id: entities.user_id }).from(entities).where(eq(entities.id, id)),
  );
  return e?.user_id === userId
    ? []
    : [
        {
          code: 'ENTITY_UNKNOWN',
          detail: 'Not an entity of this account',
          pointer: '/body/entity_id',
        },
      ];
}

/** The whole case is bounded (`max_case_bytes` of JSON) and so is the number of answers. */
function checkSize(c: Pick<CaseRow, 'title' | 'notes' | 'answers' | 'settings' | 'selection'>) {
  refused(
    'VALIDATION_FAILED',
    Object.keys(c.answers).length > RECTIFY_LIMITS.max_answers
      ? [{ code: 'ANSWERS_TOO_MANY', detail: `At most ${RECTIFY_LIMITS.max_answers} answers` }]
      : [],
  );
  if (Buffer.byteLength(JSON.stringify(c)) > RECTIFY_LIMITS.max_case_bytes)
    throw new AppError('PAYLOAD_TOO_LARGE');
}

// ------------------------------------------------------------------------------------------------ answers

type Fields = Pick<AnswerInput, 'state' | 'value' | 'precision' | 'confidence'>;
const fieldsOf = (a: Fields): Fields => ({
  state: a.state,
  value: a.value,
  precision: a.precision,
  confidence: a.confidence,
});
const sameFields = (a: Fields, b: Fields) =>
  canonicalJson(fieldsOf(a)) === canonicalJson(fieldsOf(b));

/**
 * Merges a patch by key (contracts 4.1). A replaced answer moves into its five-deep history, newest first; an identical new state
 * changes nothing. Returns the new map (the input is not touched) and the keys that changed.
 */
function mergeAnswers(
  answers: AnswersMap,
  patch: AnswersPatch,
  now: string,
): { answers: AnswersMap; changed: AnswerKey[] } {
  const next: AnswersMap = { ...answers };
  const changed: AnswerKey[] = [];
  for (const [key, input] of Object.entries(patch)) {
    // Own keys only: `constructor` is a legal answer key, and on a plain object it is also a function every object inherits.
    const old = Object.hasOwn(answers, key) ? answers[key] : undefined;
    if (old && sameFields(old, input)) continue;
    const snap: AnswerSnapshot[] = old
      ? [{ ...fieldsOf(old), answered_at: old.answered_at }, ...old.history]
      : [];
    const entry: AnswerEntry = {
      ...fieldsOf(input),
      answered_at: now,
      history: snap.slice(0, RECTIFY_LIMITS.max_history),
    };
    next[key] = entry;
    changed.push(key);
  }
  return { answers: next, changed };
}

// ------------------------------------------------------------------------------------------------ revisions

/**
 * Writes the next revision of a case inside a transaction (`app.db.transaction`; the body must stay synchronous) and returns its number.
 * `row` is the state to keep. At `max_revisions_per_case` the oldest `leave` revision goes first, then the oldest of any kind (never the new one).
 * D2 (restore, save version), A2 (adopt, with `previous_birth`) and `ensureUpgradeRevision` all come through here.
 */
export async function writeRevision(
  app: AppContext,
  tx: Exec,
  row: CaseRow,
  reason: Reason,
  extra: Pick<CaseRevisionSnapshot, 'previous_birth'> = {},
): Promise<number> {
  // scope: by id of the case the caller owns (writeRevision)
  const newest = await tx.row(
    tx.select({ n: cases.revision }).from(cases).where(eq(cases.id, row.id)),
  );
  const n = (newest?.n ?? row.revision) + 1;
  const snapshot: CaseRevisionSnapshot = {
    answers: row.answers,
    settings: row.settings,
    packs: row.packs,
    engine_version: row.engine_version,
    selection: row.selection,
    ...extra,
  };
  await tx.exec(
    tx.insert(revisions).values({
      id: newId(),
      case_id: row.id,
      revision: n,
      snapshot,
      reason,
      created_at: await userNow(app, row.user_id),
    }),
  );
  // scope: by id of the case the caller owns (writeRevision)
  await tx.exec(tx.update(cases).set({ revision: n }).where(eq(cases.id, row.id)));
  const total = await tx.row(
    tx.select({ n: count() }).from(revisions).where(eq(revisions.case_id, row.id)),
  );
  const excess = (total?.n ?? 0) - RECTIFY_LIMITS.max_revisions_per_case;
  if (excess > 0) {
    const all = (
      await tx.rows(
        tx
          .select({ id: revisions.id, revision: revisions.revision, reason: revisions.reason })
          .from(revisions)
          .where(eq(revisions.case_id, row.id))
          .orderBy(asc(revisions.revision)),
      )
    ).filter((r) => r.revision !== n);
    const drop = [
      ...all.filter((r) => r.reason === 'leave'),
      ...all.filter((r) => r.reason !== 'leave'),
    ]
      .slice(0, excess)
      .map((r) => r.id);
    await tx.exec(tx.delete(revisions).where(inArray(revisions.id, drop)));
  }
  return n;
}

/**
 * The first write after the engine version or the recorded pack's hash changed keeps the old state as an `upgrade` revision, then the case
 * takes today's versions and loses its summary (it described the old ones). Persists those fields and returns the updated row; the caller
 * does the rest of its write. A GET never calls this (contracts 6.1). A pack that is no longer installed leaves the record as it was, except a
 * retired built-in, which moves to the active pack (ADR-0114).
 */
export async function ensureUpgradeRevision(
  app: AppContext,
  tx: Exec,
  row: CaseRow,
): Promise<CaseRow> {
  const rec = row.packs.rectification;
  const hash = rec ? currentPackHash(app, rec.ref) : null;
  // A retired built-in moves to the person's active pack (the answers keep their question ids); null while none is usable.
  const moved =
    rec && isRetiredRef(rec.ref)
      ? await activePackRef(app, row.user_id)
      : rec && hash && hash !== rec.hash
        ? { ref: rec.ref, hash }
        : null;
  if (row.engine_version === RECTIFY_ENGINE_VERSION && !moved) return row;
  const revision = await writeRevision(app, tx, row, 'upgrade');
  const packs: CasePacks = moved ? { rectification: moved } : row.packs;
  const next = {
    engine_version: RECTIFY_ENGINE_VERSION,
    packs,
    summary: null,
    input_hash: null,
  };
  // scope: by id of the case row that the owner-checked caller passed in
  await tx.exec(tx.update(cases).set(next).where(eq(cases.id, row.id)));
  return { ...row, ...next, revision };
}

// ------------------------------------------------------------------------------------------------ list

interface Cursor {
  f: string;
  k: [number, string];
}

function decodeCursor(raw: string, hash: string): Cursor {
  let c: Cursor | undefined;
  try {
    c = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Cursor;
  } catch {
    c = undefined;
  }
  if (
    !c ||
    c.f !== hash ||
    !Array.isArray(c.k) ||
    !Number.isSafeInteger(c.k[0]) ||
    typeof c.k[1] !== 'string' ||
    c.k[1].includes('\0') // a NUL means somebody edited the cursor: refused, never cleaned (ADR-0156)
  )
    throw new AppError('BAD_REQUEST', { detail: 'The cursor does not belong to this query' });
  return c;
}

/** Newest change first; the trash only with `deleted=only`. The cursor is bound to the filter it was made with. */
export async function listCases(app: AppContext, userId: string, q: ListQuery): Promise<Page> {
  const { cursor, limit, ...filter } = q;
  const hash = sha256Hex(JSON.stringify(Object.entries(filter).sort())).slice(0, 16);
  const where = [
    eq(cases.user_id, userId),
    filter.deleted === 'only' ? isNotNull(cases.deleted_at) : isNull(cases.deleted_at),
    ...(filter.status ? [eq(cases.status, filter.status)] : []),
    ...(filter.entity_id ? [eq(cases.entity_id, filter.entity_id)] : []),
  ];
  if (cursor) {
    const [ms, id] = decodeCursor(cursor, hash).k;
    const older = or(lt(cases.updated_ms, ms), and(eq(cases.updated_ms, ms), lt(cases.id, id)));
    if (older) where.push(older);
  }
  // scope: where[] starts with eq(cases.user_id, userId) (built above)
  const rows = await app.db.rows(
    app.db
      .select()
      .from(cases)
      .where(and(...where))
      .orderBy(desc(cases.updated_ms), desc(cases.id))
      .limit(limit + 1),
  );
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const next = rows.length > limit && last ? { f: hash, k: [last.updated_ms, last.id] } : null;
  return {
    items: items.map((r) => caseSummary(app, r)),
    next_cursor: next ? Buffer.from(JSON.stringify(next)).toString('base64url') : null,
  };
}

// ------------------------------------------------------------------------------------------------ create, patch, undo

export async function createCase(
  app: AppContext,
  userId: string,
  body: CreateBody,
): Promise<CaseView> {
  const settings = body.settings ?? CaseSettings.parse({});
  refused('REFERENCE_INVALID', await entityProblems(app.db, userId, body.entity_id));
  refused('VALIDATION_FAILED', rangeProblems(settings));
  const packs: CasePacks = { rectification: await activePackRef(app, userId) };
  const pack = packs.rectification ? loadQuestionPack(app, packs.rectification.ref) : null;
  const patch = body.answers ?? {};
  refused('VALIDATION_FAILED', validateAnswers(patch, pack));
  const now = await userNow(app, userId);
  const row: CaseRow = {
    id: newId(),
    user_id: userId,
    entity_id: body.entity_id ?? null,
    title: body.title,
    answers: mergeAnswers({}, patch, now).answers,
    settings,
    engine_version: RECTIFY_ENGINE_VERSION,
    packs,
    selection: null,
    notes: '',
    status: 'open',
    summary: null,
    input_hash: null,
    revision: 0,
    created_at: now,
    updated_at: now,
    updated_ms: app.clock(),
    deleted_at: null,
  };
  checkSize(row);
  await app.db.tx(async (tx) => {
    // The person was checked above, but a purge may have committed since: check again where the row is written (a foreign key error is a 500).
    refused('REFERENCE_INVALID', await entityProblems(tx, userId, body.entity_id));
    // scope: row is built above with user_id: userId
    await tx.exec(tx.insert(cases).values(row));
    await audit(app, {
      userId,
      actor: 'user',
      action: 'rectify.case.create',
      target_type: 'rectification_case',
      target_id: row.id,
      details: {},
    });
  });
  return caseView(app, row);
}

/** What makes a stored summary stale: the settings that enter `input_hash` (the runner order and the tz source do not). */
const hashSettings = (s: CaseSettings) =>
  canonicalJson([
    s.range,
    s.places,
    s.gender,
    s.civil,
    s.schools,
    s.ignored_answers,
    s.soft,
    s.max_charts,
  ]);

/**
 * Autosave (contracts 6.1), in one transaction that re-reads the case so that two tabs never overwrite each other's keys: last write wins
 * per answer. A patch that changes nothing writes nothing. Anything that changes what a derive would answer clears `summary` and `input_hash`.
 */
export async function patchCase(
  app: AppContext,
  userId: string,
  id: string,
  body: PatchBody,
): Promise<CaseView> {
  refused('REFERENCE_INVALID', await entityProblems(app.db, userId, body.entity_id));
  if (body.settings) refused('VALIDATION_FAILED', rangeProblems(body.settings));
  const out = await app.db.tx(async (tx) => {
    // The person was checked above, but a purge may have committed since: check again where the row is written (a foreign key error is a 500).
    refused('REFERENCE_INVALID', await entityProblems(tx, userId, body.entity_id));
    const cur = await caseRow(tx, id);
    if (!cur || cur.user_id !== userId || cur.deleted_at !== null) throw notFound('Case');
    const row = await ensureUpgradeRevision(app, tx, cur);
    const rec = row.packs.rectification;
    const pack = rec ? loadQuestionPack(app, rec.ref) : null;
    const patch = body.answers ?? {};
    refused('VALIDATION_FAILED', validateAnswers(patch, pack));
    const now = await userNow(app, userId);
    const merged = mergeAnswers(row.answers, patch, now);
    const next: CaseRow = {
      ...row,
      title: body.title ?? row.title,
      notes: body.notes ?? row.notes,
      entity_id: body.entity_id === undefined ? row.entity_id : body.entity_id,
      settings: body.settings ?? row.settings,
      answers: merged.answers,
      selection: body.selection === undefined ? row.selection : body.selection,
      status: body.status ?? row.status,
    };
    const dirty =
      next.title !== row.title ||
      next.notes !== row.notes ||
      next.entity_id !== row.entity_id ||
      next.status !== row.status ||
      canonicalJson(next.settings) !== canonicalJson(row.settings) ||
      canonicalJson(next.selection) !== canonicalJson(row.selection) ||
      merged.changed.length > 0;
    if (!dirty) return row;
    checkSize(next);
    if (merged.changed.length > 0 || hashSettings(next.settings) !== hashSettings(row.settings)) {
      next.summary = null;
      next.input_hash = null;
    }
    next.updated_at = now;
    next.updated_ms = app.clock();
    // scope: by id of the case read in this transaction and compared with userId
    await tx.exec(
      tx
        .update(cases)
        .set({
          title: next.title,
          notes: next.notes,
          entity_id: next.entity_id,
          settings: next.settings,
          answers: next.answers,
          selection: next.selection,
          status: next.status,
          summary: next.summary,
          input_hash: next.input_hash,
          updated_at: next.updated_at,
          updated_ms: next.updated_ms,
        })
        .where(eq(cases.id, id)),
    );
    return next;
  });
  return caseView(app, out);
}

/**
 * Makes the newest history entry of an answer current and drops it; the displaced current is NOT pushed, so a second undo goes further
 * back. No history (or no such answer) is a no-op that returns the case unchanged. Only PATCH writes an `upgrade` revision.
 */
export async function undoAnswer(
  app: AppContext,
  userId: string,
  id: string,
  key: AnswerKey,
): Promise<CaseView> {
  const out = await app.db.tx(async (tx) => {
    const cur = await caseRow(tx, id);
    if (!cur || cur.user_id !== userId || cur.deleted_at !== null) throw notFound('Case');
    const [prev, ...rest] = cur.answers[key]?.history ?? [];
    if (!prev) return cur;
    const next: CaseRow = {
      ...cur,
      answers: { ...cur.answers, [key]: { ...prev, history: rest } },
      summary: null,
      input_hash: null,
      updated_at: await userNow(app, userId),
      updated_ms: app.clock(),
    };
    // scope: by id of the case read in this transaction and compared with userId
    await tx.exec(
      tx
        .update(cases)
        .set({
          answers: next.answers,
          summary: null,
          input_hash: null,
          updated_at: next.updated_at,
          updated_ms: next.updated_ms,
        })
        .where(eq(cases.id, id)),
    );
    return next;
  });
  return caseView(app, out);
}

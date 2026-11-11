// MRE HTTP views (contracts section 6): request and response shapes of `/api/rectify/*`. The route table itself is
// `api/routes-rectify.ts` (brief S1), which imports these. A response never carries a name, a place or an answer into a log.
import { z } from 'zod';
import { page, pageQueryShape, SoftDeleteState } from '../api/views/readings.js';
import { PackRef, Timestamp } from '../domain/common.js';
import { EntityBirth } from '../domain/entity.js';
import { Id } from '../ids.js';
import {
  AnswerInput,
  AnswerKey,
  AnswersMap,
  Capability,
  CasePacks,
  CaseRevisionSnapshot,
  CaseSelection,
  CaseSettings,
  CaseStatus,
  CaseSummaryCache,
  ComputeCapabilities,
  DeriveResult,
  DeriveStage,
  Estimate,
  JobState,
  Progress,
  QuestionPack,
  RECTIFY_LIMITS,
  RevisionReason,
  RunnerErrorCode,
  RunnerKind,
  TechniqueId,
  TimeWindow,
  TzSegment,
  TzSet,
} from './types.js';

export { SoftDeleteState };

const title = z.string().trim().min(1).max(RECTIFY_LIMITS.max_title_chars);
const notes = z.string().max(RECTIFY_LIMITS.max_notes_chars);
const answersPatch = z.record(AnswerKey, AnswerInput).refine((m) => Object.keys(m).length <= 50, {
  message: 'At most 50 answers in one request',
  params: { code: 'ANSWERS_TOO_MANY' },
});

// ---- capabilities

export const RectifyCapabilities = z.strictObject({
  engine_version: z.string(),
  compute: ComputeCapabilities,
  /** What each runner provides here (the server runner only when `compute.server.available`). */
  runners: z.partialRecord(RunnerKind, z.array(Capability)),
  /** The rectification pack new cases use, or null. */
  active_pack: PackRef.nullable(),
});
export type RectifyCapabilities = z.infer<typeof RectifyCapabilities>;

// ---- cases

export const StaleReason = z.enum(['engine', 'pack', 'no_summary']);
export const CaseSummary = z.strictObject({
  id: Id,
  title: z.string(),
  status: CaseStatus,
  entity_id: Id.nullable(),
  answer_count: z.int().min(0),
  summary: CaseSummaryCache.nullable(),
  /** Computed on read from the engine version and the pack hash; never trusted from the cache. */
  stale: z.array(StaleReason),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type CaseSummary = z.infer<typeof CaseSummary>;
export const CasePage = page(CaseSummary);

export const CaseListQuery = z.strictObject({
  status: CaseStatus.optional(),
  entity_id: Id.optional(),
  /** `only` lists the trash. */
  deleted: z.enum(['exclude', 'only']).default('exclude'),
  ...pageQueryShape,
});

export const CaseView = CaseSummary.extend({
  answers: AnswersMap,
  settings: CaseSettings,
  packs: CasePacks,
  engine_version: z.string(),
  selection: CaseSelection.nullable(),
  notes: z.string(),
  /** The number of the newest revision written (0 = none yet). */
  revision: z.int().min(0),
  input_hash: z.string().nullable(),
});
export type CaseView = z.infer<typeof CaseView>;

export const CreateCase = z.strictObject({
  title,
  entity_id: Id.optional(),
  settings: CaseSettings.optional(),
  answers: answersPatch.optional(),
});
export type CreateCase = z.input<typeof CreateCase>;

/** Autosave. `answers` merges by key (the server shifts each replaced answer into its five-deep history); `settings` replaces the whole group. */
export const PatchCase = z
  .strictObject({
    title: title.optional(),
    notes: notes.optional(),
    entity_id: Id.nullable().optional(),
    settings: CaseSettings.optional(),
    answers: answersPatch.optional(),
    selection: CaseSelection.nullable().optional(),
    status: z.enum(['open', 'archived']).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchCase = z.input<typeof PatchCase>;

export const CaseParams = z.strictObject({ id: Id });
export const AnswerParams = z.strictObject({ id: Id, key: AnswerKey });
export const CasePurgeBody = z.strictObject({ confirm: z.string().max(100) });
export const CasePurgeResult = z.object({
  id: Id,
  purged: z.object({ revisions: z.int().min(0) }),
});
export type CasePurgeResult = z.infer<typeof CasePurgeResult>;

// ---- revisions

export const CaseRevisionSummary = z.strictObject({
  revision: z.int().min(1),
  reason: RevisionReason.nullable(),
  engine_version: z.string(),
  answer_count: z.int().min(0),
  created_at: Timestamp,
});
export const CaseRevisionList = z.strictObject({ items: z.array(CaseRevisionSummary) });
export const CaseRevisionParams = z.strictObject({
  id: Id,
  revision: z.coerce.number().int().min(1),
});
export const CaseRevisionView = CaseRevisionSummary.extend({ snapshot: CaseRevisionSnapshot });
export const SaveVersionBody = z.strictObject({
  reason: z.enum(['leave', 'manual']).default('manual'),
});

// ---- summary cache written back by the browser

export const PutSummaryBody = CaseSummaryCache;
export const PutSummaryResult = z.strictObject({ updated_at: Timestamp });

// ---- time-zone segments (the explicit civil-time input)

export const TzSegmentsQuery = z.strictObject({
  tz: z.string().min(1).max(64),
  from: z.iso.date(),
  to: z.iso.date(),
});
export const TzSegmentsView = z.strictObject({
  tz: z.string(),
  segments: z.array(TzSegment).max(2000),
  /** The server's tz data version, if known. */
  data_version: z.string().max(40).nullable(),
});
export type TzSegmentsView = z.infer<typeof TzSegmentsView>;

// ---- derive on the server

export const DeriveRequest = z.strictObject({
  stage: DeriveStage.default('hard'),
  /** Soft stage: the survivors to score (from a browser hard stage); the server runs its own hard stage when absent. */
  windows: z.array(TimeWindow).max(RECTIFY_LIMITS.max_listed_windows).optional(),
  technique_ids: z.array(TechniqueId).max(20).optional(),
  /** Offset segments resolved by the caller; the server resolves its own (`source: server`) when absent. */
  tz: TzSet.optional(),
});
export type DeriveRequest = z.input<typeof DeriveRequest>;
export const JobView = z.strictObject({
  id: Id,
  case_id: Id,
  state: JobState,
  progress: Progress.nullable(),
  estimate: Estimate,
  started_at: Timestamp.nullable(),
  finished_at: Timestamp.nullable(),
  result: DeriveResult.nullable(),
  error: z.strictObject({ code: RunnerErrorCode }).nullable(),
});
export type JobView = z.infer<typeof JobView>;
/** `inline`: answered now (estimate under `server_inline_ms`). `job`: poll `GET .../derive/:job`. */
export const DeriveResponse = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('inline'), result: DeriveResult }),
  z.strictObject({ mode: z.literal('job'), job: JobView }),
]);
export type DeriveResponse = z.infer<typeof DeriveResponse>;
export const JobParams = z.strictObject({ id: Id, job: Id });
/**
 * The server's own estimate (the browser estimates on its device with its own benchmark, so there is no runner parameter).
 * `windows` is the number of survivors a soft stage would score (0 for the hard stage).
 */
export const EstimateQuery = z.strictObject({
  stage: DeriveStage.default('hard'),
  windows: z.coerce.number().int().min(0).max(RECTIFY_LIMITS.max_listed_windows).default(0),
});
export type EstimateQuery = z.input<typeof EstimateQuery>;

// ---- the pack

export const PackQuery = z.strictObject({ ref: PackRef.optional() });
export const RectifyPackView = z.strictObject({
  /** null when no rectification pack is installed. */
  pack: QuestionPack.nullable(),
  installed: z.array(z.strictObject({ ref: PackRef, active: z.boolean() })),
});
export type RectifyPackView = z.infer<typeof RectifyPackView>;

// ---- adopt

/**
 * `birth_time` must lie inside the window. `confirm_replace` is `shortId(entity.id)` and is needed only when the person's current
 * birth is `exact` or has a documented source. The server sets `time_known: approximate` and `reliability: C` itself; the body cannot.
 */
export const AdoptBody = z.strictObject({
  window: z.strictObject({ start: z.int(), end: z.int() }),
  birth_time: Timestamp,
  write_tz: z.boolean(),
  write_location: z.boolean(),
  place_id: z
    .string()
    .regex(/^p[1-5]$/)
    .nullable(),
  confirm_replace: z.string().max(100).optional(),
});
export type AdoptBody = z.infer<typeof AdoptBody>;
export const AdoptResult = z.strictObject({
  case: CaseView,
  entity_id: Id,
  birth: EntityBirth,
  /** The case revision that holds the previous birth (Restore reads it). */
  restore_revision: z.int().min(1),
});
export type AdoptResult = z.infer<typeof AdoptResult>;
export const AdoptUndoResult = z.strictObject({
  case: CaseView,
  entity_id: Id,
  birth: EntityBirth.nullable(),
});
export type AdoptUndoResult = z.infer<typeof AdoptUndoResult>;

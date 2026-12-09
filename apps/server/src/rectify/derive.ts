// MRE R2b: the HTTP side of a server search (docs/handoffs/mre-contracts.md 6, 6.1, 7.5, 8; ADR-0107). The order of every derive is fixed: own the
// case, ask `computeAvailable`, check the body, check the quotas, check the estimate gate, then start the job R2a built. Compute is enforced
// here, server-side; the web hiding the runner is a courtesy. Logs and audit hold ids, counts, durations and codes only: never a title, answer,
// place, tz string or window (6.2).
import {
  AppError,
  buildTzSegments,
  CaseSummaryCache,
  ESTIMATE_THRESHOLDS,
  type JobView,
  type ProblemDetail,
  type QuestionPack,
  RECTIFY_LIMITS,
  RectifyRangeError,
  type TimeWindow,
  TZ_PAD_DAYS,
  toOffsetTimestamp,
} from '@seshatlas/core';
import { and, count, eq, gte, isNull, lt } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { auditEvents, rectificationCases } from '../db/schema.js';
import { rateLimited } from '../http/dispatch.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { userNow, userTz } from '../time.js';
import { computeAvailable } from './capabilities.js';
import { serverEstimate } from './estimate.js';
import { type JobRecord, jobsOf, type RectifyJobs } from './jobs.js';
import { isRetiredRef, loadQuestionPack } from './pack.js';
import { activePackRef } from './pack-choice.js';
import { type CaseRow, caseRow, ownCase } from './store.js';
import { serverDeriveInput, tzDataVersion } from './tz.js';

const DAY = 86_400_000;
/**
 * The zone data may reach this far past the measured span, on both sides: the browser asks for the search range +- `TZ_PAD_DAYS`, and the
 * search range itself reaches up to 14 h before and 12 h after the span (`effectiveRange`), into the next civil day: one more day. So the
 * whole-span search (1900-01-01 to 2030-12-31) asks for 1898-11-26 to 2032-02-05 and is served; one day further is `RANGE_OUT_OF_SPAN`.
 */
const TZ_PAD = (TZ_PAD_DAYS + 1) * DAY;
/** First date served, and the end (exclusive) of the last date served: the instants the zone data may cover. */
const SPAN_LO = Date.parse(RECTIFY_LIMITS.span.from) - TZ_PAD;
const SPAN_HI = Date.parse(RECTIFY_LIMITS.span.to) + TZ_PAD + DAY;
const MAX_TZ_SEGMENTS = 2000;
/**
 * What a day of zone data costs the session's compute allowance (`learnLimit`, ADR-0094), in milliseconds: the route holds the event loop for
 * about 0.9 ms a year of range, so the padded span is about 120 ms and charged 150. Stated from the request alone, like the learners' routes.
 */
const TZ_MS_PER_DAY = 0.003;
/** What `Retry-After` says for the concurrency limits (a search is seconds long). */
const RETRY_S = 5;
const ACTION = 'rectify.derive';

const finding = (code: string, detail: string, pointer?: string): ProblemDetail => ({
  code,
  detail,
  ...(pointer ? { pointer } : {}),
});
const invalid = (...errors: ProblemDetail[]) => new AppError('VALIDATION_FAILED', { errors });

/** Range and zone trouble found while preparing a search is the caller's input, not a server fault. The messages hold no case data. */
async function prepared<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RectifyRangeError) throw invalid(finding(e.code, e.message));
    if (e instanceof RangeError)
      throw invalid(finding('TZ_UNKNOWN', 'A place has a time zone this server does not know'));
    throw e;
  }
}

/** The one gate (section 8): operator AND person. The finding code tells the web who switched it off. */
async function gate(app: AppContext, userId: string): Promise<void> {
  const c = await computeAvailable(app, userId);
  if (c.available) return;
  throw new AppError('COMPUTE_DISABLED', {
    errors: [
      c.reason === 'operator'
        ? finding(
            'OPERATOR_DISABLED',
            'The operator of this server switched server-side compute off',
          )
        : finding('PERSON_DISABLED', 'Server-side compute is switched off in the settings'),
    ],
  });
}

/**
 * The pack the case was made with (a case keeps it); a case with none, or one that recorded a retired built-in (ADR-0114: the question ids
 * are the same in the active pack), uses the active one. Never a silent swap for another pack otherwise.
 */
async function packOf(app: AppContext, userId: string, row: CaseRow): Promise<QuestionPack> {
  const recorded = row.packs.rectification;
  const ref =
    recorded && !isRetiredRef(recorded.ref)
      ? recorded.ref
      : (await activePackRef(app, userId))?.ref;
  const pack = ref ? loadQuestionPack(app, ref) : null;
  if (!pack)
    throw invalid(finding('PACK_UNAVAILABLE', 'The question pack of this case is not installed'));
  return pack;
}

const busy = (code: string, detail: string, retryAfterS: number): AppError => {
  const e = new AppError('COMPUTE_BUSY', { errors: [finding(code, detail)] }) as AppError & {
    retryAfterS?: number;
  };
  e.retryAfterS = retryAfterS;
  return e;
};

/**
 * Per-person quotas (the process-wide cap is `jobs.start`'s). The day is the owner's local date: `created_at` of an audit row starts with
 * the wall date, so a range on that text counts the day exactly while the zone is constant.
 * shortcut: a scan on `audit_events` by user and action (the table has no index for them); add one by the schema lock only if it grows.
 */
async function usedToday(app: AppContext, userId: string): Promise<{ now: string; used: number }> {
  const now = await userNow(app, userId);
  const today = now.slice(0, 10);
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
  const used =
    (
      await app.db.row(
        app.db
          .select({ n: count() })
          .from(auditEvents)
          .where(
            and(
              eq(auditEvents.user_id, userId),
              eq(auditEvents.action, ACTION),
              gte(auditEvents.created_at, today),
              lt(auditEvents.created_at, tomorrow),
            ),
          ),
      )
    )?.n ?? 0;
  return { now, used };
}

/** Synchronous, so a caller that calls `jobs.start` right after it lets no other request in between (M11: no await here). */
function checkQuotas(
  app: AppContext,
  userId: string,
  jobs: RectifyJobs,
  { now, used }: { now: string; used: number },
): void {
  const { per_user: q } = app.config.compute;
  const running = jobs.running(userId);
  if (running >= q.concurrent)
    throw busy('PER_USER_CONCURRENT', 'You already have a search running', RETRY_S);
  if (used + running >= q.jobs_per_day) {
    const [h = 0, m = 0, s = 0] = now.slice(11, 19).split(':').map(Number);
    throw busy(
      'JOBS_PER_DAY',
      'The daily limit of server searches is used up',
      Math.max(1, DAY / 1000 - (h * 3600 + m * 60 + s)),
    );
  }
}

type DeriveBody = Parameters<Handlers['POST /api/rectify/cases/:id/derive']>[0]['body'];

/**
 * The soft stage carries only the survivors to score and the techniques to run, both bounded. A soft rule scores and never prunes, so the
 * server need not recompute the survivors; the browser (or a hard job) always has them, so a missing list is refused, not guessed.
 */
function softPart(
  pack: QuestionPack,
  row: CaseRow,
  body: DeriveBody,
): { windows?: TimeWindow[]; technique_ids?: string[] } {
  if (body.stage === 'hard') {
    if (body.windows || body.technique_ids)
      throw invalid(
        finding('HARD_STAGE_TAKES_NO_WINDOWS', 'Only the soft stage takes windows or techniques'),
      );
    return {};
  }
  if (!body.windows)
    throw invalid(
      finding('WINDOWS_REQUIRED', 'The soft stage needs the windows to score', '/body/windows'),
    );
  body.windows.forEach((w, i) => {
    if (!(w.start < w.end && w.start >= SPAN_LO && w.end <= SPAN_HI))
      throw invalid(
        finding(
          'WINDOW_OUT_OF_RANGE',
          'A window lies outside the measured span',
          `/body/windows/${i}`,
        ),
      );
  });
  const ids = body.technique_ids ?? (row.settings.soft.enabled ? row.settings.soft.techniques : []);
  const known = new Set(pack.techniques.map((t) => t.id));
  const bad = ids.findIndex((id) => !known.has(id));
  if (bad >= 0)
    throw invalid(
      finding('TECHNIQUE_UNKNOWN', 'The pack has no such technique', `/body/technique_ids/${bad}`),
    );
  return { windows: body.windows, technique_ids: ids };
}

/** The settings the estimate counts with: the techniques that will run, not the ones the case happens to have ticked. */
const countedSettings = (row: CaseRow, ids: readonly string[] | undefined): CaseRow['settings'] =>
  ids ? { ...row.settings, soft: { enabled: ids.length > 0, techniques: [...ids] } } : row.settings;

async function view(app: AppContext, rec: JobRecord): Promise<JobView> {
  const tz = await userTz(app, rec.userId);
  return {
    id: rec.id,
    case_id: rec.caseId,
    state: rec.state,
    progress: rec.progress,
    estimate: rec.estimate,
    started_at: toOffsetTimestamp(rec.startedMs, tz),
    finished_at: rec.finishedMs === null ? null : toOffsetTimestamp(rec.finishedMs, tz),
    result: rec.result,
    error: rec.error ? { code: rec.error } : null,
  };
}

/**
 * When a job is over, whatever way: one audit row and one log line (counts and codes), and, for a hard search that finished and whose
 * case has not changed since it started, the small summary cache. The cache is the person's recomputable convenience; an edit that
 * happened meanwhile leaves it unwritten (the case is read, compared and written in one transaction), so it never describes answers
 * the case no longer holds. Never throws.
 */
async function settle(
  app: AppContext,
  started: CaseRow,
  stage: 'hard' | 'soft',
  rec: JobRecord,
): Promise<void> {
  try {
    const ms = Math.max(0, (rec.finishedMs ?? rec.startedMs) - rec.startedMs);
    await audit(app, {
      userId: rec.userId,
      actor: 'user',
      action: ACTION,
      target_type: 'rectification_case',
      target_id: rec.caseId,
      details: {
        runner: 'server',
        stage,
        ms,
        windows: rec.result?.windows_total ?? 0,
        code: rec.error,
      },
    });
    app.log.info(
      {
        route: 'rectify.derive',
        job: rec.id,
        runner: 'server',
        stage,
        ms,
        units: rec.estimate.units,
        code: rec.error,
      },
      'rectify derive finished',
    );
    const r = rec.result;
    if (stage !== 'hard' || !r) return;
    // Read before the transaction: the case is read, compared and written in one `db.tx`, so no edit can land between the comparison and the write.
    const computed_at = await userNow(app, rec.userId);
    await app.db.tx(async (tx) => {
      const now = await caseRow(tx, rec.caseId);
      if (!now || now.deleted_at !== null) return;
      if (
        JSON.stringify([now.answers, now.settings, now.packs]) !==
        JSON.stringify([started.answers, started.settings, started.packs])
      )
        return;
      const best = [...r.windows]
        .sort((a, b) => a.end - a.start - (b.end - b.start) || a.start - b.start)
        .slice(0, 3)
        .map((w) => ({ start: w.start, end: w.end }));
      const summary = CaseSummaryCache.safeParse({
        input_hash: r.input_hash,
        engine_version: r.engine_version,
        stage: 'hard',
        runner: 'server',
        capabilities: r.capabilities_used,
        computed_at,
        measure: r.measure_after,
        best,
        conflicts: Math.min(r.conflicts.length, 20),
      });
      if (!summary.success) return;
      // `updated_at` stays as it is: a cache write is not an edit (as `PUT summary`).
      // scope: by the case id of a job started through ownCase
      await tx.exec(
        tx
          .update(rectificationCases)
          .set({ summary: summary.data, input_hash: summary.data.input_hash })
          .where(and(eq(rectificationCases.id, rec.caseId), isNull(rectificationCases.deleted_at))),
      );
    });
  } catch {
    app.log.error(
      { route: 'rectify.derive', job: rec.id, code: 'SETTLE_FAILED' },
      'rectify derive',
    );
  }
}

export const deriveHandlers = {
  // The server's own ICU, for both runners (one data set = parity). Cheap, so it works while compute is switched off.
  'GET /api/rectify/tz-segments': ({ query }, req) => {
    const from = Date.parse(query.from);
    const to = Date.parse(query.to) + DAY; // `to` is a date, included
    if (!(from < to))
      throw invalid(finding('RANGE_INVALID', 'The end date is before the start date', '/query/to'));
    if (from < SPAN_LO || to > SPAN_HI)
      throw invalid(
        finding(
          'RANGE_OUT_OF_SPAN',
          `The range must lie within ${RECTIFY_LIMITS.span.from} to ${RECTIFY_LIMITS.span.to}, give or take ${TZ_PAD_DAYS} days`,
          '/query/from',
        ),
      );
    const wait = req.app.learnLimit.take(
      req.session?.tokenHash ?? '',
      Math.max(2, Math.ceil(((to - from) / DAY) * TZ_MS_PER_DAY)),
      req.app.clock(),
    );
    if (wait > 0) throw rateLimited(wait);
    let segments: ReturnType<typeof buildTzSegments>;
    try {
      segments = buildTzSegments(query.tz, from, to);
    } catch {
      throw invalid(finding('TZ_UNKNOWN', 'This server does not know that time zone', '/query/tz'));
    }
    if (segments.length > MAX_TZ_SEGMENTS)
      throw invalid(finding('TOO_MANY_SEGMENTS', 'That range has too many offset changes'));
    return { tz: query.tz, segments, data_version: tzDataVersion() };
  },

  'GET /api/rectify/cases/:id/estimate': async ({ params, query }, req) => {
    const userId = uid(req);
    const row = await ownCase(req, params.id, { live: true });
    await gate(req.app, userId);
    const pack = await packOf(req.app, userId, row);
    return prepared(() =>
      serverEstimate({
        settings: row.settings,
        answers: row.answers,
        pack,
        stage: query.stage,
        ...(query.stage === 'soft' ? { listed_windows: query.windows } : {}),
      }),
    );
  },

  'POST /api/rectify/cases/:id/derive': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const row = await ownCase(req, params.id, { live: true });
    await gate(app, userId);
    const pack = await packOf(app, userId, row);
    const soft = softPart(pack, row, body);
    const jobs = jobsOf(app);
    checkQuotas(app, userId, jobs, await usedToday(app, userId));
    const estimate = await prepared(() =>
      serverEstimate({
        settings: countedSettings(row, soft.technique_ids),
        answers: row.answers,
        pack,
        stage: body.stage,
        ...(soft.windows ? { listed_windows: soft.windows.length } : {}),
      }),
    );
    const { max_job_seconds } = app.config.compute;
    if (estimate.point_ms > max_job_seconds * 1000)
      throw new AppError('COMPUTE_TOO_LARGE', {
        errors: [
          finding('ESTIMATE_OVER_BUDGET', 'The estimate is over the time budget of this server'),
        ],
      });
    const input = await prepared(() =>
      serverDeriveInput({
        stage: body.stage,
        settings: row.settings,
        answers: row.answers,
        pack,
        ...(body.tz ? { tz: body.tz } : {}),
        ...soft,
      }),
    );
    // The awaits above let a second request of this person past the first check: take the count again, with no await before `start`.
    checkQuotas(app, userId, jobs, await usedToday(app, userId));
    const { rec, finished } = jobs.start({ userId, caseId: row.id, input, estimate });
    const settled = finished.then(async (r) => await settle(app, row, body.stage, r));
    if (estimate.point_ms < ESTIMATE_THRESHOLDS.server_inline_ms) {
      // Small: answer now. A search that outruns its estimate is handed back as a job instead of holding the request.
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        settled,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, ESTIMATE_THRESHOLDS.server_inline_ms);
        }),
      ]);
      clearTimeout(timer);
      if (rec.state === 'done' && rec.result) return { mode: 'inline', result: rec.result };
    }
    // A search that failed inside the worker is also a job view: `state: failed` with its code, one error path for the web.
    return { mode: 'job', job: await view(app, rec) };
  },

  // A job of another person or case is NOT_FOUND. Reading and cancelling work whatever the compute switches say, and on a trashed case.
  'GET /api/rectify/cases/:id/derive/:job': async ({ params }, req) => {
    const row = await ownCase(req, params.id);
    return await view(req.app, jobsOf(req.app).get(uid(req), row.id, params.job));
  },

  'DELETE /api/rectify/cases/:id/derive/:job': async ({ params }, req) => {
    const row = await ownCase(req, params.id);
    return await view(req.app, await jobsOf(req.app).cancel(uid(req), row.id, params.job));
  },
} satisfies Partial<Handlers>;

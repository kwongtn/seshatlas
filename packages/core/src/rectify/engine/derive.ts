// MRE engine/ (E2b): `derive`, the whole hard-fact engine as one pure function of a `DeriveInput` (contracts 3, 4.9, 7.1; plan 6.2).
// Per variant (civil rule x school x gender x place) the feasible time starts as the search range and each hard answer cuts it, in
// phase order (civil-clock kinds, pillars, the Sun, the angles) and key order within a phase. What is left is clustered into windows.
// Nothing reads a clock, a file or the environment; pacing is by estimated cost (pace.ts), so the same input gives the same bytes.
import { variantSegments } from '../civil/index.js';
import { findConflicts } from '../conflicts/index.js';
import { normalize } from '../interval/index.js';
import {
  acceptsValue,
  evaluateHard,
  inertReason,
  KernelCache,
  resolveMargin,
} from '../predicates/index.js';
import { planQuestions } from '../questions/index.js';
import { measureOf, offsetAtFn } from '../questions/measure.js';
import {
  type AnswerKey,
  type AnswersMap,
  type AnswerValue,
  type AuditRole,
  type AuditRow,
  type Capability,
  type Conflict,
  DeriveInput,
  type DeriveResult,
  type Interval,
  type IntervalSet,
  type IntervalSetByVariant,
  type Measure,
  RECTIFY_ENGINE_VERSION,
  type RunHooks,
  type TimeWindow,
  type Unavailable,
} from '../types.js';
import { affordablePack } from './budget.js';
import { effectiveCapabilities } from './capabilities.js';
import { DeriveError } from './error.js';
import { evaluateOver, plannedChunks } from './evaluate.js';
import { Feasibility } from './feasible.js';
import { deriveInputHash } from './hash.js';
import { RectifyRangeError } from './limits.js';
import { lowInput } from './low-input.js';
import { Pacer } from './pace.js';
import { type Combo, combosOf, ctxOf, type Item, PHASES, planItems } from './plan.js';
import { effectiveRange } from './range.js';
import { runSoftStage } from './soft-stage.js';
import { variantKey } from './variants.js';
import { segmentsReader, sweepWindows, toWindow } from './windows.js';

const NO_HOOKS: RunHooks = { progress: () => {}, checkpoint: () => Promise.resolve() };
const ZERO: Measure = { total_ms: 0, windows: 0, days: 0, hours_per_day: 0 };
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const sameSet = (a: IntervalSet, b: IntervalSet): boolean =>
  a === b ||
  (a.length === b.length && a.every((x, i) => x.start === b[i]?.start && x.end === b[i]?.end));

/**
 * The date values that bound the search range, as `effectiveRange` reads them: the case range, then every answered, not ignored
 * answer of confidence `certain` (or none) whose value is a date range, a year range or an age.
 */
function* boundingDays(
  settings: DeriveInput['settings'],
  answers: AnswersMap,
): Generator<AnswerValue> {
  if (settings.range)
    yield { kind: 'date_range', from: settings.range.from, to: settings.range.to };
  const ignored = new Set(settings.ignored_answers);
  for (const key of Object.keys(answers).sort()) {
    const e = answers[key];
    if (!e || ignored.has(key) || e.state !== 'answered' || !e.value) continue;
    if (e.confidence === 'think_so' || e.confidence === 'guess') continue;
    if (['date_range', 'year_range', 'age_now'].includes(e.value.kind)) yield e.value;
  }
}

/** The union of the variants' sets; sets that are the same array (twin variants) count once. */
const unionAll = (sets: readonly IntervalSet[]): IntervalSet => {
  const distinct = [...new Set(sets)];
  return distinct.length === 1 ? (distinct[0] as IntervalSet) : normalize(distinct.flat());
};

/** A range, a variant count or a zone the helpers refuse is the input's fault. */
function guarded<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RectifyRangeError)
      throw new DeriveError(
        'INPUT_INVALID',
        e.code === 'RANGE_OUT_OF_SPAN' ? 'range_out_of_span' : 'variants_too_many',
      );
    if (e instanceof RangeError) throw new DeriveError('INPUT_INVALID', 'range');
    throw e;
  }
}

/** The zone data of every place read by a zone rule must cover the search range: a kernel cannot guess an offset it was not given. */
function checkZones(combos: readonly Combo[], cover: Interval): void {
  if (cover.end <= cover.start) return;
  for (const c of combos) {
    if (c.civil.kind !== 'tz_rule' || !c.place) continue;
    const first = c.segments[0];
    const last = c.segments[c.segments.length - 1];
    if (!first || !last || first.from > cover.start || last.to < cover.end)
      throw new DeriveError('INPUT_INVALID', 'tz_coverage');
  }
}

/** The clock whose civil days a `Measure` counts: the first variant (by key) that has time left, else the first that had some. */
function offsetAtOf(
  combos: readonly Combo[],
  sets: readonly IntervalSet[],
  fallback: readonly IntervalSet[],
): (ms: number) => number {
  const live = sets.some((s) => s.length > 0) ? sets : fallback;
  const all = unionAll(live);
  const first = all[0];
  const last = all[all.length - 1];
  const c = combos[live.findIndex((s) => s.length > 0)];
  if (!first || !last || !c) return offsetAtFn([]);
  return offsetAtFn(
    guarded(() =>
      variantSegments(c.civil, c.place, c.segments, { start: first.start, end: last.end }),
    ),
  );
}

interface Row {
  answer: AnswerKey;
  role: AuditRole;
  reason?: string;
  requires?: Capability;
  before: number;
  after: number;
}
type Skip = { role: AuditRole; reason?: string; requires?: Capability };

const sortUnavailable = (xs: Unavailable[]): Unavailable[] =>
  xs.sort((a, b) => byCode(a.what, b.what) || byCode(a.id, b.id));

const unavailableQuestions = (items: readonly Item[]): Unavailable[] => {
  const seen = new Map<string, Unavailable>();
  for (const it of items)
    if (it.missing && !it.ignored && !seen.has(it.question.id))
      seen.set(it.question.id, {
        what: 'question',
        id: it.question.id,
        requires: it.missing,
        reason: 'no_runner_provides',
      });
  return sortUnavailable([...seen.values()]);
};

/** Soft stage: which chosen techniques this runner can run (their `requires`, or an `accepts` alternative for the ephemeris) and which not. */
function techniquesOf(input: DeriveInput): { runnable: string[]; unavailable: Unavailable[] } {
  const provided = new Set(input.capabilities);
  const runnable: string[] = [];
  const unavailable: Unavailable[] = [];
  for (const id of [...new Set(input.technique_ids ?? [])].sort()) {
    const t = input.pack.techniques.find((x) => x.id === id);
    if (!t) throw new DeriveError('INPUT_INVALID', 'technique');
    const missing = t.requires.filter((c) => !provided.has(c));
    const alt = t.accepts?.some((x) => provided.has(x.capability));
    const first = missing[0];
    if (!first || (alt && missing.every((c) => c.startsWith('ephemeris.')))) runnable.push(id);
    else unavailable.push({ what: 'technique', id, requires: first, reason: 'no_runner_provides' });
  }
  return { runnable, unavailable };
}

/** Why an answer is not evaluated at all (the audit says it in a stable word), or null when it is. */
function skipOf(it: Item): Skip | null {
  if (it.ignored) return { role: 'ignored' };
  if (it.missing) return { role: 'unavailable', reason: 'needs_capability', requires: it.missing };
  if (it.entry.confidence === 'guess') return { role: 'inert', reason: 'guess' };
  if (!acceptsValue(it.spec, it.value)) return { role: 'inert', reason: 'value_refused' };
  return null;
}

/**
 * Tests only. `uncached` runs every kernel call alone (no `KernelCache`) and scores every question (no bound): the slow way, which
 * must give the same bytes as the default. No runner passes it.
 */
export interface DeriveOptions {
  uncached?: boolean;
}

/**
 * The derive. Throws `DeriveError` (`INPUT_INVALID` for an input that fails the schema, a range outside the span, too many variants
 * or zone data that does not cover the range); anything `hooks.checkpoint()` throws, such as `CANCELLED`, passes through unchanged.
 * `hooks.checkpoint()` is awaited at the start, at every phase boundary and at least every `CHECKPOINT_COST_MS` of estimated work.
 */
export async function derive(
  input: DeriveInput,
  hooks: RunHooks = NO_HOOKS,
  options: DeriveOptions = {},
): Promise<DeriveResult> {
  const parsed = DeriveInput.safeParse(input);
  if (!parsed.success) throw new DeriveError('INPUT_INVALID', 'schema');
  const inp = parsed.data;
  const pace = new Pacer(hooks);
  await pace.begin('prepare', 1);

  const caps = new Set(inp.capabilities);
  // One cache for this derive and no other: the pillar walks and sun thresholds that several calls share (E7). It dies with the call.
  const cache = options.uncached ? undefined : new KernelCache();
  const shared = cache ? { cache } : { exhaustive: true };
  const combos = guarded(() => combosOf(inp.settings, inp.tz));
  // Only a mean-time rule and no place: there is no variant to search.
  if (combos.length === 0) throw new DeriveError('INPUT_INVALID', 'no_variants');
  const items = planItems(inp);
  const common = {
    engine_version: RECTIFY_ENGINE_VERSION,
    input_hash: deriveInputHash(input),
    capabilities_used: effectiveCapabilities(inp),
  };

  // ---- soft stage: the survivors are given; a soft rule scores them and never moves an edge
  if (inp.stage === 'soft') {
    const { runnable, unavailable } = techniquesOf(inp);
    const given = [...(inp.windows ?? [])].sort((a, b) => a.start - b.start || a.end - b.end);
    await pace.end();
    const out = await runSoftStage({ ...inp, technique_ids: runnable }, given, hooks);
    const windows = [...out.windows].sort((a, b) => a.start - b.start || a.end - b.end);
    const set = normalize(windows.map((w) => ({ start: w.start, end: w.end })));
    const lead = combos.find((c) => c.key === variantKey(windows[0]?.variants[0] ?? c.v));
    const m = measureOf(set, lead ? offsetAtOf([lead], [set], [set]) : offsetAtFn([]));
    return {
      stage: 'soft',
      ...common,
      measure_before: m,
      measure_after: m,
      windows: windows.slice(0, inp.limits.max_listed_windows),
      windows_total: windows.length,
      audit: out.audit,
      conflicts: [],
      next_questions: [],
      settle: [],
      unavailable: sortUnavailable(unavailable),
      low_input: {
        state: 'ok',
        missing: [],
        bounding_questions: [],
        axes: { date_days: m.days, time_of_day_minutes: 1440 },
        offer_whole_span: false,
      },
      charts: out.charts,
      ...(out.rules ? { rules: out.rules } : {}),
    };
  }

  const cover = guarded(() => effectiveRange(inp.settings, inp.answers));
  if (cover) checkZones(combos, cover);
  await pace.end();
  const unavailable = unavailableQuestions(items);

  // ---- no search range: nothing to prune and nothing to list; say what would unlock it
  if (!cover) {
    const audit = items.flatMap((it): AuditRow[] => {
      const why = skipOf(it);
      return why && (why.role === 'ignored' || why.role === 'unavailable')
        ? [{ answer: it.key, ...why, before: ZERO, after: ZERO }]
        : [];
    });
    await pace.begin('questions', 1);
    const planned = await planQuestions({ input: inp, feasible: new Map(), ...shared }, hooks);
    await pace.end();
    return {
      stage: 'hard',
      ...common,
      measure_before: ZERO,
      measure_after: ZERO,
      windows: [],
      windows_total: 0,
      audit,
      conflicts: [],
      next_questions: planned.next,
      settle: planned.settle,
      unavailable,
      low_input: lowInput({ input: inp, items, cover: null, rangeDays: null }),
      charts: { made: 0, skipped: 0 },
    };
  }

  // ---- the start space of each variant: the search range cut to the exact civil days of the case range and of every certain date
  // answer that bounded it (`effectiveRange` pads the cover by a day so that no zone is cut; this removes the pad)
  const startSpace = (c: Combo, range: Interval, answers: AnswersMap): IntervalSet =>
    guarded(() => {
      let space = normalize([range]);
      const days = [...boundingDays(inp.settings, answers)];
      for (const value of days) {
        if (space.length === 0) break;
        space = evaluateHard(
          value,
          { kind: 'date_between' },
          ctxOf(c, space, caps, 0, undefined),
        ).intervals;
      }
      return space;
    });
  const initial = combos.map((c) => startSpace(c, cover, inp.answers));
  const spaces = [...initial];
  const unions: IntervalSet[] = [unionAll(spaces)];
  const evaluated = combos.map(() => new Set<AnswerKey>());
  const rows: Row[] = [];
  const marginOf = (it: Item, c: Combo): number =>
    resolveMargin(it.spec.kind, it.entry.confidence, inp.pack, c.school) ?? 0;

  for (const phase of PHASES) {
    const group = items.filter((i) => i.phase === phase);
    // The progress total of the phase: the chunks each evaluation will take over the hulls as they stand now.
    const planned = new Map<AnswerKey, number>();
    for (const it of group)
      if (!skipOf(it))
        planned.set(
          it.key,
          combos.reduce(
            (n, c, ci) =>
              inertReason(it.spec, { place: c.place, school: c.school })
                ? n
                : n + plannedChunks(spaces[ci] ?? [], it.spec, c.school),
            0,
          ),
        );
    const total = [...planned.values()].reduce((a, b) => a + b, 0);
    if (total > 0) await pace.begin(phase, total);

    for (const it of group) {
      const at = unions.length - 1;
      const why = skipOf(it);
      if (why) {
        rows.push({ answer: it.key, ...why, before: at, after: at });
        continue;
      }
      const started = pace.done;
      let ran = false;
      let firstInert: string | null = null;
      // Variants that differ in gender alone share one evaluation (gender only matters to 起运).
      const twins = new Map<string, { input: IntervalSet; out: IntervalSet }>();
      for (const [ci, c] of combos.entries()) {
        const reason = inertReason(it.spec, { place: c.place, school: c.school });
        if (reason) {
          firstInert ??= reason;
          continue;
        }
        ran = true;
        evaluated[ci]?.add(it.key);
        const space = spaces[ci] as IntervalSet;
        if (space.length === 0) continue;
        const twinKey = `${c.v.civil}|${c.v.school}|${c.v.place ?? '-'}`;
        const twin = it.spec.kind === 'yun_age' ? undefined : twins.get(twinKey);
        if (twin && sameSet(twin.input, space)) {
          spaces[ci] = twin.out;
          continue;
        }
        const out = await evaluateOver({
          value: it.value,
          spec: it.spec,
          ctx: ctxOf(c, space, caps, marginOf(it, c), it.entry.precision),
          pace,
          ...(cache ? { cache } : {}),
        });
        spaces[ci] = out;
        twins.set(twinKey, { input: space, out });
      }
      if (total > 0) pace.advance((planned.get(it.key) ?? 0) - (pace.done - started));
      if (ran) unions.push(unionAll(spaces));
      rows.push({
        answer: it.key,
        role: ran ? 'pruned' : 'inert',
        ...(ran || !firstInert ? {} : { reason: firstInert }),
        before: at,
        after: unions.length - 1,
      });
    }
    if (total > 0) await pace.end();
  }

  // ---- windows, the meter, contradictions
  await pace.begin('intersect', 1);
  const offsetAt = offsetAtOf(combos, spaces, initial);
  const memo = new Map<number, Measure>();
  const meter = (i: number): Measure => {
    let m = memo.get(i);
    if (!m) {
      m = measureOf(unions[i] as IntervalSet, offsetAt);
      memo.set(i, m);
    }
    return m;
  };
  const raw = sweepWindows(spaces);
  const segsOf = segmentsReader(cover);
  const windows: TimeWindow[] = guarded(() =>
    raw.slice(0, inp.limits.max_listed_windows).map((w) => toWindow(w, combos, evaluated, segsOf)),
  );

  let conflicts: Conflict[] = [];
  const pruning = items.filter((it) =>
    rows.some((r) => r.answer === it.key && r.role === 'pruned'),
  );
  if (raw.length === 0 && pruning.length > 0) {
    const feas = new Feasibility(inp, pruning, combos, startSpace, marginOf, pace, cache);
    conflicts = await findConflicts(
      { answers: pruning.map((p) => p.key), feasible: (keys, widen) => feas.feasible(keys, widen) },
      hooks,
    );
  }
  await pace.end();

  // ---- what to ask next
  await pace.begin('questions', 1);
  const feasible: IntervalSetByVariant = new Map(
    combos.map((c, i) => [c.key, spaces[i] as IntervalSet]),
  );
  const everything = unions[unions.length - 1] as IntervalSet;
  const asked = affordablePack(
    inp,
    (everything[everything.length - 1]?.end ?? 0) - (everything[0]?.start ?? 0),
    new Set(combos.map((c) => `${c.v.civil}|${c.v.school}|${c.v.place ?? '-'}`)).size,
  );
  const next = await planQuestions(
    { input: asked === inp.pack ? inp : { ...inp, pack: asked }, feasible, ...shared },
    hooks,
  );
  await pace.end();

  return {
    stage: 'hard',
    ...common,
    measure_before: meter(0),
    measure_after: meter(unions.length - 1),
    windows,
    windows_total: raw.length,
    audit: rows.map((r) => ({
      answer: r.answer,
      role: r.role,
      before: meter(r.before),
      after: meter(r.after),
      ...(r.reason ? { reason: r.reason } : {}),
      ...(r.requires ? { requires: r.requires } : {}),
    })),
    conflicts,
    next_questions: next.next,
    settle: next.settle,
    // The budget (budget.ts) left questions out: say so, so the screen can tell the person more come back with a smaller range.
    ...(asked === inp.pack ? {} : { questions_trimmed: true }),
    unavailable,
    low_input: lowInput({ input: inp, items, cover, rangeDays: meter(0).days }),
    charts: { made: 0, skipped: 0 },
  };
}

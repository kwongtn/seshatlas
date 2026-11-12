// MRE engine/ (brief SO5, replaces E2b's stub whole, contracts 11.17): the soft stage. `derive` calls it with the survivors of the hard
// stage in `windows` and an `input` whose `technique_ids` are the techniques this runner can run (the others are already listed as
// unavailable). It returns the SAME windows, their `start`, `end`, `id`, `variants`, `local` and `supported_by` untouched, with
// `support` filled: the count of rules held and tried, the same count for copies shifted every 20 minutes either side (the control),
// and whether the front of the ranking survived dropping any two events (the hold-out). Counts only: a soft rule never changes an
// edge and never reaches the prune path (a `SoftEvaluation` is not a `HardEvaluation`; types.ts, tested).
// A window that fits several variants (gender unknown, two civil rules) is scored under all of them and the counts add; the control
// copies keep the window's variants. Windows are scored in the order given (derive sorts them), so the output is a function of the input.
import { variantSegments } from '../civil/index.js';
import { normalize } from '../interval/index.js';
import { measureOf, offsetAtFn } from '../questions/measure.js';
import {
  CONTROL_SHIFTS_MIN,
  foldOutcomes,
  holdoutStable,
  type RuleOutcome,
  type ScoredEvent,
  type ScoreEnv,
  scoreWindow,
  shiftedWindow,
  softPredicates,
} from '../soft/support/index.js';
import { chosenTechniques, softEvents, sumSoftScores } from '../soft/techniques/index.js';
import {
  prepareZiweiCharts,
  type ZiweiDigest,
  ziweiChartId,
  ziweiChartKeys,
} from '../soft/ziwei/index.js';
import type {
  AnswerKey,
  AuditRole,
  AuditRow,
  DeriveInput,
  Interval,
  RuleRef,
  RunHooks,
  SoftScore,
  TimeWindow,
} from '../types.js';
import { DeriveError } from './error.js';
import { Pacer } from './pace.js';
import { type Combo, combosOf } from './plan.js';
import { variantKey } from './variants.js';

export interface SoftStageResult {
  windows: TimeWindow[];
  audit: AuditRow[];
  charts: { made: number; skipped: number };
  /** The rules tried in some window (`TimeWindow.support.held_rules` indexes it); absent when nothing was scored. */
  rules?: RuleRef[];
}

type Support = NonNullable<TimeWindow['support']>;

/** Estimated laptop milliseconds of one rule evaluation, for the pacing of checkpoints (pace.ts); an upper estimate, never measured. */
const RULE_COST_MS = 0.3;

/** Zone data covers a window when every zone-rule variant of it has segments from before its start to after its end. */
function covered(w: Interval, combos: readonly Combo[]): boolean {
  return combos.every((c) => {
    if (c.civil.kind !== 'tz_rule' || !c.place) return true;
    const first = c.segments[0];
    const last = c.segments[c.segments.length - 1];
    return !!first && !!last && first.from <= w.start && last.to >= w.end;
  });
}

/** The soft answers of the case: every answered event to a soft question of the pack, scored or not, in key order. */
function softAnswers(input: DeriveInput): AnswerKey[] {
  const soft = new Set(
    input.pack.questions.filter((q) => q.predicate.kind === 'technique_rule').map((q) => q.id),
  );
  return Object.entries(input.answers)
    .filter(
      ([key, e]) =>
        e.state === 'answered' && e.value?.kind === 'event' && soft.has(key.split('#')[0] ?? key),
    )
    .map(([key]) => key)
    .sort();
}

export async function runSoftStage(
  input: DeriveInput,
  windows: readonly TimeWindow[],
  hooks: RunHooks,
): Promise<SoftStageResult> {
  const techniques = chosenTechniques(input.pack, input.technique_ids);
  if (windows.length === 0 || techniques.length === 0)
    return { windows: [...windows], audit: [], charts: { made: 0, skipped: 0 } };

  const combos = combosOf(input.settings, input.tz);
  const byKey = new Map(combos.map((c) => [c.key, c]));
  const combosOfWindow = (w: TimeWindow): Combo[] =>
    w.variants.flatMap((v) => byKey.get(variantKey(v)) ?? []);
  const own = windows.map(combosOfWindow);
  if (windows.some((w, i) => !covered(w, own[i] ?? [])))
    throw new DeriveError('INPUT_INVALID', 'tz_coverage');

  const events: ScoredEvent[] = softEvents(input).flatMap((ev) => {
    const entry = input.answers[ev.key];
    return entry?.value?.kind === 'event'
      ? [{ key: ev.key, category: ev.category, value: entry.value, precision: entry.precision }]
      : [];
  });

  let result: Pick<SoftStageResult, 'windows' | 'charts' | 'rules'> = {
    windows: [...windows],
    charts: { made: 0, skipped: 0 },
  };
  const cells: SoftScore[][] = [];
  const inert = events.map(() => new Set<string>());

  if (events.length > 0) {
    // The control copies: a shift whose zone data is missing is left out (its entry is absent, not zero).
    const shifts = windows.map((w, i) =>
      CONTROL_SHIFTS_MIN.filter((m) => covered(shiftedWindow(w, m), own[i] ?? [])),
    );
    const copies = windows.flatMap((w, i) =>
      (shifts[i] ?? []).map((m): TimeWindow => {
        const s = shiftedWindow(w, m);
        return { ...w, ...s, id: `${s.start}-${s.end}` };
      }),
    );

    // 紫微 charts: the windows first, the copies with what is left of the cap, so a copy never takes a chart from a window.
    const cache = new Map<string, ZiweiDigest>();
    const base = await prepareZiweiCharts({ ...input, windows: [...windows] }, hooks, cache);
    await prepareZiweiCharts(
      {
        ...input,
        settings: {
          ...input.settings,
          max_charts: Math.max(0, input.settings.max_charts - cache.size),
        },
        windows: copies,
      },
      hooks,
      cache,
    );
    const wanted = techniques.some((t) => t.tradition === 'ziwei')
      ? new Set(
          [...windows, ...copies].flatMap((w) =>
            combosOfWindow(w).flatMap((c) =>
              ziweiChartKeys({
                window: w,
                civil: c.civil,
                place: c.place,
                school: c.school,
                gender: c.v.gender,
                segments: c.segments,
                pack_hash: input.pack.hash,
              }).map(ziweiChartId),
            ),
          ),
        )
      : new Set<string>();
    const charts = { made: cache.size, skipped: [...wanted].filter((id) => !cache.has(id)).length };

    const env: ScoreEnv = {
      events,
      techniques,
      predicates: softPredicates(techniques, base),
      capabilities: new Set(input.capabilities),
    };
    const pace = new Pacer(hooks);
    await pace.begin('soft', windows.length + copies.length);
    const supports: Support[] = [];
    const outcomes: { variants: number; outcomes: RuleOutcome[] }[] = [];
    for (const [i, w] of windows.entries()) {
      const mine = own[i] ?? [];
      const made: RuleOutcome[] = [];
      outcomes.push({ variants: w.variants.length, outcomes: made });
      const at = scoreWindow(env, w, mine, made);
      cells.push(at.cells);
      for (const [e, words] of at.inert.entries()) for (const word of words) inert[e]?.add(word);
      await pace.work(at.evaluations * RULE_COST_MS);
      const control: Support['control'] = [];
      for (const m of shifts[i] ?? []) {
        const c = scoreWindow(env, shiftedWindow(w, m), mine);
        const sum = sumSoftScores(c.cells);
        control.push({ shift_min: m, held: sum.held, tried: sum.tried });
        await pace.work(c.evaluations * RULE_COST_MS);
      }
      const sum = sumSoftScores(at.cells);
      supports.push({ held: sum.held, tried: sum.tried, control, holdout_stable: null });
    }
    await pace.begin('rank', 1);
    const stable = holdoutStable(cells);
    const folded = foldOutcomes(env, outcomes);
    result = {
      windows: windows.map((w, i) => ({
        ...w,
        support: {
          ...(supports[i] as Support),
          holdout_stable: stable[i] ?? null,
          ...(folded.windows[i] as (typeof folded.windows)[number]),
        },
      })),
      charts,
      rules: folded.rules,
    };
    await pace.end();
  }

  // The audit: one row per soft answer. Ranking never changes what is left, so before and after are the same measure.
  const set = normalize(windows.map((w) => ({ start: w.start, end: w.end })));
  const first = set[0];
  const last = set[set.length - 1];
  const lead = own[0]?.[0];
  let offsets = offsetAtFn([]);
  if (lead && first && last)
    try {
      offsets = offsetAtFn(
        variantSegments(lead.civil, lead.place, lead.segments, {
          start: first.start,
          end: last.end,
        }),
      );
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
    }
  const m = measureOf(set, offsets);
  const ignored = new Set(input.settings.ignored_answers);
  const scored = new Map(events.map((ev, e) => [ev.key, e]));
  const audit = softAnswers(input).map((key): AuditRow => {
    const row = (role: AuditRole, reason?: string): AuditRow => ({
      answer: key,
      role,
      before: m,
      after: m,
      ...(reason ? { reason } : {}),
    });
    if (ignored.has(key)) return row('ignored');
    if (input.answers[key]?.confidence === 'guess') return row('inert', 'guess');
    const e = scored.get(key);
    if (e === undefined) return row('inert', 'value_refused');
    if (cells.some((c) => (c[e]?.tried ?? 0) > 0)) return row('ranked');
    return row('inert', [...(inert[e] ?? [])].sort()[0] ?? 'no_rule');
  });
  return { ...result, audit };
}

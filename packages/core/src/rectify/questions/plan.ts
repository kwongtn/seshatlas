// MRE questions/ (E3): which question to ask next (plan 6.6, docs/handoffs/mre-contracts.md section 3 and brief E3).
// Gain is measured over the HARD-pruned feasible time only (never over soft scores). For each question its probes (probes.ts) are
// evaluated with the production predicates and cut down to the feasible time of each variant; the gain of the partition they make
// is `log2|F| - sum p_o log2|F_o|` (gain.ts). Pure and deterministic: no clock, no randomness, ties by pack order.

import { variantSegments } from '../civil/index.js';
import { variantKey, variantsOf } from '../engine/variants.js';
import { measure, union } from '../interval/index.js';
import { evaluateHard, inertReason, type KernelCache } from '../predicates/index.js';
import {
  type DeriveInput,
  GAIN_EPSILON_BITS,
  type HardPredicateSpec,
  type Interval,
  type IntervalSet,
  type IntervalSetByVariant,
  type Measure,
  type NextQuestion,
  PREDICATE_REQUIRES,
  type PredicateContext,
  type Question,
  type QuestionId,
  type RunHooks,
  SUN_STATE_OPTIONS,
  type VariantKey,
} from '../types.js';
import { answerCounts, appliesNow, rangeKnown } from './applies.js';
import { informationGain, r9 } from './gain.js';
import { measureOf, offsetAtFn } from './measure.js';
import { probesOf } from './probes.js';

const HOUR = 3_600_000;
/** The "what would settle it" list is short on purpose (`DeriveResult.settle` holds at most 10). */
const MAX_SETTLE = 10;

const sameSet = (a: IntervalSet, b: IntervalSet): boolean =>
  a.length === b.length && a.every((x, i) => x.start === b[i]?.start && x.end === b[i]?.end);

export interface QuestionArgs {
  input: DeriveInput;
  /** The feasible instants of each variant after the hard answers, keyed by `variantKey` (a missing key is an empty set). */
  feasible: IntervalSetByVariant;
  /** The derive's shared kernel pieces (E7): the 60 probes of a pillar question walk the pillars once. The lists are the same without it. */
  cache?: KernelCache;
  /** Tests only: score every question, even one that cannot enter the first `n` (see `maxGainBits`). The lists are the same either way. */
  exhaustive?: boolean;
}

/** What `analyse` is asked for: the next questions need no document question, the settle list needs nothing else. */
interface Want {
  /** How many next questions the caller keeps (the bound below prunes against the n-th best), or 0 when it keeps none. */
  n: number;
  next: boolean;
  settle: boolean;
}

/** The questions whose probes make a search dear (the Sun, the angles, the Moon): scored last, and skipped when they cannot enter the first `n`. */
const DEAR: ReadonlySet<string> = new Set(['sun_state', 'asc_sign', 'mc_sign', 'moon_sign']);
/**
 * Allowance on the bound, in bits (and, as a rank difference, in the comparison): kernel edges are whole milliseconds, so the cells of
 * a partition can leave a gap of a few ms, and `Math.log2` may differ in the last digit. 0.05 bits is the smallest gain the engine
 * reports (`GAIN_EPSILON_BITS`), far above both and about 3% of missing time.
 */
const BOUND_SLACK = GAIN_EPSILON_BITS;

/**
 * An upper bound on the information gain of a question, in bits, from the number of its probes alone, or null when there is none.
 * The probes of these kinds cut the time of every variant into cells that together cover it (the twelve signs of a circle, the three
 * Sun states, whatever the thresholds), so the cell sizes add up to at least |F| and the gain `log2|F| - sum p_o log2|F_o|` is at most
 * the entropy of the cells, log2 of their number. A question with fewer probes than states (a pack that offers only some Sun states)
 * has no such bound. The bound is only used to leave out a question that cannot be among the first `n` anyway.
 */
function maxGainBits(spec: HardPredicateSpec, probes: number): number | null {
  switch (spec.kind) {
    case 'sun_state':
      return probes === SUN_STATE_OPTIONS.length ? Math.log2(probes) : null;
    case 'asc_sign':
    case 'mc_sign':
    case 'moon_sign':
      return Math.log2(probes);
    default:
      return null;
  }
}

interface Scored {
  id: QuestionId;
  /** Position in the pack: the tie-break (question ids are unique in a pack). */
  index: number;
  documents: boolean;
  gain: number;
  /** `reliability x gain`: how documents are ordered. */
  effective: number;
  /** `effective / effort`: how the next questions are ordered. */
  rank: number;
  effort: number;
  expected: Measure;
}
interface Analysis {
  from: Measure;
  hard: Scored[];
  soft: Question[];
}

/**
 * Scores the hard questions that can be asked now (`want` says which lists the caller keeps). A generator that yields after each
 * predicate call, so a runner can give the event loop a turn between calls (`planQuestions`); `selectNext` and `settleList` simply run
 * it to the end. Cheap questions are scored first; a dear one (`DEAR`) that cannot reach the n-th best rank is not scored at all.
 */
function* analyse(
  { input, feasible, cache, exhaustive }: QuestionArgs,
  want: Want,
): Generator<void, Analysis> {
  const { settings, answers, pack } = input;
  const view = { settings, answers };
  const sets = variantsOf(settings).map((v) => ({ v, set: feasible.get(variantKey(v)) ?? [] }));
  const all = sets.reduce<IntervalSet>((acc, s) => union(acc, s.set), []);
  const first = all[0];
  const last = all[all.length - 1];
  const hull: Interval | null = first && last ? { start: first.start, end: last.end } : null;

  const contextOf = (v: VariantKey, space: IntervalSet): PredicateContext | null => {
    const civil = settings.civil.find((c) => c.id === v.civil);
    const school = settings.schools.find((s) => s.id === v.school);
    const place = settings.places.find((p) => p.id === v.place) ?? null;
    if (!civil || !school) return null;
    return {
      variant: v,
      space,
      place,
      civil,
      school,
      segments: place ? (input.tz.places[place.id] ?? []) : [],
      margin: 0,
      precision: undefined,
      capabilities: new Set(input.capabilities),
    };
  };

  // Days are counted on the clock of the first variant that has anything feasible.
  let offsetAt = offsetAtFn([]);
  const lead = sets.find((s) => s.set.length > 0);
  const leadCtx = lead && hull ? contextOf(lead.v, lead.set) : null;
  if (leadCtx)
    offsetAt = offsetAtFn(
      variantSegments(leadCtx.civil, leadCtx.place, leadCtx.segments, hull as Interval),
    );
  const from = measureOf(all, offsetAt);

  const counts = answerCounts(answers);
  const caps = new Set(input.capabilities);
  const known = rangeKnown(view);
  const hard: Scored[] = [];
  const soft: Question[] = [];
  const scoredOf = (q: Question, index: number) => {
    const documents = q.category === 'documents';
    return (gain: number, rank: number, expected: Measure): Scored => ({
      id: q.id,
      index,
      documents,
      gain: r9(gain),
      effective: r9(q.reliability * gain),
      rank: r9(rank),
      effort: q.effort,
      expected,
    });
  };
  const todo: { q: Question; index: number; spec: HardPredicateSpec; documents: boolean }[] = [];
  for (const [index, q] of pack.questions.entries()) {
    if ((counts.get(q.id) ?? 0) >= (q.repeat ?? 1) || !appliesNow(q, view)) continue;
    const spec = q.predicate;
    if (spec.kind === 'technique_rule') {
      soft.push(q);
      continue;
    }
    if (!PREDICATE_REQUIRES[spec.kind].every((c) => caps.has(c))) continue;
    const documents = q.category === 'documents';
    if (documents ? !want.settle : !want.next) continue;
    if (!known) {
      // No range, so no feasible time to cut: only a date question helps, cheapest first. The gain is not defined, so it
      // says 0 and the rank is the plain `reliability / effort`.
      if (spec.kind === 'date_between')
        hard.push(scoredOf(q, index)(0, q.reliability / q.effort, from));
      continue;
    }
    if (!hull) continue;
    todo.push({ q, index, spec, documents });
  }
  // Cheap questions first, so the n-th best rank is known before the dear ones are reached (each group in pack order).
  const dear = (t: (typeof todo)[number]) => DEAR.has(t.spec.kind);
  const ordered = [...todo.filter((t) => !dear(t)), ...todo.filter(dear)];

  /** The n-th best rank among the next-question candidates scored so far, or -Infinity while fewer than n are known. */
  const nthRank = (): number => {
    const n = Math.floor(want.n);
    if (!(n >= 1)) return Number.NEGATIVE_INFINITY;
    const ranks = hard.filter((h) => !h.documents).map((h) => h.rank);
    return ranks.length < n
      ? Number.NEGATIVE_INFINITY
      : (ranks.sort((x, y) => y - x)[n - 1] as number);
  };

  for (const { q, index, spec, documents } of ordered) {
    const probes = probesOf(q, spec, hull as Interval);
    if (!exhaustive && !documents && dear({ q, index, spec, documents })) {
      const bits = maxGainBits(spec, probes.length);
      // Strictly below the n-th best rank even at the bound plus `BOUND_SLACK`: it cannot be among the first n, and a non-document
      // question affects nothing else (`pickSettle` reads documents only, `pickNext` reads the first n of a non-empty list).
      if (bits !== null && (q.reliability * (bits + BOUND_SLACK)) / q.effort < nthRank()) continue;
    }
    const live: { set: IntervalSet; ctx: PredicateContext; inert: boolean; v: VariantKey }[] = [];
    for (const s of sets) {
      const ctx = s.set.length > 0 ? contextOf(s.v, s.set) : null;
      // Gender only changes 起运 (contracts 7.3): two variants that differ in gender alone, with the same feasible time, are one search.
      const twin = (l: (typeof live)[number]) =>
        spec.kind !== 'yun_age' &&
        l.v.civil === s.v.civil &&
        l.v.school === s.v.school &&
        l.v.place === s.v.place &&
        sameSet(l.set, s.set);
      if (ctx && !live.some(twin))
        live.push({ set: s.set, ctx, inert: inertReason(spec, ctx) !== null, v: s.v });
    }
    if (live.every((l) => l.inert)) continue;
    // One variant at a time, so the pillar walk of a variant is made once for all its probes and the next questions reuse it.
    // A variant the answer cannot prune (no place, polar Ascendant) keeps all of its time in every cell.
    const results: IntervalSet[][] = [];
    for (const l of live) {
      const row: IntervalSet[] = [];
      for (const value of probes) {
        row.push(l.inert ? l.set : evaluateHard(value, spec, l.ctx, cache).intervals);
        yield;
      }
      results.push(row);
    }
    const cells: { size: number; m: Measure }[] = [];
    for (let p = 0; p < probes.length; p++) {
      let cell: IntervalSet = [];
      for (const row of results) cell = union(cell, row[p] as IntervalSet);
      if (cell.length > 0) cells.push({ size: measure(cell), m: measureOf(cell, offsetAt) });
    }
    const sizes = cells.map((c) => c.size);
    const gain = informationGain(sizes, measure(all));
    if (gain < GAIN_EPSILON_BITS) continue;
    const sum = sizes.reduce((a, b) => a + b, 0);
    let total = 0;
    let windows = 0;
    let days = 0;
    for (const c of cells) {
      total += (c.size / sum) * c.m.total_ms;
      windows += (c.size / sum) * c.m.windows;
      days += (c.size / sum) * c.m.days;
    }
    const d = total > 0 ? Math.max(1, Math.round(days)) : 0;
    hard.push(
      scoredOf(q, index)(gain, (q.reliability * gain) / q.effort, {
        total_ms: Math.round(total),
        windows: Math.round(windows),
        days: d,
        hours_per_day: d > 0 ? Math.min(24, total / d / HOUR) : 0,
      }),
    );
  }
  // Event questions help only to rank windows that exist.
  return { from, hard, soft: known && hull ? soft : [] };
}

const byRank = (a: Scored, b: Scored): number => b.rank - a.rank || a.index - b.index;
const byEffective = (a: Scored, b: Scored): number =>
  b.effective - a.effective || a.index - b.index;

function pickNext(an: Analysis, n: number, softOn: boolean): NextQuestion[] {
  const cap = Math.max(0, n);
  const hard = an.hard.filter((s) => !s.documents).sort(byRank);
  if (hard.length > 0)
    return hard.slice(0, cap).map((s) => ({
      question: s.id,
      gain_bits: s.gain,
      effort: s.effort,
      rank: s.rank,
      from: an.from,
      to_expected: s.expected,
    }));
  // Only when no hard question clears epsilon, and only when the person has turned soft evidence on.
  if (!softOn) return [];
  return an.soft.slice(0, cap).map((q) => ({
    question: q.id,
    gain_bits: 0,
    effort: q.effort,
    rank: 0,
    from: an.from,
    to_expected: an.from,
  }));
}

const pickSettle = (an: Analysis): QuestionId[] =>
  an.hard
    .filter((s) => s.documents)
    .sort(byEffective)
    .slice(0, MAX_SETTLE)
    .map((s) => s.id);

const drain = <T>(g: Generator<void, T>): T => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};

/** The questions to ask next, best first: `rank = reliability x gain / effort`, ties by pack order. Documents never appear here. */
export const selectNext = (a: QuestionArgs & { n: number }): NextQuestion[] =>
  pickNext(
    drain(analyse(a, { n: a.n, next: true, settle: false })),
    a.n,
    a.input.settings.soft.enabled,
  );

/** Document questions that would cut the feasible time (at least `GAIN_EPSILON_BITS`), best first: "what would settle it". */
export const settleList = (a: QuestionArgs): QuestionId[] =>
  pickSettle(drain(analyse(a, { n: 0, next: false, settle: true })));

/**
 * `selectNext` and `settleList` in one pass (one evaluation of every probe instead of two), giving the event loop a turn through
 * `hooks.checkpoint()` after each probe. This is what `derive` calls. `n` defaults to `input.limits.next_questions`.
 */
export async function planQuestions(
  a: QuestionArgs & { n?: number },
  hooks?: Pick<RunHooks, 'checkpoint'>,
): Promise<{ next: NextQuestion[]; settle: QuestionId[] }> {
  const n = a.n ?? a.input.limits.next_questions;
  const g = analyse(a, { n, next: true, settle: true });
  for (;;) {
    const r = g.next();
    if (r.done)
      return {
        next: pickNext(
          r.value,
          a.n ?? a.input.limits.next_questions,
          a.input.settings.soft.enabled,
        ),
        settle: pickSettle(r.value),
      };
    await hooks?.checkpoint();
  }
}

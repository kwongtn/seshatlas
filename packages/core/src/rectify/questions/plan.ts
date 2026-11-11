// MRE questions/ (E3): which question to ask next (plan 6.6, docs/handoffs/mre-contracts.md section 3 and brief E3).
// Gain is measured over the HARD-pruned feasible time only (never over soft scores). For each question its probes (probes.ts) are
// evaluated with the production predicates and cut down to the feasible time of each variant; the gain of the partition they make
// is `log2|F| - sum p_o log2|F_o|` (gain.ts). Pure and deterministic: no clock, no randomness, ties by pack order.

import { variantSegments } from '../civil/index.js';
import { variantKey, variantsOf } from '../engine/variants.js';
import { measure, union } from '../interval/index.js';
import { evaluateHard, inertReason } from '../predicates/index.js';
import {
  type DeriveInput,
  GAIN_EPSILON_BITS,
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
 * Scores every hard question that can be asked now. A generator that yields after each probe, so a runner can give the event loop
 * a turn between predicate calls (`planQuestions`); `selectNext` and `settleList` simply run it to the end.
 */
function* analyse({ input, feasible }: QuestionArgs): Generator<void, Analysis> {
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
  for (const [index, q] of pack.questions.entries()) {
    if ((counts.get(q.id) ?? 0) >= (q.repeat ?? 1) || !appliesNow(q, view)) continue;
    const spec = q.predicate;
    if (spec.kind === 'technique_rule') {
      soft.push(q);
      continue;
    }
    if (!PREDICATE_REQUIRES[spec.kind].every((c) => caps.has(c))) continue;
    const documents = q.category === 'documents';
    const scored = (gain: number, rank: number, expected: Measure): Scored => ({
      id: q.id,
      index,
      documents,
      gain: r9(gain),
      effective: r9(q.reliability * gain),
      rank: r9(rank),
      effort: q.effort,
      expected,
    });
    if (!known) {
      // No range, so no feasible time to cut: only a date question helps, cheapest first. The gain is not defined, so it
      // says 0 and the rank is the plain `reliability / effort`.
      if (spec.kind === 'date_between') hard.push(scored(0, q.reliability / q.effort, from));
      continue;
    }
    if (!hull) continue;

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
    const cells: { size: number; m: Measure }[] = [];
    for (const value of probesOf(q, spec, hull)) {
      let cell: IntervalSet = [];
      // A variant the answer cannot prune (no place, polar Ascendant) keeps all of its time in every cell.
      for (const l of live)
        cell = union(cell, l.inert ? l.set : evaluateHard(value, spec, l.ctx).intervals);
      if (cell.length > 0) cells.push({ size: measure(cell), m: measureOf(cell, offsetAt) });
      yield;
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
      scored(gain, (q.reliability * gain) / q.effort, {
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
  pickNext(drain(analyse(a)), a.n, a.input.settings.soft.enabled);

/** Document questions that would cut the feasible time (at least `GAIN_EPSILON_BITS`), best first: "what would settle it". */
export const settleList = (a: QuestionArgs): QuestionId[] => pickSettle(drain(analyse(a)));

/**
 * `selectNext` and `settleList` in one pass (one evaluation of every probe instead of two), giving the event loop a turn through
 * `hooks.checkpoint()` after each probe. This is what `derive` calls. `n` defaults to `input.limits.next_questions`.
 */
export async function planQuestions(
  a: QuestionArgs & { n?: number },
  hooks?: Pick<RunHooks, 'checkpoint'>,
): Promise<{ next: NextQuestion[]; settle: QuestionId[] }> {
  const g = analyse(a);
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

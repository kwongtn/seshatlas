// MRE soft/support: scoring one window (brief SO5). Every selected technique reads every live event; a window's count is the sum
// over its variants, techniques and rules (ADR-0110 item 3: counts add, no weighting). A rule that cannot be tested for a
// window (no place, a polar latitude for the Ascendant) is not tried and its word is kept for the audit. Nothing here returns,
// reads or changes a time range: the result of a window is a count and nothing else (P1, contracts 11.4).
import { type Combo, ctxOf } from '../../engine/plan.js';
import { PredicateError } from '../../predicates/index.js';
import type {
  AnswerKey,
  AnswerValue,
  Capability,
  EventCategory,
  Interval,
  Precision,
  SoftPredicateFn,
  SoftScore,
  Technique,
} from '../../types.js';
import { evaluateBaziSoft } from '../bazi/index.js';
import { NO_SCORE, ruleSpecs, sumSoftScores } from '../techniques/index.js';
import { createWesternSoft, westernInertReason } from '../western/index.js';
import { type ZiweiCharts, ziweiLiunianSihua } from '../ziwei/index.js';

/** A live event ready to score: its value as the case stores it, and the precision the person stated. */
export interface ScoredEvent {
  readonly key: AnswerKey;
  readonly category: EventCategory;
  readonly value: AnswerValue;
  readonly precision: Precision | undefined;
}

export interface ScoreEnv {
  readonly events: readonly ScoredEvent[];
  readonly techniques: readonly Technique[];
  readonly predicates: ReadonlyMap<string, SoftPredicateFn>;
  readonly capabilities: ReadonlySet<Capability>;
}

/** Which function runs which technique. Exhaustive on the kinds of `SOFT_TECHNIQUE_KINDS`. */
export function softPredicates(
  techniques: readonly Technique[],
  charts: ZiweiCharts,
): Map<string, SoftPredicateFn> {
  const western = createWesternSoft();
  const ziwei = ziweiLiunianSihua(charts);
  const out = new Map<string, SoftPredicateFn>();
  for (const t of techniques) {
    switch (t.kind) {
      case 'western.transit_to_angle':
      case 'western.secondary_progression':
      case 'western.solar_arc':
        out.set(t.id, western);
        break;
      case 'ziwei.liunian_sihua':
        out.set(t.id, ziwei);
        break;
      case 'bazi.dayun_liunian':
        out.set(t.id, evaluateBaziSoft);
        break;
      default: {
        const never: never = t.kind;
        throw new RangeError(`No soft predicate for ${String(never)}`);
      }
    }
  }
  return out;
}

/** What one rule did under one variant: the event (its place in the env), the technique and rule ids, and the count it gave. */
export interface RuleOutcome {
  readonly event: number;
  readonly technique: string;
  readonly rule: string;
  readonly score: SoftScore;
}

export interface WindowScore {
  /** One count per event of the env, in its order. */
  readonly cells: SoftScore[];
  /** Per event: the words of the rules that could not be tested here. */
  readonly inert: Set<string>[];
  /** Rule evaluations made (the unit of pacing). */
  readonly evaluations: number;
}

/**
 * The counts of every event over one window under the given variants. `window` need not be one the hard stage listed (the control
 * calls it with shifted copies). Throws `RangeError` where a kernel has no zone data for the window; the caller decides what that means.
 * `outcomes`, when given, receives what each rule did under each variant (the by-product of the evaluation, nothing is solved twice).
 */
export function scoreWindow(
  env: ScoreEnv,
  window: Interval,
  combos: readonly Combo[],
  outcomes?: RuleOutcome[],
): WindowScore {
  const cells = env.events.map((): SoftScore => NO_SCORE);
  const inert = env.events.map(() => new Set<string>());
  let evaluations = 0;
  for (const c of combos)
    for (const [i, ev] of env.events.entries())
      for (const t of env.techniques) {
        const fn = env.predicates.get(t.id);
        if (!fn) continue;
        const ctx = {
          ...ctxOf(c, [window], env.capabilities, 0, ev.precision),
          technique: t,
          window,
        };
        for (const spec of ruleSpecs(t, ev.category)) {
          evaluations++;
          const rule = t.rules.find((r) => r.id === spec.rule);
          const why = rule && t.tradition === 'western' ? westernInertReason(rule, ctx) : null;
          if (why) {
            inert[i]?.add(why);
            outcomes?.push({
              event: i,
              technique: t.id,
              rule: spec.rule as string,
              score: NO_SCORE,
            });
            continue;
          }
          try {
            const score = fn(ev.value, spec, ctx).score;
            cells[i] = sumSoftScores([cells[i] ?? NO_SCORE, score]);
            outcomes?.push({ event: i, technique: t.id, rule: spec.rule as string, score });
          } catch (e) {
            if (!(e instanceof PredicateError)) throw e;
            inert[i]?.add(e.code);
            outcomes?.push({
              event: i,
              technique: t.id,
              rule: spec.rule as string,
              score: NO_SCORE,
            });
          }
        }
      }
  return { cells, inert, evaluations };
}

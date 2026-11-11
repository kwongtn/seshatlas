// MRE engine/ (E2b): a work budget for the "what to ask next" phase. E3 scores a question by evaluating every probe of it (60 pillar pairs,
// 24 clock hours, ...) over the feasible time, and a probe costs what one answer costs. With the default school that is about five
// seconds for 20 years and no answers; with 真太阳时 every probe of a pillar question walks the hull at about 1 s per 20 years, so the
// phase would take minutes (measured, mre-E2b-status.md). This leaves out the dearest questions until the sum fits, so the phase never
// dwarfs the search itself. A question left out is not wrong, only not proposed yet: answering more shrinks the hull and brings it back.
import type { DeriveInput, HardPredicateKind, HardPredicateSpec, QuestionPack } from '../types.js';
import { costPerDay } from './evaluate.js';

const DAY = 86_400_000;
/**
 * The phase may cost this much by the cost table of evaluate.ts (which runs about twice the measured time of E3: the default school
 * at 20 years with no answers is 10.2 s by the table and 5 s measured), so the default case fits and two live variants do not.
 */
export const QUESTION_BUDGET_MS = 15_000;

/** Probes per question (E3 probes.ts); `date_between` has one per calendar year of the hull. */
const PROBES: Readonly<Record<Exclude<HardPredicateKind, 'date_between'>, number>> = {
  pillar_equals: 60,
  hour_branch_in: 12,
  sun_state: 3,
  weekday: 7,
  lunar_date: 12,
  zodiac_animal: 12,
  yun_age: 11,
  moon_sign: 12,
  asc_sign: 12,
  mc_sign: 12,
  clock_between: 24,
};

const probesOf = (spec: HardPredicateSpec, hullDays: number): number =>
  spec.kind === 'date_between' ? Math.ceil(hullDays / 365) + 1 : PROBES[spec.kind];

/**
 * The pack to hand to the question selector: the same pack when the phase fits `QUESTION_BUDGET_MS`, else without the dearest
 * questions (cost descending, ties by pack order) until it does. `variants` = (civil rule x school x place) groups still alive.
 */
export function affordablePack(
  input: Pick<DeriveInput, 'pack' | 'settings'>,
  hullMs: number,
  variants: number,
): QuestionPack {
  const days = hullMs / DAY;
  const genders = input.settings.gender === 'unknown' ? 2 : 1;
  // The dearest school of the case decides: E3 evaluates every live variant.
  const cost = input.pack.questions.map((q, index) => {
    const spec = q.predicate;
    if (spec.kind === 'technique_rule') return { index, ms: 0 };
    const perDay = Math.max(...input.settings.schools.map((s) => costPerDay(spec, s)));
    const copies = variants * (spec.kind === 'yun_age' ? genders : 1);
    return { index, ms: probesOf(spec, days) * perDay * days * copies };
  });
  let total = cost.reduce((a, c) => a + c.ms, 0);
  if (total <= QUESTION_BUDGET_MS) return input.pack;
  const dropped = new Set<number>();
  for (const c of [...cost].sort((a, b) => b.ms - a.ms || a.index - b.index)) {
    if (total <= QUESTION_BUDGET_MS) break;
    dropped.add(c.index);
    total -= c.ms;
  }
  return { ...input.pack, questions: input.pack.questions.filter((_, i) => !dropped.has(i)) };
}

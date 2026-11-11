// MRE predicates/ (E1): how far a "think so" answer widens (docs/handoffs/mre-contracts.md section 3). The unit is `MARGIN_UNITS[kind]`.
import type { Confidence, HardPredicateKind, QuestionPack, SchoolVariant } from '../types.js';

/**
 * The engine's own margin for a `think_so` answer when neither the school preset nor the pack names one (units: `MARGIN_UNITS`).
 * Starting values, not measurements: the same numbers as the table of the built-in pack, so a pack that leaves a kind out behaves
 * like the built-in one.
 */
export const DEFAULT_MARGINS: Readonly<Record<HardPredicateKind, number>> = Object.freeze({
  pillar_equals: 1,
  hour_branch_in: 30,
  sun_state: 20,
  weekday: 1,
  lunar_date: 1,
  zodiac_animal: 15,
  yun_age: 3,
  moon_sign: 1,
  asc_sign: 2,
  mc_sign: 2,
  clock_between: 15,
  date_between: 1,
});

/**
 * The margin one answer prunes with. `certain` (or no confidence given) widens by the stated precision only, so 0 here; `think_so`
 * takes the first of: the margin table of the pack's preset for this school, the pack's own table, `DEFAULT_MARGINS`; `guess`
 * is `null`: it ranks and never prunes (the caller records it as inert).
 */
export function resolveMargin(
  kind: HardPredicateKind,
  confidence: Confidence | undefined,
  pack: Pick<QuestionPack, 'schools' | 'margins'>,
  school: Pick<SchoolVariant, 'id'>,
): number | null {
  if (confidence === 'guess') return null;
  if (confidence !== 'think_so') return 0;
  const preset = pack.schools.find((s) => s.id === school.id);
  return preset?.margins?.[kind] ?? pack.margins[kind] ?? DEFAULT_MARGINS[kind];
}

// MRE engine/ (E2b): what a derive works on. The answers of the case as an ordered list of items (phase, then key), and the variants
// ("combos": civil rule x school x gender x place, each with its tz segments) the search tries.
import { questionOf } from '../questions/applies.js';
import {
  type AnswerEntry,
  type AnswerKey,
  type AnswerValue,
  type Capability,
  type CaseSettings,
  type CivilVariant,
  type DeriveInput,
  type HardPredicateKind,
  type HardPredicateSpec,
  type Place,
  PREDICATE_REQUIRES,
  type PredicateContext,
  type Question,
  type SchoolVariant,
  type TzSegment,
  type TzSet,
  type VariantKey,
} from '../types.js';
import { variantKey, variantsOf } from './variants.js';

/**
 * The job phase an answer's kind is reported under, and the order the kinds are applied in: cheap civil-clock kinds first (they
 * shrink the hull the dear kernels walk), then pillars, the Sun, the angles. Within a phase, by answer key.
 */
export type Phase = 'tz' | 'pillars' | 'sun' | 'angles';
export const PHASES: readonly Phase[] = ['tz', 'pillars', 'sun', 'angles'];
export const PHASE_OF: Readonly<Record<HardPredicateKind, Phase>> = {
  weekday: 'tz',
  clock_between: 'tz',
  date_between: 'tz',
  pillar_equals: 'pillars',
  hour_branch_in: 'pillars',
  zodiac_animal: 'pillars',
  yun_age: 'pillars',
  lunar_date: 'pillars',
  sun_state: 'sun',
  moon_sign: 'angles',
  asc_sign: 'angles',
  mc_sign: 'angles',
};

export interface Item {
  key: AnswerKey;
  question: Question;
  spec: HardPredicateSpec;
  entry: AnswerEntry;
  value: AnswerValue;
  phase: Phase;
  ignored: boolean;
  /** The first capability the predicate needs that the runner lacks. */
  missing: Capability | null;
}

/** Every answered answer to a hard question of the pack, ignored ones included, in application order. */
export function planItems(input: DeriveInput): Item[] {
  const byId = new Map(input.pack.questions.map((q) => [q.id, q]));
  const ignored = new Set(input.settings.ignored_answers);
  const provided = new Set(input.capabilities);
  const out: Item[] = [];
  for (const [key, entry] of Object.entries(input.answers)) {
    const question = byId.get(questionOf(key));
    const spec = question?.predicate;
    if (!question || !spec || spec.kind === 'technique_rule') continue;
    if (entry.state !== 'answered' || !entry.value) continue;
    out.push({
      key,
      question,
      spec,
      entry,
      value: entry.value,
      phase: PHASE_OF[spec.kind],
      ignored: ignored.has(key),
      missing: PREDICATE_REQUIRES[spec.kind].find((c) => !provided.has(c)) ?? null,
    });
  }
  const rank = (i: Item) => PHASES.indexOf(i.phase);
  return out.sort((a, b) => rank(a) - rank(b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** One variant with what it needs to be evaluated: its civil rule, school, place and the place's offset segments. */
export interface Combo {
  v: VariantKey;
  key: string;
  civil: CivilVariant;
  school: SchoolVariant;
  place: Place | null;
  segments: readonly TzSegment[];
}

/** The variants of the case, sorted by `variantKey` (so the order of everything derived from them is fixed). */
export function combosOf(settings: CaseSettings, tz: TzSet): Combo[] {
  const out: Combo[] = [];
  for (const v of variantsOf(settings)) {
    const civil = settings.civil.find((c) => c.id === v.civil);
    const school = settings.schools.find((s) => s.id === v.school);
    if (!civil || !school) continue;
    const place = settings.places.find((p) => p.id === v.place) ?? null;
    out.push({
      v,
      key: variantKey(v),
      civil,
      school,
      place,
      segments: place ? (tz.places[place.id] ?? []) : [],
    });
  }
  return out;
}

export function ctxOf(
  c: Combo,
  space: PredicateContext['space'],
  caps: ReadonlySet<Capability>,
  margin: number,
  precision: PredicateContext['precision'],
): PredicateContext {
  return {
    variant: c.v,
    space,
    place: c.place,
    civil: c.civil,
    school: c.school,
    segments: c.segments,
    margin,
    precision,
    capabilities: caps,
  };
}

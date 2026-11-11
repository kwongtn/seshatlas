// MRE soft/techniques: reading a pack's technique tables (brief SO1, ADR-0110). Pure; the pack is data the person chose.
// SO2 to SO4 run the techniques; they all start from the helpers here so that "which events, which rules, which orb, which source"
// has one answer.
import {
  DATE_PRECISIONS,
  type EventCategory,
  type Precision,
  type QuestionPack,
  type SignificatorRule,
  type SoftPredicateSpec,
  type Technique,
} from '../../types.js';

export type EventPrecision = (typeof DATE_PRECISIONS)[number];
const COARSER: Record<EventPrecision, number> = { day: 0, month: 1, year: 2 };

/** The techniques of the pack the person selected, in the pack's order. An id the pack lacks is dropped (the case outlives its pack). */
export function chosenTechniques(
  pack: Pick<QuestionPack, 'techniques'>,
  ids: readonly string[] | undefined,
): Technique[] {
  const want = new Set(ids ?? []);
  return pack.techniques.filter((t) => want.has(t.id));
}

/** The ids the pack marks `enabled_default`: what the web ticks when the person turns soft techniques on. */
export const defaultTechniqueIds = (pack: Pick<QuestionPack, 'techniques'>): string[] =>
  pack.techniques.filter((t) => t.enabled_default).map((t) => t.id);

/** The rules of a technique for one kind of event, in the pack's order. */
export const rulesForEvent = (t: Pick<Technique, 'rules'>, category: EventCategory) =>
  t.rules.filter((r) => r.event === category);

/**
 * One spec per rule that applies to the event: the unit a technique evaluates (`SoftPredicateFn`) and the unit that is counted.
 * `tried` of a window is the number of these specs; an event with no rule in the technique adds nothing (not 0 of 0 held).
 */
export const ruleSpecs = (
  t: Pick<Technique, 'id' | 'rules'>,
  category: EventCategory,
): SoftPredicateSpec[] =>
  rulesForEvent(t, category).map((r) => ({
    kind: 'technique_rule',
    technique: t.id,
    rule: r.id,
  }));

/** The orb for the event's date precision, in the technique's unit (degrees for the Western ones, days for 紫微 and 八字: ADR-0110). */
export const orbFor = (t: Pick<Technique, 'orb_by_precision'>, precision: EventPrecision) =>
  t.orb_by_precision[precision];

const monthLength = (y: number, m: number) =>
  m === 2
    ? y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
      ? 29
      : 28
    : [4, 6, 9, 11].includes(m)
      ? 30
      : 31;

/**
 * What an event date covers. The precision is the length of what the person knew (`2005`, `2005-03`, `2005-03-14`), made coarser
 * (never finer) by a stated `day`/`month`/`year` precision; a time-of-day precision does not apply to a date. `from` and `to` are
 * inclusive ISO dates. A string that is not a `LooseDate` gives null.
 */
export function eventWhen(
  date: string,
  stated?: Precision,
): { precision: EventPrecision; from: string; to: string } | null {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date);
  if (!m) return null;
  const year = Number(m[1]);
  const month = m[2] === undefined ? 0 : Number(m[2]);
  let precision: EventPrecision = m[3] !== undefined ? 'day' : month > 0 ? 'month' : 'year';
  if (stated && (DATE_PRECISIONS as readonly string[]).includes(stated))
    if (COARSER[stated as EventPrecision] > COARSER[precision])
      precision = stated as EventPrecision;
  const mm = String(month).padStart(2, '0');
  if (precision === 'year') return { precision, from: `${m[1]}-01-01`, to: `${m[1]}-12-31` };
  if (precision === 'month')
    return { precision, from: `${m[1]}-${mm}-01`, to: `${m[1]}-${mm}-${monthLength(year, month)}` };
  return { precision, from: date, to: date };
}

/**
 * The data of the P2 line "rule of pack X (source Y): held / not held; techniques not validated". The sentence is the web's;
 * this only supplies the names. `source` is the rule's own, else the technique's (a technique always has one).
 */
export function ruleCitation(
  pack: Pick<QuestionPack, 'ref' | 'name'>,
  technique: Pick<Technique, 'id' | 'name' | 'source'>,
  rule: Pick<SignificatorRule, 'id' | 'label' | 'source'>,
) {
  return {
    pack: { ref: pack.ref, name: pack.name },
    technique: { id: technique.id, name: technique.name },
    rule: { id: rule.id, label: rule.label },
    source: rule.source ?? technique.source,
  };
}

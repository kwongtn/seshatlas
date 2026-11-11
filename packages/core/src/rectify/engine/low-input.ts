// MRE engine/ (E2b): how much a derive could do with what it was given (plan 6.2, contracts brief E2b). Nothing here blocks or errors:
// with no search range there are no windows, and this says which single answer would unlock them.

import { inertReason } from '../predicates/index.js';
import { answerCounts, appliesNow } from '../questions/applies.js';
import type { DeriveInput, HardPredicateKind, Interval, LowInput, QuestionId } from '../types.js';
import type { Item } from './plan.js';

const TIME_AXIS: ReadonlySet<HardPredicateKind> = new Set([
  'hour_branch_in',
  'clock_between',
  'sun_state',
]);
const DATE_AXIS: ReadonlySet<HardPredicateKind> = new Set(['weekday', 'lunar_date', 'moon_sign']);
const MAX_BOUNDING = 5;

/** Minutes of the 24 hours that the clock-like answers (a 时辰, a clock span) leave open, by the stated values; 1440 when none speaks. */
function openMinutes(items: readonly Item[]): number {
  let open: boolean[] = Array.from({ length: 1440 }, () => true);
  for (const { spec, value, entry } of items) {
    if (entry.confidence === 'guess') continue;
    const mask: boolean[] = Array.from({ length: 1440 }, () => false);
    if (spec.kind === 'hour_branch_in' && value.kind === 'branches') {
      // 时辰 b is 2 hours centred on b x 2 h (子 = 23:00 to 01:00).
      for (const b of value.branches)
        for (let m = 0; m < 120; m++) mask[(((b * 120 - 60 + m) % 1440) + 1440) % 1440] = true;
    } else if (spec.kind === 'clock_between' && value.kind === 'clock') {
      const at = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
      const from = at(value.from);
      const len = value.to === undefined ? 1 : ((at(value.to) - from + 1439) % 1440) + 1;
      for (let m = 0; m < len; m++) mask[(from + m) % 1440] = true;
    } else continue;
    open = open.map((x, i) => x && (mask[i] ?? false));
  }
  return open.filter(Boolean).length;
}

export function lowInput(a: {
  input: DeriveInput;
  items: readonly Item[];
  /** The search range, or null. */
  cover: Interval | null;
  /** Civil days of the range given (`measure_before.days`), when there is one. */
  rangeDays: number | null;
}): LowInput {
  const { input, cover } = a;
  const active = a.items.filter((i) => !i.ignored);
  const kinds = active.map((i) => i.spec.kind);
  const state: LowInput['state'] = cover
    ? 'ok'
    : active.length === 0
      ? 'nothing'
      : kinds.every((k) => TIME_AXIS.has(k))
        ? 'time_axis_only'
        : kinds.every((k) => DATE_AXIS.has(k))
          ? 'date_axis_only'
          : 'no_range';

  const missing: LowInput['missing'] = [];
  if (!cover) missing.push('range');
  if (
    input.settings.places.length === 0 &&
    active.some((i) =>
      input.settings.schools.some(
        (school) => inertReason(i.spec, { place: null, school }) === 'no_place',
      ),
    )
  )
    missing.push('place');

  // The cheapest questions whose answer would bound the search: the date questions the person has not dealt with yet.
  const view = { settings: input.settings, answers: input.answers };
  const counts = answerCounts(input.answers);
  const bounding: QuestionId[] = cover
    ? []
    : input.pack.questions
        .map((q, index) => ({ q, index }))
        .filter(
          ({ q }) =>
            q.predicate.kind === 'date_between' &&
            (counts.get(q.id) ?? 0) < (q.repeat ?? 1) &&
            appliesNow(q, view),
        )
        .sort((x, y) => x.q.effort - y.q.effort || x.index - y.index)
        .slice(0, MAX_BOUNDING)
        .map(({ q }) => q.id);

  return {
    state,
    missing,
    bounding_questions: bounding,
    axes: { date_days: cover ? a.rangeDays : null, time_of_day_minutes: openMinutes(active) },
    offer_whole_span: state !== 'ok',
  };
}

import { wallClock } from '../time.js';
import {
  compareYmd,
  formatYmd,
  type Period,
  parseYmd,
  periodBounds,
  plusDays,
  plusMonths,
  type Ymd,
} from './dates.js';
import { parsePlan } from './grammar.js';
import type { Amount, Plan } from './plan.js';

/** The reading a horizon is relative to: `occurred_at` is RFC 3339 with offset, `tz` an IANA zone. */
export interface HorizonAnchor {
  occurred_at: string;
  tz: string;
}

function shift(d: Ymd, a: Amount): Ymd {
  return a.unit === 'day' ? plusDays(d, a.n) : plusMonths(d, a.n);
}

function evaluate(plan: Plan, today: Ymd): [Ymd, Ymd] | undefined {
  if (plan.k === 'span')
    return [plan.fromToday ? today : shift(today, plan.lo), shift(today, plan.hi)];
  if (plan.k === 'period') {
    const end = periodBounds(plan.period, today)[1];
    if (plan.which === 'this') return [today, end];
    const next = periodBounds(plan.period, plusDays(end, 1));
    return plan.which === 'next' ? next : [today, next[1]];
  }
  const unit: Period = plan.months === 3 ? 'quarter' : 'month';
  let span = periodBounds(unit, { y: plan.year ?? today.y, m: plan.month, d: 1 });
  if (compareYmd(span[1], today) < 0) {
    if (plan.year !== null) return undefined;
    span = periodBounds(unit, { y: today.y + 1, m: plan.month, d: 1 });
  }
  const [first, last] = span;
  return [plan.by || compareYmd(first, today) < 0 ? today : first, last];
}

/**
 * `{ from, to }` (`YYYY-MM-DD` in the reading's tz calendar) for a phrase in the grammar (see
 * grammar.ts), else null. Throws RangeError when the anchor's timestamp or zone is invalid.
 */
export function parseRelativeHorizon(
  phrase: string,
  anchor: HorizonAnchor,
): { from: string; to: string } | null {
  const today = parseYmd(wallClock(anchor.occurred_at, anchor.tz));
  const plan = parsePlan(phrase);
  const span = plan && evaluate(plan, today);
  const from = span && formatYmd(span[0]);
  const to = span && formatYmd(span[1]);
  return from && to ? { from, to } : null;
}

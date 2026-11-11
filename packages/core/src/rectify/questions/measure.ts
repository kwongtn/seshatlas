// MRE questions/ (E3): the `Measure` of a set of instants, for the numbers of "it cuts the feasible time from ... to about ...".
import { measure } from '../interval/index.js';
import type { IntervalSet, Measure, TzSegment } from '../types.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The UTC offset in ms at an instant, by binary search; outside the segments the nearest one is used. No segments: UTC. */
export function offsetAtFn(segs: readonly TzSegment[]): (ms: number) => number {
  return (ms) => {
    let lo = 0;
    let hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ms >= (segs[mid] as TzSegment).to) lo = mid + 1;
      else hi = mid;
    }
    return (segs[lo]?.offset_s ?? 0) * 1000;
  };
}

/**
 * `windows` = intervals of the set; `days` = distinct local civil days it touches (by `offsetAt`, the clock of one variant:
 * a day count has no single answer when variants disagree on the zone); `hours_per_day` = feasible hours over those days.
 */
export function measureOf(set: IntervalSet, offsetAt: (ms: number) => number): Measure {
  let days = 0;
  let last = Number.NEGATIVE_INFINITY;
  for (const x of set) {
    const first = Math.floor((x.start + offsetAt(x.start)) / DAY);
    const end = Math.floor((x.end - 1 + offsetAt(x.end - 1)) / DAY);
    days += Math.max(0, end - Math.max(first, last + 1) + 1);
    last = Math.max(last, end);
  }
  const total_ms = measure(set);
  return {
    total_ms,
    windows: set.length,
    days,
    hours_per_day: days > 0 ? Math.min(24, total_ms / days / HOUR) : 0,
  };
}

// Interval algebra for MRE kernels (docs/handoffs/mre-contracts.md section 3). Half-open [start, end) of UTC epoch ms.
// Every function takes and returns normal-form sets (sorted, disjoint, NOT touching) except `normalize`, which makes them.
// Pure: no clock, no Node-only import.
import type { Interval, IntervalSet } from '../types.js';

/** Sort, drop empty intervals, merge overlapping and touching ones. The only function that accepts unordered input. */
export function normalize(xs: readonly Interval[]): IntervalSet {
  const sorted = xs
    .filter((x) => x.end > x.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Interval[] = [];
  for (const x of sorted) {
    const last = out[out.length - 1];
    if (last && x.start <= last.end) last.end = Math.max(last.end, x.end);
    else out.push({ start: x.start, end: x.end });
  }
  return out;
}

export function union(a: IntervalSet, b: IntervalSet): IntervalSet {
  return normalize([...a, ...b]);
}

export function intersect(a: IntervalSet, b: IntervalSet): IntervalSet {
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const x = a[i] as Interval;
    const y = b[j] as Interval;
    const start = Math.max(x.start, y.start);
    const end = Math.min(x.end, y.end);
    if (end > start) out.push({ start, end });
    if (x.end < y.end) i++;
    else j++;
  }
  return out;
}

/** a minus b. */
export function subtract(a: IntervalSet, b: IntervalSet): IntervalSet {
  const out: Interval[] = [];
  let j = 0;
  for (const x of a) {
    let start = x.start;
    while (j < b.length && (b[j] as Interval).end <= start) j++;
    // `j` is not advanced past `k`: the last `b` interval seen may reach into the next `a` interval.
    for (let k = j; k < b.length && (b[k] as Interval).start < x.end; k++) {
      const y = b[k] as Interval;
      if (y.start > start) out.push({ start, end: y.start });
      start = Math.max(start, y.end);
    }
    if (start < x.end) out.push({ start, end: x.end });
  }
  return out;
}

/** `within` minus `a`. */
export function complement(a: IntervalSet, within: Interval): IntervalSet {
  return within.end > within.start ? subtract([within], a) : [];
}

/** Each interval grows by `ms` (rounded up to a whole ms) on both sides, then the set is normalised. */
export function widen(a: IntervalSet, ms: number): IntervalSet {
  if (!Number.isFinite(ms) || ms < 0) throw new RangeError('widen takes a finite, non-negative ms');
  const d = Math.ceil(ms);
  return normalize(a.map((x) => ({ start: x.start - d, end: x.end + d })));
}

/** Total length in ms. */
export function measure(a: IntervalSet): number {
  let total = 0;
  for (const x of a) total += x.end - x.start;
  return total;
}

/** Is the instant `t` inside the set (start inclusive, end exclusive)? Binary search. */
export function contains(a: IntervalSet, t: number): boolean {
  let lo = 0;
  let hi = a.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const x = a[mid] as Interval;
    if (t < x.start) hi = mid - 1;
    else if (t >= x.end) lo = mid + 1;
    else return true;
  }
  return false;
}

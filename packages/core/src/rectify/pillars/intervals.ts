// Intervals of the instant axis where a pillar, a 时辰 or a 生肖 holds (docs/handoffs/mre-contracts.md section 3, brief K2a). They read the
// segments of `pillarSegments` and widen the exact set by the margin, clipped to the coverage of the segments (nothing outside the walk
// can be searched, so nothing outside it is returned). Pure: no clock, no Node-only import.
import { intersect, widen } from '../interval/index.js';
import type { GanZhi, Interval, IntervalSet, PillarSegment } from '../types.js';

const DAY = 86_400_000;
const MINUTE = 60_000;

function collect(
  segments: readonly PillarSegment[],
  keep: (s: PillarSegment) => boolean,
  marginMs: number,
): IntervalSet {
  const out: Interval[] = [];
  for (const s of segments) {
    if (!keep(s)) continue;
    const last = out[out.length - 1];
    if (last && last.end === s.start) last.end = s.end;
    else out.push({ start: s.start, end: s.end });
  }
  const wide = widen(out, marginMs); // also refuses a negative or non-finite margin
  const first = segments[0];
  const end = segments[segments.length - 1];
  return first && end ? intersect(wide, [{ start: first.start, end: end.end }]) : [];
}

/** Where the `pillar` is the 干支 `g`, widened by `marginDays` on each side. */
export function pillarIntervals(
  segments: readonly PillarSegment[],
  pillar: 'year' | 'month' | 'day' | 'hour',
  g: GanZhi,
  marginDays: number,
): IntervalSet {
  return collect(
    segments,
    (s) => s[pillar].stem === g.stem && s[pillar].branch === g.branch,
    marginDays * DAY,
  );
}

/** Where the 时辰 is one of `branches` (0 = 子, which holds from 23:00 to 01:00 on the clock the school reads), widened by `marginMin` minutes. */
export function hourBranchIntervals(
  segments: readonly PillarSegment[],
  branches: readonly number[],
  marginMin: number,
): IntervalSet {
  const want = new Set(branches);
  return collect(segments, (s) => want.has(s.hour.branch), marginMin * MINUTE);
}

/** Where the 生肖 is the earthly branch `branch`: the branch of the 年柱 of the school (立春, or 正月初一 for `lunar_new_year`). */
export function zodiacIntervals(
  segments: readonly PillarSegment[],
  branch: number,
  marginDays: number,
): IntervalSet {
  return collect(segments, (s) => s.year.branch === branch, marginDays * DAY);
}

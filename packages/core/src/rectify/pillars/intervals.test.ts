import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { contains, measure } from '../interval/index.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import { type GanZhi, IntervalSet, type PillarSegment, type SchoolConventions } from '../types.js';
import { hourBranchIntervals, pillarIntervals, zodiacIntervals } from './intervals.js';
import { fixedSegments } from './pillars.fixtures.js';
import { pillarSegments } from './segment.js';

const H = 3_600_000;
const MIN = 60_000;
const DAY = 86_400_000;
const school = (
  late_zi_next_day: boolean,
  year_divide: SchoolConventions['year_divide'] = 'lichun',
): SchoolConventions => ({ late_zi_next_day, true_solar_time: false, year_divide });
const walkOf = (a: number, b: number, sc: SchoolConventions) =>
  pillarSegments({ range: { start: a, end: b }, segs: fixedSegments(a, b), school: sc });
const same = (x: GanZhi, y: GanZhi) => x.stem === y.stem && x.branch === y.branch;

const A = Date.UTC(2000, 0, 1);
const B = Date.UTC(2004, 0, 1);

describe('pillarIntervals', () => {
  for (const pillar of ['year', 'month', 'day', 'hour'] as const) {
    it(`${pillar}: the set holds exactly the instants of the segments with that 干支 (margin 0)`, () => {
      const walk = walkOf(A, B, school(true));
      const next = mulberry32(7);
      const pick = walk[intIn(next, 0, walk.length - 1)] as PillarSegment;
      const g = pick[pillar];
      const set = pillarIntervals(walk, pillar, g, 0);
      expect(IntervalSet.safeParse(set).success).toBe(true);
      expect(set.length).toBeGreaterThan(0);
      let wrong = 0;
      let i = 0;
      for (let n = 0; n < 3000; n++) {
        const t = A + intIn(next, 0, (B - A) / 1000 - 1) * 1000;
        i = walk.findIndex((s) => s.start <= t && t < s.end);
        if (contains(set, t) !== same((walk[i] as PillarSegment)[pillar], g)) wrong++;
      }
      expect(wrong).toBe(0);
    });
  }

  it('a 日柱 is one civil day (midnight to midnight) without 晚子时 and 23:00 to 23:00 with it, once every 60 days', () => {
    for (const [late, from] of [
      [false, 0],
      [true, -1],
    ] as const) {
      const walk = walkOf(A, B, school(late));
      const g = (walk[Math.floor(walk.length / 2)] as PillarSegment).day;
      const set = pillarIntervals(walk, 'day', g, 0);
      for (const x of set.slice(1, -1)) {
        expect(x.end - x.start).toBe(DAY);
        expect((x.start + 8 * H - from * H) % DAY).toBe(0);
      }
      expect(set.length).toBeGreaterThanOrEqual(24);
      expect(set.length).toBeLessThanOrEqual(25);
    }
  });

  it('a margin widens each interval on both sides and the result stays inside the walk', () => {
    const walk = walkOf(A, B, school(false));
    const g = (walk[Math.floor(walk.length / 2)] as PillarSegment).day;
    const exact = pillarIntervals(walk, 'day', g, 0);
    const wide = pillarIntervals(walk, 'day', g, 1);
    const inner = exact[5] as { start: number; end: number };
    expect(contains(wide, inner.start - DAY)).toBe(true);
    expect(contains(wide, inner.start - DAY - 1)).toBe(false);
    expect(contains(wide, inner.end + DAY - 1)).toBe(true);
    expect(contains(wide, inner.end + DAY)).toBe(false);
    expect(measure(wide)).toBeGreaterThan(measure(exact) * 2.9);
    // clipped to the coverage of the segments: a day at the very start cannot reach before it
    const first = pillarIntervals(walk, 'day', (walk[0] as PillarSegment).day, 3);
    expect(first[0]?.start).toBe(A);
    const last = pillarIntervals(walk, 'day', (walk[walk.length - 1] as PillarSegment).day, 3);
    expect(last[last.length - 1]?.end).toBe(B);
  });

  it('refuses a negative margin and answers an empty walk with nothing', () => {
    const walk = walkOf(A, A + 5 * DAY, school(false));
    const g = (walk[0] as PillarSegment).day;
    expect(() => pillarIntervals(walk, 'day', g, -1)).toThrow(RangeError);
    expect(pillarIntervals([], 'day', g, 1)).toEqual([]);
    expect(hourBranchIntervals([], [0], 10)).toEqual([]);
    expect(zodiacIntervals([], 0, 1)).toEqual([]);
  });
});

describe('hourBranchIntervals', () => {
  it('子 is one interval from 23:00 to 01:00 even where the 日柱 changes at midnight', () => {
    const walk = walkOf(A, A + 30 * DAY, school(false));
    const set = hourBranchIntervals(walk, [0], 0);
    for (const x of set.slice(1, -1)) expect(x.end - x.start).toBe(2 * H);
    expect(set).toHaveLength(30); // 23:00 of each of the 30 days; the walk ends at 08:00 local
  });

  it('several branches are a union, adjacent 时辰 merge, and the margin is in minutes', () => {
    const walk = walkOf(A, A + 10 * DAY, school(true));
    const two = hourBranchIntervals(walk, [3, 4], 0); // 卯 and 辰: 05:00 to 09:00
    for (const x of two.slice(1, -1)) expect(x.end - x.start).toBe(4 * H);
    const wide = hourBranchIntervals(walk, [3], 15);
    for (const x of wide.slice(1, -1)) expect(x.end - x.start).toBe(2 * H + 30 * MIN);
    expect(hourBranchIntervals(walk, [], 0)).toEqual([]);
  });

  it('with 真太阳时 off the 时辰 follow the civil clock of the offset segments', () => {
    const a = Date.UTC(2010, 0, 1);
    const b = a + 3 * DAY;
    const lmt = 24_406;
    const walk = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a, b, lmt),
      school: school(true),
    });
    const set = hourBranchIntervals(walk, [6], 0); // 午: 11:00 to 13:00 on that clock
    const mid = set[1] as { start: number; end: number };
    expect((mid.start + lmt * 1000) % DAY).toBe(11 * H);
  });
});

describe('zodiacIntervals', () => {
  it('follows the 年柱 of the school: 立春 or 正月初一', () => {
    const a = Date.UTC(1999, 0, 1);
    const b = Date.UTC(2002, 0, 1);
    const { 立春: lichunDay } = Solar.fromYmd(2000, 6, 1).getLunar().getJieQiTable();
    expect(lichunDay).toBeDefined();
    const liChun =
      Date.UTC(
        lichunDay?.getYear() ?? 0,
        (lichunDay?.getMonth() ?? 1) - 1,
        lichunDay?.getDay(),
        lichunDay?.getHour(),
        lichunDay?.getMinute(),
        lichunDay?.getSecond(),
      ) -
      8 * H;
    const dragon = 4; // 辰
    const byLiChun = zodiacIntervals(walkOf(a, b, school(true)), dragon, 0);
    const byNewYear = zodiacIntervals(walkOf(a, b, school(true, 'lunar_new_year')), dragon, 0);
    expect(contains(byLiChun, liChun - 1000)).toBe(false);
    expect(contains(byLiChun, liChun)).toBe(true);
    // 正月初一 2000 is 2000-02-05 on the UTC+8 calendar: between 立春 and it the two schools disagree
    expect(contains(byNewYear, liChun)).toBe(false);
    const newYear = Date.UTC(2000, 1, 5) - 8 * H;
    expect(contains(byNewYear, newYear - 1000)).toBe(false);
    expect(contains(byNewYear, newYear)).toBe(true);
    // a 辰 year ends at the next 立春 (2001-02-03 on this calendar) or at the end of 2001's 农历 year
    expect(measure(byLiChun)).toBeGreaterThan(364 * DAY);
    expect(measure(byLiChun)).toBeLessThan(367 * DAY);
    expect(measure(byNewYear)).toBeGreaterThan(353 * DAY);
    expect(measure(byNewYear)).toBeLessThan(356 * DAY);
  });

  it('a margin of days widens the 生肖 edge', () => {
    const a = Date.UTC(1999, 0, 1);
    const b = Date.UTC(2002, 0, 1);
    const walk = walkOf(a, b, school(true));
    const base = zodiacIntervals(walk, 4, 0);
    const wide = zodiacIntervals(walk, 4, 2);
    expect(measure(wide) - measure(base)).toBe(4 * DAY);
  });
});

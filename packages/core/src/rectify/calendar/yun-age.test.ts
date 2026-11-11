import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { contains, measure } from '../interval/index.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import type { GanZhi, IntervalSet, PillarSegment } from '../types.js';
import { yunAgeIntervals } from './yun-age.js';

const MIN = 60_000;
const DAY = 86_400_000;
const CHINA_MS = 8 * 3_600_000;
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

const lunarAt = (ms: number) => {
  const w = new Date(ms + CHINA_MS);
  return Solar.fromYmdHms(
    w.getUTCFullYear(),
    w.getUTCMonth() + 1,
    w.getUTCDate(),
    w.getUTCHours(),
    w.getUTCMinutes(),
    w.getUTCSeconds(),
  ).getLunar();
};
const msOf = (s: Solar) =>
  Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond()) -
  CHINA_MS;
const ganzhi = (s: string): GanZhi => ({
  stem: STEMS.indexOf(s.charAt(0)),
  branch: BRANCHES.indexOf(s.charAt(1)),
});
const NO_PILLAR: GanZhi = { stem: 0, branch: 0 };

/** The ground truth: what the library prints for a birth instant. */
const printed = (ms: number, gender: 'female' | 'male', sect: 1 | 2) => {
  const y = lunarAt(ms)
    .getEightChar()
    .getYun(gender === 'male' ? 1 : 0, sect);
  return { years: y.getStartYear(), months: y.getStartMonth(), days: y.getStartDay() };
};

/** Segments from the month-pillar changes of the library (the K2a segmenter is not used), cut every `chunkDays` days. */
function monthSegments(from: number, to: number, chunkDays = 0): PillarSegment[] {
  const out: PillarSegment[] = [];
  let t = from;
  while (t < to) {
    const l = lunarAt(t);
    const end = Math.min(msOf(l.getNextJie().getSolar()), to);
    const month = ganzhi(l.getMonthInGanZhiExact());
    const year = ganzhi(l.getYearInGanZhiExact());
    const step = chunkDays > 0 ? chunkDays * DAY : end - t;
    for (let s = t; s < end; s += step)
      out.push({
        start: s,
        end: Math.min(s + step, end),
        year,
        month,
        day: NO_PILLAR,
        hour: NO_PILLAR,
      });
    t = end;
  }
  return out;
}

const age = (p: { years: number; months: number; days: number }) =>
  p.years * 360 + p.months * 30 + p.days;
const same = (a: ReturnType<typeof printed>, b: ReturnType<typeof printed>) => age(a) === age(b);

function check(ms: number, gender: 'female' | 'male', sect: 1 | 2, chunkDays: number) {
  const want = printed(ms, gender, sect);
  const from = ms - 75 * DAY;
  const to = ms + 75 * DAY;
  const result: IntervalSet = yunAgeIntervals({
    segments: monthSegments(from, to, chunkDays),
    gender,
    sect,
    ...want,
    marginYunDays: 0,
  });
  expect(contains(result, ms), `${new Date(ms).toISOString()} ${gender} sect ${sect}`).toBe(true);
  // Sound and complete inside the segments: the library agrees at the edges of every piece and on both sides of them.
  for (const piece of result) {
    for (const t of [
      piece.start,
      piece.end - 1000,
      piece.start + Math.floor((piece.end - piece.start) / 2),
    ])
      if (t >= from && t < to) expect(same(printed(t, gender, sect), want)).toBe(true);
    for (const t of [piece.start - 1000, piece.end])
      if (t >= from && t < to) expect(same(printed(t, gender, sect), want)).toBe(false);
  }
  return result;
}

describe('yunAgeIntervals against the library 起运', () => {
  for (const sect of [1, 2] as const) {
    it(`sect ${sect}: 500 seeded births, both genders, hold exactly at the edges`, () => {
      const next = mulberry32(2000 + sect);
      for (let i = 0; i < 500; i++) {
        const ms =
          Date.UTC(1901, 0, 1) + intIn(next, 0, 129 * 365) * DAY + intIn(next, 0, 86_399) * 1000;
        check(ms, i % 2 === 0 ? 'male' : 'female', sect, i % 5 === 0 ? 7 : 0);
      }
    });
  }

  it('the pieces are about 12 minutes wide in sect 2 and one 时辰 slot in sect 1', () => {
    const ms = Date.UTC(1988, 5, 15, 3, 20);
    const s2 = check(ms, 'male', 2, 0);
    const widths2 = s2.map((x) => x.end - x.start);
    expect(widths2.every((w) => w <= 12 * MIN)).toBe(true);
    const s1 = check(ms, 'female', 1, 0);
    const widths1 = s1.map((x) => x.end - x.start);
    expect(widths1.every((w) => w >= 60 * MIN && w <= 180 * MIN)).toBe(true);
  });

  it('1 day of 起运 is 12 minutes in the library, about 11.8 by 3 days = 365.24 days (plan 3.2)', () => {
    const real = (3 * 1440) / 365.24;
    expect(real).toBeCloseTo(11.83, 2);
    expect(Math.abs(12 - real) / real).toBeLessThan(0.02);
    // the library's cell is 12 minutes wide at most (a month edge can cut it), and a margin of 1 day adds a cell on each side
    const ms = Date.UTC(1993, 8, 2, 17, 44);
    const segments = monthSegments(ms - 75 * DAY, ms + 75 * DAY);
    const want = printed(ms, 'male', 2);
    const one = yunAgeIntervals({ segments, gender: 'male', sect: 2, ...want, marginYunDays: 0 });
    const wider = yunAgeIntervals({ segments, gender: 'male', sect: 2, ...want, marginYunDays: 1 });
    expect(one.every((x) => x.end - x.start <= 12 * MIN)).toBe(true);
    expect(measure(wider)).toBeGreaterThan(measure(one));
    expect(measure(wider)).toBeLessThanOrEqual(measure(one) * 3);
  });

  it('a margin widens by 起运 days: both neighbours of the printed age join the set', () => {
    const ms = Date.UTC(1975, 2, 9, 14, 5, 33);
    for (const sect of [1, 2] as const) {
      const want = printed(ms, 'female', sect);
      const segments = monthSegments(ms - 75 * DAY, ms + 75 * DAY);
      const call = (marginYunDays: number) =>
        yunAgeIntervals({ segments, gender: 'female', sect, ...want, marginYunDays });
      const step = sect === 1 ? 10 : 1;
      expect(measure(call(0))).toBeGreaterThan(0);
      expect(measure(call(step - 0.5))).toBe(measure(call(0)));
      expect(measure(call(step))).toBeGreaterThan(measure(call(0)));
      expect(measure(call(2 * step))).toBeGreaterThan(measure(call(step)));
      // the library agrees with the wide set at the edge of every piece and just outside it
      const wide = call(2 * step);
      const within = (t: number) =>
        Math.abs(age(printed(t, 'female', sect)) - age(want)) <= 2 * step;
      for (const piece of wide) {
        for (const t of [piece.start, piece.end - 1000]) expect(within(t)).toBe(true);
        for (const t of [piece.start - 1000, piece.end]) expect(within(t)).toBe(false);
      }
    }
  });

  it('sect 1 cannot print a day other than 0, 10 or 20: the set is empty, and the margin can reach a step', () => {
    const segments = monthSegments(Date.UTC(1980, 0, 1), Date.UTC(1981, 0, 1));
    const call = (days: number, marginYunDays: number) =>
      yunAgeIntervals({
        segments,
        gender: 'male',
        sect: 1,
        years: 3,
        months: 2,
        days,
        marginYunDays,
      });
    expect(call(14, 0)).toEqual([]);
    expect(call(14, 3)).toEqual([]);
    expect(call(14, 4).length).toBeGreaterThan(0);
    expect(call(10, 0).length).toBeGreaterThan(0);
  });

  it('a cut edge reads the 节 from the library; a gap in the segments is not a 节', () => {
    const ms = Date.UTC(2001, 6, 20, 9, 41, 7);
    const want = printed(ms, 'male', 2);
    // Segments that start and stop in the middle of the month, and one hole in the middle of another: nothing is lost.
    const cut = monthSegments(ms - 3 * DAY, ms + 2 * DAY);
    expect(
      contains(
        yunAgeIntervals({ segments: cut, gender: 'male', sect: 2, ...want, marginYunDays: 0 }),
        ms,
      ),
    ).toBe(true);
    const holed = monthSegments(ms - 40 * DAY, ms + 40 * DAY, 3).filter(
      (s) => !(s.start >= ms + 5 * DAY && s.start < ms + 9 * DAY),
    );
    expect(
      contains(
        yunAgeIntervals({ segments: holed, gender: 'male', sect: 2, ...want, marginYunDays: 0 }),
        ms,
      ),
    ).toBe(true);
    expect(
      yunAgeIntervals({ segments: [], gender: 'male', sect: 2, ...want, marginYunDays: 0 }),
    ).toEqual([]);
  });

  it('refuses a negative or non-finite age or margin', () => {
    const base = {
      segments: [],
      gender: 'male' as const,
      sect: 1 as const,
      years: 1,
      months: 0,
      days: 0,
    };
    expect(() => yunAgeIntervals({ ...base, marginYunDays: -1 })).toThrow(RangeError);
    expect(() => yunAgeIntervals({ ...base, marginYunDays: Number.NaN })).toThrow(RangeError);
    expect(() => yunAgeIntervals({ ...base, years: -1, marginYunDays: 0 })).toThrow(RangeError);
  });
});

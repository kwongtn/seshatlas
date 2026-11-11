import { Lunar, LunarYear, Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { contains, measure } from '../interval/index.js';
import { intIn, mulberry32, oneOf } from '../testing/prng.js';
import type { TzSegment } from '../types.js';
import { lunarDateIntervals } from './lunar-date.js';

const DAY = 86_400_000;
const FAR = { from: Date.UTC(1800, 0, 1), to: Date.UTC(2200, 0, 1) };
const fixed = (offset_s: number): TzSegment[] => [{ ...FAR, offset_s }];
/** A zone whose offset steps by an hour at uneven moments, so local midnights fall next to folds and gaps. */
function stepped(base: number): TzSegment[] {
  const out: TzSegment[] = [];
  let from = Date.UTC(1890, 0, 1);
  for (let i = 0; from < FAR.to; i++) {
    const to = from + 150 * DAY + 3_600_000 * 7 * (i % 5) + 600_000 * i;
    out.push({ from, to, offset_s: base + (i % 2) * 3600 });
    from = to;
  }
  return out;
}
const ZONES: [string, TzSegment[]][] = [
  ['+08:00', fixed(28_800)],
  ['-05:00', fixed(-18_000)],
  ['+14:00', fixed(50_400)],
  ['-12:00', fixed(-43_200)],
];

/** The ground truth: the library's 农历 date of the LOCAL civil date of an instant. */
function lunarOfLocal(ms: number, segs: readonly TzSegment[]) {
  const seg = segs.find((s) => ms >= s.from && ms < s.to);
  if (!seg) throw new Error('no segment');
  const w = new Date(ms + seg.offset_s * 1000);
  const l = Solar.fromYmd(w.getUTCFullYear(), w.getUTCMonth() + 1, w.getUTCDate()).getLunar();
  return {
    year: l.getYear(),
    month: Math.abs(l.getMonth()),
    leap: l.getMonth() < 0,
    day: l.getDay(),
  };
}

describe('lunarDateIntervals against Lunar and Solar', () => {
  it('2,000 seeded dates, leap months included, are inside their own set (with and without the year and the leap flag)', () => {
    const next = mulberry32(2024);
    let leaps = 0;
    for (let i = 0; i < 2000; i++) {
      const [name, segs] = oneOf(next, ZONES);
      const ms =
        Date.UTC(1901, 0, 1) + intIn(next, 0, 129 * 365) * DAY + intIn(next, 0, 86_399) * 1000;
      const d = lunarOfLocal(ms, segs);
      if (d.leap) leaps++;
      const range = { start: ms - 40 * DAY, end: ms + 40 * DAY };
      const base = { range, segs, month: d.month, day: d.day, marginDays: 0 };
      expect(contains(lunarDateIntervals(base), ms), `${name} ${ms} ${JSON.stringify(d)}`).toBe(
        true,
      );
      if (i % 4 !== 0) continue;
      for (const extra of [{ year: d.year }, { leap: d.leap }, { year: d.year, leap: d.leap }])
        expect(
          contains(lunarDateIntervals({ ...base, ...extra }), ms),
          `${name} ${ms} ${JSON.stringify(d)}`,
        ).toBe(true);
      // the other leap flag, or another year, excludes this very instant
      expect(contains(lunarDateIntervals({ ...base, leap: !d.leap }), ms)).toBe(false);
      expect(contains(lunarDateIntervals({ ...base, year: d.year + 1 }), ms)).toBe(false);
    }
    expect(leaps).toBeGreaterThan(30); // the seed does reach 闰月
  }, 60_000);

  it('equals the library day by day: membership of seeded instants, in fixed and stepped zones', () => {
    const next = mulberry32(88);
    const zones: [string, TzSegment[]][] = [
      ...ZONES,
      ['stepped +01', stepped(3600)],
      ['stepped +08', stepped(28_800)],
    ];
    for (let i = 0; i < 24; i++) {
      const [name, segs] = zones[i % zones.length] as [string, TzSegment[]];
      const centre = Date.UTC(1901, 0, 1) + intIn(next, 0, 129 * 365) * DAY;
      const probe = lunarOfLocal(centre + intIn(next, 0, 59) * DAY, segs);
      const range = { start: centre, end: centre + 120 * DAY };
      const set = lunarDateIntervals({
        range,
        segs,
        month: probe.month,
        day: probe.day,
        marginDays: 0,
      });
      for (let k = 0; k < 400; k++) {
        const t = range.start + intIn(next, 0, 120 * DAY - 1);
        const d = lunarOfLocal(t, segs);
        expect(contains(set, t), `${name} ${t}`).toBe(
          d.month === probe.month && d.day === probe.day,
        );
      }
      // every edge of the set is a local midnight
      for (const piece of set)
        for (const t of [piece.start, piece.end]) {
          if (t === range.start || t === range.end) continue;
          const a = lunarOfLocal(t - 1, segs);
          const b = lunarOfLocal(t, segs);
          expect(a.day !== b.day || a.month !== b.month || a.leap !== b.leap).toBe(true);
        }
    }
  });

  it('a whole fixed-offset day is a 24 hour piece starting at the local midnight', () => {
    // 2024-02-10 is 正月初一 of 2024
    const range = { start: Date.UTC(2024, 0, 1), end: Date.UTC(2024, 11, 31) };
    const set = lunarDateIntervals({
      range,
      segs: fixed(28_800),
      month: 1,
      day: 1,
      leap: false,
      marginDays: 0,
    });
    expect(set).toEqual([
      { start: Date.UTC(2024, 1, 10) - 8 * 3_600_000, end: Date.UTC(2024, 1, 11) - 8 * 3_600_000 },
    ]);
  });

  it('knows the leap month: leap only, ordinary only, either', () => {
    const range = { start: Date.UTC(2023, 0, 1), end: Date.UTC(2024, 0, 1) };
    const call = (leap: boolean | undefined) =>
      lunarDateIntervals({
        range,
        segs: fixed(28_800),
        month: 2,
        day: 15,
        marginDays: 0,
        ...(leap === undefined ? {} : { leap }),
      });
    expect(LunarYear.fromYear(2023).getLeapMonth()).toBe(2);
    expect(measure(call(true))).toBe(DAY);
    expect(measure(call(false))).toBe(DAY);
    expect(measure(call(undefined))).toBe(2 * DAY);
    expect(call(true)[0]?.start).toBe(Date.UTC(2023, 3, 5) - 8 * 3_600_000); // 闰二月十五 is 2023-04-05
    // a year without that 闰月 or day: nothing
    expect(
      lunarDateIntervals({
        range,
        segs: fixed(28_800),
        month: 3,
        day: 1,
        leap: true,
        marginDays: 0,
      }),
    ).toEqual([]);
    expect(
      lunarDateIntervals({
        range,
        segs: fixed(28_800),
        month: 2,
        day: 30,
        leap: true,
        marginDays: 0,
      }),
    ).toEqual([]);
  });

  it('the year is the 农历 year: month 12 of 2023 falls in January or February 2024', () => {
    const range = { start: Date.UTC(2023, 0, 1), end: Date.UTC(2025, 0, 1) };
    const a = lunarDateIntervals({
      range,
      segs: fixed(28_800),
      month: 12,
      day: 10,
      year: 2023,
      marginDays: 0,
    });
    expect(a).toHaveLength(1);
    const s = Lunar.fromYmd(2023, 12, 10).getSolar();
    expect(a[0]?.start).toBe(Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay()) - 8 * 3_600_000);
    expect(s.getYear()).toBe(2024);
    expect(
      lunarDateIntervals({ range, segs: fixed(28_800), month: 12, day: 10, marginDays: 0 }),
    ).toHaveLength(2);
    expect(
      lunarDateIntervals({
        range,
        segs: fixed(28_800),
        month: 12,
        day: 10,
        year: 1999,
        marginDays: 0,
      }),
    ).toEqual([]);
  });

  it('a margin widens by whole days and is clipped to the range', () => {
    const range = { start: Date.UTC(2024, 0, 1), end: Date.UTC(2024, 11, 31) };
    const base = { range, segs: fixed(28_800), month: 1, day: 1, leap: false };
    const exact = lunarDateIntervals({ ...base, marginDays: 0 });
    const wide = lunarDateIntervals({ ...base, marginDays: 2 });
    expect(wide).toEqual([
      { start: (exact[0]?.start ?? 0) - 2 * DAY, end: (exact[0]?.end ?? 0) + 2 * DAY },
    ]);
    const edge = lunarDateIntervals({
      ...base,
      range: { start: Date.UTC(2024, 1, 9), end: Date.UTC(2024, 1, 12) },
      marginDays: 5,
    });
    expect(edge).toEqual([{ start: Date.UTC(2024, 1, 9), end: Date.UTC(2024, 1, 12) }]);
    // the date just outside the range counts: its margin reaches in
    const out = { ...base, range: { start: Date.UTC(2024, 1, 12), end: Date.UTC(2024, 1, 20) } };
    expect(lunarDateIntervals({ ...out, marginDays: 1 })).toEqual([]);
    expect(lunarDateIntervals({ ...out, marginDays: 2 })).toEqual([
      { start: Date.UTC(2024, 1, 12), end: Date.UTC(2024, 1, 12, 16) },
    ]);
  });

  it('no segments, an empty range or a bad margin', () => {
    const range = { start: Date.UTC(2024, 0, 1), end: Date.UTC(2024, 11, 31) };
    expect(lunarDateIntervals({ range, segs: [], month: 1, day: 1, marginDays: 0 })).toEqual([]);
    expect(
      lunarDateIntervals({
        range: { start: 5, end: 5 },
        segs: fixed(0),
        month: 1,
        day: 1,
        marginDays: 0,
      }),
    ).toEqual([]);
    expect(() =>
      lunarDateIntervals({ range, segs: fixed(0), month: 1, day: 1, marginDays: -1 }),
    ).toThrow(RangeError);
    expect(() =>
      lunarDateIntervals({ range, segs: fixed(0), month: 1, day: 1, marginDays: Number.NaN }),
    ).toThrow(RangeError);
  });
});

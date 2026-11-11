import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { baziFacts } from '../../providers/bazi.js';
import { toOffsetTimestamp } from '../../time.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import type { PillarSegment, SchoolConventions, TzSegment } from '../types.js';
import {
  fixedSegments,
  gzName,
  PLACES,
  type Place,
  referencePillars,
  SPAN,
  tzSegments,
} from './pillars.fixtures.js';
import { pillarSegments } from './segment.js';

const H = 3_600_000;
const DAY = 86_400_000;
const school = (
  late_zi_next_day: boolean,
  true_solar_time: boolean,
  year_divide: SchoolConventions['year_divide'] = 'lichun',
): SchoolConventions => ({ late_zi_next_day, true_solar_time, year_divide });

const names = (s: PillarSegment) => [s.year, s.month, s.day, s.hour].map(gzName);

/** The index of the segment holding `t` (binary search). */
function indexAt(walk: readonly PillarSegment[], t: number): number {
  let lo = 0;
  let hi = walk.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((walk[mid] as PillarSegment).start <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
const segmentAt = (walk: readonly PillarSegment[], t: number): PillarSegment =>
  walk[indexAt(walk, t)] as PillarSegment;

/** Every segment start inside [a, b), the segment edges a walk is checked at. */
function startsIn(walk: readonly PillarSegment[], a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = indexAt(walk, a); i < walk.length; i++) {
    const s = walk[i] as PillarSegment;
    if (s.start >= b) break;
    if (s.start >= a) out.push(s.start);
  }
  return out;
}

function structural(walk: readonly PillarSegment[], start: number, end: number) {
  expect(walk[0]?.start).toBe(start);
  expect(walk[walk.length - 1]?.end).toBe(end);
  let bad = 0;
  for (let i = 0; i < walk.length; i++) {
    const s = walk[i] as PillarSegment;
    if (!(s.end > s.start)) bad++;
    const next = walk[i + 1];
    if (next) {
      if (next.start !== s.end) bad++;
      if (
        next.year === s.year &&
        next.month === s.month &&
        next.day === s.day &&
        next.hour === s.hour
      )
        bad++; // two neighbours with the same four pillars should be one segment
    }
  }
  expect(bad).toBe(0);
}

/** The four pillars from `lunar-typescript` alone, on the UTC+8 clock (a fixed UTC+8 walk reads the same clock). */
function libPillars(t: number, late: boolean): string[] {
  const w = new Date(t + 8 * H);
  const l = Solar.fromYmdHms(
    w.getUTCFullYear(),
    w.getUTCMonth() + 1,
    w.getUTCDate(),
    w.getUTCHours(),
    w.getUTCMinutes(),
    w.getUTCSeconds(),
  ).getLunar();
  return [
    l.getYearInGanZhiExact(),
    l.getMonthInGanZhiExact(),
    late ? l.getDayInGanZhiExact() : l.getDayInGanZhiExact2(),
    l.getTimeInGanZhi(),
  ];
}

describe('pillarSegments: structure and the lunar library on UTC+8', () => {
  const range = { start: SPAN.start, end: SPAN.end };
  const segs = fixedSegments(range.start, range.end);

  for (const late of [true, false]) {
    it(`late_zi_next_day ${late}: every boundary and the second before it match the library (1900-2030)`, () => {
      const walk = pillarSegments({ range, segs, school: school(late, false) });
      structural(walk, range.start, range.end);
      const bad: string[] = [];
      for (const s of walk) {
        const mine = names(s).join();
        if (libPillars(s.start, late).join() !== mine) bad.push(`at ${s.start}`);
        if (s.start > range.start && libPillars(s.start - 1000, late).join() === mine)
          bad.push(`not a boundary at ${s.start}`);
        if (libPillars(s.end - 1000, late).join() !== mine) bad.push(`end ${s.end}`);
      }
      expect(bad.slice(0, 5)).toEqual([]);
    }, 120_000);
  }

  it('has a segment boundary at every 节 and at nothing finer than the 时辰 and the day', () => {
    const walk = pillarSegments({ range, segs, school: school(true, false) });
    const starts = new Set(walk.map((s) => s.start));
    const missing: string[] = [];
    for (let y = 1900; y <= 2030; y++) {
      const table = Solar.fromYmd(y, 6, 1).getLunar().getJieQiTable();
      for (const name of [
        '小寒',
        '立春',
        '惊蛰',
        '清明',
        '立夏',
        '芒种',
        '小暑',
        '立秋',
        '白露',
        '寒露',
        '立冬',
        '大雪',
      ]) {
        const s = table[name];
        if (!s) continue;
        const at =
          Date.UTC(
            s.getYear(),
            s.getMonth() - 1,
            s.getDay(),
            s.getHour(),
            s.getMinute(),
            s.getSecond(),
          ) -
          8 * H;
        if (!starts.has(at)) missing.push(`${y} ${name}`);
      }
    }
    expect(missing).toEqual([]);
    // 12 时辰 boundaries a day with 晚子时 (the midnight is not one), plus 12 节 a year, minus the 节 that fall on a 时辰 boundary
    const days = (range.end - range.start) / DAY;
    expect(walk.length).toBeGreaterThan(days * 12 + 1500);
    expect(walk.length).toBeLessThan(days * 12 + 1700);
  });

  it('a minute scan of a leap year finds no boundary the walk missed', () => {
    const a = Date.UTC(2023, 11, 31, 16);
    const b = Date.UTC(2024, 11, 31, 16);
    for (const late of [true, false]) {
      const walk = pillarSegments({
        range: { start: a, end: b },
        segs: fixedSegments(a, b),
        school: school(late, false),
      });
      let bad = 0;
      let i = 0;
      for (let t = a; t < b; t += 60_000) {
        while ((walk[i] as PillarSegment).end <= t) i++;
        if (names(walk[i] as PillarSegment).join() !== libPillars(t, late).join()) bad++;
      }
      expect(bad).toBe(0);
    }
  }, 60_000);
});

describe('pillarSegments: forced cases', () => {
  it('晚子时: 23:00 takes the next day with late_zi_next_day, else the midnight does; the 时柱 stem is the next day s either way', () => {
    const a = Date.UTC(2024, 5, 15, 4); // 2024-06-15T12:00+08:00
    const b = a + 2 * DAY;
    const at = (h: number, d = 15) => Date.UTC(2024, 5, d, h) - 8 * H;
    const late = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a, b),
      school: school(true, false),
    });
    const civil = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a, b),
      school: school(false, false),
    });
    const before = segmentAt(late, at(22, 15));
    const lateZi = segmentAt(late, at(23, 15));
    const afterMidnight = segmentAt(late, at(0, 16));
    expect(lateZi.start).toBe(at(23, 15));
    expect(lateZi.day).not.toBe(before.day);
    expect(afterMidnight).toBe(lateZi); // one stretch, 23:00 to 01:00
    expect(lateZi.end).toBe(at(1, 16));
    expect(lateZi.hour.branch).toBe(0);
    // the civil day: the 日柱 changes at midnight, the 时柱 does not
    const zi1 = segmentAt(civil, at(23, 15));
    const zi2 = segmentAt(civil, at(0, 16));
    expect(zi1.end).toBe(at(0, 16));
    expect(zi2.start).toBe(at(0, 16));
    expect(zi1.day).toBe(before.day);
    expect(zi2.day).toBe(lateZi.day);
    expect(zi1.hour).toBe(zi2.hour);
    expect(zi1.hour).toBe(lateZi.hour);
    expect(zi1.hour.stem).toBe(((zi2.day.stem % 5) * 2) % 10);
  });

  it('Kuala Lumpur 1981-12-31 23:30 (+07:30) to 1982-01-01 00:00 (+08:00): the walk follows the offset segments', () => {
    const kl = PLACES.kl as Place;
    const a = Date.UTC(1981, 11, 30);
    const b = Date.UTC(1982, 0, 3);
    const segs = tzSegments(kl.tz, a, b);
    expect(segs.length).toBe(2);
    for (const sc of [school(true, false), school(false, false)]) {
      const walk = pillarSegments({ range: { start: a, end: b }, segs, school: sc });
      structural(walk, a, b);
      let i = 0;
      let bad = 0;
      for (let t = a; t < b; t += 60_000) {
        while ((walk[i] as PillarSegment).end <= t) i++;
        if (names(walk[i] as PillarSegment).join() !== referencePillars(t, kl, sc).join()) bad++;
      }
      expect(bad).toBe(0);
    }
  }, 60_000);

  it('Shanghai summer 1988 (UTC+9) differs from the UTC+8 walk of the same instants', () => {
    const sh = PLACES.shanghai as Place;
    const a = Date.UTC(1988, 6, 1);
    const b = Date.UTC(1988, 6, 8);
    const segs = tzSegments(sh.tz, a, b);
    expect(segs).toEqual([{ from: a, to: b, offset_s: 32_400 }]);
    const nine = pillarSegments({
      range: { start: a, end: b },
      segs,
      school: school(false, false),
    });
    const eight = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a, b),
      school: school(false, false),
    });
    expect(nine[0]?.start).toBe(a);
    // the civil day (this school) turns at midnight on the UTC+9 clock, an hour before the UTC+8 midnight
    const midnight9 = Date.UTC(1988, 6, 2) - 9 * H;
    expect(segmentAt(nine, midnight9).start).toBe(midnight9);
    expect(segmentAt(nine, midnight9).day).not.toBe(segmentAt(nine, midnight9 - 1000).day);
    expect(segmentAt(eight, midnight9).day).toBe(segmentAt(eight, midnight9 - 1000).day);
  });

  it('a manual offset and a local mean time offset are just segments', () => {
    const a = Date.UTC(2000, 0, 1);
    const b = a + 3 * DAY;
    const lmt = Math.round(101.69 * 240); // 24,406 s
    const walk = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a, b, lmt),
      school: school(false, false),
    });
    const midnight = Date.UTC(2000, 0, 2) - lmt * 1000;
    expect(segmentAt(walk, midnight).start).toBe(midnight);
  });

  it('a range that starts or ends inside a stretch is clipped to the range', () => {
    const a = Date.UTC(2010, 5, 3, 7, 41, 9);
    const b = Date.UTC(2010, 5, 3, 7, 59, 31);
    const walk = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a - 1, b + 1),
      school: school(true, false),
    });
    expect(walk).toHaveLength(1);
    expect(walk[0]?.start).toBe(a);
    expect(walk[0]?.end).toBe(b);
    expect(names(walk[0] as PillarSegment)).toEqual(libPillars(a, true));
  });
});

describe('pillarSegments: refusals', () => {
  const sc = school(true, false);
  const a = Date.UTC(2000, 0, 1);
  const b = a + DAY;
  const ok = fixedSegments(a, b);
  it('refuses an empty range, missing or uncovering or broken segments, and true solar time without a longitude', () => {
    expect(() => pillarSegments({ range: { start: a, end: a }, segs: ok, school: sc })).toThrow(
      RangeError,
    );
    expect(() => pillarSegments({ range: { start: a, end: b }, segs: [], school: sc })).toThrow(
      RangeError,
    );
    expect(() =>
      pillarSegments({ range: { start: a, end: b }, segs: fixedSegments(a + 1, b), school: sc }),
    ).toThrow(RangeError);
    expect(() =>
      pillarSegments({ range: { start: a, end: b }, segs: fixedSegments(a, b - 1), school: sc }),
    ).toThrow(RangeError);
    const gap: TzSegment[] = [
      { from: a, to: a + 1000, offset_s: 0 },
      { from: a + 2000, to: b, offset_s: 0 },
    ];
    expect(() => pillarSegments({ range: { start: a, end: b }, segs: gap, school: sc })).toThrow(
      RangeError,
    );
    expect(() =>
      pillarSegments({ range: { start: a, end: b }, segs: ok, school: school(true, true) }),
    ).toThrow(/longitude/);
  });
  it('refuses a zone and a longitude that cannot be one place, and years before the Gregorian calendar', () => {
    expect(() =>
      pillarSegments({
        range: { start: a, end: b },
        segs: ok,
        school: school(true, true),
        lon: -120,
      }),
    ).toThrow(RangeError);
    const old = Date.UTC(1500, 0, 1);
    expect(() =>
      pillarSegments({
        range: { start: old, end: old + DAY },
        segs: fixedSegments(old, old + DAY),
        school: sc,
      }),
    ).toThrow(RangeError);
  });
});

/** (place, school, window) cells of the differential test: civil cells walk 1900-2030, true solar cells a quarter of it. */
interface Cell {
  place: string;
  school: SchoolConventions;
  from: number;
  to: number;
}
const year = (y: number) => Date.UTC(y, 0, 1);
const CELLS: Cell[] = [
  { place: 'kl', school: school(true, false), from: SPAN.start, to: SPAN.end },
  { place: 'kl', school: school(false, false), from: SPAN.start, to: SPAN.end },
  { place: 'kl', school: school(true, false, 'lunar_new_year'), from: SPAN.start, to: SPAN.end },
  { place: 'shanghai', school: school(false, false), from: SPAN.start, to: SPAN.end },
  { place: 'newyork', school: school(true, false), from: SPAN.start, to: SPAN.end },
  { place: 'london', school: school(false, false), from: SPAN.start, to: SPAN.end },
  {
    place: 'sydney',
    school: school(true, false, 'lunar_new_year'),
    from: SPAN.start,
    to: SPAN.end,
  },
  { place: 'tromso', school: school(false, false), from: SPAN.start, to: SPAN.end },
  { place: 'kl', school: school(true, true), from: year(1900), to: year(1930) },
  { place: 'kl', school: school(false, true, 'lunar_new_year'), from: year(1930), to: year(1960) },
  { place: 'newyork', school: school(false, true), from: year(1960), to: year(1990) },
  { place: 'kathmandu', school: school(true, true), from: year(1985), to: year(2015) },
  { place: 'london', school: school(true, true), from: year(2000), to: SPAN.end },
  { place: 'shanghai', school: school(true, true), from: year(1975), to: year(2005) },
];

describe('pillarSegments: differential against baziFacts', () => {
  it('matches baziFacts at 7,000 seeded instants, and the library at the boundaries around them, in 14 cells', () => {
    const next = mulberry32(2026);
    const bad: string[] = [];
    let instants = 0;
    let boundaries = 0;
    for (const cell of CELLS) {
      const place = PLACES[cell.place] as Place;
      const segs = tzSegments(place.tz, cell.from, cell.to);
      const walk = pillarSegments({
        range: { start: cell.from, end: cell.to },
        segs,
        school: cell.school,
        lon: place.lon,
      });
      structural(walk, cell.from, cell.to);
      const tag = `${place.name} ${JSON.stringify(cell.school)}`;
      for (let n = 0; n < 500; n++) {
        const t = cell.from + intIn(next, 0, (cell.to - cell.from) / 1000 - 1) * 1000;
        const seg = segmentAt(walk, t);
        const ts = toOffsetTimestamp(t, place.tz);
        const p = baziFacts(
          {
            occurred_at: ts,
            tz: place.tz,
            gender: 'male',
            birth: {
              datetime: ts,
              tz: place.tz,
              time_known: 'exact',
              location: { lat: place.lat, lon: place.lon },
            },
          },
          {
            late_zi_next_day: cell.school.late_zi_next_day,
            bazi_true_solar_time: cell.school.true_solar_time,
          },
        ).pillars;
        const theirs = [p.year.ganzhi, p.month.ganzhi, p.day.ganzhi, p.hour.ganzhi];
        // baziFacts has no 正月初一 year; the lunar provider's reading stands in for it (checked below against the same library calls)
        const ref = referencePillars(t, place, cell.school);
        if (cell.school.year_divide === 'lunar_new_year') theirs[0] = ref[0];
        else if (ref.join() !== theirs.join())
          bad.push(`${tag}: reference differs from baziFacts at ${t}`);
        instants++;
        if (names(seg).join() !== theirs.join())
          bad.push(`${tag}: ${t} ${names(seg)} vs ${theirs}`);
      }
      // every boundary of seeded windows (and of the days around each offset change), and the second before it
      const windows: [number, number][] = [];
      for (let n = 0; n < 30; n++) {
        const w =
          cell.from + intIn(next, 0, Math.floor((cell.to - cell.from - 6 * DAY) / DAY)) * DAY;
        windows.push([w, w + 6 * DAY]);
      }
      if (cell.school.true_solar_time === false)
        for (const s of segs.slice(1)) windows.push([s.from - 2 * DAY, s.from + 2 * DAY]);
      for (const [w0, w1] of windows) {
        for (const t of startsIn(walk, Math.max(w0, cell.from), Math.min(w1, cell.to))) {
          for (const at of t === cell.from ? [t] : [t, t - 1000]) {
            boundaries++;
            const seg = segmentAt(walk, at);
            if (names(seg).join() !== referencePillars(at, place, cell.school).join())
              bad.push(`${tag}: boundary ${t} (${at - t})`);
          }
        }
      }
    }
    expect(instants).toBeGreaterThanOrEqual(7000);
    expect(boundaries).toBeGreaterThan(10_000);
    expect(bad.slice(0, 8)).toEqual([]);
  }, 300_000);

  it('真太阳时: every boundary of ten years, and the second before it, against trueSolarShiftSeconds', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const [key, sc, a, b] of [
      ['kl', school(true, true), year(1990), year(2000)],
      ['newyork', school(false, true, 'lunar_new_year'), year(1995), year(2005)],
    ] as const) {
      const place = PLACES[key] as Place;
      const walk = pillarSegments({
        range: { start: a, end: b },
        segs: tzSegments(place.tz, a, b),
        school: sc,
        lon: place.lon,
      });
      for (const s of walk) {
        for (const at of s.start === a ? [s.start] : [s.start, s.start - 1000]) {
          checked++;
          if (names(segmentAt(walk, at)).join() !== referencePillars(at, place, sc).join())
            bad.push(`${key} ${s.start} (${at - s.start})`);
        }
      }
    }
    expect(checked).toBeGreaterThan(60_000);
    expect(bad.slice(0, 5)).toEqual([]);
  }, 300_000);
});

describe('pillarSegments: the plan 3.3 recurrence table', () => {
  it('reproduces the civil days per pillar combination of 1900-2030 (12 samples a day on UTC+8)', () => {
    const range = { start: SPAN.start, end: SPAN.end };
    const walk = pillarSegments({
      range,
      segs: fixedSegments(range.start, range.end),
      school: school(false, false),
    });
    const idx = (g: { stem: number; branch: number }) => {
      for (let k = g.stem; k < 60; k += 10) if (k % 12 === g.branch) return k;
      return -1;
    };
    const combos: Record<
      string,
      { size: number; key: (y: number, m: number, d: number, h: number) => number }
    > = {
      Y: { size: 60, key: (y) => y },
      M: { size: 60, key: (_y, m) => m },
      D: { size: 60, key: (_y, _m, d) => d },
      H: { size: 60, key: (_y, _m, _d, h) => h },
      YM: { size: 3600, key: (y, m) => y * 60 + m },
      YD: { size: 3600, key: (y, _m, d) => y * 60 + d },
      MD: { size: 3600, key: (_y, m, d) => m * 60 + d },
      YMD: { size: 216_000, key: (y, m, d) => (y * 60 + m) * 60 + d },
    };
    const last = new Map<string, Int32Array>();
    const count = new Map<string, Int32Array>();
    for (const [k, c] of Object.entries(combos)) {
      last.set(k, new Int32Array(c.size).fill(-1));
      count.set(k, new Int32Array(c.size));
    }
    let i = 0;
    let days = 0;
    for (let d0 = range.start; d0 < range.end; d0 += DAY) {
      days++;
      for (let k = 0; k < 12; k++) {
        const t = d0 - 8 * H + 30 * 60_000 + k * 2 * H; // 00:30, 02:30, ... 22:30 on the UTC+8 clock
        while ((walk[i] as PillarSegment).end <= t) i++;
        const s = walk[i] as PillarSegment;
        const y = idx(s.year);
        const m = idx(s.month);
        const d = idx(s.day);
        const h = idx(s.hour);
        for (const [name, c] of Object.entries(combos)) {
          const v = c.key(y, m, d, h);
          const l = last.get(name) as Int32Array;
          const n = count.get(name) as Int32Array;
          if (l[v] !== days) {
            l[v] = days;
            n[v] = (n[v] ?? 0) + 1;
          }
        }
      }
    }
    expect(days).toBe(47_847);
    const stat = (name: string) => {
      const xs = [...(count.get(name) as Int32Array)].filter((c) => c > 0).sort((p, q) => p - q);
      const mid = xs.length >> 1;
      const median =
        xs.length % 2 ? (xs[mid] as number) : ((xs[mid - 1] as number) + (xs[mid] as number)) / 2;
      return {
        n: xs.length,
        median: Math.round(median),
        max: xs[xs.length - 1] as number,
        multi: xs.filter((c) => c > 1).length,
      };
    };
    // plan 3.3: median (max) of civil days that fit; the plan counted with the same twelve samples a day
    expect(stat('Y')).toMatchObject({ median: 732, max: 1100 });
    expect(stat('M')).toMatchObject({ median: 822, max: 873 });
    expect(stat('D')).toMatchObject({ median: 797, max: 798 });
    expect(stat('H').median).toBe(9569);
    expect(stat('YM')).toMatchObject({ median: 63, max: 98 });
    expect(stat('YD')).toMatchObject({ median: 12, max: 19 });
    expect(stat('MD')).toMatchObject({ median: 14, max: 16 });
    expect(stat('YMD')).toMatchObject({ n: 34_878, median: 1, max: 3, multi: 14_104 });
  }, 60_000);
});

describe('pillarSegments: cost', () => {
  it('a 20-year walk is about 95,000 segments and far under the 5 us per segment budget (civil clock)', () => {
    const a = Date.UTC(2000, 0, 1);
    const b = Date.UTC(2020, 0, 1);
    const t0 = performance.now();
    const walk = pillarSegments({
      range: { start: a, end: b },
      segs: fixedSegments(a, b),
      school: school(false, false),
    });
    const ms = performance.now() - t0;
    expect(walk.length).toBeGreaterThan(94_000);
    expect(walk.length).toBeLessThan(96_000);
    expect((ms * 1000) / walk.length).toBeLessThan(5);
  });
});

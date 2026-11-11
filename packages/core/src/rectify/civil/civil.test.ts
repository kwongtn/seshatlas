import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { describe, expect, it } from 'vitest';
import { epochMs, toOffsetTimestamp, tzOffsetMinutes, zonedTimestamp } from '../../time.js';
import { contains, measure } from '../interval/index.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import type { CivilVariant, Interval, Place, TzSegment } from '../types.js';
import {
  buildTzSegments,
  clockIntervals,
  localToUtc,
  tzSetHash,
  utcToLocal,
  variantSegments,
  weekdayIntervals,
} from './index.js';

const SEC = 1000;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const utc = (s: string): number => Date.parse(s);

const place = (lon: number, tz = 'Asia/Kuala_Lumpur'): Place => ({
  id: 'p1',
  lat: 3,
  lon,
  tz,
});
const TZ_RULE: CivilVariant = { id: 'tz', kind: 'tz_rule' };

/** The zones and spans the brief names, plus a western DST zone and two half-hour ones. */
const CASES: { tz: string; from: string; to: string }[] = [
  { tz: 'Asia/Kuala_Lumpur', from: '1930-01-01T00:00:00Z', to: '1990-01-01T00:00:00Z' },
  { tz: 'Asia/Shanghai', from: '1940-01-01T00:00:00Z', to: '1992-01-01T00:00:00Z' },
  { tz: 'America/New_York', from: '2020-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
  { tz: 'Europe/London', from: '1968-01-01T00:00:00Z', to: '1975-01-01T00:00:00Z' },
  { tz: 'Australia/Lord_Howe', from: '2023-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
  { tz: 'America/St_Johns', from: '2023-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
];

/** `YYYY-MM-DDTHH:mm:ss` of the local wall clock at an instant, read from the production helper (whole seconds, post-1900 zones). */
const prodWall = (t: number, tz: string): string => toOffsetTimestamp(t, tz).slice(0, 19);
const secondOfDay = (wall: string): number =>
  Number(wall.slice(11, 13)) * 3600 + Number(wall.slice(14, 16)) * 60 + Number(wall.slice(17, 19));
const weekdayOf = (wall: string): number =>
  new Date(
    Date.UTC(Number(wall.slice(0, 4)), Number(wall.slice(5, 7)) - 1, Number(wall.slice(8, 10))),
  ).getUTCDay();

describe('buildTzSegments', () => {
  it('Kuala Lumpur: +07:30 until the turn of 1981/82, then +08:00 at 1981-12-31T16:00Z', () => {
    const segs = buildTzSegments(
      'Asia/Kuala_Lumpur',
      utc('1981-01-01T00:00:00Z'),
      utc('1983-01-01T00:00:00Z'),
    );
    expect(segs).toEqual([
      { from: utc('1981-01-01T00:00:00Z'), to: utc('1981-12-31T16:00:00Z'), offset_s: 27_000 },
      { from: utc('1981-12-31T16:00:00Z'), to: utc('1983-01-01T00:00:00Z'), offset_s: 28_800 },
    ]);
  });

  it('Shanghai 1986-91: China daylight time, 13 contiguous segments alternating +08:00 and +09:00', () => {
    const from = utc('1986-01-01T00:00:00Z');
    const to = utc('1992-01-01T00:00:00Z');
    const segs = buildTzSegments('Asia/Shanghai', from, to);
    expect(segs).toHaveLength(13);
    expect(segs.map((s) => s.offset_s)).toEqual(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (i % 2 === 0 ? 28_800 : 32_400)),
    );
    expect(segs[1]?.from).toBe(utc('1986-05-03T18:00:00Z')); // 1986-05-04 02:00 CST
    expect(segs[0]?.from).toBe(from);
    expect(segs.at(-1)?.to).toBe(to);
    for (let i = 1; i < segs.length; i++) expect(segs[i]?.from).toBe(segs[i - 1]?.to);
  });

  it('Shanghai before 1901 is local mean time, +08:05:43, to the second', () => {
    const segs = buildTzSegments(
      'Asia/Shanghai',
      utc('1895-01-01T00:00:00Z'),
      utc('1903-01-01T00:00:00Z'),
    );
    expect(segs).toEqual([
      { from: utc('1895-01-01T00:00:00Z'), to: utc('1900-12-31T15:54:17Z'), offset_s: 29_143 },
      { from: utc('1900-12-31T15:54:17Z'), to: utc('1903-01-01T00:00:00Z'), offset_s: 28_800 },
    ]);
    // time.ts rounds the same instant to whole minutes (486 = 8:06); the seconds are what this adds
    expect(tzOffsetMinutes('Asia/Shanghai', utc('1895-06-01T00:00:00Z'))).toBe(486);
    expect(utcToLocal(utc('1895-06-01T00:00:00Z'), segs)).toEqual({
      local: '1895-06-01T08:05:43',
      offset_s: 29_143,
    });
  });

  it('a western zone has a spring gap and an autumn fold, found to the whole second', () => {
    const segs = buildTzSegments(
      'America/New_York',
      utc('2024-01-01T00:00:00Z'),
      utc('2025-01-01T00:00:00Z'),
    );
    expect(segs.map((s) => [s.from, s.offset_s])).toEqual([
      [utc('2024-01-01T00:00:00Z'), -18_000],
      [utc('2024-03-10T07:00:00Z'), -14_400],
      [utc('2024-11-03T06:00:00Z'), -18_000],
    ]);
    // a window of two seconds around the change still splits exactly at it
    expect(
      buildTzSegments('America/New_York', utc('2024-03-10T06:59:59Z'), utc('2024-03-10T07:00:01Z')),
    ).toEqual([
      { from: utc('2024-03-10T06:59:59Z'), to: utc('2024-03-10T07:00:00Z'), offset_s: -18_000 },
      { from: utc('2024-03-10T07:00:00Z'), to: utc('2024-03-10T07:00:01Z'), offset_s: -14_400 },
    ]);
  });

  it('edge cases: one instant, an empty or reversed range, a change at the exclusive end, bad zones', () => {
    expect(buildTzSegments('UTC', 5, 6)).toEqual([{ from: 5, to: 6, offset_s: 0 }]);
    expect(buildTzSegments('UTC', 5, 5)).toEqual([]);
    expect(buildTzSegments('UTC', 6, 5)).toEqual([]);
    // the change at 07:00:00Z is not inside [.., 07:00:00Z)
    expect(
      buildTzSegments('America/New_York', utc('2024-03-10T00:00:00Z'), utc('2024-03-10T07:00:00Z')),
    ).toHaveLength(1);
    expect(() => buildTzSegments('Mars/Olympus', 0, DAY)).toThrow(RangeError);
    expect(() => buildTzSegments('+08:00', 0, DAY)).toThrow(RangeError);
  });

  for (const c of CASES) {
    it(`${c.tz} ${c.from.slice(0, 4)}-${c.to.slice(0, 4)}: contiguous, whole-second changes, offset equal to tzOffsetMinutes at seeded instants`, () => {
      const from = utc(c.from);
      const to = utc(c.to);
      const segs = buildTzSegments(c.tz, from, to);
      expect(segs[0]?.from).toBe(from);
      expect(segs.at(-1)?.to).toBe(to);
      for (let i = 1; i < segs.length; i++) {
        const a = segs[i - 1] as TzSegment;
        const b = segs[i] as TzSegment;
        expect(b.from).toBe(a.to);
        expect(a.offset_s).not.toBe(b.offset_s);
        expect(Number.isInteger(b.from / SEC)).toBe(true);
        // the production helper agrees on both sides of every change
        expect(tzOffsetMinutes(c.tz, b.from - SEC)).toBe(Math.round(a.offset_s / 60));
        expect(tzOffsetMinutes(c.tz, b.from)).toBe(Math.round(b.offset_s / 60));
      }
      const next = mulberry32(0x7a51);
      for (let i = 0; i < 400; i++) {
        const t = from + intIn(next, 0, to - from - 1);
        const s = segs.find((x) => t >= x.from && t < x.to) as TzSegment;
        expect(Math.round(s.offset_s / 60)).toBe(tzOffsetMinutes(c.tz, t));
      }
    });
  }
});

describe('utcToLocal and localToUtc against zonedTimestamp (gaps and folds)', () => {
  for (const c of CASES) {
    it(`${c.tz}: 0, 1 or 2 instants agree with zonedTimestamp around every change and at seeded times`, () => {
      const from = utc(c.from);
      const to = utc(c.to);
      const segs = buildTzSegments(c.tz, from, to);
      const walls: number[] = [];
      for (let i = 1; i < segs.length; i++) {
        const b = segs[i] as TzSegment;
        const centre = b.from + (segs[i - 1] as TzSegment).offset_s * SEC;
        for (let w = centre - 90 * MIN; w <= centre + 90 * MIN; w += MIN)
          walls.push(Math.floor(w / MIN) * MIN);
      }
      const next = mulberry32(0x31a7);
      for (let i = 0; i < 300; i++)
        walls.push(Math.floor((from + intIn(next, 0, to - from - 1)) / MIN) * MIN);
      let gaps = 0;
      let folds = 0;
      for (const w of walls) {
        const wall = new Date(w).toISOString().slice(0, 16);
        const got = localToUtc(w, segs);
        if (got.length === 0) {
          gaps++;
          expect(() => zonedTimestamp(wall, c.tz, 'reject'), wall).toThrow(RangeError);
        } else if (got.length === 1) {
          expect(epochMs(zonedTimestamp(wall, c.tz, 'reject')), wall).toBe(got[0]);
        } else {
          folds++;
          expect(got).toHaveLength(2);
          expect(epochMs(zonedTimestamp(wall, c.tz, 'earlier')), wall).toBe(got[0]);
          expect(epochMs(zonedTimestamp(wall, c.tz, 'later')), wall).toBe(got[1]);
        }
      }
      if (segs.length > 1) expect(gaps + folds).toBeGreaterThan(0); // the sweep did reach a gap or a fold
    });
  }

  it('Kuala Lumpur 1981/82 skipped half an hour: 23:30-23:59 on 1981-12-31 never happened', () => {
    const segs = buildTzSegments(
      'Asia/Kuala_Lumpur',
      utc('1981-01-01T00:00:00Z'),
      utc('1983-01-01T00:00:00Z'),
    );
    expect(localToUtc(utc('1981-12-31T23:29:00Z'), segs)).toHaveLength(1);
    expect(localToUtc(utc('1981-12-31T23:30:00Z'), segs)).toEqual([]);
    expect(localToUtc(utc('1981-12-31T23:59:59Z'), segs)).toEqual([]);
    expect(localToUtc(utc('1982-01-01T00:00:00Z'), segs)).toEqual([utc('1981-12-31T16:00:00Z')]);
  });

  it('a Shanghai autumn fold has two instants, an hour apart, and both read the same wall time', () => {
    const segs = buildTzSegments(
      'Asia/Shanghai',
      utc('1988-01-01T00:00:00Z'),
      utc('1989-01-01T00:00:00Z'),
    );
    const w = utc('1988-09-11T01:30:00Z'); // 1988-09-11 02:00 CDT -> 01:00 CST
    const got = localToUtc(w, segs);
    expect(got).toHaveLength(2);
    expect((got[1] ?? 0) - (got[0] ?? 0)).toBe(HOUR);
    for (const t of got) expect(utcToLocal(t, segs).local).toBe('1988-09-11T01:30:00');
  });

  it('property: localToUtc(utcToLocal(t)) contains t, also with milliseconds, near changes and before 1900', () => {
    const next = mulberry32(0x5eed);
    const sets = [
      ...CASES.map((c) => ({ tz: c.tz, from: utc(c.from), to: utc(c.to) })),
      { tz: 'Asia/Shanghai', from: utc('1880-01-01T00:00:00Z'), to: utc('1905-01-01T00:00:00Z') },
    ];
    for (const s of sets) {
      const segs = buildTzSegments(s.tz, s.from, s.to);
      const probes: number[] = [];
      for (let i = 0; i < 250; i++) probes.push(s.from + intIn(next, 0, s.to - s.from - 1));
      for (const b of segs.slice(1))
        for (const d of [-SEC, 0, SEC, 2 * HOUR - 1]) probes.push(b.from + d);
      for (const t of probes) {
        if (t < s.from || t >= s.to) continue;
        const { local, offset_s } = utcToLocal(t, segs);
        expect(localToUtc(Date.parse(`${local}Z`), segs), `${s.tz} ${t}`).toContain(t);
        expect(Date.parse(`${local}Z`)).toBe(t + offset_s * SEC);
      }
    }
  });

  it('the exclusive end of the last segment still reads a clock; beyond it is refused', () => {
    const segs = buildTzSegments('UTC', 0, DAY);
    expect(utcToLocal(DAY, segs).local).toBe('1970-01-02T00:00:00');
    expect(localToUtc(DAY, segs)).toEqual([DAY]);
    expect(() => utcToLocal(DAY + 1, segs)).toThrow(RangeError);
    expect(() => utcToLocal(-1, segs)).toThrow(RangeError);
    expect(() => utcToLocal(0, [])).toThrow(RangeError);
    expect(localToUtc(0, [])).toEqual([]);
  });
});

describe('variantSegments', () => {
  const range: Interval = { start: utc('1990-01-01T00:00:00Z'), end: utc('1990-02-01T00:00:00Z') };
  const given = buildTzSegments('Asia/Shanghai', range.start, range.end);

  it('tz_rule gives the segments as given (a copy)', () => {
    const got = variantSegments(TZ_RULE, place(121.47, 'Asia/Shanghai'), given, range);
    expect(got).toEqual(given);
    expect(got).not.toBe(given);
  });

  it('tz_rule with a place that has no segments is a caller bug, not an empty answer', () => {
    expect(() => variantSegments(TZ_RULE, place(100), [], range)).toThrow(RangeError);
  });

  it('place null gives one UTC+8 segment over the range, for tz_rule; manual_offset keeps its own', () => {
    expect(variantSegments(TZ_RULE, null, [], range)).toEqual([
      { from: range.start, to: range.end, offset_s: 28_800 },
    ]);
    expect(
      variantSegments({ id: 'm', kind: 'manual_offset', minutes: -210 }, null, [], range),
    ).toEqual([{ from: range.start, to: range.end, offset_s: -12_600 }]);
  });

  it('manual_offset is one segment of the typed minutes and ignores the place and the tz segments', () => {
    const v: CivilVariant = { id: 'm', kind: 'manual_offset', minutes: 330 };
    expect(variantSegments(v, place(80), given, range)).toEqual([
      { from: range.start, to: range.end, offset_s: 19_800 },
    ]);
  });

  it('lmt is longitude x 240 s, to a whole second, and needs a place', () => {
    const v: CivilVariant = { id: 'l', kind: 'lmt' };
    for (const lon of [105, 0, -0.1278, 101.6869, 180, -180, 121.4737])
      expect(variantSegments(v, place(lon), given, range)).toEqual([
        { from: range.start, to: range.end, offset_s: Math.round(lon * 240) },
      ]);
    expect(variantSegments(v, place(105), [], range)[0]?.offset_s).toBe(25_200); // 105 E is exactly +07:00
    expect(() => variantSegments(v, null, [], range)).toThrow(RangeError);
  });

  it('an lmt clock reads the sun: 12:00 at 105 E is 05:00Z', () => {
    const segs = variantSegments({ id: 'l', kind: 'lmt' }, place(105), [], range);
    const set = clockIntervals(range, segs, '12:00', '12:01', 0);
    expect(set[0]).toEqual({
      start: utc('1990-01-01T05:00:00Z'),
      end: utc('1990-01-01T05:01:00Z'),
    });
    expect(set).toHaveLength(31);
  });
});

describe('clockIntervals', () => {
  const day: Interval = { start: utc('2024-06-01T00:00:00Z'), end: utc('2024-06-03T00:00:00Z') };
  const plus8 = variantSegments({ id: 'm', kind: 'manual_offset', minutes: 480 }, null, [], day);

  it('a span is [from, to) of the local clock, once per day', () => {
    expect(clockIntervals(day, plus8, '09:00', '11:00', 0)).toEqual([
      { start: utc('2024-06-01T01:00:00Z'), end: utc('2024-06-01T03:00:00Z') },
      { start: utc('2024-06-02T01:00:00Z'), end: utc('2024-06-02T03:00:00Z') },
    ]);
  });

  it('no `to` is the one minute that starts at `from`', () => {
    expect(clockIntervals(day, plus8, '14:30', undefined, 0)[0]).toEqual({
      start: utc('2024-06-01T06:30:00Z'),
      end: utc('2024-06-01T06:31:00Z'),
    });
  });

  it('a span past midnight is one interval across local midnight; an equal pair is the whole range', () => {
    expect(clockIntervals(day, plus8, '22:00', '02:00', 0)).toEqual([
      { start: utc('2024-06-01T14:00:00Z'), end: utc('2024-06-01T18:00:00Z') }, // local midnight is 16:00Z
      { start: utc('2024-06-02T14:00:00Z'), end: utc('2024-06-02T18:00:00Z') },
    ]);
    expect(clockIntervals(day, plus8, '07:00', '07:00', 0)).toEqual([day]);
  });

  it('the margin is minutes on both sides, clipped to the range, and merges neighbours', () => {
    const set = clockIntervals(day, plus8, '09:00', '11:00', 30);
    expect(set[0]).toEqual({
      start: utc('2024-06-01T00:30:00Z'),
      end: utc('2024-06-01T03:30:00Z'),
    });
    const edge = clockIntervals(day, plus8, '08:10', '09:00', 30); // 00:10Z..01:00Z, widened to before the range start
    expect(edge[0]?.start).toBe(day.start);
    expect(clockIntervals(day, plus8, '09:00', '09:10', 720)).toEqual([
      { start: day.start, end: utc('2024-06-02T13:10:00Z') },
    ]); // 12 h each side: the two days run together
  });

  it('refuses a clock that is not HH:mm and a negative margin', () => {
    expect(() => clockIntervals(day, plus8, '25:00', undefined, 0)).toThrow(RangeError);
    expect(() => clockIntervals(day, plus8, '9:00', undefined, 0)).toThrow(RangeError);
    expect(() => clockIntervals(day, plus8, '09:00', '10:00', -1)).toThrow(RangeError);
  });

  it('a gap contributes nothing and a fold twice: New York 2024-03-10 02:30 and 2024-11-03 01:30', () => {
    const range: Interval = {
      start: utc('2024-01-01T00:00:00Z'),
      end: utc('2025-01-01T00:00:00Z'),
    };
    const segs = buildTzSegments('America/New_York', range.start, range.end);
    const gap = clockIntervals(range, segs, '02:30', undefined, 0);
    expect(contains(gap, utc('2024-03-10T06:30:00Z'))).toBe(false); // that instant reads 01:30
    expect(contains(gap, utc('2024-03-10T07:30:00Z'))).toBe(false); // and this one 03:30
    expect(contains(gap, utc('2024-03-09T07:30:00Z'))).toBe(true);
    expect(gap).toHaveLength(365); // 366 days, one without a 02:30
    const fold = clockIntervals(range, segs, '01:30', undefined, 0);
    expect(fold).toHaveLength(367); // 366 days, one with two
    expect(contains(fold, utc('2024-11-03T05:30:00Z'))).toBe(true); // 01:30 EDT
    expect(contains(fold, utc('2024-11-03T06:30:00Z'))).toBe(true); // 01:30 EST
    expect(measure(fold)).toBe(367 * MIN);
  });

  it('Kuala Lumpur 1981-12-31 23:45 never happened, 23:15 did', () => {
    const range: Interval = {
      start: utc('1981-12-30T00:00:00Z'),
      end: utc('1982-01-02T00:00:00Z'),
    };
    const segs = buildTzSegments('Asia/Kuala_Lumpur', range.start, range.end);
    expect(clockIntervals(range, segs, '23:45', undefined, 0)).toHaveLength(2); // the 30th and 1 January, not the 31st
    expect(clockIntervals(range, segs, '23:15', undefined, 0)).toHaveLength(3);
  });

  for (const c of CASES) {
    it(`${c.tz}: membership equals the production wall clock at seeded instants, incl. around changes`, () => {
      const range: Interval = { start: utc(c.from), end: utc(c.to) };
      const segs = buildTzSegments(c.tz, range.start, range.end);
      const next = mulberry32(0xc10c);
      const specs: [string, string | undefined][] = [
        ['09:00', '11:00'],
        ['22:30', '03:15'],
        ['02:30', undefined],
        ['01:30', '02:30'],
      ];
      const probes: number[] = [];
      for (let i = 0; i < 300; i++)
        probes.push(
          Math.floor((range.start + intIn(next, 0, range.end - range.start - 1)) / SEC) * SEC,
        );
      for (const b of segs.slice(1))
        for (let k = -90; k <= 90; k += 15) probes.push(b.from + k * MIN);
      for (const [from, to] of specs) {
        const set = clockIntervals(range, segs, from, to, 0);
        const a = secondOfDay(`2000-01-01T${from}:00`);
        const len =
          to === undefined ? 60 : ((secondOfDay(`2000-01-01T${to}:00`) - a + 86_399) % 86_400) + 1;
        for (const t of probes) {
          if (t < range.start || t >= range.end) continue;
          const s = secondOfDay(prodWall(t, c.tz));
          expect(contains(set, t), `${c.tz} ${from}-${to ?? ''} ${prodWall(t, c.tz)}`).toBe(
            (s - a + 86_400) % 86_400 < len,
          );
        }
      }
    });
  }
});

describe('weekdayIntervals', () => {
  it('Sunday of a manual +08:00 week', () => {
    const range: Interval = {
      start: utc('2024-06-02T00:00:00Z'),
      end: utc('2024-06-16T00:00:00Z'),
    }; // Sun .. Sun
    const segs = variantSegments({ id: 'm', kind: 'manual_offset', minutes: 480 }, null, [], range);
    expect(weekdayIntervals(range, segs, 0, 0)).toEqual([
      { start: range.start, end: utc('2024-06-02T16:00:00Z') }, // Sunday local ends 16:00Z; starts before the range
      { start: utc('2024-06-08T16:00:00Z'), end: utc('2024-06-09T16:00:00Z') },
      { start: utc('2024-06-15T16:00:00Z'), end: range.end },
    ]);
  });

  it('one day of margin admits the neighbours; a negative margin or weekday 7 is refused', () => {
    const range: Interval = {
      start: utc('2024-06-02T00:00:00Z'),
      end: utc('2024-06-16T00:00:00Z'),
    };
    const segs = variantSegments({ id: 'm', kind: 'manual_offset', minutes: 0 }, null, [], range);
    const tue = weekdayIntervals(range, segs, 2, 1);
    expect(tue[0]).toEqual({
      start: utc('2024-06-03T00:00:00Z'),
      end: utc('2024-06-06T00:00:00Z'),
    }); // Mon..Wed
    expect(() => weekdayIntervals(range, segs, 7, 0)).toThrow(RangeError);
    expect(() => weekdayIntervals(range, segs, 1, -1)).toThrow(RangeError);
  });

  for (const c of CASES) {
    it(`${c.tz}: the seven weekdays partition the range and each equals the production date at seeded instants`, () => {
      const range: Interval = { start: utc(c.from), end: utc(c.to) };
      const segs = buildTzSegments(c.tz, range.start, range.end);
      const sets = [0, 1, 2, 3, 4, 5, 6].map((w) => weekdayIntervals(range, segs, w, 0));
      expect(sets.reduce((n, s) => n + measure(s), 0)).toBe(range.end - range.start);
      const next = mulberry32(0xda75);
      const probes: number[] = [];
      for (let i = 0; i < 300; i++)
        probes.push(
          Math.floor((range.start + intIn(next, 0, range.end - range.start - 1)) / SEC) * SEC,
        );
      for (const b of segs.slice(1))
        for (let k = -26 * 60; k <= 26 * 60; k += 30) probes.push(b.from + k * MIN);
      for (const t of probes) {
        if (t < range.start || t >= range.end) continue;
        const w = weekdayOf(prodWall(t, c.tz));
        for (let d = 0; d < 7; d++)
          expect(contains(sets[d] ?? [], t), `${c.tz} ${prodWall(t, c.tz)}`).toBe(d === w);
      }
    });
  }
});

describe('tzSetHash', () => {
  const a: Record<string, TzSegment[]> = {
    p1: [{ from: 0, offset_s: 28_800, to: 1000 }], // keys already sorted, so JSON.stringify is the canonical form
    p2: [{ from: 0, offset_s: 0, to: 1000 }],
  };

  it('is the sha256 hex of the canonical JSON (keys sorted), whatever the key order', () => {
    const expected = bytesToHex(sha256(utf8ToBytes(JSON.stringify(a))));
    expect(tzSetHash(a)).toBe(expected);
    expect(tzSetHash({ p2: a.p2 as TzSegment[], p1: a.p1 as TzSegment[] })).toBe(expected);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes with an offset, a boundary or a place', () => {
    const base = tzSetHash(a);
    expect(tzSetHash({ ...a, p1: [{ from: 0, to: 1000, offset_s: 28_801 }] })).not.toBe(base);
    expect(tzSetHash({ ...a, p1: [{ from: 0, to: 1001, offset_s: 28_800 }] })).not.toBe(base);
    expect(tzSetHash({ p1: a.p1 as TzSegment[] })).not.toBe(base);
    expect(tzSetHash({})).toMatch(/^[0-9a-f]{64}$/);
  });
});

// MRE.0 B1: the seeded battery. Node only (it builds tz segments with the production `Intl` kernel and hands them to the cases as
// plain data, so the civil/pillar/calendar kernels are tested on the same offsets in every engine; the tz kernel itself is the one
// that reads each engine's own ICU). Seeded with mulberry32 (P1: no random source; e2e is outside the guard, so by review).
import { buildTzSegments } from '../../../packages/core/src/rectify/civil/index.js';
import { intIn, mulberry32, oneOf } from '../../../packages/core/src/rectify/testing/prng.js';
import { type BatteryCase, KERNELS, type Kernel } from './kernels.js';

export const BATTERY_SEED = 0x4d52_4530; // "MRE0"
export const CASES_PER_KERNEL = 500;
const DAY = 86_400_000;
const HOUR = 3_600_000;

/** (tz, lat, lon): zone and longitude belong together (真太阳时 needs it). */
const PLACES = [
  ['Asia/Kuala_Lumpur', 3.139, 101.687],
  ['Asia/Shanghai', 31.23, 121.47],
  ['Asia/Tokyo', 35.68, 139.69],
  ['Asia/Kolkata', 22.57, 88.36],
  ['Asia/Singapore', 1.35, 103.82],
  ['Europe/London', 51.5, -0.12],
  ['America/New_York', 40.71, -74.0],
  ['Australia/Sydney', -33.87, 151.21],
  ['America/Sao_Paulo', -23.55, -46.63],
  ['Asia/Hong_Kong', 22.32, 114.17],
] as const;

const ZONES = [
  ...PLACES.map((p) => p[0]),
  'Asia/Kathmandu',
  'Asia/Tehran',
  'Europe/Moscow',
  'Europe/Istanbul',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Argentina/Buenos_Aires',
  'America/St_Johns',
  'Australia/Lord_Howe',
  'Australia/Adelaide',
  'Pacific/Auckland',
  'Pacific/Chatham',
  'Pacific/Apia',
  'Asia/Taipei',
  'Asia/Manila',
  'Asia/Dhaka',
  'Asia/Karachi',
];

const SPAN_FROM = Date.UTC(1900, 0, 1);
const SPAN_TO = Date.UTC(2030, 11, 31);
const SECOND_PICKS = Math.floor((SPAN_TO - SPAN_FROM) / 1000);

type Next = () => number;
const instant = (n: Next, from = SPAN_FROM, to = SPAN_TO): number =>
  from + intIn(n, 0, Math.floor((to - from) / 1000)) * 1000;
const lat = (n: Next, max: number): number => Math.round((n() * 2 - 1) * max * 1000) / 1000;
const lon = (n: Next): number => Math.round((n() * 2 - 1) * 180 * 1000) / 1000;
const hhmm = (n: Next): string =>
  `${String(intIn(n, 0, 23)).padStart(2, '0')}:${String(intIn(n, 0, 59)).padStart(2, '0')}`;
/** Tz segments around a range, from the production kernel in Node. */
const segsAround = (tz: string, from: number, to: number) =>
  buildTzSegments(tz, from - 5 * DAY, to + 5 * DAY);

const make = (kernel: Kernel, i: number, n: Next): BatteryCase => {
  const id = `${kernel}-${i}`;
  switch (kernel) {
    case 'interval': {
      const raw = (): { start: number; end: number }[] =>
        Array.from({ length: intIn(n, 0, 8) }, () => {
          const start = intIn(n, 0, 2000) * HOUR;
          return { start, end: start + intIn(n, 1, 300) * HOUR };
        });
      const w0 = intIn(n, 0, 500) * HOUR;
      return {
        id,
        op: 'algebra',
        args: {
          a: raw(),
          b: raw(),
          within: { start: w0, end: w0 + intIn(n, 1, 2500) * HOUR },
          widenMs: intIn(n, 0, 40) * HOUR + intIn(n, 0, 999),
          t: intIn(n, 0, 2300) * HOUR,
        },
      };
    }
    case 'sun': {
      const polar = n() < 0.15;
      const la = polar ? (n() < 0.5 ? 1 : -1) * (66 + n() * 12) : lat(n, 62);
      const day = Date.UTC(1900, 0, 1) + intIn(n, 0, SECOND_PICKS / 86_400 - 1) * DAY;
      if (i % 2 === 0) return { id, op: 'rise', args: { lat: la, lon: lon(n), day } };
      const start = day + intIn(n, 0, 86_399) * 1000;
      return {
        id,
        op: 'state',
        args: {
          lat: la,
          lon: lon(n),
          range: { start, end: start + 36 * HOUR },
          state: oneOf(n, ['dark', 'light', 'dawn_or_dusk']),
          dark: -6,
          light: -0.833,
          marginMin: oneOf(n, [0, 0, 10, 30]),
        },
      };
    }
    case 'tz': {
      const from = Date.UTC(1900 + intIn(n, 0, 126), 0, 1);
      return { id, op: 'segments', args: { tz: oneOf(n, ZONES), from, to: from + 4 * 365 * DAY } };
    }
    case 'civil': {
      const [tz, la, lo] = oneOf(n, PLACES);
      const start = Date.UTC(1900 + intIn(n, 0, 129), intIn(n, 0, 11), intIn(n, 1, 28));
      const range = { start, end: start + 400 * DAY };
      const pts = (k: number) =>
        Array.from({ length: k }, () => instant(n, range.start, range.end));
      return {
        id,
        op: 'arith',
        args: {
          tz,
          lat: la,
          lon: lo,
          range,
          segs: segsAround(tz, range.start, range.end),
          utc: pts(3),
          local: pts(3).map((t) => t + intIn(n, -90, 90) * 60_000),
          from: hhmm(n),
          to: n() < 0.8 ? hhmm(n) : undefined,
          marginMin: oneOf(n, [0, 5, 30]),
          weekday: intIn(n, 0, 6),
          marginDays: oneOf(n, [0, 1]),
          manual: intIn(n, -12, 14) * 60,
        },
      };
    }
    case 'pillars': {
      const [tz, , lo] = oneOf(n, PLACES);
      const start = instant(n, Date.UTC(1901, 0, 1), Date.UTC(2029, 11, 1));
      const range = { start, end: start + 3 * DAY };
      return {
        id,
        op: 'segments',
        args: {
          range,
          segs: segsAround(tz, range.start, range.end),
          lon: lo,
          school: {
            late_zi_next_day: n() < 0.5,
            true_solar_time: n() < 0.4,
            year_divide: oneOf(n, ['lichun', 'lunar_new_year']),
          },
          marginDays: oneOf(n, [0, 1]),
          marginMin: oneOf(n, [0, 15]),
          branches: [intIn(n, 0, 11), intIn(n, 0, 11)]
            .sort((x, y) => x - y)
            .filter((b, k, all) => all.indexOf(b) === k),
        },
      };
    }
    case 'calendar': {
      if (i % 2 === 0) {
        const [tz] = oneOf(n, PLACES);
        const start = Date.UTC(1901 + intIn(n, 0, 126), intIn(n, 0, 11), 1);
        const range = { start, end: start + 3 * 365 * DAY };
        return {
          id,
          op: 'lunar',
          args: {
            range,
            segs: segsAround(tz, range.start, range.end),
            month: intIn(n, 1, 12),
            day: intIn(n, 1, 30),
            marginDays: oneOf(n, [0, 1, 2]),
            leap: n() < 0.2 ? oneOf(n, [true, false]) : undefined,
            year: n() < 0.4 ? new Date(start).getUTCFullYear() + intIn(n, 0, 2) : undefined,
          },
        };
      }
      const birth = instant(n, Date.UTC(1901, 0, 1), Date.UTC(2029, 0, 1));
      const range = { start: birth - 45 * DAY, end: birth + 45 * DAY };
      return {
        id,
        op: 'yun',
        args: {
          range,
          segs: [{ from: range.start - DAY, to: range.end + DAY, offset_s: 28_800 }],
          school: { late_zi_next_day: n() < 0.5, true_solar_time: false, year_divide: 'lichun' },
          gender: oneOf(n, ['female', 'male']),
          sect: oneOf(n, [1, 2]),
          years: intIn(n, 0, 10),
          months: intIn(n, 0, 11),
          days: intIn(n, 0, 29),
          marginYunDays: oneOf(n, [0, 1, 10]),
        },
      };
    }
    case 'angles_deg':
      return i % 2 === 0
        ? { id, op: 'gmst', args: { t: instant(n) } }
        : { id, op: 'ascmc', args: { t: instant(n), lat: lat(n, 75), lon: lon(n) } };
    case 'angles_edges': {
      const start = instant(n, Date.UTC(1901, 0, 1), Date.UTC(2029, 11, 1));
      const sign = intIn(n, 0, 11);
      const marginDeg = oneOf(n, [0, 0, 1, 3]);
      if (i % 3 === 0)
        return {
          id,
          op: 'moon',
          args: { sign, range: { start, end: start + 40 * DAY }, marginDeg },
        };
      return {
        id,
        op: i % 3 === 1 ? 'asc' : 'mc',
        args: {
          sign,
          lat: lat(n, 66),
          lon: lon(n),
          range: { start, end: start + 3 * DAY },
          marginDeg,
        },
      };
    }
    case 'ziwei': {
      const t = instant(n, Date.UTC(1901, 0, 3), Date.UTC(2029, 0, 1));
      const d = new Date(t + 8 * HOUR); // Shanghai wall date, then a wall hour of our own
      const p2 = (x: number) => String(x).padStart(2, '0');
      const datetime = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(intIn(n, 0, 22))}:${p2(intIn(n, 0, 59))}:00+08:00`;
      return { id, op: 'chart', args: { datetime, gender: oneOf(n, ['female', 'male']) } };
    }
  }
};

export type Battery = Record<Kernel, BatteryCase[]>;

/** The whole battery: the same seed always gives the same cases (tested). */
export function buildBattery(perKernel = CASES_PER_KERNEL): Battery {
  const out = {} as Battery;
  KERNELS.forEach((kernel, k) => {
    const n = mulberry32(BATTERY_SEED + k);
    out[kernel] = Array.from({ length: perKernel }, (_, i) => make(kernel, i, n));
  });
  return out;
}

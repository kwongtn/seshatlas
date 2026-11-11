// MRE.0 B1: what one battery case runs. Isomorphic by design: Node (the golden results) and the browser worker bundle import this
// same file, so a difference between the two is the engine's, not the harness's. The kernels are imported by path from core
// (e2e is outside the package graph); `iztro` only through the lazy `ziweiFacts` import, so it lands in a lazy chunk.

import {
  ascMc,
  gmstDeg,
  moonSignIntervals,
  signIntervals,
} from '../../../packages/core/src/rectify/angles/index.js';
import {
  lunarDateIntervals,
  yunAgeIntervals,
} from '../../../packages/core/src/rectify/calendar/index.js';
import {
  buildTzSegments,
  clockIntervals,
  localToUtc,
  tzSetHash,
  utcToLocal,
  variantSegments,
  weekdayIntervals,
} from '../../../packages/core/src/rectify/civil/index.js';
import { canonicalJson, sha256Hex } from '../../../packages/core/src/rectify/engine/hash.js';
import {
  complement,
  contains,
  intersect,
  measure,
  normalize,
  subtract,
  union,
  widen,
} from '../../../packages/core/src/rectify/interval/index.js';
import {
  hourBranchIntervals,
  pillarIntervals,
  pillarSegments,
  zodiacIntervals,
} from '../../../packages/core/src/rectify/pillars/index.js';
import { sunriseSunset, sunStateIntervals } from '../../../packages/core/src/rectify/sun/index.js';
import type {
  Place,
  SchoolConventions,
  TzSegment,
} from '../../../packages/core/src/rectify/types.js';

export const KERNELS = [
  'interval',
  'sun',
  'tz',
  'civil',
  'pillars',
  'calendar',
  'angles_deg',
  'angles_edges',
  'ziwei',
] as const;
export type Kernel = (typeof KERNELS)[number];

/** Allowed difference between engines per kernel (contract 4.5): whole-second boundaries exact, root-found edges 1000 ms, degrees 1e-6. */
export const TOLERANCE: Readonly<Record<Kernel, number>> = {
  interval: 0,
  sun: 1000,
  tz: 0,
  civil: 0,
  pillars: 0,
  calendar: 0,
  angles_deg: 1e-6,
  angles_edges: 1000,
  ziwei: 0,
};

export interface BatteryCase {
  readonly id: string;
  readonly op: string;
  readonly args: Record<string, unknown>;
}

// biome-ignore lint/suspicious/noExplicitAny: the args are the JSON cases.ts wrote for this kernel; nine shapes typed twice would buy nothing
type A = Record<string, any>;

const place = (lat: number, lon: number, tz: string): Place => ({ id: 'p1', lat, lon, tz });

/** One case to its JSON-clean result. A throw is a result too (`{ error }`): an engine that throws where Node does not is a finding. */
export async function runCase(kernel: Kernel, c: BatteryCase): Promise<unknown> {
  try {
    return await run(kernel, c.op, c.args as A);
  } catch (e) {
    return {
      error: e instanceof Error ? e.name : 'unknown',
      message: e instanceof Error ? e.message.slice(0, 200) : '',
    };
  }
}

async function run(kernel: Kernel, op: string, a: A): Promise<unknown> {
  switch (kernel) {
    case 'interval': {
      const x = normalize(a.a);
      const y = normalize(a.b);
      return {
        x,
        u: union(x, y),
        i: intersect(x, y),
        s: subtract(x, y),
        c: complement(x, a.within),
        w: widen(x, a.widenMs),
        m: measure(x),
        h: contains(x, a.t),
      };
    }
    case 'sun':
      return op === 'rise'
        ? sunriseSunset(a.lat, a.lon, a.day)
        : sunStateIntervals({
            lat: a.lat,
            lon: a.lon,
            range: a.range,
            state: a.state,
            dark_below_deg: a.dark,
            light_above_deg: a.light,
            marginMin: a.marginMin,
          });
    case 'tz': {
      const segs = buildTzSegments(a.tz, a.from, a.to);
      return { segs, selfConsistent: segsAgreeWithIntl(a.tz, segs) };
    }
    case 'civil': {
      const segs = a.segs as TzSegment[];
      const p = place(a.lat, a.lon, a.tz);
      return {
        u2l: (a.utc as number[]).map((t) => utcToLocal(t, segs)),
        l2u: (a.local as number[]).map((l) => localToUtc(l, segs)),
        clock: clockIntervals(a.range, segs, a.from, a.to, a.marginMin),
        weekday: weekdayIntervals(a.range, segs, a.weekday, a.marginDays),
        lmt: variantSegments({ id: 'v1', kind: 'lmt' }, p, segs, a.range),
        manual: variantSegments(
          { id: 'v2', kind: 'manual_offset', minutes: a.manual },
          p,
          segs,
          a.range,
        ),
        rule: variantSegments({ id: 'v3', kind: 'tz_rule' }, p, segs, a.range),
        noPlace: variantSegments({ id: 'v3', kind: 'tz_rule' }, null, [], a.range),
        hash: tzSetHash({ p1: segs }),
      };
    }
    case 'pillars': {
      const segments = pillarSegments({
        range: a.range,
        segs: a.segs,
        school: a.school as SchoolConventions,
        lon: a.lon,
      });
      const first = segments[0];
      if (!first) return { segments };
      return {
        segments,
        year: pillarIntervals(segments, 'year', first.year, a.marginDays),
        month: pillarIntervals(segments, 'month', first.month, a.marginDays),
        day: pillarIntervals(segments, 'day', first.day, a.marginDays),
        hour: pillarIntervals(segments, 'hour', first.hour, a.marginDays),
        branches: hourBranchIntervals(segments, a.branches, a.marginMin),
        zodiac: zodiacIntervals(segments, first.year.branch, a.marginDays),
      };
    }
    case 'calendar':
      if (op === 'lunar')
        return lunarDateIntervals({
          range: a.range,
          segs: a.segs,
          month: a.month,
          day: a.day,
          marginDays: a.marginDays,
          ...(a.leap === undefined ? {} : { leap: a.leap }),
          ...(a.year === undefined ? {} : { year: a.year }),
        });
      return yunAgeIntervals({
        segments: pillarSegments({ range: a.range, segs: a.segs, school: a.school }),
        gender: a.gender,
        sect: a.sect,
        years: a.years,
        months: a.months,
        days: a.days,
        marginYunDays: a.marginYunDays,
      });
    case 'angles_deg':
      return op === 'gmst' ? { gmst: gmstDeg(a.t) } : ascMc(a.t, a.lat, a.lon);
    case 'angles_edges':
      return op === 'moon'
        ? moonSignIntervals({ sign: a.sign, range: a.range, marginDeg: a.marginDeg })
        : signIntervals({
            body: op as 'asc' | 'mc',
            sign: a.sign,
            lat: a.lat,
            lon: a.lon,
            range: a.range,
            marginDeg: a.marginDeg,
          });
    case 'ziwei':
      return ziwei(a);
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
/** The offset the running engine's own `Intl` reports for a zone at an instant (the harness may use Intl; only `rectify/` may not). */
function offsetAt(tz: string, ms: number): number {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(ms)))
    if (x.type !== 'literal') p[x.type] = Number(x.value);
  return Math.round(
    (Date.UTC(
      p.year as number,
      (p.month as number) - 1,
      p.day as number,
      p.hour as number,
      p.minute as number,
      p.second as number,
    ) -
      ms) /
      1000,
  );
}
/** True when every segment's first second and last second read as the segment's offset in THIS engine: the kernel agrees with its own ICU data. */
function segsAgreeWithIntl(tz: string, segs: readonly TzSegment[]): boolean {
  return segs.every(
    (s) => offsetAt(tz, s.from) === s.offset_s && offsetAt(tz, s.to - 1000) === s.offset_s,
  );
}

/** One 紫微 chart by the production provider (lazy: its chunk holds `iztro`); the payload is hashed, the readable parts kept for the report. */
export async function ziwei(a: A): Promise<unknown> {
  const { ziweiFacts } = await import('../../../packages/core/src/providers/ziwei.js');
  const p = await ziweiFacts(
    {
      occurred_at: '2024-06-15T10:00:00+08:00',
      tz: 'Asia/Shanghai',
      birth: { datetime: a.datetime, tz: 'Asia/Shanghai', time_known: 'exact' },
      gender: a.gender,
    },
    {},
  );
  return {
    chineseDate: p.astrolabe.chineseDate,
    soul: p.astrolabe.soul,
    body: p.astrolabe.body,
    hash: sha256Hex(canonicalJson(p)),
  };
}

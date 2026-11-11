// Test fixtures of the pillar segmenter: offset segments from the production time helper (what K1 will produce from Intl) and a
// reference reading of the pillars that follows `baziFacts` / the lunar provider call for call. TEST CODE, not exported from the package.
import { wallOfMs } from '../../providers/bazi.js';
import { lunarOf } from '../../providers/lunar.js';
import { chinaWall, utcMs, wallParts } from '../../providers/wall.js';
import { trueSolarShiftSeconds } from '../../providers/ziwei.js';
import { toOffsetTimestamp, tzOffsetMinutes } from '../../time.js';
import type { GanZhi, SchoolConventions, TzSegment } from '../types.js';

export const STEMS = '甲乙丙丁戊己庚辛壬癸';
export const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
export const gzName = (g: GanZhi): string => `${STEMS[g.stem]}${BRANCHES[g.branch]}`;

export interface Place {
  name: string;
  tz: string;
  lat: number;
  lon: number;
}

export const PLACES: Record<string, Place> = {
  kl: { name: 'Kuala Lumpur', tz: 'Asia/Kuala_Lumpur', lat: 3.14, lon: 101.69 },
  shanghai: { name: 'Shanghai', tz: 'Asia/Shanghai', lat: 31.23, lon: 121.47 },
  newyork: { name: 'New York', tz: 'America/New_York', lat: 40.71, lon: -74.0 },
  london: { name: 'London', tz: 'Europe/London', lat: 51.5, lon: -0.13 },
  sydney: { name: 'Sydney', tz: 'Australia/Sydney', lat: -33.87, lon: 151.21 },
  kathmandu: { name: 'Kathmandu', tz: 'Asia/Kathmandu', lat: 27.7, lon: 85.32 },
  tromso: { name: 'Tromso', tz: 'Europe/Oslo', lat: 69.65, lon: 18.96 },
};

export const SPAN: { start: number; end: number } = {
  start: Date.UTC(1900, 0, 1),
  end: Date.UTC(2031, 0, 1),
};

const segCache = new Map<string, TzSegment[]>();

/** The offset segments of `tz` over [from, to): a daily scan of `tzOffsetMinutes`, each change bisected to the whole second. */
export function tzSegments(tz: string, from: number, to: number): TzSegment[] {
  const key = `${tz}|${from}|${to}`;
  const hit = segCache.get(key);
  if (hit) return hit;
  const off = (t: number) => tzOffsetMinutes(tz, t) * 60;
  const out: TzSegment[] = [];
  let start = from;
  let cur = off(from);
  for (let t = from + 86_400_000; t < to + 86_400_000; t += 86_400_000) {
    const here = Math.min(t, to);
    const o = off(here);
    if (o === cur) continue;
    let lo = here - 86_400_000;
    let hi = here;
    while (hi - lo > 1000) {
      const mid = lo + Math.floor((hi - lo) / 2000) * 1000;
      if (off(mid) === cur) lo = mid;
      else hi = mid;
    }
    out.push({ from: start, to: hi, offset_s: cur });
    start = hi;
    cur = o;
  }
  out.push({ from: start, to, offset_s: cur });
  segCache.set(key, out);
  return out;
}

/** A fixed UTC+8 clock over [from, to): the clock the 年柱 and 月柱 are read on. */
export const fixedSegments = (from: number, to: number, offset_s = 28_800): TzSegment[] => [
  { from, to, offset_s },
];

/** The four pillars at instant `t` as `baziFacts` and the lunar provider read them (名称 strings), for the school and place. */
export function referencePillars(
  t: number,
  place: Place,
  school: SchoolConventions,
): [string, string, string, string] {
  const ts = toOffsetTimestamp(t, place.tz);
  const w = wallParts(ts, place.tz);
  let used = w;
  if (school.true_solar_time) {
    const shift = trueSolarShiftSeconds(t, place.lon, w.h + w.mi / 60 + w.s / 3600);
    used = wallOfMs(utcMs(w) + shift * 1000);
  }
  const local = lunarOf(used);
  const china = lunarOf(chinaWall(ts));
  return [
    school.year_divide === 'lichun' ? china.getYearInGanZhiExact() : local.getYearInGanZhi(),
    china.getMonthInGanZhiExact(),
    school.late_zi_next_day ? local.getDayInGanZhiExact() : local.getDayInGanZhiExact2(),
    local.getTimeInGanZhi(),
  ];
}

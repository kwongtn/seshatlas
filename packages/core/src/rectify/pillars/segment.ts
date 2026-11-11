// Pillar segmenter (docs/handoffs/mre-contracts.md section 3, brief K2a). The 八字 pillars are piecewise constant on the instant axis: they
// change only at the day boundary, at each 时辰 boundary and at a 节, so one walk is a list of segments, not a grid of samples. Pure: no
// clock, no Node-only import, no Intl (the offsets come in as `segs`). Mirrors `baziFacts` (providers/bazi.ts) and the lunar provider:
//   - 年柱 and 月柱 read the instant against the 节 on the UTC+8 clock the library computes them on (`year_divide: lichun`), or the 年柱
//     is the 农历 year of the clock the day reads (`lunar_new_year`, from 正月初一 0:00; the 月柱 stays on the 节);
//   - 日柱 and 时柱 read the "used" clock: the civil clock of the offset in force, or 真太阳时 (apparent solar time at `lon`, the same
//     arithmetic as `trueSolarShiftSeconds`); 23:00-23:59 takes the next day's 日柱 only with `late_zi_next_day`, its 时柱 stem is
//     always the next day's (五鼠遁 on a continuous cycle).
// Instants are whole seconds (a boundary is the first whole second of the new pillar; a sub-second instant belongs to its second).
import { Body, HourAngle, Observer } from 'astronomy-engine';
import { Lunar, LunarUtil, LunarYear, Solar } from 'lunar-typescript';
import type { GanZhi, Interval, PillarSegment, SchoolConventions, TzSegment } from '../types.js';

const H = 3_600_000;
const DAY = 86_400_000;
const CHINA_MS = 8 * H;
/** floor(JD at noon) - 11 is the library's day index (甲子 = 0 mod 60); JD at noon of 1970-01-01 is 2440588. */
const DAY_PILLAR_BASE = 2_440_577;
/** |apparent solar time - UTC - longitude| stays under about 16.5 minutes (the equation of time); more means zone and longitude disagree. */
const SOLAR_SLACK_MS = 20 * 60_000;

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** The 60 干支, shared by every segment (compared by identity inside this file). Index 0 = 甲子. */
const GZ: readonly GanZhi[] = Array.from({ length: 60 }, (_, k) =>
  Object.freeze({ stem: k % 10, branch: k % 12 }),
);
/** (stem, branch) of the same parity to the shared 干支. */
const GZ_PAIR: GanZhi[] = [];
for (const g of GZ) GZ_PAIR[g.stem * 12 + g.branch] = g;

interface Jie {
  readonly at: number;
  /** 年柱 and 月柱 from this 节 on, as indexes into the 60-cycle. */
  readonly year: number;
  readonly month: number;
}

const jieCache = new Map<number, readonly Jie[]>();

/** The 12 节 (not the 中气) of Gregorian year `y`, with the pillars the library gives from each. */
function jieOfYear(y: number): readonly Jie[] {
  const hit = jieCache.get(y);
  if (hit) return hit;
  const days = LunarYear.fromYear(y).getJieQiJulianDays();
  const out: Jie[] = [];
  // Index 2, 4, ..., 24 of the table: 小寒 立春 惊蛰 清明 立夏 芒种 小暑 立秋 白露 寒露 立冬 大雪 of year y.
  for (let i = 2; i <= 24; i += 2) {
    const s = Solar.fromJulianDay(days[i] as number);
    const l = s.getLunar();
    out.push({
      at:
        Date.UTC(
          s.getYear(),
          s.getMonth() - 1,
          s.getDay(),
          s.getHour(),
          s.getMinute(),
          s.getSecond(),
        ) - CHINA_MS,
      year: LunarUtil.getJiaZiIndex(l.getYearInGanZhiExact()),
      month: LunarUtil.getJiaZiIndex(l.getMonthInGanZhiExact()),
    });
  }
  jieCache.set(y, out);
  return out;
}

const newYearCache = new Map<number, number>();

/** The civil day number (days since 1970-01-01) of 正月初一 of 农历 year `y`. */
function newYearDay(y: number): number {
  const hit = newYearCache.get(y);
  if (hit !== undefined) return hit;
  const s = Lunar.fromYmd(y, 1, 1).getSolar();
  const n = Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay()) / DAY;
  newYearCache.set(y, n);
  return n;
}

/** The offset in force at `t`: the last segment starting at or before it (the first one before the coverage). */
function offsetAt(segs: readonly TzSegment[], t: number): number {
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((segs[mid] as TzSegment).from <= t) lo = mid;
    else hi = mid - 1;
  }
  return (segs[lo] as TzSegment).offset_s;
}

function checkSegments(segs: readonly TzSegment[], range: Interval): void {
  const first = segs[0];
  const last = segs[segs.length - 1];
  if (!first || !last) throw new RangeError('A pillar walk needs the UTC offset segments');
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i] as TzSegment;
    if (s.to <= s.from) throw new RangeError('An offset segment ends after it starts');
    if (i > 0 && s.from !== (segs[i - 1] as TzSegment).to)
      throw new RangeError('The offset segments must be sorted and touch');
  }
  if (first.from > range.start || last.to < range.end)
    throw new RangeError('The offset segments must cover the range');
}

/**
 * The pillars in force on each stretch of `range` (UTC epoch ms), for one walk: the offset segments `segs` (cover the range, sorted,
 * touching) and a school. Adjacent stretches with the same four pillars are one segment; the segments cover the range without gaps.
 * `lon` (degrees east) is needed with `true_solar_time`.
 *
 * Limits: the Gregorian calendar after 1582 (the library's own); with 真太阳时 the zone and the longitude must belong to the same place
 * (apparent solar time within 12 hours of the civil clock), else a RangeError.
 */
export function pillarSegments(a: {
  range: Interval;
  segs: readonly TzSegment[];
  school: SchoolConventions;
  lon?: number;
}): PillarSegment[] {
  const { range, segs, school } = a;
  const rs = range.start;
  const re = range.end;
  if (!(re > rs)) throw new RangeError('The range must end after it starts');
  checkSegments(segs, range);
  const solar = school.true_solar_time;
  const lon = a.lon;
  if (solar && (lon === undefined || !Number.isFinite(lon)))
    throw new RangeError('True solar time needs the longitude of the place');
  const lonMs = (lon ?? 0) * 240_000;
  const late = school.late_zi_next_day;
  const lunarYear = school.year_divide === 'lunar_new_year';

  const y0 = new Date(rs).getUTCFullYear() - 1;
  const y1 = new Date(re).getUTCFullYear() + 1;
  if (y0 < 1583 || y1 > 9998)
    throw new RangeError('Pillars are computed for the Gregorian calendar, years 1584 to 9997');
  const jie: Jie[] = [];
  for (let y = y0; y <= y1; y++) jie.push(...jieOfYear(y));
  const nyDays: number[] = [];
  if (lunarYear) for (let y = y0; y <= y1; y++) nyDays.push(newYearDay(y));
  const nySet = new Set(nyDays);

  const observer = new Observer(0, lon ?? 0, 0);
  /** The "used" clock at whole-second instant `t` as milliseconds read as UTC: 真太阳时 as `baziFacts` computes it. */
  const usedSolar = (t: number): number => {
    const civil = t + offsetAt(segs, t) * 1000;
    const sod = mod(Math.floor(civil / 1000), 86_400);
    const clock = Math.floor(sod / 3600) + Math.floor((sod % 3600) / 60) / 60 + (sod % 60) / 3600;
    const ha = HourAngle(Body.Sun, new Date(t), observer);
    const delta = ((((ha + 12 - clock + 12) % 24) + 24) % 24) - 12;
    return civil + Math.round(delta * 3600) * 1000;
  };

  // A grid hour j (the instant where the used clock reads j hours since 1970) starts a new pillar: every 时辰 boundary (odd hours), the
  // midnight when the civil day is the 日柱, and the midnight of 正月初一 when the 年柱 follows the 农历 year.
  const isGrid = (j: number): boolean =>
    mod(j, 2) === 1 || (mod(j, 24) === 0 && (!late || nySet.has(j / 24)));

  const bounds: number[] = [];
  for (const s of segs) {
    const from = Math.max(s.from, rs);
    const to = Math.min(s.to, re);
    if (to <= from) continue;
    if (from > rs) bounds.push(from);
    if (!solar) {
      const o = s.offset_s * 1000;
      for (let j = Math.floor((from + o) / H) + 1; j * H - o < to; j++)
        if (isGrid(j)) bounds.push(j * H - o);
    }
  }
  for (const j of jie) if (j.at > rs && j.at < re) bounds.push(j.at);

  if (solar) {
    const n0 = Math.floor(rs / DAY) - 2;
    const nodes = new Float64Array(Math.ceil(re / DAY) + 2 - n0 + 1);
    for (let k = 0; k < nodes.length; k++) {
      const t = (n0 + k) * DAY;
      const c = usedSolar(t) - t;
      if (Math.abs(c - lonMs) > SOLAR_SLACK_MS)
        throw new RangeError(
          'The time zone and the longitude disagree by about half a day or more',
        );
      nodes[k] = c;
    }
    /** used - t, interpolated between the UTC midnights (the equation of time moves by a few seconds a day). */
    const cAt = (t: number): number => {
      const x = (t - n0 * DAY) / DAY;
      const k = Math.min(Math.max(Math.floor(x), 0), nodes.length - 2);
      const f = x - k;
      return (nodes[k] as number) * (1 - f) + (nodes[k + 1] as number) * f;
    };
    // The first whole second where the used clock reaches B: a guess from the interpolation, then fixed by the exact reading.
    const rootOf = (B: number): number => {
      let t = B - cAt(B - lonMs);
      t = B - cAt(t);
      let g = Math.ceil(t / 1000) * 1000;
      for (let n = 0; usedSolar(g) < B; n++) {
        if (n > 60) throw new RangeError('No pillar boundary found near the interpolated instant');
        g += 1000;
      }
      for (let n = 0; usedSolar(g - 1000) >= B; n++) {
        if (n > 60) throw new RangeError('No pillar boundary found near the interpolated instant');
        g -= 1000;
      }
      return g;
    };
    const jLo = Math.floor((rs + lonMs - SOLAR_SLACK_MS) / H);
    const jHi = Math.ceil((re + lonMs + SOLAR_SLACK_MS) / H);
    for (let j = jLo; j <= jHi; j++) {
      if (!isGrid(j)) continue;
      const t = rootOf(j * H);
      if (t > rs && t < re) bounds.push(t);
    }
  }

  const times: number[] = [rs];
  for (const t of Float64Array.from(bounds).sort())
    if (t > (times[times.length - 1] as number)) times.push(t);

  const out: PillarSegment[] = [];
  let segIx = 0;
  let jieIx = 0;
  let cur: { start: number; y: GanZhi; m: GanZhi; d: GanZhi; h: GanZhi } | null = null;
  for (const t of times) {
    while (jieIx + 1 < jie.length && (jie[jieIx + 1] as Jie).at <= t) jieIx++;
    let used: number;
    if (solar) used = usedSolar(t);
    else {
      while (segIx + 1 < segs.length && (segs[segIx + 1] as TzSegment).from <= t) segIx++;
      used = t + (segs[segIx] as TzSegment).offset_s * 1000;
    }
    const dn = Math.floor(used / DAY);
    const hr = Math.floor((used - dn * DAY) / H);
    const dayIx = mod(dn + DAY_PILLAR_BASE, 60);
    const rolled = hr === 23 ? (dayIx + 1) % 60 : dayIx;
    const branch = hr === 23 ? 0 : (hr + 1) >> 1;
    const stem = (((rolled % 10) % 5) * 2 + branch) % 10;
    const j = jie[jieIx] as Jie;
    let year = GZ[j.year] as GanZhi;
    if (lunarYear) {
      let lo = 0;
      let hi = nyDays.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if ((nyDays[mid] as number) <= dn) lo = mid;
        else hi = mid - 1;
      }
      year = GZ[mod(y0 + lo - 4, 60)] as GanZhi;
    }
    const m = GZ[j.month] as GanZhi;
    const d = GZ[late ? rolled : dayIx] as GanZhi;
    const h = GZ_PAIR[stem * 12 + branch] as GanZhi;
    if (cur && cur.y === year && cur.m === m && cur.d === d && cur.h === h) continue;
    if (cur)
      out.push({ start: cur.start, end: t, year: cur.y, month: cur.m, day: cur.d, hour: cur.h });
    cur = { start: t, y: year, m, d, h };
  }
  if (cur)
    out.push({ start: cur.start, end: re, year: cur.y, month: cur.m, day: cur.d, hour: cur.h });
  return out;
}

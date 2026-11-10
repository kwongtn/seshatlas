// 八字 flow layers for a list of instants (M8.5 L2a, ADR-0090). For each instant: the 大运 cycle that holds it, the 小运, and
// the 流年 / 流月 / 流日 / 流时 pillars, each with its own half-open span `[from, to)` so a client never does calendar
// arithmetic. Pure: the instants are arguments, nothing reads a clock (P1). Raw facts only (P2).
// Conventions are `baziFacts`' (ADR-0046, ADR-0052), read from the same options and tables:
//   - 流年 and 流月: the absolute instant against the 节, read on the UTC+8 clock the library computes 节气 on;
//     `jie_boundary: day` moves both from 0:00 of the 节 day. 立春 starts the year (八字 has no 正月初一 year);
//   - 流日 and 流时: the civil clock of the zone the layers are READ on (`as_of_tz`, default the chart's zone), shifted to
//     真太阳时 at the birth longitude when `bazi_true_solar_time` is on; the day changes at 00:00, or at 23:00 with
//     `late_zi_next_day`; the 时辰 change at the odd hours (23:00, 01:00, ...);
//   - 大运: the cycle is found by the 流年 number, exactly as `baziFacts` does (`liu_nian.da_yun_index`), so its span is a
//     run of whole 流年 spans, not the 起运 anniversary.
// Month and year edges come from the library's 节 table (a Lunar costs about half a millisecond, so no search over it); the
// day and hour edges are found by a bounded search over a cheap key (the Julian day of the read clock). Both are tested
// against the library's own pillars one second either side of every edge.
import { LunarUtil, Solar } from 'lunar-typescript';
import {
  isValidTimeZone,
  parseTimestamp,
  toOffsetTimestamp,
  tzOffsetMinutes,
  zonedTimestamp,
} from '../time.js';
import {
  type BaziCycle,
  type BaziOptions,
  type BaziPayload,
  type BaziPillar,
  baziFacts,
  calendar,
  cycleName,
  pillar,
  resolveBaziOptions,
  tablesOf,
  wallOfMs,
} from './bazi.js';
import { ChartError } from './chart.js';
import { lunarOf } from './lunar.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { utcMs, type Wall, wallParts } from './wall.js';
import { trueSolarShiftSeconds } from './ziwei.js';

/** The most instants one call reads. */
export const MAX_BAZI_FLOW_INSTANTS = 64;

/** What a flow needs of the person: the birth, the gender and the chart's own zone (`ProviderInput.tz`). */
export type BaziFlowChart = Pick<ProviderInput, 'tz' | 'birth' | 'gender'>;

/** The provider options, plus the zone the instants are read on (default: the chart's zone). */
export type BaziFlowOptions = ProviderOptions & { as_of_tz?: string | undefined };

type Bounded = { from: string; to: string };

/** A pillar of a flow layer, with the span (`from <= instant < to`, RFC 3339 in the read zone) it holds for. */
export type FlowPillar = BaziPillar & Bounded;

export type BaziFlowDaYun =
  | (BaziCycle & { index: number; forward: boolean } & Bounded)
  /** Before the first or after the last 大运; a null end is unbounded. */
  | { index: null; phase: 'before_first' | 'after_last'; from: string | null; to: string | null };

export type BaziFlowItem = {
  /** The instant as given. */
  at: string;
  /** The civil clock of the read zone, `YYYY-MM-DDTHH:mm:ss`. */
  clock: string;
  /** The clock the 流日 and 流时 read, only with 真太阳时. */
  true_solar_clock?: string;
  true_solar_shift_seconds?: number;
  da_yun: BaziFlowDaYun;
  /** Null without a birth time (no 时柱 to count from) or before the birth year. */
  xiao_yun: (FlowPillar & { age: number }) | null;
  /** The same fields as `baziFacts(...).liu_nian`, plus the pillar details and the span. */
  liu_nian: FlowPillar & { year: number; age: number; da_yun_index: number | null };
  liu_yue: FlowPillar;
  liu_ri: FlowPillar;
  liu_shi: FlowPillar;
};

export type BaziFlow = {
  library: BaziPayload['library'];
  options: BaziOptions & { gender_other_as: 'female' | 'male' | null; as_of_tz: string };
  birth: Omit<BaziPayload['birth'], 'time_known'> & {
    /** `none`: date only or unknown. The pillars were read at `time_assumed` and the 时柱 is withheld. */
    time_known: 'exact' | 'approximate' | 'none';
    time_assumed?: string;
    /** Which of the year, month and day pillars differ between 00:00:00 and 23:59:59 of the birth date (only with `none`). */
    pillars_vary_within_date?: ('year' | 'month' | 'day')[];
  };
  gender_used: 'female' | 'male';
  pillars: {
    year: BaziPillar;
    month: BaziPillar;
    day: BaziPillar;
    hour: BaziPillar | null;
  };
  day_master: BaziPayload['day_master'];
  da_yun: BaziPayload['da_yun'] & { approximate: boolean };
  items: BaziFlowItem[];
  chart_data?: BaziPayload['chart_data'];
};

const CHINA_S = 8 * 3600;
/** The calendar library reads the years 1 to 9999; two days of margin keep every zone's clock and the UTC+8 clock inside them. */
const FIRST_S = -62_135_596_800 + 2 * 86_400;
const LAST_S = 253_402_300_799 - 2 * 86_400;
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const wallStr = (w: Wall) =>
  `${pad(w.y, 4)}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}:${pad(w.s)}`;
const bad = (message: string) => new ChartError('OPTION_INVALID', message);

/** A key that is NaN for a date the calendar lacks, so a search treats it as "a different unit". */
const NONE = Number.NaN;

/** First second above (`dir` 1: the span's `to`) or lowest second of the run (`dir` -1: its `from`) of `key(s0)`. */
function edge(key: (s: number) => number, s0: number, dir: 1 | -1, step: number): number {
  const k = key(s0);
  let near = s0;
  let far = s0 + dir * step;
  for (let n = 0; key(far) === k; n++) {
    if (n > 30) throw new RangeError('A unit of the 八字 clock does not end.');
    near = far;
    step *= 2;
    far = near + dir * step;
  }
  while (Math.abs(far - near) > 1) {
    const mid = near + dir * Math.floor(Math.abs(far - near) / 2);
    if (key(mid) === k) near = mid;
    else far = mid;
  }
  return dir > 0 ? far : near;
}

type Span<T> = { from: number; to: number } & T;
const find = <T>(list: Span<T>[], s: number) => list.find((e) => e.from <= s && s < e.to);

/** A 节 (library `Solar`, UTC+8 clock) as epoch seconds; by day, 0:00 of its date. */
const jieSec = (sol: Solar, day: boolean) =>
  utcMs({
    y: sol.getYear(),
    mo: sol.getMonth(),
    d: sol.getDay(),
    h: day ? 0 : sol.getHour(),
    mi: day ? 0 : sol.getMinute(),
    s: day ? 0 : sol.getSecond(),
  }) /
    1000 -
  CHINA_S;

/** 立春 of a Gregorian year as `[exact, 0:00 of its day]` epoch seconds. A plain memo of a pure function, bounded by the 9,999 years. */
const LI_CHUN = new Map<number, [number, number]>();
function liChunOf(y: number): [number, number] {
  let hit = LI_CHUN.get(y);
  if (!hit) {
    if (y < 1 || y > 9999)
      throw new RangeError('The Chinese calendar library reads the years 1 to 9999.');
    const sol = lunarOf({ y, mo: 6, d: 15, h: 12, mi: 0, s: 0 }).getJieQiTable()['立春'];
    if (!sol) throw new RangeError('The Chinese calendar library has no 立春 for this year.');
    hit = [jieSec(sol, false), jieSec(sol, true)];
    LI_CHUN.set(y, hit);
  }
  return hit;
}

/** The natal part: `baziFacts` itself for a known time, a flagged reading at noon for a date-only birth. */
function natalOf(chart: BaziFlowChart, opts: BaziFlowOptions) {
  const b = chart.birth;
  if (!b) throw new ChartError('BIRTH_REQUIRED', 'This chart needs the entity birth data.');
  const read = (birth: NonNullable<BaziFlowChart['birth']>) =>
    baziFacts(
      { occurred_at: birth.datetime, tz: chart.tz, birth, gender: chart.gender },
      { ...opts, as_of: birth.datetime },
    );
  if (b.time_known === 'exact' || b.time_known === 'approximate')
    return { payload: read(b), none: false, vary: undefined };
  const w = wallParts(b.datetime, b.tz);
  const date = `${pad(w.y, 4)}-${pad(w.mo)}-${pad(w.d)}`;
  const at = (hms: string) => ({
    ...b,
    datetime: zonedTimestamp(`${date}T${hms}`, b.tz),
    time_known: 'approximate' as const,
  });
  const noon = read(at('12:00:00'));
  const [first, last] = [read(at('00:00:00')).pillars, read(at('23:59:59')).pillars];
  const vary = (['year', 'month', 'day'] as const).filter(
    (k) => first[k].ganzhi !== last[k].ganzhi,
  );
  return { payload: noon, none: true, vary };
}

/**
 * The 八字 layers at each of `at` (at most 64 RFC 3339 instants, in any order). Throws `ChartError`: the codes of
 * `baziFacts` for the person (`BIRTH_REQUIRED`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`,
 * `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`), `OPTION_INVALID` for more than 64 instants, an instant that is not an RFC 3339
 * timestamp or a zone that is unknown, and `DATE_OUT_OF_RANGE` for a date the library cannot read.
 */
export function baziFlow(
  chart: BaziFlowChart,
  at: readonly string[],
  opts: BaziFlowOptions = {},
): BaziFlow {
  if (!Array.isArray(at)) throw bad('The instants must be a list.');
  if (at.length > MAX_BAZI_FLOW_INSTANTS)
    throw bad(`At most ${MAX_BAZI_FLOW_INSTANTS} instants at a time; got ${at.length}.`);
  const readTz = opts.as_of_tz ?? chart.tz;
  const zone = (z: unknown) => typeof z === 'string' && isValidTimeZone(z);
  if (!zone(readTz)) throw bad('as_of_tz is not a known IANA time zone.');
  if (!zone(chart.tz)) throw bad('The chart time zone is not a known IANA time zone.');
  if (chart.birth && !zone(chart.birth.tz))
    throw bad('The birth time zone is not a known IANA time zone.');
  const secs = at.map((t, i) => {
    const p = typeof t === 'string' ? parseTimestamp(t) : undefined;
    if (!p) throw bad(`Instant ${i + 1} is not an RFC 3339 timestamp with an offset.`);
    return Math.floor(p.epochMs / 1000);
  });
  if (secs.some((s) => s < FIRST_S || s > LAST_S))
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The 八字 library cannot chart this date (it reads the years 1 to 9999).',
    );

  const o = resolveBaziOptions(opts);
  const t = tablesOf(opts);
  const natal = natalOf(chart, opts);
  const { payload } = natal;
  const master = payload.day_master.stem;
  const { forward, cycles } = payload.da_yun;
  const hourGz = natal.none ? null : payload.pillars.hour.ganzhi;
  const birthYear = Number(payload.birth.local.split('-')[0]);
  const lon = o.true_solar_time ? chart.birth?.location?.lon : undefined;

  // Birth fields of the payload that only mean something for a known time are dropped for a date-only birth.
  const { as_of: _asOf, ...options } = payload.options;
  const { true_solar_shift_seconds: _shift, ...birthRest } = payload.birth;
  const birth: BaziFlow['birth'] = natal.none
    ? {
        ...birthRest,
        time_known: 'none',
        time_assumed: '12:00:00',
        pillars_vary_within_date: natal.vary ?? [],
      }
    : { ...payload.birth, time_known: payload.birth.time_known };

  const late = o.late_zi_next_day;
  const wholeDay = o.jie_boundary === 'day';
  const fmt = (s: number) => toOffsetTimestamp(s * 1000, readTz);
  const fmtOpt = (s: number | null) => (s === null ? null : fmt(s));
  const wallOfSec = (s: number) => wallOfMs(s * 1000);
  const civil = (s: number) => wallOfMs((s + tzOffsetMinutes(readTz, s * 1000) * 60) * 1000);
  /**
   * The clock the 流日 and 流时 read at second `s`: the civil clock of the read zone, or with 真太阳时 the apparent solar clock of
   * the birth longitude. That clock does not depend on the read zone, so its reference is the longitude's own mean solar time
   * (never the read zone's, whose date could differ by a day). `baziFacts` gets the same seconds from the birth zone's clock.
   */
  const clockAt = (s: number) => {
    const c = civil(s);
    if (lon === undefined) return { c, used: c, shift: undefined };
    const mean = s + Math.round(lon * 240);
    const m = wallOfSec(mean);
    const used = wallOfSec(
      mean + trueSolarShiftSeconds(s * 1000, lon, m.h + m.mi / 60 + m.s / 3600),
    );
    return { c, used, shift: Math.round((utcMs(used) - utcMs(c)) / 1000) };
  };
  const dayNo = (u: Wall) => Math.floor(Solar.fromYmdHms(u.y, u.mo, u.d, 12, 0, 0).getJulianDay());
  /** Identity of the 日柱 and of the 时柱 at a second (only compared with itself nearby). */
  const dayKey = (s: number) => {
    try {
      const u = clockAt(s).used;
      return dayNo(u) + (late && u.h === 23 ? 1 : 0);
    } catch {
      return NONE;
    }
  };
  const hourKey = (s: number) => {
    try {
      // 23:00-23:59 counts as hour 12 of its own date, which is hour 0 of the next: one 子 hour, one 时柱
      const u = clockAt(s).used;
      return dayNo(u) * 12 + ((u.h + 1) >> 1);
    } catch {
      return NONE;
    }
  };

  /** The second the year turns in Gregorian year `y` (UTC+8): the 立春 moment, or 0:00 of its day. */
  const liChun = (y: number) => liChunOf(y)[wholeDay ? 1 : 0];

  const years: Span<{ ganzhi: string }>[] = [];
  const months: Span<{ ganzhi: string }>[] = [];
  const days: Span<{ ganzhi: string }>[] = [];
  const hours: Span<{ ganzhi: string }>[] = [];
  const cycleSpans = new Map<number, [number, number]>();

  const chinaLayers = (s: number) => {
    let y = find(years, s);
    let m = find(months, s);
    if (!y || !m) {
      const cw = wallOfSec(s + CHINA_S);
      const cl = lunarOf(cw);
      if (!y) {
        const b = liChun(cw.y);
        const [from, to] = s >= b ? [b, liChun(cw.y + 1)] : [liChun(cw.y - 1), b];
        y = {
          from,
          to,
          ganzhi: wholeDay ? cl.getYearInGanZhiByLiChun() : cl.getYearInGanZhiExact(),
        };
        years.push(y);
      }
      if (!m) {
        m = {
          from: jieSec(cl.getPrevJie(wholeDay).getSolar(), wholeDay),
          to: jieSec(cl.getNextJie(wholeDay).getSolar(), wholeDay),
          ganzhi: wholeDay ? cl.getMonthInGanZhi() : cl.getMonthInGanZhiExact(),
        };
        months.push(m);
      }
    }
    return { y, m };
  };
  const clockLayers = (s: number) => {
    let d = find(days, s);
    let h = find(hours, s);
    if (!d || !h) {
      const l = lunarOf(clockAt(s).used);
      if (!d) {
        d = {
          from: edge(dayKey, s, -1, 21600),
          to: edge(dayKey, s, 1, 21600),
          ganzhi: late ? l.getDayInGanZhiExact() : l.getDayInGanZhiExact2(),
        };
        days.push(d);
      }
      if (!h) {
        h = {
          from: edge(hourKey, s, -1, 3600),
          to: edge(hourKey, s, 1, 3600),
          ganzhi: l.getTimeInGanZhi(),
        };
        hours.push(h);
      }
    }
    return { d, h };
  };
  const spanOf = (e: { from: number; to: number }): Bounded => ({
    from: fmt(e.from),
    to: fmt(e.to),
  });
  const flowPillar = (e: Span<{ ganzhi: string }>): FlowPillar => ({
    ...pillar(e.ganzhi, master, false, t, o),
    ...spanOf(e),
  });
  const cycleSpan = (i: number): [number, number] => {
    let sp = cycleSpans.get(i);
    if (!sp) {
      const c = cycles[i] as BaziCycle;
      sp = [liChun(c.start_year), liChun(c.end_year + 1)];
      cycleSpans.set(i, sp);
    }
    return sp;
  };

  const items = calendar(() =>
    secs.map((s, n): BaziFlowItem => {
      const { c, used, shift } = clockAt(s);
      const { y, m } = chinaLayers(s);
      const { d, h } = clockLayers(s);
      const flowYear = cycleName(c.y) === y.ganzhi ? c.y : c.y - 1;
      const age = flowYear - birthYear + 1;
      const idx = cycles.findIndex((x) => x.start_year <= flowYear && flowYear <= x.end_year);
      let daYun: BaziFlowDaYun;
      if (idx >= 0) {
        const [from, to] = cycleSpan(idx);
        daYun = {
          ...(cycles[idx] as BaziCycle),
          index: idx,
          forward,
          from: fmt(from),
          to: fmt(to),
        };
      } else {
        const first = (cycles[0] as BaziCycle).start_year;
        const before = flowYear < first;
        daYun = {
          index: null,
          phase: before ? 'before_first' : 'after_last',
          from: before ? null : fmtOpt(cycleSpan(cycles.length - 1)[1]),
          to: before ? fmtOpt(cycleSpan(0)[0]) : null,
        };
      }
      const xiao =
        hourGz && age >= 1
          ? {
              ...flowPillar({
                ...y,
                ganzhi: LunarUtil.JIA_ZI[
                  (((LunarUtil.getJiaZiIndex(hourGz) + (forward ? age : -age)) % 60) + 60) % 60
                ] as string,
              }),
              age,
            }
          : null;
      return {
        at: at[n] as string,
        clock: wallStr(c),
        ...(shift !== undefined && {
          true_solar_clock: wallStr(used),
          true_solar_shift_seconds: shift,
        }),
        da_yun: daYun,
        xiao_yun: xiao,
        liu_nian: {
          ...flowPillar(y),
          year: flowYear,
          age,
          da_yun_index: idx < 0 ? null : idx,
        },
        liu_yue: flowPillar(m),
        liu_ri: flowPillar(d),
        liu_shi: flowPillar(h),
      };
    }),
  );

  return {
    library: payload.library,
    options: { ...options, as_of_tz: readTz },
    birth,
    gender_used: payload.gender_used,
    pillars: { ...payload.pillars, hour: natal.none ? null : payload.pillars.hour },
    day_master: payload.day_master,
    da_yun: { ...payload.da_yun, approximate: natal.none || payload.birth.approximate_time },
    items,
    ...(payload.chart_data && { chart_data: payload.chart_data }),
  };
}

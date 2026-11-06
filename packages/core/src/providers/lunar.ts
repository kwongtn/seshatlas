// 农历 facts for an instant (SPEC §12.2) via lunar-typescript (6tail, MIT). Conventions (ADR-0015):
// the 农历 date, day 干支 and 时辰 follow the reading's local civil date and clock; the year 干支 is the
// 农历 year's (正月初一 boundary); the month 干支 and 节气 compare the absolute instant with the 节气
// instants, which the library computes at UTC+8.
import { type Lunar, LunarYear, Solar } from 'lunar-typescript';
import type { ProviderInput, ProviderOptions } from './types.js';
import { chinaWall, fromChinaWall, type Wall, wallParts } from './wall.js';

export type SolarTermAt = {
  /** Simplified Chinese name, e.g. `立春`. */
  name: string;
  /** RFC 3339 in the reading's tz, to the second as computed. */
  at: string;
};

export type LunarPayload = {
  /** The local civil date the 农历 date belongs to (`YYYY-MM-DD` in the reading's tz). */
  civil_date: string;
  date: {
    year: number;
    /** 1–12; a 闰月 repeats the number with `leap_month: true`. */
    month: number;
    day: number;
    leap_month: boolean;
    /** `正月`, `闰二月`, `十二月` (HKO style). */
    month_name: string;
    /** `初一` … `三十`. */
    day_name: string;
  };
  ganzhi: { year: string; month: string; day: string; hour: string };
  /** 生肖 of the 农历 year. */
  zodiac: string;
  /** 0 子 … 11 亥; 23:00–00:59 is 0. */
  shichen: { index: number; branch: string };
  /** The 节气 period the instant is in (`current`) and the one after it. */
  solar_term: { current: SolarTermAt; next: SolarTermAt };
  options: { late_zi_next_day: boolean };
};

const MONTH_NAMES = [
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Throws RangeError for a date the library cannot read (the days dropped in October 1582, years outside 1-9999). */
export function lunarOf(w: Wall): Lunar {
  let lunar: Lunar | null = null;
  try {
    lunar = Solar.fromYmdHms(w.y, w.mo, w.d, w.h, w.mi, w.s).getLunar();
  } catch {
    // reported below
  }
  // Past the last year it knows, the library returns null instead of throwing.
  if (!lunar)
    throw new RangeError(
      'The Chinese calendar library cannot read this date (for example the days dropped in October 1582).',
    );
  return lunar;
}

function termAt(term: ReturnType<Lunar['getNextJieQi']>, tz: string): SolarTermAt {
  const s = term.getSolar();
  const w = {
    y: s.getYear(),
    mo: s.getMonth(),
    d: s.getDay(),
    h: s.getHour(),
    mi: s.getMinute(),
    s: s.getSecond(),
  };
  return { name: term.getName(), at: fromChinaWall(w, tz) };
}

export function monthName(month: number, leap: boolean): string {
  return `${leap ? '闰' : ''}${MONTH_NAMES[month - 1] ?? String(month)}`;
}

/** The lunar provider's payload. Throws RangeError for a bad timestamp or zone, or a date the library cannot read. */
export function lunarFacts(input: ProviderInput, opts: ProviderOptions = {}): LunarPayload {
  try {
    return lunarPayload(input, opts);
  } catch (e) {
    if (e instanceof RangeError) throw e;
    // Near the ends of the library's years it returns null where a 节气 should be.
    throw new RangeError('The Chinese calendar library cannot read this date.');
  }
}

function lunarPayload(input: ProviderInput, opts: ProviderOptions): LunarPayload {
  const late = opts.late_zi_next_day ?? false;
  const w = wallParts(input.occurred_at, input.tz);
  const local = lunarOf(w);
  const china = lunarOf(chinaWall(input.occurred_at));
  const month = local.getMonth(); // negative for a 闰月
  return {
    civil_date: `${w.y}-${pad(w.mo)}-${pad(w.d)}`,
    date: {
      year: local.getYear(),
      month: Math.abs(month),
      day: local.getDay(),
      leap_month: month < 0,
      month_name: monthName(Math.abs(month), month < 0),
      day_name: local.getDayInChinese(),
    },
    ganzhi: {
      year: local.getYearInGanZhi(),
      month: china.getMonthInGanZhiExact(),
      // Exact: 23:00 starts the next day; Exact2: the civil day holds until midnight.
      day: late ? local.getDayInGanZhiExact() : local.getDayInGanZhiExact2(),
      // 子时 starts at 23:00, so its stem is always the next day's (continuous 60-hour cycle).
      hour: local.getTimeInGanZhi(),
    },
    zodiac: local.getYearShengXiao(),
    shichen: { index: local.getTimeZhiIndex(), branch: local.getTimeZhi() },
    solar_term: {
      current: termAt(china.getPrevJieQi(false), input.tz),
      next: termAt(china.getNextJieQi(false), input.tz),
    },
    options: { late_zi_next_day: late },
  };
}

export interface LunarMonthKey {
  year: number;
  month: number;
  leap: boolean;
}

/**
 * The 农历 month of the reading's local civil date: the same answer as `lunarFacts(...).date`, about
 * 30 times faster (the library caches years), for statistics over many readings.
 */
export function lunarMonthOf(occurred_at: string, tz: string): LunarMonthKey {
  const w = wallParts(occurred_at, tz);
  const jd = Math.floor(Solar.fromYmd(w.y, w.mo, w.d).getJulianDay() + 0.5);
  for (const year of [w.y, w.y - 1])
    for (const m of LunarYear.fromYear(year).getMonths()) {
      const first = m.getFirstJulianDay();
      if (jd >= first && jd < first + m.getDayCount()) {
        const n = m.getMonth();
        return { year: m.getYear(), month: Math.abs(n), leap: n < 0 };
      }
    }
  const l = lunarOf(w); // the slow reference path; not reached for the years the library supports
  return { year: l.getYear(), month: Math.abs(l.getMonth()), leap: l.getMonth() < 0 };
}

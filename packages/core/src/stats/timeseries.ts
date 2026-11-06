// Readings over time (SPEC §5.14): ISO week, month, 农历 month, moon-phase octant and weekday, each
// on the reading's own wall clock (its `tz`), never the viewer's.
import { lunarMonthOf } from '../providers/lunar.js';
import { MOON_OCTANTS, type MoonOctant, moonOctantAt } from '../providers/moon.js';
import { wallClock } from '../time.js';
import { byKey } from './select.js';
import type { StatsReading } from './types.js';

export interface PeriodCount {
  /** `2026-W07`, `2026-02`. */
  key: string;
  count: number;
}

export interface LunarMonthCount {
  /** `2025-06`, `2025-06-leap` (闰六月 follows 六月). */
  key: string;
  lunar_year: number;
  month: number;
  leap: boolean;
  count: number;
}

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export interface TimeSeries {
  readings: number;
  /** Periods with readings only, in time order. */
  iso_week: PeriodCount[];
  month: PeriodCount[];
  lunar_month: LunarMonthCount[];
  /** All eight octants in phase order, zeros included (computed by the moon provider). */
  moon_phase: { phase: MoonOctant; count: number }[];
  /** Monday first (ISO 8601), zeros included. */
  weekday: { weekday: (typeof WEEKDAYS)[number]; count: number }[];
}

const DAY = 86_400_000;

/** ISO 8601 week (`YYYY-Www`) and weekday (1 = Monday) of a calendar date. */
export function isoWeek(date: string): { key: string; weekday: number } {
  const t = Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  );
  const weekday = ((new Date(t).getUTCDay() + 6) % 7) + 1;
  const thursday = new Date(t + (4 - weekday) * DAY); // the week belongs to its Thursday's year
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY / 7) + 1;
  return { key: `${year}-W${String(week).padStart(2, '0')}`, weekday };
}

function periods(keys: string[]): PeriodCount[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].sort(([a], [b]) => byKey(a, b)).map(([key, count]) => ({ key, count }));
}

export function timeSeries(readings: readonly StatsReading[]): TimeSeries {
  const weeks: string[] = [];
  const months: string[] = [];
  const lunar = new Map<string, LunarMonthCount>();
  const moon = new Map<MoonOctant, number>(MOON_OCTANTS.map((o) => [o, 0]));
  const weekday = [0, 0, 0, 0, 0, 0, 0];
  for (const r of readings) {
    const date = wallClock(r.occurred_at, r.tz).slice(0, 10);
    const w = isoWeek(date);
    weeks.push(w.key);
    months.push(date.slice(0, 7));
    weekday[w.weekday - 1] = (weekday[w.weekday - 1] ?? 0) + 1;
    const l = lunarMonthOf(r.occurred_at, r.tz);
    const key = `${l.year}-${String(l.month).padStart(2, '0')}${l.leap ? '-leap' : ''}`;
    const row = lunar.get(key) ?? {
      key,
      lunar_year: l.year,
      month: l.month,
      leap: l.leap,
      count: 0,
    };
    row.count++;
    lunar.set(key, row);
    const octant = moonOctantAt(r.occurred_at);
    moon.set(octant, (moon.get(octant) ?? 0) + 1);
  }
  return {
    readings: readings.length,
    iso_week: periods(weeks),
    month: periods(months),
    // Keys sort chronologically: `-leap` sorts after the plain month of the same number.
    lunar_month: [...lunar.values()].sort((a, b) => byKey(a.key, b.key)),
    moon_phase: MOON_OCTANTS.map((phase) => ({ phase, count: moon.get(phase) ?? 0 })),
    weekday: WEEKDAYS.map((d, i) => ({ weekday: d, count: weekday[i] ?? 0 })),
  };
}

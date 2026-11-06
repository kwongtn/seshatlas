// Question categories and tags over time (SPEC §5.14), per month or ISO week of the reading's tz.
import { wallClock } from '../time.js';
import { byKey } from './select.js';
import { isoWeek, type PeriodCount } from './timeseries.js';
import type { StatsReading } from './types.js';

export type Granularity = 'month' | 'iso_week';

export interface TrendRow {
  /** Category or tag; null is "no category". */
  key: string | null;
  total: number;
  /** Periods where it occurs, in time order. */
  by_period: PeriodCount[];
}

export interface CategoryTrends {
  granularity: Granularity;
  readings: number;
  /** Every period with a reading, in time order. */
  periods: string[];
  /** By total descending, then key (null last). */
  categories: TrendRow[];
  tags: TrendRow[];
}

const periodOf = (r: StatsReading, g: Granularity) => {
  const date = wallClock(r.occurred_at, r.tz).slice(0, 10);
  return g === 'month' ? date.slice(0, 7) : isoWeek(date).key;
};

function rows(entries: [string | null, string][]): TrendRow[] {
  const m = new Map<string | null, Map<string, number>>();
  for (const [key, period] of entries) {
    const per = m.get(key) ?? new Map<string, number>();
    per.set(period, (per.get(period) ?? 0) + 1);
    m.set(key, per);
  }
  return [...m]
    .map(([key, per]) => ({
      key,
      total: [...per.values()].reduce((a, b) => a + b, 0),
      by_period: [...per].sort(([a], [b]) => byKey(a, b)).map(([k, count]) => ({ key: k, count })),
    }))
    .sort(
      (a, b) =>
        b.total - a.total || (a.key === null ? 1 : b.key === null ? -1 : byKey(a.key, b.key)),
    );
}

/** A reading counts once per tag it carries and once for its category. */
export function categoryTrends(
  readings: readonly StatsReading[],
  granularity: Granularity = 'month',
): CategoryTrends {
  const at = readings.map((r) => [r, periodOf(r, granularity)] as const);
  return {
    granularity,
    readings: readings.length,
    periods: [...new Set(at.map(([, p]) => p))].sort(byKey),
    categories: rows(at.map(([r, p]) => [r.question_category, p])),
    tags: rows(at.flatMap(([r, p]) => [...new Set(r.tags)].map((t): [string, string] => [t, p]))),
  };
}

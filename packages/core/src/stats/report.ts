// Every SPEC §5.14 metric for one filter, in one call.
import type { PlacementRole } from '../domain/enums.js';
import { type TarotBalance, tarotBalance } from './balance.js';
import { type CategoryTrends, categoryTrends, type Granularity } from './categories.js';
import { type CardFrequency, cardFrequency } from './frequency.js';
import { type LenormandStats, lenormandStats } from './lenormand.js';
import { type OrientationDistribution, orientationDistribution } from './orientation.js';
import { type InterpretationQuality, interpretationQuality } from './quality.js';
import { DEFAULT_ROLES, selectReadings } from './select.js';
import { type TimeSeries, timeSeries } from './timeseries.js';
import type { StatsFilter, StatsReading } from './types.js';

export interface StatsReport {
  /** The filter as applied (defaults filled in). */
  filter: StatsFilter & { include_roles: readonly PlacementRole[] };
  readings: number;
  placements: number;
  card_frequency: CardFrequency;
  orientation: OrientationDistribution[];
  tarot_balance: TarotBalance;
  time_series: TimeSeries;
  categories: CategoryTrends;
  lenormand: LenormandStats;
  interpretation_quality: InterpretationQuality;
}

export function computeStats(
  readings: readonly StatsReading[],
  filter: StatsFilter = {},
  opts: { granularity?: Granularity | undefined } = {},
): StatsReport {
  const selected = selectReadings(readings, filter);
  return {
    filter: { ...filter, include_roles: filter.include_roles ?? DEFAULT_ROLES },
    readings: selected.length,
    placements: selected.reduce((n, r) => n + r.placements.length, 0),
    card_frequency: cardFrequency(selected),
    orientation: orientationDistribution(selected),
    tarot_balance: tarotBalance(selected),
    time_series: timeSeries(selected),
    categories: categoryTrends(selected, opts.granularity),
    lenormand: lenormandStats(selected),
    interpretation_quality: interpretationQuality(selected),
  };
}

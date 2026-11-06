// Statistics (SPEC §5.14): descriptive, deterministic counts over the person's own records. The
// recurring-card flag is a labelled heuristic. Owner: stats agent.
export { TAROT_SUIT_ELEMENTS, type TarotBalance, tarotBalance } from './balance.js';
export { binomialLogPmf, binomialTwoSidedP, logFactorial } from './binomial.js';
export {
  type CategoryTrends,
  categoryTrends,
  type Granularity,
  type TrendRow,
} from './categories.js';
export {
  type CardFrequency,
  type CardFrequencyGroup,
  type CardFrequencyRow,
  cardFrequency,
  type FrequencyCaveat,
  RECURRING_RULE,
} from './frequency.js';
export { type LenormandStats, lenormandStats } from './lenormand.js';
export { type OrientationDistribution, orientationDistribution } from './orientation.js';
export { type InterpretationQuality, interpretationQuality, type QualityGroup } from './quality.js';
export { computeStats, type StatsReport } from './report.js';
export { DEFAULT_ROLES as DEFAULT_STATS_ROLES, selectReadings } from './select.js';
export {
  isoWeek,
  type LunarMonthCount,
  type PeriodCount,
  type TimeSeries,
  timeSeries,
  WEEKDAYS,
} from './timeseries.js';
export type {
  CountRow,
  StatsCard,
  StatsFilter,
  StatsFollowUp,
  StatsInterpretation,
  StatsPlacement,
  StatsReading,
} from './types.js';

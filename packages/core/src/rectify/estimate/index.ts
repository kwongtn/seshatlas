// MRE estimate/: unit counts, the on-device benchmark and the bracketed estimate (brief R3, docs/handoffs/mre-contracts.md section 7.3).
export {
  type BenchmarkArgs,
  DEFAULT_CHART_MS,
  runBenchmark,
  SOFT_UNIT_FACTOR,
} from './benchmark.js';
export { measureChartMs } from './chart-benchmark.js';
export { estimate, levelOf } from './estimate.js';
export {
  type CountArgs,
  countUnits,
  estimateNotes,
  TRUE_SOLAR_SOLVES_PER_SEGMENT,
} from './units.js';

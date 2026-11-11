// MRE R2a: the server's own estimate (docs/handoffs/mre-contracts.md 7.3 and 6.1). The same R3 arithmetic as the browser's, with the
// benchmark of THIS machine (`jobs.ts`, once per process). The browser never calls it: it estimates on its own device.
import {
  type CountArgs,
  countUnits,
  type Estimate,
  estimate,
  estimateNotes,
} from '@seshatlas/core';
import { serverBenchmark, serverChartMs } from './jobs.js';

/**
 * `countUnits` x the cached benchmark, bracketed. The 紫微 chart cost is measured (and cached) only when the case has charts to make.
 * Throws `RectifyRangeError` (range outside the span, too many variants), like the helpers it calls; the route maps it to a 422.
 */
export async function serverEstimate(a: CountArgs): Promise<Estimate> {
  const units = countUnits(a);
  const notes = estimateNotes(a);
  const base = serverBenchmark();
  const bench =
    units.charts > 0
      ? { ...base, costs: { ...base.costs, chart_ms: await serverChartMs() } }
      : base;
  return estimate({ units, bench, notes });
}

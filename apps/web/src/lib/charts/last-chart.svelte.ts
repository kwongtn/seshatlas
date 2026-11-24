// The chart this viewer looked at last (a tab of the Charts section), remembered on this device. The person-page card draws
// that one; "Open charts" selects it; the Charts section opens on it. Storage can be blocked: then nothing is remembered.
import { CHART_PROVIDER_IDS, type ChartState } from '@seshatlas/core';
import { hasPicture } from './export.js';
import { readStored, writeStored } from './figure.js';

export type Provider = ChartState['provider_id'];
const KEY = 'seshatlas.charts.last';
export const known = (v: string | null): v is Provider =>
  (CHART_PROVIDER_IDS as readonly (string | null)[]).includes(v);

export const lastChart = $state<{ provider: Provider | null }>({ provider: null });

/** Reads the device's memory (call when a screen starts: it may have changed in another tab). */
export function syncLastChart(): void {
  const v = readStored(KEY);
  lastChart.provider = known(v) ? v : null;
}

export function chooseChart(p: Provider): void {
  lastChart.provider = p;
  writeStored(KEY, p);
}

const isOk = (states: readonly ChartState[], p: Provider) =>
  states.some((s) => s.provider_id === p && s.status === 'ok');

/**
 * The chart to show first: the one last looked at if it can be had, else Western, else 紫微, else 八字, else none. The person-page card
 * and the print view are pictures, so a chart with no picture (a table-only system) is never chosen here.
 */
export function preferredChart(
  states: readonly ChartState[],
  last: Provider | null,
): Provider | null {
  if (last && hasPicture(last) && isOk(states, last)) return last;
  return (['western-astrology', 'ziwei', 'bazi'] as const).find((p) => isOk(states, p)) ?? null;
}

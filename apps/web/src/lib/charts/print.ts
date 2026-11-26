// The print view (ADR-0072): `/entities/:id/chart/print?kind=western|ziwei|bazi&as_of=YYYY-MM-DD`. The kind is the word in the
// address; the provider is the id the server uses. Both ends of the link (the Charts section, the page itself) share this.
import { resolve } from '$app/paths';
import type { Provider } from './last-chart.svelte.js';
export const PRINT_KIND = {
  western: 'western-astrology',
  ziwei: 'ziwei',
  bazi: 'bazi',
} as const satisfies Record<string, Provider>;
export type PrintKind = keyof typeof PRINT_KIND;

// Every chart has a row: a new id does not compile until it says what its print address is (null: no picture, so no print view).
const KIND_OF: Record<Provider, PrintKind | null> = {
  'western-astrology': 'western',
  ziwei: 'ziwei',
  bazi: 'bazi',
  mesoamerican: null,
  hebrew: null,
  'human-design': null,
  vedic: null,
  'feng-shui': null,
  numerology: null,
  gematria: null,
  kp: null,
};
export const kindOf = (p: Provider): PrintKind | null => KIND_OF[p];

/** The address of the print view, or null for a chart that has none. */
export const printHref = (id: string, p: Provider, asOf?: string): string | null => {
  const kind = kindOf(p);
  return kind === null
    ? null
    : `${resolve('/entities/[id]/chart/print', { id })}?kind=${kind}${asOf ? `&as_of=${asOf}` : ''}`;
};

/** A date in the range the charts accept, else undefined (today). */
export const validAsOf = (v: string | null): string | undefined =>
  v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01' && v <= '2100-12-31'
    ? v
    : undefined;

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

// Every chart has a row: a new id does not compile until it says what its print address is.
const KIND_OF: Record<Provider, PrintKind> = {
  'western-astrology': 'western',
  ziwei: 'ziwei',
  bazi: 'bazi',
};
export const kindOf = (p: Provider): PrintKind => KIND_OF[p];

export const printHref = (id: string, p: Provider, asOf?: string): string =>
  `${resolve('/entities/[id]/chart/print', { id })}?kind=${kindOf(p)}${asOf ? `&as_of=${asOf}` : ''}`;

/** A date in the range the charts accept, else undefined (today). */
export const validAsOf = (v: string | null): string | undefined =>
  v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01' && v <= '2100-12-31'
    ? v
    : undefined;

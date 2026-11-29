// The print view (ADR-0072): `/entities/:id/chart/print?kind=western|ziwei|bazi|vedic|mesoamerican|fengshui&as_of=YYYY-MM-DD` (the Vedic
// picture also takes `&layout=north|south`, MM.5f; the Feng Shui pictures take `&orientation=south_up|north_up` and
// `&plate=natal|annual|monthly`, MM.D). The kind is the word in the
// address; the provider is the id the server uses. Both ends of the link (the Charts section, the page itself) share this.
import { KIND_ROWS } from '@seshatlas/core/chartviz';
import { resolve } from '$app/paths';
import type { FengShuiOrientation, FengShuiPlateChoice } from './feng-shui-figure.js';
import type { Provider } from './last-chart.svelte.js';

type Rows = (typeof KIND_ROWS)[number];
// From the registry rows: the print word of each tab that has a picture, and the provider it stands for.
export const PRINT_KIND = Object.fromEntries(KIND_ROWS.map((r) => [r.printWord, r.tab])) as {
  [R in Rows as R['printWord']]: R['tab'];
};
export type PrintKind = keyof typeof PRINT_KIND;

/** The print word of a chart's address, or null for a chart with no picture (so no print view). */
export const kindOf = (p: Provider): PrintKind | null =>
  KIND_ROWS.find((r) => r.tab === p)?.printWord ?? null;

/** The address of the print view, or null for a chart that has none. */
export const printHref = (
  id: string,
  p: Provider,
  asOf?: string,
  /** The Vedic layout on the page (the other charts have none). */
  layout?: PrintLayout,
  /** The Feng Shui orientation and plate on the page (the other charts have none). */
  feng?: { orientation?: FengShuiOrientation | undefined; plate?: FengShuiPlateChoice | undefined },
): string | null => {
  const kind = kindOf(p);
  return kind === null
    ? null
    : `${resolve('/entities/[id]/chart/print', { id })}?kind=${kind}${asOf ? `&as_of=${asOf}` : ''}${kind === 'vedic' && layout ? `&layout=${layout}` : ''}${kind === 'fengshui' && feng?.orientation ? `&orientation=${feng.orientation}` : ''}${kind === 'fengshui' && feng?.plate ? `&plate=${feng.plate}` : ''}`;
};

/** The two layouts the address may name; any other word is ignored (never echoed) and the print view draws North. */
export const PRINT_LAYOUTS = ['north', 'south'] as const;
export type PrintLayout = (typeof PRINT_LAYOUTS)[number];
export const validLayout = (v: string | null): PrintLayout =>
  PRINT_LAYOUTS.find((l) => l === v) ?? 'north';

/** The Feng Shui orientations and plates the address may name; any other word is ignored (never echoed). */
export const PRINT_ORIENTATIONS = [
  'south_up',
  'north_up',
] as const satisfies readonly FengShuiOrientation[];
export const validOrientation = (v: string | null): FengShuiOrientation =>
  PRINT_ORIENTATIONS.find((o) => o === v) ?? 'south_up';
export const PRINT_PLATES = [
  'natal',
  'annual',
  'monthly',
] as const satisfies readonly FengShuiPlateChoice[];
export const validPlate = (v: string | null): FengShuiPlateChoice =>
  PRINT_PLATES.find((p) => p === v) ?? 'natal';

/** A date in the range the charts accept, else undefined (today). */
export const validAsOf = (v: string | null): string | undefined =>
  v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01' && v <= '2100-12-31'
    ? v
    : undefined;

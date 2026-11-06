// Spread expansion (SPEC §6.5): explicit positions, generated grid keys and variable-length lines.
import type { I18N, Lenient, SpreadManifest, SpreadPosition } from '../packs/types.js';

type Spread = Lenient<SpreadManifest>;

export interface ExpandedPosition {
  key: string;
  order: number;
  label?: I18N;
  meaning?: I18N;
  /** Free layouts and line spreads: centre in [0, 1]. */
  x?: number;
  y?: number;
  w?: number;
  rotation?: number;
  optional: boolean;
  allow_stack: boolean;
  group?: string;
  /** Grid layouts: 1-based row and column (generated, parsed from the key, or absent). */
  row?: number;
  col?: number;
  house?: number;
  /** True for positions the spread did not list (grid cells, `line-N`). */
  generated: boolean;
}

export interface ExpandOptions {
  /** Cards actually laid, for `min_cards`/`max_cards` spreads (default `max_cards ?? min_cards`). */
  cardCount?: number;
}

export const DEFAULT_GRID_NAMING = 'r{row}c{col}';

export function gridKey(naming: string, row: number, col: number): string {
  return naming.replaceAll('{row}', String(row)).replaceAll('{col}', String(col));
}

/** Parse `{row}`/`{col}` back out of a key built with `naming`, e.g. `r5c3` -> { row: 5, col: 3 }. */
export function parseGridKey(
  naming: string,
  key: string,
): { row: number; col: number } | undefined {
  const parts = naming.split(/(\{row\}|\{col\})/);
  const order: ('row' | 'col')[] = [];
  const source = parts
    .map((p) => {
      if (p === '{row}' || p === '{col}') {
        order.push(p === '{row}' ? 'row' : 'col');
        return '([1-9]\\d*)';
      }
      return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  const m = new RegExp(`^${source}$`).exec(key);
  if (!m || order.length !== 2 || order[0] === order[1]) return undefined;
  const value = (k: 'row' | 'col') => Number(m[order.indexOf(k) + 1]);
  return { row: value('row'), col: value('col') };
}

/**
 * Concrete positions of a spread, sorted by `order` then key:
 * - `grid`: `r{row}c{col}` cells (or the `naming` template), row-major `order`, and
 *   `house = (row-1)*cols + col` when `houses.source = card_numbers`; listed positions override
 *   the generated cell with the same key or add cells (e.g. a short bottom row);
 * - `min_cards`/`max_cards`: `line-1..line-N` for N = `cardCount`, evenly spaced on one row;
 * - otherwise the listed positions.
 * Explicit `house` beats `houses.map`, which beats `card_numbers`.
 * Throws RangeError when `cardCount` is outside `[min_cards, max_cards]` or not a positive integer.
 */
export function expandSpread(spread: Spread, options: ExpandOptions = {}): ExpandedPosition[] {
  const byKey = new Map<string, ExpandedPosition>();
  const { layout } = spread;
  const naming = layout.naming ?? DEFAULT_GRID_NAMING;
  const grid = layout.type === 'grid' && layout.cols !== undefined && layout.rows !== undefined;

  if (grid) {
    const cols = layout.cols ?? 0;
    for (let row = 1; row <= (layout.rows ?? 0); row++) {
      for (let col = 1; col <= cols; col++) {
        const key = gridKey(naming, row, col);
        byKey.set(key, {
          key,
          order: (row - 1) * cols + col,
          optional: false,
          allow_stack: false,
          row,
          col,
          generated: true,
        });
      }
    }
  }

  const count = lineCount(spread, options.cardCount);
  for (let i = 1; i <= count; i++) {
    const key = `line-${i}`;
    byKey.set(key, {
      key,
      order: i,
      x: (i - 0.5) / count,
      y: 0.5,
      optional: false,
      allow_stack: false,
      generated: true,
    });
  }

  for (const p of spread.positions) {
    const generated = byKey.get(p.key);
    const cell = generated ?? (grid ? parseGridKey(naming, p.key) : undefined);
    byKey.set(p.key, {
      ...(cell && { row: cell.row, col: cell.col }),
      ...explicit(p),
      generated: false,
    });
  }

  const cols = layout.cols ?? 0;
  const map = spread.houses?.map;
  const out = [...byKey.values()];
  for (const p of out) {
    const listed = spread.positions.find((q) => q.key === p.key)?.house;
    const mapped = map && Object.hasOwn(map, p.key) ? map[p.key] : undefined;
    const numbered =
      spread.houses?.source === 'card_numbers' && p.row !== undefined && p.col !== undefined
        ? (p.row - 1) * cols + p.col
        : undefined;
    const house = listed ?? mapped ?? numbered;
    if (house !== undefined) p.house = house;
  }
  return out.sort((a, b) => a.order - b.order || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

const COPIED = [
  'key',
  'order',
  'label',
  'meaning',
  'x',
  'y',
  'w',
  'rotation',
  'group',
  'house',
] as const;

function explicit(p: Lenient<SpreadPosition>): Omit<ExpandedPosition, 'generated'> {
  const copied = Object.fromEntries(COPIED.flatMap((k) => (p[k] === undefined ? [] : [[k, p[k]]])));
  // `key` and `order` are required in the schema, so the copy has them.
  return {
    ...(copied as Pick<ExpandedPosition, 'key' | 'order'>),
    optional: p.optional ?? false,
    allow_stack: p.allow_stack ?? false,
  };
}

function lineCount(spread: Spread, cardCount: number | undefined): number {
  const { min_cards: min, max_cards: max } = spread;
  if (min === undefined && max === undefined) return 0;
  const n = cardCount ?? max ?? min ?? 0;
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    (min !== undefined && n < min) ||
    (max !== undefined && n > max)
  ) {
    throw new RangeError(
      `spread ${spread.id} takes ${min ?? 1} to ${max ?? 'any number of'} cards, got ${n}`,
    );
  }
  return n;
}

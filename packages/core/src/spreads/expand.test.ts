import { describe, expect, test } from 'vitest';
import type { SpreadManifest } from '../packs/types.js';
import { expandSpread, parseGridKey } from './expand.js';

const base = {
  schema: 'seshatlas/spread/v1',
  version: '1.0.0',
  name: 'x',
  license: { spdx: 'CC0-1.0' },
} as const;
const spread = (
  s: Partial<SpreadManifest> & Pick<SpreadManifest, 'id' | 'layout' | 'positions'>,
): SpreadManifest => ({ ...base, ...s });

describe('grid spreads', () => {
  test('lenormand-box-9: generated cells, row-major order, centre overridden', () => {
    const out = expandSpread(
      spread({
        id: 'lenormand-box-9',
        layout: { type: 'grid', cols: 3, rows: 3, naming: 'r{row}c{col}' },
        positions: [{ key: 'r2c2', order: 5, label: { en: 'Focus' }, group: 'centre' }],
      }),
    );
    expect(out.map((p) => p.key)).toEqual([
      'r1c1',
      'r1c2',
      'r1c3',
      'r2c1',
      'r2c2',
      'r2c3',
      'r3c1',
      'r3c2',
      'r3c3',
    ]);
    expect(out.map((p) => p.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(out[4]).toEqual({
      key: 'r2c2',
      order: 5,
      label: { en: 'Focus' },
      group: 'centre',
      row: 2,
      col: 2,
      optional: false,
      allow_stack: false,
      generated: false,
    });
    expect(out[0]).toEqual({
      key: 'r1c1',
      order: 1,
      row: 1,
      col: 1,
      optional: false,
      allow_stack: false,
      generated: true,
    });
    expect(out.some((p) => p.house !== undefined)).toBe(false);
  });

  test('grand-tableau-9x4: house n = position n with houses.source = card_numbers', () => {
    const out = expandSpread(
      spread({
        id: 'gt',
        layout: { type: 'grid', cols: 9, rows: 4 },
        houses: { source: 'card_numbers' },
        positions: [],
      }),
    );
    expect(out).toHaveLength(36);
    expect(out.every((p) => p.house === p.order)).toBe(true);
    expect(out.find((p) => p.key === 'r2c1')?.house).toBe(10);
    expect(out.find((p) => p.key === 'r4c9')?.house).toBe(36);
  });

  test('grand-tableau-8x4-4: an explicit bottom row of four adds cells with their own houses', () => {
    const bottom = [3, 4, 5, 6].map((col, i) => ({
      key: `r5c${col}`,
      order: 33 + i,
      house: 33 + i,
    }));
    const out = expandSpread(
      spread({
        id: 'gt84',
        layout: { type: 'grid', cols: 8, rows: 4 },
        houses: { source: 'card_numbers' },
        positions: bottom,
      }),
    );
    expect(out).toHaveLength(36);
    expect(out.slice(32).map((p) => [p.key, p.order, p.house, p.row, p.col])).toEqual([
      ['r5c3', 33, 33, 5, 3],
      ['r5c4', 34, 34, 5, 4],
      ['r5c5', 35, 35, 5, 5],
      ['r5c6', 36, 36, 5, 6],
    ]);
  });

  test('house precedence: explicit, then houses.map, then card numbers', () => {
    const out = expandSpread(
      spread({
        id: 'h',
        layout: { type: 'grid', cols: 2, rows: 1 },
        houses: { source: 'card_numbers', map: { r1c1: 7, r1c2: 8 } },
        positions: [{ key: 'r1c2', order: 2, house: 3 }],
      }),
    );
    expect(out.map((p) => p.house)).toEqual([7, 3]);
  });

  test('custom naming round-trips', () => {
    const out = expandSpread(
      spread({
        id: 'n',
        layout: { type: 'grid', cols: 2, rows: 2, naming: 'c{col}-r{row}' },
        positions: [],
      }),
    );
    expect(out.map((p) => p.key)).toEqual(['c1-r1', 'c2-r1', 'c1-r2', 'c2-r2']);
    expect(parseGridKey('c{col}-r{row}', 'c2-r1')).toEqual({ row: 1, col: 2 });
    expect(parseGridKey('r{row}.c{col}', 'r1xc2')).toBeUndefined(); // `.` is literal
    expect(parseGridKey('r{row}', 'r1')).toBeUndefined();
  });
});

describe('variable-length lines', () => {
  const line = spread({
    id: 'lenormand-line',
    layout: { type: 'free', aspect: 4 },
    min_cards: 3,
    max_cards: 9,
    positions: [],
  });
  test('line-1..N evenly spaced for the cards laid', () => {
    const out = expandSpread(line, { cardCount: 5 });
    expect(out.map((p) => p.key)).toEqual(['line-1', 'line-2', 'line-3', 'line-4', 'line-5']);
    expect(out.map((p) => p.x)).toEqual([0.1, 0.3, 0.5, 0.7, 0.9]);
    expect(out.every((p) => p.y === 0.5 && p.generated)).toBe(true);
  });
  test('defaults to max_cards', () => {
    expect(expandSpread(line)).toHaveLength(9);
  });
  test.each([2, 10, 3.5, 0])('%d cards is outside the range', (n) => {
    expect(() => expandSpread(line, { cardCount: n })).toThrow(RangeError);
  });
});

describe('free and list spreads', () => {
  test('sorted by order; defaults filled; undefined fields dropped', () => {
    const out = expandSpread({
      ...base,
      id: 'three',
      layout: { type: 'free' },
      positions: [
        { key: 'p2', order: 2, x: 0.5, y: 0.5, optional: true },
        { key: 'p1', order: 1, x: 0.2, y: 0.5, label: undefined },
      ],
    });
    expect(out).toEqual([
      {
        key: 'p1',
        order: 1,
        x: 0.2,
        y: 0.5,
        optional: false,
        allow_stack: false,
        generated: false,
      },
      { key: 'p2', order: 2, x: 0.5, y: 0.5, optional: true, allow_stack: false, generated: false },
    ]);
  });
  test('layout none with no positions', () => {
    expect(
      expandSpread(spread({ id: 'iching-cast', layout: { type: 'none' }, positions: [] })),
    ).toEqual([]);
  });
});

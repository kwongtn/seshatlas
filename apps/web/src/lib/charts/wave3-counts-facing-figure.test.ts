// The pure parts of the two pictures of MM.D wave 3 that the Western and Feng Shui tabs own (no DOM): the twelve cells of the elements and
// modalities grid, the arrows over it and its table twin, and the 24 mountains of the facing ring, their exact shapes and the arrows
// along the ring; plus what each picture publishes for "Save as a picture". Payloads are computed (see `counts-fixtures.ts` and
// `facing-fixtures.ts`), not published values.
import {
  fengShuiFacingOf,
  fengShuiFacingRows,
  fengShuiFacingWords,
  fengShuiMountainKeys,
  fengShuiMountainPath,
  WESTERN_ELEMENTS,
  WESTERN_MODALITIES,
  westernCountsOf,
  westernCountsRows,
  westernCountsWords,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { COUNTS_SIGNS, signsOf, westernCountsPayload } from './counts-fixtures.js';
import { facingPayload } from './facing-fixtures.js';
import { facingMarks, facingNavigate, mountainBox } from './feng-shui-facing-figure.js';
import type { Direction } from './figure.js';
import { exportOptions, type PictureState } from './picture-state.svelte.js';
import { printHref } from './print.js';
import { fengShuiFacingScene, westernCountsScene } from './scene-words.js';
import {
  COUNTS_CELL_KEYS,
  countsMarks,
  countsNavigate,
  countsTable,
} from './western-counts-figure.js';

const ALL: readonly Direction[] = ['Left', 'Right', 'Up', 'Down', 'Home', 'End'];

describe('the grid of the elements and modalities', () => {
  const grid = async (signs?: readonly string[]) => {
    const payload = await westernCountsPayload(signs);
    const input = westernCountsOf(payload, 'en');
    if (input?.status !== 'ok') throw new Error('no grid');
    const scene = westernCountsScene(input, 'en', 'labelled');
    if (!scene) throw new Error('no scene');
    return { payload, input, scene };
  };

  it('has twelve cells in reading order: a row for each element, a column for each modality', () => {
    expect(COUNTS_CELL_KEYS).toEqual(
      WESTERN_ELEMENTS.flatMap((e) =>
        WESTERN_MODALITIES.map((m) => `western.counts.cell.${e}.${m}`),
      ),
    );
    expect(COUNTS_CELL_KEYS).toHaveLength(12);
  });

  it('are marks with the text of their row of the table twin, and no box of their own (the frame is a rectangle)', async () => {
    const { input, scene } = await grid();
    const marks = countsMarks(scene);
    expect(marks.map((m) => m.key)).toEqual([...COUNTS_CELL_KEYS]);
    const table = countsTable(input, westernCountsWords('en'));
    const rows = table?.rows ?? [];
    marks.forEach((m, i) => {
      const [element, modality] = [rows[Math.floor(i / 3)]?.[0], table?.head[(i % 3) + 1]];
      expect(m.label).toBe(`${element}, ${modality}: ${rows[Math.floor(i / 3)]?.[(i % 3) + 1]}`);
      expect(m.box).toBeUndefined();
      expect(m.shape).toBeUndefined();
    });
  });

  it('walks the grid by the arrow, stays at an edge (no wrap), and Home and End are the first and the last cell', () => {
    const at = (e: number, m: number) => COUNTS_CELL_KEYS[e * 3 + m] as string;
    expect(countsNavigate(at(0, 0), 'Right')).toBe(at(0, 1));
    expect(countsNavigate(at(0, 2), 'Right')).toBe(at(0, 2));
    expect(countsNavigate(at(0, 0), 'Left')).toBe(at(0, 0));
    expect(countsNavigate(at(1, 0), 'Left')).toBe(at(1, 0));
    expect(countsNavigate(at(0, 1), 'Down')).toBe(at(1, 1));
    expect(countsNavigate(at(3, 1), 'Down')).toBe(at(3, 1));
    expect(countsNavigate(at(0, 1), 'Up')).toBe(at(0, 1));
    expect(countsNavigate(at(3, 1), 'Up')).toBe(at(2, 1));
    expect(countsNavigate(at(2, 1), 'Home')).toBe(at(0, 0));
    expect(countsNavigate(at(1, 1), 'End')).toBe(at(3, 2));
    expect(countsNavigate('western.counts.frame', 'Right')).toBe('western.counts.frame');
    for (const k of COUNTS_CELL_KEYS)
      for (const d of ALL) expect(COUNTS_CELL_KEYS).toContain(countsNavigate(k, d));
  });

  it('has a table twin that equals the builder rows cell by cell and the bodies counted by hand, with no total', async () => {
    const { payload, input } = await grid();
    const table = countsTable(input, westernCountsWords('en'));
    expect(table?.head).toEqual(['Elements', 'Cardinal', 'Fixed', 'Mutable']);
    expect(table?.rows.map((r) => r[0])).toEqual(['Fire', 'Earth', 'Air', 'Water']);
    expect(table?.rows.map((r) => r.slice(1))).toEqual(
      westernCountsRows(input).map((r) => r.cells.map((c) => String(c.count))),
    );
    // Counted here, sign by sign (a sign is one element and one modality): Aries is fire and cardinal, Taurus earth and fixed, and so on.
    const KIND: Record<string, [number, number]> = {
      aries: [0, 0],
      taurus: [1, 1],
      gemini: [2, 2],
      cancer: [3, 0],
      leo: [0, 1],
      virgo: [1, 2],
      libra: [2, 0],
      scorpio: [3, 1],
      sagittarius: [0, 2],
      capricorn: [1, 0],
      aquarius: [2, 1],
      pisces: [3, 2],
    };
    const by = Array.from({ length: 4 }, () => [0, 0, 0] as number[]);
    for (const s of signsOf(payload)) {
      const [e, m] = KIND[s] as [number, number];
      (by[e] as number[])[m] = ((by[e] as number[])[m] as number) + 1;
    }
    expect(table?.rows.map((r) => r.slice(1))).toEqual(by.map((r) => r.map(String)));
    // A cell with no body shows 0, and nothing in the table is a total: one number in each cell, a row of four cells.
    expect(by.flat()).toContain(0);
    for (const r of table?.rows ?? []) {
      expect(r).toHaveLength(4);
      for (const c of r.slice(1)) expect(c).toMatch(/^\d+$/);
    }
    const everyBody = signsOf(payload).length;
    expect(
      table?.rows
        .flatMap((r) => r.slice(1))
        .map(Number)
        .reduce((a, b) => a + b, 0),
    ).toBe(everyBody);
  });

  it('takes the bodies the tab counts: the twelve cells read the same bodies as the counts table', async () => {
    const { input } = await grid(['aries']);
    const cells = westernCountsRows(input).flatMap((r) => r.cells.map((c) => c.count));
    expect(cells[0]).toBe(cells.reduce((a, b) => a + b, 0));
    expect(COUNTS_SIGNS).toContain('aries');
  });

  it('draws no table and no mark for the typed state, and none for a payload with no natal chart', () => {
    expect(
      countsTable(
        { status: 'unavailable', reason: 'birth_time_unknown' },
        westernCountsWords('en'),
      ),
    ).toBeNull();
    expect(westernCountsOf({ natal: null } as never, 'en')).toBeNull();
  });
});

describe('the facing ring of the 24 mountains', () => {
  const ring = (
    orientation: 'south_up' | 'north_up' = 'south_up',
    density: 'glyphs' | 'labelled' | 'full' = 'labelled',
  ) => {
    const input = fengShuiFacingOf(facingPayload(), 'en');
    if (input?.kind !== 'ring') throw new Error('no ring');
    const scene = fengShuiFacingScene(input, 'en', density, orientation);
    if (!scene) throw new Error('no scene');
    return { input, scene };
  };

  it('has 24 marks in the order of the circle, each with its exact shape and a box that holds it, in both orientations', () => {
    for (const orientation of ['south_up', 'north_up'] as const) {
      const { scene } = ring(orientation);
      const marks = facingMarks(scene, orientation);
      expect(marks.map((m) => m.key)).toEqual(fengShuiMountainKeys());
      marks.forEach((m, i) => {
        expect(m.shape).toEqual({ kind: 'path', d: fengShuiMountainPath(i + 1, orientation) });
        expect(m.box).toEqual(mountainBox(i + 1, orientation));
        const box = m.box as NonNullable<typeof m.box>;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w).toBeLessThanOrEqual(scene.width);
        expect(box.y + box.h).toBeLessThanOrEqual(scene.height);
        // The four corners of the drawn wedge (the ends of its two arcs) are inside the box.
        const numbers =
          (m.shape?.kind === 'path' ? m.shape.d : '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        for (const [x, y] of [
          [0, 1],
          [7, 8],
          [9, 10],
          [16, 17],
        ] as const) {
          expect(numbers[x]).toBeGreaterThanOrEqual(box.x - 0.01);
          expect(numbers[x]).toBeLessThanOrEqual(box.x + box.w + 0.01);
          expect(numbers[y]).toBeGreaterThanOrEqual(box.y - 0.01);
          expect(numbers[y]).toBeLessThanOrEqual(box.y + box.h + 0.01);
        }
      });
    }
  });

  it('turns the boxes with the orientation: the same mountain stands on the other side of the ring', () => {
    const south = mountainBox(1, 'south_up');
    const north = mountainBox(1, 'north_up');
    expect(south.y).toBeGreaterThan(north.y); // 子 (North) is at the bottom with South at the top
    expect(south.x).toBeCloseTo(north.x, 0);
  });

  it('say what their row of the table says: the number and the name, and the word Facing or Sitting on the two marked ones', () => {
    const { input, scene } = ring();
    const marks = facingMarks(scene, 'south_up');
    const tables = fengShuiFacingRows(input, fengShuiFacingWords('en'));
    expect(tables.map((t) => t.id)).toEqual(['facing', 'mountains']);
    const mountains = tables[1]?.rows ?? [];
    expect(mountains).toHaveLength(24);
    marks.forEach((m, i) => {
      const [number, name, , , mark] = mountains[i] as string[];
      expect(m.label).toBe(`Mountain ${number}: ${name}${mark ? `, ${mark}` : ''}`);
    });
    expect(marks.filter((m) => /Facing$/.test(m.label)).map((m) => m.key)).toEqual([
      'fengshui.facing.mountain.12',
    ]);
    expect(marks.filter((m) => /Sitting$/.test(m.label)).map((m) => m.key)).toEqual([
      'fengshui.facing.mountain.24',
    ]);
    // One number or one name in each cell of the table.
    for (const t of tables)
      for (const r of t.rows) for (const c of r) expect(c).not.toMatch(/\d[\s,;:-]+\d/);
  });

  it('walks the ring clockwise from North in both orientations, stays at the ends (no wrap), and Home and End are the ends', () => {
    const keys = fengShuiMountainKeys();
    expect(facingNavigate(keys[0] as string, 'Right')).toBe(keys[1]);
    expect(facingNavigate(keys[0] as string, 'Down')).toBe(keys[1]);
    expect(facingNavigate(keys[5] as string, 'Left')).toBe(keys[4]);
    expect(facingNavigate(keys[5] as string, 'Up')).toBe(keys[4]);
    expect(facingNavigate(keys[0] as string, 'Left')).toBe(keys[0]);
    expect(facingNavigate(keys[23] as string, 'Right')).toBe(keys[23]);
    expect(facingNavigate(keys[9] as string, 'Home')).toBe(keys[0]);
    expect(facingNavigate(keys[9] as string, 'End')).toBe(keys[23]);
    for (const k of keys) for (const d of ALL) expect(keys).toContain(facingNavigate(k, d));
  });
});

describe('what each picture publishes for the dialog', () => {
  const state: PictureState = {
    western: null,
    ziwei: null,
    bazi: null,
    vedic: null,
    mesoamerican: null,
    westernCounts: { density: 'full' },
    numerology: null,
    hebrew: null,
    fengshui: {
      density: 'glyphs',
      orientation: 'north_up',
      plate: 'annual',
      kind: 'fengshui-facing',
    },
  };
  it('is the detail for the grid, and the detail and the end at the top (no plate) for the ring', () => {
    expect(exportOptions('western-counts', state)).toEqual({ density: 'full' });
    expect(exportOptions('fengshui-facing', state)).toEqual({
      density: 'glyphs',
      orientation: 'north_up',
    });
  });
  it('is the defaults when the grid is not the picture on the page', () => {
    expect(exportOptions('western-counts', { ...state, westernCounts: null })).toEqual({});
  });
  it('is addressed to the print view with the word of the grid, and the wheel needs none', () => {
    expect(printHref('abc', 'western-astrology', '2026-11-05', 'counts')).toContain(
      'layout=counts',
    );
    expect(printHref('abc', 'western-astrology', '2026-11-05')).not.toContain('layout=');
  });
});

// The pure parts of the Mesoamerican cycles picture (MM.D wave 3, no DOM): the marks of the scene against the rows of its table twin, the
// boxes of the Haab ring (which are path frames), where the arrow keys lead over 281 marks, and the choices the tab publishes for "Save as
// a picture" and the print link. Payloads are core's real ones (computed, not published values), except that 2012-12-21 is Long Count
// 13.0.0.0.0 = Calendar Round 4 Ajaw 3 K'ank'in (SPEC 12.9; published); its position 160 of 260 and Haab position 264 are computed.
import {
  MESO_CYCLES_HAAB,
  mesoamericanCyclesOf,
  mesoamericanCyclesRows,
  mesoamericanCyclesWords,
  tzolkinCellPosition,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { mesoamericanPayloadOf } from './cycles-fixtures.js';
import { storedBefore } from './meso-cycles-fixtures.js';
import { mesoamericanCyclesMarks } from './mesoamerican-cycles-figure.js';
import { mesoamericanCyclesScene } from './scene-words.js';

const DIRECTIONS = ['Left', 'Right', 'Up', 'Down'] as const;
const WORDS = mesoamericanCyclesWords('en');

async function drawn(date: string, density: 'glyphs' | 'labelled' | 'full' = 'labelled') {
  const input = mesoamericanCyclesOf(await mesoamericanPayloadOf(date), 'en');
  if (input?.kind !== 'cycles') throw new Error('no cycles');
  const scene = mesoamericanCyclesScene(input, 'en', density);
  if (!scene) throw new Error('no scene');
  return { input, scene, marks: mesoamericanCyclesMarks(scene) };
}

describe('the payload', () => {
  it('carries the two lists of names the provider writes (the picture is not in its typed state by default)', async () => {
    const p = await mesoamericanPayloadOf('2012-12-21');
    expect(p.labels.day_signs).toHaveLength(20);
    expect(p.labels.haab_months).toHaveLength(19);
    expect(mesoamericanCyclesOf(p, 'en')?.kind).toBe('cycles');
    expect(mesoamericanCyclesOf(storedBefore(p), 'en')?.kind).toBe('state');
  });
});

describe('the marks', () => {
  it('are the 260 cells row by row, the 19 periods in the order of the year and the two entries of the Round', async () => {
    const { marks } = await drawn('2012-12-21');
    const keys = marks.specs.map((s) => s.key);
    const cells: string[] = [];
    for (let s = 1; s <= 20; s++)
      for (let k = 1; k <= 13; k++) cells.push(`meso.cycles.tzolkin.${tzolkinCellPosition(s, k)}`);
    expect(keys).toEqual([
      ...cells,
      ...Array.from({ length: 19 }, (_, i) => `meso.cycles.haab.${i + 1}`),
      'meso.cycles.round.tzolkin',
      'meso.cycles.round.haab',
    ]);
    expect(keys).toHaveLength(281);
    expect(new Set(keys).size).toBe(281);
  });

  it('say what the rows of the table twin say, one number or name for each cell', async () => {
    const { input, marks } = await drawn('2012-12-21');
    const rows = mesoamericanCyclesRows(input, WORDS);
    const label = (key: string) => marks.specs.find((s) => s.key === key)?.label;
    const tzolkin = rows.find((r) => r.id === 'tzolkin');
    expect(tzolkin?.rows).toHaveLength(20);
    for (const [s, row] of (tzolkin?.rows ?? []).entries())
      for (let k = 1; k <= 13; k++) {
        const p = Number(row[1 + k]);
        expect(p).toBe(tzolkinCellPosition(s + 1, k));
        // the one cell of the date and the 12 more of its thirteen-day group have their own sentence
        expect(label(`meso.cycles.tzolkin.${p}`), `${p}`).toMatch(
          new RegExp(`^Position ${p} of 260: ${k} ${row[1]}(,|$)`),
        );
      }
    expect(label('meso.cycles.tzolkin.160')).toBe('Position 160 of 260: 4 Ajaw, the date');
    expect(marks.specs.filter((s) => s.label.endsWith(', the date')).map((s) => s.key)).toEqual([
      'meso.cycles.tzolkin.160',
    ]);
    expect(
      marks.specs.filter((s) => s.label.includes('in the thirteen-day group of the date')),
    ).toHaveLength(12);
    const haab = rows.find((r) => r.id === 'haab');
    expect(haab?.rows).toHaveLength(19);
    for (const [i, row] of (haab?.rows ?? []).entries()) {
      const days = Number(row[2]);
      const base = `Period ${i + 1}: ${row[1]}, ${days} days`;
      expect(label(`meso.cycles.haab.${i + 1}`)).toBe(
        row[3] === 'Date' ? `${base}, the date: day 3` : base,
      );
    }
    expect(label('meso.cycles.haab.14')).toBe("Period 14: K'ank'in, 20 days, the date: day 3");
    expect(label('meso.cycles.haab.19')).toBe('Period 19: Wayeb, 5 days');
    expect(label('meso.cycles.round.tzolkin')).toBe("Tzolk'in 4 Ajaw, position 160 of 260");
    expect(label('meso.cycles.round.haab')).toBe("Haab 3 K'ank'in, position 264 of 365");
  });

  it('give a cell its frame and a period its own box and its exact path, all inside the picture', async () => {
    const { scene, marks } = await drawn('2012-12-21');
    for (const s of marks.specs) {
      const ring = s.key.startsWith('meso.cycles.haab.');
      if (!ring) {
        expect(s.box, s.key).toBeUndefined();
        expect(s.shape, s.key).toBeUndefined();
        continue;
      }
      expect(s.shape?.kind, s.key).toBe('path');
      expect(s.box?.w, s.key).toBeGreaterThan(0);
      expect(s.box?.h, s.key).toBeGreaterThan(0);
      expect(s.box?.x).toBeGreaterThanOrEqual(0);
      expect(s.box?.y).toBeGreaterThanOrEqual(0);
      expect((s.box?.x ?? 0) + (s.box?.w ?? 0)).toBeLessThanOrEqual(scene.width);
      expect((s.box?.y ?? 0) + (s.box?.h ?? 0)).toBeLessThanOrEqual(scene.height);
    }
  });

  it('put the boxes of the 19 periods round one ring: as wide as its outer circle, about its centre', async () => {
    const { marks } = await drawn('2012-12-21');
    const boxes = marks.specs.filter((s) => s.key.startsWith('meso.cycles.haab.'));
    expect(boxes).toHaveLength(19);
    const x0 = Math.min(...boxes.map((s) => s.box?.x ?? 0));
    const y0 = Math.min(...boxes.map((s) => s.box?.y ?? 0));
    const x1 = Math.max(...boxes.map((s) => (s.box?.x ?? 0) + (s.box?.w ?? 0)));
    const y1 = Math.max(...boxes.map((s) => (s.box?.y ?? 0) + (s.box?.h ?? 0)));
    expect(x1 - x0).toBeCloseTo(2 * MESO_CYCLES_HAAB.rOut, 0);
    expect(y1 - y0).toBeCloseTo(2 * MESO_CYCLES_HAAB.rOut, 0);
    expect((x0 + x1) / 2).toBeCloseTo(MESO_CYCLES_HAAB.cx, 0);
    // the five-day period is the narrow one: its box is smaller than any of the eighteen
    const area = (s: (typeof boxes)[number]) => (s.box?.w ?? 0) * (s.box?.h ?? 0);
    const last = boxes[18] as (typeof boxes)[number];
    for (const b of boxes.slice(0, 18)) expect(area(b)).toBeGreaterThan(area(last));
  });

  it('are the same 281 at every detail, and none for the other two states', async () => {
    for (const density of ['glyphs', 'full'] as const)
      expect((await drawn('2026-03-29', density)).marks.specs).toHaveLength(281);
    const stored = mesoamericanCyclesOf(
      storedBefore(await mesoamericanPayloadOf('2012-12-21')),
      'en',
    );
    expect(stored).toEqual({ kind: 'state', reason: 'not_stored' });
    const none = mesoamericanCyclesOf(
      { ...(await mesoamericanPayloadOf('2012-12-21')), tzolkin: null } as never,
      'en',
    );
    expect(none).toBeNull();
    expect(mesoamericanCyclesScene(none, 'en', 'labelled')).toBeNull();
  });
});

describe('the arrow keys over the 281 marks', () => {
  it('step to the cell beside or above or below in the table, and stay at its edges', async () => {
    const { marks } = await drawn('2012-12-21');
    const at = (s: number, k: number) => `meso.cycles.tzolkin.${tzolkinCellPosition(s, k)}`;
    const go = marks.navigate;
    expect(go(at(5, 6), 'Right')).toBe(at(5, 7));
    expect(go(at(5, 6), 'Left')).toBe(at(5, 5));
    expect(go(at(5, 6), 'Down')).toBe(at(6, 6));
    expect(go(at(5, 6), 'Up')).toBe(at(4, 6));
    expect(go(at(5, 13), 'Right')).toBe(at(5, 13));
    expect(go(at(5, 1), 'Left')).toBe(at(5, 1));
    expect(go(at(1, 6), 'Up')).toBe(at(1, 6));
  });

  it('lead from the last row of the table into the ring, and Home and End go to the first and the last mark', async () => {
    const { marks } = await drawn('2012-12-21');
    const go = marks.navigate;
    const keys = marks.specs.map((s) => s.key);
    expect(go(keys[100] as string, 'Home')).toBe(keys[0]);
    expect(go(keys[100] as string, 'End')).toBe('meso.cycles.round.haab');
    expect(go(`meso.cycles.tzolkin.${tzolkinCellPosition(20, 7)}`, 'Down')).toMatch(
      /^meso\.cycles\.haab\.\d+$/,
    );
    expect(go('meso.cycles.round.tzolkin', 'Down')).toBe('meso.cycles.round.haab');
    expect(go('meso.cycles.round.haab', 'Up')).toBe('meso.cycles.round.tzolkin');
  });

  it('never lead to a key that is not a mark, and a key that is not a mark stays where it is', async () => {
    const { marks } = await drawn('2012-12-21');
    const keys = new Set(marks.specs.map((s) => s.key));
    for (const k of keys)
      for (const d of [...DIRECTIONS, 'Home', 'End'] as const)
        expect(keys.has(marks.navigate(k, d)), `${k} ${d}`).toBe(true);
    expect(marks.navigate('meso.cycles.sign.3', 'Right')).toBe('meso.cycles.sign.3');
  });

  it('reach every one of the 281 marks from the first by the four arrows', async () => {
    const { marks } = await drawn('2012-12-21');
    const keys = marks.specs.map((s) => s.key);
    const seen = new Set([keys[0] as string]);
    const todo = [keys[0] as string];
    while (todo.length > 0) {
      const k = todo.pop() as string;
      for (const d of DIRECTIONS) {
        const next = marks.navigate(k, d);
        if (!seen.has(next)) {
          seen.add(next);
          todo.push(next);
        }
      }
    }
    expect(keys.filter((k) => !seen.has(k))).toEqual([]);
  });
});

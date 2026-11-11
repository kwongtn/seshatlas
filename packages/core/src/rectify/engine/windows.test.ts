import { describe, expect, it } from 'vitest';
import type { CaseSettings, IntervalSet, TzSegment } from '../types.js';
import { type Combo, combosOf } from './plan.js';
import { sweepWindows, toWindow } from './windows.js';

const H = 3_600_000;
const set = (...xs: [number, number][]): IntervalSet =>
  xs.map(([start, end]) => ({ start: start * H, end: end * H }));

describe('sweepWindows', () => {
  it('one variant: its intervals', () => {
    expect(sweepWindows([set([0, 2], [5, 6])])).toEqual([
      { start: 0, end: 2 * H, members: [0] },
      { start: 5 * H, end: 6 * H, members: [0] },
    ]);
  });
  it('cuts where the set of variants changes and names every variant that fits', () => {
    expect(sweepWindows([set([0, 4]), set([2, 6]), set([2, 4])])).toEqual([
      { start: 0, end: 2 * H, members: [0] },
      { start: 2 * H, end: 4 * H, members: [0, 1, 2] },
      { start: 4 * H, end: 6 * H, members: [1] },
    ]);
  });
  it('variants with the same instants share one window', () => {
    expect(sweepWindows([set([1, 3]), set([1, 3])])).toEqual([
      { start: H, end: 3 * H, members: [0, 1] },
    ]);
  });
  it('a swap at one instant is two windows; a variant that ends where another starts leaves no gap and no overlap', () => {
    expect(sweepWindows([set([0, 2]), set([2, 4])])).toEqual([
      { start: 0, end: 2 * H, members: [0] },
      { start: 2 * H, end: 4 * H, members: [1] },
    ]);
  });
  it('nothing in, nothing out', () => {
    expect(sweepWindows([])).toEqual([]);
    expect(sweepWindows([[], []])).toEqual([]);
  });
});

describe('toWindow', () => {
  const settings = {
    places: [{ id: 'p1', lat: 3, lon: 101, tz: 'Asia/Kuala_Lumpur' }],
    gender: 'male',
    civil: [
      { id: 'a', kind: 'tz_rule' },
      { id: 'b', kind: 'manual_offset', minutes: 540 },
    ],
    schools: [{ id: 's', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' }],
  } as unknown as CaseSettings;
  const segs: TzSegment[] = [{ from: 0, to: 10 * 86_400_000, offset_s: 28_800 }];
  const combos: Combo[] = combosOf(settings, { source: { kind: 'manual' }, places: { p1: segs } });
  it('reads the clock of each civil rule, rounds the edges outward to whole seconds, and lists the answers that were evaluated', () => {
    const w = toWindow(
      { start: 3_600_000 + 400, end: 7_200_000 + 400, members: [0, 1] },
      combos,
      [new Set(['x', 'a']), new Set(['b'])],
      (c) =>
        c.civil.kind === 'manual_offset'
          ? [{ from: 0, to: 86_400_000 * 10, offset_s: 32_400 }]
          : segs,
    );
    expect(w.id).toBe(`${3_600_400}-${7_200_400}`);
    expect(w.local).toEqual([
      {
        civil: 'a',
        place: 'p1',
        from: '1970-01-01T09:00:00',
        to: '1970-01-01T10:00:01',
        offset_s: 28_800,
      },
      {
        civil: 'b',
        place: 'p1',
        from: '1970-01-01T10:00:00',
        to: '1970-01-01T11:00:01',
        offset_s: 32_400,
      },
    ]);
    expect(w.supported_by).toEqual(['a', 'b', 'x']);
    expect(w.variants).toHaveLength(2);
  });
});

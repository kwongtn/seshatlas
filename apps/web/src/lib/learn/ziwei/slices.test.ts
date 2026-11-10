// 流分 and 流秒 in the browser (M8.5 L6a): the slice shown for an instant is `sliceAt`'s, and a move to slice k lands on the slice `sliceAt` calls k,
// for every slice of the 时辰 and of the 流分, at the edges and one second either side. No place, no sunrise (the rule is clock-only).
import { epochMs, sliceAt } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { clockOf, slicesAt, startOfSlice } from './slices.js';
import { OWNER_TZ, realFlow } from './test-data.js';

const AT = epochMs('2026-11-10T20:15:00+08:00');
const flow = await realFlow([AT]);
const item = flow.items[0] as (typeof flow.items)[number];

describe('slicesAt is sliceAt on the item and its tables', () => {
  it('gives 流分 then 流秒 holding the instant, with spans that are readings of the used clock', () => {
    const s = slicesAt(flow, item, AT, OWNER_TZ);
    expect(s?.map((x) => x.layer)).toEqual(['liu_fen', 'liu_miao']);
    expect(s).toEqual(
      sliceAt(
        {
          clock: clockOf(AT, OWNER_TZ),
          start: item.hourly.shichen.from_clock,
          index: item.hourly.index,
          stem: item.hourly.stem_key,
        },
        flow.slice_tables,
      ),
    );
    const fen = s?.[0];
    expect(fen && fen.from <= clockOf(AT, OWNER_TZ) && clockOf(AT, OWNER_TZ) < fen.to).toBe(true);
  });
  it('an instant outside the 时辰 of the item has no slices (the item is not the one for it)', () => {
    expect(slicesAt(flow, item, AT + 3 * 3_600_000, OWNER_TZ)).toBeUndefined();
  });
});

describe('startOfSlice finds the start of slice k with sliceAt only', () => {
  it('every 流分 of the 时辰: the instant it returns is the first second of that slice, one second before is the slice before', () => {
    for (let k = 0; k < 12; k++) {
      const ms = startOfSlice(flow, item, AT, OWNER_TZ, 'liu_fen', k) as number;
      expect(ms).toBeDefined();
      const at = slicesAt(flow, item, ms, OWNER_TZ);
      expect(at?.[0]?.ordinal, `at ${k}`).toBe(k);
      expect(clockOf(ms, OWNER_TZ)).toBe(at?.[0]?.from);
      if (k > 0) expect(slicesAt(flow, item, ms - 1000, OWNER_TZ)?.[0]?.ordinal).toBe(k - 1);
    }
  });
  it('every 流秒 of the current 流分, and the 流分 stays the same', () => {
    const fen = slicesAt(flow, item, AT, OWNER_TZ)?.[0]?.ordinal;
    for (let j = 0; j < 12; j++) {
      const ms = startOfSlice(flow, item, AT, OWNER_TZ, 'liu_miao', j) as number;
      const at = slicesAt(flow, item, ms, OWNER_TZ);
      expect(at?.[1]?.ordinal).toBe(j);
      expect(at?.[0]?.ordinal).toBe(fen);
      expect(clockOf(ms, OWNER_TZ)).toBe(at?.[1]?.from);
    }
  });
  it('an ordinal that is not in the parent gives nothing', () => {
    expect(startOfSlice(flow, item, AT, OWNER_TZ, 'liu_fen', 12)).toBeUndefined();
    expect(startOfSlice(flow, item, AT, OWNER_TZ, 'liu_fen', -1)).toBeUndefined();
  });
});

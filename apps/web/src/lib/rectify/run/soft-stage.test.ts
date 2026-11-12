import type { DerivePlan } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { HARD_WINDOWS, softResultFor, support } from './run.fakes.js';
import { estimateOf, resultOf } from './run.fixtures.js';
import { combineEstimates, mergeSoft, softGroups } from './soft-stage.js';

describe('softGroups', () => {
  it('groups the techniques by the runner the plan chose, ids sorted, browser first', () => {
    const plan: DerivePlan = {
      hard: 'browser-worker',
      soft: [
        { technique: 'z', runner: 'server', serves: ['ephemeris.swiss'] },
        { technique: 'b', runner: 'browser-worker', serves: ['kernel.pillars'] },
        { technique: 'a', runner: 'browser-worker', serves: ['kernel.angles'] },
      ],
      unavailable: [],
    };
    expect(softGroups(plan)).toEqual([
      { runner: 'browser-worker', ids: ['a', 'b'] },
      { runner: 'server', ids: ['z'] },
    ]);
    expect(softGroups({ ...plan, soft: [] })).toEqual([]);
  });
});

describe('combineEstimates', () => {
  it('is the estimate itself for one step, the sum with its own level for several', () => {
    const one = estimateOf('auto', 'browser-worker');
    expect(combineEstimates([one])).toBe(one);
    expect(combineEstimates([])).toBeNull();
    const a = { ...one, point_ms: 400, low_ms: 300, high_ms: 600, notes: ['soft_on' as const] };
    const b = { ...estimateOf('auto', 'server'), point_ms: 500, low_ms: 300, high_ms: 700 };
    const both = combineEstimates([a, b]);
    // Each step is under the second, the two together are not: the level follows the sum.
    expect(both).toMatchObject({
      point_ms: 900,
      low_ms: 600,
      high_ms: 1300,
      level: 'run',
      runner: 'server',
    });
    expect(both?.notes).toEqual(['soft_on']);
  });
});

describe('mergeSoft', () => {
  const input = { windows: HARD_WINDOWS } as Parameters<typeof softResultFor>[0];

  it('one result is returned as it is', () => {
    const r = softResultFor(input);
    expect(mergeSoft([r])).toBe(r);
    expect(() => mergeSoft([])).toThrow(RangeError);
  });

  it('adds the counts and the shifted copies per window, and reads the hold-out as not tested', () => {
    const a = softResultFor(input, 3, 4);
    const b = softResultFor(input, 1, 2);
    const m = mergeSoft([a, b]);
    expect(m.windows.map((w) => w.id)).toEqual(HARD_WINDOWS.map((w) => w.id));
    expect(m.windows[0]?.support).toEqual({
      held: 4,
      tried: 6,
      control: [
        { shift_min: -20, held: 2, tried: 6 },
        { shift_min: 20, held: 0, tried: 6 },
      ],
      holdout_stable: null,
    });
    expect(m.windows[1]?.support?.held).toBe(0);
    expect(m.charts).toEqual({ made: 4, skipped: 2 });
  });

  it('keeps the count of the run that had one when the other counted nothing', () => {
    const a = softResultFor(input, 3, 4);
    const bare = resultOf({ stage: 'soft', windows: HARD_WINDOWS });
    expect(mergeSoft([bare, a]).windows[0]?.support).toEqual(support(3, 4, true));
    expect(mergeSoft([bare, bare]).windows[0]).not.toHaveProperty('support');
  });
});

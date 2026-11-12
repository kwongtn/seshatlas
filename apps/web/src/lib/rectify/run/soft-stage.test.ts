import { type DerivePlan, type DeriveResult, type RuleRef, ruleCounts } from '@seshatlas/core';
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

describe('mergeSoft: which rules held', () => {
  const input = { windows: HARD_WINDOWS } as Parameters<typeof softResultFor>[0];
  const ref = (answer: string, technique: string, rule: string): RuleRef => ({
    answer,
    technique,
    rule,
  });
  /** A soft run over the hard windows with a table; `lists[i]` is the held (and untried) indices of window i. */
  const run = (
    rules: RuleRef[],
    lists: { held: number[]; untried?: number[] }[],
    tried = rules.length,
  ): DeriveResult => {
    const r = softResultFor(input);
    return {
      ...r,
      rules,
      windows: r.windows.map((w, i) => ({
        ...w,
        support: {
          held: lists[i]?.held.length ?? 0,
          tried: tried * w.variants.length - (lists[i]?.untried?.length ?? 0),
          control: [],
          holdout_stable: true,
          held_rules: lists[i]?.held ?? [],
          ...(lists[i]?.untried ? { untried_rules: lists[i]?.untried } : {}),
        },
      })),
    };
  };
  const A = [ref('marriage', 'tA', 'r1'), ref('marriage', 'tA', 'r2')];
  const B = [ref('marriage', 'tB', 'r1'), ref('marriage#2', 'tB', 'r1')];

  it('puts the tables together and moves the indices, and the lists still add up to the counts', () => {
    const m = mergeSoft([
      run(A, [{ held: [1] }, { held: [] }]),
      run(B, [{ held: [0, 1] }, { held: [1] }]),
    ]);
    expect(m.rules).toEqual([...A, ...B]);
    expect(m.windows[0]?.support).toMatchObject({
      held: 3,
      held_rules: [1, 2, 3],
      holdout_stable: null,
    });
    expect(m.windows[1]?.support).toMatchObject({ held: 1, held_rules: [3] });
    for (const w of m.windows) {
      const counts = ruleCounts(m.rules ?? [], w);
      expect(counts?.reduce((n, c) => n + c.held, 0)).toBe(w.support?.held);
      expect(counts?.reduce((n, c) => n + c.tried, 0)).toBe(w.support?.tried);
    }
  });

  it('a rule that is in both tables is one entry, and its indices are added without losing one', () => {
    const same = run(
      [A[1] as RuleRef, ref('marriage', 'tB', 'r9')],
      [{ held: [0, 1] }, { held: [] }],
    );
    const m = mergeSoft([run(A, [{ held: [1] }, { held: [] }]), same]);
    expect(m.rules).toEqual([...A, ref('marriage', 'tB', 'r9')]);
    expect(m.windows[0]?.support?.held_rules).toEqual([1, 1, 2]);
    expect(m.windows[0]?.support?.held).toBe(3);
  });

  it('moves the not-tried lists too, and leaves them out where there are none', () => {
    const m = mergeSoft([
      run(A, [{ held: [], untried: [1] }, { held: [] }]),
      run(B, [{ held: [], untried: [0] }, { held: [] }]),
    ]);
    expect(m.windows[0]?.support?.untried_rules).toEqual([1, 2]);
    expect(m.windows[1]?.support).not.toHaveProperty('untried_rules');
    const counts = ruleCounts(m.rules ?? [], m.windows[0] as DeriveResult['windows'][number]);
    expect(counts?.map((c) => c.tried)).toEqual([1, 0, 0, 1]);
  });

  it('drops the lists, and says so by having no table, when one run counted without them (an older result)', () => {
    const m = mergeSoft([run(A, [{ held: [1] }, { held: [] }]), softResultFor(input, 1, 2)]);
    expect(m.rules).toBeUndefined();
    expect(m.windows[0]?.support).toMatchObject({ held: 2, tried: 4, holdout_stable: null });
    expect(m.windows[0]?.support).not.toHaveProperty('held_rules');
  });

  it('keeps the table and lists of the run that counted when the other counted nothing', () => {
    const bare = resultOf({ stage: 'soft', windows: HARD_WINDOWS });
    const a = run(A, [{ held: [0] }, { held: [] }]);
    for (const m of [mergeSoft([bare, a]), mergeSoft([a, bare])]) {
      expect(m.rules).toEqual(A);
      expect(m.windows[0]?.support).toMatchObject({ held_rules: [0] });
    }
  });
});

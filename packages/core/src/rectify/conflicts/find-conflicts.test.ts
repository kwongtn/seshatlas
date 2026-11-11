import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../testing/prng.js';
import { type AnswerKey, Conflict, type RunHooks } from '../types.js';
import { CONFLICT_LIMITS, type FeasibleFn, findConflicts } from './find-conflicts.js';

type Widen = 'civil_time_rule' | 'school';
const keysOf = (n: number): AnswerKey[] =>
  Array.from({ length: n }, (_, i) => `q${String(i).padStart(3, '0')}`);

/** A synthetic callback: feasible when no listed group is fully present. `widen` ignores the groups named in `eased`. */
function table(groups: string[][], eased: Partial<Record<Widen, true>> = {}) {
  const calls = { n: 0 };
  const feasible: FeasibleFn = async (kept, widen) => {
    calls.n += 1;
    if (widen && eased[widen]) return true;
    const have = new Set<string>(kept);
    return !groups.some((g) => g.every((k) => have.has(k)));
  };
  return { feasible, calls };
}

/** A seeded permutation (P1: nothing is drawn; the name is `permute` for the randomness guard). */
function permute<T>(xs: readonly T[], seed: number): T[] {
  const next = mulberry32(seed);
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

describe('findConflicts', () => {
  it('returns nothing, after one call, when the answers fit', async () => {
    const t = table([['b', 'd']]);
    expect(await findConflicts({ answers: ['a', 'b', 'c'], feasible: t.feasible })).toEqual([]);
    expect(t.calls.n).toBe(1);
    const none = table([]);
    expect(await findConflicts({ answers: [], feasible: none.feasible })).toEqual([]);
    expect(none.calls.n).toBe(0);
  });

  it('names a pair that contradicts as one conflict', async () => {
    const t = table([['q001', 'q003']]);
    expect(await findConflicts({ answers: keysOf(5), feasible: t.feasible })).toEqual([
      { answers: ['q001', 'q003'], likely_causes: ['memory'] },
    ]);
  });

  it('names one answer that contradicts the case on its own', async () => {
    const t = table([['q002']]);
    expect(await findConflicts({ answers: keysOf(4), feasible: t.feasible })).toEqual([
      { answers: ['q002'], likely_causes: ['memory'] },
    ]);
  });

  it('names a group of three that cannot all be true together', async () => {
    const t = table([['q000', 'q002', 'q004']]);
    const r = await findConflicts({ answers: keysOf(6), feasible: t.feasible });
    expect(r.map((c) => c.answers)).toEqual([['q000', 'q002', 'q004']]);
  });

  it('keeps the smallest removal: an answer in two contradictions is named alone', async () => {
    const t = table([
      ['q001', 'q002'],
      ['q001', 'q003'],
    ]);
    const r = await findConflicts({ answers: keysOf(5), feasible: t.feasible });
    expect(r.map((c) => c.answers)).toEqual([['q001']]);
  });

  it('needs two removals for two independent contradictions, and respects maxSet', async () => {
    const groups = [
      ['q000', 'q001'],
      ['q002', 'q003'],
    ];
    const ok = await findConflicts({ answers: keysOf(6), feasible: table(groups).feasible });
    expect(ok.map((c) => c.answers)).toEqual([['q000', 'q001', 'q002', 'q003']]);
    expect(
      await findConflicts({ answers: keysOf(6), feasible: table(groups).feasible, maxSet: 1 }),
    ).toEqual([]);
    const three = [...groups, ['q004', 'q005']];
    const r3 = await findConflicts({
      answers: keysOf(8),
      feasible: table(three).feasible,
      maxSet: 3,
    });
    expect(r3.map((c) => c.answers)).toEqual([keysOf(6)]);
    expect(
      await findConflicts({ answers: keysOf(8), feasible: table(three).feasible, maxSet: 2 }),
    ).toEqual([]);
  });

  it('lists each removal on its own when the group is too big for one conflict', async () => {
    const t = table([keysOf(8)]);
    const r = await findConflicts({ answers: keysOf(8), feasible: t.feasible });
    expect(r).toHaveLength(8);
    expect(r.every((c) => c.answers.length === 1)).toBe(true);
    expect(r.map((c) => c.answers[0])).toEqual(keysOf(8));
  });

  it('adds the civil rule and the school as likely causes only when widening helps', async () => {
    const g = [['q000', 'q001']];
    const base = { answers: keysOf(3) };
    const causes = async (eased: Partial<Record<Widen, true>>) =>
      (await findConflicts({ ...base, feasible: table(g, eased).feasible }))[0]?.likely_causes;
    expect(await causes({})).toEqual(['memory']);
    expect(await causes({ civil_time_rule: true })).toEqual(['memory', 'civil_time_rule']);
    expect(await causes({ school: true })).toEqual(['memory', 'school']);
    expect(await causes({ civil_time_rule: true, school: true })).toEqual([
      'memory',
      'civil_time_rule',
      'school',
    ]);
  });

  it('gives a result the Conflict schema accepts', async () => {
    const r = await findConflicts({
      answers: keysOf(5),
      feasible: table([['q001', 'q004']], { school: true }).feasible,
    });
    for (const c of r) expect(Conflict.parse(c)).toEqual(c);
  });

  it('ignores the order of the input and repeated keys', async () => {
    const groups = [['q007', 'q150']];
    const ks = keysOf(200);
    const want = await findConflicts({ answers: ks, feasible: table(groups).feasible });
    expect(want.map((c) => c.answers)).toEqual([['q007', 'q150']]);
    for (const seed of [1, 2, 3]) {
      const mixed = [...permute(ks, seed), ...ks.slice(0, 10)];
      expect(await findConflicts({ answers: mixed, feasible: table(groups).feasible })).toEqual(
        want,
      );
    }
  });

  it('stays within 5,000 calls with 200 keys, whatever the table', async () => {
    const ks = keysOf(200);
    const next = mulberry32(7);
    // Many pairwise-incompatible pairs: no removal of up to four answers helps, so the search runs to its limit.
    const groups: string[][] = [];
    for (let i = 0; i < 400; i++) {
      const a = Math.floor(next() * 200);
      const b = (a + 1 + Math.floor(next() * 199)) % 200;
      groups.push([ks[a] as string, ks[b] as string]);
    }
    const t = table(groups);
    const first = await findConflicts({ answers: ks, feasible: t.feasible });
    expect(t.calls.n).toBeLessThanOrEqual(CONFLICT_LIMITS.max_calls);
    expect(t.calls.n).toBeGreaterThan(CONFLICT_LIMITS.max_calls - 10);
    const again = table(groups);
    expect(await findConflicts({ answers: permute(ks, 9), feasible: again.feasible })).toEqual(
      first,
    );
    expect(again.calls.n).toBe(t.calls.n);
  });

  it('finds a single bad answer among 200 in about 200 calls', async () => {
    const ks = keysOf(200);
    const t = table([['q123']]);
    const r = await findConflicts({ answers: ks, feasible: t.feasible });
    expect(r).toEqual([{ answers: ['q123'], likely_causes: ['memory'] }]);
    expect(t.calls.n).toBe(1 + 200 + 2);
  });

  it('awaits checkpoint at least every 100 callback calls and passes a cancellation up', async () => {
    const ks = keysOf(200);
    const groups = [
      ks.slice(0, 3),
      ks.slice(10, 13),
      ks.slice(20, 23),
      ks.slice(30, 33),
      ks.slice(40, 43),
    ];
    const t = table(groups);
    let checkpoints = 0;
    const hooks: RunHooks = {
      progress: () => {},
      checkpoint: async () => {
        checkpoints += 1;
      },
    };
    await findConflicts({ answers: ks, feasible: t.feasible }, hooks);
    expect(t.calls.n).toBeGreaterThan(300);
    expect(checkpoints).toBe(Math.floor(t.calls.n / 100));

    const stop: RunHooks = {
      progress: () => {},
      checkpoint: async () => {
        throw new Error('CANCELLED');
      },
    };
    await expect(
      findConflicts({ answers: ks, feasible: table(groups).feasible }, stop),
    ).rejects.toThrow('CANCELLED');
  });
});

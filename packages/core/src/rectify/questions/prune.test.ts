// E7: the question phase is cheap without changing any result. A cache and a bound on the dear questions (the Sun, the angles, the
// Moon) decide how much work is done; the lists must be the bytes of the slow way (no cache, every question scored).
import { describe, expect, it } from 'vitest';
import { buildTzSegments } from '../civil/index.js';
import { buildDeriveInput } from '../engine/input.js';
import { variantKey, variantsOf } from '../engine/variants.js';
import { measure } from '../interval/index.js';
import { evaluateHard, KernelCache } from '../predicates/index.js';
import { goldenPack } from '../testing/golden.js';
import { mulberry32 } from '../testing/prng.js';
import {
  CaseSettings,
  type DeriveInput,
  type HardPredicateSpec,
  type IntervalSet,
  type PredicateContext,
  type Question,
  type QuestionPack,
  SUN_STATE_OPTIONS,
} from '../types.js';
import { planQuestions, selectNext, settleList } from './index.js';

const DAY = 86_400_000;
const utc = (s: string): number => Date.parse(s);
const SHANGHAI = { id: 'p1', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' };

const tzOf = (tz: string) => ({
  source: { kind: 'server' as const },
  places: { p1: buildTzSegments(tz, utc('1989-12-01T00:00:00Z'), utc('2012-02-01T00:00:00Z')) },
});

function caseOf(
  pack: QuestionPack,
  years: number,
  over: { place?: typeof SHANGHAI; gender?: 'unknown' | 'female'; schools?: number } = {},
): { input: DeriveInput; feasible: Map<string, IntervalSet> } {
  const place = over.place ?? SHANGHAI;
  const settings = CaseSettings.parse({
    range: { from: '1990-01-01', to: `${1990 + years - 1}-12-31`, entered_as: 'solar' },
    places: [place],
    gender: over.gender ?? 'female',
    ...(over.schools === 2
      ? {
          schools: [
            { id: 'a', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
            {
              id: 'b',
              late_zi_next_day: false,
              true_solar_time: false,
              year_divide: 'lunar_new_year',
            },
          ],
        }
      : {}),
  });
  const input = buildDeriveInput({
    stage: 'hard',
    runner: 'browser-worker',
    settings,
    answers: {},
    pack,
    tz: { ...tzOf(place.tz) },
  });
  const set: IntervalSet = [
    {
      start: utc('1990-01-01T00:00:00Z') - 9 * 3_600_000,
      end: utc(`${1990 + years}-01-01T00:00:00Z`) - 9 * 3_600_000,
    },
  ];
  return { input, feasible: new Map(variantsOf(settings).map((v) => [variantKey(v), set])) };
}

/** The golden pack with a reliability and an effort per question, drawn by a seeded generator. */
function variedPack(seed: number, boost: readonly string[] = []): QuestionPack {
  const next = mulberry32(seed);
  const base = goldenPack();
  return {
    ...base,
    questions: base.questions.map((q): Question => {
      const lifted = boost.includes(q.id);
      return {
        ...q,
        reliability: lifted ? 0.99 : Math.round((0.3 + 0.69 * next()) * 100) / 100,
        effort: lifted ? 1 : 1 + Math.floor(next() * 5),
      };
    }),
  };
}

const slow = (a: { input: DeriveInput; feasible: Map<string, IntervalSet> }, n?: number) =>
  planQuestions({ ...a, exhaustive: true, ...(n === undefined ? {} : { n }) });
const fast = (a: { input: DeriveInput; feasible: Map<string, IntervalSet> }, n?: number) =>
  planQuestions({ ...a, cache: new KernelCache(), ...(n === undefined ? {} : { n }) });

describe('planQuestions: cache and bound leave the lists as they were', () => {
  it('seeded packs and ranks, a year, n = 1, 5, 20, one or two schools, unknown gender', async () => {
    let skippedSomething = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const a = caseOf(
        variedPack(seed),
        1,
        seed % 3 === 0 ? { gender: 'unknown', schools: 2 } : {},
      );
      for (const n of [1, 5, 20]) {
        let all = 0;
        const want = JSON.stringify(
          await planQuestions(
            { ...a, exhaustive: true, n },
            { checkpoint: async () => void all++ },
          ),
        );
        let turns = 0;
        const got = JSON.stringify(
          await planQuestions(
            { ...a, cache: new KernelCache(), n },
            { checkpoint: async () => void turns++ },
          ),
        );
        expect(got).toBe(want);
        if (turns < all) skippedSomething++;
      }
    }
    // The comparison is not vacuous: the bound really left questions out in some of these cases.
    expect(skippedSomething).toBeGreaterThan(3);
  }, 120_000);

  it('a dear question that is reliable and cheap to ask stays in (the bound does not hide a winner)', async () => {
    const a = caseOf(variedPack(11, ['moon_sign', 'asc_sign', 'mc_sign', 'sun_state']), 2);
    const plan = await fast(a, 5);
    expect(JSON.stringify(plan)).toBe(JSON.stringify(await slow(a, 5)));
    const ids = plan.next.map((q) => q.question);
    expect(ids.some((id) => ['moon_sign', 'asc_sign', 'mc_sign'].includes(id))).toBe(true);
  }, 60_000);

  it('the sync selectors give the lists of planQuestions, with and without the cache', async () => {
    const a = caseOf(variedPack(5), 2);
    const plan = await fast(a, 4);
    expect(selectNext({ ...a, n: 4 })).toEqual(plan.next);
    expect(selectNext({ ...a, n: 4, cache: new KernelCache() })).toEqual(plan.next);
    expect(selectNext({ ...a, n: 4, exhaustive: true })).toEqual(plan.next);
    expect(settleList(a)).toEqual(plan.settle);
  }, 60_000);

  it('no place: the Sun and the angles are not asked, the rest are the same', async () => {
    const base = caseOf(variedPack(3), 1);
    const settings = CaseSettings.parse({
      range: { from: '1990-01-01', to: '1990-12-31', entered_as: 'solar' },
      places: [],
      gender: 'female',
    });
    const input = buildDeriveInput({
      stage: 'hard',
      runner: 'browser-worker',
      settings,
      answers: {},
      pack: variedPack(3),
      tz: { source: { kind: 'manual' }, places: {} },
    });
    const a = {
      input,
      feasible: new Map(
        variantsOf(settings).map((v) => [
          variantKey(v),
          [...([...base.feasible.values()][0] as IntervalSet)],
        ]),
      ),
    };
    expect(JSON.stringify(await fast(a))).toBe(JSON.stringify(await slow(a)));
  }, 60_000);
});

describe('the premise of the bound: the cells of a dear question cover the time', () => {
  const ctxFor = (set: IntervalSet, place: typeof SHANGHAI, margin = 0): PredicateContext =>
    ({
      variant: { civil: 'tz', school: 'common', gender: 'female', place: place.id },
      space: set,
      place,
      civil: { id: 'tz', kind: 'tz_rule' },
      school: {
        id: 'common',
        late_zi_next_day: true,
        true_solar_time: false,
        year_divide: 'lichun',
      },
      segments: tzOf(place.tz).places.p1,
      margin,
      precision: undefined,
      capabilities: new Set([
        'kernel.pillars',
        'kernel.sun',
        'kernel.angles',
        'civil.tz',
        'ephemeris.astronomy',
      ]),
    }) as unknown as PredicateContext;
  const spec = (kind: HardPredicateSpec['kind'], extra: Record<string, unknown> = {}) =>
    ({ kind, ...extra }) as HardPredicateSpec;
  const set: IntervalSet = [
    { start: utc('1991-02-03T05:00:00Z'), end: utc('1992-04-09T11:00:00Z') },
  ];
  const total = measure(set);

  it('twelve signs of the Ascendant, the Midheaven and the Moon add up to the whole time, from the tropics to 66 degrees', () => {
    for (const place of [
      SHANGHAI,
      { id: 'p1', lat: -34, lon: 151, tz: 'Australia/Sydney' },
      { id: 'p1', lat: 66, lon: 18, tz: 'Europe/Oslo' },
      { id: 'p1', lat: 1.3, lon: 103.8, tz: 'Asia/Singapore' },
    ]) {
      const ctx = ctxFor(set, place);
      for (const kind of ['asc_sign', 'mc_sign', 'moon_sign'] as const) {
        let sum = 0;
        for (let sign = 0; sign < 12; sign++)
          sum += measure(evaluateHard({ kind: 'sign', sign }, spec(kind), ctx).intervals);
        expect(Math.abs(sum - total)).toBeLessThan(2_000); // a few whole milliseconds at the edges
      }
    }
  }, 120_000);

  it('the three Sun states cover the time for every pair of thresholds, polar day and night included', () => {
    for (const place of [SHANGHAI, { id: 'p1', lat: 69.6, lon: 19, tz: 'Europe/Oslo' }])
      for (const [dark, light] of [
        [-6, -0.833],
        [-12, -6],
        [-0.833, -6],
      ] as const) {
        const ctx = ctxFor(set, place);
        let sum = 0;
        for (const option of SUN_STATE_OPTIONS)
          sum += measure(
            evaluateHard(
              { kind: 'choice', option },
              spec('sun_state', { dark_below_deg: dark, light_above_deg: light }),
              ctx,
            ).intervals,
          );
        expect(sum).toBeGreaterThanOrEqual(total - 2_000);
      }
  }, 120_000);

  it('the gain never passes the bound: log2 of the cells (12 signs, 3 Sun states)', async () => {
    const a = caseOf(variedPack(21, ['moon_sign', 'asc_sign', 'mc_sign', 'sun_state']), 3);
    const all = await planQuestions({ ...a, exhaustive: true, n: 20 });
    // n = 20 keeps every question that cleared epsilon: the dear ones are among them.
    const gains = new Map(all.next.map((q) => [q.question, q.gain_bits]));
    for (const id of ['moon_sign', 'asc_sign', 'mc_sign'])
      expect(gains.get(id) ?? 0).toBeLessThanOrEqual(Math.log2(12) + 1e-6);
    expect(gains.get('sun_state') ?? 0).toBeLessThanOrEqual(Math.log2(3) + 1e-6);
    expect(gains.size).toBeGreaterThan(8);
  }, 120_000);
});

describe('the 20-year case with no answers', () => {
  it('lists its questions (it took 5 s before the cache and the bound; the numbers are in mre-E7-status.md)', async () => {
    const a = caseOf(variedPack(7), 20);
    const plan = await fast(a);
    expect(plan.next.length).toBeGreaterThan(0);
    expect(measure(a.feasible.values().next().value as IntervalSet)).toBeGreaterThan(
      19 * 365 * DAY,
    );
  }, 60_000);
});

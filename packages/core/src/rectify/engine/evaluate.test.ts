import { describe, expect, it } from 'vitest';
import { buildTzSegments } from '../civil/index.js';
import { intersect, normalize } from '../interval/index.js';
import { evaluateHard } from '../predicates/index.js';
import {
  type AnswerValue,
  type HardPredicateSpec,
  type IntervalSet,
  type Place,
  type PredicateContext,
  RUNNER_PROVIDES,
  type SchoolVariant,
  type VariantKey,
} from '../types.js';
import { chunkDaysOf, evaluateOver, padOf, plannedChunks } from './evaluate.js';
import { Pacer } from './pace.js';

const DAY = 86_400_000;
const KL: Place = { id: 'p1', lat: 3.139, lon: 101.687, tz: 'Asia/Kuala_Lumpur' };
const SHANGHAI: Place = { id: 'p1', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' };
const SCHOOL: SchoolVariant = {
  id: 'common',
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun',
};
const SOLAR: SchoolVariant = { ...SCHOOL, id: 'solar', true_solar_time: true };
const variant = (school: string): VariantKey => ({
  civil: 'tz',
  school,
  gender: 'female',
  place: 'p1',
});
const pace = () => new Pacer({ progress: () => {}, checkpoint: async () => {} });

// A year and a half that crosses a year boundary, a 立春 and a summer-time change in Shanghai (1988).
const FROM = Date.UTC(1987, 11, 20);
const TO = Date.UTC(1989, 5, 20);

function ctxOf(
  place: Place,
  school: SchoolVariant,
  space: IntervalSet,
  margin: number,
): PredicateContext {
  return {
    variant: variant(school.id),
    space,
    place,
    civil: { id: 'tz', kind: 'tz_rule' },
    school,
    segments: buildTzSegments(place.tz, Date.UTC(1900, 0, 1), Date.UTC(2031, 0, 1)),
    margin,
    precision: undefined,
    capabilities: new Set(RUNNER_PROVIDES.server),
  };
}

const CASES: { name: string; spec: HardPredicateSpec; value: AnswerValue; exact: boolean }[] = [
  {
    name: 'pillar_equals (day)',
    spec: { kind: 'pillar_equals', pillar: 'day' },
    value: { kind: 'ganzhi', ganzhi: { stem: 2, branch: 4 } },
    exact: true,
  },
  {
    name: 'pillar_equals (year)',
    spec: { kind: 'pillar_equals', pillar: 'year' },
    value: { kind: 'ganzhi', ganzhi: { stem: 4, branch: 4 } },
    exact: true,
  },
  {
    name: 'hour_branch_in',
    spec: { kind: 'hour_branch_in' },
    value: { kind: 'branches', branches: [0, 6] },
    exact: true,
  },
  {
    name: 'zodiac_animal',
    spec: { kind: 'zodiac_animal' },
    value: { kind: 'branch', branch: 4 },
    exact: true,
  },
  {
    name: 'yun_age',
    spec: { kind: 'yun_age', sect: 1 },
    value: { kind: 'yun_age', years: 3, months: 0, days: 0 },
    exact: true,
  },
  {
    name: 'lunar_date',
    spec: { kind: 'lunar_date' },
    value: { kind: 'lunar_date', month: 6, day: 12 },
    exact: true,
  },
  {
    name: 'weekday',
    spec: { kind: 'weekday' },
    value: { kind: 'weekday', weekday: 3 },
    exact: true,
  },
  {
    name: 'clock_between',
    spec: { kind: 'clock_between' },
    value: { kind: 'clock', from: '22:30', to: '01:15' },
    exact: true,
  },
  {
    name: 'date_between',
    spec: { kind: 'date_between' },
    value: { kind: 'date_range', from: '1988-02-01', to: '1988-12-31' },
    exact: true,
  },
  {
    name: 'sun_state',
    spec: { kind: 'sun_state', dark_below_deg: -6, light_above_deg: -0.833 },
    value: { kind: 'choice', option: 'dark' },
    exact: false,
  },
  {
    name: 'moon_sign',
    spec: { kind: 'moon_sign' },
    value: { kind: 'sign', sign: 5 },
    exact: false,
  },
  { name: 'asc_sign', spec: { kind: 'asc_sign' }, value: { kind: 'sign', sign: 7 }, exact: false },
  { name: 'mc_sign', spec: { kind: 'mc_sign' }, value: { kind: 'sign', sign: 10 }, exact: false },
];

/** Root-found edges are bisected to 500 ms; two chunkings may land on either side of one. */
function near(a: IntervalSet, b: IntervalSet, ms: number): boolean {
  return (
    a.length === b.length &&
    a.every(
      (x, i) =>
        Math.abs(x.start - (b[i]?.start ?? 0)) <= ms && Math.abs(x.end - (b[i]?.end ?? 0)) <= ms,
    )
  );
}

describe('evaluateOver: chunks and pads give the one-call answer', () => {
  const space: IntervalSet = [{ start: FROM, end: TO }];
  for (const margin of [0, 1.5]) {
    for (const c of CASES) {
      it(`${c.name}, margin ${margin}`, async () => {
        const ctx = ctxOf(SHANGHAI, SCHOOL, space, margin);
        // The reference is one call over the space plus a generous look-around, cut back: a call over the bare space cannot see a 节
        // or a day that lies just outside it (E1: a kernel cannot see past the range it is given).
        const wide = [{ start: FROM - 90 * DAY, end: TO + 90 * DAY }];
        const whole = intersect(
          evaluateHard(c.value, c.spec, { ...ctx, space: wide }).intervals,
          space,
        );
        const chunked = await evaluateOver({
          value: c.value,
          spec: c.spec,
          ctx,
          pace: pace(),
          chunkDays: 17,
        });
        expect(chunked.length).toBeGreaterThan(0);
        if (c.exact) expect(chunked).toEqual(whole);
        else expect(near(chunked, whole, 1000)).toBe(true);
      });
    }
  }
  it('真太阳时 pillars, chunked', async () => {
    const ctx = ctxOf(SHANGHAI, SOLAR, [{ start: FROM, end: Date.UTC(1988, 2, 20) }], 0);
    const spec: HardPredicateSpec = { kind: 'hour_branch_in' };
    const value: AnswerValue = { kind: 'branches', branches: [3] };
    const whole = evaluateHard(value, spec, ctx).intervals;
    expect(await evaluateOver({ value, spec, ctx, pace: pace(), chunkDays: 11 })).toEqual(whole);
  });
  it('a sparse space is evaluated where it is, and the answer is clipped to it', async () => {
    const sparse = normalize([
      { start: FROM, end: FROM + 3 * DAY },
      { start: FROM + 200 * DAY, end: FROM + 203 * DAY },
    ]);
    const ctx = ctxOf(KL, SCHOOL, sparse, 0);
    const spec: HardPredicateSpec = { kind: 'weekday' };
    const value: AnswerValue = { kind: 'weekday', weekday: 2 };
    const out = await evaluateOver({ value, spec, ctx, pace: pace(), chunkDays: 20 });
    expect(out).toEqual(evaluateHard(value, spec, ctx).intervals);
  });
  it('an empty space is empty', async () => {
    const ctx = ctxOf(KL, SCHOOL, [], 0);
    expect(
      await evaluateOver({
        value: { kind: 'weekday', weekday: 1 },
        spec: { kind: 'weekday' },
        ctx,
        pace: pace(),
      }),
    ).toEqual([]);
  });
  it('a zone whose data stops short is INPUT_INVALID, not a crash', async () => {
    const ctx = {
      ...ctxOf(SHANGHAI, SOLAR, [{ start: FROM, end: TO }], 0),
      segments: [{ from: FROM, to: FROM + 5 * DAY, offset_s: 28_800 }],
    };
    await expect(
      evaluateOver({
        value: { kind: 'branches', branches: [1] },
        spec: { kind: 'hour_branch_in' },
        ctx,
        pace: pace(),
      }),
    ).rejects.toMatchObject({ code: 'INPUT_INVALID' });
  });
});

describe('the cost table', () => {
  it('chunks the dear kernels finer than the cheap ones, between a month and ten years', () => {
    const solar = chunkDaysOf({ kind: 'hour_branch_in' }, SOLAR);
    const sun = chunkDaysOf(
      { kind: 'sun_state', dark_below_deg: -6, light_above_deg: -0.833 },
      SCHOOL,
    );
    const date = chunkDaysOf({ kind: 'date_between' }, SCHOOL);
    expect(solar).toBeLessThan(sun);
    expect(sun).toBeLessThan(date);
    for (const d of [solar, sun, date]) {
      expect(d).toBeGreaterThanOrEqual(30);
      expect(d).toBeLessThanOrEqual(3650);
    }
  });
  it('plans chunks from the hull', () => {
    const spec: HardPredicateSpec = {
      kind: 'sun_state',
      dark_below_deg: -6,
      light_above_deg: -0.833,
    };
    const d = chunkDaysOf(spec, SCHOOL);
    expect(plannedChunks([], spec, SCHOOL)).toBe(0);
    expect(plannedChunks([{ start: 0, end: DAY }], spec, SCHOOL)).toBe(1);
    expect(plannedChunks([{ start: 0, end: (d + 1) * DAY }], spec, SCHOOL)).toBe(2);
  });
  it('pads by the margin, the precision and the look-around of the kernel', () => {
    expect(padOf({ kind: 'weekday' }, 0, undefined)).toBe(2 * DAY);
    expect(padOf({ kind: 'weekday' }, 3, undefined)).toBe(5 * DAY);
    expect(padOf({ kind: 'yun_age', sect: 1 }, 0, undefined)).toBe(45 * DAY);
    expect(padOf({ kind: 'date_between' }, 0, 'year')).toBe(2 * DAY + 183 * DAY);
  });
});

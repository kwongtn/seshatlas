// E7: the per-derive kernel cache. A cached call must return what an uncached call returns, byte for byte, for every kind, school,
// civil rule, margin and latitude (polar day and night included); the cache may only change how often the kernels run.
import { describe, expect, it } from 'vitest';
import { buildTzSegments } from '../civil/index.js';
import { mulberry32 } from '../testing/prng.js';
import {
  type AnswerValue,
  type CivilVariant,
  HardPredicateSpec,
  type Interval,
  type PredicateContext,
  type SchoolVariant,
  SUN_STATE_OPTIONS,
} from '../types.js';
import { KernelCache } from './cache.js';
import { evaluateHard, inertReason } from './index.js';

const DAY = 86_400_000;
const utc = (s: string): number => Date.parse(s);

describe('KernelCache', () => {
  it('makes a value once per key and gives back the same object', () => {
    const cache = new KernelCache();
    let made = 0;
    const make = () => {
      made++;
      return [1, 2, 3];
    };
    const a = cache.memo('k', (v) => v.length, make);
    const b = cache.memo('k', (v) => v.length, make);
    expect(b).toBe(a);
    expect(made).toBe(1);
    expect(cache.memo('other', (v) => v.length, make)).not.toBe(a);
    expect(made).toBe(2);
  });

  it('drops the least recently used entries when the weight passes the cap, and keeps what was just used', () => {
    const cache = new KernelCache(10);
    const make = (n: number) => () => ({ n });
    const weigh = (v: { n: number }) => v.n;
    const a = cache.memo('a', weigh, make(4));
    cache.memo('b', weigh, make(4));
    cache.memo('a', weigh, make(4)); // a is the most recent now
    cache.memo('c', weigh, make(4)); // 12 > 10: b goes, not a
    expect(cache.size).toBe(2);
    expect(cache.memo('a', weigh, make(99))).toBe(a);
    expect(cache.memo('b', weigh, make(5)).n).toBe(5); // b was made again
  });

  it('returns a value heavier than the whole cache without keeping it', () => {
    const cache = new KernelCache(5);
    expect(
      cache.memo(
        'big',
        (v: number[]) => v.length,
        () => [1, 2, 3, 4, 5, 6],
      ).length,
    ).toBe(6);
    expect(cache.size).toBe(0);
  });
});

const spot = (lat: number, lon: number, tz: string) => ({ id: 'p1', name: tz, lat, lon, tz });
const SPOTS = [
  { place: spot(3.139, 101.687, 'Asia/Kuala_Lumpur'), from: '1981-09-01', to: '1982-09-01' },
  { place: spot(31.23, 121.47, 'Asia/Shanghai'), from: '1987-03-01', to: '1988-09-01' },
  { place: spot(69.65, 18.96, 'Europe/Oslo'), from: '2019-04-01', to: '2020-03-01' }, // polar day and night
  { place: spot(-33.87, 151.21, 'Australia/Sydney'), from: '2019-09-01', to: '2020-09-01' },
];
const SCHOOLS: SchoolVariant[] = [
  { id: 'common', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
  {
    id: 'same_day',
    late_zi_next_day: false,
    true_solar_time: false,
    year_divide: 'lunar_new_year',
  },
  { id: 'solar', late_zi_next_day: true, true_solar_time: true, year_divide: 'lichun' },
];
const CIVILS: CivilVariant[] = [
  { id: 'tz', kind: 'tz_rule' },
  { id: 'lmt', kind: 'lmt' },
];

const spec = (kind: HardPredicateSpec['kind'], extra: Record<string, unknown> = {}) =>
  HardPredicateSpec.parse({
    kind,
    ...(kind === 'pillar_equals' ? { pillar: 'day' } : {}),
    ...extra,
  });
const SUN = { dark_below_deg: -6, light_above_deg: -0.833 };

describe('evaluateHard with a cache gives the bytes of evaluateHard without one', () => {
  for (const s of SPOTS) {
    it(`${s.place.tz}: every kind, school, civil rule and margin, one cache for all the calls`, () => {
      const range: Interval = { start: utc(`${s.from}T00:00:00Z`), end: utc(`${s.to}T00:00:00Z`) };
      const segs = buildTzSegments(s.place.tz, range.start - 5 * DAY, range.end + 5 * DAY);
      const cache = new KernelCache();
      const next = mulberry32(20261112);
      const ctxOf = (
        school: SchoolVariant,
        civil: CivilVariant,
        gender: 'female' | 'male',
        margin: number,
      ) =>
        ({
          variant: { civil: civil.id, school: school.id, gender, place: s.place.id },
          space: [range],
          place: s.place,
          civil,
          school,
          segments: segs,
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
      let compared = 0;
      const same = (value: AnswerValue, sp: HardPredicateSpec, ctx: PredicateContext) => {
        if (inertReason(sp, ctx)) return;
        const plain = evaluateHard(value, sp, ctx);
        const cached = evaluateHard(value, sp, ctx, cache);
        expect(JSON.stringify(cached)).toBe(JSON.stringify(plain));
        // A second cached call, now served from the cache, is the same bytes again.
        expect(JSON.stringify(evaluateHard(value, sp, ctx, cache))).toBe(JSON.stringify(plain));
        compared++;
      };
      for (const school of SCHOOLS)
        for (const civil of CIVILS) {
          const ctx = ctxOf(school, civil, 'female', 0);
          for (let i = 0; i < 4; i++) {
            const stem = Math.floor(next() * 10);
            const branch = (Math.floor(next() * 6) * 2 + (stem % 2)) % 12;
            for (const pillar of ['year', 'month', 'day', 'hour'] as const)
              same(
                { kind: 'ganzhi', ganzhi: { stem, branch } },
                spec('pillar_equals', { pillar }),
                ctx,
              );
          }
          same({ kind: 'branches', branches: [3] }, spec('hour_branch_in'), ctx);
          same(
            { kind: 'branches', branches: [0, 6] },
            spec('hour_branch_in'),
            ctxOf(school, civil, 'female', 1),
          );
          same({ kind: 'branch', branch: 4 }, spec('zodiac_animal'), ctx);
          same({ kind: 'weekday', weekday: 2 }, spec('weekday'), ctx);
          same({ kind: 'lunar_date', month: 5, day: 15 }, spec('lunar_date'), ctx);
          same({ kind: 'clock', from: '08:00', to: '10:00' }, spec('clock_between'), ctx);
          for (const gender of ['female', 'male'] as const)
            same(
              { kind: 'yun_age', years: 3, months: 0, days: 0 },
              spec('yun_age', { sect: 1 }),
              ctxOf(school, civil, gender, 0),
            );
          for (const margin of [0, 20])
            for (const option of SUN_STATE_OPTIONS)
              same(
                { kind: 'choice', option },
                spec('sun_state', SUN),
                ctxOf(school, civil, 'female', margin),
              );
        }
      // The angles and the Moon are kept per call (variants of one place share them): same bytes through the cached path.
      for (const sign of [0, 5, 11]) {
        same(
          { kind: 'sign', sign },
          spec('asc_sign'),
          ctxOf(SCHOOLS[0] as SchoolVariant, CIVILS[0] as CivilVariant, 'female', 0),
        );
        same(
          { kind: 'sign', sign },
          spec('mc_sign'),
          ctxOf(SCHOOLS[0] as SchoolVariant, CIVILS[0] as CivilVariant, 'female', 2),
        );
        same(
          { kind: 'sign', sign },
          spec('moon_sign'),
          ctxOf(SCHOOLS[0] as SchoolVariant, CIVILS[0] as CivilVariant, 'female', 0),
        );
      }
      expect(compared).toBeGreaterThan(100);
    }, 120_000);
  }

  it('the three Sun states of one place and range cost two threshold searches, the walks of a variant one walk', () => {
    const s = SPOTS[1] as (typeof SPOTS)[number];
    const range: Interval = { start: utc(`${s.from}T00:00:00Z`), end: utc(`${s.to}T00:00:00Z`) };
    const ctx = {
      variant: { civil: 'tz', school: 'common', gender: 'female', place: 'p1' },
      space: [range],
      place: s.place,
      civil: CIVILS[0],
      school: SCHOOLS[0],
      segments: buildTzSegments(s.place.tz, range.start - 5 * DAY, range.end + 5 * DAY),
      margin: 0,
      precision: undefined,
      capabilities: new Set(['kernel.pillars', 'kernel.sun', 'civil.tz']),
    } as unknown as PredicateContext;
    const cache = new KernelCache();
    for (const option of SUN_STATE_OPTIONS)
      evaluateHard({ kind: 'choice', option }, spec('sun_state', SUN), ctx, cache);
    expect(cache.size).toBe(2);
    for (let i = 0; i < 10; i++)
      evaluateHard(
        { kind: 'ganzhi', ganzhi: { stem: i, branch: i % 2 } },
        spec('pillar_equals'),
        ctx,
        cache,
      );
    evaluateHard({ kind: 'branches', branches: [1] }, spec('hour_branch_in'), ctx, cache);
    expect(cache.size).toBe(3); // two sun thresholds and one walk
  });
});

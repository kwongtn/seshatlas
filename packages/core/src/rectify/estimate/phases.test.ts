// E7: the counts of the question phase and the contradiction search, and how `estimate` prices them. The measured side (the real
// derive against these numbers) is in reference.test.ts, which may read the clock; nothing here does.
import { describe, expect, it } from 'vitest';
import {
  answered,
  clock,
  hardQuestion,
  inert,
  settingsOf,
  testPack,
  yearPillar,
} from '../engine/e2a.fixtures.js';
import { goldenPack } from '../testing/golden.js';
import {
  type AnswerEntry,
  type Benchmark,
  ESTIMATE_BAND,
  Estimate,
  type QuestionPack,
  UnitCounts,
} from '../types.js';
import { estimate, HULL_REMAINDER_FACTOR } from './estimate.js';
import { ANSWERED_HULL_SHARE, baseUnitsOf } from './phases.js';
import { type CountArgs, countUnits } from './units.js';

const range = (from: string, to: string) => ({ from, to, entered_as: 'solar' as const });
const TWENTY = range('1990-01-01', '2009-12-31');
const place = (id: string) => ({ id, lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' });
const school = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun' as const,
  ...over,
});

/** The test pack plus the other kinds of the question phase: a 农历 date, a 起运 age, a 生肖 and an MC question. */
const pack: QuestionPack = (() => {
  const p = testPack();
  return {
    ...p,
    questions: [
      ...p.questions,
      hardQuestion('lunar', { kind: 'lunar_date' }),
      hardQuestion('yun', { kind: 'yun_age', sect: 1 }),
      hardQuestion('zodiac', { kind: 'zodiac_animal' }),
      hardQuestion('mc', { kind: 'mc_sign' }),
    ],
  };
})();
/**
 * The same pack with fewer than five cheap questions (`next_questions`): the planner has no bar to beat, so it may score the dear ones
 * and `countUnits` counts them. `pack` above has seven cheap ones, so it does not (EF).
 */
const fewCheap: QuestionPack = {
  ...pack,
  questions: pack.questions.filter((q) =>
    ['year_pillar', 'hour', 'dark', 'moon', 'asc', 'mc'].includes(q.id),
  ),
};
const args = (
  over: Parameters<typeof settingsOf>[0] = {},
  answers: Record<string, AnswerEntry> = {},
  extra: Partial<CountArgs> = {},
): CountArgs => ({
  settings: settingsOf({ range: TWENTY, ...over }),
  answers,
  pack,
  stage: 'hard',
  ...extra,
});

const bench = (over: Partial<Benchmark['costs']> = {}): Benchmark => ({
  runner: 'browser-worker',
  duration_ms: 200,
  costs: {
    pillar_segment_us: 0.04,
    sun_day_us: 60,
    angle_solve_us: 3,
    soft_unit_us: 150,
    chart_ms: 20,
    startup_ms: 0,
    ...over,
  },
});

describe('countUnits: the question phase', () => {
  it('the 20-year case with no answers has questions to ask: cheap work, dear work, and no search', () => {
    const u = countUnits(args({}, {}, { pack: fewCheap }));
    expect(baseUnitsOf(u)).toMatchObject({ days: 7305, segments: 0, sun_days: 0, angle_solves: 0 });
    expect(u.question_segments).toBeGreaterThan(1_000_000);
    expect(u.question_share).toBeUndefined(); // nothing prunes: the hull is the range
    expect(u.question_sun_days).toBe(2 * 7305); // the two thresholds of the Sun questions, one place
    // ASC and MC: 12 probes x 2 edges a day; the Moon: 12 probes x a solve a day
    expect(u.question_angle_solves).toBe(2 * 12 * 2 * 7305 + 12 * 7305);
    expect(u.search_factor).toBeUndefined();
  });

  it('the base counts are the same as before, and the extra fields are optional on a plain UnitCounts', () => {
    const u = countUnits(args({}, { year_pillar: answered(yearPillar) }));
    expect(UnitCounts.parse(baseUnitsOf(u)).segments).toBe(95_445);
    // the base keys exactly; the five optional phase fields (ce0988f put them on UnitCounts) are stripped by baseUnitsOf
    expect(Object.keys(baseUnitsOf(u)).sort()).toEqual([
      'angle_solves',
      'charts',
      'days',
      'segments',
      'soft_units',
      'sun_days',
      'variants',
    ]);
    expect(Object.keys(UnitCounts.shape)).toEqual(
      expect.arrayContaining(['question_segments', 'question_share', 'search_factor']),
    );
  });

  it('a pruning answer shrinks the expected hull and brings the search; a guess, an ignored or a skipped answer does not', () => {
    const pruning = countUnits(args({}, { year_pillar: answered(yearPillar) }));
    expect(pruning.question_share).toBe(ANSWERED_HULL_SHARE);
    expect(pruning.search_factor).toBeUndefined(); // the one answer's walks are in the cache after the hard stage
    const two = countUnits(args({}, { year_pillar: answered(yearPillar), clock: answered(clock) }));
    expect(two.search_factor).toBe(1);
    const guess = countUnits(
      args({}, { year_pillar: answered(yearPillar, { confidence: 'guess' }) }),
    );
    expect(guess.question_share).toBeUndefined();
    expect(guess.search_factor).toBeUndefined();
    const ignored = countUnits(
      args({ ignored_answers: ['year_pillar'] }, { year_pillar: answered(yearPillar) }),
    );
    expect(ignored.search_factor).toBeUndefined();
    const skipped = countUnits(args({}, { year_pillar: inert('skipped') }));
    expect(skipped.search_factor).toBeUndefined();
  });

  it('an answered question is not asked again: its cost leaves the question phase', () => {
    const none = countUnits(args({}, {}, { pack: fewCheap }));
    const sun = countUnits(
      args({}, { dark: answered({ kind: 'choice', option: 'dark' }) }, { pack: fewCheap }),
    );
    expect(sun.question_sun_days).toBeUndefined();
    expect(none.question_sun_days).toBe(2 * 7305);
    const pillars = countUnits(args({}, { year_pillar: answered(yearPillar) }, { pack: fewCheap }));
    expect(pillars.question_segments).toBeLessThan(none.question_segments as number);
  });

  it('the cost grows with the range and with the variant groups, and the Sun and the angles are not multiplied by schools', () => {
    const few = { pack: fewCheap };
    const ten = countUnits(args({ range: range('2000-01-01', '2009-12-31') }, {}, few));
    const twenty = countUnits(args({}, {}, few));
    expect(twenty.question_segments as number).toBeGreaterThan(ten.question_segments as number);
    expect(twenty.question_sun_days as number).toBeGreaterThan(ten.question_sun_days as number);
    const two = countUnits(
      args({ schools: [school('a'), school('b', { late_zi_next_day: false })] }, {}, few),
    );
    expect(two.question_segments as number).toBeGreaterThan(
      1.7 * (twenty.question_segments as number),
    );
    expect(two.question_sun_days).toBe(twenty.question_sun_days);
    expect(two.question_angle_solves).toBe(twenty.question_angle_solves);
    const places = countUnits(args({ places: [place('p1'), place('p2')] }, {}, few));
    expect(places.question_sun_days).toBe(2 * (twenty.question_sun_days as number));
  });

  it('no place: no Sun and no angle work, the Moon stays', () => {
    const u = countUnits(args({ places: [] }, {}, { pack: fewCheap }));
    expect(u.question_sun_days).toBeUndefined();
    expect(u.question_angle_solves).toBe(12 * 7305);
  });

  it('with five cheap questions asked the planner has a rank to beat, so the dear questions are not counted (EF)', () => {
    const many = countUnits(args()); // seven cheap questions in `pack`
    expect(many.question_segments).toBeGreaterThan(5_000_000);
    expect(many.question_sun_days).toBeUndefined();
    expect(many.question_angle_solves).toBeUndefined();
    // Four are not enough: the same pack with the cheap questions answered down to four counts them again.
    const four = countUnits(
      args({}, { lunar: answered({ kind: 'lunar_date', month: 5, day: 5 }) }, { pack: fewCheap }),
    );
    expect(four.question_sun_days).toBe(2 * 7305);
    expect(four.question_angle_solves).toBeGreaterThan(0);
    const real = { pack: goldenPack() };
    expect(countUnits(args({}, {}, real)).question_sun_days).toBeUndefined(); // the built-in shape: eleven cheap
  });

  it('three schools over 20 years fit the question budget: the pillar questions are counted (F5, budget.ts follows the E7 costs)', () => {
    const golden = { pack: goldenPack() };
    const schools = [
      school('a'),
      school('b', { late_zi_next_day: false }),
      school('c', { year_divide: 'lunar_new_year' }),
    ];
    const three = countUnits(args({ schools }, {}, golden));
    const one = countUnits(args({}, {}, golden));
    // Every question fits, so three groups are three times the cheap work.
    expect((three.question_segments as number) / (one.question_segments as number)).toBeGreaterThan(
      2.7,
    );
  });

  it('five 真太阳时 schools over 20 years exceed the question budget: the pillar questions are not counted, as the derive leaves them out', () => {
    // Five walks of 95,000 segments do not fit the kernel cache, so each pillar question would walk every group again (budget.ts).
    const golden = { pack: goldenPack() };
    const solar = (id: string) => school(id, { true_solar_time: true });
    const five = countUnits(args({ schools: ['a', 'b', 'c', 'd', 'e'].map(solar) }, {}, golden));
    const one = countUnits(args({ schools: [solar('a')] }, {}, golden));
    expect((five.question_segments as number) / (one.question_segments as number)).toBeLessThan(4);
  });

  it('the soft stage and a case with no range have no question phase', () => {
    expect(countUnits(args({}, {}, { stage: 'soft' })).question_segments).toBeUndefined();
    const none = countUnits(args({ range: null }));
    expect(none.question_segments).toBeUndefined();
    expect(none.search_factor).toBeUndefined();
  });
});

describe('estimate: pricing the phases', () => {
  const bare = (u: Parameters<typeof estimate>[0]['units']) =>
    estimate({ units: u, bench: bench() });
  const base = baseUnitsOf(countUnits(args()));

  it('units without the extra fields give the estimate they always gave', () => {
    const e = bare({ ...base, segments: 100_000, sun_days: 1000, angle_solves: 5000 });
    expect(e.point_ms).toBeCloseTo((100_000 * 0.04 + 1000 * 60 + 5000 * 3) / 1000, 9);
    expect(e.low_ms).toBeCloseTo(e.point_ms * ESTIMATE_BAND.low, 9);
    expect(e.high_ms).toBeCloseTo(e.point_ms * ESTIMATE_BAND.high, 9);
  });

  it('the cheap questions are in the point, the dear ones and the search only in the high end', () => {
    const none = bare(base);
    const cheap = bare({ ...base, question_segments: 10_000_000 });
    expect(cheap.point_ms - none.point_ms).toBeCloseTo((10_000_000 * 0.04) / 1000, 6); // 400 ms
    const dear = bare({ ...base, question_sun_days: 10_000, question_angle_solves: 100_000 });
    expect(dear.point_ms).toBe(none.point_ms);
    expect(dear.high_ms - none.high_ms).toBeCloseTo((10_000 * 60 + 100_000 * 3) / 1000, 6); // 900 ms
    const search = bare({ ...base, segments: 0, sun_days: 5000, search_factor: 1 });
    const hard = bare({ ...base, segments: 0, sun_days: 5000 });
    expect(search.point_ms).toBe(hard.point_ms);
    expect(search.high_ms - hard.high_ms).toBeCloseTo((5000 * 60) / 1000, 6); // once more the hard kernel cost
  });

  it('after an answer the point takes the share of the cheap work, the high end the rest at HULL_REMAINDER_FACTOR', () => {
    const whole = bare({ ...base, question_segments: 10_000_000 });
    const shared = bare({ ...base, question_segments: 10_000_000, question_share: 0.25 });
    expect(shared.point_ms).toBeCloseTo(whole.point_ms * 0.25, 6);
    const q = (10_000_000 * 0.04) / 1000; // the cheap questions over the whole range, 400 ms
    expect(shared.high_ms).toBeCloseTo(
      ESTIMATE_BAND.high * shared.point_ms + HULL_REMAINDER_FACTOR * 0.75 * q,
      6,
    );
    // Whatever the share, the high end still covers a hull that did not shrink at all.
    expect(shared.high_ms).toBeGreaterThan(q);
    expect(whole.high_ms).toBeCloseTo(ESTIMATE_BAND.high * q, 6);
  });

  it('the Estimate it returns is the contract shape, and the level follows the high end', () => {
    const u = countUnits(args());
    // 0.07 us a pillar segment is what the benchmark measures on the development laptop (Z3, EF); `bench()` uses a faster guess.
    const e = estimate({ units: u, bench: bench({ pillar_segment_us: 0.07 }) });
    expect(Estimate.parse(e)).toEqual(e);
    expect(e.units).toEqual(baseUnitsOf(u));
    // 20 years with no answers: about half a second to expect, several seconds at the worst: the person presses Run.
    expect(e.point_ms).toBeGreaterThan(200);
    expect(e.high_ms).toBeGreaterThan(1000);
    expect(e.level).toBe('run');
    // The same case over one year is cheap enough to start by itself.
    const year = estimate({
      units: countUnits(args({ range: range('2000-01-01', '2000-12-31') })),
      bench: bench(),
    });
    expect(year.level).toBe('auto');
  });

  it('high end never falls when the range or the variants grow', () => {
    let last = 0;
    for (const to of ['2000-06-30', '2000-12-31', '2002-12-31', '2009-12-31']) {
      const e = estimate({
        units: countUnits(args({ range: range('2000-01-01', to) })),
        bench: bench(),
      });
      expect(e.high_ms).toBeGreaterThanOrEqual(last);
      last = e.high_ms;
    }
    const one = estimate({ units: countUnits(args()), bench: bench() });
    const many = estimate({
      units: countUnits(
        args({
          civil: [
            { id: 'tz', kind: 'tz_rule' },
            { id: 'man', kind: 'manual_offset', minutes: 480 },
          ],
        }),
      ),
      bench: bench(),
    });
    expect(many.high_ms).toBeGreaterThanOrEqual(one.high_ms);
  });
});

// R3 acceptance bars (contracts 7.3): the estimate against the time the kernels really take for 20 fixed reference cases.
// What is measured is the workload `countUnits` describes (one pillar walk per civil rule x school x place, one search per sun,
// ASC, MC and Moon answer) run on the production kernels. The whole derive (E2b) is measured against the same bars in Z3.
import { beforeAll, describe, expect, it } from 'vitest';
import { moonSignIntervals, signIntervals } from '../angles/index.js';
import { buildTzSegments, variantSegments } from '../civil/index.js';
import { activeHardQuestions } from '../engine/capabilities.js';
import { derive } from '../engine/derive.js';
import {
  answered,
  hardQuestion,
  settingsOf,
  testPack,
  yearPillar,
} from '../engine/e2a.fixtures.js';
import { buildDeriveInput } from '../engine/input.js';
import { effectiveRange } from '../engine/range.js';
import { variantsOf } from '../engine/variants.js';
import { pillarSegments } from '../pillars/index.js';
import { sunStateIntervals } from '../sun/index.js';
import {
  degrade,
  falseFact,
  type GoldenPerson,
  goldenPack,
  goldenPeople,
} from '../testing/golden.js';
import {
  type AnswersMap,
  type Benchmark,
  CaseSettings,
  type Place,
  PREDICATE_REQUIRES,
  type SchoolVariant,
  type TzSegment,
} from '../types.js';
import { runBenchmark } from './benchmark.js';
import { estimate } from './estimate.js';
import { baseUnitsOf } from './phases.js';
import { countUnits, TRUE_SOLAR_SOLVES_PER_SEGMENT } from './units.js';

const now = () => performance.now();
const P1: Place = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' };
const P2: Place = { id: 'p2', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' };
const P3: Place = { id: 'p3', lat: 51.5, lon: -0.13, tz: 'Europe/London' };
const school = (id: string, solar = false, lateZi = true): SchoolVariant => ({
  id,
  late_zi_next_day: lateZi,
  true_solar_time: solar,
  year_divide: 'lichun',
});
const COMMON = school('common');
const THREE = [
  COMMON,
  school('late', false, false),
  { ...school('lny'), year_divide: 'lunar_new_year' as const },
];
const SOLAR = school('solar', true);
const TZ = { id: 'tz', kind: 'tz_rule' as const };
const MAN = { id: 'man', kind: 'manual_offset' as const, minutes: 480 };
const LMT = { id: 'lmt', kind: 'lmt' as const };

const pillar = answered(yearPillar);
const dark = answered({ kind: 'choice', option: 'dark' });
const light = answered({ kind: 'choice', option: 'light' });
const dawn = answered({ kind: 'choice', option: 'dawn_or_dusk' });
const sign = answered({ kind: 'sign', sign: 3 });
const hour = answered({ kind: 'branches', branches: [3] });
const lunar = answered({ kind: 'lunar_date', month: 5, day: 5 });

const pack = (() => {
  const p = testPack();
  return {
    ...p,
    questions: [
      ...p.questions,
      hardQuestion('mc', { kind: 'mc_sign' }),
      hardQuestion('lunar', { kind: 'lunar_date' }),
    ],
  };
})();

type Case = {
  name: string;
  from: string;
  to: string;
  over?: Partial<CaseSettings>;
  answers: AnswersMap;
};
const y = (
  name: string,
  from: number,
  to: number,
  answers: AnswersMap,
  over: Partial<CaseSettings> = {},
): Case => ({
  name,
  from: `${from}-01-01`,
  to: `${to}-12-31`,
  over,
  answers,
});

const CASES: Case[] = [
  y('pillar 60 y, 3 schools', 1960, 2019, { year_pillar: pillar }, { schools: THREE }),
  y(
    'pillar 20 y, 3 schools, 2 civil, 2 places',
    1980,
    1999,
    { year_pillar: pillar },
    { schools: THREE, civil: [TZ, MAN], places: [P1, P2] },
  ),
  y('pillar 5 y, 真太阳时', 1990, 1994, { hour }, { schools: [SOLAR] }),
  y(
    'pillar 3 y, 真太阳时 + common, 2 places',
    1985,
    1987,
    { hour },
    { schools: [COMMON, SOLAR], places: [P1, P2] },
  ),
  y(
    'pillar 20 y, 3 schools, 2 civil, gender unknown',
    1960,
    1979,
    { year_pillar: pillar },
    { schools: THREE, civil: [TZ, MAN], gender: 'unknown' },
  ),
  y('sun light 3 y', 2000, 2002, { dark: light }),
  y('sun dawn_or_dusk 2 y, 2 places', 2010, 2011, { dark: dawn }, { places: [P1, P3] }),
  y('asc 10 y', 1990, 1999, { asc: sign }),
  y('asc + mc 5 y, 2 places', 1990, 1994, { asc: sign, mc: sign }, { places: [P1, P2] }),
  y('moon 20 y', 1990, 2009, { moon: sign }),
  y('asc + mc + moon 20 y', 1990, 2009, { asc: sign, mc: sign, moon: sign }),
  y('pillar + sun + asc 2 y', 2005, 2006, { year_pillar: pillar, dark, asc: sign }),
  y(
    'everything 1 y, 真太阳时, 2 places',
    2012,
    2012,
    { hour, dark: dawn, asc: sign, moon: sign },
    { schools: [SOLAR], places: [P1, P2] },
  ),
  y('pillar 10 y, 4 schools', 2000, 2009, { year_pillar: pillar }, { schools: [...THREE, SOLAR] }),
  y(
    'pillar 60 y, 2 civil, 2 places',
    1960,
    2019,
    { year_pillar: pillar },
    { civil: [TZ, MAN], places: [P1, P3] },
  ),
  y(
    'lunar date 20 y, 3 civil x 2 schools x 2 places',
    1980,
    1999,
    { lunar },
    { civil: [TZ, MAN, LMT], schools: THREE.slice(0, 2), places: [P1, P3] },
  ),
  y('pillar + sun 1 y', 2018, 2018, { year_pillar: pillar, dark }),
  y('mc 10 y, 3 places', 2000, 2009, { mc: sign }, { places: [P1, P2, P3] }),
  y('sun dark 2 y + clock', 2003, 2004, {
    dark,
    clock: answered({ kind: 'clock', from: '08:00', to: '10:00' }),
  }),
  y('lunar date 60 y, 3 schools', 1960, 2019, { lunar }, { schools: THREE }),
];

/** The workload the units describe, on the production kernels; tz segments are built outside the timer. */
function prepare(c: Case) {
  const settings = settingsOf({
    range: { from: c.from, to: c.to, entered_as: 'solar' },
    places: [P1],
    ...c.over,
  });
  const r = effectiveRange(settings, c.answers);
  if (!r) throw new Error('reference case without a range');
  const tz = new Map<string, TzSegment[]>(
    settings.places.map((p) => [p.id, buildTzSegments(p.tz, r.start, r.end)]),
  );
  const active = activeHardQuestions({ settings, answers: c.answers, pack });
  const kinds = active.map(({ question }) => question.predicate.kind);
  const needsPillars = active.some(({ question }) => {
    const k = question.predicate.kind;
    return (
      k !== 'technique_rule' &&
      (PREDICATE_REQUIRES[k] as readonly string[]).includes('kernel.pillars')
    );
  });
  return {
    settings,
    run: () => {
      if (needsPillars) {
        const seen = new Set<string>();
        for (const v of variantsOf(settings)) {
          const key = `${v.civil}|${v.school}|${v.place}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const place = settings.places.find((p) => p.id === v.place) ?? null;
          const civil = settings.civil.find((x) => x.id === v.civil);
          const sch = settings.schools.find((x) => x.id === v.school);
          if (!civil || !sch) throw new Error('variant without its rule');
          const segs = variantSegments(civil, place, tz.get(v.place ?? '') ?? [], r);
          pillarSegments({ range: r, segs, school: sch, ...(place ? { lon: place.lon } : {}) });
        }
      }
      for (const [i, { entry }] of active.entries()) {
        const k = kinds[i];
        for (const p of settings.places) {
          if (k === 'sun_state') {
            const option = entry.value?.kind === 'choice' ? entry.value.option : 'light';
            sunStateIntervals({
              lat: p.lat,
              lon: p.lon,
              range: r,
              state:
                option === 'dawn_or_dusk' ? 'dawn_or_dusk' : option === 'dark' ? 'dark' : 'light',
              dark_below_deg: -6,
              light_above_deg: -0.833,
              marginMin: 0,
            });
          } else if (k === 'asc_sign' || k === 'mc_sign')
            signIntervals({
              body: k === 'asc_sign' ? 'asc' : 'mc',
              sign: 3,
              lat: p.lat,
              lon: p.lon,
              range: r,
              marginDeg: 0,
            });
        }
        if (k === 'moon_sign') moonSignIntervals({ sign: 3, range: r, marginDeg: 0 });
      }
    },
  };
}

const time = (f: () => void): number => {
  const t0 = now();
  f();
  return now() - t0;
};

describe('the estimator bars on 20 reference cases', { retry: 2, timeout: 120_000 }, () => {
  let bench: Benchmark;
  beforeAll(() => {
    // The benchmark pays the one-off warm-up of the kernels itself, and this process stays warm, so the cold excess is not part
    // of a later run here. (A fresh worker does pay it: that is what `startup_ms` is for, and Z3 measures it on a cold derive.)
    const b = runBenchmark({ runner: 'browser-worker', now });
    bench = { ...b, costs: { ...b.costs, startup_ms: 0 } };
  });

  it('measured time lies inside [low, high] for at least 90% of them and always within 3x of the range', () => {
    const rows = CASES.map((c) => {
      const { settings, run } = prepare(c);
      // The hard stage only: what is measured here is the kernel workload of the answers. The question phase and the contradiction
      // search that `countUnits` also counts (E7) are measured against the real derive in phases.test.ts.
      const units = baseUnitsOf(countUnits({ settings, answers: c.answers, pack, stage: 'hard' }));
      const e = estimate({ units, bench });
      const measured = Math.min(time(run), time(run), time(run));
      return { name: c.name, measured, low: e.low_ms, point: e.point_ms, high: e.high_ms };
    });
    console.table(
      rows.map((r) => ({
        ...r,
        measured: +r.measured.toFixed(1),
        low: +r.low.toFixed(1),
        point: +r.point.toFixed(1),
        high: +r.high.toFixed(1),
        ratio: +(r.measured / r.point).toFixed(2),
      })),
    );
    const inside = rows.filter((r) => r.measured >= r.low && r.measured <= r.high);
    expect(inside.length).toBeGreaterThanOrEqual(Math.ceil(0.9 * rows.length));
    for (const r of rows) {
      expect(r.measured, r.name).toBeGreaterThanOrEqual(r.low / 3);
      expect(r.measured, r.name).toBeLessThanOrEqual(r.high * 3);
    }
  });

  it('a 真太阳时 segment costs TRUE_SOLAR_SOLVES_PER_SEGMENT ASC solves, to within a factor of 2', () => {
    const base = { from: '1990-01-01', to: '1994-12-31', answers: { hour } };
    const civil = prepare({ ...base, name: 'civil' });
    const solar = prepare({ ...base, name: 'solar', over: { schools: [SOLAR] } });
    const count = (c: typeof civil) =>
      countUnits({ settings: c.settings, answers: base.answers, pack, stage: 'hard' });
    expect(count(solar).angle_solves).toBe(TRUE_SOLAR_SOLVES_PER_SEGMENT * count(solar).segments);
    civil.run();
    solar.run();
    const extra = (time(solar.run) - time(civil.run)) * 1000; // microseconds of the hour-angle readings
    const ratio = extra / (count(solar).angle_solves * bench.costs.angle_solve_us);
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(2);
  });
});

// ---- E7: the whole derive (question phase and contradiction search included) against the estimate -----------------------------------
// R3's bars above time the kernels the answers need. A derive also asks "what next" and, when nothing survives, searches for the
// contradiction; the 20-year case with no answers took 5 s and was estimated at 14 ms. These cases run the real `derive` and hold
// the estimate to the bars of contracts 7.3: the measured time within a factor of 3 of [low, high], and inside it where the case is
// the usual one. Same machine, same process, same warm kernels as the benchmark.
describe('E7: the estimate counts the question phase and the contradiction search', {
  retry: 2,
  timeout: 120_000,
}, () => {
  const people = goldenPeople(6);
  const person = people[1] as GoldenPerson; // Shanghai
  const golden = goldenPack();
  const tzOf = (p: GoldenPerson) => ({
    source: { kind: 'server' as const },
    places: { p1: buildTzSegments(p.place.tz, Date.UTC(1899, 11, 1), Date.UTC(2031, 5, 1)) },
  });
  const make = (
    from: string,
    to: string,
    keys: readonly string[],
    over: Record<string, unknown> = {},
    wrongWeekday = false,
  ) => {
    const answers = degrade(person, keys);
    if (wrongWeekday) {
      const f = falseFact(person);
      answers[f.key] = f.entry;
    }
    const settings = CaseSettings.parse({
      range: { from, to, entered_as: 'solar' },
      places: [person.place],
      gender: person.gender,
      ...over,
    });
    return {
      settings,
      answers,
      input: buildDeriveInput({
        stage: 'hard',
        runner: 'browser-worker',
        settings,
        answers,
        pack: golden,
        tz: tzOf(person),
      }),
    };
  };
  const THREE_SCHOOLS = [
    { id: 'a', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
    { id: 'b', late_zi_next_day: false, true_solar_time: false, year_divide: 'lunar_new_year' },
    { id: 'c', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
  ];
  const REFERENCE = [
    {
      name: '20 years, no answers (5 s before E7)',
      ...make('1990-01-01', '2009-12-31', []),
    },
    {
      name: '10 years, a Sun and a Moon answer (the hull stays whole)',
      ...make('1985-01-01', '1994-12-31', ['sun_state', 'moon_sign']),
    },
    {
      name: '20 years, five answers and a wrong weekday (the contradiction search runs)',
      ...make(
        '1980-01-01',
        '1999-12-31',
        ['pillar_year', 'pillar_month', 'pillar_day', 'hour_branch', 'sun_state'],
        {},
        true,
      ),
    },
    {
      name: '20 years, three schools, no answers (the budget leaves the pillar questions out)',
      ...make('1990-01-01', '2009-12-31', [], { schools: THREE_SCHOOLS }),
    },
    {
      name: '5 years, a pillar answer (the hull shrinks to a year)',
      ...make('1985-01-01', '1989-12-31', ['pillar_year']),
    },
  ];

  it('the measured derive lies within a factor of 3 of [low, high] for the reference cases', async () => {
    const b = runBenchmark({ runner: 'browser-worker', now });
    const bench: Benchmark = { ...b, costs: { ...b.costs, startup_ms: 0 } };
    const rows: { name: string; measured: number; low: number; point: number; high: number }[] = [];
    for (const c of REFERENCE) {
      await derive(c.input); // warm: the benchmark above is warm too
      let measured = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 2; i++) {
        const t0 = now();
        await derive(c.input);
        measured = Math.min(measured, now() - t0);
      }
      const e = estimate({
        units: countUnits({
          settings: c.settings,
          answers: c.answers,
          pack: golden,
          stage: 'hard',
        }),
        bench,
      });
      rows.push({ name: c.name, measured, low: e.low_ms, point: e.point_ms, high: e.high_ms });
    }
    console.table(
      rows.map((r) => ({
        name: r.name.slice(0, 48),
        measured: +r.measured.toFixed(0),
        low: +r.low.toFixed(0),
        point: +r.point.toFixed(0),
        high: +r.high.toFixed(0),
        'measured/point': +(r.measured / r.point).toFixed(2),
      })),
    );
    for (const r of rows) {
      expect(r.measured, r.name).toBeGreaterThanOrEqual(r.low / 3);
      expect(r.measured, r.name).toBeLessThanOrEqual(r.high * 3);
    }
    // The case the brief names: 5 s of question phase must not be estimated at tens of milliseconds any more.
    const first = rows[0] as (typeof rows)[number];
    expect(first.high).toBeGreaterThan(first.measured);
    expect(first.point).toBeGreaterThan(first.measured / 3);
  });
});

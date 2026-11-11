import { LunarUtil } from 'lunar-typescript';
import { describe, expect, test } from 'vitest';
import { baziFacts } from '../../../providers/bazi.js';
import { toOffsetTimestamp } from '../../../time.js';
import { buildTzSegments } from '../../civil/index.js';
import { PredicateError } from '../../predicates/index.js';
import { mulberry32 } from '../../testing/prng.js';
import {
  type AnswerValue,
  type Capability,
  type CivilVariant,
  GOLDEN_SEED,
  type Place,
  type Precision,
  type SchoolVariant,
  type SoftContext,
  type Technique,
} from '../../types.js';
import { SIGNIFICATOR_VOCABULARY } from '../techniques/index.js';
import { TEN_GOD_NAME } from './evaluate.js';
import { evaluateBaziSoft } from './index.js';

const DAY = 86_400_000;
const words = { en: 'Text' };
const TEN_GODS = SIGNIFICATOR_VOCABULARY.bazi.ten_god;

const technique = (over: Partial<Technique> = {}): Technique => ({
  id: 'bazi_test',
  kind: 'bazi.dayun_liunian',
  tradition: 'bazi',
  name: words,
  enabled_default: false,
  requires: ['kernel.pillars'],
  orb_by_precision: { day: 1, month: 3, year: 7 },
  // One rule per ten-god, so that a rule's `held` says exactly whether that ten-god was met.
  rules: [
    ...TEN_GODS.map((id) => ({
      id: `r_${id}`,
      event: 'marriage' as const,
      significators: [`ten_god:${id}`],
      label: words,
    })),
    {
      id: 'only_male',
      event: 'marriage' as const,
      significators: ['ten_god:friend', 'gender:male'],
      label: words,
    },
    {
      id: 'other_event',
      event: 'divorce' as const,
      significators: ['ten_god:friend'],
      label: words,
    },
  ],
  source: 'Test table, not a real one',
  ...over,
});
const T = technique();

const shanghai: Place = { id: 'sh', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' };
const kl: Place = { id: 'kl', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' };
const newYork: Place = { id: 'ny', lat: 40.71, lon: -74, tz: 'America/New_York' };
const TZ_RULE: CivilVariant = { id: 'tz', kind: 'tz_rule' };
const school = (late: boolean): SchoolVariant => ({
  id: late ? 'late' : 'early',
  late_zi_next_day: late,
  true_solar_time: false,
  year_divide: 'lichun',
});

function ctxOf(o: {
  t: number;
  place?: Place | null;
  civil?: CivilVariant;
  late?: boolean;
  gender?: 'female' | 'male';
  precision?: Precision | undefined;
  caps?: Capability[];
  half?: number;
}): SoftContext {
  const place = o.place === undefined ? shanghai : o.place;
  const civil = o.civil ?? TZ_RULE;
  const sch = school(o.late ?? true);
  const half = o.half ?? 300_000;
  return {
    variant: {
      civil: civil.id,
      school: sch.id,
      gender: o.gender ?? 'male',
      place: place?.id ?? null,
    },
    space: [{ start: o.t - 3 * DAY, end: o.t + 3 * DAY }],
    place,
    civil,
    school: sch,
    segments: place ? buildTzSegments(place.tz, o.t - 5 * DAY, o.t + 5 * DAY) : [],
    margin: 0,
    precision: o.precision,
    capabilities: new Set<Capability>(o.caps ?? ['kernel.pillars']),
    technique: T,
    window: { start: o.t - half, end: o.t + half },
  };
}

const event = (date: string, category: 'marriage' | 'divorce' = 'marriage'): AnswerValue => ({
  kind: 'event',
  category,
  date,
});
const ruleSpec = (rule?: string) => ({
  kind: 'technique_rule' as const,
  technique: T.id,
  ...(rule ? { rule } : {}),
});

/** What `baziFacts` reads at `atIso` for a birth: the 十神 of the flow-year stem and of the luck-period stem. */
function reference(
  t: number,
  tz: string,
  gender: 'female' | 'male',
  late: boolean,
  atIso: string,
  solarAt?: Place,
): Set<string> {
  const f = baziFacts(
    {
      occurred_at: atIso,
      tz,
      birth: {
        datetime: toOffsetTimestamp(t, tz),
        tz,
        time_known: 'exact',
        ...(solarAt && { location: { lat: solarAt.lat, lon: solarAt.lon } }),
      },
      gender,
    },
    { late_zi_next_day: late, ...(solarAt && { bazi_true_solar_time: true }) },
  );
  const out = new Set([f.liu_nian.ten_god_stem]);
  const cycle =
    f.liu_nian.da_yun_index === null ? undefined : f.da_yun.cycles[f.liu_nian.da_yun_index];
  if (cycle) out.add(cycle.ten_god_stem);
  return out;
}

/** The 10 one-ten-god rules scored; `held` per id. */
function heldIds(value: AnswerValue, ctx: SoftContext): string[] {
  return TEN_GODS.filter(
    (id) => evaluateBaziSoft(value, ruleSpec(`r_${id}`), ctx).score.held === 1,
  );
}
const namesOf = (ids: string[]) => ids.map((id) => TEN_GOD_NAME[id] as string).sort();

describe('the ten-god ids', () => {
  test('every id of the vocabulary has a distinct library name', () => {
    expect(Object.keys(TEN_GOD_NAME).sort()).toEqual([...TEN_GODS].sort());
    const names = new Set(Object.values(TEN_GOD_NAME));
    expect(names.size).toBe(10);
    const lib = new Set(Object.values(LunarUtil.SHI_SHEN));
    for (const n of names) expect(lib.has(n)).toBe(true);
  });
});

describe('against baziFacts (the production provider)', () => {
  test('seeded births, places, genders and schools: the ten-gods met are the ones baziFacts reads', () => {
    const next = mulberry32(GOLDEN_SEED);
    const places = [shanghai, kl, newYork];
    for (let i = 0; i < 45; i++) {
      const t = Math.floor((Date.UTC(1950, 0, 1) + next() * 70 * 365.25 * DAY) / 1000) * 1000;
      const place = places[i % 3] as Place;
      const gender = next() < 0.5 ? 'female' : 'male';
      const late = next() < 0.5;
      const birthYear = new Date(t).getUTCFullYear();
      const year = birthYear + 1 + Math.floor(next() * (2025 - birthYear - 1));
      const at = toOffsetTimestamp(Date.UTC(year, 5, 15, 12), place.tz);
      // The 15th of June is far from every 节 that starts a year, and the orb is one day: one flow year is touched.
      const got = namesOf(
        heldIds(event(`${year}-06-15`, 'marriage'), ctxOf({ t, place, gender, late })),
      );
      expect(got, `${t} ${place.id} ${gender} ${late} ${year}`).toEqual(
        [...reference(t, place.tz, gender, late, at)].sort(),
      );
    }
  });

  test('either side of the day boundary (23:00 with 晚子时, 00:00 without) the 日主 changes and so does the reading', () => {
    // 2001-03-09 and 2001-03-10 Shanghai; the clock reads 22:59:30 | 23:00:30 | 23:59:30 | 00:00:30 on each side of both boundaries.
    const base = Date.UTC(2001, 2, 9, 0, 0, 0) - 8 * 3_600_000;
    for (const late of [true, false]) {
      for (const sec of [
        22 * 3600 + 59 * 60 + 30,
        23 * 3600 + 30,
        23 * 3600 + 59 * 60 + 30,
        86_400 + 30,
      ]) {
        const t = base + sec * 1000;
        for (const year of [2008, 2019]) {
          const got = namesOf(heldIds(event(`${year}-06-15`), ctxOf({ t, late, half: 20_000 })));
          const at = toOffsetTimestamp(Date.UTC(year, 5, 15, 12), 'Asia/Shanghai');
          expect(got, `${late} ${sec} ${year}`).toEqual(
            [...reference(t, 'Asia/Shanghai', 'male', late, at)].sort(),
          );
        }
      }
    }
  });

  test('真太阳时 moves the 日柱 by the longitude', () => {
    // Shanghai is 121.47 E: apparent solar time runs about 14 minutes behind the UTC+8 clock, more or less with the equation of time.
    const next = mulberry32(GOLDEN_SEED + 7);
    for (let i = 0; i < 12; i++) {
      const day = Date.UTC(1975 + i * 3, 1 + i, 3 + i) - 8 * 3_600_000;
      // Between 23:10 and 23:50 on the clock, where 晚子时 (23:00) and a solar shift of about 15 minutes meet.
      const t = day - 3_600_000 + Math.floor((10 + next() * 40) * 60_000);
      const late = i % 2 === 0;
      const ctx = { ...ctxOf({ t, late }), school: { ...school(late), true_solar_time: true } };
      const at = toOffsetTimestamp(Date.UTC(2015, 5, 15, 12), 'Asia/Shanghai');
      expect(namesOf(heldIds(event('2015-06-15'), ctx)), `${t}`).toEqual(
        [...reference(t, 'Asia/Shanghai', 'male', late, at, shanghai)].sort(),
      );
    }
  });

  test('a case with no place reads the UTC+8 clock', () => {
    const t = Date.UTC(1988, 6, 21, 15, 30, 0); // 23:30 in UTC+8
    const at = toOffsetTimestamp(Date.UTC(2010, 5, 15, 12), 'Asia/Shanghai');
    expect(namesOf(heldIds(event('2010-06-15'), ctxOf({ t, place: null, late: true })))).toEqual(
      [...reference(t, 'Asia/Shanghai', 'male', true, at)].sort(),
    );
  });

  test('the civil variant decides the 日柱: a manual offset reads its own clock', () => {
    const t = Date.UTC(2001, 2, 9, 20, 0, 0); // 04:00 on 10 March in UTC+8, 15:00 on 9 March in UTC-5
    const west: CivilVariant = { id: 'm', kind: 'manual_offset', minutes: -300 };
    const east: CivilVariant = { id: 'e', kind: 'manual_offset', minutes: 480 };
    const at = (tz: string) => toOffsetTimestamp(Date.UTC(2012, 5, 15, 12), tz);
    for (const [civil, tz] of [
      [west, 'Etc/GMT+5'],
      [east, 'Asia/Shanghai'],
    ] as const) {
      expect(namesOf(heldIds(event('2012-06-15'), ctxOf({ t, civil })))).toEqual(
        [...reference(t, tz, 'male', true, at(tz))].sort(),
      );
    }
  });
});

describe('the span of the event', () => {
  // 立春 2005 fell on 4 February at 01:43 UTC+8: the 15th of June 2005 is in 乙酉 and the days before it are in 甲申.
  const t = Date.UTC(1990, 4, 6, 7, 8, 9) - 8 * 3_600_000;
  const at = (iso: string) => reference(t, 'Asia/Shanghai', 'male', true, iso);
  const names = (value: AnswerValue, precision?: Precision) =>
    namesOf(heldIds(value, ctxOf({ t, precision })));
  const union = (...xs: Set<string>[]) => [...new Set(xs.flatMap((x) => [...x]))].sort();

  test('a day within the orb of 立春 touches both flow years, a day beyond it one', () => {
    const before = at('2005-02-01T12:00:00+08:00');
    const after = at('2005-02-05T12:00:00+08:00');
    expect(names(event('2005-02-03'))).toEqual(union(before, after)); // 3 Feb +- 1 day reaches 4 Feb
    expect(names(event('2005-02-01'))).toEqual(union(before));
    expect(names(event('2005-02-08'))).toEqual(union(after));
  });

  test('a year is a longer span and a stated precision makes it coarser, never finer', () => {
    const jan = at('2005-01-10T12:00:00+08:00');
    const jun = at('2005-06-15T12:00:00+08:00');
    expect(names(event('2005'))).toEqual(union(jan, jun));
    // 2005-06-15 stated to the year reads the whole of 2005 with the year orb.
    expect(names(event('2005-06-15'), 'year')).toEqual(union(jan, jun));
    // Stated to the day, a finer precision than the date has changes nothing.
    expect(names(event('2005'), 'day')).toEqual(union(jan, jun));
  });
});

describe('what is tried', () => {
  const t = Date.UTC(1990, 4, 6, 7, 8, 9);
  const value = event('2012-06-15');

  test('without a rule every rule of the event counts; a rule of another category or gender does not', () => {
    const male = evaluateBaziSoft(value, ruleSpec(), ctxOf({ t, gender: 'male' })).score;
    const female = evaluateBaziSoft(value, ruleSpec(), ctxOf({ t, gender: 'female' })).score;
    expect(male.tried).toBe(11); // 10 ten-gods + only_male; other_event is a divorce rule
    expect(female.tried).toBe(10);
    const sum = TEN_GODS.reduce(
      (n, id) => n + evaluateBaziSoft(value, ruleSpec(`r_${id}`), ctxOf({ t })).score.held,
      0,
    );
    expect(male.held).toBeGreaterThanOrEqual(sum); // the sum of the singles, plus only_male when friend was met
    expect(male.held - sum).toBeLessThanOrEqual(1);
  });

  test('a rule of another gender, another category or an unknown rule is not tried', () => {
    const zero = { held: 0, tried: 0 };
    expect(
      evaluateBaziSoft(value, ruleSpec('only_male'), ctxOf({ t, gender: 'female' })).score,
    ).toEqual(zero);
    expect(evaluateBaziSoft(value, ruleSpec('other_event'), ctxOf({ t })).score).toEqual(zero);
    expect(evaluateBaziSoft(value, ruleSpec('nope'), ctxOf({ t })).score).toEqual(zero);
    expect(
      evaluateBaziSoft(event('2012-06-15', 'divorce'), ruleSpec(), ctxOf({ t })).score.tried,
    ).toBe(1);
  });

  test('the same call gives the same score', () => {
    const a = evaluateBaziSoft(value, ruleSpec(), ctxOf({ t }));
    expect(evaluateBaziSoft(value, ruleSpec(), ctxOf({ t }))).toEqual(a);
    expect(a.kind).toBe('soft');
  });
});

describe('refusals', () => {
  const t = Date.UTC(1990, 4, 6, 7, 8, 9);

  test('a value that is not an event', () => {
    const err = catchError(() =>
      evaluateBaziSoft({ kind: 'text', text: 'x' }, ruleSpec(), ctxOf({ t })),
    );
    expect(err).toBeInstanceOf(PredicateError);
    expect((err as PredicateError).code).toBe('value_refused');
  });

  test('a context without kernel.pillars', () => {
    const err = catchError(() =>
      evaluateBaziSoft(event('2012-06-15'), ruleSpec(), ctxOf({ t, caps: ['civil.tz'] })),
    );
    expect(err).toBeInstanceOf(PredicateError);
    expect((err as PredicateError).code).toBe('missing_capability');
  });

  test('a technique of another kind', () => {
    const ctx = {
      ...ctxOf({ t }),
      technique: technique({ kind: 'ziwei.liunian_sihua', tradition: 'ziwei' }),
    };
    expect(() => evaluateBaziSoft(event('2012-06-15'), ruleSpec(), ctx)).toThrow(RangeError);
  });

  test('the message holds no case data', () => {
    const err = catchError(() =>
      evaluateBaziSoft({ kind: 'text', text: 'secret' }, ruleSpec(), ctxOf({ t })),
    );
    expect((err as Error).message).not.toContain('secret');
  });
});

function catchError(f: () => unknown): unknown {
  try {
    f();
  } catch (e) {
    return e;
  }
  return null;
}

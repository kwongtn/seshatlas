// The Feng Shui provider (SPEC §12.14, MM.7): the Kua year and its boundaries, the period, the typed states of every block, the
// annual block of a typed year or date, the options, determinism, the cache key, hostile packs and the guard that nothing under
// `providers/feng-shui*.ts` reads the calendar library's nine-star classes. Labels in the test names: `published` is a worked value
// a page prints, `computed, not a published value` is any other vector; the fixtures of status 7.2 to 7.7 are recomputed here.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { ChartError, chartApplicability, FENG_SHUI_CHECK } from './chart.js';
import type { FengShuiPayload } from './feng-shui.js';
import {
  fengShuiData,
  fengShuiFacts,
  fengShuiKeyParts,
  resolveFengShuiOptions,
} from './feng-shui.js';
import {
  birthAt,
  type FengShuiPack,
  gridRows,
  loadFengShuiPack,
  optionsOf,
  personInput,
  propertyInput,
  tablesOf,
} from './feng-shui-test-util.js';
import { fengShuiProvider, getProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';

let pack: FengShuiPack;
beforeAll(async () => {
  pack = await loadFengShuiPack();
});
const o = (extra: ProviderOptions = {}) => optionsOf(pack, extra);
const facts = (input: ProviderInput, extra: ProviderOptions = {}) => fengShuiFacts(input, o(extra));
const kuaOf = (input: ProviderInput, extra?: ProviderOptions) => facts(input, extra).kua;
/** A property that leaves the Kua block to the person's birth: typed facing and period, so the other block is always computed. */
const withFlying = (input: ProviderInput): ProviderInput => ({
  ...input,
  property: { facing_degrees: 165, period: 9 },
});
const code = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return e instanceof ChartError ? e.code : `not a ChartError: ${String(e)}`;
  }
  return undefined;
};

describe('the Kua year and the boundary (status 7.2; the instant is read on a UTC+8 clock; computed, not published values)', () => {
  // [birth, lichun year, lichun Kua (a man), lunar-new-year year, lunar-new-year Kua, tz]
  const ROWS: [string, number, number, number, number, string][] = [
    ['2024-02-04T12:00:00+08:00', 2023, 4, 2023, 4, 'Asia/Shanghai'], // before 16:27:07
    ['2024-02-04T17:00:00+08:00', 2024, 3, 2023, 4, 'Asia/Shanghai'], // 立春 has passed; the lunar new year is 2024-02-10
    ['2024-02-09T12:00:00+08:00', 2024, 3, 2023, 4, 'Asia/Shanghai'],
    ['2024-02-10T12:00:00+08:00', 2024, 3, 2024, 3, 'Asia/Shanghai'],
    ['2000-02-04T10:00:00+08:00', 1999, 1, 1999, 1, 'Asia/Shanghai'], // 立春 2000 is 20:40:24
    ['2000-02-04T21:00:00+08:00', 2000, 9, 1999, 1, 'Asia/Shanghai'],
    ['2024-02-04T09:00:00Z', 2024, 3, 2023, 4, 'UTC'], // 17:00 on a UTC+8 clock: a zone is converted
    ['2024-02-04T08:00:00Z', 2023, 4, 2023, 4, 'UTC'], // 16:00
    ['2024-02-04T03:00:00-05:00', 2023, 4, 2023, 4, 'America/New_York'], // 16:00 on a UTC+8 clock
  ];
  it.each(ROWS)(
    '%s reads %i (Kua %i) at 立春 and %i (Kua %i) at the lunar new year',
    (at, y1, k1, y2, k2, tz) => {
      const input = withFlying(personInput(birthAt(at, 'exact', tz), 'male'));
      const a = kuaOf(input, { year_boundary: 'lichun' });
      const b = kuaOf(input, { year_boundary: 'lunar_new_year' });
      expect(a).toMatchObject({ status: 'ok', year: y1, number: k1, year_boundary: 'lichun' });
      expect(b).toMatchObject({
        status: 'ok',
        year: y2,
        number: k2,
        year_boundary: 'lunar_new_year',
      });
    },
  );

  it('is `unavailable` with birth_time_unknown on the 立春 day when the time of day is not known, for both kinds of unknown (2024-02-04)', () => {
    for (const t of ['date_only', 'unknown'] as const) {
      const input = withFlying(personInput(birthAt('2024-02-04T12:00:00+08:00', t), 'male'));
      expect(kuaOf(input)).toEqual({ status: 'unavailable', reason: 'birth_time_unknown' });
      // the lunar new year has no time of day at the day level: it is read from the date
      expect(kuaOf(input, { year_boundary: 'lunar_new_year' })).toMatchObject({
        status: 'ok',
        year: 2023,
        number: 4,
      });
    }
  });

  it('is computed on a day that is not the 立春 day without a time of day (2024-02-03 date only: 2023, Kua 4)', () => {
    const input = withFlying(
      personInput(birthAt('2024-02-03T12:00:00+08:00', 'date_only'), 'male'),
    );
    expect(kuaOf(input)).toMatchObject({ status: 'ok', year: 2023, number: 4 });
    const after = withFlying(
      personInput(birthAt('2024-02-05T12:00:00+08:00', 'date_only'), 'male'),
    );
    expect(kuaOf(after)).toMatchObject({ status: 'ok', year: 2024, number: 3 });
  });

  it('compares the civil date in the birth zone with the civil date of 立春 in that zone, not the UTC+8 date (a New York noon is the next day on a UTC+8 clock)', () => {
    // 2024-02-04 12:00 in New York is 2024-02-05 01:00 on a UTC+8 clock; the civil date as typed is the 立春 day there as well
    const sameDay = withFlying(
      personInput(birthAt('2024-02-04T12:00:00-05:00', 'date_only', 'America/New_York')),
    );
    expect(kuaOf(sameDay)).toEqual({ status: 'unavailable', reason: 'birth_time_unknown' });
    const next = withFlying(
      personInput(birthAt('2024-02-05T12:00:00-05:00', 'date_only', 'America/New_York')),
    );
    expect(kuaOf(next)).toMatchObject({ status: 'ok', year: 2024 });
  });

  it('flags an approximate time and computes it; a time that is known is not flagged', () => {
    const approx = facts(personInput(birthAt('2024-02-04T12:00:00+08:00', 'approximate'), 'male'));
    expect(approx.approximate_time).toBe(true);
    expect(approx.kua).toMatchObject({ status: 'ok', year: 2023 });
    expect(
      facts(personInput(birthAt('2024-02-04T12:00:00+08:00', 'exact'), 'male')).approximate_time,
    ).toBe(false);
  });

  it('gives a woman the other formula and converts a raw 5 by the pack row, saying so (1990 woman, 1995 man; computed, not published values)', () => {
    const f = kuaOf(personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female'));
    expect(f).toMatchObject({
      status: 'ok',
      year: 1990,
      raw: 5,
      number: 8,
      converted: true,
      trigram: 'gen',
      group: 'west',
    });
    const m = kuaOf(personInput(birthAt('1995-07-01T12:00:00+08:00'), 'male'));
    expect(m).toMatchObject({ raw: 5, number: 2, converted: true, trigram: 'kun' });
  });

  it('reads gender other as the gender_other_as setting, else it is a typed state', () => {
    const input = personInput(birthAt('1981-07-01T12:00:00+08:00'), 'other');
    expect(code(() => facts(input))).toBe('GENDER_UNSUPPORTED');
    expect(kuaOf(input, { gender_other_as: 'male' })).toMatchObject({ number: 1 });
    // 1981 for a woman is a raw 5, which the pack row turns into 8
    expect(kuaOf(input, { gender_other_as: 'female' })).toMatchObject({
      raw: 5,
      number: 8,
      converted: true,
    });
  });

  it('gives the eight mansions in compass order with the Kua 4 row (status 7.2; computed, not a published value)', () => {
    const k = kuaOf(personInput(birthAt('2023-07-01T12:00:00+08:00'), 'male'));
    if (k.status !== 'ok') throw new Error('kua');
    expect(k.mansions.map((m) => `${m.direction}:${m.id}`)).toEqual([
      'N:sheng-qi',
      'NE:jue-ming',
      'E:yan-nian',
      'SE:fu-wei',
      'S:tian-yi',
      'SW:wu-gui',
      'W:liu-sha',
      'NW:huo-hai',
    ]);
  });
});

describe('the period of a property (status 7.5; computed, not published values)', () => {
  const periodOf = (
    birth: ProviderInput['birth'],
    property: NonNullable<ProviderInput['property']> = { facing_degrees: 165 },
  ) => {
    // a gender and the lunar new year as the boundary keep the Kua block computable, so that a period that cannot be read is a block and not the whole chart
    const f = facts(propertyInput(property, birth, { gender: 'male' }), {
      year_boundary: 'lunar_new_year',
    }).flying_stars;
    return f.status === 'ok' ? f.period : f;
  };
  it('takes the typed period before the date and says it was typed', () => {
    expect(
      periodOf(birthAt('2005-06-15T12:00:00+08:00', 'date_only'), {
        facing_degrees: 165,
        period: 9,
      }),
    ).toEqual({
      number: 9,
      source: 'typed',
    });
  });
  it('reads the period from the 立春 year of the date, and says so (2005-06-15 is period 8; 2024-01-15 is the 立春 year 2023, period 8)', () => {
    expect(periodOf(birthAt('2005-06-15T12:00:00+08:00', 'date_only'))).toEqual({
      number: 8,
      source: 'date',
    });
    expect(periodOf(birthAt('2024-01-15T12:00:00+08:00', 'date_only'))).toEqual({
      number: 8,
      source: 'date',
    });
    expect(periodOf(birthAt('2026-03-01T12:00:00+08:00', 'date_only'))).toEqual({
      number: 9,
      source: 'date',
    });
  });
  it('turns at the instant of 立春: one minute either side of 2024-02-04 16:27 and 2044-02-04 12:44 (period 9 begins and ends there)', () => {
    const at = (iso: string) => periodOf(birthAt(iso, 'exact'));
    expect(at('2024-02-04T16:26:00+08:00')).toMatchObject({ number: 8 });
    expect(at('2024-02-04T16:28:00+08:00')).toMatchObject({ number: 9 });
    expect(at('2044-02-04T12:43:00+08:00')).toMatchObject({ number: 9 });
    expect(at('2044-02-04T12:46:00+08:00')).toMatchObject({ number: 1 });
  });
  it('is unavailable on the 立春 day without a time when the period changes there (2024-02-04), and computed when both years are in one period (2023-02-04)', () => {
    expect(periodOf(birthAt('2024-02-04T12:00:00+08:00', 'date_only'))).toEqual({
      status: 'unavailable',
      reason: 'birth_time_unknown',
    });
    expect(periodOf(birthAt('2023-02-04T12:00:00+08:00', 'date_only'))).toEqual({
      number: 8,
      source: 'date',
    });
    expect(periodOf(birthAt('2024-02-04T12:00:00+08:00', 'unknown'))).toEqual({
      status: 'unavailable',
      reason: 'birth_time_unknown',
    });
  });
  it('does not follow year_boundary: the period is always the 立春 year', () => {
    const p = propertyInput({ facing_degrees: 165 }, birthAt('2024-02-04T17:00:00+08:00'));
    for (const year_boundary of ['lichun', 'lunar_new_year'] as const) {
      const f = facts(p, { year_boundary }).flying_stars;
      expect(f.status === 'ok' && f.period.number).toBe(9);
    }
  });
  it('has the whole property chart of status 7.7: facing 165, period 9 typed and period 8 from the date (computed, not published values)', () => {
    const typed = facts(propertyInput({ facing_degrees: 165, period: 9 })).flying_stars;
    if (typed.status !== 'ok') throw new Error('flying');
    expect(typed.facing).toEqual({
      degrees: 165,
      mountain: 'bing',
      palace: 's',
      reading: 'compass',
    });
    expect(typed.sitting).toEqual({ mountain: 'ren', palace: 'n' });
    expect(gridRows(typed.palaces, 'base')).toBe('8 4 6 / 7 9 2 / 3 5 1');
    expect(typed.mountain_plate).toEqual({ centre: 5, direction: 'forward' });
    expect(gridRows(typed.palaces, 'mountain')).toBe('4 9 2 / 3 5 7 / 8 1 6');
    expect(typed.water_plate).toEqual({ centre: 4, direction: 'reverse' });
    expect(gridRows(typed.palaces, 'water')).toBe('5 9 7 / 6 4 2 / 1 8 3');
    expect(typed.palaces.map((x) => x.palace)).toEqual([
      'se',
      's',
      'sw',
      'e',
      'c',
      'w',
      'ne',
      'n',
      'nw',
    ]);
    const dated = facts(
      propertyInput({ facing_degrees: 165 }, birthAt('2005-06-15T12:00:00+08:00', 'date_only')),
    ).flying_stars;
    if (dated.status !== 'ok') throw new Error('flying');
    expect(dated.period).toEqual({ number: 8, source: 'date' });
    expect(gridRows(dated.palaces, 'base')).toBe('7 3 5 / 6 8 1 / 2 4 9');
    expect([dated.mountain_plate, gridRows(dated.palaces, 'mountain')]).toEqual([
      { centre: 4, direction: 'reverse' },
      '5 9 7 / 6 4 2 / 1 8 3',
    ]);
    expect([dated.water_plate, gridRows(dated.palaces, 'water')]).toEqual([
      { centre: 3, direction: 'forward' },
      '2 7 9 / 1 3 5 / 6 8 4',
    ]);
  });
  it('reads the facing as measured: 7.5 is the later mountain and 360 is refused with a typed error, never a chart', () => {
    const at = (d: number) => {
      const f = facts(propertyInput({ facing_degrees: d, period: 9 })).flying_stars;
      return f.status === 'ok' ? f.facing.mountain : f;
    };
    expect([at(7.4999), at(7.5), at(352.4999), at(352.5), at(0)]).toEqual([
      'zi',
      'gui',
      'ren',
      'zi',
      'zi',
    ]);
    expect(code(() => facts(propertyInput({ facing_degrees: 360, period: 9 })))).toBe(
      'OPTION_INVALID',
    );
    expect(code(() => facts(propertyInput({ facing_degrees: -1, period: 9 })))).toBe(
      'OPTION_INVALID',
    );
    expect(code(() => facts(propertyInput({ facing_degrees: 90, period: 10 })))).toBe(
      'OPTION_INVALID',
    );
    expect(code(() => facts(propertyInput({ facing_degrees: 90, period: 2.5 })))).toBe(
      'OPTION_INVALID',
    );
  });
});

describe('the typed states of the chart and of each block', () => {
  it('is FACING_REQUIRED for a property with no facing, PERIOD_REQUIRED for a facing with no period and no birth', () => {
    expect(code(() => facts(propertyInput(null)))).toBe('FACING_REQUIRED');
    expect(code(() => facts(propertyInput({ period: 9 })))).toBe('FACING_REQUIRED');
    expect(code(() => facts(propertyInput({ facing_degrees: 90 })))).toBe('PERIOD_REQUIRED');
    expect(chartApplicability('feng-shui', propertyInput(null))).toMatchObject({
      ok: false,
      code: 'FACING_REQUIRED',
    });
    expect(chartApplicability('feng-shui', propertyInput({ facing_degrees: 90 }))).toMatchObject({
      ok: false,
      code: 'PERIOD_REQUIRED',
    });
  });

  it('is GENDER_REQUIRED, GENDER_UNSUPPORTED or BIRTH_REQUIRED for any other type, in that order', () => {
    expect(chartApplicability('feng-shui', personInput(null, null))).toMatchObject({
      code: 'GENDER_REQUIRED',
    });
    expect(chartApplicability('feng-shui', personInput(null, 'other'))).toMatchObject({
      code: 'GENDER_UNSUPPORTED',
    });
    expect(chartApplicability('feng-shui', personInput(null, 'male'))).toMatchObject({
      code: 'BIRTH_REQUIRED',
    });
    expect(
      chartApplicability('feng-shui', personInput(null, 'other'), { gender_other_as: 'male' }),
    ).toMatchObject({
      code: 'BIRTH_REQUIRED',
    });
    expect(code(() => facts(personInput(null, null)))).toBe('GENDER_REQUIRED');
    expect(code(() => facts(personInput(null, 'male')))).toBe('BIRTH_REQUIRED');
    expect(code(() => facts(personInput(birthAt('1990-01-01T12:00:00+08:00'), null)))).toBe(
      'GENDER_REQUIRED',
    );
  });

  it('is applicable when one block can be computed, whatever the type, and needs no time of day or place', () => {
    const person = personInput(birthAt('1990-07-01T12:00:00+08:00', 'unknown'), 'female');
    expect(chartApplicability('feng-shui', person)).toEqual({ ok: true });
    expect(
      chartApplicability('feng-shui', propertyInput({ facing_degrees: 90, period: 3 })),
    ).toEqual({ ok: true });
    expect(
      chartApplicability(
        'feng-shui',
        propertyInput({ facing_degrees: 90 }, birthAt('2005-06-15T12:00:00+08:00', 'date_only')),
      ),
    ).toEqual({ ok: true });
    // a property that has a gender and a birth computes the Kua block
    expect(
      chartApplicability(
        'feng-shui',
        propertyInput(null, birthAt('1990-07-01T12:00:00+08:00'), { gender: 'male' }),
      ),
    ).toEqual({ ok: true });
    expect(FENG_SHUI_CHECK(person)).toEqual({ ok: true });
  });

  it('puts the reason of each block that cannot be computed in the payload and computes the other one', () => {
    const p = facts(propertyInput({ facing_degrees: 90, period: 9 }));
    expect(p.kua).toEqual({ status: 'unavailable', reason: 'birth_missing' });
    expect(p.flying_stars.status).toBe('ok');
    expect(p.annual).toEqual({ status: 'unavailable', reason: 'target_required' });
    const q = facts(personInput(birthAt('1990-07-01T12:00:00+08:00'), 'male'));
    expect(q.kua.status).toBe('ok');
    expect(q.flying_stars).toEqual({ status: 'unavailable', reason: 'facing_missing' });
    const r = facts(
      personInput(birthAt('1990-07-01T12:00:00+08:00'), null, {
        property: { facing_degrees: 90, period: 2 },
      }),
    );
    expect(r.kua).toEqual({ status: 'unavailable', reason: 'gender_missing' });
    const s = facts(
      personInput(birthAt('1990-07-01T12:00:00+08:00'), 'other', {
        property: { facing_degrees: 90, period: 2 },
      }),
    );
    expect(s.kua).toEqual({ status: 'unavailable', reason: 'gender_unsupported' });
  });

  it('refuses a date outside 1582-10-15 to 2400-12-31 for the birth: the block says date_out_of_range, the chart is refused when nothing else is computed', () => {
    for (const at of [
      '1582-10-14T12:00:00+00:00',
      '1500-01-01T12:00:00+00:00',
      '2401-01-01T12:00:00+00:00',
      '3000-06-01T12:00:00+00:00',
    ]) {
      const b = birthAt(at, 'exact', 'UTC');
      expect(code(() => facts(personInput(b, 'male')))).toBe('DATE_OUT_OF_RANGE');
      expect(kuaOf(withFlying(personInput(b, 'male')))).toEqual({
        status: 'unavailable',
        reason: 'date_out_of_range',
      });
      // a property whose period is read from that date: nothing else is computed, so the chart itself is refused
      expect(code(() => facts(propertyInput({ facing_degrees: 90 }, b)))).toBe('DATE_OUT_OF_RANGE');
    }
    for (const at of ['1582-10-15T12:00:00+00:00', '2400-12-31T12:00:00+00:00']) {
      const b = birthAt(at, 'exact', 'UTC');
      expect(kuaOf(personInput(b, 'male')).status).toBe('ok');
    }
  });

  it('keeps the same chart for an entity of unknown type that has a gender and a birth', () => {
    const { entity_type: _gone, ...bare } = personInput(
      birthAt('1990-07-01T12:00:00+08:00'),
      'male',
    );
    expect(facts(bare).kua.status).toBe('ok');
  });
});

describe('the annual block (a year or a date that the person typed; there is no default)', () => {
  const prop = propertyInput({ facing_degrees: 165, period: 9 });
  const annualOf = (target: string | undefined, extra: ProviderOptions = {}) =>
    facts(prop, { ...(target !== undefined && { target }), ...extra }).annual;

  it('is `unavailable` with target_required until a target is typed: absent, empty and blank are the same (no default, not the as-of year)', () => {
    for (const target of [undefined, '', '   '])
      expect(annualOf(target)).toEqual({ status: 'unavailable', reason: 'target_required' });
    expect(facts(prop, { as_of: '2026-06-15T12:00:00+08:00' }).annual).toEqual({
      status: 'unavailable',
      reason: 'target_required',
    });
  });

  it('gives the centre star, the plate, the palace of the star 5, the Tai Sui and the Three Killings of a typed year (status 7.6; computed, not published values)', () => {
    const a = annualOf('2026');
    if (a.status !== 'ok') throw new Error('annual');
    expect(a).toMatchObject({ target: '2026', year: 2026, centre_star: 1, star_5_palace: 's' });
    expect(gridRows(a.palaces, 'star')).toBe('9 5 7 / 8 1 3 / 4 6 2');
    expect(a.tai_sui).toEqual({ branch: 'wu', mountain: 'wu', palace: 's' });
    expect(a.three_killings).toEqual([
      { id: 'jie-sha', branch: 'hai', mountain: 'hai', palace: 'nw' },
      { id: 'zai-sha', branch: 'zi', mountain: 'zi', palace: 'n' },
      { id: 'sui-sha', branch: 'chou', mountain: 'chou', palace: 'ne' },
    ]);
    expect(a.month).toBeUndefined();
    expect(Object.keys(a)).toEqual([
      'status',
      'target',
      'year',
      'centre_star',
      'palaces',
      'star_5_palace',
      'tai_sui',
      'three_killings',
    ]);
  });

  it('turns the year at 00:00 of the date of 立春 and the month at 00:00 of the date of each 節 (2024-02-03, 2024-02-04, 2024-03-04, 2024-03-05; computed, not published values)', () => {
    const at = (d: string) => {
      const a = annualOf(d);
      if (a.status !== 'ok' || !a.month) throw new Error(d);
      return [a.year, a.centre_star, a.month.index, a.month.branch, a.month.centre_star];
    };
    // 2024-02-03 is still the 丑 month of the 立春 year 2023 (the 立春 date is 2024-02-04, though the instant is 16:27)
    expect(at('2024-02-03')).toEqual([2023, 4, 12, 'chou', 6]);
    expect(at('2024-02-04')).toEqual([2024, 3, 1, 'yin', 5]);
    expect(at('2024-03-04')).toEqual([2024, 3, 1, 'yin', 5]);
    expect(at('2024-03-05')).toEqual([2024, 3, 2, 'mao', 4]);
    // a year that begins in the next calendar year: 2025-01-10 is the 丑 month of 2024
    expect(at('2025-01-10')).toEqual([2024, 3, 12, 'chou', 3]);
  });

  it('gives a month plate that is flown forward from its centre star', () => {
    const a = annualOf('2024-03-05');
    if (a.status !== 'ok' || !a.month) throw new Error('annual');
    expect(gridRows(a.month.palaces, 'star')).toBe('3 8 1 / 2 4 6 / 7 9 5');
  });

  it('reads an invalid target as OPTION_INVALID: a letter, two digits, a date that does not exist, month 13, a number', () => {
    for (const target of [
      'abc',
      '24',
      '2024-2-3',
      '2024-02-30',
      '2024-13-01',
      '2023-02-29',
      '20240101',
      '2024/02/03',
      '２０２４',
    ])
      expect(
        code(() => annualOf(target)),
        target,
      ).toBe('OPTION_INVALID');
    expect(code(() => facts(prop, { target: 2026 as unknown as string }))).toBe('OPTION_INVALID');
    expect(annualOf('2024-02-29').status).toBe('ok'); // 2024 is a leap year
  });

  it('refuses a target outside the supported dates inside the block, not the chart (a year 1582 or 2401, a date before 1582-10-15)', () => {
    for (const target of ['1500', '1582', '2401', '9999', '1582-10-14', '2401-01-01', '1000-01-01'])
      expect(annualOf(target), target).toEqual({
        status: 'unavailable',
        reason: 'date_out_of_range',
      });
    expect(annualOf('1583').status).toBe('ok');
    expect(annualOf('2400').status).toBe('ok');
    expect(annualOf('1582-10-15').status).toBe('ok');
    expect(annualOf('2400-12-31').status).toBe('ok');
  });

  it('takes a typed year with spaces round it as typed', () => {
    expect(annualOf('  2026 ')).toMatchObject({ status: 'ok', target: '2026' });
  });
});

describe('the options and the pack', () => {
  const person = personInput(birthAt('2024-02-09T12:00:00+08:00'), 'male');
  it('takes year_boundary from the school, and a value the person set beats the school', () => {
    expect(facts(person).options).toEqual({
      year_boundary: 'lichun',
      target: null,
      school: 'default',
    });
    const lny = facts(person, { school: 'lunar-new-year' });
    expect(lny.options).toMatchObject({
      year_boundary: 'lunar_new_year',
      school: 'lunar-new-year',
    });
    expect(lny.kua).toMatchObject({ year: 2023, number: 4 });
    const explicit = facts(person, { school: 'lunar-new-year', year_boundary: 'lichun' });
    expect(explicit.options.year_boundary).toBe('lichun');
    expect(explicit.kua).toMatchObject({ year: 2024, number: 3 });
  });
  it('refuses a year_boundary, a school and a target that the code or the pack does not know, with a fixed sentence that echoes nothing', () => {
    expect(code(() => facts(person, { year_boundary: 'fixed' as never }))).toBe('OPTION_INVALID');
    expect(code(() => facts(person, { school: 'nope' }))).toBe('SCHOOL_UNKNOWN');
    for (const bad of [{ year_boundary: 'SECRET-WORD' as never }, { target: 'SECRET-WORD' }])
      try {
        facts(person, bad);
        expect.unreachable();
      } catch (e) {
        expect((e as Error).message).not.toContain('SECRET-WORD');
      }
  });
  it('is CHART_DATA_INVALID without the pack, and records the pack id, hash and school', () => {
    expect(code(() => fengShuiFacts(person, {}))).toBe('CHART_DATA_INVALID');
    expect(code(() => fengShuiFacts(person, { chart_data: { 'ziwei-x.yaml': {} } }))).toBe(
      'CHART_DATA_INVALID',
    );
    const p = facts(person);
    expect(p.pack).toEqual({
      pack: 'feng-shui-default@1.0.0',
      hash: fengShuiData(pack.data).hash,
      school: 'default',
    });
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(p.library).toEqual({ 'lunar-typescript': '1.8.6' });
  });
  it('resolves the options without computing a chart', () => {
    const r = resolveFengShuiOptions(fengShuiData(pack.data), { target: '2026-03-05' });
    expect(r.target).toEqual({ text: '2026-03-05', year: 2026, date: { y: 2026, m: 3, d: 5 } });
    expect(r.year_boundary).toBe('lichun');
  });
});

describe('the payload', () => {
  const input = withFlying(personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female'));
  it('has its keys in the order of the SPEC, `labels` last, and is the same on every call (determinism)', () => {
    const a = facts(input, { target: '2026-03-05' });
    expect(Object.keys(a)).toEqual([
      'kua',
      'flying_stars',
      'annual',
      'library',
      'options',
      'pack',
      'approximate_time',
      'labels',
    ]);
    expect(Object.keys(a.kua)).toEqual([
      'status',
      'year',
      'year_boundary',
      'raw',
      'number',
      'converted',
      'trigram',
      'group',
      'mansions',
    ]);
    const f = a.flying_stars;
    if (f.status !== 'ok') throw new Error('flying');
    expect(Object.keys(f)).toEqual([
      'status',
      'facing',
      'sitting',
      'period',
      'mountain_plate',
      'water_plate',
      'palaces',
    ]);
    expect(Object.keys(f.facing)).toEqual(['degrees', 'mountain', 'palace', 'reading']);
    expect(Object.keys(f.palaces[0] ?? {})).toEqual(['palace', 'base', 'mountain', 'water']);
    if (a.annual.status !== 'ok') throw new Error('annual');
    expect(Object.keys(a.annual)).toEqual([
      'status',
      'target',
      'year',
      'centre_star',
      'palaces',
      'star_5_palace',
      'tai_sui',
      'three_killings',
      'month',
    ]);
    expect(Object.keys(a.annual.month ?? {})).toEqual([
      'index',
      'branch',
      'centre_star',
      'palaces',
    ]);
    const again = facts(input, { target: '2026-03-05' });
    expect(JSON.stringify(again)).toBe(JSON.stringify(a));
    expect(JSON.parse(JSON.stringify(a))).toEqual(a); // plain JSON: a stored snapshot is this
  });

  it('carries the names of the keys it uses, by pack key, in English and Chinese, and a name is never a meaning', () => {
    const a = facts(input, { target: '2026-03-05' });
    expect(a.labels.mansion['sheng-qi']).toEqual({
      en: 'Sheng Qi',
      'zh-CN': '生气',
      'zh-TW': '生氣',
    });
    expect(a.labels.mountain.bing).toEqual({ en: 'Bing', 'zh-CN': '丙', 'zh-TW': '丙' });
    expect(a.labels.group.east ?? a.labels.group.west).toBeDefined();
    expect(Object.keys(a.labels.mansion)).toHaveLength(8);
    expect(a.labels.palace.c).toBe('centre');
    expect(a.labels.killing['jie-sha']).toMatchObject({ en: 'Jie Sha' });
    expect(a.labels.star['1']).toMatchObject({ en: '1 White', 'zh-CN': '一白' });
    expect(a.labels.branch.wu).toMatchObject({ en: 'Wu' });
    const text = JSON.stringify(a);
    expect(text).not.toMatch(/[吉凶兇]/);
  });

  it('holds only the labels of a block it computed (a Kua-only chart has no mountain, star or palace label)', () => {
    const a = facts(personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female'));
    expect(a.labels.mountain).toEqual({});
    expect(a.labels.star).toEqual({});
    expect(a.labels.palace).toEqual({});
    expect(Object.keys(a.labels.trigram)).toHaveLength(1);
  });

  it('is a function of the stored inputs and options only: the as-of instant and the clock change nothing', () => {
    const a = facts(input, { as_of: '2030-01-01T00:00:00+08:00' });
    const b = facts({ ...input, occurred_at: '2001-01-01T00:00:00+08:00' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('labels.mountain holds all 24 names in the order of the circle whenever a mountain is used (SPEC 12.14, R-7.2)', () => {
  const RING = [
    'zi',
    'gui',
    'chou',
    'gen',
    'yin',
    'jia',
    'mao',
    'yi',
    'chen',
    'xun',
    'si',
    'bing',
    'wu',
    'ding',
    'wei',
    'kun',
    'shen',
    'geng',
    'yu',
    'xin',
    'xu',
    'qian',
    'hai',
    'ren',
  ];
  const person = personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female');
  /** A facing only, an annual block only (a person with a typed date), and both. */
  const facing = (degrees = 165) => facts(propertyInput({ facing_degrees: degrees, period: 9 }));
  const annualOnly = () => facts(person, { target: '2026-03-05' });
  const both = () => facts(withFlying(person), { target: '2026-03-05' });

  it('is the 24 names of the pack, in the pack order, for a facing only, an annual block only and both', () => {
    const names = tablesOf(pack).mountains.mountains;
    expect(names).toHaveLength(24);
    for (const a of [facing(), annualOnly(), both()]) {
      expect(Object.keys(a.labels.mountain)).toEqual(RING);
      expect(Object.entries(a.labels.mountain)).toEqual(
        names.map((m) => {
          const n = m.name as { en: string; zh: string }; // the pack gives `zh` once for both scripts
          return [m.id, { en: n.en, 'zh-CN': n.zh, 'zh-TW': n.zh }];
        }),
      );
    }
    expect(facing().labels.mountain.yu).toEqual({ en: 'Yǒu', 'zh-CN': '酉', 'zh-TW': '酉' });
  });

  it('is the same list for every chart that uses a mountain (it depends on the pack and the school, not on the chart)', () => {
    const lists = [
      facing(0),
      facing(165),
      facing(299),
      annualOnly(),
      both(),
      facts(person, { target: '2031-11-02' }),
    ].map((a) => JSON.stringify(a.labels.mountain));
    expect(new Set(lists).size).toBe(1);
  });

  it('the position of a key, counted from 1, is the number of the mountain: its span starts at (number - 1) x 15 - 7.5 degrees', () => {
    const keys = (a: FengShuiPayload) => Object.keys(a.labels.mountain);
    const mountainAt = (degrees: number) => {
      const f = facing(degrees).flying_stars;
      if (f.status !== 'ok') throw new Error('no flying stars');
      return f.facing.mountain;
    };
    const k = keys(facing());
    // zi is number 1 (the span 352.5 to 7.5), bing is number 12 (157.5 to 172.5) and ren is number 24 (337.5 to 352.5)
    for (const [key, number] of [
      ['zi', 1],
      ['bing', 12],
      ['ren', 24],
    ] as const) {
      expect(k.indexOf(key) + 1).toBe(number);
      const from = ((((number - 1) * 15 - 7.5) % 360) + 360) % 360;
      expect(mountainAt(from)).toBe(key);
      expect(mountainAt((from + 14.9) % 360)).toBe(key);
      expect(mountainAt((from + 15) % 360)).toBe(k[number % 24]);
    }
    // every number
    for (let n = 1; n <= 24; n++) expect(mountainAt((n - 1) * 15)).toBe(k[n - 1]);
  });

  it('is empty when no block uses a mountain (a Kua-only chart: the annual block lacks its target)', () => {
    expect(facts(person).labels.mountain).toEqual({});
    // an annual block that needs a target the person did not type uses none
    const a = facts(person);
    expect(a.annual).toMatchObject({ status: 'unavailable', reason: 'target_required' });
  });
});

describe('the provider and its cache key', () => {
  const key = (input: ProviderInput, extra: ProviderOptions = {}) =>
    fengShuiProvider.cacheKey(input, o(extra));
  const base = propertyInput(
    { facing_degrees: 165, period: 9 },
    birthAt('2005-06-15T12:00:00+08:00', 'date_only'),
  );
  it('is registered for entities, with the documented inputs, and is in the registry by id', () => {
    expect(getProvider('feng-shui')).toBe(fengShuiProvider);
    expect(fengShuiProvider).toMatchObject({
      id: 'feng-shui',
      version: '1',
      appliesTo: ['entity'],
    });
    expect(fengShuiProvider.requires).toEqual(['birth', 'gender', 'property']);
  });
  it('is the same for the same input and differs for the facing, the period, the entity type, the target, the year boundary, the school and gender_other_as', () => {
    expect(key(base)).toBe(key({ ...base }));
    const keys = new Set([
      key(base),
      key({ ...base, property: { facing_degrees: 166, period: 9 } }),
      key({ ...base, property: { facing_degrees: 165, period: 8 } }),
      key({ ...base, property: { facing_degrees: 165 } }),
      key({ ...base, property: null }),
      key({ ...base, entity_type: 'project' }),
      key(base, { target: '2026' }),
      key(base, { target: '2026-03-05' }),
      key(base, { year_boundary: 'lunar_new_year' }),
      key(base, { school: 'lunar-new-year' }),
      key(base, { gender_other_as: 'male' }),
      key({ ...base, gender: 'female' }),
      key({ ...base, birth: birthAt('2005-06-16T12:00:00+08:00', 'date_only') }),
    ]);
    expect(keys.size).toBe(13);
  });
  it('carries the pack hash and the library versions, so a changed pack or library never reuses an old snapshot', () => {
    const k = key(base);
    expect(k).toContain(fengShuiData(pack.data).hash);
    expect(k).toContain('lunar-typescript');
    expect(k).toContain('feng-shui');
    expect(fengShuiKeyParts(base, {})).toBeDefined(); // never throws without a pack
    expect(() =>
      key(base, { chart_data: { 'mansions.yaml': { tables: { 'x y': {} } } } }),
    ).not.toThrow();
  });
  it('computes, renders in three languages and ends with the footer of SPEC 12.1', async () => {
    const payload = await fengShuiProvider.compute(base, o({ target: '2026' }));
    for (const locale of ['en', 'zh-CN', 'zh-TW']) {
      const md = fengShuiProvider.render(payload as FengShuiPayload, locale);
      expect(
        md
          .trimEnd()
          .endsWith('Computed by feng-shui v1. This is a calculation, not an interpretation.'),
        locale,
      ).toBe(true);
    }
  });
});

describe('hostile packs (SPEC 12.8): each is refused at compute with CHART_DATA_INVALID, never read', () => {
  const person = personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female');
  type Files = Record<string, Record<string, unknown>>;
  const run = (mutate: (f: Files) => void) => {
    const f = structuredClone(pack.data) as Files;
    mutate(f);
    return code(() => fengShuiFacts(person, { chart_data: f as never }));
  };
  const file = (f: Files, n: string) => {
    const x = Object.entries(f).find(([k]) => k.endsWith(`${n}.yaml`))?.[1];
    if (!x) throw new Error(n);
    return x;
  };
  const tables = (f: Files, n: string) =>
    file(f, n).tables as Record<string, Record<string, unknown>>;
  const def = (f: Files, n: string) => tables(f, n).default as Record<string, unknown>;
  const row = (v: unknown, i: number) => {
    const x = (v as Record<string, unknown>[])[i];
    if (!x) throw new Error(`no ${i}`);
    return x;
  };
  const MUTATIONS: [string, (f: Files) => void][] = [
    [
      'a reserved key __proto__',
      (f) => {
        Object.defineProperty(def(f, 'stars'), '__proto__', { value: 1, enumerable: true });
      },
    ],
    [
      'a reserved key constructor',
      (f) => {
        Object.defineProperty(def(f, 'mansions'), 'constructor', { value: 1, enumerable: true });
      },
    ],
    [
      'a reserved key prototype',
      (f) => {
        Object.defineProperty(file(f, 'schools'), 'prototype', { value: 1, enumerable: true });
      },
    ],
    [
      'an oversized table (200,001 values)',
      (f) => {
        def(f, 'stars').extra = Array.from({ length: 200_001 }, (_, i) => i);
      },
    ],
    [
      'an id that is not a valid id',
      (f) => {
        tables(f, 'mansions')['Bad Id'] = def(f, 'mansions');
      },
    ],
    [
      'a table that does not exist',
      (f) => {
        file(f, 'killings').tables = { other: def(f, 'killings') };
      },
    ],
    [
      'a mansion row that is not a permutation',
      (f) => {
        (row(def(f, 'mansions').rows, 0).directions as Record<string, string>)['fu-wei'] = 'SW';
      },
    ],
    [
      'a Kua number twice',
      (f) => {
        row(def(f, 'mansions').rows, 1).kua = 1;
      },
    ],
    [
      'spans that leave a gap',
      (f) => {
        row(def(f, 'mountains').mountains, 3).from = 36;
      },
    ],
    [
      'spans that are not 15 degrees wide',
      (f) => {
        def(f, 'mountains').width = 30;
      },
    ],
    [
      'a palace without three mountains',
      (f) => {
        row(def(f, 'mountains').mountains, 4).palace = 'n';
      },
    ],
    [
      'a mountain in a palace that does not exist',
      (f) => {
        row(def(f, 'mountains').mountains, 4).palace = 'nowhere';
      },
    ],
    [
      'periods that are not nine consecutive blocks',
      (f) => {
        row(def(f, 'periods').rows, 2).to = 1925;
      },
    ],
    [
      'triads that do not partition the twelve branches',
      (f) => {
        row(def(f, 'killings').triads, 0).branches = ['zi', 'zi', 'chen'];
      },
    ],
    [
      'a branch on a mountain that does not exist',
      (f) => {
        row(def(f, 'killings').branches, 0).mountain = 'nowhere';
      },
    ],
    [
      'a flight that does not start at the centre',
      (f) => {
        (def(f, 'stars').flight as string[])[0] = 'n';
      },
    ],
    [
      'a month order that does not start at yin',
      (f) => {
        (def(f, 'stars').months as { order: string[] }).order.reverse();
      },
    ],
  ];
  it.each(MUTATIONS)('%s', (_what, mutate) => {
    expect(run(mutate)).toBe('CHART_DATA_INVALID');
  });
  it('a school that names a table the pack lacks', () => {
    expect(
      run((f) => {
        (file(f, 'schools').schools as Record<string, Record<string, unknown>>).default = {
          ...((file(f, 'schools').schools as Record<string, Record<string, unknown>>)
            .default as Record<string, unknown>),
          periods: 'nope',
        };
      }),
    ).toBe('CHART_DATA_INVALID');
  });
});

describe('what the provider files may read (the calendar library carries luck fields for the nine stars)', () => {
  const dir = import.meta.dirname;
  const names = readdirSync(dir).filter((f) => /^(chart-data-)?feng-shui.*\.ts$/.test(f));
  // the forbidden words are written in two halves so that this file does not trip its own scan
  const bad = [
    'Nine' + 'Star',
    'get' + 'YearNine',
    'get' + 'MonthNine',
    'getYearPosition' + 'TaiSui',
    'LU' + 'CK_',
  ];
  it('scans every feng-shui provider, kernel, render, parser and test file, and finds none of the library words', () => {
    for (const f of [
      'feng-shui.ts',
      'feng-shui-kernel.ts',
      'feng-shui-render.ts',
      'chart-data-feng-shui.ts',
    ])
      expect(names, f).toContain(f);
    for (const f of names) {
      const src = readFileSync(join(dir, f), 'utf8');
      for (const w of bad) expect(src.includes(w), `${f} mentions ${w}`).toBe(false);
    }
  });
  it('imports no node module, reads no clock and calls no random function', () => {
    for (const f of names.filter((x) => !x.includes('.test.') && !x.includes('test-util'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/from 'node:|Math\.random|Date\.now|new Date\(\)|crypto\.get/);
    }
  });
});

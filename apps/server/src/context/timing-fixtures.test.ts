// MM.4a: the golden fixtures of the Western timing view on the Swiss backend (docs/handoffs/mm-4a-status.md section 5).
// PUBLISHED: only the solar returns of a natal Sun at 0, 90, 180 or 270 degrees, which are the equinoxes and solstices the US Naval
// Observatory publishes to the minute (tolerance one minute here). EVERYTHING ELSE below is "computed on more than one path, not a
// published value" (Sun and Moon crossings within 2 minutes, planetary crossings within 15 minutes, longitudes within the rounding of
// the payload) or worked by hand; each test name says which. Birth inputs are test values, never a person.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addPerson,
  B,
  computed,
  type Fixture,
  lon,
  openFixture,
  payloadOf,
  setTiming,
  switchOn,
} from './timing-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
  await switchOn(f.c);
}, 90_000);
afterAll(() => f.close());

const at = (iso: string) => Date.parse(iso);
const minutes = (n: number) => n * 60_000;
/** The instant of the payload, in ms. */
const instantOf = (p: ReturnType<typeof payloadOf>) => at(p.technique.instant as string);

describe('PUBLISHED: a solar return of a natal Sun at 0, 90, 180 or 270 degrees is the equinox or solstice that USNO publishes', () => {
  // Births chosen so that the natal Sun is at the longitude to under a second of arc (the 2000 equinoxes and solstices, found on this
  // backend and rounded to the second); the published values are USNO's, to the minute, in UT.
  const BIRTHS = {
    0: '2000-03-20T07:35:16+00:00',
    90: '2000-06-21T01:47:42+00:00',
    180: '2000-09-22T17:27:35+00:00',
    270: '2000-12-21T13:37:26+00:00',
  } as const;
  const USNO: [0 | 90 | 180 | 270, string, string][] = [
    [0, '2024', '2024-03-20T03:06:00Z'],
    [90, '2024', '2024-06-20T20:51:00Z'],
    [180, '2024', '2024-09-22T12:44:00Z'],
    [270, '2024', '2024-12-21T09:20:00Z'],
    [0, '2026', '2026-03-20T14:46:00Z'],
    [90, '2026', '2026-06-21T08:24:00Z'],
    [180, '2026', '2026-09-23T00:05:00Z'],
    [270, '2026', '2026-12-21T20:50:00Z'],
  ];
  const ids = new Map<number, string>();
  beforeAll(async () => {
    for (const [sun, datetime] of Object.entries(BIRTHS))
      ids.set(Number(sun), await addPerson(f.c, `Equinox ${sun}`, { ...B, datetime }));
  });

  it.each(USNO)(
    'natal Sun %i, year %s: the solar return is %s (USNO) to one minute, and the chart has the Sun there',
    async (sun, year, published) => {
      const entityId = ids.get(sun) as string;
      const p = payloadOf(
        await computed({ c: f.c, entityId }, { technique: 'solar-return', target: year }),
      );
      const got = instantOf(p);
      expect(
        Math.abs(got - at(published)),
        `${new Date(got).toISOString()} against ${published}`,
      ).toBeLessThanOrEqual(minutes(1));
      expect(p.as_of).toBe(p.technique.instant);
      // the chart of the view is cast for that moment: the Sun is at the natal longitude (the payload rounds to 0.01)
      const sunLon = lon(p, 'sun');
      expect(Math.min(Math.abs(sunLon - sun), 360 - Math.abs(sunLon - sun))).toBeLessThanOrEqual(
        0.01,
      );
      expect(p.technique.options.place).toMatchObject({ source: 'birth' });
    },
  );
});

describe('COMPUTED ONLY, not a published value: the fixture birth B (1990-06-15 12:00 UT, 51.5 N, 0 E)', () => {
  it('solar return 2026: 2026-06-15 04:53:42 (three paths agree to the minute), the only crossing, direct', async () => {
    const p = payloadOf(await computed(f, { technique: 'solar-return', target: '2026' }));
    expect(Math.abs(instantOf(p) - at('2026-06-15T04:53:42Z'))).toBeLessThanOrEqual(minutes(2));
    expect(p.technique).not.toHaveProperty('passes');
    expect(p.technique.target).toBe('2026');
    // the Sun is on the natal longitude 84.13 (Gemini 24 degrees)
    expect(lon(p, 'sun')).toBeCloseTo(84.13, 2);
  });

  it('lunar return: each of the 13 crossings of 2026 by the date asked (the Moon needs a date)', async () => {
    const CROSSINGS = [
      '2026-01-22T11:01',
      '2026-02-18T17:47',
      '2026-03-18T02:38',
      '2026-04-14T12:36',
      '2026-05-11T22:01',
      '2026-06-08T05:46',
      '2026-07-05T11:50',
      '2026-08-01T17:22',
      '2026-08-28T23:48',
      '2026-09-25T07:56',
      '2026-10-22T17:23',
      '2026-11-19T02:47',
      '2026-12-16T10:43',
    ];
    for (const when of CROSSINGS) {
      const p = payloadOf(
        await computed(f, { technique: 'lunar-return', target: when.slice(0, 10) }),
      );
      expect(Math.abs(instantOf(p) - at(`${when}:00Z`)), when).toBeLessThanOrEqual(minutes(2));
      expect(lon(p, 'moon'), when).toBeCloseTo(345.36, 2);
    }
  });

  it('planetary return, Saturn 2020: 2020-01-23 07:49 (7:49:24 on Swiss files, 7:55:49 on the fallback), direct, the only crossing of the year', async () => {
    const p = payloadOf(
      await computed(f, { technique: 'planetary-return', body: 'saturn', target: '2020' }),
    );
    expect(Math.abs(instantOf(p) - at('2020-01-23T07:49:24Z'))).toBeLessThanOrEqual(minutes(15));
    expect(p.technique.passes).toMatchObject({ body: 'saturn', chosen: 1 });
    expect(p.technique.passes?.list).toHaveLength(1);
    expect(p.technique.passes?.list[0]).toMatchObject({ n: 1, direction: 'direct' });
    expect(p.technique.passes?.list[0]?.instant).toBe(p.technique.instant);
    expect(lon(p, 'saturn')).toBeCloseTo(294.03, 2);
    expect(p.technique.options).toMatchObject({ body: 'saturn' });
  });

  describe('planetary return, Mercury 2015: three crossings of the natal longitude in one calendar year (one engine; the finder itself is tested with a typed longitude in the core)', () => {
    const TARGET = '2015';
    const ask = async (extra: Record<string, number> = {}) =>
      payloadOf(
        await computed(f, {
          technique: 'planetary-return',
          body: 'mercury',
          target: TARGET,
          ...extra,
        }),
      );

    it('lists every crossing of the typed calendar year in time order with its direction, and casts the chart for the one nearest the target', async () => {
      const p = await ask();
      const list = p.technique.passes?.list ?? [];
      expect(list.map((x) => x.n)).toEqual([1, 2, 3]);
      expect(list.map((x) => x.direction)).toEqual(['direct', 'retrograde', 'direct']);
      expect(list.map((x) => x.instant)).toEqual([...list.map((x) => x.instant)].sort());
      for (const x of list) expect(x.instant.startsWith('2015-')).toBe(true);
      // the target instant is 2015-06-15 12:00 UT: the chart is cast for the nearest crossing
      const target = at('2015-06-15T12:00:00Z');
      const nearest = list.reduce((best, x) =>
        Math.abs(at(x.instant) - target) < Math.abs(at(best.instant) - target) ? x : best,
      );
      expect(p.technique.passes?.chosen).toBe(nearest.n);
      expect(p.technique.instant).toBe(nearest.instant);
    });

    it.each([1, 2, 3])(
      'pass %i casts the chart for that crossing: Mercury stands on its natal longitude there and moves the way the list says',
      async (n) => {
        const p = await ask({ pass: n });
        const entry = p.technique.passes?.list[n - 1];
        expect(p.technique.passes?.chosen).toBe(n);
        expect(p.technique.instant).toBe(entry?.instant);
        expect(p.as_of).toBe(entry?.instant);
        // an independent reading of the same instant by the chart (the payload rounds to 0.01): natal Mercury of B is at 65.69
        expect(lon(p, 'mercury')).toBeCloseTo(65.69, 2);
        const mercury = p.natal.bodies.find((b) => b.body === 'mercury');
        expect(mercury?.retrograde).toBe(entry?.direction === 'retrograde');
      },
    );

    it('a pass that is not in the list is OPTION_INVALID, never the nearest', async () => {
      const r = await f.c.ok<{ status: string; code?: string }>(
        f.c.get(
          `/api/entities/${f.entityId}/charts/timing?technique=planetary-return&body=mercury&target=${TARGET}&pass=4`,
        ),
      );
      expect(r).toMatchObject({ status: 'not_computable', code: 'OPTION_INVALID' });
    });
  });

  it('secondary progression, 2026-06-15: the progressed moment is the birth plus the elapsed time over 365.2422, to the millisecond; the Sun is at 118.47', async () => {
    const birth = at('1990-06-15T12:00:00Z');
    const target = at('2026-06-15T12:00:00Z');
    const moment = new Date(Math.round(birth + (target - birth) / 365.2422)).toISOString();
    const p = payloadOf(
      await computed(f, { technique: 'secondary-progression', target: '2026-06-15' }),
    );
    expect(p.technique.instant).toBe(moment);
    expect(moment).toBe('1990-07-21T12:01:06.425Z');
    expect(p.as_of).toBe(moment);
    expect(lon(p, 'sun')).toBeCloseTo(118.4741, 2);
    expect(p.technique.options).toMatchObject({
      progression_year_length: { id: 'tropical', days: 365.2422 },
    });
    // the year of the target is the birthday: the same request
    const year = payloadOf(
      await computed(f, { technique: 'secondary-progression', target: '2026' }),
    );
    expect(year.technique.instant).toBe(moment);
  });

  it('solar arc 2026-06-15: the true arc is the progressed Sun minus the natal Sun (34.3445), and every body and angle moves by it, the cusps do not', async () => {
    const p = payloadOf(await computed(f, { technique: 'solar-arc', target: '2026-06-15' }));
    expect(p.technique.instant).toBeNull();
    expect(p.technique.arc).toEqual({ kind: 'true', degrees: 34.3445 });
    expect(p.as_of).toBe('2026-06-15T12:00:00.000Z');
    expect(p.natal.at).toBe('1990-06-15T12:00:00+00:00');
    expect(lon(p, 'sun')).toBeCloseTo(84.12957 + 34.34454, 2);
    expect(lon(p, 'moon')).toBeCloseTo(345.35794 + 34.3445 - 360, 2);
    // the Ascendant is moved (175.42 + 34.34), the first cusp stays the natal Ascendant
    expect(lon(p, 'asc')).toBeCloseTo(175.42 + 34.3445, 1);
    expect(p.natal.houses.cusps?.[0]?.longitude).toBeCloseTo(175.42, 1);
    expect(p.natal.houses.cusps?.[0]?.sign).toBe('virgo');
  });

  it('solar arc, Naibod, 2026-06-15: the age 36.00077 years times 0.9856473 is 35.4841 degrees, 1.14 more than the true arc', async () => {
    await setTiming(f.c, { solar_arc: 'naibod' });
    try {
      const p = payloadOf(await computed(f, { technique: 'solar-arc', target: '2026-06-15' }));
      expect(p.technique.arc?.kind).toBe('naibod');
      expect(p.technique.arc?.degrees).toBeCloseTo(35.48406, 3);
      expect(lon(p, 'sun')).toBeCloseTo(84.12957 + 35.48406, 2);
    } finally {
      await setTiming(f.c, { solar_arc: null });
    }
  });

  it('sidereal zodiac: the solar return is the crossing of the sidereal longitude (Lahiri), about eleven hours after the tropical one (one engine)', async () => {
    await f.c.ok(f.c.patch('/api/settings/charts', { western: { zodiac: 'sidereal' } }));
    try {
      const p = payloadOf(await computed(f, { technique: 'solar-return', target: '2026' }));
      expect(Math.abs(instantOf(p) - at('2026-06-15T17:29:00Z'))).toBeLessThanOrEqual(minutes(10));
      expect(p.options).toMatchObject({ zodiac: 'sidereal', ayanamsa: 'lahiri' });
      // the Sun is at its sidereal natal longitude (the tropical 84.13 less the ayanamsa of the birth)
      const natalSidereal = payloadOf(
        await computed(f, { technique: 'profection', target: '2026' }),
      );
      expect(lon(p, 'sun')).toBeCloseTo(lon(natalSidereal, 'sun'), 1);
      expect(lon(natalSidereal, 'sun')).toBeLessThan(84.13 - 20);
    } finally {
      await f.c.ok(f.c.patch('/api/settings/charts', { western: { zodiac: null } }));
    }
  });
});

describe('HAND-WORKED (arithmetic of status 5.2; its only computed input is the Ascendant): profection of B', () => {
  // Ascendant of B at 51.5 N, 0 E: 175.423 degrees (two paths: 175.423 and 175.421) = Virgo 25.4, sign index 5 with Aries = 0.
  // House = (age mod 12) + 1; the sign is that many signs on from Virgo; the lord is the set's ruler of that sign.
  const TABLE: [string, string, number, number, string, string, string][] = [
    // target, label, age, house, sign, traditional lord, modern lord
    ['2026-06-15', 'the birthday itself (age 36)', 36, 1, 'virgo', 'mercury', 'mercury'],
    ['2026-06-14', 'the day before the birthday (age 35)', 35, 12, 'leo', 'sun', 'sun'],
    ['2020', 'the year 2020 (birthday 2020-06-15, age 30)', 30, 7, 'pisces', 'jupiter', 'neptune'],
    ['2019-06-15', 'the birthday of 2019 (age 29)', 29, 6, 'aquarius', 'saturn', 'uranus'],
    ['2021-06-15', 'the birthday of 2021 (age 31)', 31, 8, 'aries', 'mars', 'mars'],
  ];

  it('the premise: the Ascendant is Virgo 25.4 (175.42), and the chart of the view is the natal chart as of the target', async () => {
    const p = payloadOf(await computed(f, { technique: 'profection', target: '2026' }));
    expect(p.natal.houses.cusps?.[0]).toMatchObject({ sign: 'virgo' });
    expect(p.natal.houses.cusps?.[0]?.longitude).toBeCloseTo(175.42, 2);
    expect(p.technique.instant).toBeNull();
    expect(p.natal.at).toBe('1990-06-15T12:00:00+00:00');
    expect(lon(p, 'sun')).toBeCloseTo(84.13, 2);
    expect(lon(p, 'asc')).toBeCloseTo(175.42, 2);
  });

  describe.each([
    ['traditional', 0],
    ['modern', 1],
  ] as const)('the %s rulership set', (set, which) => {
    beforeAll(async () => {
      await setTiming(f.c, { profection_rulers: set === 'modern' ? 'modern' : null });
    });
    afterAll(async () => {
      await setTiming(f.c, { profection_rulers: null });
    });
    it.each(TABLE)('target %s, %s', async (target, _label, age, house, sign, ...lords) => {
      const p = payloadOf(await computed(f, { technique: 'profection', target }));
      expect(p.technique.profection).toEqual({ age, house, sign, ruler: lords[which] });
      expect(p.technique.options).toMatchObject({ profection_rulers: set });
    });
  });
});

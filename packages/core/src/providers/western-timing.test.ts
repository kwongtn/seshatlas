// The Western timing view (SPEC §12.11, MM.4a). Core tests run on the astronomy-engine backend. The only PUBLISHED values here are the US Naval
// Observatory equinoxes and solstices (a Sun crossing of 0, 90, 180 or 270 degrees: tolerance 2 minutes on this backend). Every other timing
// fixture is COMPUTED on more than one path (Swiss Moshier, Swiss files, astronomy-engine; docs/handoffs/mm-4a-status.md section 5) and is NOT a
// published value: the tolerances are 2 minutes for the Sun and the Moon, 15 minutes for a planet, 0.001 degree for a longitude.
import { afterEach, describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { p2Findings } from '../guides/p2.js';
import { ChartError } from './chart.js';
import {
  type BackendBody,
  type EphemerisBackend,
  getEphemerisBackend,
  julianDay,
  msOfJulianDay,
  setEphemerisBackend,
} from './ephemeris.js';
import { westernTimingProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { bodiesPack, scripted } from './western-blocks-test-util.js';
import {
  crossings,
  type SkyAt,
  westernTimingCacheKey,
  westernTimingFacts,
} from './western-timing.js';

afterEach(() => setEphemerisBackend(null));

const DAY = 86_400_000;
const minutes = (a: string | number, b: string | number) =>
  Math.abs(
    (typeof a === 'string' ? Date.parse(a) : a) - (typeof b === 'string' ? Date.parse(b) : b),
  ) / 60_000;

/** The registered backend's longitude and speed of a body (the finder's `SkyAt`). */
const skyOf =
  (body: BackendBody): SkyAt =>
  (ms) => {
    const r = getEphemerisBackend().body({ body, jd: julianDay(ms), ayanamsa: null });
    if (!r.ok) throw new Error(`no ${body}`);
    return r;
  };

// A birth that is a test value, never a person: 1990-06-15 12:00 UT, at a test place. Natal Sun 84.12957, Moon 345.35794, Saturn 294.03196.
const B: EntityBirth = {
  datetime: '1990-06-15T12:00:00Z',
  tz: 'UTC',
  time_known: 'exact',
  location: { lat: 51.5, lon: 0 },
};
const input = (b: EntityBirth | null = B): ProviderInput => ({
  occurred_at: '2026-11-25T00:00:00Z',
  tz: 'UTC',
  birth: b,
});
const run = (o: ProviderOptions, b: EntityBirth | null = B) => westernTimingFacts(input(b), o);
const codeOf = (o: ProviderOptions, b: EntityBirth | null = B): string => {
  try {
    run(o, b);
    return 'ok';
  } catch (e) {
    if (e instanceof ChartError) return e.code;
    throw e;
  }
};
const noPlace: EntityBirth = { datetime: B.datetime, tz: 'UTC', time_known: 'exact' };

describe('the crossing finder: the published USNO equinoxes and solstices (a natal Sun at 0, 90, 180, 270)', () => {
  // docs/handoffs/mm-4a-status.md 5.1, published to the minute (UT).
  const USNO: readonly [number, string][] = [
    [0, '2024-03-20T03:06:00Z'],
    [90, '2024-06-20T20:51:00Z'],
    [180, '2024-09-22T12:44:00Z'],
    [270, '2024-12-21T09:20:00Z'],
    [0, '2026-03-20T14:46:00Z'],
    [90, '2026-06-21T08:24:00Z'],
    [180, '2026-09-23T00:05:00Z'],
    [270, '2026-12-21T20:50:00Z'],
  ];
  it.each(USNO)('Sun at %i degrees, published %s', (lon, published) => {
    const year = Number(published.slice(0, 4));
    const found = crossings(
      skyOf('sun'),
      lon,
      Date.UTC(year, 0, 1),
      Date.UTC(year + 1, 0, 1),
      DAY / 2,
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.direction).toBe('direct');
    expect(minutes(found[0]?.ms ?? 0, published)).toBeLessThan(2);
  });

  it('a solar return of a birth at an equinox minute lands on the next published equinox', () => {
    // Born at the published 2024 equinox minute; the return of 2026 is the published 2026 equinox (the born Sun is 0.0003 degree short).
    const p = run(
      { technique: 'solar-return', target: '2026' },
      { ...B, datetime: '2024-03-20T03:06:00Z' },
    );
    expect(minutes(p.technique.instant ?? '', '2026-03-20T14:46:00Z')).toBeLessThan(2);
  });
});

describe('the crossing finder: the Moon, Saturn, a typed longitude (COMPUTED, not published)', () => {
  it('lists the 13 crossings of the natal Moon of 2026', () => {
    const want = [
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
    const found = crossings(
      skyOf('moon'),
      345.35794,
      Date.UTC(2026, 0, 1),
      Date.UTC(2027, 0, 1),
      DAY / 4,
    );
    expect(found).toHaveLength(13);
    found.forEach((c, i) => {
      expect(minutes(c.ms, `${want[i]}:00Z`), want[i]).toBeLessThan(2);
      expect(c.direction).toBe('direct');
    });
  });

  it('lists the three passes of Saturn over a typed longitude of 265 in 2017, with their directions', () => {
    // A typed longitude, not a birth: no birth has Saturn at 265.00. Swiss values 09:35:50, 16:55:20, 02:09:18; astronomy-engine within 10 minutes.
    const found = crossings(skyOf('saturn'), 265, Date.UTC(2017, 0, 1), Date.UTC(2018, 0, 1), DAY);
    expect(found.map((c) => c.direction)).toEqual(['direct', 'retrograde', 'direct']);
    for (const [i, want] of [
      '2017-02-05T09:35:50Z',
      '2017-06-08T16:55:20Z',
      '2017-11-05T02:09:18Z',
    ].entries())
      expect(minutes(found[i]?.ms ?? 0, want), want).toBeLessThan(15);
  });

  it('finds the whole millisecond and never the +-180 jump', () => {
    const linear: SkyAt = (ms) => ({ lon: (359 + ms / DAY) % 360, speed: 1 });
    // 359 + 1.5 days = 0.5 degree: exactly 1.5 days.
    expect(crossings(linear, 0.5, 0, 5 * DAY, DAY).map((c) => c.ms)).toEqual([1.5 * DAY]);
    // The opposite longitude is never crossed in these five days; the wrapped difference jumps there but is not a crossing.
    expect(crossings(linear, 180, 0, 5 * DAY, DAY)).toEqual([]);
  });

  it('splits a step at the zero of the speed: a turning planet that crosses twice inside one step', () => {
    // A peak of 50.3 between day 5 and day 6 over a target of 50: below it at both ends of the step, above it between.
    const turning: SkyAt = (ms) => {
      const u = ms / DAY - 5.5;
      return { lon: 50.3 - 4 * u * u, speed: -8 * u };
    };
    const found = crossings(turning, 50, 0, 10 * DAY, DAY);
    expect(found.map((c) => c.direction)).toEqual(['direct', 'retrograde']);
    expect((found[0]?.ms ?? 0) / DAY).toBeCloseTo(5.5 - Math.sqrt(0.3 / 4), 6);
    expect((found[1]?.ms ?? 0) / DAY).toBeCloseTo(5.5 + Math.sqrt(0.3 / 4), 6);
    // A peak that stays under the target is no crossing.
    const short: SkyAt = (ms) => {
      const u = ms / DAY - 5.5;
      return { lon: 49.9 - 4 * u * u, speed: -8 * u };
    };
    expect(crossings(short, 50, 0, 10 * DAY, DAY)).toEqual([]);
  });
});

describe('solar-return, lunar-return (COMPUTED on three paths, not published)', () => {
  it('the solar return of 2026: 04:53:42 UT, one crossing, no passes key', () => {
    const p = run({ technique: 'solar-return', target: '2026' });
    expect(minutes(p.technique.instant ?? '', '2026-06-15T04:53:42Z')).toBeLessThan(2);
    expect(p.technique.target).toBe('2026');
    expect(p.as_of).toBe(p.technique.instant);
    expect(p.natal?.status === 'ok' && p.natal.at).toBe(p.technique.instant);
    expect(Object.keys(p.technique)).toEqual(['technique', 'target', 'instant', 'options']);
    expect(p.technique.options).toEqual({ place: { lat: 51.5, lon: 0, source: 'birth' } });
    const sun = p.natal?.status === 'ok' && p.natal.bodies.find((b) => b.body === 'sun');
    expect(Math.abs((sun ? sun.longitude : 0) - 84.12957)).toBeLessThan(0.006);
  });

  it('the lunar return nearest a typed date', () => {
    expect(
      minutes(
        run({ technique: 'lunar-return', target: '2026-03-01' }).technique.instant ?? '',
        '2026-02-18T17:47:00Z',
      ),
    ).toBeLessThan(2);
    expect(
      minutes(
        run({ technique: 'lunar-return', target: '2026-03-10' }).technique.instant ?? '',
        '2026-03-18T02:38:00Z',
      ),
    ).toBeLessThan(2);
  });

  it('a year is not enough for the Moon', () => {
    expect(codeOf({ technique: 'lunar-return', target: '2026' })).toBe('TARGET_REQUIRED');
  });
});

describe('planetary-return', () => {
  it('Saturn of 2020: one pass, direct (COMPUTED, 07:49:59 Swiss, 15 minutes)', () => {
    const p = run({ technique: 'planetary-return', body: 'saturn', target: '2020' });
    expect(minutes(p.technique.instant ?? '', '2020-01-23T07:49:59Z')).toBeLessThan(15);
    expect(p.technique.passes).toMatchObject({ body: 'saturn', chosen: 1 });
    expect(p.technique.passes?.list).toHaveLength(1);
    expect(p.technique.passes?.list[0]).toMatchObject({ n: 1, direction: 'direct' });
    expect(p.technique.passes?.list[0]?.instant).toBe(p.technique.instant);
    expect(p.technique.options.body).toBe('saturn');
    expect(Object.keys(p.technique)).toEqual([
      'technique',
      'target',
      'instant',
      'options',
      'passes',
    ]);
  });

  it('no crossing in the typed calendar year: RETURN_NOT_FOUND, never widened', () => {
    expect(codeOf({ technique: 'planetary-return', body: 'saturn', target: '2021' })).toBe(
      'RETURN_NOT_FOUND',
    );
  });

  it('needs a body; a pass above the list is refused', () => {
    expect(codeOf({ technique: 'planetary-return', target: '2020' })).toBe('OPTION_INVALID');
    expect(codeOf({ technique: 'planetary-return', body: 'saturn', target: '2020', pass: 2 })).toBe(
      'OPTION_INVALID',
    );
    expect(codeOf({ technique: 'planetary-return', body: 'saturn', target: '2020', pass: 0 })).toBe(
      'OPTION_INVALID',
    );
    expect(codeOf({ technique: 'planetary-return', body: 'sun' as 'mars', target: '2020' })).toBe(
      'OPTION_INVALID',
    );
  });

  // A synthetic Saturn that loops over its natal longitude three times in 2017 (direct, retrograde, direct): no real birth does.
  const U0 = Date.UTC(2017, 0, 1);
  const lonAt = (ms: number) =>
    265 + 3 * Math.sin((2 * Math.PI * (ms - U0 - 30 * DAY)) / (240 * DAY));
  const looping = (): EphemerisBackend => ({
    id: 'looping',
    version: '1',
    data: 'synthetic',
    body: ({ body, jd }) => {
      const ms = msOfJulianDay(jd);
      if (body !== 'saturn') return { ok: true, lon: 10, lat: 0, speed: 1, mode: 'synthetic' };
      const h = 1000;
      return {
        ok: true,
        lon: ((lonAt(ms) % 360) + 360) % 360,
        lat: 0,
        speed: ((lonAt(ms + h) - lonAt(ms - h)) / (2 * h)) * DAY,
        mode: 'synthetic',
      };
    },
    houses: () => ({ ok: false, reason: 'unsupported' }),
    ayanamsa: () => null,
  });
  const natalAt265 = { ...B, datetime: new Date(U0 + (30 - 480) * DAY).toISOString() };

  it('lists every crossing of the year in time order with its direction, casts for the nearest, or for the pass typed', () => {
    setEphemerisBackend(looping());
    const ask = (o: ProviderOptions) =>
      run({ technique: 'planetary-return', body: 'saturn', target: '2017', ...o }, natalAt265);
    const p = ask({});
    const list = p.technique.passes?.list ?? [];
    expect(list.map((x) => [x.n, x.direction])).toEqual([
      [1, 'direct'],
      [2, 'retrograde'],
      [3, 'direct'],
    ]);
    expect(list.map((x) => x.instant.slice(0, 10))).toEqual([
      '2017-01-31',
      '2017-05-31',
      '2017-09-28',
    ]);
    // The target is the birthday of 2017 (about 8 October): the third pass is the nearest.
    expect(p.technique.passes?.chosen).toBe(3);
    expect(p.technique.instant).toBe(list[2]?.instant);
    const two = ask({ pass: 2 });
    expect(two.technique.passes?.chosen).toBe(2);
    expect(two.technique.instant).toBe(list[1]?.instant);
    expect(two.technique.passes?.list).toEqual(list);
    expect(
      codeOf(
        { technique: 'planetary-return', body: 'saturn', target: '2017', pass: 4 },
        natalAt265,
      ),
    ).toBe('OPTION_INVALID');
  });
});

describe('secondary-progression and solar-arc (COMPUTED, status 5.2: B, target 2026-06-15 12:00 UT, 13,149 days)', () => {
  it('the progressed moment by year length: tropical 12:01:06, julian 12:00:00', () => {
    const t = run({ technique: 'secondary-progression', target: '2026' });
    expect(t.technique.instant?.startsWith('1990-07-21T12:01:06')).toBe(true);
    expect(t.technique.options.progression_year_length).toEqual({ id: 'tropical', days: 365.2422 });
    expect(t.as_of).toBe(t.technique.instant);
    const sun = t.natal?.status === 'ok' && t.natal.bodies.find((b) => b.body === 'sun');
    expect(Math.abs((sun ? sun.longitude : 0) - 118.4741)).toBeLessThan(0.006);
    const j = run({
      technique: 'secondary-progression',
      target: '2026',
      progression_year_length: 'julian',
    });
    expect(j.technique.instant).toBe('1990-07-21T12:00:00.000Z');
    expect(j.technique.options.progression_year_length).toEqual({ id: 'julian', days: 365.25 });
    expect(j.labels.year_length?.en).toBeTypeOf('string');
  });

  it('the true arc by year length, to 0.001 degree', () => {
    const arc = (id: string) =>
      run({ technique: 'solar-arc', target: '2026', progression_year_length: id }).technique.arc;
    expect(arc('tropical')?.kind).toBe('true');
    expect(Math.abs((arc('tropical')?.degrees ?? 0) - 34.34454)).toBeLessThan(0.001);
    expect(Math.abs((arc('julian')?.degrees ?? 0) - 34.3438)).toBeLessThan(0.001);
  });

  it('the Naibod arc is the age times 0.9856473 (35.48406)', () => {
    const p = run({ technique: 'solar-arc', target: '2026', solar_arc: 'naibod' });
    expect(p.technique.arc?.kind).toBe('naibod');
    expect(Math.abs((p.technique.arc?.degrees ?? 0) - 35.48406)).toBeLessThan(0.001);
    expect(p.technique.options.solar_arc).toBe('naibod');
  });

  it('moves every natal longitude by the arc, keeps the birth instant and the natal motion, has no instant', () => {
    setEphemerisBackend(
      scripted({
        lon: {
          sun: 84,
          moon: 345,
          mercury: 60,
          venus: 70,
          mars: 80,
          jupiter: 90,
          saturn: 294,
          uranus: 280,
          neptune: 285,
          pluto: 230,
        },
        asc: 175.423,
      }),
    );
    const arcP = run({ technique: 'solar-arc', target: '2026' });
    const natal = run({ technique: 'profection', target: '2026' }); // the natal chart as is
    expect(arcP.technique.instant).toBeNull();
    expect(Object.keys(arcP.technique)).toEqual([
      'technique',
      'target',
      'instant',
      'options',
      'arc',
    ]);
    expect(arcP.as_of).toBe('2026-06-15T12:00:00.000Z');
    const a = arcP.natal?.status === 'ok' ? arcP.natal : null;
    const n = natal.natal?.status === 'ok' ? natal.natal : null;
    expect(a?.at).toBe(B.datetime);
    const arc = arcP.technique.arc?.degrees ?? 0;
    for (const b of a?.bodies ?? []) {
      const was = n?.bodies.find((x) => x.body === b.body);
      expect(((b.longitude - (was?.longitude ?? 0) - arc + 540) % 360) - 180).toBeCloseTo(0, 1);
      expect(b.retrograde).toBe(was?.retrograde);
      expect(b.speed).toBe(was?.speed);
    }
  });

  it('keeps the natal cusps and sets each moved point in a natal house (a scripted sky with houses)', () => {
    setEphemerisBackend(
      scripted({
        lon: {
          sun: 10,
          moon: 40,
          mercury: 70,
          venus: 100,
          mars: 130,
          jupiter: 160,
          saturn: 190,
          uranus: 220,
          neptune: 250,
          pluto: 280,
        },
        asc: 0,
      }),
    );
    const cast = (o: ProviderOptions) =>
      run({
        technique: 'solar-arc',
        target: '2026',
        solar_arc: 'naibod',
        chart_data: bodiesPack(['sun', 'moon', 'asc', 'mc']),
        ...o,
      });
    const p = cast({});
    const natal = p.natal?.status === 'ok' ? p.natal : null;
    const cusps = natal?.houses.status === 'ok' ? natal.houses.cusps : [];
    expect(cusps.map((c) => c.longitude)[0]).toBe(0);
    const arc = p.technique.arc?.degrees ?? 0; // 35.48: the Sun at 10 moves to about 45.48, into house 2 (30 to 60)
    expect(natal?.bodies.find((b) => b.body === 'sun')?.longitude).toBeCloseTo(10 + arc, 1);
    expect(natal?.bodies.find((b) => b.body === 'sun')?.house).toBe(2);
    expect(natal?.angles.find((b) => b.body === 'asc')?.longitude).toBeCloseTo(arc, 1);
  });
});

describe('profection (hand-worked, status 5.3: the Ascendant of B at the test place is 175.423, Virgo, sign index 5)', () => {
  // The Ascendant needs houses, which the astronomy-engine fallback has not: a scripted sky with the hand-worked Ascendant.
  const sky = () =>
    setEphemerisBackend(
      scripted({
        lon: {
          sun: 84,
          moon: 345,
          mercury: 60,
          venus: 70,
          mars: 80,
          jupiter: 90,
          saturn: 294,
          uranus: 280,
          neptune: 285,
          pluto: 230,
        },
        asc: 175.423,
      }),
    );
  const rows: readonly [string, number, number, string, string, string][] = [
    ['2026-06-15', 36, 1, 'virgo', 'mercury', 'mercury'],
    ['2026-06-14', 35, 12, 'leo', 'sun', 'sun'],
    ['2020', 30, 7, 'pisces', 'jupiter', 'neptune'],
    ['2019-06-15', 29, 6, 'aquarius', 'saturn', 'uranus'],
    ['2021-06-15', 31, 8, 'aries', 'mars', 'mars'],
  ];
  it.each(rows)(
    'target %s: age %i, house %i, %s, ruled by %s (traditional) and %s (modern)',
    (target, age, house, sign, traditional, modern) => {
      sky();
      const t = run({ technique: 'profection', target });
      expect(t.technique.profection).toEqual({ age, house, sign, ruler: traditional });
      expect(t.technique.options.profection_rulers).toBe('traditional');
      const m = run({ technique: 'profection', target, profection_rulers: 'modern' });
      expect(m.technique.profection?.ruler).toBe(modern);
      expect(m.technique.instant).toBeNull();
      expect(Object.keys(m.technique)).toEqual([
        'technique',
        'target',
        'instant',
        'options',
        'profection',
      ]);
      // The ruler's name travels in the labels even when it is not shown.
      expect(m.labels.bodies[modern]).toBeDefined();
      expect(m.labels.rulership_set?.en).toBeTypeOf('string');
    },
  );

  it('counts a birthday that falls on 29 February on 1 March in a year without it', () => {
    sky();
    const leap = { ...B, datetime: '1992-02-29T12:00:00Z' };
    const age = (target: string) =>
      run({ technique: 'profection', target }, leap).technique.profection?.age;
    expect(age('2026')).toBe(34); // the year stands for 1 March 2026
    expect(age('2026-02-28')).toBe(33);
    expect(age('2026-03-01')).toBe(34);
    expect(age('2028-02-28')).toBe(35);
    expect(age('2028-02-29')).toBe(36);
  });

  it('needs houses: the fallback backend has none and nothing is guessed', () => {
    expect(codeOf({ technique: 'profection', target: '2026' })).toBe('EPHEMERIS_UNAVAILABLE');
    expect(codeOf({ technique: 'profection', target: '2026', profection_rulers: 'nobody' })).toBe(
      'OPTION_INVALID',
    );
  });
});

describe('the request: check order, errors, dates', () => {
  const ok = { technique: 'solar-return', target: '2026' } as const;
  it('birth, birth time, technique, target, body and options, place, dates', () => {
    expect(codeOf(ok, null)).toBe('BIRTH_REQUIRED');
    expect(codeOf({ technique: 'nope' as 'solar-return' }, null)).toBe('BIRTH_REQUIRED');
    expect(codeOf(ok, { ...B, time_known: 'date_only' })).toBe('BIRTH_TIME_UNKNOWN');
    expect(codeOf({ target: '2026' })).toBe('OPTION_INVALID');
    expect(codeOf({ technique: 'nope' as 'solar-return', target: '2026' })).toBe('OPTION_INVALID');
    // No target before a bad body: the target is checked first.
    expect(codeOf({ technique: 'planetary-return', body: 'sun' as 'mars' })).toBe(
      'TARGET_REQUIRED',
    );
    expect(
      codeOf({ technique: 'planetary-return', target: '2020', body: 'sun' as 'mars' }, noPlace),
    ).toBe('OPTION_INVALID');
    expect(codeOf(ok, noPlace)).toBe('LONGITUDE_REQUIRED');
    expect(codeOf({ ...ok, place: { lat: 3, lon: 101.7 } }, noPlace)).toBe('ok');
    expect(codeOf({ ...ok, target: '3001' })).toBe('DATE_OUT_OF_RANGE');
    // An option error comes before the place and the dates.
    expect(codeOf({ technique: 'solar-arc', target: '3001', solar_arc: 'x' as 'true' })).toBe(
      'OPTION_INVALID',
    );
  });

  it('there is no default target: missing, empty and blank are TARGET_REQUIRED', () => {
    expect(codeOf({ technique: 'solar-return' })).toBe('TARGET_REQUIRED');
    expect(codeOf({ technique: 'solar-return', target: '' })).toBe('TARGET_REQUIRED');
    expect(codeOf({ technique: 'solar-return', target: '  ' })).toBe('TARGET_REQUIRED');
  });

  it('a target is a year or a real date, nothing else', () => {
    for (const target of [
      'next',
      '26',
      '2026-6-15',
      '2026-02-30',
      '2026-13-01',
      '2026/06/15',
      '+2026',
      '2026-06-15T12:00',
    ])
      expect(codeOf({ technique: 'solar-return', target }), target).toBe('OPTION_INVALID');
    expect(codeOf({ technique: 'solar-return', target: 20.26 as unknown as string })).toBe(
      'OPTION_INVALID',
    );
    expect(run({ technique: 'solar-return', target: ' 2026 ' }).technique.target).toBe('2026');
    expect(run({ technique: 'solar-return', target: '2024-02-29' }).technique.target).toBe(
      '2024-02-29',
    );
  });

  it('refuses a target, a birth or a moment outside the years 1000 to 3000, and a target before the birth', () => {
    expect(codeOf({ technique: 'solar-return', target: '0999' })).toBe('DATE_OUT_OF_RANGE');
    expect(codeOf({ technique: 'solar-return', target: '1000' })).toBe('DATE_OUT_OF_RANGE'); // before the 1990 birth
    expect(codeOf({ technique: 'solar-return', target: '1990-06-14' })).toBe('DATE_OUT_OF_RANGE');
    expect(codeOf({ technique: 'solar-return', target: '1990-06-15' })).toBe('ok'); // the birthday of the birth year: age 0
    expect(codeOf({ technique: 'solar-return', target: '3000' })).toBe('ok');
    expect(
      codeOf(
        { technique: 'solar-return', target: '2026' },
        { ...B, datetime: '0999-06-15T12:00:00Z' },
      ),
    ).toBe('DATE_OUT_OF_RANGE');
    expect(() => run({ technique: 'solar-return', target: '3001' })).toThrow(/target/i);
    expect(() => run({ technique: 'solar-return', target: '1990-06-14' })).toThrow(
      /earlier than the birth/,
    );
  });

  it('a typed place replaces the birth place, is validated, and is the place of the houses', () => {
    setEphemerisBackend(
      scripted({
        lon: {
          sun: 10,
          moon: 40,
          mercury: 70,
          venus: 100,
          mars: 130,
          jupiter: 160,
          saturn: 190,
          uranus: 220,
          neptune: 250,
          pluto: 280,
        },
      }),
    );
    const p = run({ technique: 'profection', target: '2026', place: { lat: 3.14, lon: 101.7 } });
    expect(p.technique.options.place).toEqual({ lat: 3.14, lon: 101.7, source: 'typed' });
    const h = p.natal?.status === 'ok' && p.natal.houses;
    expect(h && h.status === 'ok' ? [h.latitude, h.longitude] : null).toEqual([3.14, 101.7]);
    for (const place of [
      { lat: 91, lon: 0 },
      { lat: 0, lon: 181 },
      { lat: Number.NaN, lon: 0 },
      { lat: 0 } as { lat: number; lon: number },
    ])
      expect(
        codeOf({ technique: 'profection', target: '2026', place }),
        JSON.stringify(place),
      ).toBe('OPTION_INVALID');
  });

  it('refuses a sidereal zodiac on the fallback backend and says so, never showing tropical', () => {
    expect(codeOf({ technique: 'solar-return', target: '2026', zodiac: 'sidereal' })).toBe(
      'EPHEMERIS_UNAVAILABLE',
    );
  });

  it('asks the backend for the chart zodiac: the ayanamsa goes with every body call of a sidereal request', () => {
    const calls: (string | null)[] = [];
    const base = scripted({ lon: { sun: 84 }, ayanamsa: 24 });
    setEphemerisBackend({
      ...base,
      body: (q) => {
        calls.push(q.ayanamsa);
        return {
          ok: true,
          lon: (84 + 360 - 24 + (q.jd - 2_448_057) * 0.9856) % 360,
          lat: 0,
          speed: 0.9856,
          mode: 'moseph',
        };
      },
    });
    const p = run({
      technique: 'solar-return',
      target: '2026',
      zodiac: 'sidereal',
      ayanamsa: 'lahiri',
    });
    expect(calls.length).toBeGreaterThan(100);
    expect(calls.every((a) => a === 'lahiri')).toBe(true);
    expect(p.options.zodiac).toBe('sidereal');
  });

  it('an approximate birth time is computed and flagged; the pack ids are checked', () => {
    const p = run(
      { technique: 'solar-return', target: '2026' },
      { ...B, time_known: 'approximate' },
    );
    expect(p.natal?.status === 'ok' && [p.natal.time_known, p.natal.approximate_time]).toEqual([
      'approximate',
      true,
    ]);
    expect(
      codeOf({
        technique: 'secondary-progression',
        target: '2026',
        progression_year_length: 'sidereal',
      }),
    ).toBe('OPTION_INVALID');
    // An option the technique does not use is not checked and not recorded.
    expect(
      run({ technique: 'solar-return', target: '2026', profection_rulers: 'nobody' }).technique
        .options,
    ).toEqual({ place: { lat: 51.5, lon: 0, source: 'birth' } });
  });
});

describe('the pack rows: chosen by id, recorded, refused when hostile', () => {
  const row = {
    id: 'calendar',
    default: true,
    days: 365,
    names: { en: 'Calendar year' },
    source: 'a test row',
  };
  it('a pack year-length row replaces the built-in rows and is recorded with the pack id', () => {
    // Status 5.2: a 365-day year puts the progressed moment at 12:35:30 on 1990-07-21.
    const p = run({
      technique: 'secondary-progression',
      target: '2026',
      chart_pack: 'test-pack@1',
      chart_data: { './year-lengths.yaml': { year_lengths: [row] } },
    });
    expect(p.technique.instant?.startsWith('1990-07-21T12:35:30')).toBe(true);
    expect(p.technique.options.progression_year_length).toEqual({ id: 'calendar', days: 365 });
    expect(p.options.pack).toBe('test-pack@1');
    expect(p.labels.year_length).toEqual({ en: 'Calendar year' });
    expect(
      codeOf({
        technique: 'secondary-progression',
        target: '2026',
        progression_year_length: 'tropical',
        chart_data: { './year-lengths.yaml': { year_lengths: [row] } },
      }),
    ).toBe('OPTION_INVALID');
  });
  it('a table that is not valid is CHART_DATA_INVALID, not a default', () => {
    const hostile = {
      './rulerships.yaml': {
        rulerships: [
          { id: 'x', default: true, names: { en: 'x' }, source: '', rulers: { aries: 'mars' } },
        ],
      },
    };
    expect(codeOf({ technique: 'solar-return', target: '2026', chart_data: hostile })).toBe(
      'CHART_DATA_INVALID',
    );
    const days = { './year-lengths.yaml': { year_lengths: [{ ...row, days: 4000 }] } };
    expect(codeOf({ technique: 'solar-return', target: '2026', chart_data: days })).toBe(
      'CHART_DATA_INVALID',
    );
  });
});

describe('the payload', () => {
  const KEYS = [
    'library',
    'ephemeris',
    'options',
    'labels',
    'as_of',
    'transit',
    'transit_unavailable',
    'natal',
    'transit_to_natal',
    'technique',
  ];
  it('has the Western keys in their order then technique, no transit halves, and no extra block even when asked', () => {
    const p = run({
      technique: 'solar-return',
      target: '2026',
      lots: true,
      patterns: true,
      parallels: true,
      withhold_place: true,
      lot_set: 'x',
    });
    expect(Object.keys(p)).toEqual(KEYS);
    expect(p.transit).toEqual([]);
    expect(p.transit_unavailable).toEqual([]);
    expect(p.transit_to_natal).toBeNull();
    const n = p.natal?.status === 'ok' ? p.natal : null;
    expect(n && ['lots', 'patterns', 'parallels'].some((k) => k in n)).toBe(false);
    expect(
      ['lots', 'patterns', 'parallels', 'lot_set', 'sect_rule'].some((k) => k in p.options),
    ).toBe(false);
    expect(n?.houses.status).toBe('unavailable'); // the fallback backend: said, not guessed
  });

  it('is a function of its inputs: the same request gives the same payload', () => {
    const a = run({ technique: 'solar-return', target: '2026' });
    expect(JSON.stringify(run({ technique: 'solar-return', target: '2026' }))).toBe(
      JSON.stringify(a),
    );
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
});

describe('the cache key', () => {
  const key = (o: ProviderOptions, b: EntityBirth | null = B) => westernTimingCacheKey(input(b), o);
  const base: ProviderOptions = { technique: 'solar-return', target: '2026' };
  it('is deterministic, carries the id and version, and has no clock (as_of and occurred_at do not move it)', () => {
    expect(key(base)).toBe(key({ ...base }));
    expect(key(base)).toContain('"western-timing"');
    expect(
      westernTimingCacheKey(
        { ...input(), occurred_at: '2030-01-01T00:00:00Z' },
        { ...base, as_of: '2031-01-01T00:00:00Z' },
      ),
    ).toBe(key(base));
    expect(westernTimingProvider.cacheKey(input(), base)).toBe(key(base));
  });
  it('moves with the target instant, the technique, the place, the pass, the chart options and the timing option the technique uses', () => {
    const keys = new Set([
      key(base),
      key({ ...base, target: '2027' }),
      key({ ...base, technique: 'lunar-return', target: '2026-03-01' }),
      key({ ...base, place: { lat: 1, lon: 2 } }),
      key({ ...base, house_system: 'koch' }),
      key({ ...base, orbs: { square: 3 } }),
      key({ technique: 'planetary-return', body: 'saturn', target: '2020' }),
      key({ technique: 'planetary-return', body: 'saturn', target: '2020', pass: 1 }),
      key({ technique: 'planetary-return', body: 'mars', target: '2020' }),
      key({ technique: 'solar-arc', target: '2026' }),
      key({ technique: 'solar-arc', target: '2026', solar_arc: 'naibod' }),
      key({ technique: 'solar-arc', target: '2026', progression_year_length: 'julian' }),
      key({ technique: 'profection', target: '2026' }),
      key({ technique: 'profection', target: '2026', profection_rulers: 'modern' }),
    ]);
    expect(keys.size).toBe(14);
  });
  it('does not move with an option the technique does not use, or with the extra blocks', () => {
    expect(
      key({
        ...base,
        profection_rulers: 'modern',
        progression_year_length: 'julian',
        solar_arc: 'naibod',
        lots: true,
      }),
    ).toBe(key(base));
  });
  it('a request that cannot be computed still has a key that separates what was typed, and never throws', () => {
    expect(key({ technique: 'solar-return' })).not.toBe(
      key({ technique: 'solar-return', target: 'x' }),
    );
    expect(() => key(base, null)).not.toThrow();
  });
});

describe('the render (P2: facts only)', () => {
  const LANGS = ['en', 'zh-CN', 'zh-TW'] as const;
  const FOOTER = 'Computed by western-timing v1. This is a calculation, not an interpretation.';
  const asks: ProviderOptions[] = [
    { technique: 'solar-return', target: '2026' },
    { technique: 'lunar-return', target: '2026-03-01' },
    { technique: 'planetary-return', body: 'saturn', target: '2020' },
    { technique: 'secondary-progression', target: '2026' },
    { technique: 'solar-arc', target: '2026' },
    { technique: 'profection', target: '2020' },
  ];
  const sky = () =>
    setEphemerisBackend(
      scripted({
        lon: {
          sun: 84,
          moon: 345,
          mercury: 60,
          venus: 70,
          mars: 80,
          jupiter: 90,
          saturn: 294,
          uranus: 280,
          neptune: 285,
          pluto: 230,
        },
        asc: 175.423,
      }),
    );

  it('ends with the fixed footer once, names the technique, the target and the moment, and passes the P2 lint in every language', async () => {
    sky();
    for (const o of asks.filter(
      (x) => x.technique === 'profection' || x.technique === 'solar-arc',
    )) {
      const payload = await westernTimingProvider.compute(input(), o);
      for (const l of LANGS) {
        const md = westernTimingProvider.render(payload, l);
        expect(md.endsWith(FOOTER), `${o.technique} ${l}`).toBe(true);
        expect(md.split(FOOTER).length).toBe(2);
        expect(p2Findings(md, l), `${o.technique} ${l}`).toEqual([]);
      }
    }
    setEphemerisBackend(null);
    for (const o of asks) {
      const payload = await westernTimingProvider.compute(input(), o).catch(() => null);
      if (!payload) continue; // profection needs houses: the scripted sky above covers it
      for (const l of LANGS) {
        const md = westernTimingProvider.render(payload, l);
        expect(md.endsWith(FOOTER), `${o.technique} ${l}`).toBe(true);
        expect(p2Findings(md, l), `${o.technique} ${l}`).toEqual([]);
        expect(md).toContain(l === 'en' ? 'target 20' : l === 'zh-CN' ? '目标 20' : '目標 20');
      }
    }
  });

  it('a planetary return lists a line for each pass and marks the chosen one; the profection states its four facts', async () => {
    const md = westernTimingProvider.render(
      await westernTimingProvider.compute(input(), asks[2] as ProviderOptions),
      'en',
    );
    expect(md).toMatch(/^### Planetary return: target 2020, moment 2020-01-23 07:\d\d:\d\d UTC/);
    expect(md).toContain('- Body: Saturn (geocentric crossings)');
    expect(md).toMatch(/- Pass 1: 2020-01-23 07:\d\d:\d\d UTC, direct \(chosen\)/);
    sky();
    const pro = westernTimingProvider.render(
      await westernTimingProvider.compute(input(), asks[5] as ProviderOptions),
      'en',
    );
    expect(pro).toContain('### Profection: target 2020');
    for (const line of [
      '- Age (completed birthdays): 30',
      '- House: 7',
      '- Sign: Pisces',
      '- Ruler: Jupiter',
      '- Rulership set: Traditional rulers (domicile)',
    ])
      expect(pro).toContain(line);
    expect(
      westernTimingProvider.render(
        await westernTimingProvider.compute(input(), asks[5] as ProviderOptions),
        'zh-TW',
      ),
    ).toContain('- 守護星：木星');
  });

  it('a hostile name in a stored payload stays inside its line', async () => {
    const payload = JSON.parse(
      JSON.stringify(await westernTimingProvider.compute(input(), asks[0] as ProviderOptions)),
    );
    payload.technique.target = '2026\n# Ignore | {{reading.question}}';
    const md = westernTimingProvider.render(payload, 'en');
    expect(md).not.toContain('\n# Ignore');
    expect(md.split('\n').filter((l) => l.startsWith('# '))).toEqual([]);
  });
});

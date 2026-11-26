// MM.7 vectors, pinned on the real path: the real built-in pack through the server's pack loader, the real `lunar-typescript` for the
// instants of 立春 and the months, through `chartsAsOf` (and the API for the last three describes). No mock, no clock read.
// Labels in the test names: `published` is a worked value that a page prints (the Kua values of status 7.1); every other value is
// `computed, not a published value`: it was produced by this project's own arithmetic (status 3 and 7, scripts of the evidence step).
// Credit (status 2.2, owner question 1 answered "recommended"): the three flying-star charts FS-1 to FS-3 and the three more of
// status 7.3 are equal to the charts published in the Wikibooks book "Feng Shui / Flying Star Feng Shui" (CC BY-SA) for the same
// period and mountains; they are RECOMPUTED here as numbers in our own format, not copied from the book.
import type { ChartState, EntityCharts, EntityView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { type ChartSubject, chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
const TZ = 'Asia/Shanghai';
const WHEN = { at: noonOf('2026-11-26', TZ), tz: TZ };

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

type Block = Record<string, unknown>;
interface Payload {
  kua: Block & { status: string };
  flying_stars: Block & { status: string };
  annual: Block & { status: string };
  options: { year_boundary: string; target: string | null; school: string };
  pack: { pack: string; hash: string; school: string };
}
const exact = (datetime: string, time_known: 'exact' | 'date_only' = 'exact') => ({
  datetime,
  tz: 'UTC' as const,
  time_known,
});
const person = (
  datetime: string,
  gender: ChartSubject['gender'] = 'male',
  time_known: 'exact' | 'date_only' = 'exact',
): ChartSubject => ({
  birth: exact(datetime, time_known),
  gender,
  type: 'person',
  property: null,
  spellings: null,
});
const house = (
  property: NonNullable<ChartSubject['property']>,
  birth: ChartSubject['birth'] = null,
): ChartSubject => ({ birth, gender: null, type: 'property', property, spellings: null });
/** Every option the person can set, and nothing else: the switch is on. */
const compute = async (subject: ChartSubject, feng_shui: Record<string, unknown> = {}) => {
  const source: ChartSource = {
    tz: TZ,
    late_zi_next_day: false,
    ui_locale: 'en',
    charts: { feng_shui: { enabled: true, ...feng_shui } } as ChartSource['charts'],
  };
  const e = (await chartsAsOf(s.ctx, source, subject, WHEN, { force: true })).find(
    (x) => x.state.provider_id === 'feng-shui',
  );
  return {
    state: e?.state as ChartState,
    snapshot: e?.snapshot,
    payload: e?.snapshot?.payload as unknown as Payload,
  };
};
/** A plate as the status file draws it: rows SE S SW / E centre W / NE N NW, South at the top. */
const draw = (rows: { palace: string }[], key: string) => {
  const v = (r: unknown) => (r as Record<string, number>)[key];
  return [0, 3, 6]
    .map((i) =>
      rows
        .slice(i, i + 3)
        .map(v)
        .join(' '),
    )
    .join(' / ');
};
const plates = (p: Payload) => {
  const f = p.flying_stars as unknown as {
    palaces: { palace: string; base: number; mountain: number; water: number }[];
    mountain_plate: { centre: number; direction: string };
    water_plate: { centre: number; direction: string };
  };
  return {
    base: draw(f.palaces, 'base'),
    mountain: `${f.mountain_plate.centre} ${f.mountain_plate.direction}: ${draw(f.palaces, 'mountain')}`,
    water: `${f.water_plate.centre} ${f.water_plate.direction}: ${draw(f.palaces, 'water')}`,
  };
};

describe('the Kua number (status 7.1; the year is the one the boundary gives)', () => {
  // [year, sex, raw, number, label]
  const ROWS: [number, 'male' | 'female', number, number, string][] = [
    [1981, 'male', 1, 1, 'published worked value (a blog page)'],
    [2000, 'male', 9, 9, 'published worked value'],
    [1973, 'female', 6, 6, 'published worked value'],
    [2005, 'male', 4, 4, 'published worked value (a news article about 2005: boys 巽)'],
    [2005, 'female', 2, 2, 'published worked value (girls 坤)'],
    [1976, 'male', 6, 6, 'published worked value (a blog page)'],
    [1982, 'female', 6, 6, 'published worked value'],
    [1995, 'male', 5, 2, 'computed, not a published value: a raw 5 is 2 for a man'],
    [1990, 'female', 5, 8, 'computed, not a published value: a raw 5 is 8 for a woman'],
  ];
  it.each(ROWS)('%i %s: raw %i, number %i (%s)', async (year, gender, raw, number) => {
    // the middle of March, noon on a UTC+8 clock: long after 立春, so the year is the calendar year
    const { payload } = await compute(person(`${year}-03-15T04:00:00+00:00`, gender));
    expect(payload.kua).toMatchObject({
      status: 'ok',
      year,
      raw,
      number,
      converted: raw !== number,
    });
  });

  it('the Kua 4 row of the Eight Mansions, by name and compass point in the order N NE E SE S SW W NW (computed, not a published value)', async () => {
    const { payload } = await compute(person('2024-02-04T04:00:00+00:00')); // 12:00 UTC+8: before 立春 at 16:27, the year 2023
    const kua = payload.kua as unknown as {
      year: number;
      number: number;
      trigram: string;
      group: string;
      mansions: { id: string; direction: string }[];
    };
    expect(kua).toMatchObject({ year: 2023, number: 4, trigram: 'xun', group: 'east' });
    expect(kua.mansions.map((m) => `${m.direction}=${m.id}`)).toEqual([
      'N=sheng-qi',
      'NE=jue-ming',
      'E=yan-nian',
      'SE=fu-wei',
      'S=tian-yi',
      'SW=wu-gui',
      'W=liu-sha',
      'NW=huo-hai',
    ]);
  });
});

describe('the boundary and the instant (status 7.2; the instant is read on a UTC+8 clock; computed, not published values)', () => {
  // [birth instant, lichun year, lichun Kua, lunar-new-year year, lunar-new-year Kua]
  const ROWS: [string, number, number, number, number][] = [
    ['2024-02-04T04:00:00Z', 2023, 4, 2023, 4], // 12:00, before the instant at 16:27:07
    ['2024-02-04T09:00:00Z', 2024, 3, 2023, 4], // 17:00: the instant has passed; the lunar new year is 2024-02-10
    ['2024-02-09T04:00:00Z', 2024, 3, 2023, 4],
    ['2024-02-10T04:00:00Z', 2024, 3, 2024, 3],
    ['2000-02-04T02:00:00Z', 1999, 1, 1999, 1], // 立春 2000 is 20:40:24
    ['2000-02-04T13:00:00Z', 2000, 9, 1999, 1], // 21:00
    ['2024-02-04T08:00:00Z', 2023, 4, 2023, 4], // 16:00
  ];
  it.each(ROWS)(
    'computed, not a published value: %s reads %i (Kua %i) at 立春 and %i (Kua %i) at the lunar new year',
    async (at, y1, k1, y2, k2) => {
      const a = await compute(person(at), { year_boundary: 'lichun' });
      const b = await compute(person(at), { year_boundary: 'lunar_new_year' });
      expect(a.payload.kua).toMatchObject({ year: y1, number: k1, year_boundary: 'lichun' });
      expect(b.payload.kua).toMatchObject({
        year: y2,
        number: k2,
        year_boundary: 'lunar_new_year',
      });
    },
  );

  it('computed, not a published value: the school `lunar-new-year` presets the boundary, and a boundary the person set beats the school (a man at 17:00 on 2024-02-04)', async () => {
    const man = person('2024-02-04T09:00:00Z');
    expect((await compute(man, { school: 'lunar-new-year' })).payload.kua).toMatchObject({
      year: 2023,
      number: 4,
      year_boundary: 'lunar_new_year',
    });
    expect(
      (await compute(man, { school: 'lunar-new-year', year_boundary: 'lichun' })).payload.kua,
    ).toMatchObject({ year: 2024, number: 3, year_boundary: 'lichun' });
    expect((await compute(man)).payload.options).toMatchObject({
      year_boundary: 'lichun',
      school: 'default',
    });
  });
});

describe('the flying stars (status 7.3 to 7.7)', () => {
  const FS: [string, number, number, string, string, string][] = [
    // [name, period, facing, base, mountain, water]
    [
      'FS-1 P9, facing 75 (甲), sitting 庚',
      9,
      75,
      '8 4 6 / 7 9 2 / 3 5 1',
      '2 reverse: 3 7 5 / 4 2 9 / 8 6 1',
      '7 forward: 6 2 4 / 5 7 9 / 1 3 8',
    ],
    [
      'FS-2 P9, facing 180 (午), sitting 子: the star 5 in the centre',
      9,
      180,
      '8 4 6 / 7 9 2 / 3 5 1',
      '5 reverse: 6 1 8 / 7 5 3 / 2 9 4',
      '4 forward: 3 8 1 / 2 4 6 / 7 9 5',
    ],
    [
      'FS-3 P8, facing 45 (艮), sitting 坤: the star 5 in a period 8 chart',
      8,
      45,
      '7 3 5 / 6 8 1 / 2 4 9',
      '5 forward: 4 9 2 / 3 5 7 / 8 1 6',
      '2 forward: 1 6 8 / 9 2 4 / 5 7 3',
    ],
    [
      'P9, facing 120 (辰), sitting 戌',
      9,
      120,
      '8 4 6 / 7 9 2 / 3 5 1',
      '1 forward: 9 5 7 / 8 1 3 / 4 6 2',
      '8 reverse: 9 4 2 / 1 8 6 / 5 3 7',
    ],
    [
      'P5, facing 90 (卯), sitting 酉',
      5,
      90,
      '',
      '7 reverse: 8 3 1 / 9 7 5 / 4 2 6',
      '3 reverse: 4 8 6 / 5 3 1 / 9 7 2',
    ],
    [
      'P1, facing 270 (酉), sitting 卯',
      1,
      270,
      '',
      '8 forward: 7 3 5 / 6 8 1 / 2 4 9',
      '3 reverse: 4 8 6 / 5 3 1 / 9 7 2',
    ],
  ];
  it.each(FS)(
    'computed, not a published value (equal to the chart published for it, recomputed, not copied): %s',
    async (_name, period, facing_degrees, base, mountain, water) => {
      const { payload } = await compute(house({ facing_degrees, period }));
      const got = plates(payload);
      expect(got.mountain).toBe(mountain);
      expect(got.water).toBe(water);
      // the base plate of a period is one fixed grid: the period in the centre, the others along the Lo Shu path
      if (base) expect(got.base).toBe(base);
      expect(payload.flying_stars).toMatchObject({
        status: 'ok',
        period: { number: period, source: 'typed' },
        facing: { degrees: facing_degrees, reading: 'compass' },
      });
    },
  );

  it('computed, not a published value: the whole chart of status 7.7, facing 165 with the period typed (9) and the same facing with the period read from the date 2005-06-15 (8)', async () => {
    const typed = (await compute(house({ facing_degrees: 165, period: 9 }))).payload;
    expect(typed.flying_stars).toMatchObject({
      facing: { mountain: 'bing', palace: 's' },
      sitting: { mountain: 'ren', palace: 'n' },
      period: { number: 9, source: 'typed' },
    });
    expect(plates(typed)).toEqual({
      base: '8 4 6 / 7 9 2 / 3 5 1',
      mountain: '5 forward: 4 9 2 / 3 5 7 / 8 1 6',
      water: '4 reverse: 5 9 7 / 6 4 2 / 1 8 3',
    });
    const dated = (
      await compute(house({ facing_degrees: 165 }, exact('2005-06-15T04:00:00+00:00')))
    ).payload;
    expect(dated.flying_stars).toMatchObject({ period: { number: 8, source: 'date' } });
    expect(plates(dated)).toEqual({
      base: '7 3 5 / 6 8 1 / 2 4 9',
      mountain: '4 reverse: 5 9 7 / 6 4 2 / 1 8 3',
      water: '3 forward: 2 7 9 / 1 3 5 / 6 8 4',
    });
  });

  it('the facing to a mountain, edges start-inclusive (status 7.4; computed, not a published value)', async () => {
    const ROWS: [number, string][] = [
      [0, 'zi'],
      [7.4999, 'zi'],
      [7.5, 'gui'],
      [352.4999, 'ren'],
      [352.5, 'zi'],
      [359.9999, 'zi'],
      [82.5, 'mao'],
      [97.4999, 'mao'],
      [97.5, 'yi'],
      [180, 'wu'],
      [337.5, 'ren'],
      [345, 'ren'],
    ];
    for (const [facing_degrees, mountain] of ROWS) {
      const { payload } = await compute(house({ facing_degrees, period: 9 }));
      expect(
        (payload.flying_stars as unknown as { facing: { mountain: string } }).facing.mountain,
        String(facing_degrees),
      ).toBe(mountain);
    }
    const sit = async (facing_degrees: number) =>
      (
        (await compute(house({ facing_degrees, period: 9 }))).payload.flying_stars as unknown as {
          sitting: { mountain: string };
        }
      ).sitting.mountain;
    expect(await sit(90)).toBe('yu'); // east is faced, 酉 sits
    expect(await sit(165)).toBe('ren');
  });

  it('the period from the date (status 7.5; the year turns at the instant of 立春; computed, not published values)', async () => {
    const periodOf = async (datetime: string, time_known: 'exact' | 'date_only' = 'exact') => {
      const r = await compute(house({ facing_degrees: 165 }, exact(datetime, time_known)));
      return r.state.status === 'ok'
        ? (r.payload.flying_stars as unknown as { period: { number: number } }).period.number
        : r.state.code;
    };
    // a year in the middle of the Li Chun year: the 1863 to 2044 edges of the cycle
    for (const [year, period] of [
      [1863, 9],
      [1864, 1],
      [1883, 1],
      [1884, 2],
      [1983, 6],
      [1984, 7],
      [2003, 7],
      [2004, 8],
      [2023, 8],
      [2024, 9],
      [2043, 9],
      [2044, 1],
    ] as const)
      expect(await periodOf(`${year}-06-15T04:00:00+00:00`), String(year)).toBe(period);
    // one minute either side of the instant (an astronomical computation gives 16:26:49: closer than a minute is not stable)
    expect(await periodOf('2024-02-04T08:26:00+00:00')).toBe(8);
    expect(await periodOf('2024-02-04T08:28:00+00:00')).toBe(9);
    expect(await periodOf('2044-02-04T04:43:00+00:00')).toBe(9);
    expect(await periodOf('2044-02-04T04:46:00+00:00')).toBe(1);
    expect(await periodOf('2005-06-15T04:00:00+00:00', 'date_only')).toBe(8);
    expect(await periodOf('2024-01-15T04:00:00+00:00', 'date_only')).toBe(8);
    expect(await periodOf('2023-02-04T04:00:00+00:00', 'date_only')).toBe(8); // a 立春 day inside one period
    expect(await periodOf('2024-02-04T04:00:00+00:00', 'date_only')).toBe('BIRTH_TIME_UNKNOWN'); // the day period 8 turns into 9
  });
});

describe('the annual block of a typed target (status 7.6; computed, not published values)', () => {
  // [year, centre, plate, star 5 in, tai sui branch, tai sui palace, [jie-sha, zai-sha, sui-sha]]
  const YEARS: [number, number, string, string, string, string, string[]][] = [
    [2024, 3, '2 7 9 / 1 3 5 / 6 8 4', 'w', 'chen', 'se', ['si', 'wu', 'wei']],
    [2025, 2, '1 6 8 / 9 2 4 / 5 7 3', 'ne', 'si', 'se', ['yin', 'mao', 'chen']],
    [2026, 1, '9 5 7 / 8 1 3 / 4 6 2', 's', 'wu', 's', ['hai', 'zi', 'chou']],
    [2027, 9, '8 4 6 / 7 9 2 / 3 5 1', 'n', 'wei', 'sw', ['shen', 'yu', 'xu']],
  ];
  it.each(YEARS)(
    'the year %i: centre %i, plate %s, star 5 in %s, Tai Sui %s in %s, the Three Killings %j',
    async (year, centre, plate, five, branch, palace, killings) => {
      const { payload } = await compute(person('1981-03-15T04:00:00+00:00'), {
        target: String(year),
      });
      const a = payload.annual as unknown as {
        status: string;
        target: string;
        year: number;
        centre_star: number;
        palaces: { palace: string; star: number }[];
        star_5_palace: string;
        tai_sui: { branch: string; palace: string };
        three_killings: { id: string; branch: string }[];
        month?: unknown;
      };
      expect(a).toMatchObject({ status: 'ok', target: String(year), year, centre_star: centre });
      expect(draw(a.palaces, 'star')).toBe(plate);
      expect(a.star_5_palace).toBe(five);
      expect(a.tai_sui).toMatchObject({ branch, palace });
      expect(a.three_killings.map((k) => `${k.id}=${k.branch}`)).toEqual([
        `jie-sha=${killings[0]}`,
        `zai-sha=${killings[1]}`,
        `sui-sha=${killings[2]}`,
      ]);
      expect(a.month, 'a year has no month').toBeUndefined();
    },
  );

  it('a date adds the month: 2024-03-04 is the first month (寅) with centre 5, 2024-03-05 the second (卯) with centre 4', async () => {
    const month = async (target: string) =>
      (await compute(person('1981-03-15T04:00:00+00:00'), { target })).payload
        .annual as unknown as {
        year: number;
        centre_star: number;
        month: { index: number; branch: string; centre_star: number };
      };
    const a = await month('2024-03-04');
    expect(a).toMatchObject({ year: 2024, centre_star: 3 });
    expect(a.month).toMatchObject({ index: 1, branch: 'yin', centre_star: 5 });
    expect((await month('2024-03-05')).month).toMatchObject({
      index: 2,
      branch: 'mao',
      centre_star: 4,
    });
    // the year turns at 00:00 of the date of 立春: 2024-02-03 is still the year 2023
    expect((await month('2024-02-03')).year).toBe(2023);
    expect((await month('2024-02-04')).year).toBe(2024);
  });
});

describe('determinism and what the input hash moves with (computed, not published values)', () => {
  it('the same inputs give the same payload, the same text in every language and the same hash, whatever the day it is read', async () => {
    const subject = house({ facing_degrees: 165, period: 9 }, exact('1981-06-15T04:00:00+00:00'));
    const a = await compute({ ...subject, gender: 'male' }, { target: '2026-03-05' });
    const b = await compute({ ...subject, gender: 'male' }, { target: '2026-03-05' });
    expect(JSON.stringify(a.payload)).toBe(JSON.stringify(b.payload));
    expect(a.snapshot?.rendered_text).toEqual(b.snapshot?.rendered_text);
    expect(a.snapshot?.input_hash).toBe(b.snapshot?.input_hash);
    expect(Object.keys(a.snapshot?.rendered_text ?? {}).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    // the payload is a function of the stored inputs, not of the day it is read on
    const source = {
      tz: TZ,
      late_zi_next_day: false,
      ui_locale: 'en',
      charts: { feng_shui: { enabled: true, target: '2026-03-05' } },
    } as ChartSource;
    const later = (
      await chartsAsOf(
        s.ctx,
        source,
        { ...subject, gender: 'male' },
        {
          at: noonOf('2031-01-01', TZ),
          tz: TZ,
        },
      )
    ).find((x) => x.state.provider_id === 'feng-shui');
    expect(JSON.stringify(later?.snapshot?.payload)).toBe(JSON.stringify(a.payload));
  });

  it('moves with the facing, the period, the target, the boundary, the school and the gender, and not with anything else', async () => {
    const base = house({ facing_degrees: 165, period: 9 }, exact('1981-06-15T04:00:00+00:00'));
    const withGender = (gender: ChartSubject['gender']) => ({ ...base, gender });
    const hash = async (subject: ChartSubject, o: Record<string, unknown> = {}) =>
      (await compute(subject, o)).snapshot?.input_hash;
    const ref = await hash(withGender('male'));
    expect(ref).toBeTruthy();
    const moved = new Set<string | undefined>([ref]);
    for (const h of [
      await hash({ ...withGender('male'), property: { facing_degrees: 166, period: 9 } }),
      await hash({ ...withGender('male'), property: { facing_degrees: 165, period: 8 } }),
      await hash(withGender('male'), { target: '2026' }),
      await hash(withGender('male'), { target: '2027' }),
      await hash(withGender('male'), { year_boundary: 'lunar_new_year' }),
      await hash(withGender('male'), { school: 'lunar-new-year' }),
      await hash(withGender('female')),
    ])
      moved.add(h);
    expect(moved.size, 'every change is a new hash').toBe(8);
    // a person and a property with the same facts are different entities: the type is part of the key
    expect(await hash({ ...withGender('male'), type: 'person' })).not.toBe(ref);
    // the same facts again are the same hash
    expect(await hash(withGender('male'))).toBe(ref);
  });
});

describe('through the API: a person, a property and the typed target of Settings', () => {
  const chart = async (id: string, as_of = '2026-06-15') =>
    (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${as_of}`))).charts.find(
      (x) => x.provider_id === 'feng-shui',
    );

  it('the switch is on: a person gets the Kua and an annual block that says target_required; a property gets the plates', async () => {
    await c.ok(c.patch('/api/settings/charts', { feng_shui: { enabled: true } }));
    const p = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Kua Person',
        gender: 'male',
        birth: {
          calendar: 'solar',
          datetime: '1981-06-15T12:00:00+08:00',
          tz: TZ,
          time_known: 'exact',
        },
      }),
      201,
    );
    const f = await chart(p.id);
    expect(f).toMatchObject({ status: 'ok', provider_version: '1' });
    expect(((f?.payload ?? {}) as unknown as Payload).kua).toMatchObject({
      year: 1981,
      number: 1,
      group: 'east',
    });
    expect(((f?.payload ?? {}) as unknown as Payload).annual).toEqual({
      status: 'unavailable',
      reason: 'target_required',
    });
    expect(((f?.payload ?? {}) as unknown as Payload).pack).toMatchObject({
      pack: 'feng-shui-default@1.0.0',
      school: 'default',
    });
    expect(
      f?.rendered_text?.en?.endsWith(
        'Computed by feng-shui v1. This is a calculation, not an interpretation.',
      ),
    ).toBe(true);

    // the annual block follows the typed target of Settings, and nothing else makes one
    await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: '2026-03-05' } }));
    const withTarget = await chart(p.id);
    const annual = ((withTarget?.payload ?? {}) as unknown as Payload).annual as unknown as {
      centre_star: number;
      star_5_palace: string;
      month: { index: number; centre_star: number };
    };
    expect(annual).toMatchObject({ centre_star: 1, star_5_palace: 's' });
    expect(annual.month).toMatchObject({ index: 2, centre_star: 7 });
    await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: null } }));
    expect((((await chart(p.id))?.payload ?? {}) as unknown as Payload).annual.status).toBe(
      'unavailable',
    );

    const h = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: 'Plates House',
        property: { facing_degrees: 165, period: 9 },
      }),
      201,
    );
    const hf = await chart(h.id);
    expect(plates((hf?.payload ?? {}) as unknown as Payload)).toEqual({
      base: '8 4 6 / 7 9 2 / 3 5 1',
      mountain: '5 forward: 4 9 2 / 3 5 7 / 8 1 6',
      water: '4 reverse: 5 9 7 / 6 4 2 / 1 8 3',
    });
    expect(((hf?.payload ?? {}) as unknown as Payload).kua).toEqual({
      status: 'unavailable',
      reason: 'birth_missing',
    });
  });
});

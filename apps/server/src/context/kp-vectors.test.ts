// MM.5c (SPEC 12.17; status file sections 7.2 to 7.5), the Swiss backend through the server's own path: the pack of the registry, the
// options the settings give and `chartsAsOf`. The probe chart of 7.3 and the boundary cases were computed in the evidence step on this
// backend and are pinned here: every value is "computed, not a published value" (no published KP table with birth data, cusps and sub
// lords was found), and the label is in the NAME of each test. The longitudes are held to the four decimals the render shows; the
// lords are exact. A cell that differs is reported, never adjusted to pass. The coordinate pair is Ayodhya (26.7922 N, 82.1998 E),
// a place and not a person's place. Also held here: the options reaching the chart, determinism (P3) and the P2 word lists.
import type { KpPayload } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
const TZ = 'Asia/Kolkata';
const AYODHYA = { lat: 26.7922, lon: 82.1998 };
/** The probe of 7.3: 1990-01-15 06:30 UT, 12:00 IST. */
const PROBE = '1990-01-15T12:00:00+05:30';
const SOURCE: ChartSource = {
  tz: TZ,
  late_zi_next_day: false,
  ui_locale: 'en',
  charts: { kp: { enabled: true } },
};
const WHEN = { at: noonOf('2026-06-15', TZ), tz: TZ };
const FOOTER = 'Computed by kp v1. This is a calculation, not an interpretation.';

beforeAll(async () => {
  swiss = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  setEphemerisBackend(swiss);
  s = await testServer();
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

type Kp = NonNullable<NonNullable<ChartSource['charts']>['kp']>;
/** One chart, always recomputed (`force`), as `{ payload, text }`; a state that is not `ok` fails the test with its code. */
async function run(
  o: {
    datetime?: string;
    place?: { lat: number; lon: number } | null;
    kp?: Kp;
    withholdPlace?: boolean;
    tz?: string;
  } = {},
) {
  const source: ChartSource = { ...SOURCE, charts: { kp: { enabled: true, ...(o.kp ?? {}) } } };
  const place = o.place === undefined ? AYODHYA : o.place;
  const entries = await chartsAsOf(
    s.ctx,
    source,
    {
      birth: {
        datetime: o.datetime ?? PROBE,
        tz: o.tz ?? TZ,
        time_known: 'exact',
        ...(place ? { location: place } : {}),
      },
      gender: null,
      type: 'person',
      property: null,
      spellings: null,
    },
    WHEN,
    { force: true, withholdPlace: o.withholdPlace ?? false },
  );
  const e = entries.find((x) => x.state.provider_id === 'kp');
  expect(e?.state, 'the chart is computed').toMatchObject({ status: 'ok', code: null });
  const snap = e?.snapshot;
  return {
    payload: snap?.payload as KpPayload,
    text: snap?.rendered_text?.en ?? '',
    snapshot: snap,
  };
}

// longitude, rashi, degree, nakshatra, then the sign lord, star lord, sub lord and sub-sub lord (status 7.3; computed, not a published value)
type Row = [number, string, number, string, string, string, string, string];
const BODIES: Record<string, Row> = {
  sun: [271.2203, 'makara', 1.2203, 'uttara-ashadha', 'saturn', 'sun', 'rahu', 'mars'],
  moon: [141.0062, 'simha', 21.0062, 'purva-phalguni', 'sun', 'venus', 'jupiter', 'venus'],
  mars: [236.1214, 'vrischika', 26.1214, 'jyeshtha', 'mars', 'mercury', 'jupiter', 'jupiter'],
  mercury: [257.889, 'dhanu', 17.889, 'purva-ashadha', 'jupiter', 'venus', 'mars', 'venus'],
  jupiter: [69.7684, 'mithuna', 9.7684, 'ardra', 'mercury', 'rahu', 'jupiter', 'venus'],
  venus: [277.1969, 'makara', 7.1969, 'uttara-ashadha', 'saturn', 'sun', 'ketu', 'sun'],
  saturn: [263.6629, 'dhanu', 23.6629, 'purva-ashadha', 'jupiter', 'venus', 'saturn', 'rahu'],
  rahu: [292.9481, 'makara', 22.9481, 'shravana', 'saturn', 'moon', 'sun', 'jupiter'],
  ketu: [112.9481, 'karka', 22.9481, 'ashlesha', 'moon', 'mercury', 'moon', 'mercury'],
};
const MEAN: Record<string, Row> = {
  rahu: [294.0814, 'makara', 24.0814, 'dhanishta', 'saturn', 'mars', 'mars', 'moon'],
  ketu: [114.0814, 'karka', 24.0814, 'ashlesha', 'moon', 'mercury', 'mars', 'moon'],
};
const CUSPS: Row[] = [
  [9.12, 'mesha', 9.12, 'ashvini', 'mars', 'ketu', 'jupiter', 'rahu'],
  [39.9458, 'vrishabha', 9.9458, 'krittika', 'venus', 'sun', 'venus', 'ketu'],
  [64.8771, 'mithuna', 4.8771, 'mrigashira', 'mercury', 'mars', 'venus', 'ketu'],
  [88.7383, 'mithuna', 28.7383, 'punarvasu', 'mercury', 'jupiter', 'venus', 'ketu'],
  [115.4947, 'karka', 25.4947, 'ashlesha', 'moon', 'mercury', 'rahu', 'venus'],
  [148.9221, 'simha', 28.9221, 'uttara-phalguni', 'sun', 'sun', 'mars', 'mercury'],
  [189.12, 'tula', 9.12, 'swati', 'venus', 'rahu', 'jupiter', 'saturn'],
  [219.9458, 'vrischika', 9.9458, 'anuradha', 'mars', 'saturn', 'venus', 'mercury'],
  [244.8771, 'dhanu', 4.8771, 'mula', 'jupiter', 'ketu', 'mars', 'rahu'],
  [268.7383, 'dhanu', 28.7383, 'uttara-ashadha', 'jupiter', 'sun', 'mars', 'saturn'],
  [295.4947, 'makara', 25.4947, 'dhanishta', 'saturn', 'mars', 'rahu', 'venus'],
  [328.9221, 'kumbha', 28.9221, 'purva-bhadrapada', 'saturn', 'jupiter', 'sun', 'rahu'],
];

/** A row of the payload as a `Row`, the longitude and the degree rounded to the four decimals of the render. */
const cells = (r: {
  longitude: number;
  rashi: string;
  degree: number;
  nakshatra: string;
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string | null;
}): Row => [
  Number(r.longitude.toFixed(4)),
  r.rashi,
  Number(r.degree.toFixed(4)),
  r.nakshatra,
  r.sign_lord,
  r.star_lord,
  r.sub_lord,
  r.sub_sub_lord as string,
];
/** Sign and the four lords exactly; the longitude and the degree to the four decimals of the render (6e-5 covers the rounding). */
const same = (got: Row, want: Row, label: string) => {
  expect([got[1], ...got.slice(3)], label).toEqual([want[1], ...want.slice(3)]);
  expect(Math.abs(got[0] - want[0]), `${label} longitude`).toBeLessThan(6e-5);
  expect(Math.abs(got[2] - want[2]), `${label} degree`).toBeLessThan(6e-5);
};
const planet = (p: KpPayload, body: string) => {
  const r = p.planets.find((g) => g.body === body);
  if (!r) throw new Error(body);
  return r;
};
const cusps = (p: KpPayload) => {
  if (p.cusps.status !== 'ok') throw new Error('no cusps');
  return p.cusps;
};

describe('7.3 the probe chart on Swiss (computed, not a published value)', () => {
  it('has the keys of SPEC 12.17 in order, the nine bodies in the order of the payload, and no row number, house or retrograde flag', async () => {
    const { payload: p } = await run();
    expect(Object.keys(p)).toEqual([
      'planets',
      'cusps',
      'library',
      'options',
      'pack',
      'approximate_time',
      'table',
      'labels',
    ]);
    expect(p.planets.map((x) => x.body)).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
      'rahu',
      'ketu',
    ]);
    expect(Object.keys(p.planets[0] ?? {})).toEqual([
      'body',
      'longitude',
      'rashi',
      'degree',
      'nakshatra',
      'sign_lord',
      'star_lord',
      'sub_lord',
      'sub_sub_lord',
    ]);
    expect(Object.keys(p.cusps)).toEqual(['status', 'system', 'used', 'fallback', 'rows']);
    expect(Object.keys(cusps(p).rows[0] ?? {})).toEqual([
      'cusp',
      'longitude',
      'rashi',
      'degree',
      'nakshatra',
      'sign_lord',
      'star_lord',
      'sub_lord',
      'sub_sub_lord',
    ]);
    expect(JSON.stringify(p)).not.toMatch(/"(row|house|retrograde|significators?|ruling\w*)":/);
  });

  it('records the Krishnamurti ayanamsa 23.624602 degrees (computed, not a published value), the true node, Placidus, the pack with its hash and the backend', async () => {
    const { payload: p } = await run();
    expect(p.options).toEqual({
      ayanamsa: 'krishnamurti',
      ayanamsa_degrees: 23.624602,
      node: 'true',
      sub_sub: true,
      house_system: 'placidus',
    });
    expect(p.pack).toEqual({
      pack: 'kp-default@1.0.0',
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'default',
    });
    expect(p.library).toEqual({ swisseph: swiss.version }); // no sun time is computed: no astronomy-engine
    expect(p.approximate_time).toBe(false);
  });

  it('the nine bodies: longitude, sign, degree, nakshatra and the four lords (the table of 7.3, computed, not a published value)', async () => {
    const { payload: p } = await run();
    for (const [body, want] of Object.entries(BODIES)) same(cells(planet(p, body)), want, body);
  });

  it('the twelve Placidus cusps with their lords; cusp 1 is the Ascendant 9.1200 and cusp 10 the Midheaven 268.7383 (computed, not a published value)', async () => {
    const c = cusps((await run()).payload);
    expect(c).toMatchObject({ system: 'placidus', used: 'placidus', fallback: null });
    expect(c.rows.map((r) => r.cusp)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const [i, r] of c.rows.entries()) same(cells(r), CUSPS[i] as Row, `cusp ${i + 1}`);
    // the opposite cusps are 180 degrees apart in the zodiac the chart records
    for (let i = 0; i < 6; i++)
      expect(
        Math.abs((c.rows[i + 6]?.longitude as number) - ((c.rows[i]?.longitude as number) + 180)),
      ).toBeLessThan(1e-4);
  });

  it('the Sun lies 6.9 arcseconds before the end of row 189 (a sub boundary): the sub lord is Rahu and the sub-sub lord Mars (computed, not a published value)', async () => {
    const sun = planet((await run()).payload, 'sun');
    expect(sun).toMatchObject({ sub_lord: 'rahu', sub_sub_lord: 'mars', star_lord: 'sun' });
    // row 189 ends at 270 degrees + 1.2222 = 271.2222 (Uttara Ashadha 1.2222 into Makara); the Sun is 0.0019 degree before it
    expect(271.2222222 - sun.longitude).toBeGreaterThan(0.0015);
    expect(271.2222222 - sun.longitude).toBeLessThan(0.0022);
  });

  it('the mean node moves Rahu to Dhanishta (sub lord Mars, sub-sub lord Moon) and Ketu to 114.0814 (computed, not a published value)', async () => {
    const { payload: p } = await run({ kp: { node: 'mean' } });
    expect(p.options.node).toBe('mean');
    for (const [body, want] of Object.entries(MEAN)) same(cells(planet(p, body)), want, body);
    // nothing but the nodes moves
    const base = (await run()).payload;
    for (const b of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'])
      expect(planet(p, b), b).toEqual(planet(base, b));
    expect(cusps(p)).toEqual(cusps(base));
  });

  it('the nodes are 180 degrees apart in both kinds, and the Moon is in row 98: Purva Phalguni, star lord Venus, sub lord Jupiter (computed, not a published value)', async () => {
    for (const node of ['true', 'mean'] as const) {
      const p = (await run({ kp: { node } })).payload;
      const d = Math.abs(planet(p, 'rahu').longitude - planet(p, 'ketu').longitude);
      expect(d, node).toBeCloseTo(180, 5);
    }
    const moon = planet((await run()).payload, 'moon');
    expect([moon.nakshatra, moon.star_lord, moon.sub_lord, moon.sub_sub_lord]).toEqual([
      'purva-phalguni',
      'venus',
      'jupiter',
      'venus',
    ]);
  });
});

describe('a cusp exactly on a sub boundary belongs to the later part (the boundary case, computed, not a published value)', () => {
  // The place and the instant of F1 of status 7.4 (Coimbatore, 2024-02-05 00:31:13.32 +05:30, the mean node), on our own backend. Cusp 1
  // lies 0.09 arcsecond above 201 degrees 46'40" (201.777778), a sub boundary of the derived table (the end of a Mars sub part): the later
  // part is Saturn. The printed values of the open-source program that the status file compares are not a fixture and are not in this file.
  const COIMBATORE = { lat: 11.020085773931049, lon: 76.98319647719487 };
  const F1 = '2024-02-05T00:31:13.322+05:30';

  it('cusp 1 just above the sub boundary 201.777778 is in the later part: Tula, sign lord Venus, star lord Jupiter, sub lord Saturn, sub-sub lord Saturn (computed, not a published value)', async () => {
    const c = cusps((await run({ datetime: F1, place: COIMBATORE, kp: { node: 'mean' } })).payload);
    const one = c.rows[0];
    expect(one?.longitude).toBeGreaterThan(201.777778);
    expect(one?.longitude).toBeLessThan(201.777802 + 5e-6);
    expect([one?.rashi, one?.sign_lord, one?.star_lord, one?.sub_lord, one?.sub_sub_lord]).toEqual([
      'tula',
      'venus',
      'jupiter',
      'saturn',
      'saturn',
    ]);
  });

  it('inside the polar circle Placidus is undefined: the cusps are Porphyry, the chart says so and is not refused (Tromso, computed, not a published value)', async () => {
    const c = cusps((await run({ place: { lat: 69.65, lon: 18.96 } })).payload);
    expect(c).toMatchObject({ system: 'placidus', used: 'porphyry', fallback: 'polar_latitude' });
    expect(c.rows).toHaveLength(12);
    expect(c.rows[0]?.longitude).toBeCloseTo(216.618, 2);
    expect(c.rows[9]?.longitude).toBeCloseTo(209.68, 2);
    const text = (await run({ place: { lat: 69.65, lon: 18.96 } })).text;
    expect(text).toContain('Porphyry');
    expect(text).toContain('this system is undefined inside the polar circle; Porphyry is used');
  });
});

describe('the options reach the chart (computed, not a published value)', () => {
  it('sub_sub off leaves the fourth lord out: null in every row and a dash in the text, and the other three lords are the same', async () => {
    const on = (await run()).payload;
    const off = await run({ kp: { sub_sub: false } });
    expect(off.payload.options.sub_sub).toBe(false);
    for (const r of [...off.payload.planets, ...cusps(off.payload).rows])
      expect(r.sub_sub_lord).toBeNull();
    const strip = (r: { sub_sub_lord: string | null }) => ({ ...r, sub_sub_lord: null });
    expect(off.payload.planets).toEqual(on.planets.map(strip));
    expect(cusps(off.payload).rows).toEqual(cusps(on).rows.map(strip));
    expect(off.text).not.toBe((await run()).text);
    expect(off.text).toContain('Sub-sub level: off');
  });

  it('the school is recorded; the one school of the built-in pack is `default`', async () => {
    expect((await run({ kp: { school: 'default' } })).payload.pack.school).toBe('default');
  });

  it('a withheld place gives the nine bodies of the open chart, to the byte, and cusps `place_withheld`; nothing is replaced by a place-free reading', async () => {
    const open = (await run()).payload;
    const shut = (await run({ withholdPlace: true })).payload;
    expect(shut.planets).toEqual(open.planets);
    expect(shut.cusps).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(shut.options).toEqual(open.options);
    const none = (await run({ place: null })).payload;
    expect(none.planets).toEqual(open.planets);
    expect(none.cusps).toEqual({ status: 'unavailable', reason: 'location_required' });
  });
});

describe('determinism (P3), the text and P2', () => {
  it('the same inputs give a byte-identical payload and text, run after run', async () => {
    const a = await run();
    const b = await run();
    expect(JSON.stringify(a.payload)).toBe(JSON.stringify(b.payload));
    expect(a.text).toBe(b.text);
    expect(a.snapshot?.input_hash).toBe(b.snapshot?.input_hash);
  });

  it('the text names every cell and ends with the fixed footer in one place only', async () => {
    const { text } = await run();
    expect(text).toContain(
      '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | Mars |',
    );
    expect(text).toContain(
      '| Moon | 141.0062 | Simha | 21.0062 | Purva Phalguni | Sun | Venus | Jupiter | Venus |',
    );
    expect(text).toContain(
      '| 1 | 9.1200 | Mesha | 9.1200 | Ashvini | Mars | Ketu | Jupiter | Rahu |',
    );
    expect(text).toContain('Ayanamsa: Krishnamurti, 23.624602');
    expect(text.trim().endsWith(FOOTER)).toBe(true);
    expect(text.split(FOOTER)).toHaveLength(2);
  });

  it('the probe chart carries no word of meaning, in any of the three languages, and the footer is fixed', async () => {
    const r = await run();
    const texts = r.snapshot?.rendered_text as Record<string, string>;
    expect(Object.keys(texts).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    const EN =
      /\b(auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|good|bad|evil|bless|curse|remedy|prediction|significators?|ruling)\b/i;
    const ZH = /[吉凶祥善恶旺衰强弱福祸]/u;
    expect(texts.en).not.toMatch(EN);
    expect(texts['zh-CN']).not.toMatch(ZH);
    expect(texts['zh-TW']).not.toMatch(ZH);
    for (const t of Object.values(texts)) {
      expect(
        t.match(/Computed by kp v1\. This is a calculation, not an interpretation\./g),
      ).toHaveLength(1);
      expect(t).not.toContain('[phone]');
      expect(t).not.toMatch(/会/); // the Chinese lint of the project: no 会 in a catalog string
    }
  });
});

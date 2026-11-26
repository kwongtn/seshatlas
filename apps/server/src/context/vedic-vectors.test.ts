// MM.5a (SPEC 12.13; status file sections 7.1 to 7.7), the Swiss backend through the server's own path: the pack of the registry,
// the options the settings give and `chartsAsOf`. The values of the status file's sections 7.4, 7.5 and 7.7 were computed in the
// evidence step on this backend and are pinned here to the second: every one is "computed, not a published value", the label is
// in the NAME of each test. The one PUBLISHED value (7.1: the true Lahiri ayanamsa at 2019-01-01 0h UT, the Indian Astronomical
// Ephemeris as printed in the Swiss Ephemeris documentation, Appendix E) is held to 0.2 arcsecond on the backend itself, because the
// library's precession model differs from the original by 0.065 arcsecond. A cell that differs is reported, never adjusted to pass.
// The coordinate pair is Ayodhya (26.7922 N, 82.1998 E, UTC+5:30), a place and not a person's place.
// Also held here: determinism, the as-of instant of the `running` dasha chain (it is in the cache key and recomputes a stored chart
// when the as-of day moves), the options reaching the chart, and the P2 word lists.
import type { VedicPayload } from '@seshatlas/core';
import { julianDay, setEphemerisBackend } from '@seshatlas/core';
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
/** The probe of 7.4: 1990-01-15 06:30 UT, 12:00 IST. */
const PROBE = '1990-01-15T12:00:00+05:30';
const SOURCE: ChartSource = {
  tz: TZ,
  late_zi_next_day: false,
  ui_locale: 'en',
  charts: { vedic: { enabled: true } },
};
const WHEN = { at: noonOf('2026-06-15', TZ), tz: TZ };
const BIRTH_INSTANT = { at: '1990-01-15T06:30:00Z', tz: TZ };

beforeAll(async () => {
  swiss = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  setEphemerisBackend(swiss);
  s = await testServer();
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

type Charts = NonNullable<ChartSource['charts']>;
/** One chart, always recomputed (`force`), as `{ payload, text }`; a state that is not `ok` fails the test with its code. */
async function run(
  o: {
    datetime?: string;
    place?: { lat: number; lon: number } | null;
    charts?: Charts['vedic'];
    when?: { at: string; tz: string };
    withholdPlace?: boolean;
    tz?: string;
  } = {},
) {
  const source: ChartSource = {
    ...SOURCE,
    charts: { vedic: { enabled: true, ...(o.charts ?? {}) } },
  };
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
    o.when ?? WHEN,
    { force: true, withholdPlace: o.withholdPlace ?? false },
  );
  const e = entries.find((x) => x.state.provider_id === 'vedic');
  expect(e?.state, 'the chart is computed').toMatchObject({ status: 'ok', code: null });
  const snap = e?.snapshot;
  return {
    payload: snap?.payload as VedicPayload,
    text: snap?.rendered_text?.en ?? '',
    snapshot: snap,
  };
}

const row = (p: VedicPayload, body: string) => {
  const r = p.grahas.find((g) => g.body === body);
  if (!r) throw new Error(body);
  return r;
};
const compact = (p: VedicPayload) =>
  p.grahas.map(
    (g) =>
      [
        g.body,
        g.longitude.toFixed(4),
        g.rashi,
        g.degree.toFixed(4),
        g.nakshatra,
        g.pada,
        g.retrograde,
        g.house,
        g.dignity,
      ] as const,
  );

describe('7.1 the published value (the only one): the true Lahiri ayanamsa at 2019-01-01 0h UT', () => {
  it('is 24 degrees 7 min 5.9864 sec (Indian Astronomical Ephemeris, as printed in the Swiss Ephemeris documentation, Appendix E) within 0.2 arcsecond; the library model gives 0.0651 arcsecond less', () => {
    const published = 24 + 7 / 60 + 5.9864 / 3600;
    const ours = swiss.ayanamsa(julianDay(Date.UTC(2019, 0, 1)), 'lahiri') as number;
    expect(Math.abs(ours - published) * 3600).toBeLessThan(0.2);
    expect(ours).toBeLessThan(published); // the difference is real and has this sign: it is not hidden by the tolerance
    expect(((published - ours) * 3600).toFixed(3)).toBe('0.065');
  });
});

describe('7.4 the probe chart on Swiss (computed, not a published value)', () => {
  let p: VedicPayload;
  let text: string;
  beforeAll(async () => {
    const r = await run();
    p = r.payload;
    text = r.text;
  });

  it('the Lahiri value at the instant is 23.721454 degrees (computed, not a published value) and is recorded in the options', () => {
    expect(p.options).toEqual({
      ayanamsa: 'lahiri',
      ayanamsa_degrees: 23.721454,
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: 'vimshottari',
      dasha_levels: 3,
      year_length: 'sidereal',
      day_begins: 'sunrise',
    });
  });

  it('the Moon is at 140.90938 degrees: Simha 20.9094, nakshatra Purva Phalguni (11, 1-based), pada 3, lord Venus (computed, not a published value)', () => {
    expect(row(p, 'moon')).toEqual({
      body: 'moon',
      longitude: 140.90938,
      rashi: 'simha',
      degree: 20.90938,
      nakshatra: 'purva-phalguni',
      pada: 3,
      nakshatra_lord: 'venus',
      retrograde: false,
      house: 5,
      dignity: null,
    });
  });

  it('the nine grahas: longitude, rashi, degree, nakshatra, pada, retrograde, whole-sign house and dignity (the table of 7.4, computed, not a published value)', () => {
    expect(compact(p)).toEqual([
      ['sun', '271.1235', 'makara', '1.1235', 'uttara-ashadha', 2, false, 10, null],
      ['moon', '140.9094', 'simha', '20.9094', 'purva-phalguni', 3, false, 5, null],
      ['mars', '236.0245', 'vrischika', '26.0245', 'jyeshtha', 3, false, 8, 'own'],
      ['mercury', '257.7921', 'dhanu', '17.7921', 'purva-ashadha', 2, true, 9, null],
      ['jupiter', '69.6715', 'mithuna', '9.6715', 'ardra', 1, true, 3, null],
      ['venus', '277.1001', 'makara', '7.1001', 'uttara-ashadha', 4, true, 10, null],
      ['saturn', '263.5660', 'dhanu', '23.5660', 'purva-ashadha', 4, false, 9, null],
      ['rahu', '292.8512', 'makara', '22.8512', 'shravana', 4, false, 10, null],
      ['ketu', '112.8512', 'karka', '22.8512', 'ashlesha', 2, false, 4, null],
    ]);
  });

  it('the Ascendant is Mesha 9.0232, Ashvini pada 3, lord Ketu; the whole-sign cusps are the sign starts (computed, not a published value)', () => {
    expect(p.lagna).toEqual({
      status: 'ok',
      longitude: 9.023164,
      rashi: 'mesha',
      degree: 9.023164,
      nakshatra: 'ashvini',
      pada: 3,
      nakshatra_lord: 'ketu',
    });
    expect(p.houses).toEqual({
      status: 'ok',
      system: 'whole-sign',
      cusps: Array.from({ length: 12 }, (_, i) => i * 30),
    });
  });

  it('the panchang at the instant: tithi 20 (Krishna Panchami), Purva Phalguni pada 3, yoga 4 Saubhagya, karana 39 Kaulava (computed, not a published value)', () => {
    const { tithi, nakshatra, yoga, karana } = p.panchang;
    expect(tithi).toEqual({ index: 20, paksha: 'krishna', name: 'panchami' });
    expect(nakshatra).toEqual({ name: 'purva-phalguni', pada: 3 });
    expect(yoga).toEqual({ index: 4, name: 'saubhagya' });
    expect(karana).toEqual({ index: 39, name: 'kaulava' });
  });

  it('the Vedic day: Monday after the sunrise of 06:51:32 IST; sunrise 01:21:32Z, sunset 11:59:41Z, next sunrise 01:21:27Z (computed here; the status file hand-ran :31, :40 and :26, one second less, a rounding of the instant)', () => {
    expect(p.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'sunrise' });
    const d = p.panchang.day;
    if (d.status !== 'ok') throw new Error('day');
    expect([d.sunrise, d.sunset, d.next_sunrise]).toEqual([
      '1990-01-15T01:21:32Z',
      '1990-01-15T11:59:41Z',
      '1990-01-16T01:21:27Z',
    ]);
    // within a second of the evidence step's run (06:51:31, 17:29:40, 06:51:26 IST): the same convention, the same instants
    const hand = ['1990-01-15T01:21:31Z', '1990-01-15T11:59:40Z', '1990-01-16T01:21:26Z'];
    for (const [i, x] of [d.sunrise, d.sunset, d.next_sunrise].entries())
      expect(Math.abs(Date.parse(x) - Date.parse(hand[i] as string))).toBeLessThanOrEqual(1000);
  });

  it('hora 6 of Monday belongs to Venus; the day slot 4 of Monday is Rog; Rahu Kaal is part 2, Gulika part 6, Yamaganda part 4 (computed, not a published value)', () => {
    const d = p.panchang.day;
    if (d.status !== 'ok') throw new Error('day');
    expect(d.hora).toEqual({
      index: 6,
      lord: 'venus',
      start: '1990-01-15T05:47:26Z',
      end: '1990-01-15T06:40:37Z',
    });
    expect(d.choghadiya).toEqual({
      period: 'day',
      slot: 4,
      name: 'rog',
      start: '1990-01-15T05:20:50Z',
      end: '1990-01-15T06:40:37Z',
    });
    expect(d.parts).toEqual([
      { id: 'rahu-kaal', start: '1990-01-15T02:41:18Z', end: '1990-01-15T04:01:04Z' },
      { id: 'gulika', start: '1990-01-15T08:00:23Z', end: '1990-01-15T09:20:09Z' },
      { id: 'yamaganda', start: '1990-01-15T05:20:50Z', end: '1990-01-15T06:40:37Z' },
    ]);
    // the eight parts are equal: 4,786 seconds each (the status file's figure, to the second)
    const lens = d.parts.map((r) => (Date.parse(r.end) - Date.parse(r.start)) / 1000);
    for (const l of lens) expect(Math.abs(l - 4786)).toBeLessThanOrEqual(2);
  });

  it('the libraries are recorded, sorted: the ephemeris backend and astronomy-engine (a sun time was computed)', () => {
    expect(Object.keys(p.library)).toEqual(['astronomy-engine', 'swisseph']);
    expect(p.library.swisseph).toBe(swiss.version);
    expect(p.pack).toEqual({
      pack: 'vedic-default@1.0.0',
      hash: expect.any(String),
      school: 'default',
    });
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('the text names every cell and ends with the fixed footer in one place only', () => {
    expect(text).toContain(
      '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no | 5 | - |',
    );
    expect(text).toContain('| 9.0232 | Mesha | 9.0232 | Ashvini | 3 | Ketu |');
    expect(
      text.trim().endsWith('Computed by vedic v1. This is a calculation, not an interpretation.'),
    ).toBe(true);
    expect(text.match(/Computed by vedic v1\./g)).toHaveLength(1);
  });
});

describe('7.4 the instant before the sunrise belongs to the Vedic day that began the day before (computed, not a published value)', () => {
  it('05:00 IST on the Monday is Sunday under sunrise (the sunrise of 06:51:35 IST on the 14th), Monday under midnight, and the day block counts from that sunrise', async () => {
    const early = await run({ datetime: '1990-01-15T05:00:00+05:30' });
    expect(early.payload.panchang.vara).toEqual({ status: 'ok', day: 'sunday', basis: 'sunrise' });
    const d = early.payload.panchang.day;
    if (d.status !== 'ok') throw new Error('day');
    expect(d.sunrise).toBe('1990-01-14T01:21:35Z'); // 06:51:35 IST on the 14th (the evidence run hand-ran :34, one second less)
    expect(Date.parse(d.sunrise)).toBeLessThanOrEqual(Date.parse('1990-01-14T23:30:00Z'));
    expect(Date.parse(d.next_sunrise)).toBeGreaterThan(Date.parse('1990-01-14T23:30:00Z'));
    const mid = await run({
      datetime: '1990-01-15T05:00:00+05:30',
      charts: { day_begins: 'midnight' },
    });
    expect(mid.payload.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
    // `day_begins` moves the weekday, so the lords that follow the weekday (the hora, the slot names, the windows) follow it; the sunrise,
    // the sunset and the count of the horas from the sunrise do not move
    const m = mid.payload.panchang.day;
    if (m.status !== 'ok') throw new Error('day');
    expect([m.sunrise, m.sunset, m.next_sunrise, m.hora.index]).toEqual([
      d.sunrise,
      d.sunset,
      d.next_sunrise,
      d.hora.index,
    ]);
    expect(m.hora.lord).not.toBe(d.hora.lord);
  });
});

describe('7.5 the Vimshottari dasha of the probe (worked by hand in the status file, computed equal; not a published value)', () => {
  let p: VedicPayload;
  beforeAll(async () => {
    p = (await run({ when: BIRTH_INSTANT, charts: { dasha_levels: 5 } })).payload;
  });

  it('the lord at birth is Venus with a balance of 8.635929 years (3,154.328 days of 365.256364)', () => {
    expect(p.dasha.birth_lord).toBe('venus');
    expect(p.dasha.balance).toEqual({ years: 8.635929, days: 3154.328 });
    expect(p.dasha.year_length).toEqual({ id: 'sidereal', days: 365.256364 });
  });

  it('the first pass: Venus from 1978-09-04T11:19:15Z to 1998-09-04T14:22:32Z, then Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu to 2098-09-05T05:38:57Z', () => {
    expect(p.dasha.periods.map((x) => [x.lord, x.end])).toEqual([
      ['venus', '1998-09-04T14:22:32Z'],
      ['sun', '2004-09-04T03:17:31Z'],
      ['moon', '2014-09-04T16:49:10Z'],
      ['mars', '2021-09-04T11:53:19Z'],
      ['rahu', '2039-09-05T02:38:16Z'],
      ['jupiter', '2055-09-05T05:04:54Z'],
      ['saturn', '2074-09-05T01:59:01Z'],
      ['mercury', '2091-09-05T10:34:48Z'],
      ['ketu', '2098-09-05T05:38:57Z'],
    ]);
    expect(p.dasha.periods[0]?.start).toBe('1978-09-04T11:19:15Z'); // before the birth: it is the balance
    // each period begins where the last ended
    for (const [i, x] of p.dasha.periods.entries())
      if (i > 0) expect(x.start).toBe(p.dasha.periods[i - 1]?.end);
  });

  it('the sub-periods of the first period: Venus 3.3333 years, Sun, Moon, Mars, Rahu, Jupiter (1988-11-03T21:52:26Z to 1991-07-05T22:16:52Z), Saturn, Mercury, Ketu', () => {
    const subs = p.dasha.periods[0]?.sub ?? [];
    expect(subs.map((x) => x.lord)).toEqual([
      'venus',
      'sun',
      'moon',
      'mars',
      'rahu',
      'jupiter',
      'saturn',
      'mercury',
      'ketu',
    ]);
    expect(subs[0]).toMatchObject({ start: '1978-09-04T11:19:15Z', end: '1982-01-03T23:49:48Z' });
    expect(subs[5]).toMatchObject({
      lord: 'jupiter',
      start: '1988-11-03T21:52:26Z',
      end: '1991-07-05T22:16:52Z',
    });
    expect(subs.at(-1)?.end).toBe('1998-09-04T14:22:32Z'); // the last child ends where the parent ends
  });

  it('the chain running at the birth instant to level 5: Venus, Jupiter, Ketu, Sun, Venus, with the instants of 7.5', () => {
    expect(p.dasha.running).toEqual({
      as_of: '1990-01-15T06:30:00Z',
      chain: [
        { level: 1, lord: 'venus', start: '1978-09-04T11:19:15Z', end: '1998-09-04T14:22:32Z' },
        { level: 2, lord: 'jupiter', start: '1988-11-03T21:52:26Z', end: '1991-07-05T22:16:52Z' },
        { level: 3, lord: 'ketu', start: '1989-12-30T23:39:01Z', end: '1990-02-25T19:16:26Z' },
        { level: 4, lord: 'sun', start: '1990-01-12T18:27:56Z', end: '1990-01-15T14:38:48Z' },
        { level: 5, lord: 'venus', start: '1990-01-15T03:17:00Z', end: '1990-01-15T14:38:48Z' },
      ],
    });
  });

  it('the stored tree stops at level 3 (819 rows) whatever the levels asked for: levels 4 and 5 live in the running chain only', () => {
    const count = (xs: VedicPayload['dasha']['periods'], depth: number): number[] =>
      depth === 0
        ? []
        : [
            xs.length,
            ...count(
              xs.flatMap((x) => x.sub ?? []),
              depth - 1,
            ),
          ];
    expect(count(p.dasha.periods, 4)).toEqual([9, 81, 729, 0]); // no level-4 row is stored
    expect(p.dasha.levels).toBe(5);
  });

  it.each([
    [
      'sidereal',
      365.256364,
      '1998-09-04T14:22:32Z',
      '2021-09-04T11:53:19Z',
      '2091-09-05T10:34:48Z',
    ],
    ['julian', 365.25, '1998-09-04T13:03:24Z', '2021-09-04T07:03:24Z', '2091-09-04T19:03:24Z'],
    ['tropical', 365.2422, '1998-09-04T11:26:24Z', '2021-09-04T01:08:04Z', '2091-09-04T00:01:49Z'],
    ['savana', 360, '1998-07-21T04:55:46Z', '2021-03-22T04:55:46Z', '2090-03-20T04:55:46Z'],
  ])(
    'year length %s (%d days): the first period ends %s, Rahu begins %s, Ketu begins %s (computed, not a published value)',
    async (id, days, first, rahu, ketu) => {
      const q = (await run({ when: BIRTH_INSTANT, charts: { year_length: id } })).payload;
      expect(q.dasha.year_length).toEqual({ id, days });
      const at = (lord: string) => q.dasha.periods.find((x) => x.lord === lord);
      expect(q.dasha.periods[0]?.end).toBe(first);
      expect(at('rahu')?.start).toBe(rahu);
      expect(at('ketu')?.start).toBe(ketu);
    },
  );
});

describe('the options reach the chart (computed, not a published value)', () => {
  it('the ayanamsa: the six modes give their own value at the instant, and the Moon keeps its nakshatra and pada at the probe except under j2000 (Hasta pada 2)', async () => {
    const seen = new Map<string, number>();
    for (const a of ['lahiri', 'fagan-bradley', 'raman', 'krishnamurti', 'j2000', 'true-citra']) {
      const p = (await run({ charts: { ayanamsa: a as 'lahiri' } })).payload;
      expect(p.options.ayanamsa).toBe(a);
      seen.set(a, p.options.ayanamsa_degrees);
      const moon = row(p, 'moon');
      if (a === 'j2000') expect([moon.nakshatra, moon.pada]).toEqual(['hasta', 2]);
      else expect([moon.nakshatra, moon.pada], a).toEqual(['purva-phalguni', 3]);
    }
    expect(new Set(seen.values()).size).toBe(6);
    expect(seen.get('krishnamurti')).toBeCloseTo(23.62459, 4);
    expect(seen.get('raman')).toBeCloseTo(22.27514, 4);
    expect(seen.get('true-citra')).toBeCloseTo(23.70593, 4);
    expect(seen.get('fagan-bradley')).toBeCloseTo(24.60465, 4);
  });

  it('the node: the mean node moves Rahu to Dhanishta pada 1 (retrograde) and Ketu to Ashlesha pada 3', async () => {
    const p = (await run({ charts: { node: 'mean' } })).payload;
    expect(p.options.node).toBe('mean');
    expect(row(p, 'rahu')).toMatchObject({
      rashi: 'makara',
      nakshatra: 'dhanishta',
      pada: 1,
      retrograde: true,
    });
    expect(row(p, 'rahu').longitude).toBeCloseTo(293.9845, 3);
    expect(row(p, 'ketu')).toMatchObject({ nakshatra: 'ashlesha', pada: 3, retrograde: true });
  });

  it('the houses: equal houses count from the Ascendant, so the Sun and Venus are in house 9 and the cusps are 9.02 + 30k', async () => {
    const p = (await run({ charts: { house_system: 'equal' } })).payload;
    expect(p.houses).toMatchObject({ status: 'ok', system: 'equal' });
    if (p.houses.status !== 'ok') throw new Error('houses');
    expect(p.houses.cusps[0]).toBeCloseTo(9.023164, 5);
    expect(p.houses.cusps[1]).toBeCloseTo(39.023164, 5);
    expect([row(p, 'sun').house, row(p, 'venus').house, row(p, 'moon').house]).toEqual([9, 9, 5]);
    expect(p.lagna).toMatchObject({ status: 'ok', longitude: 9.023164 }); // the same Ascendant
  });

  it('the Yogini dasha (school or option): the lord at birth is Ulka of 6 years (Purva Phalguni: (11 + 3) mod 8 = 6), balance 2.590776 years, one cycle of 36 years', async () => {
    const o = (await run({ charts: { dasha_system: 'yogini' } })).payload;
    const sch = (await run({ charts: { school: 'yogini' } })).payload;
    for (const p of [o, sch]) {
      expect(p.dasha.system).toBe('yogini');
      expect(p.dasha.birth_lord).toBe('ulka');
      expect(p.dasha.balance.years).toBeCloseTo(2.590776, 5);
      expect(p.dasha.periods).toHaveLength(8);
      expect(row(p, 'moon').nakshatra_lord).toBe('ulka'); // the lord names a yogini, not a graha
      const span =
        Date.parse(p.dasha.periods.at(-1)?.end as string) -
        Date.parse(p.dasha.periods[0]?.start as string);
      expect(span / (86400000 * 365.256364)).toBeCloseTo(36, 6);
    }
    expect(sch.pack.school).toBe('yogini');
    expect(o.pack.school).toBe('default');
  });

  it('the level count: the chain has one entry for each level up to the levels asked for, the tree to level 3 at most', async () => {
    for (const levels of [1, 2, 3, 4, 5]) {
      const p = (await run({ when: BIRTH_INSTANT, charts: { dasha_levels: levels } })).payload;
      expect(
        p.dasha.running?.chain.map((x) => x.level),
        `levels ${levels}`,
      ).toEqual(Array.from({ length: levels }, (_, i) => i + 1));
      const depth = (xs: VedicPayload['dasha']['periods']): number =>
        xs[0] ? 1 + (xs[0].sub ? depth(xs[0].sub) : 0) : 0;
      expect(depth(p.dasha.periods), `levels ${levels}`).toBe(Math.min(levels, 3));
    }
  });

  it('the sign-wide school and the karana school are recorded (their cells differ only where the tables do)', async () => {
    for (const school of ['sign-wide', 'surya-siddhanta-karana']) {
      const p = (await run({ charts: { school } })).payload;
      expect(p.pack.school).toBe(school);
      expect(p.panchang.karana).toEqual({ index: 39, name: 'kaulava' }); // a movable karana: the two orders differ at 59 and 60 only
    }
  });
});

describe('7.7 Ayodhya on Sunday 2026-01-04 (computed, not a published value)', () => {
  it('sunrise 06:50:39, sunset 17:21:32, next sunrise 06:50:51 IST; Rahu Kaal 16:02:40 to 17:21:32 (part 8 of Sunday), Gulika 14:43:48 to 16:02:40, Yamaganda 12:06:05 to 13:24:57', async () => {
    const p = (await run({ datetime: '2026-01-04T12:00:00+05:30' })).payload;
    expect(p.panchang.vara).toEqual({ status: 'ok', day: 'sunday', basis: 'sunrise' });
    const d = p.panchang.day;
    if (d.status !== 'ok') throw new Error('day');
    const ist = (utc: string) => {
      const t = new Date(Date.parse(utc) + 5.5 * 3600_000).toISOString();
      return t.slice(11, 19);
    };
    // the status file's hand-run, to the second; a one-second rounding of the sun kernel is the only allowance
    const want: [string, string][] = [
      [ist(d.sunrise), '06:50:39'],
      [ist(d.sunset), '17:21:32'],
      [ist(d.next_sunrise), '06:50:51'],
      [ist(d.parts[0]?.start as string), '16:02:40'],
      [ist(d.parts[0]?.end as string), '17:21:32'],
      [ist(d.parts[1]?.start as string), '14:43:48'],
      [ist(d.parts[1]?.end as string), '16:02:40'],
      [ist(d.parts[2]?.start as string), '12:06:05'],
      [ist(d.parts[2]?.end as string), '13:24:57'],
    ];
    const secs = (hms: string) => hms.split(':').reduce((a, x) => a * 60 + Number(x), 0);
    for (const [got, hand] of want)
      expect(Math.abs(secs(got) - secs(hand)), `${got} against ${hand}`).toBeLessThanOrEqual(1);
    expect(d.parts.map((r) => r.id)).toEqual(['rahu-kaal', 'gulika', 'yamaganda']);
    // a day of 37,852 seconds, an eighth of 4,731.5 seconds
    const day = (Date.parse(d.sunset) - Date.parse(d.sunrise)) / 1000;
    expect(Math.abs(day - 37852)).toBeLessThanOrEqual(2);
  });
});

describe('determinism, and the as-of instant of the running chain', () => {
  it('the same inputs give a byte-identical payload and text, run after run (P3)', async () => {
    const a = await run();
    const b = await run();
    expect(JSON.stringify(a.payload)).toBe(JSON.stringify(b.payload));
    expect(a.text).toBe(b.text);
    expect(a.snapshot?.input_hash).toBe(b.snapshot?.input_hash);
  });

  it('the as-of instant is in the cache key and moves only the running chain: a new day is a new hash, the rest of the payload is equal', async () => {
    const day1 = await run({ when: { at: noonOf('2026-06-15', TZ), tz: TZ } });
    const day2 = await run({ when: { at: noonOf('2026-06-16', TZ), tz: TZ } });
    const again = await run({ when: { at: noonOf('2026-06-15', TZ), tz: TZ } });
    expect(day1.snapshot?.input_hash).not.toBe(day2.snapshot?.input_hash);
    expect(day1.snapshot?.input_hash).toBe(again.snapshot?.input_hash);
    expect(day1.payload.dasha.running?.as_of).toBe('2026-06-15T06:30:00Z');
    expect(day2.payload.dasha.running?.as_of).toBe('2026-06-16T06:30:00Z');
    const bare = (p: VedicPayload) => ({ ...p, dasha: { ...p.dasha, running: null } });
    expect(bare(day1.payload)).toEqual(bare(day2.payload));
  });

  it('the running chain follows the as-of: the same chart read in 2000 and 2030 names the periods of those years', async () => {
    const lords = async (date: string) =>
      (
        await run({
          when: { at: noonOf(date, TZ), tz: TZ },
          charts: { dasha_levels: 2 },
        })
      ).payload.dasha.running?.chain.map((x) => x.lord);
    expect(await lords('2000-01-01')).toEqual(['sun', 'rahu']); // Sun 1998-09 to 2004-09, Rahu 1999-10-29 to 2000-09-22
    expect(await lords('2030-01-01')).toEqual(['rahu', 'mercury']); // Rahu 2021-09 to 2039-09, Mercury 2029-08-17 to 2032-03-05
  });

  it('an as-of before the first period or after the last is `running: null`, and the rest of the dasha is there', async () => {
    for (const date of ['1970-01-01', '2200-01-01']) {
      const p = (await run({ when: { at: noonOf(date, TZ), tz: TZ } })).payload;
      expect(p.dasha.running, date).toBeNull();
      expect(p.dasha.periods).toHaveLength(9);
    }
  });

  it('a withheld place changes nothing of the dasha, the grahas or the panchang names (only the five parts)', async () => {
    const open = (await run()).payload;
    const shut = (await run({ withholdPlace: true })).payload;
    expect(shut.dasha).toEqual(open.dasha);
    expect(shut.panchang.tithi).toEqual(open.panchang.tithi);
    expect(shut.grahas.map((g) => ({ ...g, house: null }))).toEqual(
      open.grahas.map((g) => ({ ...g, house: null })),
    );
  });
});

describe('P2: the words the product refuses never appear in a render (en, zh-CN, zh-TW)', () => {
  it('the probe chart carries no word of meaning, in any of the three languages, and the footer is fixed', async () => {
    const r = await run();
    const texts = r.snapshot?.rendered_text as Record<string, string>;
    expect(Object.keys(texts).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    const EN =
      /\b(auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|good|bad|evil|bless|curse|remedy|prediction)\b/i;
    const ZH = /[吉凶祥善恶旺衰强弱福祸]/u;
    expect(texts.en).not.toMatch(EN);
    expect(texts['zh-CN']).not.toMatch(ZH);
    expect(texts['zh-TW']).not.toMatch(ZH);
    for (const t of Object.values(texts)) {
      expect(
        t.match(/Computed by vedic v1\. This is a calculation, not an interpretation\./g),
      ).toHaveLength(1);
      expect(t).not.toContain('[phone]');
      expect(t).not.toMatch(/会/); // the Chinese lint of the project: no 会 in a catalog string
    }
  });
});

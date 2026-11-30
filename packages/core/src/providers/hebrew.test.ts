// The Hebrew provider (SPEC §12.10): the payload, the options, the typed errors, the civil date of a birth, the sunset
// convention (mid and high latitude), the dating of a name, the place gate, determinism, the cache key, the render and the
// P2 scan. The built-in pack `hebrew-default` supplies the names. The arithmetic against `Intl` and the published anchors
// is in `hebrew-calendar.test.ts`; the sunset and quinary fixtures here are computed, not published (the tests say so).
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { p2Findings } from '../guides/p2.js';
import { epochMs, toOffsetTimestamp, zonedTimestamp } from '../time.js';
import { CHART_NEEDS, ChartError, chartApplicability } from './chart.js';
import { parseHebrewData } from './chart-data-hebrew.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { type EphemerisBackend, getEphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import {
  type HebrewPayload,
  hebrewFacts,
  hebrewVariables,
  isWithheld,
  renderHebrewBody,
  resolveHebrewOptions,
  sunsetEnding,
} from './hebrew.js';
import {
  civilOfJdn,
  type HebrewDate,
  hebrewFromCivil,
  jdnFromHebrew,
  jdnOf,
} from './hebrew-calendar.js';
import { hebrewProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';

let data: Awaited<ReturnType<typeof loadChartPack>>['data'];
let ref: string;
let opts: ProviderOptions;
beforeAll(async () => {
  const p = await loadChartPack(BUILTIN('hebrew-default'));
  expect(p.warnings).toEqual([]);
  data = p.data;
  ref = p.ref;
  opts = { chart_data: data, chart_pack: ref };
});
afterEach(() => setEphemerisBackend(null));

const FOOTER = 'Computed by hebrew v1. This is a calculation, not an interpretation.';
type Place = { lat: number; lon: number };
const JERUSALEM: Place & { tz: string } = { lat: 31.7683, lon: 35.2137, tz: 'Asia/Jerusalem' };
const KUALA_LUMPUR: Place & { tz: string } = { lat: 3.139, lon: 101.6869, tz: 'Asia/Kuala_Lumpur' };
const LOS_ANGELES: Place & { tz: string } = {
  lat: 34.0522,
  lon: -118.2437,
  tz: 'America/Los_Angeles',
};
const VARDO: Place & { tz: string } = { lat: 70.37, lon: 31.11, tz: 'Europe/Oslo' };
const TROMSO: Place & { tz: string } = { lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' };
const REYKJAVIK: Place & { tz: string } = { lat: 64.1466, lon: -21.9426, tz: 'Atlantic/Reykjavik' };

const born = (
  wall: string,
  tz = 'Asia/Kuala_Lumpur',
  time_known: EntityBirth['time_known'] = 'exact',
  place?: Place,
): ProviderInput => ({
  occurred_at: '2026-11-25T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: zonedTimestamp(wall, tz),
    tz,
    time_known,
    ...(place && { location: { lat: place.lat, lon: place.lon } }),
  },
});
/** A birth at an instant in epoch milliseconds, written in the place's zone. */
const bornAt = (
  ms: number,
  p: Place & { tz: string },
  time_known: EntityBirth['time_known'] = 'exact',
) =>
  ({
    occurred_at: '2026-11-25T12:00:00+08:00',
    tz: p.tz,
    birth: {
      datetime: toOffsetTimestamp(ms, p.tz),
      tz: p.tz,
      time_known,
      location: { lat: p.lat, lon: p.lon },
    },
  }) satisfies ProviderInput;
const facts = (
  wall: string,
  o: ProviderOptions = {},
  tz?: string,
  place?: Place,
  k?: EntityBirth['time_known'],
) => hebrewFacts(born(wall, tz, k, place), { ...opts, ...o });
const dateOf = (p: HebrewPayload): HebrewDate => {
  if (isWithheld(p.date)) throw new Error('date withheld');
  return p.date;
};
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof ChartError) return e.code;
    throw e;
  }
  return undefined;
};
const jdnOfHebrew = (h: HebrewDate) => jdnFromHebrew(h.year, h.month, h.day);

describe('the payload', () => {
  it('2026-11-18 is 8 Kislev 5787, a leap year; keys in the order of SPEC 12.10, then labels', () => {
    const p = facts('2026-11-18T12:00');
    expect(Object.keys(p)).toEqual([
      'date',
      'omer',
      'angel',
      'library',
      'options',
      'pack',
      'labels',
    ]);
    expect(p.date).toEqual({ year: 5787, month: 'kislev', day: 8, leap: true });
    expect(p.omer).toBeNull();
    expect(p.angel).toBeNull();
    expect(p.library).toEqual({});
    expect(p.options).toEqual({ day_begins: 'midnight', angel_dating: 'none' });
    expect(p.pack).toEqual({
      pack: ref,
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'default',
    });
    expect(p.labels.months).toEqual({ kislev: { en: 'Kislev', he: 'כסלו' } });
    expect(p.labels.omer).toBeNull();
    expect(p.labels.angel).toBeNull();
  });

  it('the Omer: 16 Nisan 5786 is day 1 and 5 Sivan is day 49, with the pairing of the day (names only)', () => {
    expect(facts('2026-04-02T12:00').omer).toBeNull();
    const first = facts('2026-04-03T12:00');
    expect(first.omer).toBe(1);
    expect(first.labels.omer).toEqual({
      key: 'hesed-she-be-hesed',
      inner: { en: 'Hesed', he: 'חסד' },
      outer: { en: 'Hesed', he: 'חסד' },
    });
    const last = facts('2026-05-21T12:00');
    expect(last.omer).toBe(49);
    expect(last.labels.omer?.key).toBe('malkhut-she-be-malkhut');
    expect(facts('2026-05-22T12:00').omer).toBeNull();
    // day 12 = week 2, day 5: the inner sefirah of the fifth day, the outer one of the second week
    const d12 = facts('2026-04-14T12:00');
    expect(d12.omer).toBe(12);
    expect(d12.labels.omer).toMatchObject({ key: 'hod-she-be-gevurah' });
    // a leap year
    expect(facts('2027-04-23T12:00').omer).toBe(1);
    expect(facts('2027-06-10T12:00').omer).toBe(49);
  });

  it('every one of the 49 days names the inner sefirah of its column and the outer one of its week', () => {
    const inner = ['hesed', 'gevurah', 'tiferet', 'netzach', 'hod', 'yesod', 'malkhut'];
    const start = jdnOf({ y: 2026, m: 4, d: 3 });
    for (let n = 1; n <= 49; n++) {
      const c = civilOfJdn(start + n - 1);
      const p = facts(
        `${c.y}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}T12:00`,
      );
      const w = Math.ceil(n / 7);
      expect(p.omer).toBe(n);
      expect(p.labels.omer?.key).toBe(`${inner[n - 7 * (w - 1) - 1]}-she-be-${inner[w - 1]}`);
    }
  });

  it('the school quinaries and the options the person set: a value the person set wins over the school', () => {
    const q = facts('2026-11-18T12:00', { school: 'quinaries' }, 'UTC');
    expect(q.options).toEqual({ day_begins: 'midnight', angel_dating: 'quinaries' });
    expect(q.pack.school).toBe('quinaries');
    const none = facts('2026-11-18T12:00', { school: 'quinaries', angel_dating: 'none' }, 'UTC');
    expect(none.options.angel_dating).toBe('none');
    expect(none.angel).toBeNull();
    const sun = facts(
      '2026-11-18T12:00',
      { school: 'quinaries', day_begins: 'sunset' },
      'UTC',
      JERUSALEM,
    );
    expect(sun.options).toEqual({ day_begins: 'sunset', angel_dating: 'quinaries' });
  });

  it('the same payload for every time_known with midnight: only the civil date is read', () => {
    const base = JSON.stringify(hebrewFacts(born('2026-11-18T12:00', undefined, 'exact'), opts));
    for (const k of ['approximate', 'date_only', 'unknown'] as const)
      expect(JSON.stringify(hebrewFacts(born('2026-11-18T12:00', undefined, k), opts))).toBe(base);
  });

  it('is deterministic: byte-identical payload and Markdown in every locale; a stored payload renders without the pack', async () => {
    const i = born('1990-07-01T08:30', 'Asia/Kuala_Lumpur', 'exact', KUALA_LUMPUR);
    const o = { ...opts, day_begins: 'sunset', angel_dating: 'quinaries' } as const;
    const a = await hebrewProvider.compute(i, o);
    const b = await hebrewProvider.compute(i, o);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const l of ['zh-CN', 'zh-TW', 'en']) {
      expect(hebrewProvider.render(a, l)).toBe(hebrewProvider.render(b, l));
      expect(hebrewProvider.render(JSON.parse(JSON.stringify(a)), l)).toBe(
        hebrewProvider.render(a, l),
      );
    }
  });

  it('records what it used: the options, the pack and the libraries', () => {
    expect(facts('2026-11-18T12:00', {}, 'UTC').library).toEqual({});
    const sun = facts('2026-11-18T12:00', { day_begins: 'sunset' }, 'UTC', JERUSALEM);
    expect(sun.library).toEqual({ 'astronomy-engine': '2.1.19' });
    const q = facts('2026-11-18T12:00', { angel_dating: 'quinaries' }, 'UTC');
    expect(q.library).toEqual({
      [getEphemerisBackend().id]: getEphemerisBackend().version,
    });
    const both = facts(
      '2026-11-18T12:00',
      { day_begins: 'sunset', angel_dating: 'quinaries' },
      'UTC',
      JERUSALEM,
    );
    expect(both.library['astronomy-engine']).toBe('2.1.19');
    // a swapped-in backend is named with its version
    setEphemerisBackend({ ...getEphemerisBackend(), id: 'swisseph', version: '2.10.03' });
    const swiss = facts('2026-11-18T12:00', { angel_dating: 'quinaries' }, 'UTC');
    expect(swiss.library).toEqual({ swisseph: '2.10.03' });
    const swissSun = facts(
      '2026-11-18T12:00',
      { day_begins: 'sunset', angel_dating: 'quinaries' },
      'UTC',
      JERUSALEM,
    );
    expect(swissSun.library).toEqual({ 'astronomy-engine': '2.1.19', swisseph: '2.10.03' });
  });
});

describe('labels.year_months and labels.sefirot (SPEC 12.10, R-3b3)', () => {
  const pack = () => {
    const d = parseHebrewData(data).data;
    if (!d) throw new Error('the pack does not parse');
    return { months: d.months.default?.names ?? {}, sefirot: d.omer.default?.sefirot ?? [] };
  };
  const COMMON = [
    'tishri',
    'heshvan',
    'kislev',
    'tevet',
    'shevat',
    'adar',
    'nisan',
    'iyar',
    'sivan',
    'tammuz',
    'av',
    'elul',
  ];
  const LEAP = [...COMMON.slice(0, 5), 'adar-i', 'adar-ii', ...COMMON.slice(6)];
  const SEFIROT = ['hesed', 'gevurah', 'tiferet', 'netzach', 'hod', 'yesod', 'malkhut'];

  it('the keys of labels are months, omer, angel, year_months, sefirot, in that order', () => {
    expect(Object.keys(facts('2026-11-18T12:00').labels)).toEqual([
      'months',
      'omer',
      'angel',
      'year_months',
      'sefirot',
    ]);
  });
  it('a common year (5786, 2026-04-03): the 12 months in the order of the calendar, with adar, named by the pack; the month of the date is one of them', () => {
    const p = facts('2026-04-03T12:00');
    expect(dateOf(p)).toMatchObject({ year: 5786, leap: false });
    expect(p.labels.year_months.map((m) => m.key)).toEqual(COMMON);
    for (const m of p.labels.year_months) expect(m.name).toEqual(pack().months[m.key]);
    expect(p.labels.year_months[0]).toEqual({ key: 'tishri', name: { en: 'Tishri', he: 'תשרי' } });
    expect(p.labels.year_months.map((m) => m.key)).toContain(dateOf(p).month);
  });
  it('a leap year (5787, 2026-11-18): the 13 months, adar-i and adar-ii and no adar', () => {
    const p = facts('2026-11-18T12:00');
    expect(dateOf(p)).toMatchObject({ year: 5787, leap: true });
    expect(p.labels.year_months.map((m) => m.key)).toEqual(LEAP);
    expect(p.labels.year_months.some((m) => m.key === 'adar')).toBe(false);
    for (const m of p.labels.year_months) expect(m.name).toEqual(pack().months[m.key]);
    expect(p.labels.year_months.map((m) => m.key)).toContain(dateOf(p).month);
  });
  it('the seven sefirot, in the pack order, only on a day of the count; null outside it', () => {
    const p = facts('2026-04-03T12:00');
    expect(p.omer).toBe(1);
    expect(p.labels.sefirot?.map((s) => s.key)).toEqual(SEFIROT);
    expect(p.labels.sefirot).toEqual(pack().sefirot.map(({ key, name }) => ({ key, name })));
    expect(p.labels.sefirot?.[0]).toEqual({ key: 'hesed', name: { en: 'Hesed', he: 'חסד' } });
    expect(facts('2026-11-18T12:00').labels.sefirot).toBeNull(); // omer is null
    expect(facts('2026-04-02T12:00').labels.sefirot).toBeNull(); // the day before day 1
    expect(facts('2026-05-22T12:00').labels.sefirot).toBeNull(); // the day after day 49
    expect(facts('2026-05-21T12:00').labels.sefirot).toHaveLength(7);
  });
  it('the 49 pairings follow from the seven names: day n is sefirah ((n-1) mod 7)+1 she-be sefirah ceil(n/7)', () => {
    const start = jdnOf({ y: 2026, m: 4, d: 3 });
    for (let n = 1; n <= 49; n++) {
      const c = civilOfJdn(start + n - 1);
      const p = facts(
        `${c.y}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}T12:00`,
      );
      const s = (p.labels.sefirot ?? []).map((x) => x.key);
      expect(p.labels.omer?.key).toBe(`${s[(n - 1) % 7]}-she-be-${s[Math.ceil(n / 7) - 1]}`);
    }
  });
  it('is the same for every chart of the pack (a leap year with the count on 2027-04-23 has 13 months and the same seven names)', () => {
    const a = facts('2026-04-03T12:00');
    const b = facts('2027-04-23T12:00');
    expect(b.omer).toBe(1);
    expect(b.labels.year_months).toHaveLength(13);
    expect(b.labels.sefirot).toEqual(a.labels.sefirot);
  });
  it('is deterministic: the same bytes twice', () => {
    expect(JSON.stringify(facts('2026-04-03T12:00'))).toBe(
      JSON.stringify(facts('2026-04-03T12:00')),
    );
  });
  it('a date withheld (sunset, place withheld): no month list, no sefirot, nothing from the place; midnight keeps both lists', () => {
    const w = hebrewFacts(born('2026-04-03T20:00', JERUSALEM.tz, 'exact', JERUSALEM), {
      ...opts,
      day_begins: 'sunset',
      withhold_place: true,
    });
    expect(w.date).toEqual({ reason: 'place_withheld' });
    expect(w.labels.year_months).toEqual([]);
    expect(w.labels.sefirot).toBeNull();
    expect(JSON.stringify(w)).not.toContain('adar');
    const m = hebrewFacts(born('2026-04-03T20:00', JERUSALEM.tz, 'exact', JERUSALEM), {
      ...opts,
      withhold_place: true,
    });
    expect(m.labels.year_months).toHaveLength(12);
    expect(m.labels.sefirot).toHaveLength(7);
  });
  it('a stored payload from before the two lists (labels of three keys) still renders, to the same text, in every locale', () => {
    for (const wall of ['2026-04-03T12:00', '2026-11-18T12:00']) {
      const p = facts(wall, { angel_dating: 'quinaries' }, 'UTC');
      const old = JSON.parse(JSON.stringify(p)) as HebrewPayload;
      const labels = old.labels as Partial<HebrewPayload['labels']>;
      delete labels.year_months;
      delete labels.sefirot;
      expect(Object.keys(labels)).toEqual(['months', 'omer', 'angel']);
      for (const l of ['en', 'zh-CN', 'zh-TW']) {
        expect(hebrewProvider.render(old, l)).toBe(hebrewProvider.render(p, l));
        expect(hebrewVariables(old, l)).toEqual(hebrewVariables(p, l));
      }
    }
  });
});

describe("the civil date of a birth (contract 5.4): the date typed, in the birth's own zone", () => {
  // The entity form stores a `date_only` or `unknown` birth as local noon of the date typed. The UTC date would be a day
  // early east of UTC from 00:00 to 07:59 in +08:00, and a day late west of UTC from 16:00 to 23:59 in -08:00.
  const KL = 'Asia/Kuala_Lumpur';
  const LA = 'America/Los_Angeles';
  it.each([
    ['2026-11-18T00:00', KL],
    ['2026-11-18T00:30', KL],
    ['2026-11-18T07:59', KL],
    ['2026-11-18T12:00', KL],
    ['2026-11-18T23:59', KL],
    ['2026-11-18T00:00', LA],
    ['2026-11-18T12:00', LA],
    ['2026-11-18T16:00', LA],
    ['2026-11-18T23:30', LA],
  ])('%s in %s is 8 Kislev 5787, whatever the stored hour and time_known', (wall, tz) => {
    for (const k of ['date_only', 'unknown', 'exact', 'approximate'] as const)
      expect(dateOf(hebrewFacts(born(wall, tz, k), opts)), `${wall} ${tz} ${k}`).toEqual({
        year: 5787,
        month: 'kislev',
        day: 8,
        leap: true,
      });
  });

  it('is read in `birth.tz`, not in the offset the timestamp happens to be written with', () => {
    const p = hebrewFacts(
      {
        occurred_at: '2026-11-25T12:00:00+08:00',
        tz: 'UTC',
        birth: { datetime: '2026-11-17T20:00:00+00:00', tz: KL, time_known: 'exact' },
      },
      opts,
    );
    expect(dateOf(p).day).toBe(8); // 04:00 on the 18th in Kuala Lumpur
  });

  it('the sunset date reads the civil day in the birth zone too: 20:00 in Los Angeles is after the sunset of the 18th, not a UTC day', () => {
    // 2026-11-18 20:00 PST is 2026-11-19 04:00 UTC. The civil day is the 18th (8 Kislev); after the sunset it is 9 Kislev.
    // Reading the UTC date would give the 19th and 10 Kislev.
    const p = hebrewFacts(born('2026-11-18T20:00', LA, 'exact', LOS_ANGELES), {
      ...opts,
      day_begins: 'sunset',
    });
    expect(dateOf(p)).toMatchObject({ month: 'kislev', day: 9 });
    const east = hebrewFacts(born('2026-11-18T00:30', KL, 'exact', KUALA_LUMPUR), {
      ...opts,
      day_begins: 'sunset',
    });
    expect(dateOf(east)).toMatchObject({ month: 'kislev', day: 8 }); // 16:30 UTC on the 17th, before the sunset of the 18th
  });
});

describe('applicability', () => {
  const at = (time_known: EntityBirth['time_known']): EntityBirth => ({
    datetime: '1990-07-01T12:00:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known,
  });
  it('needs the birth: any time_known, no gender; the place only for sunset (checked in compute)', () => {
    expect(CHART_NEEDS.hebrew).toEqual({ time: 'date', gender: false, place: 'optional' });
    for (const k of ['exact', 'approximate', 'date_only', 'unknown'] as const)
      expect(chartApplicability('hebrew', { birth: at(k), gender: null })).toEqual({ ok: true });
    expect(chartApplicability('hebrew', { birth: null, gender: 'male' })).toMatchObject({
      ok: false,
      code: 'BIRTH_REQUIRED',
    });
  });
  it('is an entity provider that reads the birth', () => {
    expect(hebrewProvider.appliesTo).toEqual(['entity']);
    expect(hebrewProvider.requires).toEqual(['birth']);
    expect(hebrewProvider.version).toBe('1');
    expect(hebrewProvider.id).toBe('hebrew');
  });
});

describe('the sunset convention', () => {
  // Computed fixtures (the sun kernel `sunriseSunset`, upper limb with refraction), not published values.
  it('Jerusalem 2026-11-18: sunset about 16:38 local; 16:00 is 8 Kislev, 17:00 is 9 Kislev', () => {
    const civil = { y: 2026, m: 11, d: 18 };
    const s = sunsetEnding(civil, JERUSALEM.lat, JERUSALEM.lon, JERUSALEM.tz);
    expect(s).not.toBeNull();
    // the evidence step read 14:38:26 UT; the minute is held, not the second (coordinates of the city centre)
    expect(new Date(s ?? 0).toISOString().slice(11, 16)).toBe('14:38');
    const sun = { ...opts, day_begins: 'sunset' } as const;
    expect(
      dateOf(hebrewFacts(born('2026-11-18T16:00', JERUSALEM.tz, 'exact', JERUSALEM), sun)),
    ).toMatchObject({ month: 'kislev', day: 8 });
    expect(
      dateOf(hebrewFacts(born('2026-11-18T17:00', JERUSALEM.tz, 'exact', JERUSALEM), sun)),
    ).toMatchObject({ month: 'kislev', day: 9 });
    // and midnight does not move with the time of day
    expect(
      dateOf(hebrewFacts(born('2026-11-18T17:00', JERUSALEM.tz, 'exact', JERUSALEM), opts)),
    ).toMatchObject({ month: 'kislev', day: 8 });
  });

  it('the instant of the sunset counts as after it; the millisecond before is still the day (DST days and both hemispheres too)', () => {
    const LONDON = { lat: 51.5074, lon: -0.1278, tz: 'Europe/London' };
    const SYDNEY = { lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' };
    const cases: [Place & { tz: string }, number, number, number][] = [
      [JERUSALEM, 2026, 11, 18],
      [KUALA_LUMPUR, 2026, 11, 18],
      [LOS_ANGELES, 2026, 11, 18],
      [REYKJAVIK, 2026, 11, 18],
      [LONDON, 2026, 6, 15], // summer time: the sunset is after 21:00 local
      [LONDON, 2026, 3, 29], // the clocks go forward (a 23 hour day)
      [LONDON, 2026, 10, 25], // the clocks go back (a 25 hour day)
      [LOS_ANGELES, 2026, 3, 8],
      [SYDNEY, 2026, 10, 4], // the southern spring, the clocks go forward
    ];
    const sun = { ...opts, day_begins: 'sunset' } as const;
    for (const [place, y, m, d] of cases) {
      const s = sunsetEnding({ y, m, d }, place.lat, place.lon, place.tz);
      if (s === null) throw new Error('no sunset');
      const at = (ms: number) => jdnOfHebrew(dateOf(hebrewFacts(bornAt(ms, place), sun)));
      const day = jdnOfHebrew(hebrewFromCivil({ y, m, d })); // the civil date's own Hebrew date
      const label = `${place.tz} ${y}-${m}-${d}`;
      expect(at(s - 1), label).toBe(day);
      expect(at(s), label).toBe(day + 1);
      expect(at(s + 1), label).toBe(day + 1);
      expect(at(s - 8 * 3_600_000), label).toBe(day); // the afternoon of the same civil day
    }
  });

  it('Vardo 2026-11-19 (the Sun sets before clock noon; a noon window would miss it): 11:50:23 is 9 Kislev, 12:00:23 is 10 Kislev', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    const at = (wall: string) => dateOf(hebrewFacts(born(wall, VARDO.tz, 'exact', VARDO), sun));
    expect(at('2026-11-19T11:50:23')).toMatchObject({ month: 'kislev', day: 9 });
    expect(at('2026-11-19T12:00:23')).toMatchObject({ month: 'kislev', day: 10 });
    const s = sunsetEnding({ y: 2026, m: 11, d: 19 }, VARDO.lat, VARDO.lon, VARDO.tz);
    expect(new Date((s ?? 0) + 3_600_000).toISOString().slice(11, 16)).toBe('11:55'); // 11:55 local (UTC+1)
  });

  it('Reykjavik in June: the sunset after local midnight takes the date back before it (the third case)', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    const at = (wall: string) =>
      dateOf(hebrewFacts(born(wall, REYKJAVIK.tz, 'exact', REYKJAVIK), sun));
    // sunsets 2026-06-21 00:03:39 UT and 2026-06-22 00:03:50 UT; 2026-06-21 is 6 Tammuz 5786
    expect(at('2026-06-21T00:02')).toMatchObject({ month: 'tammuz', day: 5 });
    expect(at('2026-06-21T00:05')).toMatchObject({ month: 'tammuz', day: 6 });
    expect(at('2026-06-22T00:02')).toMatchObject({ month: 'tammuz', day: 6 });
    expect(at('2026-06-22T00:05')).toMatchObject({ month: 'tammuz', day: 7 });
    // a midnight window finds the evening before: the sunset that ends 06-21 is the one at 00:03 on 06-22, not 00:03 on 06-21
    const s21 = sunsetEnding({ y: 2026, m: 6, d: 21 }, REYKJAVIK.lat, REYKJAVIK.lon, REYKJAVIK.tz);
    expect(new Date(s21 ?? 0).toISOString().slice(0, 16)).toBe('2026-06-22T00:03');
  });

  it('the Hebrew day never goes back or jumps by two, and turns exactly once at each real sunset (Vardo, Reykjavik, Jerusalem)', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    const cases: [Place & { tz: string }, string, number][] = [
      [VARDO, '2026-11-08T00:00', 12], // the days before the polar night, every one with a sunset
      [REYKJAVIK, '2026-06-17T00:00', 9],
      [JERUSALEM, '2026-11-10T00:00', 10],
    ];
    for (const [place, from, days] of cases) {
      const t0 = epochMs(zonedTimestamp(from, place.tz));
      const step = 10 * 60_000;
      const n = days * 144;
      let prev: number | null = null;
      let turns = 0;
      for (let i = 0; i < n; i++) {
        const j = jdnOfHebrew(dateOf(hebrewFacts(bornAt(t0 + i * step, place), sun)));
        if (prev !== null) {
          expect(j - prev, `${place.tz} step ${i}`).toBeGreaterThanOrEqual(0);
          expect(j - prev, `${place.tz} step ${i}`).toBeLessThanOrEqual(1);
          turns += j - prev;
        }
        prev = j;
      }
      // the sunsets inside the window: one per solar day, found by the kernel on the civil days around it
      const first = jdnOf({
        y: Number(from.slice(0, 4)),
        m: Number(from.slice(5, 7)),
        d: Number(from.slice(8, 10)),
      });
      let expected = 0;
      for (let k = -1; k <= days + 1; k++) {
        const s = sunsetEnding(civilOfJdn(first + k), place.lat, place.lon, place.tz);
        if (s !== null && s > t0 && s <= t0 + (n - 1) * step) expected++;
      }
      expect(turns, place.tz).toBe(expected);
      expect(turns).toBeGreaterThanOrEqual(days - 1);
    }
  }, 120_000);

  it('Tromso: no sunset in the midnight sun or the polar night is SUNSET_UNAVAILABLE, never the midnight date; a day with a sunset works', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    const tromso = (wall: string, o: ProviderOptions = sun) =>
      hebrewFacts(born(wall, TROMSO.tz, 'exact', TROMSO), o);
    expect(code(() => tromso('2026-06-21T12:00'))).toBe('SUNSET_UNAVAILABLE');
    expect(code(() => tromso('2026-12-21T12:00'))).toBe('SUNSET_UNAVAILABLE');
    expect(code(() => tromso('2026-12-21T12:00', opts))).toBeUndefined(); // midnight reads no place
    expect(dateOf(tromso('2026-11-18T12:00'))).toMatchObject({ month: 'kislev' });
    // a day whose neighbour has none is refused too: the first day of the polar night after a day with a sunset
    let refusedAfterSunset = 0;
    for (let d = 15; d <= 30; d++) {
      const wall = `2026-11-${d}T12:00`;
      const c = { y: 2026, m: 11, d };
      const own = sunsetEnding(c, TROMSO.lat, TROMSO.lon, TROMSO.tz);
      const before = sunsetEnding({ y: 2026, m: 11, d: d - 1 }, TROMSO.lat, TROMSO.lon, TROMSO.tz);
      const expected = own === null || before === null ? 'SUNSET_UNAVAILABLE' : undefined;
      expect(
        code(() => tromso(wall)),
        wall,
      ).toBe(expected);
      if (expected && before !== null) refusedAfterSunset++;
    }
    expect(refusedAfterSunset).toBeGreaterThan(0);
  });

  it('sunset needs the birth place and a time of day', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    expect(code(() => hebrewFacts(born('2026-11-18T12:00'), sun))).toBe('LONGITUDE_REQUIRED');
    expect(
      code(() =>
        hebrewFacts(
          {
            ...born('2026-11-18T12:00'),
            birth: {
              datetime: zonedTimestamp('2026-11-18T12:00', 'UTC'),
              tz: 'UTC',
              time_known: 'exact',
              location: { name: 'Somewhere' },
            },
          },
          sun,
        ),
      ),
    ).toBe('LONGITUDE_REQUIRED');
    for (const k of ['date_only', 'unknown'] as const)
      expect(
        code(() => hebrewFacts(born('2026-11-18T12:00', JERUSALEM.tz, k, JERUSALEM), sun)),
        k,
      ).toBe('BIRTH_TIME_UNKNOWN');
    // an approximate time is computed (the server flags it)
    expect(
      code(() =>
        hebrewFacts(born('2026-11-18T12:00', JERUSALEM.tz, 'approximate', JERUSALEM), sun),
      ),
    ).toBeUndefined();
    // midnight needs neither
    expect(
      code(() => hebrewFacts(born('2026-11-18T12:00', JERUSALEM.tz, 'unknown'), opts)),
    ).toBeUndefined();
  });

  it('the years 1000 to 3000 for the sunset: 3001 is DATE_OUT_OF_RANGE, while midnight goes on to 9999', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    expect(
      code(() => hebrewFacts(born('3000-12-30T12:00', JERUSALEM.tz, 'exact', JERUSALEM), sun)),
    ).toBeUndefined();
    expect(
      code(() => hebrewFacts(born('3001-01-02T12:00', JERUSALEM.tz, 'exact', JERUSALEM), sun)),
    ).toBe('DATE_OUT_OF_RANGE');
    expect(
      code(() => hebrewFacts(born('9999-12-31T12:00', JERUSALEM.tz, 'exact', JERUSALEM), opts)),
    ).toBeUndefined();
    expect(
      code(() => hebrewFacts(born('1583-01-02T12:00', JERUSALEM.tz, 'exact', JERUSALEM), sun)),
    ).toBeUndefined();
  });
});

describe('the place gate (SPEC 12.10 egress)', () => {
  const withheld = (wall: string, o: ProviderOptions, place?: Place, tz?: string) =>
    hebrewFacts(born(wall, tz ?? JERUSALEM.tz, 'exact', place ?? JERUSALEM), {
      ...opts,
      withhold_place: true,
      ...o,
    });
  it('with sunset the date and the omer are omitted with the reason, never the midnight date', () => {
    const p = withheld('2026-04-03T20:00', { day_begins: 'sunset' });
    expect(p.date).toEqual({ reason: 'place_withheld' });
    expect(p.omer).toEqual({ reason: 'place_withheld' });
    expect(p.labels.months).toEqual({});
    expect(p.labels.omer).toBeNull();
    const text = hebrewProvider.render(p, 'en');
    expect(text).toContain('Not shown');
    expect(text).toContain('birth place');
    expect(text).not.toMatch(/Nisan/);
    expect(text).not.toMatch(/5786/);
    expect(hebrewVariables(p, 'zh-CN').date).toContain('未列出');
    expect(hebrewVariables(p, 'zh-TW').omer).toContain('未列出');
    expect(text.endsWith(FOOTER)).toBe(true);
  });
  it('with midnight nothing changes: the same payload and the same text with and without the flag', () => {
    const a = hebrewFacts(born('2026-04-03T20:00', JERUSALEM.tz, 'exact', JERUSALEM), opts);
    const b = withheld('2026-04-03T20:00', {});
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(hebrewProvider.render(b, 'en')).toBe(hebrewProvider.render(a, 'en'));
  });
  it('the angel depends on the instant, not the place: it stays', () => {
    const p = withheld('2026-11-18T12:00', { day_begins: 'sunset', angel_dating: 'quinaries' });
    expect(p.angel).toMatchObject({ index: expect.any(Number) });
    expect(p.labels.angel).not.toBeNull();
  });
  it('does not compute the sunset, so a polar day is not betrayed by a typed state', () => {
    expect(
      code(() => withheld('2026-06-21T12:00', { day_begins: 'sunset' }, TROMSO, TROMSO.tz)),
    ).toBeUndefined();
    expect(
      isWithheld(withheld('2026-06-21T12:00', { day_begins: 'sunset' }, TROMSO, TROMSO.tz).date),
    ).toBe(true);
  });
  it('still asks for what the chart needs: a place, and a time of day', () => {
    expect(
      code(() =>
        hebrewFacts(born('2026-11-18T12:00'), {
          ...opts,
          withhold_place: true,
          day_begins: 'sunset',
        }),
      ),
    ).toBe('LONGITUDE_REQUIRED');
    expect(
      code(() =>
        hebrewFacts(born('2026-11-18T12:00', 'UTC', 'date_only', JERUSALEM), {
          ...opts,
          withhold_place: true,
          day_begins: 'sunset',
        }),
      ),
    ).toBe('BIRTH_TIME_UNKNOWN');
  });
});

describe("the dating of a name: the pack's reading `quinaries` (the Sun's tropical longitude in 5 degree arcs from 0 degrees Aries)", () => {
  // Computed with astronomy-engine 2.1.19 (apparent tropical longitude of date): 1.873 degrees on 2026-03-22 12:00 UT,
  // 22.590 on 2026-04-12 12:00 UT, 236.158 on 2026-11-18 12:00 UT. Not published values.
  const q = (
    wall: string,
    tz = 'UTC',
    k: EntityBirth['time_known'] = 'exact',
    o: ProviderOptions = {},
  ) => hebrewFacts(born(wall, tz, k), { ...opts, angel_dating: 'quinaries', ...o });
  it('quinary 1 on 2026-03-22 (Vehuiah), 5 on 2026-04-12, 48 on 2026-11-18 (Mihael), with the names of the row', () => {
    const a = q('2026-03-22T12:00');
    expect(a.angel).toEqual({ index: 1, key: 'vehuiah' });
    expect(a.labels.angel).toEqual({ root: 'והו', suffix: 'יה', latin: 'Vehuiah' });
    expect(q('2026-04-12T12:00').angel).toMatchObject({ index: 5 });
    const m = q('2026-11-18T12:00');
    expect(m.angel).toEqual({ index: 48, key: 'mihael' });
    expect(m.labels.angel).toEqual({ root: 'מיה', suffix: 'אל', latin: 'Mihael' });
  });
  it('an approximate time is dated by its instant', () => {
    expect(q('2026-11-18T12:00', 'UTC', 'approximate').angel).toEqual({ index: 48, key: 'mihael' });
  });
  it('a date-only birth is named only when the whole civil day has one name, else time_needed (about 1 day in 5)', () => {
    let needed = 0;
    for (let jdn = jdnOf({ y: 2026, m: 1, d: 1 }); jdn <= jdnOf({ y: 2026, m: 12, d: 31 }); jdn++) {
      const c = civilOfJdn(jdn);
      const day = `${c.y}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}`;
      const a = q(`${day}T12:00`, 'UTC', 'date_only').angel;
      const exact = [0, 6, 12, 18, 24 - 1 / 60].map(
        (h) =>
          q(
            `${day}T${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`,
            'UTC',
            'exact',
          ).angel,
      );
      const indexes = new Set(exact.map((x) => (x && 'index' in x ? x.index : null)));
      if (a && a.index === null) {
        needed++;
        expect(a).toEqual({ index: null, key: null, reason: 'time_needed' });
        expect(indexes.size, day).toBeGreaterThan(1); // the day really holds a boundary (the sample spans it)
      } else {
        expect(indexes.size, day).toBe(1);
        expect([...indexes][0], day).toBe(a?.index);
      }
    }
    expect(needed).toBe(72); // 72 of the 365 civil days of 2026 hold a boundary (the evidence step's count)
    // 'unknown' behaves like 'date_only'
    expect(q('2026-03-20T12:00', 'UTC', 'unknown').angel).toEqual({
      index: null,
      key: null,
      reason: 'time_needed',
    }); // the equinox: 72 to 1
    expect(q('2026-11-18T12:00', 'UTC', 'unknown').angel).toMatchObject({ index: 48 });
  });
  it('the boundary of the year: the Sun passes 0 degrees Aries inside 2026-03-20 (UT), so 72 and 1 share that day', () => {
    const before = q('2026-03-20T00:00').angel;
    const after = q('2026-03-20T23:59').angel;
    expect(before).toMatchObject({ index: 72 });
    expect(after).toMatchObject({ index: 1 });
  });
  it("the civil day is the birth zone's: Kuala Lumpur midnight to midnight, not the UTC day", () => {
    // 2026-11-18T00:00 +08:00 is 2026-11-17T16:00 UT; both ends of the zone's day are in quinary 48
    expect(q('2026-11-18T12:00', 'Asia/Kuala_Lumpur', 'date_only').angel).toMatchObject({
      index: 48,
    });
    expect(q('2026-11-18T00:00', 'Asia/Kuala_Lumpur', 'exact').angel).toMatchObject({ index: 48 });
  });
  it('reads the sky: 1000 to 3000 only, else DATE_OUT_OF_RANGE; an ephemeris that cannot place the Sun is EPHEMERIS_UNAVAILABLE', () => {
    expect(code(() => q('3001-06-01T12:00'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => q('3000-06-01T12:00'))).toBeUndefined();
    expect(code(() => q('1582-10-15T12:00'))).toBeUndefined();
    const broken: EphemerisBackend = {
      ...getEphemerisBackend(),
      body: () => ({ ok: false, reason: 'error' }),
    };
    setEphemerisBackend(broken);
    expect(code(() => q('2026-11-18T12:00'))).toBe('EPHEMERIS_UNAVAILABLE');
    expect(code(() => hebrewFacts(born('2026-11-18T12:00'), opts))).toBeUndefined(); // midnight and no dating read no sky
  });
  it('the index is the identity: the roots that occur twice are different rows', () => {
    const parsed = parseHebrewData(data).data;
    const rows = parsed?.angels.default?.angels ?? [];
    for (const [a, b] of [
      [1, 49],
      [11, 17],
      [14, 55],
    ] as const)
      expect(rows[a - 1]?.root).toBe(rows[b - 1]?.root);
    expect(new Set(rows.map((r) => r.key)).size).toBe(72);
  });
});

describe('options', () => {
  it('OPTION_INVALID for a value that is not a choice; SCHOOL_UNKNOWN for a school the pack lacks', () => {
    for (const day_begins of [
      'nightfall',
      'noon',
      '',
      'SUNSET',
      null,
    ] as unknown as ProviderOptions['day_begins'][])
      expect(
        code(() => facts('2026-11-18T12:00', { day_begins })),
        String(day_begins),
      ).toBe('OPTION_INVALID');
    for (const angel_dating of [
      'reuchlin',
      'blocks',
      '',
    ] as unknown as ProviderOptions['angel_dating'][])
      expect(
        code(() => facts('2026-11-18T12:00', { angel_dating })),
        String(angel_dating),
      ).toBe('OPTION_INVALID');
    expect(code(() => facts('2026-11-18T12:00', { school: 'nope' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(() => facts('2026-11-18T12:00', { school: 'constructor' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(() => facts('2026-11-18T12:00', { school: 'quinaries' }, 'UTC'))).toBeUndefined();
  });
  it("resolves the school, then the person's value over it", () => {
    const d = parseHebrewData(data).data;
    expect(d).not.toBeNull();
    if (!d) return;
    expect(resolveHebrewOptions(d, {})).toMatchObject({
      day_begins: 'midnight',
      angel_dating: 'none',
    });
    expect(resolveHebrewOptions(d, { school: 'quinaries' })).toMatchObject({
      angel_dating: 'quinaries',
    });
    expect(resolveHebrewOptions(d, { school: 'quinaries', angel_dating: 'none' })).toMatchObject({
      angel_dating: 'none',
    });
    expect(resolveHebrewOptions(d, { day_begins: 'sunset' })).toMatchObject({
      day_begins: 'sunset',
      school: { id: 'default' },
    });
  });
});

describe('typed errors, one per code', () => {
  it('BIRTH_REQUIRED', () => {
    expect(
      code(() => hebrewFacts({ occurred_at: '2026-11-25T12:00:00+08:00', tz: 'UTC' }, opts)),
    ).toBe('BIRTH_REQUIRED');
    expect(
      code(() =>
        hebrewFacts({ occurred_at: '2026-11-25T12:00:00+08:00', tz: 'UTC', birth: null }, opts),
      ),
    ).toBe('BIRTH_REQUIRED');
  });
  it('BIRTH_TIME_UNKNOWN, LONGITUDE_REQUIRED and SUNSET_UNAVAILABLE come from sunset only', () => {
    const sun = { ...opts, day_begins: 'sunset' } as const;
    expect(
      code(() => hebrewFacts(born('2026-11-18T12:00', 'UTC', 'date_only', JERUSALEM), sun)),
    ).toBe('BIRTH_TIME_UNKNOWN');
    expect(code(() => hebrewFacts(born('2026-11-18T12:00', 'UTC', 'exact'), sun))).toBe(
      'LONGITUDE_REQUIRED',
    );
    expect(code(() => hebrewFacts(born('2026-06-21T12:00', TROMSO.tz, 'exact', TROMSO), sun))).toBe(
      'SUNSET_UNAVAILABLE',
    );
    expect(
      code(() => facts('2026-11-18T12:00', {}, 'UTC', undefined, 'date_only')),
    ).toBeUndefined();
  });
  it('DATE_OUT_OF_RANGE: before 1582-10-15 and after 9999-12-31, in the birth zone', () => {
    expect(code(() => facts('1582-10-14T12:00'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => facts('1500-01-01T12:00'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => facts('1582-10-15T12:00'))).toBeUndefined();
    expect(code(() => facts('9999-12-31T12:00'))).toBeUndefined();
    // 9999-12-31 at 23:59 in Los Angeles is already 10000-01-01 in UTC and is still in range
    expect(code(() => facts('9999-12-31T23:59', {}, 'America/Los_Angeles'))).toBeUndefined();
    // 1582-10-15 at 00:30 in Kuala Lumpur is 1582-10-14 in UTC and is in range
    expect(code(() => facts('1582-10-15T00:30'))).toBeUndefined();
  });
  it('OPTION_INVALID and SCHOOL_UNKNOWN (see options)', () => {
    expect(code(() => facts('2026-11-18T12:00', { day_begins: 'nightfall' as 'sunset' }))).toBe(
      'OPTION_INVALID',
    );
    expect(code(() => facts('2026-11-18T12:00', { school: 'nope' }))).toBe('SCHOOL_UNKNOWN');
  });
  it("CHART_DATA_INVALID: no pack, another adapter's data, an invalid pack", () => {
    const i = born('2026-11-18T12:00');
    expect(code(() => hebrewFacts(i, {}))).toBe('CHART_DATA_INVALID');
    expect(code(() => hebrewFacts(i, { chart_data: { './other.yaml': {} } }))).toBe(
      'CHART_DATA_INVALID',
    );
    const bad = structuredClone(data);
    const omer = Object.keys(bad).find((k) => k.endsWith('omer.yaml')) ?? '';
    delete bad[omer];
    expect(code(() => hebrewFacts(i, { chart_data: bad }))).toBe('CHART_DATA_INVALID');
  });
  it('EPHEMERIS_UNAVAILABLE (see the dating of a name)', () => {
    setEphemerisBackend({ ...getEphemerisBackend(), body: () => ({ ok: false, reason: 'error' }) });
    expect(code(() => facts('2026-11-18T12:00', { angel_dating: 'quinaries' }))).toBe(
      'EPHEMERIS_UNAVAILABLE',
    );
  });
});

describe('the cache key', () => {
  const i = born('2026-11-18T12:00', JERUSALEM.tz, 'exact', JERUSALEM);
  const key = (o: ProviderOptions, input = i) => hebrewProvider.cacheKey(input, o);
  it('carries the id, version, birth, pack and every option', () => {
    const base = key(opts);
    expect(base).toContain('hebrew');
    expect(base).toContain(ref);
    expect(key({ ...opts })).toBe(base);
    for (const [name, change] of [
      ['day_begins', { day_begins: 'sunset' }],
      ['angel_dating', { angel_dating: 'quinaries' }],
      ['school', { school: 'quinaries' }],
      ['chart_pack', { chart_pack: 'hebrew-default@1.0.1' }],
    ] as const)
      expect(key({ ...opts, ...change }), name).not.toBe(base);
    expect(key(opts, born('2026-11-19T12:00', JERUSALEM.tz, 'exact', JERUSALEM))).not.toBe(base);
    expect(key(opts, born('2026-11-18T12:00', JERUSALEM.tz, 'approximate', JERUSALEM))).not.toBe(
      base,
    );
    expect(key({})).not.toBe(base); // no pack
    // a value that the school would set but the person did not is still a different key (the school is in the key)
    expect(key({ ...opts, school: 'quinaries' })).not.toBe(
      key({ ...opts, angel_dating: 'quinaries' }),
    );
  });
  it('the place counts for sunset and for nothing else', () => {
    const elsewhere = born('2026-11-18T12:00', JERUSALEM.tz, 'exact', {
      lat: 32.0853,
      lon: 34.7818,
    });
    expect(key(opts, elsewhere)).toBe(key(opts));
    const sun = { ...opts, day_begins: 'sunset' } as const;
    expect(key(sun, elsewhere)).not.toBe(key(sun));
    expect(key({ ...sun, withhold_place: true })).not.toBe(key(sun));
    expect(key({ ...opts, withhold_place: true })).toBe(key(opts)); // midnight: the place gate changes nothing
    expect(key(sun, born('2026-11-18T12:00', JERUSALEM.tz, 'exact'))).not.toBe(key(sun)); // no place
  });
  it('the ephemeris backend counts for a dated name and for nothing else', () => {
    const dated = { ...opts, angel_dating: 'quinaries' } as const;
    const before = [key(dated), key(opts)];
    setEphemerisBackend({ ...getEphemerisBackend(), id: 'swisseph', version: '9.9.9' });
    expect(key(dated)).not.toBe(before[0]);
    expect(key(opts)).toBe(before[1]);
  });
  it("changes when the data of the pack changes, never throws, and ignores another adapter's data", () => {
    const edited = structuredClone(data) as Record<
      string,
      {
        tables?: {
          default?: {
            names?: Record<string, unknown>;
            months?: Record<string, { name: { en: string } }>;
          };
        };
      }
    >;
    const f = Object.keys(edited).find((k) => k.endsWith('months.yaml')) ?? '';
    const m = edited[f]?.tables?.default?.months?.kislev;
    if (m) m.name.en = 'Kislev2';
    expect(key({ chart_data: edited, chart_pack: ref })).not.toBe(key(opts));
    expect(() => key({ chart_data: { './months.yaml': { tables: {} } } })).not.toThrow();
    expect(() =>
      key({ ...opts, school: 'nope', day_begins: 'nightfall' as 'sunset' }),
    ).not.toThrow();
    expect(key({ chart_data: { './aspects.yaml': { aspects: [] } } })).toBe(key({}));
  });
});

describe('two packs of one adapter coexist and the chosen one wins', () => {
  it('the data of the pack passed in the call decides the names', () => {
    const mine = structuredClone(data) as Record<
      string,
      { tables?: { default?: { months?: Record<string, { name: { en: string } }> } } }
    >;
    const f = Object.keys(mine).find((k) => k.endsWith('months.yaml')) ?? '';
    const k = mine[f]?.tables?.default?.months?.kislev;
    if (k) k.name.en = 'Chislev';
    const a = hebrewFacts(born('2026-11-18T12:00'), opts);
    const b = hebrewFacts(born('2026-11-18T12:00'), {
      chart_data: mine,
      chart_pack: 'my-hebrew@1.0.0',
    });
    expect(a.date).toEqual(b.date);
    expect(a.pack.pack).toBe(ref);
    expect(b.pack.pack).toBe('my-hebrew@1.0.0');
    expect(b.pack.hash).not.toBe(a.pack.hash);
    expect(renderHebrewBody(a, 'en')).toContain('8 Kislev (כסלו) 5787');
    expect(renderHebrewBody(b, 'en')).toContain('8 Chislev (כסלו) 5787');
  });
});

describe('the render', () => {
  let p: HebrewPayload;
  beforeAll(() => {
    p = facts('2026-04-14T12:00');
  });
  it('has the sections date, omer and angel, says what the day begins at, and ends with the exact footer', () => {
    const text = hebrewProvider.render(p, 'en');
    for (const h of ['### Hebrew date', '### Omer count', '### The 72 names'])
      expect(text).toContain(h);
    expect(text).toContain('27 Nisan (ניסן) 5786');
    expect(text).toContain('The year 5786 is a common year (12 months)');
    expect(text).toContain('The day begins at civil midnight');
    expect(text).toContain('Day 12 of 49 of the count');
    expect(text).toContain('Hod she-be-Gevurah (הוד שבגבורה)');
    expect(text).toContain('Not dated: no dating convention is chosen');
    expect(text.endsWith(FOOTER)).toBe(true);
    expect(text.split(FOOTER).length).toBe(2);
    for (const l of ['zh-CN', 'zh-TW'])
      expect(hebrewProvider.render(p, l).endsWith(FOOTER)).toBe(true);
    expect(hebrewProvider.render(p, 'zh-CN')).toContain('希伯来历日期');
    expect(hebrewProvider.render(p, 'zh-TW')).toContain('希伯來曆日期');
    expect(hebrewProvider.render(p, 'zh-CN')).toContain('计数第 12 天（共 49 天）');
  });
  it('a leap year, outside the count, and the sunset wording', () => {
    const q = facts('2026-11-18T12:00', { day_begins: 'sunset' }, JERUSALEM.tz, JERUSALEM);
    const text = hebrewProvider.render(q, 'en');
    expect(text).toContain('The year 5787 is a leap year (13 months)');
    expect(text).toContain('The day begins at sunset at the birth place');
    expect(text).toContain("the Sun's upper limb at the horizon, with refraction");
    expect(text).toContain('Not in the count (the count runs from 16 Nisan to 5 Sivan)');
    expect(hebrewProvider.render(q, 'zh-CN')).toContain('日落');
  });
  it('the dated name: the Hebrew letters, the Latin spelling and the label of the reading', () => {
    const a = facts('2026-11-18T12:00', { angel_dating: 'quinaries' }, 'UTC');
    const en = hebrewProvider.render(a, 'en');
    expect(en).toContain('Name 48 of 72: מיהאל (Mihael)');
    expect(en).toContain("the pack's own reading");
    expect(en).toContain('not a source');
    expect(hebrewProvider.render(a, 'zh-CN')).toContain('第 48 名（共 72 名）：מיהאל（Mihael）');
    const needed = facts(
      '2026-03-20T12:00',
      { angel_dating: 'quinaries' },
      'UTC',
      undefined,
      'date_only',
    );
    expect(hebrewProvider.render(needed, 'en')).toContain(
      'Not named: the name changes within this civil day, so the time of birth is needed',
    );
    expect(hebrewProvider.render(needed, 'zh-TW')).toContain('需要出生時間');
  });
  it('the prompt variables are the three sections, without a footer', () => {
    const v = hebrewVariables(p, 'en');
    expect(Object.keys(v)).toEqual(['date', 'omer', 'angel']);
    for (const s of Object.values(v)) expect(s).not.toContain('Computed by');
    expect(renderHebrewBody(p, 'en')).toBe(
      `${Object.values(v).join('\n\n')}\n\nPack: ${ref} (${p.pack.hash}); School: default`,
    );
  });
  it('writes a stored payload as one plain line: no break or pipe from a hostile name', () => {
    const q = structuredClone(p);
    q.labels.months = { nisan: 'A|B\nC' };
    const text = hebrewProvider.render(q, 'en');
    expect(text).toContain('A/B C');
    expect(text).not.toContain('A|B');
  });
  it('renders a payload whose labels are missing without throwing (an older stored one)', () => {
    const q = structuredClone(p) as unknown as { labels: Partial<HebrewPayload['labels']> };
    q.labels = {};
    expect(() => hebrewProvider.render(q as unknown as HebrewPayload, 'en')).not.toThrow();
  });
});

describe('P2: nothing says what a date, a day of the count or a name means', () => {
  const sunDates: [string, string, Place | undefined][] = [
    ['2026-04-14T12:00', KUALA_LUMPUR.tz, KUALA_LUMPUR],
    ['2026-11-18T18:00', JERUSALEM.tz, JERUSALEM],
  ];
  it('every render string in en, zh-CN and zh-TW has no second person, prediction or value word', () => {
    const payloads: HebrewPayload[] = [];
    for (const d of [
      '1582-10-15',
      '2000-01-01',
      '2024-02-29',
      '2026-04-03',
      '2026-04-14',
      '2026-05-21',
      '2026-11-18',
      '9999-12-31',
    ])
      payloads.push(facts(`${d}T12:00`, {}, 'UTC'));
    for (const [wall, tz, place] of sunDates) {
      payloads.push(facts(wall, { day_begins: 'sunset', angel_dating: 'quinaries' }, tz, place));
      payloads.push(
        hebrewFacts(born(wall, tz, 'exact', place), {
          ...opts,
          day_begins: 'sunset',
          withhold_place: true,
        }),
      );
    }
    payloads.push(facts('2026-11-18T12:00', { angel_dating: 'quinaries' }, 'UTC'));
    payloads.push(
      facts('2026-03-20T12:00', { angel_dating: 'quinaries' }, 'UTC', undefined, 'date_only'),
    );
    for (const payload of payloads)
      for (const l of ['en', 'zh-CN', 'zh-TW']) {
        const text = hebrewProvider.render(payload, l);
        expect(p2Findings(text, l), l + text).toEqual([]);
        for (const v of Object.values(hebrewVariables(payload, l)))
          expect(p2Findings(v, l)).toEqual([]);
      }
  });

  it('every text of the built-in pack (names, sources, descriptions) passes the same word lists', () => {
    const texts: { text: string; locale: string }[] = [];
    const walk = (v: unknown, locale: string) => {
      if (typeof v === 'string') texts.push({ text: v, locale });
      else if (Array.isArray(v)) for (const x of v) walk(x, locale);
      else if (typeof v === 'object' && v !== null)
        for (const [k, x] of Object.entries(v)) walk(x, /^zh/i.test(k) ? 'zh-CN' : locale);
    };
    for (const doc of Object.values(data)) walk(doc, 'en');
    expect(texts.length).toBeGreaterThan(100);
    for (const t of texts) expect(p2Findings(t.text, t.locale), t.text).toEqual([]);
  });
});

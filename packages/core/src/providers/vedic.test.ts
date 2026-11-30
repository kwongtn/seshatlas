// The Vedic provider (SPEC §12.13, MM.5a). The Swiss backend lives in apps/server, so core tests run on a scripted stand-in that
// gives the probe sky of the status file (1990-01-15 06:30 UT, the Lahiri zodiac, `computed, not a published value`); the
// server phase pins the same chart on Swiss. The sun kernel is astronomy-engine, which core reaches, so the Vedic day of the
// probe is computed here. Every fixture that is not hand-worked says so in the name of its test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { epochMs } from '../time.js';
import { ChartError, chartApplicability } from './chart.js';
import { parseVedicData } from './chart-data-vedic.js';
import { type EphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { vedicProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import {
  resolveVedicOptions,
  VEDIC,
  type VedicPayload,
  vedicFacts,
  vedicKeyParts,
} from './vedic.js';
import {
  birthOf,
  PROBE_ASC,
  PROBE_MS,
  probeBackend,
  probeInput,
  vedicFiles,
} from './vedic-test-util.js';

afterEach(() => setEphemerisBackend(null));

let files: Record<string, Record<string, unknown>>;
beforeAll(() => {
  files = vedicFiles();
});
const REF = 'vedic-default@1.0.0';
const opts = (extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: files,
  chart_pack: REF,
  ...extra,
});
const probe = (extra: ProviderOptions = {}, input: ProviderInput = probeInput()) => {
  setEphemerisBackend(probeBackend());
  return vedicFacts(input, opts(extra));
};
const noPlace = () => probeInput(birthOf({ location: undefined }));
const near = (utc: string, want: string, tol = 2000) =>
  expect(Math.abs(epochMs(utc) - epochMs(want)), `${utc} vs ${want}`).toBeLessThanOrEqual(tol);
const code = (input: ProviderInput, o: ProviderOptions = opts()) => {
  try {
    vedicFacts(input, o);
  } catch (e) {
    if (e instanceof ChartError) return e.code;
    throw e;
  }
  return 'ok';
};

describe('the probe chart of the status file (1990-01-15 06:30 UT at Ayodhya, Lahiri; computed, not a published value)', () => {
  it('has the keys of SPEC 12.13 in order, then the approximate-time flag and last the labels', () => {
    expect(Object.keys(probe())).toEqual([
      'grahas',
      'lagna',
      'houses',
      'dasha',
      'panchang',
      'library',
      'options',
      'pack',
      'approximate_time',
      'labels',
    ]);
    expect(Object.keys(probe().grahas[0] ?? {})).toEqual([
      'body',
      'longitude',
      'rashi',
      'degree',
      'nakshatra',
      'pada',
      'nakshatra_lord',
      'retrograde',
      'house',
      'dignity',
    ]);
    expect(Object.keys(probe().dasha)).toEqual([
      'system',
      'year_length',
      'birth_lord',
      'balance',
      'levels',
      'periods',
      'running',
    ]);
  });

  // the table of status 7.4: rashi, degree, nakshatra, pada, retrograde, whole-sign house, equal house, dignity
  const table: [string, string, number, string, number, boolean, number, number, string | null][] =
    [
      ['sun', 'makara', 1.1235, 'uttara-ashadha', 2, false, 10, 9, null],
      ['moon', 'simha', 20.9094, 'purva-phalguni', 3, false, 5, 5, null],
      ['mars', 'vrischika', 26.0245, 'jyeshtha', 3, false, 8, 8, 'own'],
      ['mercury', 'dhanu', 17.7921, 'purva-ashadha', 2, true, 9, 9, null],
      ['jupiter', 'mithuna', 9.6715, 'ardra', 1, true, 3, 3, null],
      ['venus', 'makara', 7.1001, 'uttara-ashadha', 4, true, 10, 9, null],
      ['saturn', 'dhanu', 23.566, 'purva-ashadha', 4, false, 9, 9, null],
      ['rahu', 'makara', 22.8512, 'shravana', 4, false, 10, 10, null],
      ['ketu', 'karka', 22.8512, 'ashlesha', 2, false, 4, 4, null],
    ];
  it('gives the nine rows of the table: rashi, degree, nakshatra, pada, retrograde, whole-sign house and dignity name (true node)', () => {
    const p = probe();
    expect(p.grahas.map((g) => g.body)).toEqual(table.map((r) => r[0]));
    for (const [i, [body, rashi, degree, nak, pada, retro, house, , dignity]] of table.entries()) {
      const g = p.grahas[i];
      expect(g, body).toMatchObject({
        body,
        rashi,
        nakshatra: nak,
        pada,
        retrograde: retro,
        house,
        dignity,
      });
      expect(g?.degree, body).toBeCloseTo(degree, 3);
    }
    expect(p.grahas[1]?.longitude).toBe(140.90938);
    expect(p.grahas[1]?.degree).toBe(20.90938);
  });
  it('the lord of each nakshatra is the lord at the ring position of the table (hand-listed: nakshatra n has the lord at (n - 1) mod 9 from Ketu)', () => {
    const by = ['ketu', 'venus', 'sun', 'moon', 'mars', 'rahu', 'jupiter', 'saturn', 'mercury'];
    const names = parseVedicData(files).data?.nakshatras.nakshatras.map((n) => n.id) ?? [];
    for (const g of probe().grahas)
      expect(g.nakshatra_lord, g.body).toBe(by[names.indexOf(g.nakshatra) % 9]);
  });
  it('the equal houses give the other house numbers for the Sun and Venus (9) and the same for the rest', () => {
    const p = probe({ house_system: 'equal' });
    expect(p.grahas.map((g) => g.house)).toEqual(table.map((r) => r[7]));
    expect(p.houses).toMatchObject({ status: 'ok', system: 'equal' });
    expect((p.houses as { cusps: number[] }).cusps[0]).toBeCloseTo(PROBE_ASC, 6);
    expect((p.houses as { cusps: number[] }).cusps[11]).toBeCloseTo(PROBE_ASC + 330, 6);
  });
  it('the Ascendant is Mesha 9.0232, Ashvini pada 3, lord Ketu; whole-sign cusps are the sign starts', () => {
    const p = probe();
    expect(p.lagna).toEqual({
      status: 'ok',
      longitude: 9.0232,
      rashi: 'mesha',
      degree: 9.0232,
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
  it('the mean node gives Rahu in Dhanishta pada 1 (retrograde) and Ketu in Ashlesha pada 3; the other seven are unchanged', () => {
    const t = probe();
    const m = probe({ node: 'mean' });
    expect(m.grahas[7]).toMatchObject({
      body: 'rahu',
      rashi: 'makara',
      nakshatra: 'dhanishta',
      pada: 1,
      retrograde: true,
    });
    expect(m.grahas[8]).toMatchObject({
      body: 'ketu',
      rashi: 'karka',
      nakshatra: 'ashlesha',
      pada: 3,
      retrograde: true,
    });
    expect(m.grahas.slice(0, 7)).toEqual(t.grahas.slice(0, 7));
    expect(m.options.node).toBe('mean');
  });
  it('Ketu is Rahu plus 180 degrees with Rahu’s speed', () => {
    const [rahu, ketu] = probe().grahas.slice(7);
    expect(((rahu?.longitude ?? 0) + 180) % 360).toBeCloseTo(ketu?.longitude ?? 0, 6);
    expect(rahu?.retrograde).toBe(ketu?.retrograde);
  });
  it('the nakshatra of the Moon is Purva Phalguni pada 3 under Lahiri, Fagan-Bradley, Raman, Krishnamurti and True Citra, and Hasta pada 2 under j2000', () => {
    for (const a of ['lahiri', 'fagan-bradley', 'raman', 'krishnamurti', 'true-citra'] as const) {
      const p = probe({ ayanamsa: a });
      expect(p.panchang.nakshatra, a).toEqual({ name: 'purva-phalguni', pada: 3 });
      expect(p.options.ayanamsa).toBe(a);
    }
    const j = probe({ ayanamsa: 'j2000' });
    expect(j.panchang.nakshatra).toEqual({ name: 'hasta', pada: 2 });
    expect(j.options.ayanamsa_degrees).toBeCloseTo(-0.00387, 6);
  });
  it('records the ayanamsa of the mode in degrees at the birth instant and the resolved options', () => {
    expect(probe().options).toEqual({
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
  it('the panchang at the birth instant: tithi 20 (dark Panchami), Purva Phalguni pada 3, yoga 4 (Saubhagya), karana 39 (Kaulava)', () => {
    const pc = probe().panchang;
    expect(pc.tithi).toEqual({ index: 20, paksha: 'krishna', name: 'panchami' });
    expect(pc.nakshatra).toEqual({ name: 'purva-phalguni', pada: 3 });
    expect(pc.yoga).toEqual({ index: 4, name: 'saubhagya' });
    expect(pc.karana).toEqual({ index: 39, name: 'kaulava' });
  });
  it('the Vedic day at the place: Monday, sunrise 06:51:31 IST, hora 6 of Venus, choghadiya day slot 4 Rog, the three windows (to 2 seconds)', () => {
    const pc = probe().panchang;
    expect(pc.vara).toEqual({ status: 'ok', day: 'monday', basis: 'sunrise' });
    if (pc.day.status !== 'ok') throw new Error('no day');
    near(pc.day.sunrise, '1990-01-15T01:21:31Z');
    near(pc.day.sunset, '1990-01-15T11:59:40Z');
    near(pc.day.next_sunrise, '1990-01-16T01:21:26Z');
    expect(pc.day.hora).toMatchObject({ index: 6, lord: 'venus' });
    expect(pc.day.choghadiya).toMatchObject({ period: 'day', slot: 4, name: 'rog' });
    expect(pc.day.parts.map((x) => x.id)).toEqual(['rahu-kaal', 'gulika', 'yamaganda']);
    near(pc.day.parts[0]?.start ?? '', '1990-01-15T02:41:17Z');
    near(pc.day.parts[0]?.end ?? '', '1990-01-15T04:01:03Z');
    near(pc.day.parts[1]?.start ?? '', '1990-01-15T08:00:22Z');
    near(pc.day.parts[2]?.end ?? '', '1990-01-15T06:40:36Z');
    // the instant of birth is in the hora and the slot, and the payload says nothing of the windows holding it
    expect(epochMs(pc.day.hora.start)).toBeLessThanOrEqual(PROBE_MS);
    expect(PROBE_MS).toBeLessThan(epochMs(pc.day.hora.end));
    expect(JSON.stringify(pc)).not.toMatch(/inside|within|holds_birth/);
  });
  it('the weekday follows the sunrise before dawn: 05:00 IST on a Monday is Sunday under sunrise and Monday under midnight (computed)', () => {
    const early = probeInput(birthOf({ datetime: '1990-01-15T05:00:00+05:30' }));
    expect(probe({}, early).panchang.vara).toEqual({
      status: 'ok',
      day: 'sunday',
      basis: 'sunrise',
    });
    expect(probe({ day_begins: 'midnight' }, early).panchang.vara).toEqual({
      status: 'ok',
      day: 'monday',
      basis: 'midnight',
    });
  });
  it('under midnight one weekday serves the whole chart: 05:00 IST on Monday has Monday’s hora lord and parts, counted from the sunrise of the 14th (an interpretation of status step 10; computed, not a published value)', () => {
    const early = probeInput(birthOf({ datetime: '1990-01-15T05:00:00+05:30' }));
    const sun = probe({}, early).panchang;
    const mid = probe({ day_begins: 'midnight' }, early).panchang;
    if (sun.day.status !== 'ok' || mid.day.status !== 'ok') throw new Error('no day');
    // both count from the sunrise of Sunday the 14th ...
    expect(mid.day.sunrise).toBe(sun.day.sunrise);
    near(mid.day.sunrise, '1990-01-14T01:21:34Z');
    // ... the hora is the 23rd of that day, whose lord comes from the weekday the option chose
    expect(sun.day.hora).toMatchObject({ index: 23, lord: 'venus' });
    expect(mid.day.hora).toMatchObject({ index: 23, lord: 'saturn' });
    // and so are the part of the day of Rahu Kaal (part 8 of Sunday, part 2 of Monday) and the choghadiya opener
    expect(mid.day.parts[0]?.start).not.toBe(sun.day.parts[0]?.start);
    expect(mid.day.choghadiya.name).not.toBe(sun.day.choghadiya.name);
  });
  it('records astronomy-engine in the libraries only when a sun time was computed', () => {
    expect(probe().library).toEqual({ 'astronomy-engine': '2.1.19', scripted: '1' });
    expect(probe({}, noPlace()).library).toEqual({ scripted: '1' });
    expect(probe({ withhold_place: true }).library).toEqual({ scripted: '1' });
  });
  it('records the pack as id@version, hash and school, and flags an approximate time', () => {
    const p = probe();
    expect(p.pack).toEqual({
      pack: REF,
      hash: parseVedicData(files).data?.hash,
      school: 'default',
    });
    expect(p.approximate_time).toBe(false);
    const a = probe({}, probeInput(birthOf({ time_known: 'approximate' })));
    expect(a.approximate_time).toBe(true);
    expect(a.grahas).toEqual(p.grahas);
  });
  it('names every key it uses in the labels, and all twelve rashi in the order of the zodiac', () => {
    const p = probe();
    expect(Object.keys(p.labels.rashi)).toHaveLength(12);
    expect(Object.keys(p.labels.rashi)[0]).toBe('mesha');
    expect(p.labels.rashi.makara).toBe('Makara');
    expect(p.labels.nakshatra['purva-phalguni']).toBe('Purva Phalguni');
    expect(p.labels.tithi.panchami).toBe('Panchami');
    expect(p.labels.yoga.saubhagya).toBe('Saubhagya');
    expect(p.labels.karana.kaulava).toBe('Kaulava');
    expect(p.labels.vara.monday).toBe('Soma');
    expect(p.labels.part['rahu-kaal']).toBe('Rahu Kaal');
    expect(p.labels.choghadiya.rog).toBe('Rog');
    expect(p.labels.lord.venus).toBe('Venus');
    for (const g of p.grahas) {
      expect(p.labels.nakshatra[g.nakshatra]).toBeDefined();
      expect(p.labels.lord[g.nakshatra_lord]).toBeDefined();
    }
  });
  it('labels.nakshatra holds all 27 names in the order of the circle from 0 degrees, whatever the chart uses (SPEC 12.13, R-5a2)', () => {
    const p = probe();
    expect(Object.entries(p.labels.nakshatra)).toEqual(
      [
        'Ashvini',
        'Bharani',
        'Krittika',
        'Rohini',
        'Mrigashira',
        'Ardra',
        'Punarvasu',
        'Pushya',
        'Ashlesha',
        'Magha',
        'Purva Phalguni',
        'Uttara Phalguni',
        'Hasta',
        'Chitra',
        'Swati',
        'Vishakha',
        'Anuradha',
        'Jyeshtha',
        'Mula',
        'Purva Ashadha',
        'Uttara Ashadha',
        'Shravana',
        'Dhanishta',
        'Shatabhisha',
        'Purva Bhadrapada',
        'Uttara Bhadrapada',
        'Revati',
      ].map((n) => [n.toLowerCase().replace(' ', '-'), n]),
    );
    // the pack's own table, row for row
    const table = parseVedicData(files).data?.nakshatras.nakshatras ?? [];
    expect(Object.entries(p.labels.nakshatra)).toEqual(table.map((x) => [x.id, x.latin]));
    // the position of a key, from 1, is the part that holds the longitude: three longitudes of the probe (computed, not published)
    const keys = Object.keys(p.labels.nakshatra);
    const lon = (b: string) => p.grahas.find((g) => g.body === b)?.longitude ?? Number.NaN;
    for (const [body, index] of [
      ['moon', 11],
      ['ketu', 9],
      ['rahu', 22],
    ] as const) {
      expect(Math.floor(lon(body) / (40 / 3)) + 1, body).toBe(index);
      expect(keys[index - 1], body).toBe(p.grahas.find((g) => g.body === body)?.nakshatra);
    }
    // the edges of the circle: 0 degrees opens part 1, 120 degrees part 10, 346 degrees 40 minutes part 27
    expect([keys[0], keys[9], keys[26]]).toEqual(['ashvini', 'magha', 'revati']);
    // the list depends on the pack, not on the chart: the same for every chart, with or without a place, withheld or not
    const same = JSON.stringify(p.labels.nakshatra);
    for (const [o, i] of [
      [{}, noPlace()],
      [{ withhold_place: true }, probeInput()],
      [{ ayanamsa: 'fagan-bradley', school: 'yogini' }, probeInput()],
      [{}, probeInput(birthOf({ datetime: '2005-06-21T04:30:00+05:30' }))],
    ] as const)
      expect(JSON.stringify(probe(o, i).labels.nakshatra)).toBe(same);
  });
});

describe('the dasha of the probe in the payload (worked by hand in the status file, 7.5; computed, not a published value)', () => {
  it('Venus with a balance of 8.635929 years (3154.3 days) at birth, the first period from 1978-09-04T11:19:15Z to 1998-09-04T14:22:32Z', () => {
    const d = probe().dasha;
    expect(d).toMatchObject({
      system: 'vimshottari',
      year_length: { id: 'sidereal', days: 365.256364 },
      birth_lord: 'venus',
      levels: 3,
    });
    expect(d.balance.years).toBeCloseTo(8.635929, 5);
    expect(d.balance.days).toBeCloseTo(3154.3, 0);
    expect(d.periods.map((p) => p.lord)).toEqual([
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
    near(d.periods[0]?.start ?? '', '1978-09-04T11:19:15Z', 1000);
    near(d.periods[0]?.end ?? '', '1998-09-04T14:22:32Z', 1000);
    near(d.periods[8]?.end ?? '', '2098-09-05T05:38:57Z', 1000);
    for (const p of d.periods) expect(p.start).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  });
  it('stores the tree to level 3 (9 + 81 + 729 rows), and to the chosen level when that is lower', () => {
    const rows = (ps: VedicPayload['dasha']['periods']): number =>
      ps.reduce((n, p) => n + 1 + rows(p.sub ?? []), 0);
    expect(rows(probe().dasha.periods)).toBe(819);
    expect(rows(probe({ dasha_levels: 2 }).dasha.periods)).toBe(90);
    expect(rows(probe({ dasha_levels: 1 }).dasha.periods)).toBe(9);
    expect(probe({ dasha_levels: 1 }).dasha.periods[0]?.sub).toBeUndefined();
  });
  it('levels 4 and 5 are never a tree: the tree stays at level 3 and only the running chain deepens', () => {
    for (const levels of [4, 5]) {
      const d = probe({ dasha_levels: levels }).dasha;
      expect(d.levels).toBe(levels);
      expect(d.periods[0]?.sub?.[0]?.sub?.[0]?.sub).toBeUndefined();
      expect(d.running?.chain).toHaveLength(levels);
    }
  });
  it('the chain running at the birth instant (the reading’s own instant) is Venus, Jupiter, Ketu, Sun, Venus at levels 1 to 5', () => {
    const d = probe({ dasha_levels: 5 }).dasha;
    expect(d.running?.as_of).toBe('1990-01-15T06:30:00Z');
    expect(d.running?.chain.map((c) => [c.level, c.lord])).toEqual([
      [1, 'venus'],
      [2, 'jupiter'],
      [3, 'ketu'],
      [4, 'sun'],
      [5, 'venus'],
    ]);
    near(d.running?.chain[2]?.start ?? '', '1989-12-30T23:39:01Z', 1000);
    near(d.running?.chain[4]?.end ?? '', '1990-01-15T14:38:48Z', 1000);
  });
  it('the as-of instant moves the chain and nothing else: a later reading (as_of option) gives the later chain, the same tree and the same chart', () => {
    const t0 = probe({ dasha_levels: 3 });
    const later = probe({ dasha_levels: 3, as_of: '2026-11-26T09:00:00Z' });
    expect(later.dasha.running?.as_of).toBe('2026-11-26T09:00:00Z');
    expect(later.dasha.running?.chain.map((c) => c.lord)).toHaveLength(3);
    expect(later.dasha.running?.chain[0]?.lord).toBe('rahu');
    expect(later.dasha.periods).toEqual(t0.dasha.periods);
    expect(later.grahas).toEqual(t0.grahas);
    expect(later.panchang).toEqual(t0.panchang);
  });
  it('the running chain is null before the first period began and after the pass ended', () => {
    expect(probe({ as_of: '1970-01-01T00:00:00Z' }).dasha.running).toBeNull();
    expect(probe({ as_of: '2100-01-01T00:00:00Z' }).dasha.running).toBeNull();
    expect(probe({ as_of: '2098-09-05T05:00:00Z' }).dasha.running?.chain[0]?.lord).toBe('ketu');
  });
  it('the four year lengths move the dates: Julian 1998-09-04T13:03:24Z, tropical 1998-09-04T11:26:24Z, savana 1998-07-21T04:55:46Z (the first end)', () => {
    near(
      probe({ year_length: 'julian' }).dasha.periods[0]?.end ?? '',
      '1998-09-04T13:03:24Z',
      1000,
    );
    near(
      probe({ year_length: 'tropical' }).dasha.periods[0]?.end ?? '',
      '1998-09-04T11:26:24Z',
      1000,
    );
    near(
      probe({ year_length: 'savana' }).dasha.periods[0]?.end ?? '',
      '1998-07-21T04:55:46Z',
      1000,
    );
    expect(probe({ year_length: 'julian' }).options.year_length).toBe('julian');
    expect(probe({ year_length: 'savana' }).dasha.year_length).toEqual({ id: 'savana', days: 360 });
  });
  it('the Yogini school: Ulka at birth (nakshatra 11, number (11 + 3) mod 8 = 6), 36 years in one pass, the nakshatra lords are yoginis and the labels name them', () => {
    const p = probe({ school: 'yogini' });
    expect(p.pack.school).toBe('yogini');
    expect(p.options.dasha_system).toBe('yogini');
    expect(p.dasha.system).toBe('yogini');
    expect(p.dasha.birth_lord).toBe('ulka');
    expect(p.dasha.periods.map((x) => x.lord)).toEqual([
      'ulka',
      'siddha',
      'sankata',
      'mangala',
      'pingala',
      'dhanya',
      'bhramari',
      'bhadrika',
    ]);
    expect(p.grahas[1]?.nakshatra_lord).toBe('ulka');
    expect(p.labels.lord.ulka).toBe('Ulka');
    const first = epochMs(p.dasha.periods[0]?.start ?? '');
    const last = epochMs(p.dasha.periods[7]?.end ?? '');
    expect((last - first) / (365.256364 * 86_400_000)).toBeCloseTo(36, 6);
    expect(p.dasha.balance.years).toBeCloseTo((1 - 0.568204) * 6, 4);
  });
  it('the dasha_system option beats the school’s and the school’s beats the default', () => {
    expect(probe({ dasha_system: 'yogini' }).dasha.system).toBe('yogini');
    expect(probe({ dasha_system: 'vimshottari', school: 'yogini' }).dasha.system).toBe(
      'vimshottari',
    );
    expect(probe({ school: 'yogini' }).dasha.system).toBe('yogini');
  });
});

describe('the schools and the options of the pack', () => {
  it('sign-wide takes the Moon in Taurus and Mercury in Virgo as exalted for the whole sign, and changes nothing else of the probe', () => {
    const d = probe();
    const w = probe({ school: 'sign-wide' });
    expect(w.pack.school).toBe('sign-wide');
    expect(w.grahas).toEqual(d.grahas);
  });
  it('surya-siddhanta-karana turns Naga and Chatushpada the other way round: the probe karana 39 does not change', () => {
    expect(probe({ school: 'surya-siddhanta-karana' }).panchang.karana).toEqual({
      index: 39,
      name: 'kaulava',
    });
  });
  it('a value the person set beats the school’s: day_begins midnight under a school that says sunrise', () => {
    expect(probe({ day_begins: 'midnight' }).options.day_begins).toBe('midnight');
    expect(probe({}).options.day_begins).toBe('sunrise');
    expect(probe({ day_begins: 'midnight' }).panchang.vara).toEqual({
      status: 'ok',
      day: 'monday',
      basis: 'midnight',
    });
  });
  it('day_begins midnight needs no place: the weekday is the civil one while the day division is unavailable', () => {
    const p = probe({ day_begins: 'midnight' }, noPlace());
    expect(p.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
    expect(p.panchang.day).toEqual({ status: 'unavailable', reason: 'location_required' });
  });
  it('the weekday of the civil date follows the birth zone, not UTC (a birth at 01:00 IST on Monday is still Sunday in UTC)', () => {
    const p = probe(
      { day_begins: 'midnight' },
      probeInput(birthOf({ datetime: '1990-01-15T01:00:00+05:30' })),
    );
    expect(p.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
  });
});

describe('the place: without one, withheld by the gate, or with no sunrise (never a guess, never a replacement)', () => {
  const placeParts = (p: VedicPayload) => ({
    lagna: p.lagna,
    houses: p.houses,
    vara: p.panchang.vara,
    day: p.panchang.day,
    houseOf: p.grahas.map((g) => g.house),
  });
  it('without a place: the positions, the nakshatras, the dasha and the panchang of the moment, and why there is no more', () => {
    const p = probe({}, noPlace());
    const full = probe();
    const u = (reason: string) => ({ status: 'unavailable', reason });
    expect(placeParts(p)).toEqual({
      lagna: u('location_required'),
      houses: u('location_required'),
      vara: u('location_required'),
      day: u('location_required'),
      houseOf: Array(9).fill(null),
    });
    expect(p.grahas.map((g) => ({ ...g, house: null }))).toEqual(
      full.grahas.map((g) => ({ ...g, house: null })),
    );
    expect(p.dasha).toEqual(full.dasha);
    expect({ ...p.panchang, vara: 0, day: 0 }).toEqual({ ...full.panchang, vara: 0, day: 0 });
  });
  it('a place that is a name only is no place; LONGITUDE_REQUIRED is never thrown', () => {
    const named = probeInput(birthOf({ location: { name: 'a town' } }));
    expect(code(named, opts())).not.toBe('LONGITUDE_REQUIRED');
    setEphemerisBackend(probeBackend());
    expect(vedicFacts(named, opts()).lagna).toEqual({
      status: 'unavailable',
      reason: 'location_required',
    });
    expect(chartApplicability('vedic', { birth: named.birth ?? null, gender: null })).toEqual({
      ok: true,
    });
  });
  it('withheld by the gate: every place part is place_withheld, every house is null, and the payload is the no-place payload with that reason', () => {
    const w = probe({ withhold_place: true });
    const none = probe({}, noPlace());
    const mapped = JSON.parse(JSON.stringify(w).replaceAll('place_withheld', 'location_required'));
    expect(mapped).toEqual(JSON.parse(JSON.stringify(none)));
    expect(w.lagna).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(w.houses).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(w.panchang.vara).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(w.panchang.day).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(w.grahas.every((g) => g.house === null)).toBe(true);
  });
  it('withheld: no label, no library, no coordinate and no sun time of the place is in the payload', () => {
    const w = probe({ withhold_place: true });
    const text = JSON.stringify(w);
    expect(w.library).toEqual({ scripted: '1' });
    expect(text).not.toContain('26.79');
    expect(text).not.toContain('82.19');
    expect(Object.keys(w.labels.vara)).toEqual([]);
    expect(Object.keys(w.labels.part)).toEqual([]);
    expect(Object.keys(w.labels.choghadiya)).toEqual([]);
    expect(w.labels.rashi).toEqual(probe({}, noPlace()).labels.rashi);
    expect(w.labels.lord).toEqual(probe({}, noPlace()).labels.lord);
  });
  it('withheld: the houses of the backend are never asked and the weekday is not replaced by the civil one', () => {
    const houses = vi.fn(probeBackend().houses);
    setEphemerisBackend(probeBackend({ houses }));
    const p = vedicFacts(probeInput(), opts({ withhold_place: true }));
    expect(houses).not.toHaveBeenCalled();
    expect(p.panchang.vara).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    // under midnight the weekday needs no place and is shown; the day division is still withheld
    const m = vedicFacts(probeInput(), opts({ withhold_place: true, day_begins: 'midnight' }));
    expect(m.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
    expect(m.panchang.day).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(houses).not.toHaveBeenCalled();
  });
  it('withheld with no place at all is still place_withheld (the gate speaks first)', () => {
    expect(probe({ withhold_place: true }, noPlace()).lagna).toEqual({
      status: 'unavailable',
      reason: 'place_withheld',
    });
  });
  it('a withhold_place of false changes nothing', () => {
    expect(probe({ withhold_place: false })).toEqual(probe());
  });
  it('polar night and midnight sun: no_sunrise for the weekday under sunrise and for the whole day block; the Ascendant and the rest are computed (Tromso; computed)', () => {
    const polar = (datetime: string) =>
      probeInput(birthOf({ datetime, location: { lat: 69.6492, lon: 18.9553 } }));
    for (const dt of ['2026-12-21T12:00:00+01:00', '2026-06-21T12:00:00+02:00']) {
      const p = probe({}, polar(dt));
      expect(p.panchang.day, dt).toEqual({ status: 'unavailable', reason: 'no_sunrise' });
      expect(p.panchang.vara, dt).toEqual({ status: 'unavailable', reason: 'no_sunrise' });
      expect(p.lagna.status, dt).toBe('ok');
      expect(p.grahas[0]?.house, dt).not.toBeNull();
    }
    const mid = probe({ day_begins: 'midnight' }, polar('2026-12-21T12:00:00+01:00'));
    expect(mid.panchang.vara.status).toBe('ok');
  });
});

describe('typed states: the code of ChartError and the applicability, each exact', () => {
  it('needs a birth (BIRTH_REQUIRED) and a time of day (BIRTH_TIME_UNKNOWN); an approximate time is computed', () => {
    setEphemerisBackend(probeBackend());
    expect(code(probeInput(null))).toBe('BIRTH_REQUIRED');
    expect(code(probeInput(birthOf({ time_known: 'date_only' })))).toBe('BIRTH_TIME_UNKNOWN');
    expect(code(probeInput(birthOf({ time_known: 'unknown' })))).toBe('BIRTH_TIME_UNKNOWN');
    expect(code(probeInput(birthOf({ time_known: 'approximate' })))).toBe('ok');
    expect(chartApplicability('vedic', { birth: null, gender: null })).toMatchObject({
      ok: false,
      code: 'BIRTH_REQUIRED',
    });
    expect(
      chartApplicability('vedic', { birth: birthOf({ time_known: 'date_only' }), gender: null }),
    ).toMatchObject({ ok: false, code: 'BIRTH_TIME_UNKNOWN' });
    expect(chartApplicability('vedic', { birth: birthOf(), gender: null })).toEqual({ ok: true });
    expect(
      chartApplicability('vedic', { birth: birthOf({ location: undefined }), gender: 'other' }),
    ).toEqual({ ok: true });
  });
  it('is DATE_OUT_OF_RANGE for a birth before the year 1000 or after the year 3000, and computed at both ends', () => {
    setEphemerisBackend(probeBackend());
    const at = (datetime: string) => probeInput(birthOf({ datetime, tz: 'UTC' }));
    expect(code(at('0999-12-31T23:59:00Z'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(at('3001-01-01T00:00:00Z'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(at('1000-01-01T00:00:00Z'))).toBe('ok');
    expect(code(at('3000-12-31T23:59:00Z'))).toBe('ok');
  });
  it('refuses an option the chart does not hold with OPTION_INVALID, a house system other than whole-sign and equal, and a sentence that echoes nothing', () => {
    setEphemerisBackend(probeBackend());
    const bad: ProviderOptions[] = [
      { house_system: 'placidus' },
      { house_system: 'koch' },
      { house_system: 'topocentric' },
      { house_system: 'bogus' as 'equal' },
      { ayanamsa: 'bogus' as 'lahiri' },
      { node: 'bogus' as 'true' },
      { dasha_levels: 0 },
      { dasha_levels: 6 },
      { dasha_levels: 2.5 },
      { dasha_levels: '3' as unknown as number },
      { day_begins: 'sunset' },
      { day_begins: 'noon' as 'sunrise' },
      { dasha_system: 'ashtottari' },
      { dasha_system: '__proto__' },
      { year_length: 'lunar' },
    ];
    for (const o of bad) {
      expect(code(probeInput(), opts(o)), JSON.stringify(o)).toBe('OPTION_INVALID');
      try {
        vedicFacts(probeInput(), opts(o));
      } catch (e) {
        const v = String(Object.values(o)[0]);
        expect((e as Error).message, JSON.stringify(o)).not.toContain(` ${v}`);
      }
    }
    expect(code(probeInput(), opts({ house_system: 'equal', node: 'mean', dasha_levels: 5 }))).toBe(
      'ok',
    );
  });
  it('refuses a school the pack lacks with SCHOOL_UNKNOWN', () => {
    setEphemerisBackend(probeBackend());
    expect(code(probeInput(), opts({ school: 'nonexistent' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(probeInput(), opts({ school: '__proto__' }))).toBe('SCHOOL_UNKNOWN');
  });
  it('refuses a missing, another adapter’s or an invalid pack with CHART_DATA_INVALID', () => {
    setEphemerisBackend(probeBackend());
    expect(code(probeInput(), {})).toBe('CHART_DATA_INVALID');
    expect(code(probeInput(), { chart_data: { './months.yaml': {} } })).toBe('CHART_DATA_INVALID');
    const broken = structuredClone(files);
    (
      broken['./dasha.yaml'] as { tables: { vimshottari: { total_years: number } } }
    ).tables.vimshottari.total_years = 119;
    expect(code(probeInput(), opts({ chart_data: broken }))).toBe('CHART_DATA_INVALID');
  });
  it('is EPHEMERIS_UNAVAILABLE on the astronomy-engine fallback (no sidereal zodiac, no nodes, no houses), and when a body, the node or the houses fail; never a chart without Rahu and Ketu', () => {
    setEphemerisBackend(null);
    expect(code(probeInput())).toBe('EPHEMERIS_UNAVAILABLE');
    const without = (fail: (q: { body: string }) => boolean): EphemerisBackend => {
      const b = probeBackend();
      return { ...b, body: (q) => (fail(q) ? { ok: false, reason: 'error' } : b.body(q)) };
    };
    for (const body of ['mars', 'moon', 'true_node']) {
      setEphemerisBackend(without((q) => q.body === body));
      expect(code(probeInput()), body).toBe('EPHEMERIS_UNAVAILABLE');
    }
    setEphemerisBackend(without((q) => q.body === 'mean_node'));
    expect(code(probeInput())).toBe('ok');
    expect(code(probeInput(), opts({ node: 'mean' }))).toBe('EPHEMERIS_UNAVAILABLE');
    setEphemerisBackend(probeBackend({ ayanamsa: () => null }));
    expect(code(probeInput())).toBe('EPHEMERIS_UNAVAILABLE');
    setEphemerisBackend(probeBackend({ houses: () => ({ ok: false, reason: 'error' }) }));
    expect(code(probeInput())).toBe('EPHEMERIS_UNAVAILABLE');
    expect(code(noPlace())).toBe('ok');
  });
  it('checks in the order the birth, the years, the pack, the options and the school, and the ephemeris last', () => {
    setEphemerisBackend(null);
    const far = probeInput(birthOf({ datetime: '3001-06-01T00:00:00Z', tz: 'UTC' }));
    expect(code(probeInput(null), {})).toBe('BIRTH_REQUIRED');
    expect(code(far, {})).toBe('DATE_OUT_OF_RANGE');
    expect(code(probeInput(), {})).toBe('CHART_DATA_INVALID');
    expect(code(probeInput(), opts({ node: 'bogus' as 'true', school: 'nonexistent' }))).toBe(
      'OPTION_INVALID',
    );
    expect(code(probeInput(), opts({ school: 'nonexistent' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(probeInput(), opts())).toBe('EPHEMERIS_UNAVAILABLE');
  });
});

describe('determinism and the cache key', () => {
  it('gives a byte-identical payload and Markdown for the same inputs', () => {
    setEphemerisBackend(probeBackend());
    const a = vedicFacts(probeInput(), opts());
    const b = vedicFacts(probeInput(), opts());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      expect(vedicProvider.render(a, l)).toBe(vedicProvider.render(b, l));
  });
  it('is a provider for an entity that needs a birth, version 1, with no clock in the payload', async () => {
    expect(VEDIC).toEqual({ id: 'vedic', version: '1' });
    expect(vedicProvider).toMatchObject({
      id: 'vedic',
      version: '1',
      appliesTo: ['entity'],
      requires: ['birth'],
    });
    setEphemerisBackend(probeBackend());
    const p = await vedicProvider.compute(probeInput(), opts());
    expect(JSON.stringify(p)).toBe(JSON.stringify(vedicFacts(probeInput(), opts())));
    expect(
      vedicProvider
        .render(p as VedicPayload, 'en')
        .endsWith('Computed by vedic v1. This is a calculation, not an interpretation.'),
    ).toBe(true);
  });
  const key = (o: ProviderOptions = {}, input: ProviderInput = probeInput()) =>
    vedicProvider.cacheKey(input, opts(o));
  it('changes with every option, the school, the pack, the as-of instant, the place and the backend', () => {
    setEphemerisBackend(probeBackend());
    const base = key();
    const changed: [string, string][] = [
      ['ayanamsa', key({ ayanamsa: 'raman' })],
      ['node', key({ node: 'mean' })],
      ['house_system', key({ house_system: 'equal' })],
      ['dasha_system', key({ dasha_system: 'yogini' })],
      ['dasha_levels', key({ dasha_levels: 4 })],
      ['year_length', key({ year_length: 'julian' })],
      ['day_begins', key({ day_begins: 'midnight' })],
      ['school', key({ school: 'sign-wide' })],
      ['as_of', key({ as_of: '2026-11-26T09:00:00Z' })],
      ['withhold_place', key({ withhold_place: true })],
      ['place', key({}, probeInput(birthOf({ location: { lat: 26.8, lon: 82.2 } })))],
      ['no place', key({}, noPlace())],
      [
        'pack hash',
        key({
          chart_data: (() => {
            const d = structuredClone(files);
            (d['./year-lengths.yaml'] as { year_lengths: { days: number }[] }).year_lengths[3] = {
              ...(d['./year-lengths.yaml'] as { year_lengths: { days: number }[] }).year_lengths[3],
              days: 361,
            } as never;
            return d;
          })(),
        }),
      ],
      ['chart_pack', key({ chart_pack: 'vedic-default@1.0.1' })],
      ['reading instant', key({}, probeInput(birthOf(), '2027-02-03T09:00:00Z'))],
    ];
    for (const [what, k] of changed) expect(k, what).not.toBe(base);
    expect(new Set([base, ...changed.map((c) => c[1])]).size).toBe(changed.length + 1);
    setEphemerisBackend(probeBackend({ id: 'swisseph', version: '2.10.03' }));
    expect(key()).not.toBe(base);
  });
  it('is the key of the default for an option written out in full, and a withhold_place of false or unset adds nothing to it', () => {
    setEphemerisBackend(probeBackend());
    expect(
      key({
        ayanamsa: 'lahiri',
        node: 'true',
        house_system: 'whole-sign',
        dasha_levels: 3,
        day_begins: 'sunrise',
        dasha_system: 'vimshottari',
        year_length: 'sidereal',
        school: 'default',
      }),
    ).toBe(key());
    expect(key({ withhold_place: false })).toBe(key());
    expect(
      vedicKeyParts(probeInput(), opts({ withhold_place: true })).some(
        (x) => JSON.stringify(x) === '{"withhold_place":true}',
      ),
    ).toBe(true);
    expect(
      vedicKeyParts(probeInput(), opts()).some((x) =>
        JSON.stringify(x)?.includes('withhold_place'),
      ),
    ).toBe(false);
  });
  it('does not change with the gender or the name of the reading, and builds without throwing for a bad option, a missing pack and a broken pack', () => {
    setEphemerisBackend(probeBackend());
    expect(vedicProvider.cacheKey({ ...probeInput(), gender: 'male' }, opts())).toBe(key());
    expect(() => key({ node: 'bogus' as 'true' })).not.toThrow();
    expect(() => vedicProvider.cacheKey(probeInput(), {})).not.toThrow();
    expect(() => vedicProvider.cacheKey(probeInput(null), opts())).not.toThrow();
    const broken = structuredClone(files);
    (
      broken['./dasha.yaml'] as { tables: { vimshottari: { total_years: number } } }
    ).tables.vimshottari.total_years = 1;
    expect(() => vedicProvider.cacheKey(probeInput(), opts({ chart_data: broken }))).not.toThrow();
  });
  it('resolves the options of a pack by the same rules: the defaults of SPEC 12.13', () => {
    const data = parseVedicData(files).data;
    if (!data) throw new Error('no pack');
    const r = resolveVedicOptions(data, {});
    expect(r).toMatchObject({
      ayanamsa: 'lahiri',
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: 'vimshottari',
      dasha_levels: 3,
      day_begins: 'sunrise',
    });
    expect(r.year_length.id).toBe('sidereal');
    expect(r.school.id).toBe('default');
    expect(resolveVedicOptions(data, { school: 'yogini' }).dasha_system).toBe('yogini');
  });
});

describe('the provider code (P1, P2, P4)', () => {
  const sources = ['vedic.ts', 'vedic-kernel.ts', 'vedic-render.ts', 'chart-data-vedic.ts'].map(
    (f) => [f, readFileSync(join(import.meta.dirname, f), 'utf8')] as const,
  );
  it('imports no node: module and no network or crypto module, calls no random function and reads no clock', () => {
    for (const [f, src] of sources) {
      expect(src, f).not.toMatch(
        /from 'node:|from 'crypto'|Math\.random|Date\.now|new Date\(\)|fetch\(/,
      );
      expect(src, f).not.toMatch(/import\(/);
    }
  });
  it('holds no word of value or advice in a string, a key or a comment of the code (P2)', () => {
    const words =
      /\b(auspicious|inauspicious|lucky|unlucky|benefic|malefic|favourable|unfavourable|fortunate)\b/i;
    for (const [f, src] of sources) expect(src, f).not.toMatch(words);
  });
});

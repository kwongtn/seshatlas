// MM.5a typed states (SPEC 12.13, status 8.1): a Vedic chart that cannot be computed is a state with an exact `code` and `reason`,
// never a guess and never an error. The codes of this system are BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN, DATE_OUT_OF_RANGE,
// OPTION_INVALID, SCHOOL_UNKNOWN, CHART_DATA_INVALID and EPHEMERIS_UNAVAILABLE; no gender is asked for and the place is optional
// (GENDER_*, LONGITUDE_REQUIRED and SUNSET_UNAVAILABLE never happen), and no new code or reason exists. The parts that need a place
// are `{ status: 'unavailable', reason }` INSIDE a computed chart: `location_required` (no place), `place_withheld` (the place gate)
// and `no_sunrise` (polar day or night); none of them refuses the chart. The astronomy-engine fallback has no sidereal zodiac and no
// lunar node, so it gives EPHEMERIS_UNAVAILABLE, never a chart without Rahu and Ketu. Fixtures are coordinate pairs and instants,
// no person: "computed, not a published value".
import { join } from 'node:path';
import type { EntityCharts, EntityDetail, EntityView, VedicPayload } from '@seshatlas/core';
import { degradedBackend, getProvider, inputHash, setEphemerisBackend } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { type ChartSource, chartOptionsFor } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
const BUILTIN_DIR = join(import.meta.dirname, '../../../../packages/packs/methods/vedic-default');
const AS_OF = '2026-06-15';
/** Ayodhya as a coordinate pair (not a person's place), the probe of status 7.4. */
const AYODHYA = { lat: 26.7922, lon: 82.1998 };

beforeAll(async () => {
  swiss = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  setEphemerisBackend(swiss);
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true } }));
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
beforeEach(() => setEphemerisBackend(swiss));

const born = (
  datetime: string,
  o: { time_known?: string; tz?: string; location?: { lat: number; lon: number } | null } = {},
) => ({
  calendar: 'solar',
  datetime,
  tz: o.tz ?? 'Asia/Kolkata',
  time_known: o.time_known ?? 'exact',
  ...(o.location === null ? {} : { location: o.location ?? AYODHYA }),
});
/** No gender: it is never asked for (the built-in systems that need one refuse the entry before they compute). */
const make = (name: string, birth?: Record<string, unknown>, gender?: string) =>
  c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name,
      ...(gender ? { gender } : {}),
      ...(birth ? { birth } : {}),
    }),
    201,
  );
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'vedic',
  );
const payloadOf = async (id: string) => (await chart(id))?.payload as VedicPayload;
const refusal = (code: string, reason: string) => ({
  provider_id: 'vedic',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});
const PROBE = '1990-01-15T12:00:00+05:30';

describe('BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE', () => {
  it('an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same, with no snapshot)', async () => {
    const e = await make('No Birth');
    expect(await chart(e.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'vedic')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'vedic')).toBe(false);
  });

  it('a date-only and an unknown time are BIRTH_TIME_UNKNOWN / birth_time_unknown: the Moon and the Ascendant need the time', async () => {
    for (const time_known of ['date_only', 'unknown']) {
      const e = await make(`Time ${time_known}`, born(PROBE, { time_known }));
      expect(await chart(e.id), time_known).toMatchObject(
        refusal('BIRTH_TIME_UNKNOWN', 'birth_time_unknown'),
      );
      const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
      expect(page.chart_states.find((x) => x.provider_id === 'vedic')).toMatchObject({
        code: 'BIRTH_TIME_UNKNOWN',
        reason: 'birth_time_unknown',
      });
      expect(page.derived_charts.some((x) => x.provider_id === 'vedic')).toBe(false);
    }
  });

  it('an approximate time is computed, and flagged in the state, the payload and the text', async () => {
    const e = await make('Approx Ann', born(PROBE, { time_known: 'approximate' }));
    const v = await chart(e.id);
    expect(v).toMatchObject({ status: 'ok', approximate_time: true });
    expect((v?.payload as VedicPayload | null)?.approximate_time).toBe(true);
    expect(v?.rendered_text?.en).toContain('Birth time is approximate');
  });

  it('no gender is asked for and no place is required: neither state exists, and gender `other` changes nothing', async () => {
    const plain = await make('No Gender No Place', born(PROBE, { location: null }));
    expect(await chart(plain.id)).toMatchObject({ status: 'ok', code: null, reason: null });
    const other = await make('Other Gender', born(PROBE), 'other');
    expect(await chart(other.id)).toMatchObject({ status: 'ok', code: null, reason: null });
  });

  it('a birth before the year 1000 and one after the year 3000 are DATE_OUT_OF_RANGE / date_out_of_range, and the edges are computed', async () => {
    const sub = (datetime: string, name: string) =>
      make(name, born(datetime, { tz: 'UTC', location: AYODHYA }));
    expect(await chart((await sub('0999-06-15T12:00:00+00:00', 'Year 999')).id)).toMatchObject(
      refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
    );
    expect(await chart((await sub('3001-01-01T12:00:00+00:00', 'Year 3001')).id)).toMatchObject(
      refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
    );
    for (const [datetime, name] of [
      ['1000-01-01T12:00:00+00:00', 'Edge 1000'],
      ['3000-12-31T12:00:00+00:00', 'Edge 3000'],
    ] as const)
      expect(await chart((await sub(datetime, name)).id), datetime).toMatchObject({
        status: 'ok',
        code: null,
        reason: null,
      });
  });

  it('a state names no date, no name and no place', async () => {
    const e = await make('Secret Sara', born('3001-01-01T12:00:00+00:00', { tz: 'UTC' }));
    const raw = JSON.stringify(await chart(e.id));
    expect(raw).not.toMatch(/3001|Sara|Secret|26\.79|82\.19/);
  });
});

describe('part-level reasons: a part that needs a place is unavailable inside a computed chart', () => {
  const place = (p: VedicPayload) => ({
    lagna: p.lagna,
    houses: p.houses,
    houseOf: p.grahas.map((g) => g.house),
    vara: p.panchang.vara,
    day: p.panchang.day,
  });
  const placeFree = (p: VedicPayload) => ({
    grahas: p.grahas.map(({ house: _h, ...rest }) => rest),
    dasha: p.dasha,
    panchang: { ...p.panchang, vara: null, day: null },
    options: p.options,
    pack: p.pack,
  });

  it('no place is `location_required` for the Ascendant, the houses, the weekday under sunrise and the day, and the rest is computed', async () => {
    const withPlace = await make('With Place', born(PROBE));
    const without = await make('Without Place', born(PROBE, { location: null }));
    const a = await payloadOf(withPlace.id);
    const b = await payloadOf(without.id);
    const gone = { status: 'unavailable', reason: 'location_required' };
    expect(place(b)).toEqual({
      lagna: gone,
      houses: gone,
      houseOf: Array(9).fill(null),
      vara: gone,
      day: gone,
    });
    expect(a.lagna.status).toBe('ok');
    expect(a.houses.status).toBe('ok');
    expect(a.panchang.vara.status).toBe('ok');
    expect(a.panchang.day.status).toBe('ok');
    // The place-free parts are identical, to the byte: the grahas (without `house`), the dasha, the panchang (without `vara`, `day`).
    expect(placeFree(b)).toEqual(placeFree(a));
    expect(b.library).toEqual({ swisseph: swiss.version }); // no sun time was computed: no astronomy-engine
    expect(await chart(without.id)).toMatchObject({ status: 'ok', code: null, reason: null });
    // The text says why, in words, and shows no empty table.
    const text = (await chart(without.id))?.rendered_text?.en ?? '';
    expect(text).toContain('the birth place (latitude and longitude) is not known');
    expect(text).not.toContain('Mesha | Ashvini'); // no Ascendant row
  });

  it('under `day_begins: midnight` the weekday is computed without a place, and the day division is still unavailable', async () => {
    await c.ok(c.patch('/api/settings/charts', { vedic: { day_begins: 'midnight' } }));
    try {
      const e = await make('Midnight Mia', born(PROBE, { location: null }));
      const p = await payloadOf(e.id);
      expect(p.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
      expect(p.panchang.day).toEqual({ status: 'unavailable', reason: 'location_required' });
    } finally {
      await c.ok(c.patch('/api/settings/charts', { vedic: { day_begins: null } }));
    }
  });

  describe('the place gate (`withhold_place`)', () => {
    const SOURCE: ChartSource = {
      tz: 'Asia/Kolkata',
      late_zi_next_day: false,
      ui_locale: 'en',
      charts: { vedic: { enabled: true } },
    };
    const SUBJECT = {
      birth: {
        datetime: PROBE,
        tz: 'Asia/Kolkata',
        time_known: 'exact' as const,
        location: AYODHYA,
      },
      gender: null,
      type: 'person' as const,
      property: null,
      spellings: null,
    };
    const WHEN = { at: noonOf(AS_OF, 'Asia/Kolkata'), tz: 'Asia/Kolkata' };
    const run = async (source: ChartSource, withholdPlace: boolean) => {
      const entries = await chartsAsOf(s.ctx, source, SUBJECT, WHEN, {
        withholdPlace,
        force: true,
      });
      const v = entries.find((x) => x.state.provider_id === 'vedic');
      expect(v?.state).toMatchObject({ status: 'ok', code: null, reason: null });
      return v?.snapshot?.payload as VedicPayload;
    };

    it('withheld is `place_withheld` for the same five parts, and nothing is replaced by a place-free reading', async () => {
      const open = await run(SOURCE, false);
      const shut = await run(SOURCE, true);
      const gone = { status: 'unavailable', reason: 'place_withheld' };
      expect(place(shut)).toEqual({
        lagna: gone,
        houses: gone,
        houseOf: Array(9).fill(null),
        vara: gone, // not the civil weekday
        day: gone,
      });
      expect(placeFree(shut)).toEqual(placeFree(open));
      expect(
        shut.library['astronomy-engine'],
        'nothing was computed from the place',
      ).toBeUndefined();
      expect(open.library['astronomy-engine']).toBeDefined();
    });

    it('the weekday of `day_begins: midnight` needs no place, so the gate keeps it and withholds the day division', async () => {
      const source: ChartSource = {
        ...SOURCE,
        charts: { vedic: { enabled: true, day_begins: 'midnight' } },
      };
      const shut = await run(source, true);
      expect(shut.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
      expect(shut.panchang.day).toEqual({ status: 'unavailable', reason: 'place_withheld' });
      expect(shut.lagna).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    });

    it('no place and a withheld place differ in the reason only; the flag is in the cache key only when it is true', async () => {
      const vedic = getProvider('vedic');
      if (!vedic) throw new Error('vedic provider');
      const input = {
        occurred_at: WHEN.at,
        tz: WHEN.tz,
        birth: SUBJECT.birth,
        gender: null,
      };
      const opts = chartOptionsFor(s.ctx, 'vedic', SOURCE);
      const key = (o: object) => inputHash(vedic, input, { ...opts, ...o });
      expect(key({ withhold_place: false })).toBe(key({}));
      expect(key({ withhold_place: true })).not.toBe(key({}));
    });
  });

  describe('polar day and polar night are `no_sunrise` for the weekday under sunrise and for the day, and the chart is not refused', () => {
    // Tromso (69.6492 N, 18.9553 E) as a coordinate pair: the Sun does not set at the June solstice and does not rise at the December one.
    const TROMSO = { lat: 69.6492, lon: 18.9553 };
    const gone = { status: 'unavailable', reason: 'no_sunrise' };

    it.each([
      ['midnight sun', '2000-06-21T12:00:00+02:00'],
      ['polar night', '2000-12-21T12:00:00+01:00'],
    ])(
      '%s: the day block and the sunrise weekday say `no_sunrise`; the houses, the dasha and the rest are computed',
      async (_n, datetime) => {
        const e = await make(
          `Polar ${_n}`,
          born(datetime, { tz: 'Europe/Oslo', location: TROMSO }),
        );
        const v = await chart(e.id);
        expect(v).toMatchObject({ status: 'ok', code: null, reason: null });
        const p = v?.payload as VedicPayload;
        expect(p.panchang.day).toEqual(gone);
        expect(p.panchang.vara).toEqual(gone);
        expect(p.lagna.status).toBe('ok');
        expect(p.houses.status).toBe('ok'); // whole sign has no polar fallback
        expect(p.grahas.every((g) => g.house !== null)).toBe(true);
        expect(p.dasha.periods).toHaveLength(9);
        expect(p.panchang.tithi.index).toBeGreaterThan(0);
        expect(v?.rendered_text?.en).toContain(
          'there is no sunrise or sunset on this day at this place (polar day or night)',
        );
      },
    );

    it('under `day_begins: midnight` the weekday survives the missing sunrise (and the day block does not)', async () => {
      await c.ok(c.patch('/api/settings/charts', { vedic: { day_begins: 'midnight' } }));
      try {
        const e = await make(
          'Polar Midnight',
          born('2000-06-21T12:00:00+02:00', { tz: 'Europe/Oslo', location: TROMSO }),
        );
        const p = await payloadOf(e.id);
        expect(p.panchang.vara).toMatchObject({ status: 'ok', basis: 'midnight' });
        expect(p.panchang.day).toEqual(gone);
      } finally {
        await c.ok(c.patch('/api/settings/charts', { vedic: { day_begins: null } }));
      }
    });
  });
});

describe('EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no sidereal zodiac and no lunar node', () => {
  it('plain astronomy-engine (Swiss never tried) is EPHEMERIS_UNAVAILABLE / ephemeris_unavailable with no payload, the other charts untouched', async () => {
    const e = await make('Fallback Fay', born(PROBE), 'female');
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
    setEphemerisBackend(null);
    const v = await chart(e.id);
    expect(v).toMatchObject(refusal('EPHEMERIS_UNAVAILABLE', 'ephemeris_unavailable'));
    expect(v).toMatchObject({ message: expect.stringContaining('Swiss backend') });
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${e.id}/charts?as_of=${AS_OF}`));
    expect(d.charts.map((x) => x.provider_id)).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'vedic',
    ]);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'vedic')).toMatchObject({
      status: 'not_computable',
      code: 'EPHEMERIS_UNAVAILABLE',
      reason: 'ephemeris_unavailable',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'vedic')).toBe(false);
    // MCP says the same, as a typed entry with no text
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', { entity_id: e.id, as_of: AS_OF });
    const entry = parse<{
      charts: { provider_id: string; status: string; reason?: string; text?: string }[];
    }>(mcp.text).charts.find((x) => x.provider_id === 'vedic');
    expect(entry).toMatchObject({ status: 'not_computable', reason: 'ephemeris_unavailable' });
    expect(entry?.text).toBeUndefined();
  });

  it('a Swiss backend that failed to load is the same state, and a restored backend computes again', async () => {
    const e = await make('Degraded Dee', born(PROBE));
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'native module missing'));
    expect(await chart(e.id)).toMatchObject(
      refusal('EPHEMERIS_UNAVAILABLE', 'ephemeris_unavailable'),
    );
    setEphemerisBackend(swiss);
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
  });

  it('the chart is never made without the nodes: the fallback entry has no payload, and it is not cached under the Swiss key', async () => {
    const e = await make('Cache Cora', born(PROBE));
    const first = await chart(e.id);
    setEphemerisBackend(null);
    const second = await chart(e.id);
    setEphemerisBackend(swiss);
    const third = await chart(e.id);
    expect(first?.status).toBe('ok');
    expect(second?.status).toBe('not_computable');
    expect(second?.payload).toBeNull();
    expect(third?.input_hash).toBe(first?.input_hash);
  });
});

describe('OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID', () => {
  const putActive = async (active: Record<string, string>) => {
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    return c.put('/api/settings', { ...cur, method_packs: { active } });
  };
  const edit = (files: Map<string, Uint8Array>, path: string, change: (t: string) => string) =>
    files.set(path, new TextEncoder().encode(change(new TextDecoder().decode(files.get(path)))));
  const importCopy = async (change: (files: Map<string, Uint8Array>) => void) => {
    const files = await readPackDir(BUILTIN_DIR);
    // A copy under another id, published by the person (a built-in is never edited, P9).
    edit(files, 'method.yaml', (t) =>
      t.replace('id: vedic-default', 'id: vedic-alt').replace('publisher: builtin\n', ''),
    );
    change(files);
    const form = new FormData();
    form.set(
      'file',
      new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
        type: 'application/zip',
      }),
    );
    return c.request('POST', '/api/packs/import', { form });
  };
  const withAltSchool = (files: Map<string, Uint8Array>) => {
    edit(files, 'schools.yaml', (t) =>
      t.replace(
        '\nschools:\n',
        '\nschools:\n  alt-school:\n    name: { en: "Alt" }\n    source: "test"\n    dignities: bphs-degrees\n    karana: karana-western-india\n    dasha: vimshottari\n    conventions: { dasha_system: vimshottari, day_begins: sunrise }\n',
      ),
    );
    edit(files, 'year-lengths.yaml', (t) =>
      t.replace(
        /\n*$/,
        '\n  - id: alt-year\n    days: 360.5\n    names: { en: "Alt year" }\n    source: "test"\n',
      ),
    );
  };
  const notImported = async () =>
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'vedic-alt'))),
    ).toHaveLength(0);
  let person: EntityView;
  beforeAll(async () => {
    person = await make('Option Olive', born(PROBE));
  });

  it('a hostile pack is refused at import, so no bad pack can reach a chart', async () => {
    const hostile: [string, string, (t: string) => string][] = [
      [
        'a school that names a dignity table the pack lacks',
        'schools.yaml',
        (t) => t.replace('dignities: bphs-degrees', 'dignities: no-such-table'),
      ],
      [
        'a school that names a dasha table the pack lacks',
        'schools.yaml',
        (t) => t.replace('dasha: vimshottari', 'dasha: no-such-table'),
      ],
      [
        'a reserved key as a school id',
        'schools.yaml',
        (t) => t.replace('\nschools:\n', '\nschools:\n  __proto__:\n    name: { en: "x" }\n'),
      ],
      [
        'a year of twenty days',
        'year-lengths.yaml',
        (t) => t.replace('days: 365.256364', 'days: 20'),
      ],
      [
        'a dasha ring whose years do not add up',
        'dasha.yaml',
        (t) => t.replace('- { id: ketu, years: 7 }', '- { id: ketu, years: 8 }'),
      ],
    ];
    for (const [what, file, change] of hostile) {
      const res = await importCopy((files) => edit(files, file, change));
      expect(res.status, what).toBeGreaterThanOrEqual(400);
      expect(res.status, what).toBeLessThan(500);
      await notImported();
    }
  });

  it('an option outside what the code or the pack holds is OPTION_INVALID / option_invalid, never a silent default', async () => {
    // Not reachable through the API: the request schema and the save check refuse the value, and the stored settings are parsed
    // again at every read. The mapping of the state is therefore held at the function the routes call, with a source that was
    // not parsed.
    const subject = {
      birth: {
        datetime: PROBE,
        tz: 'Asia/Kolkata',
        time_known: 'exact' as const,
        location: AYODHYA,
      },
      gender: null,
      type: 'person' as const,
      property: null,
      spellings: null,
    };
    const bad: Record<string, unknown>[] = [
      { ayanamsa: 'zzz-lahiri' },
      { node: 'north-zzz' },
      { house_system: 'placidus' },
      { house_system: 'koch' },
      { dasha_levels: 6 },
      { dasha_levels: 0 },
      { dasha_levels: 2.5 },
      { day_begins: 'noon-zzz' },
      { dasha_system: 'ashtottari-zzz' },
      { year_length: 'lunar-zzz' },
    ];
    for (const o of bad) {
      const source = {
        tz: 'Asia/Kolkata',
        late_zi_next_day: false,
        ui_locale: 'en',
        charts: { vedic: { enabled: true, ...o } },
      } as unknown as ChartSource;
      const entries = await chartsAsOf(s.ctx, source, subject, {
        at: noonOf(AS_OF, source.tz),
        tz: source.tz,
      });
      const v = entries.find((e) => e.state.provider_id === 'vedic');
      expect(v?.snapshot, JSON.stringify(o)).toBeNull();
      expect(v?.state, JSON.stringify(o)).toMatchObject({
        status: 'not_computable',
        code: 'OPTION_INVALID',
        reason: 'option_invalid',
      });
      expect(JSON.stringify(v?.state)).not.toContain('zzz'); // a fixed sentence, nothing sent is echoed
    }
  });

  it('a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and a year length of it is OPTION_INVALID; the pack status says so', async () => {
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ vedic: 'vedic-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { vedic: { school: 'alt-school' } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    const own = (await chart(person.id))?.payload as VedicPayload | null;
    expect(own?.pack.school).toBe('alt-school');
    // the pack goes away behind the person's back (a restored mirror, a removed folder): the built-in stands in
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'vedic-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('SCHOOL_UNKNOWN', 'school_unknown'));
    const view = await c.ok<{
      packs: { adapter: string; fallback: object | null; choice: { status: string } | null }[];
    }>(c.get('/api/settings/charts'));
    expect(view.packs.find((x) => x.adapter === 'vedic')).toMatchObject({
      fallback: { reason: 'not_installed', wanted: 'vedic-alt' },
      choice: { status: 'unknown' },
    });
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${person.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'vedic')).toMatchObject({
      code: 'SCHOOL_UNKNOWN',
      reason: 'school_unknown',
    });
    await c.ok(c.patch('/api/settings/charts', { vedic: { school: null } }));
    await putActive({});
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('a year length of a pack that is gone is OPTION_INVALID / option_invalid (the pack is back: it computes again)', async () => {
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ vedic: 'vedic-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { vedic: { year_length: 'alt-year' } }));
    const alt = (await chart(person.id))?.payload as VedicPayload | null;
    expect(alt?.dasha.year_length).toEqual({ id: 'alt-year', days: 360.5 });
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'vedic-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('OPTION_INVALID', 'option_invalid'));
    await c.ok(c.patch('/api/settings/charts', { vedic: { year_length: null } }));
    await putActive({});
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('a save is checked against the pack only for what it changes: a stale year length does not block an unrelated PUT, a change of pack re-checks it', async () => {
    const settings = async () => {
      const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
      for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
      return cur;
    };
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ vedic: 'vedic-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { vedic: { year_length: 'alt-year' } }));
    try {
      // back to the built-in pack with the year length of the other one still saved: the pack moved, so the value is re-checked
      const back = await c.put('/api/settings', {
        ...(await settings()),
        method_packs: { active: {} },
      });
      expect(back.status).toBe(422);
      const body = (await back.json()) as { errors: { code: string; pointer: string }[] };
      expect(body.errors.map((e) => [e.code, e.pointer])).toEqual([
        ['OPTION_INVALID', '/body/charts/vedic/year_length'],
      ]);
      // the pack is gone behind the person's back: the saved value is stale, and a save that does not touch it goes through
      await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'vedic-alt')));
      await s.ctx.packs.reload();
      const cur = await settings();
      const other = await c.put('/api/settings', {
        ...cur,
        late_zi_next_day: !cur.late_zi_next_day,
      });
      expect(other.status).toBe(200);
      await c.ok(c.put('/api/settings', { ...cur, late_zi_next_day: cur.late_zi_next_day }));
    } finally {
      await c.ok(c.patch('/api/settings/charts', { vedic: { year_length: null } }));
      await putActive({});
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess', async () => {
    const before = await s.ctx.db.rows(
      s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'vedic-default')),
    );
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'vedic-default')));
    await s.ctx.packs.reload();
    try {
      expect(await chart(person.id)).toMatchObject(
        refusal('CHART_DATA_INVALID', 'chart_data_invalid'),
      );
      // The built-in systems are not touched by it.
      const d = await c.ok<EntityCharts>(c.get(`/api/entities/${person.id}/charts?as_of=${AS_OF}`));
      expect(d.charts.map((x) => x.provider_id)).toEqual([
        'ziwei',
        'bazi',
        'western-astrology',
        'vedic',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});

// MM.5c typed states (SPEC 12.17, status 8.1): a KP chart that cannot be computed is a state with an exact `code` and `reason`, never a
// guess and never an error. The codes of this system are BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN, DATE_OUT_OF_RANGE, OPTION_INVALID,
// SCHOOL_UNKNOWN, CHART_DATA_INVALID and EPHEMERIS_UNAVAILABLE; no gender is asked for and the place is optional (GENDER_* and
// LONGITUDE_REQUIRED never happen), and no new code or reason exists. The cusps, the one part that needs a place, are
// `{ status: 'unavailable', reason }` INSIDE a computed chart: `location_required` (no place) and `place_withheld` (the place gate);
// neither refuses the chart. The astronomy-engine fallback has no sidereal zodiac, no lunar node and no houses, so it gives
// EPHEMERIS_UNAVAILABLE, never a chart without Rahu and Ketu. Fixtures are coordinate pairs and instants, no person.
import { join } from 'node:path';
import type { EntityCharts, EntityDetail, EntityView, KpPayload } from '@seshatlas/core';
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
const BUILTIN_DIR = join(import.meta.dirname, '../../../../packages/packs/methods/kp-default');
const AS_OF = '2026-06-15';
/** Ayodhya as a coordinate pair (not a person's place), the probe of status 7.3. */
const AYODHYA = { lat: 26.7922, lon: 82.1998 };
const PROBE = '1990-01-15T12:00:00+05:30';

beforeAll(async () => {
  swiss = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  setEphemerisBackend(swiss);
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { kp: { enabled: true } }));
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
    (x) => x.provider_id === 'kp',
  );
const payloadOf = async (id: string) => (await chart(id))?.payload as KpPayload;
const refusal = (code: string, reason: string) => ({
  provider_id: 'kp',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});

describe('BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE', () => {
  it('an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same, with no snapshot)', async () => {
    const e = await make('No Birth');
    expect(await chart(e.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'kp')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'kp')).toBe(false);
  });

  it('a date-only and an unknown time are BIRTH_TIME_UNKNOWN / birth_time_unknown: the Moon and the cusps need the time', async () => {
    for (const time_known of ['date_only', 'unknown']) {
      const e = await make(`Time ${time_known}`, born(PROBE, { time_known }));
      expect(await chart(e.id), time_known).toMatchObject(
        refusal('BIRTH_TIME_UNKNOWN', 'birth_time_unknown'),
      );
      const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
      expect(page.chart_states.find((x) => x.provider_id === 'kp')).toMatchObject({
        code: 'BIRTH_TIME_UNKNOWN',
        reason: 'birth_time_unknown',
      });
      expect(page.derived_charts.some((x) => x.provider_id === 'kp')).toBe(false);
    }
  });

  it('an approximate time is computed, and flagged in the state, the payload and the text', async () => {
    const e = await make('Approx Ann', born(PROBE, { time_known: 'approximate' }));
    const v = await chart(e.id);
    expect(v).toMatchObject({ status: 'ok', approximate_time: true });
    expect((v?.payload as KpPayload | null)?.approximate_time).toBe(true);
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

describe('part-level reasons: the cusps need a place and are unavailable inside a computed chart', () => {
  it('no place is `location_required` for the cusps; the nine bodies are computed, to the byte as with a place', async () => {
    const withPlace = await make('With Place', born(PROBE));
    const without = await make('Without Place', born(PROBE, { location: null }));
    const a = await payloadOf(withPlace.id);
    const b = await payloadOf(without.id);
    expect(b.cusps).toEqual({ status: 'unavailable', reason: 'location_required' });
    expect(a.cusps.status).toBe('ok');
    expect(b.planets).toEqual(a.planets);
    expect(b.options).toEqual(a.options);
    expect(b.pack).toEqual(a.pack);
    expect(b.library).toEqual({ swisseph: swiss.version });
    expect(await chart(without.id)).toMatchObject({ status: 'ok', code: null, reason: null });
    // The text says why, in words, and shows no empty table.
    const text = (await chart(without.id))?.rendered_text?.en ?? '';
    expect(text).toContain('Not shown: the birth place (latitude and longitude) is not known');
    expect(text).not.toContain('| Cusp |');
    expect(text).toContain('| Sun | 271.2203 |'); // the planets table is there
  });

  describe('the place gate (`withhold_place`)', () => {
    const SOURCE: ChartSource = {
      tz: 'Asia/Kolkata',
      late_zi_next_day: false,
      ui_locale: 'en',
      charts: { kp: { enabled: true } },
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
    const run = async (withholdPlace: boolean) => {
      const entries = await chartsAsOf(s.ctx, SOURCE, SUBJECT, WHEN, {
        withholdPlace,
        force: true,
      });
      const v = entries.find((x) => x.state.provider_id === 'kp');
      expect(v?.state).toMatchObject({ status: 'ok', code: null, reason: null });
      return v?.snapshot;
    };

    it('withheld is `place_withheld` for the cusps, nothing is replaced by a place-free reading, and the lords of the nine bodies do not change', async () => {
      const open = await run(false);
      const shut = await run(true);
      const [a, b] = [open?.payload as KpPayload, shut?.payload as KpPayload];
      expect(b.cusps).toEqual({ status: 'unavailable', reason: 'place_withheld' });
      expect(b.planets).toEqual(a.planets);
      expect(shut?.rendered_text?.en).toContain(
        'Not shown: the birth place is not part of this export',
      );
      expect(shut?.rendered_text?.en).not.toContain('| Cusp |');
    });

    it('no place and a withheld place differ in the reason only; the flag is in the cache key only when it is true', () => {
      const kp = getProvider('kp');
      if (!kp) throw new Error('kp provider');
      const input = { occurred_at: WHEN.at, tz: WHEN.tz, birth: SUBJECT.birth, gender: null };
      const opts = chartOptionsFor(s.ctx, 'kp', SOURCE);
      const key = (o: object) => inputHash(kp, input, { ...opts, ...o });
      expect(key({ withhold_place: false })).toBe(key({}));
      expect(key({ withhold_place: true })).not.toBe(key({}));
    });
  });

  it('inside the polar circle the chart is not refused: Porphyry cusps, labelled, with the fallback recorded', async () => {
    const e = await make(
      'Polar Pia',
      born('2000-06-21T12:00:00+02:00', {
        tz: 'Europe/Oslo',
        location: { lat: 69.6492, lon: 18.9553 },
      }),
    );
    const v = await chart(e.id);
    expect(v).toMatchObject({ status: 'ok', code: null, reason: null });
    const p = v?.payload as KpPayload;
    expect(p.cusps).toMatchObject({ status: 'ok', used: 'porphyry', fallback: 'polar_latitude' });
    expect(v?.rendered_text?.en).toContain(
      'this system is undefined inside the polar circle; Porphyry is used',
    );
  });
});

describe('EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no sidereal zodiac, no lunar node and no houses', () => {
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
      'kp',
    ]);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'kp')).toMatchObject({
      status: 'not_computable',
      code: 'EPHEMERIS_UNAVAILABLE',
      reason: 'ephemeris_unavailable',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'kp')).toBe(false);
    // MCP says the same, as a typed entry with no text
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', { entity_id: e.id, as_of: AS_OF });
    const entry = parse<{
      charts: { provider_id: string; status: string; reason?: string; text?: string }[];
    }>(mcp.text).charts.find((x) => x.provider_id === 'kp');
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
      t.replace('id: kp-default', 'id: kp-alt').replace('publisher: builtin\n', ''),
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
  /** A second school over the same table: a school only names the table it uses. */
  const withAltSchool = (files: Map<string, Uint8Array>) =>
    edit(files, 'schools.yaml', (t) =>
      t.replace(
        '\nschools:\n',
        '\nschools:\n  alt-school:\n    name: { en: "Alt" }\n    source: "test"\n    table: default\n',
      ),
    );
  const notImported = async () =>
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'kp-alt'))),
    ).toHaveLength(0);
  let person: EntityView;
  beforeAll(async () => {
    person = await make('Option Olive', born(PROBE));
  });

  it('a hostile pack is refused at import, so no bad pack can reach a chart', async () => {
    const hostile: [string, string, (t: string) => string][] = [
      [
        'a school that names a table the pack lacks',
        'schools.yaml',
        (t) => t.replace('table: default', 'table: no-such-table'),
      ],
      [
        'a reserved key as a school id',
        'schools.yaml',
        (t) => t.replace('\nschools:\n', '\nschools:\n  __proto__:\n    name: { en: "x" }\n'),
      ],
      [
        'a ring whose years do not add up',
        'proportions.yaml',
        (t) => t.replace('- { id: ketu, years: 7 }', '- { id: ketu, years: 8 }'),
      ],
      [
        'a sign lord that is not in the ring',
        'signs.yaml',
        (t) =>
          t.replace(
            '{ id: mesha, latin: Mesha, lord: mars }',
            '{ id: mesha, latin: Mesha, lord: pluto }',
          ),
      ],
      [
        'a table row that leaves a gap',
        'table.yaml',
        (t) =>
          t.replace(
            '{ row: 1, from: 0, to: 2800, nak: 1, sub: ketu }',
            '{ row: 1, from: 0, to: 2700, nak: 1, sub: ketu }',
          ),
      ],
      [
        'a table row whose nakshatra does not match its place',
        'table.yaml',
        (t) =>
          t.replace(
            '{ row: 1, from: 0, to: 2800, nak: 1, sub: ketu }',
            '{ row: 1, from: 0, to: 2800, nak: 2, sub: ketu }',
          ),
      ],
      [
        'a table row with a sub lord that is not in the ring',
        'table.yaml',
        (t) =>
          t.replace(
            '{ row: 1, from: 0, to: 2800, nak: 1, sub: ketu }',
            '{ row: 1, from: 0, to: 2800, nak: 1, sub: pluto }',
          ),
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
      { node: 'north-zzz' },
      { node: 'TRUE' },
      { node: 5 },
      { node: true },
      { sub_sub: 'yes-zzz' },
      { sub_sub: 1 },
      { sub_sub: 'false' },
    ];
    for (const o of bad) {
      const source = {
        tz: 'Asia/Kolkata',
        late_zi_next_day: false,
        ui_locale: 'en',
        charts: { kp: { enabled: true, ...o } },
      } as unknown as ChartSource;
      const entries = await chartsAsOf(s.ctx, source, subject, {
        at: noonOf(AS_OF, source.tz),
        tz: source.tz,
      });
      const v = entries.find((e) => e.state.provider_id === 'kp');
      expect(v?.snapshot, JSON.stringify(o)).toBeNull();
      expect(v?.state, JSON.stringify(o)).toMatchObject({
        status: 'not_computable',
        code: 'OPTION_INVALID',
        reason: 'option_invalid',
      });
      expect(JSON.stringify(v?.state)).not.toContain('zzz'); // a fixed sentence, nothing sent is echoed
    }
  });

  it('a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown; the pack status says so', async () => {
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ kp: 'kp-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { kp: { school: 'alt-school' } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    const own = (await chart(person.id))?.payload as KpPayload | null;
    expect(own?.pack).toMatchObject({ pack: 'kp-alt@1.0.0', school: 'alt-school' });
    // the pack goes away behind the person's back (a restored mirror, a removed folder): the built-in stands in
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'kp-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('SCHOOL_UNKNOWN', 'school_unknown'));
    const view = await c.ok<{
      packs: { adapter: string; fallback: object | null; choice: { status: string } | null }[];
    }>(c.get('/api/settings/charts'));
    expect(view.packs.find((x) => x.adapter === 'kp')).toMatchObject({
      fallback: { reason: 'not_installed', wanted: 'kp-alt' },
      choice: { status: 'unknown' },
    });
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${person.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'kp')).toMatchObject({
      code: 'SCHOOL_UNKNOWN',
      reason: 'school_unknown',
    });
    await c.ok(c.patch('/api/settings/charts', { kp: { school: null } }));
    await putActive({});
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('a save is checked against the pack only for what it changes: a stale school does not block an unrelated PUT, a change of pack re-checks it', async () => {
    const settings = async () => {
      const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
      for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
      return cur;
    };
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ kp: 'kp-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { kp: { school: 'alt-school' } }));
    try {
      // back to the built-in pack with the school of the other one still saved: the pack moved, so the value is re-checked
      const back = await c.put('/api/settings', {
        ...(await settings()),
        method_packs: { active: {} },
      });
      expect(back.status).toBe(422);
      const body = (await back.json()) as { errors: { code: string; pointer: string }[] };
      expect(body.errors.map((e) => [e.code, e.pointer])).toEqual([
        ['CHART_SCHOOL_UNKNOWN', '/body/charts/kp/school'],
      ]);
      // the pack is gone behind the person's back: the saved value is stale, and a save that does not touch it goes through
      await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'kp-alt')));
      await s.ctx.packs.reload();
      const cur = await settings();
      const other = await c.put('/api/settings', {
        ...cur,
        late_zi_next_day: !cur.late_zi_next_day,
      });
      expect(other.status).toBe(200);
      await c.ok(c.put('/api/settings', { ...cur, late_zi_next_day: cur.late_zi_next_day }));
    } finally {
      await c.ok(c.patch('/api/settings/charts', { kp: { school: null } }));
      await putActive({});
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess', async () => {
    const before = await s.ctx.db.rows(
      s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'kp-default')),
    );
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'kp-default')));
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
        'kp',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});

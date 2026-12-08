// MM.6 typed states (SPEC 12.12, status 8.1): a Human Design chart that cannot be computed is a state with an exact `code` and
// `reason`, never a guess and never an error. The codes of this system are BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN,
// DATE_OUT_OF_RANGE, OPTION_INVALID, SCHOOL_UNKNOWN, CHART_DATA_INVALID and EPHEMERIS_UNAVAILABLE; no gender and no place is ever
// asked for (GENDER_* and LONGITUDE_REQUIRED never happen), and no new code or reason exists. A save refuses a bad school up front
// (see human-design-switch.test.ts), so the option states are reached the way a person can reach them: a school saved for a pack
// that later goes away. The astronomy-engine fallback has no lunar node, so it gives EPHEMERIS_UNAVAILABLE, never a chart
// without the nodes.
import { join } from 'node:path';
import type { EntityCharts, EntityDetail, EntityView } from '@seshatlas/core';
import { degradedBackend, setEphemerisBackend } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
const BUILTIN_DIR = join(
  import.meta.dirname,
  '../../../../packages/packs/methods/human-design-default',
);
const AS_OF = '2026-06-15';

beforeAll(async () => {
  swiss = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  setEphemerisBackend(swiss);
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: true } }));
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
beforeEach(() => setEphemerisBackend(swiss));

const born = (datetime: string, o: { time_known?: string; tz?: string } = {}) => ({
  calendar: 'solar',
  datetime,
  tz: o.tz ?? 'Asia/Kuala_Lumpur',
  time_known: o.time_known ?? 'exact',
});
/** No gender and no place: neither is read, and the built-in systems that need a gender refuse the entry before they compute. */
const make = (name: string, birth?: Record<string, unknown>) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, ...(birth ? { birth } : {}) }),
    201,
  );
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'human-design',
  );
const refusal = (code: string, reason: string) => ({
  provider_id: 'human-design',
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
    expect(page.chart_states.find((x) => x.provider_id === 'human-design')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'human-design')).toBe(false);
  });

  it('a date-only and an unknown time are BIRTH_TIME_UNKNOWN / birth_time_unknown: the design moment and the Moon need the time', async () => {
    for (const time_known of ['date_only', 'unknown']) {
      const e = await make(`Time ${time_known}`, born('2000-08-16T12:00:00+08:00', { time_known }));
      expect(await chart(e.id), time_known).toMatchObject(
        refusal('BIRTH_TIME_UNKNOWN', 'birth_time_unknown'),
      );
      const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
      expect(page.chart_states.find((x) => x.provider_id === 'human-design')).toMatchObject({
        code: 'BIRTH_TIME_UNKNOWN',
        reason: 'birth_time_unknown',
      });
      expect(page.derived_charts.some((x) => x.provider_id === 'human-design')).toBe(false);
    }
  });

  it('an approximate time is computed, and flagged (the hour-dependent parts may be wrong)', async () => {
    const e = await make(
      'Approx Ann',
      born('2000-08-16T04:00:00+08:00', { time_known: 'approximate' }),
    );
    const h = await chart(e.id);
    expect(h).toMatchObject({ status: 'ok', approximate_time: true });
    expect((h?.payload as { approximate_time?: boolean } | null)?.approximate_time).toBe(true);
    expect(h?.rendered_text?.en).toContain('Birth time is approximate');
  });

  it('no gender and no place is asked for: neither state exists, and a birth with no place is computed', async () => {
    const e = await make('No Place No Gender', born('2000-08-16T04:00:00+08:00'));
    expect(await chart(e.id)).toMatchObject({ status: 'ok', code: null, reason: null });
  });

  it('a birth whose design moment falls before the year 1000 is DATE_OUT_OF_RANGE / date_out_of_range, never a guess', async () => {
    // About 88 days before 1000-03-01 is in the year 999: the birth is in range, the design moment is not.
    const e = await make(
      'Design 999',
      born('1000-03-01T12:00:00+00:00', { tz: 'UTC', time_known: 'exact' }),
    );
    const h = await chart(e.id);
    expect(h).toMatchObject(refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'));
    expect(h).toMatchObject({ message: expect.stringContaining('design moment') });
  });

  it('a birth before the year 1000 and one after the year 3000 are DATE_OUT_OF_RANGE, and the edges are computed', async () => {
    const sub = (datetime: string, name: string) =>
      make(name, born(datetime, { tz: 'UTC', time_known: 'exact' }));
    expect(await chart((await sub('0999-06-15T12:00:00+00:00', 'Year 999')).id)).toMatchObject(
      refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
    );
    expect(await chart((await sub('3001-01-01T12:00:00+00:00', 'Year 3001')).id)).toMatchObject(
      refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
    );
    for (const [datetime, name] of [
      ['1000-04-30T12:00:00+00:00', 'Edge 1000'],
      ['2999-12-31T12:00:00+00:00', 'Edge 2999'],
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
    expect(raw).not.toMatch(/3001|Sara|Secret/);
  });
});

describe('EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no lunar node', () => {
  it('plain astronomy-engine (Swiss never tried) is EPHEMERIS_UNAVAILABLE / ephemeris_unavailable with no payload, the other charts untouched', async () => {
    const e = await make('Fallback Fay', born('2000-08-16T04:00:00+08:00'));
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
    setEphemerisBackend(null);
    const h = await chart(e.id);
    expect(h).toMatchObject(refusal('EPHEMERIS_UNAVAILABLE', 'ephemeris_unavailable'));
    expect(h).toMatchObject({ message: expect.stringContaining('Swiss backend') });
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${e.id}/charts?as_of=${AS_OF}`));
    expect(d.charts.map((x) => x.provider_id)).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'human-design',
    ]);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'human-design')).toMatchObject({
      status: 'not_computable',
      code: 'EPHEMERIS_UNAVAILABLE',
      reason: 'ephemeris_unavailable',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'human-design')).toBe(false);
    // MCP says the same, as a typed entry with no text
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', { entity_id: e.id, as_of: AS_OF });
    const entry = parse<{
      charts: { provider_id: string; status: string; reason?: string; text?: string }[];
    }>(mcp.text).charts.find((x) => x.provider_id === 'human-design');
    expect(entry).toMatchObject({ status: 'not_computable', reason: 'ephemeris_unavailable' });
    expect(entry?.text).toBeUndefined();
  });

  it('a Swiss backend that failed to load is the same state, and a restored backend computes again', async () => {
    const e = await make('Degraded Dee', born('2000-08-16T04:00:00+08:00'));
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'native module missing'));
    expect(await chart(e.id)).toMatchObject(
      refusal('EPHEMERIS_UNAVAILABLE', 'ephemeris_unavailable'),
    );
    setEphemerisBackend(swiss);
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
  });

  it('the chart is never made without the nodes: no entry of the fallback has a payload, and the entry is not cached under the Swiss key', async () => {
    const e = await make('Cache Cora', born('2000-08-16T04:00:00+08:00'));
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
      t
        .replace('id: human-design-default', 'id: human-design-alt')
        .replace('publisher: builtin\n', ''),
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
  const withAltSchool = (files: Map<string, Uint8Array>) =>
    edit(files, 'schools.yaml', (t) =>
      t.replace(
        '\nschools:\n',
        '\nschools:\n  alt-school:\n    name: { en: "Alt" }\n    source: "test"\n    wheel: default\n    centres: default\n    channels: default\n    type: type-narrow\n    authority: authority-by-type\n    crosses: default\n',
      ),
    );
  const notImported = async () =>
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'human-design-alt')),
      ),
    ).toHaveLength(0);
  let person: EntityView;
  beforeAll(async () => {
    person = await make('Option Olive', born('2008-01-02T12:00:00+08:00'));
  });

  it('a hostile pack is refused at import, so no bad pack can reach a chart', async () => {
    const hostile: [string, string, (t: string) => string][] = [
      [
        'a school that names a table the pack lacks',
        'schools.yaml',
        (t) => t.replace('type: type-default', 'type: no-such-table'),
      ],
      [
        'a reserved key as a school id',
        'schools.yaml',
        (t) => t.replace('\nschools:\n', '\nschools:\n  __proto__:\n    name: { en: "x" }\n'),
      ],
      [
        'a channel that names a gate outside 1 to 64',
        'channels.yaml',
        (t) => t.replace('"47-64"', '"47-65"'),
      ],
    ];
    for (const [what, file, change] of hostile) {
      const res = await importCopy((files) => edit(files, file, change));
      expect(res.status, what).toBeGreaterThanOrEqual(400);
      expect(res.status, what).toBeLessThan(500);
      await notImported();
    }
  });

  it('a node outside the closed set is OPTION_INVALID / option_invalid, never a silent default', async () => {
    // Not reachable through the API: the request schema refuses the value at save, and the stored settings are parsed again at
    // every read. The mapping of the state is therefore held at the function the routes call, with a source that was not parsed.
    const subject = {
      birth: {
        datetime: '2008-01-02T12:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'exact' as const,
      },
      gender: null,
      type: 'person' as const,
      property: null,
      spellings: null,
    };
    for (const node of ['north-zzz', 'mean ', 5]) {
      const source = {
        tz: 'Asia/Kuala_Lumpur',
        late_zi_next_day: false,
        ui_locale: 'en',
        charts: { human_design: { enabled: true, node } },
      } as unknown as ChartSource;
      const entries = await chartsAsOf(s.ctx, source, subject, {
        at: noonOf(AS_OF, source.tz),
        tz: source.tz,
      });
      const h = entries.find((e) => e.state.provider_id === 'human-design');
      expect(h?.snapshot, String(node)).toBeNull();
      expect(h?.state, String(node)).toMatchObject({
        status: 'not_computable',
        code: 'OPTION_INVALID',
        reason: 'option_invalid',
      });
      expect(JSON.stringify(h?.state)).not.toContain('zzz'); // a fixed sentence, nothing sent is echoed
    }
  });

  it('a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and the pack status says so', async () => {
    expect((await importCopy(withAltSchool)).status).toBe(201);
    expect((await putActive({ 'human-design': 'human-design-alt' })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { human_design: { school: 'alt-school' } }));
    expect(await chart(person.id)).toMatchObject({ status: 'ok' });
    const own = (await chart(person.id))?.payload as { pack: { school: string } } | undefined;
    expect(own?.pack.school).toBe('alt-school');
    // the pack goes away behind the person's back (a restored mirror, a removed folder): the built-in stands in
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'human-design-alt')));
    await s.ctx.packs.reload();
    expect(await chart(person.id)).toMatchObject(refusal('SCHOOL_UNKNOWN', 'school_unknown'));
    const view = await c.ok<{
      packs: { adapter: string; fallback: object | null; choice: { status: string } | null }[];
    }>(c.get('/api/settings/charts'));
    expect(view.packs.find((x) => x.adapter === 'human-design')).toMatchObject({
      fallback: { reason: 'not_installed', wanted: 'human-design-alt' },
      choice: { status: 'unknown' },
    });
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${person.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'human-design')).toMatchObject({
      code: 'SCHOOL_UNKNOWN',
      reason: 'school_unknown',
    });
    await c.ok(c.patch('/api/settings/charts', { human_design: { school: null } }));
    await putActive({});
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess', async () => {
    const before = await s.ctx.db.rows(
      s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'human-design-default')),
    );
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'human-design-default')));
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
        'human-design',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});

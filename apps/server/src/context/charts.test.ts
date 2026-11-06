// Entity charts (M6, ADR-0047): 紫微斗数, 八字 and the western natal chart for an entity, as typed states and
// calculations (never a guess, never interpretation), the as-of route with its ETag, the chart settings, and
// the performance of listing many entities. The privacy matrix (bundle, export, MCP) is in charts-privacy.test.ts.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  baziProvider,
  type ChartSettings,
  DEFAULT_CHART_SETTINGS,
  type EntityCharts,
  type EntityDetail,
  type EntityView,
  lunarProvider,
  moonProvider,
  westernAstrologyProvider,
  ziweiProvider,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { clearChartCache } from './charts.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

// 2000-08-16 寅时, female: the hand-derived chart of the core tests (命宫 午, 木三局; 庚辰 甲申 丙午 庚寅).
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const make = (name: string, over: Record<string, unknown> = {}) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, gender: 'female', birth: BORN, ...over }),
    201,
  );
const page = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));
const charts = (id: string, q = '') => c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts${q}`));
const patchCharts = (body: unknown) => c.ok<ChartSettings>(c.patch('/api/settings/charts', body));
const states = (d: EntityDetail) =>
  d.chart_states.map((x) => [x.provider_id, x.status, x.reason] as const);
const footer = (id: string) =>
  `Computed by ${id} v1. This is a calculation, not an interpretation.`;

const spies = () => [
  vi.spyOn(lunarProvider, 'compute'),
  vi.spyOn(moonProvider, 'compute'),
  vi.spyOn(ziweiProvider, 'compute'),
  vi.spyOn(baziProvider, 'compute'),
  vi.spyOn(westernAstrologyProvider, 'compute'),
];
const calls = (xs: ReturnType<typeof spies>) => xs.map((x) => x.mock.calls.length);

describe('derived charts of an entity', () => {
  it('computes 紫微, 八字 and the western natal chart next to lunar and moon', async () => {
    const e = await make('Chart Cho');
    const d = await page(e.id);
    expect(d.derived_charts.map((x) => x.provider_id)).toEqual([
      'lunar',
      'moon',
      'ziwei',
      'bazi',
      'western-astrology',
    ]);
    expect(states(d)).toEqual([
      ['ziwei', 'ok', null],
      ['bazi', 'ok', null],
      ['western-astrology', 'ok', null],
    ]);
    const [ziwei, bazi, western] = d.derived_charts.slice(2);
    const z = ziwei?.payload as {
      astrolabe: Record<string, unknown>;
      options: { language: string };
    };
    expect(z.astrolabe).toMatchObject({
      earthlyBranchOfSoulPalace: '午',
      earthlyBranchOfBodyPalace: '戌',
      fiveElementsClass: '木三局',
    });
    expect(z.options.language).toBe('zh-CN'); // `auto`, English interface: iztro's English names are poor
    const b = bazi?.payload as { pillars: Record<string, { ganzhi: string }> };
    expect(Object.values(b.pillars).map((x) => x.ganzhi)).toEqual(['庚辰', '甲申', '丙午', '庚寅']);
    const w = western?.payload as {
      natal: { status: string; bodies: { body: string; sign: string }[] };
      transit_to_natal: unknown[];
    };
    expect(w.natal.status).toBe('ok');
    expect(w.natal.bodies.find((x) => x.body === 'sun')?.sign).toBe('leo');
    expect(w.transit_to_natal.length).toBeGreaterThan(0);
    // as of today (the test clock: 2026-10-31 in Kuala Lumpur), in the owner's zone
    expect(ziwei?.as_of).toBe('2026-10-31T12:00:00+08:00');
    for (const x of d.derived_charts.slice(2))
      expect(Object.keys(x.rendered_text).sort(), x.provider_id).toEqual(['en', 'zh-CN', 'zh-TW']);
  });

  it('says why a chart is missing (a typed state, never a guess) and updates when the data does', async () => {
    const none = await make('No Birth', { birth: null });
    const noneDetail = await page(none.id);
    expect(noneDetail.derived_charts).toEqual([]);
    expect(states(noneDetail).map((x) => x[2])).toEqual([
      'birth_missing',
      'birth_missing',
      'birth_missing',
    ]);

    const noGender = await make('No Gender', { gender: null });
    const g = await page(noGender.id);
    expect(states(g)).toEqual([
      ['ziwei', 'not_computable', 'gender_missing'],
      ['bazi', 'not_computable', 'gender_missing'],
      ['western-astrology', 'ok', null], // a natal chart needs no gender
    ]);
    expect(g.chart_states[0]).toMatchObject({ code: 'GENDER_REQUIRED' });
    expect(g.chart_states[0]?.message).toBeTruthy();

    // `other` has no 阴阳 direction until the owner says how to read it
    await c.ok(c.patch(`/api/entities/${noGender.id}`, { gender: 'other' }));
    expect(states(await page(noGender.id)).map((x) => x[2])).toEqual([
      'gender_unsupported',
      'gender_unsupported',
      null,
    ]);
    await patchCharts({ ziwei: { gender_other_as: 'male' } });
    const asMale = await page(noGender.id);
    expect(states(asMale).map((x) => x[1])).toEqual(['ok', 'ok', 'ok']);
    expect(asMale.derived_charts.find((x) => x.provider_id === 'bazi')?.payload).toMatchObject({
      gender_used: 'male',
    });
    await patchCharts({ ziwei: { gender_other_as: null } });
    expect(states(await page(noGender.id)).map((x) => x[2])).toEqual([
      'gender_unsupported',
      'gender_unsupported',
      null,
    ]);

    // a date without a time of day: no chart at all (ADR-0026)
    for (const k of ['date_only', 'unknown']) {
      const e = await make(`Untimed ${k}`, { birth: { ...BORN, time_known: k } });
      const d = await page(e.id);
      expect(d.derived_charts, k).toEqual([]);
      expect(
        states(d).map((x) => x[2]),
        k,
      ).toEqual(['birth_time_unknown', 'birth_time_unknown', 'birth_time_unknown']);
    }

    // approximate: computed, and flagged
    const approx = await make('About Right', { birth: { ...BORN, time_known: 'approximate' } });
    expect((await page(approx.id)).chart_states.map((x) => x.approximate_time)).toEqual([
      true,
      true,
      true,
    ]);
    expect((await page(approx.id)).derived_charts.length).toBe(5);

    // the time becomes unknown: the stored charts go
    await c.ok(
      c.patch(`/api/entities/${approx.id}`, { birth: { ...BORN, time_known: 'unknown' } }),
    );
    expect((await page(approx.id)).derived_charts).toEqual([]);
  });

  it('needs a longitude for true solar time and never falls back to the zone', async () => {
    const e = await make('No Longitude');
    await patchCharts({ ziwei: { true_solar_time: true } });
    try {
      expect(states(await page(e.id)).map((x) => x[2])).toEqual(['longitude_missing', null, null]);
      const located = await make('With Longitude', {
        birth: { ...BORN, location: { name: 'KL', lat: 3.14, lon: 101.69 } },
      });
      const d = await page(located.id);
      expect(states(d).map((x) => x[1])).toEqual(['ok', 'ok', 'ok']);
      const z = d.derived_charts.find((x) => x.provider_id === 'ziwei')?.payload as {
        birth: { true_solar_shift_seconds: number };
      };
      expect(typeof z.birth.true_solar_shift_seconds).toBe('number');
    } finally {
      await patchCharts({ ziwei: { true_solar_time: false } });
    }
  });

  it('writes only calculated tables and the fixed footer, in every language', async () => {
    const e = await make('Plain Pat');
    const r = await charts(e.id);
    expect(r.charts.map((x) => x.provider_id)).toEqual(['ziwei', 'bazi', 'western-astrology']);
    for (const ch of r.charts)
      for (const [locale, text] of Object.entries(ch.rendered_text ?? {})) {
        const lines = text.split('\n').filter((l) => l.trim());
        expect(lines.at(-1), `${ch.provider_id} ${locale}`).toBe(footer(ch.provider_id));
        expect(text.split(footer(ch.provider_id)).length - 1).toBe(1);
        // headings, bullets of facts and table rows only: no sentence of advice
        for (const l of lines.slice(0, -1))
          expect(l, `${ch.provider_id} ${locale}`).toMatch(/^(#|\||- )/);
      }
  });
});

describe('GET /api/entities/:id/charts', () => {
  it('reads as of a date (default today in the owner zone): payload and Markdown per locale', async () => {
    const e = await make('As Of Ann');
    const today = await charts(e.id);
    expect(today).toMatchObject({
      entity_id: e.id,
      as_of: '2026-10-31',
      as_of_at: '2026-10-31T12:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
    });
    const later = await charts(e.id, '?as_of=2030-02-05');
    expect(later).toMatchObject({ as_of: '2030-02-05', as_of_at: '2030-02-05T12:00:00+08:00' });
    const at = (r: EntityCharts) =>
      ((r.charts[0]?.payload ?? {}) as { as_of: { date: string } }).as_of.date;
    expect(at(today)).not.toBe(at(later));
    // the natal chart does not depend on the date; the periods do
    const natal = (r: EntityCharts) =>
      ((r.charts[0]?.payload ?? {}) as { astrolabe: unknown }).astrolabe;
    expect(natal(later)).toEqual(natal(today));
    expect(later.charts[0]?.rendered_text?.en).not.toBe(today.charts[0]?.rendered_text?.en);
    expect(later.charts[0]).toMatchObject({ status: 'ok', provider_version: '1', code: null });
  });

  it('carries an ETag and answers 304 without computing anything; settings and dates change it', async () => {
    const e = await make('Etag Eve');
    const url = `/api/entities/${e.id}/charts?as_of=2028-03-04`;
    const first = await c.get(url);
    const etag = first.headers.get('etag') ?? '';
    expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
    expect(first.headers.get('cache-control')).toBe('private, no-cache');
    await first.text();

    clearChartCache();
    const xs = spies();
    const again = await c.get(url, { headers: { 'if-none-match': etag } });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
    expect(calls(xs)).toEqual([0, 0, 0, 0, 0]);
    // without the header it is computed once and then served from the cache
    await (await c.get(url)).text();
    expect(calls(xs).slice(2)).toEqual([1, 1, 1]);
    await (await c.get(url)).text();
    expect(calls(xs).slice(2)).toEqual([1, 1, 1]);
    for (const x of xs) x.mockRestore();

    const other = await c.get(`/api/entities/${e.id}/charts?as_of=2028-03-05`);
    expect(other.headers.get('etag')).not.toBe(etag);
    await other.text();
    await patchCharts({ ziwei: { algorithm: 'zhongzhou' } });
    try {
      const changed = await c.get(url, { headers: { 'if-none-match': etag } });
      expect(changed.status).toBe(200);
      expect(changed.headers.get('etag')).not.toBe(etag);
      expect(((await changed.json()) as EntityCharts).charts[0]?.payload).toMatchObject({
        options: { algorithm: 'zhongzhou' },
      });
    } finally {
      await patchCharts({ ziwei: { algorithm: 'default' } });
    }
    // a changed birth changes the tag too
    await c.ok(
      c.patch(`/api/entities/${e.id}`, {
        birth: { ...BORN, datetime: '2000-08-16T05:00:00+08:00' },
      }),
    );
    expect((await c.get(url)).headers.get('etag')).not.toBe(etag);
  });

  it('refuses hostile as_of values and unknown entities without a server error', async () => {
    const e = await make('Hostile Hal');
    for (const q of [
      '?as_of=2026-02-30',
      '?as_of=2026-13-01',
      '?as_of=2026-1-1',
      '?as_of=9999-12-31',
      '?as_of=0001-01-01',
      '?as_of=1899-12-31',
      '?as_of=2101-01-01',
      '?as_of=2026-10-31T00:00:00Z',
      '?as_of=',
      '?as_of=x',
      `?as_of=${encodeURIComponent("2026-01-01'; DROP TABLE entities;--")}`,
      '?as_of=2026-01-01&as_of=2026-01-02',
      '?as_of=2026-01-01&extra=1',
    ]) {
      const res = await c.get(`/api/entities/${e.id}/charts${q}`);
      expect(res.status, q).toBe(422);
      expect(((await res.json()) as { code: string }).code, q).toBe('VALIDATION_FAILED');
    }
    // the edges of the range work
    for (const day of ['1900-01-01', '2100-12-31']) {
      const r = await charts(e.id, `?as_of=${day}`);
      expect(
        r.charts.map((x) => x.status),
        day,
      ).toEqual(['ok', 'ok', 'ok']);
    }
    expect((await c.get('/api/entities/01a1915b-e080-7257-b9b2-4b8f561d0000/charts')).status).toBe(
      404,
    );
  });

  it('lists a missing input as a state, with no payload', async () => {
    const e = await make('Gap Gil', { gender: null });
    const r = await charts(e.id);
    expect(r.charts.map((x) => [x.provider_id, x.status, x.reason])).toEqual([
      ['ziwei', 'not_computable', 'gender_missing'],
      ['bazi', 'not_computable', 'gender_missing'],
      ['western-astrology', 'ok', null],
    ]);
    expect(r.charts[0]).toMatchObject({ payload: null, rendered_text: null, input_hash: null });
  });
});

describe('caching and performance', () => {
  it('reads 100 entities with charts and computes nothing; a new day recomputes once', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 100; i++) ids.push((await make(`Bulk ${i}`)).id);
    for (const id of ids) await page(id); // charts stored
    const xs = spies();
    const t0 = performance.now();
    const list = await c.ok<{ items: unknown[] }>(c.get('/api/entities?limit=100'));
    expect(list.items.length).toBe(100);
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(JSON.stringify(list)).not.toMatch(/astrolabe|pillars/); // no chart payloads in the list
    for (const id of ids.slice(0, 20)) await page(id);
    expect(calls(xs)).toEqual([0, 0, 0, 0, 0]);

    const before = (await page(ids[0] ?? '')).derived_charts.map((x) => x.id);
    s.advance(24 * 3600 * 1000);
    clearChartCache();
    const after = await page(ids[0] ?? '');
    expect(calls(xs).slice(2)).toEqual([1, 1, 1]); // the three chart providers, as of the new day
    expect(calls(xs).slice(0, 2)).toEqual([0, 0]); // lunar and moon of the birth do not depend on the day
    expect(after.derived_charts[0]?.id).toBe(before[0]); // kept
    expect(after.derived_charts[2]?.id).not.toBe(before[2]);
    expect(after.derived_charts[2]?.as_of).toBe('2026-11-01T12:00:00+08:00');
    for (const x of xs) x.mockRestore();
    s.advance(-24 * 3600 * 1000);
  }, 120_000);

  it('recompute makes every snapshot new and reports the states', async () => {
    const e = await make('Recompute Rae');
    const before = (await page(e.id)).derived_charts;
    const again = await c.ok<{ derived_charts: { id: string }[]; chart_states: unknown[] }>(
      c.post(`/api/entities/${e.id}/charts/recompute`),
    );
    expect(again.derived_charts.map((x) => x.id)).not.toEqual(before.map((x) => x.id));
    expect(again.chart_states).toHaveLength(3);
  });
});

describe('chart settings', () => {
  it('are validated, merged key by key, and default to ADR-0046', async () => {
    expect(await c.ok<ChartSettings>(c.get('/api/settings/charts'))).toMatchObject(
      DEFAULT_CHART_SETTINGS,
    );
    // The orbs are the person's overrides now (ADR-0054): the preset's own orbs equal the old defaults.
    expect(DEFAULT_CHART_SETTINGS.western.orbs).toEqual({});
    const a = await patchCharts({ ziwei: { algorithm: 'zhongzhou', language: 'zh-TW' } });
    expect(a.ziwei).toMatchObject({ algorithm: 'zhongzhou', language: 'zh-TW', fix_leap: true });
    const b = await patchCharts({
      western: { orbs: { conjunction: 10 } },
      ziwei: { fix_leap: false },
    });
    expect(b.ziwei).toMatchObject({ algorithm: 'zhongzhou', fix_leap: false });
    expect(b.western.orbs).toEqual({ conjunction: 10 });
    expect(await c.ok<ChartSettings>(c.get('/api/settings/charts'))).toEqual(b);
    for (const bad of [
      { western: { orbs: { square: 31 } } },
      { western: { orbs: { square: -1 } } },
      { western: { orbs: { 'not an id': 3 } } },
      { western: { orbs: { nonsense: 3 } } }, // no such aspect in the pack in use
      { ziwei: { algorithm: 'other' } },
      { ziwei: { gender_other_as: 'other' } },
      { ziwei: { language: 'fr' } },
      { ziwei: { unknown: true } },
      { houses: 'placidus' },
    ])
      expect((await c.patch('/api/settings/charts', bad)).status, JSON.stringify(bad)).toBe(422);

    // the options are in the payload, and a changed option makes the stored chart stale by cache key
    const e = await make('Options Ola');
    const d = await page(e.id);
    const z = d.derived_charts.find((x) => x.provider_id === 'ziwei');
    expect(z?.payload).toMatchObject({
      options: { algorithm: 'zhongzhou', fix_leap: false, language: 'zh-TW' },
    });
    expect(
      (
        (d.derived_charts.find((x) => x.provider_id === 'western-astrology')?.payload ?? {}) as {
          options: { orbs: Record<string, number> };
        }
      ).options.orbs.conjunction,
    ).toBe(10);
    await patchCharts({ ziwei: { algorithm: 'default' } });
    const z2 = (await page(e.id)).derived_charts.find((x) => x.provider_id === 'ziwei');
    expect(z2?.input_hash).not.toBe(z?.input_hash);
    // an override is removed with null; `orbs: {}` changes nothing (a PATCH merges key by key)
    await patchCharts({
      ...DEFAULT_CHART_SETTINGS,
      western: { ...DEFAULT_CHART_SETTINGS.western, orbs: { conjunction: null } },
    });
    expect(await c.ok<ChartSettings>(c.get('/api/settings/charts'))).toMatchObject(
      DEFAULT_CHART_SETTINGS,
    );
  });

  it('pass the 晚子时 setting to 八字 and 紫微 and go stale with it', async () => {
    const e = await make('Late Lin', { birth: { ...BORN, datetime: '2000-08-16T23:30:00+08:00' } });
    const hashes = async () =>
      (await page(e.id)).derived_charts
        .filter((x) => ['ziwei', 'bazi'].includes(x.provider_id))
        .map(
          (x) =>
            [
              x.input_hash,
              (x.payload as { options: { late_zi_next_day: boolean } }).options.late_zi_next_day,
            ] as const,
        );
    const before = await hashes();
    const settings = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
    await c.ok(c.put('/api/settings', { ...doc, late_zi_next_day: true }));
    try {
      const after = await hashes();
      expect(after.map((x) => x[1])).toEqual([true, true]);
      expect(after[0]?.[0]).not.toBe(before[0]?.[0]);
      expect(after[1]?.[0]).not.toBe(before[1]?.[0]);
    } finally {
      await c.ok(c.put('/api/settings', doc));
    }
  });

  it('travel in the whole settings document and in the mirror', async () => {
    const e = await make('Mirror Mia');
    await patchCharts({ ziwei: { algorithm: 'zhongzhou' }, western: { orbs: { trine: 6 } } });
    const settings = await c.ok<Record<string, unknown> & { charts: unknown }>(
      c.get('/api/settings'),
    );
    expect(settings.charts).toMatchObject({ ziwei: { algorithm: 'zhongzhou' } });
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
    await c.ok(c.put('/api/settings', doc)); // the document you read is a valid document to write
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-charts-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const imported = await t.client.ok<ChartSettings>(t.client.get('/api/settings/charts'));
      expect(imported.ziwei.algorithm).toBe('zhongzhou');
      expect(imported.western.orbs).toEqual({ trine: 6 });
      // the entity's charts come back computed with those options, not with the defaults
      const z = (
        await t.client.ok<EntityDetail>(t.client.get(`/api/entities/${e.id}`))
      ).derived_charts.find((x) => x.provider_id === 'ziwei');
      expect(z?.payload).toMatchObject({ options: { algorithm: 'zhongzhou' } });
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await patchCharts({
        ...DEFAULT_CHART_SETTINGS,
        western: { ...DEFAULT_CHART_SETTINGS.western, orbs: { trine: null } },
      });
    }
  }, 120_000);
});

// Chart choices and chart-data packs on the server (ADR-0054): the settings are validated against the pack in use,
// each provider gets only its own options and its own pack, a changed option or pack makes charts stale, a missing
// pack falls back visibly, a hostile pack is refused. Everything is typed in by the test; nothing draws or interprets.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  ChartSettingsView,
  EntityCharts,
  EntityDetail,
  EntityView,
  MethodDataView,
  MethodSummary,
  ProviderOptions,
} from '@seshatlas/core';
import {
  baziProvider,
  setEphemerisBackend,
  westernAstrologyProvider,
  ziweiProvider,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { packs } from '../db/schema.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { chartCacheSize } from './charts.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const make = (name: string, birth: Record<string, unknown> = BORN) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, gender: 'female', birth }), 201);
const charts = (id: string, q = '') => c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts${q}`));
const chart = (d: EntityCharts, id: string) => d.charts.find((x) => x.provider_id === id);
const patch = (body: unknown) => c.patch('/api/settings/charts', body);
const patchOk = (body: unknown) => c.ok<ChartSettingsView>(patch(body));
type MethodList = { items: MethodSummary[] };
const view = () => c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
type Problem = { code: string; detail: string; pointer: string };
const problems = async (res: Response) => {
  const body = (await res.json()) as { code: string; errors?: Problem[] };
  return {
    status: res.status,
    code: body.code,
    errors: body.errors ?? [],
    raw: JSON.stringify(body),
  };
};

async function putSettings(over: Record<string, unknown>) {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
  return c.put('/api/settings', { ...cur, ...over });
}
const choose = async (adapter: string, id: string | null) => {
  const cur = await c.ok<{ method_packs?: { active: Record<string, string> } }>(
    c.get('/api/settings'),
  );
  const active = { ...cur.method_packs?.active };
  if (id) active[adapter] = id;
  else delete active[adapter];
  return putSettings({ method_packs: { active } });
};

const importDir = async (
  kind: 'valid' | 'invalid',
  dir: string,
  edit?: (files: Map<string, Uint8Array>) => void,
) => {
  const files = await readPackDir(join(FIXTURES, kind, dir));
  edit?.(files);
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
      type: 'application/zip',
    }),
  );
  return c.request('POST', '/api/packs/import', { form });
};
const text = (files: Map<string, Uint8Array>, path: string, edit: (t: string) => string) =>
  files.set(path, new TextEncoder().encode(edit(new TextDecoder().decode(files.get(path)))));

const spies = () => ({
  ziwei: vi.spyOn(ziweiProvider, 'compute'),
  bazi: vi.spyOn(baziProvider, 'compute'),
  western: vi.spyOn(westernAstrologyProvider, 'compute'),
});
const lastOpts = (spy: ReturnType<typeof vi.spyOn>) =>
  (spy.mock.calls.at(-1)?.[1] ?? {}) as ProviderOptions;
// biome-ignore lint/suspicious/noExplicitAny: payloads are JSON of many shapes; the tests read what they assert on
type Json = Record<string, any>;
const payloadOf = (d: EntityCharts, id: string) => (chart(d, id)?.payload ?? {}) as Json;

const CLEAR = {
  ziwei: {
    school: null,
    year_divide: null,
    algorithm: null,
    fix_leap: null,
    gender_other_as: null,
  },
  bazi: {
    school: null,
    yun_method: null,
    jie_boundary: null,
    late_zi_next_day: null,
    bazi_true_solar_time: null,
    show_nayin: null,
    show_twelve_stages: null,
  },
  western: {
    house_system: null,
    zodiac: null,
    ayanamsa: null,
    node: null,
    lilith: null,
    extra_bodies: null,
    orb_preset: null,
    minor_aspects: null,
    orbs: { trine: null, sextile: null, quincunx: null },
  },
};
/** Every test starts from the defaults (the settings are shared state). */
beforeEach(async () => {
  await patch(CLEAR);
});

describe('the settings are checked against the pack in use', () => {
  it('accepts what the built-in packs declare, reports what the person set, and clears with null', async () => {
    const r = await patchOk({
      ziwei: { school: 'zhongzhou', year_divide: 'exact' },
      bazi: { school: 'precise-yun', jie_boundary: 'day', late_zi_next_day: true },
      western: {
        house_system: 'whole-sign',
        node: 'mean',
        lilith: 'mean',
        extra_bodies: ['chiron'],
        orb_preset: 'tight',
        minor_aspects: true,
        orbs: { quincunx: 2.5 },
      },
    });
    expect(r.ziwei).toMatchObject({ school: 'zhongzhou', year_divide: 'exact', fix_leap: true });
    expect(r.bazi).toMatchObject({
      school: 'precise-yun',
      jie_boundary: 'day',
      late_zi_next_day: true,
    });
    expect(r.western).toMatchObject({
      house_system: 'whole-sign',
      zodiac: 'tropical',
      extra_bodies: ['chiron'],
      orb_preset: 'tight',
      orbs: { quincunx: 2.5 },
    });
    expect(r.explicit).toEqual(
      expect.arrayContaining([
        'ziwei.school',
        'ziwei.year_divide',
        'bazi.school',
        'bazi.late_zi_next_day',
        'western.house_system',
        'western.orbs',
      ]),
    );
    expect(r.explicit).not.toContain('ziwei.algorithm');
    expect(r.packs.map((p) => [p.adapter, p.in_use, p.fallback, p.choice?.status])).toEqual([
      ['ziwei', 'ziwei-default@1.0.0', null, 'ok'],
      ['bazi', 'bazi-default@1.0.0', null, 'ok'],
      ['western-astrology', 'western-astrology@1.0.0', null, 'ok'],
    ]);
    expect(r.packs[0]?.choice).toEqual({
      kind: 'school',
      wanted: 'zhongzhou',
      in_use: 'zhongzhou',
      status: 'ok',
    });
    expect(r.packs[2]?.choice).toMatchObject({ kind: 'preset', in_use: 'tight' });

    const cleared = await patchOk({
      ziwei: { school: null, year_divide: null },
      bazi: { school: null, jie_boundary: null, late_zi_next_day: null },
      western: {
        house_system: null,
        node: null,
        lilith: null,
        extra_bodies: [],
        orb_preset: null,
        minor_aspects: null,
        orbs: { quincunx: null },
      },
    });
    expect(cleared.explicit).toEqual([]);
    expect(cleared.ziwei.school).toBeNull();
    expect(cleared.western).toMatchObject({ house_system: 'placidus', orbs: {}, extra_bodies: [] });
    expect(cleared.packs[0]?.choice).toEqual({
      kind: 'school',
      wanted: null,
      in_use: 'default',
      status: 'ok',
    });
  });

  it('refuses an id the pack lacks with a fixed sentence that echoes nothing the client sent', async () => {
    const SECRET = 'zz-secret-id';
    const bad: [unknown, string, string][] = [
      [{ ziwei: { school: SECRET } }, 'CHART_SCHOOL_UNKNOWN', '/body/ziwei/school'],
      [{ bazi: { school: SECRET } }, 'CHART_SCHOOL_UNKNOWN', '/body/bazi/school'],
      [{ ziwei: { school: 'late-zi-next-day' } }, 'CHART_SCHOOL_UNKNOWN', '/body/ziwei/school'], // a bazi school
      [{ western: { orb_preset: SECRET } }, 'CHART_PRESET_UNKNOWN', '/body/western/orb_preset'],
      [
        { western: { extra_bodies: ['sun', SECRET] } },
        'CHART_BODY_UNKNOWN',
        '/body/western/extra_bodies',
      ],
      [{ western: { extra_bodies: ['asc'] } }, 'CHART_BODY_UNKNOWN', '/body/western/extra_bodies'],
      [{ western: { orbs: { [SECRET]: 3 } } }, 'CHART_ASPECT_UNKNOWN', '/body/western/orbs'],
    ];
    for (const [body, code, pointer] of bad) {
      const p = await problems(await patch(body));
      expect([p.status, p.code], JSON.stringify(body)).toEqual([422, 'VALIDATION_FAILED']);
      expect(
        p.errors.map((e) => [e.code, e.pointer]),
        JSON.stringify(body),
      ).toEqual([[code, pointer]]);
      expect(p.raw).not.toContain(SECRET);
    }
    // enums and shapes are the Zod ones
    for (const body of [
      { western: { house_system: 'vedic' } },
      { western: { zodiac: 'draconic' } },
      { western: { ayanamsa: 'ushashashi' } },
      { western: { lilith: 'black' } },
      { western: { orbs: { square: 31 } } },
      { bazi: { yun_method: 'exact' } },
      { bazi: { unknown: 1 } },
    ])
      expect((await patch(body)).status, JSON.stringify(body)).toBe(422);
    expect((await view()).explicit).toEqual([]); // nothing of the refused bodies was stored
  });

  it('refuses a sidereal zodiac while Swiss is not loaded, accepts it when it is', async () => {
    setEphemerisBackend(null);
    const p = await problems(await patch({ western: { zodiac: 'sidereal' } }));
    expect(p.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['EPHEMERIS_UNAVAILABLE', '/body/western/zodiac'],
    ]);
    setEphemerisBackend(await createSwissBackend({}));
    const r = await patchOk({ western: { zodiac: 'sidereal', ayanamsa: 'fagan-bradley' } });
    expect(r.western).toMatchObject({ zodiac: 'sidereal', ayanamsa: 'fagan-bradley' });
    const e = await make('Side Real');
    expect(payloadOf(await charts(e.id), 'western-astrology').options).toMatchObject({
      zodiac: 'sidereal',
      ayanamsa: 'fagan-bradley',
    });
    await patchOk({ western: { zodiac: null, ayanamsa: null } });
  });
});

describe('each provider gets its own options and its own pack', () => {
  it('sends ziwei options to ziwei, bazi options to bazi, western options to western', async () => {
    await patchOk({
      ziwei: { year_divide: 'exact', school: 'lichun-boundary', algorithm: 'zhongzhou' },
      bazi: { yun_method: 'minute', school: 'precise-yun', bazi_true_solar_time: false },
      western: { house_system: 'koch', node: 'mean', orb_preset: 'tight', orbs: { trine: 4 } },
    });
    const sp = spies();
    const e = await make('Per Provider', { ...BORN, datetime: '2001-03-04T05:30:00+08:00' });
    await charts(e.id);
    const ref = (id: string) => s.ctx.packs.resolve('method', id);
    const z = lastOpts(sp.ziwei);
    const b = lastOpts(sp.bazi);
    const w = lastOpts(sp.western);

    expect(z).toMatchObject({
      year_divide: 'exact',
      algorithm: 'zhongzhou',
      school: 'lichun-boundary',
      chart_pack: 'ziwei-default@1.0.0',
    });
    expect(z.chart_data).toBe(ref('ziwei-default')?.loaded.data);
    expect(b).toMatchObject({
      yun_method: 'minute',
      school: 'precise-yun',
      chart_pack: 'bazi-default@1.0.0',
    });
    expect(b.chart_data).toBe(ref('bazi-default')?.loaded.data);
    expect(w).toMatchObject({
      house_system: 'koch',
      node: 'mean',
      orb_preset: 'tight',
      orbs: { trine: 4 },
      chart_pack: 'western-astrology@1.0.0',
    });
    expect(w.chart_data).toBe(ref('western-astrology')?.loaded.data);

    // and nothing from the other groups
    for (const k of ['house_system', 'node', 'orb_preset', 'orbs', 'yun_method', 'school'] as const)
      if (k !== 'school') expect(z, `ziwei got ${k}`).not.toHaveProperty(k);
    for (const k of ['year_divide', 'algorithm', 'house_system', 'orbs', 'language'])
      expect(b, `bazi got ${k}`).not.toHaveProperty(k);
    for (const k of [
      'year_divide',
      'algorithm',
      'yun_method',
      'school',
      'language',
      'jie_boundary',
    ])
      expect(w, `western got ${k}`).not.toHaveProperty(k);

    // the payloads say the same
    const d = await charts(e.id);
    expect(payloadOf(d, 'ziwei').chart_data).toMatchObject({ school: 'lichun-boundary' });
    expect(payloadOf(d, 'ziwei').options).toMatchObject({ year_divide: 'exact' });
    expect(payloadOf(d, 'bazi').chart_data).toMatchObject({ school: 'precise-yun' });
    expect(payloadOf(d, 'western-astrology').options).toMatchObject({
      houses: 'koch',
      node: 'mean',
      orb_preset: 'tight',
      pack: 'western-astrology@1.0.0',
    });
    vi.restoreAllMocks();
  });

  it('lets a school decide what the person did not set, and the person override it', async () => {
    await patchOk({
      ziwei: { year_divide: null, algorithm: null, school: 'lichun-boundary' },
      bazi: { yun_method: null, school: 'precise-yun' },
    });
    const e = await make('School Sue', { ...BORN, datetime: '2002-02-03T10:00:00+08:00' });
    const d = await charts(e.id);
    // the school presets year_divide: exact; nothing was passed by the settings
    expect(payloadOf(d, 'ziwei').options).toMatchObject({ year_divide: 'exact' });
    expect(payloadOf(d, 'bazi').options).toMatchObject({ yun_method: 'minute' });
    // the person's own value wins
    await patchOk({ ziwei: { year_divide: 'normal' }, bazi: { yun_method: 'three_days' } });
    const d2 = await charts(e.id);
    expect(payloadOf(d2, 'ziwei').options.year_divide).toBe('normal');
    expect(payloadOf(d2, 'bazi').options.yun_method).toBeUndefined(); // the default is not written
    await patchOk({
      ziwei: { year_divide: null, school: null },
      bazi: { yun_method: null, school: null },
    });
  });

  it('bazi follows the app 晚子时 setting only when it is on, and its own setting beats it', async () => {
    const sp = spies();
    const e = await make('Late Zi', { ...BORN, datetime: '2003-05-06T23:30:00+08:00' });
    await charts(e.id);
    expect(lastOpts(sp.bazi)).not.toHaveProperty('late_zi_next_day'); // app setting off: the school/default decides
    expect(lastOpts(sp.ziwei)).toMatchObject({ late_zi_next_day: false }); // 紫微 always gets the app setting
    const late = async () =>
      payloadOf(await charts(e.id), 'bazi').options.late_zi_next_day as boolean | undefined;
    expect(await late()).toBe(false);
    expect((await putSettings({ late_zi_next_day: true })).status).toBe(200);
    expect(await late()).toBe(true);
    await patchOk({ bazi: { late_zi_next_day: false } });
    expect(await late()).toBe(false);
    await patchOk({ bazi: { late_zi_next_day: null } });
    await putSettings({ late_zi_next_day: false });
    // a school that presets it decides when neither the app setting nor the bazi setting says anything
    await patchOk({ bazi: { school: 'late-zi-next-day' } });
    expect(await late()).toBe(true);
    await patchOk({ bazi: { school: null } });
    vi.restoreAllMocks();
  });
});

describe('a changed option makes charts stale, including the in-memory cache', () => {
  it('recomputes after a settings change, answers 304 otherwise, and keeps 64 charts at most', async () => {
    const e = await make('Cache Cai', { ...BORN, datetime: '2004-07-08T09:10:00+08:00' });
    const sp = spies();
    const first = await c.get(`/api/entities/${e.id}/charts?as_of=2026-06-01`);
    const tag = first.headers.get('etag') ?? '';
    expect(first.status).toBe(200);
    const after = sp.western.mock.calls.length;
    const again = await c.request('GET', `/api/entities/${e.id}/charts?as_of=2026-06-01`, {
      headers: { 'if-none-match': tag },
    });
    expect(again.status).toBe(304);
    expect(sp.western.mock.calls.length).toBe(after);

    // each kind of option invalidates its own chart's key (and only that chart's)
    const hash = async () =>
      Object.fromEntries(
        (await charts(e.id, '?as_of=2026-06-01')).charts.map((x) => [x.provider_id, x.input_hash]),
      );
    const before = await hash();
    await patchOk({ western: { house_system: 'equal' } });
    const w = await hash();
    expect(w['western-astrology']).not.toBe(before['western-astrology']);
    expect([w.ziwei, w.bazi]).toEqual([before.ziwei, before.bazi]);
    await patchOk({ bazi: { show_nayin: true } });
    const bz = await hash();
    expect(bz.bazi).not.toBe(w.bazi);
    expect([bz.ziwei, bz['western-astrology']]).toEqual([w.ziwei, w['western-astrology']]);
    await patchOk({ ziwei: { fix_leap: false } });
    const zw = await hash();
    expect(zw.ziwei).not.toBe(bz.ziwei);
    expect([zw.bazi, zw['western-astrology']]).toEqual([bz.bazi, bz['western-astrology']]);
    const moved = await c.request('GET', `/api/entities/${e.id}/charts?as_of=2026-06-01`, {
      headers: { 'if-none-match': tag },
    });
    expect(moved.status).toBe(200); // the old ETag no longer matches
    expect(moved.headers.get('etag')).not.toBe(tag);
    await patchOk({
      western: { house_system: null },
      bazi: { show_nayin: null },
      ziwei: { fix_leap: null },
    });

    // the cache is bounded: 25 dates x 3 charts is more than it holds
    for (let i = 1; i <= 25; i++)
      await charts(
        e.id,
        `?as_of=2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
      );
    expect(chartCacheSize()).toBeLessThanOrEqual(64);
    vi.restoreAllMocks();
  }, 60_000);
});

describe('chart-data packs for the three adapters', () => {
  it('lists the built-ins with their schools and presets, serves a picker view and no file path', async () => {
    const list = await c.ok<MethodList>(c.get('/api/methods'));
    const mine = list.items.filter((m) =>
      ['ziwei', 'bazi', 'western-astrology'].includes(m.adapter),
    );
    expect(mine.map((m) => [m.id, m.active, m.default]).sort()).toEqual([
      ['bazi-default', true, true],
      ['western-astrology', true, true],
      ['ziwei-default', true, true],
    ]);
    const z = mine.find((m) => m.id === 'ziwei-default');
    expect(z?.schools?.map((x) => x.id)).toEqual(
      expect.arrayContaining(['default', 'zhongzhou', 'lichun-boundary', 'zi-same-day']),
    );
    expect(z?.default_school).toBe('default');
    expect(z?.schools?.every((x) => x.name.length > 0)).toBe(true);
    const bz = mine.find((m) => m.id === 'bazi-default');
    expect(bz?.schools?.map((x) => x.id)).toContain('late-zi-next-day');
    const w = mine.find((m) => m.id === 'western-astrology');
    expect(w?.presets?.map((x) => x.id)).toEqual(['modern', 'traditional', 'tight']);
    expect(w?.default_preset).toBe('modern');
    expect(w).not.toHaveProperty('schools');

    for (const ref of ['ziwei-default@1.0.0', 'bazi-default@1.0.0', 'western-astrology@1.0.0']) {
      const res = await c.get(`/api/methods/${encodeURIComponent(ref)}/data`);
      expect(res.status).toBe(200);
      const raw = await res.text();
      expect(raw, ref).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
      const d = JSON.parse(raw) as MethodDataView;
      expect(d.adapter).toBe(
        ref.split('-')[0] === 'western' ? 'western-astrology' : ref.split('-')[0],
      );
      expect(Object.keys(d.data)).not.toContain('brightness');
    }
    const wd = (await c.ok<MethodDataView>(c.get('/api/methods/western-astrology%401.0.0/data')))
      .data as {
      presets: { id: string; by: string; orbs?: Record<string, number> }[];
      aspects: { id: string; kind: string }[];
      bodies: { id: string; group: string; default: boolean }[];
    };
    expect(wd.presets.find((p) => p.id === 'tight')?.orbs?.conjunction).toBe(3);
    expect(wd.aspects.map((a) => a.id)).toEqual(
      expect.arrayContaining(['conjunction', 'quincunx']),
    );
    expect(wd.bodies.filter((b) => !b.default && b.group === 'asteroid').map((b) => b.id)).toEqual(
      expect.arrayContaining(['chiron', 'ceres']),
    );
    const zd = (await c.ok<MethodDataView>(c.get('/api/methods/ziwei-default%401.0.0/data')))
      .data as {
      schools: { id: string; conventions: Record<string, unknown> }[];
    };
    expect(zd.schools.find((x) => x.id === 'lichun-boundary')?.conventions).toMatchObject({
      year_divide: 'exact',
    });
  });

  it('imports a second ziwei pack beside the built-in; nothing switches by itself', async () => {
    const e = await make('Pack Pia', { ...BORN, datetime: '2005-09-10T11:20:00+08:00' });
    const before = await charts(e.id);
    expect((await importDir('valid', 'ziwei-alt')).status).toBe(201);
    const list = await c.ok<MethodList>(c.get('/api/methods'));
    expect(
      list.items.filter((m) => m.adapter === 'ziwei').map((m) => [m.id, m.active, m.default]),
    ).toEqual([
      ['ziwei-alt', false, false], // sorts before the built-in, yet the built-in stays the default
      ['ziwei-default', true, true],
    ]);
    const alt = list.items.find((m) => m.id === 'ziwei-alt');
    expect(alt?.schools?.map((x) => x.id)).toEqual(['alt', 'plain']);
    expect(alt?.default_school).toBe('alt');
    const same = await charts(e.id);
    expect(chart(same, 'ziwei')?.input_hash).toBe(chart(before, 'ziwei')?.input_hash);
    expect(same.packs?.[0]).toMatchObject({ in_use: 'ziwei-default@1.0.0', fallback: null });
  });

  it('chooses a pack by the person only, validated, and records it in the chart', async () => {
    expect((await choose('ziwei', 'ziwei-nothing')).status).toBe(422);
    expect((await choose('bazi', 'ziwei-alt')).status).toBe(422); // a pack of another adapter
    expect((await choose('ziwei', 'ziwei-alt')).status).toBe(200);
    const e = await make('Alt Alma', { ...BORN, datetime: '2005-09-10T11:20:00+08:00' });
    const d = await charts(e.id);
    expect(d.packs?.[0]).toMatchObject({ wanted: 'ziwei-alt', in_use: 'ziwei-alt@1.0.0' });
    expect(payloadOf(d, 'ziwei').chart_data).toMatchObject({
      pack: 'ziwei-alt@1.0.0',
      school: 'alt',
    });
    // the pack's default school (alt: 紫微 always 陷, year_divide exact) is a real effect on the chart
    expect(payloadOf(d, 'ziwei').options).toMatchObject({ year_divide: 'exact' });
    // bazi and western are not touched
    expect(payloadOf(d, 'bazi').chart_data).toMatchObject({ pack: 'bazi-default@1.0.0' });
    expect(payloadOf(d, 'western-astrology').options.pack).toBe('western-astrology@1.0.0');
    expect(chart(d, 'western-astrology')?.notes ?? []).toEqual([]);
    // the entity page and the stored snapshot record the pack too
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    const stored = page.derived_charts.find((x) => x.provider_id === 'ziwei');
    expect(
      (stored?.payload as unknown as { chart_data: { pack: string } } | undefined)?.chart_data.pack,
    ).toBe('ziwei-alt@1.0.0');
  });

  it('checks the school of the NEW pack when the pack is switched, and ignores stale values elsewhere', async () => {
    // 'plain' is a school of ziwei-alt
    expect((await patch({ ziwei: { school: 'plain' } })).status).toBe(200);
    expect((await patch({ ziwei: { school: 'zhongzhou' } })).status).toBe(422); // the built-in's school
    const back = await problems(await choose('ziwei', null)); // back to the built-in: 'plain' is not its school
    expect(back.errors.map((x) => [x.code, x.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/charts/ziwei/school'],
    ]);
    expect(back.raw).not.toContain('plain');
    // ... and the pack stayed as it was
    expect((await view()).packs[0]?.wanted).toBe('ziwei-alt');
    // an unrelated save that carries a stale value does not trip over it
    await patchOk({ ziwei: { school: null } });
  });

  it('makes only the charts of an updated pack stale', async () => {
    const e = await make('Update Uri', { ...BORN, datetime: '2006-01-02T03:40:00+08:00' });
    const a = await charts(e.id);
    const page1 = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    const res = await importDir('valid', 'ziwei-alt', (files) => {
      text(files, 'method.yaml', (t) => t.replace('version: 1.0.0', 'version: 1.0.1'));
      text(files, 'brightness.yaml', (t) => t.replace('紫微 always 陷', '紫微 still 陷'));
    });
    expect(res.status).toBe(201);
    const b = await charts(e.id);
    expect(payloadOf(b, 'ziwei').chart_data.pack).toBe('ziwei-alt@1.0.1');
    expect(payloadOf(b, 'ziwei').chart_data.hash).not.toBe(payloadOf(a, 'ziwei').chart_data.hash);
    expect(chart(b, 'ziwei')?.input_hash).not.toBe(chart(a, 'ziwei')?.input_hash);
    expect(chart(b, 'bazi')?.input_hash).toBe(chart(a, 'bazi')?.input_hash);
    expect(chart(b, 'western-astrology')?.input_hash).toBe(
      chart(a, 'western-astrology')?.input_hash,
    );
    // the stored snapshots of the other charts keep their ids
    const page2 = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    const ids = (d: EntityDetail, p: string) =>
      d.derived_charts.find((x) => x.provider_id === p)?.id;
    expect(ids(page2, 'bazi')).toBe(ids(page1, 'bazi'));
    expect(ids(page2, 'western-astrology')).toBe(ids(page1, 'western-astrology'));
    expect(ids(page2, 'ziwei')).not.toBe(ids(page1, 'ziwei'));
    // the person's choice is still the same pack id, and the new version serves it
    expect((await view()).packs[0]).toMatchObject({
      wanted: 'ziwei-alt',
      in_use: 'ziwei-alt@1.0.1',
    });
  });

  it('refuses a hostile chart-data pack at install', async () => {
    for (const dir of [
      'ziwei-data-bad-label',
      'ziwei-data-bad-reference',
      'ziwei-data-reserved-key',
      'bazi-data-bad-hidden-stems',
    ]) {
      const res = await importDir('invalid', dir);
      const body = (await res.json()) as { code: string };
      expect([res.status, body.code], dir).toEqual([422, 'PACK_INVALID']);
    }
    const list = await c.ok<MethodList>(c.get('/api/methods'));
    expect(list.items.filter((m) => m.id.includes('bad')).length).toBe(0);
  });

  it('falls back to the built-in with a visible reason when the chosen pack is disabled or gone', async () => {
    const e = await make('Fall Fay', { ...BORN, datetime: '2007-04-05T06:07:00+08:00' });
    const ok = await charts(e.id);
    expect(chart(ok, 'ziwei')?.notes ?? []).toEqual([]);

    await s.ctx.db.exec(
      s.ctx.db.update(packs).set({ enabled: false }).where(eq(packs.pack_id, 'ziwei-alt')),
    );
    await s.ctx.packs.reload();
    const off = await charts(e.id);
    expect(off.packs?.[0]).toEqual({
      adapter: 'ziwei',
      wanted: 'ziwei-alt',
      in_use: 'ziwei-default@1.0.0',
      fallback: { reason: 'disabled', wanted: 'ziwei-alt' },
      choice: { kind: 'school', wanted: null, in_use: 'default', status: 'ok' },
    });
    expect(chart(off, 'ziwei')?.notes).toEqual([
      {
        code: 'pack_fallback',
        reason: 'disabled',
        wanted: 'ziwei-alt',
        in_use: 'ziwei-default@1.0.0',
      },
    ]);
    expect(payloadOf(off, 'ziwei').chart_data.pack).toBe('ziwei-default@1.0.0');
    expect(chart(off, 'bazi')?.notes ?? []).toEqual([]);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'ziwei')?.notes?.[0]?.code).toBe(
      'pack_fallback',
    );
    expect((await view()).packs[0]?.fallback).toEqual({ reason: 'disabled', wanted: 'ziwei-alt' });

    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'ziwei-alt')));
    await s.ctx.packs.reload();
    expect((await view()).packs[0]?.fallback).toEqual({
      reason: 'not_installed',
      wanted: 'ziwei-alt',
    });
    expect(chart(await charts(e.id), 'ziwei')?.notes?.[0]).toMatchObject({
      reason: 'not_installed',
    });

    // the person puts it right; nothing else ever changed the setting
    expect((await choose('ziwei', null)).status).toBe(200);
    expect((await view()).packs[0]?.fallback).toBeNull();
  });

  it('says so, as a typed state, when the school that is set is not in the pack that serves (never a silent default)', async () => {
    expect((await importDir('valid', 'ziwei-alt')).status).toBe(201);
    expect((await choose('ziwei', 'ziwei-alt')).status).toBe(200);
    await patchOk({ ziwei: { school: 'plain' } });
    // the pack goes away behind the person's back (a restored mirror, a removed folder)
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'ziwei-alt')));
    await s.ctx.packs.reload();
    const st = await view();
    expect(st.packs[0]).toMatchObject({
      wanted: 'ziwei-alt',
      in_use: 'ziwei-default@1.0.0',
      fallback: { reason: 'not_installed' },
      choice: { wanted: 'plain', in_use: null, status: 'unknown' },
    });
    const e = await make('Gone Gus', { ...BORN, datetime: '2008-01-02T03:04:00+08:00' });
    const d = await charts(e.id);
    expect(chart(d, 'ziwei')).toMatchObject({
      status: 'not_computable',
      code: 'SCHOOL_UNKNOWN',
      reason: 'school_unknown',
      payload: null,
    });
    expect(chart(d, 'bazi')?.status).toBe('ok');
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'ziwei')?.reason).toBe('school_unknown');
    expect(page.derived_charts.some((x) => x.provider_id === 'ziwei')).toBe(false);
    // the person clears the school and the chart is back, made with the built-in
    await patchOk({ ziwei: { school: null } });
    expect(chart(await charts(e.id), 'ziwei')?.status).toBe('ok');
    await choose('ziwei', null);
  });
});

describe('the new settings travel in the mirror', () => {
  it('round-trips every group, including null-cleared keys', async () => {
    await patchOk({
      ziwei: { school: 'zi-same-day', gender_other_as: 'female' },
      bazi: { school: 'with-nayin', bazi_true_solar_time: true, show_twelve_stages: true },
      western: {
        house_system: 'regiomontanus',
        extra_bodies: ['ceres'],
        orbs: { sextile: 4 },
        lilith: 'true',
      },
    });
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-s7-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after).toEqual(before);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
  }, 120_000);
});

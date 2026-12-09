// Western houses and angles on the server (ADR-0054): typed states (never guessed), the polar fallback as a note, a
// degraded ephemeris said out loud, and the SAME privacy gate as every chart egress for what the birth time and place
// give (bundle section, composer variable, copy, MCP). Swiss Ephemeris runs in its built-in Moshier mode; the tests type
// in the inputs, nothing here draws or interprets.
import type {
  BundleRender,
  ChartSettingsView,
  EntityChartCopy,
  EntityCharts,
  EntityDetail,
  EntityView,
  ReadingDetail,
} from '@seshatlas/core';
import {
  baziProvider,
  degradedBackend,
  setEphemerisBackend,
  westernAstrologyProvider,
  ziweiProvider,
} from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
beforeAll(async () => {
  swiss = await createSwissBackend({});
  setEphemerisBackend(swiss);
  s = await testServer({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
beforeEach(async () => {
  setEphemerisBackend(swiss);
  await c.patch('/api/settings/charts', {
    western: { house_system: null, zodiac: null, extra_bodies: null },
  });
  await setProfile('none');
});

const KL = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const make = (name: string, birth: Record<string, unknown> = { ...BORN, location: KL }) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, gender: 'female', birth }), 201);
const charts = (id: string, q = '') => c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts${q}`));
const western = (d: EntityCharts) => d.charts.find((x) => x.provider_id === 'western-astrology');
type Natal = {
  houses: {
    status: string;
    system?: string;
    used?: string;
    fallback?: string | null;
    cusps?: unknown[];
  };
  angles: { body: string }[];
  bodies: { body: string; house?: number }[];
};
const natal = (d: EntityCharts) =>
  ((western(d)?.payload ?? {}) as unknown as { natal: Natal }).natal;

async function setProfile(
  clipboard: 'none' | 'pseudonymize' | 'strip',
  options: {
    keep_birth_data?: boolean;
    keep_locations?: boolean;
    coarsen_dates?: 'month' | null;
  } = {},
) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard, file: 'none' },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data: false,
        keep_locations: false,
        coarsen_dates: null,
        ...options,
      },
    }),
  );
}

describe('houses and angles are typed states', () => {
  it('give Placidus houses and angles when the birth has a place, and say which system', async () => {
    const e = await make('Hana House');
    const d = await charts(e.id);
    expect(western(d)).toMatchObject({
      status: 'ok',
      houses: { status: 'ok', system: 'placidus', used: 'placidus', fallback: null },
    });
    expect(western(d)?.notes ?? []).toEqual([]);
    const n = natal(d);
    expect(n.houses.cusps).toHaveLength(12);
    expect(n.angles.map((a) => a.body)).toEqual(expect.arrayContaining(['asc', 'mc', 'dsc', 'ic']));
    expect(n.bodies.every((b) => typeof b.house === 'number')).toBe(true);
    // the entity page carries the same state
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(
      page.chart_states.find((x) => x.provider_id === 'western-astrology')?.houses,
    ).toMatchObject({
      status: 'ok',
    });
    expect(page.chart_states.find((x) => x.provider_id === 'ziwei')).not.toHaveProperty('houses');
  });

  it('follows the house system the person chose', async () => {
    const e = await make('Wanda Whole');
    await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', { western: { house_system: 'whole-sign' } }),
    );
    const d = await charts(e.id);
    expect(western(d)?.houses).toMatchObject({
      status: 'ok',
      system: 'whole-sign',
      used: 'whole-sign',
    });
    const cusps = (natal(d).houses.cusps as { longitude: number }[]).map((x) => x.longitude);
    expect(cusps.every((x) => Math.abs(x % 30) < 0.02 || Math.abs((x % 30) - 30) < 0.02)).toBe(
      true,
    );
  });

  it('says latitude_missing when the birth has no place, computes the planets, and guesses nothing', async () => {
    const e = await make('Nora Nowhere', BORN);
    const d = await charts(e.id);
    expect(western(d)).toMatchObject({
      status: 'ok',
      houses: { status: 'unavailable', reason: 'latitude_missing' },
    });
    const n = natal(d);
    expect(n.angles).toEqual([]);
    expect(n.bodies.length).toBeGreaterThanOrEqual(10);
    expect(n.bodies.some((b) => b.house !== undefined)).toBe(false);
    // a named place without coordinates is no place either
    const named = await make('Nina Named', { ...BORN, location: { name: 'Somewhere' } });
    expect(western(await charts(named.id))?.houses).toEqual({
      status: 'unavailable',
      reason: 'latitude_missing',
    });
  });

  it('surfaces the polar fallback of Placidus and Koch as a typed note, not silently', async () => {
    const e = await make('Polar Pia', {
      calendar: 'solar',
      datetime: '1990-06-15T12:00:00+02:00',
      tz: 'Europe/Oslo',
      time_known: 'exact',
      location: { name: 'Tromso', lat: 69.65, lon: 18.96 },
    });
    const d = await charts(e.id);
    expect(western(d)?.houses).toEqual({
      status: 'ok',
      system: 'placidus',
      used: 'porphyry',
      fallback: 'polar_latitude',
    });
    expect(western(d)?.notes).toEqual([
      { code: 'polar_latitude_fallback', requested: 'placidus', used: 'porphyry' },
    ]);
    // a system that has no polar problem has no note
    await c.ok(c.patch('/api/settings/charts', { western: { house_system: 'equal' } }));
    const eq = await charts(e.id);
    expect(western(eq)?.houses).toMatchObject({ used: 'equal', fallback: null });
    expect(western(eq)?.notes ?? []).toEqual([]);
  });

  it('lists the extra bodies that need data files, as a note', async () => {
    const e = await make('Chi Ron');
    await c.ok(c.patch('/api/settings/charts', { western: { extra_bodies: ['chiron'] } }));
    expect(western(await charts(e.id))?.notes).toEqual([
      { code: 'bodies_unavailable', ids: ['chiron'], reason: 'needs_data_files' },
    ]);
  });

  it('says why houses are missing when Swiss is not loaded (typed, visible, planets unchanged)', async () => {
    const e = await make('Dee Graded');
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'native module missing'));
    const d = await charts(e.id);
    expect(western(d)).toMatchObject({
      status: 'ok',
      houses: { status: 'unavailable', reason: 'ephemeris_not_loaded' },
    });
    expect(western(d)?.notes).toEqual([
      { code: 'ephemeris_degraded', reason: 'swisseph_load_failed' },
      {
        code: 'bodies_unavailable',
        ids: ['north_node', 'south_node'],
        reason: 'ephemeris_not_loaded',
      },
    ]);
    expect(natal(d).bodies.length).toBeGreaterThanOrEqual(10);
    // plain astronomy-engine (Swiss never tried): houses are not supported, and no alarm
    setEphemerisBackend(null);
    const plain = await charts(e.id);
    expect(western(plain)?.houses).toEqual({ status: 'unavailable', reason: 'unsupported' });
    expect(western(plain)?.notes).toEqual([
      { code: 'bodies_unavailable', ids: ['north_node', 'south_node'], reason: 'unsupported' },
    ]);
  });

  it('turns a sidereal chart into a typed state, never a tropical chart under a sidereal label, when Swiss is gone', async () => {
    const e = await make('Sid Stella');
    await c.ok(c.patch('/api/settings/charts', { western: { zodiac: 'sidereal' } }));
    expect(western(await charts(e.id))).toMatchObject({ status: 'ok' });
    setEphemerisBackend(degradedBackend('swisseph_load_failed'));
    const d = await charts(e.id);
    expect(western(d)).toMatchObject({
      status: 'not_computable',
      code: 'EPHEMERIS_UNAVAILABLE',
      reason: 'ephemeris_unavailable',
      payload: null,
    });
    expect(d.charts.find((x) => x.provider_id === 'ziwei')?.status).toBe('ok');
  });

  it('keeps the entity list free of calculation, with Swiss and houses on', async () => {
    for (let i = 0; i < 20; i++) await make(`List Lou ${i}`);
    const spies = [ziweiProvider, baziProvider, westernAstrologyProvider].map((p) =>
      vi.spyOn(p, 'compute'),
    );
    const t0 = performance.now();
    const list = await c.ok<{ items: unknown[] }>(c.get('/api/entities?limit=100'));
    expect(list.items.length).toBeGreaterThanOrEqual(20);
    expect(spies.map((x) => x.mock.calls.length)).toEqual([0, 0, 0]);
    expect(performance.now() - t0).toBeLessThan(1500);
    vi.restoreAllMocks();
  }, 60_000);
});

describe('the privacy gate covers houses and angles', () => {
  const FACTS = /\| House \||Natal house|\| Angles \|/; // houses table, planets in houses, angles table
  let rid: string;
  beforeAll(async () => {
    const e = await make('Priv Priya');
    rid = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: e.id } })),
        201,
      )
    ).reading.id;
    await c.ok(
      c.post('/api/prompts/personal/blocks', {
        category: 'context',
        title: { en: 'My western' },
        body: { en: '{{western.natal}}\n{{western.transits}}' },
      }),
      201,
    );
  });

  const personalBlock = async () => {
    const blocks = await c.ok<
      { blocks?: { id: string; title: string }[] } | { id: string; title: unknown }[]
    >(c.get('/api/prompts/personal'));
    const list = Array.isArray(blocks) ? blocks : (blocks.blocks ?? []);
    return (list as { id: string; title: unknown }[]).find((b) =>
      JSON.stringify(b.title).includes('My western'),
    )?.id;
  };
  const render = async (profile?: string) => {
    const id = await personalBlock();
    return c.ok<BundleRender>(
      c.post(`/api/readings/${rid}/bundle-preview`, {
        template_draft: { blocks: [id] },
        toggles: { charts: true },
        ...(profile ? { redaction_profile: profile } : {}),
      }),
    );
  };

  it('shows them in the {{western.natal}} variable and the charts section where birth data may go', async () => {
    const r = await render();
    expect(r.variables.filter((v) => v.name.startsWith('western.')).every((v) => !v.missing)).toBe(
      true,
    );
    expect(r.markdown).toMatch(/\| House \|/);
    expect(r.markdown).toContain('Ascendant');
    // the reading's own instant, planets in the natal houses: transit planets carry their natal house
    expect(r.markdown).toContain('Natal house');
    expect(r.markdown).toMatch(/Computed by [^\n]*western-astrology v1/);
  });

  it.each(['pseudonymize', 'strip'])('hides them under %s', async (profile) => {
    const r = await render(profile);
    expect(r.markdown, profile).not.toMatch(FACTS);
    expect(r.markdown, profile).not.toContain('Ascendant');
    expect(
      r.variables.find((v) => v.name === 'western.natal'),
      profile,
    ).toMatchObject({
      missing: true,
      reason: 'redaction_profile',
    });
    expect(JSON.stringify(r.json), profile).not.toMatch(/Ascendant|"houses"|cusps/);
  });

  it('shows them under pseudonymize with keep_birth_data, but not with dates coarsened to the month, and never under strip', async () => {
    await setProfile('none', { keep_birth_data: true, keep_locations: true });
    expect((await render('pseudonymize')).markdown).toMatch(/\| House \|/);
    expect((await render('strip')).markdown).not.toMatch(FACTS);
    await setProfile('none', { keep_birth_data: true, coarsen_dates: 'month' });
    expect((await render('pseudonymize')).markdown).not.toMatch(FACTS);
    await setProfile('none');
  });

  it('copying the chart takes the same gate and carries the houses where allowed', async () => {
    const e = await make('Cora Copy');
    const copy = (over: Record<string, unknown> = {}) =>
      c.post(`/api/entities/${e.id}/charts/copy`, {
        provider_id: 'western-astrology',
        language: 'en',
        as_of: '2026-06-15',
        ...over,
      });
    const ok = await c.ok<EntityChartCopy>(copy(), 201);
    expect(ok.content).toMatch(/\| House \|/);
    expect(ok.content).toContain('Ascendant');
    expect(ok.export_record.chart_ref).toMatchObject({ providers: ['western-astrology'] });
    await setProfile('pseudonymize');
    const refused = await copy();
    expect(refused.status).toBe(409);
    expect(await refused.text()).not.toMatch(/Ascendant|House/);
    await setProfile('strip', { keep_birth_data: true });
    expect((await copy()).status).toBe(409);
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: true });
    expect((await c.ok<EntityChartCopy>(copy(), 201)).content).toContain('Ascendant');
  });

  it('MCP get_entity_chart carries them for a profile that keeps birth data and refuses the others', async () => {
    const e = await make('Mona Mcp');
    const call = async (profile: 'none' | 'pseudonymize' | 'strip') => {
      const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
      return callTool(s.app, token, 'get_entity_chart', { entity_id: e.id, as_of: '2026-06-15' });
    };
    const before = (await exportRows(s)).length;
    const open = await call('none');
    expect(open.isError).toBe(false);
    const w = parse<{ charts: { provider_id: string; text?: string }[] }>(open.text).charts.find(
      (x) => x.provider_id === 'western-astrology',
    );
    expect(w?.text).toMatch(/\| House \|/);
    expect(w?.text).toContain('Ascendant');
    expect((await exportRows(s)).length).toBe(before + 1);
    for (const profile of ['pseudonymize', 'strip'] as const) {
      const r = await call(profile);
      expect(r.isError, profile).toBe(true);
      expect(r.rpc.raw, profile).not.toMatch(/Ascendant|\| House \||Kuala/);
    }
    // the personal-data-free sky has no houses at all
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'strip' });
    const sky = await callTool(s.app, token, 'get_astro_context', {
      datetime: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
    });
    expect(sky.isError).toBe(false);
    expect(sky.text.match(/"cusps"|"natal": \{|"angles": \[\s*\{/)).toBeNull();
  });
});

describe('the western sky of a reading follows the western options', () => {
  it('uses the chosen zodiac, node and pack for the reading snapshot, without birth data', async () => {
    await c.ok(c.patch('/api/settings/charts', { western: { node: 'mean', lilith: 'mean' } }));
    const id = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ tags: [] })), 201))
      .reading.id;
    const ctx = await c.ok<{
      snapshots: {
        provider_id: string;
        payload: { options: { node: string; lilith: string; pack: string | null }; natal: unknown };
      }[];
    }>(c.get(`/api/readings/${id}/context`));
    const w = ctx.snapshots.find((x) => x.provider_id === 'western-astrology');
    expect(w?.payload.options).toMatchObject({
      node: 'mean',
      lilith: 'mean',
      pack: 'western-astrology@1.0.0',
    });
    expect(w?.payload.natal).toBeNull();
    await c.ok(c.patch('/api/settings/charts', { western: { node: null, lilith: null } }));
  });
});

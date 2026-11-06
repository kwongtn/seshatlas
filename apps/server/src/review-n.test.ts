// M6.1 independent review (docs/security-review.md, "M6.1 independent review"): attacks that failed and the fixes that hold.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { BundleRender, EntityChartCopy, EntityView, ReadingDetail } from '@seshatlas/core';
import { degradedBackend, setEphemerisBackend } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { createSwissBackend } from './ephemeris/swiss.js';
import { ALL_SCOPES, callTool, localToken } from './mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from './test/harness.js';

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

const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
};
const make = (name: string) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, gender: 'female', birth: BORN }),
    201,
  );

async function setProfile(
  clipboard: 'none' | 'pseudonymize' | 'strip',
  options: { keep_birth_data?: boolean; keep_locations?: boolean } = {},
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

describe('N1: the Ascendant and Midheaven give the birth place away, so they follow keep_locations', () => {
  // houses table, planets in houses, angles table, and the rows that name them
  const PLACE_FACTS = /\| House \||Natal house|\| Angles \||Ascendant|Midheaven|Vertex/;
  let rid: string;
  beforeAll(async () => {
    const e = await make('Place Petra');
    rid = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: e.id } })),
        201,
      )
    ).reading.id;
    await c.ok(
      c.post('/api/prompts/personal/blocks', {
        category: 'context',
        title: { en: 'Place western' },
        body: { en: '{{western.natal}}' },
      }),
      201,
    );
  });
  const preview = async () => {
    const list = await c.ok<{ blocks?: { id: string; title: unknown }[] }>(
      c.get('/api/prompts/personal'),
    );
    const id = list.blocks?.find((b) => JSON.stringify(b.title).includes('Place western'))?.id;
    return c.ok<BundleRender>(
      c.post(`/api/readings/${rid}/bundle-preview`, {
        template_draft: { blocks: [id] },
        toggles: { charts: true },
        redaction_profile: 'pseudonymize',
      }),
    );
  };
  const copy = async (entityId: string) =>
    c.ok<EntityChartCopy>(
      c.post(`/api/entities/${entityId}/charts/copy`, {
        provider_id: 'western-astrology',
        language: 'en',
        as_of: '2026-06-15',
      }),
      201,
    );
  const mcp = async (entityId: string) => {
    const { token } = await localToken(c, {
      scopes: ALL_SCOPES,
      redaction_profile: 'pseudonymize',
    });
    return callTool(s.app, token, 'get_entity_chart', { entity_id: entityId, as_of: '2026-06-15' });
  };

  it('keeps the planets but not the houses, angles or house numbers in the bundle, the variable, the copy and MCP', async () => {
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: false });
    const e = await make('Copy Cora');

    const r = await preview();
    expect(r.markdown).toMatch(/\| Sun \|/); // the chart is still there
    expect(r.markdown).not.toMatch(PLACE_FACTS);
    expect(r.markdown).toContain('the birth place is not part of this export');
    expect(JSON.stringify(r.json)).not.toMatch(/Ascendant|Midheaven|cusps/);
    expect(r.variables.find((v) => v.name === 'western.natal')?.missing).toBeFalsy();

    const cp = await copy(e.id);
    expect(cp.content).toMatch(/\| Sun \|/);
    expect(cp.content).not.toMatch(PLACE_FACTS);

    const m = await mcp(e.id);
    expect(m.isError).toBe(false);
    expect(m.text).toMatch(/Sun/);
    expect(m.text).not.toMatch(PLACE_FACTS);
    expect(JSON.parse(m.text).note).toMatch(
      /Houses and angles are included where the owner allows/,
    ); // N4: the old note said houses are not computed
    expect(m.text).not.toContain('Kuala Lumpur'); // the zone id Asia/Kuala_Lumpur is birth data, the place name is not
  });

  it('shows them again when the owner lets places leave, and under profile none', async () => {
    const e = await make('Open Olive');
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: true });
    expect((await copy(e.id)).content).toContain('Ascendant');
    expect((await preview()).markdown).toMatch(/\| House \|/);
    await setProfile('none');
    expect((await copy(e.id)).content).toContain('Ascendant');
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: false });
    expect((await copy(e.id)).content).not.toContain('Ascendant');
  });
});

describe('N3: Swiss global state (sidereal mode) does not leak between calls', () => {
  it('interleaved sidereal, tropical and other-ayanamsa calls equal their isolated runs', () => {
    const jd = 2460000.5;
    const modes = [
      'lahiri',
      'fagan-bradley',
      'raman',
      'krishnamurti',
      'j2000',
      'true-citra',
      null,
    ] as const;
    const call = (a: (typeof modes)[number]) =>
      JSON.stringify([
        swiss.body({ body: 'moon', jd, ayanamsa: a }),
        swiss.houses({ jd, lat: 51.5, lon: -0.12, system: 'placidus', ayanamsa: a }),
        swiss.ayanamsa(jd, a ?? 'lahiri'),
      ]);
    const alone = new Map(modes.map((a) => [a, call(a)]));
    expect(new Set(alone.values()).size).toBe(modes.length); // every mode really differs
    for (let i = 0; i < 400; i++) {
      const a = modes[(i * 7 + (i >> 2)) % modes.length] as (typeof modes)[number];
      expect(call(a)).toBe(alone.get(a));
    }
  });

  it('a non-finite instant or place is an error, never a NaN position', () => {
    expect(swiss.body({ body: 'sun', jd: Number.NaN, ayanamsa: null })).toMatchObject({
      ok: false,
    });
    expect(
      swiss.houses({ jd: 2451545, lat: Number.NaN, lon: 0, system: 'placidus', ayanamsa: null }),
    ).toMatchObject({ ok: false });
    expect(swiss.body({ body: 'pluto', jd: 1e9, ayanamsa: null })).toMatchObject({
      ok: false,
      reason: 'out_of_range',
    });
  });
});

describe('N5: SESHATLAS_SOURCE_URL is parsed, not pattern-matched', () => {
  const env = (v: string) =>
    loadConfig({
      SESHATLAS_SESSION_SECRET: 'x'.repeat(40),
      SESHATLAS_ENV: 'test',
      SESHATLAS_SOURCE_URL: v,
    });
  it.each([
    'https:/user:pw@evil.example/x',
    'https:\\\\user:pw@evil.example/x',
    `https://git.example.org/${'a'.repeat(3000)}`,
    'javascript:alert(1)',
    'http://git.example.org/x',
  ])('refuses %s', (v) => {
    expect(() => env(v)).toThrow(/SESHATLAS_SOURCE_URL/);
  });
  it('stores the canonical form (quotes and spaces percent-encoded)', () => {
    expect(env('HTTPS://Git.Example.org/me/"x y"').sourceUrl).toBe(
      'https://git.example.org/me/%22x%20y%22',
    );
  });
});

describe('the licence file', () => {
  it('is byte for byte the AGPL-3.0 text of gnu.org (sha256 pinned)', () => {
    const text = readFileSync(new URL('../../../LICENSE', import.meta.url));
    expect(createHash('sha256').update(text).digest('hex')).toBe(
      '0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0',
    );
  });
});

describe('get_astro_context over hostile dates (M6 finding M6 stays closed with Swiss)', () => {
  it.each([
    '0001-01-01T00:00:00Z',
    '0999-12-31T23:59:59Z',
    '3001-01-01T00:00:00Z',
    '9999-12-31T23:59:59Z',
  ])('answers %s with a typed error, quickly', async (datetime) => {
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'strip' });
    const t0 = performance.now();
    const r = await callTool(s.app, token, 'get_astro_context', { datetime, tz: 'UTC' });
    expect(r.isError).toBe(true);
    expect(r.rpc.raw).toContain('INVALID_ARGUMENT');
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it('answers the ends of the supported span with a chart', async () => {
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'strip' });
    for (const datetime of ['1000-01-02T00:00:00Z', '2999-12-30T00:00:00Z']) {
      const r = await callTool(s.app, token, 'get_astro_context', { datetime, tz: 'UTC' });
      expect(r.isError, datetime).toBe(false);
    }
  });
});

describe('the chart settings route is the owner only', () => {
  it('an MCP bearer token cannot read or change them, and a polluting body changes nothing', async () => {
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    for (const method of ['GET', 'PATCH'] as const) {
      const res = await s.app.request('/api/settings/charts', {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        ...(method === 'PATCH' ? { body: '{"western":{"house_system":"koch"}}' } : {}),
      });
      expect([401, 403], method).toContain(res.status);
    }
    const polluted = await c.patch('/api/settings/charts', undefined, {
      headers: { 'content-type': 'application/json' },
      body: '{"__proto__":{"polluted":true},"western":{"house_system":"koch"}}',
    });
    expect(polluted.status).toBe(422);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    const now = await c.ok<{ western: { house_system: string } }>(c.get('/api/settings/charts'));
    expect(now.western.house_system).toBe('placidus');
  });

  it('refuses sidereal at save when Swiss is not loaded, and an unknown id for orbs, bodies and schools', async () => {
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'test'));
    const res = await c.patch('/api/settings/charts', { western: { zodiac: 'sidereal' } });
    setEphemerisBackend(swiss);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain('EPHEMERIS_UNAVAILABLE');
    for (const body of [
      { western: { orbs: { constructor: 3 } } },
      { western: { extra_bodies: ['__proto__'] } },
      { ziwei: { school: 'constructor' } },
      { western: { orb_preset: 'constructor' } },
    ])
      expect((await c.patch('/api/settings/charts', body)).status, JSON.stringify(body)).toBe(422);
  });
});

describe('what the public pages say', () => {
  it('GET /api/about names the licence, the build and Swiss Ephemeris, and nothing of the host', async () => {
    const res = await s.app.request('/api/about');
    const body = await res.text();
    expect(Object.keys(JSON.parse(body)).sort()).toEqual(
      ['commit', 'credits', 'license', 'license_path', 'source_url', 'version'].sort(),
    );
    expect(body).not.toMatch(/\/Users\/|\/data|darwin|linux|arm64|node_modules|SESSION_SECRET/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('GET /LICENSE is plain text with the security headers', async () => {
    const res = await s.app.request('/LICENSE');
    expect(res.headers.get('content-type')).toMatch(/^text\/plain/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toBeTruthy();
  });
});

describe('a chart state never carries the place', () => {
  it('a birth with a place name but no coordinates gives latitude_missing and repeats nothing', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Lon Lone',
        gender: 'female',
        birth: { ...BORN, location: { name: 'Somewhere Hamlet' } },
      }),
      201,
    );
    const text = await (await c.get(`/api/entities/${e.id}/charts`)).text();
    expect(text).toContain('latitude_missing');
    expect(text).not.toContain('Somewhere');
  });
});

describe('N7: the placeholder secret of the Kubernetes example is not a secret', () => {
  it('refuses it at boot although it is longer than 32 characters', () => {
    const example = readFileSync(
      new URL('../../../deploy/kubernetes/secret.example.yaml', import.meta.url),
      'utf8',
    );
    const placeholder = /session_secret: (\S+)/.exec(example)?.[1] ?? '';
    expect(placeholder.length).toBeGreaterThan(32);
    expect(() =>
      loadConfig({ SESHATLAS_SESSION_SECRET: placeholder, SESHATLAS_ENV: 'test' }),
    ).toThrow(/placeholder/);
  });
});

describe('PUT /api/settings and the chart settings (N12: an omitted group is kept)', () => {
  it('a PUT that omits `charts` and `method_packs` keeps them; `charts: {}` resets the charts', async () => {
    await c.ok(c.patch('/api/settings/charts', { western: { house_system: 'koch' } }));
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    await c.ok(c.put('/api/settings', doc));
    expect(
      (await c.ok<{ western: { house_system: string } }>(c.get('/api/settings/charts'))).western
        .house_system,
    ).toBe('koch');
    const { charts: _c, method_packs: _m, ...stale } = doc;
    await c.ok(c.put('/api/settings', stale));
    expect(
      (await c.ok<{ western: { house_system: string } }>(c.get('/api/settings/charts'))).western
        .house_system,
    ).toBe('koch');
    await c.ok(c.put('/api/settings', { ...doc, charts: {} }));
    expect(
      (await c.ok<{ western: { house_system: string } }>(c.get('/api/settings/charts'))).western
        .house_system,
    ).toBe('placidus');
  });
});

// MM.4a: the Western timing view and its switch (SPEC 5.13, 12.8, 12.11). `charts.western_timing.enabled` is off until it is set: off, the
// route answers like a path that does not exist and computes nothing. The view has NO chart id: switching it on or off changes nothing
// about the charts, the bundle, the prompt variables, MCP or the mirror (they are byte-for-byte what they were). The group is validated like
// the other groups (strict keys, null clears, a year length or a rulership set the pack in use does not hold is refused at save with a
// fixed sentence) and the three options reach the result.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BundleRender, ChartSettingsView, EntityCharts, EntityDetail } from '@seshatlas/core';
import { EntityTiming, enabledChartIds, westernTimingProvider } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ALL_SCOPES, callTool, localToken } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { textOf } from '../mirror/testing.js';
import { threeCard } from '../test/harness.js';
import {
  computed,
  type Fixture,
  openFixture,
  payloadOf,
  setTiming,
  switchOff,
  switchOn,
  timingPath,
} from './timing-fixture.js';

let f: Fixture;
let readingId: string;
const AS_OF = '2026-06-15';
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const Q = { technique: 'solar-return', target: '2026' };
const FOOTER = 'Computed by western-timing v1. This is a calculation, not an interpretation.';

beforeAll(async () => {
  f = await openFixture({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
  readingId = (
    await f.c.ok<{ reading: { id: string } }>(
      f.c.post(
        '/api/readings',
        threeCard({ tags: [], querent: { type: 'entity', id: f.entityId } }),
      ),
      201,
    )
  ).reading.id;
}, 90_000);
afterAll(() => f.close());

/** The problem document of a response, with what a request adds to it taken out. */
const problem = async (res: Response) => ({ status: res.status, body: await res.json() });

/** Everything a reader of the charts sees, through every route and tool that carries one. */
async function probe() {
  const { c, s, entityId } = f;
  const charts = await c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`);
  const detail = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
  const bundle = await c.ok<BundleRender>(
    c.post(`/api/readings/${readingId}/bundle-preview`, {
      toggles: { charts: true, astro: true },
      variant: 'full',
    }),
  );
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
  const mcp = await callTool(s.app, token, 'get_entity_chart', {
    entity_id: entityId,
    as_of: AS_OF,
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm4a-'));
  let mirror = '';
  try {
    await exportMirror(s.ctx, dir);
    mirror = await textOf(join(dir, 'entities'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return {
    etag: charts.headers.get('etag'),
    charts: (await charts.json()) as EntityCharts,
    states: detail.chart_states,
    derived: detail.derived_charts,
    bundle: JSON.stringify(bundle),
    mcp: mcp.text,
    mirror,
  };
}

describe('off (the default): the route does not exist', () => {
  it('answers 404 NOT_FOUND exactly as an unknown path does, computes nothing, and says nothing about the entity', async () => {
    await switchOff(f.c);
    const compute = vi.spyOn(westernTimingProvider, 'compute');
    try {
      const off = await problem(await f.c.get(timingPath(f.entityId, Q)));
      const unknown = await problem(await f.c.get(`/api/entities/${f.entityId}/charts/nope`));
      expect(off.status).toBe(404);
      expect(off).toEqual(unknown);
      expect(off.body).toMatchObject({ code: 'NOT_FOUND' });
      // an id that is not an entity, and a query that would be refused if the route were on: the same answer
      const ghost = await problem(
        await f.c.get(timingPath('01a21261-0ae4-75f9-9bfd-e3864ef2653f', Q)),
      );
      expect(ghost).toEqual(unknown);
      // `false`, `null` and an option set alone are all "off"
      for (const group of [{ enabled: false }, { enabled: null, solar_arc: 'naibod' }]) {
        await setTiming(f.c, group);
        expect(await problem(await f.c.get(timingPath(f.entityId, Q)))).toEqual(unknown);
      }
      expect(compute).not.toHaveBeenCalled();
    } finally {
      compute.mockRestore();
      await setTiming(f.c, { enabled: null, solar_arc: null });
    }
  });

  it('the settings view says off, with no option set, and lists none of its keys as explicit', async () => {
    const v = await f.c.ok<ChartSettingsView>(f.c.get('/api/settings/charts'));
    expect(v.western_timing).toEqual({
      enabled: false,
      solar_arc: null,
      progression_year_length: null,
      profection_rulers: null,
    });
    expect(v.explicit.filter((k) => k.startsWith('western_timing'))).toEqual([]);
    // it is not a chart: no pack row, and the helper that lists the chart ids does not know it
    expect(v.packs.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(enabledChartIds({ ...v, western_timing: { enabled: true } } as never)).toEqual(BUILTIN);
  });
});

describe('on', () => {
  it('computes, validates against the response schema, is never cached, and ends every language with the fixed footer', async () => {
    await switchOn(f.c);
    const res = await f.c.get(timingPath(f.entityId, Q));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('etag')).toBeNull();
    const body = EntityTiming.parse(await res.json());
    expect(body).toMatchObject({
      status: 'ok',
      entity_id: f.entityId,
      technique: 'solar-return',
      provider_id: 'western-timing',
      provider_version: '1',
      approximate_time: false,
    });
    if (body.status !== 'ok') return;
    expect(Object.keys(body.rendered_text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const text of Object.values(body.rendered_text)) expect(text.endsWith(FOOTER)).toBe(true);
    // the heading names the technique, the target as typed and the moment
    expect(body.rendered_text.en).toMatch(
      /^### Solar return: target 2026, moment 2026-06-15 04:53:4\d UTC/,
    );
    expect(payloadOf(body).technique).toMatchObject({ technique: 'solar-return', target: '2026' });
    // and a typed state is a 200 too (never an error), with the same headers
    const typed = await f.c.get(timingPath(f.entityId, { technique: 'solar-return' }));
    expect(typed.status).toBe(200);
    expect(typed.headers.get('cache-control')).toBe('private, no-store');
  });

  it('turning it off again closes the route again', async () => {
    await switchOn(f.c);
    expect((await f.c.get(timingPath(f.entityId, Q))).status).toBe(200);
    await switchOff(f.c);
    expect((await f.c.get(timingPath(f.entityId, Q))).status).toBe(404);
  });

  it('the answer is a function of the request and the settings: two calls are equal, byte for byte', async () => {
    await switchOn(f.c);
    const a = await computed(f, { technique: 'planetary-return', body: 'saturn', target: '2020' });
    const b = await computed(f, { technique: 'planetary-return', body: 'saturn', target: '2020' });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    await switchOff(f.c);
  });
});

describe('it is not a chart: nothing else learns of it', () => {
  it('the charts, the page, the bundle, the variables, MCP and the mirror are the same bytes with the switch on, off and after views were asked', async () => {
    await switchOff(f.c);
    const off = await probe();
    expect(off.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    await switchOn(f.c);
    for (const q of [
      Q,
      { technique: 'profection', target: '2026' },
      { technique: 'solar-arc', target: '2026-06-15' },
    ])
      await computed(f, q);
    const on = await probe();
    expect(on.etag).toBe(off.etag);
    expect(on.charts).toEqual(off.charts);
    expect(on.states).toEqual(off.states);
    expect(on.derived).toEqual(off.derived);
    expect(on.bundle).toBe(off.bundle);
    expect(on.mcp).toBe(off.mcp);
    expect(on.mirror).toBe(off.mirror);
    for (const text of [on.bundle, on.mcp, on.mirror, JSON.stringify(on.charts)])
      expect(text).not.toMatch(/western-timing|Solar return|Secondary progression|profection/i);
    // the page of the entity lists the chart states of the systems that are on: the view is not one of them
    expect(on.states.map((x) => x.provider_id)).toEqual(BUILTIN);
    await switchOff(f.c);
  });

  it('there are no prompt variables: a name in the timing group is an unknown name, with the switch on or off', async () => {
    const blockId = (
      await f.c.ok<{ id: string }>(
        f.c.post('/api/prompts/personal/blocks', {
          category: 'context',
          title: { en: 'Timing names' },
          body: { en: '{{western_timing.natal}} {{western-timing.natal}} {{timing.natal}}' },
        }),
        201,
      )
    ).id;
    const vars = async () => {
      const r = await f.c.post(`/api/readings/${readingId}/bundle-preview`, {
        template_draft: { blocks: [blockId] },
      });
      return (await r.json()) as BundleRender & { errors?: unknown };
    };
    await switchOff(f.c);
    const off = await vars();
    await switchOn(f.c);
    const on = await vars();
    expect(JSON.stringify(on)).toBe(JSON.stringify(off));
    expect(JSON.stringify(on)).not.toContain(FOOTER);
    await switchOff(f.c);
  });
});

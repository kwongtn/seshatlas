// MM.6: the per-system switch and the settings group (SPEC 5.13 and 12.12). `charts.human_design.enabled` is off until it is set:
// while it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored snapshot of it
// in the database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written). The group
// is validated like the other groups: strict keys, null clears, a school the pack in use does not declare is refused at save with a
// fixed sentence, and `node` is a closed set the request schema refuses. The id is `human-design` and the settings group and the
// prompt prefix are `human_design`, so the pointers of the refusals are held here too (for Hebrew the two spellings are one).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  BundleRender,
  ChartSettingsView,
  EntityChartCopy,
  EntityCharts,
  EntityDetail,
  EntityView,
  MethodDataView,
  MethodSummary,
} from '@seshatlas/core';
import {
  HUMAN_DESIGN_VARIABLE_KEYS,
  humanDesignProvider,
  setEphemerisBackend,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, localToken, parse } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { textOf } from '../mirror/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by human-design v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { lat: 3.139, lon: 101.6869 },
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = HUMAN_DESIGN_VARIABLE_KEYS.map((k) => `human_design.${k}`);
/** What the id would leave behind anywhere it is not wanted: the id, the prefix, the title. */
const TRACE = /human[-_ ]design/i;

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { human_design: { enabled } }));
const stored = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'human-design'),
        ),
      ),
  );
const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  // The clipboard and the file leave unredacted, so that what is absent is absent because of the switch alone.
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', { ...doc, redaction_defaults: { clipboard: 'none', file: 'none' } }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Sol Switch',
        gender: 'female',
        birth: BORN,
      }),
      201,
    )
  ).id;
  readingId = (
    await c.ok<{ reading: { id: string } }>(
      c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: entityId } })),
      201,
    )
  ).reading.id;
  blockId = (
    await c.ok<{ id: string }>(
      c.post('/api/prompts/personal/blocks', {
        category: 'context',
        title: { en: 'My chart of the sky' },
        body: { en: [...VARIABLES, 'human_design.footer'].map((n) => `{{${n}}}`).join('\n') },
      }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

/** Everything a reader of the charts can see, through every route and tool that carries a chart. */
async function probe() {
  const charts = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
  const bundle = await c.ok<BundleRender>(
    c.post(`/api/readings/${readingId}/bundle-preview`, {
      toggles: { charts: true },
      variant: 'full',
    }),
  );
  const vars = await c.ok<BundleRender>(
    c.post(`/api/readings/${readingId}/bundle-preview`, { template_draft: { blocks: [blockId] } }),
  );
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
  const mcp = await callTool(s.app, token, 'get_entity_chart', {
    entity_id: entityId,
    as_of: AS_OF,
  });
  const r0 = (await records()).length;
  const copy = await c.post(`/api/entities/${entityId}/charts/copy`, {
    provider_id: 'human-design',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'human-design',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm6-'));
  let mirror = '';
  try {
    await exportMirror(s.ctx, dir);
    // The entity files carry the derived charts. (The pack index lists the built-in packs, this one included, whatever the switch.)
    mirror = await textOf(join(dir, 'entities'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return {
    charts,
    page,
    bundle: bundle.markdown + JSON.stringify(bundle.json),
    vars,
    mcp,
    copy: {
      status: copy.status,
      copied: copied as EntityChartCopy | null,
      body: copyBody,
      written,
    },
    file: file.status,
    mirror,
  };
}

describe('off (the default): nothing of the system is anywhere', () => {
  it('has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part', async () => {
    const compute = vi.spyOn(humanDesignProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('human-design');
    expect(p.bundle).not.toMatch(TRACE);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: human_design.design_instant⟩');
    expect(p.vars.markdown).not.toContain(FOOTER);
    expect(p.mcp.isError).toBe(false);
    expect(p.mcp.text).not.toMatch(TRACE);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toEqual(['lunar', 'moon', ...BUILTIN]);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.copy.body?.errors?.map((e) => e.code)).toEqual(['CHART_NOT_COMPUTABLE']);
    expect(p.file).toBe(422);
    expect(p.mirror).not.toMatch(TRACE);
    expect(await stored()).toHaveLength(0);
  });

  it('the settings view says off, shows the true node as the default and no option row for it', async () => {
    const v = await c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
    expect(v.human_design).toEqual({ enabled: false, node: 'true', school: null });
    expect(v.explicit.filter((k) => k.startsWith('human_design'))).toEqual([]);
    expect(v.packs.map((x) => x.adapter)).toEqual(BUILTIN);
  });
});

describe('switching on, then off again', () => {
  it('a cached answer is not reused across the switch (the ETag changes), and a repeat is still a 304', async () => {
    const path = `/api/entities/${entityId}/charts?as_of=${AS_OF}`;
    const first = await c.get(path);
    const offTag = first.headers.get('etag') ?? '';
    expect(offTag).not.toBe('');
    expect((await c.get(path, { headers: { 'if-none-match': offTag } })).status).toBe(304);

    const on = await setSwitch(true);
    expect(on.human_design.enabled).toBe(true);
    expect(on.explicit).toContain('human_design.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'human-design']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'human-design']);
    const h = p.charts.charts.find((x) => x.provider_id === 'human-design');
    expect(h).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(h?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'human-design']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('human-design');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bhuman-design v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(VARIABLES).toHaveLength(10);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('human-design');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // there is no picture of it, switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?human-design/);
    expect(await stored()).toHaveLength(1); // the entity page wrote the snapshot
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await stored()).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(humanDesignProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(await stored(), 'the row stays until the next write of the snapshots').toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('human-design');
    expect(p.bundle).not.toMatch(TRACE);
    expect(p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => v.missing)).toBe(
      true,
    );
    expect(p.mcp.text).not.toMatch(TRACE);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.file).toBe(422);
    expect(p.mirror, 'the mirror carries no part of a system that is off').not.toMatch(TRACE);
    expect(await stored()).toHaveLength(1);
  });

  it('on again: the stored snapshot is current and is read, nothing is recomputed from nothing', async () => {
    const before = (await stored())[0]?.id;
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.find((x) => x.provider_id === 'human-design')?.id).toBe(before);
    expect(await stored()).toHaveLength(1);
  });

  it('an entry written while it is off drops the stale row for good (the next write of the snapshots)', async () => {
    await setSwitch(false);
    // An edit of the birth changes the entity's snapshots, so they are written again, without the system that is off.
    await c.ok(
      c.patch(`/api/entities/${entityId}`, {
        birth: { ...BORN, datetime: '2000-08-17T04:00:00+08:00' },
      }),
    );
    await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(await stored()).toHaveLength(0);
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('human-design'); // computed on the next read
    expect(await stored()).toHaveLength(1);
    await setSwitch(null);
  });
});

describe('the settings group', () => {
  const view = () => c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
  const refused = async (res: Promise<Response>) => {
    const r = await res;
    const body = (await r.json()) as {
      code: string;
      errors?: { code: string; detail: string; pointer: string }[];
    };
    return {
      status: r.status,
      code: body.code,
      errors: body.errors ?? [],
      raw: JSON.stringify(body),
    };
  };

  it('PATCH takes the group, null clears a key (the node reads back as true), and an unknown key is refused (the object is strict)', async () => {
    const set = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        human_design: { enabled: true, node: 'mean', school: 'type-narrow' },
      }),
    );
    expect(set.human_design).toEqual({ enabled: true, node: 'mean', school: 'type-narrow' });
    expect(set.explicit).toEqual(
      expect.arrayContaining(['human_design.enabled', 'human_design.node', 'human_design.school']),
    );
    expect(set.packs.find((x) => x.adapter === 'human-design')).toMatchObject({
      in_use: 'human-design-default@1.0.0',
      choice: { kind: 'school', wanted: 'type-narrow', in_use: 'type-narrow', status: 'ok' },
    });
    // A save that sends one key leaves the others as they were.
    expect(
      (
        await c.ok<ChartSettingsView>(
          c.patch('/api/settings/charts', { human_design: { node: 'true' } }),
        )
      ).human_design,
    ).toEqual({ enabled: true, node: 'true', school: 'type-narrow' });
    const cleared = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        human_design: { enabled: null, node: null, school: null },
      }),
    );
    expect(cleared.human_design).toEqual({ enabled: false, node: 'true', school: null });
    expect(cleared.explicit.filter((k) => k.startsWith('human_design'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [{ bogus: true }, { enabled: 'yes' }, { node: 5 }, { school: 1 }])
      expect(
        (await c.patch('/api/settings/charts', { human_design: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    // the hyphenated id is not a group
    expect(
      (await c.patch('/api/settings/charts', { 'human-design': { enabled: true } })).status,
    ).toBe(422);
    expect((await view()).human_design.enabled).toBe(false);
  });

  it('a node outside the closed set is refused by the request schema, and nothing the client sent is echoed', async () => {
    for (const node of ['mean-zzz', 'North', '']) {
      const r = await refused(
        c.patch('/api/settings/charts', { human_design: { enabled: true, node } }),
      );
      expect(r.status, node).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.raw).not.toContain('zzz');
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect((await view()).human_design.enabled).toBe(false);
  });

  it('a school the pack in use does not declare is refused at save, with a fixed sentence and the pointer of the group', async () => {
    const r = await refused(
      c.patch('/api/settings/charts', {
        human_design: { enabled: true, school: 'zzz-secret-school' },
      }),
    );
    expect(r.status).toBe(422);
    expect(r.code).toBe('VALIDATION_FAILED');
    expect(r.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/human_design/school'],
    ]);
    expect(r.errors[0]?.detail).toBe(
      'The Human Design (human-design) pack in use has no school with that id.',
    );
    expect(r.raw).not.toContain('zzz-secret');
    expect((await view()).human_design.enabled).toBe(false);
    // The three schools of the built-in pack are accepted.
    for (const school of ['default', 'type-narrow', 'authority-by-channel'])
      await c.ok(c.patch('/api/settings/charts', { human_design: { school } }));
    await c.ok(c.patch('/api/settings/charts', { human_design: { school: null } }));
  });

  it('PUT /api/settings takes the group and refuses a school that is not a row, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (human_design: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, human_design } });
    const bad = await refused(put({ enabled: true, school: 'zzz-secret-school' }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/charts/human_design/school'],
    ]);
    expect(bad.raw).not.toContain('zzz-secret');
    expect((await view()).human_design.enabled).toBe(false);
    expect((await put({ enabled: true, node: 'mean', school: 'type-narrow' })).status).toBe(200);
    expect(await view()).toMatchObject({
      human_design: { enabled: true, node: 'mean', school: 'type-narrow' },
    });
    // An unknown key and a value outside the closed set are refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, node: 'north' })).status).toBe(422);
    // A PUT that sends the group replaces it; null clears one key.
    expect((await put({ enabled: null, node: null, school: null })).status).toBe(200);
    expect(await view()).toMatchObject({
      human_design: { enabled: false, node: 'true', school: null },
    });
  });

  it('the settings of the system travel in the mirror', async () => {
    await c.ok(
      c.patch('/api/settings/charts', {
        human_design: { enabled: true, node: 'mean', school: 'authority-by-channel' },
      }),
    );
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm6-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const { importMirror } = await import('../mirror/import.js');
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.human_design).toEqual(before.human_design);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'human-design']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await c.ok(
        c.patch('/api/settings/charts', {
          human_design: { enabled: null, node: null, school: null },
        }),
      );
    }
  }, 120_000);
});

describe('what the web relies on', () => {
  const REF = encodeURIComponent('human-design-default@1.0.0');

  it('the state carries the payload keys of SPEC 12.12 and an `approximate_time` flag, and the copy route takes the id in each language', async () => {
    await setSwitch(true);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const h = d.charts.find((x) => x.provider_id === 'human-design');
    expect(h).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(h?.payload ?? {})).toEqual([
      'design_instant',
      'birth',
      'design',
      'centres',
      'channels',
      'type_id',
      'authority_id',
      'profile',
      'definition_id',
      'cross',
      'library',
      'options',
      'pack',
      'approximate_time',
    ]);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      expect(
        h?.rendered_text?.[language]?.endsWith('This is a calculation, not an interpretation.'),
        language,
      ).toBe(true);
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'human-design', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['human-design'],
        language,
      });
      expect(out.content.trim().endsWith('This is a calculation, not an interpretation.')).toBe(
        true,
      );
    }
    await setSwitch(null);
  });

  it('GET /api/methods lists the pack with its three schools, the default school and no presets', async () => {
    const res = await c.get('/api/methods');
    expect(res.status).toBe(200);
    const mine = ((await res.json()) as { items: MethodSummary[] }).items.find(
      (m) => m.id === 'human-design-default',
    );
    expect(mine).toMatchObject({ adapter: 'human-design', default_school: 'default' });
    expect(mine?.schools?.map((x) => x.id)).toEqual([
      'default',
      'type-narrow',
      'authority-by-channel',
    ]);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });

  it('GET /api/methods/:ref/data answers the schools with their names and descriptions, and no wheel, centre, channel or rule table', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as Record<string, unknown>;
    expect(d.default_school).toBe('default');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    expect((d.schools as { id: string; name: string }[]).map((x) => x.id)).toEqual([
      'default',
      'type-narrow',
      'authority-by-channel',
    ]);
    expect(Object.keys(d).sort()).toEqual(['default_school', 'hash', 'schools']);
    // no table row leaves here: no gate list, no channel pair, no rule
    expect(raw).not.toMatch(/"gates"|"order"|"rules"|11-56|41,19,13/);
  });
});

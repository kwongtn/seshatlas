// MM.7: the per-system switch and the settings group (SPEC 5.13 and 12.14). `charts.feng_shui.enabled` is off until it is set: while
// it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored snapshot of it in the
// database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written). The group is
// validated like the other groups: strict keys, null clears, a school the pack in use does not declare is refused at save with a
// fixed sentence, `year_boundary` is a closed set and `target` a pattern (a year or a real date) that the request schema refuses,
// and `target` has NO default (empty until typed). The id is `feng-shui` and the settings group and the prompt prefix are
// `feng_shui`, so the pointers of the refusals are held here too.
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
import { FENG_SHUI_VARIABLE_KEYS, fengShuiProvider } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { contextSnapshots, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, localToken, parse } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { textOf } from '../mirror/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let houseId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by feng-shui v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
const BORN = {
  calendar: 'solar',
  datetime: '1981-06-15T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  time_known: 'exact',
  location: { lat: 31.2304, lon: 121.4737 },
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = FENG_SHUI_VARIABLE_KEYS.map((k) => `feng_shui.${k}`);
/** What the id would leave behind anywhere it is not wanted: the id, the prefix, the title. */
const TRACE = /feng[-_ ]shui/i;
const OFF = { enabled: false, year_boundary: null, target: null, school: null };

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { feng_shui: { enabled } }));
const storedOf = async (id: string) =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'feng-shui'),
        ),
      ),
  );
const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));

beforeAll(async () => {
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
        gender: 'male',
        birth: BORN,
      }),
      201,
    )
  ).id;
  houseId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: 'Switch House',
        property: { facing_degrees: 165, period: 9 },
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
        title: { en: 'My house chart' },
        body: { en: [...VARIABLES, 'feng_shui.footer'].map((n) => `{{${n}}}`).join('\n') },
      }),
      201,
    )
  ).id;
}, 60_000);
afterAll(() => s.close());

/** Everything a reader of the charts can see, through every route and tool that carries a chart. */
async function probe() {
  const charts = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
  const housePage = await c.ok<EntityDetail>(c.get(`/api/entities/${houseId}`));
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
    provider_id: 'feng-shui',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'feng-shui',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm7-'));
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
    housePage,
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
    const compute = vi.spyOn(fengShuiProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.housePage.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('feng-shui');
    expect(p.housePage.derived_charts.map((x) => x.provider_id)).not.toContain('feng-shui');
    expect(p.bundle).not.toMatch(TRACE);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: feng_shui.kua⟩');
    expect(p.vars.markdown).not.toContain(FOOTER);
    expect(p.mcp.isError).toBe(false);
    expect(p.mcp.text).not.toMatch(TRACE);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toEqual(['lunar', 'moon', ...BUILTIN]);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.copy.body?.errors?.map((e) => e.code)).toEqual(['CHART_NOT_COMPUTABLE']);
    expect(p.file).toBe(422);
    expect(p.mirror).not.toMatch(TRACE); // no `derived_charts` entry of it
    expect(await storedOf(entityId)).toHaveLength(0);
    expect(await storedOf(houseId)).toHaveLength(0);
  });

  it('the settings view says off, shows no default for the target and no option row for it', async () => {
    const v = await c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
    expect(v.feng_shui).toEqual(OFF);
    expect(v.explicit.filter((k) => k.startsWith('feng_shui'))).toEqual([]);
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
    expect(on.feng_shui.enabled).toBe(true);
    expect(on.explicit).toContain('feng_shui.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'feng-shui']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'feng-shui']);
    const f = p.charts.charts.find((x) => x.provider_id === 'feng-shui');
    expect(f).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(f?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'feng-shui']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('feng-shui');
    expect(p.housePage.derived_charts.map((x) => x.provider_id)).toContain('feng-shui');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bfeng-shui v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(VARIABLES).toHaveLength(3);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('feng-shui');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // the provider id is not a picture kind (the pictures are `fengshui-mansions` and `fengshui-plate`), switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?feng-shui/);
    expect(await storedOf(entityId)).toHaveLength(1); // the entity page wrote the snapshots
    expect(await storedOf(houseId)).toHaveLength(1);
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await storedOf(entityId)).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(fengShuiProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(
      await storedOf(entityId),
      'the row stays until the next write of the snapshots',
    ).toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('feng-shui');
    expect(p.bundle).not.toMatch(TRACE);
    expect(p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => v.missing)).toBe(
      true,
    );
    expect(p.mcp.text).not.toMatch(TRACE);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.file).toBe(422);
    expect(p.mirror, 'the mirror carries no part of a system that is off').not.toMatch(TRACE);
    expect(await storedOf(entityId)).toHaveLength(1);
  });

  it('on again: the stored snapshot is current and is read, nothing is recomputed from nothing', async () => {
    const before = (await storedOf(entityId))[0]?.id;
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.find((x) => x.provider_id === 'feng-shui')?.id).toBe(before);
    expect(await storedOf(entityId)).toHaveLength(1);
  });

  it('an entry written while it is off drops the stale row for good (the next write of the snapshots)', async () => {
    await setSwitch(false);
    // An edit of the birth changes the entity's snapshots, so they are written again, without the system that is off.
    await c.ok(
      c.patch(`/api/entities/${entityId}`, {
        birth: { ...BORN, datetime: '1981-06-16T12:00:00+08:00' },
      }),
    );
    await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(await storedOf(entityId)).toHaveLength(0);
    // a facing edited while it is off changes no other snapshot, so no write happens: the row stays, and it is not read
    await c.ok(
      c.patch(`/api/entities/${houseId}`, { property: { facing_degrees: 45, period: 9 } }),
    );
    const off = await c.ok<EntityDetail>(c.get(`/api/entities/${houseId}`));
    expect(off.derived_charts.map((x) => x.provider_id)).not.toContain('feng-shui');
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('feng-shui'); // computed on the next read
    expect(await storedOf(entityId)).toHaveLength(1);
    // the stale row of the house is not served: its hash no longer matches, so the chart is recomputed from the new facing
    const house = await c.ok<EntityDetail>(c.get(`/api/entities/${houseId}`));
    const mine = house.derived_charts.find((x) => x.provider_id === 'feng-shui');
    expect(
      ((mine?.payload ?? {}) as { flying_stars: { facing: { degrees: number } } }).flying_stars
        .facing.degrees,
    ).toBe(45);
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

  it('PATCH takes the group, null clears a key (the target has no default: it reads back as null), and an unknown key is refused (the object is strict)', async () => {
    const set = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        feng_shui: {
          enabled: true,
          year_boundary: 'lunar_new_year',
          target: '2026-03-05',
          school: 'lunar-new-year',
        },
      }),
    );
    expect(set.feng_shui).toEqual({
      enabled: true,
      year_boundary: 'lunar_new_year',
      target: '2026-03-05',
      school: 'lunar-new-year',
    });
    expect(set.explicit).toEqual(
      expect.arrayContaining([
        'feng_shui.enabled',
        'feng_shui.year_boundary',
        'feng_shui.target',
        'feng_shui.school',
      ]),
    );
    expect(set.packs.find((x) => x.adapter === 'feng-shui')).toMatchObject({
      in_use: 'feng-shui-default@1.0.0',
      choice: {
        kind: 'school',
        wanted: 'lunar-new-year',
        in_use: 'lunar-new-year',
        status: 'ok',
      },
    });
    // A save that sends one key leaves the others as they were.
    expect(
      (
        await c.ok<ChartSettingsView>(
          c.patch('/api/settings/charts', { feng_shui: { target: '2027' } }),
        )
      ).feng_shui,
    ).toEqual({
      enabled: true,
      year_boundary: 'lunar_new_year',
      target: '2027',
      school: 'lunar-new-year',
    });
    const cleared = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        feng_shui: { enabled: null, year_boundary: null, target: null, school: null },
      }),
    );
    expect(cleared.feng_shui).toEqual(OFF);
    expect(cleared.explicit.filter((k) => k.startsWith('feng_shui'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [
      { bogus: true },
      { enabled: 'yes' },
      { year_boundary: 5 },
      { target: 2026 },
      { school: 1 },
    ])
      expect(
        (await c.patch('/api/settings/charts', { feng_shui: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    // the hyphenated id is not a group
    expect((await c.patch('/api/settings/charts', { 'feng-shui': { enabled: true } })).status).toBe(
      422,
    );
    expect((await view()).feng_shui.enabled).toBe(false);
  });

  it('a year boundary outside the closed set and a target that is not a year or a real date are refused by the request schema, and nothing the client sent is echoed', async () => {
    for (const year_boundary of ['solar-zzz', 'LICHUN', 'lunar-new-year', '']) {
      const r = await refused(
        c.patch('/api/settings/charts', { feng_shui: { enabled: true, year_boundary } }),
      );
      expect(r.status, year_boundary).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.raw).not.toContain('zzz');
    }
    for (const target of [
      '26',
      '2026-1-5',
      '2026-13-01',
      '2026-02-30',
      '2026-00-10',
      '2025-02-29',
      '20260305',
      '2026-03-05T00:00',
      '2026/03/05',
      '',
      ' 2026',
      '2026 ',
      'zzzz',
      '+2026',
      '２０２６',
    ]) {
      const r = await refused(
        c.patch('/api/settings/charts', { feng_shui: { enabled: true, target } }),
      );
      expect(r.status, JSON.stringify(target)).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.raw).not.toContain('zzzz');
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect((await view()).feng_shui).toEqual(OFF);
    // a year, a real date and a leap day are accepted; a value outside the supported dates is the chart's own typed state
    for (const target of ['2026', '2026-03-05', '2024-02-29', '1500'])
      expect(
        (await c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { feng_shui: { target } })))
          .feng_shui.target,
      ).toBe(target);
    await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: null } }));
  });

  it('a school the pack in use does not declare is refused at save, with a fixed sentence and the pointer of the group', async () => {
    const r = await refused(
      c.patch('/api/settings/charts', {
        feng_shui: { enabled: true, school: 'zzz-secret-school' },
      }),
    );
    expect(r.status).toBe(422);
    expect(r.code).toBe('VALIDATION_FAILED');
    expect(r.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/feng_shui/school'],
    ]);
    expect(r.errors[0]?.detail).toBe(
      'The Feng Shui (feng-shui) pack in use has no school with that id.',
    );
    expect(r.raw).not.toContain('zzz-secret');
    expect((await view()).feng_shui.enabled).toBe(false);
    // The two schools of the built-in pack are accepted.
    for (const school of ['default', 'lunar-new-year'])
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { school } }));
    await c.ok(c.patch('/api/settings/charts', { feng_shui: { school: null } }));
  });

  it('PUT /api/settings takes the group and refuses a school that is not a row, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (feng_shui: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, feng_shui } });
    const bad = await refused(put({ enabled: true, school: 'zzz-secret-school' }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/charts/feng_shui/school'],
    ]);
    expect(bad.raw).not.toContain('zzz-secret');
    expect((await view()).feng_shui.enabled).toBe(false);
    expect(
      (
        await put({
          enabled: true,
          year_boundary: 'lunar_new_year',
          target: '2026',
          school: 'lunar-new-year',
        })
      ).status,
    ).toBe(200);
    expect(await view()).toMatchObject({
      feng_shui: {
        enabled: true,
        year_boundary: 'lunar_new_year',
        target: '2026',
        school: 'lunar-new-year',
      },
    });
    // An unknown key and a value outside the closed set are refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, year_boundary: 'solar' })).status).toBe(422);
    expect((await put({ enabled: true, target: '2026-02-30' })).status).toBe(422);
    // A PUT that sends the group replaces it; null clears one key.
    expect(
      (await put({ enabled: null, year_boundary: null, target: null, school: null })).status,
    ).toBe(200);
    expect((await view()).feng_shui).toEqual(OFF);
  });

  it('the settings of the system, the typed target included, travel in the mirror', async () => {
    await c.ok(
      c.patch('/api/settings/charts', {
        feng_shui: {
          enabled: true,
          year_boundary: 'lunar_new_year',
          target: '2026-03-05',
          school: 'lunar-new-year',
        },
      }),
    );
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm7-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const { importMirror } = await import('../mirror/import.js');
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.feng_shui).toEqual(before.feng_shui);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'feng-shui']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await c.ok(
        c.patch('/api/settings/charts', {
          feng_shui: { enabled: null, year_boundary: null, target: null, school: null },
        }),
      );
    }
  }, 120_000);
});

describe('what the web relies on', () => {
  const REF = encodeURIComponent('feng-shui-default@1.0.0');

  it('the state carries the payload keys of SPEC 12.14 and an `approximate_time` flag, and the copy route takes the id in each language', async () => {
    await setSwitch(true);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const f = d.charts.find((x) => x.provider_id === 'feng-shui');
    expect(f).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(f?.payload ?? {})).toEqual([
      'kua',
      'flying_stars',
      'annual',
      'library',
      'options',
      'pack',
      'approximate_time',
      'labels',
    ]);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      expect(
        f?.rendered_text?.[language]?.endsWith('This is a calculation, not an interpretation.'),
        language,
      ).toBe(true);
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'feng-shui', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['feng-shui'],
        language,
      });
      expect(out.content.trim().endsWith('This is a calculation, not an interpretation.')).toBe(
        true,
      );
    }
    await setSwitch(null);
  });

  it('GET /api/methods lists the pack with its two schools, the default school and no presets', async () => {
    const res = await c.get('/api/methods');
    expect(res.status).toBe(200);
    const mine = ((await res.json()) as { items: MethodSummary[] }).items.find(
      (m) => m.id === 'feng-shui-default',
    );
    expect(mine).toMatchObject({ adapter: 'feng-shui', default_school: 'default' });
    expect(mine?.schools?.map((x) => x.id)).toEqual(['default', 'lunar-new-year']);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });

  it('GET /api/methods/:ref/data answers the schools with their names and the boundary each presets, and no mansion, mountain, palace or killing table', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as Record<string, unknown>;
    expect(d.default_school).toBe('default');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(
      (d.schools as { id: string; conventions: unknown }[]).map((x) => [x.id, x.conventions]),
    ).toEqual([
      ['default', { year_boundary: 'lichun' }],
      ['lunar-new-year', { year_boundary: 'lunar_new_year' }],
    ]);
    expect(Object.keys(d).sort()).toEqual(['default_school', 'hash', 'schools']);
    // no table row leaves here: no direction by Kua number, no span, no palace, no position
    expect(raw).not.toMatch(/"mansions"|"mountains"|"palaces"|"killings"|"from":|"polarity"/);
  });
});

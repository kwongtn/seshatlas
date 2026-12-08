// MM.3b: the per-system switch and the settings group (SPEC 5.13 and 12.10). `charts.hebrew.enabled` is off until it is set: while
// it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored snapshot of it in the
// database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written). The group is
// validated like the other groups: strict keys, null clears, a school the pack in use does not declare is refused at save with a
// fixed sentence, and `day_begins` and `angel_dating` are closed sets the request schema refuses.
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
} from '@seshatlas/core';
import { hebrewProvider } from '@seshatlas/core';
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
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by hebrew v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { lat: 3.139, lon: 101.6869 },
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = ['date', 'omer', 'angel'].map((k) => `hebrew.${k}`);

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { hebrew: { enabled } }));
const stored = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'hebrew'),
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
        title: { en: 'My Hebrew date' },
        body: { en: [...VARIABLES, 'hebrew.footer'].map((n) => `{{${n}}}`).join('\n') },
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
    provider_id: 'hebrew',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'hebrew',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3b-'));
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
    const compute = vi.spyOn(hebrewProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('hebrew');
    expect(p.bundle).not.toMatch(/hebrew/i);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: hebrew.date⟩');
    expect(p.vars.markdown).not.toContain(FOOTER);
    expect(p.mcp.isError).toBe(false);
    expect(p.mcp.text).not.toMatch(/hebrew/i);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toEqual(['lunar', 'moon', ...BUILTIN]);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.copy.body?.errors?.map((e) => e.code)).toEqual(['CHART_NOT_COMPUTABLE']);
    expect(p.file).toBe(422);
    expect(p.mirror).not.toMatch(/hebrew/i);
    expect(await stored()).toHaveLength(0);
  });

  it('the settings view says off and shows no option row for it', async () => {
    const v = await c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
    expect(v.hebrew).toEqual({
      enabled: false,
      day_begins: null,
      angel_dating: null,
      school: null,
    });
    expect(v.explicit.filter((k) => k.startsWith('hebrew'))).toEqual([]);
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
    expect(on.hebrew.enabled).toBe(true);
    expect(on.explicit).toContain('hebrew.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'hebrew']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'hebrew']);
    const h = p.charts.charts.find((x) => x.provider_id === 'hebrew');
    expect(h).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(h?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'hebrew']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('hebrew');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bhebrew v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('hebrew');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // `hebrew` is a provider id, not a picture kind (the picture is `hebrew-year`), switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?hebrew/);
    expect(await stored()).toHaveLength(1); // the entity page wrote the snapshot
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await stored()).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(hebrewProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(await stored(), 'the row stays until the next write of the snapshots').toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('hebrew');
    expect(p.bundle).not.toMatch(/hebrew/i);
    expect(p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => v.missing)).toBe(
      true,
    );
    expect(p.mcp.text).not.toMatch(/hebrew/i);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.file).toBe(422);
    expect(p.mirror, 'the mirror carries no part of a system that is off').not.toMatch(/hebrew/i);
    expect(await stored()).toHaveLength(1);
  });

  it('on again: the stored snapshot is current and is read, nothing is recomputed from nothing', async () => {
    const before = (await stored())[0]?.id;
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.find((x) => x.provider_id === 'hebrew')?.id).toBe(before);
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
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('hebrew'); // computed on the next read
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

  it('PATCH takes the group, null clears a key, and an unknown key is refused (the object is strict)', async () => {
    const set = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        hebrew: {
          enabled: true,
          day_begins: 'sunset',
          angel_dating: 'quinaries',
          school: 'quinaries',
        },
      }),
    );
    expect(set.hebrew).toEqual({
      enabled: true,
      day_begins: 'sunset',
      angel_dating: 'quinaries',
      school: 'quinaries',
    });
    expect(set.explicit).toEqual(
      expect.arrayContaining([
        'hebrew.enabled',
        'hebrew.day_begins',
        'hebrew.angel_dating',
        'hebrew.school',
      ]),
    );
    expect(set.packs.find((x) => x.adapter === 'hebrew')).toMatchObject({
      in_use: 'hebrew-default@1.0.0',
      choice: { kind: 'school', wanted: 'quinaries', in_use: 'quinaries', status: 'ok' },
    });
    // A save that sends one key leaves the others as they were.
    expect(
      (
        await c.ok<ChartSettingsView>(
          c.patch('/api/settings/charts', { hebrew: { day_begins: 'midnight' } }),
        )
      ).hebrew,
    ).toEqual({
      enabled: true,
      day_begins: 'midnight',
      angel_dating: 'quinaries',
      school: 'quinaries',
    });
    const cleared = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        hebrew: { enabled: null, day_begins: null, angel_dating: null, school: null },
      }),
    );
    expect(cleared.hebrew).toEqual({
      enabled: false,
      day_begins: null,
      angel_dating: null,
      school: null,
    });
    expect(cleared.explicit.filter((k) => k.startsWith('hebrew'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [{ bogus: true }, { enabled: 'yes' }, { day_begins: 5 }, { school: 1 }])
      expect(
        (await c.patch('/api/settings/charts', { hebrew: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    expect((await view()).hebrew.enabled).toBe(false);
  });

  it('a value outside the two closed sets is refused by the request schema, and nothing the client sent is echoed', async () => {
    for (const bad of [{ day_begins: 'nightfall-zzz' }, { angel_dating: 'mystic-zzz' }]) {
      const r = await refused(
        c.patch('/api/settings/charts', { hebrew: { enabled: true, ...bad } }),
      );
      expect(r.status, JSON.stringify(bad)).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.raw).not.toContain('zzz');
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect((await view()).hebrew.enabled).toBe(false);
  });

  it('a school the pack in use does not declare is refused at save, with a fixed sentence', async () => {
    const r = await refused(
      c.patch('/api/settings/charts', { hebrew: { enabled: true, school: 'zzz-secret-school' } }),
    );
    expect(r.status).toBe(422);
    expect(r.code).toBe('VALIDATION_FAILED');
    expect(r.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/hebrew/school'],
    ]);
    expect(r.raw).not.toContain('zzz-secret');
    expect((await view()).hebrew.enabled).toBe(false);
    // The two schools of the built-in pack are accepted.
    for (const school of ['default', 'quinaries'])
      await c.ok(c.patch('/api/settings/charts', { hebrew: { school } }));
    await c.ok(c.patch('/api/settings/charts', { hebrew: { school: null } }));
  });

  it('PUT /api/settings takes the group and refuses a school that is not a row, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (hebrew: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, hebrew } });
    const bad = await refused(put({ enabled: true, school: 'zzz-secret-school' }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/charts/hebrew/school'],
    ]);
    expect(bad.raw).not.toContain('zzz-secret');
    expect((await view()).hebrew.enabled).toBe(false);
    expect((await put({ enabled: true, day_begins: 'sunset', school: 'quinaries' })).status).toBe(
      200,
    );
    expect(await view()).toMatchObject({
      hebrew: { enabled: true, day_begins: 'sunset', school: 'quinaries' },
    });
    // An unknown key and a value outside the closed set are refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, day_begins: 'nightfall' })).status).toBe(422);
    // A PUT that sends the group replaces it; null clears one key.
    expect((await put({ enabled: null, day_begins: null, school: null })).status).toBe(200);
    expect(await view()).toMatchObject({
      hebrew: { enabled: false, day_begins: null, school: null },
    });
  });

  it('the settings of the system travel in the mirror', async () => {
    await c.ok(
      c.patch('/api/settings/charts', {
        hebrew: { enabled: true, day_begins: 'sunset', angel_dating: 'quinaries' },
      }),
    );
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3b-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const { importMirror } = await import('../mirror/import.js');
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.hebrew).toEqual(before.hebrew);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'hebrew']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await c.ok(
        c.patch('/api/settings/charts', {
          hebrew: { enabled: null, day_begins: null, angel_dating: null },
        }),
      );
    }
  }, 120_000);
});

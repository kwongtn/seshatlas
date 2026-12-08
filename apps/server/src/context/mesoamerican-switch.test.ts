// MM.3a: the per-system switch (contract 5.3, SPEC 5.13 and 12.9). `charts.mesoamerican.enabled` is off until it is set: while
// it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored snapshot of it in
// the database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written). Switching
// off needs no cache clear and no migration; switching on computes on the next read. The settings group is validated like the
// other groups: strict keys, null clears, a choice the pack in use does not declare is refused at save with a fixed sentence.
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
import { mesoamericanProvider } from '@seshatlas/core';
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
const FOOTER = 'Computed by mesoamerican v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = [
  'long_count',
  'tzolkin',
  'haab',
  'calendar_round',
  'thirteen_day_group',
  'lord_of_night',
  'year_bearer',
  'aztec',
  'dreamspell',
].map((k) => `mesoamerican.${k}`);

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { mesoamerican: { enabled } }));
const stored = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'mesoamerican'),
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
        title: { en: 'My Mesoamerican day' },
        body: { en: [...VARIABLES, 'mesoamerican.footer'].map((n) => `{{${n}}}`).join('\n') },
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
    provider_id: 'mesoamerican',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'mesoamerican',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3a-'));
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
    const compute = vi.spyOn(mesoamericanProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('mesoamerican');
    expect(p.page.derived_charts.map((x) => x.provider_id)).toEqual(
      expect.arrayContaining(BUILTIN),
    );
    expect(p.bundle).not.toMatch(/mesoamerican/i);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: mesoamerican.long_count⟩');
    expect(p.vars.markdown).not.toContain(FOOTER);
    expect(p.mcp.isError).toBe(false);
    expect(p.mcp.text).not.toMatch(/mesoamerican/i);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toEqual(['lunar', 'moon', ...BUILTIN]);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.copy.body?.errors?.map((e) => e.code)).toEqual(['CHART_NOT_COMPUTABLE']);
    expect(p.file).toBe(422);
    expect(p.mirror).not.toMatch(/mesoamerican/i);
    expect(await stored()).toHaveLength(0);
  });

  it('the settings view says off and shows no option row for it', async () => {
    const v = await c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
    expect(v.mesoamerican).toEqual({
      enabled: false,
      correlation: null,
      aztec_alignment: null,
      school: null,
      show_kiche: false,
    });
    expect(v.explicit.filter((k) => k.startsWith('mesoamerican'))).toEqual([]);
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
    expect(on.mesoamerican.enabled).toBe(true);
    expect(on.explicit).toContain('mesoamerican.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'mesoamerican']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'mesoamerican']);
    const m = p.charts.charts.find((x) => x.provider_id === 'mesoamerican');
    expect(m).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(m?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'mesoamerican']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('mesoamerican');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bmesoamerican v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('mesoamerican');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // the provider id is not a picture kind (the picture is `mesoamerican-birth`), switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?mesoamerican/);
    expect(await stored()).toHaveLength(1); // the entity page wrote the snapshot
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await stored()).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(mesoamericanProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(await stored(), 'the row stays until the next write of the snapshots').toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('mesoamerican');
    expect(p.bundle).not.toMatch(/mesoamerican/i);
    expect(p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => v.missing)).toBe(
      true,
    );
    expect(p.mcp.text).not.toMatch(/mesoamerican/i);
    expect(p.copy).toMatchObject({ status: 422, written: 0 });
    expect(p.file).toBe(422);
    expect(p.mirror, 'the mirror carries no part of a system that is off').not.toMatch(
      /mesoamerican/i,
    );
    expect(await stored()).toHaveLength(1);
  });

  it('on again: the stored snapshot is current and is read, nothing is recomputed from nothing', async () => {
    const before = (await stored())[0]?.id;
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.find((x) => x.provider_id === 'mesoamerican')?.id).toBe(before);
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
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('mesoamerican'); // computed on the next read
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
        mesoamerican: {
          enabled: true,
          correlation: 584285,
          aztec_alignment: 'caso-1519',
          school: 'thompson-584285',
          show_kiche: true,
        },
      }),
    );
    expect(set.mesoamerican).toEqual({
      enabled: true,
      correlation: 584285,
      aztec_alignment: 'caso-1519',
      school: 'thompson-584285',
      show_kiche: true,
    });
    expect(set.explicit).toEqual(
      expect.arrayContaining([
        'mesoamerican.enabled',
        'mesoamerican.correlation',
        'mesoamerican.aztec_alignment',
        'mesoamerican.school',
        'mesoamerican.show_kiche',
      ]),
    );
    expect(set.packs.find((x) => x.adapter === 'mesoamerican')).toMatchObject({
      in_use: 'mesoamerican-default@1.0.0',
      choice: {
        kind: 'school',
        wanted: 'thompson-584285',
        in_use: 'thompson-584285',
        status: 'ok',
      },
    });
    const cleared = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        mesoamerican: {
          enabled: null,
          correlation: null,
          aztec_alignment: null,
          school: null,
          show_kiche: null,
        },
      }),
    );
    expect(cleared.mesoamerican).toEqual({
      enabled: false,
      correlation: null,
      aztec_alignment: null,
      school: null,
      show_kiche: false,
    });
    expect(cleared.explicit.filter((k) => k.startsWith('mesoamerican'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [
      { bogus: true },
      { enabled: 'yes' },
      { correlation: 'x' },
      { correlation: 1.5 },
      { correlation: 12 },
    ])
      expect(
        (await c.patch('/api/settings/charts', { mesoamerican: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    expect((await view()).mesoamerican.enabled).toBe(false);
  });

  it('a correlation, an alignment or a school the pack in use does not declare is refused at save, with a fixed sentence', async () => {
    const SECRET = 584999; // not a row of the built-in pack
    const checks: [Record<string, unknown>, string, string][] = [
      [{ correlation: SECRET }, 'OPTION_INVALID', '/body/mesoamerican/correlation'],
      [
        { aztec_alignment: 'zzz-secret-row' },
        'OPTION_INVALID',
        '/body/mesoamerican/aztec_alignment',
      ],
      [{ school: 'zzz-secret-school' }, 'CHART_SCHOOL_UNKNOWN', '/body/mesoamerican/school'],
    ];
    for (const [group, code, pointer] of checks) {
      const r = await refused(c.patch('/api/settings/charts', { mesoamerican: group }));
      expect(r.status, code).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.errors.map((e) => [e.code, e.pointer])).toEqual([[code, pointer]]);
      // Nothing the client sent is echoed.
      expect(r.raw).not.toContain('584999');
      expect(r.raw).not.toContain('zzz-secret');
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect(
      (
        await c.patch('/api/settings/charts', {
          mesoamerican: { enabled: true, correlation: SECRET },
        })
      ).status,
    ).toBe(422);
    expect((await view()).mesoamerican.enabled).toBe(false);
    // The three rows of the pack in use are accepted (`584283` is also the default).
    for (const correlation of [584283, 584285, 584286])
      await c.ok(c.patch('/api/settings/charts', { mesoamerican: { correlation } }));
    for (const aztec_alignment of ['caso', 'caso-1519', 'follows-tzolkin'])
      await c.ok(c.patch('/api/settings/charts', { mesoamerican: { aztec_alignment } }));
    await c.ok(
      c.patch('/api/settings/charts', {
        mesoamerican: { correlation: null, aztec_alignment: null },
      }),
    );
  });

  it('PUT /api/settings takes the group and refuses a choice that is not a row, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (mesoamerican: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, mesoamerican } });
    const bad = await refused(put({ enabled: true, correlation: 584999 }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['OPTION_INVALID', '/body/charts/mesoamerican/correlation'],
    ]);
    expect(bad.raw).not.toContain('584999');
    expect((await view()).mesoamerican.enabled).toBe(false);
    expect((await put({ enabled: true, correlation: 584286 })).status).toBe(200);
    expect(await view()).toMatchObject({ mesoamerican: { enabled: true, correlation: 584286 } });
    // An unknown key of the group is refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    // A PUT that leaves the group out of `charts` replaces it (the group goes with it); null clears one key.
    expect((await put({ enabled: null, correlation: null })).status).toBe(200);
    expect(await view()).toMatchObject({ mesoamerican: { enabled: false, correlation: null } });
  });

  it('the pack answers what the pickers need (schools, correlation rows by day number, alignment rows), with no path and no table', async () => {
    const ref = encodeURIComponent('mesoamerican-default@1.0.0');
    const res = await c.get(`/api/methods/${ref}/data`);
    const raw = await res.text();
    expect(res.status).toBe(200);
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//);
    const d = (JSON.parse(raw) as { data: Record<string, unknown> }).data;
    expect(d.default_school).toBe('default');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(d.correlations).toEqual([
      expect.objectContaining({ id: 'c584283', name: '584283', jdn: 584283 }),
      expect.objectContaining({ id: 'c584285', name: '584285', jdn: 584285 }),
      expect.objectContaining({ id: 'c584286', name: '584286', jdn: 584286 }),
    ]);
    expect((d.aztec_alignments as { id: string }[]).map((x) => x.id)).toEqual([
      'caso',
      'caso-1519',
      'follows-tzolkin',
    ]);
    expect(d.schools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'thompson-584285',
          conventions: { correlation: 584285, aztec_alignment: 'caso', year_bearer: 'ik-set' },
        }),
      ]),
    );
    // The year-bearer set is a convention of the school, not an option: it is named inside `conventions` only.
    expect((d.schools as { id: string }[]).map((x) => x.id)).toEqual([
      'default',
      'thompson-584285',
      'martin-skidmore-584286',
      'akbal-set',
      'kan-set',
      'occult-same-tone', // R-3a4 (ADR-0133)
      'traditional-names',
    ]);
  });

  it('the settings of the system travel in the mirror', async () => {
    await c.ok(
      c.patch('/api/settings/charts', {
        mesoamerican: { enabled: true, correlation: 584285, show_kiche: true },
      }),
    );
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3a-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const { importMirror } = await import('../mirror/import.js');
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.mesoamerican).toEqual(before.mesoamerican);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'mesoamerican']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await c.ok(
        c.patch('/api/settings/charts', {
          mesoamerican: { enabled: null, correlation: null, show_kiche: null },
        }),
      );
    }
  }, 120_000);
});

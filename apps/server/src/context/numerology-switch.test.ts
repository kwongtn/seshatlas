// MM.3c: the per-system switch and the settings group of numerology (SPEC 5.13 and 12.15). `charts.numerology.enabled` is off until it is
// set: while it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored snapshot of it in
// the database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written). The group is
// validated like the other groups: strict keys, null clears, a school the pack in use does not declare is refused at save with a fixed
// sentence, `y_rule` and `life_path_method` are closed enums that the request schema refuses, and `master_numbers` is a plain pack id
// (the provider checks it: OPTION_INVALID, held in numerology-states). There is NO date in the group: the personal year, month and day
// are computed on the page from a date typed there and never saved. The entity's own `spellings` are a field of the entity and are
// there whatever the switch says (they are the owner's data, SPEC 5.9): only the chart derived from them follows the switch.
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
import { NUMEROLOGY_VARIABLE_KEYS, numerologyProvider } from '@seshatlas/core';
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
const FOOTER = 'Computed by numerology v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
const BORN = {
  calendar: 'solar',
  datetime: '1990-07-15T12:00:00+00:00',
  tz: 'UTC',
  time_known: 'exact',
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = NUMEROLOGY_VARIABLE_KEYS.map((k) => `numerology.${k}`);
/** What the id would leave behind anywhere it is not wanted: the id, the prefix, the title. */
const TRACE = /numerology/i;
const OFF = {
  enabled: false,
  school: null,
  master_numbers: null,
  y_rule: null,
  life_path_method: null,
};
const SET = {
  enabled: true,
  school: 'chaldean',
  master_numbers: 'two',
  y_rule: 'vowel',
  life_path_method: 'sum-digits',
};

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { numerology: { enabled } }));
const storedOf = async (id: string) =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'numerology'),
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
        birth: BORN,
        spellings: { latin: 'Tobias Lindqvist' },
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
        title: { en: 'My numbers' },
        body: { en: [...VARIABLES, 'numerology.footer'].map((n) => `{{${n}}}`).join('\n') },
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
    provider_id: 'numerology',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'numerology',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3c-'));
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
  it('has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no derived chart in the mirror', async () => {
    const compute = vi.spyOn(numerologyProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('numerology');
    expect(p.bundle).not.toMatch(TRACE);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: numerology.life_path⟩');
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
    expect(p.mirror).not.toMatch(/provider_id: ['"]?numerology/);
    expect(await storedOf(entityId)).toHaveLength(0);
  });

  it("the entity still holds its spelling while the system is off (the field is the owner's own data, SPEC 5.9)", async () => {
    const e = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(e.entity.spellings).toEqual({ latin: 'Tobias Lindqvist' });
  });

  it('the settings view says off, shows no option row and no date', async () => {
    const v = await c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
    expect(v.numerology).toEqual(OFF);
    expect(v.explicit.filter((k) => k.startsWith('numerology'))).toEqual([]);
    expect(v.packs.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(Object.keys(v.numerology).sort()).toEqual(Object.keys(OFF).sort()); // no target, no date, nothing typed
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
    expect(on.numerology.enabled).toBe(true);
    expect(on.explicit).toContain('numerology.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'numerology']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'numerology']);
    const f = p.charts.charts.find((x) => x.provider_id === 'numerology');
    expect(f).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(f?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'numerology']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('numerology');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bnumerology v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(VARIABLES).toHaveLength(11);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('numerology');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // `numerology` is a provider id, not a picture kind (the picture is `numerology-pinnacles`), switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?numerology/);
    expect(await storedOf(entityId)).toHaveLength(1); // the entity page wrote the snapshots
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await storedOf(entityId)).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(numerologyProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(
      await storedOf(entityId),
      'the row stays until the next write of the snapshots',
    ).toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('numerology');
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
    expect(page.derived_charts.find((x) => x.provider_id === 'numerology')?.id).toBe(before);
    expect(await storedOf(entityId)).toHaveLength(1);
  });

  it('a spelling typed while it is off leaves the row, which is not read: on again the chart is computed from the new spelling', async () => {
    await setSwitch(false);
    const before = (await storedOf(entityId))[0];
    await c.ok(c.patch(`/api/entities/${entityId}`, { spellings: { latin: 'Tobias Hale' } }));
    const off = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(off.derived_charts.map((x) => x.provider_id)).not.toContain('numerology');
    // no other snapshot changed, so nothing was written: the old row is still there, and it is not served
    expect((await storedOf(entityId))[0]?.id).toBe(before?.id);
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    const mine = page.derived_charts.find((x) => x.provider_id === 'numerology');
    // computed from the NEW spelling (38 is 11): its hash is not the old row's, so the row is replaced
    expect(((mine?.payload ?? {}) as { expression: unknown }).expression).toEqual({
      number: 11,
      compound: 38,
    });
    expect(await storedOf(entityId)).toHaveLength(1);
    expect((await storedOf(entityId))[0]?.input_hash).not.toBe(before?.input_hash);
  });

  it('an entry written while it is off drops the stale row for good (the next write of the snapshots)', async () => {
    await setSwitch(false);
    expect(await storedOf(entityId)).toHaveLength(1);
    // An edit of the birth changes the entity's other snapshots, so they are written again, without the system that is off.
    await c.ok(
      c.patch(`/api/entities/${entityId}`, {
        birth: { ...BORN, datetime: '1990-07-16T12:00:00+00:00' },
      }),
    );
    await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(await storedOf(entityId)).toHaveLength(0);
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${entityId}`));
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('numerology'); // computed on the next read
    expect(await storedOf(entityId)).toHaveLength(1);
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

  it('PATCH takes the group, null clears a key, and an unknown key (a date, a target) is refused: the object is strict', async () => {
    const set = await c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { numerology: SET }));
    expect(set.numerology).toEqual(SET);
    expect(set.explicit).toEqual(
      expect.arrayContaining([
        'numerology.enabled',
        'numerology.school',
        'numerology.master_numbers',
        'numerology.y_rule',
        'numerology.life_path_method',
      ]),
    );
    expect(set.packs.find((x) => x.adapter === 'numerology')).toMatchObject({
      in_use: 'numerology-default@1.0.0',
      choice: { kind: 'school', wanted: 'chaldean', in_use: 'chaldean', status: 'ok' },
    });
    // A save that sends one key leaves the others as they were.
    expect(
      (
        await c.ok<ChartSettingsView>(
          c.patch('/api/settings/charts', { numerology: { y_rule: 'consonant' } }),
        )
      ).numerology,
    ).toEqual({ ...SET, y_rule: 'consonant' });
    const cleared = await c.ok<ChartSettingsView>(
      c.patch('/api/settings/charts', {
        numerology: {
          enabled: null,
          school: null,
          master_numbers: null,
          y_rule: null,
          life_path_method: null,
        },
      }),
    );
    expect(cleared.numerology).toEqual(OFF);
    expect(cleared.explicit.filter((k) => k.startsWith('numerology'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [
      { bogus: true },
      { target: '2026-03-05' }, // the personal year has no saved date: the page asks for one and keeps none
      { date: '2026-03-05' },
      { enabled: 'yes' },
      { school: 1 },
      { master_numbers: 33 },
      { y_rule: 5 },
      { life_path_method: ['sum-digits'] },
    ])
      expect(
        (await c.patch('/api/settings/charts', { numerology: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    expect((await view()).numerology.enabled).toBe(false);
  });

  it('`y_rule` and `life_path_method` are closed sets that the request schema refuses, and nothing the client sent is echoed', async () => {
    for (const y_rule of ['zzz-both', 'VOWEL', 'Consonant', 'position', '']) {
      const r = await refused(
        c.patch('/api/settings/charts', { numerology: { enabled: true, y_rule } }),
      );
      expect(r.status, y_rule).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.raw).not.toContain('zzz');
    }
    for (const life_path_method of ['zzz-halves', 'sum_digits', 'reduce', 'SUM-DIGITS', '']) {
      const r = await refused(
        c.patch('/api/settings/charts', { numerology: { enabled: true, life_path_method } }),
      );
      expect(r.status, life_path_method).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.raw).not.toContain('zzz');
    }
    // `master_numbers` is a pack id: the shape of an id is the request schema's, which row of the pack it names is the provider's
    for (const master_numbers of ['Three', '3', ' three', 'three ', '', '../three', 'thr ee']) {
      expect(
        (await c.patch('/api/settings/charts', { numerology: { master_numbers } })).status,
        JSON.stringify(master_numbers),
      ).toBe(422);
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect((await view()).numerology).toEqual(OFF);
    for (const y_rule of ['consonant', 'vowel'])
      expect(
        (await c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { numerology: { y_rule } })))
          .numerology.y_rule,
      ).toBe(y_rule);
    for (const life_path_method of ['reduce-parts', 'sum-digits'])
      expect(
        (
          await c.ok<ChartSettingsView>(
            c.patch('/api/settings/charts', { numerology: { life_path_method } }),
          )
        ).numerology.life_path_method,
      ).toBe(life_path_method);
    await c.ok(
      c.patch('/api/settings/charts', { numerology: { y_rule: null, life_path_method: null } }),
    );
  });

  it('a school the pack in use does not declare is refused at save, with a fixed sentence and the pointer of the group', async () => {
    const r = await refused(
      c.patch('/api/settings/charts', {
        numerology: { enabled: true, school: 'zzz-secret-school' },
      }),
    );
    expect(r.status).toBe(422);
    expect(r.code).toBe('VALIDATION_FAILED');
    expect(r.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/numerology/school'],
    ]);
    expect(r.errors[0]?.detail).toBe(
      'The Numerology (numerology) pack in use has no school with that id.',
    );
    expect(r.raw).not.toContain('zzz-secret');
    expect((await view()).numerology.enabled).toBe(false);
    // The two schools of the built-in pack are accepted.
    for (const school of ['pythagorean', 'chaldean'])
      await c.ok(c.patch('/api/settings/charts', { numerology: { school } }));
    await c.ok(c.patch('/api/settings/charts', { numerology: { school: null } }));
  });

  it('PUT /api/settings takes the group and refuses a school that is not a row, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (numerology: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, numerology } });
    const bad = await refused(put({ enabled: true, school: 'zzz-secret-school' }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/charts/numerology/school'],
    ]);
    expect(bad.raw).not.toContain('zzz-secret');
    expect((await view()).numerology.enabled).toBe(false);
    expect((await put(SET)).status).toBe(200);
    expect(await view()).toMatchObject({ numerology: SET });
    // An unknown key and a value outside the closed set are refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, y_rule: 'both' })).status).toBe(422);
    expect((await put({ enabled: true, life_path_method: 'halves' })).status).toBe(422);
    // A PUT that sends the group replaces it; null clears one key.
    expect(
      (
        await put({
          enabled: null,
          school: null,
          master_numbers: null,
          y_rule: null,
          life_path_method: null,
        })
      ).status,
    ).toBe(200);
    expect((await view()).numerology).toEqual(OFF);
  });

  it('the settings of the system travel in the mirror, and no date does', async () => {
    await c.ok(c.patch('/api/settings/charts', { numerology: SET }));
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm3c-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const { importMirror } = await import('../mirror/import.js');
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.numerology).toEqual(before.numerology);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'numerology']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await c.ok(
        c.patch('/api/settings/charts', {
          numerology: {
            enabled: null,
            school: null,
            master_numbers: null,
            y_rule: null,
            life_path_method: null,
          },
        }),
      );
    }
  }, 120_000);
});

describe('what the web relies on', () => {
  const REF = encodeURIComponent('numerology-default@1.0.0');

  it('the state carries the payload keys of SPEC 12.15 and an `approximate_time` flag, and the copy route takes the id in each language', async () => {
    await setSwitch(true);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const f = d.charts.find((x) => x.provider_id === 'numerology');
    expect(f).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(f?.payload ?? {})).toEqual([
      'life_path',
      'birthday',
      'expression',
      'soul_urge',
      'personality',
      'maturity',
      'karmic_debt',
      'karmic_lessons',
      'pinnacles',
      'challenges',
      'bridges',
      'library',
      'options',
      'pack',
      'labels',
    ]);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      expect(
        f?.rendered_text?.[language]?.endsWith('This is a calculation, not an interpretation.'),
        language,
      ).toBe(true);
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'numerology', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['numerology'],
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
      (m) => m.id === 'numerology-default',
    );
    expect(mine).toMatchObject({ adapter: 'numerology', default_school: 'pythagorean' });
    expect(mine?.schools?.map((x) => x.id)).toEqual(['pythagorean', 'chaldean']);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });

  it('GET /api/methods/:ref/data answers the schools with what each presets and the sets of master numbers, and no letter value, vowel list or table', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as Record<string, unknown>;
    expect(d.default_school).toBe('pythagorean');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(
      (d.schools as { id: string; conventions: unknown }[]).map((x) => [x.id, x.conventions]),
    ).toEqual([
      [
        'pythagorean',
        {
          master_numbers: 'three',
          y_rule: 'consonant',
          life_path_method: 'reduce-parts',
          debt_scope: 'compound',
        },
      ],
      [
        'chaldean',
        {
          master_numbers: 'none',
          y_rule: 'consonant',
          life_path_method: 'reduce-parts',
          debt_scope: 'compound',
        },
      ],
    ]);
    expect(d.master_sets).toEqual([
      { id: 'three', name: '11, 22 and 33', numbers: [11, 22, 33] },
      { id: 'two', name: '11 and 22', numbers: [11, 22] },
      { id: 'none', name: 'None', numbers: [] },
    ]);
    expect(Object.keys(d).sort()).toEqual(
      ['default_school', 'hash', 'master_sets', 'schools'].sort(),
    );
    // no table row leaves here: no letter value, no vowel list, no pinnacle age, no bridge pair, no debt number
    expect(raw).not.toMatch(/"values"|"vowels"|"first_ends_at"|"pairs"|"karmic|"letters"/);
  });
});

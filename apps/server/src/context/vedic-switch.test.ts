// MM.5a: the per-system switch, the settings group and what the web relies on (SPEC 5.13 and 12.13). `charts.vedic.enabled` is off
// until it is set: while it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored
// snapshot of it in the database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written).
// The group is validated like the other groups: strict keys, null clears, the closed sets (the six ayanamsas, the node, the two house
// systems, the five dasha levels, the two day starts) are refused by the request schema, and the ids of the pack's own rows (`school`,
// `dasha_system`, `year_length`) are refused at save with a fixed sentence when the pack in use does not hold them. Every value pinned
// from the sky below is computed on the Swiss backend, not a published value.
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
  VedicPayload,
} from '@seshatlas/core';
import {
  AYANAMSAS,
  setEphemerisBackend,
  VEDIC_VARIABLE_KEYS,
  vedicProvider,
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
const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
/** The owner's zone is set to Asia/Kolkata below, so the noon of this date is the instant of birth (06:30 UT). */
const BIRTH_DAY = '1990-01-15';
/** The probe chart of the status file (7.4): Ayodhya, 12:00 IST. */
const BORN = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { lat: 26.7922, lon: 82.1998 },
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = VEDIC_VARIABLE_KEYS.map((k) => `vedic.${k}`);
/** What the id would leave behind anywhere it is not wanted: the id, the prefix, the title. */
const TRACE = /vedic/i;
const KEYS = [
  'enabled',
  'ayanamsa',
  'node',
  'house_system',
  'dasha_system',
  'dasha_levels',
  'year_length',
  'day_begins',
  'school',
] as const;
const DEFAULTS = {
  enabled: false,
  ayanamsa: 'lahiri',
  node: 'true',
  house_system: 'whole-sign',
  dasha_system: null,
  dasha_levels: 3,
  year_length: null,
  day_begins: null,
  school: null,
};
const CLEAR = Object.fromEntries(KEYS.map((k) => [k, null]));
/** Every option but the switch: the tests of the chart keep the system on. */
const CLEAR_OPTIONS = { ...CLEAR, enabled: undefined };

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { vedic: { enabled } }));
const setVedic = (vedic: Record<string, unknown>) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { vedic }));
const stored = async (id = entityId) =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'vedic'),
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
  // The clipboard and the file leave unredacted, so that what is absent is absent because of the switch alone. The zone is the
  // birth's, so that the noon of a date is that date's noon at Ayodhya.
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      tz: 'Asia/Kolkata',
      redaction_defaults: { clipboard: 'none', file: 'none' },
    }),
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
        body: { en: [...VARIABLES, 'vedic.footer'].map((n) => `{{${n}}}`).join('\n') },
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
    provider_id: 'vedic',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  // The provider id is not a picture kind, so the schema refuses it, switch or no switch; the two pictures of the system (`vedic-north`
  // and `vedic-south`) and their refusal while it is off are in vedic-pictures-gate.test.ts.
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'vedic',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm5a-'));
  let mirror = '';
  try {
    await exportMirror(s.ctx, dir);
    // The entity files carry the derived charts. (The pack index lists the built-in packs, this one included, whatever the
    // switch: it is not read here.)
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
    const compute = vi.spyOn(vedicProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('vedic');
    expect(p.bundle).not.toMatch(TRACE);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: vedic.grahas⟩');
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

  it('the settings view says off, shows every default and no explicit key, and no pack row', async () => {
    const v = await c.ok<ChartSettingsView>(c.get('/api/settings/charts'));
    expect(v.vedic).toEqual(DEFAULTS);
    expect(v.explicit.filter((k) => k.startsWith('vedic'))).toEqual([]);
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
    expect(on.vedic.enabled).toBe(true);
    expect(on.explicit).toContain('vedic.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'vedic']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'vedic']);
    const h = p.charts.charts.find((x) => x.provider_id === 'vedic');
    expect(h).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(h?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'vedic']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('vedic');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bvedic v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(VARIABLES).toEqual([
      'vedic.grahas',
      'vedic.lagna',
      'vedic.houses',
      'vedic.dasha',
      'vedic.panchang',
    ]);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('vedic');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // `vedic` is not a picture kind, switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?vedic/);
    expect(await stored()).toHaveLength(1); // the entity page wrote the snapshot
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await stored()).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(vedicProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(await stored(), 'the row stays until the next write of the snapshots').toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('vedic');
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
    expect(page.derived_charts.find((x) => x.provider_id === 'vedic')?.id).toBe(before);
    expect(await stored()).toHaveLength(1);
  });

  it('an entry written while it is off drops the stale row for good (the next write of the snapshots)', async () => {
    const other = (
      await c.ok<EntityView>(
        c.post('/api/entities', {
          type: 'person',
          name: 'Wes Writer',
          gender: 'male',
          birth: BORN,
        }),
        201,
      )
    ).id;
    await c.ok<EntityDetail>(c.get(`/api/entities/${other}`));
    expect(await stored(other)).toHaveLength(1);
    await setSwitch(false);
    // An edit of the birth changes the entity's snapshots, so they are written again, without the system that is off.
    await c.ok(
      c.patch(`/api/entities/${other}`, {
        birth: { ...BORN, datetime: '1990-01-16T12:00:00+05:30' },
      }),
    );
    await c.ok<EntityDetail>(c.get(`/api/entities/${other}`));
    expect(await stored(other)).toHaveLength(0);
    await setSwitch(true);
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${other}`));
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('vedic'); // computed on the next read
    expect(await stored(other)).toHaveLength(1);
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
  const ALL = {
    enabled: true,
    ayanamsa: 'raman',
    node: 'mean',
    house_system: 'equal',
    dasha_system: 'yogini',
    dasha_levels: 5,
    year_length: 'julian',
    day_begins: 'midnight',
    school: 'sign-wide',
  };

  it('PATCH takes the group, null clears a key (each reads back as its default), and the object is strict', async () => {
    const set = await setVedic(ALL);
    expect(set.vedic).toEqual(ALL);
    expect(set.explicit).toEqual(expect.arrayContaining(KEYS.map((k) => `vedic.${k}`)));
    expect(set.packs.find((x) => x.adapter === 'vedic')).toMatchObject({
      in_use: 'vedic-default@1.0.0',
      choice: { kind: 'school', wanted: 'sign-wide', in_use: 'sign-wide', status: 'ok' },
    });
    // A save that sends one key leaves the others as they were.
    expect((await setVedic({ node: 'true' })).vedic).toEqual({ ...ALL, node: 'true' });
    const cleared = await setVedic(CLEAR);
    expect(cleared.vedic).toEqual(DEFAULTS);
    expect(cleared.explicit.filter((k) => k.startsWith('vedic'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [
      { bogus: true },
      { withhold_place: true }, // never a setting: an egress adds it
      { enabled: 'yes' },
      { ayanamsa: 5 },
      { node: 5 },
      { house_system: 1 },
      { dasha_system: 1 },
      { dasha_levels: '3' },
      { year_length: 1 },
      { day_begins: false },
      { school: 1 },
    ])
      expect(
        (await c.patch('/api/settings/charts', { vedic: bad })).status,
        JSON.stringify(bad),
      ).toBe(422);
    // no other spelling of the group is one
    for (const group of ['Vedic', 'vedic-default', 'jyotish'])
      expect(
        (await c.patch('/api/settings/charts', { [group]: { enabled: true } })).status,
        group,
      ).toBe(422);
    expect((await view()).vedic.enabled).toBe(false);
  });

  it('the closed sets are refused by the request schema, and nothing the client sent is echoed', async () => {
    const BAD: [string, unknown][] = [
      ['ayanamsa', 'zzz-ayanamsa'],
      ['ayanamsa', 'LAHIRI'],
      ['node', 'zzz-mean'],
      ['node', ''],
      ['house_system', 'placidus'],
      ['house_system', 'koch'],
      ['house_system', 'whole_sign'],
      ['house_system', 'regiomontanus'],
      ['dasha_levels', 0],
      ['dasha_levels', 6],
      ['dasha_levels', 2.5],
      ['dasha_levels', '3'],
      ['day_begins', 'noon'],
      ['day_begins', 'Sunrise'],
    ];
    for (const [key, value] of BAD) {
      const r = await refused(
        c.patch('/api/settings/charts', { vedic: { enabled: true, [key]: value } }),
      );
      expect(r.status, `${key}=${String(value)}`).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      if (typeof value === 'string' && value.length > 3) expect(r.raw).not.toContain(value);
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect((await view()).vedic).toEqual(DEFAULTS);
  });

  it('every closed value is accepted: the six ayanamsas, both nodes, whole-sign and equal, the five levels, both day starts', async () => {
    expect([...AYANAMSAS]).toEqual([
      'lahiri',
      'fagan-bradley',
      'raman',
      'krishnamurti',
      'j2000',
      'true-citra',
    ]);
    for (const ayanamsa of AYANAMSAS)
      expect((await setVedic({ ayanamsa })).vedic.ayanamsa).toBe(ayanamsa);
    for (const node of ['true', 'mean']) expect((await setVedic({ node })).vedic.node).toBe(node);
    for (const house_system of ['whole-sign', 'equal'])
      expect((await setVedic({ house_system })).vedic.house_system).toBe(house_system);
    for (const dasha_levels of [1, 2, 3, 4, 5])
      expect((await setVedic({ dasha_levels })).vedic.dasha_levels).toBe(dasha_levels);
    for (const day_begins of ['sunrise', 'midnight'])
      expect((await setVedic({ day_begins })).vedic.day_begins).toBe(day_begins);
    await setVedic(CLEAR);
  });

  it('a school, a dasha table or a year length the pack in use does not hold is refused at save, with a fixed sentence and a pointer', async () => {
    const cases = [
      [
        { school: 'zzz-secret-school' },
        'CHART_SCHOOL_UNKNOWN',
        '/body/vedic/school',
        'The Vedic (vedic) pack in use has no school with that id.',
      ],
      [
        { dasha_system: 'zzz-secret-dasha' },
        'OPTION_INVALID',
        '/body/vedic/dasha_system',
        'The Vedic pack in use has no dasha table with that id.',
      ],
      [
        { year_length: 'zzz-secret-year' },
        'OPTION_INVALID',
        '/body/vedic/year_length',
        'The Vedic pack in use has no year length with that id.',
      ],
    ] as const;
    for (const [bad, code, pointer, detail] of cases) {
      // a good key beside the bad one: the save is refused as a whole
      const r = await refused(
        c.patch('/api/settings/charts', { vedic: { enabled: true, ...bad } }),
      );
      expect(r.status).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      expect(r.errors.map((e) => [e.code, e.pointer, e.detail])).toEqual([[code, pointer, detail]]);
      expect(r.raw).not.toContain('zzz-secret');
      expect((await view()).vedic).toEqual(DEFAULTS);
    }
    // the three at once are three problems
    const all = await refused(
      c.patch('/api/settings/charts', {
        vedic: { school: 'zzz-a', dasha_system: 'zzz-b', year_length: 'zzz-c' },
      }),
    );
    expect(all.errors.map((e) => e.pointer).sort()).toEqual([
      '/body/vedic/dasha_system',
      '/body/vedic/school',
      '/body/vedic/year_length',
    ]);
    // The rows of the built-in pack are accepted, and null clears.
    for (const school of ['default', 'yogini', 'sign-wide', 'surya-siddhanta-karana'])
      expect((await setVedic({ school })).vedic.school).toBe(school);
    for (const dasha_system of ['vimshottari', 'yogini'])
      expect((await setVedic({ dasha_system })).vedic.dasha_system).toBe(dasha_system);
    for (const year_length of ['sidereal', 'julian', 'tropical', 'savana'])
      expect((await setVedic({ year_length })).vedic.year_length).toBe(year_length);
    expect((await setVedic(CLEAR)).vedic).toEqual(DEFAULTS);
  });

  it('PUT /api/settings takes the group and refuses a row that is not one, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (vedic: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, vedic } });
    for (const [key, code] of [
      ['school', 'CHART_SCHOOL_UNKNOWN'],
      ['dasha_system', 'OPTION_INVALID'],
      ['year_length', 'OPTION_INVALID'],
    ] as const) {
      const bad = await refused(put({ enabled: true, [key]: 'zzz-secret-row' }));
      expect(bad.status, key).toBe(422);
      expect(
        bad.errors.map((e) => [e.code, e.pointer]),
        key,
      ).toEqual([[code, `/body/charts/vedic/${key}`]]);
      expect(bad.raw).not.toContain('zzz-secret');
      expect((await view()).vedic.enabled, key).toBe(false);
    }
    expect(
      (
        await put({
          enabled: true,
          ayanamsa: 'krishnamurti',
          dasha_system: 'yogini',
          year_length: 'tropical',
          school: 'yogini',
        })
      ).status,
    ).toBe(200);
    expect(await view()).toMatchObject({
      vedic: {
        enabled: true,
        ayanamsa: 'krishnamurti',
        dasha_system: 'yogini',
        year_length: 'tropical',
        school: 'yogini',
      },
    });
    // An unknown key and a value outside a closed set are refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, house_system: 'koch' })).status).toBe(422);
    expect((await put({ enabled: true, dasha_levels: 9 })).status).toBe(422);
    // A PUT that sends the group replaces it; null clears one key.
    expect((await put(CLEAR)).status).toBe(200);
    expect(await view()).toMatchObject({ vedic: DEFAULTS });
  });

  it('the settings of the system travel in the mirror', async () => {
    await setVedic({
      enabled: true,
      ayanamsa: 'krishnamurti',
      node: 'mean',
      house_system: 'equal',
      dasha_system: 'yogini',
      dasha_levels: 4,
      year_length: 'tropical',
      day_begins: 'midnight',
      school: 'surya-siddhanta-karana',
    });
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm5a-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const { importMirror } = await import('../mirror/import.js');
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.vedic).toEqual(before.vedic);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'vedic']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await setVedic(CLEAR);
    }
  }, 120_000);
});

/** The depth of a stored dasha tree: 1 for the nine periods alone. */
const depth = (periods: { sub?: unknown[] }[]): number =>
  1 + Math.max(0, ...periods.map((p) => (p.sub ? depth(p.sub as { sub?: unknown[] }[]) : 0)));

describe('the options reach the chart (the sky is computed on Swiss, not a published value)', () => {
  const now = async (asOf = AS_OF) => {
    const res = await c.get(`/api/entities/${entityId}/charts?as_of=${asOf}`);
    expect(res.status).toBe(200);
    const d = (await res.json()) as EntityCharts;
    const v = d.charts.find((x) => x.provider_id === 'vedic');
    return {
      etag: res.headers.get('etag') ?? '',
      v,
      p: v?.payload as VedicPayload,
      text: v?.rendered_text?.en ?? '',
    };
  };

  it('unset keys read as the defaults, and the pack is recorded with its hash', async () => {
    await setSwitch(true);
    const { p } = await now();
    expect(p.options).toEqual({
      ayanamsa: 'lahiri',
      ayanamsa_degrees: 23.721454, // computed on the Swiss backend, not a published value (status 3.1, 7.4)
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: 'vimshottari',
      dasha_levels: 3,
      year_length: 'sidereal',
      day_begins: 'sunrise',
    });
    expect(p.pack).toEqual({
      pack: 'vedic-default@1.0.0',
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'default',
    });
    expect(Object.keys(p.dasha.periods[0] ?? {})).toEqual(['lord', 'start', 'end', 'sub']);
    expect(depth(p.dasha.periods)).toBe(3);
  });

  it.each([
    ['ayanamsa', 'raman', (p: VedicPayload) => p.options.ayanamsa],
    ['node', 'mean', (p: VedicPayload) => p.options.node],
    ['house_system', 'equal', (p: VedicPayload) => p.options.house_system],
    ['dasha_system', 'yogini', (p: VedicPayload) => p.options.dasha_system],
    ['dasha_levels', 4, (p: VedicPayload) => p.options.dasha_levels],
    ['year_length', 'julian', (p: VedicPayload) => p.options.year_length],
    ['day_begins', 'midnight', (p: VedicPayload) => p.options.day_begins],
    ['school', 'sign-wide', (p: VedicPayload) => p.pack.school],
  ] as const)(
    '%s = %s: the payload, the text, the hash and the ETag all change',
    async (key, value, read) => {
      await setSwitch(true);
      const base = await now();
      expect(read(base.p)).not.toBe(value);
      await setVedic({ [key]: value });
      const moved = await now();
      expect(read(moved.p)).toBe(value);
      expect(moved.text).not.toBe(base.text);
      expect(moved.v?.input_hash).not.toBe(base.v?.input_hash);
      expect(moved.etag).not.toBe(base.etag);
      await setVedic({ [key]: null });
      const back = await now();
      expect(back.v?.input_hash).toBe(base.v?.input_hash);
      expect(back.etag).toBe(base.etag);
    },
  );

  it('a key set to the default it already has changes nothing: the same hash and the same ETag', async () => {
    const base = await now();
    await setVedic({
      ayanamsa: 'lahiri',
      node: 'true',
      house_system: 'whole-sign',
      dasha_levels: 3,
      year_length: 'sidereal',
      day_begins: 'sunrise',
      dasha_system: 'vimshottari',
      school: 'default',
    });
    const same = await now();
    expect(same.v?.input_hash).toBe(base.v?.input_hash);
    expect(same.p).toEqual(base.p);
    await setVedic(CLEAR_OPTIONS);
    await setSwitch(true);
  });

  it.each([
    // computed on the Swiss backend at the probe instant, not published values (status 3.1)
    ['lahiri', 23.72145, 'purva-phalguni', 3],
    ['fagan-bradley', 24.60465, 'purva-phalguni', 3],
    ['raman', 22.27514, 'purva-phalguni', 3],
    ['krishnamurti', 23.62459, 'purva-phalguni', 3],
    ['true-citra', 23.70593, 'purva-phalguni', 3],
    ['j2000', null, 'hasta', 2], // a nearly tropical frame: another nakshatra (status 7.4)
  ] as const)(
    'ayanamsa %s reaches the sky: the value at the probe and the Moon cell',
    async (ayanamsa, degrees, nakshatra, pada) => {
      await setVedic({ ayanamsa });
      const { p } = await now();
      expect(p.options.ayanamsa).toBe(ayanamsa);
      if (degrees !== null) expect(p.options.ayanamsa_degrees).toBeCloseTo(degrees, 4);
      expect(p.grahas[1]).toMatchObject({ body: 'moon', nakshatra, pada });
      await setVedic(CLEAR_OPTIONS);
    },
  );

  it('the Yogini table names yoginis: the Moon in Purva Phalguni (11) is Ulka, ring of eight, 36 years', async () => {
    await setVedic({ dasha_system: 'yogini' });
    const { p, text } = await now();
    expect(p.dasha.system).toBe('yogini');
    expect(p.dasha.birth_lord).toBe('ulka'); // (11 + 3) mod 8 = 6: the sixth lord of the table (status 3.4)
    expect(p.grahas[1]?.nakshatra_lord).toBe('ulka');
    expect(p.dasha.periods).toHaveLength(8);
    const years = p.dasha.periods.reduce(
      (n, x) => n + (Date.parse(x.end) - Date.parse(x.start)) / 86_400_000,
      0,
    );
    // one pass of the ring: 36 years of 365.256364 days, whole seconds at each end
    expect(years).toBeCloseTo(36 * 365.256364, 0);
    expect(text).toContain('Ulka');
    await setVedic(CLEAR_OPTIONS);
  });

  it('dasha_levels 5 puts five periods in the running chain at the instant of birth, and the stored tree stays at level 3', async () => {
    // The owner's zone is Asia/Kolkata: the noon of the birth day is the birth instant, 1990-01-15T06:30:00Z (status 7.5).
    for (const [levels, tree] of [
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 3],
      [5, 3],
    ] as const) {
      await setVedic({ dasha_levels: levels });
      const { p } = await now(BIRTH_DAY);
      expect(p.dasha.levels).toBe(levels);
      expect(p.dasha.running?.as_of).toBe('1990-01-15T06:30:00Z');
      expect(p.dasha.running?.chain.map((x) => x.level)).toEqual([1, 2, 3, 4, 5].slice(0, levels));
      expect(depth(p.dasha.periods), `levels ${levels}`).toBe(tree);
    }
    const { p, text } = await now(BIRTH_DAY);
    // computed by hand from the rule and equal to the backend, not a published value (status 7.5)
    expect(p.dasha.running?.chain.map((x) => [x.level, x.lord])).toEqual([
      [1, 'venus'],
      [2, 'jupiter'],
      [3, 'ketu'],
      [4, 'sun'],
      [5, 'venus'],
    ]);
    expect(p.dasha.running?.chain[3]).toMatchObject({
      start: '1990-01-12T18:27:56Z',
      end: '1990-01-15T14:38:48Z',
    });
    expect(p.dasha.running?.chain[4]).toMatchObject({
      start: '1990-01-15T03:17:00Z',
      end: '1990-01-15T14:38:48Z',
    });
    expect(text).toContain('not in common use'); // the levels 4 and 5 carry the label
    await setVedic(CLEAR_OPTIONS);
  });

  it('the as-of day is in the key: another day is another hash, and a day outside the pass has no running chain', async () => {
    const a = await now('2026-06-15');
    const b = await now('2026-06-16');
    expect(b.v?.input_hash).not.toBe(a.v?.input_hash);
    expect(b.etag).not.toBe(a.etag);
    expect(b.p.dasha.periods).toEqual(a.p.dasha.periods); // the tree is the birth's, not the day's
    expect(a.p.dasha.running?.as_of).toBe('2026-06-15T06:30:00Z');
    expect(b.p.dasha.running?.as_of).toBe('2026-06-16T06:30:00Z');
    expect((await now('1970-01-01')).p.dasha.running).toBeNull(); // before the first start (1978-09-04)
    expect((await now('2099-01-01')).p.dasha.running).toBeNull(); // after the last end (2098-09-05)
  });

  it('the school sign-wide is recorded and moves no dignity where no Moon is in Taurus and no Mercury in Virgo', async () => {
    const base = await now();
    await setVedic({ school: 'sign-wide' });
    const w = await now();
    expect(w.p.pack.school).toBe('sign-wide');
    expect(w.p.pack.hash).toBe(base.p.pack.hash);
    expect(w.p.grahas.map((g) => g.dignity)).toEqual(base.p.grahas.map((g) => g.dignity));
    await setVedic(CLEAR_OPTIONS);
    await setSwitch(null);
  });
});

describe('what the web relies on', () => {
  const REF = encodeURIComponent('vedic-default@1.0.0');
  const SCHOOLS = ['default', 'yogini', 'sign-wide', 'surya-siddhanta-karana'];

  it('the state carries the payload keys of SPEC 12.13 and an `approximate_time` flag, and the copy route takes the id in each language', async () => {
    await setSwitch(true);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const h = d.charts.find((x) => x.provider_id === 'vedic');
    expect(h).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(h?.payload ?? {})).toEqual([
      'grahas',
      'lagna',
      'houses',
      'dasha',
      'panchang',
      'library',
      'options',
      'pack',
      'approximate_time',
      'labels',
    ]);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      expect(h?.rendered_text?.[language]?.endsWith(FOOTER), language).toBe(true);
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'vedic', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['vedic'],
        language,
      });
      expect(out.content.trim().endsWith(FOOTER)).toBe(true);
    }
    await setSwitch(null);
  });

  it('GET /api/methods lists the pack with its four schools, the default school and no presets', async () => {
    const res = await c.get('/api/methods');
    expect(res.status).toBe(200);
    const mine = ((await res.json()) as { items: MethodSummary[] }).items.find(
      (m) => m.id === 'vedic-default',
    );
    expect(mine).toMatchObject({ adapter: 'vedic', default_school: 'default' });
    expect(mine?.schools?.map((x) => x.id)).toEqual(SCHOOLS);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });

  it('GET /api/methods/:ref/data answers the schools with their conventions, the dasha tables and the year lengths, and no table row', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as Record<string, unknown>;
    // the four lists of the block pickers (MM.5b and MM.5d) are added by design: names and source notes only
    expect(Object.keys(d).sort()).toEqual([
      'ashtakavarga_tables',
      'dasha_systems',
      'default_school',
      'hash',
      'rule_sets',
      'schools',
      'varga_sets',
      'varga_tables',
      'year_lengths',
    ]);
    expect(d.default_school).toBe('default');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    const schools = d.schools as { id: string; name: string; conventions: unknown }[];
    expect(schools.map((x) => x.id)).toEqual(SCHOOLS);
    // each school presets the dasha table and the start of the day it names, resolved as the provider does
    expect(schools.map((x) => x.conventions)).toEqual([
      { dasha_system: 'vimshottari', day_begins: 'sunrise' },
      { dasha_system: 'yogini', day_begins: 'sunrise' },
      { dasha_system: 'vimshottari', day_begins: 'sunrise' },
      { dasha_system: 'vimshottari', day_begins: 'sunrise' },
    ]);
    const systems = d.dasha_systems as { id: string; name: string; total_years: number }[];
    expect(systems.map((x) => [x.id, x.total_years])).toEqual([
      ['vimshottari', 120],
      ['yogini', 36],
    ]);
    expect(systems.every((x) => x.name.length > 0 && 'source' in x)).toBe(true);
    expect(systems.map((x) => Object.keys(x).sort())).toEqual([
      ['id', 'name', 'source', 'total_years'],
      ['id', 'name', 'source', 'total_years'],
    ]);
    const years = d.year_lengths as { id: string; days: number; default: boolean }[];
    expect(years.map((x) => [x.id, x.days])).toEqual([
      ['sidereal', 365.256364],
      ['julian', 365.25],
      ['tropical', 365.2422],
      ['savana', 360],
    ]);
    expect(years.filter((x) => x.default).map((x) => x.id)).toEqual(['sidereal']);
    expect(years.map((x) => Object.keys(x).sort())).toEqual(
      years.map(() => ['days', 'default', 'id', 'name', 'source']),
    );
    // no table row leaves here: no ring of lords with its years, no dignity row, no name list, no panchang table
    expect(raw).not.toMatch(
      /"lords"|"rows"|"nakshatras"|"rashis"|"first_nakshatra_lord"|"sub_start"|"years":|purva-phalguni|rahu-kaal/,
    );
  });
});

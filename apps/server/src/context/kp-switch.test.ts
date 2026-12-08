// MM.5c: the per-system switch, the settings group and what the web relies on (SPEC 5.13 and 12.17). `charts.kp.enabled` is off until
// it is set: while it is off nothing of the system is computed, shown, bundled, exported or sent over MCP, EVEN WITH a stored snapshot
// of it in the database (it is filtered at read, and dropped for good only the next time the entity's snapshots are written). The
// group is validated like the other groups: strict keys, null clears, the closed sets (the node, the sub-sub switch) are refused by the
// request schema, `school` is refused at save with a fixed sentence when the pack in use does not hold it, and the ayanamsa and the
// house system are not keys at all (they are fixed). Every value pinned from the sky below is computed on the Swiss backend, not a
// published value.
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
  KpPayload,
  MethodDataView,
  MethodSummary,
} from '@seshatlas/core';
import { KP_VARIABLE_KEYS, kpProvider, setEphemerisBackend } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, localToken, parse } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { textOf } from '../mirror/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by kp v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
/** The probe chart of the status file (7.3): Ayodhya, 12:00 IST. */
const BORN = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { lat: 26.7922, lon: 82.1998 },
};
const BUILTIN = ['ziwei', 'bazi', 'western-astrology'];
const VARIABLES = KP_VARIABLE_KEYS.map((k) => `kp.${k}`);
/** What the id would leave behind anywhere it is not wanted: the id, the prefix, the title, the ayanamsa. */
const TRACE = /\bkp\b|Krishnamurti/i;
const KEYS = ['enabled', 'node', 'sub_sub', 'school'] as const;
const DEFAULTS = { enabled: false, node: 'true', sub_sub: true, school: null };
const CLEAR = Object.fromEntries(KEYS.map((k) => [k, null]));
/** Every option but the switch: the tests of the chart keep the system on. */
const CLEAR_OPTIONS = { ...CLEAR, enabled: undefined };

const setSwitch = (enabled: boolean | null) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { kp: { enabled } }));
const setKp = (kp: Record<string, unknown>) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { kp }));
const stored = async (id = entityId) =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'kp'),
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
  // The clipboard and the file leave unredacted, so that what is absent is absent because of the switch alone. The zone is the birth's.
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
        body: { en: [...VARIABLES, 'kp.footer'].map((n) => `{{${n}}}`).join('\n') },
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
    provider_id: 'kp',
    language: 'en',
    as_of: AS_OF,
  });
  const copied = copy.status === 201 ? await copy.json() : null;
  const copyBody =
    copy.status === 201 ? null : ((await copy.json()) as { errors?: { code: string }[] });
  const written = (await records()).length - r0;
  const file = await c.post(`/api/entities/${entityId}/charts/export`, {
    chart: 'kp',
    format: 'svg',
    theme: 'light',
    header: 'minimal',
    as_of: AS_OF,
    language: 'en',
    options: {},
    text_mode: 'live',
  });
  const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm5c-'));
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
    const compute = vi.spyOn(kpProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off').not.toHaveBeenCalled();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.charts.packs?.map((x) => x.adapter)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('kp');
    expect(p.bundle).not.toMatch(TRACE);
    for (const name of VARIABLES) {
      const v = p.vars.variables.find((x) => x.name === name);
      expect(v, name).toMatchObject({ missing: true });
      expect(v?.reason, name).toBeUndefined(); // an off system has no reason of its own: it is an unknown name
    }
    expect(p.vars.markdown).toContain('⟨missing: kp.planets⟩');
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
    expect(v.kp).toEqual(DEFAULTS);
    expect(v.explicit.filter((k) => k.startsWith('kp'))).toEqual([]);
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
    expect(on.kp.enabled).toBe(true);
    expect(on.explicit).toContain('kp.enabled');
    expect(on.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'kp']);
    const stale = await c.get(path, { headers: { 'if-none-match': offTag } });
    expect(stale.status).toBe(200);
    const onTag = stale.headers.get('etag') ?? '';
    expect(onTag).not.toBe(offTag);
    expect((await c.get(path, { headers: { 'if-none-match': onTag } })).status).toBe(304);
  });

  it('on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it', async () => {
    const p = await probe();
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual([...BUILTIN, 'kp']);
    const h = p.charts.charts.find((x) => x.provider_id === 'kp');
    expect(h).toMatchObject({ status: 'ok', code: null, provider_version: '1' });
    expect(h?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual([...BUILTIN, 'kp']);
    expect(p.page.derived_charts.map((x) => x.provider_id)).toContain('kp');
    expect(p.bundle).toMatch(/Computed by [^\n]*\bkp v1\./); // one footer for all the providers used
    expect(
      p.vars.variables.filter((v) => VARIABLES.includes(v.name)).every((v) => !v.missing),
    ).toBe(true);
    expect(VARIABLES).toEqual(['kp.planets', 'kp.cusps']);
    expect(p.vars.markdown).toContain(FOOTER);
    expect(
      parse<{ charts: { provider_id: string }[] }>(p.mcp.text).charts.map((x) => x.provider_id),
    ).toContain('kp');
    expect(p.copy).toMatchObject({ status: 201, written: 1 });
    expect(p.file).toBe(422); // there is no picture of it, switch or no switch
    expect(p.mirror).toMatch(/provider_id: ['"]?kp/);
    expect(await stored()).toHaveLength(1); // the entity page wrote the snapshot
  });

  it('off again with the snapshot still in its row: filtered at read everywhere, not deleted', async () => {
    expect(await stored()).toHaveLength(1);
    await setSwitch(null); // null clears the key: the same as never set
    const compute = vi.spyOn(kpProvider, 'compute');
    const p = await probe().finally(() => compute.mockRestore());
    expect(compute, 'not computed while it is off, a stored row or not').not.toHaveBeenCalled();
    expect(await stored(), 'the row stays until the next write of the snapshots').toHaveLength(1);
    expect(p.charts.charts.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.chart_states.map((x) => x.provider_id)).toEqual(BUILTIN);
    expect(p.page.derived_charts.map((x) => x.provider_id)).not.toContain('kp');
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
    expect(page.derived_charts.find((x) => x.provider_id === 'kp')?.id).toBe(before);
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
    expect(page.derived_charts.map((x) => x.provider_id)).toContain('kp'); // computed on the next read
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
  const ALL = { enabled: true, node: 'mean', sub_sub: false, school: 'default' };

  it('PATCH takes the group, null clears a key (each reads back as its default), and the object is strict', async () => {
    const set = await setKp(ALL);
    expect(set.kp).toEqual(ALL);
    expect(set.explicit).toEqual(expect.arrayContaining(KEYS.map((k) => `kp.${k}`)));
    expect(set.packs.find((x) => x.adapter === 'kp')).toMatchObject({
      in_use: 'kp-default@1.0.0',
      choice: { kind: 'school', wanted: 'default', in_use: 'default', status: 'ok' },
    });
    // A save that sends one key leaves the others as they were.
    expect((await setKp({ node: 'true' })).kp).toEqual({ ...ALL, node: 'true' });
    const cleared = await setKp(CLEAR);
    expect(cleared.kp).toEqual(DEFAULTS);
    expect(cleared.explicit.filter((k) => k.startsWith('kp'))).toEqual([]);
    expect(cleared.packs.map((x) => x.adapter)).toEqual(BUILTIN);

    for (const bad of [
      { bogus: true },
      { withhold_place: true }, // never a setting: an egress adds it
      { ayanamsa: 'lahiri' }, // fixed: the Krishnamurti ayanamsa, never a key
      { ayanamsa: 'krishnamurti' },
      { house_system: 'placidus' }, // fixed: Placidus, never a key
      { house_system: 'koch' },
      { dasha_system: 'vimshottari' }, // no dasha in this system
      { ruling_planets: true }, // not built (SPEC 12.17)
      { enabled: 'yes' },
      { node: 5 },
      { node: true },
      { sub_sub: 'yes' },
      { sub_sub: 1 },
      { school: 1 },
    ])
      expect((await c.patch('/api/settings/charts', { kp: bad })).status, JSON.stringify(bad)).toBe(
        422,
      );
    // no other spelling of the group is one
    for (const group of ['Kp', 'KP', 'kp-default', 'krishnamurti'])
      expect(
        (await c.patch('/api/settings/charts', { [group]: { enabled: true } })).status,
        group,
      ).toBe(422);
    expect((await view()).kp.enabled).toBe(false);
  });

  it('the closed sets are refused by the request schema, and nothing the client sent is echoed', async () => {
    const BAD: [string, unknown][] = [
      ['node', 'zzz-mean'],
      ['node', 'Mean'],
      ['node', 'TRUE'],
      ['node', ''],
      ['sub_sub', 'zzz-yes'],
      ['sub_sub', 'false'],
      ['sub_sub', 0],
    ];
    for (const [key, value] of BAD) {
      const r = await refused(
        c.patch('/api/settings/charts', { kp: { enabled: true, [key]: value } }),
      );
      expect(r.status, `${key}=${String(value)}`).toBe(422);
      expect(r.code).toBe('VALIDATION_FAILED');
      if (typeof value === 'string' && value.length > 3) expect(r.raw).not.toContain(value);
    }
    // Refused as one save: a good key beside a bad one saves nothing.
    expect((await view()).kp).toEqual(DEFAULTS);
  });

  it('every closed value is accepted: both nodes, sub-sub on and off', async () => {
    for (const node of ['true', 'mean']) expect((await setKp({ node })).kp.node).toBe(node);
    for (const sub_sub of [true, false])
      expect((await setKp({ sub_sub })).kp.sub_sub).toBe(sub_sub);
    await setKp(CLEAR);
  });

  it('a school the pack in use does not hold is refused at save, with a fixed sentence and a pointer; the built-in school is accepted', async () => {
    const r = await refused(
      c.patch('/api/settings/charts', { kp: { enabled: true, school: 'zzz-secret-school' } }),
    );
    expect(r.status).toBe(422);
    expect(r.code).toBe('VALIDATION_FAILED');
    expect(r.errors.map((e) => [e.code, e.pointer, e.detail])).toEqual([
      [
        'CHART_SCHOOL_UNKNOWN',
        '/body/kp/school',
        'The KP (kp) pack in use has no school with that id.',
      ],
    ]);
    expect(r.raw).not.toContain('zzz-secret');
    expect((await view()).kp).toEqual(DEFAULTS); // a good key beside the bad one: the save is refused as a whole
    expect((await setKp({ school: 'default' })).kp.school).toBe('default');
    expect((await setKp(CLEAR)).kp).toEqual(DEFAULTS);
  });

  it('PUT /api/settings takes the group and refuses a row that is not one, with the pointer of the save', async () => {
    const cur = await c.ok<Record<string, unknown> & { charts?: Record<string, unknown> }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    const put = (kp: Record<string, unknown>) =>
      c.put('/api/settings', { ...doc, charts: { ...doc.charts, kp } });
    const bad = await refused(put({ enabled: true, school: 'zzz-secret-row' }));
    expect(bad.status).toBe(422);
    expect(bad.errors.map((e) => [e.code, e.pointer])).toEqual([
      ['CHART_SCHOOL_UNKNOWN', '/body/charts/kp/school'],
    ]);
    expect(bad.raw).not.toContain('zzz-secret');
    expect((await view()).kp.enabled).toBe(false);
    expect(
      (await put({ enabled: true, node: 'mean', sub_sub: false, school: 'default' })).status,
    ).toBe(200);
    expect(await view()).toMatchObject({
      kp: { enabled: true, node: 'mean', sub_sub: false, school: 'default' },
    });
    // An unknown key and a value outside a closed set are refused here too.
    expect((await put({ enabled: true, nope: 1 })).status).toBe(422);
    expect((await put({ enabled: true, ayanamsa: 'lahiri' })).status).toBe(422);
    expect((await put({ enabled: true, node: 'north' })).status).toBe(422);
    // A PUT that sends the group replaces it; null clears one key.
    expect((await put(CLEAR)).status).toBe(200);
    expect(await view()).toMatchObject({ kp: DEFAULTS });
  });

  it('the settings of the system travel in the mirror', async () => {
    await setKp({ enabled: true, node: 'mean', sub_sub: false, school: 'default' });
    const before = await view();
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-mm5c-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      await importMirror(t.ctx, dir);
      await t.client.setup();
      const after = await t.client.ok<ChartSettingsView>(t.client.get('/api/settings/charts'));
      expect(after.kp).toEqual(before.kp);
      expect(after.packs.map((x) => x.adapter)).toEqual([...BUILTIN, 'kp']);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
      await setKp(CLEAR);
    }
  }, 120_000);
});

describe('the options reach the chart (the sky is computed on Swiss, not a published value)', () => {
  const now = async (asOf = AS_OF) => {
    const res = await c.get(`/api/entities/${entityId}/charts?as_of=${asOf}`);
    expect(res.status).toBe(200);
    const d = (await res.json()) as EntityCharts;
    const v = d.charts.find((x) => x.provider_id === 'kp');
    return {
      etag: res.headers.get('etag') ?? '',
      v,
      p: v?.payload as KpPayload,
      text: v?.rendered_text?.en ?? '',
    };
  };

  it('unset keys read as the defaults, and the pack is recorded with its hash', async () => {
    await setSwitch(true);
    const { p } = await now();
    expect(p.options).toEqual({
      ayanamsa: 'krishnamurti',
      ayanamsa_degrees: 23.624602, // computed on the Swiss backend, not a published value (status 3.3, 7.3)
      node: 'true',
      sub_sub: true,
      house_system: 'placidus',
    });
    expect(p.pack).toEqual({
      pack: 'kp-default@1.0.0',
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'default',
    });
    expect(p.planets).toHaveLength(9);
  });

  it.each([
    ['node', 'mean', (p: KpPayload) => p.options.node],
    ['sub_sub', false, (p: KpPayload) => p.options.sub_sub],
  ] as const)(
    '%s = %s: the payload, the text, the hash and the ETag all change',
    async (key, value, read) => {
      await setSwitch(true);
      const base = await now();
      expect(read(base.p)).not.toBe(value);
      await setKp({ [key]: value });
      const moved = await now();
      expect(read(moved.p)).toBe(value);
      expect(moved.text).not.toBe(base.text);
      expect(moved.v?.input_hash).not.toBe(base.v?.input_hash);
      expect(moved.etag).not.toBe(base.etag);
      await setKp({ [key]: null });
      const back = await now();
      expect(back.v?.input_hash).toBe(base.v?.input_hash);
      expect(back.etag).toBe(base.etag);
    },
  );

  it('keys set to the defaults they already have change nothing: the same payload and the same hash', async () => {
    const base = await now();
    await setKp({ node: 'true', sub_sub: true, school: 'default' });
    const same = await now();
    // a key set to the default it already has changes nothing of the chart
    expect(same.p).toEqual(base.p);
    expect(same.v?.input_hash).toBe(base.v?.input_hash);
    await setKp(CLEAR_OPTIONS);
    await setSwitch(true);
  });

  it('the mean node moves Rahu and Ketu and nothing else; the stored text says the node', async () => {
    await setSwitch(true);
    const base = await now();
    await setKp({ node: 'mean' });
    const moved = await now();
    const by = (p: KpPayload, b: string) => p.planets.find((x) => x.body === b);
    for (const b of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'])
      expect(by(moved.p, b), b).toEqual(by(base.p, b));
    expect(by(moved.p, 'rahu')).toMatchObject({ nakshatra: 'dhanishta', sub_lord: 'mars' });
    expect(moved.p.cusps).toEqual(base.p.cusps);
    expect(moved.text).toContain('Node: mean node');
    expect(base.text).toContain('Node: true node');
    await setKp({ node: null });
  });
});

describe('what the web relies on', () => {
  const REF = encodeURIComponent('kp-default@1.0.0');

  it('the state carries the payload keys of SPEC 12.17 and an `approximate_time` flag, and the copy route takes the id in each language', async () => {
    await setSwitch(true);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    const h = d.charts.find((x) => x.provider_id === 'kp');
    expect(h).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(Object.keys(h?.payload ?? {})).toEqual([
      'planets',
      'cusps',
      'library',
      'options',
      'pack',
      'approximate_time',
      'table',
      'labels',
    ]);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      expect(h?.rendered_text?.[language]?.endsWith(FOOTER), language).toBe(true);
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'kp', language }),
        201,
      );
      expect(out.export_record.chart_ref).toMatchObject({
        kind: 'entity_chart',
        providers: ['kp'],
        language,
      });
      expect(out.content.trim().endsWith(FOOTER)).toBe(true);
    }
    await setSwitch(null);
  });

  it('GET /api/methods lists the pack with its one school, the default school and no presets', async () => {
    const res = await c.get('/api/methods');
    expect(res.status).toBe(200);
    const mine = ((await res.json()) as { items: MethodSummary[] }).items.find(
      (m) => m.id === 'kp-default',
    );
    expect(mine).toMatchObject({ adapter: 'kp', default_school: 'default' });
    expect(mine?.schools?.map((x) => x.id)).toEqual(['default']);
    expect(mine?.schools?.every((x) => x.name.length > 0)).toBe(true);
    expect(mine).not.toHaveProperty('presets');
  });

  it('GET /api/methods/:ref/data answers the school and the hash only: no row of the 249-part table, no ring, no name list', async () => {
    const res = await c.get(`/api/methods/${REF}/data`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/\.\/|packs\/|\/data\//); // no file reference, no path
    const { data } = JSON.parse(raw) as MethodDataView;
    const d = data as Record<string, unknown>;
    expect(Object.keys(d).sort()).toEqual(['default_school', 'hash', 'schools']);
    expect(d.default_school).toBe('default');
    expect(d.hash).toMatch(/^[0-9a-f]{16}$/);
    const schools = d.schools as { id: string; name: string }[];
    expect(schools.map((x) => x.id)).toEqual(['default']);
    expect(schools[0]?.name.length).toBeGreaterThan(0);
    expect(raw).not.toMatch(/"rows"|"lords"|"years"|"nak"|"from"|"to":|krittika|purva-phalguni/);
  });
});

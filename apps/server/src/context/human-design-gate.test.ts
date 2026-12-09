// MM.6 gate matrix (SPEC 10.5 and 12.12). The chart reads no birth place, so EVERY part of the Human Design payload is birth data
// and passes ONE gate at every egress: nothing leaves unless `chartsMayLeave` allows it (profile `none`, or `pseudonymize` with
// `keep_birth_data` and no month coarsening; never `strip`). There is no place gate: the `keep_locations` column of the matrix
// must change nothing, and nothing of the place is in any text. The sites: the bundle's `charts` section, the chart prompt
// variables, the copy on the entity page, the file export (its picture, since MM.D wave 4, is held in human-design-picture-gate.test.ts) and MCP `get_entity_chart`.
// The redaction trap of status 8.5: the redactor reads two numbers with a space between them as a telephone number, so the
// text puts each activation in its own table cell and separates lists by commas; every text that leaves under `pseudonymize`
// with `keep_birth_data` must carry the cells and no `[phone]`. The chart is the Brussels test vector of status 7.4 and 7.6
// (a test vector from an MIT test file, not a published value).
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { setEphemerisBackend, stripPhones } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by human-design v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bhuman-design v1\./;
const AS_OF = '2026-06-15';
/** Brussels, with a place on the entity: the chart must not carry it. */
const BORN = {
  calendar: 'solar',
  datetime: '1992-12-09T00:35:00+01:00',
  tz: 'Europe/Brussels',
  time_known: 'exact',
  location: { lat: 50.8467, lon: 4.3525 },
};
const VARIABLE_KEYS = [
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
];
const VARIABLES = VARIABLE_KEYS.map((k) => `human_design.${k}`);
/** What a text that may carry the chart holds (computed, not published values: the Brussels items of status 7.6). */
const PRESENT = [
  '| Sun | 26.1.1.6.5 |',
  '| Sun | 47.3.2.5.4 |',
  '11-56, 12-22, 47-64',
  'centre-1, centre-2, centre-3, centre-7',
  'type-4',
  'authority-1',
  '1992-09-11T15:51:17.044Z',
  '26, 45, 47, 22',
];
/** What no text may carry, a chart gate open or not: the redactor's placeholders (the trap of status 8.5). */
const NEVER = ['[phone]', '[email]'];
/**
 * The chart's own part of a text: from its first heading to its footer. The other providers of a bundle (the calendar, the
 * Western chart) write instants the phone pattern already turns into `[phone]`: that is theirs and not this chart's.
 */
const part = (text: string) => {
  const a = text.indexOf('Design moment');
  if (a < 0) return '';
  const b = text.indexOf('Computed by', a);
  return text.slice(a, b < 0 ? undefined : b);
};
/** The birth place, which the chart does not read: no text of the chart carries it (a bundle may carry the entity's place under its own gate). */
const PLACE = ['50.8467', '4.3525', 'Brussels'];

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: true } }));
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Mara Gatekeeper', birth: BORN }),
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
        title: { en: 'My sky chart' },
        body: { en: [...VARIABLES, 'human_design.footer'].map((n) => `{{${n}}}`).join('\n') },
      }),
      201,
    )
  ).id;
  // The entity page stores a snapshot: an egress must not serve it where the gate is closed.
  await c.ok(c.get(`/api/entities/${entityId}`));
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

type Profile = 'none' | 'pseudonymize' | 'strip';
interface Case {
  name: string;
  profile: Profile;
  keep_birth_data: boolean;
  keep_locations: boolean;
  coarsen_dates: 'month' | null;
  /** What `chartsMayLeave` says: the only gate there is. */
  chart: boolean;
}
const CASES: Case[] = [
  {
    name: 'none',
    profile: 'none',
    keep_birth_data: false,
    keep_locations: false,
    coarsen_dates: null,
    chart: true,
  },
  {
    name: 'none, dates coarsened to the month (coarsening belongs to a profile)',
    profile: 'none',
    keep_birth_data: false,
    keep_locations: false,
    coarsen_dates: 'month',
    chart: true,
  },
  {
    name: 'pseudonymize, keep_birth_data off, keep_locations off',
    profile: 'pseudonymize',
    keep_birth_data: false,
    keep_locations: false,
    coarsen_dates: null,
    chart: false,
  },
  {
    name: 'pseudonymize, keep_birth_data off, keep_locations on (a place gate would not open the birth gate)',
    profile: 'pseudonymize',
    keep_birth_data: false,
    keep_locations: true,
    coarsen_dates: null,
    chart: false,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations off (no place gate: the chart leaves whole)',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: null,
    chart: true,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations on',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: true,
    coarsen_dates: null,
    chart: true,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations off, dates coarsened to the month',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: 'month',
    chart: false,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations on, dates coarsened to the month',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: true,
    coarsen_dates: 'month',
    chart: false,
  },
  {
    name: 'strip, keep_birth_data on, keep_locations on',
    profile: 'strip',
    keep_birth_data: true,
    keep_locations: true,
    coarsen_dates: null,
    chart: false,
  },
  {
    name: 'strip, keep_birth_data on, keep_locations off',
    profile: 'strip',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: null,
    chart: false,
  },
];

/** The owner's redaction settings: the clipboard and file defaults are the profile under test. */
async function configure(k: Case) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: k.profile, file: k.profile },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data: k.keep_birth_data,
        keep_locations: k.keep_locations,
        coarsen_dates: k.coarsen_dates,
      },
    }),
  );
}

const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const copyAudits = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_copy')),
  );
const copy = () =>
  c.post(`/api/entities/${entityId}/charts/copy`, {
    provider_id: 'human-design',
    language: 'en',
    as_of: AS_OF,
  });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, 'get_entity_chart', args);
}

/** The owner's own text of the chart is whole, and is not an egress: the cells the other texts are compared with. */
it('has the Brussels chart (a test vector from an MIT test file, not a published value) on the owner page, whole, with no place in it', async () => {
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const text = d.charts.find((x) => x.provider_id === 'human-design')?.rendered_text?.en ?? '';
  for (const m of PRESENT) expect(text, m).toContain(m);
  for (const m of [...NEVER, ...PLACE]) expect(text, m).not.toContain(m);
  expect(text.trim().endsWith(FOOTER)).toBe(true);
});

describe.each(CASES)(
  'the Brussels chart (a test vector from an MIT test file, not a published value), profile: $name',
  (k) => {
    /** `own`: a text that holds the chart and nothing else (not the bundle, which holds the whole reading). */
    const check = (text: string, label: string, own = true) => {
      const mine = part(text);
      for (const m of NEVER) expect(mine, `${label}: the chart has no ${m}`).not.toContain(m);
      if (own)
        for (const m of PLACE.slice(0, 2)) expect(text, `${label}: lacks ${m}`).not.toContain(m);
      if (k.chart) expect(mine.length, `${label}: the chart is there`).toBeGreaterThan(500);
      for (const m of PRESENT)
        if (k.chart) expect(text, `${label}: has ${m}`).toContain(m);
        else expect(text, `${label}: lacks ${m}`).not.toContain(m);
    };

    it('the bundle `charts` section carries what the gate allows', async () => {
      await configure(k);
      const r = await c.ok<BundleRender>(
        c.post(`/api/readings/${readingId}/bundle-preview`, {
          toggles: { charts: true },
          variant: 'full',
        }),
      );
      const everything = r.markdown + JSON.stringify(r.json);
      expect(IN_BUNDLE.test(everything)).toBe(k.chart);
      check(everything, 'bundle', false);
    });

    it('the prompt variables are filled as the gate allows, else missing with the reason', async () => {
      await configure(k);
      const r = await c.ok<BundleRender>(
        c.post(`/api/readings/${readingId}/bundle-preview`, {
          template_draft: { blocks: [blockId] },
        }),
      );
      expect(r.markdown.includes(FOOTER)).toBe(k.chart);
      for (const name of VARIABLES) {
        const v = r.variables.find((x) => x.name === name);
        expect(v?.missing, name).toBe(!k.chart);
        if (!k.chart) expect(v).toMatchObject({ reason: 'redaction_profile' });
      }
      if (!k.chart) expect(r.markdown).toContain('⟨missing: human_design.design_instant⟩');
      check(r.markdown, 'variables');
    });

    it('the copy on the entity page leaves with an ExportRecord of its own (no view), or not at all', async () => {
      await configure(k);
      const r0 = (await records()).length;
      const a0 = (await copyAudits()).length;
      const res = await copy();
      if (!k.chart) {
        expect(res.status).toBe(409);
        const body = (await res.json()) as { code: string; errors?: { code: string }[] };
        expect(body.code).toBe('CONSENT_REQUIRED');
        expect(body.errors?.map((e) => e.code)).toContain('CHARTS_WITHHELD');
        for (const m of PRESENT) expect(JSON.stringify(body)).not.toContain(m);
        expect(await records()).toHaveLength(r0);
        expect(await copyAudits()).toHaveLength(a0);
        return;
      }
      const out = await c.ok<EntityChartCopy>(Promise.resolve(res), 201);
      check(out.content, 'copy');
      expect(out.content.trim().endsWith(FOOTER)).toBe(true);
      expect(await records()).toHaveLength(r0 + 1);
      expect(await copyAudits()).toHaveLength(a0 + 1);
      expect(out.export_record.chart_ref).toEqual({
        kind: 'entity_chart',
        providers: ['human-design'],
        as_of: AS_OF,
        language: 'en',
      });
      expect(out.export_record.chart_ref).not.toHaveProperty('view');
      expect(out.export_record).toMatchObject({
        entity_ids: [entityId],
        redaction_profile: k.profile,
        destination: 'clipboard',
        bytes: Buffer.byteLength(out.content, 'utf8'),
      });
      // Neither the record nor the audit line holds the text, the instant, the name or the place.
      const held = JSON.stringify([
        (await records()).filter((x) => x.entity_ids.includes(entityId)),
        await copyAudits(),
      ]);
      for (const secret of [...PRESENT, '1992-12-09', 'Mara', ...PLACE])
        expect(held).not.toContain(secret);
    });

    it('the file export has no picture of it: refused by the request schema, nothing written, whatever the profile', async () => {
      await configure(k);
      const r0 = (await records()).length;
      const res = await c.post(`/api/entities/${entityId}/charts/export`, {
        chart: 'human-design',
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: AS_OF,
        language: 'en',
        options: {},
        text_mode: 'live',
      });
      expect(res.status).toBe(422);
      const raw = await res.text();
      for (const m of PRESENT) expect(raw).not.toContain(m);
      expect(raw).not.toContain(FOOTER);
      expect(await records()).toHaveLength(r0);
    });

    it('MCP get_entity_chart returns what the gate allows, and records what left', async () => {
      await configure(k);
      const before = (await exportRows(s)).length;
      const r = await tool(k.profile, { entity_id: entityId, as_of: AS_OF });
      if (!k.chart) {
        expect(r.isError).toBe(true);
        expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
        for (const m of PRESENT) expect(r.rpc.raw).not.toContain(m);
        expect(r.rpc.raw).not.toContain(FOOTER);
        expect(await exportRows(s)).toHaveLength(before);
        return;
      }
      expect(r.isError).toBe(false);
      const out = parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(
        r.text,
      );
      const h = out.charts.find((x) => x.provider_id === 'human-design');
      expect(h?.status).toBe('ok');
      check(h?.text ?? '', 'mcp');
      expect(h?.text?.endsWith(FOOTER)).toBe(true);
      const rows = await exportRows(s);
      expect(rows).toHaveLength(before + 1);
      expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
    });
  },
);

describe('the redaction trap (status 8.5): no text of the Brussels chart (a test vector from an MIT test file, not a published value) reads as a telephone number', () => {
  it('the redactor does turn spaced activations into [phone], so the layout of the render is what protects them', () => {
    expect(stripPhones('26.1.1.6.5 45.1.1.6.5')).toContain('[phone]');
    expect(stripPhones('11-56 12-22 47-64')).toContain('[phone]');
    // the layout of the render is left alone
    expect(stripPhones('| 26.1.1.6.5 | 45.1.1.6.5 |')).toBe('| 26.1.1.6.5 | 45.1.1.6.5 |');
    expect(stripPhones('11-56, 12-22, 47-64')).toBe('11-56, 12-22, 47-64');
  });

  it('every language of the stored text and of the copy is unchanged by the phone pattern, for the Brussels chart', async () => {
    await configure(CASES[0] as Case);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    const text = d.charts.find((x) => x.provider_id === 'human-design')?.rendered_text ?? {};
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) expect(stripPhones(t), lang).toBe(t);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'human-design', language }),
        201,
      );
      expect(stripPhones(out.content), language).toBe(out.content);
    }
  });

  it('pseudonymize with keep_birth_data: the cells reach the bundle, the variables, the copy and MCP, and none is a [phone]', async () => {
    const k = CASES[4] as Case;
    await configure(k);
    const bundle = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        toggles: { charts: true },
        variant: 'full',
      }),
    );
    const vars = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        template_draft: { blocks: [blockId] },
      }),
    );
    const mcp = await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF });
    const out = await c.ok<EntityChartCopy>(copy(), 201);
    const texts = {
      bundle: bundle.markdown + JSON.stringify(bundle.json),
      variables: vars.markdown,
      copy: out.content,
      mcp: mcp.text,
    };
    for (const [site, text] of Object.entries(texts)) {
      expect(part(text).length, `${site}: the chart is there`).toBeGreaterThan(500);
      expect(part(text), `${site}: no phone`).not.toContain('[phone]');
      expect(text, `${site}: cells`).toContain('| Sun | 26.1.1.6.5 |');
      expect(text, `${site}: channels`).toContain('11-56, 12-22, 47-64');
    }
  });
});

describe('another account (and the Brussels chart (a test vector from an MIT test file, not a published value) of the first)', () => {
  const GHOST = '01a21261-0ae4-75f9-9bfd-e3864ef2653f';
  const problem = async (res: Response) => ({ status: res.status, body: await res.json() });

  it('has its own switch, and cannot read, copy or fetch by MCP the chart of an entity that is not its own: the 404 of an unknown id', async () => {
    await configure(CASES[0] as Case);
    const bea = await s.addUser({ name: 'Bea' });
    // Bea has the system off: her own entity has no state of it, whatever the owner chose.
    const own = (
      await bea.ok<EntityView>(
        bea.post('/api/entities', {
          type: 'person',
          name: 'Bea Own',
          birth: { ...BORN, datetime: '1985-03-03T03:03:00+00:00', tz: 'UTC' },
        }),
        201,
      )
    ).id;
    const beaOff = await bea.ok<EntityCharts>(bea.get(`/api/entities/${own}/charts`));
    expect(beaOff.charts.map((x) => x.provider_id)).not.toContain('human-design');
    await bea.ok(bea.patch('/api/settings/charts', { human_design: { enabled: true } }));
    const beaOn = await bea.ok<EntityCharts>(bea.get(`/api/entities/${own}/charts`));
    expect(beaOn.charts.find((x) => x.provider_id === 'human-design')).toMatchObject({
      status: 'ok',
    });

    // The owner's entity, with Bea's switch on: the same answer as an id that does not exist.
    const get = (id: string) => bea.get(`/api/entities/${id}/charts`);
    const foreign = await problem(await get(entityId));
    expect(foreign.status).toBe(404);
    expect(foreign).toEqual(await problem(await get(GHOST)));
    const post = (id: string) =>
      bea.post(`/api/entities/${id}/charts/copy`, { provider_id: 'human-design', language: 'en' });
    const foreignCopy = await problem(await post(entityId));
    expect(foreignCopy.status).toBe(404);
    expect(foreignCopy).toEqual(await problem(await post(GHOST)));
    const { token } = await localToken(bea, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', { entity_id: entityId });
    const ghost = await callTool(s.app, token, 'get_entity_chart', { entity_id: GHOST });
    expect(mcp.isError).toBe(true);
    expect(mcp.text).toBe(ghost.text);
    for (const raw of [JSON.stringify(foreign), JSON.stringify(foreignCopy), mcp.rpc.raw])
      for (const m of [...PRESENT, 'Mara', '1992', 'Brussels']) expect(raw).not.toContain(m);
    // and the owner still reads their own
    const mine = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    expect(mine.charts.find((x) => x.provider_id === 'human-design')).toMatchObject({
      status: 'ok',
    });
  });
});

// MM.7 gate matrix (SPEC 10.5 and 12.14). The chart reads no birth place, so EVERY part of the Feng Shui payload (the Kua and its
// eight mansions, the flying-star plates of a typed facing, the annual stars of a typed target) is birth data or derived from a
// typed property and passes ONE gate at every egress: nothing leaves unless `chartsMayLeave` allows it (profile `none`, or
// `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`). There is no place gate: the `keep_locations`
// column must change nothing, `withhold_place` must change nothing, and nothing of the place is in any text. The sites: the
// bundle's `charts` section, the chart prompt variables, the copy on the entity page, the file export (the provider id `feng-shui` is not a picture kind, so it is refused
// by the request schema) and MCP `get_entity_chart`. The facts themselves (`property`) never leave except as chart text through
// this gate: not in the bundle's entity block, not in MCP entity reads.
// The redaction trap of status 9.3: the redactor reads a row of digits with spaces, or two numbers joined by a hyphen, as a
// telephone number, so the text puts every palace and every number in its own table cell; every text that leaves under
// `pseudonymize` with `keep_birth_data` must carry the cells and no `[phone]`.
// One entity carries all three blocks so that one matrix covers every part of the text: a property entity that also has a gender
// and a date (the date the property began). The values are computed, not published values (the Kua 1 of 1981 for a man is a
// published worked value; the plates are the status 7.7 chart).
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { stripPhones } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by feng-shui v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bfeng-shui v1\./;
const AS_OF = '2026-06-15';
/** A place on the entity: the chart must not carry it. */
const BORN = {
  calendar: 'solar',
  datetime: '1981-06-15T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  time_known: 'exact',
  location: { name: 'Pudong Gatehouse', lat: 31.2304, lon: 121.4737 },
};
const VARIABLE_KEYS = ['kua', 'flying_stars', 'annual'];
const VARIABLES = VARIABLE_KEYS.map((k) => `feng_shui.${k}`);
/** What a text that may carry the chart holds, as whole table rows (computed, not published values: status 7.7 and 7.6). */
const PRESENT = [
  '- Kua number: 1',
  '| N | Fu Wei (伏位) |',
  '| SE | Sheng Qi (生气) |',
  '- Facing: 165.0 degrees, mountain Bing (丙), palace S',
  '| S | 4 | 9 | 9 |',
  '| centre | 9 | 5 | 4 |',
  '| NW | 1 | 6 | 3 |',
  '- Star 5 in the palace: S',
  '| Jie Sha (劫煞) | Hai (亥) | Hai (亥) | NW |',
];
/** What no text may carry, a chart gate open or not: the redactor's placeholders (the trap of status 9.3). */
const NEVER = ['[phone]', '[email]'];
/**
 * The chart's own part of a text: from its title to its footer. The other providers of a bundle (the calendar, the Western
 * chart) write instants the phone pattern already turns into `[phone]`: that is theirs and not this chart's.
 */
const part = (text: string) => {
  // a bundle or a copy starts at the title; the prompt variables have no title, their first section is the Kua (flattened to bold)
  const starts = [text.indexOf('Feng Shui v1'), text.indexOf('**Kua**')].filter((i) => i >= 0);
  const a = Math.min(...starts);
  if (!starts.length) return '';
  const b = text.indexOf('Computed by', a);
  return text.slice(a, b < 0 ? undefined : b);
};
/** The birth place, which the chart does not read: no text of the chart carries it. */
const PLACE = ['31.2304', '121.4737', 'Pudong'];
/** The facts as typed: they leave only as the chart's text (a facing is in "Facing: 165.0 degrees"), never as a field. */
const FIELD = /facing_degrees|"property":/;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', { feng_shui: { enabled: true, target: '2026-03-05' } }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: 'Mara Gatekeeper House',
        gender: 'male',
        birth: BORN,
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
        title: { en: 'My feng shui chart' },
        body: { en: [...VARIABLES, 'feng_shui.footer'].map((n) => `{{${n}}}`).join('\n') },
      }),
      201,
    )
  ).id;
  // The entity page stores a snapshot: an egress must not serve it where the gate is closed.
  await c.ok(c.get(`/api/entities/${entityId}`));
}, 60_000);
afterAll(() => s.close());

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
    provider_id: 'feng-shui',
    language: 'en',
    as_of: AS_OF,
  });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, 'get_entity_chart', args);
}

/** The owner's own text of the chart is whole, and is not an egress: the cells the other texts are compared with. */
it('has the chart on the owner page, whole, with no place in it, and the same payload whatever the place gate says', async () => {
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const f = d.charts.find((x) => x.provider_id === 'feng-shui');
  expect(f).toMatchObject({ status: 'ok', code: null, reason: null });
  const text = f?.rendered_text?.en ?? '';
  for (const m of PRESENT) expect(text, m).toContain(m);
  for (const m of [...NEVER, ...PLACE]) expect(text, m).not.toContain(m);
  expect(text.trim().endsWith(FOOTER)).toBe(true);
  // `withhold_place` is what a place gate asks of a chart that reads a place: this one reads none, so it must change nothing
  const source: ChartSource = {
    tz: 'Asia/Shanghai',
    late_zi_next_day: false,
    ui_locale: 'en',
    charts: { feng_shui: { enabled: true, target: '2026-03-05' } },
  };
  const subject = {
    birth: BORN as never,
    gender: 'male' as const,
    type: 'property' as const,
    property: { facing_degrees: 165, period: 9 },
    spellings: null,
  };
  const when = { at: noonOf(AS_OF, 'Asia/Shanghai'), tz: 'Asia/Shanghai' };
  const run = async (withholdPlace: boolean) =>
    (await chartsAsOf(s.ctx, source, subject, when, { withholdPlace, force: true })).find(
      (x) => x.state.provider_id === 'feng-shui',
    )?.snapshot;
  const open = await run(false);
  const shut = await run(true);
  expect(open?.payload).toBeDefined();
  expect(shut?.payload).toEqual(open?.payload);
  expect(shut?.input_hash).toBe(open?.input_hash);
  expect(shut?.rendered_text).toEqual(open?.rendered_text);
});

describe.each(CASES)('the chart, profile: $name', (k) => {
  /** `own`: a text that holds the chart and nothing else (not the bundle, which holds the whole reading). */
  const check = (text: string, label: string, own = true) => {
    // a bundle holds the whole reading (its own place, the calendar's instants): only the chart's part is checked there
    const mine = own ? text : part(text);
    for (const m of NEVER) expect(mine, `${label}: the chart has no ${m}`).not.toContain(m);
    for (const m of PLACE) expect(mine, `${label}: lacks ${m}`).not.toContain(m);
    if (k.chart) expect(mine.length, `${label}: the chart is there`).toBeGreaterThan(300);
    for (const m of PRESENT)
      if (k.chart) expect(text, `${label}: has ${m}`).toContain(m);
      else expect(text, `${label}: lacks ${m}`).not.toContain(m);
  };

  it('the bundle `charts` section carries what the gate allows, and never the facts of the property as a field', async () => {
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
    expect(everything).not.toMatch(FIELD);
    // a facing is the chart's text or it is nowhere
    if (!k.chart) expect(everything).not.toContain('165.0');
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
    if (!k.chart) expect(r.markdown).toContain('⟨missing: feng_shui.kua⟩');
    check(r.markdown, 'variables', false);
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
      providers: ['feng-shui'],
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
    // Neither the record nor the audit line holds the text, the date, the name, the place or the facing.
    const held = JSON.stringify([
      (await records()).filter((x) => x.entity_ids.includes(entityId)),
      await copyAudits(),
    ]);
    for (const secret of [...PRESENT, '1981-06-15', 'Mara', '165.0', ...PLACE])
      expect(held).not.toContain(secret);
  });

  it('the provider id is not a picture kind: the file export refuses `feng-shui` by the request schema (the pictures are `fengshui-mansions` and `fengshui-plate`), nothing written, whatever the profile', async () => {
    await configure(k);
    const r0 = (await records()).length;
    const res = await c.post(`/api/entities/${entityId}/charts/export`, {
      chart: 'feng-shui',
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

  it('MCP get_entity_chart returns what the gate allows, and records what left; the entity reads never carry the facts', async () => {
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
    const f = out.charts.find((x) => x.provider_id === 'feng-shui');
    expect(f?.status).toBe('ok');
    check(f?.text ?? '', 'mcp');
    expect(f?.text?.endsWith(FOOTER)).toBe(true);
    expect(r.text).not.toMatch(FIELD);
    const rows = await exportRows(s);
    expect(rows).toHaveLength(before + 1);
    expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
    // the entity read of the same client: the control that the facts are not a field of any read
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: k.profile });
    const got = await callTool(s.app, token, 'get_entity', { entity_id: entityId });
    expect(got.rpc.raw).not.toMatch(FIELD);
    expect(got.rpc.raw).not.toContain('165.0');
  });
});

describe('the redaction trap (status 9.3): no text of the chart reads as a telephone number', () => {
  it('the redactor does turn spaced digits and hyphenated numbers into [phone], so the layout of the render is what protects them', () => {
    expect(stripPhones('8 4 6 7 9 2 3 5 1')).toContain('[phone]');
    expect(stripPhones('157.5-172.5')).toContain('[phone]');
    expect(stripPhones('2024-02-04 16:27')).toContain('[phone]');
    // the layout of the render is left alone
    expect(stripPhones('| S | 4 | 9 | 9 |')).toBe('| S | 4 | 9 | 9 |');
    expect(stripPhones('- Facing: 165.0 degrees, mountain Bing (丙), palace S')).toBe(
      '- Facing: 165.0 degrees, mountain Bing (丙), palace S',
    );
  });

  it('every language of the stored text and of the copy is unchanged by the phone pattern', async () => {
    await configure(CASES[0] as Case);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    const text = d.charts.find((x) => x.provider_id === 'feng-shui')?.rendered_text ?? {};
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) expect(stripPhones(t), lang).toBe(t);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      const out = await c.ok<EntityChartCopy>(
        c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'feng-shui', language }),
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
      const mine = part(text);
      expect(mine.length, `${site}: the chart is there`).toBeGreaterThan(300);
      expect(mine, `${site}: no phone`).not.toContain('[phone]');
      expect(text, `${site}: cells`).toContain('| S | 4 | 9 | 9 |');
      expect(text, `${site}: killings`).toContain('| Jie Sha (劫煞) | Hai (亥) | Hai (亥) | NW |');
    }
  });
});

describe('another account (and the chart of the first)', () => {
  const GHOST = '01a21261-0ae4-75f9-9bfd-e3864ef2653f';
  const problem = async (res: Response) => ({ status: res.status, body: await res.json() });

  it('has its own switch, and cannot read, copy or fetch by MCP the chart of an entity that is not its own: the 404 of an unknown id', async () => {
    await configure(CASES[0] as Case);
    const bea = await s.addUser({ name: 'Bea' });
    // Bea has the system off: her own entity has no state of it, whatever the owner chose.
    const own = (
      await bea.ok<EntityView>(
        bea.post('/api/entities', {
          type: 'property',
          name: 'Bea Own',
          property: { facing_degrees: 45, period: 8 },
        }),
        201,
      )
    ).id;
    const beaOff = await bea.ok<EntityCharts>(bea.get(`/api/entities/${own}/charts`));
    expect(beaOff.charts.map((x) => x.provider_id)).not.toContain('feng-shui');
    await bea.ok(bea.patch('/api/settings/charts', { feng_shui: { enabled: true } }));
    const beaOn = await bea.ok<EntityCharts>(bea.get(`/api/entities/${own}/charts`));
    expect(beaOn.charts.find((x) => x.provider_id === 'feng-shui')).toMatchObject({
      status: 'ok',
    });

    // The owner's entity, with Bea's switch on: the same answer as an id that does not exist.
    const get = (id: string) => bea.get(`/api/entities/${id}/charts`);
    const foreign = await problem(await get(entityId));
    expect(foreign.status).toBe(404);
    expect(foreign).toEqual(await problem(await get(GHOST)));
    const post = (id: string) =>
      bea.post(`/api/entities/${id}/charts/copy`, { provider_id: 'feng-shui', language: 'en' });
    const foreignCopy = await problem(await post(entityId));
    expect(foreignCopy.status).toBe(404);
    expect(foreignCopy).toEqual(await problem(await post(GHOST)));
    const { token } = await localToken(bea, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', { entity_id: entityId });
    const ghost = await callTool(s.app, token, 'get_entity_chart', { entity_id: GHOST });
    expect(mcp.isError).toBe(true);
    expect(mcp.text).toBe(ghost.text);
    for (const raw of [JSON.stringify(foreign), JSON.stringify(foreignCopy), mcp.rpc.raw])
      for (const m of [...PRESENT, 'Mara', '1981', '165.0', 'Pudong']) expect(raw).not.toContain(m);
    // and the owner still reads their own
    const mine = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    expect(mine.charts.find((x) => x.provider_id === 'feng-shui')).toMatchObject({
      status: 'ok',
    });
  });
});

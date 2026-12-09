// MM.3c gate matrix for numerology (SPEC 10.5 as applied by R-3c E6a to E6c, status 6.4, 9.4 and 9.5). The chart reads no birth place and
// the numbers are derived from a spelling the person typed, so EVERY part of the payload is birth data or derived from a name and passes
// ONE gate at every egress: nothing leaves unless `chartsMayLeave` allows it (profile `none`, or `pseudonymize` with `keep_birth_data` and
// no month coarsening; never `strip`). There is no new gate function and no place gate: the `keep_locations` column must change nothing,
// and nothing of the place is in any text. The five sites: the bundle's `charts` section, the chart prompt variables, the copy on the
// entity page, the file export (the provider id is no picture kind: refused by the request schema; the picture `numerology-pinnacles` has its own gates in `wave2-pictures-gate.test.ts`) and MCP `get_entity_chart`. Numbers only leave and the
// compound numbers leave with the chart; the spelling never leaves in any payload, render or text, under ANY profile: not in the bundle's
// entity block, not in an MCP entity read, not in an ExportRecord or an audit line. Under `pseudonymize` with `keep_birth_data` the
// numbers travel beside the pseudonym (the residual leak of SPEC 10.5, stated there); `strip` carries nothing.
// The redaction trap of status 9.5: the redactor reads a row of digits with spaces, or two numbers joined by a hyphen, as a telephone
// number, so the render puts every number in its own table cell; every text that leaves under `pseudonymize` with `keep_birth_data`
// must carry the cells and no `[phone]`. Values are computed, not published values (status 8.5 g and 8.3 a).
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { stripPhones } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let pseudonym = '';
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by numerology v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bnumerology v1\./;
const AS_OF = '2026-06-15';
/** A place on the entity: the chart must not carry it. */
const BORN = {
  calendar: 'solar',
  datetime: '1990-07-15T12:00:00+00:00',
  tz: 'UTC',
  time_known: 'exact',
  location: { name: 'Pudong Gatehouse', lat: 31.2304, lon: 121.4737 },
};
/** The spelling the person typed: the numbers leave, this never does. */
const LATIN = 'Tobias Lindqvist';
const SECRET = ['Tobias', 'Lindqvist', 'TOBIAS', 'LINDQVIST', 'tobiaslindqvist'];
const VARIABLE_KEYS = [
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
];
const VARIABLES = VARIABLE_KEYS.map((k) => `numerology.${k}`);
/** What a text that may carry the chart holds, as whole table rows (status 8.3 a and 8.5 c and g; the compound numbers leave with the chart). */
const PRESENT = [
  '| 5 | 14 |', // the life path and its compound
  '| 3 | 66 |', // the expression and its compound
  '| 7 | 34 |', // the soul urge
  '| 5 | 32 |', // the personality
  '| Life Path | 14 |', // the karmic debt
  '| 1 | 4 | 13 | 0 | 31 |', // the first pinnacle with its ages
  '| 2 | 7 | 7 | 32 | 40 |',
  '| 4 | 8 | 8 | 50 | none |',
  '| Life Path / Expression | 2 |',
];
/** What no text may carry, a chart gate open or not: the redactor's placeholders (the trap of status 9.5). */
const NEVER = ['[phone]', '[email]'];
/**
 * The chart's own part of a text: from its title to its footer. The other providers of a bundle (the calendar, the Western chart) write
 * instants the phone pattern already turns into `[phone]`: that is theirs and not this chart's.
 */
const part = (text: string) => {
  // a bundle or a copy starts at the title; the prompt variables have no title, their first section is the Life Path (flattened to bold)
  const starts = [text.indexOf('Numerology v1'), text.indexOf('**Life Path**')].filter(
    (i) => i >= 0,
  );
  if (!starts.length) return '';
  const a = Math.min(...starts);
  const b = text.indexOf('Computed by', a);
  return text.slice(a, b < 0 ? undefined : b);
};
/** The birth place, which the chart does not read: no text of the chart carries it. */
const PLACE = ['31.2304', '121.4737', 'Pudong'];
/** The compound and the numbers leave as chart text; no field of the entity is a number-bearing field of a read. */
const FIELD = /"spellings"|spelling_/;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { numerology: { enabled: true } }));
  const e = await c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: 'Mara Gatekeeper',
      birth: BORN,
      spellings: { latin: LATIN },
    }),
    201,
  );
  entityId = e.id;
  pseudonym = e.pseudonym;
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
    name: 'pseudonymize, keep_birth_data on, keep_locations off (no place gate: the numbers leave whole, beside the pseudonym)',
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
const copy = (language = 'en') =>
  c.post(`/api/entities/${entityId}/charts/copy`, {
    provider_id: 'numerology',
    language,
    as_of: AS_OF,
  });
async function tool(profile: Profile, name: string, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, name, args);
}

/** The owner's own text of the chart is whole, and is not an egress: the cells the other texts are compared with. */
it('has the chart on the owner page, whole, with the compounds and no place and no spelling in it', async () => {
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const f = d.charts.find((x) => x.provider_id === 'numerology');
  expect(f).toMatchObject({ status: 'ok', code: null, reason: null });
  for (const lang of ['en', 'zh-CN', 'zh-TW'] as const) {
    const text = f?.rendered_text?.[lang] ?? '';
    for (const m of [...NEVER, ...PLACE, ...SECRET]) expect(text, `${lang}: ${m}`).not.toContain(m);
  }
  const text = f?.rendered_text?.en ?? '';
  for (const m of PRESENT) expect(text, m).toContain(m);
  expect(text.trim().endsWith(FOOTER)).toBe(true);
  // the payload holds the numbers, the options, the pack and the school's name: no spelling and no letter-by-letter value
  const json = JSON.stringify(f?.payload);
  for (const m of [...SECRET, ...PLACE, 'Mara', 'Gatekeeper']) expect(json, m).not.toContain(m);
});

describe.each(CASES)('the chart, profile: $name', (k) => {
  /** `own`: a text that holds the chart and nothing else (not the bundle, which holds the whole reading). */
  const check = (text: string, label: string, own = true) => {
    // a bundle holds the whole reading (its own place, the calendar's instants): only the chart's part is checked there
    const mine = own ? text : part(text);
    for (const m of NEVER) expect(mine, `${label}: the chart has no ${m}`).not.toContain(m);
    for (const m of PLACE) expect(mine, `${label}: lacks ${m}`).not.toContain(m);
    // the spelling is nowhere in any text, a gate open or not, and not in the part of a bundle either
    for (const m of SECRET) expect(text, `${label}: lacks the spelling ${m}`).not.toContain(m);
    if (k.chart) expect(mine.length, `${label}: the chart is there`).toBeGreaterThan(300);
    for (const m of PRESENT)
      if (k.chart) expect(text, `${label}: has ${m}`).toContain(m);
      else expect(text, `${label}: lacks ${m}`).not.toContain(m);
  };

  it('the bundle `charts` section carries what the gate allows, and the spelling never', async () => {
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
    // the entity block of the bundle holds no spelling under any profile; the name is the pseudonym wherever a profile applies
    expect(everything).not.toMatch(FIELD);
    if (k.profile !== 'none') {
      expect(everything).not.toContain('Mara');
      expect(everything).not.toContain('Gatekeeper');
    }
    // the numbers travel beside the pseudonym (the stated residual leak): the chart is there under the pseudonym, never under the name
    if (k.chart && k.profile === 'pseudonymize') expect(everything).toContain(pseudonym);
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
    if (!k.chart) expect(r.markdown).toContain('⟨missing: numerology.life_path⟩');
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
      for (const m of [...PRESENT, ...SECRET]) expect(JSON.stringify(body)).not.toContain(m);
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
      providers: ['numerology'],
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
    // Neither the record nor the audit line holds the text, the date, the name, the spelling or the place.
    const held = JSON.stringify([
      (await records()).filter((x) => x.entity_ids.includes(entityId)),
      await copyAudits(),
    ]);
    for (const secret of [...PRESENT, ...SECRET, '1990-07-15', 'Mara', ...PLACE])
      expect(held).not.toContain(secret);
  });

  it('the file export has no kind named for the provider: `chart: numerology` is refused by the request schema (the picture is `numerology-pinnacles`), nothing written, whatever the profile', async () => {
    await configure(k);
    const r0 = (await records()).length;
    const res = await c.post(`/api/entities/${entityId}/charts/export`, {
      chart: 'numerology',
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
    for (const m of [...PRESENT, ...SECRET]) expect(raw).not.toContain(m);
    expect(raw).not.toContain(FOOTER);
    expect(await records()).toHaveLength(r0);
  });

  it('MCP get_entity_chart returns what the gate allows, and records what left; the entity reads never carry the spelling', async () => {
    await configure(k);
    const before = (await exportRows(s)).length;
    const r = await tool(k.profile, 'get_entity_chart', { entity_id: entityId, as_of: AS_OF });
    if (!k.chart) {
      expect(r.isError).toBe(true);
      expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
      for (const m of [...PRESENT, ...SECRET]) expect(r.rpc.raw).not.toContain(m);
      expect(r.rpc.raw).not.toContain(FOOTER);
      expect(await exportRows(s)).toHaveLength(before);
    } else {
      expect(r.isError).toBe(false);
      const out = parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(
        r.text,
      );
      const f = out.charts.find((x) => x.provider_id === 'numerology');
      expect(f?.status).toBe('ok');
      check(f?.text ?? '', 'mcp');
      expect(f?.text?.endsWith(FOOTER)).toBe(true);
      expect(r.text).not.toMatch(FIELD);
      for (const m of SECRET) expect(r.rpc.raw, m).not.toContain(m);
      const rows = await exportRows(s);
      expect(rows).toHaveLength(before + 1);
      expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
    }
    // the entity reads of the same client, whatever the gate says: the control that the spelling is not a field of any read
    for (const [name, args] of [
      ['get_entity', { entity_id: entityId }],
      ['list_entities', {}],
    ] as const) {
      const got = await tool(k.profile, name, args);
      expect(got.isError, name).toBe(false);
      expect(got.rpc.raw, name).not.toMatch(FIELD);
      for (const m of SECRET) expect(got.rpc.raw, `${name}: ${m}`).not.toContain(m);
    }
  });
});

describe('the redaction trap (status 9.5): no text of the chart reads as a telephone number', () => {
  it('the redactor does turn spaced digits and hyphenated numbers into [phone], so the layout of the render is what protects them', () => {
    expect(stripPhones('5 14 3 66 7 34 5 32')).toContain('[phone]');
    expect(stripPhones('0 31 32 40 41 49')).toContain('[phone]');
    expect(stripPhones('1990-07-15 12:00')).toContain('[phone]');
    // the layout of the render is left alone
    expect(stripPhones('| 1 | 4 | 13 | 0 | 31 |')).toBe('| 1 | 4 | 13 | 0 | 31 |');
    expect(stripPhones('| 2 | 7 | 7 | 32 | 40 |')).toBe('| 2 | 7 | 7 | 32 | 40 |');
  });

  it('every language of the stored text and of the copy is unchanged by the phone pattern', async () => {
    await configure(CASES[0] as Case);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    const text = d.charts.find((x) => x.provider_id === 'numerology')?.rendered_text ?? {};
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) expect(stripPhones(t), lang).toBe(t);
    for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
      const out = await c.ok<EntityChartCopy>(copy(language), 201);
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
    const mcp = await tool('pseudonymize', 'get_entity_chart', {
      entity_id: entityId,
      as_of: AS_OF,
    });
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
      expect(text, `${site}: pinnacle cells`).toContain('| 1 | 4 | 13 | 0 | 31 |');
      expect(text, `${site}: the open ended last age`).toContain('| 4 | 8 | 8 | 50 | none |');
      expect(text, `${site}: the compound`).toContain('| 3 | 66 |');
    }
  });

  it('the pack line of every language holds no run of eight digits (the hash is hexadecimal), so it is not a phone either', async () => {
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    const text = d.charts.find((x) => x.provider_id === 'numerology')?.rendered_text ?? {};
    for (const [lang, t] of Object.entries(text)) expect(t, lang).not.toMatch(/\d{8}/);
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
          type: 'person',
          name: 'Bea Own',
          birth: {
            calendar: 'solar',
            datetime: '1985-03-09T12:00:00+00:00',
            tz: 'UTC',
            time_known: 'exact',
          },
          spellings: { latin: 'Beatrix Quell' },
        }),
        201,
      )
    ).id;
    const beaOff = await bea.ok<EntityCharts>(bea.get(`/api/entities/${own}/charts`));
    expect(beaOff.charts.map((x) => x.provider_id)).not.toContain('numerology');
    await bea.ok(bea.patch('/api/settings/charts', { numerology: { enabled: true } }));
    const beaOn = await bea.ok<EntityCharts>(bea.get(`/api/entities/${own}/charts`));
    expect(beaOn.charts.find((x) => x.provider_id === 'numerology')).toMatchObject({
      status: 'ok',
    });

    // The owner's entity, with Bea's switch on: the same answer as an id that does not exist.
    const get = (id: string) => bea.get(`/api/entities/${id}/charts`);
    const foreign = await problem(await get(entityId));
    expect(foreign.status).toBe(404);
    expect(foreign).toEqual(await problem(await get(GHOST)));
    const post = (id: string) =>
      bea.post(`/api/entities/${id}/charts/copy`, { provider_id: 'numerology', language: 'en' });
    const foreignCopy = await problem(await post(entityId));
    expect(foreignCopy.status).toBe(404);
    expect(foreignCopy).toEqual(await problem(await post(GHOST)));
    const { token } = await localToken(bea, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const mcp = await callTool(s.app, token, 'get_entity_chart', { entity_id: entityId });
    const ghost = await callTool(s.app, token, 'get_entity_chart', { entity_id: GHOST });
    expect(mcp.isError).toBe(true);
    expect(mcp.text).toBe(ghost.text);
    for (const raw of [JSON.stringify(foreign), JSON.stringify(foreignCopy), mcp.rpc.raw])
      for (const m of [...PRESENT, ...SECRET, 'Mara', '1990', 'Pudong'])
        expect(raw).not.toContain(m);
    // and the owner still reads their own, and Bea's spelling is nowhere in the owner's reads
    const mine = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts`));
    expect(mine.charts.find((x) => x.provider_id === 'numerology')).toMatchObject({
      status: 'ok',
    });
    expect(JSON.stringify(mine)).not.toContain('Beatrix');
    // two accounts, one spelling: each chart is its own (the numbers of Beatrix Quell are not the owner's)
    const theirs = beaOn.charts.find((x) => x.provider_id === 'numerology');
    const ours = mine.charts.find((x) => x.provider_id === 'numerology');
    expect(theirs?.input_hash).not.toBe(ours?.input_hash);
  });
});

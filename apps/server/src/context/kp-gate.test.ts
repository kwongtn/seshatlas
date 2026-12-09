// MM.5c gate matrix (SPEC 10.5 and 12.17, status 8.5), the central difficulty of the slice. Every part of the KP payload is birth data
// (the nine longitudes give the instant of birth to within minutes), so at EVERY egress nothing leaves unless the chart gate allows it
// (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`). The twelve cusps are read from the
// birth PLACE: they leave only when the PLACE gate allows it too (`none`, or `keep_locations`); otherwise the cusps say they are not
// shown (`place_withheld`) and NOTHING is replaced by a place-free reading. The lords of the nine bodies never depend on the place. A
// stored snapshot of the owner's page is computed WITH the place, so the matrix stores one first and no egress may serve it (ADR-0120
// decision 3: `kp` is in PLACE_GATED, and the bundle drops a stored snapshot of a place-gated chart where the place may not leave).
// The sites: the bundle's `charts` section, the chart prompt variables, the copy on the entity page, the file export (there is no
// picture of this chart) and MCP `get_entity_chart`. The redaction trap closes the file. The probe is the chart of status 7.3
// (1990-01-15 12:00 IST at Ayodhya); every cell below is computed on the Swiss backend and is not a published value.
//
// Mutation checks (run by hand, recorded in the build notes): (1) drop `kp` from PLACE_GATED in context/charts.ts: the cusps then leave
// under every profile whose place gate is shut, at the bundle (stored snapshot and recomputation), the copy and MCP, and this file fails
// in every `place: false` case that has the chart gate open; (2) revert the bundle's stored-snapshot filter (llm/bundle.ts, the
// `placeOk || !PLACE_GATED.includes(...)` line) alone: the bundle then serves the cusps of the stored snapshot, and the bundle cases
// fail while the copy, MCP and variable cases stay green.
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { KP_VARIABLE_KEYS, setEphemerisBackend, stripPhones } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { PLACE_GATED } from './charts.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by kp v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bkp v1\./;
const AS_OF = '2026-06-15';
const PLACE = { lat: 26.7922, lon: 82.1998 };
const BORN = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: PLACE,
};
const VARIABLES = KP_VARIABLE_KEYS.map((k) => `kp.${k}`);

const SHOWN = 'the birth place is not part of this export';
/** Parts that do not read the place: they leave whenever the chart gate is open (computed, not published values). */
const FREE = [
  '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | Mars |',
  '| Moon | 141.0062 | Simha | 21.0062 | Purva Phalguni | Sun | Venus | Jupiter | Venus |',
  '| Rahu | 292.9481 | Makara | 22.9481 | Shravana | Saturn | Moon | Sun | Jupiter |',
  '| Ketu | 112.9481 | Karka | 22.9481 | Ashlesha | Moon | Mercury | Moon | Mercury |',
];
/** The pack line of a whole render (not of a prompt variable, which is a table): it reads no place and leaves with the chart. */
const PACK_LINE = 'Ayanamsa: Krishnamurti, 23.624602';
/** Parts read from the place (computed, not published values): they leave only when the place gate is open too. */
const PLACED = [
  '- House system: Placidus',
  '| 1 | 9.1200 | Mesha | 9.1200 | Ashvini | Mars | Ketu | Jupiter | Rahu |',
  '| 7 | 189.1200 | Tula | 9.1200 | Swati | Venus | Rahu | Jupiter | Saturn |',
  '| 10 | 268.7383 | Dhanu | 28.7383 | Uttara Ashadha | Jupiter | Sun | Mars | Saturn |',
];
/** What the payload holds that the text does not carry: no egress may carry it when the place is shut (the stored snapshot's values). */
const RAW_PLACED = ['9.120016', '268.738258', '"status":"ok","system":"placidus"'];
/** What the text says in their place when the place gate is closed. */
const WITHHELD = [`- Not shown: ${SHOWN}`];
/** What no text of the chart may carry, a gate open or not: the redactor's placeholders (the trap of status 8.4). */
const NEVER = ['[phone]', '[email]'];

/**
 * The chart's own part of a text: from its first table to its pack line (a bundle) or its footer (a prompt variable block). The
 * other providers of a bundle write what the phone pattern already turns into `[phone]`: that is theirs and not this chart's.
 */
const part = (text: string) => {
  const a = text.indexOf('| Body | Sidereal longitude');
  if (a < 0) return '';
  const e = text.indexOf('Ephemeris:', a);
  const f = text.indexOf('Computed by', a);
  const end = [
    e < 0 ? -1 : text.indexOf('\n', e) < 0 ? text.length : text.indexOf('\n', e),
    f,
  ].filter((x) => x >= 0);
  return text.slice(a, end.length ? Math.min(...end) : undefined);
};

const ownerText = async () => {
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  return d.charts.find((x) => x.provider_id === 'kp')?.rendered_text?.en ?? '';
};
const storedKp = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'kp'),
        ),
      ),
  );

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { kp: { enabled: true } }));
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
        title: { en: 'My sidereal chart' },
        body: { en: [...VARIABLES, 'kp.footer'].map((n) => `{{${n}}}`).join('\n') },
      }),
      201,
    )
  ).id;
  // The entity page stores a snapshot computed WITH the place: an egress must not serve it where the place may not leave.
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
  /** What `chartsMayLeave` says. */
  chart: boolean;
  /** What `chartPlaceMayLeave` says. */
  place: boolean;
}
const CASES: Case[] = [
  {
    name: 'none',
    profile: 'none',
    keep_birth_data: false,
    keep_locations: false,
    coarsen_dates: null,
    chart: true,
    place: true,
  },
  {
    name: 'none, dates coarsened to the month (coarsening belongs to a profile)',
    profile: 'none',
    keep_birth_data: false,
    keep_locations: false,
    coarsen_dates: 'month',
    chart: true,
    place: true,
  },
  {
    name: 'pseudonymize, keep_birth_data off, keep_locations off',
    profile: 'pseudonymize',
    keep_birth_data: false,
    keep_locations: false,
    coarsen_dates: null,
    chart: false,
    place: false,
  },
  {
    name: 'pseudonymize, keep_birth_data off, keep_locations on (the place gate does not open the birth gate)',
    profile: 'pseudonymize',
    keep_birth_data: false,
    keep_locations: true,
    coarsen_dates: null,
    chart: false,
    place: true,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations off',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: null,
    chart: true,
    place: false,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations on',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: true,
    coarsen_dates: null,
    chart: true,
    place: true,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations off, dates coarsened to the month',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: 'month',
    chart: false,
    place: false,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations on, dates coarsened to the month',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: true,
    coarsen_dates: 'month',
    chart: false,
    place: true,
  },
  {
    name: 'strip, keep_birth_data on, keep_locations on (the place gate is open, the birth gate is not)',
    profile: 'strip',
    keep_birth_data: true,
    keep_locations: true,
    coarsen_dates: null,
    chart: false,
    place: true,
  },
  {
    name: 'strip, keep_birth_data on, keep_locations off',
    profile: 'strip',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: null,
    chart: false,
    place: false,
  },
];
const OPEN_NO_PLACE = CASES[4] as Case;
const OPEN_WITH_PLACE = CASES[5] as Case;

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
  c.post(`/api/entities/${entityId}/charts/copy`, { provider_id: 'kp', language, as_of: AS_OF });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, 'get_entity_chart', args);
}
const mcpText = (r: Awaited<ReturnType<typeof tool>>) =>
  parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(r.text).charts.find(
    (x) => x.provider_id === 'kp',
  )?.text ?? '';
const bundleOf = async () => {
  const r = await c.ok<BundleRender>(
    c.post(`/api/readings/${readingId}/bundle-preview`, {
      toggles: { charts: true },
      variant: 'full',
    }),
  );
  return r.markdown + JSON.stringify(r.json);
};

/**
 * What a text may and may not carry for one case: the markers that must be in it, and those that must not. Chart gate closed:
 * nothing at all. Open and place closed: the nine bodies and the sentence that says the cusps are not shown (never a place-free
 * stand-in). Both open: the nine bodies and the twelve cusps.
 */
function expected(k: Case, whole = true) {
  const pack = whole ? [PACK_LINE] : [];
  const every = [...FREE, PACK_LINE, ...PLACED, ...WITHHELD, FOOTER];
  if (!k.chart) return { present: [] as string[], absent: every };
  if (k.place) return { present: [...FREE, ...pack, ...PLACED], absent: [...WITHHELD] };
  return { present: [...FREE, ...pack, ...WITHHELD], absent: [...PLACED, ...RAW_PLACED] };
}

it('is in PLACE_GATED, and the owner page stored a snapshot computed WITH the place (the thing the bundle must not serve)', async () => {
  expect(PLACE_GATED).toContain('kp');
  const row = (await storedKp())[0];
  expect(row, 'a stored snapshot of the owner page').toBeDefined();
  const raw = JSON.stringify(row?.payload);
  for (const m of RAW_PLACED) expect(raw).toContain(m);
  expect(raw).not.toContain('place_withheld');
});

it('has the probe (computed on the Swiss backend, not a published value) whole on the owner page, with no placeholder in it', async () => {
  const text = await ownerText();
  for (const m of [...FREE, ...PLACED]) expect(text, m).toContain(m);
  for (const m of [...WITHHELD, ...NEVER]) expect(text, m).not.toContain(m);
  expect(text.trim().endsWith(FOOTER)).toBe(true);
  expect(part(text).length).toBeGreaterThan(1500);
});

describe.each(CASES)('$name', (k) => {
  /** `own`: the text is the chart's alone and ends with its footer; `whole`: it is a whole render, with the pack line. */
  const check = (text: string, label: string, own = true, whole = true) => {
    const want = expected(k, whole);
    const mine = part(text);
    for (const m of NEVER) expect(mine, `${label}: the chart has no ${m}`).not.toContain(m);
    if (k.chart) expect(mine.length, `${label}: the chart is there`).toBeGreaterThan(700);
    for (const m of want.present) expect(text, `${label}: has ${m}`).toContain(m);
    for (const m of want.absent) expect(text, `${label}: lacks ${m}`).not.toContain(m);
    if (own && k.chart) expect(text.trim().endsWith(FOOTER), `${label}: footer`).toBe(true);
  };

  it('the bundle `charts` section carries what the gates allow (the stored snapshot with the place is not served where the place may not leave)', async () => {
    await configure(k);
    const everything = await bundleOf();
    expect(IN_BUNDLE.test(everything)).toBe(k.chart);
    check(everything, 'bundle', false);
    // the raw payload values of the stored snapshot: the bundle's json carries them only when the place may leave
    if (k.chart && !k.place) for (const m of RAW_PLACED) expect(everything, m).not.toContain(m);
  });

  it('the prompt variables are filled as the gates allow, else missing with the reason', async () => {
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
    if (!k.chart) expect(r.markdown).toContain('⟨missing: kp.planets⟩');
    check(r.markdown, 'variables', false, false);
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
      for (const m of [...FREE, ...PLACED]) expect(JSON.stringify(body)).not.toContain(m);
      expect(await records()).toHaveLength(r0);
      expect(await copyAudits()).toHaveLength(a0);
      return;
    }
    const out = await c.ok<EntityChartCopy>(Promise.resolve(res), 201);
    check(out.content, 'copy');
    expect(await records()).toHaveLength(r0 + 1);
    expect(await copyAudits()).toHaveLength(a0 + 1);
    expect(out.export_record.chart_ref).toEqual({
      kind: 'entity_chart',
      providers: ['kp'],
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
    // Neither the record nor the audit line holds the text, the instants, the name or the place.
    const held = JSON.stringify([
      (await records()).filter((x) => x.entity_ids.includes(entityId)),
      await copyAudits(),
    ]);
    for (const secret of [...FREE, ...PLACED, '1990-01-15', 'Mara', '26.7922', '82.1998'])
      expect(held).not.toContain(secret);
  });

  it('the file export has no picture of it: refused by the request schema, nothing written, whatever the profile', async () => {
    await configure(k);
    const r0 = (await records()).length;
    const res = await c.post(`/api/entities/${entityId}/charts/export`, {
      chart: 'kp',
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
    for (const m of [...FREE, ...PLACED]) expect(raw).not.toContain(m);
    expect(raw).not.toContain(FOOTER);
    expect(await records()).toHaveLength(r0);
  });

  it('MCP get_entity_chart returns what the gates allow, and records what left', async () => {
    await configure(k);
    const before = (await exportRows(s)).length;
    const r = await tool(k.profile, { entity_id: entityId, as_of: AS_OF });
    if (!k.chart) {
      expect(r.isError).toBe(true);
      expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
      for (const m of [...FREE, ...PLACED]) expect(r.rpc.raw).not.toContain(m);
      expect(r.rpc.raw).not.toContain(FOOTER);
      expect(await exportRows(s)).toHaveLength(before);
      return;
    }
    expect(r.isError).toBe(false);
    const out = parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(
      r.text,
    );
    const h = out.charts.find((x) => x.provider_id === 'kp');
    expect(h?.status).toBe('ok');
    check(h?.text ?? '', 'mcp');
    // The raw reply carries nothing the gates left out (the JSON escapes nothing of these plain lines).
    for (const m of expected(k).absent) expect(r.rpc.raw).not.toContain(m);
    const rows = await exportRows(s);
    expect(rows).toHaveLength(before + 1);
    expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
  });
});

describe('the place gate does not touch the owner, the nine bodies or the other charts', () => {
  const none = CASES[0] as Case;

  it('the owner page still shows the cusps whatever the redaction settings say', async () => {
    await configure(OPEN_NO_PLACE);
    const text = await ownerText();
    for (const m of [...FREE, ...PLACED]) expect(text, m).toContain(m);
    for (const m of WITHHELD) expect(text, m).not.toContain(m);
    await configure(none);
  });

  it('the lords of the nine bodies are the same at every egress whether the place passes or not (the planets table is equal to the byte)', async () => {
    await configure(OPEN_NO_PLACE);
    const shut = {
      bundle: part(await bundleOf()),
      copy: part((await c.ok<EntityChartCopy>(copy(), 201)).content),
      mcp: part(mcpText(await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF }))),
    };
    await configure(OPEN_WITH_PLACE);
    const open = {
      bundle: part(await bundleOf()),
      copy: part((await c.ok<EntityChartCopy>(copy(), 201)).content),
      mcp: part(mcpText(await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF }))),
    };
    const planets = (t: string) => t.slice(0, t.indexOf('### '));
    for (const site of ['bundle', 'copy', 'mcp'] as const) {
      expect(planets(shut[site]).length, site).toBeGreaterThan(500);
      expect(planets(shut[site]), site).toBe(planets(open[site]));
      expect(shut[site], site).not.toBe(open[site]); // the cusps are the difference
    }
    await configure(none);
  });

  it('the other charts still compute beside it and keep their own place gates', async () => {
    await configure(OPEN_NO_PLACE);
    const r = await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF });
    const out = parse<{ charts: { provider_id: string; status?: string }[] }>(r.text);
    expect(out.charts.map((x) => x.provider_id)).toEqual(
      expect.arrayContaining(['ziwei', 'bazi', 'western-astrology', 'kp']),
    );
    await configure(none);
  });

  it('a text made without the place is its own cache entry: the owner page is unchanged afterwards', async () => {
    const before = await ownerText();
    await configure(OPEN_NO_PLACE);
    // The cache key carries the flag: the withheld text is its own entry, and the owner's is not replaced by it.
    const out = mcpText(await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF }));
    expect(out).toContain(`- Not shown: ${SHOWN}`);
    expect(out).not.toContain('| 1 | 9.1200 |');
    expect(await ownerText()).toBe(before);
    expect(before).toContain('| 1 | 9.1200 |');
    await configure(none);
  });
});

describe('the redaction trap (status 8.4): the longitudes of the probe do not read as a telephone number', () => {
  it('the redactor does turn spaced numbers into [phone], so the layout of the render (one value to a cell) is what protects them', () => {
    expect(stripPhones('271.2203 292.9481 112.9481')).toContain('[phone]');
    expect(stripPhones('9.1200 39.9458 64.8771 88.7383')).toContain('[phone]');
    expect(stripPhones('0 2800 10800 13200')).toContain('[phone]');
    // the layout of the render is left alone
    for (const row of [...FREE.slice(0, 4), ...PLACED.slice(1)])
      expect(stripPhones(row), row).toBe(row);
    expect(stripPhones('Ayanamsa: Krishnamurti, 23.624602; Node: true node')).toBe(
      'Ayanamsa: Krishnamurti, 23.624602; Node: true node',
    );
  });

  it('every language of the stored text and of the copy is unchanged by the phone pattern', async () => {
    await configure(CASES[0] as Case);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    const text = d.charts.find((x) => x.provider_id === 'kp')?.rendered_text ?? {};
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) expect(stripPhones(t), lang).toBe(t);
    for (const language of ['zh-CN', 'zh-TW', 'en']) {
      const out = await c.ok<EntityChartCopy>(copy(language), 201);
      expect(stripPhones(out.content), language).toBe(out.content);
    }
  });

  it('pseudonymize with keep_birth_data and keep_locations: both tables reach the bundle, the variables, the copy and MCP, and none is a [phone]', async () => {
    await configure(OPEN_WITH_PLACE);
    const bundle = await bundleOf();
    const vars = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        template_draft: { blocks: [blockId] },
      }),
    );
    const mcp = mcpText(await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF }));
    const out = await c.ok<EntityChartCopy>(copy(), 201);
    const texts = {
      bundle,
      variables: vars.markdown,
      copy: out.content,
      mcp,
    };
    for (const [site, text] of Object.entries(texts)) {
      expect(part(text).length, `${site}: the chart is there`).toBeGreaterThan(1500);
      expect(part(text), `${site}: no phone`).not.toContain('[phone]');
      // the strings most at risk are still there, each in its own cell
      for (const m of [...FREE.slice(0, 4), ...PLACED.slice(1)])
        expect(text, `${site}: ${m}`).toContain(m);
    }
    expect(out.content, 'the copy as a whole').not.toContain('[phone]');
    expect(mcp, 'MCP as a whole').not.toContain('[phone]');
    await configure(CASES[0] as Case);
  });
});

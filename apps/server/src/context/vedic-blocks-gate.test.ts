// MM.5b and MM.5d gate matrix (SPEC 10.5 and 12.13, status 5b 8.5 and 5d 8.5) with the three blocks ON. Every cell of the blocks is birth
// data, so at EVERY egress nothing of them leaves unless the chart gate allows it (profile `none`, or `pseudonymize` with
// `keep_birth_data` and no month coarsening; never `strip`). The Ascendant column of the divisional charts, the whole Ashtakavarga
// block and the Ascendant reference of the rule-held lines are read from the birth PLACE, so they leave only when the place gate allows
// it too (`none`, or `keep_locations`); otherwise each says it is not shown and NOTHING is replaced by a place-free reading. The Moon
// and Venus references, the arc and the nine grahas' cells read no place and leave with the chart. A stored snapshot of the owner's page
// is computed WITH the place and holds the blocks, so the matrix stores one first and no egress may serve it (llm/bundle.ts filter).
// The sites: the bundle `charts` section, the chart prompt variables, the copy on the entity page, the file export (no picture of this
// chart: refused) and MCP `get_entity_chart`. The redaction trap closes the file. Every cell below is computed on the Swiss backend
// (the probe of 5a status 7.4) and is not a published value.
// MUTATION (run by hand, 2026-11-26): in `apps/server/src/llm/bundle.ts` the stored-snapshot filter `placeOk || !PLACE_GATED...` changed to
// `true || ...` makes 2 tests of this file fail (the bundle `charts` section of 'pseudonymize, keep_birth_data on, keep_locations off',
// and the test that names the stored snapshot); the file was restored and `git diff` of bundle.ts is empty.
import type { BundleRender, EntityChartCopy, EntityCharts } from '@seshatlas/core';
import { stripPhones, type VedicPayload } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { AS_OF, blocksOn, type Fixture, FOOTER, openFixture } from './vedic-blocks-fixture.js';

let f: Fixture;
const IN_BUNDLE = /Computed by [^\n]*\bvedic v1\./;
const BLOCK_VARIABLES = ['vedic.vargas', 'vedic.ashtakavarga', 'vedic.rule_held'];
const OLD_VARIABLES = ['grahas', 'lagna', 'houses', 'dasha', 'panchang'].map((k) => `vedic.${k}`);
const SHOWN = 'the birth place is not part of this export';

type Marker = string | RegExp;
const hit = (text: string, m: Marker) => (typeof m === 'string' ? text.includes(m) : m.test(text));

/** Parts of the blocks that do not read the place: they leave whenever the chart gate is open. */
const FREE: Marker[] = [
  'Divisional charts',
  'Set Shodasavarga, rules bphs',
  '| Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |', // D9, the nine grahas
  'Rule held (pack vedic-default@1.0.0, set with-2)',
  'Searched: mars-with-2, seven-in-arc, saturn-moon-3',
  'Mars is in house 4 from the Moon, counted by signs',
];
/** Parts read from the place: they leave only when the place gate is open too. */
const PLACED: Marker[] = [
  '| D9 | Navamsa | Mithuna | Makara |', // the Ascendant column
  'Ashtakavarga (pack vedic-default@1.0.0, table pvr-form)',
  '| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |', // a row of the points table
  'Mars is in house 8 from the Ascendant, counted by signs',
];
/** Any row of the points table (a rashi name, then a count). */
const POINTS_ROW =
  /^\| (Mesha|Vrishabha|Mithuna|Karka|Simha|Kanya|Tula|Vrischika|Dhanu|Makara|Kumbha|Meena) \| \d/m;
/** What the text says in their place when the place gate is closed. */
const WITHHELD: Marker[] = [
  '| D9 | Navamsa | - | Makara |', // a dash in each row of the Ascendant column
  `- Lagna: Not shown: ${SHOWN}`,
  new RegExp(`Ashtakavarga\\*{0,2}\\n\\n- Not shown: ${SHOWN}`),
  `- Not searched: rule mars-with-2, the Ascendant: Not shown: ${SHOWN}`,
];
/** What no text of the chart may carry whatever the gate: a placeholder of the redactor. */
const NEVER = ['[phone]', '[email]'];
/** Anything of the three blocks (a case where the chart gate is closed). */
const ANY_BLOCK: Marker[] = [
  'Divisional charts',
  'Ashtakavarga',
  'Rule held',
  'Mars is in house',
  '| D9 |',
  'Set Shodasavarga',
  'Navamsa',
];

/** The chart's own part of a text: from its first table to its pack line or footer (the blocks sit between them). */
const part = (text: string) => {
  const a = text.indexOf('| Graha | Sidereal longitude');
  if (a < 0) return '';
  const e = text.indexOf('Ephemeris:', a);
  const fo = text.indexOf('Computed by', a);
  const end = [
    e < 0 ? -1 : text.indexOf('\n', e) < 0 ? text.length : text.indexOf('\n', e),
    fo,
  ].filter((x) => x >= 0);
  return text.slice(a, end.length ? Math.min(...end) : undefined);
};
/** The JSON of a bundle holds the Markdown with escaped line breaks: read them as the Markdown does. */
const plain = (s: string) => s.replaceAll('\\n', '\n');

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
const C = (
  name: string,
  profile: Profile,
  keep_birth_data: boolean,
  keep_locations: boolean,
  coarsen_dates: 'month' | null,
  chart: boolean,
  place: boolean,
): Case => ({ name, profile, keep_birth_data, keep_locations, coarsen_dates, chart, place });
const CASES: Case[] = [
  C('none', 'none', false, false, null, true, true),
  C(
    'none, dates coarsened to the month (coarsening belongs to a profile)',
    'none',
    false,
    false,
    'month',
    true,
    true,
  ),
  C(
    'pseudonymize, keep_birth_data off, keep_locations off',
    'pseudonymize',
    false,
    false,
    null,
    false,
    false,
  ),
  C(
    'pseudonymize, keep_birth_data off, keep_locations on (the place gate does not open the birth gate)',
    'pseudonymize',
    false,
    true,
    null,
    false,
    true,
  ),
  C(
    'pseudonymize, keep_birth_data on, keep_locations off',
    'pseudonymize',
    true,
    false,
    null,
    true,
    false,
  ),
  C(
    'pseudonymize, keep_birth_data on, keep_locations on',
    'pseudonymize',
    true,
    true,
    null,
    true,
    true,
  ),
  C(
    'pseudonymize, keep_birth_data on, keep_locations off, dates coarsened to the month',
    'pseudonymize',
    true,
    false,
    'month',
    false,
    false,
  ),
  C(
    'pseudonymize, keep_birth_data on, keep_locations on, dates coarsened to the month',
    'pseudonymize',
    true,
    true,
    'month',
    false,
    true,
  ),
  C(
    'strip, keep_birth_data on, keep_locations on (the place gate is open, the birth gate is not)',
    'strip',
    true,
    true,
    null,
    false,
    true,
  ),
  C('strip, keep_birth_data on, keep_locations off', 'strip', true, false, null, false, false),
];
const OPEN_NO_PLACE = CASES[4] as Case;
const OPEN_WITH_PLACE = CASES[5] as Case;

/** The owner's redaction settings: the clipboard and file defaults are the profile under test. */
async function configure(k: Case) {
  const cur = await f.c.ok<Record<string, unknown> & { redaction_options: object }>(
    f.c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await f.c.ok(
    f.c.put('/api/settings', {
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

const records = async () => await f.s.ctx.db.rows(f.s.ctx.db.select().from(exportRecords));
const copyAudits = async () =>
  await f.s.ctx.db.rows(
    f.s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_copy')),
  );
const copy = (language = 'en') =>
  f.c.post(`/api/entities/${f.entityId}/charts/copy`, {
    provider_id: 'vedic',
    language,
    as_of: AS_OF,
  });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(f.c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(f.s.app, token, 'get_entity_chart', args);
}
type McpOut = { charts: { provider_id: string; status?: string; text?: string }[] };
const mcpText = (r: Awaited<ReturnType<typeof tool>>) =>
  parse<McpOut>(r.text).charts.find((x) => x.provider_id === 'vedic')?.text ?? '';
const bundle = (toggles: object) =>
  f.c.ok<BundleRender>(
    f.c.post(`/api/readings/${f.readingId}/bundle-preview`, { toggles, variant: 'full' }),
  );
const variables = () =>
  f.c.ok<BundleRender>(
    f.c.post(`/api/readings/${f.readingId}/bundle-preview`, {
      template_draft: { blocks: [f.blockId] },
    }),
  );
const storedVedic = async () =>
  await f.s.ctx.db.rows(
    f.s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, f.entityId),
          eq(contextSnapshots.provider_id, 'vedic'),
        ),
      ),
  );
const ownerText = async (language = 'en') => {
  const d = await f.c.ok<EntityCharts>(
    f.c.get(`/api/entities/${f.entityId}/charts?as_of=${AS_OF}`),
  );
  return d.charts.find((x) => x.provider_id === 'vedic')?.rendered_text?.[language] ?? '';
};

beforeAll(async () => {
  f = await openFixture();
  await blocksOn(f.c);
}, 90_000);
afterAll(() => f.close());

/**
 * What a text may and may not carry for one case: the markers that must be in it, and those that must not. Chart gate closed: nothing
 * of the blocks at all. Open and place closed: the place-free parts and the sentences that say what is not shown, no points row and no
 * Ascendant cell. Open with the place: everything.
 */
function expected(k: Case) {
  const every = [...FREE, ...PLACED, ...WITHHELD, POINTS_ROW, ...ANY_BLOCK];
  if (!k.chart) return { present: [] as Marker[], absent: every };
  if (k.place) return { present: [...FREE, ...PLACED, POINTS_ROW], absent: [...WITHHELD] };
  return { present: [...FREE, ...WITHHELD], absent: [...PLACED, POINTS_ROW] };
}

describe('the probe, with all three blocks on, whole on the owner page', () => {
  it('has the divisional charts with the Ascendant column, the whole points table and the rule lines, and no placeholder', async () => {
    const text = await ownerText();
    for (const m of [...FREE, ...PLACED, POINTS_ROW]) expect(hit(text, m), String(m)).toBe(true);
    for (const m of [...WITHHELD, ...NEVER]) expect(hit(text, m), String(m)).toBe(false);
    expect(text.trim().endsWith(FOOTER)).toBe(true);
  });

  it('stores a snapshot with the place and the blocks (the one that no closed place gate may serve)', async () => {
    // The entity page writes it; read the raw row, not the page.
    await f.c.ok(f.c.get(`/api/entities/${f.entityId}`));
    const row = (await storedVedic()).find((x) => 'ashtakavarga' in (x.payload as object));
    expect(row, 'a stored snapshot with the blocks').toBeDefined();
    const p = row?.payload as VedicPayload;
    expect(p.ashtakavarga?.status).toBe('ok');
    expect(p.vargas).toMatchObject({ status: 'ok', lagna: { status: 'ok' } });
    expect(p.vargas?.status === 'ok' && p.vargas.rows.every((r) => r.lagna !== null)).toBe(true);
    expect(JSON.stringify(p)).not.toContain('place_withheld');
  });
});

describe.each(CASES)('$name', (k) => {
  // Read when a test runs: `expected` is a function of the case, and the owner page has stored its snapshot by then.
  const check = (text: string, label: string, own = true) => {
    const want = expected(k);
    const mine = part(text);
    for (const m of NEVER) expect(mine, `${label}: the chart has no ${m}`).not.toContain(m);
    if (k.chart) expect(mine.length, `${label}: the chart is there`).toBeGreaterThan(3000);
    for (const m of want.present) expect(hit(text, m), `${label}: has ${String(m)}`).toBe(true);
    for (const m of want.absent) expect(hit(text, m), `${label}: lacks ${String(m)}`).toBe(false);
    if (own && k.chart) expect(text.trim().endsWith(FOOTER), `${label}: footer`).toBe(true);
  };

  it('the bundle `charts` section carries what the gates allow', async () => {
    await configure(k);
    const r = await bundle({ charts: true });
    const everything = plain(r.markdown + JSON.stringify(r.json));
    expect(IN_BUNDLE.test(everything)).toBe(k.chart);
    check(everything, 'bundle', false);
  });

  it('the prompt variables are filled as the gates allow, else missing with the reason', async () => {
    await configure(k);
    const r = await variables();
    expect(r.markdown.includes(FOOTER)).toBe(k.chart);
    for (const name of [...OLD_VARIABLES, ...BLOCK_VARIABLES]) {
      const v = r.variables.find((x) => x.name === name);
      expect(v?.missing, name).toBe(!k.chart);
      if (!k.chart) expect(v).toMatchObject({ reason: 'redaction_profile' });
    }
    if (!k.chart) expect(r.markdown).toContain('⟨missing: vedic.vargas⟩');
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
      for (const m of [...ANY_BLOCK, ...FREE, ...PLACED])
        expect(hit(JSON.stringify(body), m), String(m)).toBe(false);
      expect(await records()).toHaveLength(r0);
      expect(await copyAudits()).toHaveLength(a0);
      return;
    }
    const out = await f.c.ok<EntityChartCopy>(Promise.resolve(res), 201);
    check(out.content, 'copy');
    expect(await records()).toHaveLength(r0 + 1);
    expect(await copyAudits()).toHaveLength(a0 + 1);
    expect(out.export_record.chart_ref).toEqual({
      kind: 'entity_chart',
      providers: ['vedic'],
      as_of: AS_OF,
      language: 'en',
    });
    expect(out.export_record.chart_ref).not.toHaveProperty('view');
    // Neither the record nor the audit line holds a cell of a block, the name or the place.
    const held = JSON.stringify([
      (await records()).filter((x) => x.entity_ids.includes(f.entityId)),
      await copyAudits(),
    ]);
    for (const secret of [...ANY_BLOCK, ...FREE, ...PLACED, 'Mara', '26.7922', '82.1998'])
      expect(hit(held, secret), String(secret)).toBe(false);
  });

  it('the file export has no picture of it: refused by the request schema, nothing written, whatever the profile', async () => {
    await configure(k);
    const r0 = (await records()).length;
    const res = await f.c.post(`/api/entities/${f.entityId}/charts/export`, {
      chart: 'vedic',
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
    for (const m of [...ANY_BLOCK, ...FREE, ...PLACED]) expect(hit(raw, m), String(m)).toBe(false);
    expect(raw).not.toContain(FOOTER);
    expect(await records()).toHaveLength(r0);
  });

  it('MCP get_entity_chart returns what the gates allow, and records what left', async () => {
    await configure(k);
    const before = (await exportRows(f.s)).length;
    const r = await tool(k.profile, { entity_id: f.entityId, as_of: AS_OF });
    if (!k.chart) {
      expect(r.isError).toBe(true);
      expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
      for (const m of [...ANY_BLOCK, ...FREE, ...PLACED])
        expect(hit(r.rpc.raw, m), String(m)).toBe(false);
      expect(r.rpc.raw).not.toContain(FOOTER);
      expect(await exportRows(f.s)).toHaveLength(before);
      return;
    }
    expect(r.isError).toBe(false);
    const h = parse<McpOut>(r.text).charts.find((x) => x.provider_id === 'vedic');
    expect(h?.status).toBe('ok');
    check(h?.text ?? '', 'mcp');
    // The raw reply carries nothing the gates left out (its line breaks are escaped: read them as the Markdown does).
    for (const m of expected(k).absent) expect(hit(plain(r.rpc.raw), m), String(m)).toBe(false);
    const rows = await exportRows(f.s);
    expect(rows).toHaveLength(before + 1);
    expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([f.entityId]);
  });
});

describe('the place gate does not touch the owner, and the stored snapshot is not served where the place may not leave', () => {
  it('the owner page still shows the Ascendant column, the points table and the Ascendant lines whatever the redaction settings say', async () => {
    await configure(OPEN_NO_PLACE);
    const text = await ownerText();
    for (const m of [...FREE, ...PLACED, POINTS_ROW]) expect(hit(text, m), String(m)).toBe(true);
    for (const m of WITHHELD) expect(hit(text, m), String(m)).toBe(false);
    await configure(CASES[0] as Case);
  });

  it('the bundle `charts` section of a closed place gate has no Ascendant cell and no points row although the stored snapshot has them', async () => {
    await f.c.ok(f.c.get(`/api/entities/${f.entityId}`)); // the stored snapshot, made WITH the place and the blocks
    const stored = JSON.stringify((await storedVedic()).map((x) => x.payload));
    expect(stored).toContain('"ashtakavarga":{"status":"ok"');
    await configure(OPEN_NO_PLACE);
    const r = await bundle({ charts: true });
    const text = plain(r.markdown + JSON.stringify(r.json));
    expect(IN_BUNDLE.test(text)).toBe(true);
    for (const m of PLACED) expect(hit(text, m), String(m)).toBe(false);
    expect(hit(text, POINTS_ROW)).toBe(false);
    for (const m of WITHHELD) expect(hit(text, m), String(m)).toBe(true);
    await configure(CASES[0] as Case);
  });

  it('a text made without the place is its own cache entry: the owner page is unchanged afterwards', async () => {
    const before = await ownerText();
    await configure(OPEN_NO_PLACE);
    const out = mcpText(await tool('pseudonymize', { entity_id: f.entityId, as_of: AS_OF }));
    for (const m of WITHHELD) expect(hit(out, m), String(m)).toBe(true);
    for (const m of PLACED) expect(hit(out, m), String(m)).toBe(false);
    expect(await ownerText()).toBe(before);
    expect(hit(before, POINTS_ROW)).toBe(true);
    await configure(CASES[0] as Case);
  });
});

describe('the redaction trap: one value per cell, so the tables do not read as a telephone number', () => {
  it('the redactor does turn a run of sign numbers into [phone], so the layout of the render is what protects the points', () => {
    expect(stripPhones('10 5 8 9 3 10 9 10 4 1')).toContain('[phone]');
    expect(stripPhones('3 6 3 4 6 7 5 4 34')).toContain('[phone]');
    expect(stripPhones('| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |')).toBe(
      '| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |',
    );
  });

  it('every language of the stored text and of the copy, with the blocks on, is unchanged by the phone pattern and holds the points table', async () => {
    await configure(OPEN_WITH_PLACE);
    const d = await f.c.ok<EntityCharts>(
      f.c.get(`/api/entities/${f.entityId}/charts?as_of=${AS_OF}`),
    );
    const text = d.charts.find((x) => x.provider_id === 'vedic')?.rendered_text ?? {};
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) {
      expect(stripPhones(t), lang).toBe(t);
      expect(t, `${lang}: the divisions`).toContain('| D9 |');
      expect(t, `${lang}: a row of the points table`).toMatch(
        /\| 3 \| 6 \| 3 \| 4 \| 6 \| 7 \| 5 \| 4 \| 34 \|/,
      );
    }
    for (const language of ['zh-CN', 'zh-TW', 'en']) {
      const out = await f.c.ok<EntityChartCopy>(copy(language), 201);
      expect(stripPhones(out.content), language).toBe(out.content);
      expect(out.content, `${language}: the divisions`).toContain('| D9 |');
      expect(out.content).toMatch(/\| 3 \| 6 \| 3 \| 4 \| 6 \| 7 \| 5 \| 4 \| 34 \|/);
    }
    await configure(CASES[0] as Case);
  });

  it('pseudonymize with keep_birth_data and keep_locations: the three blocks reach the bundle, the variables, the copy and MCP, and none is a [phone]', async () => {
    await configure(OPEN_WITH_PLACE);
    const b = await bundle({ charts: true });
    const v = await variables();
    const mcp = await tool('pseudonymize', { entity_id: f.entityId, as_of: AS_OF });
    const out = await f.c.ok<EntityChartCopy>(copy(), 201);
    const texts = {
      bundle: plain(b.markdown + JSON.stringify(b.json)),
      variables: v.markdown,
      copy: out.content,
      mcp: mcpText(mcp),
    };
    for (const [site, text] of Object.entries(texts)) {
      expect(part(text).length, `${site}: the chart is there`).toBeGreaterThan(3000);
      expect(part(text), `${site}: no phone`).not.toContain('[phone]');
      for (const m of [...FREE, ...PLACED, POINTS_ROW])
        expect(hit(text, m), `${site}: ${String(m)}`).toBe(true);
    }
    expect(out.content, 'the copy as a whole').not.toContain('[phone]');
    expect(mcpText(mcp), 'MCP as a whole').not.toContain('[phone]');
    await configure(CASES[0] as Case);
  });
});

// MM.3a gate matrix (contract 5.5, SPEC 10.5 and 12.9). Every part of the Mesoamerican payload is birth data: the Long Count,
// the Tzolk'in and Haab pair and the Aztec day each give back the exact date. So at EVERY egress the text leaves exactly when
// the chart gate allows it (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`),
// an ExportRecord is written when something leaves, and nothing is written when it does not. The sites: the bundle's `charts`
// section, the chart prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. No place is
// read, so there is no place gate to test here.
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
/**
 * The Calendar Round of the birth ("5 Ok 13 Yaxk'in"), read from the display route (not an egress): text only a chart can
 * carry. (The Long Count is not used: a redacting profile's text pass takes `12.19.7.8.10` for a phone number.)
 */
let marker = '';
/** The centre line of the Dreamspell section (R-3a4): a seal, a kin and a tone, text only a chart can carry (the count is birth data too). */
let dreamMarker = '';
const FOOTER = 'Computed by mesoamerican v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bmesoamerican v1\./;
const AS_OF = '2026-06-15';
const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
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

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { mesoamerican: { enabled: true } }));
  const e = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Mara Gatekeeper', birth: BORN }),
    201,
  );
  entityId = e.id;
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const text = d.charts.find((x) => x.provider_id === 'mesoamerican')?.rendered_text?.en ?? '';
  marker = /### Calendar Round\n\n- (.+)/.exec(text)?.[1] ?? '';
  dreamMarker = /### Dreamspell count[^\n]*\n\n- (.+)/.exec(text)?.[1] ?? '';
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

type Profile = 'none' | 'pseudonymize' | 'strip';
interface Case {
  name: string;
  profile: Profile;
  keep_birth_data: boolean;
  /** The place gate has nothing to withhold here (no place is read), so it must change nothing. */
  keep_locations?: boolean;
  coarsen_dates: 'month' | null;
  /** What `chartsMayLeave` says (contract 5.5). */
  leaves: boolean;
}
const CASES: Case[] = [
  { name: 'none', profile: 'none', keep_birth_data: false, coarsen_dates: null, leaves: true },
  {
    name: 'none, dates coarsened to the month (coarsening belongs to a profile)',
    profile: 'none',
    keep_birth_data: false,
    coarsen_dates: 'month',
    leaves: true,
  },
  {
    name: 'pseudonymize, keep_birth_data off',
    profile: 'pseudonymize',
    keep_birth_data: false,
    coarsen_dates: null,
    leaves: false,
  },
  {
    name: 'pseudonymize, keep_birth_data on',
    profile: 'pseudonymize',
    keep_birth_data: true,
    coarsen_dates: null,
    leaves: true,
  },
  {
    name: 'pseudonymize, keep_birth_data on, dates coarsened to the month',
    profile: 'pseudonymize',
    keep_birth_data: true,
    coarsen_dates: 'month',
    leaves: false,
  },
  {
    name: 'pseudonymize, keep_birth_data off, dates coarsened to the month',
    profile: 'pseudonymize',
    keep_birth_data: false,
    coarsen_dates: 'month',
    leaves: false,
  },
  {
    name: 'pseudonymize, keep_birth_data off, keep_locations on (the place gate does not open the birth gate)',
    profile: 'pseudonymize',
    keep_birth_data: false,
    keep_locations: true,
    coarsen_dates: null,
    leaves: false,
  },
  {
    name: 'pseudonymize, keep_birth_data on, keep_locations off (no place is read, so nothing is left out)',
    profile: 'pseudonymize',
    keep_birth_data: true,
    keep_locations: false,
    coarsen_dates: null,
    leaves: true,
  },
  {
    name: 'strip, keep_birth_data on',
    profile: 'strip',
    keep_birth_data: true,
    coarsen_dates: null,
    leaves: false,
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
        keep_locations: k.keep_locations ?? false,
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
    provider_id: 'mesoamerican',
    language: 'en',
    as_of: AS_OF,
  });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, 'get_entity_chart', args);
}

it('has a Calendar Round and a Dreamspell line to look for', () => {
  expect(marker).toMatch(/^\d+ \S+ \d+ \S+$/);
  expect(dreamMarker).toMatch(/^Centre: .+, kin \d+, tone \d+ \(.+\)$/);
});

describe.each(CASES)('$name', (k) => {
  it('the bundle `charts` section carries the chart exactly when the gate allows it', async () => {
    await configure(k);
    const r = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        toggles: { charts: true },
        variant: 'full',
      }),
    );
    const everything = r.markdown + JSON.stringify(r.json);
    // The bundle writes one footer for all the providers it used ("Computed by lunar v1.0, ... and mesoamerican v1.").
    expect(IN_BUNDLE.test(everything)).toBe(k.leaves);
    expect(everything.includes(marker)).toBe(k.leaves);
    expect(everything.includes(dreamMarker)).toBe(k.leaves);
  });

  it('the prompt variables are filled exactly when the gate allows it, else missing with the reason', async () => {
    await configure(k);
    const r = await c.ok<BundleRender>(
      c.post(`/api/readings/${readingId}/bundle-preview`, {
        template_draft: { blocks: [blockId] },
      }),
    );
    expect(r.markdown.includes(marker)).toBe(k.leaves);
    expect(r.markdown.includes(dreamMarker)).toBe(k.leaves);
    expect(r.markdown.includes(FOOTER)).toBe(k.leaves);
    for (const name of VARIABLES) {
      const v = r.variables.find((x) => x.name === name);
      expect(v?.missing, name).toBe(!k.leaves);
      if (!k.leaves) expect(v).toMatchObject({ reason: 'redaction_profile' });
    }
    if (!k.leaves) expect(r.markdown).toContain('⟨missing: mesoamerican.long_count⟩');
  });

  it('the copy on the entity page leaves with an ExportRecord of its own, or not at all', async () => {
    await configure(k);
    const r0 = (await records()).length;
    const a0 = (await copyAudits()).length;
    const res = await copy();
    if (!k.leaves) {
      expect(res.status).toBe(409);
      const body = (await res.json()) as { code: string; errors?: { code: string }[] };
      expect(body.code).toBe('CONSENT_REQUIRED');
      expect(body.errors?.map((e) => e.code)).toContain('CHARTS_WITHHELD');
      expect(JSON.stringify(body)).not.toContain(marker);
      expect(JSON.stringify(body)).not.toContain(dreamMarker);
      expect(await records()).toHaveLength(r0);
      expect(await copyAudits()).toHaveLength(a0);
      return;
    }
    const out = await c.ok<EntityChartCopy>(Promise.resolve(res), 201);
    expect(out.content).toContain(marker);
    expect(out.content).toContain(dreamMarker);
    expect(out.content.trim().endsWith(FOOTER)).toBe(true);
    expect(await records()).toHaveLength(r0 + 1);
    expect(await copyAudits()).toHaveLength(a0 + 1);
    // The COPY's `chart_ref` names the provider and has NO `view`: a Markdown copy is not a picture (the file export of the picture kind
    // `mesoamerican-birth` writes a `view`, and its gate matrix is `cycles-pictures-gate.test.ts`).
    expect(out.export_record.chart_ref).toEqual({
      kind: 'entity_chart',
      providers: ['mesoamerican'],
      as_of: AS_OF,
      language: 'en',
    });
    expect(out.export_record).toMatchObject({
      entity_ids: [entityId],
      redaction_profile: k.profile,
      destination: 'clipboard',
      bytes: Buffer.byteLength(out.content, 'utf8'),
    });
    // Neither the record nor the audit line holds the text or the birth date.
    const held = JSON.stringify([
      (await records()).filter((x) => x.entity_ids.includes(entityId)),
      await copyAudits(),
    ]);
    for (const secret of [marker, dreamMarker, '2000-08-16', 'Mara', '12.19'])
      expect(held).not.toContain(secret);
  });

  it('the provider id is not a picture kind: the file export refuses `mesoamerican` by the request schema (the picture is `mesoamerican-birth`), nothing written, whatever the profile', async () => {
    await configure(k);
    const r0 = (await records()).length;
    const res = await c.post(`/api/entities/${entityId}/charts/export`, {
      chart: 'mesoamerican',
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
    expect(raw).not.toContain(marker);
    expect(raw).not.toContain(FOOTER);
    expect(await records()).toHaveLength(r0);
  });

  it('MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left', async () => {
    await configure(k);
    const before = (await exportRows(s)).length;
    const r = await tool(k.profile, { entity_id: entityId, as_of: AS_OF });
    if (!k.leaves) {
      expect(r.isError).toBe(true);
      expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
      expect(r.rpc.raw).not.toContain(marker);
      expect(r.rpc.raw).not.toContain(dreamMarker);
      expect(r.rpc.raw).not.toContain(FOOTER);
      expect(await exportRows(s)).toHaveLength(before);
      return;
    }
    expect(r.isError).toBe(false);
    const out = parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(
      r.text,
    );
    const m = out.charts.find((x) => x.provider_id === 'mesoamerican');
    expect(m?.status).toBe('ok');
    expect(m?.text).toContain(marker);
    expect(m?.text).toContain(dreamMarker);
    expect(m?.text?.endsWith(FOOTER)).toBe(true);
    const rows = await exportRows(s);
    expect(rows).toHaveLength(before + 1);
    expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
  });
});

describe('a copy that cannot be recorded is not made', () => {
  it('answers an error with no text, and writes nothing, when the ExportRecord cannot be written', async () => {
    await configure(CASES[0] as Case);
    const r0 = (await records()).length;
    const a0 = (await copyAudits()).length;
    const spy = vi.spyOn(s.ctx.db, 'tx').mockImplementation(() => {
      throw new Error('the disk is full');
    });
    try {
      const res = await copy();
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain(marker);
    } finally {
      spy.mockRestore();
    }
    expect(await records()).toHaveLength(r0);
    expect(await copyAudits()).toHaveLength(a0);
  });
});

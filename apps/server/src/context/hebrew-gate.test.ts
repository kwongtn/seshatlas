// MM.3b gate matrix (SPEC 10.5 and 12.10), the central difficulty of the slice. Every part of the Hebrew payload is birth data,
// so at EVERY egress nothing leaves unless the chart gate allows it (profile `none`, or `pseudonymize` with `keep_birth_data`
// and no month coarsening; never `strip`). With `day_begins: midnight` that gate alone decides: no part depends on the place.
// With `day_begins: sunset` the `date` and the `omer` also depend on the birth place, so they leave only when the PLACE gate
// allows it too (`none`, or `keep_locations`); otherwise they are left out and the text says so, never replaced by the midnight
// date. The `angel` depends on the instant, not the place: the chart gate only. A stored snapshot of the owner's own page is
// computed WITH the place, so each describe block below stores one first and the egresses must not serve it.
// The sites: the bundle's `charts` section, the chart prompt variables, the copy on the entity page, the file export (the picture
// `hebrew-year`, whose own gates are in `wave2-pictures-gate.test.ts`; `chart: 'hebrew'` below is a provider id, not a kind) and
// MCP `get_entity_chart`.
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by hebrew v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bhebrew v1\./;
const NOT_SHOWN = 'Not shown: the date turns at sunset';
const AS_OF = '2026-06-15';
/** After the sunset of Kuala Lumpur (about 19:10) on a day of the Omer count: the sunset date is the next day's. */
const BORN = {
  calendar: 'solar',
  datetime: '2000-05-10T21:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { lat: 3.139, lon: 101.6869 },
};
const VARIABLES = ['date', 'omer', 'angel'].map((k) => `hebrew.${k}`);

/** The first line of one section of the owner's own page of the chart (not an egress). */
const line = (text: string, heading: string) =>
  new RegExp(`### ${heading}\\n\\n- (.+)`).exec(text)?.[1] ?? '';
interface Markers {
  date: string;
  omer: string;
  angel: string;
}
const marks: Record<'midnight' | 'sunset', Markers> = {
  midnight: { date: '', omer: '', angel: '' },
  sunset: { date: '', omer: '', angel: '' },
};

const setDay = (day_begins: 'midnight' | 'sunset') =>
  c.ok(c.patch('/api/settings/charts', { hebrew: { day_begins } }));
const ownerText = async () => {
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  return d.charts.find((x) => x.provider_id === 'hebrew')?.rendered_text?.en ?? '';
};
const storedHebrew = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'hebrew'),
        ),
      ),
  );

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', { hebrew: { enabled: true, angel_dating: 'quinaries' } }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Mara Gatekeeper', birth: BORN }),
      201,
    )
  ).id;
  for (const day of ['midnight', 'sunset'] as const) {
    await setDay(day);
    const text = await ownerText();
    marks[day] = {
      date: line(text, 'Hebrew date'),
      omer: line(text, 'Omer count'),
      angel: line(text, 'The 72 names'),
    };
  }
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
        title: { en: 'My Hebrew date' },
        body: { en: [...VARIABLES, 'hebrew.footer'].map((n) => `{{${n}}}`).join('\n') },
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
    provider_id: 'hebrew',
    language: 'en',
    as_of: AS_OF,
  });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, 'get_entity_chart', args);
}

/**
 * What a text may and may not carry for one case of one `day_begins`: the markers that must be in it, and those that must not.
 * With `sunset` and no place, the date and the omer are neither the sunset ones nor the midnight ones.
 */
function expected(day: 'midnight' | 'sunset', k: Case) {
  const mid = marks.midnight;
  const sun = marks.sunset;
  if (!k.chart) return { present: [], absent: [mid.date, sun.date, mid.omer, sun.omer, mid.angel] };
  if (day === 'midnight')
    return { present: [mid.date, mid.omer, mid.angel], absent: [sun.date, sun.omer, NOT_SHOWN] };
  if (k.place)
    return { present: [sun.date, sun.omer, sun.angel], absent: [mid.date, mid.omer, NOT_SHOWN] };
  return {
    present: [NOT_SHOWN, sun.angel], // the angel follows the chart gate only
    absent: [mid.date, sun.date, mid.omer, sun.omer],
  };
}

it('has markers that tell the two dates apart (the birth is after the sunset, in the Omer count)', () => {
  const { midnight: m, sunset: n } = marks;
  expect(m.date).toMatch(/^\d+ \S+/);
  expect(n.date).not.toBe(m.date);
  expect(m.omer).toMatch(/^Day \d+ of 49/);
  expect(n.omer).not.toBe(m.omer);
  expect(m.angel).toMatch(/^Name \d+ of 72/);
  expect(n.angel).toBe(m.angel); // the angel does not move with the sunset
});

describe.each(['midnight', 'sunset'] as const)('day_begins: %s', (day) => {
  beforeAll(async () => {
    await setDay(day);
    // The entity page stores a snapshot computed WITH the place: an egress must not serve it where the place may not leave.
    await c.ok(c.get(`/api/entities/${entityId}`));
    const row = (await storedHebrew()).find(
      (x) => (x.payload as { options: { day_begins: string } }).options.day_begins === day,
    );
    expect(row, 'a stored snapshot of the owner page').toBeDefined();
    expect(JSON.stringify(row?.payload)).toContain(
      (day === 'sunset' ? marks.sunset : marks.midnight).date.split(' ')[0] as string,
    );
    expect(JSON.stringify(row?.payload)).not.toContain('place_withheld');
  }, 60_000);

  describe.each(CASES)('$name', (k) => {
    // Read when a test runs: the markers are only known after the `beforeAll` above.
    const check = (text: string, label: string) => {
      const want = expected(day, k);
      for (const m of want.present) expect(text, `${label}: has ${m}`).toContain(m);
      for (const m of want.absent) expect(text, `${label}: lacks ${m}`).not.toContain(m);
    };

    it('the bundle `charts` section carries what the gates allow', async () => {
      await configure(k);
      const r = await c.ok<BundleRender>(
        c.post(`/api/readings/${readingId}/bundle-preview`, {
          toggles: { charts: true },
          variant: 'full',
        }),
      );
      const everything = r.markdown + JSON.stringify(r.json);
      expect(IN_BUNDLE.test(everything)).toBe(k.chart);
      check(everything, 'bundle');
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
      if (!k.chart) expect(r.markdown).toContain('⟨missing: hebrew.date⟩');
      check(r.markdown, 'variables');
    });

    it('the copy on the entity page leaves with an ExportRecord of its own, or not at all', async () => {
      await configure(k);
      const r0 = (await records()).length;
      const a0 = (await copyAudits()).length;
      const res = await copy();
      if (!k.chart) {
        expect(res.status).toBe(409);
        const body = (await res.json()) as { code: string; errors?: { code: string }[] };
        expect(body.code).toBe('CONSENT_REQUIRED');
        expect(body.errors?.map((e) => e.code)).toContain('CHARTS_WITHHELD');
        expect(JSON.stringify(body)).not.toContain(marks.midnight.date);
        expect(JSON.stringify(body)).not.toContain(marks.sunset.date);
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
        providers: ['hebrew'],
        as_of: AS_OF,
        language: 'en',
      });
      expect(out.export_record).toMatchObject({
        entity_ids: [entityId],
        redaction_profile: k.profile,
        destination: 'clipboard',
        bytes: Buffer.byteLength(out.content, 'utf8'),
      });
      // Neither the record nor the audit line holds the text, the date, the name or the place.
      const held = JSON.stringify([
        (await records()).filter((x) => x.entity_ids.includes(entityId)),
        await copyAudits(),
      ]);
      for (const secret of [
        marks.midnight.date,
        marks.sunset.date,
        '2000-05-10',
        'Mara',
        '101.6869',
      ])
        expect(held).not.toContain(secret);
    });

    it('the file export has no kind named for the provider: `chart: hebrew` is refused by the request schema (the picture is the kind `hebrew-year`), nothing written, whatever the profile', async () => {
      await configure(k);
      const r0 = (await records()).length;
      const res = await c.post(`/api/entities/${entityId}/charts/export`, {
        chart: 'hebrew',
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
      expect(raw).not.toContain(marks.midnight.date);
      expect(raw).not.toContain(marks.sunset.date);
      expect(raw).not.toContain(FOOTER);
      expect(await records()).toHaveLength(r0);
    });

    it('the picture `hebrew-year` takes the same gates: refused with the chart gate closed, and under sunset a closed place gate draws the typed state, never the stored sunset date', async () => {
      await configure(k);
      const r0 = (await records()).length;
      const res = await c.post(`/api/entities/${entityId}/charts/export`, {
        chart: 'hebrew-year',
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: AS_OF,
        language: 'en',
        options: {},
        text_mode: 'live',
      });
      if (!k.chart) {
        expect(res.status).toBe(409);
        const raw = await res.text();
        expect(raw).toContain('CHARTS_WITHHELD');
        expect(raw).not.toContain(marks.midnight.date);
        expect(raw).not.toContain(marks.sunset.date);
        expect(await records()).toHaveLength(r0);
        return;
      }
      expect(res.status).toBe(200);
      const faces = [...(await res.text()).matchAll(/<text\b[^>]*>([^<]*)</g)].map((m) => m[1]);
      // The sentence of the withheld state is on the face exactly where the date turns at sunset and the place may not leave.
      expect(
        faces.some((t) => t?.startsWith(NOT_SHOWN)),
        'typed state',
      ).toBe(day === 'sunset' && !k.place);
      expect(await records()).toHaveLength(r0 + 1);
    });

    it('MCP get_entity_chart returns what the gates allow, and records what left', async () => {
      await configure(k);
      const before = (await exportRows(s)).length;
      const r = await tool(k.profile, { entity_id: entityId, as_of: AS_OF });
      if (!k.chart) {
        expect(r.isError).toBe(true);
        expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
        expect(r.rpc.raw).not.toContain(marks.midnight.date);
        expect(r.rpc.raw).not.toContain(marks.sunset.date);
        expect(r.rpc.raw).not.toContain(FOOTER);
        expect(await exportRows(s)).toHaveLength(before);
        return;
      }
      expect(r.isError).toBe(false);
      const out = parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(
        r.text,
      );
      const h = out.charts.find((x) => x.provider_id === 'hebrew');
      expect(h?.status).toBe('ok');
      check(h?.text ?? '', 'mcp');
      expect(h?.text?.endsWith(FOOTER)).toBe(true);
      // The raw reply carries no date the gate left out (the JSON escapes nothing of these plain lines).
      for (const m of expected(day, k).absent) expect(r.rpc.raw).not.toContain(m);
      const rows = await exportRows(s);
      expect(rows).toHaveLength(before + 1);
      expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
    });
  });
});

describe('the place gate does not touch the owner or the other charts', () => {
  const none = CASES[0] as Case;
  const noPlace = CASES[4] as Case;

  it('the owner page still shows the sunset date and the Omer day whatever the redaction settings say', async () => {
    await setDay('sunset');
    await configure(noPlace);
    const text = await ownerText();
    expect(text).toContain(marks.sunset.date);
    expect(text).toContain(marks.sunset.omer);
    expect(text).not.toContain(NOT_SHOWN);
  });

  it('the western chart still computes beside it and keeps its own place gate', async () => {
    await setDay('sunset');
    await configure(noPlace);
    const r = await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF });
    const out = parse<{ charts: { provider_id: string; status?: string }[] }>(r.text);
    expect(out.charts.map((x) => x.provider_id)).toEqual(
      expect.arrayContaining(['ziwei', 'bazi', 'western-astrology', 'hebrew']),
    );
    await configure(none);
  });

  it('a text made without the place is its own cache entry: the owner page is unchanged afterwards', async () => {
    await setDay('sunset');
    await configure(noPlace);
    // The cache key carries the flag: the withheld text is its own entry, and the owner's is not replaced by it.
    const out = await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF });
    expect(out.text).toContain(NOT_SHOWN);
    const after = await ownerText();
    expect(after).toContain(marks.sunset.date);
    await configure(none);
  });
});

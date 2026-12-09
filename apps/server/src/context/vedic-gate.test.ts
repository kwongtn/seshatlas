// MM.5a gate matrix (SPEC 10.5 and 12.13, status 8.5), the central difficulty of the slice. Every part of the Vedic payload is
// birth data (the dasha dates alone give the instant of birth to within minutes), so at EVERY egress nothing leaves unless the
// chart gate allows it (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`). The
// parts that are read from the birth PLACE (the Ascendant, the houses, the house of each graha, the weekday under
// `day_begins: sunrise` and the whole day block: sunrise, sunset, hora, choghadiya, the three windows) leave only when the PLACE
// gate allows it too (`none`, or `keep_locations`); otherwise each says it is not shown, and NOTHING is replaced by a place-free
// reading (the weekday is never the civil one). Under `day_begins: midnight` the weekday needs no place and so survives. A stored
// snapshot of the owner's page is computed WITH the place, so the matrix stores one first and no egress may serve it (ADR-0120
// decision 3). The sites: the bundle's `charts` section, the chart prompt variables, the copy on the entity page, the file export
// (the provider id `vedic` is not a picture kind: the two pictures, `vedic-north` and `vedic-south`, have their own matrix in
// vedic-pictures-gate.test.ts) and MCP `get_entity_chart`. The redaction trap closes the file.
// The probe is the chart of status 7.4 (1990-01-15 12:00 IST at Ayodhya). Every cell below is computed on the Swiss backend and is
// not a published value.
import type { BundleRender, EntityChartCopy, EntityCharts, EntityView } from '@seshatlas/core';
import { setEphemerisBackend, stripPhones, VEDIC_VARIABLE_KEYS } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let earlyId: string;
let readingId: string;
let blockId: string;
const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
const IN_BUNDLE = /Computed by [^\n]*\bvedic v1\./;
const AS_OF = '2026-06-15';
const PLACE = { lat: 26.7922, lon: 82.1998 };
/** The probe: noon at Ayodhya, after the sunrise of that day (06:51 IST): the Vedic weekday and the civil one are both Monday. */
const BORN = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: PLACE,
};
/** Before the sunrise of the same day: the Vedic weekday is Sunday while the civil one is Monday, so a swap is detectable. */
const EARLY = { ...BORN, datetime: '1990-01-15T05:00:00+05:30' };
const VARIABLES = VEDIC_VARIABLE_KEYS.map((k) => `vedic.${k}`);

const SHOWN = 'the birth place is not part of this export';
/** Parts that do not read the place: they leave whenever the chart gate is open (computed, not published values). */
const FREE = [
  '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no |',
  '| 1 | Venus | 1978-09-04T11:19:15Z | 1998-09-04T14:22:32Z |',
  '| Tithi | Panchami, 20 |',
  '| Yoga | Saubhagya, 4 |',
  '| Karana | Kaulava, 39 |',
  '- Balance at birth: 8.635929 years, 3154.328 days',
];
/** Parts read from the place (computed, not published values): they leave only when the place gate is open too. */
const PLACED = [
  '| 9.0232 | Mesha | 9.0232 | Ashvini | 3 | Ketu |',
  '- House system: Whole Sign',
  '| Venus | no | 5 | - |', // the house of the Moon
  '| Sunrise | 1990-01-15T01:21:32Z |',
  '| Rahu Kaal | 1990-01-15T02:41:18Z | 1990-01-15T04:01:04Z |',
  '| Hora 6, Venus | 1990-01-15T05:47:26Z | 1990-01-15T06:40:37Z |',
  '| Choghadiya, day slot 4, Rog | 1990-01-15T05:20:50Z | 1990-01-15T06:40:37Z |',
];
/** What the text says in their place when the place gate is closed. */
const WITHHELD = [
  `- Not shown: ${SHOWN}`, // the Ascendant and the houses
  `- Sunrise, Sunset, Hora, Choghadiya: Not shown: ${SHOWN}`,
  '| Venus | no | - | - |', // the house of the Moon, null
];
const MONDAY = '| Weekday | Monday, Soma |';
const NO_WEEKDAY = `| Weekday | Not shown: ${SHOWN} |`;
/** What no text of the chart may carry, a gate open or not: the redactor's placeholders (the trap of status 8.4). */
const NEVER = ['[phone]', '[email]'];

/**
 * The chart's own part of a text: from its first table to its pack line (a bundle) or its footer (a prompt variable block). The
 * other providers of a bundle write what the phone pattern already turns into `[phone]`: that is theirs and not this chart's.
 */
const part = (text: string) => {
  const a = text.indexOf('| Graha | Sidereal longitude');
  if (a < 0) return '';
  const e = text.indexOf('Ephemeris:', a);
  const f = text.indexOf('Computed by', a);
  const end = [
    e < 0 ? -1 : text.indexOf('\n', e) < 0 ? text.length : text.indexOf('\n', e),
    f,
  ].filter((x) => x >= 0);
  return text.slice(a, end.length ? Math.min(...end) : undefined);
};

type Day = 'sunrise' | 'midnight';
const setDay = (day_begins: Day) =>
  c.ok(c.patch('/api/settings/charts', { vedic: { day_begins } }));
const ownerText = async () => {
  const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  return d.charts.find((x) => x.provider_id === 'vedic')?.rendered_text?.en ?? '';
};
const storedVedic = async () =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, entityId),
          eq(contextSnapshots.provider_id, 'vedic'),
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
  await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true } }));
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Mara Gatekeeper', birth: BORN }),
      201,
    )
  ).id;
  earlyId = (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Sol Early', birth: EARLY }),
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
const copy = (id = entityId, language = 'en') =>
  c.post(`/api/entities/${id}/charts/copy`, { provider_id: 'vedic', language, as_of: AS_OF });
async function tool(profile: Profile, args: Record<string, unknown>) {
  const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: profile });
  return callTool(s.app, token, 'get_entity_chart', args);
}
const mcpText = (r: Awaited<ReturnType<typeof tool>>) =>
  parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(r.text).charts.find(
    (x) => x.provider_id === 'vedic',
  )?.text ?? '';

/**
 * What a text may and may not carry for one case of one `day_begins`: the markers that must be in it, and those that must not.
 * Chart gate closed: nothing at all. Open and place closed: the place-free parts and the sentences that say what is not shown; the
 * weekday is "not shown" under `sunrise` (never the civil one) and still the civil weekday under `midnight` (an explicit choice).
 */
function expected(day: Day, k: Case) {
  const every = [...FREE, ...PLACED, ...WITHHELD, MONDAY, NO_WEEKDAY, FOOTER];
  if (!k.chart) return { present: [] as string[], absent: every };
  if (k.place) return { present: [...FREE, ...PLACED, MONDAY], absent: [...WITHHELD, NO_WEEKDAY] };
  return {
    present: [...FREE, ...WITHHELD, day === 'midnight' ? MONDAY : NO_WEEKDAY],
    absent: [...PLACED, ...(day === 'midnight' ? [NO_WEEKDAY] : [MONDAY])],
  };
}

it('has the probe (computed on the Swiss backend, not a published value) whole on the owner page, with no placeholder in it', async () => {
  await setDay('sunrise');
  const text = await ownerText();
  for (const m of [...FREE, ...PLACED, MONDAY]) expect(text, m).toContain(m);
  for (const m of [...WITHHELD, ...NEVER]) expect(text, m).not.toContain(m);
  expect(text.trim().endsWith(FOOTER)).toBe(true);
  expect(part(text).length).toBeGreaterThan(1500);
});

describe.each(['sunrise', 'midnight'] as const)('day_begins: %s', (day) => {
  beforeAll(async () => {
    await setDay(day);
    // The entity page stores a snapshot computed WITH the place: an egress must not serve it where the place may not leave.
    await c.ok(c.get(`/api/entities/${entityId}`));
    const row = (await storedVedic()).find(
      (x) => (x.payload as { options: { day_begins: string } }).options.day_begins === day,
    );
    expect(row, 'a stored snapshot of the owner page').toBeDefined();
    const raw = JSON.stringify(row?.payload);
    expect(raw).toContain('1990-01-15T01:21:32Z'); // the sunrise
    expect(raw).toContain('"lagna":{"status":"ok"');
    expect(raw).not.toContain('place_withheld');
  }, 60_000);

  describe.each(CASES)('$name', (k) => {
    // Read when a test runs: `expected` is a function of the case, and the owner page has stored its snapshot by then.
    const check = (text: string, label: string, own = true) => {
      const want = expected(day, k);
      const mine = part(text);
      for (const m of NEVER) expect(mine, `${label}: the chart has no ${m}`).not.toContain(m);
      if (k.chart) expect(mine.length, `${label}: the chart is there`).toBeGreaterThan(1500);
      for (const m of want.present) expect(text, `${label}: has ${m}`).toContain(m);
      for (const m of want.absent) expect(text, `${label}: lacks ${m}`).not.toContain(m);
      if (own && k.chart) expect(text.trim().endsWith(FOOTER), `${label}: footer`).toBe(true);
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
      check(everything, 'bundle', false);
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
      if (!k.chart) expect(r.markdown).toContain('⟨missing: vedic.grahas⟩');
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
        providers: ['vedic'],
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
      for (const secret of [
        ...FREE,
        ...PLACED,
        '1990-01-15',
        '1978-09-04',
        'Mara',
        '26.7922',
        '82.1998',
      ])
        expect(held).not.toContain(secret);
    });

    it('a picture kind named `vedic` is refused by the request schema (the kinds are `vedic-north` and `vedic-south`), nothing written, whatever the profile', async () => {
      await configure(k);
      const r0 = (await records()).length;
      const res = await c.post(`/api/entities/${entityId}/charts/export`, {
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
      const h = out.charts.find((x) => x.provider_id === 'vedic');
      expect(h?.status).toBe('ok');
      check(h?.text ?? '', 'mcp');
      // The raw reply carries nothing the gates left out (the JSON escapes nothing of these plain lines).
      for (const m of expected(day, k).absent) expect(r.rpc.raw).not.toContain(m);
      const rows = await exportRows(s);
      expect(rows).toHaveLength(before + 1);
      expect(JSON.parse(rows.at(-1)?.entity_ids ?? '[]')).toEqual([entityId]);
    });
  });
});

describe('the weekday under sunrise is never swapped for the civil one (a birth before the sunrise: Sunday by the sunrise, Monday by the clock)', () => {
  /** The copy and the MCP text of the second entity under one gate (both take an entity id). */
  async function both(k: Case) {
    await configure(k);
    const out = await c.ok<EntityChartCopy>(copy(earlyId), 201);
    const r = await tool(k.profile, { entity_id: earlyId, as_of: AS_OF });
    expect(r.isError).toBe(false);
    return { copy: out.content, mcp: mcpText(r) };
  }

  it('the owner page and a place-open egress read the Vedic weekday, Sunday', async () => {
    await setDay('sunrise');
    for (const text of Object.values(await both(OPEN_WITH_PLACE))) {
      expect(text).toContain('| Weekday | Sunday');
      expect(text).not.toContain('| Weekday | Monday');
    }
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${earlyId}/charts?as_of=${AS_OF}`));
    const own = d.charts.find((x) => x.provider_id === 'vedic');
    const vara = (own?.payload as { panchang?: { vara?: unknown } } | null)?.panchang?.vara;
    expect(vara, 'the owner page').toEqual({ status: 'ok', day: 'sunday', basis: 'sunrise' });
  });

  it('with the place gate closed the weekday is "not shown": neither Sunday nor Monday, and no day block', async () => {
    await setDay('sunrise');
    for (const [site, text] of Object.entries(await both(OPEN_NO_PLACE))) {
      expect(text, site).toContain(NO_WEEKDAY);
      expect(text, site).not.toMatch(/Sunday|Monday/);
      expect(text, site).toContain(`- Sunrise, Sunset, Hora, Choghadiya: Not shown: ${SHOWN}`);
      expect(text, site).toContain('| Tithi |'); // the place-free parts are still there
    }
  });

  it("under `midnight` the weekday survives the closed place gate (the civil Monday, by the person's own choice), the day block does not", async () => {
    await setDay('midnight');
    for (const [site, text] of Object.entries(await both(OPEN_NO_PLACE))) {
      expect(text, site).toContain(MONDAY);
      expect(text, site).not.toContain('Sunday');
      expect(text, site).toContain(`- Sunrise, Sunset, Hora, Choghadiya: Not shown: ${SHOWN}`);
      expect(text, site).not.toContain(NO_WEEKDAY);
    }
    for (const text of Object.values(await both(OPEN_WITH_PLACE))) expect(text).toContain(MONDAY);
    await setDay('sunrise');
  });
});

describe('the place gate does not touch the owner or the other charts', () => {
  const none = CASES[0] as Case;

  it('the owner page still shows the Ascendant, the houses and the day whatever the redaction settings say', async () => {
    await setDay('sunrise');
    await configure(OPEN_NO_PLACE);
    const text = await ownerText();
    for (const m of [...FREE, ...PLACED, MONDAY]) expect(text, m).toContain(m);
    for (const m of WITHHELD) expect(text, m).not.toContain(m);
    await configure(none);
  });

  it('the other charts still compute beside it and keep their own place gates', async () => {
    await setDay('sunrise');
    await configure(OPEN_NO_PLACE);
    const r = await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF });
    const out = parse<{ charts: { provider_id: string; status?: string }[] }>(r.text);
    expect(out.charts.map((x) => x.provider_id)).toEqual(
      expect.arrayContaining(['ziwei', 'bazi', 'western-astrology', 'vedic']),
    );
    await configure(none);
  });

  it('a text made without the place is its own cache entry: the owner page is unchanged afterwards', async () => {
    await setDay('sunrise');
    const before = await ownerText();
    await configure(OPEN_NO_PLACE);
    // The cache key carries the flag: the withheld text is its own entry, and the owner's is not replaced by it.
    const out = mcpText(await tool('pseudonymize', { entity_id: entityId, as_of: AS_OF }));
    expect(out).toContain(`- Sunrise, Sunset, Hora, Choghadiya: Not shown: ${SHOWN}`);
    expect(out).not.toContain('1990-01-15T01:21:32Z');
    expect(await ownerText()).toBe(before);
    expect(before).toContain('1990-01-15T01:21:32Z');
    await configure(none);
  });
});

describe('the redaction trap (status 8.4): the instants of the probe do not read as a telephone number', () => {
  it('the redactor does turn spaced dates and numbers into [phone], so the layout of the render is what protects them', () => {
    expect(stripPhones('Venus 1978-09-04 1998-09-04')).toContain('[phone]');
    expect(stripPhones('2026-01-04 06:50:39')).toContain('[phone]');
    expect(stripPhones('271.1235 140.9094')).toContain('[phone]');
    // the layout of the render is left alone
    expect(stripPhones('| Venus | 1978-09-04T11:19:15Z | 1998-09-04T14:22:32Z |')).toBe(
      '| Venus | 1978-09-04T11:19:15Z | 1998-09-04T14:22:32Z |',
    );
    expect(stripPhones('| 271.1235 | 140.9094 |')).toBe('| 271.1235 | 140.9094 |');
  });

  it('every language of the stored text and of the copy is unchanged by the phone pattern', async () => {
    await setDay('sunrise');
    await configure(CASES[0] as Case);
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    const text = d.charts.find((x) => x.provider_id === 'vedic')?.rendered_text ?? {};
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) expect(stripPhones(t), lang).toBe(t);
    for (const language of ['zh-CN', 'zh-TW', 'en']) {
      const out = await c.ok<EntityChartCopy>(copy(entityId, language), 201);
      expect(stripPhones(out.content), language).toBe(out.content);
    }
  });

  it('pseudonymize with keep_birth_data and keep_locations: the day block and the dasha reach the bundle, the variables, the copy and MCP, and none is a [phone]', async () => {
    await setDay('sunrise');
    await configure(OPEN_WITH_PLACE);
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
      mcp: mcpText(mcp),
    };
    for (const [site, text] of Object.entries(texts)) {
      expect(part(text).length, `${site}: the chart is there`).toBeGreaterThan(1500);
      expect(part(text), `${site}: no phone`).not.toContain('[phone]');
      // the strings most at risk are still there, each in its own cell
      for (const m of [
        '| Sunrise | 1990-01-15T01:21:32Z |',
        '| Rahu Kaal | 1990-01-15T02:41:18Z | 1990-01-15T04:01:04Z |',
        '| 1 | Venus | 1978-09-04T11:19:15Z | 1998-09-04T14:22:32Z |',
        '| Moon | 140.9094 |',
      ])
        expect(text, `${site}: ${m}`).toContain(m);
    }
    expect(out.content, 'the copy as a whole').not.toContain('[phone]');
    expect(mcpText(mcp), 'MCP as a whole').not.toContain('[phone]');
    await configure(CASES[0] as Case);
  });
});

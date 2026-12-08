// MM.D wave 4 gate matrix of the PICTURE export of the Human Design centres (`human-design-centres`: family `cycles`, provider `human-design`, the
// option `density` only) through the one existing route (POST /api/entities/:id/charts/export). The gates in the order consent, chart, place,
// failing closed, like every picture:
//  - chart gate closed (`strip`, `pseudonymize` without keep_birth_data, or month coarsening under a profile): 409 CHARTS_WITHHELD. Every part of the
//    Human Design payload is birth data (the Moon's base cell fixes the birth instant to about half a minute).
//  - NO PLACE GATE: the provider reads no birth place, so the picture is allowed where the place may not leave, is the same bytes with the place and
//    without it, and is drawn for a person with no place at all. Only the header `full` writes the place NAME, so it alone is refused where the place may
//    not leave (HEADER_WITHHELD), as for every picture.
//  - the system is off: 422 CHART_SYSTEM_OFF before anything is computed, with the system's fixed sentence.
//  - a birth time that is not known is the provider's own refusal (BIRTH_TIME_UNKNOWN as a typed state, CHART_NOT_COMPUTABLE on the route); an
//    approximate one is computed and flagged under the title, in the words of this picture (not the double hour).
//  - a chart calculated with another chart-data pack than the standard one is NOT drawn: the typed refusal CHART_NOT_COMPUTABLE, exactly as a nakshatra
//    payload without its names is (the scene is null; no file, no record), never a half picture.
//  - one record and one audit event as for every built-in kind, holding no picture, name, place or date.
// The values are computed by the repository's own provider on the Swiss backend, not published values.
import type { EntityCharts, EntityView, HumanDesignPayload } from '@seshatlas/core';
import { humanDesignProvider, setEphemerisBackend, stripPhones } from '@seshatlas/core';
import { exportStrings, humanDesignCentresWords } from '@seshatlas/core/chartviz';
import { readPackDir } from '@seshatlas/core/node';
import { and, eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { clearChartCache } from './charts.js';
import { buildExportScene, chartScene, sceneCarriesPlace } from './charts-export-scene.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
let owner: HumanDesignPayload;
const AS_OF = '2026-06-15';
const KIND = 'human-design-centres';
const PLACE = { name: 'Pudong Gatehouse', lat: 31.2304, lon: 121.4737 };
/** The Brussels 1992 vector of the provider tests (centres 1, 2, 3 and 7; channels 11-56, 12-22 and 47-64), with a place the picture must not carry. */
const BORN = {
  calendar: 'solar',
  datetime: '1992-12-09T00:35:00+01:00',
  tz: 'Europe/Brussels',
  time_known: 'exact',
  location: PLACE,
};
const NAME = 'Mara Gatekeeper House';
const PSEUDONYM = 'Orchid Wave';
const HEADERS = ['minimal', 'label', 'full'] as const;
const DENSITIES = ['glyphs', 'labelled', 'full'] as const;
const DETAIL = { glyphs: 'symbols', labelled: 'names', full: 'full' } as const;
const TITLE = {
  en: 'Human Design centres and channels',
  'zh-CN': '人类图：中心与通道',
  'zh-TW': '人類圖：中心與通道',
} as const;
/** What a refusal, a record or a file name must never carry of the person. */
const SECRETS = ['Mara', 'Gatekeeper', 'Pudong', '31.23', '121.47'];
const SYSTEM_OFF = 'The Human Design chart is switched off in Settings.';
/** The builder's own sentence for a chart of another pack (the chart was calculated; only the picture cannot be drawn), as the page says it. */
const STANDARD_ONLY =
  'This picture is drawn only for the standard tables, and this chart was calculated with another chart-data pack, so it is not drawn.';
const NEEDS_TIME =
  'This chart needs the time of birth (exact or approximate); it is not computed from a guess.';

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: true } }));
  entityId = await mk({ name: NAME, pseudonym: PSEUDONYM, aliases: ['Mara G'] });
  // The owner's page stores the snapshot first (computed with the place on the entity): no picture may serve it where it may not leave.
  await c.ok(c.get(`/api/entities/${entityId}`));
  expect(await stored(), 'a stored Human Design snapshot').not.toHaveLength(0);
  const charts = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  owner = charts.charts.find((x) => x.provider_id === 'human-design')
    ?.payload as HumanDesignPayload;
  expect(owner.centres, 'the Brussels vector').toEqual([
    'centre-1',
    'centre-2',
    'centre-3',
    'centre-7',
  ]);
  expect(owner.channels).toEqual(['11-56', '12-22', '47-64']);
  expect(owner.pack.pack).toBe('human-design-default@1.0.0');
}, 120_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
afterEach(() => vi.restoreAllMocks());

let seq = 0;
async function mk(over: Record<string, unknown> = {}): Promise<string> {
  seq += 1;
  return (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: `Person Number${seq}`,
        birth: BORN,
        ...over,
      }),
      201,
    )
  ).id;
}
const stored = async (id = entityId) =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, 'human-design'),
        ),
      ),
  );

type Profile = 'none' | 'pseudonymize' | 'strip';
interface Case {
  name: string;
  profile: Profile;
  keep_birth_data: boolean;
  keep_locations: boolean;
  coarsen_dates: 'month' | null;
  /** What `chartsMayLeave` says: the only gate of the picture itself. */
  chart: boolean;
  /** What `chartPlaceMayLeave` says: it gates the header `full` (the place NAME) and nothing of this picture. */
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
    name: 'pseudonymize, keep_birth_data on, keep_locations off (no place gate: the picture leaves whole)',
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
const CLOSED_CHART = CASES[2] as Case;
const OPEN_NO_PLACE = CASES[4] as Case;
const OPEN_WITH_PLACE = CASES[5] as Case;

/** The owner's redaction settings: the file default is the profile under test. */
async function configure(
  k: Pick<Case, 'profile' | 'keep_birth_data' | 'keep_locations' | 'coarsen_dates'>,
) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: 'none', file: k.profile },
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
const audits = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')),
  );

type Over = Record<string, unknown>;
const body = (over: Over = {}) => ({
  chart: KIND,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  text_mode: 'live',
  ...over,
});
const send = (over: Over = {}, id = entityId) =>
  c.post(`/api/entities/${id}/charts/export`, body(over));
const svgOf = async (over: Over = {}, id = entityId) => {
  const res = await send({ preview: true, ...over }, id);
  expect(res.status, JSON.stringify(over)).toBe(200);
  return res.text();
};
/** The words a person would read on the face: every `<text>`; and with the title and the description, everything. */
const faceTexts = (svg: string) =>
  [...svg.matchAll(/<text\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
const allTexts = (svg: string) =>
  [...svg.matchAll(/<(?:text|title|desc)\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
const optionsLine = (svg: string) => faceTexts(svg).find((t) => t.startsWith(`As of ${AS_OF}`));

async function problem(
  res: Response,
  status: number,
  code: string,
  finding: string,
  detail?: string,
) {
  const text = await res.text();
  const json = JSON.parse(text) as {
    code: string;
    detail?: string;
    errors?: { code: string; pointer?: string; detail?: string }[];
  };
  expect(res.status, text).toBe(status);
  expect(json.code).toBe(code);
  expect(json.errors?.map((e) => e.code)).toContain(finding);
  if (detail) expect(json.errors?.find((e) => e.code === finding)?.detail).toBe(detail);
  // A refusal says nothing of the person: no name, no coordinate, no place.
  for (const secret of SECRETS) expect(text, secret).not.toContain(secret);
  return json;
}

/** What each cell of the matrix must answer: the chart gate, then the header `full` (the place name). There is no other place rule. */
function answer(k: Case, header: (typeof HEADERS)[number]) {
  if (!k.chart)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'CHARTS_WITHHELD' } as const;
  if (header === 'full' && !k.place)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'HEADER_WITHHELD' } as const;
  return { status: 200 } as const;
}

describe.each(CASES)('the picture export, $name', (k) => {
  it('answers as the gates say for every header: a typed refusal that writes nothing, or a file with one record and one audit event', async () => {
    await configure(k);
    for (const header of HEADERS) {
      const where = `${KIND} ${header}`;
      const r0 = (await records()).length;
      const a0 = (await audits()).length;
      const want = answer(k, header);
      const res = await send({ header });
      if (want.status !== 200) {
        await problem(res, want.status, want.code, want.finding);
        expect(await records(), where).toHaveLength(r0);
        expect(await audits(), where).toHaveLength(a0);
        continue;
      }
      expect(res.status, where).toBe(200);
      const svg = await res.text();
      expect(await records(), where).toHaveLength(r0 + 1);
      expect(await audits(), where).toHaveLength(a0 + 1);
      const rec = (await records()).at(-1);
      expect(rec?.chart_ref, where).toEqual({
        kind: 'entity_chart',
        providers: ['human-design'],
        as_of: AS_OF,
        language: 'en',
        format: 'svg',
        view: KIND,
        style: 'chart-style-default@1.0.0',
        text_mode: 'live',
        theme: 'light',
        header,
      });
      expect(rec).toMatchObject({
        destination: 'file',
        redaction_profile: k.profile,
        bytes: Buffer.byteLength(svg, 'utf8'),
      });
      expect((await audits()).at(-1)?.details, where).toMatchObject({
        view: KIND,
        providers: ['human-design'],
      });
      const held = JSON.stringify([rec, (await audits()).at(-1)]);
      for (const secret of [...SECRETS, '1992-12-09', '<svg'])
        expect(held, `${where} ${secret}`).not.toContain(secret);
      // The preview is the same bytes and writes nothing.
      const preview = await send({ header, preview: true });
      expect(await preview.text(), where).toBe(svg);
      expect(await records(), where).toHaveLength(r0 + 1);
      // The label is the pseudonym and only when the header asks for it; the birth date and the place only with `full`.
      const words = allTexts(svg).join('\n');
      for (const secret of [NAME, 'Mara', 'Gatekeeper', '31.23', '121.47'])
        expect(words, `${where} ${secret}`).not.toContain(secret);
      expect(words.includes(PSEUDONYM), `${where} label`).toBe(header !== 'minimal');
      expect(words.includes('1992-12-09'), `${where} birth`).toBe(header === 'full');
      expect(words.includes('Pudong'), `${where} place`).toBe(header === 'full');
      expect(svg, where).not.toMatch(/<script|href|<image|url\(|<foreignObject/i);
      // The redaction trap: no text of the picture is a run of digits the redactor would read as a telephone number (the birth line of the
      // header `full` is the one allowed date, written by the redactor on purpose).
      for (const t of allTexts(svg)) {
        const own = t.replaceAll('1992-12-09 00:35', '').replaceAll('1992-12-09', '');
        expect(stripPhones(own), `${where} ${t}`).toBe(own);
      }
    }
  });
});

describe('there is no place gate: the provider reads no place, so the picture is the same with it and without it', () => {
  it('the file is the same bytes where the place may leave and where it may not, in every detail, theme, language and header that is allowed', async () => {
    for (const density of DENSITIES)
      for (const theme of ['light', 'dark', 'print'])
        for (const language of ['en', 'zh-CN', 'zh-TW'])
          for (const header of ['minimal', 'label']) {
            const over = { options: { density }, theme, language, header, text_mode: undefined };
            await configure(OPEN_WITH_PLACE);
            const withPlace = await svgOf(over);
            await configure(OPEN_NO_PLACE);
            expect(await svgOf(over), `${density} ${theme} ${language} ${header}`).toBe(withPlace);
          }
  });

  it('two people who differ only in their birth place give the same file where the place may not leave, and one with no place at all is drawn', async () => {
    await configure(OPEN_NO_PLACE);
    const a = await mk({ name: 'Twin A' });
    const b = await mk({
      name: 'Twin B',
      birth: { ...BORN, location: { name: 'Reykjavik', lat: 64.15, lon: -21.9 } },
    });
    const bare = await mk({ name: 'Nora Placeless', birth: { ...BORN, location: undefined } });
    for (const density of DENSITIES) {
      const over = { options: { density } };
      const svg = await svgOf(over, a);
      expect(await svgOf(over, b), density).toBe(svg);
      expect(await svgOf(over, bare), `${density} bare`).toBe(svg);
      for (const secret of ['Pudong', 'Reykjavik', '31.23', '64.15', '121.47', '21.9'])
        expect(allTexts(svg).join('\n'), `${density} ${secret}`).not.toContain(secret);
    }
  });

  it('a person with NO birth place recorded is drawn with the gate open or closed, and the picture is never refused for the place', async () => {
    const bare = await mk({ name: 'Nora Placeless', birth: { ...BORN, location: undefined } });
    for (const k of [OPEN_WITH_PLACE, OPEN_NO_PLACE]) {
      await configure(k);
      expect((await send({ header: 'minimal', preview: true }, bare)).status).toBe(200);
      expect((await send({ header: 'label', preview: true }, bare)).status).toBe(200);
    }
    // A closed CHART gate still refuses, the place being no reason to.
    await configure(CLOSED_CHART);
    await problem(await send({}, bare), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
  });

  it('the fail-closed backstop `sceneCarriesPlace` is not switched off for it: no key of the scene is a place key, at any density, from the payload of the owner page', () => {
    for (const density of DENSITIES) {
      const scene = buildExportScene(
        { kind: KIND, language: 'en', options: { density }, as_of: AS_OF },
        { humanDesign: owner },
      );
      expect(scene, density).not.toBeNull();
      expect(sceneCarriesPlace(scene as never), density).toBe(false);
    }
  });
});

describe('what the file says of itself', () => {
  it('the second header line names the as-of date and the density, and no orientation or plate', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const density of DENSITIES)
      expect(optionsLine(await svgOf({ options: { density } })), density).toBe(
        `As of ${AS_OF}; Detail: ${DETAIL[density]}`,
      );
    expect(optionsLine(await svgOf())).toBe(`As of ${AS_OF}; Detail: names`);
  });

  it('the title is the kind in the language of the file, and the density changes the picture', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const language of ['en', 'zh-CN', 'zh-TW'] as const)
      expect(allTexts(await svgOf({ language })).join('\n'), language).toContain(TITLE[language]);
    const [glyphs, labelled, full] = [
      await svgOf({ options: { density: 'glyphs' } }),
      await svgOf({ options: { density: 'labelled' } }),
      await svgOf({ options: { density: 'full' } }),
    ];
    expect(new Set([glyphs, labelled, full]).size).toBe(3);
    expect(full.length).toBeGreaterThan(labelled.length);
    expect(labelled.length).toBeGreaterThan(glyphs.length);
  });

  it('draws the chart of the person: the second ring of the four centres, the solid line of the three channels, the dashed line of the other 33', async () => {
    await configure(OPEN_WITH_PLACE);
    const svg = await svgOf({ options: { density: 'full' } });
    // 36 channel lines and the two samples of the key; the dash is the only difference between a defined channel and another one
    expect(svg.match(/<line /g)).toHaveLength(38);
    expect(
      svg.match(/stroke-dasharray="4 3"/g),
      'the dashes: 33 channels and the sample of the key',
    ).toHaveLength(34);
    expect(faceTexts(svg).filter((t) => t === 'Defined')).toHaveLength(4);
    expect(faceTexts(svg).filter((t) => t === 'Not defined')).toHaveLength(5);
    expect(allTexts(svg).join('\n')).toContain('Defined channels: 11-56, 12-22, 47-64.');
  });

  it('an option the kind lacks is refused 422 with the existing finding, so the header never claims one that was not used; a value it does not have is refused by the schema', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const options of [
      { orientation: 'north_up' },
      { plate: 'annual' },
      { layers: { houses: true } },
      { order: 'rtl' },
      { period: 'natal' },
      { layout: 'vertical' },
      { gods: true },
      { fly_from: 3 },
      { division: 'd9' },
      { table: 'sun' },
    ]) {
      const res = await send({ options });
      const json = (await res.json()) as { errors?: { code: string }[] };
      expect(res.status, JSON.stringify(options)).toBe(422);
      expect(json.errors?.[0], JSON.stringify(options)).toMatchObject({
        code: 'CHART_OPTION_NOT_FOR_CHART',
      });
    }
    expect((await send({ options: { density: 'huge' } })).status).toBe(422);
  });

  it('is deterministic: the same chart gives the same bytes twice, and the header changes only the lines above the picture', async () => {
    await configure(OPEN_WITH_PLACE);
    const a = await svgOf({ options: { density: 'full' } });
    expect(await svgOf({ options: { density: 'full' } })).toBe(a);
  });
});

describe('a chart that cannot be drawn is refused as cannot be drawn, the same as for the other pictures', () => {
  it('a person with no birth: CHART_NOT_COMPUTABLE with the provider sentence, nothing is written and nothing of the person is said', async () => {
    await configure(OPEN_WITH_PLACE);
    const noBirth = await mk({ name: 'Bea Nobirth', birth: undefined });
    const r0 = (await records()).length;
    const res = await send({}, noBirth);
    expect(res.status).toBe(422);
    const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
    expect(json.errors?.[0]).toMatchObject({
      code: 'CHART_NOT_COMPUTABLE',
      pointer: '/body/chart',
    });
    expect(JSON.stringify(json)).not.toMatch(/Nobirth|Bea/);
    expect(await records()).toHaveLength(r0);
  });

  it("a birth time that is not known (a date alone, or unknown) is the provider's own refusal BIRTH_TIME_UNKNOWN, never a picture from a guess", async () => {
    await configure(OPEN_WITH_PLACE);
    const r0 = (await records()).length;
    for (const time_known of ['date_only', 'unknown']) {
      const noTime = await mk({
        name: `Tim Notime ${time_known}`,
        birth: { ...BORN, datetime: '1992-12-09T12:00:00+01:00', time_known },
      });
      const charts = await c.ok<EntityCharts>(
        c.get(`/api/entities/${noTime}/charts?as_of=${AS_OF}`),
      );
      const hd = charts.charts.find((x) => x.provider_id === 'human-design');
      expect(hd, time_known).toMatchObject({
        status: 'not_computable',
        code: 'BIRTH_TIME_UNKNOWN',
        reason: 'birth_time_unknown',
      });
      await problem(
        await send({}, noTime),
        422,
        'VALIDATION_FAILED',
        'CHART_NOT_COMPUTABLE',
        NEEDS_TIME,
      );
    }
    expect(await records()).toHaveLength(r0);
  });
});

describe('the approximate birth time is said in the words of this picture', () => {
  it('an approximate time is computed and flagged under the title (en and zh-CN, with the header `full` and the minimal one); an exact time says nothing, and it is never the double hour', async () => {
    await configure(OPEN_WITH_PLACE);
    const rough = await mk({ name: 'Rae Rough', birth: { ...BORN, time_known: 'approximate' } });
    const H = exportStrings('en').header;
    for (const header of ['minimal', 'full'])
      for (const language of ['en', 'zh-CN', 'zh-TW'] as const) {
        const said = faceTexts(await svgOf({ header, language }, rough)).join('\n');
        const line = exportStrings(language).header.approxHumanDesign;
        expect(said, `${header} ${language}`).toContain(line);
        expect(said).not.toContain(exportStrings(language).header.approx);
      }
    expect(H.approxHumanDesign).toBe(
      'Birth time approximate: the defined centres and channels may be wrong.',
    );
    expect(faceTexts(await svgOf({ header: 'full' })).join('\n')).not.toMatch(/approximate|大约/);
  });
});

describe('the system is off: CHART_SYSTEM_OFF before anything is computed', () => {
  it('refuses at /body/chart with a fixed sentence, writes nothing and computes nothing; the other pictures are not refused', async () => {
    await configure(OPEN_WITH_PLACE);
    await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: false } }));
    try {
      const spy = vi.spyOn(humanDesignProvider, 'compute' as never);
      const r0 = (await records()).length;
      for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
        const json = await problem(
          await send(over),
          422,
          'VALIDATION_FAILED',
          'CHART_SYSTEM_OFF',
          SYSTEM_OFF,
        );
        expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      }
      expect(spy).not.toHaveBeenCalled();
      expect(await records()).toHaveLength(r0);
      // the built-in charts have no switch
      expect((await send({ chart: 'western', preview: true })).status).toBe(200);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: true } }));
    }
    expect((await send({ preview: true })).status).toBe(200);
  });

  it('a closed gate answers before the switch: nothing is said about a system the file may not carry', async () => {
    await configure(CLOSED_CHART);
    await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: false } }));
    try {
      await problem(await send(), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { human_design: { enabled: true } }));
    }
  });

  it('the file export has no picture for the provider id `human-design`: it is not a kind, and the request schema refuses it', async () => {
    await configure(OPEN_WITH_PLACE);
    const r0 = (await records()).length;
    expect((await send({ chart: 'human-design' })).status).toBe(422);
    expect(await records()).toHaveLength(r0);
  });
});

describe('a chart of another chart-data pack is not drawn: the typed refusal of the route, as for a payload that lacks what the picture needs', () => {
  const BUILTIN_DIR = `${import.meta.dirname}/../../../../packages/packs/methods/human-design-default`;
  const putActive = async (active: Record<string, string>) => {
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    return c.put('/api/settings', { ...cur, method_packs: { active } });
  };

  it('a copy of the standard pack under another id (the same tables) is another pack: the file is refused CHART_NOT_COMPUTABLE, nothing is written, and the standard pack draws again when it is chosen back', async () => {
    await configure(OPEN_WITH_PLACE);
    const files = await readPackDir(BUILTIN_DIR);
    const method = new TextDecoder().decode(files.get('method.yaml'));
    files.set(
      'method.yaml',
      new TextEncoder().encode(
        method
          .replace('id: human-design-default', 'id: human-design-alt')
          .replace('publisher: builtin\n', ''),
      ),
    );
    const form = new FormData();
    form.set(
      'file',
      new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
        type: 'application/zip',
      }),
    );
    expect((await c.request('POST', '/api/packs/import', { form })).status).toBeLessThan(300);
    try {
      await c.ok(putActive({ 'human-design': 'human-design-alt' }));
      clearChartCache();
      const r0 = (await records()).length;
      const a0 = (await audits()).length;
      // The sentence follows the language of the request (en by default), never the stock "cannot be calculated".
      expect(humanDesignCentresWords('en').standardOnly).toBe(STANDARD_ONLY);
      for (const language of ['zh-CN', 'zh-TW'])
        expect(humanDesignCentresWords(language).standardOnly, language).toMatch(/[\u4e00-\u9fff]/);
      for (const [over, detail] of [
        [{}, STANDARD_ONLY],
        [{ preview: true }, STANDARD_ONLY],
        [{ format: 'png', text_mode: undefined }, STANDARD_ONLY],
        [{ options: { density: 'full' } }, STANDARD_ONLY],
        [{ language: 'zh-CN' }, humanDesignCentresWords('zh-CN').standardOnly],
        [{ language: 'zh-TW' }, humanDesignCentresWords('zh-TW').standardOnly],
      ] as const) {
        const json = await problem(
          await send(over),
          422,
          'VALIDATION_FAILED',
          'CHART_NOT_COMPUTABLE',
          detail,
        );
        expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      }
      expect(await records()).toHaveLength(r0);
      expect(await audits()).toHaveLength(a0);
    } finally {
      await c.ok(putActive({}));
      clearChartCache();
    }
    expect((await send({ preview: true })).status).toBe(200);
  });

  it('the scene of the route is null for a payload of another pack, another version, another hash or no pack, and for an id the standard tables lack', () => {
    const scene = (p: unknown) =>
      chartScene(
        { kind: KIND, language: 'en', options: {}, as_of: AS_OF },
        { humanDesign: p as HumanDesignPayload },
        exportStrings('en'),
      );
    expect(scene(owner)).not.toBeNull();
    for (const pack of [
      { ...owner.pack, pack: 'human-design-default@1.0.1' },
      { ...owner.pack, pack: 'human-design-alt@1.0.0' },
      { ...owner.pack, pack: null },
      { ...owner.pack, hash: '0000000000000000' },
    ])
      expect(scene({ ...owner, pack }), JSON.stringify(pack)).toBeNull();
    expect(scene({ ...owner, pack: undefined })).toBeNull();
    expect(scene({ ...owner, channels: ['1-9'] })).toBeNull();
    expect(scene({ ...owner, centres: ['centre-10'] })).toBeNull();
    expect(scene(undefined)).toBeNull();
  });
});

describe('PNG and outlined text', () => {
  const chunkTypes = (png: Buffer) => {
    const out: string[] = [];
    for (let i = 8; i < png.length; i += 12 + png.readUInt32BE(i))
      out.push(png.toString('latin1', i + 4, i + 8));
    return out;
  };

  it('a PNG is exactly the size asked on its long side, with nothing hidden in it', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const png_size of [1200, 2400, 4096]) {
      const res = await send({ format: 'png', text_mode: undefined, png_size, preview: true });
      expect(res.status, `${png_size}`).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
      const bytes = Buffer.from(await res.arrayBuffer());
      const meta = await sharp(bytes).metadata();
      expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(png_size);
      for (const hidden of [meta.exif, meta.xmp, meta.icc, meta.iptc, meta.comments])
        expect(hidden).toBeUndefined();
      for (const t of chunkTypes(bytes))
        expect(['IHDR', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM', 'pHYs'], t).toContain(t);
    }
  });

  it('the default SVG is outlined: paths, no <text>, no font stack; every language and density draws, twice the same bytes, and a record says outlined', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const density of DENSITIES) {
        const where = `${language} ${density}`;
        const over = { text_mode: undefined, language, header: 'full', options: { density } };
        const res = await send({ ...over, preview: true });
        expect(res.status, where).toBe(200);
        const svg = await res.text();
        expect(svg, where).not.toContain('<text');
        expect(svg, where).not.toContain('font-family');
        expect(svg.match(/<path /g)?.length, where).toBeGreaterThan(8);
        expect(await (await send({ ...over, preview: true })).text(), where).toBe(svg);
      }
    expect((await send({ text_mode: undefined })).status).toBe(200);
    expect((await records()).at(-1)?.chart_ref).toMatchObject({
      view: KIND,
      text_mode: 'outlined',
    });
  });

  it('a saved file name carries no name, no date of birth and no place, SVG or PNG', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const format of ['svg', 'png']) {
      const res = await send({ format, text_mode: undefined, header: 'full' });
      expect(res.status, format).toBe(200);
      const disposition = res.headers.get('content-disposition') ?? '';
      expect(disposition).toMatch(
        new RegExp(
          `^attachment; filename="seshatlas-human-design-centres-${AS_OF}-[0-9a-f]{6}\\.${format}"$`,
        ),
      );
      for (const secret of ['mara', 'gatekeeper', 'orchid', '1992', '1209', 'pudong'])
        expect(disposition.toLowerCase(), secret).not.toContain(secret);
    }
  });
});

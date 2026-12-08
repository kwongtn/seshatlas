// MM.D wave 2 gate matrix of the PICTURE export of four more kinds through the one existing route (POST /api/entities/:id/charts/export):
// `vedic-dasha` and `vedic-nakshatra` (style family `vedic`, provider `vedic`), `numerology-pinnacles` (family `cycles`, provider
// `numerology`) and `hebrew-year` (family `cycles`, provider `hebrew`). docs/handoffs/mm-diagrams-status.md 3.3 to 3.5. The gates in the
// order consent, chart, place, failing closed, like every picture:
//  - chart gate closed (`strip`, `pseudonymize` without keep_birth_data, or month coarsening under a profile): 409 CHARTS_WITHHELD.
//  - the header `full` writes the place NAME: 409 HEADER_WITHHELD where the place may not leave.
//  - the dasha, the nakshatra ring and the pinnacles read NO place field: the same bytes with the place and without it; the Hebrew year
//    is place-gated only under `sunset` (its date and Omer day are then the typed state `place_withheld`, never the stored date, never the
//    midnight one). The key-based backstop `sceneCarriesPlace` still applies to all four (no exemption for the family `cycles`).
//  - the numerology pinnacles read the date-derived fields only: a typed spelling (name-derived) reaches nowhere in the file.
//  - a snapshot stored before rounds R-5a2 and R-3b3 is "current" by version and input hash but has no 27 nakshatra names and no list of
//    months: the file is made from a chart computed afresh (never from the stale one, never with unnamed parts).
//  - the system is off: 422 CHART_SYSTEM_OFF before anything is computed.
// The values are computed by the repository's own providers, not published values.
import type {
  EntityCharts,
  EntityView,
  HebrewPayload,
  NumerologyPayload,
  VedicPayload,
} from '@seshatlas/core';
import {
  hebrewProvider,
  numerologyProvider,
  setEphemerisBackend,
  stripPhones,
  vedicProvider,
} from '@seshatlas/core';
import { vedicNakshatraWords } from '@seshatlas/core/chartviz';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords, settings } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { clearChartCache } from './charts.js';
import * as exportScene from './charts-export-scene.js';
import { buildExportScene, sceneCarriesPlace } from './charts-export-scene.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
const AS_OF = '2026-06-15';
const PLACE = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
/** After the sunset of Kuala Lumpur (about 19:10) on a day of the Omer count: the sunset date is the next day's. */
const BORN = {
  calendar: 'solar',
  datetime: '1987-04-23T21:10:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: PLACE,
};
const NAME = 'Mara Gatekeeper';
const PSEUDONYM = 'Orchid Wave';
/** Typed on the entity (`spellings`), never its `name`: numerology reads it for the numbers of the name and the picture must not. */
const LATIN = 'Zephyrine Quillfeather';
const KINDS = ['vedic-dasha', 'vedic-nakshatra', 'numerology-pinnacles', 'hebrew-year'] as const;
type Kind = (typeof KINDS)[number];
const PROVIDER: Record<Kind, string> = {
  'vedic-dasha': 'vedic',
  'vedic-nakshatra': 'vedic',
  'numerology-pinnacles': 'numerology',
  'hebrew-year': 'hebrew',
};
const FAMILY: Record<Kind, 'vedic' | 'cycles'> = {
  'vedic-dasha': 'vedic',
  'vedic-nakshatra': 'vedic',
  'numerology-pinnacles': 'cycles',
  'hebrew-year': 'cycles',
};
const TITLE: Record<string, Record<Kind, string>> = {
  en: {
    'vedic-dasha': 'Vedic dasha periods',
    'vedic-nakshatra': 'Vedic nakshatra ring',
    'numerology-pinnacles': 'Numerology pinnacles and challenges',
    'hebrew-year': 'Hebrew year and Omer count',
  },
  'zh-CN': {
    'vedic-dasha': '吠陀 Dasha 周期',
    'vedic-nakshatra': '吠陀 Nakshatra 环',
    'numerology-pinnacles': '数字命理：巅峰数与挑战数',
    'hebrew-year': '希伯来历年与俄梅珥计数',
  },
  'zh-TW': {
    'vedic-dasha': '吠陀 Dasha 周期',
    'vedic-nakshatra': '吠陀 Nakshatra 環',
    'numerology-pinnacles': '數字命理：巔峰數與挑戰數',
    'hebrew-year': '希伯來曆年與俄梅珥計數',
  },
};
const SYSTEM_NAME: Record<string, string> = {
  vedic: 'Vedic chart',
  numerology: 'Numerology chart',
  hebrew: 'Hebrew chart',
};
const HEADERS = ['minimal', 'label', 'full'] as const;
type Header = (typeof HEADERS)[number];
const DENSITIES = ['glyphs', 'labelled', 'full'] as const;
const DETAIL = { glyphs: 'symbols', labelled: 'names', full: 'full' } as const;
/** What a refusal, a record or a file name must never carry of the person. */
const SECRETS = ['Mara', 'Gatekeeper', 'Zephyrine', 'Quillfeather', 'Kuala', '3.139', '101.68'];
const NOT_SHOWN = 'Not shown: the date turns at sunset';

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', {
      vedic: { enabled: true },
      numerology: { enabled: true },
      hebrew: { enabled: true },
    }),
  );
  entityId = await mk({ name: NAME, pseudonym: PSEUDONYM, spellings: { latin: LATIN } });
  // The owner's page stores the snapshots first (computed WITH the place): no picture may serve one where the place may not leave.
  await c.ok(c.get(`/api/entities/${entityId}`));
  expect(await stored('vedic'), 'a stored vedic snapshot').toHaveLength(1);
  expect(await stored('hebrew'), 'a stored hebrew snapshot').toHaveLength(1);
  expect(await stored('numerology'), 'a stored numerology snapshot').toHaveLength(1);
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
afterEach(() => vi.restoreAllMocks());

let seq = 0;
/** A person with the birth of the probe (any field may be overridden); returns the id. */
async function mk(over: Record<string, unknown> = {}): Promise<string> {
  seq += 1;
  return (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: `Person Number${seq}`,
        gender: 'female',
        birth: BORN,
        ...over,
      }),
      201,
    )
  ).id;
}
const stored = async (provider: string, id = entityId) =>
  await s.ctx.db.rows(
    s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, id),
          eq(contextSnapshots.provider_id, provider),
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
  /** What `chartPlaceMayLeave` says: it gates the header `full` (the place NAME) and, under `sunset`, the Hebrew date. */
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
const setDay = (day_begins: 'midnight' | 'sunset') =>
  c.ok(c.patch('/api/settings/charts', { hebrew: { day_begins } }));

const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const audits = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')),
  );

type Over = Record<string, unknown>;
/** No `as_of`: the picture is made for today, which is the day the snapshots of the owner page were stored for, so a stored one is "current". */
const TODAY: Over = { as_of: undefined };
const body = (chart: Kind, over: Over = {}) => ({
  chart,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  text_mode: 'live',
  ...over,
});
const send = (chart: Kind, over: Over = {}, id = entityId) =>
  c.post(`/api/entities/${id}/charts/export`, body(chart, over));
const svgOf = async (chart: Kind, over: Over = {}, id = entityId) => {
  const res = await send(chart, { preview: true, ...over }, id);
  expect(res.status, `${chart} ${JSON.stringify(over)}`).toBe(200);
  return res.text();
};

/** The words a person would read on the face: every `<text>`; and with the title and the description, everything. */
const faceTexts = (svg: string) =>
  [...svg.matchAll(/<text\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
const allTexts = (svg: string) =>
  [...svg.matchAll(/<(?:text|title|desc)\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
/** The second header line: the as-of date and the options the picture really used. */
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
  // A refusal says nothing of the person: no name, no spelling, no coordinate, no place.
  for (const secret of SECRETS) expect(text, secret).not.toContain(secret);
  return json;
}

/** What each cell of the matrix must answer: the chart gate, then the header `full` (the place name). Never a place refusal of the picture. */
function answer(k: Case, header: Header) {
  if (!k.chart)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'CHARTS_WITHHELD' } as const;
  if (header === 'full' && !k.place)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'HEADER_WITHHELD' } as const;
  return { status: 200 } as const;
}

describe.each(CASES)('the picture export, $name', (k) => {
  for (const kind of KINDS)
    describe(kind, () => {
      it('answers as the gates say for every header: a typed refusal that writes nothing, or a file with one record', async () => {
        await configure(k);
        for (const header of HEADERS) {
          const where = `${kind} ${header}`;
          const r0 = (await records()).length;
          const a0 = (await audits()).length;
          const want = answer(k, header);
          const res = await send(kind, { header });
          if (want.status !== 200) {
            await problem(res, want.status, want.code, want.finding);
            expect(await records(), where).toHaveLength(r0);
            expect(await audits(), where).toHaveLength(a0);
            continue;
          }
          expect(res.status, where).toBe(200);
          const svg = await res.text();
          // One record and one audit line, with the view, and none of the picture, the name, the spelling, the date or the place.
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          const rec = (await records()).at(-1);
          expect(rec?.chart_ref, where).toEqual({
            kind: 'entity_chart',
            providers: [PROVIDER[kind]],
            as_of: AS_OF,
            language: 'en',
            format: 'svg',
            view: kind,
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
            view: kind,
            providers: [PROVIDER[kind]],
          });
          const held = JSON.stringify([rec, (await audits()).at(-1)]);
          for (const secret of [...SECRETS, '1987-04-23', '<svg'])
            expect(held, `${where} ${secret}`).not.toContain(secret);
          // The preview is the same bytes and writes nothing.
          const preview = await send(kind, { header, preview: true });
          expect(await preview.text(), where).toBe(svg);
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          // The file never carries the name or the spelling; the label is the pseudonym and only when the header asks for it; the birth
          // date and the place only with `full`.
          const words = allTexts(svg).join('\n');
          for (const secret of [NAME, 'Mara', 'Gatekeeper', LATIN, 'Zephyrine', '3.139', '101.68'])
            expect(words, `${where} ${secret}`).not.toContain(secret);
          expect(words.includes(PSEUDONYM), `${where} label`).toBe(header !== 'minimal');
          expect(words.includes('1987-04-23'), `${where} birth`).toBe(header === 'full');
          expect(words.includes('Kuala'), `${where} place`).toBe(header === 'full');
          expect(svg, where).not.toMatch(/<script|href|<image|url\(|<foreignObject/i);
          // The redaction trap: no text of the picture is a run of digits the redactor would read as a telephone number (the birth
          // line of the header `full` is the one allowed date, written by the redactor on purpose).
          for (const t of allTexts(svg)) {
            const own = t.replaceAll('1987-04-23 21:10', '').replaceAll('1987-04-23', '');
            expect(stripPhones(own), `${where} ${t}`).toBe(own);
          }
        }
      });
    });
});

describe('what the file says of itself', () => {
  it('the second header line names the as-of date and the density, and nothing the kind does not have', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const density of DENSITIES)
        expect(optionsLine(await svgOf(kind, { options: { density } })), `${kind} ${density}`).toBe(
          `As of ${AS_OF}; Detail: ${DETAIL[density]}`,
        );
    // The default is the labelled detail.
    for (const kind of KINDS)
      expect(optionsLine(await svgOf(kind)), kind).toBe(`As of ${AS_OF}; Detail: names`);
  });

  it('the title is the kind in the language of the file, and the density changes the picture', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const kind of KINDS) {
        const svg = await svgOf(kind, { language });
        expect(allTexts(svg).join('\n'), `${language} ${kind}`).toContain(
          TITLE[language]?.[kind] ?? 'missing',
        );
      }
    for (const kind of KINDS) {
      const [glyphs, full] = [
        await svgOf(kind, { options: { density: 'glyphs' } }),
        await svgOf(kind, { options: { density: 'full' } }),
      ];
      expect(full, kind).not.toBe(glyphs);
      expect(full.length, kind).toBeGreaterThan(glyphs.length);
    }
  });

  it('an option the kind lacks is refused 422 with the existing finding, so the header never claims one that was not used; its own density is accepted', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS) {
      for (const options of [
        { orientation: 'north_up' },
        { plate: 'annual' },
        { layers: { houses: true } },
        { order: 'rtl' },
        { period: 'natal' },
        { layout: 'vertical' },
        { gods: true },
        { fly_from: 3 },
      ]) {
        const res = await send(kind, { options });
        const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
        expect(res.status, `${kind} ${JSON.stringify(options)}`).toBe(422);
        expect(json.errors?.[0], `${kind} ${JSON.stringify(options)}`).toMatchObject({
          code: 'CHART_OPTION_NOT_FOR_CHART',
        });
      }
      // A value the option does not have is refused by the schema.
      expect((await send(kind, { options: { density: 'huge' } })).status, kind).toBe(422);
      for (const density of DENSITIES)
        expect((await send(kind, { options: { density }, preview: true })).status, kind).toBe(200);
    }
  });
});

describe('a chart that has no picture to draw is refused as cannot be drawn, the same as for the other pictures', () => {
  it('a person with no birth has none of the four, and nothing of the person is said', async () => {
    await configure(OPEN_WITH_PLACE);
    const noBirth = await mk({ name: 'Bea Nobirth', birth: undefined });
    const r0 = (await records()).length;
    for (const kind of KINDS) {
      const res = await send(kind, {}, noBirth);
      expect(res.status, kind).toBe(422);
      const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
      expect(json.errors?.[0], kind).toMatchObject({
        code: 'CHART_NOT_COMPUTABLE',
        pointer: '/body/chart',
      });
      expect(JSON.stringify(json), kind).not.toMatch(/Nobirth|Bea/);
    }
    expect(await records()).toHaveLength(r0);
  });

  it("a Hebrew date that turns at sunset with no birth time known, and one with no birth place, are the provider's own refusal, never a guessed date", async () => {
    await setDay('sunset');
    try {
      const noTime = await mk({
        name: 'Tim Notime',
        birth: { ...BORN, datetime: '1987-04-23T12:00:00+08:00', time_known: 'unknown' },
      });
      const noPlace = await mk({ name: 'Nora Noplace', birth: { ...BORN, location: undefined } });
      for (const k of [OPEN_WITH_PLACE, OPEN_NO_PLACE]) {
        await configure(k);
        const r0 = (await records()).length;
        const time = await problem(
          await send('hebrew-year', {}, noTime),
          422,
          'VALIDATION_FAILED',
          'CHART_NOT_COMPUTABLE',
          'This chart needs the time of birth (exact or approximate); it is not computed from a guess.',
        );
        expect(time.errors?.[0]?.pointer).toBe('/body/chart');
        // Without the place under the sunset rule the provider asks for it, the gate open or closed (its sentence is fixed text).
        await problem(
          await send('hebrew-year', {}, noPlace),
          422,
          'VALIDATION_FAILED',
          'CHART_NOT_COMPUTABLE',
          'The sunset needs the birth place (latitude and longitude).',
        );
        expect((await records()).length, k.name).toBe(r0);
      }
    } finally {
      await setDay('midnight');
    }
  });
});

describe('the dasha, the nakshatra ring and the pinnacles read no place: the place settings change nothing in the file', () => {
  const NO_PLACE_KINDS = ['vedic-dasha', 'vedic-nakshatra', 'numerology-pinnacles'] as const;

  it('the file is the same bytes where the place may leave and where it may not, in every detail, theme and language', async () => {
    for (const kind of NO_PLACE_KINDS)
      for (const density of DENSITIES)
        for (const theme of ['light', 'print'])
          for (const language of ['en', 'zh-CN']) {
            const over = { options: { density }, theme, language, text_mode: undefined };
            await configure(OPEN_WITH_PLACE);
            const withPlace = await svgOf(kind, over);
            await configure(OPEN_NO_PLACE);
            // The stored snapshot of the owner page holds the Ascendant and the houses; the file is made from a chart computed without them.
            expect(await svgOf(kind, over), `${kind} ${density} ${theme} ${language}`).toBe(
              withPlace,
            );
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
    for (const kind of NO_PLACE_KINDS)
      for (const density of DENSITIES) {
        const over = { options: { density } };
        const svg = await svgOf(kind, over, a);
        expect(await svgOf(kind, over, b), `${kind} ${density}`).toBe(svg);
        expect(await svgOf(kind, over, bare), `${kind} ${density} bare`).toBe(svg);
        // The coordinates are looked for in what a person reads: the digits of a bar or an outline can read like one.
        for (const secret of ['Kuala', 'Reykjavik', '3.139', '64.15', '101.68', '21.9'])
          expect(allTexts(svg).join('\n'), `${kind} ${density} ${secret}`).not.toContain(secret);
      }
    // A person with no place recorded is drawn with the gate open as well.
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS) expect((await send(kind, {}, bare)).status, kind).toBe(200);
  });

  describe('no part of the payload that is derived from the place is read (the payload of the owner page holds them all)', () => {
    let vedic: VedicPayload;
    let numerology: NumerologyPayload;
    beforeAll(async () => {
      const charts = await c.ok<EntityCharts>(
        c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`),
      );
      vedic = charts.charts.find((x) => x.provider_id === 'vedic')?.payload as VedicPayload;
      numerology = charts.charts.find((x) => x.provider_id === 'numerology')
        ?.payload as NumerologyPayload;
      expect(vedic?.lagna, 'the owner page payload has the Ascendant').toMatchObject({
        status: 'ok',
      });
      expect(numerology, 'the numerology payload').toBeDefined();
    });
    const scene = (kind: Kind, parts: object, options: Over = {}) =>
      buildExportScene({ kind, language: 'en', options, as_of: AS_OF }, parts);

    it('the dasha and the ring are made from the full payload with no key and no layer that is the place, at any density', () => {
      for (const kind of ['vedic-dasha', 'vedic-nakshatra'] as const)
        for (const density of DENSITIES) {
          const built = scene(kind, { vedic }, { density });
          expect(built, `${kind} ${density}`).not.toBeNull();
          expect(sceneCarriesPlace(built as never), `${kind} ${density}`).toBe(false);
        }
    });

    it('a payload whose Ascendant, houses, house numbers and day division are replaced by canaries gives the same scene', () => {
      const canary = { status: 'ok', sign: 'canary-sign', degrees: 77.77, house: 99 };
      const tampered = {
        ...vedic,
        lagna: canary,
        houses: canary,
        panchang: { ...vedic.panchang, day: canary, vara: canary },
        grahas: vedic.grahas.map((g) => ({ ...g, house: 99 })),
      } as unknown as VedicPayload;
      for (const kind of ['vedic-dasha', 'vedic-nakshatra'] as const)
        for (const density of DENSITIES)
          expect(scene(kind, { vedic: tampered }, { density }), `${kind} ${density}`).toEqual(
            scene(kind, { vedic }, { density }),
          );
      // The control: a field the pictures DO read changes them, so the sameness above is not a picture that reads nothing.
      const moved = {
        ...vedic,
        dasha: { ...vedic.dasha, balance: { years: 1.5, days: 547.5 } },
        grahas: vedic.grahas.map((g) => ({ ...g, longitude: (g.longitude + 40) % 360 })),
      } as unknown as VedicPayload;
      for (const kind of ['vedic-dasha', 'vedic-nakshatra'] as const)
        expect(scene(kind, { vedic: moved }), kind).not.toEqual(scene(kind, { vedic }));
    });

    it('the pinnacles read the date-derived fields only: name-derived numbers, bridges and the spelling are never read (canary)', () => {
      const canary = { number: 77, compound: 77 };
      const tampered = {
        ...numerology,
        expression: canary,
        soul_urge: canary,
        personality: canary,
        maturity: canary,
        birthday: canary,
        karmic_lessons: [9],
        bridges: [{ canary: 'zzz-canary' }],
        library: { canary: 'zzz-canary' },
      } as unknown as NumerologyPayload;
      for (const density of DENSITIES) {
        const built = scene('numerology-pinnacles', { numerology }, { density });
        expect(built, density).not.toBeNull();
        expect(
          scene('numerology-pinnacles', { numerology: tampered }, { density }),
          density,
        ).toEqual(built);
        expect(JSON.stringify(built), density).not.toContain('zzz-canary');
      }
      // The control: a date-derived field the picture DOES read changes it.
      const moved = { ...numerology, challenges: [9, 9, 9, 9] } as unknown as NumerologyPayload;
      expect(scene('numerology-pinnacles', { numerology: moved })).not.toEqual(
        scene('numerology-pinnacles', { numerology }),
      );
    });
  });

  it('the fail-closed backstop `sceneCarriesPlace` applies to all four kinds, with no exemption for the family `cycles`: a place layer or key is refused with INTERNAL where the place may not leave', async () => {
    const real = exportScene.buildExportScene;
    const leak = (extra: (scene: NonNullable<ReturnType<typeof real>>) => object) =>
      vi.spyOn(exportScene, 'buildExportScene').mockImplementation((...a) => {
        const built = real(...a);
        return built && ({ ...built, ...extra(built) } as typeof built);
      });
    const layer = (name: string, key: string) => (built: { layers: readonly object[] }) => ({
      layers: [...built.layers, { name, nodes: [{ type: 'g', key, children: [] }] }],
    });
    await configure(OPEN_NO_PLACE);
    for (const kind of KINDS)
      for (const [name, key] of [
        ['angles', 'wave2.harmless'],
        ['houses', 'wave2.harmless'],
        ['stars', 'western.houses.1'],
        ['stars', 'wave2.mark.asc'],
        ['stars', 'vedic.north.1'],
      ] as const) {
        leak(layer(name, key));
        const r0 = (await records()).length;
        const res = await send(kind);
        expect(res.status, `${kind} ${name} ${key}`).toBe(500);
        expect(((await res.json()) as { code: string }).code).toBe('INTERNAL');
        expect(await records(), `${kind} ${name} ${key}`).toHaveLength(r0);
        vi.restoreAllMocks();
      }
    // The honest pictures pass it where the place may not leave.
    for (const kind of KINDS) expect((await send(kind, { preview: true })).status, kind).toBe(200);
  });
});

describe('the Hebrew year: the provider is place-gated under `sunset`, and only then', () => {
  const owner = async () => {
    const d = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
    return d.charts.find((x) => x.provider_id === 'hebrew')?.payload as HebrewPayload;
  };
  const dateOf = (p: HebrewPayload) => p.date as { year: number; month: string; day: number };
  afterAll(() => setDay('midnight'));

  it('midnight: the place is not part of the date, so the file is the same bytes with the place and without it, and it draws the year', async () => {
    await setDay('midnight');
    await c.ok(c.get(`/api/entities/${entityId}`));
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN']) {
        const over = { options: { density }, language };
        await configure(OPEN_WITH_PLACE);
        const open = await svgOf('hebrew-year', over);
        await configure(OPEN_NO_PLACE);
        expect(await svgOf('hebrew-year', over), `${density} ${language}`).toBe(open);
        expect(faceTexts(open).some((t) => t.startsWith(NOT_SHOWN))).toBe(false);
      }
  });

  it('sunset, the place may leave: the date and the Omer day of the sunset are drawn, and they are not the midnight ones', async () => {
    await configure(OPEN_WITH_PLACE);
    await setDay('midnight');
    const midnight = dateOf(await owner());
    const midnightSvg = await svgOf('hebrew-year', { ...TODAY, options: { density: 'full' } });
    await setDay('sunset');
    const sunset = dateOf(await owner());
    const sunsetSvg = await svgOf('hebrew-year', { ...TODAY, options: { density: 'full' } });
    // The birth is after the sunset: the day is the next one, and the picture says so with the day of the date.
    expect(sunset.day).not.toBe(midnight.day);
    expect(sunsetSvg).not.toBe(midnightSvg);
    expect(faceTexts(sunsetSvg).some((t) => t.startsWith(NOT_SHOWN))).toBe(false);
    expect(faceTexts(sunsetSvg).join('\n')).toContain(String(sunset.year));
  });

  it('sunset, the place may NOT leave: the typed state, never the stored sunset date (a snapshot made with the place sits in the database first) and never the midnight one', async () => {
    await setDay('sunset');
    await configure(OPEN_WITH_PLACE);
    // The owner's page stores the snapshot of the sunset with the place: it holds the date.
    await c.ok(c.get(`/api/entities/${entityId}`));
    const row = (await stored('hebrew')).find(
      (x) => (x.payload as HebrewPayload).options.day_begins === 'sunset',
    );
    expect(row, 'a stored sunset snapshot').toBeDefined();
    const before = JSON.stringify(row?.payload);
    const date = dateOf(row?.payload as HebrewPayload);
    expect(typeof date.year).toBe('number');
    const open = await svgOf('hebrew-year', {
      ...TODAY,
      options: { density: 'full' },
      header: 'label',
    });
    expect(faceTexts(open).join('\n')).toContain(String(date.year));

    await configure(OPEN_NO_PLACE);
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN', 'zh-TW']) {
        const closed = await svgOf('hebrew-year', { ...TODAY, options: { density }, language });
        const where = `${density} ${language}`;
        const faces = faceTexts(closed);
        // The typed state is on the face, and no number of a date, a year or a count is.
        expect(
          faces.some((t) => /^(Not shown|未列出)/.test(t)),
          where,
        ).toBe(true);
        expect(faces.join('\n'), where).not.toMatch(/\b57\d\d\b/);
        expect(closed, where).not.toBe(open);
        // The picture of the same chart in the midnight convention is not what a withheld sunset date turns into either.
      }
    // Nothing was served from, or written to, the stored snapshot.
    expect(JSON.stringify((await stored('hebrew')).find((x) => x.id === row?.id)?.payload)).toBe(
      before,
    );
    // A request that was refused or made without the place did not poison the next one: the open picture is the same bytes again.
    await configure(OPEN_WITH_PLACE);
    expect(
      await svgOf('hebrew-year', { ...TODAY, options: { density: 'full' }, header: 'label' }),
    ).toBe(open);
  });

  it('sunset, the place may NOT leave, with no stored snapshot at all: the chart is computed without the place, and the export writes no snapshot', async () => {
    await setDay('sunset');
    await configure(OPEN_NO_PLACE);
    const fresh = await mk({ name: 'Fresh Sunset' });
    // Creating the person stored the snapshots (computed with the place); take them away, so the export has none to look at.
    await s.ctx.db.exec(
      s.ctx.db.delete(contextSnapshots).where(eq(contextSnapshots.owner_id, fresh)),
    );
    expect(await stored('hebrew', fresh)).toHaveLength(0);
    const svg = await svgOf('hebrew-year', {}, fresh);
    expect(faceTexts(svg).some((t) => t.startsWith(NOT_SHOWN))).toBe(true);
    expect(faceTexts(svg).join('\n')).not.toMatch(/\b57\d\d\b/);
    expect(await stored('hebrew', fresh), 'an export writes no snapshot').toHaveLength(0);
  });

  it('the picture is made from the payload computed for the file: the provider is asked for the withheld place and not for the stored one', async () => {
    await setDay('sunset');
    await configure(OPEN_NO_PLACE);
    clearChartCache();
    const compute = vi.spyOn(hebrewProvider, 'compute');
    await svgOf('hebrew-year', TODAY);
    expect(compute).toHaveBeenCalled();
    expect(compute.mock.calls.every(([, opts]) => opts.withhold_place === true)).toBe(true);
    vi.restoreAllMocks();
    await configure(OPEN_WITH_PLACE);
    clearChartCache();
    const open = vi.spyOn(hebrewProvider, 'compute');
    await svgOf('hebrew-year', TODAY);
    // With the place open the stored snapshot of the owner page is current and is used: no withheld computation is made.
    expect(open.mock.calls.some(([, opts]) => opts.withhold_place === true)).toBe(false);
  });
});

describe('a snapshot stored before rounds R-5a2 and R-3b3 is not served: the file is made from a chart computed afresh', () => {
  /** Rewrites the stored payload of a provider (the snapshot keeps its version and its input hash, so it is "current"). */
  async function rewrite(provider: string, change: (payload: Record<string, unknown>) => unknown) {
    for (const row of await stored(provider))
      await s.ctx.db.exec(
        s.ctx.db
          .update(contextSnapshots)
          .set({
            payload: change(structuredClone(row.payload) as Record<string, unknown>) as never,
          })
          .where(eq(contextSnapshots.id, row.id)),
      );
  }
  const labelsOf = (p: Record<string, unknown>) => p.labels as Record<string, unknown>;
  let nakshatraNames: string[];
  let moonName: string;
  let originals: Record<string, unknown>;
  beforeAll(async () => {
    await configure(OPEN_WITH_PLACE);
    const charts = await c.ok<EntityCharts>(
      c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`),
    );
    const vedic = charts.charts.find((x) => x.provider_id === 'vedic')?.payload as VedicPayload;
    nakshatraNames = Object.values(vedic.labels.nakshatra);
    expect(nakshatraNames).toHaveLength(27);
    const moon = vedic.grahas.find((g) => g.body === 'moon');
    moonName = vedic.labels.nakshatra[moon?.nakshatra as string] as string;
    originals = {
      vedic: (await stored('vedic'))[0]?.payload,
      hebrew: (await stored('hebrew'))[0]?.payload,
    };
  });
  afterEach(async () => {
    // Put the stored rows back as the owner page wrote them.
    await rewrite('vedic', () => structuredClone(originals.vedic));
    await rewrite('hebrew', () => structuredClone(originals.hebrew));
  });

  it('a stored Vedic payload with three nakshatra names: the ring is drawn with all of its names, from a fresh computation, and the stored row is left as it was', async () => {
    await configure(OPEN_WITH_PLACE);
    await setDay('midnight');
    const good = await svgOf('vedic-nakshatra', TODAY);
    await rewrite('vedic', (p) => ({
      ...p,
      labels: {
        ...labelsOf(p),
        nakshatra: Object.fromEntries(nakshatraNames.slice(0, 3).map((n, i) => [`k${i}`, n])),
      },
    }));
    const staleRow = JSON.stringify((await stored('vedic'))[0]?.payload);
    expect(
      Object.keys((((await stored('vedic'))[0]?.payload ?? {}) as VedicPayload).labels.nakshatra),
    ).toHaveLength(3);
    const svg = await svgOf('vedic-nakshatra', TODAY);
    expect(svg).toBe(good);
    expect(faceTexts(svg).join('\n')).toContain(moonName);
    // Nothing was written: the owner page keeps its row (it rewrites it itself).
    expect(JSON.stringify((await stored('vedic'))[0]?.payload)).toBe(staleRow);
    // The other Vedic pictures are made from the stored payload as before: the dasha does not read the nakshatra names.
    expect((await send('vedic-dasha', { preview: true })).status).toBe(200);
  });

  it('where the provider itself returns no 27 names the file is the typed refusal CHART_NOT_COMPUTABLE, never a picture with unnamed parts, and writes nothing', async () => {
    await configure(OPEN_WITH_PLACE);
    clearChartCache();
    const real = vedicProvider.compute.bind(vedicProvider);
    vi.spyOn(vedicProvider, 'compute').mockImplementation(async (...a) => {
      const payload = (await real(...a)) as unknown as Record<string, unknown>;
      return { ...payload, labels: { ...labelsOf(payload), nakshatra: {} } } as never;
    });
    // A person nobody has computed yet (the cache and the store hold nothing), so the provider is asked.
    const fresh = await mk({ name: 'Fresh Names' });
    const r0 = (await records()).length;
    const a0 = (await audits()).length;
    // The chart WAS calculated: the 422 says the builder's own sentence, in the language of the request (never the stock "cannot be calculated").
    const sentences = {
      en: 'This chart was stored without the names of the 27 nakshatras, so the ring is not drawn.',
      'zh-CN': vedicNakshatraWords('zh-CN').unnamed,
    } as const;
    expect(sentences['zh-CN']).toMatch(/[一-鿿]/);
    for (const language of ['en', 'zh-CN'] as const) {
      const json = await problem(
        await send('vedic-nakshatra', { language }, fresh),
        422,
        'VALIDATION_FAILED',
        'CHART_NOT_COMPUTABLE',
        sentences[language],
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/chart');
    }
    expect(await records()).toHaveLength(r0);
    expect(await audits()).toHaveLength(a0);
    // The dasha of the same chart needs no nakshatra name and is drawn.
    expect((await send('vedic-dasha', { preview: true }, fresh)).status).toBe(200);
    clearChartCache();
  });

  it('a stored Hebrew payload without the months and the sefirot (stored before R-3b3) is not served: the year is drawn with its month names from a fresh computation', async () => {
    await configure(OPEN_WITH_PLACE);
    await setDay('midnight');
    await c.ok(c.get(`/api/entities/${entityId}`));
    const good = await svgOf('hebrew-year', { ...TODAY, options: { density: 'full' } });
    for (const row of await stored('hebrew')) expect(row.payload).toBeDefined();
    await rewrite('hebrew', (p) => ({
      ...p,
      labels: { ...labelsOf(p), year_months: undefined, sefirot: undefined },
    }));
    const staleRow = JSON.stringify((await stored('hebrew'))[0]?.payload);
    expect(staleRow).not.toContain('year_months');
    const svg = await svgOf('hebrew-year', { ...TODAY, options: { density: 'full' } });
    expect(svg).toBe(good);
    expect(faceTexts(svg).some((t) => t.startsWith('Not drawn: this chart was stored'))).toBe(
      false,
    );
    expect(JSON.stringify((await stored('hebrew'))[0]?.payload)).toBe(staleRow);
  });
});

describe('the numerology pinnacles are made from the date alone: a spelling typed on the entity reaches nowhere', () => {
  it('two people with the same birth, one with a typed spelling (Latin and Hebrew) and one with none, give the same file in every detail and language; the spelling is in no file', async () => {
    await configure(OPEN_WITH_PLACE);
    const spelled = await mk({
      name: 'Spelled Person',
      pseudonym: 'Orchid Spelled',
      spellings: { latin: LATIN, hebrew: 'שלום' },
    });
    const plain = await mk({ name: 'Plain Person', pseudonym: 'Orchid Plain' });
    // The control: the payload of the spelled person has the name-derived numbers and the plain one has not, so the sameness is not vacuous.
    const numbers = async (id: string) =>
      (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
        (x) => x.provider_id === 'numerology',
      )?.payload as NumerologyPayload;
    expect(JSON.stringify((await numbers(spelled)).expression)).not.toBe(
      JSON.stringify((await numbers(plain)).expression),
    );
    // Outlined and live text: the words of a leak are only visible as text, the sameness of the outlined bytes is the stronger proof.
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN', 'zh-TW'])
        for (const text_mode of [undefined, 'live']) {
          // (The label of a header is the pseudonym of each person, which differs: only the minimal header is the same bytes.)
          const over = { options: { density }, language, header: 'minimal', text_mode };
          const where = `${density} ${language} ${text_mode}`;
          const a = await svgOf('numerology-pinnacles', over, spelled);
          expect(await svgOf('numerology-pinnacles', over, plain), where).toBe(a);
          for (const secret of ['Zephyrine', 'Quillfeather', 'שלום', 'Mara', 'Gatekeeper'])
            expect(a, `${where} ${secret}`).not.toContain(secret);
        }
    // And in the PNG and the record of the file.
    const res = await send(
      'numerology-pinnacles',
      { format: 'png', text_mode: undefined },
      spelled,
    );
    expect(res.status).toBe(200);
    const held = JSON.stringify([(await records()).at(-1), (await audits()).at(-1)]);
    for (const secret of [...SECRETS, 'שלום']) expect(held, secret).not.toContain(secret);
  });

  it('the numerology provider is asked for the date part only by the picture: it reads no `name`', async () => {
    await configure(OPEN_WITH_PLACE);
    clearChartCache();
    const compute = vi.spyOn(numerologyProvider, 'compute');
    const fresh = await mk({ name: 'Zephyrine Quillfeather Mara', spellings: { latin: LATIN } });
    await svgOf('numerology-pinnacles', {}, fresh);
    expect(compute).toHaveBeenCalled();
    // The provider input never holds the entity name (it holds the spelling the person typed, for the numbers of the name).
    expect(JSON.stringify(compute.mock.calls.map((a) => a[0]))).not.toContain('Mara');
  });
});

describe('the system is off: CHART_SYSTEM_OFF before anything is computed, for each of the four kinds', () => {
  const GROUP = { vedic: 'vedic', numerology: 'numerology', hebrew: 'hebrew' } as const;

  it('refuses at /body/chart with a fixed sentence per system, writes nothing and computes nothing; the other systems are not refused', async () => {
    await configure(OPEN_WITH_PLACE);
    try {
      for (const kind of KINDS) {
        const provider = PROVIDER[kind] as keyof typeof GROUP;
        await c.ok(c.patch('/api/settings/charts', { [GROUP[provider]]: { enabled: false } }));
        const spies = [vedicProvider, numerologyProvider, hebrewProvider].map((p) =>
          vi.spyOn(p, 'compute'),
        );
        const r0 = (await records()).length;
        for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }])
          await problem(
            await send(kind, over),
            422,
            'VALIDATION_FAILED',
            'CHART_SYSTEM_OFF',
            `The ${SYSTEM_NAME[provider]} is switched off in Settings.`,
          );
        for (const spy of spies) expect(spy).not.toHaveBeenCalled();
        expect(await records()).toHaveLength(r0);
        // The kinds of the other systems are not refused.
        for (const other of KINDS.filter((k) => PROVIDER[k] !== provider))
          expect((await send(other, { preview: true })).status, `${provider} off, ${other}`).toBe(
            200,
          );
        vi.restoreAllMocks();
        await c.ok(c.patch('/api/settings/charts', { [GROUP[provider]]: { enabled: true } }));
      }
    } finally {
      await c.ok(
        c.patch('/api/settings/charts', {
          vedic: { enabled: true },
          numerology: { enabled: true },
          hebrew: { enabled: true },
        }),
      );
    }
    for (const kind of KINDS) expect((await send(kind, { preview: true })).status).toBe(200);
  });

  it('a closed gate answers before the switch: nothing is said about a system the file may not carry', async () => {
    await configure(CLOSED_CHART);
    await c.ok(c.patch('/api/settings/charts', { hebrew: { enabled: false } }));
    try {
      await problem(await send('hebrew-year'), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { hebrew: { enabled: true } }));
    }
  });
});

describe('PNG and outlined text', () => {
  /** The chunk types of a PNG file, in order. */
  const chunkTypes = (png: Buffer) => {
    const out: string[] = [];
    for (let i = 8; i < png.length; i += 12 + png.readUInt32BE(i))
      out.push(png.toString('latin1', i + 4, i + 8));
    return out;
  };

  it('a PNG is exactly the size asked on its long side, with nothing hidden in it', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const png_size of [1200, 2400, 4096]) {
        const res = await send(kind, {
          format: 'png',
          text_mode: undefined,
          png_size,
          preview: true,
        });
        expect(res.status, `${kind} ${png_size}`).toBe(200);
        expect(res.headers.get('content-type')).toBe('image/png');
        const bytes = Buffer.from(await res.arrayBuffer());
        const meta = await sharp(bytes).metadata();
        expect(Math.max(meta.width ?? 0, meta.height ?? 0), `${kind} ${png_size}`).toBe(png_size);
        for (const hidden of [meta.exif, meta.xmp, meta.icc, meta.iptc, meta.comments])
          expect(hidden).toBeUndefined();
        for (const t of chunkTypes(bytes))
          expect(
            ['IHDR', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM', 'pHYs'],
            `${kind} ${t}`,
          ).toContain(t);
      }
  });

  it('the default SVG is outlined: paths, no <text>, no font stack; every language and density draws, twice the same bytes, and a record says outlined', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const language of ['en', 'zh-CN', 'zh-TW'])
        for (const density of DENSITIES) {
          const where = `${kind} ${language} ${density}`;
          const over = { text_mode: undefined, language, header: 'full', options: { density } };
          const res = await send(kind, { ...over, preview: true });
          expect(res.status, where).toBe(200);
          const svg = await res.text();
          expect(svg, where).not.toContain('<text');
          expect(svg, where).not.toContain('font-family');
          expect(svg.match(/<path /g)?.length, where).toBeGreaterThan(8);
          expect(await (await send(kind, { ...over, preview: true })).text(), where).toBe(svg);
        }
    for (const kind of KINDS) {
      expect((await send(kind, { text_mode: undefined })).status).toBe(200);
      expect((await records()).at(-1)?.chart_ref).toMatchObject({
        view: kind,
        text_mode: 'outlined',
      });
    }
  });

  it('a saved file name carries no name, no date of birth and no place, SVG or PNG', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const format of ['svg', 'png']) {
        const res = await send(kind, { format, text_mode: undefined, header: 'full' });
        expect(res.status, `${kind} ${format}`).toBe(200);
        const disposition = res.headers.get('content-disposition') ?? '';
        expect(disposition).toMatch(
          new RegExp(`^attachment; filename="seshatlas-${kind}-${AS_OF}-[0-9a-f]{6}\\.${format}"$`),
        );
        for (const secret of ['mara', 'gatekeeper', 'orchid', '1987', '0423', 'kuala', 'zephyrine'])
          expect(disposition.toLowerCase(), secret).not.toContain(secret);
      }
  });
});

describe('the style of the families `vedic` and `cycles`', () => {
  const userId = async () =>
    (await s.ctx.db.rows(s.ctx.db.select().from(settings)))[0]?.user_id as string;
  /** Writes a choice the PUT would refuse (a style that was there and is gone now). */
  async function forceStyles(styles: Record<string, string>) {
    const row = await s.ctx.db.row(
      s.ctx.db
        .select()
        .from(settings)
        .where(eq(settings.user_id, await userId())),
    );
    await s.ctx.db.exec(
      s.ctx.db
        .update(settings)
        .set({ data: { ...row?.data, chart_styles: styles } as never })
        .where(eq(settings.user_id, await userId())),
    );
  }

  it('each kind takes the style of ITS family: the dasha and the ring the `vedic` one, the pinnacles and the year the `cycles` one; a style that is gone falls back and says so', async () => {
    await configure(OPEN_WITH_PLACE);
    try {
      for (const family of ['vedic', 'cycles'] as const) {
        await forceStyles({ [family]: 'vanished-style' });
        for (const kind of KINDS) {
          const res = await send(kind);
          expect(res.status, kind).toBe(200);
          expect(res.headers.get('x-chart-style'), `${family} ${kind}`).toBe(
            'chart-style-default@1.0.0',
          );
          // Only the kinds of the family whose choice is gone say so; the other family has no fallback.
          expect(res.headers.get('x-chart-style-fallback'), `${family} ${kind}`).toBe(
            FAMILY[kind] === family ? 'not_installed:vanished-style' : null,
          );
          expect((await records()).at(-1)?.chart_ref?.style, kind).toBe(
            'chart-style-default@1.0.0',
          );
        }
      }
    } finally {
      await forceStyles({});
    }
    for (const kind of KINDS)
      expect(
        (await send(kind, { preview: true })).headers.get('x-chart-style-fallback'),
      ).toBeNull();
  });
});

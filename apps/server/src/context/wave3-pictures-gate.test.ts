// MM.D wave 3 gate matrix of the PICTURE export of five more kinds through the one existing route (POST /api/entities/:id/charts/export):
// `vedic-ashtakavarga` (family `vedic`, provider `vedic`, options `density` and `table`), `kp-sublords` (family `vedic`, provider `kp`),
// `western-counts` (family `western`, provider `western-astrology`), `fengshui-facing` (family `cycles`, provider `feng-shui`, options `density`
// and `orientation`) and `mesoamerican-cycles` (family `cycles`, provider `mesoamerican`). docs/handoffs/mm-diagrams-status.md 3.1 to 3.6.
// The gates in the order consent, chart, place, failing closed, like every picture:
//  - chart gate closed (`strip`, `pseudonymize` without keep_birth_data, or month coarsening under a profile): 409 CHARTS_WITHHELD.
//  - the header `full` writes the place NAME: 409 HEADER_WITHHELD where the place may not leave.
//  - the Ashtakavarga is wholly the place's (every table counts from the Ascendant): 422 CHART_NEEDS_PLACE where the place may not leave or is
//    not recorded, like the North square, though a snapshot with the place is stored. KP draws the planets and the parts without the place and
//    says the cusps are withheld (the cusp marks are the layer `houses` and the keys `kp.sublords.cusp.*`). The Western counts read each body's
//    sign only, Feng Shui and the Mesoamerican cycles read no place at all: the same bytes with the place and without it.
//  - a snapshot stored before rounds R-5c2 (the KP table and its names), R-7.2 (the 24 mountain names) and R-3a5 (the day signs and the Haab
//    months) is "current" by version and input hash but lacks them: the file is made from a chart computed afresh, or is the typed refusal
//    CHART_NOT_COMPUTABLE, never a picture with unnamed parts.
//  - the system is off: 422 CHART_SYSTEM_OFF before anything is computed; the Ashtakavarga block is off: 422 CHART_NOT_COMPUTABLE.
// The values are computed by the repository's own providers, not published values.
import type {
  EntityCharts,
  EntityView,
  FengShuiPayload,
  KpPayload,
  MesoamericanPayload,
  VedicPayload,
  WesternPayload,
} from '@seshatlas/core';
import {
  fengShuiProvider,
  kpProvider,
  mesoamericanProvider,
  setEphemerisBackend,
  stripPhones,
  vedicProvider,
} from '@seshatlas/core';
import {
  fengShuiFacingWords,
  kpSublordsWords,
  mesoamericanCyclesWords,
} from '@seshatlas/core/chartviz';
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
const PLACE = { name: 'Pudong Gatehouse', lat: 31.2304, lon: 121.4737 };
const BORN = {
  calendar: 'solar',
  datetime: '1990-03-15T08:30:00+08:00',
  tz: 'Asia/Shanghai',
  time_known: 'exact',
  location: PLACE,
};
const NAME = 'Mara Gatekeeper House';
const PSEUDONYM = 'Orchid Wave';
const KINDS = [
  'vedic-ashtakavarga',
  'kp-sublords',
  'western-counts',
  'fengshui-facing',
  'mesoamerican-cycles',
] as const;
type Kind = (typeof KINDS)[number];
const PROVIDER: Record<Kind, string> = {
  'vedic-ashtakavarga': 'vedic',
  'kp-sublords': 'kp',
  'western-counts': 'western-astrology',
  'fengshui-facing': 'feng-shui',
  'mesoamerican-cycles': 'mesoamerican',
};
const FAMILY: Record<Kind, 'vedic' | 'western' | 'cycles'> = {
  'vedic-ashtakavarga': 'vedic',
  'kp-sublords': 'vedic',
  'western-counts': 'western',
  'fengshui-facing': 'cycles',
  'mesoamerican-cycles': 'cycles',
};
const TITLE: Record<string, Record<Kind, string>> = {
  en: {
    'vedic-ashtakavarga': 'Vedic Ashtakavarga points',
    'kp-sublords': 'KP sub lord table',
    'western-counts': 'Elements and modalities of the natal bodies',
    'fengshui-facing': 'Feng Shui, twenty-four mountains and the facing',
    'mesoamerican-cycles': 'Mesoamerican calendar cycles',
  },
  'zh-CN': {
    'vedic-ashtakavarga': '吠陀 Ashtakavarga 点数',
    'kp-sublords': 'KP 细分守护星表',
    'western-counts': '本命天体的元素与模式',
    'fengshui-facing': '风水二十四山与坐向',
    'mesoamerican-cycles': '中美洲历法周期',
  },
  'zh-TW': {
    'vedic-ashtakavarga': '吠陀 Ashtakavarga 點數',
    'kp-sublords': 'KP 細分守護星表',
    'western-counts': '本命天體的元素與模式',
    'fengshui-facing': '風水二十四山與坐向',
    'mesoamerican-cycles': '中美洲曆法周期',
  },
};
const HEADERS = ['minimal', 'label', 'full'] as const;
type Header = (typeof HEADERS)[number];
const DENSITIES = ['glyphs', 'labelled', 'full'] as const;
const DETAIL = { glyphs: 'symbols', labelled: 'names', full: 'full' } as const;
/** What a refusal, a record or a file name must never carry of the person. */
const SECRETS = ['Mara', 'Gatekeeper', 'Pudong', '31.23', '121.47'];
const NEEDS_PLACE =
  'The Ashtakavarga points are counted from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting';
const CUSPS_WITHHELD = 'The cusps are not shown: the birth place is not part of this file.';
const CUSPS_NO_PLACE = 'No cusps: the birth place is not known.';
const SYSTEM_OFF: Record<string, string> = {
  vedic: 'The Vedic chart is switched off in Settings.',
  kp: 'The KP chart is switched off in Settings.',
  'feng-shui': 'The Feng Shui chart is switched off in Settings.',
  mesoamerican: 'The Mesoamerican chart is switched off in Settings.',
};
const GROUP: Record<string, string> = {
  vedic: 'vedic',
  kp: 'kp',
  'feng-shui': 'feng_shui',
  mesoamerican: 'mesoamerican',
};

type Charts = {
  vedic: VedicPayload;
  kp: KpPayload;
  western: WesternPayload;
  feng: FengShuiPayload;
  meso: MesoamericanPayload;
};
let owner: Charts;

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  // The systems and the Ashtakavarga block are on BEFORE the owner's page stores its snapshots: the stored ones hold the block, the cusps, ...
  await c.ok(
    c.patch('/api/settings/charts', {
      vedic: { enabled: true, ashtakavarga: true },
      kp: { enabled: true },
      mesoamerican: { enabled: true },
      feng_shui: { enabled: true },
    }),
  );
  entityId = await mk({ name: NAME, pseudonym: PSEUDONYM, aliases: ['Mara G'] });
  // The owner's page stores the snapshots first (computed WITH the place): no picture may serve one where the place may not leave.
  await c.ok(c.get(`/api/entities/${entityId}`));
  for (const id of Object.values(PROVIDER))
    expect(await stored(id), `a stored ${id} snapshot`).not.toHaveLength(0);
  const charts = await c.ok<EntityCharts>(c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`));
  const payload = <T>(id: string) => charts.charts.find((x) => x.provider_id === id)?.payload as T;
  owner = {
    vedic: payload<VedicPayload>('vedic'),
    kp: payload<KpPayload>('kp'),
    western: payload<WesternPayload>('western-astrology'),
    feng: payload<FengShuiPayload>('feng-shui'),
    meso: payload<MesoamericanPayload>('mesoamerican'),
  };
  expect(owner.vedic.ashtakavarga?.status, 'the block of the owner page').toBe('ok');
  expect(owner.kp.cusps.status, 'the cusps of the owner page').toBe('ok');
  expect(owner.vedic.lagna.status).toBe('ok');
}, 120_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
afterEach(() => vi.restoreAllMocks());

let seq = 0;
/** A property with a birth, a gender and a facing (any field may be overridden): one entity serves every kind. Returns the id. */
async function mk(over: Record<string, unknown> = {}): Promise<string> {
  seq += 1;
  return (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: `Person Number${seq}`,
        gender: 'female',
        birth: BORN,
        property: { facing_degrees: 165, period: 9 },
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
  /** What `chartPlaceMayLeave` says: it gates the header `full` (the place NAME) and the Ashtakavarga. */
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
/** No `as_of`: the picture is made for today, which is the day the snapshots of the owner page were stored for, so a stored one is "current". */
const TODAY: Over = { as_of: undefined };
const body = (chart: Kind | string, over: Over = {}) => ({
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
const send = (chart: Kind | string, over: Over = {}, id = entityId) =>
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
const descOf = (svg: string) => /<desc\b[^>]*>([^<]*)</.exec(svg)?.[1] ?? '';
/** The second header line: the as-of date and the options the picture really used. */
const optionsLine = (svg: string) => faceTexts(svg).find((t) => t.startsWith(`As of ${AS_OF}`));
const hasLayer = (svg: string, name: string) => svg.includes(`<g id="${name}">`);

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

/** What each cell of the matrix must answer: the chart gate, the header `full` (the place name), then the Ashtakavarga's own place gate. */
function answer(k: Case, header: Header, kind: Kind) {
  if (!k.chart)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'CHARTS_WITHHELD' } as const;
  if (header === 'full' && !k.place)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'HEADER_WITHHELD' } as const;
  if (kind === 'vedic-ashtakavarga' && !k.place)
    return { status: 422, code: 'VALIDATION_FAILED', finding: 'CHART_NEEDS_PLACE' } as const;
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
          const want = answer(k, header, kind);
          const res = await send(kind, { header });
          if (want.status !== 200) {
            await problem(res, want.status, want.code, want.finding);
            expect(await records(), where).toHaveLength(r0);
            expect(await audits(), where).toHaveLength(a0);
            continue;
          }
          expect(res.status, where).toBe(200);
          const svg = await res.text();
          // One record and one audit line, with the view, and none of the picture, the name, the date or the place.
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
          for (const secret of [...SECRETS, '1990-03-15', '<svg'])
            expect(held, `${where} ${secret}`).not.toContain(secret);
          // The preview is the same bytes and writes nothing.
          const preview = await send(kind, { header, preview: true });
          expect(await preview.text(), where).toBe(svg);
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          // The label is the pseudonym and only when the header asks for it; the birth date and the place only with `full`.
          const words = allTexts(svg).join('\n');
          for (const secret of [NAME, 'Mara', 'Gatekeeper', '31.23', '121.47'])
            expect(words, `${where} ${secret}`).not.toContain(secret);
          expect(words.includes(PSEUDONYM), `${where} label`).toBe(header !== 'minimal');
          expect(words.includes('1990-03-15'), `${where} birth`).toBe(header === 'full');
          expect(words.includes('Pudong'), `${where} place`).toBe(header === 'full');
          expect(svg, where).not.toMatch(/<script|href|<image|url\(|<foreignObject/i);
          // The redaction trap: no text of the picture is a run of digits the redactor would read as a telephone number (the birth
          // line of the header `full` is the one allowed date, written by the redactor on purpose).
          for (const t of allTexts(svg)) {
            const own = t.replaceAll('1990-03-15 08:30', '').replaceAll('1990-03-15', '');
            expect(stripPhones(own), `${where} ${t}`).toBe(own);
          }
        }
      });
    });
});

describe('what the file says of itself', () => {
  it('the second header line names the as-of date and the density, and the orientation only for the facing', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const density of DENSITIES)
        expect(optionsLine(await svgOf(kind, { options: { density } })), `${kind} ${density}`).toBe(
          `As of ${AS_OF}; Detail: ${DETAIL[density]}${kind === 'fengshui-facing' ? '; Orientation: South at the top' : ''}`,
        );
    expect(
      optionsLine(
        await svgOf('fengshui-facing', { options: { orientation: 'north_up', density: 'glyphs' } }),
      ),
    ).toBe(`As of ${AS_OF}; Detail: symbols; Orientation: North at the top`);
    // The orientation turns the picture itself, not only the header line that names it (the geometry is the paths of the live text file).
    const paths = (svg: string) => [...svg.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]).join('|');
    const south = await svgOf('fengshui-facing', { options: { orientation: 'south_up' } });
    const north = await svgOf('fengshui-facing', { options: { orientation: 'north_up' } });
    expect(paths(north)).not.toBe(paths(south));
    expect(paths(south)).toBe(paths(await svgOf('fengshui-facing')));
  });

  it('the title is the kind in the language of the file, and the density changes the picture', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const kind of KINDS)
        expect(
          allTexts(await svgOf(kind, { language })).join('\n'),
          `${language} ${kind}`,
        ).toContain(TITLE[language]?.[kind] ?? 'missing');
    for (const kind of KINDS) {
      const [glyphs, full] = [
        await svgOf(kind, { options: { density: 'glyphs' } }),
        await svgOf(kind, { options: { density: 'full' } }),
      ];
      expect(full, kind).not.toBe(glyphs);
      expect(full.length, kind).toBeGreaterThan(glyphs.length);
    }
  });

  it('an option the kind lacks is refused 422 with the existing finding, so the header never claims one that was not used; a value it does not have is refused by the schema', async () => {
    await configure(OPEN_WITH_PLACE);
    const refused = async (kind: Kind, options: Over) => {
      const res = await send(kind, { options });
      const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
      expect(res.status, `${kind} ${JSON.stringify(options)}`).toBe(422);
      expect(json.errors?.[0], `${kind} ${JSON.stringify(options)}`).toMatchObject({
        code: 'CHART_OPTION_NOT_FOR_CHART',
      });
    };
    const FOREIGN: Over[] = [
      { plate: 'annual' },
      { layers: { houses: true } },
      { order: 'rtl' },
      { period: 'natal' },
      { layout: 'vertical' },
      { gods: true },
      { fly_from: 3 },
      { division: 'd9' },
    ];
    for (const kind of KINDS) {
      for (const options of FOREIGN) await refused(kind, options);
      if (kind !== 'fengshui-facing') await refused(kind, { orientation: 'north_up' });
      if (kind !== 'vedic-ashtakavarga') await refused(kind, { table: 'sun' });
      expect((await send(kind, { options: { density: 'huge' } })).status, kind).toBe(422);
      for (const density of DENSITIES)
        expect((await send(kind, { options: { density }, preview: true })).status, kind).toBe(200);
    }
    expect((await send('vedic-ashtakavarga', { options: { table: 'bogus' } })).status).toBe(422);
    expect((await send('fengshui-facing', { options: { orientation: 'east_up' } })).status).toBe(
      422,
    );
    expect(
      (await send('fengshui-facing', { options: { orientation: 'north_up' }, preview: true }))
        .status,
    ).toBe(200);
  });

  it('the `table` of the Ashtakavarga names the table in the middle and draws that table of the payload, sign by sign', async () => {
    await configure(OPEN_WITH_PLACE);
    const block = owner.vedic.ashtakavarga;
    if (block?.status !== 'ok') throw new Error('the owner block is on');
    const names = Object.values(owner.vedic.labels.rashi);
    const NAMES = {
      sun: 'Sun',
      moon: 'Moon',
      mars: 'Mars',
      mercury: 'Mercury',
      jupiter: 'Jupiter',
      venus: 'Venus',
      saturn: 'Saturn',
      lagna: 'Ascendant',
      sav: 'Seven added',
    } as const;
    const seen = new Set<string>();
    for (const table of Object.keys(NAMES) as (keyof typeof NAMES)[]) {
      const svg = await svgOf('vedic-ashtakavarga', { options: { table } });
      seen.add(svg);
      expect(faceTexts(svg), table).toContain(NAMES[table]);
      const points: readonly number[] =
        table === 'sav'
          ? block.sav
          : table === 'lagna'
            ? block.lagna.points
            : (block.bav.find((b) => b.target === table)?.points ?? []);
      expect(points, table).toHaveLength(12);
      // One count next to the name of its sign, for each of the twelve (the description is the picture in words).
      for (const [i, n] of points.entries())
        expect(descOf(svg), `${table} ${names[i]}`).toContain(`${names[i]}: ${n}`);
    }
    expect(seen.size, 'the nine tables are nine pictures').toBeGreaterThan(1);
    // No table asked for is the seven added.
    expect(await svgOf('vedic-ashtakavarga')).toBe(
      await svgOf('vedic-ashtakavarga', { options: { table: 'sav' } }),
    );
    expect(await svgOf('vedic-ashtakavarga', { options: { table: 'sun' } })).not.toBe(
      await svgOf('vedic-ashtakavarga'),
    );
  });
});

describe('a chart that has no picture to draw is refused as cannot be drawn, the same as for the other pictures', () => {
  it('a person with no birth has none of the five, and nothing of the person is said; a property with a typed facing needs no birth for its ring', async () => {
    await configure(OPEN_WITH_PLACE);
    const noBirth = await mk({
      name: 'Bea Nobirth',
      type: 'person',
      property: undefined,
      birth: undefined,
    });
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
    // The facing is a typed fact of the property: its ring is drawn without a birth, and the other four are refused for it.
    const house = await mk({ name: 'Hal Nobirth', birth: undefined });
    expect((await send('fengshui-facing', { preview: true }, house)).status).toBe(200);
    for (const kind of KINDS.filter((k) => k !== 'fengshui-facing'))
      expect((await send(kind, { preview: true }, house)).status, kind).toBe(422);
  });

  it('the Ashtakavarga block switched off is the typed refusal CHART_NOT_COMPUTABLE, nothing is written, and the squares are still drawn', async () => {
    await configure(OPEN_WITH_PLACE);
    await c.ok(c.patch('/api/settings/charts', { vedic: { ashtakavarga: null } }));
    try {
      const r0 = (await records()).length;
      for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
        const json = await problem(
          await send('vedic-ashtakavarga', over),
          422,
          'VALIDATION_FAILED',
          'CHART_NOT_COMPUTABLE',
        );
        expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      }
      expect(await records()).toHaveLength(r0);
      expect((await send('vedic-south', { preview: true })).status).toBe(200);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { vedic: { ashtakavarga: true } }));
    }
    expect((await send('vedic-ashtakavarga', { preview: true })).status).toBe(200);
  });

  it('a feng shui facing that was not typed is the calm typed state (one sentence, no ring); a person with no property is drawn that way too', async () => {
    await configure(OPEN_WITH_PLACE);
    const bare = await mk({ name: 'Nora Nofacing', property: undefined, type: 'person' });
    const svg = await svgOf('fengshui-facing', {}, bare);
    const faces = faceTexts(svg);
    expect(faces.length, 'a frame with a sentence').toBeLessThan(
      faceTexts(await svgOf('fengshui-facing')).length / 4,
    );
    expect(faces.some((t) => /facing/i.test(t))).toBe(true);
  });

  it("the Western counts, the Ashtakavarga and KP of a birth time that is not known are the provider's own refusal, never counts from a guess", async () => {
    await configure(OPEN_WITH_PLACE);
    const noTime = await mk({
      name: 'Tim Notime',
      birth: { ...BORN, datetime: '1990-03-15T12:00:00+08:00', time_known: 'unknown' },
    });
    const r0 = (await records()).length;
    for (const kind of ['western-counts', 'vedic-ashtakavarga', 'kp-sublords'] as const)
      await problem(
        await send(kind, {}, noTime),
        422,
        'VALIDATION_FAILED',
        'CHART_NOT_COMPUTABLE',
        'This chart needs the time of birth (exact or approximate); it is not computed from a guess.',
      );
    expect(await records()).toHaveLength(r0);
  });
});

describe('the Ashtakavarga is wholly the place: it is refused where the place may not leave, though a snapshot with the place is stored', () => {
  it('refused CHART_NEEDS_PLACE at /body/chart with a fixed sentence, for the file, the preview, the PNG and the outlined text, and nothing is written', async () => {
    await configure(OPEN_NO_PLACE);
    // The owner's page stored the block with the Ascendant: the row is current by version and hash for the open settings, never for these.
    const row = (await stored('vedic')).find(
      (x) => (x.payload as VedicPayload).ashtakavarga?.status === 'ok',
    );
    expect(row, 'a stored snapshot with the block').toBeDefined();
    const before = JSON.stringify(row?.payload);
    const r0 = (await records()).length;
    const a0 = (await audits()).length;
    for (const over of [
      {},
      { preview: true },
      { format: 'png', text_mode: undefined },
      { text_mode: undefined },
      { options: { table: 'sun', density: 'glyphs' } },
    ]) {
      const json = await problem(
        await send('vedic-ashtakavarga', over),
        422,
        'VALIDATION_FAILED',
        'CHART_NEEDS_PLACE',
        NEEDS_PLACE,
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/chart');
    }
    expect(await records()).toHaveLength(r0);
    expect(await audits()).toHaveLength(a0);
    // Nothing was served from, or written to, the stored snapshot; the other Vedic pictures are not refused for it.
    expect(JSON.stringify((await stored('vedic')).find((x) => x.id === row?.id)?.payload)).toBe(
      before,
    );
    expect((await send('vedic-dasha', { preview: true })).status).toBe(200);
    // The place open again: drawn, and a request that was refused did not poison the next one.
    await configure(OPEN_WITH_PLACE);
    expect((await send('vedic-ashtakavarga', { preview: true })).status).toBe(200);
  });

  it('the provider is asked for the withheld place and not for the stored one', async () => {
    await configure(OPEN_NO_PLACE);
    clearChartCache();
    const compute = vi.spyOn(vedicProvider, 'compute');
    await send('vedic-ashtakavarga', { ...TODAY, preview: true });
    expect(compute).toHaveBeenCalled();
    expect(compute.mock.calls.every(([, opts]) => opts.withhold_place === true)).toBe(true);
    vi.restoreAllMocks();
    clearChartCache();
  });

  it('a person with NO birth place recorded is refused the same way though the gate is open; the other four are drawn', async () => {
    await configure(OPEN_WITH_PLACE);
    const bare = await mk({ name: 'Nora Placeless', birth: { ...BORN, location: undefined } });
    await problem(
      await send('vedic-ashtakavarga', {}, bare),
      422,
      'VALIDATION_FAILED',
      'CHART_NEEDS_PLACE',
      NEEDS_PLACE,
    );
    for (const kind of KINDS.filter((x) => x !== 'vedic-ashtakavarga'))
      expect((await send(kind, { preview: true }, bare)).status, kind).toBe(200);
  });

  it('with the place it has the Ascendant mark in the layer `angles` from the density `labelled`, and none at `glyphs`', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const density of DENSITIES) {
      const svg = await svgOf('vedic-ashtakavarga', { options: { density } });
      expect(faceTexts(svg).includes('Asc'), density).toBe(density !== 'glyphs');
      expect(hasLayer(svg, 'angles'), density).toBe(density !== 'glyphs');
    }
  });

  it('the backstop knows its boxes by their keys: a glyphs scene has no `angles` layer and still carries the place', () => {
    const built = buildExportScene(
      { kind: 'vedic-ashtakavarga', language: 'en', options: { density: 'glyphs' }, as_of: AS_OF },
      { vedic: owner.vedic },
    );
    expect(built).not.toBeNull();
    const names = (built as NonNullable<typeof built>).layers.map((l) => l.name);
    expect(names).not.toContain('angles');
    expect(names).not.toContain('houses');
    expect(sceneCarriesPlace(built as never)).toBe(true);
  });

  it('a provider that ignored the withheld place is caught by the route (the Ashtakavarga drawn from counts of the place): INTERNAL, nothing served, nothing written', async () => {
    await configure(OPEN_NO_PLACE);
    clearChartCache();
    const real = vedicProvider.compute.bind(vedicProvider);
    vi.spyOn(vedicProvider, 'compute').mockImplementation((input, opts) =>
      real(input, { ...opts, withhold_place: false }),
    );
    const r0 = (await records()).length;
    const res = await send('vedic-ashtakavarga', { options: { density: 'glyphs' }, ...TODAY });
    expect(res.status).toBe(500);
    expect(((await res.json()) as { code: string }).code).toBe('INTERNAL');
    expect(await records()).toHaveLength(r0);
    vi.restoreAllMocks();
    clearChartCache();
  });
});

describe('KP: the planets and the parts are drawn without the place, the cusps are withheld and said', () => {
  it('with the place the file has the cusps (the layer `houses`) and no note; without it no cusp and the note, though a snapshot with the cusps is stored', async () => {
    await configure(OPEN_WITH_PLACE);
    const open = await svgOf('kp-sublords');
    expect(hasLayer(open, 'houses')).toBe(true);
    expect(faceTexts(open)).not.toContain(CUSPS_WITHHELD);
    await configure(OPEN_NO_PLACE);
    for (const density of DENSITIES) {
      const closed = await svgOf('kp-sublords', { options: { density } });
      expect(hasLayer(closed, 'houses'), density).toBe(false);
      expect(hasLayer(closed, 'angles'), density).toBe(false);
      expect(faceTexts(closed), density).toContain(CUSPS_WITHHELD);
      for (const secret of ['Pudong', '31.23', '121.47'])
        expect(allTexts(closed).join('\n'), `${density} ${secret}`).not.toContain(secret);
    }
    // The stored cusps are in the owner page row and nowhere in the file.
    expect(
      (await stored('kp')).some((x) => (x.payload as KpPayload).cusps.status === 'ok'),
      'a stored snapshot with the cusps',
    ).toBe(true);
    expect(await svgOf('kp-sublords')).not.toBe(open);
  });

  it('the provider is asked for the withheld place on every call, and the file shows the planets whichever way', async () => {
    await configure(OPEN_NO_PLACE);
    clearChartCache();
    const compute = vi.spyOn(kpProvider, 'compute');
    const svg = await svgOf('kp-sublords', TODAY);
    expect(compute).toHaveBeenCalled();
    expect(compute.mock.calls.every(([, opts]) => opts.withhold_place === true)).toBe(true);
    expect(faceTexts(svg).length).toBeGreaterThan(20);
    vi.restoreAllMocks();
    clearChartCache();
  });

  it('a person with NO birth place recorded is drawn with the gate open or closed: no cusps, and the note says the place is not known', async () => {
    const bare = await mk({ name: 'Nora Placeless', birth: { ...BORN, location: undefined } });
    await configure(OPEN_WITH_PLACE);
    const open = await svgOf('kp-sublords', {}, bare);
    expect(hasLayer(open, 'houses')).toBe(false);
    expect(faceTexts(open)).toContain(CUSPS_NO_PLACE);
    await configure(OPEN_NO_PLACE);
    expect(faceTexts(await svgOf('kp-sublords', {}, bare))).toContain(CUSPS_WITHHELD);
  });

  it('the backstop knows the cusp marks by their keys: moved out of the layer `houses` they still carry the place', () => {
    const built = buildExportScene(
      { kind: 'kp-sublords', language: 'en', options: {}, as_of: AS_OF },
      { kp: owner.kp },
    );
    const scene = built as NonNullable<typeof built>;
    const cusps = scene.layers.find((l) => l.name === 'houses');
    expect(cusps?.nodes.length, 'the cusp marks are there').toBeGreaterThan(0);
    expect(sceneCarriesPlace(scene)).toBe(true);
    const moved = {
      ...scene,
      layers: scene.layers
        .filter((l) => l.name !== 'houses')
        .map((l) =>
          l.name === 'bodies' ? { ...l, nodes: [...l.nodes, ...(cusps?.nodes ?? [])] } : l,
        ),
    };
    expect(moved.layers.map((l) => l.name)).not.toContain('houses');
    expect(sceneCarriesPlace(moved)).toBe(true);
    // A scene made without the cusps carries nothing of the place.
    const withheld = buildExportScene(
      { kind: 'kp-sublords', language: 'en', options: {}, as_of: AS_OF },
      {
        kp: {
          ...owner.kp,
          cusps: { status: 'unavailable', reason: 'place_withheld' },
        } as KpPayload,
      },
    );
    expect(sceneCarriesPlace(withheld as never)).toBe(false);
  });
});

describe('the Western counts, the facing and the cycles read no place: the place settings change nothing in the file', () => {
  const NO_PLACE_KINDS = ['western-counts', 'fengshui-facing', 'mesoamerican-cycles'] as const;

  it('the file is the same bytes where the place may leave and where it may not, in every detail, theme, language and orientation', async () => {
    for (const kind of NO_PLACE_KINDS)
      for (const density of DENSITIES)
        for (const theme of ['light', 'print'])
          for (const language of ['en', 'zh-CN'])
            for (const orientation of kind === 'fengshui-facing'
              ? ['south_up', 'north_up']
              : [undefined]) {
              const over = {
                options: { density, ...(orientation ? { orientation } : {}) },
                theme,
                language,
                text_mode: undefined,
              };
              await configure(OPEN_WITH_PLACE);
              const withPlace = await svgOf(kind, over);
              await configure(OPEN_NO_PLACE);
              // The stored snapshot of the owner page holds the Ascendant and the houses; the file is made from a chart computed without them.
              expect(
                await svgOf(kind, over),
                `${kind} ${density} ${theme} ${language} ${orientation}`,
              ).toBe(withPlace);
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
        for (const secret of ['Pudong', 'Reykjavik', '31.23', '64.15', '121.47', '21.9'])
          expect(allTexts(svg).join('\n'), `${kind} ${density} ${secret}`).not.toContain(secret);
      }
  });

  describe('the fail-closed backstop `sceneCarriesPlace` is not switched off for them', () => {
    const scene = (kind: Kind, options: Over = {}) =>
      buildExportScene(
        { kind, language: 'en', options, as_of: AS_OF },
        { western: owner.western, fengShui: owner.feng, mesoamerican: owner.meso },
      );

    it('no key and no layer of the three is the place, at any density, from the payload of the owner page that holds the angles and the houses', () => {
      expect(owner.western.natal?.status).toBe('ok');
      for (const kind of NO_PLACE_KINDS)
        for (const density of DENSITIES) {
          const built = scene(kind, { density });
          expect(built, `${kind} ${density}`).not.toBeNull();
          expect(sceneCarriesPlace(built as never), `${kind} ${density}`).toBe(false);
        }
    });

    it("the Western counts read each body's sign and nothing else: angles, houses, longitudes and every field but the sign replaced by canaries give the same scene", () => {
      const natal = owner.western.natal;
      if (natal?.status !== 'ok') throw new Error('the owner chart has a natal block');
      // The bodies are the planets and points, never an angle (the angles are the place's, and are not counted).
      expect(natal.bodies.map((b) => b.body)).not.toEqual(expect.arrayContaining(['asc']));
      expect(natal.bodies.length).toBeGreaterThan(8);
      const canary = {
        ...owner.western,
        natal: {
          ...natal,
          angles: { canary: 'zzz-canary' },
          houses: { status: 'ok', canary: 'zzz-canary' },
          bodies: natal.bodies.map((b) => ({
            body: b.body,
            sign: b.sign,
            house: 99,
            longitude: 77.77,
          })),
        },
      } as unknown as WesternPayload;
      for (const density of DENSITIES) {
        const built = buildExportScene(
          { kind: 'western-counts', language: 'en', options: { density }, as_of: AS_OF },
          { western: owner.western },
        );
        expect(built, density).not.toBeNull();
        expect(
          buildExportScene(
            { kind: 'western-counts', language: 'en', options: { density }, as_of: AS_OF },
            { western: canary },
          ),
          density,
        ).toEqual(built);
        expect(JSON.stringify(built)).not.toContain('zzz-canary');
      }
      // The control: a body that changes sign changes the counts.
      const moved = {
        ...owner.western,
        natal: {
          ...natal,
          bodies: natal.bodies.map((b, i) =>
            i === 0 ? { ...b, sign: b.sign === 'aries' ? 'taurus' : 'aries' } : b,
          ),
        },
      } as unknown as WesternPayload;
      expect(
        buildExportScene(
          { kind: 'western-counts', language: 'en', options: {}, as_of: AS_OF },
          { western: moved },
        ),
      ).not.toEqual(scene('western-counts'));
    });

    it('the facing and the sitting marks are on the layer `degrees` (compass degrees, not a place), at any density and orientation', () => {
      for (const orientation of ['south_up', 'north_up'])
        for (const density of DENSITIES) {
          const built = scene('fengshui-facing', { density, orientation });
          const layers = (built as NonNullable<typeof built>).layers;
          expect(
            layers.map((l) => l.name),
            `${density} ${orientation}`,
          ).not.toContain('angles');
          expect(
            layers.map((l) => l.name),
            `${density} ${orientation}`,
          ).not.toContain('houses');
          expect(sceneCarriesPlace(built as never), `${density} ${orientation}`).toBe(false);
          const marks = layers.find((l) => l.name === 'degrees')?.nodes.map((n) => n.key);
          expect(marks, `${density} ${orientation}`).toEqual(
            expect.arrayContaining(['fengshui.facing.mark.facing', 'fengshui.facing.mark.sitting']),
          );
        }
    });

    it('the route applies the backstop to all three: a picture that carries a place layer or key is refused with INTERNAL, nothing is served or written, where the place may not leave', async () => {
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
      for (const kind of [...NO_PLACE_KINDS, 'kp-sublords'] as const)
        for (const [name, key] of [
          ['angles', 'wave3.harmless'],
          ['houses', 'wave3.harmless'],
          ['stars', 'western.houses.1'],
          ['stars', 'wave3.mark.asc'],
          ['stars', 'vedic.ashtakavarga.box.1'],
          ['stars', 'kp.sublords.cusp.1'],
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
      for (const kind of [...NO_PLACE_KINDS, 'kp-sublords'] as const)
        expect((await send(kind, { preview: true })).status, kind).toBe(200);
    });
  });
});

describe('a snapshot stored before rounds R-5c2, R-7.2 and R-3a5 is not served: the file is made from a chart computed afresh', () => {
  /** Rewrites the stored payload of a provider (the snapshot keeps its version and its input hash, so it is "current"). */
  async function rewrite(
    provider: string,
    change: (payload: Record<string, unknown>) => unknown,
    id = entityId,
  ) {
    for (const row of await stored(provider, id))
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
  let originals: Record<string, unknown[]>;
  beforeAll(async () => {
    originals = Object.fromEntries(
      await Promise.all(
        ['kp', 'feng-shui', 'mesoamerican'].map(
          async (id) => [id, (await stored(id)).map((r) => r.payload)] as const,
        ),
      ),
    );
  });
  afterEach(async () => {
    // Put the stored rows back as the owner page wrote them.
    for (const id of Object.keys(originals)) {
      for (const [i, row] of (await stored(id)).entries())
        await s.ctx.db.exec(
          s.ctx.db
            .update(contextSnapshots)
            .set({ payload: structuredClone(originals[id]?.[i]) as never })
            .where(eq(contextSnapshots.id, row.id)),
        );
    }
  });
  const rows = async (id: string) => JSON.stringify((await stored(id)).map((r) => r.payload));

  it('a stored KP payload without its table, or with three nakshatra names: the table is drawn whole, from a fresh computation, and the stored row is left as it was', async () => {
    await configure(OPEN_WITH_PLACE);
    const good = await svgOf('kp-sublords', TODAY);
    for (const stale of [
      (p: Record<string, unknown>) => ({ ...p, table: undefined }),
      (p: Record<string, unknown>) => ({
        ...p,
        labels: { ...labelsOf(p), nakshatra: { k0: 'One', k1: 'Two', k2: 'Three' } },
      }),
    ]) {
      await rewrite('kp', stale);
      const staleRows = await rows('kp');
      expect(staleRows).not.toBe(JSON.stringify(originals.kp));
      expect(await svgOf('kp-sublords', TODAY)).toBe(good);
      expect(await rows('kp')).toBe(staleRows);
      expect(faceTexts(good).join('\n')).not.toMatch(/stored before/i);
    }
  });

  it('a stored Feng Shui payload without its 24 mountain names: the ring is drawn with every name, from a fresh computation', async () => {
    await configure(OPEN_WITH_PLACE);
    const good = await svgOf('fengshui-facing', { ...TODAY, options: { density: 'full' } });
    await rewrite('feng-shui', (p) => ({ ...p, labels: { ...labelsOf(p), mountain: undefined } }));
    const staleRows = await rows('feng-shui');
    expect(staleRows).not.toBe(JSON.stringify(originals['feng-shui']));
    expect(await svgOf('fengshui-facing', { ...TODAY, options: { density: 'full' } })).toBe(good);
    expect(await rows('feng-shui')).toBe(staleRows);
    // The other Feng Shui pictures are made from the stored payload as before: the compass does not read the mountain names.
    expect((await send('fengshui-mansions', { preview: true })).status).toBe(200);
  });

  it('a stored Mesoamerican payload without the day signs and the Haab months: the table and the ring are drawn with their names, from a fresh computation', async () => {
    await configure(OPEN_WITH_PLACE);
    const good = await svgOf('mesoamerican-cycles', TODAY);
    await rewrite('mesoamerican', (p) => ({
      ...p,
      labels: { ...labelsOf(p), day_signs: undefined, haab_months: undefined },
    }));
    const staleRows = await rows('mesoamerican');
    expect(staleRows).not.toBe(JSON.stringify(originals.mesoamerican));
    expect(await svgOf('mesoamerican-cycles', TODAY)).toBe(good);
    expect(await rows('mesoamerican')).toBe(staleRows);
    // The birth page needs no list of names and is drawn from the stored payload.
    expect((await send('mesoamerican-birth', { preview: true })).status).toBe(200);
  });

  it("where the provider itself returns no table, no names of the nakshatras, no mountain names or no day signs the file is the typed refusal CHART_NOT_COMPUTABLE with the builder's own sentence in the language of the request, never a picture with unnamed parts, and writes nothing", async () => {
    await configure(OPEN_WITH_PLACE);
    for (const [kind, provider, change, en, zh] of [
      [
        'kp-sublords',
        kpProvider,
        (p: Record<string, unknown>) => ({ ...p, table: undefined }),
        'This chart was stored without the table of the parts of the zodiac, so the rows are not drawn.',
        kpSublordsWords('zh-CN').tableMissing,
      ],
      [
        'kp-sublords',
        kpProvider,
        (p: Record<string, unknown>) => ({ ...p, labels: { ...labelsOf(p), nakshatra: {} } }),
        'This chart was stored without the names of all the nakshatras and lords, so the rows are not drawn.',
        kpSublordsWords('zh-CN').namesMissing,
      ],
      [
        'fengshui-facing',
        fengShuiProvider,
        (p: Record<string, unknown>) => ({ ...p, labels: { ...labelsOf(p), mountain: {} } }),
        'Not drawn: this chart was stored without the names of the mountains; compute it again',
        fengShuiFacingWords('zh-CN').notStored,
      ],
      [
        'mesoamerican-cycles',
        mesoamericanProvider,
        (p: Record<string, unknown>) => ({
          ...p,
          labels: { ...labelsOf(p), day_signs: [], haab_months: [] },
        }),
        'Not drawn: this chart was stored without the names of the day signs and the Haab periods; compute it again',
        mesoamericanCyclesWords('zh-CN').notStored,
      ],
    ] as const) {
      clearChartCache();
      const loose = provider as unknown as { compute: (...a: unknown[]) => Promise<unknown> };
      const real = loose.compute.bind(provider);
      vi.spyOn(loose, 'compute').mockImplementation(async (...a) =>
        change((await real(...a)) as Record<string, unknown>),
      );
      // A person nobody has computed yet (the cache and the store hold nothing), so the provider is asked.
      const fresh = await mk({ name: `Fresh ${kind} ${en.length}` });
      const r0 = (await records()).length;
      const a0 = (await audits()).length;
      expect(zh, kind).toMatch(/[\u4e00-\u9fff]/);
      for (const [language, detail] of [
        ['en', en],
        ['zh-CN', zh],
      ] as const) {
        const json = await problem(
          await send(kind, { language }, fresh),
          422,
          'VALIDATION_FAILED',
          'CHART_NOT_COMPUTABLE',
          detail,
        );
        expect(json.errors?.[0]?.pointer, kind).toBe('/body/chart');
      }
      expect(await records(), kind).toHaveLength(r0);
      expect(await audits(), kind).toHaveLength(a0);
      vi.restoreAllMocks();
      clearChartCache();
    }
  });
});

describe('the approximate birth time is said as each picture needs it', () => {
  const SAYS = {
    'vedic-ashtakavarga':
      /Birth time approximate: the Ascendant, the houses and what depends on them may be wrong/,
    'kp-sublords': /Birth time approximate: the longitudes, the lords and the cusps may be wrong\./,
    'western-counts': /Birth time approximate: the double hour/,
  } as const;
  const SAYS_ZH = {
    'kp-sublords': '出生时间是大约值：位置、守护星和宫头可能不准。',
  } as const;

  it('the Ashtakavarga says the Vedic sentence, KP its own, the counts the shared one; the facing and the cycles say nothing of the time; an exact time says nothing', async () => {
    await configure(OPEN_WITH_PLACE);
    const rough = await mk({ name: 'Rough Time', birth: { ...BORN, time_known: 'approximate' } });
    const exact = await mk({ name: 'Exact Time' });
    const words = async (id: string, kind: Kind, language = 'en') =>
      allTexts(await svgOf(kind, { language, header: 'full' }, id)).join('\n');
    for (const kind of Object.keys(SAYS) as (keyof typeof SAYS)[]) {
      expect(await words(rough, kind), kind).toMatch(SAYS[kind]);
      expect(await words(exact, kind), kind).not.toMatch(/approximate/i);
    }
    expect(await words(rough, 'kp-sublords', 'zh-CN')).toContain(SAYS_ZH['kp-sublords']);
    for (const kind of ['fengshui-facing', 'mesoamerican-cycles'] as const)
      for (const language of ['en', 'zh-CN', 'zh-TW'])
        expect(await words(rough, kind, language), `${kind} ${language}`).not.toMatch(
          /approximate|大约|大約|时辰|時辰|year read|所读年份|所讀年份/i,
        );
  });
});

describe('the system is off: CHART_SYSTEM_OFF before anything is computed, for the four kinds that have a switch', () => {
  it('refuses at /body/chart with a fixed sentence per system, writes nothing and computes nothing; the other systems and the built-in charts are not refused', async () => {
    await configure(OPEN_WITH_PLACE);
    try {
      for (const kind of KINDS.filter((k) => k !== 'western-counts')) {
        const provider = PROVIDER[kind] as string;
        await c.ok(
          c.patch('/api/settings/charts', { [GROUP[provider] as string]: { enabled: false } }),
        );
        const spies = [vedicProvider, kpProvider, fengShuiProvider, mesoamericanProvider].map((p) =>
          vi.spyOn(p, 'compute' as never),
        );
        const r0 = (await records()).length;
        for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
          const json = await problem(
            await send(kind, over),
            422,
            'VALIDATION_FAILED',
            'CHART_SYSTEM_OFF',
            SYSTEM_OFF[provider],
          );
          expect(json.errors?.[0]?.pointer).toBe('/body/chart');
        }
        for (const spy of spies) expect(spy).not.toHaveBeenCalled();
        expect(await records()).toHaveLength(r0);
        // The kinds of the other systems are not refused, and the built-in charts have no switch.
        for (const other of KINDS.filter((k) => PROVIDER[k] !== provider))
          expect((await send(other, { preview: true })).status, `${provider} off, ${other}`).toBe(
            200,
          );
        vi.restoreAllMocks();
        await c.ok(
          c.patch('/api/settings/charts', { [GROUP[provider] as string]: { enabled: true } }),
        );
      }
    } finally {
      await c.ok(
        c.patch('/api/settings/charts', {
          vedic: { enabled: true },
          kp: { enabled: true },
          mesoamerican: { enabled: true },
          feng_shui: { enabled: true },
        }),
      );
    }
    for (const kind of KINDS) expect((await send(kind, { preview: true })).status).toBe(200);
  });

  it('a closed gate answers before the switch: nothing is said about a system the file may not carry', async () => {
    await configure(CLOSED_CHART);
    await c.ok(c.patch('/api/settings/charts', { kp: { enabled: false } }));
    try {
      await problem(await send('kp-sublords'), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { kp: { enabled: true } }));
    }
  });

  it('the file export has no picture for the provider id `kp`: it is not a kind, and the request schema refuses it', async () => {
    await configure(OPEN_WITH_PLACE);
    const r0 = (await records()).length;
    expect((await send('kp')).status).toBe(422);
    expect(await records()).toHaveLength(r0);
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
        for (const secret of ['mara', 'gatekeeper', 'orchid', '1990', '0315', 'pudong'])
          expect(disposition.toLowerCase(), secret).not.toContain(secret);
      }
  });
});

describe('the style of the families `vedic`, `western` and `cycles`', () => {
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

  it('each kind takes the style of ITS family; a style that is gone falls back to the default and says so, only for the kinds of that family', async () => {
    await configure(OPEN_WITH_PLACE);
    try {
      for (const family of ['vedic', 'western', 'cycles'] as const) {
        await forceStyles({ [family]: 'vanished-style' });
        for (const kind of KINDS) {
          const res = await send(kind);
          expect(res.status, kind).toBe(200);
          expect(res.headers.get('x-chart-style'), `${family} ${kind}`).toBe(
            'chart-style-default@1.0.0',
          );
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

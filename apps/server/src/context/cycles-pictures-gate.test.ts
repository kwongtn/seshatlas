// MM.D gate matrix of the PICTURE export of the three calendar and cycle diagrams (style family `cycles`): `mesoamerican-birth`,
// `fengshui-mansions` and `fengshui-plate` (docs/handoffs/mm-diagrams-status.md 3.1, 3.2 and 5.1; ADR-0132, ADR-0133). The file leaves
// through the one existing route (POST /api/entities/:id/charts/export), so it takes the consent gate and the CHART gate in that
// order and failing closed:
//  - chart gate closed (`strip`, `pseudonymize` without keep_birth_data, or month coarsening under a profile): 409 CHARTS_WITHHELD.
//    Every payload of these providers is birth data (SPEC 12.9 and 12.14, Egress: a Long Count gives back the exact date, the Kua
//    year and the flying stars of a typed property are derived from the birth and the facing), so there is no way round it.
//  - NO PLACE GATE: the three read no birth place. `keep_locations` changes nothing in the picture, a person with no place is drawn,
//    the backstop `sceneCarriesPlace` is not widened for them, and the route applies it to this family like any other (the plate's
//    facing and sitting marks are on the layer `degrees`, compass degrees and not a place). Only the header `full`
//    writes the place NAME, and it is refused where the place may not leave, as for every picture.
//  - the system is off: 422 CHART_SYSTEM_OFF before anything is computed.
//  - a chart that has no picture to draw (no facing for the plate, no gender for the compass): 422 CHART_NOT_COMPUTABLE.
// The values are computed by the repository's own provider, not published values (15 March 1990 civil date: Tzolk'in 7 Akbal, position
// 163 of 260). The probe entity is a property that also has a gender and a birth, so that one entity serves all three kinds.
import type {
  EntityCharts,
  EntityView,
  FengShuiPayload,
  MesoamericanPayload,
} from '@seshatlas/core';
import { fengShuiProvider, mesoamericanProvider, stripPhones } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, exportRecords, settings } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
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
const PSEUDONYM = 'Orchid Cycles';
const KINDS = ['mesoamerican-birth', 'fengshui-mansions', 'fengshui-plate'] as const;
type Kind = (typeof KINDS)[number];
const PROVIDER: Record<Kind, string> = {
  'mesoamerican-birth': 'mesoamerican',
  'fengshui-mansions': 'feng-shui',
  'fengshui-plate': 'feng-shui',
};
const FILE_WORD: Record<Kind, string> = {
  'mesoamerican-birth': 'mesoamerican-birth',
  'fengshui-mansions': 'fengshui-mansions',
  'fengshui-plate': 'fengshui-plate',
};
const HEADERS = ['minimal', 'label', 'full'] as const;
type Header = (typeof HEADERS)[number];
const DENSITIES = ['glyphs', 'labelled', 'full'] as const;
/** The owner's label of the Dreamspell panel (status 5.5): in the header line, the panel, the title and the description. */
const LABEL = 'Dreamspell count (modern, 1990), not the traditional count';
const SYSTEM_OFF: Record<string, string> = {
  mesoamerican: 'The Mesoamerican chart is switched off in Settings.',
  'feng-shui': 'The Feng Shui chart is switched off in Settings.',
};
/** What a refusal, a record or a file name must never carry of the person. */
const SECRETS = ['Mara', 'Gatekeeper', '1990', 'Pudong', '31.23', '121.47'];

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', {
      mesoamerican: { enabled: true },
      feng_shui: { enabled: true },
    }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: NAME,
        aliases: ['Mara G'],
        pseudonym: PSEUDONYM,
        gender: 'female',
        birth: BORN,
        property: { facing_degrees: 165, period: 9 },
      }),
      201,
    )
  ).id;
  // The owner's page stores a snapshot first: no picture may serve it where its system is off.
  await c.ok(c.get(`/api/entities/${entityId}`));
}, 60_000);
afterAll(() => s.close());
afterEach(() => vi.restoreAllMocks());

type Profile = 'none' | 'pseudonymize' | 'strip';
interface Case {
  name: string;
  profile: Profile;
  keep_birth_data: boolean;
  keep_locations: boolean;
  coarsen_dates: 'month' | null;
  /** What `chartsMayLeave` says: the only gate of the picture itself. */
  chart: boolean;
  /** What `chartPlaceMayLeave` says: it gates the header `full` (the place NAME) and nothing in the picture. */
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

const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const audits = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')),
  );

type Over = Record<string, unknown>;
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
  // A refusal says nothing of the person: no name, no date, no coordinate, no place.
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
          for (const secret of [...SECRETS, '<svg'])
            expect(held, `${where} ${secret}`).not.toContain(secret);
          // The preview is the same bytes and writes nothing.
          const preview = await send(kind, { header, preview: true });
          expect(await preview.text(), where).toBe(svg);
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          // The file never carries the name; the label is the pseudonym and only when the header asks for it; birth and place only with `full`.
          const words = allTexts(svg).join('\n');
          for (const secret of [NAME, 'Mara', 'Gatekeeper', 'Mara G', '31.23', '121.47'])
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
  it('the Mesoamerican picture names its count in the header, whatever the options, and has no line about the birth time', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const density of DENSITIES) {
      const svg = await (
        await send('mesoamerican-birth', { options: { density }, preview: true })
      ).text();
      // The header line, the panel, the title and the description all say which count the second panel is.
      expect(faceTexts(svg), density).toContain(LABEL);
      expect(allTexts(svg).filter((t) => t.includes(LABEL)).length, density).toBeGreaterThanOrEqual(
        3,
      );
      // Only the options the kind has: the density, nothing of the Feng Shui.
      expect(optionsLine(svg), density).toBe(
        `As of ${AS_OF}; Detail: ${{ glyphs: 'symbols', labelled: 'names', full: 'full' }[density]}`,
      );
    }
    const svg = await (await send('mesoamerican-birth', { preview: true })).text();
    // The traditional count: 13 * (13 - 1) + 7 (computed, not a published value; the Long Count 12.18.16.16.3).
    expect(faceTexts(svg)).toContain('position 163 of 260');
  });

  it('the Feng Shui pictures name the orientation, and the plate also the plate drawn; only the options the kind has', async () => {
    await configure(OPEN_WITH_PLACE);
    const line = async (kind: Kind, options: Over) =>
      optionsLine(await (await send(kind, { options, preview: true })).text());
    expect(await line('fengshui-mansions', {})).toBe(
      `As of ${AS_OF}; Detail: names; Orientation: South at the top`,
    );
    expect(await line('fengshui-mansions', { orientation: 'north_up', density: 'glyphs' })).toBe(
      `As of ${AS_OF}; Detail: symbols; Orientation: North at the top`,
    );
    expect(await line('fengshui-plate', {})).toBe(
      `As of ${AS_OF}; Detail: names; Orientation: South at the top; Plate: flying stars`,
    );
    expect(await line('fengshui-plate', { orientation: 'north_up', density: 'full' })).toBe(
      `As of ${AS_OF}; Detail: full; Orientation: North at the top; Plate: flying stars`,
    );
    // The orientation turns the picture.
    const south = await (await send('fengshui-mansions', { preview: true })).text();
    const north = await (
      await send('fengshui-mansions', { options: { orientation: 'north_up' }, preview: true })
    ).text();
    expect(north).not.toBe(south);
  });

  it('an option the kind lacks is refused 422 with the existing finding, so the header never claims one that was not used', async () => {
    await configure(OPEN_WITH_PLACE);
    const refused = async (kind: Kind, options: Over) => {
      const res = await send(kind, { options });
      const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
      expect(res.status, `${kind} ${JSON.stringify(options)}`).toBe(422);
      expect(json.errors?.[0], `${kind} ${JSON.stringify(options)}`).toMatchObject({
        code: 'CHART_OPTION_NOT_FOR_CHART',
      });
    };
    for (const options of [
      { orientation: 'north_up' },
      { plate: 'annual' },
      { layers: { houses: true } },
      { order: 'rtl' },
      { period: 'natal' },
      { fly_from: 3 },
    ])
      await refused('mesoamerican-birth', options);
    for (const options of [{ plate: 'natal' }, { layout: 'vertical' }, { gods: true }])
      await refused('fengshui-mansions', options);
    for (const options of [{ layers: { houses: true } }, { order: 'ltr' }, { fly_from: 0 }])
      await refused('fengshui-plate', options);
    // A value the option does not have is refused by the schema.
    for (const options of [{ orientation: 'east_up' }, { plate: 'weekly' }])
      expect((await send('fengshui-plate', { options })).status).toBe(422);
    // What each kind does have is accepted.
    expect(
      (await send('mesoamerican-birth', { options: { density: 'glyphs' }, preview: true })).status,
    ).toBe(200);
    expect(
      (
        await send('fengshui-mansions', {
          options: { density: 'full', orientation: 'north_up' },
          preview: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await send('fengshui-plate', {
          options: { density: 'full', orientation: 'north_up', plate: 'natal' },
          preview: true,
        })
      ).status,
    ).toBe(200);
  });
});

describe('the Feng Shui plate asked for without a stored annual part falls back as the builder does, with a typed note', () => {
  const plateLine = async (options: Over) => {
    const svg = await (await send('fengshui-plate', { options, preview: true })).text();
    return { svg, header: optionsLine(svg) ?? '', words: allTexts(svg).join('\n') };
  };
  const setTarget = (target: string | null) =>
    c.ok(c.patch('/api/settings/charts', { feng_shui: { target } }));

  it('no typed year or date: annual and monthly are the natal plate with the note, and the header names the plate that was drawn', async () => {
    await configure(OPEN_WITH_PLACE);
    await setTarget(null);
    const natal = await plateLine({});
    expect(natal.header).toContain('Plate: flying stars');
    expect(natal.words).not.toContain('is not in this chart');
    for (const [asked, note] of [
      ['annual', 'The annual plate is not in this chart.'],
      ['monthly', 'The monthly plate is not in this chart.'],
    ] as const) {
      const r = await plateLine({ plate: asked });
      expect(r.words, asked).toContain(note);
      expect(r.header, asked).toContain('Plate: flying stars');
      expect(r.header, asked).not.toContain(
        asked === 'annual' ? 'Plate: annual' : 'Plate: monthly',
      );
      expect(r.words, asked).toContain('Feng Shui, Flying Stars plate');
    }
  });

  it('a typed year gives the annual plate, and the monthly one falls back; a typed date gives both', async () => {
    await configure(OPEN_WITH_PLACE);
    try {
      await setTarget('2026');
      const annual = await plateLine({ plate: 'annual' });
      expect(annual.header).toContain('Plate: annual');
      expect(annual.words).toContain('Feng Shui, annual stars plate');
      expect(annual.words).not.toContain('is not in this chart');
      const monthlyOfYear = await plateLine({ plate: 'monthly' });
      expect(monthlyOfYear.words).toContain('The monthly plate is not in this chart.');
      expect(monthlyOfYear.header).toContain('Plate: flying stars');
      await setTarget('2026-03-05');
      const monthly = await plateLine({ plate: 'monthly' });
      expect(monthly.header).toContain('Plate: monthly');
      expect(monthly.words).toContain('Feng Shui, monthly stars plate');
      expect(monthly.words).not.toContain('is not in this chart');
      // The date typed in Settings is not a birth detail of the file: it is a setting, and the file does not repeat it.
      for (const r of [annual, monthly]) expect(r.words).not.toContain('2026-03-05');
    } finally {
      await setTarget(null);
    }
  });
});

describe('a chart that has no picture to draw is refused as cannot be drawn, the same as for the other pictures', () => {
  it('the plate of a person with no property, the compass of one with no gender, the birth page of one with no birth', async () => {
    await configure(OPEN_WITH_PLACE);
    const mk = async (name: string, over: Over) =>
      (
        await c.ok<EntityView>(
          c.post('/api/entities', { type: 'person', name, pseudonym: `Orchid ${name}`, ...over }),
          201,
        )
      ).id;
    const noProperty = await mk('Nora Nofacing', { gender: 'female', birth: BORN });
    const noGender = await mk('Gus Nogender', { birth: BORN });
    const noBirth = await mk('Bea Nobirth', { gender: 'female' });
    const r0 = (await records()).length;
    // A Kua is there, a plate is not: the compass is drawn, the plate is not.
    expect((await send('fengshui-mansions', { preview: true }, noProperty)).status).toBe(200);
    const plate = await problem(
      await send('fengshui-plate', {}, noProperty),
      422,
      'VALIDATION_FAILED',
      'CHART_NOT_COMPUTABLE',
      'This chart cannot be calculated.',
    );
    expect(plate.errors?.[0]?.pointer).toBe('/body/chart');
    // No gender, no property: no Feng Shui chart at all (the provider's own sentence), and no birth page without a birth.
    for (const [kind, id] of [
      ['fengshui-mansions', noGender],
      ['fengshui-plate', noGender],
      ['mesoamerican-birth', noBirth],
    ] as const) {
      const res = await send(kind, {}, id);
      expect(res.status, kind).toBe(422);
      const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
      expect(json.errors?.[0], kind).toMatchObject({
        code: 'CHART_NOT_COMPUTABLE',
        pointer: '/body/chart',
      });
      expect(JSON.stringify(json), kind).not.toMatch(/Nogender|Nobirth|Gus|Bea/);
    }
    expect(await records()).toHaveLength(r0);
  });
});

describe('no place gate: the three read no birth place, so the place settings change nothing in the picture', () => {
  it('the file is the same bytes where the place may leave and where it may not, in every detail, theme and language', async () => {
    for (const kind of KINDS)
      for (const density of DENSITIES)
        for (const theme of ['light', 'print'])
          for (const language of ['en', 'zh-CN']) {
            const over = {
              options: { density },
              theme,
              language,
              preview: true,
              text_mode: undefined,
            };
            await configure(OPEN_WITH_PLACE);
            const withPlace = await (await send(kind, over)).text();
            await configure(OPEN_NO_PLACE);
            const res = await send(kind, over);
            expect(res.status, `${kind} ${density} ${theme} ${language}`).toBe(200);
            expect(await res.text(), `${kind} ${density} ${theme} ${language}`).toBe(withPlace);
          }
  });

  it('two people who differ only in their birth place give the same file where the place may not leave', async () => {
    await configure(OPEN_NO_PLACE);
    const mk = async (name: string, location: object) =>
      (
        await c.ok<EntityView>(
          c.post('/api/entities', {
            type: 'property',
            name,
            pseudonym: `Orchid ${name}`,
            gender: 'female',
            birth: { ...BORN, location },
            property: { facing_degrees: 165, period: 9 },
          }),
          201,
        )
      ).id;
    const a = await mk('Twin A', PLACE);
    const b = await mk('Twin B', { name: 'Reykjavik', lat: 64.15, lon: -21.9 });
    for (const kind of KINDS)
      for (const density of DENSITIES) {
        const over = { options: { density }, preview: true };
        const [x, y] = [await send(kind, over, a), await send(kind, over, b)];
        const svg = await x.text();
        expect(await y.text(), `${kind} ${density}`).toBe(svg);
        for (const secret of ['Pudong', 'Reykjavik', '31.23', '64.15', '121.47', '21.9'])
          expect(svg, `${kind} ${density} ${secret}`).not.toContain(secret);
      }
  });

  it('a person with NO birth place recorded is drawn all the same, with the gate open or closed: no kind is refused for a place', async () => {
    const bare = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'property',
        name: 'Nora Placeless',
        pseudonym: 'Orchid Bare',
        gender: 'female',
        birth: { ...BORN, location: undefined },
        property: { facing_degrees: 165, period: 9 },
      }),
      201,
    );
    for (const k of [OPEN_WITH_PLACE, OPEN_NO_PLACE]) {
      await configure(k);
      for (const kind of KINDS) {
        const r0 = (await records()).length;
        expect((await send(kind, {}, bare.id)).status, `${k.name} ${kind}`).toBe(200);
        expect(await records()).toHaveLength(r0 + 1);
      }
    }
  });

  describe('the fail-closed backstop `sceneCarriesPlace` is not widened for them and is not switched off for them', () => {
    let meso: MesoamericanPayload;
    let feng: FengShuiPayload;
    beforeAll(async () => {
      const charts = await c.ok<EntityCharts>(
        c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`),
      );
      meso = charts.charts.find((x) => x.provider_id === 'mesoamerican')
        ?.payload as MesoamericanPayload;
      feng = charts.charts.find((x) => x.provider_id === 'feng-shui')?.payload as FengShuiPayload;
      expect(meso, 'the Mesoamerican payload').toBeDefined();
      expect(feng, 'the Feng Shui payload').toBeDefined();
    });
    const scene = (kind: Kind, options: Over = {}) =>
      buildExportScene(
        { kind, language: 'en', options, as_of: AS_OF },
        { mesoamerican: meso, fengShui: feng },
      );

    it('no key and no layer of the birth page or the compass is the place, at any density', () => {
      for (const kind of ['mesoamerican-birth', 'fengshui-mansions'] as const)
        for (const density of DENSITIES) {
          const built = scene(kind, { density });
          expect(built, `${kind} ${density}`).not.toBeNull();
          expect(sceneCarriesPlace(built as never), `${kind} ${density}`).toBe(false);
        }
    });

    it('the plate has no key and no layer that is the place (its facing and sitting marks are on the layer `degrees`), at any density, plate and orientation', () => {
      for (const options of [{}, { plate: 'annual' }, { orientation: 'north_up' }] as Over[])
        for (const density of DENSITIES) {
          const built = scene('fengshui-plate', { density, ...options });
          expect(built, `${density}`).not.toBeNull();
          const names = (built as NonNullable<typeof built>).layers.map((l) => l.name);
          expect(names, `${density}`).not.toContain('angles');
          expect(names, `${density}`).not.toContain('houses');
          expect(sceneCarriesPlace(built as never), `${density} ${JSON.stringify(options)}`).toBe(
            false,
          );
        }
      // The marks are really there, on the layer `degrees`.
      expect(
        scene('fengshui-plate')?.layers.find((l) => l.name === 'degrees')?.nodes.length,
      ).toBeGreaterThan(0);
    });

    it('the route applies the backstop to the cycles family: a picture of any of the three that carries a place layer or key is refused with INTERNAL, nothing is served or written, where the place may not leave', async () => {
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
          ['angles', 'cycles.harmless'],
          ['houses', 'cycles.harmless'],
          ['stars', 'western.houses.1'],
          ['stars', 'cycles.mark.asc'],
        ] as const) {
          leak(layer(name, key));
          const r0 = (await records()).length;
          const res = await send(kind);
          expect(res.status, `${kind} ${name} ${key}`).toBe(500);
          expect(((await res.json()) as { code: string }).code).toBe('INTERNAL');
          expect(await records(), `${kind} ${name} ${key}`).toHaveLength(r0);
          vi.restoreAllMocks();
        }
      // The honest pictures pass it where the place may not leave, with no exemption.
      for (const kind of KINDS)
        expect((await send(kind, { preview: true })).status, kind).toBe(200);
      expect(
        faceTexts(await (await send('fengshui-plate', { preview: true })).text()).some((t) =>
          /Facing|Sitting/i.test(t),
        ),
      ).toBe(true);
    });
  });
});

describe('the facing of a property is a part derived from a typed fact: it leaves only through the chart gate, as chart text', () => {
  it('the plate at full detail names the facing degrees, the compass and the birth page never do, and a closed chart gate refuses before any of it', async () => {
    await configure(OPEN_WITH_PLACE);
    const plate = await (
      await send('fengshui-plate', { options: { density: 'full' }, preview: true })
    ).text();
    expect(allTexts(plate).join('\n')).toMatch(/165\.0|165°/);
    for (const kind of ['fengshui-mansions', 'mesoamerican-birth'] as const)
      expect(
        allTexts(
          await (await send(kind, { options: { density: 'full' }, preview: true })).text(),
        ).join('\n'),
        kind,
      ).not.toMatch(/165\.0|165°/);
    // Where the chart gate is closed the facing is in no answer, and nothing is written; where it is open it is in no record.
    await configure(CLOSED_CHART);
    const r0 = (await records()).length;
    const refused = await send('fengshui-plate', { options: { density: 'full' } });
    await problem(refused, 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    expect(await records()).toHaveLength(r0);
    await configure(OPEN_WITH_PLACE);
    expect((await send('fengshui-plate', { options: { density: 'full' } })).status).toBe(200);
    expect(JSON.stringify([(await records()).at(-1), (await audits()).at(-1)])).not.toMatch(
      /165\.0|facing/,
    );
    // The property itself is a fact of the entity, never a field of a file or a record.
    expect(plate).not.toMatch(/facing_degrees|"property"/);
  });
});

describe('the system is off: CHART_SYSTEM_OFF before anything is computed, for each of the three kinds', () => {
  it('refuses at /body/chart with a fixed sentence per system, writes nothing and computes nothing; the other system and the built-in charts are not refused', async () => {
    await configure(OPEN_WITH_PLACE);
    try {
      for (const [group, off, other] of [
        ['mesoamerican', 'mesoamerican-birth', 'fengshui-mansions'],
        ['feng_shui', 'fengshui-mansions', 'mesoamerican-birth'],
        ['feng_shui', 'fengshui-plate', 'mesoamerican-birth'],
      ] as const) {
        await c.ok(c.patch('/api/settings/charts', { [group]: { enabled: false } }));
        const compute = vi.spyOn(mesoamericanProvider, 'compute');
        const computeFeng = vi.spyOn(fengShuiProvider, 'compute');
        const r0 = (await records()).length;
        for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
          const json = await problem(
            await send(off, over),
            422,
            'VALIDATION_FAILED',
            'CHART_SYSTEM_OFF',
            SYSTEM_OFF[PROVIDER[off]],
          );
          expect(json.errors?.[0]?.pointer).toBe('/body/chart');
        }
        expect(compute).not.toHaveBeenCalled();
        expect(computeFeng).not.toHaveBeenCalled();
        expect(await records()).toHaveLength(r0);
        // The other system is not refused; a built-in chart has no switch.
        expect((await send(other, { preview: true })).status, `${group} off, ${other}`).toBe(200);
        expect(
          (
            await c.post(`/api/entities/${entityId}/charts/export`, {
              ...body(off),
              chart: 'western',
            })
          ).status,
        ).toBe(200);
        vi.restoreAllMocks();
        await c.ok(c.patch('/api/settings/charts', { [group]: { enabled: true } }));
      }
    } finally {
      await c.ok(
        c.patch('/api/settings/charts', {
          mesoamerican: { enabled: true },
          feng_shui: { enabled: true },
        }),
      );
    }
    for (const kind of KINDS) expect((await send(kind, { preview: true })).status).toBe(200);
  });

  it('a closed gate answers before the switch: nothing is said about a system the file may not carry', async () => {
    await configure(CLOSED_CHART);
    await c.ok(c.patch('/api/settings/charts', { mesoamerican: { enabled: false } }));
    try {
      await problem(await send('mesoamerican-birth'), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { mesoamerican: { enabled: true } }));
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

  it('a PNG is exactly the size asked on its long side (the birth page is taller than wide), with nothing hidden in it', async () => {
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

  it('the default SVG is outlined: paths, no <text>, no font stack; every language and density draws, twice the same bytes', async () => {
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
    // The outlined file of a record says so.
    for (const kind of KINDS) {
      const res = await send(kind, { text_mode: undefined });
      expect(res.status).toBe(200);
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
          new RegExp(
            `^attachment; filename="seshatlas-${FILE_WORD[kind]}-${AS_OF}-[0-9a-f]{6}\\.${format}"$`,
          ),
        );
        for (const secret of ['mara', 'gatekeeper', 'orchid', '1990', '0315', 'pudong', '3123'])
          expect(disposition.toLowerCase(), secret).not.toContain(secret);
      }
  });
});

describe('the style of the cycles family', () => {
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

  it('a style that is gone falls back to the default for all three, says why in x-chart-style-fallback, and the record names the default', async () => {
    await configure(OPEN_WITH_PLACE);
    await forceStyles({ cycles: 'vanished-style' });
    try {
      for (const kind of KINDS) {
        const res = await send(kind);
        expect(res.status, kind).toBe(200);
        expect(res.headers.get('x-chart-style'), kind).toBe('chart-style-default@1.0.0');
        expect(res.headers.get('x-chart-style-fallback'), kind).toBe(
          'not_installed:vanished-style',
        );
        expect(await res.text()).toContain('style chart-style-default@1.0.0');
        expect((await records()).at(-1)?.chart_ref?.style, kind).toBe('chart-style-default@1.0.0');
      }
    } finally {
      await forceStyles({});
    }
    // With no choice made there is no fallback header at all.
    for (const kind of KINDS)
      expect(
        (await send(kind, { preview: true })).headers.get('x-chart-style-fallback'),
      ).toBeNull();
  });
});

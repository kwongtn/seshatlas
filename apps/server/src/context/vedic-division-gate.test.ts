// MM.D V-3 gate matrix of the `division` option of the two Vedic squares (the same twelve boxes drawn for a divisional chart, D1 to D60, from the
// `vargas` block of the payload). The file leaves through the one existing route (POST /api/entities/:id/charts/export), so the option takes the
// consent gate, the chart gate and the place gate in that order and failing closed, exactly as the squares of MM.5f do (vedic-pictures-gate.test.ts):
//  - chart gate closed: 409 CHARTS_WITHHELD. The header `full` where the place may not leave: 409 HEADER_WITHHELD.
//  - the place may not leave: the division's Ascendant is withheld as the birth chart's is: South has NO Ascendant mark, North is refused CHART_NEEDS_PLACE,
//    though a snapshot made WITH the place (and the block on) sits in the database (the stored one is never served: the chart is computed again).
//  - a division the payload does not hold (the block is off, the pack has no table, the set lacks it) is a typed 422 CHART_DIVISION_NOT_HELD at
//    /body/options/division, with a fixed sentence, for the preview, the PNG and the outlined file too: never the birth chart in its place, and before
//    the place is asked. `d1`, or no option, is the birth chart whatever the block says.
//  - a value that is not a division (d5, d6, d8, d11 are held back) is refused by the request schema; `division` on another picture is
//    CHART_OPTION_NOT_FOR_CHART.
// The record and the audit line hold what they hold for every option (none of them is kept): no `division`. The probe is the chart of mm-5a-status 7.4
// (1990-01-15 12:00 IST at Ayodhya); nothing below pins a computed value except that a sign is where the payload's own row puts it.
import type { EntityCharts, EntityView, VedicPayload } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { buildExportScene, sceneCarriesPlace } from './charts-export-scene.js';

let s: TestServer;
let c: TestClient;
let entityId: string;
const AS_OF = '2026-06-15';
const PLACE = { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 };
const BORN = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: PLACE,
};
const NAME = 'Mara Dividend';
const PSEUDONYM = 'Orchid Division';
const KINDS = ['vedic-north', 'vedic-south'] as const;
type Kind = (typeof KINDS)[number];
const HEADERS = ['minimal', 'label', 'full'] as const;
type Header = (typeof HEADERS)[number];
const ABBREVIATIONS = ['Su', 'Mo', 'Ma', 'Me', 'Ju', 'Ve', 'Sa', 'Ra', 'Ke'];
const CAPTION = 'Division D9, Navamsa';
const NEEDS_PLACE =
  'The North Indian chart is drawn from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting';
const NOT_HELD = {
  block_off:
    'The divisional charts are switched off in Settings: switch them on, or draw the birth chart (D1)',
  not_held:
    'The set of divisions in use does not hold this division: choose another set in Settings, or another division',
} as const;

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  // The divisional charts are on BEFORE the owner's page stores its snapshot: the stored one has the block and its Ascendant column.
  await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true, vargas: true } }));
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: NAME,
        aliases: ['Mara D'],
        pseudonym: PSEUDONYM,
        birth: BORN,
      }),
      201,
    )
  ).id;
  await c.ok(c.get(`/api/entities/${entityId}`));
  const row = (await storedVedic())[0];
  expect(row, 'a stored snapshot of the owner page').toBeDefined();
  const stored = row?.payload as VedicPayload;
  expect(stored.lagna.status).toBe('ok');
  expect(stored.vargas?.status).toBe('ok');
  if (stored.vargas?.status === 'ok') {
    expect(stored.vargas.lagna.status).toBe('ok');
    for (const r of stored.vargas.rows)
      expect(r.lagna, `D${r.varga} has an Ascendant`).not.toBeNull();
  }
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
afterEach(() => vi.restoreAllMocks());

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
];
const OPEN_NO_PLACE = CASES[2] as Case;
const OPEN_WITH_PLACE = CASES[3] as Case;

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
/** The `vedic` group of the settings, as the person sets it (a PATCH: null clears a key). */
const vedic = (v: Record<string, unknown>) => c.ok(c.patch('/api/settings/charts', { vedic: v }));

const records = async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const audits = async () =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_export')),
  );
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

type Over = Record<string, unknown>;
const body = (chart: string, over: Over = {}) => ({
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
/** A request for a division: `options` carries it (and anything else the test adds). */
const send = (chart: string, over: Over = {}, id = entityId) =>
  c.post(`/api/entities/${id}/charts/export`, body(chart, over));
const division = (d: string, more: Over = {}) => ({ options: { division: d, ...more } });

const faceTexts = (svg: string) =>
  [...svg.matchAll(/<text\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
const allTexts = (svg: string) =>
  [...svg.matchAll(/<(?:text|title|desc)\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
const hasAsc = (svg: string) => faceTexts(svg).includes('Asc');
const hasAnglesLayer = (svg: string) => svg.includes('<g id="angles">');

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
  // A refusal says nothing of the person or of what was asked: no name, date, coordinate, place, sign or the division's number.
  for (const secret of [
    'Mara',
    'Dividend',
    '1990',
    'Ayodhya',
    '26.79',
    '82.19',
    'Mesha',
    'd9',
    'D9',
  ])
    expect(text, secret).not.toContain(secret);
  return json;
}

/** What each cell of the matrix must answer. */
function answer(k: Case, kind: Kind, header: Header) {
  if (!k.chart)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'CHARTS_WITHHELD' } as const;
  if (header === 'full' && !k.place)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'HEADER_WITHHELD' } as const;
  if (kind === 'vedic-north' && !k.place)
    return { status: 422, code: 'VALIDATION_FAILED', finding: 'CHART_NEEDS_PLACE' } as const;
  return { status: 200 } as const;
}

describe.each(CASES)('the division D9, $name', (k) => {
  for (const kind of KINDS)
    describe(kind, () => {
      it('answers as the gates say for every header: a typed refusal that writes nothing, or a file with one record that holds no division', async () => {
        await configure(k);
        for (const header of HEADERS) {
          const where = `${kind} ${header}`;
          const r0 = (await records()).length;
          const a0 = (await audits()).length;
          const want = answer(k, kind, header);
          const res = await send(kind, { header, ...division('d9') });
          if (want.status !== 200) {
            await problem(res, want.status, want.code, want.finding);
            expect(await records(), where).toHaveLength(r0);
            expect(await audits(), where).toHaveLength(a0);
            continue;
          }
          expect(res.status, where).toBe(200);
          const svg = await res.text();
          // One record and one audit line, and what they hold for every other option: the view and no option; never the picture or the division.
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          const rec = (await records()).at(-1);
          expect(rec?.chart_ref, where).toEqual({
            kind: 'entity_chart',
            providers: ['vedic'],
            as_of: AS_OF,
            language: 'en',
            format: 'svg',
            view: kind,
            style: 'chart-style-default@1.0.0',
            text_mode: 'live',
            theme: 'light',
            header,
          });
          const held = JSON.stringify([rec, (await audits()).at(-1)]);
          for (const secret of [
            'Mara',
            'Dividend',
            '1990',
            'Ayodhya',
            '26.79',
            '82.19',
            '<svg',
            'division',
            'Navamsa',
          ])
            expect(held, `${where} ${secret}`).not.toContain(secret);
          // The preview is the same bytes and writes nothing.
          const preview = await send(kind, { header, preview: true, ...division('d9') });
          expect(await preview.text(), where).toBe(svg);
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          // The file says which division it draws, in the picture, the title and the description; and never the name, the date or (below `full`) the place.
          const faces = faceTexts(svg);
          expect(faces, where).toContain(CAPTION);
          expect(svg.match(/<title[^>]*>([^<]*)</)?.[1], where).toContain(CAPTION);
          expect(svg.match(/<desc[^>]*>([^<]*)</)?.[1], where).toMatch(/^Division D9, Navamsa\./);
          expect(
            faces.filter((t) => ABBREVIATIONS.includes(t)).sort(),
            `${where} the nine grahas`,
          ).toEqual([...ABBREVIATIONS].sort());
          // No degree and no retrograde mark: the block holds the sign only.
          expect(
            faces.filter((t) => /°/.test(t)),
            where,
          ).toEqual([]);
          expect(hasAsc(svg), `${where} Asc`).toBe(k.place);
          expect(hasAnglesLayer(svg), `${where} angles`).toBe(k.place);
          const words = allTexts(svg).join('\n');
          for (const secret of [NAME, 'Mara', 'Dividend', 'Mara D', '26.79', '82.19'])
            expect(words, `${where} ${secret}`).not.toContain(secret);
          expect(words.includes(PSEUDONYM), `${where} label`).toBe(header !== 'minimal');
          expect(words.includes('Ayodhya'), `${where} place`).toBe(header === 'full');
          expect(svg, where).not.toMatch(/<script|href|<image|url\(|<foreignObject/i);
        }
      });
    });
});

describe("the place withheld: the division's Ascendant goes with the birth chart's, though a snapshot with the place (and the block) is stored", () => {
  it('South D9 without the place is South D9 with it minus the Ascendant mark, and its sign boxes are the same', async () => {
    expect(
      (await storedVedic()).length,
      'the stored snapshot with the place is there',
    ).toBeGreaterThan(0);
    await configure(OPEN_WITH_PLACE);
    const withPlace = await (await send('vedic-south', division('d9', { density: 'full' }))).text();
    await configure(OPEN_NO_PLACE);
    const res = await send('vedic-south', division('d9', { density: 'full' }));
    expect(res.status).toBe(200);
    const without = await res.text();
    expect(hasAsc(withPlace) && hasAnglesLayer(withPlace)).toBe(true);
    expect(hasAsc(without) || hasAnglesLayer(without)).toBe(false);
    expect(allTexts(without).join('\n')).not.toMatch(/Ascendant|Lagna|Asc\b/);
    const rest = faceTexts(withPlace);
    rest.splice(rest.indexOf('Asc'), 1);
    expect(faceTexts(without)).toEqual(rest);
    // A different division differs: the Ascendant is not the one thing that moved.
    const d4 = await (await send('vedic-south', division('d4', { density: 'full' }))).text();
    expect(faceTexts(d4)).not.toEqual(faceTexts(without));
  });

  it('North D9 without the place is refused CHART_NEEDS_PLACE at /body/chart with the fixed sentence, for the preview and the PNG too', async () => {
    await configure(OPEN_NO_PLACE);
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const r0 = (await records()).length;
      const json = await problem(
        await send('vedic-north', { ...over, ...division('d9') }),
        422,
        'VALIDATION_FAILED',
        'CHART_NEEDS_PLACE',
        NEEDS_PLACE,
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      expect(await records()).toHaveLength(r0);
    }
  });

  it('a person with no birth place recorded: the same two answers, though the gate is open', async () => {
    await configure(OPEN_WITH_PLACE);
    const bare = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Nora Placeless',
        pseudonym: 'Orchid Bare',
        birth: { ...BORN, location: undefined },
      }),
      201,
    );
    await problem(
      await send('vedic-north', division('d9'), bare.id),
      422,
      'VALIDATION_FAILED',
      'CHART_NEEDS_PLACE',
      NEEDS_PLACE,
    );
    const south = await send('vedic-south', division('d9'), bare.id);
    expect(south.status).toBe(200);
    const svg = await south.text();
    expect(hasAsc(svg) || hasAnglesLayer(svg)).toBe(false);
    expect(faceTexts(svg)).toContain(CAPTION);
  });

  it('two people who differ only in their birth place give the same South D9 file where the place may not leave', async () => {
    await configure(OPEN_NO_PLACE);
    const mk = async (name: string, location: object) =>
      (
        await c.ok<EntityView>(
          c.post('/api/entities', {
            type: 'person',
            name,
            pseudonym: `Orchid ${name}`,
            birth: { ...BORN, location },
          }),
          201,
        )
      ).id;
    const a = await mk('Twin A', { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 });
    const b = await mk('Twin B', { name: 'Reykjavik', lat: 64.15, lon: -21.9 });
    for (const d of ['d2', 'd9', 'd60'])
      for (const density of ['glyphs', 'labelled', 'full'])
        for (const theme of ['light', 'print']) {
          const over = { ...division(d, { density }), theme, preview: true };
          const [x, y] = [await send('vedic-south', over, a), await send('vedic-south', over, b)];
          expect(await y.text(), `${d} ${density} ${theme}`).toBe(await x.text());
        }
  });
});

describe('d1 is the birth chart: no option, d1, and the block off are the same file', () => {
  it('draws the same bytes with no division, with d1, and with the block off', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS) {
      const none = await (await send(kind, { preview: true })).text();
      const d1 = await (await send(kind, { preview: true, ...division('d1') })).text();
      expect(d1, kind).toBe(none);
      expect(
        faceTexts(none).some((t) => t.startsWith('Division')),
        kind,
      ).toBe(false);
      await vedic({ vargas: null });
      try {
        const off = await send(kind, { preview: true, ...division('d1') });
        expect(off.status, kind).toBe(200);
        expect(await off.text(), `${kind} with the block off`).toBe(none);
      } finally {
        await vedic({ vargas: true });
      }
    }
  });
});

describe('a division the payload does not hold is a typed refusal, never the birth chart in its place', () => {
  it('the block is off: 422 CHART_DIVISION_NOT_HELD at /body/options/division, a fixed sentence, for both kinds, the preview, the PNG and the outlined file; before the place is asked', async () => {
    await vedic({ vargas: null });
    try {
      for (const k of [OPEN_WITH_PLACE, OPEN_NO_PLACE]) {
        await configure(k);
        const r0 = (await records()).length;
        for (const kind of KINDS)
          for (const over of [
            {},
            { preview: true },
            { format: 'png', text_mode: undefined },
            { text_mode: undefined, language: 'zh-CN' },
          ]) {
            const json = await problem(
              await send(kind, { ...over, ...division('d9') }),
              422,
              'VALIDATION_FAILED',
              'CHART_DIVISION_NOT_HELD',
              NOT_HELD.block_off,
            );
            expect(json.errors?.[0]?.pointer, `${kind} ${k.name}`).toBe('/body/options/division');
            // The place is not what is refused: no CHART_NEEDS_PLACE even for North where the place is closed.
            expect(json.errors?.map((e) => e.code)).not.toContain('CHART_NEEDS_PLACE');
          }
        expect(await records()).toHaveLength(r0);
      }
    } finally {
      await vedic({ vargas: true });
    }
    await configure(OPEN_WITH_PLACE);
    expect((await send('vedic-south', { preview: true, ...division('d9') })).status).toBe(200);
  });

  it('the set does not hold it (dashavarga has no D4): refused, though D9 and the birth chart of the same set are drawn', async () => {
    await configure(OPEN_WITH_PLACE);
    await vedic({ varga_set: 'dashavarga' });
    try {
      for (const kind of KINDS) {
        const r0 = (await records()).length;
        await problem(
          await send(kind, division('d4')),
          422,
          'VALIDATION_FAILED',
          'CHART_DIVISION_NOT_HELD',
          NOT_HELD.not_held,
        );
        expect(await records()).toHaveLength(r0);
        const d9 = await send(kind, { preview: true, ...division('d9') });
        expect(d9.status, kind).toBe(200);
        expect(faceTexts(await d9.text())).toContain(CAPTION);
      }
    } finally {
      await vedic({ varga_set: null });
    }
  });

  it('a value that is not a division is refused by the schema (the held-back D5, D6, D8, D11 and a made-up word), and nothing is written', async () => {
    await configure(OPEN_WITH_PLACE);
    const r0 = (await records()).length;
    for (const value of ['d5', 'd6', 'd8', 'd11', 'D9', 'd0', 'd61', 'navamsa', '9', ''])
      for (const kind of KINDS) {
        const res = await send(kind, division(value));
        expect(res.status, `${kind} ${value}`).toBe(422);
        const json = (await res.json()) as { errors?: { code: string }[] };
        expect(json.errors?.map((e) => e.code) ?? [], `${kind} ${value}`).not.toContain(
          'CHART_DIVISION_NOT_HELD',
        );
      }
    expect(await records()).toHaveLength(r0);
  });

  it('`division` on a picture that does not declare it is CHART_OPTION_NOT_FOR_CHART, and the squares still refuse the options of the others', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of [
      'western',
      'ziwei',
      'bazi-pillars',
      'bazi-sky',
      'vedic-dasha',
      'vedic-nakshatra',
      'mesoamerican-birth',
      'fengshui-mansions',
      'numerology-pinnacles',
      'hebrew-year',
    ]) {
      const res = await send(kind, division('d9'));
      expect(res.status, kind).toBe(422);
      const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
      expect(json.errors?.[0], kind).toMatchObject({ code: 'CHART_OPTION_NOT_FOR_CHART' });
    }
    for (const kind of KINDS)
      for (const options of [{ orientation: 'north_up' }, { plate: 'annual' }, { order: 'rtl' }])
        expect((await send(kind, { options })).status, `${kind} ${JSON.stringify(options)}`).toBe(
          422,
        );
  });
});

describe('PNG and outlined text of a division', () => {
  it('a PNG of D9 is exactly the size asked, and the outlined SVG has paths and no text, in every language', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS) {
      const res = await send(kind, {
        format: 'png',
        text_mode: undefined,
        png_size: 1200,
        preview: true,
        ...division('d9'),
      });
      expect(res.status, kind).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
      const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
      expect(Math.max(meta.width ?? 0, meta.height ?? 0), kind).toBe(1200);
      for (const language of ['en', 'zh-CN', 'zh-TW']) {
        const out = await send(kind, {
          text_mode: undefined,
          language,
          header: 'full',
          preview: true,
          ...division('d9', { density: 'full' }),
        });
        expect(out.status, `${kind} ${language}`).toBe(200);
        const svg = await out.text();
        expect(svg, `${kind} ${language}`).not.toContain('<text');
        expect(svg.match(/<path /g)?.length, `${kind} ${language}`).toBeGreaterThan(8);
      }
    }
  });

  it('every one of the sixteen divisions draws, in North and South, in Traditional Chinese too (the outlined set holds the word and the names)', async () => {
    await configure(OPEN_WITH_PLACE);
    const payload = (await storedVedic())[0]?.payload as VedicPayload;
    const rows = payload.vargas?.status === 'ok' ? payload.vargas.rows.map((r) => r.varga) : [];
    expect(rows).toHaveLength(16);
    for (const n of rows)
      for (const kind of KINDS) {
        const res = await send(kind, {
          text_mode: undefined,
          language: 'zh-TW',
          preview: true,
          ...division(`d${n}`),
        });
        expect(res.status, `${kind} d${n}`).toBe(200);
      }
  });
});

describe('the fail-closed backstop: the scene is built from what the payload holds, and the key scan still guards the place', () => {
  let payload: VedicPayload;
  const input = (kind: Kind, d: string) => ({
    kind,
    language: 'en' as const,
    options: { division: d as 'd9', density: 'full' as const },
    as_of: AS_OF,
  });

  beforeAll(async () => {
    await configure(OPEN_WITH_PLACE);
    const charts = await c.ok<EntityCharts>(
      c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`),
    );
    payload = charts.charts.find((x) => x.provider_id === 'vedic')?.payload as VedicPayload;
    expect(payload.lagna.status).toBe('ok');
    expect(payload.vargas?.status).toBe('ok');
  });

  it('a payload whose birth chart has lost the Ascendant but whose block still holds one draws no Ascendant: North is not drawn, South has no mark', () => {
    const inconsistent: VedicPayload = {
      ...payload,
      lagna: { status: 'unavailable', reason: 'place_withheld' },
    };
    expect(buildExportScene(input('vedic-north', 'd9'), { vedic: inconsistent })).toBeNull();
    const south = buildExportScene(input('vedic-south', 'd9'), { vedic: inconsistent });
    expect(south).not.toBeNull();
    expect(south ? sceneCarriesPlace(south) : true).toBe(false);
    expect(
      south?.layers.flatMap((l) => l.nodes.map((n) => n.key)).some((k) => /mark\.asc/.test(k)),
    ).toBe(false);
  });

  it('a payload whose block says the Ascendant column is unavailable draws no Ascendant either, though its rows still name a sign', () => {
    if (payload.vargas?.status !== 'ok') throw new Error('block');
    const inconsistent: VedicPayload = {
      ...payload,
      vargas: { ...payload.vargas, lagna: { status: 'unavailable', reason: 'place_withheld' } },
    };
    expect(buildExportScene(input('vedic-north', 'd9'), { vedic: inconsistent })).toBeNull();
    const south = buildExportScene(input('vedic-south', 'd9'), { vedic: inconsistent });
    expect(
      south?.layers.flatMap((l) => l.nodes.map((n) => n.key)).some((k) => /mark\.asc/.test(k)),
    ).toBe(false);
  });

  it('with the place the division is drawn and the key scan sees the place (North is all of it, South the mark), so a closed gate would catch it', () => {
    const north = buildExportScene(input('vedic-north', 'd9'), { vedic: payload });
    const south = buildExportScene(input('vedic-south', 'd9'), { vedic: payload });
    expect(north && sceneCarriesPlace(north)).toBe(true);
    expect(south && sceneCarriesPlace(south)).toBe(true);
  });

  it('a division the payload does not hold has no scene (the route says why), not the birth chart', () => {
    const { vargas: _off, ...blockOff } = payload;
    expect(buildExportScene(input('vedic-south', 'd9'), { vedic: blockOff })).toBeNull();
  });
});

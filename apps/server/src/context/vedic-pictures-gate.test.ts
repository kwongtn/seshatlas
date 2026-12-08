// MM.5f gate matrix of the PICTURE export of the Vedic chart (docs/handoffs/mm-5f-status.md section 8 and 9). The file leaves through the
// one existing route (POST /api/entities/:id/charts/export), so it takes the consent gate, the chart gate and the place gate in that
// order and failing closed, with the kinds `vedic-north` (drawn from the Ascendant) and `vedic-south` (a sign in each fixed box).
//  - chart gate closed (`strip`, `pseudonymize` without keep_birth_data, or month coarsening under a profile): 409 CHARTS_WITHHELD.
//  - the header `full` writes the place: 409 HEADER_WITHHELD where the place may not leave, as for the other pictures.
//  - the place may not leave: South is drawn with NO Ascendant mark (nothing replaces it); North is refused, 422 CHART_NEEDS_PLACE.
//  - the system is off: 422 CHART_SYSTEM_OFF before anything is computed.
// A stored snapshot made WITH the place sits in the database first (the owner's page writes it): no picture may serve it where the place
// may not leave (ADR-0120 decision 3). The probe is the chart of mm-5a-status 7.4 (1990-01-15 12:00 IST at Ayodhya); nothing below pins a
// computed value except that the Ascendant is there or not.
import type { EntityCharts, EntityView, VedicPayload } from '@seshatlas/core';
import { setEphemerisBackend, vedicProvider } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { clearChartCache } from './charts.js';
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
const NAME = 'Mara Gatekeeper';
const PSEUDONYM = 'Orchid Vedic';
const KINDS = ['vedic-north', 'vedic-south'] as const;
type Kind = (typeof KINDS)[number];
const HEADERS = ['minimal', 'label', 'full'] as const;
type Header = (typeof HEADERS)[number];
const ABBREVIATIONS = ['Su', 'Mo', 'Ma', 'Me', 'Ju', 'Ve', 'Sa', 'Ra', 'Ke'];
/** The fixed sentence of the North refusal (a place the chart needs, said without any user text). */
const NEEDS_PLACE =
  'The North Indian chart is drawn from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting';
const SYSTEM_OFF = 'The Vedic chart is switched off in Settings.';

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
      c.post('/api/entities', {
        type: 'person',
        name: NAME,
        aliases: ['Mara G'],
        pseudonym: PSEUDONYM,
        birth: BORN,
      }),
      201,
    )
  ).id;
  // The owner's page stores a snapshot computed WITH the place: no picture may serve it where the place may not leave.
  await c.ok(c.get(`/api/entities/${entityId}`));
  const row = (await storedVedic())[0];
  expect(row, 'a stored snapshot of the owner page').toBeDefined();
  expect(JSON.stringify(row?.payload)).toContain('"lagna":{"status":"ok"');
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
  // A refusal says nothing of the person: no name, no date, no coordinate, no place.
  for (const secret of ['Mara', 'Gatekeeper', '1990', 'Ayodhya', '26.79', '82.19', 'Mesha'])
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

describe.each(CASES)('the picture export, $name', (k) => {
  for (const kind of KINDS)
    describe(kind, () => {
      it('answers as the gates say for every header: a typed refusal that writes nothing, or a file with one record', async () => {
        await configure(k);
        for (const header of HEADERS) {
          const where = `${kind} ${header}`;
          const r0 = (await records()).length;
          const a0 = (await audits()).length;
          const want = answer(k, kind, header);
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
          expect(rec).toMatchObject({
            destination: 'file',
            redaction_profile: k.profile,
            bytes: Buffer.byteLength(svg, 'utf8'),
          });
          expect((await audits()).at(-1)?.details, where).toMatchObject({
            view: kind,
            providers: ['vedic'],
          });
          const held = JSON.stringify([rec, (await audits()).at(-1)]);
          for (const secret of ['Mara', 'Gatekeeper', '1990', 'Ayodhya', '26.79', '82.19', '<svg'])
            expect(held, `${where} ${secret}`).not.toContain(secret);
          // The preview is the same bytes and writes nothing.
          const preview = await send(kind, { header, preview: true });
          expect(await preview.text(), where).toBe(svg);
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          // The file never carries the name; the label is the pseudonym and only when the header asks for it; birth and place only with `full`.
          const words = allTexts(svg).join('\n');
          for (const secret of [NAME, 'Mara', 'Gatekeeper', 'Mara G', '26.79', '82.19'])
            expect(words, `${where} ${secret}`).not.toContain(secret);
          expect(words.includes(PSEUDONYM), `${where} label`).toBe(header !== 'minimal');
          expect(words.includes('1990-01-15'), `${where} birth`).toBe(header === 'full');
          expect(words.includes('Ayodhya'), `${where} place`).toBe(header === 'full');
          expect(svg, where).not.toMatch(/<script|href|<image|url\(|<foreignObject/i);
        }
      });

      if (k.chart && (kind === 'vedic-south' || k.place))
        it('draws the grahas by sign, and the Ascendant only where the place may leave', async () => {
          await configure(k);
          const svg = await (await send(kind)).text();
          const faces = faceTexts(svg);
          expect(
            faces.filter((t) => ABBREVIATIONS.includes(t)).sort(),
            'the nine grahas, each once',
          ).toEqual([...ABBREVIATIONS].sort());
          expect(hasAsc(svg), 'Asc').toBe(k.place);
          expect(hasAnglesLayer(svg), 'the Ascendant layer').toBe(k.place);
          // The South description names the Ascendant exactly when it is drawn (the North one is the same either way).
          const desc = svg.match(/<desc[^>]*>([^<]*)</)?.[1] ?? '';
          if (kind === 'vedic-south') expect(/Ascendant/.test(desc), `desc: ${desc}`).toBe(k.place);
          if (kind === 'vedic-north')
            expect(
              faces
                .filter((t) => /^(1[0-2]|[1-9])$/.test(t))
                .map(Number)
                .sort((a, b) => a - b),
              'the twelve sign numerals',
            ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        });
    });
});

describe('the place withheld: South is drawn without the Ascendant, nothing replaces it; North is refused with the fixed sentence', () => {
  it('South without the place is the South with it minus the Ascendant mark, though a snapshot with the place is stored', async () => {
    expect(
      (await storedVedic()).length,
      'the stored snapshot with the place is there',
    ).toBeGreaterThan(0);
    await configure(OPEN_WITH_PLACE);
    const withPlace = await (await send('vedic-south', { options: { density: 'full' } })).text();
    await configure(OPEN_NO_PLACE);
    const res = await send('vedic-south', { options: { density: 'full' } });
    expect(res.status).toBe(200);
    const without = await res.text();
    expect(hasAsc(withPlace) && hasAnglesLayer(withPlace)).toBe(true);
    expect(hasAsc(without) || hasAnglesLayer(without)).toBe(false);
    expect(allTexts(without).join('\n')).not.toMatch(/Ascendant|Lagna|Asc\b/);
    // The same words otherwise: the grahas, the numerals, the degrees and the sign names are in both.
    const rest = faceTexts(withPlace);
    rest.splice(rest.indexOf('Asc'), 1);
    expect(faceTexts(without)).toEqual(rest);
  });

  it('North without the place is refused CHART_NEEDS_PLACE at /body/chart with a sentence that is fixed, for the preview too', async () => {
    await configure(OPEN_NO_PLACE);
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const r0 = (await records()).length;
      const json = await problem(
        await send('vedic-north', over),
        422,
        'VALIDATION_FAILED',
        'CHART_NEEDS_PLACE',
        NEEDS_PLACE,
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      expect(await records()).toHaveLength(r0);
    }
  });

  it('a person with NO birth place recorded: the same two answers, though the gate is open', async () => {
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
    const r0 = (await records()).length;
    await problem(
      await send('vedic-north', {}, bare.id),
      422,
      'VALIDATION_FAILED',
      'CHART_NEEDS_PLACE',
      NEEDS_PLACE,
    );
    expect(await records()).toHaveLength(r0);
    const south = await send('vedic-south', {}, bare.id);
    expect(south.status).toBe(200);
    const svg = await south.text();
    expect(hasAsc(svg) || hasAnglesLayer(svg)).toBe(false);
    expect(
      faceTexts(svg)
        .filter((t) => ABBREVIATIONS.includes(t))
        .sort(),
    ).toEqual([...ABBREVIATIONS].sort());
    expect(await records()).toHaveLength(r0 + 1);
  });

  it('two people who differ only in their birth place give the same South file where the place may not leave', async () => {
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
    for (const density of ['glyphs', 'labelled', 'full'])
      for (const theme of ['light', 'print']) {
        const over = { options: { density }, theme, preview: true };
        const [x, y] = [await send('vedic-south', over, a), await send('vedic-south', over, b)];
        expect(await y.text(), `${density} ${theme}`).toBe(await x.text());
      }
  });
});

describe('houses by sign: the equal houses change no box', () => {
  it('the North and South pictures of the whole-sign and the equal houses differ only by the note that the picture is by sign', async () => {
    await configure(OPEN_WITH_PLACE);
    const read = async (kind: Kind) =>
      faceTexts(await (await send(kind, { preview: true })).text());
    const whole = { north: await read('vedic-north'), south: await read('vedic-south') };
    await c.ok(c.patch('/api/settings/charts', { vedic: { house_system: 'equal' } }));
    try {
      const equal = { north: await read('vedic-north'), south: await read('vedic-south') };
      expect(equal.south, 'South draws no house: nothing to say').toEqual(whole.south);
      expect(equal.north.length).toBeGreaterThan(whole.north.length);
      const extra = [...equal.north];
      for (const t of whole.north) extra.splice(extra.indexOf(t), 1);
      expect(extra.join(' ')).toMatch(/Drawn by sign/);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { vedic: { house_system: null } }));
    }
  });
});

describe('the system is off: CHART_SYSTEM_OFF before anything is computed, for both kinds', () => {
  it('refuses at /body/chart with a fixed sentence, writes nothing, computes nothing; the other pictures are not refused', async () => {
    await configure(OPEN_WITH_PLACE);
    await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: false } }));
    try {
      const compute = vi.spyOn(vedicProvider, 'compute');
      const r0 = (await records()).length;
      for (const kind of KINDS)
        for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
          const json = await problem(
            await send(kind, over),
            422,
            'VALIDATION_FAILED',
            'CHART_SYSTEM_OFF',
            SYSTEM_OFF,
          );
          expect(json.errors?.[0]?.pointer).toBe('/body/chart');
        }
      expect(compute).not.toHaveBeenCalled();
      expect(await records()).toHaveLength(r0);
      // The stored snapshot is still in its row, and still not read.
      expect((await storedVedic()).length).toBeGreaterThan(0);
      expect((await send('vedic-south', {}, entityId)).status).toBe(422);
      // The built-in charts have no switch.
      const western = await c.post(`/api/entities/${entityId}/charts/export`, {
        ...body('vedic-south'),
        chart: 'western',
      });
      expect(western.status).toBe(200);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true } }));
    }
    expect((await send('vedic-south', { preview: true })).status).toBe(200);
  });

  it('a closed gate answers before the switch: nothing is said about a system the file may not carry', async () => {
    await configure(CASES[2] as Case);
    await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: false } }));
    try {
      await problem(await send('vedic-south'), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    } finally {
      await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true } }));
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

  it('a PNG is exactly the size asked on its long side, with nothing hidden in it, for both kinds', async () => {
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

  it('the default SVG is outlined: paths, no <text>, no font stack; every language draws, twice the same bytes', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const language of ['en', 'zh-CN', 'zh-TW'])
        for (const density of ['glyphs', 'labelled', 'full']) {
          const where = `${kind} ${language} ${density}`;
          const over = { text_mode: undefined, language, header: 'full', options: { density } };
          const res = await send(kind, { ...over, preview: true });
          expect(res.status, where).toBe(200);
          const svg = await res.text();
          expect(svg, where).not.toContain('<text');
          expect(svg, where).not.toContain('font-family');
          expect(svg.match(/<path /g)?.length, where).toBeGreaterThan(8); // at least the nine grahas
          expect(await (await send(kind, { ...over, preview: true })).text(), where).toBe(svg);
        }
    // The outlined file of a record says so.
    const res = await send('vedic-north', { text_mode: undefined });
    expect(res.status).toBe(200);
    expect((await records()).at(-1)?.chart_ref).toMatchObject({
      view: 'vedic-north',
      text_mode: 'outlined',
    });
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
        for (const secret of ['mara', 'gatekeeper', 'orchid', '1990', '0115', 'ayodhya', '2679'])
          expect(disposition.toLowerCase(), secret).not.toContain(secret);
      }
  });

  it('an option of another picture is refused, so the header never claims one that was not used', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const kind of KINDS)
      for (const options of [
        { layers: { houses: true } },
        { order: 'rtl' },
        { layout: 'vertical' },
      ])
        expect((await send(kind, { options })).status, `${kind} ${JSON.stringify(options)}`).toBe(
          422,
        );
    expect((await send('vedic-south', { options: { density: 'glyphs' } })).status).toBe(200);
  });
});

describe('the fail-closed backstop (`sceneCarriesPlace`)', () => {
  let payload: VedicPayload;
  const noPlace = (p: VedicPayload): VedicPayload => ({
    ...p,
    lagna: { status: 'unavailable', reason: 'place_withheld' },
    houses: { status: 'unavailable', reason: 'place_withheld' },
    grahas: p.grahas.map((g) => ({ ...g, house: null })),
  });
  const input = (kind: Kind, density: 'glyphs' | 'labelled' | 'full' = 'labelled') => ({
    kind,
    language: 'en' as const,
    options: { density },
    as_of: AS_OF,
  });
  const scene = (kind: Kind, p: VedicPayload, density?: 'glyphs' | 'labelled' | 'full') =>
    buildExportScene(input(kind, density), { vedic: p });

  beforeAll(async () => {
    await configure(OPEN_WITH_PLACE);
    const charts = await c.ok<EntityCharts>(
      c.get(`/api/entities/${entityId}/charts?as_of=${AS_OF}`),
    );
    payload = charts.charts.find((x) => x.provider_id === 'vedic')?.payload as VedicPayload;
    expect(payload.lagna.status).toBe('ok');
  });

  it('is true for every North scene and for a South scene with its Ascendant, false for a place-free South scene', () => {
    for (const density of ['glyphs', 'labelled', 'full'] as const) {
      const north = scene('vedic-north', payload, density);
      expect(north, `north ${density}`).not.toBeNull();
      // The North chart is rotated by the Ascendant: even at the density that draws no Ascendant mark, it is the place's.
      expect(sceneCarriesPlace(north as never), `north ${density}`).toBe(true);
    }
    expect(sceneCarriesPlace(scene('vedic-south', payload) as never)).toBe(true);
    for (const density of ['glyphs', 'labelled', 'full'] as const)
      expect(
        sceneCarriesPlace(scene('vedic-south', noPlace(payload), density) as never),
        density,
      ).toBe(false);
    expect(
      scene('vedic-north', noPlace(payload)),
      'North is not drawn without the Ascendant',
    ).toBeNull();
  });

  it('a deliberately wrong key in a place-free scene trips it', () => {
    const clean = scene('vedic-south', noPlace(payload)) as NonNullable<ReturnType<typeof scene>>;
    expect(sceneCarriesPlace(clean)).toBe(false);
    const node = (key: string) => ({
      ...(clean.layers[1]?.nodes[0] as object),
      key,
    });
    for (const key of [
      'vedic.north.box.1.sign',
      'vedic.south.mark.asc',
      'vedic.south.mark.asc.name',
    ]) {
      const bad = {
        ...clean,
        layers: clean.layers.map((l, i) =>
          i === 1 ? { ...l, nodes: [...l.nodes, node(key)] } : l,
        ),
      };
      expect(sceneCarriesPlace(bad as never), key).toBe(true);
    }
    // A layer of the place's own names, with a harmless key.
    const layered = {
      ...clean,
      layers: [...clean.layers, { name: 'angles', nodes: [node('vedic.south.harmless')] }],
    };
    expect(sceneCarriesPlace(layered as never)).toBe(true);
  });

  it('a provider that ignored the withheld place is caught by the route: nothing served, nothing written', async () => {
    await configure(OPEN_NO_PLACE);
    // A person of their own (the computed charts are cached by their input), whose provider leaks the Ascendant under `withhold_place`.
    const leaky = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Lena Leak',
        pseudonym: 'Orchid Leak',
        birth: { ...BORN, datetime: '1991-02-03T04:05:00+05:30' },
      }),
      201,
    );
    const real = vedicProvider.compute.bind(vedicProvider);
    vi.spyOn(vedicProvider, 'compute').mockImplementation((i, o) =>
      real(i, { ...o, withhold_place: false }),
    );
    try {
      const r0 = (await records()).length;
      // North at the density with no Ascendant mark: only the rule for the whole North chart sees it. South with the mark: the generic one.
      for (const [kind, density] of [
        ['vedic-north', 'glyphs'],
        ['vedic-north', 'labelled'],
        ['vedic-south', 'labelled'],
      ] as const) {
        const res = await send(kind, { options: { density } }, leaky.id);
        expect(res.status, `${kind} ${density}`).toBe(500);
        expect(((await res.json()) as { code: string }).code).toBe('INTERNAL');
      }
      expect(await records()).toHaveLength(r0);
    } finally {
      vi.restoreAllMocks();
      clearChartCache();
    }
  });
});

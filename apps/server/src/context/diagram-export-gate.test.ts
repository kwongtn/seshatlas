// CP-3 (ADR-0134 phase 3 items 1 to 4 and 10, SPEC 12.18): the picture of a DIAGRAM PACK leaves through the one export route
// (POST /api/entities/:id/charts/export) with the request `chart: 'pack:<pack id>/<kind>'`, and it takes the gates in the order of every
// picture: consent, the chart gate, then (only for a pack that declares `reads_place`, see diagram-export-place.test.ts) the place gate.
// The three example packs (packages/packs/examples/diagram/: our own geometry, CC0) are installed through the real install path
// (`installPackFiles`, the path of the import route and the boot; Docker is not needed). They read no birth place, so the place settings
// change nothing in their files, exactly like the cycles family (cycles-pictures-gate.test.ts, the model of this matrix).
//  - a pack that cannot draw the picture is `DIAGRAM_PACK_UNKNOWN` with ONE reason (not_installed, disabled, invalid, incompatible), 422,
//    nothing written, and never another picture;
//  - every saved file, SVG or PNG, carries the credit line in its footer and its <desc>, with no way to switch it off;
//  - the record carries `view: pack:<id>/<kind>` and `pack: { id, version, hash }`, the audit event too, and neither holds the picture,
//    a name, a place or birth data (neither does the pack's option values: they are not recorded).
// Values are computed by the repository's own providers (15 March 1990 civil date), not published values.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  type EntityView,
  ExportRecord,
  getProvider,
  setEphemerisBackend,
  stripPhones,
} from '@seshatlas/core';
import { diagramCreditLine, exportStrings } from '@seshatlas/core/chartviz';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, exportRecords, packs, settings } from '../db/schema.js';
import { installedDiagram } from '../diagrams/installed.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { inkShares, textBoxes, viewSize } from '../test/png-ink.js';
import { exportLimits } from './charts-export.js';
import {
  EXAMPLE_PACKS,
  type ExamplePack,
  exampleCopy,
  install,
  installExamples,
} from './diagram-export-fixture.js';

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
const PSEUDONYM = 'Orchid Diagram';
const HEADERS = ['minimal', 'label', 'full'] as const;
type Header = (typeof HEADERS)[number];
/** What a refusal, a record or a file name must never carry of the person. */
const SECRETS = ['Mara', 'Gatekeeper', '1990', 'Pudong', '31.23', '121.47'];
const DEFAULT_LIMITS = { ...exportLimits };

beforeAll(async () => {
  // The Human Design chart needs the bundled ephemeris files (human-design-gate.test.ts does the same).
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', {
      mesoamerican: { enabled: true },
      feng_shui: { enabled: true },
      human_design: { enabled: true },
    }),
  );
  entityId = (
    await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: NAME,
        aliases: ['Mara G'],
        pseudonym: PSEUDONYM,
        gender: 'female',
        birth: BORN,
      }),
      201,
    )
  ).id;
  await installExamples(s.ctx);
}, 120_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
afterEach(() => Object.assign(exportLimits, DEFAULT_LIMITS));

type Profile = 'none' | 'pseudonymize' | 'strip';
interface Case {
  name: string;
  profile: Profile;
  keep_birth_data: boolean;
  keep_locations: boolean;
  coarsen_dates: 'month' | null;
  /** What `chartsMayLeave` says: the only gate of the picture itself for these three packs. */
  chart: boolean;
  /** What `chartPlaceMayLeave` says: it gates the header `full` (the place NAME) and, for a pack that reads it, the place. */
  place: boolean;
}
const kase = (
  name: string,
  profile: Profile,
  keep_birth_data: boolean,
  keep_locations: boolean,
  coarsen_dates: 'month' | null,
  chart: boolean,
  place: boolean,
): Case => ({ name, profile, keep_birth_data, keep_locations, coarsen_dates, chart, place });
const CASES: Case[] = [
  kase('none', 'none', false, false, null, true, true),
  kase('none, dates coarsened to the month', 'none', false, false, 'month', true, true),
  kase(
    'pseudonymize, birth data off, locations off',
    'pseudonymize',
    false,
    false,
    null,
    false,
    false,
  ),
  kase(
    'pseudonymize, birth data off, locations on',
    'pseudonymize',
    false,
    true,
    null,
    false,
    true,
  ),
  kase(
    'pseudonymize, birth data on, locations off',
    'pseudonymize',
    true,
    false,
    null,
    true,
    false,
  ),
  kase('pseudonymize, birth data on, locations on', 'pseudonymize', true, true, null, true, true),
  kase(
    'pseudonymize, birth data on, locations off, month',
    'pseudonymize',
    true,
    false,
    'month',
    false,
    false,
  ),
  kase(
    'pseudonymize, birth data on, locations on, month',
    'pseudonymize',
    true,
    true,
    'month',
    false,
    true,
  ),
  kase('strip, birth data on, locations on', 'strip', true, true, null, false, true),
  kase('strip, birth data on, locations off', 'strip', true, false, null, false, false),
];
const OPEN_WITH_PLACE = CASES[5] as Case;
const OPEN_NO_PLACE = CASES[4] as Case;
const CLOSED_CHART = CASES[2] as Case;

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
const send = (chart: string, over: Over = {}, id = entityId) =>
  c.post(`/api/entities/${id}/charts/export`, body(chart, over));

const allTexts = (svg: string) =>
  [...svg.matchAll(/<(?:text|title|desc)\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
const faceTexts = (svg: string) =>
  [...svg.matchAll(/<text\b[^>]*>([^<]*)</g)].map((m) => m[1] as string);
/** The credit line of an installed pack, as the file must carry it (computed by the engine from the pack's own credits). */
const creditOf = (p: ExamplePack) => {
  const d = installedDiagram(s.ctx, p.id);
  if (!d) throw new Error(`${p.id} is not installed`);
  return diagramCreditLine({ id: d.id, version: d.version }, d.pack.credits);
};

interface Problem {
  code: string;
  detail?: string;
  errors?: { code: string; pointer?: string; detail?: string }[];
}
async function problem(
  res: Response,
  status: number,
  code: string,
  finding: string,
  detail?: string,
): Promise<Problem> {
  const text = await res.text();
  const json = JSON.parse(text) as Problem;
  expect(res.status, text).toBe(status);
  expect(json.code, text).toBe(code);
  expect(
    json.errors?.map((e) => e.code),
    text,
  ).toContain(finding);
  if (detail) expect(json.errors?.find((e) => e.code === finding)?.detail).toBe(detail);
  // A refusal says nothing of the person or the pack: no name, no date, no coordinate, no place.
  for (const secret of SECRETS) expect(text, secret).not.toContain(secret);
  return json;
}

/** What each cell of the matrix must answer: the chart gate, then the header `full` (the place name). The three packs read no place. */
function answer(k: Case, header: Header) {
  if (!k.chart)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'CHARTS_WITHHELD' } as const;
  if (header === 'full' && !k.place)
    return { status: 409, code: 'CONSENT_REQUIRED', finding: 'HEADER_WITHHELD' } as const;
  return { status: 200 } as const;
}

describe.each(CASES)('a diagram pack picture, $name', (k) => {
  for (const pack of EXAMPLE_PACKS)
    describe(pack.id, () => {
      it('answers as the gates say for every header: a typed refusal that writes nothing, or a file with one record and one audit event', async () => {
        await configure(k);
        for (const header of HEADERS) {
          const where = `${pack.id} ${header}`;
          const r0 = (await records()).length;
          const a0 = (await audits()).length;
          const want = answer(k, header);
          const res = await send(pack.kind, { header });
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
          const d = installedDiagram(s.ctx, pack.id);
          expect(rec?.chart_ref, where).toEqual({
            kind: 'entity_chart',
            providers: [pack.provider],
            as_of: AS_OF,
            language: 'en',
            format: 'svg',
            view: pack.kind,
            pack: { id: pack.id, version: '1.0.0', hash: d?.hash },
            style: 'chart-style-default@1.0.0',
            text_mode: 'live',
            theme: 'light',
            header,
          });
          expect(d?.hash, where).toMatch(/^sha256:[0-9a-f]{64}$/);
          expect(rec, where).toMatchObject({
            destination: 'file',
            redaction_profile: k.profile,
            bytes: Buffer.byteLength(svg, 'utf8'),
          });
          expect((await audits()).at(-1)?.details, where).toMatchObject({
            view: pack.kind,
            providers: [pack.provider],
            pack: { id: pack.id, version: '1.0.0', hash: d?.hash },
          });
          // The round trip: the stored record parses with the record schema.
          expect(() => ExportRecord.parse({ ...rec, entity_ids: rec?.entity_ids })).not.toThrow();
          // (The ids and the checksum are random or hashed hex: a digit run of a secret can occur in them by chance.)
          const held = JSON.stringify([rec?.chart_ref, (await audits()).at(-1)?.details])
            .replaceAll(/sha256:[0-9a-f]{64}/g, '')
            .replaceAll(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '');
          for (const secret of [...SECRETS, '<svg', 'orientation'])
            expect(held, `${where} ${secret}`).not.toContain(secret);
          // The preview is the same bytes and writes nothing.
          const preview = await send(pack.kind, { header, preview: true });
          expect(await preview.text(), where).toBe(svg);
          expect(await records(), where).toHaveLength(r0 + 1);
          expect(await audits(), where).toHaveLength(a0 + 1);
          // The label is the pseudonym and only when the header asks for it; birth and place only with `full`; never the name.
          const words = allTexts(svg).join('\n');
          for (const secret of [NAME, 'Mara', 'Gatekeeper', 'Mara G', '31.23', '121.47'])
            expect(words, `${where} ${secret}`).not.toContain(secret);
          expect(words.includes(PSEUDONYM), `${where} label`).toBe(header !== 'minimal');
          expect(words.includes('1990-03-15'), `${where} birth`).toBe(header === 'full');
          expect(words.includes('Pudong'), `${where} place`).toBe(header === 'full');
          // The credit line is in the footer and in the description of every saved file, whatever the header.
          expect(allTexts(svg).join(' '), `${where} credit`).toContain(creditOf(pack));
          expect(svg, where).not.toMatch(/<script|href|<image|url\(|<foreignObject|<use|<defs/i);
          // The redaction trap: no text of the picture is a run of digits the redactor would read as a telephone number.
          for (const t of allTexts(svg)) {
            const own = t.replaceAll('1990-03-15 08:30', '').replaceAll('1990-03-15', '');
            expect(stripPhones(own), `${where} ${t}`).toBe(own);
          }
        }
      });
    });
});

describe('the order of the gates: consent, the chart gate, then the pack', () => {
  it('a closed chart gate answers before the pack is looked at: nothing is said about a pack the file may not carry', async () => {
    await configure(CLOSED_CHART);
    const r0 = (await records()).length;
    for (const kind of [
      EXAMPLE_PACKS[0].kind,
      'pack:nobody/nothing', // not installed
      'pack:diagram-eight-sectors/other-kind', // installed id, not its kind
    ])
      await problem(await send(kind), 409, 'CONSENT_REQUIRED', 'CHARTS_WITHHELD');
    expect(await records()).toHaveLength(r0);
  });

  it('the header `full` gate answers before the pack too', async () => {
    await configure(OPEN_NO_PLACE);
    await problem(
      await send('pack:nobody/nothing', { header: 'full' }),
      409,
      'CONSENT_REQUIRED',
      'HEADER_WITHHELD',
    );
  });

  it('with the gates open an unknown pack is then the typed refusal, never a file', async () => {
    await configure(OPEN_WITH_PLACE);
    await problem(
      await send('pack:nobody/nothing'),
      422,
      'DIAGRAM_PACK_UNKNOWN',
      'DIAGRAM_PACK_UNKNOWN',
      'not_installed',
    );
  });
});

describe('the place settings change nothing in the file of a pack that reads no place', () => {
  it('the file is the same bytes where the place may leave and where it may not, at every detail, theme and language', async () => {
    for (const pack of EXAMPLE_PACKS)
      for (const density of ['glyphs', 'labelled', 'full'])
        for (const theme of ['light', 'print'])
          for (const language of ['en', 'zh-CN']) {
            const over = { options: { density }, theme, language, preview: true };
            await configure(OPEN_WITH_PLACE);
            const withPlace = await (await send(pack.kind, over)).text();
            await configure(OPEN_NO_PLACE);
            const res = await send(pack.kind, over);
            expect(
              res.status,
              `${pack.id} ${density} ${theme} ${language} ${await res.clone().text()}`,
            ).toBe(200);
            expect(await res.text(), `${pack.id} ${density} ${theme} ${language}`).toBe(withPlace);
          }
  });
});

describe('the credit line cannot be switched off', () => {
  const live = async (pack: ExamplePack, over: Over = {}) =>
    await (await send(pack.kind, { preview: true, ...over })).text();

  it('it is in the footer and in the description of the live file and of the outlined file, with every header, theme and detail', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const pack of EXAMPLE_PACKS) {
      const line = creditOf(pack);
      // `diagram <id>@<version> <what> <licence> <attribution>`, the credits joined by "; ".
      expect(line).toMatch(new RegExp(`^diagram ${pack.id}@1\\.0\\.0 layout CC0-1\\.0 `));
      for (const header of HEADERS)
        for (const theme of ['light', 'dark', 'print'])
          for (const density of ['glyphs', 'labelled', 'full']) {
            const where = `${pack.id} ${header} ${theme} ${density}`;
            const over = { header, theme, options: { density } };
            const text = await live(pack, over);
            // The footer wraps at spaces, so its pieces joined by one space give the line back.
            expect(faceTexts(text).join(' '), where).toContain(line);
            expect(text.match(/<desc[^>]*>([^<]*)<\/desc>/)?.[1], where).toContain(line);
            const outlined = await live(pack, { ...over, text_mode: undefined });
            expect(outlined, where).not.toContain('<text');
            expect(outlined.match(/<desc[^>]*>([^<]*)<\/desc>/)?.[1], where).toContain(line);
            // The outlined file is taller than the picture by the footer lines, as the live one is: the same scene.
            expect(viewSize(outlined), where).toEqual(viewSize(text));
          }
    }
  });

  it('the credit lines of two packs differ (it is the pack the picture was drawn from, not a fixed line), and the maya pack names its art too', () => {
    const lines = EXAMPLE_PACKS.map(creditOf);
    expect(new Set(lines).size).toBe(3);
    expect(lines[1]).toContain('; art CC0-1.0 ');
  });

  it('a PNG carries it: its footer line is inked in the pixels, with a clear paper too', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const pack of EXAMPLE_PACKS)
      for (const background of ['paper', 'transparent'] as const) {
        const where = `${pack.id} ${background}`;
        const text = await live(pack);
        const res = await send(pack.kind, {
          format: 'png',
          text_mode: undefined,
          background,
          preview: true,
          png_size: 2400,
        });
        expect(res.status, where).toBe(200);
        expect(res.headers.get('content-type'), where).toBe('image/png');
        const png = Buffer.from(await res.arrayBuffer());
        // The footer boxes are the last text elements of the live file (the style, then the credit line, wrapped).
        const footer = textBoxes(text).filter((b) => b.y > viewSize(text).height * 0.9);
        expect(footer.length, where).toBeGreaterThan(0);
        for (const share of await inkShares(png, viewSize(text), footer))
          expect(share, where).toBeGreaterThan(0.04);
      }
  });

  it('there is no request that leaves it out: every option of the request leaves the line in, and an unknown key is refused', async () => {
    await configure(OPEN_WITH_PLACE);
    const pack = EXAMPLE_PACKS[0];
    for (const over of [
      { footer: false },
      { credit: false },
      { options: { footer: false } },
      { options: { credits: 'off' } },
      { options: { pack: { credit: 'off' } } },
    ]) {
      const res = await send(pack.kind, { ...over, preview: true });
      expect(res.status, JSON.stringify(over)).toBe(422);
    }
    for (const over of [{ background: 'transparent', format: 'png', text_mode: undefined }])
      expect((await send(pack.kind, { ...over, preview: true })).status).toBe(200);
  });

  it('an outlined file that cannot draw the line is refused with a pointer to editable text, and written nowhere; live text is not refused', async () => {
    await configure(OPEN_WITH_PLACE);
    const pack = EXAMPLE_PACKS[0];
    const d = installedDiagram(s.ctx, pack.id);
    if (!d) throw new Error('not installed');
    const credit = d.pack.credits[0] as { attribution: string };
    const kept = credit.attribution;
    // The loader refuses such an attribution (only ASCII, or what both outlined sets draw), so reach the compiled pack in memory.
    credit.attribution = 'Layout by the Seshatlas project ☃ CC0';
    const r0 = (await records()).length;
    try {
      for (const over of [{ text_mode: undefined }, { format: 'png', text_mode: undefined }]) {
        const json = await problem(
          await send(pack.kind, over),
          422,
          'VALIDATION_FAILED',
          'OUTLINE_MISSING_GLYPH',
        );
        expect(json.errors?.[0]?.pointer, JSON.stringify(over)).toBe('/body/text_mode');
      }
      expect(await records()).toHaveLength(r0);
      const live2 = await send(pack.kind, { preview: true });
      expect(live2.status).toBe(200);
      expect(await live2.text()).toContain('☃');
    } finally {
      credit.attribution = kept;
    }
  });
});

describe('the options of a pack are the words it declares, and density', () => {
  const eight = EXAMPLE_PACKS[0];
  // The header line wraps at the width of a 300 px picture: its pieces joined by one space give it back.
  const words = (svg: string) => faceTexts(svg).join(' ');

  it('the header names every declared option with the value that was drawn (the default when none was sent), and the picture turns', async () => {
    await configure(OPEN_WITH_PLACE);
    const south = await (await send(eight.kind, { preview: true })).text();
    const north = await (
      await send(eight.kind, { options: { pack: { orientation: 'north_up' } }, preview: true })
    ).text();
    expect(words(south)).toContain(`As of ${AS_OF}; Detail: names; orientation: south_up`);
    expect(words(north)).toContain(`As of ${AS_OF}; Detail: names; orientation: north_up`);
    expect(north).not.toBe(south);
    // The pack's own title is the first header line, in the language of the picture.
    expect(faceTexts(south)).toContain('Eight sectors (example)');
    const zh = await (await send(eight.kind, { language: 'zh-CN', preview: true })).text();
    expect(faceTexts(zh)).toContain('八个方位（示例）');
    // A pack with no option of its own says density only.
    const maya = await (await send(EXAMPLE_PACKS[1].kind, { preview: true })).text();
    expect(words(maya)).toMatch(new RegExp(`As of ${AS_OF}; Detail: names(?!;)`));
  });

  it("a pack's own name with a character the outlined set does not hold is refused for outlined text with the way out, never drawn in another font", async () => {
    await configure(OPEN_WITH_PLACE);
    // A copy of the example whose zh-CN name has 扇 and 区, which no built-in string uses: the closed set of the outlined pictures lacks them.
    // (The shipped example uses words that the set holds, so its zh-CN picture can be outlined; see the last assertion.)
    const wide = EXAMPLE_PACKS[0];
    await install(
      s.ctx,
      await exampleCopy(wide.dir, wide.id, 'diagram-wide-sectors', (name, text) =>
        name === 'diagram.yaml' ? text.replace('八个方位（示例）', '八个扇区（示例）') : text,
      ),
    );
    const kind = 'pack:diagram-wide-sectors/eight-sectors';
    for (const over of [{ text_mode: undefined }, { format: 'png', text_mode: undefined }]) {
      const json = await problem(
        await send(kind, { language: 'zh-CN', ...over }),
        422,
        'VALIDATION_FAILED',
        'OUTLINE_MISSING_GLYPH',
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/text_mode');
    }
    expect((await send(kind, { language: 'zh-CN', preview: true })).status).toBe(200);
    // English outlines (the picture of a pack whose words are in the set), and the shipped example in zh-CN too.
    expect((await send(kind, { text_mode: undefined, preview: true })).status).toBe(200);
    expect(
      (await send(eight.kind, { language: 'zh-CN', text_mode: undefined, preview: true })).status,
    ).toBe(200);
  });

  it('an option or a value the pack does not declare is refused with a finding and nothing written', async () => {
    await configure(OPEN_WITH_PLACE);
    const r0 = (await records()).length;
    for (const pack of [{ orientation: 'east_up' }, { colour: 'red' }]) {
      const json = await problem(
        await send(eight.kind, { options: { pack } }),
        422,
        'VALIDATION_FAILED',
        'CHART_OPTION_NOT_FOR_CHART',
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/options/pack');
      // Nothing the client sent is echoed.
      expect(JSON.stringify(json)).not.toMatch(/east_up|colour|red/);
    }
    // A pack with no option of its own accepts none.
    await problem(
      await send(EXAMPLE_PACKS[1].kind, { options: { pack: { orientation: 'south_up' } } }),
      422,
      'VALIDATION_FAILED',
      'CHART_OPTION_NOT_FOR_CHART',
    );
    expect(await records()).toHaveLength(r0);
  });

  it('only density and the pack words are request options of a pack picture; the options of a built-in picture are refused for it, and `pack` for a built-in one', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const options of [
      { layers: { houses: true } },
      { orientation: 'south_up' },
      { period: 'natal' },
    ]) {
      const res = await send(eight.kind, { options });
      expect(res.status, JSON.stringify(options)).toBe(422);
      expect(((await res.json()) as Problem).errors?.[0]?.code).toBe('CHART_OPTION_NOT_FOR_CHART');
    }
    const res = await send('fengshui-mansions', { options: { pack: { orientation: 'south_up' } } });
    expect(res.status).toBe(422);
    expect(((await res.json()) as Problem).errors?.[0]?.code).toBe('CHART_OPTION_NOT_FOR_CHART');
    // A pack word that is not a word at all is refused by the schema.
    for (const pack of [{ 'a b': 'c' }, { orientation: 'South_Up' }, { orientation: '' }])
      expect((await send(eight.kind, { options: { pack } })).status).toBe(422);
    // At most four.
    const five = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k) => [k, 'x']));
    expect((await send(eight.kind, { options: { pack: five } })).status).toBe(422);
  });
});

describe('a pack that cannot draw the picture is DIAGRAM_PACK_UNKNOWN with one reason, and never another picture', () => {
  const mine = (id: string) => `pack:${id}/eight-sectors`;
  const paths = (id: string) => {
    const d = installedDiagram(s.ctx, id);
    if (!d) throw new Error(`${id} is not installed`);
    return join(s.ctx.paths.data, d.row.dir);
  };
  const flip = async (id: string, enabled: boolean) => {
    await s.ctx.db.exec(s.ctx.db.update(packs).set({ enabled }).where(eq(packs.pack_id, id)));
    await s.ctx.packs.reload();
  };

  it('not_installed: an id that is not there, or a kind name the installed pack does not draw', async () => {
    await configure(OPEN_WITH_PLACE);
    const r0 = (await records()).length;
    for (const kind of [
      'pack:nobody/nothing',
      'pack:diagram-eight-sectors/another-kind',
      // A pack of another adapter is not a diagram pack.
      'pack:chart-style-default/eight-sectors',
      'pack:feng-shui-default/eight-sectors',
    ]) {
      const json = await problem(
        await send(kind),
        422,
        'DIAGRAM_PACK_UNKNOWN',
        'DIAGRAM_PACK_UNKNOWN',
        'not_installed',
      );
      expect(json.errors?.[0]?.pointer, kind).toBe('/body/chart');
    }
    expect(await records()).toHaveLength(r0);
  });

  it('disabled, invalid and incompatible: each its own reason, each written nowhere, and the pack that is fine is drawn all the same', async () => {
    await configure(OPEN_WITH_PLACE);
    const e = EXAMPLE_PACKS[0];
    // Three copies of the compass under other ids, each broken in one way.
    await install(s.ctx, await exampleCopy(e.dir, e.id, 'diagram-off'));
    await install(s.ctx, await exampleCopy(e.dir, e.id, 'diagram-broken'));
    await install(
      s.ctx,
      await exampleCopy(e.dir, e.id, 'diagram-old', (name, text) =>
        name === 'diagram.yaml'
          ? text.replace('provider_version: "1"', 'provider_version: "0"')
          : text,
      ),
    );
    await flip('diagram-off', false);
    rmSync(join(paths('diagram-broken'), 'diagram.yaml'));
    await s.ctx.packs.reload();
    const r0 = (await records()).length;
    const a0 = (await audits()).length;
    for (const [id, reason] of [
      ['diagram-off', 'disabled'],
      ['diagram-broken', 'invalid'],
      ['diagram-old', 'incompatible'],
    ] as const)
      for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
        const res = await send(mine(id), over);
        const json = await problem(
          res,
          422,
          'DIAGRAM_PACK_UNKNOWN',
          'DIAGRAM_PACK_UNKNOWN',
          reason,
        );
        expect(json.detail, `${id} ${JSON.stringify(over)}`).toBe(reason);
        expect(res.headers.get('content-type')).toMatch(/json/);
      }
    expect(await records()).toHaveLength(r0);
    expect(await audits()).toHaveLength(a0);
    // The pack that is fine is not affected, and a built-in picture is not either.
    expect((await send(e.kind, { preview: true })).status).toBe(200);
    expect((await send('fengshui-mansions', { preview: true })).status).toBe(200);
    // Turned on again, the disabled pack draws.
    await flip('diagram-off', true);
    expect((await send(mine('diagram-off'), { preview: true })).status).toBe(200);
  });

  it('a pack the evaluator refuses at run time is a typed refusal that holds nothing of the payload, written nowhere, and not a place refusal', async () => {
    await configure(OPEN_NO_PLACE);
    const pack = EXAMPLE_PACKS[0];
    const d = installedDiagram(s.ctx, pack.id);
    if (!d) throw new Error('not installed');
    // Reach the compiled pack in memory (the loader would refuse this one): its literal tables are gone, so a `lookup` has nothing to read.
    const kept = d.pack.tables;
    d.pack.tables = {};
    const r0 = (await records()).length;
    try {
      const json = await problem(
        await send(pack.kind),
        422,
        'VALIDATION_FAILED',
        'EXPORT_SCENE_REFUSED',
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      expect(await records()).toHaveLength(r0);
    } finally {
      d.pack.tables = kept;
    }
    expect((await send(pack.kind, { preview: true })).status).toBe(200);
  });

  it('a provider that is switched off is the system-off refusal for a pack, as for a built-in picture, before anything is computed', async () => {
    await configure(OPEN_WITH_PLACE);
    await c.ok(c.patch('/api/settings/charts', { feng_shui: { enabled: false } }));
    try {
      const json = await problem(
        await send(EXAMPLE_PACKS[0].kind),
        422,
        'VALIDATION_FAILED',
        'CHART_SYSTEM_OFF',
      );
      expect(json.errors?.[0]?.pointer).toBe('/body/chart');
      // The other packs are not refused.
      expect((await send(EXAMPLE_PACKS[1].kind, { preview: true })).status).toBe(200);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { enabled: true } }));
    }
  });

  it('a chart that has no picture to draw (no gender, no Kua) is the existing cannot-be-calculated refusal, not another picture', async () => {
    await configure(OPEN_WITH_PLACE);
    const bare = await c.ok<EntityView>(
      c.post('/api/entities', {
        type: 'person',
        name: 'Gus Nogender',
        pseudonym: 'Orchid Bare',
        birth: BORN,
      }),
      201,
    );
    const r0 = (await records()).length;
    const json = await problem(
      await send(EXAMPLE_PACKS[0].kind, {}, bare.id),
      422,
      'VALIDATION_FAILED',
      'CHART_NOT_COMPUTABLE',
    );
    expect(json.errors?.[0]?.pointer).toBe('/body/chart');
    expect(JSON.stringify(json)).not.toMatch(/Nogender|Gus/);
    expect(await records()).toHaveLength(r0);
  });
});

describe('the file name, the style family, the slot and the budget', () => {
  it('the file is `seshatlas-pack-<kind>-<as_of>-<6 hex>`, SVG or PNG, with no name, date of birth or place in it', async () => {
    await configure(OPEN_WITH_PLACE);
    for (const pack of EXAMPLE_PACKS)
      for (const format of ['svg', 'png']) {
        const res = await send(pack.kind, { format, text_mode: undefined, header: 'full' });
        expect(res.status, `${pack.id} ${format}`).toBe(200);
        const disposition = res.headers.get('content-disposition') ?? '';
        expect(disposition).toMatch(
          new RegExp(
            `^attachment; filename="seshatlas-${pack.file}-${AS_OF}-[0-9a-f]{6}\\.${format}"$`,
          ),
        );
        for (const secret of ['mara', 'gatekeeper', 'orchid', '1990', '0315', 'pudong', '3123'])
          expect(disposition.toLowerCase(), secret).not.toContain(secret);
        expect((await records()).at(-1)?.chart_ref, `${pack.id} ${format}`).toMatchObject({
          format,
          view: pack.kind,
          text_mode: 'outlined',
        });
      }
  });

  it('the pack is coloured by the style the person chose for its family (cycles), and one that is gone falls back to the default and says so', async () => {
    await configure(OPEN_WITH_PLACE);
    const userId = (await s.ctx.db.rows(s.ctx.db.select().from(settings)))[0]?.user_id as string;
    const force = async (chart_styles: Record<string, string>) => {
      const row = await s.ctx.db.row(
        s.ctx.db.select().from(settings).where(eq(settings.user_id, userId)),
      );
      await s.ctx.db.exec(
        s.ctx.db
          .update(settings)
          .set({ data: { ...row?.data, chart_styles } as never })
          .where(eq(settings.user_id, userId)),
      );
    };
    const pack = EXAMPLE_PACKS[0];
    try {
      const base = await (await send(pack.kind, { preview: true })).text();
      await force({ cycles: 'chart-style-print' });
      const res = await send(pack.kind);
      expect(res.status).toBe(200);
      expect(res.headers.get('x-chart-style')).toBe('chart-style-print@1.0.0');
      const styled = await res.text();
      expect(styled).toContain(
        'style chart-style-print@1.0.0; diagram diagram-eight-sectors@1.0.0',
      );
      expect(styled).not.toBe(base);
      expect((await records()).at(-1)?.chart_ref?.style).toBe('chart-style-print@1.0.0');
      await force({ cycles: 'vanished-style' });
      const gone = await send(pack.kind);
      expect(gone.headers.get('x-chart-style')).toBe('chart-style-default@1.0.0');
      expect(gone.headers.get('x-chart-style-fallback')).toBe('not_installed:vanished-style');
    } finally {
      await force({});
    }
  });

  it('one export at a time and the 10 second budget hold for a pack kind, and the slot is free again after every outcome', async () => {
    await configure(OPEN_WITH_PLACE);
    const pack = EXAMPLE_PACKS[0];
    const r0 = (await records()).length;
    exportLimits.budget_ms = -1;
    await problem(await send(pack.kind), 503, 'SERVICE_UNAVAILABLE', 'EXPORT_TIMEOUT');
    exportLimits.budget_ms = DEFAULT_LIMITS.budget_ms;
    exportLimits.busy = true;
    const busy = await send(pack.kind);
    await problem(busy, 429, 'RATE_LIMITED', 'EXPORT_BUSY');
    expect(busy.headers.get('retry-after')).toBe('1');
    exportLimits.busy = false;
    exportLimits.max_nodes = 20;
    await problem(await send(pack.kind), 422, 'VALIDATION_FAILED', 'EXPORT_TOO_MANY_NODES');
    exportLimits.max_nodes = DEFAULT_LIMITS.max_nodes;
    exportLimits.max_bytes = 500;
    await problem(await send(pack.kind), 422, 'VALIDATION_FAILED', 'EXPORT_TOO_LARGE');
    exportLimits.max_bytes = DEFAULT_LIMITS.max_bytes;
    expect(await records()).toHaveLength(r0);
    expect((await send(pack.kind)).status).toBe(200);
    expect(exportLimits.busy).toBe(false);
  });

  it('a birth time that is only approximate is said under the title of a pack picture, with the sentence of the provider it draws', async () => {
    await configure(OPEN_WITH_PLACE);
    const H = exportStrings('en').header;
    const rough = (
      await c.ok<EntityView>(
        c.post('/api/entities', {
          type: 'person',
          name: 'Rae Rough',
          pseudonym: 'Orchid Rough',
          gender: 'female',
          birth: { ...BORN, time_known: 'approximate' },
        }),
        201,
      )
    ).id;
    const said = async (pack: ExamplePack) =>
      faceTexts(await (await send(pack.kind, { preview: true }, rough)).text()).join(' ');
    expect(await said(EXAMPLE_PACKS[0])).toContain(H.approxFengShui); // the compass: feng-shui
    expect(await said(EXAMPLE_PACKS[2])).toContain(H.approx); // the centres: human-design
    expect(await said(EXAMPLE_PACKS[1])).not.toContain('approximate'); // the numerals: the civil date only
    // A person whose time is exact has no such line.
    expect(
      faceTexts(await (await send(EXAMPLE_PACKS[0].kind, { preview: true })).text()).join(' '),
    ).not.toContain(H.approxFengShui);
  });

  it('the pack provider version is the one of the payload that is drawn: the pack asks for the version this build has', () => {
    for (const pack of EXAMPLE_PACKS)
      expect(installedDiagram(s.ctx, pack.id)?.pack.providerVersion, pack.id).toBe(
        getProvider(pack.provider)?.version,
      );
  });
});

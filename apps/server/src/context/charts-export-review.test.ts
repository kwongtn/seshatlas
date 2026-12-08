// M7 independent review (docs/security-review.md, O1-On): what the first reviewers' tests did not try. A birth place name is free text and
// takes the bundle's text redaction (O1); a style pack with any valid pack ref can be used for a file and the record stays readable (O2);
// two people who differ only in their birth place give byte-identical files where the place may not leave, for every picture, option,
// theme, language and format, also under a style that asks for houses and angles; a hostile label never becomes markup; a bearer token
// cannot reach the route; a tampered request is refused by the server whatever the browser sent.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type EntityView, ExportRecord, setEphemerisBackend } from '@seshatlas/core';
import type { BuiltinKind } from '@seshatlas/core/chartviz';
import { strToU8, zipSync } from 'fflate';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { exportRecords } from '../db/schema.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { ALL_SCOPES, localToken } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  setEphemerisBackend(await createSwissBackend({}));
  s = await testServer({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
  c = s.client;
  await c.setup();
  await c.ok(
    c.patch('/api/settings/charts', {
      vedic: { enabled: true },
      mesoamerican: { enabled: true },
      feng_shui: { enabled: true },
    }),
  ); // the Vedic (MM.5f), Mesoamerican and Feng Shui (MM.D) pictures need their systems on
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

const SHANGHAI = { name: 'Shanghai', lat: 31.23, lon: 121.47 };
const REYKJAVIK = { name: 'Reykjavik', lat: 64.15, lon: -21.9 };
const born = (location: unknown) => ({
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Shanghai',
  time_known: 'exact',
  location,
});
let seq = 0;
const person = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: `Reviewer Person ${seq}`,
      pseudonym: `Orchid Review ${seq}`,
      gender: 'female',
      birth: born(SHANGHAI),
      ...over,
    }),
    201,
  );
};
type Kind = BuiltinKind;
const body = (chart: Kind, over: Record<string, unknown> = {}) => ({
  chart,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: '2026-06-15',
  language: 'en',
  options: {},
  text_mode: 'live',
  ...over,
});
const send = (id: string, chart: Kind, over: Record<string, unknown> = {}) =>
  c.post(`/api/entities/${id}/charts/export`, body(chart, over));
const records = /*@m11*/async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));

async function setProfile(
  file: 'none' | 'pseudonymize' | 'strip',
  options: Record<string, unknown> = {},
) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      redaction_defaults: { clipboard: 'none', file },
      redaction_options: {
        ...cur.redaction_options,
        keep_birth_data: false,
        keep_locations: false,
        coarsen_dates: null,
        ...options,
      },
    }),
  );
}
async function chooseStyles(styles: Record<string, string>) {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  return c.put('/api/settings', { ...doc, chart_styles: styles });
}
async function installStyle(id: string, version: string, files: Record<string, string>) {
  const data = Object.keys(files).map((f) => `./${f}`);
  const manifest = `schema: seshatlas/method/v1\nid: ${id}\nversion: ${version}\nname: { en: "${id}" }\nlicense: { spdx: "CC0-1.0" }\nadapter: chart-style\ninput_kind: chart\ndata: [${data.join(', ')}]\n`;
  const bytes = zipSync({
    'method.yaml': strToU8(manifest),
    ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])),
  });
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'style.zip', { type: 'application/zip' }),
  );
  const res = await c.request('POST', '/api/packs/import', { form });
  expect(res.status, await res.clone().text()).toBe(201);
}
const PRINT_PALETTE = readFileSync(
  join(import.meta.dirname, '../../../../packages/packs/methods/chart-style-print/palette.yaml'),
  'utf8',
);

beforeEach(async () => {
  await chooseStyles({});
  await setProfile('none');
});

const text = async (res: Response) => {
  const out = await res.text();
  expect(res.status, out.slice(0, 200)).toBe(200);
  return out;
};

describe('O1: the birth place name is free text and is redacted like a bundle does', () => {
  const PLACE = "Alexa Quill's flat, call 555-123-4567 or alexa@example.com";
  const mk = () =>
    person({
      name: 'Alexa Quill',
      aliases: ['Lexi'],
      birth: born({ name: PLACE, lat: 1, lon: 2 }),
    });

  it('pseudonymize: neither the name, the phone number nor the email reaches a file with the full header', async () => {
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: true });
    const e = await mk();
    for (const mode of [{ text_mode: 'live' }, { text_mode: 'outlines' }]) {
      const svg = await text(await send(e.id, 'bazi-pillars', { ...mode, header: 'full' }));
      for (const secret of ['Alexa', 'Quill', 'Lexi', '555-123-4567', 'alexa@example.com'])
        expect(
          svg.toLowerCase().includes(secret.toLowerCase()),
          `${secret} ${JSON.stringify(mode)}`,
        ).toBe(false);
    }
    // The place is still there, as the redactor writes it (the live text shows the words).
    const live = await text(await send(e.id, 'bazi-pillars', { header: 'full' }));
    expect(live).toContain('flat, call');
  });

  it('the name of someone else in the diary goes too, while the unlinked-names option is on (ADR-0031), and stays when it is off', async () => {
    await person({ name: 'Lin Mei', pseudonym: 'Willow Review' });
    const e = await person({ birth: born({ name: "Lin Mei's house, Ipoh", lat: 1, lon: 2 }) });
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: true });
    for (const mode of [{ text_mode: 'live' }, { text_mode: 'outlines' }]) {
      const svg = await text(await send(e.id, 'bazi-pillars', { ...mode, header: 'full' }));
      expect(svg.toLowerCase(), JSON.stringify(mode)).not.toContain('lin mei');
    }
    const live = await text(await send(e.id, 'bazi-pillars', { header: 'full' }));
    expect(live).toContain('house, Ipoh');
    await setProfile('pseudonymize', {
      keep_birth_data: true,
      keep_locations: true,
      redact_unlinked_names: false,
    });
    expect(await text(await send(e.id, 'bazi-pillars', { header: 'full' }))).toContain(
      'Lin Mei&#39;s house',
    );
  });

  it('none keeps the place as written (the owner own file, as in a bundle), on one line', async () => {
    const e = await person({ birth: born({ name: 'Old Town\n  Clinic', lat: 1, lon: 2 }) });
    const svg = await text(await send(e.id, 'bazi-pillars', { header: 'full' }));
    expect(svg).toContain('Old Town Clinic');
  });

  it('strip never writes a place, and a name in it cannot get out through the pseudonymize path either', async () => {
    await setProfile('strip', { keep_birth_data: true, keep_locations: true });
    const e = await mk();
    const res = await send(e.id, 'bazi-pillars', { header: 'full' });
    expect(res.status).toBe(409); // a chart never leaves under strip
  });
});

describe('O2: a style pack with any valid pack ref can be used for a file, and the record stays readable', () => {
  for (const [id, version] of [
    ['kwongtn/tidy-look', '1.0.0'],
    ['upper-pre', '1.0.0-RC1'],
    ['build-meta', '1.0.0+build.5'],
  ] as const)
    it(`${id}@${version}`, async () => {
      await installStyle(id, version, { 'palette.yaml': PRINT_PALETTE });
      expect((await chooseStyles({ bazi: id })).status).toBe(200);
      const e = await person();
      const res = await send(e.id, 'bazi-pillars');
      expect(res.status).toBe(200);
      expect(res.headers.get('x-chart-style')).toBe(`${id}@${version}`);
      // The person page lists the records with the schema: it must still answer, and the record must parse.
      const page = await c.get(`/api/entities/${e.id}`);
      expect(page.status, await page.clone().text()).toBe(200);
      const row = (await records()).at(-1);
      const parsed = ExportRecord.parse({ ...row, entity_ids: row?.entity_ids });
      expect(parsed.chart_ref?.style).toBe(`${id}@${version}`);
    });
});

describe('O4: the style sample is served with the API policy, sandbox included', () => {
  it('has default-src none, sandbox and frame-ancestors none', async () => {
    const res = await c.get(
      '/api/chart-styles/preview?family=western&style=chart-style-default&theme=light&language=en',
    );
    expect(res.status).toBe(200);
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('sandbox');
    expect(csp).toContain("frame-ancestors 'none'");
  });
});

describe('two people who differ only in their birth place give the same file where the place may not leave', () => {
  const EVERY_LAYER = {
    signs: true,
    houses: true,
    angles: true,
    'aspects-major': true,
    'aspects-minor': true,
    degrees: true,
    retrograde: true,
    'aspect-grid': true,
    transit: true,
  };
  const CASES: [Kind, Record<string, unknown>][] = [
    ['western', { density: 'glyphs', layers: EVERY_LAYER }],
    ['western', { density: 'labelled', layers: EVERY_LAYER }],
    ['western', { density: 'full', layers: EVERY_LAYER }],
    ['ziwei', { period: 'natal', layout: 'horizontal', gods: true, density: 'full' }],
    ['ziwei', { period: 'yearly', layout: 'vertical', fly_from: 3 }],
    ['bazi-pillars', { density: 'full', order: 'rtl' }],
    ['bazi-sky', { density: 'full' }],
    // The South square is drawn without its Ascendant mark where the place may not leave: the same file for any place.
    ['vedic-south', { density: 'glyphs' }],
    ['vedic-south', { density: 'labelled' }],
    ['vedic-south', { density: 'full' }],
    // The calendar and cycle diagrams read no place at all (MM.D): the same file for any place, whatever the gate says.
    ['mesoamerican-birth', { density: 'glyphs' }],
    ['mesoamerican-birth', { density: 'full' }],
    ['fengshui-mansions', { density: 'full', orientation: 'north_up' }],
    ['fengshui-plate', { density: 'full', plate: 'natal' }],
    ['fengshui-plate', { density: 'labelled', plate: 'annual', orientation: 'north_up' }],
  ];

  async function pairs(label: string) {
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: false });
    const a = await person({ birth: born(SHANGHAI) });
    const b = await person({ birth: born(REYKJAVIK) });
    // The Flying Stars plate is drawn from a property with a facing.
    const house = { type: 'property', property: { facing_degrees: 165, period: 9 } };
    const pa = await person({ ...house, birth: born(SHANGHAI) });
    const pb = await person({ ...house, birth: born(REYKJAVIK) });
    for (const [chart, options] of CASES)
      for (const theme of ['light', 'print'])
        for (const language of ['en', 'zh-TW']) {
          const over = { options, theme, language, preview: true };
          const [ea, eb] = chart === 'fengshui-plate' ? [pa, pb] : [a, b];
          const [x, y] = [await send(ea.id, chart, over), await send(eb.id, chart, over)];
          expect(
            await text(y),
            `${label} ${chart} ${JSON.stringify(options)} ${theme} ${language}`,
          ).toBe(await text(x));
        }
  }

  it('in the default style', () => pairs('default'), 60_000);

  it('under a style that switches every Western layer on and asks for full density', async () => {
    const layers = [
      'signs',
      'houses',
      'angles',
      'aspects-major',
      'aspects-minor',
      'degrees',
      'retrograde',
      'aspect-grid',
      'transit',
    ];
    await installStyle('greedy-look', '1.0.0', {
      'layout.yaml': `layout:\n  density: full\n${layers.map((l) => `  western.layers.${l}: on`).join('\n')}\n`,
    });
    expect((await chooseStyles({ western: 'greedy-look' })).status).toBe(200);
    await pairs('greedy');
    const e = await person({ birth: born(SHANGHAI) });
    const svg = await text(await send(e.id, 'western', { preview: true }));
    expect(svg).not.toContain('<g id="houses">');
    expect(svg).not.toContain('<g id="angles">');
  }, 60_000);

  it('as a PNG too', async () => {
    await setProfile('pseudonymize', { keep_birth_data: true, keep_locations: false });
    const a = await person({ birth: born(SHANGHAI) });
    const b = await person({ birth: born(REYKJAVIK) });
    for (const chart of ['western', 'bazi-sky', 'vedic-south', 'mesoamerican-birth'] as const) {
      const over = { format: 'png', text_mode: undefined, png_size: 1200, preview: true };
      const [x, y] = [await send(a.id, chart, over), await send(b.id, chart, over)];
      expect(
        Buffer.from(await y.arrayBuffer()).equals(Buffer.from(await x.arrayBuffer())),
        chart,
      ).toBe(true);
    }
  });
});

describe('a hostile label never becomes markup', () => {
  const ODD_TAGS = (svg: string) =>
    [...svg.matchAll(/<\/?([A-Za-z][A-Za-z0-9]*)/g)]
      .map((m) => m[1] as string)
      .filter(
        (t) => !['svg', 'title', 'desc', 'g', 'path', 'line', 'circle', 'rect', 'text'].includes(t),
      );

  for (const pseudonym of [
    '</title><script>alert(1)</script>',
    'A&B "q" \'s\' <b>',
    ']]> &#x0; &lt;',
  ])
    it(`the pseudonym ${JSON.stringify(pseudonym)} is text in every mode and the file still parses`, async () => {
      await setProfile('pseudonymize', { keep_birth_data: true });
      const e = await person({ pseudonym });
      for (const mode of [{ text_mode: 'live' }, { text_mode: 'outlines' }]) {
        const svg = await text(await send(e.id, 'bazi-pillars', { ...mode, header: 'label' }));
        expect(ODD_TAGS(svg)).toEqual([]);
        expect(svg).not.toMatch(/<script|<b>/);
        await sharp(Buffer.from(svg), { density: 20 }).png().toBuffer(); // librsvg is a strict XML parser
      }
      const png = await send(e.id, 'bazi-pillars', {
        format: 'png',
        text_mode: undefined,
        png_size: 1200,
        header: 'label',
      });
      expect(png.status).toBe(200);
    });

  it('a direction override or a zero-width character is refused or drawn as itself, and nothing is written when refused', async () => {
    await setProfile('pseudonymize', { keep_birth_data: true });
    const rlo = await person({ pseudonym: 'RLO ‮evil' });
    const before = (await records()).length;
    for (const mode of [{ text_mode: 'live' }, { text_mode: 'outlines' }]) {
      const res = await send(rlo.id, 'bazi-pillars', { ...mode, header: 'label' });
      expect(res.status).toBe(422);
    }
    expect(await records()).toHaveLength(before);
    const zw = await person({ pseudonym: 'zero​width' });
    const live = await text(await send(zw.id, 'bazi-pillars', { header: 'label' }));
    expect(live).toContain('zero​width');
    expect(
      (await send(zw.id, 'bazi-pillars', { text_mode: 'outlines', header: 'label' })).status,
    ).toBe(422);
  });
});

describe('the file destination decides, not the clipboard', () => {
  async function destinations(clipboard: 'none' | 'strip', file: 'none' | 'strip') {
    const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
      c.get('/api/settings'),
    );
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
    await c.ok(c.put('/api/settings', { ...doc, redaction_defaults: { clipboard, file } }));
  }
  it('a strict clipboard does not hold a file back, and a strict file is not opened by a loose clipboard', async () => {
    const e = await person();
    await destinations('strip', 'none');
    expect((await send(e.id, 'bazi-pillars', { preview: true })).status).toBe(200);
    await destinations('none', 'strip');
    expect((await send(e.id, 'bazi-pillars', { preview: true })).status).toBe(409);
  });
});

describe('who may call the route, and what a tampered body can do', () => {
  it('a bearer token (OAuth or local) is refused: the route is for the signed-in browser', async () => {
    const e = await person();
    const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'none' });
    const res = await s.app.request(`/api/entities/${e.id}/charts/export`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify(body('western')),
    });
    expect(res.status).toBe(401);
    expect((await records()).filter((r) => r.entity_ids.includes(e.id))).toHaveLength(0);
  });

  it('a layer name, a prototype key or a size the dialog never sends is a 422 and writes nothing', async () => {
    const e = await person();
    const before = (await records()).length;
    const raw = (txt: string) =>
      c.request('POST', `/api/entities/${e.id}/charts/export`, {
        body: txt,
        headers: { 'content-type': 'application/json' },
      });
    const base = JSON.stringify(body('western'));
    for (const bad of [
      base.replace('"options":{}', '"options":{"layers":{"evil":true}}'),
      base.replace('"options":{}', '"options":{"layers":{"__proto__":true}}'),
      base.replace('{', '{"__proto__":{"format":"png"},'),
      JSON.stringify(body('western', { format: 'png', text_mode: undefined, png_size: 99999 })),
      JSON.stringify(body('western', { style: 'chart-style-print' })),
      JSON.stringify(body('western', { label: 'Alexa Quill' })),
    ])
      expect((await raw(bad)).status, bad.slice(0, 80)).toBe(422);
    expect(await records()).toHaveLength(before);
  });
});

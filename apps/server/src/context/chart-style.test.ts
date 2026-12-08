// Chart styles on the server (ADR-0075): the built-in packs, choosing a style per picture family, the export that uses the active
// style and records it, the fallback when a style disappears, a style that never makes a stored chart stale, the preview, and a
// hostile pack that installs nothing.
import { join } from 'node:path';
import {
  type EntityView,
  ExportRecord,
  type MethodSummary,
  setEphemerisBackend,
} from '@seshatlas/core';
import type { BuiltinKind } from '@seshatlas/core/chartviz';
import { packChecksum, readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportRecords, packs, settings } from '../db/schema.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

void packChecksum;
const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');
let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
beforeAll(async () => {
  swiss = await createSwissBackend({});
  setEphemerisBackend(swiss);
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

const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
};
const person = () =>
  c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: 'Alexa Quill',
      aliases: ['Zeta'],
      pseudonym: 'Orchid Style',
      gender: 'female',
      birth: BORN,
    }),
    201,
  );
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
const exported = (id: string, chart: Kind, over: Record<string, unknown> = {}) =>
  c.post(`/api/entities/${id}/charts/export`, body(chart, over));
const records = /*@m11*/async () => await s.ctx.db.rows(s.ctx.db.select().from(exportRecords));
const lastRecord = /*@m11*/async () => {
  const all = await records();
  const rec = all.at(-1);
  if (!rec) throw new Error('no record');
  return ExportRecord.parse({ ...rec, entity_ids: rec.entity_ids });
};

/** The whole settings document back, with the chart styles replaced (the PUT takes the whole document). */
async function putStyles(styles: Record<string, string> | undefined, expectStatus = 200) {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, chart_styles: _s, ...doc } = cur;
  // A group that is sent, even `{}`, replaces the stored one; a group that is left out keeps it (N12).
  return c.put('/api/settings', { ...doc, chart_styles: styles ?? {} }).then((r) => {
    expect(r.status).toBe(expectStatus);
    return r;
  });
}
const userId = /*@m11*/async () => (await s.ctx.db.rows(s.ctx.db.select().from(settings)))[0]?.user_id as string;
/** Writes a choice the PUT would refuse (a style that was there and is gone now). */
/*@m11*/async function forceStyles(styles: Record<string, string>) {
  const row = await s.ctx.db.row(s.ctx.db.select().from(settings).where(eq(settings.user_id, await userId())));
  await s.ctx.db.exec(s.ctx.db
    .update(settings)
    .set({ data: { ...row?.data, chart_styles: styles } as never })
    .where(eq(settings.user_id, await userId())));
}

function zip(files: Record<string, string>) {
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
async function zipFixture(dir: string): Promise<Uint8Array> {
  const files = await readPackDir(join(FIXTURES, dir));
  return zipSync(Object.fromEntries(files), { level: 6 });
}
function importZip(bytes: Uint8Array) {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'pack.zip', { type: 'application/zip' }),
  );
  return c.request('POST', '/api/packs/import', { form });
}
const styleList = async () =>
  (await c.ok<{ items: MethodSummary[] }>(c.get('/api/methods'))).items.filter(
    (m) => m.adapter === 'chart-style',
  );

describe('the built-in styles', () => {
  it('are listed with their publisher and licence, as method packs of the chart-style adapter', async () => {
    const list = await styleList();
    expect(list.map((m) => m.id).sort()).toEqual([
      'chart-style-default',
      'chart-style-high-contrast',
      'chart-style-print',
    ]);
    for (const m of list)
      expect(m).toMatchObject({
        input_kind: 'chart',
        source: 'builtin',
        publisher: 'builtin',
        license_spdx: 'CC0-1.0',
        version: '1.0.0',
      });
  });

  it('send their canonical parts to the app, not their files', async () => {
    const view = await c.ok<{ ref: string; data: Record<string, unknown> }>(
      c.get('/api/methods/chart-style-print/data'),
    );
    expect(view.ref).toBe('chart-style-print@1.0.0');
    expect(Object.keys(view.data).sort()).toEqual(['layout', 'palette']);
    expect(view.data.palette).toHaveProperty('ink.light', '#000000');
  });
});

describe('choosing a style', () => {
  it('is a setting per family that the person makes; an unknown or foreign id is refused', async () => {
    await putStyles({ western: 'chart-style-print', ziwei: 'chart-style-high-contrast' });
    const now = await c.ok<{ chart_styles?: Record<string, string> }>(c.get('/api/settings'));
    expect(now.chart_styles).toEqual({
      western: 'chart-style-print',
      ziwei: 'chart-style-high-contrast',
    });
    // A whole-document save that leaves the group out keeps the choice (N12).
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, chart_styles: _s, ...doc } = cur;
    await c.ok(c.put('/api/settings', doc));
    expect(
      (await c.ok<{ chart_styles?: object }>(c.get('/api/settings'))).chart_styles,
    ).toBeDefined();
    for (const bad of ['no-such-style', 'iching', 'rws-1909']) {
      const res = await putStyles({ western: bad }, 422);
      const err = (await res.json()) as { errors: { code: string; pointer: string }[] };
      expect(err.errors).toContainEqual(
        expect.objectContaining({
          code: 'CHART_STYLE_UNKNOWN',
          pointer: '/body/chart_styles/western',
        }),
      );
    }
    // Only five families exist (western, ziwei, bazi, vedic, cycles): any other word is refused.
    const cur2 = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _a, updated_at: _b, providers: _c, chart_styles: _d, ...rest } = cur2;
    expect(
      (
        await c.put('/api/settings', {
          ...rest,
          chart_styles: { nonexistent: 'chart-style-print' },
        })
      ).status,
    ).toBe(422);
    await putStyles(undefined);
  });
});

describe('an export uses the active style of its family and records it', () => {
  let id: string;
  beforeAll(async () => {
    id = (await person()).id;
  });

  it('the default style: the footer names it, the record holds id@version, the headers say so', async () => {
    await putStyles(undefined);
    const res = await exported(id, 'western');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-chart-style')).toBe('chart-style-default@1.0.0');
    expect(res.headers.get('x-chart-style-fallback')).toBeNull();
    const svg = await res.text();
    expect(svg).toContain('style chart-style-default@1.0.0');
    expect(svg).toContain('<g id="footer">');
    expect((await lastRecord()).chart_ref?.style).toBe('chart-style-default@1.0.0');
  });

  it('a chosen style changes the bytes of its own family only, and the record follows', async () => {
    const before = {
      western: await (await exported(id, 'western')).text(),
      ziwei: await (await exported(id, 'ziwei')).text(),
    };
    await putStyles({ western: 'chart-style-print' });
    const res = await exported(id, 'western');
    const svg = await res.text();
    expect(res.headers.get('x-chart-style')).toBe('chart-style-print@1.0.0');
    expect(svg).toContain('style chart-style-print@1.0.0');
    expect(svg).not.toBe(before.western);
    // The monochrome palette is in the bytes: every colour is a grey.
    const colours = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1] as string);
    expect(colours.length).toBeGreaterThan(20);
    for (const hex of colours)
      expect(hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6), hex).toBe(
        true,
      );
    expect((await lastRecord()).chart_ref?.style).toBe('chart-style-print@1.0.0');
    // Another family keeps its own (default) style.
    const zw = await exported(id, 'ziwei');
    expect(zw.headers.get('x-chart-style')).toBe('chart-style-default@1.0.0');
    expect(await zw.text()).toBe(before.ziwei);
    // The picture's header is the same: the style is in the footer, not in what the chart says.
    const head = (x: string) =>
      x.match(/<desc[^>]*>([^<]*)<\/desc>/)?.[1]?.replace(/ style [^ ]+\.$/, '');
    expect(head(svg)).toBe(head(before.western));
  });

  it('works for PNG too, and the record has neither the picture nor the palette', async () => {
    await putStyles({ western: 'chart-style-high-contrast' });
    const res = await exported(id, 'western', { format: 'png', text_mode: undefined });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect((await lastRecord()).chart_ref?.style).toBe('chart-style-high-contrast@1.0.0');
    const text = JSON.stringify((await records()).at(-1));
    expect(text).not.toContain('#');
  });

  it('a style that is gone falls back to the default and says why, in the headers and the record', async () => {
    await forceStyles({ western: 'vanished-style' });
    const res = await exported(id, 'western');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-chart-style')).toBe('chart-style-default@1.0.0');
    expect(res.headers.get('x-chart-style-fallback')).toBe('not_installed:vanished-style');
    expect(await res.text()).toContain('style chart-style-default@1.0.0');
    expect((await lastRecord()).chart_ref?.style).toBe('chart-style-default@1.0.0');
    // A disabled pack is a different reason.
    await s.ctx.db.exec(s.ctx.db
      .update(packs)
      .set({ enabled: false })
      .where(eq(packs.pack_id, 'chart-style-print')));
    await s.ctx.packs.reload();
    try {
      await forceStyles({ western: 'chart-style-print' });
      const off = await exported(id, 'western');
      expect(off.headers.get('x-chart-style-fallback')).toBe('disabled:chart-style-print');
    } finally {
      await s.ctx.db.exec(s.ctx.db
        .update(packs)
        .set({ enabled: true })
        .where(eq(packs.pack_id, 'chart-style-print')));
      await s.ctx.packs.reload();
      await putStyles(undefined);
    }
  });

  it('the Vedic family is styled apart: both squares follow it and no other family does (MM.5f)', async () => {
    await putStyles(undefined);
    const before = {
      north: await (await exported(id, 'vedic-north')).text(),
      south: await (await exported(id, 'vedic-south')).text(),
      western: await (await exported(id, 'western')).text(),
    };
    expect(before.north).toContain('style chart-style-default@1.0.0');
    // A choice for another family leaves both squares as they were.
    await putStyles({ western: 'chart-style-print', bazi: 'chart-style-print' });
    expect(await (await exported(id, 'vedic-north')).text()).toBe(before.north);
    expect(await (await exported(id, 'vedic-south')).text()).toBe(before.south);
    // The family is now accepted by the settings route (it was refused as unknown before MM.5f).
    await putStyles({ vedic: 'chart-style-print' });
    for (const kind of ['vedic-north', 'vedic-south'] as const) {
      const res = await exported(id, kind);
      expect(res.status, kind).toBe(200);
      expect(res.headers.get('x-chart-style'), kind).toBe('chart-style-print@1.0.0');
      const svg = await res.text();
      expect(svg, kind).toContain('style chart-style-print@1.0.0');
      expect(svg, kind).not.toBe(kind === 'vedic-north' ? before.north : before.south);
      // The monochrome palette is in the bytes: every colour is a grey.
      const colours = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1] as string);
      expect(colours.length, kind).toBeGreaterThan(10);
      for (const hex of colours)
        expect(
          hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6),
          hex,
        ).toBe(true);
      expect((await lastRecord()).chart_ref, kind).toMatchObject({
        view: kind,
        providers: ['vedic'],
        style: 'chart-style-print@1.0.0',
      });
    }
    // The Western wheel keeps its own (default) style.
    expect(await (await exported(id, 'western')).text()).toBe(before.western);
    // A style that is gone falls back to the default for both squares, and says why.
    await forceStyles({ vedic: 'vanished-style' });
    for (const kind of ['vedic-north', 'vedic-south'] as const) {
      const res = await exported(id, kind);
      expect(res.status, kind).toBe(200);
      expect(res.headers.get('x-chart-style'), kind).toBe('chart-style-default@1.0.0');
      expect(res.headers.get('x-chart-style-fallback'), kind).toBe('not_installed:vanished-style');
      expect((await lastRecord()).chart_ref?.style, kind).toBe('chart-style-default@1.0.0');
    }
    await putStyles(undefined);
  });

  it('the cycles family is styled apart: the three calendar and cycle diagrams follow it and no other family does (MM.D)', async () => {
    await putStyles(undefined);
    const property = (
      await c.ok<EntityView>(
        c.post('/api/entities', {
          type: 'property',
          name: 'Alexa Quill House',
          pseudonym: 'Orchid Style House',
          gender: 'female',
          birth: BORN,
          property: { facing_degrees: 165, period: 9 },
        }),
        201,
      )
    ).id;
    const KINDS = ['mesoamerican-birth', 'fengshui-mansions', 'fengshui-plate'] as const;
    const draw = async (kind: (typeof KINDS)[number]) =>
      (await exported(kind === 'fengshui-plate' ? property : id, kind)).text();
    // One at a time: the route makes one file at a time per process.
    const before: Record<string, string> = {
      western: await (await exported(id, 'western')).text(),
    };
    for (const kind of KINDS) before[kind] = await draw(kind);
    for (const kind of KINDS)
      expect(before[kind], kind).toContain('style chart-style-default@1.0.0');
    // A choice for another family leaves the three as they were; the family is accepted by the settings route.
    await putStyles({
      western: 'chart-style-print',
      bazi: 'chart-style-print',
      vedic: 'chart-style-print',
    });
    for (const kind of KINDS) expect(await draw(kind), kind).toBe(before[kind]);
    await putStyles({ cycles: 'chart-style-print' });
    for (const kind of KINDS) {
      const res = await exported(kind === 'fengshui-plate' ? property : id, kind);
      expect(res.status, kind).toBe(200);
      expect(res.headers.get('x-chart-style'), kind).toBe('chart-style-print@1.0.0');
      const svg = await res.text();
      expect(svg, kind).toContain('style chart-style-print@1.0.0');
      expect(svg, kind).not.toBe(before[kind]);
      // The monochrome palette is in the bytes: every colour is a grey (no hue tells a mark: the tones are the neutral ones).
      const colours = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1] as string);
      expect(colours.length, kind).toBeGreaterThan(10);
      for (const hex of colours)
        expect(
          hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6),
          hex,
        ).toBe(true);
      expect((await lastRecord()).chart_ref, kind).toMatchObject({
        view: kind,
        style: 'chart-style-print@1.0.0',
      });
    }
    // The Western wheel keeps its own (default) style.
    expect(await (await exported(id, 'western')).text()).toBe(before.western);
    // A style that is gone falls back to the default for all three, and says why.
    await forceStyles({ cycles: 'vanished-style' });
    for (const kind of KINDS) {
      const res = await exported(kind === 'fengshui-plate' ? property : id, kind);
      expect(res.status, kind).toBe(200);
      expect(res.headers.get('x-chart-style'), kind).toBe('chart-style-default@1.0.0');
      expect(res.headers.get('x-chart-style-fallback'), kind).toBe('not_installed:vanished-style');
      expect((await lastRecord()).chart_ref?.style, kind).toBe('chart-style-default@1.0.0');
    }
    await putStyles(undefined);
  });

  it('a style never makes a stored chart stale: same payload, same input hash, same ETag', async () => {
    const charts = async () => {
      const res = await c.get(`/api/entities/${id}/charts?as_of=2026-06-15`);
      const json = (await res.json()) as {
        charts: { provider_id: string; input_hash: string; payload: unknown }[];
      };
      return { etag: res.headers.get('etag'), json };
    };
    await putStyles(undefined);
    const a = await charts();
    await putStyles({
      western: 'chart-style-print',
      ziwei: 'chart-style-high-contrast',
      bazi: 'chart-style-print',
    });
    const b = await charts();
    expect(b.etag).toBe(a.etag);
    expect(b.json.charts.map((x) => x.input_hash)).toEqual(a.json.charts.map((x) => x.input_hash));
    expect(JSON.stringify(b.json.charts.map((x) => x.payload))).toBe(
      JSON.stringify(a.json.charts.map((x) => x.payload)),
    );
    await putStyles(undefined);
  });
});

describe('the preview', () => {
  it('draws a made-up sample in the chosen style, for an <img>, without any entity', async () => {
    const get = (q: string) => c.get(`/api/chart-styles/preview?${q}`);
    const plain = await get('family=western&style=chart-style-default&theme=light&language=en');
    expect(plain.status).toBe(200);
    expect(plain.headers.get('content-type')).toContain('image/svg+xml');
    expect(plain.headers.get('content-security-policy')).toContain("default-src 'none'");
    const a = await plain.text();
    expect(a).toMatch(/^<svg /);
    expect(a).not.toMatch(/<script|href|<image|onload/i);
    const print = await (
      await get('family=western&style=chart-style-print&theme=light&language=en')
    ).text();
    expect(print).not.toBe(a);
    const dark = await (
      await get('family=western&style=chart-style-default&theme=dark&language=en')
    ).text();
    expect(dark).not.toBe(a);
    for (const family of ['ziwei', 'bazi', 'vedic', 'cycles'])
      expect(
        (await get(`family=${family}&style=chart-style-print&theme=dark&language=zh-CN`)).status,
      ).toBe(200);
    // The Vedic sample is the North chart of a fixed made-up payload (MM.5f): the Ascendant and the grahas are drawn, no person is.
    const vedic = async (q: string) => (await get(`family=vedic&${q}`)).text();
    const v = await vedic('style=chart-style-default&theme=light&language=en');
    expect(v).toMatch(/^<svg /);
    expect(v).not.toMatch(/<script|href|<image|onload/i);
    expect(v).toContain('Vedic chart, North Indian layout');
    expect(v).toContain('>Asc<');
    expect(v).toContain('>Su<');
    expect(v).toBe(await vedic('style=chart-style-default&theme=light&language=en'));
    expect(await vedic('style=chart-style-print&theme=light&language=en')).not.toBe(v);
    expect(await vedic('style=chart-style-default&theme=dark&language=en')).not.toBe(v);
    expect(await vedic('style=chart-style-default&theme=light&language=zh-CN')).toContain(
      '吠陀命盘，北印度式',
    );
    // The cycles sample is the Mesoamerican birth picture of a fixed made-up payload (MM.D): the Dreamspell label is drawn, no person is.
    const cycles = async (q: string) => (await get(`family=cycles&${q}`)).text();
    const cy = await cycles('style=chart-style-default&theme=light&language=en');
    expect(cy).toMatch(/^<svg /);
    expect(cy).not.toMatch(/<script|href|<image|onload/i);
    expect(cy).toContain('Mesoamerican birth day');
    expect(cy).toContain('Dreamspell count (modern, 1990), not the traditional count');
    expect(cy).not.toContain('Alexa');
    expect(cy).toBe(await cycles('style=chart-style-default&theme=light&language=en'));
    expect(await cycles('style=chart-style-print&theme=light&language=en')).not.toBe(cy);
    expect(await cycles('style=chart-style-default&theme=dark&language=en')).not.toBe(cy);
    expect(await cycles('style=chart-style-default&theme=light&language=zh-CN')).toContain(
      '中美洲历法出生日',
    );
    expect(await cycles('style=chart-style-default&theme=light&language=zh-TW')).toContain(
      '中美洲曆法出生日',
    );
    expect((await get('family=western&style=no-such&theme=light')).status).toBe(404);
    expect((await get('family=western&style=iching&theme=light')).status).toBe(404);
    expect((await get('family=nonexistent&style=chart-style-print&theme=light')).status).toBe(422);
    expect((await get('family=western&style=chart-style-print&theme=print')).status).toBe(422);
  });
});

describe('installing a style', () => {
  it('the example pack installs from a zip, is listed and chosen, and sends its glyphs re-serialised', async () => {
    const res = await importZip(await zipFixture('valid/chart-style-example'));
    expect(res.status).toBe(201);
    expect((await styleList()).map((m) => m.id)).toContain('example-chart-style');
    await putStyles({ ziwei: 'example-chart-style' });
    const view = await c.ok<{
      data: { glyphs?: Record<string, string>; labels?: Record<string, unknown> };
    }>(c.get('/api/methods/example-chart-style/data'));
    expect(view.data.glyphs?.['body.sun']).toMatch(/^M4 12A8 8 0 1 0 20 12/);
    expect(Object.keys(view.data.labels ?? {})).toEqual(['en', 'zh-CN']);
    const preview = await c.get(
      '/api/chart-styles/preview?family=western&style=example-chart-style&theme=light&language=en',
    );
    expect(preview.status).toBe(200);
    expect(await preview.text()).toContain('>ARI<');
    await putStyles(undefined);
  });

  it('a hostile zip installs nothing: bad colour, a glyph with a script tail, a missing tone, an alias bomb', async () => {
    const before = (await styleList()).map((m) => m.id).sort();
    const bomb = `a: &a [x, x, x, x, x, x, x, x, x]\n${'bcdefghij'
      .split('')
      .map(
        (k, i) =>
          `${k}: &${k} [${Array(9)
            .fill(`*${i === 0 ? 'a' : 'bcdefghij'[i - 1]}`)
            .join(', ')}]`,
      )
      .join('\n')}\nlayout: *j\n`;
    const manifest = (id: string, data: string[]) =>
      `schema: seshatlas/method/v1\nid: ${id}\nversion: 1.0.0\nname: { en: "${id}" }\nlicense: { spdx: "CC0-1.0" }\nadapter: chart-style\ninput_kind: chart\ndata: [${data.join(', ')}]\n`;
    const hostile: Uint8Array[] = [
      await zipFixture('invalid/chart-style-bad-colour'),
      await zipFixture('invalid/chart-style-bad-glyph'),
      await zipFixture('invalid/chart-style-missing-tone'),
      zip({ 'method.yaml': manifest('bomb-style', ['./layout.yaml']), 'layout.yaml': bomb }),
      zip({
        'method.yaml': manifest('css-style', ['./style.css']),
        'style.css': 'body { background: url(x) }',
      }),
    ];
    for (const bytes of hostile) {
      const res = await importZip(bytes);
      expect(res.status, await res.clone().text()).toBe(422);
    }
    expect((await styleList()).map((m) => m.id).sort()).toEqual(before);
  });
});

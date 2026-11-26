// Chart styles (ADR-0075): the built-in packs, the default-style identity, the hostile-input suite of docs/ideas/m7-chart-svgs.md
// section 9, and what a style does and does not change.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { parsePack } from '../packs/pack.js';
import { type BaziPayload, baziFacts } from '../providers/bazi.js';
import type { ProviderInput } from '../providers/types.js';
import { type ZiweiPayload, ziweiFacts } from '../providers/ziwei.js';
import { BAZI_STRINGS_EN, buildBaziPillarsScene, buildBaziSkyScene } from './bazi.js';
import { aspectKind } from './geometry.js';
import {
  type ChartStyle,
  type ChartStyleParts,
  contrastRatio,
  DEFAULT_CHART_STYLE,
  DEFAULT_LAYOUT,
  LABEL_KEYS,
  LAYOUT_SPEC,
  type Palette,
  paletteContrastProblems,
  parseChartStyle,
  resolveChartStyle,
  ringsOf,
  withFooter,
} from './index.js';
import { transformPathData } from './path-data.js';
import { sceneKeys, walkNodes } from './scene.js';
import { sceneToSvg } from './svg.js';
import { westernPlanetsOnly, westernWithHouses } from './test-payloads.js';
import { TONE_PALETTE, TONES } from './tones.js';
import { buildWesternScene, WESTERN_STRINGS_EN } from './western.js';
import { buildZiweiScene, ZIWEI_STRINGS_EN } from './ziwei.js';

const METHODS = join(import.meta.dirname, '../../../packs/methods');
const readPack = (id: string): Record<string, unknown> => {
  const dir = join(METHODS, id);
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => /^(palette|glyphs|layout|labels)\.yaml$/.test(f))
      .map((f) => [`./${f}`, parse(readFileSync(join(dir, f), 'utf8'))]),
  );
};
const style = (id: string, locale = 'en'): ChartStyle => {
  const { parts, problems } = parseChartStyle(readPack(id));
  expect(problems).toEqual([]);
  return resolveChartStyle(parts, `${id}@1.0.0`, locale);
};
const messages = (files: Record<string, unknown>) =>
  parseChartStyle(files).problems.map((p) => p.message);
const palette = (change: (p: Record<string, Record<string, unknown>>) => void = () => {}) => {
  const p = JSON.parse(JSON.stringify(TONE_PALETTE));
  change(p);
  return { './palette.yaml': { tones: p } };
};
const layout = (l: Record<string, unknown>) => ({ './layout.yaml': { layout: l } });
const glyphs = (g: Record<string, unknown>) => ({ './glyphs.yaml': { glyphs: g } });
const labels = (l: Record<string, unknown>) => ({ './labels.yaml': { locales: l } });
const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

describe('the built-in chart-style packs', () => {
  it('chart-style-default restates the built-in look: palette, layout, nothing else', () => {
    const files = readPack('chart-style-default');
    expect(Object.keys(files).sort()).toEqual(['./layout.yaml', './palette.yaml']);
    const { parts, problems } = parseChartStyle(files);
    expect(problems).toEqual([]);
    expect(parts.palette).toEqual(TONE_PALETTE);
    // Every parameter that has a default is written out at that default.
    expect({ ...DEFAULT_LAYOUT, ...parts.layout }).toEqual(DEFAULT_LAYOUT);
    expect(Object.keys(parts.layout ?? {}).sort()).toEqual(Object.keys(DEFAULT_LAYOUT).sort());
    // The palette equals the built-in one, so on screen the tokens stay (no custom property is set).
    expect(resolveChartStyle(parts, 'chart-style-default@1.0.0').palette).toBeNull();
  });

  it('chart-style-print is grey only, and the six aspect kinds still differ by dash or width', () => {
    const s = style('chart-style-print');
    expect(s.palette).not.toBeNull();
    for (const t of TONES)
      for (const c of Object.values((s.palette as Palette)[t])) {
        expect(c.slice(1, 3), `${t} ${c}`).toBe(c.slice(3, 5));
        expect(c.slice(3, 5), `${t} ${c}`).toBe(c.slice(5, 7));
      }
    const look = (k: string) =>
      `${s.layout[`western.aspect.width.${k}`]}|${(s.layout[`western.aspect.dash.${k}`] as number[]).join(',')}`;
    const kinds = ['conjunction', 'sextile', 'square', 'trine', 'opposition', 'minor'];
    expect(new Set(kinds.map(look)).size).toBe(kinds.length);
  });

  it('chart-style-high-contrast keeps text at 7:1 and meaningful lines at 4.5:1', () => {
    const s = style('chart-style-high-contrast');
    expect(paletteContrastProblems(s.palette as Palette, 7, 4.5)).toEqual([]);
  });
});

describe('applying a style', () => {
  let western: Awaited<ReturnType<typeof westernWithHouses>>;
  let planets: Awaited<ReturnType<typeof westernPlanetsOnly>>;
  let ziwei: ZiweiPayload;
  let bazi: BaziPayload;
  beforeAll(async () => {
    western = await westernWithHouses();
    planets = await westernPlanetsOnly();
    const input: ProviderInput = {
      occurred_at: '2026-11-05T12:00:00+08:00',
      tz: 'Asia/Shanghai',
      birth: { datetime: '1990-03-15T08:30:00+08:00', tz: 'Asia/Shanghai', time_known: 'exact' },
      gender: 'female',
    };
    ziwei = await ziweiFacts(input);
    bazi = baziFacts(input);
  });
  const W = { strings: WESTERN_STRINGS_EN, language: 'en' };
  const file = (scene: Parameters<typeof sceneToSvg>[0] | null, s?: ChartStyle) => {
    if (!scene) throw new Error('no scene');
    return sceneToSvg(scene, {
      mode: 'file',
      theme: 'light',
      ...(s?.palette ? { palette: s.palette } : {}),
    });
  };
  const everything = (s?: ChartStyle) => {
    const st = s ? { style: s } : {};
    const layers = { 'aspects-minor': true, degrees: true, retrograde: true };
    return [
      buildWesternScene(western, { ...W, ...st }),
      buildWesternScene(western, { ...W, density: 'glyphs', ...st }),
      buildWesternScene(western, { ...W, density: 'full', layers, ...st }),
      buildWesternScene(planets, { ...W, layers: {}, ...st }),
      buildZiweiScene(ziwei, { strings: ZIWEI_STRINGS_EN, ...st }),
      buildZiweiScene(ziwei, {
        strings: ZIWEI_STRINGS_EN,
        layout: 'vertical',
        density: 'full',
        ...st,
      }),
      buildBaziPillarsScene(bazi, { strings: BAZI_STRINGS_EN, language: 'en', ...st }),
      buildBaziSkyScene(bazi, western, { strings: BAZI_STRINGS_EN, language: 'en', ...st }),
    ];
  };

  it('the default style changes nothing: every scene and every file byte is the same', () => {
    const plain = everything();
    const styled = everything(style('chart-style-default'));
    expect(styled).toEqual(plain);
    for (const [i, scene] of plain.entries()) {
      expect(file(styled[i] ?? null), `picture ${i}`).toBe(file(scene));
      // DEFAULT_CHART_STYLE (the code's own) is the same thing.
      expect(file(everything(DEFAULT_CHART_STYLE)[i] ?? null)).toBe(file(scene));
    }
  });

  it('the default rings are the built-in radii', () => {
    expect(ringsOf(DEFAULT_LAYOUT)).toEqual({
      signOut: 196,
      signIn: 164,
      tick: 159,
      label: 154,
      houseNo: 94,
      inner: 80,
    });
  });

  it('a style changes the bytes of the same payload, never the payload', () => {
    const before = sha([western, planets, ziwei, bazi]);
    const plain = file(buildWesternScene(western, W));
    const print = style('chart-style-print');
    const printed = file(buildWesternScene(western, { ...W, style: print }), print);
    expect(printed).not.toBe(plain);
    // The print palette is grey only: every colour in the file is #rrggbb with equal channels.
    for (const m of printed.matchAll(/#([0-9a-f]{6})/g)) {
      const hex = m[1] as string;
      expect(hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6), hex).toBe(
        true,
      );
    }
    expect(sha([western, planets, ziwei, bazi])).toBe(before);
    // The same bodies at the same keys: only the look moved.
    expect(sceneKeys(buildWesternScene(western, { ...W, style: print }) ?? { layers: [] })).toEqual(
      sceneKeys(buildWesternScene(western, W) ?? { layers: [] }),
    );
  });

  it('the print style draws each kind of aspect with its own dash', () => {
    const print = style('chart-style-print');
    const scene = buildWesternScene(western, { ...W, style: print });
    const looks = new Map<string, string>();
    for (const n of walkNodes(scene?.layers ?? []))
      if (n.key.startsWith('western.aspect.') && n.type !== 'g' && n.type !== 'text')
        looks.set(
          aspectKind(n.key.split('.')[3] ?? ''),
          `${n.type}|${n.width}|${n.dash?.join(',') ?? ''}`,
        );
    expect(looks.size).toBeGreaterThan(2);
    expect(new Set(looks.values()).size).toBe(looks.size);
  });

  it('ring radii, stroke scale and aspect widths come from the layout', () => {
    const parts: ChartStyleParts = {
      layout: { 'western.ring.house_no': 0.5, 'stroke.scale': 2, 'western.aspect.width.square': 4 },
    };
    const s = resolveChartStyle(parts, 'x@1.0.0');
    const scene = buildWesternScene(western, { ...W, style: s });
    const base = buildWesternScene(western, W);
    const node = (sc: typeof scene, key: string) =>
      [...walkNodes(sc?.layers ?? [])].find((n) => n.key === key);
    const ring = node(scene, 'western.ring.houses');
    expect(ring?.type === 'circle' && ring.r).toBe(98);
    const was = node(base, 'western.ring.houses');
    expect(was?.type === 'circle' && was.r).toBe(94);
    const square = [...walkNodes(scene?.layers ?? [])].find(
      (n) => n.key.includes('.square.') && n.type === 'line',
    );
    expect(square?.type === 'line' && square.width).toBe(8);
  });

  it('glyphs replace the built-in ones, in the same place and size', () => {
    const custom = 'M12 2L22 22L2 22Z';
    const { parts } = parseChartStyle(glyphs({ 'body.sun': { d: custom, box: 24 } }));
    const s = resolveChartStyle(parts, 'x@1.0.0');
    const find = (sc: ReturnType<typeof buildWesternScene>) =>
      [...walkNodes(sc?.layers ?? [])].find((n) => n.type === 'path' && n.glyph === 'body.sun');
    const plain = find(buildWesternScene(western, W));
    const mine = find(buildWesternScene(western, { ...W, style: s }));
    expect(plain?.type === 'path' && mine?.type === 'path' && mine.d !== plain.d).toBe(true);
    expect(mine?.type === 'path' && mine.d).toMatch(/^M[\d. ]+L[\d. ]+L[\d. ]+Z$/);
    // The override is scoped to the build: the next picture has the built-in glyph again.
    expect(find(buildWesternScene(western, W))).toEqual(plain);
  });

  it('labels replace the short words of the chart language, and only that language', () => {
    const { parts } = parseChartStyle(
      labels({
        en: { 'western.asc': 'ASC', 'western.sign.aries': 'AR' },
        'zh-CN': { 'western.asc': '上升' },
      }),
    );
    const texts = (sc: ReturnType<typeof buildWesternScene>) =>
      [...walkNodes(sc?.layers ?? [])].flatMap((n) => (n.type === 'text' ? [n.text] : []));
    const en = texts(
      buildWesternScene(western, { ...W, style: resolveChartStyle(parts, 'x@1.0.0', 'en') }),
    );
    expect(en).toContain('ASC');
    expect(en).toContain('AR');
    expect(en).not.toContain('Ari');
    const zh = texts(
      buildWesternScene(western, { ...W, style: resolveChartStyle(parts, 'x@1.0.0', 'zh-CN') }),
    );
    expect(zh).toContain('Ari');
    expect(zh).toContain('上升');
    // A language the pack lacks keeps the caller's words; `zh` serves zh-CN and zh-TW.
    expect(
      resolveChartStyle({ labels: { zh: { 'western.mc': '天顶' } } }, 'x@1.0.0', 'zh-TW').labels,
    ).toEqual({ 'western.mc': '天顶' });
    expect(resolveChartStyle(parts, 'x@1.0.0', 'fr').labels).toEqual({});
  });

  it('ziwei.text and bazi.order set the default of the option, which still wins', () => {
    const vertical = resolveChartStyle({ layout: { 'ziwei.text': 'vertical' } }, 'x@1.0.0');
    const z = (o: object) => file(buildZiweiScene(ziwei, { strings: ZIWEI_STRINGS_EN, ...o }));
    expect(z({ style: vertical })).toBe(z({ layout: 'vertical' }));
    expect(z({ style: vertical, layout: 'horizontal' })).toBe(z({}));
    const rtl = resolveChartStyle({ layout: { 'bazi.order': 'rtl' } }, 'x@1.0.0');
    const b = (o: object) =>
      file(buildBaziPillarsScene(bazi, { strings: BAZI_STRINGS_EN, language: 'en', ...o }));
    expect(b({ style: rtl })).toBe(b({ order: 'rtl' }));
    expect(b({ style: rtl, order: 'ltr' })).toBe(b({}));
  });

  it('a style can set the density and the layers a caller leaves open', () => {
    const s = resolveChartStyle(
      { layout: { density: 'glyphs', 'western.layers.houses': 'off' } },
      'x@1.0.0',
    );
    const plain = buildWesternScene(western, {
      ...W,
      density: 'glyphs',
      layers: { houses: false },
    });
    expect(file(buildWesternScene(western, { ...W, style: s }))).toBe(file(plain));
    // The caller's own switch still wins.
    expect(file(buildWesternScene(western, { ...W, style: s, layers: { houses: true } }))).toBe(
      file(buildWesternScene(western, { ...W, density: 'glyphs', layers: { houses: true } })),
    );
  });

  it('a palette that is not #rrggbb never reaches a file', () => {
    const scene = buildWesternScene(western, W);
    for (const bad of ['red', 'url(#x)', '#fff', 'var(--c-ink)']) {
      const p = JSON.parse(JSON.stringify(TONE_PALETTE));
      p.ink.light = bad;
      expect(() => file(scene, { ...DEFAULT_CHART_STYLE, palette: p })).toThrow(/palette colour/);
    }
  });

  it('the footer names the style, below the picture, with a key of its own', () => {
    const scene = buildWesternScene(western, W);
    if (!scene) throw new Error('no scene');
    const footed = withFooter(scene, 'style chart-style-default@1.0.0');
    expect(footed.height).toBeGreaterThan(scene.height);
    expect(footed.layers.at(-1)?.name).toBe('footer');
    expect(footed.desc).toContain('style chart-style-default@1.0.0');
    expect(sceneToSvg(footed, { mode: 'file', theme: 'light' })).toContain(
      'style chart-style-default@1.0.0',
    );
    expect(scene.layers.some((l) => l.name === 'footer')).toBe(false);
  });
});

describe('hostile input: every fault is refused with a precise finding', () => {
  const refused = (files: Record<string, unknown>, ...parts: (string | RegExp)[]) => {
    const found = messages(files);
    expect(found.length, 'a finding').toBeGreaterThan(0);
    for (const p of parts) expect(found.join('\n')).toMatch(p);
    // Nothing is returned for a pack with a fault.
    expect(parseChartStyle(files).parts).toEqual({});
  };

  it('accepts a complete, valid palette, layout, glyphs and labels', () => {
    const ok = {
      ...palette(),
      ...layout({
        'western.ring.sign_in': 0.8,
        'western.aspect.dash.minor': [1, 5],
        'ziwei.text': 'vertical',
      }),
      ...glyphs({ 'sign.aries': { d: 'M3.5 11C3.5 6 6.5 3.5 9 3.5L12 8', box: 24 } }),
      ...labels({ en: { 'western.asc': 'ASC' }, 'zh-CN': { 'western.mc': '天顶' } }),
    };
    expect(messages(ok)).toEqual([]);
    const { parts } = parseChartStyle(ok);
    expect(Object.keys(parts).sort()).toEqual(['glyphs', 'labels', 'layout', 'palette']);
  });

  it('reserved keys, anywhere, and unknown files or keys (rejected, not ignored)', () => {
    refused({ './layout.yaml': JSON.parse('{"layout": {"__proto__": 1}}') }, /reserved key/);
    refused(
      { './labels.yaml': JSON.parse('{"locales": {"en": {"constructor": "x"}}}') },
      /reserved key/,
    );
    refused({ './style.css': { layout: {} } }, /style\.css/);
    refused({ './layout.yaml': { layout: {}, extra: 1 } }, /only key of layout\.yaml/);
    refused({ './layout.yaml': { other: {} } }, /only key of layout\.yaml/);
    refused({ './layout.yaml': 'text' }, /must be a table/);
    refused({ ...layout({}), './a/layout.yaml': { layout: {} } }, /two layout\.yaml/);
    refused(layout({ 'western.ring.hole': 1 }), /Unknown layout parameter `western\.ring\.hole`/);
  });

  it('huge, negative and non-finite numbers', () => {
    for (const v of [1e308, -5, Number.POSITIVE_INFINITY, Number.NaN, '0.8', null])
      refused(layout({ 'western.ring.sign_in': v }), /western\.ring\.sign_in.*from 0\.7 to 0\.9/);
    refused(layout({ 'stroke.scale': 99 }), /stroke\.scale/);
    refused(layout({ 'western.aspect.dash.minor': [1e9, 2] }), /dash\.minor/);
    refused(layout({ 'western.aspect.dash.minor': [1, 2, 3, 4, 5, 6, 7] }), /at most 6 numbers/);
    refused(layout({ 'western.aspect.dash.minor': [4, 2, 1, 2] }), /transit ring/);
    refused(layout({ density: 'huge' }), /one of glyphs, labelled, full/);
    refused(layout({ 'ziwei.text': 'diagonal' }), /horizontal, vertical/);
    refused(layout({ 'western.layers.houses': true }), /one of on, off/);
    refused(layout({ 'western.ring.inner': 0.5, 'western.ring.house_no': 0.5 }), /too little room/);
    refused(
      glyphs({ 'sign.aries': { d: `M${'9'.repeat(30)} 0L1 1`, box: 24 } }),
      /sign\.aries.*outside -100 to 100/,
    );
  });

  it('bidi and control characters, newlines and length in labels', () => {
    for (const bad of ['‮evil', 'a\nb', 'a\rb', 'tab\tx', '‏x', ' x', 'a|b', '', 'x'.repeat(41), 5])
      refused(labels({ en: { 'western.asc': bad } }), /one plain line of 1 to 40 characters/);
    refused(labels({ en: { 'western.nothing': 'x' } }), /unknown label `western\.nothing`/);
    refused(labels({ 'not a locale': { 'western.asc': 'x' } }), /not a locale/);
    refused(
      labels(
        Object.fromEntries(
          Array.from({ length: 21 }, (_, i) => [
            `${String.fromCharCode(97 + (i % 21))}${String.fromCharCode(97 + Math.floor(i / 21))}x`,
            {},
          ]),
        ),
      ),
      /limit is 20/,
    );
    expect(messages(labels({ en: { 'western.asc': 'x'.repeat(40) } }))).toEqual([]);
  });

  it('a glyph path with a tail, too many segments, too many bytes, or the wrong box', () => {
    const g = (d: unknown, box: unknown = 24) => glyphs({ 'sign.aries': { d, box } });
    refused(g('M0 0L5 5z <script>alert(1)</script>'), /sign\.aries/);
    refused(g('M0 0L5 5Z" onload="x'), /sign\.aries/);
    refused(g(`M0 0${'L1 1'.repeat(401)}`), /sign\.aries/);
    refused(g(`M0 0${'L1 1'.repeat(16000)}`), /longer than 4096 bytes/);
    refused(g('M0 0L5 5', 32), /`box` must be 24/);
    refused(glyphs({ 'sign.aries': { d: 'M0 0L5 5' } }), /missing `box`/);
    refused(g(42), /`d` must be text/);
    refused(
      glyphs({ 'sign.aries': { d: 'M0 0L5 5', box: 24, fill: 'red' } }),
      /unknown key `fill`/,
    );
    refused(
      glyphs({ 'sign.vedic': { d: 'M0 0L5 5', box: 24 } }),
      /Unknown glyph key `sign\.vedic`/,
    );
    refused(glyphs({ 'sign.aries': 'M0 0' }), /must be \{ d, box: 24 \}/);
  });

  it('10,000 glyphs are refused at once, with one finding', () => {
    const many = Object.fromEntries(
      Array.from({ length: 10_000 }, (_, i) => [`sign.g${i}`, { d: 'M0 0L1 1', box: 24 }]),
    );
    const found = messages(glyphs(many));
    expect(found).toEqual(['There are 10000 glyphs; the limit is 128.']);
  });

  it('palette colours: names, url(), 3-digit hex and anything but #rrggbb are refused', () => {
    for (const bad of [
      'red',
      'url(#x)',
      '#fff',
      '#ggg000',
      'rgb(0,0,0)',
      'var(--c-ink)',
      '#12345678',
      255,
      null,
    ])
      refused(
        palette((p) => {
          (p.ink as Record<string, unknown>).light = bad;
        }),
        /Tone `ink`, light/,
        /not a #rrggbb colour/,
      );
    // Upper case is fine and is written back in lower case.
    const upper = palette((p) => {
      (p.accent ?? (p.ink as Record<string, unknown>)).light = '#2A2420';
    });
    expect(parseChartStyle(upper).parts.palette?.ink.light).toBe('#2a2420');
  });

  it('an unknown tone, a missing tone, a missing theme and an extra theme', () => {
    refused(
      palette((p) => {
        p['ink.bright'] = { light: '#000000', dark: '#ffffff', print: '#000000' };
      }),
      /Unknown tone `ink\.bright`/,
    );
    refused(
      palette((p) => {
        delete p.muted;
      }),
      /Missing tone `muted`/,
    );
    refused(
      palette((p) => {
        delete (p.ink as Record<string, unknown>).dark;
      }),
      /Tone `ink` is missing `dark`/,
    );
    refused(
      palette((p) => {
        (p.ink as Record<string, unknown>).sepia = '#000000';
      }),
      /unknown key `sepia`/,
    );
  });

  it('contrast violations name the pair, the theme and the ratio', () => {
    refused(
      palette((p) => {
        (p.ink as Record<string, unknown>).light = '#f4ecdf';
      }),
      /light: `ink` on `paper` is 1\.0:1, text needs 4\.5:1/,
    );
    refused(
      palette((p) => {
        (p['line.strong'] as Record<string, unknown>).dark = '#1b1814';
      }),
      /dark: `line\.strong` on `paper`.*a line needs 3:1/,
    );
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it('every label key and layout parameter the guide can name exists', () => {
    expect(LABEL_KEYS).toContain('western.sign.aries');
    expect(LABEL_KEYS).toContain('vedic.graha.ketu');
    expect(Object.keys(LAYOUT_SPEC)).toContain('western.layers.aspect-grid');
  });

  it('transformPathData is the re-serialiser: what is stored is what we wrote, not what was sent', () => {
    const sent = 'M 3.50 11 , C3.5   6 6.5 3.5 9 3.5 Z';
    const { parts } = parseChartStyle(glyphs({ 'sign.aries': { d: sent, box: 24 } }));
    expect(parts.glyphs?.['sign.aries']).toBe(transformPathData(sent, 1, 0, 0));
    expect(parts.glyphs?.['sign.aries']).not.toBe(sent);
  });
});

describe('the pack path (YAML and manifest)', () => {
  const pack = (files: Record<string, string>) =>
    parsePack(
      new Map(
        Object.entries({
          'method.yaml': `schema: seshatlas/method/v1
id: bad-style
version: 1.0.0
name: { en: "Bad" }
license: { spdx: "CC0-1.0" }
adapter: chart-style
input_kind: chart
data: [${Object.keys(files)
            .filter((f) => f !== 'method.yaml')
            .map((f) => `./${f}`)
            .join(', ')}]
`,
          ...files,
        }),
      ),
    );

  it('a valid pack installs; a faulty one reports a SCHEMA finding and loads nothing', () => {
    const good = pack({ 'layout.yaml': 'layout:\n  western.ring.sign_in: 0.8\n' });
    expect(good.ok).toBe(true);
    const bad = pack({ 'layout.yaml': 'layout:\n  western.ring.sign_in: 9\n' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.map((e) => e.code)).toEqual(['SCHEMA']);
  });

  it('a chart-style pack must be input_kind chart', () => {
    const r = parsePack(
      new Map([
        [
          'method.yaml',
          'schema: seshatlas/method/v1\nid: x-style\nversion: 1.0.0\nname: { en: "x" }\nlicense: { spdx: "CC0-1.0" }\nadapter: chart-style\ninput_kind: cast\ndata: []\n',
        ],
      ]),
    );
    expect(r.ok).toBe(false);
  });

  it('alias bombs, custom tags, duplicate keys, a second document and deep nesting are refused by the YAML reader', () => {
    const bomb = `a: &a [x, x, x, x, x, x, x, x, x]\n${'bcdefghij'
      .split('')
      .map(
        (k, i) =>
          `${k}: &${k} [${Array(9)
            .fill(`*${i === 0 ? 'a' : 'bcdefghij'[i - 1]}`)
            .join(', ')}]`,
      )
      .join('\n')}\nlayout: *j\n`;
    const dupKey = 'layout:\n  stroke.scale: 1\n  stroke.scale: 2\n';
    const tag = 'layout:\n  stroke.scale: !!js/function "x"\n';
    const twoDocs = 'layout: {}\n---\nlayout: {}\n';
    const deep = `layout: ${'['.repeat(20_000)}${']'.repeat(20_000)}\n`;
    for (const [name, text] of Object.entries({ bomb, dupKey, tag, twoDocs, deep })) {
      const r = pack({ 'layout.yaml': text });
      expect(r.ok, name).toBe(false);
    }
  });
});

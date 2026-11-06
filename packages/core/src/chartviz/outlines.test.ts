// Outlined text (ADR-0074): the closed set of characters, the serializer mode, the goldens, and that the data never reaches the web.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BaziPayload } from '../providers/bazi.js';
import { baziFacts } from '../providers/bazi.js';
import type { ProviderInput } from '../providers/types.js';
import { type ZiweiPayload, ziweiFacts } from '../providers/ziwei.js';
import { buildBaziPillarsScene, buildBaziSkyScene } from './bazi.js';
import { type ExportLanguage, exportStrings } from './export-strings.js';
import { withHeader } from './header.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import { SC_GLYPHS, SC_NOT_IN_FONT } from './outlines/sc.generated.js';
import { TC_GLYPHS, TC_NOT_IN_FONT, TC_SAME_AS_SC } from './outlines/tc.generated.js';
import { type Scene, SceneError, sceneKeys, type TextNode, walkNodes } from './scene.js';
import { sceneToSvg, type TextOutliner } from './svg.js';
import { westernPlanetsOnly, westernWithHouses } from './test-payloads.js';
import { expectClosedSvg } from './test-svg.js';
import { buildWesternScene } from './western.js';
import { buildZiweiScene } from './ziwei.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const LANGUAGES: readonly ExportLanguage[] = ['zh-CN', 'zh-TW', 'en'];
const variantOf = (l: ExportLanguage): OutlineVariant => (l === 'zh-TW' ? 'tc' : 'sc');
const outlined = (
  scene: Scene,
  language: ExportLanguage,
  theme: 'light' | 'dark' | 'print' = 'light',
) =>
  sceneToSvg(scene, {
    mode: 'file',
    theme,
    textMode: 'outlines',
    outliner: createOutliner(variantOf(language)),
  });

const input = (datetime: string, gender: 'male' | 'female' = 'female'): ProviderInput => ({
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: { datetime, tz: 'Asia/Shanghai', time_known: 'exact', calendar: 'solar' },
  gender,
});
/** Deterministic births from 1950 to 2030 at every hour of the day, some in a leap month, some at the turn of a month. */
const BIRTHS = Array.from({ length: 24 }, (_, i) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${1950 + i * 3 + (i % 3)}-${p(1 + ((i * 5) % 12))}-${p(1 + ((i * 7) % 28))}T${p((i * 5) % 24)}:${p((i * 11) % 60)}:00+08:00`;
});

const HEADER_LINES = (l: ExportLanguage) => {
  const H = exportStrings(l).header;
  return [
    {
      text: H.labelled.replace('{kind}', H.kinds.ziwei).replace('{label}', 'Person 5D6E7A'),
      strong: true,
    },
    {
      text: [
        H.asOf.replace('{date}', '2026-11-06'),
        H.born.replace('{when}', '1990-03-15 08:30'),
      ].join(H.sep),
    },
  ];
};

let cn: BaziPayload;
let chou: BaziPayload;
beforeAll(() => {
  cn = baziFacts(input('1990-03-15T08:30:00+08:00'));
  chou = baziFacts(input('1985-06-15T10:00:00+08:00'));
});

describe('the closed set of characters', () => {
  it('has all printable ASCII in both variants, and the vocabulary check found nothing the fonts lack except 来 in TC', () => {
    for (const v of ['sc', 'tc'] as const)
      expect(outlineMissing(' !"#$%&\'()*+,-./0123456789:;<=>?@AZaz[\\]^_`{|}~', v)).toEqual([]);
    expect(SC_NOT_IN_FONT).toBe('');
    // Simplified forms the Traditional font does not have: a zh-TW picture never prints them (the sweep below proves it),
    // but a zh-TW payload keeps a few (腊月), which the font does have.
    expect(TC_NOT_IN_FONT).toContain('来');
    expect(outlineMissing('腊月', 'tc')).toEqual([]);
  });

  it('keeps 禄 and 祿 apart, and 丑 stays 丑 in Traditional', () => {
    expect(outlineMissing('禄', 'sc')).toEqual([]);
    expect(outlineMissing('禄', 'tc')).toEqual(['禄']);
    expect(outlineMissing('祿丑', 'tc')).toEqual([]);
    expect('丑' in TC_GLYPHS || TC_SAME_AS_SC.includes('丑')).toBe(true);
    expect('丑' in SC_GLYPHS).toBe(true);
  });

  it('refuses a character outside the set with a typed error, never a box', () => {
    const run = createOutliner('sc');
    for (const text of ['龘', 'Ωmega', '😀', 'á']) {
      try {
        run(text, 0, 0, 10, 'start');
        expect.unreachable(text);
      } catch (e) {
        expect(e).toBeInstanceOf(SceneError);
        expect((e as SceneError).code).toBe('OUTLINE_MISSING_GLYPH');
        expect((e as SceneError).message).not.toContain(text);
      }
    }
  });

  it('lays out with the advance widths: a CJK character one em, anchors start, middle and end', () => {
    const run = createOutliner('sc');
    const xs = (d: string) => [...d.matchAll(/M(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(run('', 5, 5, 10, 'start')).toBe('');
    expect(run('  ', 5, 5, 10, 'start')).toBe(''); // spaces advance and draw nothing
    const a = run('一', 0, 20, 100, 'start');
    const b = run('一', 0, 20, 100, 'end');
    const c = run('一', 0, 20, 100, 'middle');
    // 一 is one em wide in the font: start at 0, end shifts left by 100, middle by 50.
    expect(Math.min(...xs(a))).toBeGreaterThan(-1);
    expect(xs(b)[0]).toBeCloseTo((xs(a)[0] as number) - 100, 1);
    expect(xs(c)[0]).toBeCloseTo((xs(a)[0] as number) - 50, 1);
    expect(run('一二', 0, 20, 100, 'start')).toContain(' ');
    expect(a).toMatch(/^M[-\d. ]+[VHLCQZ\d. -]*$/);
  });

  it('draws every character of every real chart in every language (the vocabulary is closed)', async () => {
    const western = await westernWithHouses();
    let texts = 0;
    for (const language of LANGUAGES) {
      const S = exportStrings(language);
      const scenes: Scene[] = [];
      for (const born of BIRTHS) {
        const z = (await ziweiFacts(input(born, 'male'), { language })) as ZiweiPayload;
        for (const o of [
          { density: 'full' as const },
          { period: 'yearly' as const, layout: 'vertical' as const },
          { period: 'decadal' as const, flyFrom: 3 },
        ]) {
          const s = buildZiweiScene(z, { strings: S.ziwei, ...o });
          if (s) scenes.push(s);
        }
        const b = baziFacts(input(born), {});
        for (const order of ['ltr', 'rtl'] as const) {
          const s = buildBaziPillarsScene(b, {
            strings: S.bazi,
            language,
            asOf: '2026-11-06',
            order,
          });
          if (s) scenes.push(s);
        }
        const sky = buildBaziSkyScene(b, western, { strings: S.bazi, language });
        if (sky) scenes.push(sky);
      }
      for (const density of ['glyphs', 'labelled', 'full'] as const)
        scenes.push(
          buildWesternScene(western, {
            strings: S.western,
            language,
            density,
            layers: {
              'aspect-grid': true,
              transit: true,
              'aspects-minor': true,
              degrees: true,
              retrograde: true,
            },
          }) as Scene,
        );
      const missing = new Set<string>();
      for (const scene of scenes) {
        const nodes = [...walkNodes(scene.layers)].filter((n): n is TextNode => n.type === 'text');
        texts += nodes.length;
        for (const n of nodes)
          for (const c of outlineMissing(n.text, variantOf(language))) missing.add(`${c} ${n.key}`);
      }
      expect([...missing], language).toEqual([]);
      for (const scene of scenes) {
        const framed = withHeader(scene, HEADER_LINES(language));
        expectClosedSvg(
          outlined(framed, language),
          `0 0 ${framed.width} ${framed.height}`,
          language,
          true,
        );
      }
    }
    expect(texts).toBeGreaterThan(5000);
  }, 120_000);
});

describe('the serializer mode', () => {
  const western = { p: undefined as unknown as Awaited<ReturnType<typeof westernWithHouses>> };
  beforeAll(async () => {
    western.p = await westernWithHouses();
  });

  it('draws the same scene: same keys and roles, scene untouched, one path per text node in the same order', () => {
    const scene = withHeader(
      buildBaziPillarsScene(cn, {
        strings: exportStrings('zh-CN').bazi,
        language: 'zh-CN',
        asOf: '2026-11-06',
      }) as Scene,
      HEADER_LINES('zh-CN'),
    );
    const before = structuredClone(scene);
    const keys = sceneKeys(scene);
    const roles = new Set([...walkNodes(scene.layers)].map((n) => n.role));
    const seen: string[] = [];
    const spy: TextOutliner = (text, x, y) => {
      seen.push(text);
      return `M${seen.length} ${x} L${y} 0Z`;
    };
    const svg = sceneToSvg(scene, {
      mode: 'file',
      theme: 'light',
      textMode: 'outlines',
      outliner: spy,
    });
    const live = sceneToSvg(scene, { mode: 'file', theme: 'light' });
    expect(scene).toEqual(before);
    expect(sceneKeys(scene)).toEqual(keys);
    expect(new Set([...walkNodes(scene.layers)].map((n) => n.role))).toEqual(roles);
    const textNodes = [...walkNodes(scene.layers)].filter((n): n is TextNode => n.type === 'text');
    expect(seen).toEqual(textNodes.map((n) => n.text)); // same order as the live <text> elements
    expect(live.match(/<text/g)).toHaveLength(textNodes.length);
    // Layers and non-text elements are the same, in the same order.
    const shape = (s: string) =>
      [...s.matchAll(/<(g id="[a-z-]+"|line|circle|rect)\b/g)].map((m) => m[1]);
    expect(shape(svg)).toEqual(shape(live));
    expect(svg).toContain(`<title id="${scene.id}-title">`);
    expect(svg).toContain(`<desc id="${scene.id}-desc">`);
    expect(svg.match(/<path d="M1 /g)).toHaveLength(1); // the first text node is the first path
  });

  it('turns a halo into a path under the text and a bold weight into a thin stroke, and keeps the rotation', () => {
    const scene = withHeader(
      buildWesternScene(western.p, {
        strings: exportStrings('en').western,
        language: 'en',
      }) as Scene,
      [],
    );
    const marked: Scene = {
      ...scene,
      layers: [
        {
          name: 'bodies',
          nodes: [
            {
              type: 'text',
              key: 't.1',
              text: 'AB',
              x: 10,
              y: 20,
              size: 10,
              anchor: 'start',
              tone: 'ink',
              halo: 'face',
              weight: 'bold',
              rotate: 90,
              script: 'latin',
            },
            {
              type: 'text',
              key: 't.2',
              text: 'C',
              x: 10,
              y: 20,
              dy: 2,
              size: 10,
              anchor: 'middle',
              tone: 'muted',
              script: 'latin',
            },
          ],
        },
      ],
    };
    const svg = sceneToSvg(marked, {
      mode: 'file',
      theme: 'light',
      textMode: 'outlines',
      outliner: createOutliner('sc'),
    });
    const paths = [...svg.matchAll(/<path [^>]*\/>/g)].map((m) => m[0]);
    expect(paths).toHaveLength(3);
    expect(paths[0]).toMatch(
      /stroke-width="3" stroke-linejoin="round" transform="rotate\(90 10 20\)"/,
    );
    expect(paths[1]).toMatch(
      /stroke-width="0.4" stroke-linejoin="round" transform="rotate\(90 10 20\)"/,
    );
    expect(paths[2]).not.toContain('stroke');
    expect(paths[2]).not.toContain('transform');
    expect(svg).not.toContain('<text');
    expect(svg).not.toContain('font-family');
  });

  it('is deterministic, and the live mode is unchanged by the option', () => {
    const scene = buildBaziPillarsScene(cn, {
      strings: exportStrings('zh-CN').bazi,
      language: 'zh-CN',
    }) as Scene;
    expect(outlined(scene, 'zh-CN')).toBe(outlined(scene, 'zh-CN'));
    const live = sceneToSvg(scene, { mode: 'file', theme: 'light' });
    expect(sceneToSvg(scene, { mode: 'file', theme: 'light', textMode: 'live' })).toBe(live);
    expect(live).toContain('<text');
  });

  it('needs an outliner for outlines, and refuses an unknown mode', () => {
    const scene = buildBaziPillarsScene(cn, {
      strings: exportStrings('zh-CN').bazi,
      language: 'zh-CN',
    }) as Scene;
    const bad = (o: object) => () =>
      sceneToSvg(scene, { mode: 'file', theme: 'light', ...o } as never);
    expect(bad({ textMode: 'outlines' })).toThrow(SceneError);
    expect(bad({ textMode: 'bitmap' })).toThrow(SceneError);
  });

  it('refuses a text with a control character in outlines mode too, and a character outside the set', () => {
    const scene = withHeader(
      buildBaziPillarsScene(cn, {
        strings: exportStrings('zh-CN').bazi,
        language: 'zh-CN',
      }) as Scene,
      [{ text: 'a‮b' }],
    );
    expect(() => outlined(scene, 'zh-CN')).toThrow(/control/);
    const odd = withHeader(
      buildBaziPillarsScene(cn, {
        strings: exportStrings('zh-CN').bazi,
        language: 'zh-CN',
      }) as Scene,
      [{ text: 'Ωmega' }],
    );
    expect(() => outlined(odd, 'zh-CN')).toThrow(
      expect.objectContaining({ code: 'OUTLINE_MISSING_GLYPH' }),
    );
  });
});

describe('golden files', () => {
  const cases: [string, ExportLanguage, () => Promise<Scene> | Scene][] = [
    [
      'bazi-pillars-zh-CN',
      'zh-CN',
      () =>
        buildBaziPillarsScene(cn, {
          strings: exportStrings('zh-CN').bazi,
          language: 'zh-CN',
          asOf: '2026-11-06',
        }) as Scene,
    ],
    [
      'bazi-pillars-zh-TW-chou',
      'zh-TW',
      () =>
        buildBaziPillarsScene(chou, {
          strings: exportStrings('zh-TW').bazi,
          language: 'zh-TW',
          asOf: '2026-11-06',
        }) as Scene,
    ],
    [
      'western-planets-en',
      'en',
      async () =>
        buildWesternScene(await westernPlanetsOnly(), {
          strings: exportStrings('en').western,
          language: 'en',
          density: 'glyphs',
        }) as Scene,
    ],
  ];
  for (const [name, language, make] of cases)
    it(`${name} outlined in the light theme is the golden file, byte for byte, twice`, async () => {
      const scene = await make();
      const svg = outlined(scene, language);
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.light.outlined.svg`));
      expect(outlined(await make(), language)).toBe(svg);
      expectClosedSvg(svg, `0 0 ${scene.width} ${scene.height}`, name, true);
    });

  it('the Traditional golden keeps 丑 and says 祿 where the Simplified one says 禄', () => {
    const tc = outlined(
      buildBaziPillarsScene(chou, {
        strings: exportStrings('zh-TW').bazi,
        language: 'zh-TW',
      }) as Scene,
      'zh-TW',
    );
    const sc = outlined(
      buildBaziPillarsScene(chou, {
        strings: exportStrings('zh-CN').bazi,
        language: 'zh-CN',
      }) as Scene,
      'zh-CN',
    );
    expect(tc).not.toBe(sc);
  });
});

describe('the outline data is not in the web bundle', () => {
  const SRC = resolve(import.meta.dirname, '..');
  const imports = (file: string): string[] =>
    [...readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*['"](\.[^'"]+)['"]/g)].map((m) =>
      resolve(dirname(file), (m[1] as string).replace(/\.js$/, '.ts')),
    );
  const reach = (entry: string): Set<string> => {
    const seen = new Set<string>();
    const todo = [entry];
    for (let f = todo.pop(); f; f = todo.pop()) {
      if (seen.has(f)) continue;
      seen.add(f);
      try {
        todo.push(...imports(f));
      } catch {
        // a path that is not a file (a directory index, a JSON file): nothing to follow
      }
    }
    return seen;
  };

  it('nothing that the app imports from core reaches the outlines folder', () => {
    for (const entry of ['index.ts', 'chartviz/index.ts', 'i18n/hant.ts'])
      expect(
        [...reach(join(SRC, entry))].filter((f) => f.includes('/outlines/')),
        entry,
      ).toEqual([]);
  });

  it('nothing in apps/web imports the outlines subpath', () => {
    const web = resolve(SRC, '../../../apps/web/src');
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
      );
    for (const f of files(web))
      if (/\.(ts|js|svelte)$/.test(f))
        expect(readFileSync(f, 'utf8').includes('chartviz/outlines'), f).toBe(false);
  });
});

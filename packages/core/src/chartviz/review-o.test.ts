// M7 independent review (docs/security-review.md, O1-On): the core side. The serialiser's outlined mode takes the same numbers as live text,
// the chart record accepts every pack ref the installer accepts, a style's glyph overrides cannot outlive a build, and a style with the
// extreme corners of every layout number still draws every picture without an invalid number.
import { beforeAll, describe, expect, it } from 'vitest';
import { ChartRef } from '../domain/export.js';
import { type BaziPayload, baziFacts } from '../providers/bazi.js';
import type { ProviderInput } from '../providers/types.js';
import { type ZiweiPayload, ziweiFacts } from '../providers/ziwei.js';
import { BAZI_STRINGS_EN, buildBaziPillarsScene, buildBaziSkyScene } from './bazi.js';
import { glyphPath, withGlyphs } from './glyphs.js';
import { LAYOUT_SPEC, parseChartStyle, resolveChartStyle } from './index.js';
import { createOutliner } from './outlines/index.js';
import { makeScene, SceneError, type SceneNode } from './scene.js';
import { sceneToSvg } from './svg.js';
import { westernWithHouses, westernWithheld } from './test-payloads.js';
import { buildWesternScene, WESTERN_STRINGS_EN } from './western.js';
import { buildZiweiScene, ZIWEI_STRINGS_EN } from './ziwei.js';

describe('O3: outlined text takes only the numbers live text takes', () => {
  const sceneWith = (over: Partial<Extract<SceneNode, { type: 'text' }>>) =>
    makeScene({
      width: 100,
      height: 40,
      title: 't',
      desc: 'd',
      density: 'glyphs',
      layers: [
        {
          name: 'bodies',
          nodes: [
            {
              type: 'text',
              key: 'x',
              role: 'summary',
              text: 'Sun',
              x: 10,
              y: 20,
              size: 12,
              anchor: 'start',
              tone: 'ink',
              script: 'latin',
              ...over,
            },
          ],
        },
      ],
    });
  const outlines = {
    mode: 'file',
    theme: 'light',
    textMode: 'outlines',
    outliner: createOutliner('sc'),
  } as const;

  it('refuses NaN, Infinity and a huge number instead of printing it into the path data', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 1e30])
      for (const field of ['x', 'y', 'size', 'dy'] as const) {
        const scene = sceneWith({ [field]: bad });
        expect(() => sceneToSvg(scene, outlines), `${field} ${bad} outlined`).toThrow(SceneError);
        expect(
          () => sceneToSvg(scene, { mode: 'file', theme: 'light' }),
          `${field} ${bad} live`,
        ).toThrow(SceneError);
      }
  });

  it('prints an ordinary text as before, and the path holds only path letters and plain numbers', () => {
    const svg = sceneToSvg(sceneWith({}), outlines);
    const d = /<path d="([^"]*)"/.exec(svg)?.[1] ?? '';
    expect(d.length).toBeGreaterThan(10);
    expect(d).toMatch(/^[MLHVCQZ0-9. -]+$/);
    expect(d).not.toMatch(/NaN|Infinity|e[+-]/);
  });
});

describe('O2: the chart record accepts every style ref a pack can have', () => {
  const file = {
    kind: 'entity_chart',
    providers: ['bazi'],
    as_of: '2026-06-15',
    language: 'en',
    format: 'svg',
  };
  it('a publisher-qualified id, an upper-case pre-release and build metadata', () => {
    for (const style of [
      'default',
      'chart-style-print@1.0.0',
      'kwongtn/my-look@1.0.0',
      'plain-style@1.0.0-RC1',
      'plain-style@1.0.0+build.5',
      `long-style@1.0.0-${'a'.repeat(120)}`,
    ])
      expect(ChartRef.safeParse({ ...file, style }).success, style).toBe(true);
  });
  it('still refuses what is no pack ref', () => {
    for (const style of [
      '',
      'Has Space',
      'a@1 .0',
      'x@1.0',
      '../x@1.0.0',
      'a/b/c@1.0.0',
      'a@1.0.0\n',
      '<b>@1.0.0',
    ])
      expect(ChartRef.safeParse({ ...file, style }).success, JSON.stringify(style)).toBe(false);
  });
});

describe('a style cannot leave state behind', () => {
  it('glyph overrides end with the build, also when it throws, and nest', () => {
    const before = glyphPath('body.sun', 10, 10, 20);
    expect(() =>
      withGlyphs({ 'body.sun': 'M0 0L1 1' }, () => {
        throw new Error('build failed');
      }),
    ).toThrow('build failed');
    expect(glyphPath('body.sun', 10, 10, 20)).toBe(before);
    const inner = withGlyphs({ 'body.sun': 'M0 0L1 1' }, () =>
      withGlyphs({ 'body.sun': 'M2 2L3 3' }, () => glyphPath('body.sun', 12, 12, 24)),
    );
    expect(inner).toBe('M2 2L3 3');
    expect(withGlyphs({ 'body.sun': 'M0 0L1 1' }, () => glyphPath('body.sun', 12, 12, 24))).toBe(
      'M0 0L1 1',
    );
    expect(glyphPath('body.sun', 10, 10, 20)).toBe(before);
  });
});

describe('the corners of every layout number', () => {
  let western: Awaited<ReturnType<typeof westernWithHouses>>;
  let withheld: Awaited<ReturnType<typeof westernWithheld>>;
  let ziwei: ZiweiPayload;
  let bazi: BaziPayload;
  beforeAll(async () => {
    western = await westernWithHouses();
    withheld = await westernWithheld();
    const input: ProviderInput = {
      occurred_at: '2026-11-05T12:00:00+08:00',
      tz: 'Asia/Shanghai',
      birth: { datetime: '1990-03-15T08:30:00+08:00', tz: 'Asia/Shanghai', time_known: 'exact' },
      gender: 'female',
    };
    ziwei = await ziweiFacts(input);
    bazi = baziFacts(input);
  });

  // A small deterministic generator, so a failure repeats.
  const lcg = (start: number) => {
    let state = start;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  };
  const layoutOf = (
    pick: (min: number, max: number) => number,
    word: (v: readonly string[]) => string,
  ) =>
    Object.fromEntries(
      Object.entries(LAYOUT_SPEC).map(([k, s]) => [
        k,
        s.kind === 'num'
          ? pick(s.min, s.max)
          : s.kind === 'enum'
            ? word(s.values)
            : [pick(0.5, 20), pick(0.5, 20)],
      ]),
    );

  it('draw every picture, live and outlined, with no invalid number and nothing over the limits', () => {
    const next = lcg(12345);
    const trials = [
      layoutOf(
        (a) => a,
        (v) => v[0] as string,
      ),
      layoutOf(
        (_, b) => b,
        (v) => v.at(-1) as string,
      ),
      ...Array.from({ length: 12 }, () =>
        layoutOf(
          (a, b) => a + next() * (b - a),
          (v) => v[Math.floor(next() * v.length)] as string,
        ),
      ),
    ];
    let drawn = 0;
    for (const l of trials) {
      const { parts, problems } = parseChartStyle({ './layout.yaml': { layout: l } });
      // The ring rule refuses some corners (the pack would not install); the others must all draw.
      if (problems.length) {
        expect(problems[0]?.message).toMatch(/ring radii/);
        continue;
      }
      const style = resolveChartStyle(parts, 'fuzz@1.0.0', 'en');
      const W = { strings: WESTERN_STRINGS_EN, language: 'en', style };
      const every = {
        'aspects-minor': true,
        degrees: true,
        retrograde: true,
        'aspect-grid': true,
        transit: true,
      };
      const scenes = [
        buildWesternScene(western, { ...W, density: 'full', layers: every }),
        buildWesternScene(withheld, W),
        buildZiweiScene(ziwei, { strings: ZIWEI_STRINGS_EN, style }),
        buildBaziPillarsScene(bazi, { strings: BAZI_STRINGS_EN, language: 'en', style }),
        buildBaziSkyScene(bazi, western, { strings: BAZI_STRINGS_EN, language: 'en', style }),
      ];
      for (const scene of scenes) {
        expect(scene).not.toBeNull();
        if (!scene) continue;
        for (const mode of [
          { mode: 'file', theme: 'light' },
          { mode: 'file', theme: 'light', textMode: 'outlines', outliner: createOutliner('sc') },
        ] as const) {
          const svg = sceneToSvg(scene, mode);
          expect(svg).not.toMatch(/NaN|Infinity|undefined|e\+\d|e-\d/);
          drawn++;
        }
      }
    }
    expect(drawn).toBeGreaterThan(40);
  });
});

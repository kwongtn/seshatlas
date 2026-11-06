// SceneSvg draws a core scene as DOM. It must draw every node once, say the same things as the file serialiser
// (`sceneToSvg`: the two serialisers must agree, plan section 6), use tokens and never markup from data: no
// `{@html}`, no `style` attribute, a hostile label is text. Axe in light and dark.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { WesternPayload } from '@seshatlas/core';
import {
  buildWesternScene,
  makeScene,
  type Palette,
  type Scene,
  sceneKeys,
  sceneToSvg,
  TONES,
  WESTERN_STRINGS_EN,
} from '@seshatlas/core/chartviz';
import { render } from '@testing-library/svelte';
import { beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import SceneSvg from './SceneSvg.svelte';
import { westernWithHouses } from './test-fixtures.js';

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
let payload: WesternPayload;
beforeAll(async () => {
  payload = await westernWithHouses({ minor_aspects: true });
});

const strings = WESTERN_STRINGS_EN;
const planetsOnly = (): WesternPayload => {
  const p: WesternPayload = JSON.parse(JSON.stringify(payload));
  const n = p.natal as Ok;
  n.houses = { status: 'unavailable', reason: 'location_required' };
  n.angles = [];
  return p;
};
const KINDS = ['labelled', 'glyphs', 'planets only'] as const;
const sceneOf = (kind: (typeof KINDS)[number] = 'labelled'): Scene =>
  buildWesternScene(kind === 'planets only' ? planetsOnly() : payload, {
    strings,
    density: kind === 'glyphs' ? 'glyphs' : 'labelled',
  }) as Scene;
/** The scene without its background layer: SceneSvg leaves that to the page. */
const drawn = (s: Scene) => s.layers.filter((l) => l.name !== 'background');

const ATTRS = [
  'd',
  'x',
  'y',
  'dy',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'width',
  'height',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'font-size',
  'font-weight',
  'text-anchor',
  'transform',
];
/** Tag, geometry and own text of a drawn element: what must be the same in the DOM and in the file. */
const sig = (el: Element) =>
  [
    el.tagName.toLowerCase(),
    ...ATTRS.map((a) => el.getAttribute(a) ?? ''),
    [...el.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join(''),
  ].join('|');
const LEAVES = 'path, line, circle, rect, text';

describe('SceneSvg', () => {
  it.each(KINDS)('draws every node of the %s scene exactly once', (kind) => {
    const scene = sceneOf(kind);
    const { container } = render(SceneSvg, { scene, decorative: true });
    const keys = [...container.querySelectorAll('[data-key]')].map((n) =>
      n.getAttribute('data-key'),
    );
    expect(keys).toEqual(sceneKeys({ layers: drawn(scene) }));
    expect(new Set(keys).size).toBe(keys.length);
    const ids = [...container.querySelectorAll('[id]')].map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    // The background is the page's.
    expect(container.querySelector('[data-key="western.background"]')).toBeNull();
  });

  it.each(KINDS)(
    'says what sceneToSvg says for the %s scene (elements, geometry, text)',
    (kind) => {
      const scene = sceneOf(kind);
      const { container } = render(SceneSvg, { scene, decorative: true });
      const file = new DOMParser().parseFromString(
        sceneToSvg(scene, { mode: 'file', theme: 'light' }),
        'image/svg+xml',
      );
      expect(file.querySelector('parsererror')).toBeNull();
      const fromFile = drawn(scene).map((l) => [
        l.name,
        [...(file.getElementById(l.name) as Element).querySelectorAll(LEAVES)].map(sig),
      ]);
      const fromDom = drawn(scene).map((l) => [
        l.name,
        [
          ...(container.querySelector(`[data-layer="${l.name}"]`) as Element).querySelectorAll(
            LEAVES,
          ),
        ].map(sig),
      ]);
      expect(fromDom).toEqual(fromFile);
      expect(container.querySelector('svg > title')?.textContent).toBe(
        file.querySelector('title')?.textContent,
      );
      expect(container.querySelector('svg > desc')?.textContent).toBe(
        file.querySelector('desc')?.textContent,
      );
    },
  );

  it('draws with tokens and attributes only: no literal colour, no style attribute', () => {
    const { container } = render(SceneSvg, { scene: sceneOf(), decorative: true });
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    for (const el of container.querySelectorAll('[fill], [stroke]'))
      for (const a of ['fill', 'stroke'])
        expect(el.getAttribute(a) ?? 'none').toMatch(/^(none|var\(--c-[a-z-]+\))$/);
    expect(
      container.querySelector('[data-key^="western.aspect."][data-key*=".trine."]'),
    ).toHaveAttribute('stroke', 'var(--c-success)');
  });

  it('gives two charts on one page different ids', () => {
    const scene = sceneOf();
    const a = render(SceneSvg, { scene, decorative: true });
    const b = render(SceneSvg, { scene, decorative: true });
    const ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
    expect(ids.length).toBeGreaterThan(300);
    expect(new Set(ids).size).toBe(ids.length);
    a.unmount();
    b.unmount();
  });

  it('is an image with a name and a description when it is not decorative, and hidden when it is', () => {
    const scene = sceneOf();
    const shown = render(SceneSvg, { scene });
    const svg = shown.container.querySelector('svg') as SVGElement;
    expect(svg).toHaveAttribute('role', 'img');
    const ids = (svg.getAttribute('aria-labelledby') ?? '').split(' ');
    expect(ids.map((id) => document.getElementById(id)?.tagName.toLowerCase())).toEqual([
      'title',
      'desc',
    ]);
    expect(svg).not.toHaveAttribute('aria-hidden');
    shown.unmount();
    const hidden = render(SceneSvg, { scene, decorative: true });
    const h = hidden.container.querySelector('svg') as SVGElement;
    expect(h).toHaveAttribute('aria-hidden', 'true');
    expect(h).toHaveAttribute('focusable', 'false');
    expect(h).not.toHaveAttribute('role');
  });

  it('puts the tooltip of a node in a title element, only where the scene has one', () => {
    const scene = sceneOf();
    const { container } = render(SceneSvg, { scene, decorative: true });
    const sun = container.querySelector('[data-key="western.body.sun"]') as Element;
    expect(sun.querySelector(':scope > title')?.textContent).toMatch(/^Sun \d+° \w+/);
    expect(container.querySelector('[data-key="western.body.sun.tick"] > title')).toBeNull();
    expect(container.querySelector('[data-key="western.sign.aries.sector"] > title')).toBeNull();
  });

  it('marks a pinned node and its links lit and the rest dim; nothing is marked without a key', () => {
    const scene = sceneOf();
    const none = render(SceneSvg, { scene, decorative: true });
    expect(none.container.querySelectorAll('.lit, .dim')).toHaveLength(0);
    none.unmount();
    const sun = render(SceneSvg, {
      scene,
      decorative: true,
      activeKey: 'western.body.sun',
      linkedKeys: ['western.body.moon'],
    });
    const cls = (key: string) =>
      sun.container.querySelector(`[data-key="${key}"]`)?.getAttribute('class');
    expect(cls('western.body.sun')).toContain('lit');
    expect(cls('western.body.moon')).toContain('lit');
    expect(cls('western.body.mars')).toContain('dim');
    expect(sun.container.querySelectorAll('.lit')).toHaveLength(2);
  });

  it('never uses {@html} or a style attribute in its source (nor does the wheel; the style directive is the same thing)', () => {
    for (const file of ['./SceneSvg.svelte', './ChartWheel.svelte']) {
      const source = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');
      expect(source, file).not.toMatch(/\{@html/);
      expect(source, file).not.toMatch(/\sstyle=|\sstyle:[\w-]/);
    }
  });

  it('draws a hostile label, text, title and key as text, never as markup', () => {
    const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>&amp;"\'';
    const scene = makeScene({
      width: 100,
      height: 100,
      title: evil,
      desc: evil,
      density: 'labelled',
      layers: [
        {
          name: 'signs',
          nodes: [
            {
              type: 'g',
              key: `k"><img src=x onerror=alert(3)>`,
              title: evil,
              children: [
                {
                  type: 'text',
                  key: 'evil.text',
                  text: evil,
                  x: 1,
                  y: 2,
                  size: 10,
                  anchor: 'middle',
                  tone: 'ink',
                  script: 'latin',
                  title: evil,
                },
              ],
            },
          ],
        },
      ],
    });
    const { container } = render(SceneSvg, { scene, decorative: true });
    expect(container.querySelectorAll('img, script')).toHaveLength(0);
    expect(container.querySelector('text > title')?.textContent).toBe(evil);
    expect(container.querySelector('text')?.lastChild?.textContent).toBe(evil);
    expect(container.querySelector('svg > title')?.textContent).toBe(evil);
    expect(container.querySelector('g[data-key]')?.getAttribute('data-key')).toBe(
      `k"><img src=x onerror=alert(3)>`,
    );
    expect(container.innerHTML).toContain('&lt;img src=x');
    // The label option of the Western builder is no way in either.
    const labelled = buildWesternScene(payload, { strings, label: evil }) as Scene;
    const w = render(SceneSvg, { scene: labelled, decorative: true });
    expect(w.container.querySelectorAll('img, script')).toHaveLength(0);
    expect(w.container.querySelector('svg > title')?.textContent).toContain(evil);
  });

  it.each(['light', 'dark'])('has no axe violations in %s (image and hidden)', async (theme) => {
    document.documentElement.dataset.theme = theme;
    try {
      const scene = sceneOf();
      const shown = render(SceneSvg, { scene });
      expect(await axeViolations()).toEqual([]);
      shown.unmount();
      render(SceneSvg, { scene, decorative: true });
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });
});

describe('a chart style palette (ADR-0075)', () => {
  const palette = Object.fromEntries(
    TONES.map((t) => [t, { light: '#112233', dark: '#ddeeff', print: '#000000' }]),
  ) as unknown as Palette;

  it('without one, a tone is the app token and nothing is set on the picture', () => {
    const { container } = render(SceneSvg, { scene: sceneOf(), decorative: true });
    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(svg.style.length).toBe(0);
    expect(container.innerHTML).not.toContain('--t-');
    expect(container.querySelector('[data-key="western.face"]')?.getAttribute('stroke')).toBe(
      'var(--c-line-strong)',
    );
  });

  it('with one, each tone reads its own property with the token behind it, set from script as light-dark()', () => {
    const { container } = render(SceneSvg, { scene: sceneOf(), palette, decorative: true });
    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(svg.style.getPropertyValue('--t-ink')).toBe('light-dark(#112233, #ddeeff)');
    expect(svg.style.getPropertyValue('--t-fill-sign-alt')).toBe('light-dark(#112233, #ddeeff)');
    expect(svg.style.getPropertyValue('--t-aspect-sextile')).not.toBe('');
    expect(container.querySelector('[data-key="western.face"]')?.getAttribute('stroke')).toBe(
      'var(--t-line-strong, var(--c-line-strong))',
    );
    // Only colours: no script, no markup from the palette.
    expect(container.querySelectorAll('script, style, img')).toHaveLength(0);
  });

  it('can be fixed to one theme, and is taken off when the palette goes', async () => {
    const view = render(SceneSvg, {
      scene: sceneOf(),
      palette,
      paletteTheme: 'print',
      decorative: true,
    });
    const svg = view.container.querySelector('svg') as SVGSVGElement;
    expect(svg.style.getPropertyValue('--t-ink')).toBe('#000000');
    await view.rerender({ scene: sceneOf(), palette: null, decorative: true });
    expect(svg.style.getPropertyValue('--t-ink')).toBe('');
    expect(view.container.querySelector('[data-key="western.face"]')?.getAttribute('stroke')).toBe(
      'var(--c-line-strong)',
    );
  });
});

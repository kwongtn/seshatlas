import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { WesternPayload } from '../providers/western.js';
import {
  CX,
  CY,
  layoutBodies,
  polar,
  R,
  radialLabel,
  sectorPath,
  shortName,
  wheelAngle,
} from './geometry.js';
import {
  type Layer,
  type LineNode,
  type PathNode,
  type SceneError,
  type SceneNode,
  sceneKeys,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
import { CUSPS, westernPlanetsOnly, westernWithHouses } from './test-payloads.js';
import { THEMES } from './tones.js';
import { buildWesternScene, WESTERN_STRINGS_EN, type WesternStrings } from './western.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const ZH: WesternStrings = {
  title: '星盘图',
  desc: '星盘图：星座、宫位与行星的位置，以及相位线。',
  asc: '上升',
  mc: '天顶',
  retrograde: '逆',
  signs: {
    aries: '白羊',
    taurus: '金牛',
    gemini: '双子',
    cancer: '巨蟹',
    leo: '狮子',
    virgo: '处女',
    libra: '天秤',
    scorpio: '天蝎',
    sagittarius: '射手',
    capricorn: '摩羯',
    aquarius: '水瓶',
    pisces: '双鱼',
  },
};

let natal: WesternPayload;
let planets: WesternPayload;
beforeAll(async () => {
  natal = await westernWithHouses();
  planets = await westernPlanetsOnly();
});

const opts = { strings: WESTERN_STRINGS_EN };
const build = (p = natal, o: Partial<Parameters<typeof buildWesternScene>[1]> = {}) => {
  const s = buildWesternScene(p, { ...opts, ...o });
  if (!s) throw new Error('no scene');
  return s;
};
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const byKey = (s: { layers: Layer[] }, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const layer = (s: { layers: Layer[] }, name: string) => s.layers.find((l) => l.name === name);
const natalOk = (p: WesternPayload) =>
  p.natal as Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;

describe('the payloads used here', () => {
  it('has houses, retrograde bodies and several kinds of aspect, and a planets-only twin', () => {
    const n = natalOk(natal);
    expect(n.houses.status).toBe('ok');
    expect(n.bodies.some((b) => b.retrograde)).toBe(true);
    expect(n.bodies.map((b) => b.body)).toEqual(
      expect.arrayContaining(['sun', 'north_node', 'chiron']),
    );
    expect(new Set(n.aspects.map((a) => a.aspect)).size).toBeGreaterThan(3);
    expect(natalOk(planets).houses.status).toBe('unavailable');
  });
});

describe('golden files', () => {
  const cases = [
    ['western-natal', () => build()],
    ['western-planets-only', () => build(planets)],
    ['western-glyphs', () => build(natal, { density: 'glyphs' })],
  ] as const;
  for (const [name, make] of cases)
    for (const theme of THEMES)
      it(`${name} in the ${theme} theme`, async () => {
        const svg = sceneToSvg(make(), { mode: 'file', theme });
        await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
        expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg); // same input, same bytes
      });
});

describe('parity with the wheel on screen (the numbers apps/web wheel.test.ts asserts)', () => {
  it('draws twelve house spokes, four angle spokes, twelve sectors and the numbers 1 to 12', () => {
    const s = build();
    const spokes = all(s).filter((n) => n.key.endsWith('.spoke'));
    expect(spokes).toHaveLength(12);
    expect(layer(s, 'angles')?.nodes).toHaveLength(4);
    expect(all(s).filter((n) => n.key.endsWith('.sector'))).toHaveLength(12);
    expect(
      all(s)
        .filter((n): n is TextNode => n.type === 'text' && n.role === 'number')
        .map((n) => n.text),
    ).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  });

  it('puts the first cusp at 9 o’clock and counts longitude counter-clockwise', () => {
    const s = build();
    const spoke = byKey(s, 'western.house.1.spoke') as LineNode;
    expect([spoke.x1, spoke.y1, spoke.x2, spoke.y2]).toEqual([CX - R.inner, CY, CX - R.signIn, CY]);
    expect(wheelAngle(CUSPS[0] as number, CUSPS[0] as number)).toBe(180);
    expect(polar(270, 100)).toEqual({ x: 200, y: 300 });
    const asc = byKey(s, 'western.body.asc.name') as TextNode;
    expect(asc.x).toBeLessThan(200);
    expect(Math.abs(asc.y - 200)).toBeLessThan(60);
    expect(asc.text).toBe('Asc');
    expect(asc.weight).toBe('bold');
  });

  it('uses the same sector paths, ticks and label layout as the component', () => {
    const s = build();
    const first = CUSPS[0] as number;
    const a0 = wheelAngle(0, first);
    expect((byKey(s, 'western.sign.aries.sector') as PathNode).d).toBe(
      sectorPath(a0, a0 + 30, R.signOut, R.signIn),
    );
    const n = natalOk(natal);
    const placed = [...n.bodies, ...n.angles.filter((p) => p.body === 'asc' || p.body === 'mc')];
    const display = layoutBodies(
      placed.map((p) => p.longitude),
      7.5,
    );
    placed.forEach((p, i) => {
      const trueA = wheelAngle(p.longitude, first);
      const tick = byKey(s, `western.body.${p.body}.tick`) as LineNode;
      const from = polar(trueA, R.signIn);
      const to = polar(trueA, R.tick);
      expect([tick.x1, tick.y1, tick.x2, tick.y2]).toEqual([from.x, from.y, to.x, to.y]);
      const shown = wheelAngle(display[i] as number, first);
      const name = all(s).find((x) => x.key === `western.body.${p.body}.name`) as
        | TextNode
        | undefined;
      if (name) {
        const along = radialLabel(shown);
        expect([name.rotate, name.anchor]).toEqual([along.rotate, along.anchor]);
        const label = polar(shown, R.label);
        // A point's name sits at the label radius; a body's starts inward of its glyph. Both lie on the same spoke.
        const r = Math.hypot(name.x - CX, name.y - CY);
        if (name.role === 'point') expect(r).toBeCloseTo(R.label, 0);
        else expect(r).toBeLessThanOrEqual(R.label - 12);
        expect(
          Math.abs(Math.atan2(CY - name.y, name.x - CX) - Math.atan2(CY - label.y, label.x - CX)),
        ).toBeLessThan(0.02);
      }
    });
  });

  it('labels every body, the Ascendant and the Midheaven, with a glyph and a short name', () => {
    const s = build();
    const bodies = natalOk(natal).bodies;
    const groups = layer(s, 'bodies')?.nodes ?? [];
    expect(groups).toHaveLength(bodies.length + 2);
    for (const b of bodies) {
      const name = shortName(natal.labels.bodies[b.body]?.en ?? b.body);
      expect((byKey(s, `western.body.${b.body}.name`) as TextNode).text).toBe(name);
      expect((byKey(s, `western.body.${b.body}.glyph`) as PathNode).glyph).toBe(`body.${b.body}`);
      expect(all(s).some((n) => n.key === `western.body.${b.body}.retro`)).toBe(b.retrograde);
    }
    expect(bodies.some((b) => b.retrograde)).toBe(true);
  });

  it('draws aspects in their own style: colour AND dash', () => {
    const s = build();
    const drawn = layer(s, 'aspects')?.nodes.filter((n) => n.role === 'aspect') ?? [];
    const ids = new Set(natalOk(natal).aspects.map((a) => a.aspect));
    expect(drawn.length).toBeGreaterThan(0);
    const style = (id: string) =>
      drawn.find((n) => n.key.includes(`.${id}.`)) as SceneNode & { dash?: number[]; tone: string };
    for (const id of ['conjunction', 'sextile', 'square', 'trine', 'opposition'])
      if (ids.has(id)) expect(style(id).tone).toBe(`aspect.${id}`);
    if (ids.has('opposition')) expect(style('opposition').dash).toEqual([10, 3]);
    if (ids.has('sextile')) expect(style('sextile').dash).toEqual([6, 4]);
    if (ids.has('conjunction')) expect(style('conjunction').type).toBe('circle');
    const minor = [...ids].find(
      (id) => !['conjunction', 'sextile', 'square', 'trine', 'opposition'].includes(id),
    );
    if (minor) expect(style(minor).tone).toBe('aspect.minor');
  });

  it('is a planets-only wheel without houses: 0 Aries at 9 o’clock, no spokes, numbers or angles', () => {
    const s = build(planets);
    expect(layer(s, 'houses')).toBeUndefined();
    expect(layer(s, 'angles')).toBeUndefined();
    expect(
      all(s).some(
        (n) => n.key === 'western.ring.houses' || n.key.includes('.asc') || n.key.includes('.mc'),
      ),
    ).toBe(false);
    expect((byKey(s, 'western.sign.aries.sector') as PathNode).d).toBe(
      sectorPath(180, 210, R.signOut, R.signIn),
    );
    expect(layer(s, 'bodies')?.nodes).toHaveLength(natalOk(planets).bodies.length);
  });

  it('writes symbols only in the glyph density: no sign abbreviations, no names beside the glyphs', () => {
    const s = build(natal, { density: 'glyphs' });
    expect(s.density).toBe('glyphs');
    expect(all(s).filter((n) => n.role === 'name')).toHaveLength(0);
    expect(all(s).filter((n) => n.type === 'text' && n.role === 'point')).toHaveLength(2); // Asc and MC stay
    expect(
      all(s).filter((n) => n.type === 'path' && n.glyph?.startsWith('body.')).length,
    ).toBeGreaterThanOrEqual(natalOk(natal).bodies.length);
  });

  it('returns nothing to draw when there is no natal chart', () => {
    expect(buildWesternScene({ ...natal, natal: null }, opts)).toBeNull();
    expect(
      buildWesternScene(
        { ...natal, natal: { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' } },
        opts,
      ),
    ).toBeNull();
  });
});

describe('keys', () => {
  it('are unique and the same in every language', () => {
    const en = build(natal, { language: 'en' });
    const zh = build(natal, { language: 'zh-CN', strings: ZH });
    const keys = sceneKeys(en);
    expect(new Set(keys).size).toBe(keys.length);
    expect(sceneKeys(zh)).toEqual(keys);
    expect(zh.id).toBe(en.id);
    expect(keys).toEqual(
      expect.arrayContaining([
        'western.body.sun',
        'western.sign.aries',
        'western.house.4',
        'western.angle.asc',
      ]),
    );
    expect(keys.some((k) => /^western\.aspect\.[a-z_]+\.[a-z-]+\.[a-z_]+$/.test(k))).toBe(true);
    // The texts differ; the keys do not.
    const text = (s: typeof en) =>
      all(s)
        .filter((n): n is TextNode => n.type === 'text')
        .map((n) => n.text);
    expect(text(zh)).not.toEqual(text(en));
    expect(text(zh)).toContain('太阳');
    expect(zh.title).toBe('星盘图');
  });

  it('are planets-only unique too, and a body, its glyph and its aspects link by key', () => {
    const keys = sceneKeys(build(planets));
    expect(new Set(keys).size).toBe(keys.length);
    const s = build();
    const sun = byKey(s, 'western.body.sun');
    const linked = all(s).filter(
      (n) => n.role === 'aspect' && n.links?.includes('western.body.sun'),
    );
    expect(sun.links).toEqual(linked.map((n) => n.key));
    expect(sun.label).toBe('Sun');
    expect(sun.title).toMatch(/^Sun \d+° [A-Z][a-z]{2}/);
  });
});

describe('what the file says', () => {
  it('carries the redacted label and the positions in its title and description, and never a name', () => {
    const s = build(natal, { label: 'Person A' });
    expect(s.title).toBe('Natal chart wheel: Person A');
    expect(s.desc).toMatch(/ Sun \d+° [A-Z][a-z]{2}; Moon /);
    expect(build().title).toBe('Natal chart wheel');
  });

  it('escapes a hostile label, and refuses bidi marks and a 10 MB one', () => {
    const hostile = '</title><script>alert("a&b")</script>';
    const svg = sceneToSvg(build(natal, { label: hostile }), { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;/title&gt;&lt;script&gt;alert(&quot;a&amp;b&quot;)&lt;/script&gt;');
    const refused = (label: string) => {
      try {
        sceneToSvg(build(natal, { label }), { mode: 'file', theme: 'light' });
      } catch (e) {
        return (e as SceneError).code;
      }
      return null;
    };
    expect(refused('A‮B')).toBe('bad_text');
    expect(refused('x'.repeat(10 * 1024 * 1024))).toBe('too_large');
  });

  it('stays in the closed vocabulary: no script, handler, link, image, style, data attribute or comment', () => {
    const forbidden: [string, RegExp][] = [
      ['script', /<script/i],
      ['event handler', /\bon[a-z]+\s*=/i],
      ['href', /href/i],
      ['javascript:', /javascript:/i],
      ['foreignObject', /<foreignObject/i],
      ['image', /<image/i],
      ['@import', /@import/i],
      ['url()', /url\(/i],
      ['data-*', /\sdata-/i],
      ['var()', /var\(/i],
      ['light-dark()', /light-dark\(/i],
      ['style', /<style|\sstyle\s*=/i],
      ['comment', /<!--/],
      ['metadata', /<metadata/i],
      ['use/defs', /<use|<defs/i],
      ['entity', /<!ENTITY|<!DOCTYPE|<\?xml/i],
    ];
    const elements = new Set([
      'svg',
      'title',
      'desc',
      'g',
      'path',
      'line',
      'circle',
      'rect',
      'text',
    ]);
    for (const make of [
      () => build(),
      () => build(planets),
      () => build(natal, { density: 'glyphs' }),
    ])
      for (const theme of THEMES) {
        const svg = sceneToSvg(make(), { mode: 'file', theme });
        for (const [name, re] of forbidden) expect(re.test(svg), `${name} in ${theme}`).toBe(false);
        for (const m of svg.matchAll(/<\/?([A-Za-z][A-Za-z0-9]*)/g))
          expect(elements.has(m[1] as string), m[1]).toBe(true);
        expect(svg.match(/<svg/g)).toHaveLength(1);
        expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
        expect(svg).toMatch(/viewBox="0 0 400 400"/);
        for (const c of svg.matchAll(/(?:fill|stroke)="([^"]*)"/g))
          expect(c[1]).toMatch(/^(none|#[0-9a-f]{6})$/);
        for (const n of svg.matchAll(/="(-?\d*\.\d+)"/g)) expect(n[1]).toMatch(/^-?\d+\.\d{1,2}$/);
      }
  });

  it('stays small: about 30 KB for the natal wheel', () => {
    expect(sceneToSvg(build(), { mode: 'file', theme: 'light' }).length).toBeLessThan(60_000);
  });
});

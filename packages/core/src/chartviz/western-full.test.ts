// The complete Western wheel (ADR-0066): layers, the full density, links, the aspect grid, element and modality counts,
// the transit ring, and what a picture may not say when the birth place is withheld.
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { WesternPayload } from '../providers/western.js';
import { aspectKind, CX, CY } from './geometry.js';
import {
  type Layer,
  type LineNode,
  type Scene,
  type SceneError,
  type SceneNode,
  sceneKeys,
  type TextNode,
  walkNodes,
} from './scene.js';
import { MAX_NODES, sceneToSvg } from './svg.js';
import { westernPlanetsOnly, westernWithHouses, westernWithheld } from './test-payloads.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import { ASPECT_STYLE, buildWesternScene, WESTERN_STRINGS_EN } from './western.js';
import { westernCounts } from './western-counts.js';
import { buildAspectGridScene, westernAspectGrid } from './western-grid.js';
import { DEFAULT_WESTERN_LAYERS, WESTERN_LAYERS } from './western-layers.js';
import { TRANSIT_DASH, TRANSIT_PAD } from './western-transit.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
let natal: WesternPayload;
let planets: WesternPayload;
let withheld: WesternPayload;
beforeAll(async () => {
  natal = await westernWithHouses();
  planets = await westernPlanetsOnly();
  withheld = await westernWithheld();
});

const strings = WESTERN_STRINGS_EN;
type Opts = Partial<Parameters<typeof buildWesternScene>[1]>;
const build = (p: WesternPayload, o: Opts = {}): Scene => {
  const s = buildWesternScene(p, { strings, layers: {}, ...o });
  if (!s) throw new Error('no scene');
  return s;
};
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const byKey = (s: { layers: Layer[] }, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const layerNames = (s: Scene) => s.layers.map((l) => l.name);
const texts = (s: Scene) =>
  all(s)
    .filter((n): n is TextNode => n.type === 'text')
    .map((n) => n.text);
const natalOf = (p: WesternPayload) =>
  p.natal as Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
const everything = { transit: true, degrees: true, 'aspects-minor': true } as const;
const file = (s: Scene, theme: (typeof THEMES)[number] = 'light') =>
  sceneToSvg(s, { mode: 'file', theme });

describe('layers', () => {
  it('has an ordered list with the documented defaults', () => {
    expect(WESTERN_LAYERS).toEqual([
      'signs',
      'houses',
      'angles',
      'aspects-major',
      'aspects-minor',
      'degrees',
      'retrograde',
      'aspect-grid',
      'transit',
    ]);
    expect(Object.keys(DEFAULT_WESTERN_LAYERS)).toEqual([...WESTERN_LAYERS]);
    const off = WESTERN_LAYERS.filter((l) => !DEFAULT_WESTERN_LAYERS[l]);
    expect(off).toEqual(['aspects-minor', 'degrees', 'transit']);
  });

  it('draws the default layers in the list order, with the bodies after the aspects', () => {
    expect(layerNames(build(natal))).toEqual([
      'background',
      'signs',
      'houses',
      'angles',
      'aspects-major',
      'bodies',
      'retrograde',
      'aspect-grid',
    ]);
    expect(layerNames(build(natal, { layers: everything }))).toEqual([
      'background',
      'signs',
      'houses',
      'angles',
      'aspects-major',
      'aspects-minor',
      'bodies',
      'degrees',
      'retrograde',
      'aspect-grid',
      'transit',
    ]);
  });

  it('omits a layer that is off, splits the aspects by kind, and keeps the classic wheel without `layers`', () => {
    const s = build(natal, { layers: { 'aspects-minor': true, 'aspect-grid': false } });
    const kinds = (name: string) =>
      (s.layers.find((l) => l.name === name)?.nodes ?? [])
        .filter((n) => n.role === 'aspect')
        .map((n) => aspectKind(n.key.split('.')[3] as string));
    expect(kinds('aspects-major').length).toBeGreaterThan(0);
    expect(kinds('aspects-major').every((k) => k !== 'minor')).toBe(true);
    expect(kinds('aspects-minor').length).toBeGreaterThan(0);
    expect(kinds('aspects-minor').every((k) => k === 'minor')).toBe(true);
    const off = build(natal, { layers: { signs: false, houses: false, retrograde: false } });
    expect(layerNames(off)).not.toContain('signs');
    expect(layerNames(off)).not.toContain('retrograde');
    const classic = buildWesternScene(natal, { strings }) as Scene;
    expect(layerNames(classic)).toEqual([
      'background',
      'signs',
      'houses',
      'angles',
      'aspects',
      'bodies',
    ]);
    expect([classic.width, classic.height]).toEqual([400, 400]);
  });

  it('marks kept layers hidden, never builds the two that change the size, and prints neither to a file', () => {
    const kept = build(natal, { hiddenLayers: 'keep', layers: { 'aspect-grid': false } });
    const hidden = kept.layers.filter((l) => l.hidden).map((l) => l.name);
    expect(hidden).toEqual(['aspects-minor', 'degrees']);
    expect(layerNames(kept)).not.toContain('transit');
    expect(layerNames(kept)).not.toContain('aspect-grid');
    const omitted = build(natal, { layers: { 'aspect-grid': false } });
    const svg = file(kept);
    expect(svg).not.toContain('id="aspects-minor"');
    expect(svg).not.toContain('id="degrees"');
    // The same picture as the omitting build: only the content hash in the ids differs.
    const bare = (x: string) => x.replace(/s[0-9a-f]{8}/g, 's');
    expect(bare(svg)).toBe(bare(file(omitted)));
    // The scene id follows the keys, so it does not change when a kept layer is shown.
    const shown = build(natal, {
      hiddenLayers: 'keep',
      layers: { 'aspect-grid': false, 'aspects-minor': true, degrees: true },
    });
    expect(shown.id).toBe(kept.id);
  });
});

describe('density', () => {
  const body = (s: Scene, id: string) => byKey(s, `western.body.${id}`);
  it('glyphs: the symbol only; labelled: symbol and short name; full: symbol, degree, minute, sign symbol, Rx', () => {
    const n = natalOf(natal);
    const g = build(natal, { density: 'glyphs' });
    const l = build(natal, { density: 'labelled' });
    const f = build(natal, { density: 'full' });
    expect(all(g).filter((x) => x.role === 'name')).toHaveLength(0);
    expect(
      all(l).filter((x) => x.role === 'name' && x.key.startsWith('western.body.')),
    ).toHaveLength(n.bodies.length);
    expect(
      all(f).filter((x) => x.role === 'name' && x.key.startsWith('western.body.')),
    ).toHaveLength(0);
    expect(layerNames(f)).toContain('degrees');
    expect(layerNames(l)).not.toContain('degrees');
    for (const b of n.bodies) {
      const deg = Math.trunc(b.degree);
      const min = Math.floor((b.degree - deg) * 60 + 1e-6);
      const t = byKey(f, `western.body.${b.body}.degree.text`) as TextNode;
      expect(t.text).toBe(`${deg}°${String(min).padStart(2, '0')}'`);
      // Within a minute of the table's two-decimal degree.
      expect(Math.abs(deg + min / 60 - b.degree)).toBeLessThan(1 / 60);
      expect((byKey(f, `western.body.${b.body}.degree.sign`) as { glyph?: string }).glyph).toBe(
        `sign.${b.sign}`,
      );
      expect(all(f).some((x) => x.key === `western.body.${b.body}.retro`)).toBe(b.retrograde);
    }
    expect(body(f, 'sun').type).toBe('g');
  });

  it('puts the retrograde marks in their own layer, and writes whole degrees when degrees are asked of the labelled density', () => {
    const s = build(natal, { layers: { degrees: true } });
    const retro = s.layers.find((l) => l.name === 'retrograde');
    expect(retro?.nodes.filter((n) => n.key.endsWith('.retro'))).toHaveLength(
      natalOf(natal).bodies.filter((b) => b.retrograde).length,
    );
    const sun = natalOf(natal).bodies.find((b) => b.body === 'sun') as { degree: number };
    expect((byKey(s, 'western.body.sun.degree.text') as TextNode).text).toBe(
      `${Math.trunc(sun.degree)}°`,
    );
    expect(all(s).some((n) => n.key === 'western.body.sun.degree.sign')).toBe(false);
  });
});

describe('links', () => {
  const symmetric = (s: Scene) => {
    const keys = new Set(sceneKeys(s));
    const links = new Map(
      all(s)
        .filter((n): n is SceneNode & { links: string[] } => n.links !== undefined)
        .map((n) => [n.key, n.links as string[]]),
    );
    expect(links.size).toBeGreaterThan(10);
    for (const [k, ls] of links)
      for (const t of ls) {
        expect(keys.has(t), `${k} links ${t}, which is not in the scene`).toBe(true);
        expect(links.get(t)?.includes(k), `${k} links ${t} but not back`).toBe(true);
      }
  };
  const full = () => build(natal, { density: 'full', layers: everything });

  it('are symmetric and point only at nodes that exist: the wheel with every layer, kept layers, the classic wheel, the grid alone', () => {
    symmetric(full());
    symmetric(build(natal, { hiddenLayers: 'keep' }));
    symmetric(build(natal, { layers: { 'aspects-minor': false, signs: false } }));
    symmetric(buildWesternScene(natal, { strings }) as Scene);
    symmetric(buildAspectGridScene(natal, { strings }) as Scene);
    symmetric(build(withheld, { layers: everything }));
  });

  it('say what the plan says: a body, its lines and partners, its sign and house; a line, a cell, a sign, a house', () => {
    const s = full();
    const sun = byKey(s, 'western.body.sun').links as string[];
    const lines = all(s).filter((n) => n.role === 'aspect' && n.key.startsWith('western.aspect.'));
    for (const l of lines.filter((x) => (x.links as string[]).includes('western.body.sun'))) {
      expect(sun).toContain(l.key);
      expect(l.links).toContain('western.body.sun');
    }
    expect(sun).toEqual(
      expect.arrayContaining([
        'western.sign.pisces',
        'western.house.9',
        'western.body.mercury',
        'western.grid.body.sun',
      ]),
    );
    const line = lines[0] as SceneNode;
    expect(line.links).toHaveLength(2);
    const pisces = byKey(s, 'western.sign.pisces').links as string[];
    expect(pisces).toEqual(expect.arrayContaining(['western.body.sun', 'western.body.mercury']));
    expect(pisces.every((k) => k.startsWith('western.body.'))).toBe(true);
    const house9 = byKey(s, 'western.house.9').links as string[];
    expect(house9).toContain('western.body.sun');
    const cell = natalOf(natal).aspects[0] as { a: string; b: string };
    const links = byKey(s, `western.grid.${cell.a}.${cell.b}`).links as string[];
    expect(links).toEqual(
      expect.arrayContaining([`western.body.${cell.a}`, `western.body.${cell.b}`]),
    );
    // A transit body links the natal bodies it aspects.
    const t = natalOf(natal) && natal.transit_to_natal?.[0];
    expect(byKey(s, `western.transit.body.${t?.a}`).links).toContain(`western.body.${t?.b}`);
  });

  it('link an aspect only when its line is drawn', () => {
    const noMinor = build(natal, { layers: { 'aspects-minor': false, 'aspect-grid': false } });
    const some = natalOf(natal).aspects.find((a) => aspectKind(a.aspect) === 'minor');
    expect(some).toBeDefined();
    const a = some as { a: string; b: string };
    expect(byKey(noMinor, `western.body.${a.a}`).links).not.toContain(`western.body.${a.b}`);
  });
});

describe('the aspect grid', () => {
  it('is the aspects table as data: the same rows, orbs and kinds, the later body as the row', () => {
    const g = westernAspectGrid(natal);
    expect(g).not.toBeNull();
    const grid = g as NonNullable<typeof g>;
    const n = natalOf(natal);
    expect(grid.rows).toEqual([...n.bodies.map((b) => b.body), 'asc', 'mc']);
    expect(grid.angles).toEqual(['asc', 'mc']);
    const want = n.aspects.filter((a) => grid.rows.includes(a.a) && grid.rows.includes(a.b));
    expect(grid.cells.map((c) => [c.a, c.aspect, c.b, c.orb])).toEqual(
      want.map((a) => [a.a, a.aspect, a.b, a.orb]),
    );
    for (const c of grid.cells) {
      expect(c.col).toBeLessThan(c.row);
      expect(grid.rows[c.row]).toBe(grid.rows.indexOf(c.a) > grid.rows.indexOf(c.b) ? c.a : c.b);
      expect(c.kind).toBe(aspectKind(c.aspect));
    }
  });

  it('draws a glyph and the orb in each cell, a symbol on the diagonal, and stands alone as a scene', () => {
    const s = buildAspectGridScene(natal, { strings }) as Scene;
    const grid = westernAspectGrid(natal) as NonNullable<ReturnType<typeof westernAspectGrid>>;
    expect(layerNames(s)).toEqual(['background', 'aspect-grid']);
    expect(s.width).toBe(s.height);
    for (const c of grid.cells) {
      expect((byKey(s, `${c.key}.orb`) as TextNode).text).toBe(`${c.orb.toFixed(2)}°`);
      expect(all(s).some((x) => x.key === `${c.key}.glyph`)).toBe(true);
    }
    for (const id of grid.rows)
      expect(all(s).some((x) => x.key === `western.grid.body.${id}`)).toBe(true);
    expect(s.desc).toBe(
      `Aspect grid: ${grid.rows.length} bodies, ${grid.cells.length} aspects; the aspects table holds every number.`,
    );
    expectClosedSvg(file(s), s.viewBox, 'grid');
  });

  it('sits below the wheel in the wheel scene and makes the picture taller, not wider than it must be', () => {
    const w = build(natal, { layers: {} });
    const none = build(natal, { layers: { 'aspect-grid': false } });
    expect(none.width).toBe(400);
    expect(none.height).toBe(400);
    expect(w.height).toBeGreaterThan(none.height + 200);
    expect(w.width).toBeGreaterThanOrEqual(400);
  });

  it('has no angle rows without houses, and no cell that mentions an angle', () => {
    for (const p of [planets, withheld]) {
      const g = westernAspectGrid(p) as NonNullable<ReturnType<typeof westernAspectGrid>>;
      expect(g.angles).toEqual([]);
      expect(g.rows).toEqual(natalOf(p).bodies.map((b) => b.body));
      expect(g.cells.some((c) => ['asc', 'mc', 'dsc', 'ic'].includes(c.a + c.b))).toBe(false);
    }
    expect(westernAspectGrid({ ...natal, natal: null })).toBeNull();
    expect(buildAspectGridScene({ ...natal, natal: null }, { strings })).toBeNull();
  });
});

describe('element and modality counts', () => {
  it('count the bodies of the positions table, each once, by hand-checked sums', () => {
    // sun pisces, moon scorpio, mercury pisces, venus aquarius, mars aquarius, jupiter cancer, saturn capricorn,
    // uranus capricorn, neptune capricorn, pluto scorpio, north node aquarius, south node leo, chiron aries.
    expect(westernCounts(natal)).toEqual({
      elements: { fire: 2, earth: 3, air: 3, water: 5 },
      modalities: { cardinal: 5, fixed: 6, mutable: 2 },
      total: 13,
    });
  });

  it('give 3 of each element and 4 of each modality for one body in every sign, and ignore the angles', () => {
    const signs = [
      'aries',
      'taurus',
      'gemini',
      'cancer',
      'leo',
      'virgo',
      'libra',
      'scorpio',
      'sagittarius',
      'capricorn',
      'aquarius',
      'pisces',
    ] as const;
    const n = natalOf(natal);
    const bodies = signs.map((sign, i) => ({ ...(n.bodies[0] as object), body: `b${i}`, sign }));
    const p = { ...natal, natal: { ...n, bodies } } as unknown as WesternPayload;
    expect(westernCounts(p)).toEqual({
      elements: { fire: 3, earth: 3, air: 3, water: 3 },
      modalities: { cardinal: 4, fixed: 4, mutable: 4 },
      total: 12,
    });
    expect(westernCounts({ ...natal, natal: null })).toBeNull();
    // The same counts with and without a birth place for the same bodies.
    const without = {
      ...p,
      natal: {
        ...p.natal,
        angles: [],
        houses: { status: 'unavailable', reason: 'place_withheld' },
      },
    };
    expect(westernCounts(without as unknown as WesternPayload)).toEqual(westernCounts(p));
  });
});

describe('the transit ring', () => {
  const s = () => build(natal, { layers: everything });
  const sceneT = () => s();

  it('is off by default, and is an outer ring with its own tone, outline and dash when asked for', () => {
    expect(layerNames(build(natal))).not.toContain('transit');
    const t = sceneT();
    expect(t.width).toBeGreaterThanOrEqual(400 + 2 * TRANSIT_PAD);
    for (const b of natal.transit) {
      const g = byKey(t, `western.transit.body.${b.body}`);
      expect(g.type).toBe('g');
      // The outlined circle is the cue that does not depend on colour; the glyph and the ring share the tone.
      const ring = byKey(t, `western.transit.body.${b.body}.ring`) as {
        type: string;
        tone: string;
      };
      expect(ring.type).toBe('circle');
      expect(ring.tone).toBe('transit');
      expect(byKey(t, `western.transit.body.${b.body}.glyph`)).toMatchObject({ tone: 'transit' });
      expect(all(t).some((n) => n.key === `western.transit.body.${b.body}.retro`)).toBe(
        b.retrograde,
      );
    }
    // No natal body is drawn in the transit tone.
    const natalTones = all(t).filter((n) => n.key.startsWith('western.body.') && 'tone' in n);
    expect(natalTones.every((n) => 'tone' in n && n.tone !== 'transit')).toBe(true);
  });

  it('draws the transit aspects with a dash no natal aspect uses, and says the as-of date in the caption and the description', () => {
    const t = sceneT();
    const lines = all(t).filter((n) =>
      n.key.startsWith('western.transit.aspect.'),
    ) as (SceneNode & {
      dash?: number[];
      tone: string;
    })[];
    expect(lines.length).toBeGreaterThan(5);
    const natalDashes = Object.values(ASPECT_STYLE).map((x) => (x.dash ?? []).join(','));
    for (const l of lines) {
      expect(l.tone).toBe('transit');
      expect(natalDashes).not.toContain((l.dash ?? []).join(','));
    }
    expect(
      lines
        .filter((l) => l.type === 'line')
        .every((l) => l.dash?.join(',') === TRANSIT_DASH.join(',')),
    ).toBe(true);
    expect((byKey(t, 'western.transit.caption') as TextNode).text).toBe('Transit 2026-11-05');
    expect(t.desc).toContain('as of 2026-11-05');
    expect(t.desc).toContain(`${natal.transit_to_natal?.length} aspects to the natal chart`);
  });

  it('is skipped cleanly when the payload has no transit, and draws no lines without transit_to_natal', () => {
    const bare = build({ ...natal, transit: [], transit_to_natal: null }, { layers: everything });
    expect(layerNames(bare)).not.toContain('transit');
    expect(bare.width).toBeGreaterThanOrEqual(400);
    const noAspects = build({ ...natal, transit_to_natal: null }, { layers: everything });
    expect(all(noAspects).some((n) => n.key.startsWith('western.transit.aspect.'))).toBe(false);
    expect(all(noAspects).some((n) => n.key.startsWith('western.transit.body.'))).toBe(true);
    expect(build({ ...natal, transit: [] }, { layers: everything }).desc).not.toContain('as of');
  });

  it('keeps the natal wheel where it was: the same sizes, moved by the room for the ring', () => {
    const plain = build(natal, { layers: { 'aspect-grid': false } });
    const ringed = build(natal, { layers: { 'aspect-grid': false, transit: true } });
    expect(ringed.width).toBe(400 + 2 * TRANSIT_PAD);
    const a = byKey(plain, 'western.angle.asc') as LineNode;
    const b = byKey(ringed, 'western.angle.asc') as LineNode;
    expect([b.x1 - a.x1, b.y1 - a.y1, b.x2 - a.x2, b.y2 - a.y2]).toEqual(
      Array(4).fill(TRANSIT_PAD),
    );
  });
});

describe('the birth place stays out when it is withheld (N1, ADR-0056)', () => {
  const shapes = () =>
    [
      ['withheld', withheld],
      ['no place given', planets],
    ] as const;
  const forbidden = /house|angle|cusp|\.asc|\.mc|\.dsc|\.ic\b|vertex/;

  it('has no cusps, angles, house numbers or Asc and MC marks, in any layer or density', () => {
    for (const [name, p] of shapes())
      for (const density of ['glyphs', 'labelled', 'full'] as const)
        for (const hiddenLayers of ['omit', 'keep'] as const) {
          const s = build(p, { density, hiddenLayers, layers: everything });
          for (const k of sceneKeys(s)) expect(k, `${name} ${density} ${k}`).not.toMatch(forbidden);
          expect(
            all(s).some((n) => n.role === 'angle' || n.role === 'house' || n.role === 'point'),
          ).toBe(false);
          const t = texts(s);
          expect(t).not.toContain('Asc');
          expect(t).not.toContain('MC');
          expect(file(s)).not.toMatch(/>(Asc|MC)</);
          expect(s.desc).toContain('no houses');
          expect(s.desc).not.toMatch(/Placidus|Asc|MC/);
          // The wheel is the planets-only wheel: 0 Aries at 9 o'clock.
          expect(layerNames(s)).not.toContain('houses');
          expect(layerNames(s)).not.toContain('angles');
        }
  });

  it('says so in the picture, in the words the caller gives, and not when the houses are there', () => {
    for (const [, p] of shapes()) {
      const s = build(p);
      expect((byKey(s, 'western.note.place') as TextNode).text).toBe(
        'The birth place is not part of this picture.',
      );
      const zh = build(p, { strings: { ...strings, noPlace: '出生地不在这张图里。' } });
      expect(texts(zh)).toContain('出生地不在这张图里。');
    }
    expect(all(build(natal)).some((n) => n.key === 'western.note.place')).toBe(false);
  });

  it('ignores an angle that a payload carries without houses, and draws no angle row in the grid', () => {
    const n = natalOf(withheld);
    const stray = natalOf(natal).angles;
    const odd = { ...withheld, natal: { ...n, angles: stray } } as WesternPayload;
    const s = build(odd, { layers: everything });
    for (const k of sceneKeys(s)) expect(k).not.toMatch(forbidden);
    expect(
      (westernAspectGrid(odd) as NonNullable<ReturnType<typeof westernAspectGrid>>).angles,
    ).toEqual([]);
    // The payload the provider emits for `withhold_place` has none of it either.
    expect(natalOf(withheld).houses).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(natalOf(withheld).angles).toEqual([]);
    expect(natalOf(withheld).bodies.every((b) => b.house === undefined)).toBe(true);
  });

  it('names nobody: only an already redacted label reaches the title', () => {
    const s = build(withheld, { label: 'Person A' });
    expect(s.title).toBe('Natal chart wheel: Person A');
    expect(s.desc).not.toContain('Person A');
    expect(texts(s)).not.toContain('Person A');
  });
});

describe('the words', () => {
  const ZH = {
    ...strings,
    title: '星盘图',
    facts: '西方本命盘，{houses}，{zodiac}，{bodies} 个天体，{aspects} 个相位。',
    housesWith: '{system}宫位',
    housesNone: '无宫位',
    systems: { ...strings.systems, placidus: '普拉希德斯' },
    zodiac: { tropical: '回归黄道', sidereal: '恒星黄道' },
    transitDesc: '外圈为 {date} 的行运天体，与本命盘有 {count} 个相位。',
    transitCaption: '行运 {date}',
    gridTitle: '相位表',
    gridDesc: '相位表：{bodies} 个天体，{aspects} 个相位。',
  };

  it('state the facts in one sentence assembled from the strings and the payload options', () => {
    const n = natalOf(natal);
    expect(build(natal).desc).toMatch(
      new RegExp(
        `^Western natal wheel, Placidus houses, tropical, ${n.bodies.length} bodies, ${n.aspects.length} aspects; the tables below hold every number\\. Sun `,
      ),
    );
    const zh = build(natal, { strings: ZH, language: 'zh-CN', layers: everything });
    expect(
      zh.desc.startsWith(
        `西方本命盘，普拉希德斯宫位，回归黄道，${n.bodies.length} 个天体，${n.aspects.length} 个相位。`,
      ),
    ).toBe(true);
    expect(zh.desc).toContain('外圈为 2026-11-05 的行运天体');
    expect(zh.desc).not.toContain('tables');
    expect(buildAspectGridScene(natal, { strings: ZH, language: 'zh-CN' })?.title).toBe('相位表');
  });

  it('keep the keys the same in every language, and a caller that passes only the first six strings still builds', () => {
    const en = build(natal, { layers: everything });
    const zh = build(natal, { strings: ZH, language: 'zh-CN', layers: everything });
    expect(sceneKeys(zh)).toEqual(sceneKeys(en));
    expect(zh.id).toBe(en.id);
    const { title, desc, asc, mc, retrograde, signs } = strings;
    const old = build(natal, { strings: { title, desc, asc, mc, retrograde, signs } });
    expect(old.desc).toBe(build(natal).desc);
  });
});

describe('a cluster of ten bodies inside 20 degrees', () => {
  const clustered = () => {
    const n = natalOf(natal);
    const bodies = n.bodies.slice(0, 10).map((b, i) => ({
      ...b,
      longitude: 100 + 2 * i,
      sign: 'cancer' as const,
      degree: 10 + 2 * i,
    }));
    return { ...natal, natal: { ...n, bodies } } as WesternPayload;
  };
  const angleOf = (n: { x: number; y: number }) => (Math.atan2(CY - n.y, n.x - CX) * 180) / Math.PI;

  for (const density of ['labelled', 'full'] as const)
    it(`keeps the ${density} labels apart: no two closer than the nudge gap, no two glyphs touching`, () => {
      const s = build(clustered(), { density, layers: { 'aspect-grid': false } });
      const anchors = all(s)
        .filter(
          (n): n is TextNode =>
            n.type === 'text' &&
            n.key.endsWith(density === 'full' ? '.degree.text' : '.name') &&
            n.key.startsWith('western.body.') &&
            !/asc|mc/.test(n.key),
        )
        .map((n) => angleOf(n))
        .sort((a, b) => a - b);
      expect(anchors).toHaveLength(10);
      for (let i = 1; i < anchors.length; i++)
        expect((anchors[i] as number) - (anchors[i - 1] as number)).toBeGreaterThanOrEqual(7.2);
      // The glyphs stand on one circle (the label radius, where a nudged tick's leader ends): neighbours are a glyph
      // (14 units) apart along the chord.
      const ends = (
        [
          'sun',
          'moon',
          'mercury',
          'venus',
          'mars',
          'jupiter',
          'saturn',
          'uranus',
          'neptune',
          'pluto',
        ] as const
      )
        .map((id) => {
          const n = (all(s).find((x) => x.key === `western.body.${id}.leader`) ??
            byKey(s, `western.body.${id}.tick`)) as LineNode;
          return { x: n.x2, y: n.y2 };
        })
        .sort((a, b) => angleOf(a) - angleOf(b));
      for (let i = 1; i < ends.length; i++)
        expect(
          Math.hypot(
            (ends[i] as { x: number }).x - (ends[i - 1] as { x: number }).x,
            (ends[i] as { y: number }).y - (ends[i - 1] as { y: number }).y,
          ),
        ).toBeGreaterThanOrEqual(14);
    });
});

describe('limits and hostile input', () => {
  it('stays inside the node and size limits with the transit ring, the grid, the minor aspects and the degrees', () => {
    const s = build(natal, { density: 'full', layers: everything });
    expect(all(s).length + s.layers.length).toBeLessThan(MAX_NODES);
    const svg = file(s);
    expect(svg.length).toBeLessThan(400_000);
    for (const theme of THEMES)
      expectClosedSvg(file(s, theme), `0 0 ${s.width} ${s.height}`, theme);
  });

  it('escapes a hostile label in the wheel and in the grid, and refuses a bidi mark or a 10 MB one', () => {
    const hostile = '</title><script>alert("a&b")</script>';
    for (const s of [
      build(natal, { label: hostile, density: 'full', layers: everything }),
      buildAspectGridScene(natal, { strings, label: hostile }) as Scene,
    ]) {
      const svg = file(s);
      expect(svg).not.toContain('<script');
      expect(svg).toContain(
        '&lt;/title&gt;&lt;script&gt;alert(&quot;a&amp;b&quot;)&lt;/script&gt;',
      );
    }
    const refused = (label: string) => {
      try {
        file(build(natal, { label, layers: everything }));
      } catch (e) {
        return (e as SceneError).code;
      }
      return null;
    };
    expect(refused('A‮B')).toBe('bad_text');
    expect(refused('x'.repeat(10 * 1024 * 1024))).toBe('too_large');
  });
});

describe('golden files', () => {
  const cases = [
    ['western-full', () => build(natal, { density: 'full', layers: everything })],
    ['western-grid', () => buildAspectGridScene(natal, { strings }) as Scene],
    ['western-withheld', () => build(withheld, { layers: { degrees: true } })],
  ] as const;
  for (const [name, make] of cases)
    for (const theme of ['light', 'print'] as const)
      it(`${name} in the ${theme} theme`, async () => {
        const svg = file(make(), theme);
        await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
        expect(file(make(), theme)).toBe(svg); // same input, same bytes
        const s = make();
        expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, `${name} ${theme}`);
      });
});

// The reference ("ghost") layer of the Western wheel (ADR-0093): the displacement helper, the goldens at fixed states, and the hard
// invariants: no reference means the scene of before, no export path takes one, a withheld place gives the ghost no houses either,
// the same input gives the same bytes, and nothing here draws on a clock or on chance.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { ZODIAC_SIGNS } from '../providers/moon.js';
import type { BodyPosition, WesternPayload } from '../providers/western.js';
import { norm360 } from './geometry.js';
import {
  type Layer,
  makeScene,
  SceneError,
  type SceneNode,
  sceneKeys,
  walkNodes,
} from './scene.js';
import { type Palette, parseChartStyle, resolveChartStyle } from './style.js';
import { sceneToSvg } from './svg.js';
import { westernPlanetsOnly, westernWithHouses, westernWithheld } from './test-payloads.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES, TONE_PALETTE } from './tones.js';
import { buildWesternScene, WESTERN_STRINGS_EN } from './western.js';
import {
  GHOST_PREFIX,
  ghostDisplacements,
  ghostMayShowHouses,
  placeWithheld,
  shortestArc,
} from './western-ghost.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const opts = { strings: WESTERN_STRINGS_EN };

let natal: WesternPayload;
let planets: WesternPayload;
let withheld: WesternPayload;
beforeAll(async () => {
  natal = await westernWithHouses();
  planets = await westernPlanetsOnly();
  withheld = await westernWithheld();
});

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
const okOf = (p: WesternPayload) => p.natal as Ok;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** The same body somewhere else: longitude, sign and degree follow, rounded to 0.01 like a payload. */
function at(b: BodyPosition, lon: number): BodyPosition {
  const l = Math.round(norm360(lon) * 100) / 100;
  return {
    ...b,
    longitude: l,
    sign: ZODIAC_SIGNS[Math.floor(l / 30)] as BodyPosition['sign'],
    degree: Math.round((l % 30) * 100) / 100,
  };
}
/** A copy with some bodies moved by `by[id]` degrees and, with `turn`, every cusp and angle turned by it. */
function moved(p: WesternPayload, by: Record<string, number>, turn = 0): WesternPayload {
  const q = clone(p);
  const n = okOf(q);
  n.bodies = n.bodies.map((b) => at(b, b.longitude + (by[b.body] ?? 0)));
  if (turn) {
    n.angles = n.angles.map((a) => at(a, a.longitude + turn));
    if (n.houses.status === 'ok')
      n.houses.cusps = n.houses.cusps.map((c) => {
        const m = at({ ...c, body: 'x', retrograde: false }, c.longitude + turn);
        return { house: c.house, longitude: m.longitude, sign: m.sign, degree: m.degree };
      });
  }
  return q;
}
/** A copy with the body put at `lon`. */
const placed = (p: WesternPayload, id: string, lon: number) => {
  const q = clone(p);
  const n = okOf(q);
  n.bodies = n.bodies.map((b) => (b.body === id ? at(b, lon) : b));
  return q;
};
const without = (p: WesternPayload, ...ids: string[]) => {
  const q = clone(p);
  okOf(q).bodies = okOf(q).bodies.filter((b) => !ids.includes(b.body));
  return q;
};

const build = (p: WesternPayload, o: Partial<Parameters<typeof buildWesternScene>[1]> = {}) => {
  const s = buildWesternScene(p, { ...opts, ...o });
  if (!s) throw new Error('no scene');
  return s;
};
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const ghost = (s: { layers: Layer[] }) => s.layers.find((l) => l.name === 'ghost');
const ghostKeys = (s: { layers: Layer[] }) =>
  sceneKeys({ layers: s.layers.filter((l) => l.name === 'ghost') });
const moves = (s: { layers: Layer[] }) => ghostKeys(s).filter((k) => k.startsWith('ghost:move.'));
const node = (s: { layers: Layer[] }, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};

describe('shortestArc and ghostDisplacements', () => {
  it('is wrap safe: 350 to 10 is +20, 10 to 350 is -20, half a turn is +180', () => {
    expect(shortestArc(350, 10)).toBe(20);
    expect(shortestArc(10, 350)).toBe(-20);
    expect(shortestArc(0, 180)).toBe(180);
    expect(shortestArc(180, 0)).toBe(180);
    expect(shortestArc(359.99, 0.01)).toBe(0.02);
    expect(shortestArc(120, 120)).toBe(0);
    expect(Object.is(shortestArc(120, 120), -0)).toBe(false);
  });

  it('gives degrees, and whole degrees plus arc minutes with the sign', () => {
    const live = moved(natal, { sun: 3.2, moon: -1.5, mars: 0.01 });
    const d = new Map(ghostDisplacements(natal, live).map((m) => [m.body, m]));
    expect(d.get('sun')).toMatchObject({
      presence: 'both',
      degrees: 3.2,
      dm: { sign: 1, degrees: 3, minutes: 12 },
    });
    expect(d.get('moon')).toMatchObject({
      degrees: -1.5,
      dm: { sign: -1, degrees: 1, minutes: 30 },
    });
    expect(d.get('mars')?.dm).toEqual({ sign: 1, degrees: 0, minutes: 1 }); // 0.6 minute rounds to 1
    expect(d.get('venus')).toMatchObject({ degrees: 0, dm: { sign: 0, degrees: 0, minutes: 0 } });
  });

  it('carries a rounded 60 minutes into the degree', () => {
    const a = placed(natal, 'sun', 10);
    const m = ghostDisplacements(a, placed(natal, 'sun', 10.99)).find((x) => x.body === 'sun');
    // 0.99 degrees is 59.4 minutes: stays. 0.9917 would round to 60 and carry; the helper does it with whole minutes.
    expect(m?.dm).toEqual({ sign: 1, degrees: 0, minutes: 59 });
    const n = ghostDisplacements(a, placed(natal, 'sun', 11)).find((x) => x.body === 'sun');
    expect(n?.dm).toEqual({ sign: 1, degrees: 1, minutes: 0 });
  });

  it('lists the Ascendant and the Midheaven with the bodies when both charts have houses', () => {
    const live = moved(natal, {}, 2.5);
    const d = ghostDisplacements(natal, live);
    expect(d.filter((m) => m.body === 'asc' || m.body === 'mc').map((m) => m.dm)).toEqual([
      { sign: 1, degrees: 2, minutes: 30 },
      { sign: 1, degrees: 2, minutes: 30 },
    ]);
    // The angles come after the bodies, in the order the wheel places them.
    expect(d.map((m) => m.body).slice(-2)).toEqual(['asc', 'mc']);
  });

  it('lists a body in one chart only as such, and invents nothing', () => {
    const d = ghostDisplacements(
      without(natal, 'moon', 'chiron'),
      moved(without(natal, 'pluto'), { sun: 1 }),
    );
    const by = new Map(d.map((m) => [m.body, m]));
    expect(by.get('pluto')).toEqual({
      body: 'pluto',
      presence: 'reference_only',
      reference: expect.any(Number),
    });
    expect(by.get('moon')).toEqual({
      body: 'moon',
      presence: 'live_only',
      live: expect.any(Number),
    });
    expect(by.get('chiron')?.presence).toBe('live_only');
    expect(by.get('pluto')).not.toHaveProperty('degrees');
    expect(by.get('moon')).not.toHaveProperty('dm');
    // Reference order first, the live-only bodies last.
    const order = d.map((m) => m.presence);
    expect(order.lastIndexOf('both')).toBeLessThan(order.indexOf('live_only'));
  });

  it('lists the Ascendant as in one chart only when the other has no houses, and nothing when a chart has no natal part', () => {
    expect(ghostDisplacements(natal, planets).find((m) => m.body === 'asc')).toMatchObject({
      presence: 'reference_only',
    });
    expect(ghostDisplacements(planets, natal).find((m) => m.body === 'mc')).toMatchObject({
      presence: 'live_only',
    });
    expect(ghostDisplacements({ ...natal, natal: null }, natal)).toEqual([]);
    expect(ghostDisplacements(natal, { ...natal, natal: null })).toEqual([]);
  });

  it('gives no Ascendant and no Midheaven at all when a place is withheld', () => {
    for (const d of [ghostDisplacements(natal, withheld), ghostDisplacements(withheld, natal)])
      expect(d.some((m) => m.body === 'asc' || m.body === 'mc')).toBe(false);
  });

  it('is the same twice', () => {
    const live = moved(natal, { sun: 3.2 }, 1);
    expect(JSON.stringify(ghostDisplacements(natal, live))).toBe(
      JSON.stringify(ghostDisplacements(natal, live)),
    );
  });
});

describe('the gate for houses', () => {
  it('knows a withheld place, and lets neither chart show houses next to it', () => {
    expect(placeWithheld(withheld)).toBe(true);
    expect(placeWithheld(natal)).toBe(false);
    expect(placeWithheld(planets)).toBe(false);
    expect(ghostMayShowHouses(natal, natal)).toBe(true);
    expect(ghostMayShowHouses(natal, planets)).toBe(true);
    expect(ghostMayShowHouses(withheld, natal)).toBe(false);
    expect(ghostMayShowHouses(natal, withheld)).toBe(false);
  });
});

describe('golden files', () => {
  const cases = {
    // The reference is the live chart: the ghost sits under it, and no tick has any length.
    equal: () => build(natal, { reference: natal }),
    // The Sun, the Moon and Mars moved a little and the houses turned.
    shift: () =>
      build(moved(natal, { sun: 3.2, moon: -1.5, mars: 0.5 }, 2.5), { reference: natal }),
    // 350 to 10 degrees is +20 across 0 Aries, the short way round.
    wrap: () => build(placed(natal, 'sun', 10), { reference: placed(natal, 'sun', 350) }),
    // Bodies in one chart only: no ghost for the Moon, no tick for Pluto.
    missing: () => build(without(natal, 'pluto'), { reference: without(natal, 'moon', 'chiron') }),
    // The reference has houses, the live chart has none: ghost spokes in the planets-only frame.
    'reference-houses': () => build(planets, { reference: natal }),
    // The reverse: the live chart has houses, the reference has none: ghost bodies only.
    'live-houses': () => build(natal, { reference: moved(planets, { sun: -2 }) }),
    // A withheld place for the reference: it brings no house and no angle.
    'withheld-reference': () => build(natal, { reference: withheld }),
    // A withheld place for the live chart: the reference's houses stay out of the picture too.
    'withheld-live': () => build(withheld, { reference: natal }),
  } as const;
  for (const [name, make] of Object.entries(cases))
    it(`${name} in the light theme`, async () => {
      const svg = sceneToSvg(make(), { mode: 'file', theme: 'light' });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `western-ghost-${name}.light.svg`));
      expect(sceneToSvg(make(), { mode: 'file', theme: 'light' })).toBe(svg); // same input, same bytes
      expectClosedSvg(svg, '0 0 400 400', name);
    });
  for (const theme of THEMES.filter((t) => t !== 'light'))
    it(`shift in the ${theme} theme`, async () => {
      const svg = sceneToSvg(cases.shift(), { mode: 'file', theme });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `western-ghost-shift.${theme}.svg`));
    });
});

describe('what the ghost draws', () => {
  it('draws a ghost body, a tick and a glyph for each body of the reference, and leaves out ticks of length zero', () => {
    const s = build(natal, { reference: natal });
    const n = okOf(natal);
    expect(ghostKeys(s).filter((k) => /^ghost:body\.[a-z_]+$/.test(k))).toHaveLength(
      n.bodies.length,
    );
    expect(moves(s)).toEqual([]);
    expect(node(s, 'ghost:body.sun')).toMatchObject({ type: 'g', role: 'ghost' });
    expect(node(s, 'ghost:body.sun.tick')).toMatchObject({
      type: 'line',
      tone: 'ghost',
      dash: [2, 2],
    });
    expect(node(s, 'ghost:body.sun.glyph')).toMatchObject({
      type: 'path',
      tone: 'ghost',
      glyph: 'body.sun',
    });
  });

  it('draws one arc per body that moved, with the displacement as data and no text', () => {
    const s = build(moved(natal, { sun: 3.2, moon: -1.5 }), { reference: natal });
    expect(moves(s).sort()).toEqual(['ghost:move.moon', 'ghost:move.sun']);
    expect(node(s, 'ghost:move.sun')).toMatchObject({
      type: 'path',
      tone: 'ghost',
      data: { degrees: 3.2, sign: 1, wholeDegrees: 3, minutes: 12 },
    });
    expect(node(s, 'ghost:move.moon')).toMatchObject({
      data: { degrees: -1.5, sign: -1, wholeDegrees: 1, minutes: 30 },
    });
    // Counter-clockwise (forward) is the sweep flag 0, backward 1; the arc is never the large one.
    expect((node(s, 'ghost:move.sun') as { d: string }).d).toMatch(
      /^M[\d. ]+A[\d. ]+ 0 0 0 [\d. ]+$/,
    );
    expect((node(s, 'ghost:move.moon') as { d: string }).d).toMatch(
      /^M[\d. ]+A[\d. ]+ 0 0 1 [\d. ]+$/,
    );
    // The picture holds no text of the displacement.
    expect(all(s).filter((x) => x.type === 'text' && x.key.startsWith(GHOST_PREFIX))).toEqual([]);
  });

  it('crosses 0 and 360 the short way: +20, forward, not 340 backward', () => {
    const s = build(placed(natal, 'sun', 10), { reference: placed(natal, 'sun', 350) });
    const m = node(s, 'ghost:move.sun') as { d: string; data: Record<string, number> };
    expect(m.data).toMatchObject({ degrees: 20, sign: 1, wholeDegrees: 20, minutes: 0 });
    expect(m.d).toMatch(/ 0 0 0 /);
    const back = build(placed(natal, 'sun', 350), { reference: placed(natal, 'sun', 10) });
    expect((node(back, 'ghost:move.sun') as { data: Record<string, number> }).data.degrees).toBe(
      -20,
    );
  });

  it('starts at the ghost position and ends at the live one, on the ring between the two ticks', () => {
    const s = build(moved(natal, { sun: 30 }), { reference: natal });
    const d = (node(s, 'ghost:move.sun') as { d: string }).d;
    const nums = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((x) => Number(x[0]));
    const [x1, y1, rx, ry, , , , x2, y2] = nums as number[];
    expect(rx).toBe(ry);
    // Both ends are on one circle around the centre of the wheel (200, 200) of the radius the arc names.
    for (const [x, y] of [
      [x1, y1],
      [x2, y2],
    ] as [number, number][])
      expect(Math.hypot(x - 200, y - 200)).toBeCloseTo(rx as number, 0);
    // Thirty degrees of longitude apart on the wheel: the chord of 30 degrees at that radius.
    expect(
      Math.hypot((x2 as number) - (x1 as number), (y2 as number) - (y1 as number)),
    ).toBeCloseTo(2 * (rx as number) * Math.sin((15 * Math.PI) / 180), 0);
  });

  it('draws the reference house cusps and angles where it has them, beneath the live chart', () => {
    const s = build(planets, { reference: natal });
    expect(ghostKeys(s).filter((k) => k.startsWith('ghost:house.'))).toHaveLength(12);
    expect(
      ghostKeys(s)
        .filter((k) => k.startsWith('ghost:angle.'))
        .sort(),
    ).toEqual(['ghost:angle.asc', 'ghost:angle.dsc', 'ghost:angle.ic', 'ghost:angle.mc']);
    // The live chart has no houses: its frame is 0 Aries at 9 o'clock, so a ghost spoke is where its longitude is in that frame.
    const names = s.layers.map((l) => l.name);
    expect(names.indexOf('ghost')).toBe(names.indexOf('signs') + 1);
    expect(names.indexOf('ghost')).toBeLessThan(names.indexOf('bodies'));
    expect(ghostKeys(s).some((k) => k.startsWith('ghost:move.asc'))).toBe(false); // the live chart has no Ascendant to move to
  });

  it('shows the Ascendant moving when both charts have houses', () => {
    const s = build(moved(natal, {}, 2.5), { reference: natal });
    expect(moves(s).sort()).toEqual(['ghost:move.asc', 'ghost:move.mc']);
    expect(node(s, 'ghost:move.asc')).toMatchObject({ data: { degrees: 2.5, minutes: 30 } });
  });

  it('draws the reference bodies only when the reference has no houses', () => {
    const s = build(natal, { reference: moved(planets, { sun: -2 }) });
    expect(
      ghostKeys(s).some((k) => k.startsWith('ghost:house.') || k.startsWith('ghost:angle.')),
    ).toBe(false);
    expect(ghostKeys(s).some((k) => k.startsWith('ghost:body.'))).toBe(true);
  });

  it('draws a ghost spoke only while its live layer is on', () => {
    const off = build(planets, { reference: natal, layers: { houses: false } });
    expect(ghostKeys(off).some((k) => k.startsWith('ghost:house.'))).toBe(false);
    expect(ghostKeys(off).some((k) => k.startsWith('ghost:angle.'))).toBe(true);
    const none = build(planets, { reference: natal, layers: { houses: false, angles: false } });
    expect(ghostKeys(none).some((k) => /^ghost:(house|angle)\./.test(k))).toBe(false);
  });

  it('gives every ghost node the role ghost, a key with the prefix, no label, no title, no links, no term', () => {
    const s = build(moved(natal, { sun: 3.2 }, 2), { reference: natal });
    const nodes = [...walkNodes(s.layers.filter((l) => l.name === 'ghost'))];
    expect(nodes.length).toBeGreaterThan(40);
    for (const n of nodes) {
      expect(n.key.startsWith(GHOST_PREFIX), n.key).toBe(true);
      expect(n.role, n.key).toBe('ghost');
      expect(n.label, n.key).toBeUndefined();
      expect(n.title, n.key).toBeUndefined();
      expect(n.links, n.key).toBeUndefined();
      expect(n.term, n.key).toBeUndefined();
      if (n.type !== 'g') expect(n.type === 'text').toBe(false);
      if (n.type === 'line' || n.type === 'path' || n.type === 'circle')
        expect(n.tone, n.key).toBe('ghost');
    }
    // Lines are dashed, and the arcs are the only solid ghost marks: colour is never the only cue.
    for (const n of nodes) if (n.type === 'line') expect(n.dash, n.key).toBeDefined();
  });

  it('lets the scene keys stay unique and in the order of the layers (the ghost is under the live chart)', () => {
    const s = build(moved(natal, { sun: 3.2 }, 2), { reference: natal });
    const keys = sceneKeys(s);
    expect(new Set(keys).size).toBe(keys.length);
    expect(s.layers.map((l) => l.name).slice(0, 4)).toEqual([
      'background',
      'signs',
      'ghost',
      'houses',
    ]);
  });

  it('makes a scene a node of which holds a number that is not finite refuse', () => {
    const base = build(natal);
    const bad: SceneNode = {
      type: 'line',
      key: 'x',
      x1: 0,
      y1: 0,
      x2: 1,
      y2: 1,
      tone: 'ghost',
      data: { degrees: Number.NaN },
    };
    expect(() => makeScene({ ...base, layers: [{ name: 'ghost', nodes: [bad] }] })).toThrow(
      SceneError,
    );
  });
});

describe('invariants', () => {
  it('(a) without a reference the scene is the scene of before: no ghost layer, no ghost key, the same bytes', () => {
    for (const p of [natal, planets, withheld]) {
      const plain = build(p);
      expect(plain.layers.some((l) => l.name === 'ghost')).toBe(false);
      expect(sceneKeys(plain).some((k) => k.startsWith(GHOST_PREFIX))).toBe(false);
      // An explicit undefined is no reference.
      const undef = build(p, { reference: undefined } as never);
      expect(JSON.stringify(undef)).toBe(JSON.stringify(plain));
      for (const theme of THEMES)
        expect(sceneToSvg(undef, { mode: 'file', theme })).toBe(
          sceneToSvg(plain, { mode: 'file', theme }),
        );
    }
  });

  it('(a) with a reference everything but the ghost layer is the live scene of before', () => {
    for (const [live, ref] of [
      [natal, natal],
      [moved(natal, { sun: 4 }, 3), natal],
      [planets, natal],
      [natal, withheld],
      [withheld, natal],
    ] as const) {
      const plain = build(live);
      const withGhost = build(live, { reference: ref });
      const rest = withGhost.layers.filter((l) => l.name !== 'ghost');
      expect(JSON.stringify(rest)).toBe(JSON.stringify(plain.layers));
      expect(withGhost.width).toBe(plain.width);
      expect(withGhost.height).toBe(plain.height);
      expect(withGhost.title).toBe(plain.title);
      expect(withGhost.desc).toBe(plain.desc); // not in the accessible name
    }
  });

  it('(a) the layer model, the density and a style change nothing about that', () => {
    for (const o of [
      { density: 'glyphs' as const },
      { density: 'full' as const, layers: { 'aspects-minor': true, degrees: true } },
      { layers: { 'aspect-grid': true, transit: true } },
    ]) {
      const plain = build(natal, o);
      const withGhost = build(natal, { ...o, reference: moved(natal, { sun: 1 }) });
      expect(JSON.stringify(withGhost.layers.filter((l) => l.name !== 'ghost'))).toBe(
        JSON.stringify(plain.layers),
      );
    }
  });

  it('(c) a withheld place gives the ghost no houses or angles: for the reference, and for the live chart', () => {
    for (const s of [
      build(natal, { reference: withheld }),
      build(withheld, { reference: natal }),
    ]) {
      const keys = ghostKeys(s);
      expect(keys.some((k) => /^ghost:(house|angle)\./.test(k))).toBe(false);
      expect(keys.some((k) => /^ghost:move\.(asc|mc)$/.test(k))).toBe(false);
      expect(keys.some((k) => k.startsWith('ghost:body.'))).toBe(true);
    }
    // Two references that differ only in their birth place give the same picture where the place may not leave.
    const elsewhere = clone(natal);
    const h = okOf(elsewhere).houses;
    if (h.status === 'ok') {
      h.latitude = -33.9;
      h.longitude = 151.2;
    }
    const a = sceneToSvg(build(withheld, { reference: natal }), { mode: 'file', theme: 'light' });
    const b = sceneToSvg(build(withheld, { reference: elsewhere }), {
      mode: 'file',
      theme: 'light',
    });
    expect(a).toBe(b);
  });

  it('(c) the reference adds no personal data to any scene: no time, no place, no coordinate, no name', () => {
    const ref = clone(natal);
    const n = okOf(ref);
    const secrets = [n.at, '1990-03-15', 'Shanghai', 'Kuala Lumpur'];
    // A hostile payload: a place name and a person's name where a builder might copy them.
    (ref as unknown as Record<string, unknown>).place = 'Alexa’s flat, 12 Rose Lane';
    (n as unknown as Record<string, unknown>).name = 'Alexa Reference';
    const h = n.houses;
    const coords = h.status === 'ok' ? [String(h.latitude), String(h.longitude)] : [];
    expect(coords).toEqual(['3.139', '101.6869']);
    const s = build(moved(natal, { sun: 3.2 }, 2), { reference: ref });
    const text = JSON.stringify(ghost(s));
    for (const x of [...secrets, ...coords, 'Alexa', 'Rose Lane']) expect(text).not.toContain(x);
    const svg = sceneToSvg(s, { mode: 'file', theme: 'light' });
    for (const x of [...secrets, ...coords, 'Alexa', 'Rose Lane']) expect(svg).not.toContain(x);
  });

  it('(d) the same input gives the same bytes, twice, in every theme', () => {
    const make = () => build(moved(natal, { sun: 3.2, moon: -1.5 }, 2), { reference: natal });
    for (const theme of THEMES)
      expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(
        sceneToSvg(make(), { mode: 'file', theme }),
      );
    expect(JSON.stringify(make())).toBe(JSON.stringify(make()));
  });

  describe('(e) no chance and no clock', () => {
    afterEach(() => vi.restoreAllMocks());
    it('does not call Math.random, Date.now or new Date while it builds', () => {
      const random = vi.spyOn(Math, 'random');
      const now = vi.spyOn(Date, 'now');
      const s = build(moved(natal, { sun: 3.2 }, 2), { reference: natal });
      ghostDisplacements(natal, moved(natal, { sun: 3.2 }));
      sceneToSvg(s, { mode: 'file', theme: 'light' });
      expect(random).not.toHaveBeenCalled();
      expect(now).not.toHaveBeenCalled();
    });
    it('does not mention them in its source', () => {
      const src = readFileSync(join(import.meta.dirname, 'western-ghost.ts'), 'utf8');
      expect(src).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now|crypto\./);
    });
  });
});

describe('the ghost tone in every chart style', () => {
  const METHODS = join(import.meta.dirname, '../../../packs/methods');
  const read = (id: string): Record<string, unknown> => ({
    './palette.yaml': parse(readFileSync(join(METHODS, id, 'palette.yaml'), 'utf8')),
  });
  const ratio = (a: string, b: string) => {
    const lum = (hex: string) => {
      const [r, g, bl] = [1, 3, 5].map((i) => {
        const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

  it('keeps 3:1 against the paper and the wheel face in light, dark and print: the built-in palette and the three built-in packs', () => {
    const palettes = [
      ['built in', TONE_PALETTE],
      ...['chart-style-default', 'chart-style-high-contrast', 'chart-style-print'].map((id) => {
        const { parts, problems } = parseChartStyle(read(id));
        expect(problems, id).toEqual([]);
        return [id, parts.palette as Palette] as const;
      }),
    ] as const;
    for (const [name, p] of palettes)
      for (const theme of THEMES)
        for (const ground of ['paper', 'face'] as const)
          expect(
            ratio(p.ghost[theme], p[ground][theme]),
            `${name} ${theme} on ${ground}`,
          ).toBeGreaterThanOrEqual(3);
  });

  it('is distinct from the live lines in the built-in palette (a cool grey, not the house spoke colour)', () => {
    expect(TONE_PALETTE.ghost.light).not.toBe(TONE_PALETTE.faint.light);
    expect(TONE_PALETTE.ghost.dark).not.toBe(TONE_PALETTE.faint.dark);
  });

  it('the default pack restates the built-in ghost colours, so it still draws with the app tokens', () => {
    const { parts } = parseChartStyle(read('chart-style-default'));
    expect(parts.palette?.ghost).toEqual(TONE_PALETTE.ghost);
    expect(resolveChartStyle(parts, 'chart-style-default@1.0.0').palette).toBeNull();
  });

  it('a pack written before the ghost tone still loads, and draws the ghost in its faint colours', () => {
    const files = read('chart-style-print');
    const tones = (files['./palette.yaml'] as { tones: Record<string, unknown> }).tones;
    const { ghost: _gone, ...rest } = tones;
    const { parts, problems } = parseChartStyle({ './palette.yaml': { tones: rest } });
    expect(problems).toEqual([]);
    expect(parts.palette?.ghost).toEqual(parts.palette?.faint);
  });

  it('a pack whose ghost is too faint is refused with the pair and the ratio', () => {
    const files = read('chart-style-default');
    const tones = { ...(files['./palette.yaml'] as { tones: Record<string, unknown> }).tones };
    tones.ghost = { light: '#e0d6c8', dark: '#2a2622', print: '#7a7a7a' };
    const { problems } = parseChartStyle({ './palette.yaml': { tones } });
    expect(problems.map((p) => p.message).join('\n')).toMatch(
      /light: `ghost` on `paper` is \d\.\d:1, a line needs 3:1/,
    );
  });

  it('draws with a style: the ghost takes the pack palette in the file, and the style never moves a ghost mark', () => {
    const { parts } = parseChartStyle(read('chart-style-high-contrast'));
    const style = resolveChartStyle(parts, 'chart-style-high-contrast@1.0.0');
    const s = build(moved(natal, { sun: 3.2 }), { reference: natal, style });
    const svg = sceneToSvg(s, {
      mode: 'file',
      theme: 'light',
      ...(style.palette ? { palette: style.palette } : {}),
    });
    expect(svg).toContain((style.palette as Palette).ghost.light);
  });
});

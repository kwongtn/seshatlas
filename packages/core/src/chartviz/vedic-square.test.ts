// The North and South Indian square pictures (MM.5f, docs/handoffs/mm-5f-status.md sections 3, 4 and 9), pure scene tests: synthetic
// boxes written in the tests, and the probe chart of mm-5a-status.md 7.4 (1990-01-15 06:30 UT at Ayodhya, Lahiri, on the scripted
// ephemeris of `vedic-test-util.ts`; `computed, not a published value`). Phase 1 of the build: what needs a closed list that phase 2
// edits (the `vedic` family of `withLabels`, the term kinds, the export strings, `sceneCarriesPlace`) is tested in phase 2.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import type { ProviderOptions } from '../providers/types.js';
import { type VedicPayload, vedicFacts } from '../providers/vedic.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from '../providers/vedic-test-util.js';
import { exportStrings } from './export-strings.js';
import { withFooter, withHeader } from './header.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import { SC_GLYPHS } from './outlines/sc.generated.js';
import { TC_GLYPHS, TC_SAME_AS_SC } from './outlines/tc.generated.js';
import {
  type Density,
  type Layer,
  type Scene,
  sceneKeys,
  type TextNode,
  walkNodes,
} from './scene.js';
import { DEFAULT_LAYOUT, parseChartStyle, resolveChartStyle, withLabels } from './style.js';
import { sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import {
  buildVedicNorthScene,
  buildVedicSouthScene,
  VEDIC_FRAME,
  VEDIC_NORTH_HOUSES,
  VEDIC_SOUTH_CELLS,
  type VedicBox,
  type VedicGrahaMark,
  type VedicSquareInput,
  vedicBoxesOf,
  vedicHouseOfSign,
  vedicNorthPolygon,
  vedicSignInHouse,
  vedicSouthRect,
  vedicSpan,
  vedicTextBox,
} from './vedic-square.js';
import {
  VEDIC_HEADER_EN,
  VEDIC_STRINGS_EN,
  VEDIC_STRINGS_ZH_CN,
  VEDIC_STRINGS_ZH_TW,
  type VedicStrings,
  vedicWords,
} from './vedic-square-strings.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const GRAHAS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];

// ---- the probe chart --------------------------------------------------------------------------------------------------------

const REF = 'vedic-default@1.0.0';
function facts(extra: ProviderOptions = {}, noPlace = false): VedicPayload {
  setEphemerisBackend(probeBackend());
  try {
    const input = noPlace ? probeInput(birthOf({ location: undefined })) : probeInput();
    return structuredClone(
      vedicFacts(input, { chart_data: vedicFiles(), chart_pack: REF, ...extra }),
    );
  } finally {
    setEphemerisBackend(null);
  }
}
afterEach(() => setEphemerisBackend(null));

let probe: VedicPayload;
let equal: VedicPayload;
let withheld: VedicPayload;
let noPlace: VedicPayload;
beforeAll(() => {
  probe = facts();
  equal = facts({ house_system: 'equal' });
  withheld = facts({ withhold_place: true });
  noPlace = facts({}, true);
});

/** The probe by hand (status 7.4): sign number, degree and retrograde flag of each graha, for the tests that need no ephemeris. */
const PROBE_TABLE: readonly [string, number, number, boolean][] = [
  ['sun', 10, 1.1235, false],
  ['moon', 5, 20.9094, false],
  ['mars', 8, 26.0245, false],
  ['mercury', 9, 17.7921, true],
  ['jupiter', 3, 9.6715, true],
  ['venus', 10, 7.1001, true],
  ['saturn', 9, 23.566, false],
  ['rahu', 10, 22.8512, false],
  ['ketu', 4, 22.8512, false],
];
const NAMES = [
  'Mesha',
  'Vrishabha',
  'Mithuna',
  'Karka',
  'Simha',
  'Kanya',
  'Tula',
  'Vrischika',
  'Dhanu',
  'Makara',
  'Kumbha',
  'Meena',
];
const boxes = (
  asc: number | null,
  put: readonly (readonly [string, number, number, boolean])[] = PROBE_TABLE,
): VedicSquareInput => ({
  boxes: NAMES.map((name, i): VedicBox => {
    const sign = i + 1;
    const grahas: VedicGrahaMark[] = put
      .filter((r) => r[1] === sign)
      .map(([body, , degree, retrograde]) => ({ body, degree, retrograde }));
    return { sign, name, grahas, ...(asc === sign ? { ascendant: true as const } : {}) };
  }),
});

const S_EN = VEDIC_STRINGS_EN;
const north = (
  i: VedicSquareInput,
  o: { strings?: VedicStrings; density?: Density; label?: string } = {},
) => buildVedicNorthScene(i, { strings: S_EN, ...o });
const south = (
  i: VedicSquareInput,
  o: { strings?: VedicStrings; density?: Density; label?: string } = {},
) => buildVedicSouthScene(i, { strings: S_EN, ...o });
const must = (s: Scene | null): Scene => {
  if (!s) throw new Error('no scene');
  return s;
};
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const texts = (s: Scene) => all(s).filter((n): n is TextNode => n.type === 'text');
const textOf = (s: Scene, key: string) => {
  const n = texts(s).find((t) => t.key === key);
  if (!n) throw new Error(`no text ${key}`);
  return n;
};
const layerNames = (s: Scene) => s.layers.map((l) => l.name);

// ---- exact arithmetic -------------------------------------------------------------------------------------------------------

type Pt = { x: number; y: number };
/** Twice the signed area of a polygon of whole numbers (exact in integers). */
const twiceArea = (p: readonly (readonly [number, number])[]) =>
  p.reduce((s, [x, y], i) => {
    const [x2, y2] = p[(i + 1) % p.length] as readonly [number, number];
    return s + (x * y2 - x2 * y);
  }, 0);
/** The centroid of a polygon of whole numbers as exact fractions `[numerator, denominator]` of each coordinate. */
function centroidExact(p: readonly (readonly [number, number])[]) {
  const a2 = twiceArea(p);
  let sx = 0;
  let sy = 0;
  p.forEach(([x, y], i) => {
    const [x2, y2] = p[(i + 1) % p.length] as readonly [number, number];
    const k = x * y2 - x2 * y;
    sx += (x + x2) * k;
    sy += (y + y2) * k;
  });
  return { x: [sx, 3 * a2] as const, y: [sy, 3 * a2] as const };
}
const sameFraction = (a: readonly [number, number], b: readonly [number, number]) =>
  a[0] * b[1] === b[0] * a[1];

/** A point inside (or on the edge of) a convex polygon. */
function inside(poly: readonly Pt[], p: Pt, eps = 1e-6): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Pt;
    const b = poly[(i + 1) % poly.length] as Pt;
    const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(c) <= eps) continue;
    if (sign === 0) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
}
const corners = (n: TextNode): Pt[] => {
  const b = vedicTextBox(n);
  return [
    { x: b.x0, y: b.y0 },
    { x: b.x1, y: b.y0 },
    { x: b.x1, y: b.y1 },
    { x: b.x0, y: b.y1 },
  ];
};
const centreOf = (n: TextNode): Pt => {
  const b = vedicTextBox(n);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
};
const rectPoly = (r: { x: number; y: number; w: number; h: number }): Pt[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.w, y: r.y },
  { x: r.x + r.w, y: r.y + r.h },
  { x: r.x, y: r.y + r.h },
];
/** Which North house polygon holds a point: its number, or 0. */
const houseAt = (p: Pt) =>
  Array.from({ length: 12 }, (_, i) => i + 1).find((h) => inside(vedicNorthPolygon(h), p)) ?? 0;

// ---- the geometry of 3.6 -----------------------------------------------------------------------------------------------------

describe('the North geometry of status 3.6, in exact fractions', () => {
  // The table of 3.6 as written there: vertices in the unit square as fractions, then area and centroid.
  const TABLE: [
    house: number,
    vertices: string,
    area: [number, number],
    centroid: [string, string],
  ][] = [
    [1, 'O q1 T q2', [1, 8], ['1/2', '1/4']],
    [2, 'A T q1', [1, 16], ['1/4', '1/12']],
    [3, 'A q1 L', [1, 16], ['1/12', '1/4']],
    [4, 'O q1 L q4', [1, 8], ['1/4', '1/2']],
    [5, 'L q4 D', [1, 16], ['1/12', '3/4']],
    [6, 'D q4 B', [1, 16], ['1/4', '11/12']],
    [7, 'O q4 B q3', [1, 8], ['1/2', '3/4']],
    [8, 'B q3 C', [1, 16], ['3/4', '11/12']],
    [9, 'C q3 R', [1, 16], ['11/12', '3/4']],
    [10, 'O q3 R q2', [1, 8], ['3/4', '1/2']],
    [11, 'R q2 Bc', [1, 16], ['11/12', '1/4']],
    [12, 'Bc q2 T', [1, 16], ['3/4', '1/12']],
  ];
  // Unit square (0.5 = 2 quarters): T (0.5, 0), R (1, 0.5), B (0.5, 1), L (0, 0.5), O (0.5, 0.5), q1 (0.25, 0.25) and the others.
  const POINT: Record<string, [number, number]> = {
    A: [0, 0],
    T: [2, 0],
    Bc: [4, 0],
    R: [4, 2],
    C: [4, 4],
    B: [2, 4],
    D: [0, 4],
    L: [0, 2],
    O: [2, 2],
    q1: [1, 1],
    q2: [3, 1],
    q3: [3, 3],
    q4: [1, 3],
  };
  const frac = (s: string): [number, number] => {
    const [a, b] = s.split('/').map(Number) as [number, number];
    return [a, b];
  };

  it('has twelve regions with the vertices, the areas 1/8 and 1/16 and the centroids of the table, exactly', () => {
    expect(VEDIC_NORTH_HOUSES).toHaveLength(12);
    for (const [house, names, [an, ad], [cx, cy]] of TABLE) {
      const verts = VEDIC_NORTH_HOUSES[house - 1] as readonly (readonly [number, number])[];
      expect(verts, `house ${house}`).toEqual(names.split(' ').map((n) => POINT[n]));
      // The unit square is 4 by 4 quarters: area 16. A kite is 2 of 16 (1/8), a corner triangle 1 of 16 (1/16).
      expect(sameFraction([Math.abs(twiceArea(verts)) / 2, 16], [an, ad]), `area ${house}`).toBe(
        true,
      );
      const c = centroidExact(verts);
      // A centroid in quarters over 4 is a fraction of the side.
      expect(sameFraction([c.x[0], c.x[1] * 4], frac(cx)), `cx ${house}`).toBe(true);
      expect(sameFraction([c.y[0], c.y[1] * 4], frac(cy)), `cy ${house}`).toBe(true);
    }
  });

  it('has areas that add up to the whole square, four kites and eight triangles, each region convex and inside it', () => {
    const areas = VEDIC_NORTH_HOUSES.map((v) => Math.abs(twiceArea(v)) / 2);
    expect(areas.reduce((a, b) => a + b, 0)).toBe(16);
    expect(areas.filter((a) => a === 2)).toHaveLength(4);
    expect(areas.filter((a) => a === 1)).toHaveLength(8);
    expect(VEDIC_NORTH_HOUSES.map((v) => v.length)).toEqual([4, 3, 3, 4, 3, 3, 4, 3, 3, 4, 3, 3]);
    for (const v of VEDIC_NORTH_HOUSES) {
      expect(v.every(([x, y]) => x >= 0 && x <= 4 && y >= 0 && y <= 4)).toBe(true);
      // Convex and counter-clockwise on screen (y down): every turn has the same sign.
      const turns = v.map(([x, y], i) => {
        const [x2, y2] = v[(i + 1) % v.length] as readonly [number, number];
        const [x3, y3] = v[(i + 2) % v.length] as readonly [number, number];
        return Math.sign((x2 - x) * (y3 - y2) - (y2 - y) * (x3 - x2));
      });
      expect(new Set(turns).size).toBe(1);
    }
  });

  it('puts house 1 at the top and counts the houses counter-clockwise (angles of the centroids around the centre)', () => {
    const angle = (h: number) => {
      const c = centroidExact(VEDIC_NORTH_HOUSES[h - 1] as readonly (readonly [number, number])[]);
      const x = c.x[0] / c.x[1] - 2;
      const y = 2 - c.y[0] / c.y[1]; // y up
      return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    };
    expect(angle(1)).toBeCloseTo(90, 9); // top centre
    expect(angle(4)).toBeCloseTo(180, 9); // left
    expect(angle(7)).toBeCloseTo(270, 9); // bottom
    expect(angle(10)).toBeCloseTo(0, 9); // right, as 360
    let turned = 0;
    for (let h = 1; h <= 12; h++) {
      const step = (angle((h % 12) + 1) - angle(h) + 360) % 360;
      expect(step, `step from house ${h}`).toBeGreaterThan(0);
      expect(step).toBeLessThan(90);
      turned += step;
    }
    expect(turned).toBeCloseTo(360, 9);
  });

  it('draws in the frame of 640 with the square of side 600 at (20, 20): the vertices are whole numbers', () => {
    expect(VEDIC_FRAME).toEqual({ size: 640, margin: 20, side: 600, quarter: 150 });
    expect(vedicNorthPolygon(1)).toEqual([
      { x: 320, y: 320 },
      { x: 170, y: 170 },
      { x: 320, y: 20 },
      { x: 470, y: 170 },
    ]);
    expect(vedicNorthPolygon(2)).toEqual([
      { x: 20, y: 20 },
      { x: 320, y: 20 },
      { x: 170, y: 170 },
    ]);
  });
});

describe('the South geometry of status 3.2, cell for cell', () => {
  // [row][column]; 0 is the centre block that holds no sign. Aries (1) is the second box of the top row, the signs run clockwise.
  const GRID = [
    [12, 1, 2, 3],
    [11, 0, 0, 4],
    [10, 0, 0, 5],
    [9, 8, 7, 6],
  ];
  it('has the table of the status', () => {
    const got = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (let sign = 1; sign <= 12; sign++) {
      const r = vedicSouthRect(sign);
      const col = (r.x - 20) / 150;
      const row = (r.y - 20) / 150;
      expect([r.w, r.h]).toEqual([150, 150]);
      expect(got[row]?.[col], `sign ${sign} is alone in its cell`).toBe(0);
      (got[row] as number[])[col] = sign;
    }
    expect(got).toEqual(GRID);
    expect(VEDIC_SOUTH_CELLS).toHaveLength(12);
  });

  it('draws the twelve boxes, and each graha inside the box of its sign', () => {
    const scene = must(south(boxes(1), { density: 'full' }));
    for (const [body, sign] of PROBE_TABLE.map(([b, s]) => [b, s] as const)) {
      const label = textOf(scene, `vedic.south.body.${body}.name`);
      expect(inside(rectPoly(vedicSouthRect(sign)), centreOf(label)), body).toBe(true);
    }
    // Every box holds only the grahas of its own sign.
    for (let sign = 1; sign <= 12; sign++)
      for (const [body, s] of PROBE_TABLE.map(([b, x]) => [b, x] as const))
        expect(
          inside(
            rectPoly(vedicSouthRect(sign)),
            centreOf(textOf(scene, `vedic.south.body.${body}.name`)),
          ),
          `${body} in ${sign}`,
        ).toBe(s === sign);
  });
});

describe('the rotation of the North chart', () => {
  // One graha in each of the signs 1 to 9, so a graha shows which house its sign went to.
  const one: [string, number, number, boolean][] = GRAHAS.map((g, i) => [g, i + 1, 10, false]);
  for (let a = 1; a <= 12; a++)
    it(`with the Ascendant in sign ${a}: house h shows sign ((a + h - 2) mod 12) + 1 and a graha is in the house of its sign`, () => {
      const scene = must(north(boxes(a, one)));
      for (let h = 1; h <= 12; h++) {
        const want = ((a - 1 + (h - 1)) % 12) + 1;
        expect(vedicSignInHouse(a, h)).toBe(want);
        const numeral = textOf(scene, `vedic.north.box.${h}.sign`);
        expect(numeral.text, `house ${h}`).toBe(String(want));
        // The numeral sits in its own house.
        expect(houseAt(centreOf(numeral)), `numeral ${h}`).toBe(h);
      }
      for (const [body, sign] of one.map(([b, s]) => [b, s] as const)) {
        const house = ((sign - a + 12) % 12) + 1;
        expect(vedicHouseOfSign(a, sign)).toBe(house);
        expect(houseAt(centreOf(textOf(scene, `vedic.north.body.${body}.name`))), body).toBe(house);
      }
      // The Ascendant is the first house: the word sits in the top kite, once.
      const asc = texts(scene).filter((t) => t.key.startsWith('vedic.north.mark.asc'));
      expect(asc).toHaveLength(1);
      expect(asc[0]?.text).toBe('Asc');
      expect(houseAt(centreOf(asc[0] as TextNode))).toBe(1);
    });

  it('reads 1 to 12 in order with the Ascendant in sign 1 (the probe chart: it cannot prove the rotation by itself), and starts at 4 for Karka', () => {
    const s1 = must(north(boxes(1)));
    expect(
      Array.from({ length: 12 }, (_, i) => textOf(s1, `vedic.north.box.${i + 1}.sign`).text),
    ).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
    const s4 = must(north(boxes(4)));
    expect(
      Array.from({ length: 12 }, (_, i) => textOf(s4, `vedic.north.box.${i + 1}.sign`).text),
    ).toEqual(['4', '5', '6', '7', '8', '9', '10', '11', '12', '1', '2', '3']);
    // The probe: Makara (10) holds the Sun, Venus and Rahu; with Karka (4) rising it is the seventh house.
    expect(houseAt(centreOf(textOf(s4, 'vedic.north.body.sun.name')))).toBe(7);
  });
});

// ---- the adapter and the box rule --------------------------------------------------------------------------------------------

describe('the adapter from the payload: a graha is in the box of its rashi, never of its house', () => {
  it('reads the probe chart: the nine grahas by sign, the Ascendant in Mesha', () => {
    const b = vedicBoxesOf(probe);
    expect(b.north).not.toBeNull();
    for (const mine of [b.north, b.south]) {
      const grahas = (mine as VedicSquareInput).boxes.flatMap((x) =>
        x.grahas.map((g) => [g.body, x.sign, g.retrograde] as const),
      );
      expect(grahas.map((g) => g[0]).sort()).toEqual(PROBE_TABLE.map((r) => r[0]).sort());
      for (const [body, sign, retro] of grahas) {
        const row = PROBE_TABLE.find((r) => r[0] === body) as (typeof PROBE_TABLE)[number];
        expect([sign, retro], body).toEqual([row[1], row[3]]);
      }
      expect((mine as VedicSquareInput).boxes.map((x) => x.name)).toEqual(NAMES);
      expect(
        (mine as VedicSquareInput).boxes.filter((x) => x.ascendant).map((x) => x.sign),
      ).toEqual([1]);
    }
    expect(b.north?.equalHouses).toBe(false);
    expect(vedicBoxesOf(equal).north?.equalHouses).toBe(true);
  });

  it('puts the same grahas in the same boxes under the equal houses, where the house of the Sun and Venus is another number', () => {
    const whole = probe.grahas.map((g) => g.house);
    const eq = equal.grahas.map((g) => g.house);
    expect(eq).not.toEqual(whole); // the probe where the two systems differ (status 7.4)
    const a = vedicBoxesOf(probe);
    const b = vedicBoxesOf(equal);
    expect(b.south?.boxes).toEqual(a.south?.boxes);
    expect(b.north?.boxes).toEqual(a.north?.boxes);
  });

  it('draws the same picture, byte for byte, whatever the `house` of each graha says', () => {
    const scrambled = structuredClone(probe);
    scrambled.grahas.forEach((g, i) => {
      g.house = ((i * 5 + 3) % 12) + 1;
    });
    const nulled = structuredClone(probe);
    for (const g of nulled.grahas) g.house = null;
    for (const make of [buildVedicNorthScene, buildVedicSouthScene] as const) {
      const svg = (p: VedicPayload) => {
        const b = vedicBoxesOf(p);
        const input = (make === buildVedicNorthScene ? b.north : b.south) as VedicSquareInput;
        return sceneToSvg(must(make(input, { strings: S_EN, density: 'full' })), {
          mode: 'file',
          theme: 'light',
        });
      };
      expect(svg(scrambled)).toBe(svg(probe));
      expect(svg(nulled)).toBe(svg(probe));
    }
  });

  it('has no North input without the Ascendant, and a South input with no Ascendant mark (the place withheld, or never given)', () => {
    for (const p of [withheld, noPlace]) {
      expect(p.lagna.status).toBe('unavailable');
      const b = vedicBoxesOf(p);
      expect(b.north).toBeNull();
      expect(b.south?.boxes.some((x) => x.ascendant)).toBe(false);
      expect(b.south?.boxes.flatMap((x) => x.grahas)).toHaveLength(9);
    }
  });

  it('gives nothing for a payload whose rashi do not map to twelve signs', () => {
    const short = structuredClone(probe);
    delete short.labels.rashi.meena;
    expect(vedicBoxesOf(short)).toEqual({ north: null, south: null });
    const odd = structuredClone(probe);
    (odd.grahas[0] as { rashi: string }).rashi = 'not-a-sign';
    expect(vedicBoxesOf(odd)).toEqual({ north: null, south: null });
    const lost = structuredClone(probe);
    if (lost.lagna.status === 'ok') lost.lagna.rashi = 'not-a-sign';
    expect(vedicBoxesOf(lost)).toEqual({ north: null, south: null });
  });
});

describe('the builders refuse what they cannot draw', () => {
  it('returns null for the North chart without an Ascendant, and draws the South chart', () => {
    expect(north(boxes(null))).toBeNull();
    expect(south(boxes(null))).not.toBeNull();
  });
  it('returns null unless the input is twelve boxes of the signs 1 to 12 once each, with at most one Ascendant', () => {
    const ok = boxes(1);
    expect(north({ boxes: ok.boxes.slice(1) })).toBeNull();
    expect(south({ boxes: ok.boxes.slice(1) })).toBeNull();
    expect(south({ boxes: [...ok.boxes.slice(1), ok.boxes[1] as VedicBox] })).toBeNull();
    expect(south({ boxes: ok.boxes.map((b) => ({ ...b, sign: 0 })) })).toBeNull();
    expect(south({ boxes: ok.boxes.map((b) => ({ ...b, ascendant: true as const })) })).toBeNull();
  });
});

// ---- keys, layers, terms --------------------------------------------------------------------------------------------------------

describe('keys, layers and terms', () => {
  const KEY =
    /^vedic\.(north|south)\.(box\.\d+(\.(frame|sign|name))?|body\.[a-z]+(\.name|\.degree)?|mark\.asc(\.stroke|\.name)?|mark\.retro\.[a-z]+|frame|background|note\.sign\.\d+)$/;

  it('has unique, stable keys of the documented shapes, the same in every language and with the same scene id', () => {
    for (const [layout, make] of [
      ['north', north],
      ['south', south],
    ] as const) {
      const keys = LANGUAGES.map((l) => {
        const s = must(make(boxes(1), { strings: vedicWords(l).scene, density: 'full' }));
        const k = sceneKeys(s);
        expect(new Set(k).size, `${layout} ${l}`).toBe(k.length);
        for (const key of k) expect(key, key).toMatch(KEY);
        return { k, id: s.id };
      });
      expect(keys[1]).toEqual(keys[0]);
      expect(keys[2]).toEqual(keys[0]);
    }
  });

  it('names the boxes, the grahas and the marks as the status says (probe chart, density full)', () => {
    const n = sceneKeys(must(north(boxes(1), { density: 'full' })));
    for (let h = 1; h <= 12; h++) expect(n).toContain(`vedic.north.box.${h}`);
    for (const g of GRAHAS) expect(n).toContain(`vedic.north.body.${g}`);
    expect(n).toContain('vedic.north.mark.asc');
    expect(n.filter((k) => /\.mark\.retro\./.test(k)).sort()).toEqual(
      ['jupiter', 'mercury', 'venus'].map((g) => `vedic.north.mark.retro.${g}`),
    );
    const s = sceneKeys(must(south(boxes(1), { density: 'full' })));
    for (let sign = 1; sign <= 12; sign++) expect(s).toContain(`vedic.south.box.${sign}`);
    expect(s).toContain('vedic.south.mark.asc');
  });

  it('uses only the layers the status allows: grid, signs, bodies, retrograde, degrees, and angles for the Ascendant mark', () => {
    expect(layerNames(must(north(boxes(1), { density: 'full' })))).toEqual([
      'background',
      'grid',
      'signs',
      'angles',
      'bodies',
      'retrograde',
      'degrees',
    ]);
    expect(layerNames(must(south(boxes(1), { density: 'labelled' })))).toEqual([
      'background',
      'grid',
      'signs',
      'angles',
      'bodies',
      'retrograde',
    ]);
    expect(layerNames(must(south(boxes(null), { density: 'full' })))).toEqual([
      'background',
      'grid',
      'signs',
      'bodies',
      'retrograde',
      'degrees',
    ]);
  });

  it('carries the terms of the closed list on the grahas, the retrograde mark and the Ascendant, and none on boxes or numerals', () => {
    const scene = must(north(boxes(1), { density: 'full' }));
    const byKey = new Map(all(scene).map((n) => [n.key, n.term]));
    expect(byKey.get('vedic.north.body.sun')).toBe('planet:sun');
    expect(byKey.get('vedic.north.body.moon')).toBe('planet:moon');
    expect(byKey.get('vedic.north.body.mercury')).toBe('planet:mercury');
    expect(byKey.get('vedic.north.body.saturn')).toBe('planet:saturn');
    expect(byKey.get('vedic.north.body.rahu')).toBe('point:north-node');
    expect(byKey.get('vedic.north.body.ketu')).toBe('point:south-node');
    expect(byKey.get('vedic.north.mark.asc')).toBe('angle:ascendant');
    expect(byKey.get('vedic.north.mark.retro.venus')).toBe('motion:retrograde');
    expect(byKey.get('vedic.north.box.1')).toBeUndefined();
    expect(byKey.get('vedic.north.box.1.sign')).toBeUndefined();
    const terms = sceneTerms(scene);
    expect(terms.every(isChartTerm)).toBe(true);
    // Seven planets, two nodes, the Ascendant and the retrograde mark: eleven ids.
    expect(new Set(terms)).toEqual(
      new Set([
        'planet:sun',
        'planet:moon',
        'planet:mars',
        'planet:mercury',
        'planet:jupiter',
        'planet:venus',
        'planet:saturn',
        'point:north-node',
        'point:south-node',
        'angle:ascendant',
        'motion:retrograde',
      ]),
    );
  });

  it('links a box with its numeral and its grahas, and a graha with its retrograde mark and its degree, both ways', () => {
    const scene = must(north(boxes(1), { density: 'full' }));
    const links = new Map(all(scene).map((n) => [n.key, n.links ?? []]));
    expect(links.get('vedic.north.box.10')).toEqual(
      expect.arrayContaining([
        'vedic.north.box.10.sign',
        'vedic.north.body.sun',
        'vedic.north.body.venus',
        'vedic.north.body.rahu',
      ]),
    );
    expect(links.get('vedic.north.body.venus')).toEqual(
      expect.arrayContaining([
        'vedic.north.box.10',
        'vedic.north.mark.retro.venus',
        'vedic.north.body.venus.degree',
      ]),
    );
    expect(links.get('vedic.north.mark.retro.venus')).toContain('vedic.north.body.venus');
  });
});

describe('a place-free picture carries nothing of the place', () => {
  // The fail-closed check of the export route (`sceneCarriesPlace`) is extended in phase 2 with this pattern (status 5.2, S5).
  const PLACE = /^vedic\.(north|south)\.(mark\.asc|lagna|house)/;

  it('has no key a place pattern would catch, no angles layer and no Ascendant word in the South picture without the Ascendant', () => {
    const b = vedicBoxesOf(withheld).south as VedicSquareInput;
    for (const density of DENSITIES) {
      const scene = must(south(b, { density }));
      expect(
        sceneKeys(scene).filter((k) => PLACE.test(k)),
        density,
      ).toEqual([]);
      expect(layerNames(scene)).not.toContain('angles');
      expect(layerNames(scene)).not.toContain('houses');
      expect(texts(scene).some((t) => t.text === 'Asc')).toBe(false);
      // Nothing is tinted or struck for an Ascendant: the only line nodes are none.
      expect(all(scene).some((n) => n.type === 'line')).toBe(false);
      expect(sceneTerms(scene)).not.toContain('angle:ascendant');
    }
  });

  it('is the same picture as the South chart of the full payload, but for the Ascendant mark', () => {
    const full = must(south(vedicBoxesOf(probe).south as VedicSquareInput, { density: 'full' }));
    const free = must(south(vedicBoxesOf(withheld).south as VedicSquareInput, { density: 'full' }));
    const strip = (s: Scene) =>
      JSON.stringify(
        s.layers
          .filter((l) => l.name !== 'angles')
          .map((l) => ({ name: l.name, nodes: l.nodes.map(({ links: _l, ...n }) => n) })),
      );
    // The `links` of the box to the mark are the only other difference.
    expect(strip(free).replace(/"links":\[[^\]]*\],?/g, '')).toBe(
      strip(full).replace(/"links":\[[^\]]*\],?/g, ''),
    );
    expect(sceneKeys(full).filter((k) => PLACE.test(k)).length).toBeGreaterThan(0);
  });

  it('carries the Ascendant mark in a South scene that has the Ascendant and in a North scene from the density labelled up', () => {
    for (const density of ['labelled', 'full'] as const) {
      expect(sceneKeys(must(south(boxes(1), { density }))).some((k) => PLACE.test(k))).toBe(true);
      expect(sceneKeys(must(north(boxes(1), { density }))).some((k) => PLACE.test(k))).toBe(true);
    }
    // At `glyphs` neither picture draws the mark. A North scene is place-derived all the same (its boxes are counted from the
    // Ascendant): phase 2 must treat every `vedic.north.` key as carrying the place, and the builder never makes one without it.
    expect(sceneKeys(must(south(boxes(1), { density: 'glyphs' }))).some((k) => PLACE.test(k))).toBe(
      false,
    );
    expect(sceneKeys(must(north(boxes(1), { density: 'glyphs' }))).some((k) => PLACE.test(k))).toBe(
      false,
    );
  });
});

// ---- what is written -----------------------------------------------------------------------------------------------------------

describe('the three densities', () => {
  const words = (s: Scene) => texts(s).map((t) => t.text);

  it('glyphs: the abbreviations only, no numeral, no Asc, no R, no degree', () => {
    for (const make of [north, south]) {
      const s = must(make(boxes(1), { density: 'glyphs' }));
      expect(new Set(words(s))).toEqual(new Set(GRAHAS.map((g) => S_EN.graha[g])));
      expect(layerNames(s)).toEqual(['background', 'grid', 'bodies']);
      expect(s.density).toBe('glyphs');
    }
    expect(must(north(boxes(1), { density: 'glyphs' })).desc).toMatch(
      /^North Indian chart: the twelve houses, each with the grahas in it\./,
    );
    expect(must(south(boxes(1), { density: 'glyphs' })).desc).toMatch(
      /^South Indian chart: the twelve signs in fixed boxes, with the grahas in each\. /,
    );
  });

  it('labelled (the default): adds the sign numerals, the Ascendant mark and R, no degree, no rashi name', () => {
    for (const make of [north, south]) {
      const s = must(make(boxes(1)));
      expect(s.density).toBe('labelled');
      const w = words(s);
      for (let i = 1; i <= 12; i++) expect(w).toContain(String(i));
      expect(w.filter((x) => x === 'Asc')).toHaveLength(1);
      expect(w.filter((x) => x === 'R')).toHaveLength(3);
      expect(w.some((x) => x.includes('°'))).toBe(false);
      expect(w.some((x) => NAMES.includes(x))).toBe(false);
    }
    expect(must(north(boxes(1))).desc).toMatch(
      /^North Indian chart: the twelve houses, each with the number of its sign and the grahas in it\./,
    );
    expect(must(south(boxes(1))).desc).toMatch(/and the Ascendant marked\./);
  });

  it('full: adds the whole degree of each graha, and the rashi name in a South box only', () => {
    const n = words(must(north(boxes(1), { density: 'full' })));
    expect(n.filter((x) => x.includes('°')).sort()).toEqual(
      PROBE_TABLE.map(([, , d]) => `${Math.trunc(d)}°`).sort(),
    );
    expect(n.some((x) => NAMES.includes(x))).toBe(false);
    const s = words(must(south(boxes(1), { density: 'full' })));
    expect(s.filter((x) => NAMES.includes(x))).toEqual(NAMES);
    expect(s.filter((x) => x.includes('°'))).toHaveLength(9);
  });

  it('defaults to the density of the style layout, and the option wins over it', () => {
    const style = {
      ref: 'x@1',
      palette: null,
      glyphs: {},
      layout: { ...DEFAULT_LAYOUT, density: 'glyphs' },
      labels: {},
    };
    expect(must(buildVedicNorthScene(boxes(1), { strings: S_EN, style })).density).toBe('glyphs');
    expect(
      must(buildVedicNorthScene(boxes(1), { strings: S_EN, style, density: 'full' })).density,
    ).toBe('full');
  });

  it('truncates the degree, never rounds it: 29.99 reads 29, 0.99 reads 0, and the exact 7.1001 reads 7', () => {
    const put: [string, number, number, boolean][] = [
      ['sun', 1, 29.99, false],
      ['moon', 2, 0.99, false],
      ['mars', 3, 7.1001, false],
      ['mercury', 4, 29.999999, false],
    ];
    for (const make of [north, south]) {
      const s = must(make(boxes(1, put), { density: 'full' }));
      expect(
        texts(s)
          .filter((t) => t.key.endsWith('.degree'))
          .map((t) => t.text),
      ).toEqual(['29°', '0°', '7°', '29°']);
      expect(s.desc).toContain('Su 29° Mesha');
    }
  });
});

describe('the retrograde mark follows the flag of the payload', () => {
  it('draws R after the abbreviation of exactly the grahas flagged retrograde, the nodes included', () => {
    const put: [string, number, number, boolean][] = GRAHAS.map((g, i) => [
      g,
      (i % 12) + 1,
      5,
      g === 'rahu' || g === 'mars',
    ]);
    for (const make of [north, south]) {
      const s = must(make(boxes(1, put)));
      const retro = sceneKeys(s).filter((k) => k.includes('.mark.retro.'));
      expect(retro.map((k) => k.split('.').pop()).sort()).toEqual(['mars', 'rahu']);
      for (const k of retro) {
        const r = textOf(s, k);
        const body = textOf(s, `vedic.${k.split('.')[1]}.body.${k.split('.').pop()}.name`);
        const b = vedicTextBox(body);
        // On the same line as the abbreviation and to the right of it.
        expect(r.y).toBe(body.y);
        expect(r.x).toBeGreaterThanOrEqual(b.x0);
        expect(r.size).toBeLessThan(body.size);
      }
    }
    // The probe: Mercury, Jupiter and Venus are retrograde, the true node is not.
    const keys = sceneKeys(must(north(vedicBoxesOf(probe).north as VedicSquareInput)));
    expect(keys.filter((k) => k.includes('.mark.retro.')).sort()).toEqual([
      'vedic.north.mark.retro.jupiter',
      'vedic.north.mark.retro.mercury',
      'vedic.north.mark.retro.venus',
    ]);
  });
});

describe('the equal houses note', () => {
  it('says the North picture is drawn by sign, under it, and changes no box; South draws no house so it says nothing', () => {
    const plain = must(north(vedicBoxesOf(probe).north as VedicSquareInput));
    const eq = must(north(vedicBoxesOf(equal).north as VedicSquareInput));
    expect(texts(plain).some((t) => t.key.includes('.note.'))).toBe(false);
    expect(plain.height).toBe(640);
    const note = texts(eq).filter((t) => t.key.startsWith('vedic.north.note.sign'));
    expect(note.map((t) => t.text).join(' ')).toBe(S_EN.bySign);
    expect(eq.height).toBeGreaterThan(640);
    expect(note.every((t) => t.y > 620 && t.y < eq.height)).toBe(true);
    // The picture itself is the same: the layers other than the background are equal.
    expect(eq.layers.filter((l) => l.name !== 'background')).toEqual(
      plain.layers.filter((l) => l.name !== 'background'),
    );
    const s = must(south(vedicBoxesOf(equal).south as VedicSquareInput));
    expect(texts(s).some((t) => t.key.includes('.note.'))).toBe(false);
    expect(s.height).toBe(640);
    // A file has no table below it: the note points at none.
    for (const l of LANGUAGES)
      expect(vedicWords(l).scene.bySign).not.toMatch(/table|below|表格|下方|下面/i);
  });
});

describe('the labels of a style (vedic.asc, vedic.retrograde, vedic.graha.<id>)', () => {
  const styleOf = (labels: Record<string, string>, locale = 'en') =>
    resolveChartStyle(
      parseChartStyle({ './labels.yaml': { locales: { en: labels } } }).parts,
      'x@1.0.0',
      locale,
    );
  const words = (s: Scene) => texts(s).map((t) => t.text);

  it('replace the abbreviations and the two marks of the picture, and nothing else', () => {
    const style = styleOf({
      'vedic.graha.sun': 'Sy',
      'vedic.graha.moon': 'Ch',
      'vedic.asc': 'La',
      'vedic.retrograde': '(R)',
    });
    for (const make of [buildVedicNorthScene, buildVedicSouthScene]) {
      const plain = must(make(boxes(1), { strings: S_EN }));
      const mine = must(make(boxes(1), { strings: S_EN, style }));
      const w = words(mine);
      expect(w).toEqual(expect.arrayContaining(['Sy', 'Ch', 'La', '(R)', 'Ma']));
      expect(w).not.toEqual(expect.arrayContaining(['Su']));
      expect(w).not.toContain('Asc');
      expect(w).not.toContain('R');
      // The same keys, the same scene: only the words differ.
      expect(sceneKeys(mine)).toEqual(sceneKeys(plain));
      expect(mine.id).toBe(plain.id);
    }
  });

  it('are read by the vedic family only: withLabels leaves the 八字 and Western words alone, and a 八字 label is not a Vedic one', () => {
    const labels = { 'vedic.asc': 'La', 'vedic.graha.rahu': 'Rh' };
    const bazi = { luck: 'Luck', positions: { year: 'Y', month: 'M', day: 'D', hour: 'H' } };
    expect(withLabels(bazi, 'bazi', labels)).toEqual(bazi);
    const western = { asc: 'Asc', mc: 'MC', retrograde: 'Rx', signs: {} };
    expect(withLabels(western, 'western', labels)).toEqual({
      ...western,
      signs: expect.anything(),
    });
    expect(withLabels(S_EN, 'vedic', { 'bazi.luck': 'x', 'western.asc': 'y' })).toEqual(S_EN);
    const v = withLabels(S_EN, 'vedic', labels);
    expect(v.asc).toBe('La');
    expect(v.graha.rahu).toBe('Rh');
    expect(v.graha.ketu).toBe('Ke');
    expect(v.retrograde).toBe('R');
  });

  it('keep a language a pack lacks on the words of the caller, and refuse a label that is not one plain line', () => {
    const style = styleOf({ 'vedic.asc': 'La' }, 'zh-CN');
    expect(
      words(must(buildVedicNorthScene(boxes(1), { strings: VEDIC_STRINGS_ZH_CN, style }))),
    ).toContain('上升');
    for (const bad of ['a|b', 'a\nb', '\u202eRx', '', 'x'.repeat(41)])
      expect(
        parseChartStyle({ './labels.yaml': { locales: { en: { 'vedic.asc': bad } } } }).problems,
        JSON.stringify(bad),
      ).not.toEqual([]);
    expect(
      parseChartStyle({ './labels.yaml': { locales: { en: { 'vedic.graha.pluto': 'Pl' } } } })
        .problems,
    ).not.toEqual([]);
  });

  it('draws a label inside the outlined set, and a file refuses one outside it (never a box)', () => {
    const outlined = (s: Scene) =>
      sceneToSvg(s, {
        mode: 'file',
        theme: 'light',
        textMode: 'outlines',
        outliner: createOutliner('sc'),
      });
    const ok = must(
      buildVedicNorthScene(boxes(1), {
        strings: S_EN,
        style: styleOf({ 'vedic.graha.sun': 'Sy' }),
      }),
    );
    expect(() => outlined(ok)).not.toThrow();
    const odd = must(
      buildVedicNorthScene(boxes(1), {
        strings: S_EN,
        style: styleOf({ 'vedic.graha.sun': '\u03a9' }),
      }),
    );
    expect(() => outlined(odd)).toThrow(expect.objectContaining({ code: 'OUTLINE_MISSING_GLYPH' }));
    // Live text draws it.
    expect(() => sceneToSvg(odd, { mode: 'file', theme: 'light' })).not.toThrow();
  });
});

describe('the title, the description and the style', () => {
  it('writes the title with the redacted label, and the description with the positions (names and truncated numbers)', () => {
    const s = must(north(boxes(1), { label: 'Person 5D6E7A' }));
    expect(s.title).toBe('Vedic chart, North Indian layout: Person 5D6E7A');
    expect(must(north(boxes(1))).title).toBe('Vedic chart, North Indian layout');
    expect(s.desc).toContain('Su 1° Makara; ');
    expect(s.desc).toContain('Ve 7° Makara R;');
    expect(must(south(boxes(1))).title).toBe('Vedic chart, South Indian layout');
  });

  it('escapes a hostile label in a file, as the other pictures do', () => {
    const hostile = '<script>alert(1)</script> & "x"';
    const svg = sceneToSvg(must(north(boxes(1), { label: hostile })), {
      mode: 'file',
      theme: 'light',
    });
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;script&gt;');
  });

  it('multiplies every line width by the stroke scale of a style and changes no number of the layout', () => {
    const style = {
      ref: 'x@1',
      palette: null,
      glyphs: {},
      layout: { ...DEFAULT_LAYOUT, 'stroke.scale': 2 },
      labels: {},
    };
    const a = must(north(boxes(1)));
    const b = must(buildVedicNorthScene(boxes(1), { strings: S_EN, style }));
    const width = (s: Scene, key: string) =>
      (all(s).find((n) => n.key === key) as { width: number }).width;
    expect(width(b, 'vedic.north.frame')).toBe(width(a, 'vedic.north.frame') * 2);
    expect(width(b, 'vedic.north.box.1.frame')).toBe(3);
    expect(sceneKeys(b)).toEqual(sceneKeys(a));
  });
});

// ---- crowding ----------------------------------------------------------------------------------------------------------------

describe('crowding: no overlap, every label inside its region', () => {
  const nine = (sign: number): [string, number, number, boolean][] =>
    GRAHAS.map((g) => [g, sign, 29.99, true]);
  /** The polygon each node of a scene belongs in, by its key: the sign numeral, the Ascendant mark and the rashi name sit in their own region, the grahas in `grahaRegion`. */
  function regionOf(
    layout: 'north' | 'south',
    key: string,
    grahaRegion: number,
    ascRegion: number,
  ): Pt[] {
    const area = (id: number) =>
      layout === 'north' ? vedicNorthPolygon(id) : rectPoly(vedicSouthRect(id));
    const m = /^vedic\.(?:north|south)\.box\.(\d+)\./.exec(key);
    if (m) return area(Number(m[1]));
    if (key.includes('.mark.asc')) return area(ascRegion);
    return area(grahaRegion);
  }
  function check(
    scene: Scene,
    layout: 'north' | 'south',
    grahaRegion: number,
    ascRegion: number,
    where: string,
  ) {
    const ts = texts(scene);
    for (const t of ts) {
      if (t.key.includes('.note.')) continue;
      const poly = regionOf(layout, t.key, grahaRegion, ascRegion);
      for (const c of corners(t))
        expect(inside(poly, c), `${where}: ${t.key} (${t.text}) inside its region`).toBe(true);
    }
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++) {
        const a = vedicTextBox(ts[i] as TextNode);
        const b = vedicTextBox(ts[j] as TextNode);
        const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
        expect(overlap, `${where}: ${ts[i]?.key} and ${ts[j]?.key}`).toBe(false);
      }
  }

  it('holds all nine grahas, each retrograde, in any of the twelve North regions at every density', () => {
    for (const density of DENSITIES)
      for (let h = 1; h <= 12; h++) {
        // The Ascendant is in sign 1, so house h holds sign h.
        const scene = must(north(boxes(1, nine(h)), { density }));
        expect(
          texts(scene).filter((t) => t.key.includes('.body.') && t.key.endsWith('.name')),
        ).toHaveLength(9);
        check(scene, 'north', h, 1, `north house ${h} ${density}`);
      }
  });

  it('holds all nine grahas in any of the twelve South boxes at every density, with and without the Ascendant', () => {
    for (const density of DENSITIES)
      for (const asc of [1, null])
        for (let sign = 1; sign <= 12; sign++) {
          const scene = must(south(boxes(asc, nine(sign)), { density }));
          expect(
            texts(scene).filter((t) => t.key.includes('.body.') && t.key.endsWith('.name')),
          ).toHaveLength(9);
          check(scene, 'south', sign, 1, `south box ${sign} ${density} asc ${asc}`);
        }
  });

  it('keeps the size when six fit: six in a corner triangle and in a kite stay at the full size of the density', () => {
    const six = (sign: number): [string, number, number, boolean][] =>
      GRAHAS.slice(0, 6).map((g) => [g, sign, 12.5, false]);
    const size = { glyphs: 20, labelled: 17, full: 15 } as const;
    for (const density of DENSITIES)
      for (const h of [1, 2, 3, 4]) {
        const s = must(north(boxes(1, six(h)), { density }));
        const sz = texts(s)
          .filter((t) => t.key.endsWith('.name') && t.key.includes('.body.'))
          .map((t) => t.size);
        expect(new Set(sz), `house ${h} ${density}`).toEqual(new Set([size[density]]));
      }
  });

  it('draws a corner triangle with fewer grahas than a kite: more fit in the kite before the picture steps down', () => {
    const many = (sign: number, n: number): [string, number, number, boolean][] =>
      GRAHAS.slice(0, n).map((g) => [g, sign, 12.5, true]);
    const sizeOf = (sign: number, n: number) =>
      Math.min(
        ...texts(must(north(boxes(1, many(sign, n)), { density: 'full' })))
          .filter((t) => t.key.endsWith('.name') && t.key.includes('.body.'))
          .map((t) => t.size),
      );
    // At the same count the kite never needs a smaller size than the triangle does.
    for (let n = 1; n <= 9; n++) expect(sizeOf(1, n)).toBeGreaterThanOrEqual(sizeOf(2, n));
  });

  it('measures its text with a width at least the real advance of the outlined font, for every word the picture can draw', () => {
    const real = (s: string, size: number, v: OutlineVariant) =>
      [...s].reduce((w, c) => {
        const g =
          v === 'sc'
            ? SC_GLYPHS[c]
            : (TC_GLYPHS[c] ?? (TC_SAME_AS_SC.includes(c) ? SC_GLYPHS[c] : undefined));
        if (!g) throw new Error(`no glyph ${c}`);
        return w + (g[0] / 1000) * size;
      }, 0);
    const wordsOf = (v: VedicStrings) => [
      ...Object.values(v.graha),
      v.asc,
      v.retrograde,
      ...NAMES,
      ...Array.from({ length: 12 }, (_, i) => String(i + 1)),
      ...Array.from({ length: 30 }, (_, i) => `${i}°`),
    ];
    for (const [v, variant] of [
      [VEDIC_STRINGS_EN, 'sc'],
      [VEDIC_STRINGS_ZH_CN, 'sc'],
      [VEDIC_STRINGS_ZH_TW, 'tc'],
    ] as const)
      for (const w of wordsOf(v))
        expect(vedicSpan(w, 10), `${w} ${variant}`).toBeGreaterThanOrEqual(real(w, 10, variant));
  });
});

// ---- the words ---------------------------------------------------------------------------------------------------------------

describe('the strings in three languages', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];
  const shape = (v: unknown): unknown =>
    v !== null && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
      : typeof v;
  it('have the same shape in every language, so no word is missing in one', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const)
      expect(shape(vedicWords(l))).toEqual(shape(vedicWords('en')));
  });

  it('give the nine abbreviations, one Chinese character each, and Traditional forms by the converter', () => {
    expect(Object.values(S_EN.graha)).toEqual([
      'Su',
      'Mo',
      'Ma',
      'Me',
      'Ju',
      'Ve',
      'Sa',
      'Ra',
      'Ke',
    ]);
    expect(Object.values(VEDIC_STRINGS_ZH_CN.graha)).toEqual([
      '日',
      '月',
      '火',
      '水',
      '木',
      '金',
      '土',
      '罗',
      '计',
    ]);
    expect(Object.values(VEDIC_STRINGS_ZH_TW.graha)).toEqual([
      '日',
      '月',
      '火',
      '水',
      '木',
      '金',
      '土',
      '羅',
      '計',
    ]);
    expect([VEDIC_STRINGS_ZH_CN.asc, VEDIC_STRINGS_ZH_CN.retrograde]).toEqual(['上升', '逆']);
    expect([S_EN.asc, S_EN.retrograde]).toEqual(['Asc', 'R']);
    expect(VEDIC_STRINGS_ZH_TW.northTitle).toBe('吠陀命盤，北印度式');
    expect(vedicWords('en').header.kinds['vedic-south']).toBe('Vedic chart, South Indian layout');
    expect(VEDIC_HEADER_EN.approxVedic).toMatch(/Ascendant/);
    expect(VEDIC_HEADER_EN.approxVedic).not.toMatch(/double hour/i);
  });

  it('hold no 会 (the Chinese lint), in either script', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const)
      for (const s of flat(vedicWords(l)))
        for (const c of HUI) expect(s.includes(c), `${l} ${s}`).toBe(false);
  });

  it('say nothing of what a sign, a house, a graha or a mark means (the P2 word scan of the guides, every string)', () => {
    for (const l of LANGUAGES)
      for (const s of flat(vedicWords(l))) expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
  });

  it('use only characters inside the outlined set (吠 of 吠陀 was added by regenerating it with the pinned fonts)', () => {
    for (const l of LANGUAGES) {
      const v: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      expect(
        flat(vedicWords(l)).flatMap((s) => outlineMissing(s, v)),
        l,
      ).toEqual([]);
    }
  });

  it('are the words of the export strings: the same tables, and Traditional Chinese by the converter of export-strings.ts', () => {
    for (const l of LANGUAGES) {
      const E = exportStrings(l);
      expect(E.vedic, l).toEqual(vedicWords(l).scene);
      expect(E.header.kinds['vedic-north'], l).toBe(vedicWords(l).header.kinds['vedic-north']);
      expect(E.header.kinds['vedic-south'], l).toBe(vedicWords(l).header.kinds['vedic-south']);
      expect(E.header.approxVedic, l).toBe(vedicWords(l).header.approxVedic);
      // The shared sentence is a 紫微 one ("double hour"); a Vedic file gets its own.
      expect(E.header.approxVedic, l).not.toBe(E.header.approx);
    }
    expect(exportStrings('zh-TW').header.kinds['vedic-south']).toBe('吠陀命盤，南印度式');
  });

  it('draws the header lines of a Vedic file in the outlined set in every language, the approximate-time line included', () => {
    for (const l of LANGUAGES) {
      const H = exportStrings(l).header;
      const v: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      for (const kind of ['vedic-north', 'vedic-south'] as const) {
        const scene = must(
          (kind === 'vedic-north' ? north : south)(boxes(1), {
            strings: exportStrings(l).vedic,
          }),
        );
        const framed = withHeader(scene, [
          {
            text: H.labelled.replace('{kind}', H.kinds[kind]).replace('{label}', 'Person 5D6E7A'),
            strong: true,
          },
          {
            text: [
              H.asOf.replace('{date}', '2026-11-06'),
              `${H.density}${H.colon}${H.densities.labelled}`,
            ].join(H.sep),
          },
          { text: H.approxVedic },
          { text: H.born.replace('{when}', '1990-01-15 12:00') },
        ]);
        const svg = sceneToSvg(framed, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(v),
        });
        expectClosedSvg(svg, `0 0 ${framed.width} ${framed.height}`, `${l} ${kind}`, true);
      }
    }
  });

  it('draws every character of every scene text inside the outlined set, in three languages, two layouts and three densities', () => {
    for (const l of LANGUAGES) {
      const v: OutlineVariant = l === 'zh-TW' ? 'tc' : 'sc';
      for (const density of DENSITIES)
        for (const make of [north, south]) {
          const equalNote = { ...boxes(1), equalHouses: true };
          const scene = must(make(equalNote, { strings: vedicWords(l).scene, density }));
          for (const t of texts(scene))
            expect(outlineMissing(t.text, v), `${l} ${density} ${t.key}`).toEqual([]);
          // And a file really draws it, as paths.
          const svg = sceneToSvg(scene, {
            mode: 'file',
            theme: 'light',
            textMode: 'outlines',
            outliner: createOutliner(v),
          });
          expectClosedSvg(svg, `0 0 ${scene.width} ${scene.height}`, `${l} ${density}`, true);
        }
    }
  });

  it('keeps the outline data out of the builder: it imports no outlines module', () => {
    for (const f of ['vedic-square.ts', 'vedic-square-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'\.\/outlines/,
      );
  });
});

// ---- the files ---------------------------------------------------------------------------------------------------------------

describe('the files are closed SVG, the same bytes twice', () => {
  it('stays inside the closed vocabulary in every theme, density and layout', () => {
    for (const theme of THEMES)
      for (const density of DENSITIES)
        for (const make of [north, south]) {
          const scene = must(make({ ...boxes(1), equalHouses: true }, { density }));
          expectClosedSvg(
            sceneToSvg(scene, { mode: 'file', theme }),
            `0 0 ${scene.width} ${scene.height}`,
            `${theme} ${density}`,
          );
        }
  });
});

describe('golden files', () => {
  const header = (scene: Scene): Scene => {
    // The lines `headerLines` of the export route writes for a Vedic kind, with the words of `exportStrings`.
    const H = exportStrings('en').header;
    const kind = H.kinds['vedic-north'];
    const pair = (k: string, v: string) => `${k}${H.colon}${v}`;
    return withFooter(
      withHeader(scene, [
        { text: `${kind}${H.colon}Person 5D6E7A`, strong: true },
        {
          text: [
            H.asOf.replace('{date}', '2026-11-06'),
            pair(H.density, H.densities.labelled),
          ].join(H.sep),
        },
        { text: H.approxVedic },
        { text: H.born.replace('{when}', '1990-01-15 12:00') },
      ]),
      'style default',
    );
  };
  const rotated = () => {
    const p = structuredClone(probe);
    if (p.lagna.status === 'ok') p.lagna.rashi = 'karka';
    return p;
  };
  /** The nine grahas of a corner triangle and a kite, made up (no chart): a crowded picture. */
  const crowded = (): VedicSquareInput => {
    const six: [string, number, number, boolean][] = [
      ['sun', 2, 3.2, false],
      ['moon', 2, 28.9, false],
      ['mars', 2, 12.5, true],
      ['mercury', 2, 29.99, true],
      ['jupiter', 2, 0.5, false],
      ['venus', 2, 17, false],
      ['saturn', 4, 8, true],
      ['rahu', 4, 21, true],
      ['ketu', 4, 21, false],
    ];
    return boxes(1, six);
  };
  const COMPUTED = 'computed, not a published value';
  const cases: [name: string, made: string, make: () => Scene][] = [
    ['vedic-north', COMPUTED, () => must(north(vedicBoxesOf(probe).north as VedicSquareInput))],
    ['vedic-south', COMPUTED, () => must(south(vedicBoxesOf(probe).south as VedicSquareInput))],
    [
      'vedic-north-rotated-karka',
      `the probe with the Ascendant moved to Karka by hand, ${COMPUTED}`,
      () => must(north(vedicBoxesOf(rotated()).north as VedicSquareInput)),
    ],
    ['vedic-north-crowded', 'made up, no chart', () => must(north(crowded(), { density: 'full' }))],
    [
      'vedic-south-no-lagna',
      COMPUTED,
      () => must(south(vedicBoxesOf(withheld).south as VedicSquareInput)),
    ],
    [
      'vedic-north-equal',
      COMPUTED,
      () => must(north(vedicBoxesOf(equal).north as VedicSquareInput)),
    ],
  ];
  // Every chart here but the crowded one is from the scripted probe ephemeris; the crowded one is made up.
  for (const [name, made, make] of cases)
    for (const theme of name === 'vedic-north' || name === 'vedic-south'
      ? THEMES
      : (['light'] as const))
      it(`${name} in the ${theme} theme (${made}) is the golden file, byte for byte, twice`, async () => {
        const svg = sceneToSvg(make(), { mode: 'file', theme });
        await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
        expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg);
        const s = make();
        expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, name);
      });

  const outlinedCases: [string, 'en' | 'zh-CN' | 'zh-TW', () => Scene][] = [
    [
      'vedic-north-zh-CN',
      'zh-CN',
      () =>
        must(
          north(vedicBoxesOf(probe).north as VedicSquareInput, {
            strings: exportStrings('zh-CN').vedic,
          }),
        ),
    ],
    [
      'vedic-north-zh-TW',
      'zh-TW',
      () =>
        must(
          north(vedicBoxesOf(probe).north as VedicSquareInput, {
            strings: exportStrings('zh-TW').vedic,
          }),
        ),
    ],
    [
      'vedic-south-en',
      'en',
      () =>
        must(
          south(vedicBoxesOf(probe).south as VedicSquareInput, {
            strings: exportStrings('en').vedic,
            density: 'full',
          }),
        ),
    ],
  ];
  for (const [name, language, make] of outlinedCases)
    it(`${name} outlined in the light theme (computed, not a published value) is the golden file, byte for byte, twice`, async () => {
      const v: OutlineVariant = language === 'zh-TW' ? 'tc' : 'sc';
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(v),
        });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.light.outlined.svg`));
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, name, true);
    });

  it('vedic-north-header with the approximate-time line (computed, not a published value; the lines of the export route) is the golden file, byte for byte, twice', async () => {
    const make = () => header(must(north(vedicBoxesOf(probe).north as VedicSquareInput)));
    const svg = sceneToSvg(make(), { mode: 'file', theme: 'light' });
    await expect(svg).toMatchFileSnapshot(join(GOLDEN, 'vedic-north-header.light.svg'));
    expect(sceneToSvg(make(), { mode: 'file', theme: 'light' })).toBe(svg);
    expect(svg).toContain('Birth time approximate: the Ascendant, the houses');
    expectClosedSvg(svg, `0 0 ${make().width} ${make().height}`, 'header');
  });
});

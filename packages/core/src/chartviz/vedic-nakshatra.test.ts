// The Vedic nakshatra picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.3), pure scene tests on the probe chart of mm-5a-status.md 7.4
// (1990-01-15 06:30 UT at Ayodhya, Lahiri, on the scripted ephemeris of `vedic-test-util.ts`; `computed, not a published value`).
// Phase 1 of the build: what needs a closed list that the wiring edits (the `vedic:*` terms of `terms.ts`, the kind row, the export strings,
// `sceneCarriesPlace`) is tested in the wiring; here the ids are checked against the lists this module exports.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import type { ProviderOptions } from '../providers/types.js';
import { type VedicPayload, vedicFacts } from '../providers/vedic.js';
import { cellOf } from '../providers/vedic-kernel.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from '../providers/vedic-test-util.js';
import { stripPhones } from '../redaction/index.js';
import { withHeader } from './header.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import { SC_GLYPHS } from './outlines/sc.generated.js';
import {
  type Density,
  type PathNode,
  type Scene,
  type SceneNode,
  TERM_ID,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import {
  buildVedicNakshatraInputScene,
  buildVedicNakshatraScene,
  NAKSHATRA_FRAME,
  NAKSHATRA_MIN_GAP,
  NAKSHATRA_PADA,
  NAKSHATRA_PART,
  nakshatraPoint,
  VEDIC_NAKSHATRA_GRAHA_TERMS,
  VEDIC_NAKSHATRA_MARKS,
  VEDIC_NAKSHATRA_TERMS,
  type VedicNakshatraInput,
  vedicNakshatraOf,
  vedicNakshatraRows,
} from './vedic-nakshatra.js';
import {
  VEDIC_NAKSHATRA_STRINGS_EN as EN,
  VEDIC_NAKSHATRA_HEADER_EN,
  VEDIC_NAKSHATRA_HEADER_ZH_TW,
  vedicNakshatraHeaderWords,
  vedicNakshatraWords,
  VEDIC_NAKSHATRA_STRINGS_ZH_CN as ZH,
  VEDIC_NAKSHATRA_STRINGS_ZH_TW as ZH_TW,
} from './vedic-nakshatra-strings.js';
import { vedicTextBox } from './vedic-square.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const RECORDED = join(
  import.meta.dirname,
  '../../../../fixtures/providers/golden/vedic-blocks-off',
);
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const { cx, cy, rOut, rIn } = NAKSHATRA_FRAME;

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
beforeAll(() => {
  probe = facts();
});

/** The probe's nine rows: part number, pada and the lord of the part (hand-listed from `vedic.test.ts`: computed, not a published value). */
const PROBE: Readonly<Record<string, readonly [number, string, number, string]>> = {
  sun: [21, 'Uttara Ashadha', 2, 'Sun'],
  moon: [11, 'Purva Phalguni', 3, 'Venus'],
  mars: [18, 'Jyeshtha', 3, 'Mercury'],
  mercury: [20, 'Purva Ashadha', 2, 'Venus'],
  jupiter: [6, 'Ardra', 1, 'Rahu'],
  venus: [21, 'Uttara Ashadha', 4, 'Sun'],
  saturn: [20, 'Purva Ashadha', 4, 'Venus'],
  rahu: [22, 'Shravana', 4, 'Moon'],
  ketu: [9, 'Ashlesha', 2, 'Mercury'],
};

const must = (s: Scene | null): Scene => {
  if (!s) throw new Error('no scene');
  return s;
};
const build = (p: VedicPayload, o: { density?: Density; language?: string; label?: string } = {}) =>
  must(buildVedicNakshatraScene(p, o));
const inputOf = (p: VedicPayload): Extract<VedicNakshatraInput, { status: 'ok' }> => {
  const i = vedicNakshatraOf(p);
  if (i?.status !== 'ok') throw new Error('no ring');
  return i;
};
const all = (s: Pick<Scene, 'layers'>): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const has = (s: Scene, key: string) => all(s).some((n) => n.key === key);
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
/** The place pattern of the export route's fail-closed scan, copied from `apps/server/src/context/charts-export-scene.ts` (PLACE_KEY): core cannot import the server. */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;
const carriesPlace = (s: Scene): boolean =>
  s.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  all(s).some((n) => PLACE_KEY.test(n.key));

/** Degrees clockwise from the top, as the picture counts the zodiac, of a point of the drawing. */
const bearingOf = (x: number, y: number): number => {
  const b = (Math.atan2(x - cx, cy - y) * 180) / Math.PI;
  return b < 0 ? b + 360 : b;
};
const radiusOf = (x: number, y: number): number => Math.hypot(x - cx, y - cy);
/** The circular distance of two bearings. */
const apart = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};
/** The four corners of a part from its path data: the outer start and end, the inner end and start (bearings). */
function cornersOf(
  s: Scene,
  i: number,
): { from: number; to: number; outer: number; inner: number } {
  const n = node(s, `vedic.nakshatra.part.${i}.frame`) as PathNode;
  const v = (n.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number) as number[];
  // M x y  A rx ry 0 0 1 x y  L x y  A rx ry 0 0 0 x y  Z
  const at = (k: number) => [v[k] as number, v[k + 1] as number] as const;
  const [a, b] = [at(0), at(7)];
  const [c, d] = [at(9), at(16)];
  return {
    from: bearingOf(...a),
    to: bearingOf(...b),
    outer: radiusOf(...a),
    inner: radiusOf(...d),
    // the inner corners must sit on the same two spokes as the outer ones
    ...(apart(bearingOf(...c), bearingOf(...b)) < 0.05 &&
    apart(bearingOf(...d), bearingOf(...a)) < 0.05
      ? {}
      : { outer: Number.NaN }),
  };
}

/** The probe with the longitudes, keys and padas of the given grahas replaced (the kernel's own `cellOf` makes them agree). */
function moved(p: VedicPayload, lons: Readonly<Record<string, number>>): VedicPayload {
  const q = structuredClone(p);
  const keys = Object.keys(q.labels.nakshatra);
  for (const g of q.grahas) {
    const lon = lons[g.body];
    if (lon === undefined) continue;
    const c = cellOf(lon);
    g.longitude = lon;
    g.nakshatra = keys[c.nakshatra] as string;
    g.pada = c.pada;
  }
  return q;
}

// ---- the adapter and the rows --------------------------------------------------------------------------------------------------

describe('vedicNakshatraOf and vedicNakshatraRows: the payload as the picture reads it', () => {
  it('reads the nine grahas of the probe: the part by the position of the key in labels.nakshatra, the pada, the names and the lord’s name', () => {
    const i = inputOf(probe);
    expect(i.names).toHaveLength(27);
    expect(i.names.slice(0, 3)).toEqual(['Ashvini', 'Bharani', 'Krittika']);
    expect(i.names[26]).toBe('Revati');
    expect(i.grahas.map((g) => g.body)).toEqual(Object.keys(PROBE));
    for (const g of i.grahas) {
      const [index, name, pada, lord] = PROBE[g.body] as readonly [number, string, number, string];
      expect([g.index, g.name, g.pada, g.lord], g.body).toEqual([index, name, pada, lord]);
      expect(g.longitude).toBe(probe.grahas.find((x) => x.body === g.body)?.longitude);
      expect(Math.floor(g.longitude / (40 / 3)) + 1, g.body).toBe(index);
    }
    expect(i.missing).toEqual([]);
  });

  it('gives the table twin one row for each of the nine grahas in the payload’s order, the Moon’s row told by `moon`, one number in each cell', () => {
    const rows = vedicNakshatraRows(inputOf(probe));
    expect(rows.map((r) => r.body)).toEqual(Object.keys(PROBE));
    expect(rows.filter((r) => r.moon).map((r) => r.body)).toEqual(['moon']);
    const moon = rows.find((r) => r.moon);
    expect(moon).toMatchObject({
      drawn: true,
      index: 11,
      name: 'Purva Phalguni',
      pada: 3,
      lord: 'Venus',
      longitude: 140.90938,
    });
    for (const r of rows) {
      expect(r.drawn).toBe(true);
      expect(Number.isInteger(r.index)).toBe(true);
      expect(Number.isInteger(r.pada)).toBe(true);
      expect(typeof r.longitude).toBe('number');
    }
  });

  it('is null for a payload with no grahas, and the typed state (no rows) for a payload without the 27 names', () => {
    expect(vedicNakshatraOf(null as unknown as VedicPayload)).toBeNull();
    expect(vedicNakshatraOf({ ...probe, grahas: [] })).toBeNull();
    expect(buildVedicNakshatraScene({ ...probe, grahas: [] })).toBeNull();
    const old = structuredClone(probe);
    old.labels.nakshatra = { 'purva-phalguni': 'Purva Phalguni' };
    expect(vedicNakshatraOf(old)).toEqual({ status: 'names_missing' });
    expect(vedicNakshatraRows({ status: 'names_missing' })).toEqual([]);
  });

  it('says so when a graha has no usable position: absent, not a number, out of range, a key of no part, a pada of no part; the others are drawn', () => {
    const p = structuredClone(probe);
    p.grahas = p.grahas.filter((g) => g.body !== 'rahu');
    (p.grahas.find((g) => g.body === 'ketu') as { longitude: number }).longitude = Number.NaN;
    (p.grahas.find((g) => g.body === 'mars') as { nakshatra: string }).nakshatra = 'not-a-part';
    (p.grahas.find((g) => g.body === 'saturn') as { longitude: number }).longitude = 361;
    (p.grahas.find((g) => g.body === 'venus') as { pada: number }).pada = 5;
    const i = inputOf(p);
    expect(i.grahas.map((g) => g.body)).toEqual(['sun', 'moon', 'mercury', 'jupiter']);
    expect(i.missing).toEqual(['mars', 'venus', 'saturn', 'rahu', 'ketu']);
    const rows = vedicNakshatraRows(i);
    expect(rows).toHaveLength(9);
    expect(rows.filter((r) => !r.drawn).map((r) => r.body)).toEqual(i.missing);
    expect(rows.find((r) => r.body === 'rahu')).toEqual({
      body: 'rahu',
      drawn: false,
      longitude: null,
      index: null,
      name: null,
      pada: null,
      lord: null,
      moon: false,
    });
    const s = build(p);
    for (const b of i.missing) expect(has(s, `vedic.nakshatra.body.${b}`)).toBe(false);
    for (const b of ['sun', 'moon', 'mercury', 'jupiter'])
      expect(has(s, `vedic.nakshatra.body.${b}`)).toBe(true);
    expect(texts(s).find((t) => t.key === 'vedic.nakshatra.note.missing.0')?.text).toBe(
      'Not placed: Ma, Ve, Sa, Ra, Ke',
    );
    expect(s.desc).toContain('Not placed: Mars, Venus, Saturn, Rahu, Ketu.');
    // said at every density, the glyphs one included
    expect(has(build(p, { density: 'glyphs' }), 'vedic.nakshatra.note.missing.0')).toBe(true);
    expect(has(build(probe), 'vedic.nakshatra.note.missing.0')).toBe(false);
  });

  it('names a lord by the payload’s labels, and by the key when the labels have none', () => {
    const bare = structuredClone(probe);
    bare.labels.lord = {};
    expect(inputOf(bare).grahas[0]?.lord).toBe('sun');
    expect(inputOf(probe).grahas[0]?.lord).toBe('Sun');
  });

  it('reads no place: no Ascendant, house, dignity, panchang, dasha or block is touched, and `labels.lord` is never enumerated', () => {
    const poisoned = structuredClone(probe);
    const boom = (k: string) => ({
      get() {
        throw new Error(`the nakshatra picture read ${k}`);
      },
    });
    for (const k of [
      'lagna',
      'houses',
      'dasha',
      'panchang',
      'vargas',
      'ashtakavarga',
      'rule_held',
      'options',
      'library',
      'pack',
    ])
      Object.defineProperty(poisoned, k, boom(k));
    for (const g of poisoned.grahas)
      for (const k of ['house', 'dignity', 'rashi', 'degree', 'retrograde'])
        Object.defineProperty(g, k, boom(`graha.${k}`));
    const seen: string[] = [];
    const lord = new Proxy(probe.labels.lord, {
      ownKeys() {
        throw new Error('labels.lord was enumerated');
      },
      get(t, k) {
        if (typeof k === 'string') seen.push(k);
        return Reflect.get(t, k);
      },
      getOwnPropertyDescriptor(t, k) {
        if (typeof k === 'string') seen.push(k);
        return Reflect.getOwnPropertyDescriptor(t, k);
      },
    });
    poisoned.labels = new Proxy(probe.labels, {
      get(t, k) {
        if (k === 'nakshatra') return Reflect.get(t, k);
        if (k === 'lord') return lord;
        throw new Error(`the nakshatra picture read labels.${String(k)}`);
      },
    });
    for (const density of DENSITIES) {
      const s = buildVedicNakshatraScene(poisoned, { density });
      expect(s?.layers.length).toBeGreaterThan(0);
    }
    expect(new Set(seen)).toEqual(new Set(probe.grahas.map((g) => g.nakshatra_lord)));
  });

  it('is the same scene with the place, without it and with it withheld: the nine longitudes are place-free', () => {
    const base = JSON.stringify(build(facts(), { density: 'full' }));
    expect(JSON.stringify(build(facts({}, true), { density: 'full' }))).toBe(base);
    expect(JSON.stringify(build(facts({ withhold_place: true }), { density: 'full' }))).toBe(base);
    // and the rows are the same too
    expect(vedicNakshatraRows(inputOf(facts({}, true)))).toEqual(
      vedicNakshatraRows(inputOf(probe)),
    );
  });
});

// ---- the geometry --------------------------------------------------------------------------------------------------------------

describe('the ring: 27 equal parts from 0 degrees at the top, clockwise', () => {
  it('has 27 parts of 13 degrees 20 minutes, each starting where the last ended, from the top (exact to the rounding of a coordinate)', () => {
    expect(NAKSHATRA_PART).toBeCloseTo(13 + 1 / 3, 12);
    expect(NAKSHATRA_PADA).toBeCloseTo(3 + 1 / 3, 12);
    const s = build(probe);
    for (let i = 1; i <= 27; i++) {
      const c = cornersOf(s, i);
      expect(apart(c.from, (i - 1) * NAKSHATRA_PART), `part ${i} from`).toBeLessThan(0.02);
      expect(apart(c.to, i * NAKSHATRA_PART), `part ${i} to`).toBeLessThan(0.02);
      expect(c.outer).toBeCloseTo(rOut, 1);
      expect(c.inner).toBeCloseTo(rIn, 1);
    }
    // part 1 begins at the top (0 degrees) and part 27 ends there; the parts go clockwise: part 2 starts to the right of the top
    expect(apart(cornersOf(s, 1).from, 0)).toBeLessThan(0.02);
    expect(apart(cornersOf(s, 27).to, 0)).toBeLessThan(0.02);
    const p = nakshatraPoint(NAKSHATRA_PART, rOut);
    expect(p.x).toBeGreaterThan(cx);
    expect(p.y).toBeLessThan(cy);
  });

  it('puts each of ten longitudes in its part, at its own bearing, with its pada: 0, 3.3333, 3.3334, 13.3333, 13.3334, 120, the Moon of the probe, 346.6666, 346.6667 and 359.99', () => {
    // [longitude, part, pada]: hand-listed from the width 40/3 of a part and 10/3 of a pada
    const cases: readonly (readonly [number, number, number])[] = [
      [0, 1, 1],
      [3.3333, 1, 1],
      [3.3334, 1, 2],
      [13.3333, 1, 4],
      [13.3334, 2, 1],
      [120, 10, 1],
      [140.90938, 11, 3],
      [346.6666, 26, 4],
      [346.6667, 27, 1],
      [359.99, 27, 4],
    ];
    for (const [lon, part, pada] of cases) {
      const c = cellOf(lon);
      expect([c.nakshatra + 1, c.pada], `kernel ${lon}`).toEqual([part, pada]);
      for (const density of ['labelled', 'full'] as const) {
        const s = build(moved(probe, { sun: lon }), { density });
        // the mark: its dot on the rim at the longitude, the leader from it, the title naming the part and the pada
        const dot = node(s, 'vedic.nakshatra.body.sun.dot');
        if (dot.type !== 'circle') throw new Error('no dot');
        expect(apart(bearingOf(dot.cx, dot.cy), lon), `${lon} dot`).toBeLessThan(0.02);
        expect(radiusOf(dot.cx, dot.cy)).toBeCloseTo(rOut, 1);
        const g = node(s, 'vedic.nakshatra.body.sun');
        expect(g.title).toMatch(new RegExp(`^Sun: ${part}, .+, Pada ${pada}$`));
        // the part that holds the dot, by the corners of the drawn parts (a dot on a boundary is on both neighbours, to the rounding of a coordinate)
        const holders = Array.from({ length: 27 }, (_, k) => k + 1).filter((i) => {
          const d = ((((lon - cornersOf(s, i).from + 540) % 360) + 360) % 360) - 180;
          return d >= -0.02 && d <= NAKSHATRA_PART + 0.02;
        });
        expect(holders).toContain(part);
        // the pada is told by the ticks of the part (at `full`): the longitude lies between the tick before and the tick after
        if (density === 'full') {
          const ticks = [1, 2, 3].map((k) => {
            const t = node(s, `vedic.nakshatra.pada.${part}.${k}`);
            if (t.type !== 'line') throw new Error('no tick');
            return bearingOf(t.x1, t.y1);
          });
          for (const [k, b] of ticks.entries())
            expect(apart(b, (part - 1) * NAKSHATRA_PART + (k + 1) * NAKSHATRA_PADA)).toBeLessThan(
              0.02,
            );
          const from = (part - 1) * NAKSHATRA_PART;
          const lower = [from, ...ticks.map((_, k) => from + (k + 1) * NAKSHATRA_PADA)];
          // pada n begins at `lower[n - 1]`: the longitude is at or after it, and before the next
          expect(lon + 1e-9).toBeGreaterThanOrEqual(lower[pada - 1] as number);
          if (pada < 4) expect(lon).toBeLessThan(lower[pada] as number);
          expect((node(s, 'vedic.nakshatra.body.sun.pada') as TextNode).text).toBe(String(pada));
        }
      }
    }
  });

  it('draws the probe’s nine marks in the parts the table gives, at their own longitudes, and the 27 part numbers in order', () => {
    const s = build(probe, { density: 'full' });
    for (const g of probe.grahas) {
      const [part, , pada] = PROBE[g.body] as readonly [number, string, number, string];
      const dot = node(s, `vedic.nakshatra.body.${g.body}.dot`);
      if (dot.type !== 'circle') throw new Error('no dot');
      expect(apart(bearingOf(dot.cx, dot.cy), g.longitude), g.body).toBeLessThan(0.02);
      const c = cornersOf(s, part);
      const w = (((g.longitude - c.from) % 360) + 360) % 360;
      expect(w, g.body).toBeLessThan(NAKSHATRA_PART);
      expect((node(s, `vedic.nakshatra.body.${g.body}.pada`) as TextNode).text).toBe(String(pada));
      expect(node(s, `vedic.nakshatra.part.${part}`).links).toContain(
        `vedic.nakshatra.body.${g.body}`,
      );
    }
    expect(
      Array.from(
        { length: 27 },
        (_, k) => (node(s, `vedic.nakshatra.part.${k + 1}.index`) as TextNode).text,
      ),
    ).toEqual(Array.from({ length: 27 }, (_, k) => String(k + 1)));
    expect(
      Array.from(
        { length: 27 },
        (_, k) => (node(s, `vedic.nakshatra.part.${k + 1}.name`) as TextNode).text,
      ),
    ).toEqual(inputOf(probe).names);
  });

  it('draws the density as the brief says: the numbers at glyphs, the names from labelled, the pada ticks, the pada numbers and the lords’ names at full', () => {
    const g = build(probe, { density: 'glyphs' });
    const l = build(probe, { density: 'labelled' });
    const f = build(probe, { density: 'full' });
    const count = (s: Scene, re: RegExp) => all(s).filter((n) => re.test(n.key)).length;
    expect([g, l, f].map((s) => count(s, /^vedic\.nakshatra\.part\.\d+\.index$/))).toEqual([
      27, 27, 27,
    ]);
    expect([g, l, f].map((s) => count(s, /^vedic\.nakshatra\.part\.\d+\.name$/))).toEqual([
      0, 27, 27,
    ]);
    expect([g, l, f].map((s) => count(s, /^vedic\.nakshatra\.pada\.\d+\.\d$/))).toEqual([0, 0, 81]);
    expect([g, l, f].map((s) => count(s, /^vedic\.nakshatra\.body\.\w+\.pada$/))).toEqual([
      0, 0, 9,
    ]);
    // the lord's name: in the parts that hold a graha only (the payload cannot give the lord of an empty part), as the payload's own lord
    const lords = all(f).filter((n): n is TextNode => n.type === 'text' && n.key.endsWith('.lord'));
    expect(lords.map((n) => n.key).sort()).toEqual(
      [...new Set(Object.values(PROBE).map((v) => v[0]))]
        .map((i) => `vedic.nakshatra.part.${i}.lord`)
        .sort(),
    );
    expect((node(f, 'vedic.nakshatra.part.11.lord') as TextNode).text).toBe('Lord: Venus');
    expect(count(l, /\.lord$/)).toBe(0);
    // every density has the nine marks, the Moon's outline and the note that says where 0 degrees is
    for (const s of [g, l, f]) {
      expect(count(s, /^vedic\.nakshatra\.body\.\w+$/)).toBe(9);
      expect(has(s, 'vedic.nakshatra.moon.outline')).toBe(true);
      expect(texts(s).find((t) => t.key === 'vedic.nakshatra.note.zero.0')?.text).toBe(EN.zero);
    }
    expect(has(g, 'vedic.nakshatra.note.size.0')).toBe(false);
    expect(texts(l).find((t) => t.key === 'vedic.nakshatra.note.size.0')?.text).toBe(EN.partSize);
    expect(texts(f).find((t) => t.key === 'vedic.nakshatra.note.pada.0')?.text).toBe(EN.padaSize);
    expect(has(l, 'vedic.nakshatra.note.pada.0')).toBe(false);
  });

  it('fits every name along its spoke: the 27 names of the pack at 11 and the lords’ lines at 9.5, by the real advances of the outlined fonts', () => {
    const adv = (
      s: string,
      size: number,
      table: Readonly<Record<string, readonly [number, string]>>,
    ) => [...s].reduce((t, c) => t + ((table[c]?.[0] ?? 1000) * size) / 1000, 0);
    // from the start of a name (220 from the centre) to the number at the inner end (95, 12 high: its box reaches 103), with 8 to spare
    const room = 220 - (95 + 8) - 8;
    for (const n of inputOf(probe).names) {
      expect(adv(n, 11, SC_GLYPHS), n).toBeLessThanOrEqual(room);
    }
    for (const [lang, word] of [
      ['en', EN],
      ['zh-CN', ZH],
    ] as const)
      for (const lord of ['Mercury', 'Jupiter', 'Saturn', 'Bhramari', 'Dhanya'])
        expect(
          adv(`${word.lordWord}${word.colon}${lord}`, 9.5, SC_GLYPHS),
          `${lang} ${lord}`,
        ).toBeLessThanOrEqual(room);
  });
});

// ---- the Moon ------------------------------------------------------------------------------------------------------------------

describe('the Moon’s part is told by a heavier outline and the word, never by hue', () => {
  it('outlines the part of the Moon with the heavy stroke over the same shape, and no other part', () => {
    for (const density of DENSITIES) {
      const s = build(probe, { density });
      const o = node(s, 'vedic.nakshatra.moon.outline') as PathNode;
      const f = node(s, 'vedic.nakshatra.part.11.frame') as PathNode;
      expect(o).toMatchObject({ type: 'path', d: f.d, tone: 'ink', width: 3, role: 'mark' });
      expect(o.fill).toBeUndefined();
      expect(o.label).toBe('Moon');
      expect(all(s).filter((n) => n.key.includes('.outline'))).toHaveLength(1);
      // heavier than every frame
      const widths = all(s)
        .filter((n): n is PathNode => n.type === 'path' && n.key.endsWith('.frame'))
        .map((n) => n.width ?? 0);
      expect(Math.max(...widths)).toBeLessThan(3);
      // and linked both ways with the part and the mark of the Moon
      expect(node(s, 'vedic.nakshatra.part.11').links).toContain('vedic.nakshatra.moon.outline');
    }
    const other = moved(probe, { moon: 200 });
    expect((node(build(other), 'vedic.nakshatra.moon.outline') as PathNode).d).toBe(
      (node(build(other), 'vedic.nakshatra.part.16.frame') as PathNode).d,
    );
  });

  it('names the Moon’s nakshatra and pada by the word in the description, the tooltip and the table row, and writes no caption of a "birth star"', () => {
    const s = build(probe);
    expect(s.desc).toContain('Moon: 11, Purva Phalguni, Pada 3');
    expect(node(s, 'vedic.nakshatra.body.moon').title).toBe('Moon: 11, Purva Phalguni, Pada 3');
    expect(vedicNakshatraRows(inputOf(probe)).find((r) => r.moon)).toMatchObject({
      name: 'Purva Phalguni',
      pada: 3,
    });
    // no Moon outline when the Moon has no position
    const noMoon = structuredClone(probe);
    noMoon.grahas = noMoon.grahas.filter((g) => g.body !== 'moon');
    expect(has(build(noMoon), 'vedic.nakshatra.moon.outline')).toBe(false);
  });
});

// ---- the typed states ----------------------------------------------------------------------------------------------------------

describe('a payload without the 27 names draws one frame with one sentence, never a ring with unnamed parts', () => {
  const recorded = (name: string): VedicPayload =>
    JSON.parse(readFileSync(join(RECORDED, name), 'utf8')) as VedicPayload;

  it('holds the 27 names in the order of the circle in the payload of today', () => {
    const keys = Object.keys(probe.labels.nakshatra);
    expect(keys).toHaveLength(27);
    expect(keys[0]).toBe('ashvini');
    expect(keys[26]).toBe('revati');
    expect(vedicNakshatraOf(probe)?.status).toBe('ok');
  });

  it('draws the typed state for the recorded snapshots stored before the round R-5a2 (7 and 8 names), in every density and language, and prints nothing from the partial list', () => {
    for (const file of ['probe.payload.txt', 'probe-no-place.payload.txt']) {
      const p = recorded(file);
      const n = Object.keys(p.labels.nakshatra).length;
      expect(n, file).toBeLessThan(27);
      expect(vedicNakshatraOf(p)).toEqual({ status: 'names_missing' });
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW']) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          const W = vedicNakshatraWords(language);
          // one frame, one sentence (wrapped), nothing else
          expect(
            all(s)
              .filter((x) => x.key !== 'vedic.nakshatra.background')
              .map((x) => x.key.replace(/\d+$/, 'N')),
            file,
          ).toEqual([
            'vedic.nakshatra.state.frame',
            ...texts(s).map(() => 'vedic.nakshatra.state.text.N'),
          ]);
          expect(texts(s).length).toBeGreaterThan(0);
          expect(
            texts(s)
              .map((t) => t.text)
              .join(language === 'en' ? ' ' : ''),
          ).toBe(W.unnamed);
          expect(s.desc).toBe(W.unnamed);
          expect(s.title).toBe(`${W.title}: Person 5D6E7A`);
          expect(s.layers.map((l) => l.name)).toEqual(['background']);
          // nothing of the partial list: no name, no key, no count, no graha
          const written = [
            s.title,
            s.desc,
            ...all(s).flatMap((x) => [x.label, x.title, x.type === 'text' ? x.text : undefined]),
          ]
            .filter(Boolean)
            .join(' ');
          for (const name of Object.values(p.labels.nakshatra)) expect(written).not.toContain(name);
          for (const key of Object.keys(p.labels.nakshatra)) expect(written).not.toContain(key);
          expect(
            written
              .match(/\d+/g)
              ?.filter((d) => d !== '27' && d !== '5' && d !== '6' && d !== '7' && d !== 'D') ?? [],
          ).toEqual([]);
          expect(carriesPlace(s)).toBe(false);
        }
    }
  });

  it('refuses a list that is not exactly 27 names of text: 26, 28, an empty name, a name that is not text', () => {
    const base = Object.entries(probe.labels.nakshatra);
    const variants: Record<string, string>[] = [
      Object.fromEntries(base.slice(0, 26)),
      Object.fromEntries([...base, ['extra', 'Extra']]),
      Object.fromEntries(base.map(([k, v], i) => [k, i === 4 ? '' : v])),
      Object.fromEntries(base.map(([k, v], i) => [k, i === 4 ? (5 as unknown as string) : v])),
      {},
    ];
    for (const labels of variants) {
      const p = structuredClone(probe);
      p.labels.nakshatra = labels;
      expect(vedicNakshatraOf(p)).toEqual({ status: 'names_missing' });
      expect(build(p).layers.map((l) => l.name)).toEqual(['background']);
    }
  });

  it('returns null for an input that is not a ring: a part number or a longitude out of range, a pada of no part, a name that is not text', () => {
    const ok = inputOf(probe);
    const bad = (g: Partial<(typeof ok.grahas)[number]>): VedicNakshatraInput => ({
      ...ok,
      grahas: [{ ...(ok.grahas[0] as (typeof ok.grahas)[number]), ...g }],
    });
    for (const input of [
      bad({ index: 0 }),
      bad({ index: 28 }),
      bad({ longitude: -1 }),
      bad({ longitude: 360.1 }),
      bad({ longitude: Number.NaN }),
      bad({ pada: 0 }),
      bad({ name: 5 as unknown as string }),
      { ...ok, names: ok.names.slice(1) },
      { ...ok, grahas: [ok.grahas[0], ok.grahas[0]] } as VedicNakshatraInput,
      { status: 'other' } as unknown as VedicNakshatraInput,
    ])
      expect(buildVedicNakshatraInputScene(input)).toBeNull();
    expect(buildVedicNakshatraInputScene(ok)).not.toBeNull();
  });
});

// ---- marks that fall close together ------------------------------------------------------------------------------------------------

/** Every text a mark writes (the abbreviation, and at `full` the pada number): the boxes that must not meet. */
const markBoxes = (s: Scene) =>
  texts(s)
    .filter((t) => /^vedic\.nakshatra\.body\.\w+\.(name|pada)$/.test(t.key))
    .map((t) => ({ key: t.key, ...vedicTextBox(t) }));
const meets = (a: ReturnType<typeof vedicTextBox>, b: ReturnType<typeof vedicTextBox>) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('marks that fall close together do not overlap', () => {
  // all nine in 2 degrees of one part; and a cluster that straddles 0 degrees
  const nine: Record<string, number> = {};
  ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'].forEach(
    (b, k) => {
      nine[b] = 100 + 0.25 * k;
    },
  );
  const straddle = {
    sun: 359.2,
    moon: 359.8,
    mars: 0.3,
    mercury: 0.9,
    jupiter: 90,
    venus: 150,
    saturn: 200,
    rahu: 250,
    ketu: 300,
  };
  const crowds: [string, VedicPayload][] = [];
  beforeAll(() => {
    crowds.push(
      ['nine in two degrees', moved(probe, nine)],
      ['straddling 0', moved(probe, straddle)],
    );
  });

  it('keeps every text box of the marks apart, at the three densities, in the probe and in two crowded charts', () => {
    for (const p of [probe, ...crowds.map((c) => c[1])])
      for (const density of DENSITIES) {
        const boxes = markBoxes(build(p, { density }));
        expect(boxes.length).toBe(density === 'full' ? 18 : 9);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++)
            expect(
              meets(boxes[i] as (typeof boxes)[number], boxes[j] as (typeof boxes)[number]),
              `${density} ${boxes[i]?.key} / ${boxes[j]?.key}`,
            ).toBe(false);
      }
  });

  it('spreads the labels at least the minimum gap apart round the circle, keeps every dot at its true longitude, and joins each dot to its label by a leader', () => {
    for (const [where, p] of crowds) {
      const s = build(p, { density: 'full' });
      const lons = inputOf(p).grahas.map((g) => g.longitude);
      const shown = inputOf(p).grahas.map((g) => {
        const t = node(s, `vedic.nakshatra.body.${g.body}.name`) as TextNode;
        // the label's centre is `label` out from the centre of the ring (the baseline is below the middle of the box)
        const box = vedicTextBox(t);
        return bearingOf((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
      });
      for (let i = 0; i < shown.length; i++)
        for (let j = i + 1; j < shown.length; j++)
          expect(
            apart(shown[i] as number, shown[j] as number),
            `${where} ${i}/${j}`,
          ).toBeGreaterThan(NAKSHATRA_MIN_GAP - 0.5);
      inputOf(p).grahas.forEach((g, k) => {
        const dot = node(s, `vedic.nakshatra.body.${g.body}.dot`);
        const leader = node(s, `vedic.nakshatra.body.${g.body}.leader`);
        if (dot.type !== 'circle' || leader.type !== 'line') throw new Error('no dot or leader');
        expect(
          apart(bearingOf(dot.cx, dot.cy), lons[k] as number),
          `${where} ${g.body}`,
        ).toBeLessThan(0.02);
        // the leader leaves the dot and ends at the label's bearing
        expect(apart(bearingOf(leader.x1, leader.y1), lons[k] as number)).toBeLessThan(0.1);
        expect(apart(bearingOf(leader.x2, leader.y2), shown[k] as number)).toBeLessThan(1.5);
      });
    }
    // the crowded chart really was spread: the nine true longitudes are 0.25 apart
    expect(Math.max(...Object.values(nine)) - Math.min(...Object.values(nine))).toBe(2);
  });

  it('leaves a mark that stands alone at its own longitude, leader and all', () => {
    const s = build(probe);
    const g = inputOf(probe).grahas.find((x) => x.body === 'jupiter');
    const leader = node(s, 'vedic.nakshatra.body.jupiter.leader');
    if (leader.type !== 'line') throw new Error('no leader');
    expect(apart(bearingOf(leader.x2, leader.y2), g?.longitude as number)).toBeLessThan(0.05);
  });

  it('keeps every mark and its pada number inside the picture, above the notes', () => {
    for (const p of [probe, ...crowds.map((c) => c[1])]) {
      const s = build(p, { density: 'full' });
      for (const b of markBoxes(s)) {
        expect(b.x0).toBeGreaterThanOrEqual(0);
        expect(b.x1).toBeLessThanOrEqual(s.width);
        expect(b.y0).toBeGreaterThanOrEqual(0);
        expect(b.y1).toBeLessThan(NAKSHATRA_FRAME.notesAt);
      }
    }
  });
});

// ---- the export header and the files -------------------------------------------------------------------------------------------

describe('the picture survives the header of an exported file', () => {
  it('moves the arcs of the parts under a header (withHeader translates every path) and still serialises, as a ring and as the typed state', () => {
    for (const s of [
      build(probe, { density: 'full' }),
      build(JSON.parse(readFileSync(join(RECORDED, 'probe.payload.txt'), 'utf8'))),
    ]) {
      const h = withHeader(s, [
        { text: 'Vedic nakshatra ring', strong: true },
        { text: 'As of 2026-11-26' },
      ]);
      expect(h.height).toBeGreaterThan(s.height);
      const svg = sceneToSvg(h, { mode: 'file', theme: 'light' });
      expectClosedSvg(svg, `0 0 ${h.width} ${h.height}`, 'header');
    }
    const h = withHeader(build(probe), [{ text: 'x', strong: true }]);
    const part = node(h, 'vedic.nakshatra.part.1.frame') as PathNode;
    expect(part.d).toMatch(/^M[\d. -]+A[\d. ]+L[\d. -]+A[\d. ]+Z$/);
  });
});

// ---- no hue, no meaning --------------------------------------------------------------------------------------------------------

describe('neutral by construction', () => {
  it('uses neutral tones only, the layers and the six node types of the closed lists, and no halo', () => {
    for (const density of DENSITIES) {
      const s = build(probe, { density });
      expect(s.layers.map((l) => l.name)).toEqual(
        density === 'full'
          ? ['background', 'grid', 'degrees', 'signs', 'cycles', 'bodies']
          : ['background', 'grid', 'signs', 'cycles', 'bodies'],
      );
      for (const n of all(s)) {
        expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
        if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
        if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
        if (n.type === 'text') expect(n.halo).toBeUndefined();
      }
    }
  });

  it('draws every part the same: one fill and one stroke, whatever its lord, and the same whether or not it holds a graha', () => {
    const s = build(probe, { density: 'full' });
    const kinds = new Set(
      all(s)
        .filter(
          (n): n is PathNode =>
            n.type === 'path' && /^vedic\.nakshatra\.part\.\d+\.frame$/.test(n.key),
        )
        .map((n) => `${n.tone} ${n.fill} ${n.width} ${n.role}`),
    );
    expect([...kinds]).toEqual(['line.strong face 1.25 cell']);
    // the part numbers and the names of the empty parts are the same tone
    expect(
      new Set(
        texts(s)
          .filter((t) => t.key.endsWith('.index'))
          .map((t) => t.tone),
      ),
    ).toEqual(new Set(['muted']));
    expect(
      new Set(
        texts(s)
          .filter((t) => t.key.endsWith('.name') && t.key.includes('.part.'))
          .map((t) => t.tone),
      ),
    ).toEqual(new Set(['ink']));
  });

  it('keeps every key inside the closed list of mark families (`vedic.` + one of VEDIC_NAKSHATRA_MARKS), names no lord or nakshatra in a key, and carries no place', () => {
    expect(VEDIC_NAKSHATRA_MARKS).toEqual([
      'nakshatra.background',
      'nakshatra.caption',
      'nakshatra.part',
      'nakshatra.pada',
      'nakshatra.moon',
      'nakshatra.body',
      'nakshatra.note',
      'nakshatra.state',
    ]);
    const old = JSON.parse(
      readFileSync(join(RECORDED, 'probe.payload.txt'), 'utf8'),
    ) as VedicPayload;
    const ids = new Set([
      ...Object.keys(probe.labels.nakshatra),
      ...Object.keys(probe.labels.lord),
    ]);
    for (const p of [probe, old, moved(probe, { sun: 0 })])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        for (const n of all(s)) {
          expect(
            VEDIC_NAKSHATRA_MARKS.some(
              (m) => n.key === `vedic.${m}` || n.key.startsWith(`vedic.${m}.`),
            ),
            n.key,
          ).toBe(true);
          expect(PLACE_KEY.test(n.key), n.key).toBe(false);
          // a key holds a part number or a graha id, never the id of a nakshatra or of a lord that is not one of the nine
          for (const seg of n.key.split('.').slice(2))
            if (ids.has(seg))
              expect(
                ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'],
                n.key,
              ).toContain(seg);
        }
        expect(carriesPlace(s)).toBe(false);
        expect(s.layers.some((l) => l.name === 'houses' || l.name === 'angles')).toBe(false);
      }
  });

  it('carries only the terms of its closed lists: the two vedic ids and the nine grahas’ planet and point ids', () => {
    expect(VEDIC_NAKSHATRA_TERMS).toEqual(['vedic:nakshatra', 'vedic:pada']);
    expect(VEDIC_NAKSHATRA_GRAHA_TERMS).toHaveLength(9);
    for (const id of [...VEDIC_NAKSHATRA_TERMS, ...VEDIC_NAKSHATRA_GRAHA_TERMS])
      expect(TERM_ID.test(id), id).toBe(true);
    for (const id of VEDIC_NAKSHATRA_GRAHA_TERMS) expect(isChartTerm(id), id).toBe(true);
    const s = build(probe, { density: 'full' });
    expect(new Set(sceneTerms(s))).toEqual(
      new Set([...VEDIC_NAKSHATRA_TERMS, ...VEDIC_NAKSHATRA_GRAHA_TERMS]),
    );
    expect((node(s, 'vedic.nakshatra.part.5') as { term?: string }).term).toBe('vedic:nakshatra');
    expect((node(s, 'vedic.nakshatra.caption') as { term?: string }).term).toBe('vedic:nakshatra');
    expect((node(s, 'vedic.nakshatra.pada.5') as { term?: string }).term).toBe('vedic:pada');
    expect((node(s, 'vedic.nakshatra.body.sun.pada') as { term?: string }).term).toBe('vedic:pada');
    expect((node(s, 'vedic.nakshatra.body.moon') as { term?: string }).term).toBe('planet:moon');
    expect((node(s, 'vedic.nakshatra.body.rahu') as { term?: string }).term).toBe(
      'point:north-node',
    );
    expect((node(s, 'vedic.nakshatra.body.ketu') as { term?: string }).term).toBe(
      'point:south-node',
    );
    // at glyphs there is no caption and no pada: only the parts and the grahas carry ids
    expect(new Set(sceneTerms(build(probe, { density: 'glyphs' })))).toEqual(
      new Set(['vedic:nakshatra', ...VEDIC_NAKSHATRA_GRAHA_TERMS]),
    );
  });

  it('says no word of what a nakshatra, a pada or a lord means: no verdict, no birth star, in any text, label, tooltip or description (English and Chinese)', () => {
    const refused =
      /\b(good|bad|strong|weak|best|worst|lucky|unlucky|auspicious|benefic|malefic|favou?rable|score|rank|birth[ -]?star|janma|janmanakshatra|destiny|fate)\b/i;
    for (const p of [probe, moved(probe, { sun: 100, moon: 100.5 })])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW']) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const line of [
            s.title,
            s.desc,
            ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
          ])
            if (line !== undefined) {
              expect(refused.test(line), `${language}: ${line}`).toBe(false);
              expect(/[吉凶强弱好坏命运本命]/.test(line), line).toBe(false);
            }
        }
  });

  it('takes a style’s own abbreviation of a graha, as the squares do (`vedic.graha.<id>`)', () => {
    const style = {
      ref: null,
      palette: null,
      glyphs: {},
      layout: {},
      labels: { 'vedic.graha.sun': 'Sy' },
    };
    const s = must(
      buildVedicNakshatraScene(probe, {
        style: style as unknown as import('./style.js').ChartStyle,
      }),
    );
    expect((node(s, 'vedic.nakshatra.body.sun.name') as TextNode).text).toBe('Sy');
    expect((node(s, 'vedic.nakshatra.body.moon.name') as TextNode).text).toBe('Mo');
  });
});

// ---- the redaction trap --------------------------------------------------------------------------------------------------------

describe('the redaction trap: no number run the redactor would turn into [phone], no longitude written anywhere', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
  const crowded = (): VedicPayload =>
    moved(probe, { sun: 100.123456, moon: 100.5, mars: 359.999999 });
  const lines = (s: Scene): string[] =>
    [
      s.title,
      s.desc,
      ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
    ].filter((x): x is string => x !== undefined);

  it('passes through the redactor unchanged: every text node, label and tooltip, the title and the description, three densities, three languages, the states too', () => {
    const old = JSON.parse(
      readFileSync(join(RECORDED, 'probe.payload.txt'), 'utf8'),
    ) as VedicPayload;
    for (const p of [probe, crowded(), old])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW'])
          for (const line of lines(build(p, { density, language, label: 'Person 5D6E7A' }))) {
            const where = `${density} ${language}: ${line}`;
            expect(stripPhones(line), where).toBe(line);
            expect(/\d{8,}/.test(line), where).toBe(false);
            expect(runs.test(line), where).toBe(false);
          }
  });

  it('writes no longitude: no decimal number in any text, label, tooltip or description', () => {
    for (const p of [probe, crowded()])
      for (const density of DENSITIES)
        for (const line of lines(build(p, { density })))
          expect(/\d+\.\d+/.test(line), line).toBe(false);
  });

  it('holds one number in a text node, except the two notes that give a width (the width of a part, of a pada)', () => {
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN'])
        for (const t of texts(build(probe, { density, language }))) {
          const tokens = t.text.match(/\d+/g) ?? [];
          const limit =
            t.key.startsWith('vedic.nakshatra.note.size') ||
            t.key.startsWith('vedic.nakshatra.note.pada')
              ? 3
              : 1;
          expect(tokens.length, `${t.key}: ${t.text}`).toBeLessThanOrEqual(limit);
        }
  });

  it('describes the picture by names and numbers: where 0 degrees is, then each graha’s part, name and pada, in the payload’s order', () => {
    expect(build(probe).desc).toBe(
      'Vedic nakshatra ring: the 27 parts of the sidereal zodiac, each with its number and name, and the nine grahas at their longitudes. ' +
        'Sidereal longitude: 0 degrees at the top, increasing clockwise. ' +
        'Sun: 21, Uttara Ashadha, Pada 2; Moon: 11, Purva Phalguni, Pada 3; Mars: 18, Jyeshtha, Pada 3; Mercury: 20, Purva Ashadha, Pada 2; ' +
        'Jupiter: 6, Ardra, Pada 1; Venus: 21, Uttara Ashadha, Pada 4; Saturn: 20, Purva Ashadha, Pada 4; Rahu: 22, Shravana, Pada 4; Ketu: 9, Ashlesha, Pada 2.',
    );
    expect(build(probe, { density: 'glyphs' }).desc.startsWith(EN.descGlyphs)).toBe(true);
    expect(build(probe, { label: 'Person 5D6E7A' }).title).toBe(
      'Vedic nakshatra ring: Person 5D6E7A',
    );
    expect(build(probe).title).toBe('Vedic nakshatra ring');
  });
});

// ---- determinism and the files -------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density and state', () => {
    const old = JSON.parse(
      readFileSync(join(RECORDED, 'probe.payload.txt'), 'utf8'),
    ) as VedicPayload;
    for (const p of [probe, moved(probe, { sun: 0, moon: 359.99 }), old])
      for (const density of DENSITIES) {
        const a = build(p, { density });
        const b = build(p, { density });
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        expect(a.id).toBe(b.id);
        for (const theme of THEMES) {
          const svg = sceneToSvg(a, { mode: 'file', theme });
          expect(sceneToSvg(b, { mode: 'file', theme })).toBe(svg);
          expectClosedSvg(svg, `0 0 ${a.width} ${a.height}`, `${theme} ${density}`);
        }
      }
  });

  it('stays small: under 400 nodes and 70 KB at the density full', () => {
    const s = build(probe, { density: 'full' });
    expect(all(s).length).toBeLessThan(400);
    expect(sceneToSvg(s, { mode: 'file', theme: 'light' }).length).toBeLessThan(70_000);
  });
});

// ---- the words -----------------------------------------------------------------------------------------------------------------

const flat = (v: unknown): string[] =>
  typeof v === 'string'
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(flat)
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(flat)
        : [];

describe('the words', () => {
  it('are the same table in three languages: the same keys, the same placeholders', () => {
    for (const W of [ZH, ZH_TW]) {
      expect(Object.keys(W).sort()).toEqual(Object.keys(EN).sort());
      expect(Object.keys(W.graha)).toEqual(Object.keys(EN.graha));
      expect(Object.keys(W.grahaName)).toEqual(Object.keys(EN.grahaName));
      for (const k of Object.keys(EN) as (keyof typeof EN)[])
        if (typeof EN[k] === 'string')
          expect((W[k] as string).match(/\{names\}/g), k).toEqual(
            (EN[k] as string).match(/\{names\}/g),
          );
    }
    expect(vedicNakshatraWords('en')).toBe(EN);
    expect(vedicNakshatraWords('zh-CN')).toBe(ZH);
    expect(vedicNakshatraWords('zh-TW')).toBe(ZH_TW);
    expect(vedicNakshatraWords('fr')).toBe(EN);
    expect(Object.keys(vedicNakshatraHeaderWords('zh-TW')).sort()).toEqual(
      Object.keys(VEDIC_NAKSHATRA_HEADER_EN).sort(),
    );
    // the abbreviations are the squares'
    expect(EN.graha.moon).toBe('Mo');
    expect(ZH.graha.moon).toBe('月');
    expect(ZH_TW.graha.rahu).toBe('羅');
  });

  it('say nothing of what a nakshatra, a pada or a lord means (the P2 word scan of the guides, every string), and hold no 会 in Simplified Chinese', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const s of [...flat(W), ...flat(vedicNakshatraHeaderWords(l))])
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
    for (const s of [...flat(ZH), ...flat(vedicNakshatraHeaderWords('zh-CN'))])
      for (const c of HUI) expect(s.includes(c), s).toBe(false);
  });

  it('draw every character inside the outlined set, the 27 names and the probe’s lords included, so an English, a zh-CN and a zh-TW file can be outlined', () => {
    for (const [W, H, v] of [
      [EN, vedicNakshatraHeaderWords('en'), 'sc'],
      [ZH, vedicNakshatraHeaderWords('zh-CN'), 'sc'],
      [ZH_TW, VEDIC_NAKSHATRA_HEADER_ZH_TW, 'tc'],
    ] as const)
      expect(
        [...flat(W), ...flat(H)].flatMap((s) => outlineMissing(s, v as OutlineVariant)),
      ).toEqual([]);
    for (const v of ['sc', 'tc'] as const) {
      for (const n of Object.values(probe.labels.nakshatra))
        expect(outlineMissing(n, v), n).toEqual([]);
      for (const n of Object.values(probe.labels.lord)) expect(outlineMissing(n, v), n).toEqual([]);
      for (const g of ['Pada', 'Nakshatra', 'Lord']) expect(outlineMissing(g, v)).toEqual([]);
    }
  });

  it('keep the picture’s own names: the header names it, and the approximate-time sentence names neither the Ascendant nor the houses', () => {
    expect(VEDIC_NAKSHATRA_HEADER_EN.kinds['vedic-nakshatra']).toBe(EN.title);
    expect(vedicNakshatraHeaderWords('zh-CN').kinds['vedic-nakshatra']).toBe(ZH.title);
    expect(VEDIC_NAKSHATRA_HEADER_EN.approxNakshatra).not.toMatch(/Ascendant|house/i);
    expect(EN.zero).toContain('0 degrees');
    expect(EN.zero).toContain('clockwise');
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['vedic-nakshatra.ts', 'vedic-nakshatra-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- the golden files ------------------------------------------------------------------------------------------------------------

describe('golden files', () => {
  const crowdedChart = () =>
    moved(probe, {
      sun: 100,
      moon: 100.25,
      mars: 100.5,
      mercury: 359.2,
      jupiter: 359.8,
      venus: 0.3,
    });
  const cases: [
    name: string,
    made: string,
    theme: 'light' | 'dark' | 'print',
    make: () => Scene,
  ][] = [
    ...THEMES.map(
      (theme) =>
        [
          'vedic-nakshatra',
          `the probe chart, nine grahas, names; ${COMPUTED}`,
          theme,
          () => build(probe),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'vedic-nakshatra-glyphs',
      `the same, the numbers and the marks only; ${COMPUTED}`,
      'light',
      () => build(probe, { density: 'glyphs' }),
    ],
    [
      'vedic-nakshatra-full',
      `the same with the pada ticks, the padas, the lords' names and the widths; ${COMPUTED}`,
      'light',
      () => build(probe, { density: 'full' }),
    ],
    [
      'vedic-nakshatra-crowded',
      `six grahas moved to two crowded places, one straddling 0 degrees, at the density full: the marks spread with leaders; ${COMPUTED}`,
      'light',
      () => build(crowdedChart(), { density: 'full' }),
    ],
    [
      'vedic-nakshatra-no-rahu',
      `Rahu removed from the payload: not drawn, and said under the picture; ${COMPUTED}`,
      'light',
      () => {
        const p = structuredClone(probe);
        p.grahas = p.grahas.filter((g) => g.body !== 'rahu');
        return build(p);
      },
    ],
    [
      'vedic-nakshatra-old-snapshot',
      `the recorded probe payload of before the round R-5a2 (8 names): the typed state; ${COMPUTED}`,
      'light',
      () =>
        build(
          JSON.parse(readFileSync(join(RECORDED, 'probe.payload.txt'), 'utf8')) as VedicPayload,
        ),
    ],
  ];
  for (const [name, made, theme, make] of cases)
    it(`${name} in the ${theme} theme (${made}) is the golden file, byte for byte, twice`, async () => {
      const svg = sceneToSvg(make(), { mode: 'file', theme });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
      expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, name);
    });

  for (const [language, variant] of [
    ['en', 'sc'],
    ['zh-CN', 'sc'],
    ['zh-TW', 'tc'],
  ] as const)
    it(`vedic-nakshatra-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(probe, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `vedic-nakshatra-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});

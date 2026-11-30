// The `division` option of the two Vedic squares (MM.D V-3): the same twelve boxes drawn for a divisional chart (D1 to D60), read from the
// `vargas` block of the payload. The probe chart of mm-5a-status.md 7.4 (1990-01-15 06:30 UT at Ayodhya, Lahiri, on the scripted ephemeris of
// `vedic-test-util.ts`; `computed, not a published value`). The birth chart (`d1`) is the old picture, byte for byte: the old goldens and
// `vedic-square.test.ts` are its proof, and the first block here says that the option changes nothing when it is absent or `d1`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import type { ProviderOptions } from '../providers/types.js';
import { type VedicPayload, vedicFacts } from '../providers/vedic.js';
import { VARGAS_YAML } from '../providers/vedic-blocks-test-util.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from '../providers/vedic-test-util.js';
import { exportStrings } from './export-strings.js';
import { VEDIC_DIVISIONS, vedicDivisionNumber } from './kinds.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import { type Layer, type Scene, type TextNode, walkNodes } from './scene.js';
import { sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import {
  buildVedicNorthScene,
  buildVedicSouthScene,
  VEDIC_NORTH_HOUSES,
  type VedicSquareInput,
  vedicBoxesOf,
  vedicDivisionBoxes,
} from './vedic-square.js';
import { VEDIC_STRINGS_EN, vedicWords } from './vedic-square-strings.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const REF = 'vedic-default@1.0.0';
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

function facts(
  extra: ProviderOptions = {},
  files: Record<string, unknown> = ten(),
  noPlace = false,
) {
  setEphemerisBackend(probeBackend());
  try {
    const input = noPlace ? probeInput(birthOf({ location: undefined })) : probeInput();
    return structuredClone(vedicFacts(input, { chart_data: files, chart_pack: REF, ...extra }));
  } finally {
    setEphemerisBackend(null);
  }
}
const ten = () =>
  ({ ...vedicFiles(), './vargas.yaml': parse(VARGAS_YAML) }) as Record<string, unknown>;
afterEach(() => setEphemerisBackend(null));

let probe: VedicPayload;
let off: VedicPayload;
let withheld: VedicPayload;
let noPlace: VedicPayload;
let dasha: VedicPayload;
let noFile: VedicPayload;
beforeAll(() => {
  probe = facts({ vargas: true });
  off = facts();
  withheld = facts({ vargas: true, withhold_place: true });
  noPlace = facts({ vargas: true }, ten(), true);
  dasha = facts({ vargas: true, varga_set: 'dashavarga' });
  noFile = facts({ vargas: true }, vedicFiles());
});

const must = <T>(v: T | null | undefined): T => {
  if (v == null) throw new Error('missing');
  return v;
};
const ok = (p: VedicPayload, d: (typeof VEDIC_DIVISIONS)[number]) => {
  const r = vedicDivisionBoxes(p, d);
  if (r.status !== 'ok') throw new Error(`not drawn: ${r.reason}`);
  return r;
};
const north = (r: ReturnType<typeof ok>, density?: 'glyphs' | 'labelled' | 'full') =>
  buildVedicNorthScene(must(r.boxes.north), {
    strings: VEDIC_STRINGS_EN,
    ...(density ? { density } : {}),
    ...(r.division ? { division: r.division } : {}),
  });
const south = (r: ReturnType<typeof ok>, density?: 'glyphs' | 'labelled' | 'full') =>
  buildVedicSouthScene(must(r.boxes.south), {
    strings: VEDIC_STRINGS_EN,
    ...(density ? { density } : {}),
    ...(r.division ? { division: r.division } : {}),
  });
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const texts = (s: Scene) =>
  all(s)
    .filter((n): n is TextNode => n.type === 'text')
    .map((n) => n.text);
const keys = (s: Scene) => all(s).map((n) => n.key);
const svgOf = (s: Scene | null) => sceneToSvg(must(s), { mode: 'file', theme: 'light' });

describe("the option names the payload's own numbers", () => {
  it('has the sixteen divisions of the shodasavarga set, d1 first, each the number of a `varga` the pack names', () => {
    const names = parse(VARGAS_YAML).names.map((n: { varga: number }) => n.varga);
    expect(VEDIC_DIVISIONS.map(vedicDivisionNumber)).toEqual(names);
    expect(VEDIC_DIVISIONS[0]).toBe('d1');
    // The held-back four are not offered.
    for (const held of ['d5', 'd6', 'd8', 'd11']) expect(VEDIC_DIVISIONS).not.toContain(held);
  });
});

describe('d1 is the birth chart, drawn exactly as before', () => {
  it('gives the same boxes as `vedicBoxesOf`, with the block off, on, withheld or unavailable, and no division line', () => {
    for (const p of [probe, off, withheld, noPlace, noFile]) {
      const r = vedicDivisionBoxes(p, 'd1');
      expect(r).toEqual({ status: 'ok', boxes: vedicBoxesOf(p) });
    }
  });

  it('is the same bytes with no option at all (North, South, three densities)', () => {
    for (const density of ['glyphs', 'labelled', 'full'] as const) {
      const old = vedicBoxesOf(probe);
      const d1 = ok(probe, 'd1');
      expect(svgOf(north(d1, density)), density).toBe(
        svgOf(buildVedicNorthScene(must(old.north), { strings: VEDIC_STRINGS_EN, density })),
      );
      expect(svgOf(south(d1, density)), density).toBe(
        svgOf(buildVedicSouthScene(must(old.south), { strings: VEDIC_STRINGS_EN, density })),
      );
    }
  });
});

describe('D9 on the probe chart', () => {
  it("puts each graha in the box of the sign its row holds, and the Ascendant in the box of the division's own lagna", () => {
    const r = ok(probe, 'd9');
    expect(r.division).toEqual({ varga: 9, name: 'Navamsa' });
    const row = must(
      probe.vargas?.status === 'ok' ? probe.vargas.rows.find((x) => x.varga === 9) : null,
    );
    const rashi = Object.keys(probe.labels.rashi);
    const boxes = must(r.boxes.south).boxes;
    for (const g of GRAHAS) {
      const where = boxes.find((b) => b.grahas.some((m) => m.body === g));
      expect(rashi[(where?.sign ?? 0) - 1], g).toBe(row.grahas[g]);
    }
    expect(boxes.filter((b) => b.ascendant).map((b) => rashi[b.sign - 1])).toEqual([row.lagna]);
    // The birth chart's Ascendant is another sign, so the box is the division's, not D1's.
    expect(row.lagna).not.toBe(probe.lagna.status === 'ok' ? probe.lagna.rashi : null);
    // No degree, no retrograde flag: the block holds the sign only.
    for (const b of boxes)
      for (const m of b.grahas) {
        expect(Number.isNaN(m.degree)).toBe(true);
        expect(m.retrograde).toBe(false);
      }
  });

  it('draws the division in a line of its own, in the title and in the description, in North and South at every density', () => {
    const r = ok(probe, 'd9');
    for (const density of ['glyphs', 'labelled', 'full'] as const)
      for (const scene of [north(r, density), south(r, density)]) {
        const s = must(scene);
        expect(texts(s), density).toContain('Division D9, Navamsa');
        expect(s.title).toContain('Division D9, Navamsa');
        expect(s.desc.startsWith('Division D9, Navamsa.')).toBe(true);
        expect(s.height).toBe(636 + 16 + 8);
        // Names and numbers: one number in the line (the redactor reads a run of digits as a telephone number).
        expect('Division D9, Navamsa'.match(/\d+/g)).toEqual(['9']);
      }
  });

  it('draws no degree and no retrograde mark, even at the density full, and the nine grahas once each', () => {
    const r = ok(probe, 'd9');
    for (const scene of [north(r, 'full'), south(r, 'full')]) {
      const s = must(scene);
      expect(texts(s).filter((t) => /°/.test(t))).toEqual([]);
      expect(keys(s).filter((k) => /\.mark\.retro\./.test(k))).toEqual([]);
      expect(keys(s).filter((k) => /\.body\.[a-z]+$/.test(k)).length).toBe(9);
    }
  });

  it('keeps the terms of the squares (none added) and a closed svg', () => {
    const r = ok(probe, 'd9');
    for (const scene of [north(r, 'full'), south(r, 'full')]) {
      const s = must(scene);
      for (const t of sceneTerms(s)) expect(isChartTerm(t), t).toBe(true);
      expectClosedSvg(svgOf(s), `0 0 ${s.width} ${s.height}`, 'd9');
    }
  });

  it('is not the birth chart: some box differs', () => {
    expect(svgOf(south(ok(probe, 'd9')))).not.toBe(svgOf(south(ok(probe, 'd1'))));
  });

  it("rotates the houses of the North picture with the division's lagna", () => {
    const r = ok(probe, 'd9');
    const asc = must(r.boxes.north).boxes.find((b) => b.ascendant);
    const s = must(north(r));
    // The numeral of house 1 is the sign number of the division's Ascendant.
    const house1 = all(s).find((n) => n.key === 'vedic.north.box.1.sign') as TextNode;
    expect(house1.text).toBe(String(asc?.sign));
    expect(VEDIC_NORTH_HOUSES).toHaveLength(12);
  });
});

describe('a division the payload does not hold is a typed state, never the birth chart', () => {
  it('the block is off', () => {
    expect(vedicDivisionBoxes(off, 'd9')).toEqual({ status: 'unavailable', reason: 'block_off' });
    expect(off.vargas).toBeUndefined();
  });
  it('the pack has no table', () => {
    expect(noFile.vargas).toEqual({ status: 'unavailable', reason: 'not_in_pack' });
    expect(vedicDivisionBoxes(noFile, 'd9')).toEqual({
      status: 'unavailable',
      reason: 'not_in_pack',
    });
  });
  it('the set does not hold it (dashavarga has no D4), though the birth chart and D9 are drawn', () => {
    expect(vedicDivisionBoxes(dasha, 'd4')).toEqual({ status: 'unavailable', reason: 'not_held' });
    expect(vedicDivisionBoxes(dasha, 'd9').status).toBe('ok');
    expect(vedicDivisionBoxes(dasha, 'd1').status).toBe('ok');
  });
  it('the payload does not read (a sign key the labels do not know, twelve names missing, a graha missing from a row)', () => {
    const bad = (mut: (p: VedicPayload) => void) => {
      const p = structuredClone(probe);
      mut(p);
      return vedicDivisionBoxes(p, 'd9');
    };
    const unreadable = { status: 'unavailable', reason: 'unreadable' };
    const row = (p: VedicPayload) => {
      if (p.vargas?.status !== 'ok') throw new Error('block');
      return must(p.vargas.rows.find((x) => x.varga === 9));
    };
    expect(bad((p) => (row(p).grahas.sun = 'nowhere'))).toEqual(unreadable);
    expect(bad((p) => (row(p).lagna = 'nowhere'))).toEqual(unreadable);
    expect(bad((p) => delete (row(p).grahas as Record<string, string>).moon)).toEqual(unreadable);
    expect(bad((p) => (p.labels.rashi = { mesha: 'Mesha' }))).toEqual(unreadable);
  });
});

describe("the place rule: the division's Ascendant is as place-derived as the birth chart's", () => {
  const faces = (s: Scene) => texts(s);

  for (const [label, p] of [
    ['the place withheld (the gate)', () => withheld],
    ['a person with no birth place', () => noPlace],
  ] as const)
    it(`${label}: North is not drawn, South has no Ascendant mark and no angles layer, and the rest is the same as with the place`, () => {
      const without = ok(p(), 'd9');
      expect(without.boxes.north).toBeNull();
      const s = must(south(without, 'full'));
      expect(faces(s)).not.toContain('Asc');
      expect(s.layers.some((l) => l.name === 'angles' && l.nodes.length > 0)).toBe(false);
      expect(keys(s).some((k) => /mark\.asc|vedic\.north\./.test(k))).toBe(false);
      expect(s.desc).not.toMatch(/Ascendant/);
      // The nine grahas are in the same boxes as with the place: only the mark is missing.
      const withPlace = ok(probe, 'd9');
      const strip = (i: VedicSquareInput) => i.boxes.map((b) => ({ ...b, ascendant: undefined }));
      expect(strip(must(without.boxes.south))).toEqual(strip(must(withPlace.boxes.south)));
    });

  it('a payload that is inconsistent is closed, not trusted: the birth chart has no Ascendant but a row still has one', () => {
    const p = structuredClone(probe);
    if (p.vargas?.status !== 'ok') throw new Error('block');
    p.lagna = { status: 'unavailable', reason: 'place_withheld' };
    const r = ok(p, 'd9');
    expect(r.boxes.north).toBeNull();
    expect(must(r.boxes.south).boxes.some((b) => b.ascendant)).toBe(false);
  });

  it('a payload that is inconsistent is closed, not trusted: the block says the Ascendant is unavailable but a row still has one', () => {
    const p = structuredClone(probe);
    if (p.vargas?.status !== 'ok') throw new Error('block');
    p.vargas.lagna = { status: 'unavailable', reason: 'place_withheld' };
    const r = ok(p, 'd9');
    expect(r.boxes.north).toBeNull();
    expect(must(r.boxes.south).boxes.some((b) => b.ascendant)).toBe(false);
  });

  it('a row with no Ascendant column (null) draws no Ascendant either', () => {
    const p = structuredClone(probe);
    if (p.vargas?.status !== 'ok') throw new Error('block');
    for (const r of p.vargas.rows) r.lagna = null;
    const r = ok(p, 'd9');
    expect(r.boxes.north).toBeNull();
    expect(must(r.boxes.south).boxes.some((b) => b.ascendant)).toBe(false);
  });
});

describe('the words: every character the division line can use is in the outlined set', () => {
  it('has the word and the sixteen names in the Simplified and the Traditional set', () => {
    const names = Object.values(probe.labels.vargas ?? {});
    expect(names).toHaveLength(16);
    for (const [language, variant] of [
      ['en', 'sc'],
      ['zh-CN', 'sc'],
      ['zh-TW', 'tc'],
    ] as const)
      for (const name of names) {
        const line = `${vedicWords(language).scene.division} D60, ${name}`;
        expect(outlineMissing(line, variant as OutlineVariant), `${language} ${line}`).toEqual([]);
      }
  });
});

describe('golden files', () => {
  const made = 'computed, not a published value';
  const cases: [string, string, () => Scene | null][] = [
    ['vedic-north-d9', made, () => north(ok(probe, 'd9'))],
    ['vedic-south-d9-no-lagna', made, () => south(ok(withheld, 'd9'), 'full')],
  ];
  for (const [name, why, make] of cases)
    it(`${name} (${why}) is the golden file, byte for byte, twice`, async () => {
      const svg = svgOf(make());
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.light.svg`));
      expect(svgOf(make())).toBe(svg);
      expectClosedSvg(svg, `0 0 ${must(make()).width} ${must(make()).height}`, name);
    });

  it(`vedic-north-d9 in Simplified Chinese outlined (${made}) is the golden file, byte for byte, twice`, async () => {
    const r = ok(probe, 'd9');
    const make = () =>
      must(
        buildVedicNorthScene(must(r.boxes.north), {
          strings: exportStrings('zh-CN').vedic,
          division: r.division as { varga: number },
        }),
      );
    const out = (s: Scene) =>
      sceneToSvg(s, {
        mode: 'file',
        theme: 'light',
        textMode: 'outlines',
        outliner: createOutliner('sc'),
      });
    const svg = out(make());
    await expect(svg).toMatchFileSnapshot(join(GOLDEN, 'vedic-north-d9-zh-CN.light.outlined.svg'));
    expect(out(make())).toBe(svg);
    expectClosedSvg(svg, `0 0 ${make().width} ${make().height}`, 'd9 zh-CN', true);
  });

  it('the goldens of the birth chart are untouched: the files hold no division line', () => {
    for (const name of [
      'vedic-north.light.svg',
      'vedic-south.light.svg',
      'vedic-north-equal.light.svg',
    ])
      expect(readFileSync(join(GOLDEN, name), 'utf8'), name).not.toContain('Division');
  });
});

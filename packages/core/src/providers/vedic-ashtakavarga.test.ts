// The points tables and the rule-held lines (MM.5d), on the draft tables of docs/handoffs/mm-5d-status.md sections 6.2 and 6.3.
// Fixtures: TEST VECTOR (the printed rows and sums of three worked examples of a book, as a calculator's test file transcribes them; the book
// was not read, so these are not published values of ours) and everything else is hand-worked or computed and says `computed, not a published
// value` in its name. The status files give signs 0-based (0 = Mesha), the base of this module too, so no conversion is made.
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { VedicGraha } from './chart-data-vedic.js';
import {
  type AshtakavargaData,
  type AshtakavargaTable,
  AV_IDS,
  ashtakavarga,
  asOfSubjects,
  type Held,
  houseFrom,
  type RuleHeldInput,
  type RulesData,
  ruleHeld,
} from './vedic-ashtakavarga.js';
import { parseVedicBlocks } from './vedic-blocks-data.js';
import { ASHTAKAVARGA_YAML, MESHA_NAMES, RULES_YAML } from './vedic-blocks-test-util.js';
import { NINE_GRAHAS } from './vedic-vargas.js';

const blocks = parseVedicBlocks({
  './ashtakavarga.yaml': parse(ASHTAKAVARGA_YAML),
  './rules.yaml': parse(RULES_YAML),
});
if (blocks.problems.length) throw new Error(JSON.stringify(blocks.problems));
const AV = blocks.data.ashtakavarga as AshtakavargaData;
const RULES = blocks.data.rules as RulesData;
const pvr = AV.tables.find((t) => t.id === 'pvr-form') as AshtakavargaTable;
const lib = AV.tables.find((t) => t.id === 'libraries-form') as AshtakavargaTable;

const TOTALS = {
  sun: 48,
  moon: 49,
  mars: 39,
  mercury: 54,
  jupiter: 56,
  venus: 52,
  saturn: 39,
  lagna: 49,
};
const rows = (t: AshtakavargaTable, signs: number[]) => ashtakavarga(t, signs);
/** The houses of target `t` from source `c`. */
const list = (table: AshtakavargaTable, t: number, c: number) =>
  (table.lists[t] as number[][])[c] as number[];

// the three examples (signs 0 to 11, Sun to Saturn, then the Lagna) and their printed rows, Mesha first
const CHART6 = [2, 11, 2, 2, 4, 0, 4, 5];
const CHART7 = [9, 0, 8, 8, 6, 10, 0, 7];
const CHART12 = [8, 9, 7, 8, 7, 1, 11, 5];
const ROWS6 = [
  [5, 3, 5, 3, 4, 4, 2, 3, 5, 4, 5, 5],
  [3, 2, 5, 3, 6, 3, 4, 5, 5, 5, 3, 5],
  [4, 3, 4, 3, 4, 3, 2, 5, 1, 3, 3, 4],
  [7, 4, 7, 4, 4, 3, 4, 4, 4, 3, 6, 4],
  [4, 3, 5, 6, 3, 7, 4, 3, 5, 6, 5, 5],
  [8, 7, 4, 3, 3, 2, 4, 6, 4, 4, 4, 3],
  [3, 3, 4, 3, 2, 3, 2, 3, 4, 5, 3, 4],
  [5, 5, 6, 3, 6, 3, 1, 7, 3, 4, 3, 3],
];
const SAV6 = [34, 25, 34, 25, 26, 25, 22, 29, 28, 30, 29, 30];
const ROWS7 = [
  [4, 2, 3, 4, 6, 5, 5, 3, 2, 6, 6, 2],
  [6, 3, 5, 3, 5, 5, 6, 3, 3, 4, 4, 2],
  [3, 2, 3, 4, 2, 5, 4, 3, 3, 4, 3, 3],
  [4, 6, 4, 3, 4, 7, 4, 5, 6, 3, 5, 3],
  [4, 4, 3, 5, 6, 5, 6, 4, 6, 4, 3, 6],
  [3, 5, 5, 4, 6, 2, 3, 6, 5, 2, 7, 4],
  [3, 2, 2, 3, 5, 6, 3, 4, 1, 3, 6, 1],
];
const SAV7 = [27, 24, 25, 26, 34, 35, 31, 28, 26, 26, 34, 21];
const LAGNA7 = [5, 3, 5, 3, 2, 6, 5, 2, 3, 5, 5, 5];
const SAV12 = [24, 25, 31, 28, 27, 39, 33, 29, 26, 22, 28, 25];

describe('the tables: facts of the pack that the loader checks and the tests pin (computed, not a published value)', () => {
  it('each target adds to 48, 49, 39, 54, 56, 52, 39 and 49 over its eight sources, in both tables, and the seven add to 337', () => {
    for (const t of [pvr, lib]) {
      expect(t.totals).toEqual(Object.values(TOTALS));
      expect(t.lists.map((row) => row.reduce((s, l) => s + l.length, 0))).toEqual(
        Object.values(TOTALS),
      );
      expect(t.totals.slice(0, 7).reduce((a, b) => a + b, 0)).toBe(337);
    }
    expect(AV_IDS).toEqual(Object.keys(TOTALS));
  });
  it('the twelve counts of every target add to its total, the twelve sums add to 337 and the Lagna row to 49, for any chart (a fixed grid of 10,000 sign vectors, an integer generator, no random)', () => {
    let x = 20261126;
    const next = () => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x % 12;
    };
    for (let n = 0; n < 10_000; n++) {
      const signs = Array.from({ length: 8 }, next);
      for (const t of [pvr, lib]) {
        const r = rows(t, signs);
        expect(r.points.map((row) => row.reduce((a, b) => a + b, 0))).toEqual(
          Object.values(TOTALS),
        );
        expect(r.sav.reduce((a, b) => a + b, 0)).toBe(337);
        expect(r.points[7]?.reduce((a, b) => a + b, 0)).toBe(49);
      }
    }
  });
  it('libraries-form differs from pvr-form in exactly four lists and six house cells: Moon from Moon, Moon from Mars, Moon from Jupiter and Venus from Mars (computed, not a published value)', () => {
    const differ: string[] = [];
    let cells = 0;
    for (const [t, target] of AV_IDS.entries())
      for (const [c, source] of AV_IDS.entries()) {
        const a = list(pvr, t, c);
        const b = list(lib, t, c);
        if (a.join() !== b.join()) {
          differ.push(`${target} from ${source}`);
          cells += a.filter((h) => !b.includes(h)).length + b.filter((h) => !a.includes(h)).length;
        }
      }
    expect(differ).toEqual([
      'moon from moon',
      'moon from mars',
      'moon from jupiter',
      'venus from mars',
    ]);
    expect(cells).toBe(6);
    expect(lib.base).toBe('pvr-form');
    expect(list(pvr, 1, 1)).toEqual([1, 3, 6, 7, 9, 10, 11]);
    expect(list(lib, 1, 1)).toEqual([1, 3, 6, 7, 10, 11]);
    expect(list(lib, 1, 2)).toEqual([2, 3, 5, 6, 9, 10, 11]);
    expect(list(lib, 1, 4)).toEqual([1, 4, 7, 8, 10, 11, 12]);
    expect(list(lib, 5, 2)).toEqual([3, 5, 6, 9, 11, 12]);
  });
  it('every list of the built-in tables is strictly increasing and inside 1 to 12', () => {
    for (const t of [pvr, lib])
      for (const row of t.lists)
        for (const l of row) {
          expect(l.length).toBeGreaterThan(0);
          expect(
            l.every((h, i) => h >= 1 && h <= 12 && (i === 0 || h > (l[i - 1] as number))),
          ).toBe(true);
        }
  });
});

describe('the three printed examples, pvr-form (TEST VECTOR: printed rows and sums as the test file of an open-source calculator transcribes them)', () => {
  it('chart 6: all eight rows and the twelve sums of the seven equal the printed ones', () => {
    const r = rows(pvr, CHART6);
    expect(r.points).toEqual(ROWS6);
    expect(r.sav).toEqual(SAV6);
  });
  it('chart 7: the seven printed rows and the twelve sums equal the printed ones', () => {
    const r = rows(pvr, CHART7);
    expect(r.points.slice(0, 7)).toEqual(ROWS7);
    expect(r.sav).toEqual(SAV7);
  });
  it('chart 12: the twelve sums equal the printed ones', () => {
    expect(rows(pvr, CHART12).sav).toEqual(SAV12);
  });
  it('chart 7: the Lagna row, which is not printed, is 5, 3, 5, 3, 2, 6, 5, 2, 3, 5, 5, 5 and adds to 49 (computed, not a published value)', () => {
    const lagna = rows(pvr, CHART7).points[7] as number[];
    expect(lagna).toEqual(LAGNA7);
    expect(lagna.reduce((a, b) => a + b, 0)).toBe(49);
  });
  it('libraries-form does not reproduce them: the sums differ as the status computes (computed, not a published value)', () => {
    expect(rows(lib, CHART6).sav).toEqual([34, 25, 34, 26, 26, 23, 23, 28, 28, 30, 30, 30]);
    expect(rows(lib, CHART7).sav).toEqual([28, 24, 25, 26, 35, 36, 31, 27, 25, 26, 34, 20]);
    expect(rows(lib, CHART12).sav).toEqual([24, 25, 31, 29, 27, 38, 34, 29, 25, 22, 27, 26]);
    expect(rows(lib, CHART6).points.slice(0, 7)).not.toEqual(ROWS6.slice(0, 7));
  });
});

describe('three vectors computed by a calculator engine, not published (computed, not a published value)', () => {
  const V: [string, number[], number[], number[]][] = [
    [
      'a',
      [10, 9, 6, 10, 3, 11, 11, 4],
      [25, 31, 33, 28, 28, 21, 29, 38, 31, 32, 20, 21],
      [25, 31, 35, 28, 27, 20, 29, 38, 31, 31, 21, 21],
    ],
    [
      'b',
      [0, 10, 1, 0, 0, 0, 0, 0],
      [25, 20, 28, 27, 28, 30, 19, 27, 31, 31, 48, 23],
      [25, 19, 28, 27, 27, 31, 18, 27, 31, 32, 48, 24],
    ],
    [
      'c',
      [5, 10, 7, 6, 2, 5, 4, 9],
      [33, 24, 33, 30, 26, 23, 27, 29, 30, 24, 28, 30],
      [33, 25, 33, 30, 26, 23, 26, 29, 30, 24, 27, 31],
    ],
  ];
  it.each(V)(
    'vector %s: the seven added under pvr-form and under libraries-form',
    (_, signs, sumP, sumL) => {
      expect(rows(pvr, signs).sav).toEqual(sumP);
      expect(rows(lib, signs).sav).toEqual(sumL);
    },
  );
});

describe('the probe chart on the Swiss backend (computed, not a published value)', () => {
  // 1990-01-15 06:30 UT, Lahiri, the place of the 5a probe: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Lagna
  const PROBE = [9, 4, 7, 8, 2, 9, 8, 0];
  const TABLE = [
    [3, 6, 3, 4, 6, 7, 5, 4, 34],
    [3, 3, 4, 7, 5, 3, 3, 4, 28],
    [5, 5, 6, 4, 4, 2, 3, 4, 29],
    [5, 4, 1, 3, 3, 4, 3, 3, 23],
    [4, 3, 3, 4, 5, 6, 3, 2, 28],
    [5, 5, 3, 7, 7, 4, 3, 6, 34],
    [5, 5, 4, 2, 4, 6, 6, 5, 32],
    [4, 2, 4, 7, 4, 4, 4, 3, 29],
    [3, 3, 3, 4, 5, 3, 1, 4, 22],
    [4, 4, 2, 5, 4, 3, 4, 5, 26],
    [5, 4, 3, 4, 6, 6, 3, 4, 31],
    [2, 5, 3, 3, 3, 4, 1, 5, 21],
  ];
  it('the twelve rows of counts and the seven added equal the status table, and the signs read as the status names them', () => {
    expect(PROBE.map((s) => MESHA_NAMES[s])).toEqual([
      'Makara',
      'Simha',
      'Vrischika',
      'Dhanu',
      'Mithuna',
      'Makara',
      'Dhanu',
      'Mesha',
    ]);
    const r = rows(pvr, PROBE);
    TABLE.forEach((line, i) => {
      expect([...r.points.map((p) => p[i]), r.sav[i]]).toEqual(line);
    });
    expect(r.sav).toEqual(TABLE.map((l) => l[8]));
  });
  it('with libraries-form the seven added differ in Mesha, Vrishabha, Kumbha and Meena only', () => {
    expect(rows(lib, PROBE).sav).toEqual([33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22]);
  });
});

describe('how a point is counted (hand-worked from chart 7, steps written out; computed, not a published value)', () => {
  it("Mesha holds 4 points of the Sun's table: from the Sun (house 4), Mercury (house 5), Saturn (house 1: the source's own sign counts) and the Lagna (house 6), and no other source gives one", () => {
    const signs = CHART7;
    const from = AV_IDS.flatMap((id, c) => {
      const h = houseFrom(0, signs[c] as number);
      return list(pvr, 0, c).includes(h) ? [[id, h]] : [];
    });
    expect(from).toEqual([
      ['sun', 4],
      ['mercury', 5],
      ['saturn', 1],
      ['lagna', 6],
    ]);
    expect(rows(pvr, signs).points[0]?.[0]).toBe(4);
  });
  it('a source in sign s gives a point to the sign (s + h - 1) mod 12 for every listed house h: the Sun at Makara (index 9) gives 9, 10, 0, 3, 4, 5, 6, 7 for its houses 1, 2, 4, 7, 8, 9, 10, 11', () => {
    const sun = list(pvr, 0, 0).map((h) => (9 + h - 1) % 12);
    expect(list(pvr, 0, 0)).toEqual([1, 2, 4, 7, 8, 9, 10, 11]);
    expect(sun).toEqual([9, 10, 0, 3, 4, 5, 6, 7]);
  });
  it('the houses count inclusively by whole signs: house 1 is the same sign, house 12 the sign before, and twelve signs give the houses 1 to 12', () => {
    expect(houseFrom(5, 5)).toBe(1);
    expect(houseFrom(4, 5)).toBe(12);
    expect(Array.from({ length: 12 }, (_, i) => houseFrom(i, 0))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });
});

// ---- the rule-held lines ----
const chart = (g: Partial<Record<VedicGraha, number>>): Record<VedicGraha, number> =>
  ({
    sun: 0,
    moon: 0,
    mars: 0,
    mercury: 0,
    jupiter: 0,
    venus: 0,
    saturn: 0,
    rahu: 0,
    ketu: 6,
    ...g,
  }) as Record<VedicGraha, number>;
const input = (
  g: Partial<Record<VedicGraha, number>>,
  lagna: number | null,
  extra: Partial<RuleHeldInput> = {},
): RuleHeldInput => ({
  rashis: chart(g),
  lagna: lagna === null ? { reason: 'location_required' } : { rashi: lagna },
  ...extra,
});
const run = (set: string | null, i: RuleHeldInput) => {
  const r = ruleHeld(RULES, set, i);
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const mars = (h: Held[]) =>
  h
    .filter((x) => x.rule.startsWith('mars-'))
    .map((x) => (x.kind === 'house-from' ? `${x.reference}:${x.house}` : x.arc));

describe('Mars counted from the Ascendant, the Moon and Venus (hand-worked geometry with the steps written out; computed, not a published value)', () => {
  // house = (Mars sign - reference sign) mod 12 + 1, 1 = the reference's own sign. The rules: core 4, 7, 8, 12; with-2 adds 2; wide adds 1 and 2.
  const CHARTS: [
    string,
    Partial<Record<VedicGraha, number>>,
    number,
    string[],
    string[],
    string[],
  ][] = [
    [
      'the probe: Mars Vrischika, houses 8, 4, 11',
      { mars: 7, moon: 4, venus: 9 },
      0,
      ['lagna:8', 'moon:4'],
      ['lagna:8', 'moon:4'],
      ['lagna:8', 'moon:4'],
    ],
    [
      'PVR chart 6: Mars Mithuna, houses 10, 4, 3',
      { mars: 2, moon: 11, venus: 0 },
      5,
      ['moon:4'],
      ['moon:4'],
      ['moon:4'],
    ],
    [
      'PVR chart 7: Mars Dhanu, houses 2, 9, 11 (the sets differ here only: house 2 from the Ascendant)',
      { mars: 8, moon: 0, venus: 10 },
      7,
      [],
      ['lagna:2'],
      ['lagna:2'],
    ],
    [
      'PVR chart 12: Mars Vrischika, houses 3, 11, 7',
      { mars: 7, moon: 9, venus: 1 },
      5,
      ['venus:7'],
      ['venus:7'],
      ['venus:7'],
    ],
  ];
  it.each(CHARTS)('%s', (_, g, lagna, core, with2, wide) => {
    expect(mars(run('core', input(g, lagna)).held)).toEqual(core);
    expect(mars(run('with-2', input(g, lagna)).held)).toEqual(with2);
    expect(mars(run('wide', input(g, lagna)).held)).toEqual(wide);
  });
  it('the line carries the rule, the graha, the reference and the house, and nothing else', () => {
    const r = run('with-2', input({ mars: 7, moon: 4, venus: 9 }, 0));
    expect(r.held[0]).toEqual({
      rule: 'mars-with-2',
      kind: 'house-from',
      subject: 'mars',
      reference: 'lagna',
      house: 8,
    });
  });
  it('the first house is held by the wide set only, and a Mars in the sign of the reference gives house 1', () => {
    const g = { mars: 3, moon: 3, venus: 1 };
    expect(mars(run('wide', input(g, 7)).held)).toEqual(['moon:1']);
    expect(mars(run('with-2', input(g, 7)).held)).toEqual([]);
  });
  it('without the place the Moon and Venus entries stand and the Ascendant is not searched, with the reason', () => {
    const g = { mars: 7, moon: 4, venus: 6 }; // Mars 4th from the Moon, 2nd from Venus
    const without = run('with-2', input(g, null));
    expect(mars(without.held)).toEqual(['moon:4', 'venus:2']);
    expect(without.not_searched).toContainEqual({
      rule: 'mars-with-2',
      reference: 'lagna',
      reason: 'location_required',
    });
    const withheld = run('with-2', { ...input(g, null), lagna: { reason: 'place_withheld' } });
    expect(withheld.held).toEqual(without.held);
    expect(withheld.not_searched).toContainEqual({
      rule: 'mars-with-2',
      reference: 'lagna',
      reason: 'place_withheld',
    });
    expect(mars(run('with-2', input(g, 0)).held)).toEqual(['lagna:8', 'moon:4', 'venus:2']);
  });
});

describe('all seven grahas in the seven signs from a node (whole signs; computed, not a published value)', () => {
  const arc = (g: Partial<Record<VedicGraha, number>>, set = 'with-2') =>
    run(set, input(g, 0)).held.filter((h) => h.rule === 'seven-in-arc');
  const seven = (signs: number[]) =>
    Object.fromEntries(
      ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'].map((g, i) => [g, signs[i]]),
    ) as Partial<Record<VedicGraha, number>>;
  it('PVR chart 7 (Rahu in Mesha, Ketu in Tula): all seven lie in Tula to Mesha, the seven signs from Ketu: held for the arc of Ketu only', () => {
    expect(arc({ ...seven([9, 0, 8, 8, 6, 10, 0]), rahu: 0, ketu: 6 })).toEqual([
      { rule: 'seven-in-arc', kind: 'all-in-arc', arc: 'ketu' },
    ]);
  });
  it('the probe (Rahu Makara, Ketu Karka): neither arc holds', () => {
    expect(arc({ ...seven([9, 4, 7, 8, 2, 9, 8]), rahu: 9, ketu: 3 })).toEqual([]);
  });
  it('synthetic: the seven in the signs 0 to 6 with Rahu in 0 and Ketu in 6 hold for the arc of Rahu only; Saturn moved to 7 holds for neither; the seven in 6 to 11 and 0 hold for the arc of Ketu only', () => {
    expect(arc({ ...seven([0, 1, 2, 3, 4, 5, 6]), rahu: 0, ketu: 6 })).toEqual([
      { rule: 'seven-in-arc', kind: 'all-in-arc', arc: 'rahu' },
    ]);
    expect(arc({ ...seven([0, 1, 2, 3, 4, 5, 7]), rahu: 0, ketu: 6 })).toEqual([]);
    expect(arc({ ...seven([6, 7, 8, 9, 10, 11, 0]), rahu: 0, ketu: 6 })).toEqual([
      { rule: 'seven-in-arc', kind: 'all-in-arc', arc: 'ketu' },
    ]);
  });
  it('the arc is searched whatever the place gate says, and counts both nodes in the order of the rule', () => {
    const g = { ...seven([1, 1, 1, 1, 1, 1, 1]), rahu: 0, ketu: 6 }; // offset 1 from Rahu, 7 from Ketu
    expect(run('with-2', input(g, null)).held.filter((h) => h.rule === 'seven-in-arc')).toEqual([
      { rule: 'seven-in-arc', kind: 'all-in-arc', arc: 'rahu' },
    ]);
    const both = { ...seven([3, 3, 3, 3, 3, 3, 3]), rahu: 3, ketu: 3 };
    expect(arc(both).map((h) => (h.kind === 'all-in-arc' ? h.arc : ''))).toEqual(['rahu', 'ketu']);
  });
});

describe('Saturn counted from the natal Moon, read at the as-of instant (computed, not a published value)', () => {
  const MOON = 4; // the probe's Moon in Simha
  const at = (when: string, saturn: number) => ({ asOf: { at: when, rashis: { saturn } } });
  const lines = (set: string, saturn: number) =>
    run(set, input({ moon: MOON }, 0, at('2026-11-26T00:00:00Z', saturn))).held.filter((h) =>
      h.rule.startsWith('saturn-'),
    );
  it.each([
    ['2020-01-01T00:00:00Z', 8, 5, 0, 0],
    ['2024-06-01T00:00:00Z', 10, 7, 0, 0],
    ['2026-11-26T00:00:00Z', 11, 8, 0, 1],
    ['2029-06-01T00:00:00Z', 0, 9, 0, 0],
  ])(
    'as of %s Saturn is in rashi %i, house %i from the Moon: %i line under saturn-moon-3 and %i under saturn-moon-5',
    (when, saturn, house, three, five) => {
      expect(houseFrom(saturn, MOON)).toBe(house);
      const r = (set: string) =>
        run(set, input({ moon: MOON }, 0, at(when, saturn))).held.filter((h) =>
          h.rule.startsWith('saturn-'),
        );
      expect(r('with-2')).toHaveLength(three);
      const wide = r('wide');
      expect(wide).toHaveLength(five);
      if (five)
        expect(wide[0]).toEqual({
          rule: 'saturn-moon-5',
          kind: 'house-from',
          subject: 'saturn',
          reference: 'moon',
          house: 8,
          as_of: when,
        });
    },
  );
  it('the three houses 12, 1 and 2 are held by the default set, and 4 and 8 more by the wide set; a line has the as-of instant', () => {
    const held = (set: string, saturn: number) =>
      lines(set, saturn).map((h) => (h.kind === 'house-from' ? h.house : 0));
    expect([3, 4, 5, 2].map((s) => held('with-2', s))).toEqual([[12], [1], [2], []]);
    expect([3, 4, 5, 7, 11, 2].map((s) => held('wide', s))).toEqual([[12], [1], [2], [4], [8], []]);
    expect(lines('with-2', 4)[0]).toMatchObject({ as_of: '2026-11-26T00:00:00Z', house: 1 });
  });
  it('a line of a rule read at birth has no as_of', () => {
    const r = run('with-2', input({ mars: 7, moon: 4 }, 0, at('2026-11-26T00:00:00Z', 4)));
    expect(
      r.held.filter((h) => h.kind === 'house-from' && h.rule === 'mars-with-2' && 'as_of' in h),
    ).toEqual([]);
  });
  it('an instant that cannot be computed is not searched, with the reason, and the rest is unchanged', () => {
    for (const asOf of [
      undefined,
      { reason: 'ephemeris_not_loaded' as const },
      { at: '2026-11-26T00:00:00Z', rashis: {} },
    ]) {
      const r = run('with-2', input({ mars: 7, moon: 4, venus: 9 }, 0, asOf ? { asOf } : {}));
      expect(r.not_searched).toEqual([
        { rule: 'saturn-moon-3', reference: 'moon', reason: 'ephemeris_not_loaded' },
      ]);
      expect(mars(r.held)).toEqual(['lagna:8', 'moon:4']);
    }
  });
  it('with the Moon in Mesha the twelve signs of Saturn give the houses 1 to 12 in order', () => {
    const houses = Array.from({ length: 12 }, (_, s) => houseFrom(s, 0));
    expect(houses).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it('the grahas that the as-of rules of a set read are named, so only those bodies are computed', () => {
    for (const set of ['with-2', 'core', 'wide'])
      expect(asOfSubjects(RULES, set)).toEqual(['saturn']);
    expect(asOfSubjects(RULES)).toEqual(['saturn']);
    expect(
      asOfSubjects({ ...RULES, sets: [{ id: 'none', rules: ['mars-core'] }], default_set: 'none' }),
    ).toEqual([]);
  });
});

describe('what a result holds (synthetic geometry; computed, not a published value)', () => {
  const g = { mars: 7, moon: 4, venus: 9 };
  it('lists the ids searched, in the order of the set, and nothing is counted: a rule that did not hold has no entry', () => {
    const r = run(
      null,
      input(g, 0, { asOf: { at: '2026-11-26T00:00:00Z', rashis: { saturn: 9 } } }),
    );
    expect(Object.keys(r)).toEqual(['ok', 'set', 'searched', 'held', 'not_searched']);
    expect(r.set).toBe('with-2');
    expect(r.searched).toEqual(['mars-with-2', 'seven-in-arc', 'saturn-moon-3']);
    expect(r.held.map((h) => h.rule)).toEqual(['mars-with-2', 'mars-with-2']); // Saturn, the arc and Venus did not hold: no entry
    expect(r.not_searched).toEqual([]);
    expect(run('core', input(g, 0)).searched).toEqual([
      'mars-core',
      'seven-in-arc',
      'saturn-moon-3',
    ]);
    expect(run('wide', input(g, 0)).searched).toEqual([
      'mars-wide',
      'seven-in-arc',
      'saturn-moon-5',
    ]);
  });
  it('a set the pack lacks is a result, never a guess', () => {
    expect(ruleHeld(RULES, 'nope', input(g, 0))).toEqual({ ok: false, reason: 'rule_set_unknown' });
  });
  it('is a function of its inputs: the same inputs give the same lines', () => {
    expect(JSON.stringify(ruleHeld(RULES, null, input(g, 0)))).toBe(
      JSON.stringify(ruleHeld(RULES, null, input(g, 0))),
    );
    expect(NINE_GRAHAS).toHaveLength(9);
  });
});

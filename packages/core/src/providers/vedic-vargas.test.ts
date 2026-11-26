// The divisional-chart evaluator (MM.5b): the closed rule vocabulary on the built-in tables of docs/handoffs/mm-5b-status.md section 6.1.
// Fixtures: PUB (published or printed: X1 to X6), RULE (sign-level examples of the rule text: X7 to X14), and everything else is worked by hand
// from the rule with the steps written out, or computed, and says `computed, not a published value` in its name. The sign base is the rashi
// index (0 = Mesha), so a test converts the status files' names with `MESHA_NAMES` and the English names below.
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { VEDIC_GRAHAS } from './chart-data-vedic.js';
import { parseVedicBlocks } from './vedic-blocks-data.js';
import {
  D60_ORACLE_SAMPLE,
  HELD_VARGAS_YAML,
  MESHA_NAMES,
  PROBE_RENDER,
  VARGAS_YAML,
} from './vedic-blocks-test-util.js';
import {
  classOfRashi,
  NINE_GRAHAS,
  partIndex,
  VARGA_CLASSES,
  type VargaRule,
  type VargasData,
  vargaChart,
  vargaSign,
  vargaSignAt,
} from './vedic-vargas.js';

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];
/** The longitude `deg` degrees into the English-named sign. */
const at = (sign: (typeof SIGNS)[number], deg: number) => SIGNS.indexOf(sign) * 30 + deg;
const name = (rashi: number) => SIGNS[rashi];

const read = (yaml: string): VargasData => {
  const r = parseVedicBlocks({ './vargas.yaml': parse(yaml) }, ['vargas']);
  expect(r.problems).toEqual([]);
  return r.data.vargas as VargasData;
};
const DATA = read(VARGAS_YAML);
const table = (id: string) => DATA.tables.find((t) => t.id === id) as VargasData['tables'][number];
const rule = (n: number, tableId = 'bphs'): VargaRule =>
  table(tableId).rules.find((r) => r.varga === n) as VargaRule;
const D = (n: number, longitude: number, tableId = 'bphs') =>
  name(vargaSign(rule(n, tableId), longitude));

describe('the class sets and the shared constants', () => {
  it('odd/even, movable/fixed/dual and fire/earth/air/water each partition the twelve signs, as the status lists them (1 = Aries)', () => {
    const members = (by: 'parity' | 'modality' | 'element', c: string) =>
      Array.from({ length: 12 }, (_, i) => i).filter((i) => classOfRashi(by, i) === c);
    expect(members('parity', 'odd')).toEqual([0, 2, 4, 6, 8, 10]);
    expect(members('modality', 'movable')).toEqual([0, 3, 6, 9]);
    expect(members('modality', 'fixed')).toEqual([1, 4, 7, 10]);
    expect(members('modality', 'dual')).toEqual([2, 5, 8, 11]);
    expect(members('element', 'fire')).toEqual([0, 4, 8]);
    expect(members('element', 'earth')).toEqual([1, 5, 9]);
    expect(members('element', 'air')).toEqual([2, 6, 10]);
    expect(members('element', 'water')).toEqual([3, 7, 11]);
    for (const by of ['all', 'parity', 'modality', 'element'] as const) {
      const all = VARGA_CLASSES[by].flatMap((c) =>
        Array.from({ length: 12 }, (_, i) => i).filter((i) => classOfRashi(by, i) === c),
      );
      expect(all.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    }
  });
  it('the nine grahas of a row are the grahas of the Vedic provider, in its order', () => {
    expect([...NINE_GRAHAS]).toEqual([...VEDIC_GRAHAS]);
  });
});

describe('the Navamsa first (F1, hand-worked from the BPHS rule; computed, not a published value)', () => {
  // movable: start = the natal sign; fixed: the 9th from it; dual: the 5th from it; part p = floor(d x 9 / 30) + 1; sign = start + (p - 1).
  it.each([
    ['Aries 0 deg: movable, from Aries, p = 1', 0, 'Aries'],
    ['Aries 15 deg: p = floor(4.5) + 1 = 5, Aries + 4', 15, 'Leo'],
    ['Taurus 15 deg: fixed, the 9th from Taurus = Capricorn, p = 5, Capricorn + 4', 45, 'Taurus'],
    ['Gemini 15 deg: dual, the 5th from Gemini = Libra, p = 5, Libra + 4', 75, 'Aquarius'],
    [
      'Pisces 29.9999: dual, the 5th from Pisces = Cancer, p = floor(8.99997) + 1 = 9, Cancer + 8',
      359.9999,
      'Pisces',
    ],
    [
      'the Moon of the probe, Leo 20.90938: fixed, the 9th from Leo = Aries, p = 7, Aries + 6',
      140.90938042526358,
      'Libra',
    ],
    [
      'Cancer 10 deg is exactly on a boundary: 10 x 9 / 30 = 3, p = 4 (the later part), Cancer + 3',
      100,
      'Libra',
    ],
  ])('%s -> %s', (_, longitude, expected) => {
    expect(D(9, longitude as number)).toBe(expected);
  });
  it('the boundary 10/3 degrees of a movable sign is a pair of doubles, one ulp apart: the nearest double is the later part (Taurus), the one below the earlier (Aries), F1 (computed, not a published value)', () => {
    expect(D(9, 3.3333333333333335)).toBe('Taurus');
    expect(D(9, 3.333333333333333)).toBe('Aries');
  });
  it('X14 (RULE, BPHS 6.12): the first sign of the Navamsa of the twelve natal signs is Aries, Capricorn, Libra, Cancer, repeated three times', () => {
    const first = SIGNS.map((_, i) => name(vargaSign(rule(9), i * 30 + 0.5)));
    expect(first).toEqual([
      ...['Aries', 'Capricorn', 'Libra', 'Cancer'],
      ...['Aries', 'Capricorn', 'Libra', 'Cancer'],
      ...['Aries', 'Capricorn', 'Libra', 'Cancer'],
    ]);
  });
});

describe('published and printed values (PUB) and the sign-level examples of the rule text (RULE)', () => {
  it('X1 (PUB, Santhanam note): Venus at Capricorn 13 deg 25 min is Pisces in the Shashtiamsa, counted from the natal sign; counted from Aries it would be Gemini', () => {
    expect(D(60, 283.4167)).toBe('Pisces');
    expect(D(60, 283.4167, 'd60-from-aries')).toBe('Gemini');
  });
  it('X2 (PUB, Sharma p. 131 as moira transcribes it): Gemini 26 deg 31 min 54 s is Scorpio (counted from Aries: Virgo)', () => {
    expect(D(60, 86.5317)).toBe('Scorpio');
    expect(D(60, at('Gemini', 26 + 31 / 60 + 54 / 3600))).toBe('Scorpio');
    expect(D(60, 86.5317, 'd60-from-aries')).toBe('Virgo');
  });
  it.each([
    ['X3 (PUB, Sharma p. 132): 0.25 deg, each sign to itself', 0.25, (i: number) => i],
    ['X4 (PUB, Sharma p. 134): 12.75 deg, the next sign', 12.75, (i: number) => (i + 1) % 12],
    ['X5 (PUB, Sharma p. 136): 29.75 deg, the sign before', 29.75, (i: number) => (i + 11) % 12],
  ])('%s, and counted from Aries it fails for every natal sign but Aries', (_, deg, expected) => {
    for (let i = 0; i < 12; i++) {
      expect(vargaSign(rule(60), i * 30 + deg)).toBe(expected(i));
    }
    const failing = Array.from({ length: 12 }, (_, i) => i).filter(
      (i) => vargaSign(rule(60, 'd60-from-aries'), i * 30 + deg) !== expected(i),
    );
    expect(failing.length).toBeGreaterThanOrEqual(11);
    expect(failing).not.toContain(0);
  });
  it('X6 and X13 (PUB, the printed Trimshamsa table): odd signs Aries, Aquarius, Sagittarius, Gemini, Libra at 5, 5, 8, 7 and 5 degrees; even signs Taurus, Virgo, Pisces, Capricorn, Scorpio at 5, 7, 8, 5 and 5', () => {
    const odd = [2, 7, 14, 21, 28].map((d) => D(30, at('Aries', d)));
    expect(odd).toEqual(['Aries', 'Aquarius', 'Sagittarius', 'Gemini', 'Libra']);
    const even = [2, 8, 15, 22, 28].map((d) => D(30, at('Taurus', d)));
    expect(even).toEqual(['Taurus', 'Virgo', 'Pisces', 'Capricorn', 'Scorpio']);
    // every odd and every even sign of the zodiac uses its parity's list
    for (let i = 0; i < 12; i += 2)
      expect([2, 7, 14, 21, 28].map((d) => D(30, i * 30 + d))).toEqual(odd);
    for (let i = 1; i < 12; i += 2)
      expect([2, 8, 15, 22, 28].map((d) => D(30, i * 30 + d))).toEqual(even);
  });
  it('X7 (RULE): the four parts of the Chaturthamsa of Aries are Aries, Cancer, Libra and Capricorn', () => {
    expect([1, 8, 16, 24].map((d) => D(4, at('Aries', d)))).toEqual([
      'Aries',
      'Cancer',
      'Libra',
      'Capricorn',
    ]);
  });
  it('X8 (RULE): the twelve parts of the Dwadashamsa of Aries are the twelve signs in order', () => {
    expect(Array.from({ length: 12 }, (_, k) => D(12, at('Aries', 2.5 * k + 1)))).toEqual(SIGNS);
  });
  it('X9 (RULE): the seven parts of the Saptamsa of Taurus are Scorpio, Sagittarius, Capricorn, Aquarius, Pisces, Aries, Taurus', () => {
    const step = 30 / 7;
    expect(Array.from({ length: 7 }, (_, k) => D(7, at('Taurus', step * k + 0.5)))).toEqual([
      ...['Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius'],
      ...['Pisces', 'Aries', 'Taurus'],
    ]);
  });
  it('X10 (RULE, the Hora table): Aries 10 and 20 deg are Leo and Cancer, Taurus 10 and 20 deg are Cancer and Leo (two equal halves of 15 degrees)', () => {
    expect([10, 20].map((d) => D(2, at('Aries', d)))).toEqual(['Leo', 'Cancer']);
    expect([10, 20].map((d) => D(2, at('Taurus', d)))).toEqual(['Cancer', 'Leo']);
  });
  it('X11 (RULE, the decanate table): Aries 5, 15, 25 deg are Aries, Leo, Sagittarius; Taurus 5, 15, 25 deg are Taurus, Virgo, Capricorn', () => {
    expect([5, 15, 25].map((d) => D(3, at('Aries', d)))).toEqual(['Aries', 'Leo', 'Sagittarius']);
    expect([5, 15, 25].map((d) => D(3, at('Taurus', d)))).toEqual(['Taurus', 'Virgo', 'Capricorn']);
  });
  it('X12 (RULE, the Bhamsha note): Taurus 5 deg is Scorpio in the Saptavimshamsa (earth: from Cancer, part 5 of 27)', () => {
    expect(D(27, at('Taurus', 5))).toBe('Scorpio');
  });
});

describe('the sixteen divisions of the default table', () => {
  // F2 (computed, not a published value; each cell worked by hand in the status 7.4 and by a second path). Cancer 10 deg is an even, movable, water sign
  // (L = 100); Aquarius 22.5 deg an odd, fixed, air sign (L = 322.5). A boundary of a division goes to the later part.
  const F2: [number, string, string][] = [
    [1, 'Cancer', 'Aquarius'],
    [2, 'Cancer', 'Cancer'],
    [3, 'Scorpio', 'Libra'],
    [4, 'Libra', 'Scorpio'],
    [7, 'Pisces', 'Cancer'],
    [9, 'Libra', 'Aries'],
    [10, 'Gemini', 'Virgo'],
    [12, 'Scorpio', 'Scorpio'],
    [16, 'Virgo', 'Leo'],
    [20, 'Libra', 'Pisces'],
    [24, 'Pisces', 'Aquarius'],
    [27, 'Libra', 'Gemini'],
    [30, 'Virgo', 'Gemini'],
    [40, 'Scorpio', 'Libra'],
    [45, 'Cancer', 'Taurus'],
    [60, 'Pisces', 'Scorpio'],
  ];
  it.each(F2)(
    'F2 D%i: Cancer 10 deg is %s and Aquarius 22.5 deg is %s (computed, not a published value)',
    (n, cancer, aquarius) => {
      expect(D(n, 100)).toBe(cancer);
      expect(D(n, 322.5)).toBe(aquarius);
    },
  );
  it('F3: the other two tables (computed, not a published value): D60 counted from Aries gives Sagittarius and Capricorn, and the half-sign Hora gives Scorpio and Capricorn, for the same two longitudes', () => {
    expect(D(60, 100, 'd60-from-aries')).toBe('Sagittarius');
    expect(D(60, 322.5, 'd60-from-aries')).toBe('Capricorn');
    expect(D(2, 100, 'd2-parivritti')).toBe('Scorpio');
    expect(D(2, 322.5, 'd2-parivritti')).toBe('Capricorn');
  });
  it("the half-sign Hora is PyJHora's tuples on its 24 cells: the first and second half of the signs, Aries to Pisces, then the same six pairs again (computed, not a published value)", () => {
    const pairs = [
      ...[
        [1, 2],
        [4, 3],
        [5, 6],
        [8, 7],
        [9, 10],
        [12, 11],
      ],
    ];
    for (let i = 0; i < 12; i++) {
      const [first, second] = pairs[i % 6] as number[];
      expect(vargaSign(rule(2, 'd2-parivritti'), i * 30 + 5)).toBe((first as number) - 1);
      expect(vargaSign(rule(2, 'd2-parivritti'), i * 30 + 20)).toBe((second as number) - 1);
    }
  });
  it('F4: the probe chart through the sixteen divisions of the Shodasavarga, 160 cells of the status render (computed, not a published value)', () => {
    const lon: Record<string, number> = {
      Lagna: 9.023164130582593,
      Sun: 271.1234556148152,
      Moon: 140.90938042526358,
      Mars: 236.0245029602482,
      Mercury: 257.7921297915834,
      Jupiter: 69.6715383854981,
      Venus: 277.10007169509885,
      Saturn: 263.56602543446917,
      Rahu: 292.85123554897376,
      Ketu: 112.85123554897376,
    };
    const rows = PROBE_RENDER.split('\n').filter((l) => /^\| D\d+ /.test(l));
    expect(rows).toHaveLength(16);
    const header = (PROBE_RENDER.split('\n').find((l) => l.startsWith('| Varga')) as string)
      .split('|')
      .map((c) => c.trim());
    const columns = header.slice(3, 13);
    expect(columns).toEqual(Object.keys(lon));
    let cells = 0;
    for (const line of rows) {
      const c = line.split('|').map((x) => x.trim());
      const n = Number((c[1] as string).slice(1));
      columns.forEach((col, i) => {
        expect(MESHA_NAMES[vargaSign(rule(n), lon[col] as number)], `D${n} ${col}`).toBe(c[3 + i]);
        cells++;
      });
    }
    expect(cells).toBe(160);
  });
  it('the Shodasavarga set of the pack lists exactly these sixteen, and the chart of the probe is the render above in set order (computed, not a published value)', () => {
    const chart = vargaChart(
      DATA,
      {},
      Object.fromEntries(
        NINE_GRAHAS.map((g, i) => [
          g,
          [
            271.1234556148152, 140.90938042526358, 236.0245029602482, 257.7921297915834,
            69.6715383854981, 277.10007169509885, 263.56602543446917, 292.85123554897376,
            112.85123554897376,
          ][i],
        ]),
      ) as Record<(typeof NINE_GRAHAS)[number], number>,
      9.023164130582593,
    );
    expect(chart.ok).toBe(true);
    if (!chart.ok) return;
    expect(chart.rows.map((r) => r.varga)).toEqual([
      1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60,
    ]);
    const d9 = chart.rows.find((r) => r.varga === 9);
    expect(MESHA_NAMES[d9?.lagna as number]).toBe('Mithuna');
    expect(Object.values(d9?.grahas ?? {}).map((i) => MESHA_NAMES[i])).toEqual([
      ...['Makara', 'Tula', 'Kumbha', 'Kanya', 'Dhanu', 'Meena'],
      ...['Vrischika', 'Karka', 'Makara'],
    ]);
    expect(Object.keys(d9?.grahas ?? {})).toEqual([...NINE_GRAHAS]);
  });
});

describe('boundaries: the later part, no tolerance', () => {
  it('F6 (computed, not a published value): the Trimshamsa on a cut point goes to the later range, where PyJHora and jyotishganit take the earlier one', () => {
    expect(D(30, 5)).toBe('Aquarius'); // Aries 5.0: the range 5 to 10 (the earlier-range reading says Aries)
    expect(D(30, 42)).toBe('Pisces'); // Taurus 12.0: the range 12 to 20 (the earlier-range reading says Virgo)
    expect(D(30, 47)).toBe('Pisces'); // Taurus 17.0, inside a range
    expect(D(30, 4.999999999999999)).toBe('Aries');
  });
  it('every part boundary that is a whole arcsecond goes to the later part, for every rule of the three tables, on the degrees into the sign (computed, not a published value)', () => {
    let checked = 0;
    for (const t of DATA.tables)
      for (const r of t.rules)
        for (let rashi = 0; rashi < 12; rashi++) {
          const bounds: number[] =
            r.kind === 'parts'
              ? Array.from({ length: r.parts - 1 }, (_, k) => ((k + 1) * 108000) / r.parts)
              : (Array.isArray(r.ranges)
                  ? (r.ranges[rashi] ?? [])
                  : (r.ranges[classOfRashi(r.by as 'parity', rashi)] ?? [])
                )
                  .slice(0, -1)
                  .map((x) => x.to * 3600);
          bounds.forEach((sec, k) => {
            if (!Number.isInteger(sec)) return; // D7 has no boundary on a whole arcsecond
            expect(
              partIndex(r, rashi, sec / 3600),
              `D${r.varga} ${t.id} rashi ${rashi} at ${sec}"`,
            ).toBe(k + 1);
            expect(
              partIndex(r, rashi, (sec - 1) / 3600),
              `D${r.varga} ${t.id} rashi ${rashi} at ${sec - 1}"`,
            ).toBe(k);
            checked++;
          });
        }
    expect(checked).toBeGreaterThan(3800);
  });
  it('a boundary that is an exactly representable longitude goes to the later part on the absolute longitude too (D2, D3, D4, D10, D12, D16, D20, D24, D40, D60 and the Trimshamsa), computed, not a published value', () => {
    for (const n of [2, 3, 4, 10, 12, 16, 20, 24, 40, 60])
      for (let rashi = 0; rashi < 12; rashi++) {
        const r = rule(n);
        if (r.kind !== 'parts') continue;
        for (let k = 1; k < r.parts; k++) {
          const b = (k * 30) / r.parts;
          if (!Number.isInteger(b * 2 ** 10)) continue; // a dyadic boundary only
          expect(partIndex(r, rashi, b), `D${n} part ${k}`).toBe(k);
          const L = rashi * 30 + b;
          expect(vargaSignAt(r, rashi, L - rashi * 30)).toBe(vargaSignAt(r, rashi, b));
        }
      }
  });
  it('a longitude of 360 deg or more, or below 0, is wrapped, and one that rounds up to the next sign belongs to the next sign (computed, not a published value)', () => {
    expect(vargaSign(rule(9), 360 + 15)).toBe(vargaSign(rule(9), 15));
    expect(vargaSign(rule(9), -15)).toBe(vargaSign(rule(9), 345));
    expect(vargaSign(rule(1), 29.999999999999996)).toBe(0);
    expect(vargaSign(rule(1), 30)).toBe(1);
  });
});

describe('D60 (computed, not a published value except where marked)', () => {
  it('counted from the natal sign it agrees with PyJHora and Maitreya on a sample of 60 cases of the moira oracle, every 76th of 4,552 including the ulp boundaries (moira, MIT)', () => {
    expect(D60_ORACLE_SAMPLE).toHaveLength(60);
    for (const [lon, expected] of D60_ORACLE_SAMPLE)
      expect(vargaSign(rule(60), lon), `L = ${lon}`).toBe(expected);
  });
  it('counted from Aries it differs from the natal-sign count in 11 of the 12 natal signs at every degree, and is the same for Aries', () => {
    for (const deg of [0.25, 3.1, 9.9, 17.5, 22.2, 29.9]) {
      const diff = Array.from({ length: 12 }, (_, i) => i).filter(
        (i) =>
          vargaSign(rule(60), i * 30 + deg) !== vargaSign(rule(60, 'd60-from-aries'), i * 30 + deg),
      );
      expect(diff).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    }
  });
});

describe('the rule is not the absolute rule floor(n L / 30) mod 12, except for some divisions (computed, not a published value)', () => {
  const absolute = (n: number, L: number) => Math.floor((L * n) / 30) % 12;
  // 12 signs by 210 points at a step of 1/7 degree, the sample of the status 3.7
  const grid = Array.from({ length: 12 }, (_, s) =>
    Array.from({ length: 210 }, (_, i) => 30 * s + i / 7),
  ).flat();
  // the same grid shifted by half a step, so that no point lies on a part boundary and the comparison does not depend on an ulp
  const shifted = grid.map((L) => L + 1 / 14);
  it.each([7, 9, 16, 20, 27])('D%i equals the absolute rule at all 2,520 points', (n) => {
    expect(shifted.filter((L) => vargaSign(rule(n), L) !== absolute(n, L))).toEqual([]);
  });
  it.each([
    [3, 2240],
    [4, 2205],
    [10, 1890],
    [12, 2310],
    [24, 2520],
    [40, 2100],
    [45, 2310],
    [60, 2310],
  ])('D%i differs from it at %i of the 2,520 points', (n, count) => {
    expect(grid.filter((L) => vargaSign(rule(n), L) !== absolute(n, L))).toHaveLength(count);
  });
});

describe('the part sweep: every 0.01 degree of all twelve signs visits the parts 0 to parts - 1, once each and in order (computed, not a published value)', () => {
  const all = DATA.tables.flatMap((t) => t.rules.map((r) => [`D${r.varga} ${t.id}`, r] as const));
  it.each(all)('%s', (_, r) => {
    for (let rashi = 0; rashi < 12; rashi++) {
      const seen: number[] = [];
      for (let i = 0; i < 3000; i++) {
        const k = partIndex(r, rashi, i / 100);
        if (seen[seen.length - 1] !== k) seen.push(k);
      }
      expect(seen, `rashi ${rashi}`).toEqual(Array.from({ length: seen.length }, (_, k) => k));
      const expected =
        r.kind === 'parts'
          ? r.parts
          : (Array.isArray(r.ranges)
              ? (r.ranges[rashi] ?? [])
              : (r.ranges[classOfRashi(r.by as 'parity', rashi)] ?? [])
            ).length;
      expect(seen).toHaveLength(expected);
    }
  });
});

describe('the held rows: D5, D6, D8 and D11 are written in the same vocabulary (computed, not a published value)', () => {
  const held = parse(HELD_VARGAS_YAML) as { names: unknown[]; rules: unknown[] };
  const doc = parse(VARGAS_YAML) as {
    names: unknown[];
    tables: Record<string, { rules: unknown[] }>;
  };
  doc.names.push(...held.names);
  (doc.tables.bphs as { rules: unknown[] }).rules.push(...held.rules);
  const wide = read(`${JSON.stringify(doc)}\n`);
  const R = (n: number) =>
    (wide.tables.find((t) => t.default) as VargasData['tables'][number]).rules.find(
      (r) => r.varga === n,
    ) as VargaRule;
  const grid = Array.from({ length: 12 }, (_, s) =>
    Array.from({ length: 210 }, (_, i) => 30 * s + (i + 0.5) / 7),
  ).flat();
  it.each([6, 8, 11])(
    'D%i equals the absolute rule floor(n L / 30) mod 12 at 2,520 points',
    (n) => {
      expect(grid.filter((L) => vargaSign(R(n), L) !== Math.floor((L * n) / 30) % 12)).toEqual([]);
    },
  );
  it('D11 starts at the mirror of the natal sign (a list of twelve) and D5 has the sign lists of the Trimshamsa on parts of 6 degrees', () => {
    expect(MESHA_NAMES[vargaSign(R(11), at('Taurus', 1))]).toBe('Meena');
    const sign = (i: number) => vargaSign(R(5), at('Aries', i * 6 + 1));
    expect([0, 1, 2, 3, 4].map(sign)).toEqual([0, 10, 8, 2, 6]); // Aries, Aquarius, Sagittarius, Gemini, Libra
    const even = (i: number) => vargaSign(R(5), at('Taurus', i * 6 + 1));
    expect([0, 1, 2, 3, 4].map(even)).toEqual([1, 5, 11, 9, 7]); // Taurus, Virgo, Pisces, Capricorn, Scorpio
  });
});

describe('the chart of a set', () => {
  const lon = Object.fromEntries(NINE_GRAHAS.map((g, i) => [g, 10 + 33 * i])) as Record<
    (typeof NINE_GRAHAS)[number],
    number
  >;
  it('names the set and the rules, keeps the set order and gives the Latin names of its divisions', () => {
    const c = vargaChart(DATA, { set: 'shadvarga' }, lon, null);
    expect(c.ok && [c.set, c.set_latin, c.rules, c.rows.map((r) => r.varga)]).toEqual([
      'shadvarga',
      'Shadvarga',
      'bphs',
      [1, 2, 3, 9, 12, 30],
    ]);
    expect(c.ok && c.labels).toEqual({
      1: 'Rashi',
      2: 'Hora',
      3: 'Drekkana',
      9: 'Navamsa',
      12: 'Dwadashamsa',
      30: 'Trimshamsa',
    });
    expect(c.ok && Object.keys(c.labels)).toEqual(['1', '2', '3', '9', '12', '30']);
  });
  it('a missing Ascendant gives null in every row and changes nothing else', () => {
    const a = vargaChart(DATA, {}, lon, null);
    const b = vargaChart(DATA, {}, lon, 100);
    expect(a.ok && b.ok && a.rows.map((r) => r.lagna).every((x) => x === null)).toBe(true);
    expect(a.ok && b.ok && a.rows.map((r) => r.grahas)).toEqual(
      b.ok && a.ok ? b.rows.map((r) => r.grahas) : [],
    );
    expect(b.ok && b.rows.every((r) => typeof r.lagna === 'number')).toBe(true);
  });
  it('a table that is not the default takes the other divisions from the default table', () => {
    const base = vargaChart(DATA, {}, lon, 100);
    const alt = vargaChart(DATA, { rules: 'd60-from-aries' }, lon, 100);
    if (!base.ok || !alt.ok) throw new Error('not ok');
    expect(alt.rules).toBe('d60-from-aries');
    expect(
      alt.rows
        .filter((r, i) => JSON.stringify(r) !== JSON.stringify(base.rows[i]))
        .map((r) => r.varga),
    ).toEqual([60]);
    const hora = vargaChart(DATA, { set: 'shadvarga', rules: 'd2-parivritti' }, lon, 100);
    expect(hora.ok && hora.rows.map((r) => r.varga)).toEqual([1, 2, 3, 9, 12, 30]);
  });
  it('an id the pack lacks is a result, never a guess: set_unknown or rules_unknown', () => {
    expect(vargaChart(DATA, { set: 'nope' }, lon, null)).toEqual({
      ok: false,
      reason: 'set_unknown',
    });
    expect(vargaChart(DATA, { rules: 'nope' }, lon, null)).toEqual({
      ok: false,
      reason: 'rules_unknown',
    });
    expect(vargaChart(DATA, { set: null, rules: null }, lon, null).ok).toBe(true);
  });
  it('is a function of its inputs: the same inputs give the same rows', () => {
    expect(JSON.stringify(vargaChart(DATA, {}, lon, 7))).toBe(
      JSON.stringify(vargaChart(DATA, {}, lon, 7)),
    );
  });
});

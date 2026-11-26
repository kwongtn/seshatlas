// The Feng Shui arithmetic (SPEC §12.14, MM.7) on the built-in pack. Labels in the test names: `published` is a worked value a page
// prints; `equal to the published chart` is a chart that the status file recomputed with its own arithmetic and found equal to the
// Wikibooks chart (CC BY-SA), recomputed here and not copied; `computed, not a published value` is any other vector. No published
// chart is copied into the repository (owner question 1, answer a).
import { beforeAll, describe, expect, it } from 'vitest';
import { COMPASS } from './chart-data-feng-shui.js';
import {
  annualOf,
  annualStar,
  branchOfYear,
  fly,
  flyingOf,
  kuaOf,
  kuaRaw,
  monthOf,
  mountainIndex,
  periodOfYear,
  to19,
} from './feng-shui-kernel.js';
import { type FengShuiPack, grid3, loadFengShuiPack, tablesOf } from './feng-shui-test-util.js';

let t: ReturnType<typeof tablesOf>;
beforeAll(async () => {
  const pack: FengShuiPack = await loadFengShuiPack();
  t = tablesOf(pack);
});

describe('the Kua number', () => {
  it('takes a number into 1 to 9 with a multiple of 9 as 9', () => {
    expect([to19(0), to19(9), to19(10), to19(-1), to19(-8), to19(18), to19(1)]).toEqual([
      9, 9, 1, 8, 1, 9, 1,
    ]);
  });

  it('reproduces the seven published worked values (a blog, a news article about 2005, a blog)', () => {
    const published: [number, 'male' | 'female', number][] = [
      [1981, 'male', 1],
      [2000, 'male', 9],
      [1973, 'female', 6],
      [2005, 'male', 4],
      [2005, 'female', 2],
      [1976, 'male', 6],
      [1982, 'female', 6],
    ];
    for (const [y, g, want] of published)
      expect(kuaOf(t.mansions, y, g).number, `${y} ${g}`).toBe(want);
  });

  it('equals the digit-sum form for every year 1000 to 3000 and both genders (computed, not a published value)', () => {
    const digits = (y: number) => {
      let n = y;
      while (n > 9) n = [...String(n)].reduce((a, c) => a + Number(c), 0);
      return n === 0 ? 9 : n;
    };
    for (let y = 1000; y <= 3000; y++) {
      expect(kuaRaw(y, 'male'), `${y} male`).toBe(to19(11 - digits(y)));
      expect(kuaRaw(y, 'female'), `${y} female`).toBe(to19(digits(y) + 4));
    }
  });

  it('replaces a raw 5 by the pack row, a man 2 and a woman 8, and says so (1995 man, 1990 woman; computed, not a published value)', () => {
    expect(kuaOf(t.mansions, 1995, 'male')).toMatchObject({ raw: 5, number: 2, converted: true });
    expect(kuaOf(t.mansions, 1990, 'female')).toMatchObject({ raw: 5, number: 8, converted: true });
    expect(kuaOf(t.mansions, 1981, 'male')).toMatchObject({ raw: 1, number: 1, converted: false });
    // a woman born in a year whose raw number is 5 is not read as a man
    expect(kuaOf(t.mansions, 1995, 'female').number).not.toBe(2);
  });

  it('gives Kua 4 the trigram xun, the east group and the eight directions of the table, in compass order (computed, not a published value)', () => {
    const k = kuaOf(t.mansions, 2023, 'male');
    expect([k.number, k.trigram, k.group]).toEqual([4, 'xun', 'east']);
    expect(k.mansions.map((m) => m.direction)).toEqual([...COMPASS]);
    expect(Object.fromEntries(k.mansions.map((m) => [m.id, m.direction]))).toEqual({
      'fu-wei': 'SE',
      'sheng-qi': 'N',
      'tian-yi': 'S',
      'yan-nian': 'E',
      'huo-hai': 'NW',
      'jue-ming': 'NE',
      'wu-gui': 'SW',
      'liu-sha': 'W',
    });
  });

  it('puts every Kua number in the group of the pack and every mansion once in each row', () => {
    for (const row of t.mansions.rows) {
      const k = kuaOf(t.mansions, 1900 + row.kua, 'male'); // any year whose raw number is some Kua; the row is read by number
      expect(new Set(k.mansions.map((m) => m.id)).size).toBe(8);
    }
    for (let y = 1900; y <= 2100; y++)
      for (const g of ['male', 'female'] as const) {
        const k = kuaOf(t.mansions, y, g);
        expect([1, 2, 3, 4, 6, 7, 8, 9], `${y} ${g}`).toContain(k.number);
        expect(k.group).toBe([1, 3, 4, 9].includes(k.number) ? 'east' : 'west');
      }
  });
});

describe('the mountain of a facing', () => {
  it('reads an edge as the later mountain, and 0 and 359.9999 as zi (status 7.4; computed, not a published value)', () => {
    const want: [number, string][] = [
      [0, 'zi'],
      [7.4999, 'zi'],
      [7.5, 'gui'],
      [352.5, 'zi'],
      [352.4999, 'ren'],
      [359.9999, 'zi'],
      [82.5, 'mao'],
      [97.4999, 'mao'],
      [97.5, 'yi'],
      [180, 'wu'],
      [337.5, 'ren'],
      [345, 'ren'],
    ];
    for (const [d, id] of want)
      expect(t.mountains.mountains[mountainIndex(t.mountains, d)]?.id, `${d}`).toBe(id);
  });

  it('is not moved across an edge by a facing a hair under it (7.499999999999999 is zi, 22.499999999999996 is gui)', () => {
    expect(t.mountains.mountains[mountainIndex(t.mountains, 7.499999999999999)]?.id).toBe('zi');
    expect(t.mountains.mountains[mountainIndex(t.mountains, 22.499999999999996)]?.id).toBe('gui');
  });

  it('equals floor(((facing + 7.5) mod 360) / 15) at every quarter degree (computed, not a published value)', () => {
    for (let d = 0; d < 360; d += 0.25)
      expect(mountainIndex(t.mountains, d), `${d}`).toBe(Math.floor(((d + 7.5) % 360) / 15));
  });

  it('refuses 360, a negative facing and anything that is not a finite number', () => {
    for (const d of [360, 360.0001, -0.0001, -1, Number.NaN, Number.POSITIVE_INFINITY, 1000])
      expect(() => mountainIndex(t.mountains, d), `${d}`).toThrow(RangeError);
  });
});

describe('the flight of a plate', () => {
  it('flies along the path c, nw, w, ne, s, n, sw, e, se forward and in reverse (computed, not a published value)', () => {
    expect(grid3(t.stars, fly(t.stars, 5, true))).toBe('4 9 2 / 3 5 7 / 8 1 6');
    // centre 5 forward: nw 6, w 7, ne 8, s 9, n 1, sw 2, e 3, se 4
    expect(fly(t.stars, 5, true)).toEqual({
      c: 5,
      nw: 6,
      w: 7,
      ne: 8,
      s: 9,
      n: 1,
      sw: 2,
      e: 3,
      se: 4,
    });
    // centre 5 in reverse: nw 4, w 3, ne 2, s 1, n 9, sw 8, e 7, se 6
    expect(fly(t.stars, 5, false)).toEqual({
      c: 5,
      nw: 4,
      w: 3,
      ne: 2,
      s: 1,
      n: 9,
      sw: 8,
      e: 7,
      se: 6,
    });
  });
});

describe('the Flying Stars of a period and a facing', () => {
  // [name, period, facing, base, mountain centre, forward, mountain plate, water centre, forward, water plate]
  const CHARTS: [
    string,
    number,
    number,
    string,
    number,
    boolean,
    string,
    number,
    boolean,
    string,
  ][] = [
    // equal to the published charts (recomputed, not copied); FS-2 has the star 5 in the centre of the mountain plate
    [
      'FS-1 P9 75 degrees',
      9,
      75,
      '8 4 6 / 7 9 2 / 3 5 1',
      2,
      false,
      '3 7 5 / 4 2 9 / 8 6 1',
      7,
      true,
      '6 2 4 / 5 7 9 / 1 3 8',
    ],
    [
      'FS-2 P9 180 degrees',
      9,
      180,
      '8 4 6 / 7 9 2 / 3 5 1',
      5,
      false,
      '6 1 8 / 7 5 3 / 2 9 4',
      4,
      true,
      '3 8 1 / 2 4 6 / 7 9 5',
    ],
    [
      'FS-3 P8 45 degrees',
      8,
      45,
      '7 3 5 / 6 8 1 / 2 4 9',
      5,
      true,
      '4 9 2 / 3 5 7 / 8 1 6',
      2,
      true,
      '1 6 8 / 9 2 4 / 5 7 3',
    ],
    // also equal to published charts, and two property charts of status 7.7 (computed, not published values)
    [
      'P9 120 degrees',
      9,
      120,
      '8 4 6 / 7 9 2 / 3 5 1',
      1,
      true,
      '9 5 7 / 8 1 3 / 4 6 2',
      8,
      false,
      '9 4 2 / 1 8 6 / 5 3 7',
    ],
    [
      'P5 90 degrees',
      5,
      90,
      '4 9 2 / 3 5 7 / 8 1 6',
      7,
      false,
      '8 3 1 / 9 7 5 / 4 2 6',
      3,
      false,
      '4 8 6 / 5 3 1 / 9 7 2',
    ],
    [
      'P1 270 degrees',
      1,
      270,
      '9 5 7 / 8 1 3 / 4 6 2',
      8,
      true,
      '7 3 5 / 6 8 1 / 2 4 9',
      3,
      false,
      '4 8 6 / 5 3 1 / 9 7 2',
    ],
    [
      'P9 165 degrees (property, status 7.7)',
      9,
      165,
      '8 4 6 / 7 9 2 / 3 5 1',
      5,
      true,
      '4 9 2 / 3 5 7 / 8 1 6',
      4,
      false,
      '5 9 7 / 6 4 2 / 1 8 3',
    ],
    [
      'P8 165 degrees (from the date 2005-06-15, status 7.7)',
      8,
      165,
      '7 3 5 / 6 8 1 / 2 4 9',
      4,
      false,
      '5 9 7 / 6 4 2 / 1 8 3',
      3,
      true,
      '2 7 9 / 1 3 5 / 6 8 4',
    ],
  ];
  it.each(CHARTS)(
    '%s: base, mountain plate and water plate (see the label of the row)',
    (_n, period, deg, base, mc, mf, mp, wc, wf, wp) => {
      const c = flyingOf(t, deg, period);
      expect(grid3(t.stars, c.base)).toBe(base);
      expect([
        c.mountain.centre,
        c.mountain.direction === 'forward',
        grid3(t.stars, c.mountain.cells),
      ]).toEqual([mc, mf, mp]);
      expect([
        c.water.centre,
        c.water.direction === 'forward',
        grid3(t.stars, c.water.cells),
      ]).toEqual([wc, wf, wp]);
    },
  );

  it('holds for every period and sitting mountain, 216 pairs, with no published chart (computed rules of status 3.6 and 3.7)', () => {
    const list = t.mountains.mountains;
    let pairs = 0;
    for (let p = 1; p <= 9; p++)
      for (const [i, sit] of list.entries()) {
        const facingDeg = (sit.from + 7.5 + 180) % 360; // the middle of the facing mountain
        const c = flyingOf(t, facingDeg, p);
        pairs++;
        expect(c.facing.id).toBe(list[(i + 12) % 24]?.id);
        expect(c.sitting.id).toBe(sit.id);
        expect(c.mountain.centre).toBe(c.base[sit.palace]);
        expect(c.water.centre).toBe(c.base[c.facing.palace]);
        for (const plate of [c.mountain, c.water])
          expect(t.stars.flight.map((q) => plate.cells[q])).toEqual(
            t.stars.flight.map((_, k) =>
              to19(plate.direction === 'forward' ? plate.centre + k : plate.centre - k),
            ),
          );
        // the star 5 is the centre of the base plate in period 5 and enters no palace
        if (p === 5) expect([c.mountain.centre, c.water.centre]).not.toContain(5);
      }
    expect(pairs).toBe(216);
  });

  it('flies a plate with the star 5 by the palace numbered like the period: the same direction as the palace that holds the 5 in the base plate and as the mountain itself (the three statements agree)', () => {
    const list = t.mountains.mountains;
    let fives = 0;
    for (let p = 1; p <= 9; p++)
      for (const sit of list) {
        const c = flyingOf(t, (sit.from + 7.5 + 180) % 360, p);
        for (const [plate, used] of [
          [c.mountain, c.sitting],
          [c.water, c.facing],
        ] as const) {
          if (plate.centre !== 5) continue;
          fives++;
          const holder = t.stars.flight.find((q) => c.base[q] === 5);
          const alt = list.find((m) => m.palace === holder && m.position === used.position);
          expect(plate.direction === 'forward', `P${p} ${used.id} holder`).toBe(
            alt?.polarity === 'yang',
          );
          expect(plate.direction === 'forward', `P${p} ${used.id} itself`).toBe(
            used.polarity === 'yang',
          );
        }
      }
    expect(fives).toBeGreaterThan(0);
  });
});

describe('periods', () => {
  it('gives the period of a 立春 year by the cycle (status 7.5; 2004 begins period 8 and 2024 period 9 in the read sources, the rest computed)', () => {
    const want: Record<number, number> = {
      1863: 9,
      1864: 1,
      1883: 1,
      1884: 2,
      1983: 6,
      1984: 7,
      2003: 7,
      2004: 8,
      2023: 8,
      2024: 9,
      2043: 9,
      2044: 1,
    };
    for (const [y, p] of Object.entries(want))
      expect(periodOfYear(t.periods, Number(y)), y).toBe(p);
    for (const r of t.periods.rows)
      for (let y = r.from; y <= r.to; y++) expect(periodOfYear(t.periods, y)).toBe(r.number);
  });
});

describe('the annual stars (computed, not published values; the 2026 plate is the one a repository README names: 1 in the centre)', () => {
  it('gives the centre star, the plate, the palace of the star 5, the Tai Sui and the Three Killings of four years (status 7.6)', () => {
    const want: [number, number, string, string, [string, string], string[]][] = [
      [2024, 3, '2 7 9 / 1 3 5 / 6 8 4', 'w', ['chen', 'se'], ['si', 'wu', 'wei']],
      [2025, 2, '1 6 8 / 9 2 4 / 5 7 3', 'ne', ['si', 'se'], ['yin', 'mao', 'chen']],
      [2026, 1, '9 5 7 / 8 1 3 / 4 6 2', 's', ['wu', 's'], ['hai', 'zi', 'chou']],
      [2027, 9, '8 4 6 / 7 9 2 / 3 5 1', 'n', ['wei', 'sw'], ['shen', 'yu', 'xu']],
    ];
    for (const [y, centre, plate, five, [mountain, palace], killings] of want) {
      const a = annualOf(t, y);
      expect(a.centre_star, `${y}`).toBe(centre);
      expect(grid3(t.stars, a.cells), `${y}`).toBe(plate);
      expect(a.star_5_palace, `${y}`).toBe(five);
      expect(a.tai_sui, `${y}`).toEqual({ branch: mountain, mountain, palace });
      expect(
        a.three_killings.map((k) => k.branch),
        `${y}`,
      ).toEqual(killings);
      expect(a.three_killings.map((k) => k.id)).toEqual(['jie-sha', 'zai-sha', 'sui-sha']);
    }
  });

  it('gives the star 1 in 1999, 2008, 2017 and 2026 (published anchors: Wikipedia lists 1999, 2008, 2017; a README names 2026) and falls by one a year', () => {
    for (const y of [1999, 2008, 2017, 2026]) expect(annualStar(t.stars, y), `${y}`).toBe(1);
    expect([2024, 2025, 2026, 2027].map((y) => annualStar(t.stars, y))).toEqual([3, 2, 1, 9]);
    expect(annualStar(t.stars, 2024 + 9)).toBe(annualStar(t.stars, 2024));
  });

  it('puts the branch of a year at (year - 4) mod 12 from zi (2024 is chen, 1984 is zi, 1983 is hai)', () => {
    expect([2024, 1984, 1983, 2000].map(branchOfYear)).toEqual(['chen', 'zi', 'hai', 'chen']);
  });

  it('puts the Tai Sui of a xu or hai year in the north-west, not the north (the library table is wrong for these two)', () => {
    for (const y of [2018, 2019]) {
      const a = annualOf(t, y);
      expect(['xu', 'hai']).toContain(a.tai_sui.branch);
      expect(a.tai_sui.palace, `${y}`).toBe('nw');
    }
  });

  it('covers the twelve branches once with the twelve positions of the Three Killings of the four triads', () => {
    const seen: string[] = [];
    for (let y = 2024; y < 2028; y++)
      seen.push(...annualOf(t, y).three_killings.map((k) => k.branch));
    expect(new Set(seen).size).toBe(12);
  });

  it('gives the first month of a chen year the star 5 and the next month the star 4 (2024-03-04 and 2024-03-05; computed, not a published value)', () => {
    const first = monthOf(t.stars, 2024, 1);
    expect([first.branch, first.centre_star]).toEqual(['yin', 5]);
    expect(monthOf(t.stars, 2024, 2)).toMatchObject({ branch: 'mao', centre_star: 4 });
    expect(grid3(t.stars, first.cells)).toBe('4 9 2 / 3 5 7 / 8 1 6');
  });

  it('gives the first-month star 8 for zi, wu, mao, yu years, 5 for chen, xu, chou, wei and 2 for yin, shen, si, hai, one less each month, into 1 to 9', () => {
    const want: [number, string, number][] = [
      [2020, 'zi', 8],
      [2026, 'wu', 8],
      [2023, 'mao', 8],
      [2029, 'yu', 8],
      [2024, 'chen', 5],
      [2018, 'xu', 5],
      [2021, 'chou', 5],
      [2027, 'wei', 5],
      [2022, 'yin', 2],
      [2028, 'shen', 2],
      [2025, 'si', 2],
      [2031, 'hai', 2],
    ];
    for (const [y, b, first] of want) {
      expect(branchOfYear(y), `${y}`).toBe(b);
      expect(monthOf(t.stars, y, 1).centre_star, `${y}`).toBe(first);
    }
    expect([1, 2, 3, 12].map((i) => monthOf(t.stars, 2020, i).centre_star)).toEqual([8, 7, 6, 6]);
  });
});

// The arithmetic of the KP provider (SPEC §12.17, MM.5c): a longitude to its row of the 249-part table and to its four lords, with no
// backend. Hand-worked at the boundaries (the steps are in the comments: units are ticks, thirds of an arcsecond, a degree is 10,800
// ticks, and the pack row is `from x 3 <= x < to x 3`), every boundary of the table and of the sub-sub parts computed here with
// plain integers, and the lords of the probe chart of status 7.3 (computed, not a published value).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { type KpChartData, type KpPart, parseKpData } from './chart-data-kp.js';
import { deriveKpRows, KP_CIRCLE_ARCSEC, kpLookup, kpTicks } from './kp-kernel.js';
import { kpFiles } from './kp-test-util.js';

let data: KpChartData;
let rows: KpPart[];
beforeAll(() => {
  data = parseKpData(kpFiles()).data as KpChartData;
  rows = data.tables.default?.rows ?? [];
});
const at = (lon: number, subSub = true) => kpLookup(lon, data.proportions, rows, subSub);
/** [row, star, sub, sub-sub] */
const lords = (lon: number) => {
  const c = at(lon);
  return [c.row, c.star, c.sub, c.subSub];
};

describe('kpTicks: a longitude in thirds of an arcsecond, rounded to a millionth of a tick, modulo the circle', () => {
  it('is 10,800 ticks a degree, and 360 degrees is 0', () => {
    expect(kpTicks(0)).toBe(0);
    expect(kpTicks(1)).toBe(10_800);
    expect(kpTicks(30)).toBe(324_000);
    expect(kpTicks(360)).toBe(0);
    expect(kpTicks(720.5)).toBe(5_400);
    expect(kpTicks(-0.5)).toBe(3_888_000 - 5_400);
  });
  it('treats a longitude a hair below 360 degrees as 0 (within 5e-7 tick), and 359.99999999 as the end of row 249', () => {
    expect(kpTicks(360 - 1e-11)).toBe(0);
    expect(Object.is(kpTicks(-1e-12), 0)).toBe(true);
    expect(kpTicks(359.99999999)).toBeCloseTo(3_887_999.99989, 4);
  });
  it('returns exactly the tick of a boundary written as ticks / 10,800 (for every row start and every sub-sub boundary)', () => {
    for (let t = 0; t < 3_888_000; t += 777) expect(kpTicks(t / 10_800), `${t}`).toBe(t);
    for (const r of rows) expect(kpTicks(r.from / 3_600), `row ${r.row}`).toBe(r.from * 3);
  });
});

describe('the lookup worked by hand (hand-worked, not published values)', () => {
  it('0 degrees: row 1, Mesha, Ashvini, star Ketu, sub Ketu, sub-sub Ketu', () => {
    // x = 0; row 1 holds [0, 2,800"); the star lord is ring[(1 - 1) mod 9] = Ketu; the sub is the row's, Ketu;
    // the whole sub part is 2,800" = 8,400 ticks; the first sub-sub part (Ketu of 7 years of 120) spans 8,400 x 7 / 120 = 490 ticks and holds 0
    const c = at(0);
    expect(c).toMatchObject({ row: 1, sign: 0, nak: 1, star: 'ketu', sub: 'ketu', subSub: 'ketu' });
    expect(c.degree).toBe(0);
  });

  it('490 ticks (163 1/3 arcseconds) is the start of the Venus part, a hundred-thousandth of a degree lower is Ketu', () => {
    // 490 ticks = 0.04537037037037037 degrees; the Ketu part of Ketu spans 10 x 7 x 7 = 490 ticks and ends there:
    // the boundary belongs to the next part, Venus (10 x 7 x 20 = 1,400 ticks); 0.04536 degrees is 489.9 ticks: Ketu
    expect(at(490 / 10_800).subSub).toBe('venus');
    expect(at(0.04536).subSub).toBe('ketu');
    expect(at(490 / 10_800 + 0.00001).subSub).toBe('venus');
  });

  it('exactly 3 degrees is the Sun sub part of Ashvini: row 3, star Ketu, sub Sun, sub-sub Sun', () => {
    // x = 3 x 10,800 = 32,400 = 10,800" x 3; row 2 ends at 10,800" = 32,400 ticks and the boundary belongs to the later part, row 3
    // (Sun, 6 years: 2,400"); p = 0 into that sub part, so the first part of the Sun sub part, the Sun's, holds it
    expect(lords(3)).toEqual([3, 'ketu', 'sun', 'sun']);
    expect(at(3 - 1e-6).row).toBe(2);
    expect(at(3 - 1e-6).sub).toBe('venus');
  });

  it('exactly 14 degrees is the Mars part of the Venus sub part of Bharani; a millionth of a degree lower is the Moon part', () => {
    // x = 14 x 10,800 = 151,200 ticks = 50,400"; Bharani is nakshatra 2 (48,000" to 96,000"), star lord ring[1] = Venus;
    // the first sub part is Venus, 48,000" to 56,000" = 24,000 ticks; p = 151,200 - 144,000 = 7,200 ticks into it;
    // the parts from Venus: Venus 10 x 20 x 20 = 4,000, Sun 10 x 20 x 6 = 1,200 (5,200), Moon 10 x 20 x 10 = 2,000 (7,200), Mars ...
    // the Moon's part ends at 7,200 and a boundary belongs to the later part: Mars
    expect(lords(14)).toEqual([10, 'venus', 'venus', 'mars']);
    expect(at(14 - 1e-6).subSub).toBe('moon');
    expect(at(14 - 1e-6).row).toBe(10);
  });

  it('exactly 30 degrees is the second piece of the Rahu sub part of Krittika (row 23, Vrishabha) with the sub-sub lord Saturn', () => {
    // x = 324,000 ticks = 108,000"; rows 22 (105,200" to 108,000") and 23 (108,000" to 112,400") are the halves of one sub part
    // `whole` 105,200" to 112,400" = 21,600 ticks; row 23 starts at the boundary: the later part; star: nakshatra 3, ring[2] = Sun
    // p = 324,000 - 315,600 = 8,400 ticks into the WHOLE sub part; the parts from Rahu: Rahu 10 x 18 x 18 = 3,240, Jupiter 10 x 18 x 16
    // = 2,880 (6,120), Saturn 10 x 18 x 19 = 3,420 (9,540): 8,400 lies in Saturn's
    const c = at(30);
    expect(lords(30)).toEqual([23, 'sun', 'rahu', 'saturn']);
    expect(c).toMatchObject({ sign: 1, nak: 3 });
    expect(c.degree).toBe(0);
    // a millionth of a degree below the boundary is the first piece, in Mesha: the sub-sub lord is found in the whole, so it is the same
    const before = at(30 - 1e-6);
    expect(before).toMatchObject({ row: 22, sign: 0, sub: 'rahu', subSub: 'saturn' });
    expect(before.degree).toBeGreaterThan(29.99999);
  });

  it('exactly 90 and 270 degrees: the second pieces of the Moon sub part of Punarvasu (row 63) and of the Rahu sub part of Uttara Ashadha (row 189), sub-sub Saturn', () => {
    // 90: whole 322,000" to 326,000" = 12,000 ticks; p = 972,000 - 966,000 = 6,000; from the Moon: 10 x 10 x y' = 1,200 (Moon), 700 (Mars, 1,900), 1,800 (Rahu, 3,700),
    //     1,600 (Jupiter, 5,300), 1,900 (Saturn, 7,200): 6,000 lies in Saturn's
    // 270: the same shape with the Rahu sub part of 7,200" = 21,600 ticks: p = 8,400 again (the cut is 2,800" in): Saturn
    expect(lords(90)).toEqual([63, 'jupiter', 'moon', 'saturn']);
    expect(lords(270)).toEqual([189, 'sun', 'rahu', 'saturn']);
    expect(at(90 - 1e-6).row).toBe(62);
    expect(at(270 - 1e-6).row).toBe(188);
  });

  it('120 degrees is a nakshatra and a sign boundary together: row 84, Simha, Magha, star Ketu, sub Ketu, sub-sub Ketu', () => {
    expect(at(120)).toMatchObject({
      row: 84,
      sign: 4,
      nak: 10,
      star: 'ketu',
      sub: 'ketu',
      subSub: 'ketu',
    });
    expect(at(120 - 1e-6)).toMatchObject({ sign: 3, nak: 9, star: 'mercury', sub: 'saturn' });
  });

  it('359.99999999 degrees is row 249, Meena, Revati, star Mercury, sub Saturn, and the last part of the ring from Saturn: Jupiter', () => {
    // x = 3,887,999.99989 ticks; row 249 is 1,288,400" to 1,296,000" (7,600" = 22,800 ticks, Saturn 19 years); p = 22,799.99989 into it;
    // the parts from Saturn end with Jupiter (16 years of 120: 22,800 x 16 / 120 = 3,040 ticks, from 19,760 to 22,800): Jupiter's
    expect(lords(359.99999999)).toEqual([249, 'mercury', 'saturn', 'jupiter']);
    expect(at(359.99999999)).toMatchObject({ sign: 11, nak: 27 });
  });

  it('a longitude and the same plus 360 give the same lords, and a negative one wraps', () => {
    for (const lon of [0.5, 33.3, 123.456, 271.2203, 359.9])
      expect(at(lon + 360), `${lon}`).toEqual(at(lon));
    expect(at(-0.5)).toEqual(at(359.5));
    expect(at(360)).toEqual(at(0));
  });

  it('gives no sub-sub lord while the level is off and the other lords unchanged', () => {
    for (const lon of [0, 30, 123.456, 271.2203]) {
      const off = at(lon, false);
      expect(off.subSub).toBeNull();
      expect({ ...at(lon), subSub: null }).toEqual(off);
    }
  });

  it('puts the sign and the degree in the sign on the row: Makara 1.2203 degrees for 271.2203', () => {
    const c = at(271.2203);
    expect(c.sign).toBe(9);
    expect(c.degree).toBeCloseTo(1.2203, 9);
    expect(at(29.99999).sign).toBe(0);
    expect(at(30.00001).sign).toBe(1);
  });
});

describe('every boundary of the table and of the sub-sub parts, computed here with plain integers', () => {
  /** The sub parts of the table from the rows: the whole stretch `[a, b)` in arcseconds, its lord and the first row it fills. */
  const subParts = () => {
    const out = new Map<string, { a: number; b: number; sub: string; row: number }>();
    for (const r of rows) {
      const [a, b] = r.whole ?? [r.from, r.to];
      if (!out.has(`${a}/${b}`)) out.set(`${a}/${b}`, { a, b, sub: r.sub, row: r.row });
    }
    return [...out.values()];
  };
  const years = (id: string) => data.proportions.lords.find((l) => l.id === id)?.years ?? 0;
  const ring = () => data.proportions.lords.map((l) => l.id);

  it('puts each of the 249 row starts in its own row and a millionth of a degree before it in the row before (the first wraps to the last)', () => {
    for (const r of rows) {
      expect(at(r.from / 3_600).row, `start of row ${r.row}`).toBe(r.row);
      expect(at(r.from / 3_600 - 1e-6).row, `before row ${r.row}`).toBe(
        r.row === 1 ? 249 : r.row - 1,
      );
    }
  });

  it('puts each sub-sub boundary in the later part and a millionth of a degree before it in the earlier part: 1,944 inside the sub parts, 243 sub parts of nine', () => {
    let checked = 0;
    const parts = subParts();
    expect(parts).toHaveLength(243);
    for (const { a, b, sub } of parts) {
      const start = ring().indexOf(sub);
      let cumulative = 0;
      for (let i = 0; i < 8; i++) {
        cumulative += years(ring()[(start + i) % 9] as string);
        // the end of part i in ticks: 3a + 10 x years(sub) x (the years so far): a whole number
        const t = 3 * a + 10 * years(sub) * cumulative;
        expect(Number.isInteger(t) && t < 3 * b, `${a} ${i}`).toBe(true);
        expect(at(t / 10_800).subSub, `${a}/${b} at ${t}`).toBe(ring()[(start + i + 1) % 9]);
        expect(at(t / 10_800 - 1e-6).subSub, `${a}/${b} before ${t}`).toBe(ring()[(start + i) % 9]);
        checked++;
      }
    }
    // 1,944 inside, 249 row starts above and the end of the circle: the 2,194 distinct boundaries of the status file
    expect(checked + rows.length + 1).toBe(2194);
  });

  it('gives the lord of the middle of each of the 2,187 sub-sub parts, which tile the sub part exactly', () => {
    for (const { a, b, sub } of subParts()) {
      const start = ring().indexOf(sub);
      let from = 3 * a;
      for (let i = 0; i < 9; i++) {
        const lord = ring()[(start + i) % 9] as string;
        const to = from + 10 * years(sub) * years(lord);
        expect(at((from + to) / 2 / 10_800).subSub, `${a} ${i}`).toBe(lord);
        from = to;
      }
      expect(from).toBe(3 * b);
    }
  });

  it('reaches all 249 rows and every nakshatra’s lord from a sweep of the zodiac every 0.01 degree', () => {
    const seen = new Set<number>();
    for (let k = 0; k < 36_000; k++) {
      const c = at(k / 100);
      seen.add(c.row);
      expect(c.nak, `${k}`).toBe(Math.floor((k * 27) / 36_000) + 1);
      expect(c.star).toBe(ring()[(c.nak - 1) % 9]);
      expect(c.sign).toBe(Math.floor(k / 3_000));
    }
    expect(seen.size).toBe(249);
  });
});

describe('the lords of the probe chart of status 7.3 from its printed longitudes (computed, not a published value)', () => {
  // longitude as printed, row, star, sub, sub-sub
  const probe: [string, number, number, string, string, string][] = [
    ['Sun', 271.2203, 189, 'sun', 'rahu', 'mars'],
    ['Moon', 141.0062, 98, 'venus', 'jupiter', 'venus'],
    ['Mars', 236.1214, 165, 'mercury', 'jupiter', 'jupiter'],
    ['Mercury', 257.889, 179, 'venus', 'mars', 'venus'],
    ['Jupiter', 69.7684, 48, 'rahu', 'jupiter', 'venus'],
    ['Venus', 277.1969, 193, 'sun', 'ketu', 'sun'],
    ['Saturn', 263.6629, 182, 'venus', 'saturn', 'rahu'],
    ['Rahu (true)', 292.9481, 203, 'moon', 'sun', 'jupiter'],
    ['Ketu (true)', 112.9481, 79, 'mercury', 'moon', 'mercury'],
    ['Rahu (mean)', 294.0814, 204, 'mars', 'mars', 'moon'],
    ['Ketu (mean)', 114.0814, 80, 'mercury', 'mars', 'moon'],
    ['Cusp 1', 9.12, 7, 'ketu', 'jupiter', 'rahu'],
    ['Cusp 2', 39.9458, 28, 'sun', 'venus', 'ketu'],
    ['Cusp 3', 64.8771, 44, 'mars', 'venus', 'ketu'],
    ['Cusp 4', 88.7383, 60, 'jupiter', 'venus', 'ketu'],
    ['Cusp 5', 115.4947, 81, 'mercury', 'rahu', 'venus'],
    ['Cusp 6', 148.9221, 104, 'sun', 'mars', 'mercury'],
    ['Cusp 7', 189.12, 131, 'rahu', 'jupiter', 'saturn'],
    ['Cusp 8', 219.9458, 152, 'saturn', 'venus', 'mercury'],
    ['Cusp 9', 244.8771, 171, 'ketu', 'mars', 'rahu'],
    ['Cusp 10', 268.7383, 187, 'sun', 'mars', 'saturn'],
    ['Cusp 11', 295.4947, 205, 'mars', 'rahu', 'venus'],
    ['Cusp 12', 328.9221, 227, 'jupiter', 'sun', 'rahu'],
  ];
  it('finds the row, the star lord, the sub lord and the sub-sub lord of the 23 rows', () => {
    for (const [name, lon, row, star, sub, subSub] of probe)
      expect(lords(lon), name).toEqual([row, star, sub, subSub]);
  });
  it('puts the Sun 6.9 arcseconds before the end of row 189, a sub boundary (so the sub lord is Rahu, the sub-sub lord Mars)', () => {
    // row 189 is 972,000" to 976,400" (271.2222 degrees), and the Sun is 271.2203
    expect(((rows[188] as KpPart).to / 3_600 - 271.2203) * 3_600).toBeCloseTo(6.9, 1);
    expect(at(271.2203).row).toBe(189);
    expect(at(976_400 / 3_600).row).toBe(190);
  });
});

describe('deriveKpRows (the check of the pack’s table; the provider reads the pack’s rows)', () => {
  it('is 249 rows over the circle from the ring, equal to the pack’s rows', () => {
    const d = deriveKpRows(data.proportions.lords, 120, 0);
    expect(d).toHaveLength(249);
    expect(d[248]?.to).toBe(KP_CIRCLE_ARCSEC);
    expect(d).toEqual(rows);
  });
  it('starts each nakshatra’s sub parts with its own lord when the first star lord moves on the ring (computed, not a published value)', () => {
    const d = deriveKpRows(data.proportions.lords, 120, 1);
    expect(d[0]?.sub).toBe('venus');
    expect(d.at(-1)?.to).toBe(KP_CIRCLE_ARCSEC);
  });
});

describe('the kernel code (P1, P2)', () => {
  const src = readFileSync(join(import.meta.dirname, 'kp-kernel.ts'), 'utf8');
  it('imports no node: module, calls no random function and reads no clock', () => {
    expect(src).not.toMatch(
      /from 'node:|from 'crypto'|Math\.random|Date\.now|new Date\(\)|fetch\(/,
    );
    expect(src).not.toMatch(/import\(/);
  });
});

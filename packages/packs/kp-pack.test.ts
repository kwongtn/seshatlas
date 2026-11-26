// Structure of the built-in `kp-default` pack (MM.5c, SPEC 12.17 and 12.8): the shape the parser reads and the checks of
// docs/handoffs/mm-5c-status.md 6.8 on every table: the twelve signs and their lords, the 27 nakshatra names, the ring of nine lords
// with their years, the one school, and above all the 249-part table, which is RE-DERIVED here from the pack's own ring and the width
// of a nakshatra in integer arcseconds (243 sub parts and six sign-boundary cuts) and compared field for field. The pack is data: the
// arithmetic is code. A small lookup below reads the PARSED tables so that the tables, and not a copy of them, give the four lords of a
// longitude. Every fixture is labelled: a value worked by hand says so, and a value that was computed on our own backend says
// `computed, not a published value` in its test name. No published KP table with birth data was found (contract 5.9: none is invented),
// and no table, text or code of any book or program is copied into this file.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'kp-default');
const vedicDir = join(methodsDir, 'vedic-default');
type Obj = Record<string, unknown>;
const text = (d: string, f: string) => readFileSync(join(d, f), 'utf8');
const load = (d: string, f: string) => parse(text(d, f)) as Obj;
const FILES = ['schools', 'signs', 'nakshatras', 'proportions', 'table'] as const;
type File = (typeof FILES)[number];
const method = load(dir, 'method.yaml');
const docs = Object.fromEntries(FILES.map((f) => [f, load(dir, `${f}.yaml`)])) as Record<File, Obj>;

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const tables = (doc: Obj) => doc.tables as Record<string, Obj>;
const rows = (v: unknown) => Object.entries(v as Record<string, Obj>);
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 600;
const mod = (a: number, n: number) => ((a % n) + n) % n;
const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`missing ${what}`);
  return v;
};
const at = <T>(a: readonly T[], i: number): T => need(a[i], `index ${i}`);
const count = (n: unknown): number =>
  typeof n === 'object' && n !== null
    ? 1 + Object.values(n).reduce((s: number, v) => s + count(v), 0)
    : 1;

type Sign = { id: string; latin: string; lord: string };
type Named = { id: string; latin: string };
type Lord = { id: string; years: number };
type Row = { row: number; from: number; to: number; nak: number; sub: string; whole?: number[] };
const signs = (tables(docs.signs).default as unknown as { signs: Sign[] }).signs;
const nak = tables(docs.nakshatras).default as unknown as { count: number; nakshatras: Named[] };
const prop = tables(docs.proportions).default as unknown as {
  total_years: number;
  first_star_lord: number;
  lords: Lord[];
};
const tab = tables(docs.table).default as unknown as { unit: string; total: number; rows: Row[] };
const schoolList = (docs.schools.schools ?? {}) as Record<string, Obj>;

// The Vedic pack is the other place that holds the signs, the nakshatra names and the Vimshottari ring: the three must agree.
const vRashi = (tables(load(vedicDir, 'rashi.yaml')).default as unknown as { rashis: Named[] })
  .rashis;
const vNak = (
  tables(load(vedicDir, 'nakshatras.yaml')).default as unknown as { nakshatras: Named[] }
).nakshatras;
const vVim = tables(load(vedicDir, 'dasha.yaml')).vimshottari as unknown as {
  total_years: number;
  first_nakshatra_lord: number;
  lords: Lord[];
};

const ring = prop.lords.map((l) => l.id);
const years = Object.fromEntries(prop.lords.map((l) => [l.id, l.years])) as Record<string, number>;
const yearsOf = (lord: string) => need(years[lord], `years of ${lord}`);
const starLord = (n: number) => at(ring, mod(prop.first_star_lord + n - 1, ring.length));

// Widths in arcseconds, from the pack's own total: a nakshatra, a sign and one Vimshottari year.
const NAK_W = tab.total / 27;
const SIGN_W = tab.total / 12;
const UNIT = NAK_W / prop.total_years;
const TICKS = 3 * tab.total; // thirds of an arcsecond round the circle (a degree is 10,800 of them)

type Sub = { nak: number; sub: string; start: number; end: number };
/** The 243 sub parts of the 27 nakshatras: nine each, from the star lord round the ring, each `UNIT x years` long. */
const subs: Sub[] = [];
for (let n = 1; n <= 27; n++) {
  let pos = (n - 1) * NAK_W;
  for (let k = 0; k < ring.length; k++) {
    const lord = at(ring, mod(prop.first_star_lord + n - 1 + k, ring.length));
    subs.push({ nak: n, sub: lord, start: pos, end: pos + UNIT * yearsOf(lord) });
    pos += UNIT * yearsOf(lord);
  }
}
/** The 249 rows: a sub part cut at each multiple of the sign width that falls strictly inside it. */
const derived: Row[] = [];
const cuts: { at: number; nak: number; sub: string; into: number }[] = [];
for (const s of subs) {
  const inside = Array.from({ length: 11 }, (_, j) => (j + 1) * SIGN_W).filter(
    (c) => s.start < c && c < s.end,
  );
  for (const c of inside) cuts.push({ at: c, nak: s.nak, sub: s.sub, into: c - s.start });
  const pts = [s.start, ...inside, s.end];
  for (let i = 0; i + 1 < pts.length; i++)
    derived.push({
      row: derived.length + 1,
      from: at(pts, i),
      to: at(pts, i + 1),
      nak: s.nak,
      sub: s.sub,
      ...(inside.length > 0 ? { whole: [s.start, s.end] } : {}),
    });
}
/** The sub-sub boundaries in thirds of an arcsecond: the nine parts of a sub part of `y` years run `10 x y x y'` each. */
const subSubEnds = subs.flatMap((s) => {
  let pos = 3 * s.start;
  const j = ring.indexOf(s.sub);
  return Array.from({ length: ring.length }, (_, i) => {
    pos += 10 * yearsOf(s.sub) * yearsOf(at(ring, (j + i) % ring.length));
    return pos;
  });
});
const boundaries = [
  ...new Set([...subSubEnds, ...tab.rows.flatMap((r) => [3 * r.from, 3 * r.to])]),
].sort((a, b) => a - b);

/** Degrees to thirds of an arcsecond (10,800 a degree), rounded to a millionth of one and wrapped at the circle. */
const ticksOf = (degrees: number) => (Math.floor(degrees * 10800 * 1e6 + 0.5) / 1e6) % TICKS;
/**
 * The lookup of docs/handoffs/mm-5c-status.md 3.2, read from the parsed tables: the row holding `x` is `from x 3 <= x < to x 3` (a
 * boundary belongs to the later part); the sub-sub part is found in the `whole` stretch of a cut row, the nine parts running from the
 * sub lord round the ring.
 */
function lookup(longitude: number) {
  const x = ticksOf(mod(longitude, 360));
  const r = need(
    tab.rows.find((row) => 3 * row.from <= x && x < 3 * row.to),
    `row of ${longitude}`,
  );
  const [a] = r.whole ?? [r.from, r.to];
  const p = x - 3 * need(a, 'whole start');
  const j = ring.indexOf(r.sub);
  let acc = 0;
  let part = -1;
  for (let i = 0; i < ring.length && part < 0; i++) {
    acc += 10 * yearsOf(r.sub) * yearsOf(at(ring, (j + i) % ring.length));
    if (p < acc) part = i;
  }
  if (part < 0) throw new Error(`no sub-sub part for ${longitude}`);
  const sign = Math.floor(x / 3 / SIGN_W);
  return {
    row: r.row,
    part,
    sign: at(signs, sign).id,
    signNumber: sign + 1,
    signLord: at(signs, sign).lord,
    nakshatra: at(nak.nakshatras, r.nak - 1).id,
    star: starLord(r.nak),
    sub: r.sub,
    subSub: at(ring, (j + part) % ring.length),
  };
}

describe('kp-default pack', () => {
  it('is a built-in chart method for the kp adapter, CC0, with its five data files and nothing else', () => {
    expect(method).toMatchObject({
      id: 'kp-default',
      version: '1.0.0',
      publisher: 'builtin',
      adapter: 'kp',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect([...(method.data as string[])].sort()).toEqual(FILES.map((f) => `./${f}.yaml`).sort());
    expect(readdirSync(dir).sort()).toEqual(
      ['ATTRIBUTION.md', 'method.yaml', ...FILES.map((f) => `${f}.yaml`)].sort(),
    );
  });

  it('has a table of valid id and a source note of at most 600 characters in every table file, and a school with a source note and a description of at most 200', () => {
    for (const f of ['signs', 'nakshatras', 'proportions', 'table'] as const)
      for (const [id, t] of rows(tables(docs[f]))) {
        expect(id).toMatch(ID);
        expect(hasSource(t), `${f}.${id}`).toBe(true);
      }
    for (const [id, s] of rows(schoolList)) {
      expect(id).toMatch(ID);
      expect(hasSource(s), `schools.${id}`).toBe(true);
      const d = (s.description as Obj).en as string;
      expect(d.length, `schools.${id}.description`).toBeLessThanOrEqual(200);
    }
  });

  it('holds far fewer nodes than the loader limit of 200,000 (the 249 rows are about 1,800)', () => {
    for (const f of FILES) expect(count(docs[f]), f).toBeLessThan(5000);
  });

  describe('signs.yaml', () => {
    it('lists the twelve signs, Mesha to Meena, with the ids and the Latin names of the Vedic pack', () => {
      expect(signs.map((s) => s.id)).toEqual([
        'mesha',
        'vrishabha',
        'mithuna',
        'karka',
        'simha',
        'kanya',
        'tula',
        'vrischika',
        'dhanu',
        'makara',
        'kumbha',
        'meena',
      ]);
      expect(signs.map((s) => s.id)).toEqual(vRashi.map((r) => r.id));
      expect(signs.map((s) => s.latin)).toEqual(vRashi.map((r) => r.latin));
    });

    it('gives the classical lords: each of the five other grahas two signs, the Sun and the Moon one each, and neither Rahu nor Ketu', () => {
      expect(signs.map((s) => s.lord)).toEqual([
        'mars',
        'venus',
        'mercury',
        'moon',
        'sun',
        'mercury',
        'venus',
        'mars',
        'jupiter',
        'saturn',
        'saturn',
        'jupiter',
      ]);
      const n = (g: string) => signs.filter((s) => s.lord === g).length;
      expect(['sun', 'moon'].map(n)).toEqual([1, 1]);
      expect(['mars', 'mercury', 'jupiter', 'venus', 'saturn'].map(n)).toEqual([2, 2, 2, 2, 2]);
      expect(n('rahu') + n('ketu')).toBe(0);
      for (const s of signs) expect(ring, `lord of ${s.id}`).toContain(s.lord);
    });
  });

  describe('nakshatras.yaml', () => {
    it('lists 27 distinct names with valid ids, Ashvini first, Purva Phalguni eleventh and Revati last, the same as the Vedic pack', () => {
      const ids = nak.nakshatras.map((n) => n.id);
      expect([nak.count, ids.length, new Set(ids).size]).toEqual([27, 27, 27]);
      for (const id of ids) expect(id).toMatch(ID);
      expect([ids[0], ids[10], ids[26]]).toEqual(['ashvini', 'purva-phalguni', 'revati']);
      expect(ids).toEqual(vNak.map((n) => n.id));
      expect(nak.nakshatras.map((n) => n.latin)).toEqual(vNak.map((n) => n.latin));
    });
  });

  describe('proportions.yaml', () => {
    it('has the years 7, 20, 6, 10, 7, 18, 16, 19, 17 in the order Ketu to Mercury, totalling 120, as the Vimshottari table of the Vedic pack', () => {
      expect(ring).toEqual([
        'ketu',
        'venus',
        'sun',
        'moon',
        'mars',
        'rahu',
        'jupiter',
        'saturn',
        'mercury',
      ]);
      expect(prop.lords.map((l) => l.years)).toEqual([7, 20, 6, 10, 7, 18, 16, 19, 17]);
      expect(prop.lords.reduce((s, l) => s + l.years, 0)).toBe(120);
      expect(prop.total_years).toBe(120);
      expect(new Set(ring).size).toBe(9);
      for (const id of ring) expect(id).toMatch(ID);
      expect(prop.first_star_lord).toBeGreaterThanOrEqual(0);
      expect(prop.first_star_lord).toBeLessThan(ring.length);
      expect(prop.lords.map((l) => [l.id, l.years])).toEqual(
        vVim.lords.map((l) => [l.id, l.years]),
      );
      expect([prop.first_star_lord, prop.total_years]).toEqual([
        vVim.first_nakshatra_lord,
        vVim.total_years,
      ]);
    });

    it('gives each of the 27 nakshatras the lord that the Vimshottari ring of the Vedic pack gives it', () => {
      for (let n = 1; n <= 27; n++)
        expect(starLord(n), `nakshatra ${n}`).toBe(
          at(vVim.lords, mod(vVim.first_nakshatra_lord + n - 1, vVim.lords.length)).id,
        );
      expect([starLord(1), starLord(10), starLord(19), starLord(27)]).toEqual([
        'ketu',
        'ketu',
        'ketu',
        'mercury',
      ]);
    });
  });

  describe('table.yaml: the 249 parts, re-derived from the ring', () => {
    it('is in arcseconds, 1,296,000 round the circle, a nakshatra 48,000, a sign 108,000 and a Vimshottari year 400', () => {
      expect(tab.unit).toBe('arcsecond');
      expect(tab.total).toBe(1_296_000);
      expect([NAK_W, SIGN_W, UNIT]).toEqual([48_000, 108_000, 400]);
      expect(UNIT * prop.total_years).toBe(NAK_W);
    });

    it('cuts each nakshatra into nine sub parts that start from its own lord and sum to 48,000, 243 in all', () => {
      expect(subs).toHaveLength(243);
      for (let n = 1; n <= 27; n++) {
        const own = subs.filter((s) => s.nak === n);
        expect(own[0]?.sub, `nakshatra ${n}`).toBe(starLord(n));
        expect(own.reduce((t, s) => t + s.end - s.start, 0)).toBe(NAK_W);
      }
    });

    it('equals the derivation field for field: row 1 to 249, from, to, nak, sub, and whole on exactly the 12 rows of the six cuts', () => {
      expect(derived).toHaveLength(249);
      expect(tab.rows).toHaveLength(249);
      expect(tab.rows).toEqual(derived);
      expect(tab.rows.map((r) => r.row)).toEqual(Array.from({ length: 249 }, (_, i) => i + 1));
      expect(tab.rows.filter((r) => r.whole !== undefined).map((r) => r.row)).toEqual([
        22, 23, 62, 63, 105, 106, 145, 146, 188, 189, 228, 229,
      ]);
    });

    it('is cut at 30, 90, 150, 210, 270 and 330 degrees, in Krittika, Punarvasu, Uttara Phalguni, Vishakha, Uttara Ashadha and Purva Bhadrapada, and nowhere else', () => {
      expect(
        cuts.map((c) => [c.at / 3600, at(nak.nakshatras, c.nak - 1).id, c.sub, c.into]),
      ).toEqual([
        [30, 'krittika', 'rahu', 2800],
        [90, 'punarvasu', 'moon', 2000],
        [150, 'uttara-phalguni', 'rahu', 2800],
        [210, 'vishakha', 'moon', 2000],
        [270, 'uttara-ashadha', 'rahu', 2800],
        [330, 'purva-bhadrapada', 'moon', 2000],
      ]);
      for (const [lo, hi] of [
        [22, 23],
        [62, 63],
        [105, 106],
        [145, 146],
        [188, 189],
        [228, 229],
      ] as const) {
        const a = need(tab.rows[lo - 1], `row ${lo}`);
        const b = need(tab.rows[hi - 1], `row ${hi}`);
        expect([a.to, a.sub, a.whole]).toEqual([b.from, b.sub, b.whole]);
        expect(a.to % SIGN_W).toBe(0);
      }
      // 60, 180 and 300 degrees are the end of a Saturn sub part and a row start; 0, 120 and 240 are nakshatra starts.
      for (const deg of [60, 180, 300]) {
        const edge = deg * 3600;
        expect(
          need(
            tab.rows.find((r) => r.to === edge),
            `${deg} ends`,
          ).sub,
        ).toBe('saturn');
        expect(
          need(
            tab.rows.find((r) => r.from === edge),
            `${deg} starts`,
          ).whole,
        ).toBeUndefined();
      }
      for (const deg of [0, 120, 240]) expect((deg * 3600) % NAK_W).toBe(0);
    });

    it('is contiguous from 0 to 1,296,000 with no gap and no overlap, every row inside one sign and one nakshatra', () => {
      expect(at(tab.rows, 0).from).toBe(0);
      expect(at(tab.rows, 248).to).toBe(tab.total);
      expect(tab.rows.reduce((s, r) => s + r.to - r.from, 0)).toBe(tab.total);
      tab.rows.forEach((r, i) => {
        if (i > 0) expect(at(tab.rows, i - 1).to, `row ${r.row}`).toBe(r.from);
        expect(r.from).toBeLessThan(r.to);
        expect(Math.floor(r.from / SIGN_W), `sign of row ${r.row}`).toBe(
          Math.floor((r.to - 1) / SIGN_W),
        );
        expect(Math.floor(r.from / NAK_W) + 1, `nak of row ${r.row}`).toBe(r.nak);
        expect(Math.floor((r.to - 1) / NAK_W) + 1, `nak end of row ${r.row}`).toBe(r.nak);
        expect(ring, `sub of row ${r.row}`).toContain(r.sub);
        if (r.whole !== undefined) {
          expect(r.whole).toHaveLength(2);
          expect(need(r.whole[0], 'whole start')).toBeLessThanOrEqual(r.from);
          expect(need(r.whole[1], 'whole end')).toBeGreaterThanOrEqual(r.to);
        }
      });
    });

    it('spans 48,000 x years / 120 on every row that no sign cut, and gives each lord 27 x 400 x years as sub lord', () => {
      for (const r of tab.rows)
        if (r.whole === undefined)
          expect(r.to - r.from, `row ${r.row}`).toBe((NAK_W * yearsOf(r.sub)) / prop.total_years);
      for (const g of ring)
        expect(
          tab.rows.filter((r) => r.sub === g).reduce((s, r) => s + r.to - r.from, 0),
          g,
        ).toBe(27 * UNIT * yearsOf(g));
      const total = Object.fromEntries(
        ring.map((g) => [
          g,
          tab.rows.filter((r) => r.sub === g).reduce((s, r) => s + r.to - r.from, 0),
        ]),
      );
      expect(total).toEqual({
        ketu: 75_600,
        venus: 216_000,
        sun: 64_800,
        moon: 108_000,
        mars: 75_600,
        rahu: 194_400,
        jupiter: 172_800,
        saturn: 205_200,
        mercury: 183_600,
      });
    });

    it('has the Sun and Jupiter as the star lord of 30 rows each and every other lord of 27', () => {
      const n = (g: string) => tab.rows.filter((r) => starLord(r.nak) === g).length;
      expect(ring.map(n)).toEqual([27, 27, 30, 27, 27, 27, 30, 27, 27]);
      expect(tab.rows[0]).toEqual({ row: 1, from: 0, to: 2800, nak: 1, sub: 'ketu' });
      expect(tab.rows[248]).toEqual({
        row: 249,
        from: 1_288_400,
        to: 1_296_000,
        nak: 27,
        sub: 'saturn',
      });
    });
  });

  describe('the sub-sub parts and the lookup rule', () => {
    it('has 2,187 sub-sub boundaries, every one a whole number of thirds of an arcsecond, 1,080 of them not whole arcseconds, and nine parts that tile each sub part exactly', () => {
      expect(subSubEnds).toHaveLength(2187);
      for (const s of subs) {
        const j = ring.indexOf(s.sub);
        let sum = 0;
        for (let i = 0; i < ring.length; i++) {
          const y2 = yearsOf(at(ring, (j + i) % ring.length));
          // the part's span in arcseconds is UNIT x y x y' / total_years: in thirds a whole number, 10 x y x y'
          expect((UNIT * yearsOf(s.sub) * y2 * 3) % prop.total_years).toBe(0);
          expect((UNIT * yearsOf(s.sub) * y2 * 3) / prop.total_years).toBe(
            10 * yearsOf(s.sub) * y2,
          );
          sum += 10 * yearsOf(s.sub) * y2;
        }
        expect(sum).toBe(3 * (s.end - s.start));
      }
      expect(subSubEnds.filter((t) => t % 3 !== 0)).toHaveLength(1080);
      expect(at(subs, 0).start + (10 * 7 * 7) / 3).toBeCloseTo(163 + 1 / 3, 9);
    });

    it('recovers all 2,194 distinct boundaries (the row starts and ends and the sub-sub boundaries) exactly under the rounding rule', () => {
      expect(boundaries).toHaveLength(2194);
      for (const t of boundaries) {
        expect(ticksOf(t / 10800), `boundary ${t}`).toBe(t % TICKS);
      }
      // 62 of them are exact doubles (a multiple of 675 thirds): the ones the hand-worked cases below may use.
      expect(boundaries.filter((t) => t % 675 === 0 && t > 0 && t < TICKS)).toHaveLength(62);
    });

    it('puts a boundary in the later part and a longitude a millionth of a degree below it in the earlier one (every exact boundary)', () => {
      for (const t of boundaries.filter((b) => b % 675 === 0 && b > 0 && b < TICKS)) {
        const on = lookup(t / 10800);
        const below = lookup(t / 10800 - 1e-6);
        expect(`${below.row}:${below.part}`, `at ${t}`).not.toBe(`${on.row}:${on.part}`);
        expect(below.row).toBeLessThanOrEqual(on.row);
      }
    });

    it('wraps at 360 degrees: a hair below 360 and 360 itself are in row 1, and a longitude plus 360 gives the same lords', () => {
      expect(lookup(0 - 1e-12).row).toBe(1);
      expect(lookup(360).row).toBe(1);
      expect(lookup(360 + 5e-7).row).toBe(1);
      for (const lon of [0.5, 77.77, 141.0062, 271.2203, 359.9])
        expect(lookup(lon + 360), `${lon}`).toEqual(lookup(lon));
    });

    it('reaches all 249 rows in a sweep of the zodiac every 0.01 degree, and every nakshatra has the lord of the Vimshottari ring', () => {
      const reached = new Set<number>();
      for (let i = 0; i < 36000; i++) {
        const r = lookup(i / 100);
        reached.add(r.row);
        const n = vNak.findIndex((v) => v.id === r.nakshatra);
        expect(r.star, `${i / 100}`).toBe(at(vVim.lords, mod(vVim.first_nakshatra_lord + n, 9)).id);
      }
      expect([...reached].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 249 }, (_, i) => i + 1),
      );
    });

    // Each vector below is worked by hand in docs/handoffs/mm-5c-status.md 7.2: it is not a published value.
    it('finds the four lords of the hand-worked longitudes (hand-worked, not a published value)', () => {
      const four = (lon: number) => {
        const r = lookup(lon);
        return [r.row, r.sign, r.nakshatra, r.star, r.sub, r.subSub];
      };
      expect(four(0)).toEqual([1, 'mesha', 'ashvini', 'ketu', 'ketu', 'ketu']);
      // 490 thirds is the end of the first sub-sub part: the boundary belongs to the next one (Venus).
      expect(lookup(490 / 10800).subSub).toBe('venus');
      expect(lookup(0.04536).subSub).toBe('ketu');
      expect(four(3)).toEqual([3, 'mesha', 'ashvini', 'ketu', 'sun', 'sun']);
      expect(four(14)).toEqual([10, 'mesha', 'bharani', 'venus', 'venus', 'mars']);
      expect(lookup(14 - 1e-6).subSub).toBe('moon');
      expect(four(30)).toEqual([23, 'vrishabha', 'krittika', 'sun', 'rahu', 'saturn']);
      expect(four(90)).toEqual([63, 'karka', 'punarvasu', 'jupiter', 'moon', 'saturn']);
      expect(four(270)).toEqual([189, 'makara', 'uttara-ashadha', 'sun', 'rahu', 'saturn']);
      expect(four(120)).toEqual([84, 'simha', 'magha', 'ketu', 'ketu', 'ketu']);
      expect(four(359.99999999)).toEqual([249, 'meena', 'revati', 'mercury', 'saturn', 'jupiter']);
    });

    it('divides the cut sub part at 30 degrees in its whole stretch, not in the piece (hand-worked, not a published value)', () => {
      const row23 = need(tab.rows[22], 'row 23');
      expect(row23.whole).toEqual([105_200, 112_400]);
      // x = 324,000 thirds; p = 324,000 - 3 x 105,200 = 8,400 into the whole; Rahu 10x18x18 = 3,240, Jupiter 2,880, Saturn 3,420.
      expect(3 * row23.from - 3 * 105_200).toBe(8400);
      expect([10 * 18 * 18, 10 * 18 * 16, 10 * 18 * 19]).toEqual([3240, 2880, 3420]);
      expect(3240 + 2880).toBeLessThan(8400);
      expect(8400).toBeLessThan(3240 + 2880 + 3420);
      expect(lookup(30).subSub).toBe('saturn');
    });
  });

  describe('the probe chart of the status file, looked up again from the printed longitudes', () => {
    // docs/handoffs/mm-5c-status.md 7.3: positions computed on our own Swiss backend (1990-01-15 06:30 UT, Krishnamurti ayanamsa,
    // Placidus, a coordinate pair as the place), longitudes to four decimals. Every lord below is COMPUTED, not a published value.
    // [name, longitude, sign number, row, nakshatra, sign lord, star lord, sub lord, sub-sub lord]
    const probe: [string, number, number, number, string, string, string, string, string][] = [
      ['Sun', 271.2203, 10, 189, 'uttara-ashadha', 'saturn', 'sun', 'rahu', 'mars'],
      ['Moon', 141.0062, 5, 98, 'purva-phalguni', 'sun', 'venus', 'jupiter', 'venus'],
      ['Mars', 236.1214, 8, 165, 'jyeshtha', 'mars', 'mercury', 'jupiter', 'jupiter'],
      ['Mercury', 257.889, 9, 179, 'purva-ashadha', 'jupiter', 'venus', 'mars', 'venus'],
      ['Jupiter', 69.7684, 3, 48, 'ardra', 'mercury', 'rahu', 'jupiter', 'venus'],
      ['Venus', 277.1969, 10, 193, 'uttara-ashadha', 'saturn', 'sun', 'ketu', 'sun'],
      ['Saturn', 263.6629, 9, 182, 'purva-ashadha', 'jupiter', 'venus', 'saturn', 'rahu'],
      ['Rahu (true)', 292.9481, 10, 203, 'shravana', 'saturn', 'moon', 'sun', 'jupiter'],
      ['Ketu (true)', 112.9481, 4, 79, 'ashlesha', 'moon', 'mercury', 'moon', 'mercury'],
      ['Rahu (mean)', 294.0814, 10, 204, 'dhanishta', 'saturn', 'mars', 'mars', 'moon'],
      ['Ketu (mean)', 114.0814, 4, 80, 'ashlesha', 'moon', 'mercury', 'mars', 'moon'],
      ['Cusp 1', 9.12, 1, 7, 'ashvini', 'mars', 'ketu', 'jupiter', 'rahu'],
      ['Cusp 2', 39.9458, 2, 28, 'krittika', 'venus', 'sun', 'venus', 'ketu'],
      ['Cusp 3', 64.8771, 3, 44, 'mrigashira', 'mercury', 'mars', 'venus', 'ketu'],
      ['Cusp 4', 88.7383, 3, 60, 'punarvasu', 'mercury', 'jupiter', 'venus', 'ketu'],
      ['Cusp 5', 115.4947, 4, 81, 'ashlesha', 'moon', 'mercury', 'rahu', 'venus'],
      ['Cusp 6', 148.9221, 5, 104, 'uttara-phalguni', 'sun', 'sun', 'mars', 'mercury'],
      ['Cusp 7', 189.12, 7, 131, 'swati', 'venus', 'rahu', 'jupiter', 'saturn'],
      ['Cusp 8', 219.9458, 8, 152, 'anuradha', 'mars', 'saturn', 'venus', 'mercury'],
      ['Cusp 9', 244.8771, 9, 171, 'mula', 'jupiter', 'ketu', 'mars', 'rahu'],
      ['Cusp 10', 268.7383, 9, 187, 'uttara-ashadha', 'jupiter', 'sun', 'mars', 'saturn'],
      ['Cusp 11', 295.4947, 10, 205, 'dhanishta', 'saturn', 'mars', 'rahu', 'venus'],
      ['Cusp 12', 328.9221, 11, 227, 'purva-bhadrapada', 'saturn', 'jupiter', 'sun', 'rahu'],
    ];

    it('has the rows, nakshatras, sign lords, star lords, sub lords and sub-sub lords of the 23 probe points (computed, not a published value)', () => {
      expect(probe).toHaveLength(23);
      for (const [name, lon, sgn, row, nk, sl, st, sub, ss] of probe) {
        expect(lookup(lon), name).toMatchObject({
          row,
          signNumber: sgn,
          nakshatra: nk,
          signLord: sl,
          star: st,
          sub,
          subSub: ss,
        });
      }
    });

    it('puts the probe Sun 6.9 arcseconds before the end of row 189, a sub boundary, so that its sub lord is Rahu (computed, not a published value)', () => {
      const end = need(tab.rows[188], 'row 189').to;
      expect(end - 271.2203 * 3600).toBeCloseTo(6.9, 1);
    });
  });

  describe('schools.yaml', () => {
    it('has the one school default, naming the table default, which exists in table.yaml', () => {
      expect(docs.schools.default).toBe('default');
      expect(Object.keys(schoolList)).toEqual(['default']);
      expect(schoolList.default).toMatchObject({ table: 'default' });
      expect(Object.hasOwn(tables(docs.table), schoolList.default?.table as string)).toBe(true);
    });
  });

  describe('names and numbers only', () => {
    const everything = (f: string) => text(dir, f);
    const bad =
      /\b(auspicious|inauspicious|lucky|unlucky|favourable|favorable|fortunate|benefic|malefic|strong|weak|good|bad|harm|danger|evil|significator|ruling)\b|会|會/i;
    /** The data of every file with the comment lines and the `source` notes taken out. */
    const dataOf = (f: string) =>
      text(dir, f)
        .split('\n')
        .filter((l) => !l.trimStart().startsWith('#') && !l.trimStart().startsWith('source:'))
        .join('\n');
    const strings = (n: unknown): string[] =>
      typeof n === 'string'
        ? [n]
        : typeof n === 'object' && n !== null
          ? Object.entries(n).flatMap(([k, v]) => [k, ...strings(v)])
          : [];

    it('holds no 会 in any pack file or in ATTRIBUTION.md', () => {
      for (const f of ['method.yaml', ...FILES.map((x) => `${x}.yaml`), 'ATTRIBUTION.md'])
        expect(everything(f), f).not.toMatch(/[会會]/);
    });

    it('holds no meaning word and no good or bad label outside the source notes (P2), and no gloss, class or meaning key', () => {
      for (const f of ['method', ...FILES]) {
        expect(dataOf(`${f}.yaml`).match(bad), f).toBeNull();
        expect(dataOf(`${f}.yaml`), f).not.toMatch(
          /^\s*(gloss|meaning|label|class|grade|score|luck|auspicious|house|signification):/m,
        );
      }
    });

    it('holds no second-person, future-tense or luck word in any name, description, note or source (the English P2 words)', () => {
      const words =
        /(?<![A-Za-zǒ])(you|your|yours|yourself|will|shall|should|ought to|going to|lucky|unlucky|favou?rable|unfavou?rable|auspicious|inauspicious|fortunate|unfortunate|ominous)(?![A-Za-zǒ])/i;
      for (const f of ['method', ...FILES])
        for (const s of strings(load(dir, `${f}.yaml`)))
          expect(s.match(words), `${f}: ${s.slice(0, 40)}`).toBeNull();
    });

    it('passes the P2 word lists in every name and description', () => {
      const found: string[] = [];
      const scan = (t: string, locale: string, where: string) => {
        for (const f of p2Findings(t, locale)) found.push(`${where}: ${f.category} "${f.word}"`);
      };
      const walkNode = (node: unknown, where: string): void => {
        if (typeof node !== 'object' || node === null) return;
        for (const [k, v] of Object.entries(node)) {
          const here = `${where}.${k}`;
          if (
            (k === 'name' || k === 'names' || k === 'description') &&
            typeof v === 'object' &&
            v !== null
          )
            for (const [loc, t] of Object.entries(v)) scan(String(t), loc, `${here}.${loc}`);
          else walkNode(v, here);
        }
      };
      walkNode(method, 'method');
      for (const f of FILES) walkNode(docs[f], f);
      expect(found).toEqual([]);
    });
  });

  it('validates as a folder with zero warnings (the engine validator; the adapter must be registered by the core)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});

// Structure of the built-in `feng-shui-default` pack (MM.7, SPEC 12.14 and 12.8): the shape the parser reads and the checks of
// docs/handoffs/mm-7-status.md 6.8 on every table: the eight trigrams and the line-change rule of the Eight Mansions table, the 24
// mountain spans, palaces and polarity, the flight order, the nine periods, the branches with the Tai Sui and Three Killings, and the
// schools. The pack is data: the arithmetic is code. A small flight function below reads the PARSED tables so that the tables, and
// not a copy of them, produce the charts. Every fixture is labelled: a published worked value says where it is published, a chart
// that equals a published chart says it was recomputed and not copied, and any other value is `computed, not a published value`.
// No published chart is copied into the repository (owner question 1, answer a).
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'feng-shui-default');
type Obj = Record<string, unknown>;
const text = (f: string) => readFileSync(join(dir, f), 'utf8');
const load = (f: string) => parse(text(f)) as Obj;
const FILES = ['schools', 'mansions', 'mountains', 'stars', 'periods', 'killings'] as const;
type File = (typeof FILES)[number];
const method = load('method.yaml');
const docs = Object.fromEntries(FILES.map((f) => [f, load(`${f}.yaml`)])) as Record<File, Obj>;

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const tables = (doc: Obj) => doc.tables as Record<string, Obj>;
const rows = (v: unknown) => Object.entries(v as Record<string, Obj>);
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 600;
const sortedStr = (a: Iterable<string>) => [...a].sort();
const sortedNum = (a: Iterable<number>) => [...a].sort((x, y) => x - y);
const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`missing ${what}`);
  return v;
};

type Trigram = { id: string; number: number; compass: string };
type Mansions = {
  trigrams: Trigram[];
  names: { id: string; name: Obj }[];
  groups: { id: string; kuas: number[] }[];
  five: { male: number; female: number };
  rows: { kua: number; trigram: string; group: string; directions: Record<string, string> }[];
};
type Mountain = {
  id: string;
  name: { zh: string; en: string };
  from: number;
  to: number;
  palace: string;
  position: number;
  polarity: 'yang' | 'yin';
};
type Palace = { id: string; number: number; compass: string };
type Stars = {
  palaces: Palace[];
  flight: string[];
  grid: string[];
  stars: { number: number }[];
  annual: { anchor_year: number; anchor_star: number; step: number };
  months: { order: string[]; step: number; groups: { branches: string[]; first: number }[] };
};
type Periods = {
  first_year: number;
  years: number;
  count: number;
  rows: { number: number; from: number; to: number }[];
};
type Killings = {
  branches: { id: string; name: Obj; mountain: string }[];
  killings: { id: string }[];
  triads: ({ branches: string[] } & Record<string, unknown>)[];
};

const mansions = tables(docs.mansions).default as unknown as Mansions;
const mountainTable = tables(docs.mountains).default as unknown as {
  width: number;
  mountains: Mountain[];
};
const mountains = mountainTable.mountains;
const stars = tables(docs.stars).default as unknown as Stars;
const periods = tables(docs.periods).default as unknown as Periods;
const killings = tables(docs.killings).default as unknown as Killings;
const schoolList = (docs.schools.schools ?? {}) as Record<string, Obj>;

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const BRANCHES = ['zi', 'chou', 'yin', 'mao', 'chen', 'si', 'wu', 'wei', 'shen', 'yu', 'xu', 'hai'];
const MANSION_IDS = [
  'fu-wei',
  'huo-hai',
  'jue-ming',
  'liu-sha',
  'sheng-qi',
  'tian-yi',
  'wu-gui',
  'yan-nian',
];

const palaceNumber = new Map(stars.palaces.map((p) => [p.id, p.number]));
const palaceOfNumber = new Map(stars.palaces.map((p) => [p.number, p.id]));
const wrap9 = (n: number) => ((((n - 1) % 9) + 9) % 9) + 1;
const mountain = (id: string) =>
  need(
    mountains.find((m) => m.id === id),
    `mountain ${id}`,
  );
const byPalace = (p: string) =>
  mountains.filter((m) => m.palace === p).sort((a, b) => a.position - b.position);

/** The mountain whose span `[from, to)` holds `deg` (a span wraps at 360 for 子). */
const mountainAt = (deg: number) =>
  need(
    mountains.find((m) =>
      m.from < m.to ? deg >= m.from && deg < m.to : deg >= m.from || deg < m.to,
    ),
    `span of ${deg}`,
  );
/** The flight of the Lo Shu path from the centre, the star `star` in the centre, increasing (forward) or decreasing. */
const fly = (star: number, forward: boolean) =>
  Object.fromEntries(
    stars.flight.map((p, k) => [p, wrap9(forward ? star + k : star - k)]),
  ) as Record<string, number>;
/** Forward when the mountain, at its position in the palace numbered like the star (like the period for the star 5), is yang. */
const goesForward = (star: number, m: Mountain, period: number) =>
  byPalace(need(palaceOfNumber.get(star === 5 ? period : star), 'palace'))[m.position - 1]
    ?.polarity === 'yang';
function chart(period: number, facingDegrees: number) {
  const facing = mountainAt(facingDegrees);
  const i = mountains.indexOf(facing);
  const sitting = need(mountains[(i + 12) % 24], 'sitting');
  const base = fly(period, true);
  const mountainStar = need(base[sitting.palace], 'base');
  const waterStar = need(base[facing.palace], 'base');
  const mForward = goesForward(mountainStar, sitting, period);
  const wForward = goesForward(waterStar, facing, period);
  return {
    facing,
    sitting,
    base,
    mountainStar,
    waterStar,
    mForward,
    wForward,
    mountain: fly(mountainStar, mForward),
    water: fly(waterStar, wForward),
  };
}
/** The grid as a chart is drawn (South at the top): `SE S SW / E C W / NE N NW`. */
const g3 = (plate: Record<string, number>) =>
  [0, 3, 6]
    .map((r) =>
      stars.grid
        .slice(r, r + 3)
        .map((p) => plate[p])
        .join(' '),
    )
    .join(' / ');

// The Li Chun year to its period and the Kua of a year (status 3.1, 3.8): arithmetic only.
const period = (year: number) =>
  (((Math.floor((year - periods.first_year) / periods.years) % periods.count) + periods.count) %
    periods.count) +
  1;
const to19 = wrap9;
const kuaRaw = (year: number, gender: 'male' | 'female') =>
  gender === 'male' ? to19(11 - year) : to19(year + 4);
const kuaNumber = (year: number, gender: 'male' | 'female') => {
  const raw = kuaRaw(year, gender);
  return raw === 5 ? mansions.five[gender] : raw;
};
const annualStar = (year: number) =>
  to19(stars.annual.anchor_star + stars.annual.step * (year - stars.annual.anchor_year));
const firstMonthStar = (yearBranch: string) =>
  need(
    stars.months.groups.find((g) => g.branches.includes(yearBranch)),
    `group of ${yearBranch}`,
  ).first;
const monthStar = (liChunYear: number, monthIndex: number) =>
  to19(
    firstMonthStar(need(BRANCHES[(((liChunYear - 4) % 12) + 12) % 12], 'branch')) +
      stars.months.step * monthIndex,
  );

describe('feng-shui-default pack', () => {
  it('is a built-in chart method for the feng-shui adapter, CC0, with its six data files and nothing else', () => {
    expect(method).toMatchObject({
      id: 'feng-shui-default',
      version: '1.0.0',
      publisher: 'builtin',
      adapter: 'feng-shui',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect(sortedStr(method.data as string[])).toEqual(sortedStr(FILES.map((f) => `./${f}.yaml`)));
    expect(sortedStr(readdirSync(dir))).toEqual(
      sortedStr(['ATTRIBUTION.md', 'method.yaml', ...FILES.map((f) => `${f}.yaml`)]),
    );
  });

  it('has a table of valid id and a source note of at most 600 characters in every table file and school', () => {
    for (const f of ['mansions', 'mountains', 'stars', 'periods', 'killings'] as const)
      for (const [id, t] of rows(tables(docs[f]))) {
        expect(id).toMatch(ID);
        expect(hasSource(t), `${f}.${id}`).toBe(true);
      }
    for (const [id, s] of Object.entries(schoolList)) {
      expect(id).toMatch(ID);
      expect(hasSource(s), `schools.${id}`).toBe(true);
    }
  });

  describe('mansions.yaml', () => {
    const tri = new Map(mansions.trigrams.map((t) => [t.id, t]));

    it('has the eight trigrams, numbered 1, 2, 3, 4, 6, 7, 8, 9, each compass point once', () => {
      expect(sortedNum(mansions.trigrams.map((t) => t.number))).toEqual([1, 2, 3, 4, 6, 7, 8, 9]);
      expect(sortedStr(mansions.trigrams.map((t) => t.compass))).toEqual(sortedStr(COMPASS));
      for (const t of mansions.trigrams) expect(t.id).toMatch(ID);
    });

    it('agrees with the Lo Shu palaces of stars.yaml on the number of each compass point', () => {
      for (const t of mansions.trigrams)
        expect(stars.palaces.find((p) => p.compass === t.compass)?.number, t.id).toBe(t.number);
    });

    it('has eight names with unique ids, in alphabetical order on purpose (no grouping), and two groups of Kua numbers', () => {
      const ids = mansions.names.map((n) => n.id);
      expect(ids).toEqual(MANSION_IDS);
      expect(ids).toEqual(sortedStr(ids));
      expect(new Set(ids).size).toBe(8);
      // a name carries an id and a name and nothing else: no class, no group, no gloss
      for (const n of mansions.names) expect(Object.keys(n).sort()).toEqual(['id', 'name']);
      expect(Object.fromEntries(mansions.groups.map((g) => [g.id, g.kuas]))).toEqual({
        east: [1, 3, 4, 9],
        west: [2, 6, 7, 8],
      });
    });

    it('has eight rows, one for each Kua number, a trigram that carries the number and a group that holds it', () => {
      expect(sortedNum(mansions.rows.map((r) => r.kua))).toEqual([1, 2, 3, 4, 6, 7, 8, 9]);
      const group = new Map(mansions.groups.flatMap((g) => g.kuas.map((k) => [k, g.id] as const)));
      for (const r of mansions.rows) {
        expect(tri.get(r.trigram)?.number, `kua ${r.kua} trigram`).toBe(r.kua);
        expect(group.get(r.kua), `kua ${r.kua} group`).toBe(r.group);
      }
      // the row for a raw 5: a man 2, a woman 8, both Kua numbers of the table
      expect(mansions.five).toEqual({ male: 2, female: 8 });
    });

    it('gives every row a permutation of the eight compass points over the eight names, and each column holds each point once', () => {
      for (const r of mansions.rows) {
        expect(sortedStr(Object.keys(r.directions)), `kua ${r.kua}`).toEqual(MANSION_IDS);
        expect(sortedStr(Object.values(r.directions)), `kua ${r.kua}`).toEqual(sortedStr(COMPASS));
      }
      for (const n of MANSION_IDS)
        expect(sortedStr(mansions.rows.map((r) => need(r.directions[n], `${n} cell`))), n).toEqual(
          sortedStr(COMPASS),
        );
    });

    it('obeys the line-change rule: each name is one fixed set of changed lines between the Kua trigram and the trigram in its direction (computed rule of status 3.4, not a published value)', () => {
      // the lines of each trigram, bottom to top (1 = a solid line)
      const LINES: Record<string, [number, number, number]> = {
        kan: [0, 1, 0],
        kun: [0, 0, 0],
        zhen: [1, 0, 0],
        xun: [0, 1, 1],
        qian: [1, 1, 1],
        dui: [1, 1, 0],
        gen: [0, 0, 1],
        li: [1, 0, 1],
      };
      const at = new Map(mansions.trigrams.map((t) => [t.compass, t.id]));
      const want: Record<string, string> = {
        'fu-wei': '000',
        'sheng-qi': '001',
        'huo-hai': '100',
        'tian-yi': '110',
        'jue-ming': '010',
        'wu-gui': '011',
        'liu-sha': '101',
        'yan-nian': '111',
      };
      const seen = new Map<string, Set<string>>(MANSION_IDS.map((n) => [n, new Set()]));
      for (const r of mansions.rows)
        for (const [n, d] of Object.entries(r.directions)) {
          const a = need(LINES[r.trigram], r.trigram);
          const b = need(LINES[need(at.get(d), d)], d);
          seen.get(n)?.add(a.map((x, i) => (x === b[i] ? '0' : '1')).join(''));
        }
      for (const n of MANSION_IDS) expect([...(seen.get(n) ?? [])], n).toEqual([want[n]]);
    });

    it('puts fu-wei in the direction of the row trigram, and the first four names of a group in the directions of that group', () => {
      const compassOf = new Map(mansions.trigrams.map((t) => [t.id, t.compass]));
      const ring = (g: string) =>
        new Set(
          mansions.rows.filter((r) => r.group === g).map((r) => need(compassOf.get(r.trigram), g)),
        );
      for (const r of mansions.rows) {
        expect(r.directions['fu-wei']).toBe(compassOf.get(r.trigram));
        const first4 = ['sheng-qi', 'tian-yi', 'yan-nian', 'fu-wei'].map((n) =>
          need(r.directions[n], n),
        );
        expect(sortedStr(first4), `kua ${r.kua}`).toEqual(sortedStr(ring(r.group)));
      }
    });

    it('gives the Kua 4 row of status 7.2 (computed, not a published value)', () => {
      expect(mansions.rows.find((r) => r.kua === 4)?.directions).toEqual({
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
  });

  describe('the Kua number (the formula of status 3.1 over the pack row for a raw 5)', () => {
    it('reproduces the seven worked values of the read pages (published worked values: a blog, a news article about 2005, a blog)', () => {
      const published: [number, 'male' | 'female', number][] = [
        [1981, 'male', 1],
        [2000, 'male', 9],
        [1973, 'female', 6],
        [2005, 'male', 4],
        [2005, 'female', 2],
        [1976, 'male', 6],
        [1982, 'female', 6],
      ];
      for (const [y, g, want] of published) expect(kuaNumber(y, g), `${y} ${g}`).toBe(want);
    });

    it('converts a raw 5 by the pack row: 1995 man to 2 and 1990 woman to 8 (computed, not a published value)', () => {
      expect([kuaRaw(1995, 'male'), kuaNumber(1995, 'male')]).toEqual([5, 2]);
      expect([kuaRaw(1990, 'female'), kuaNumber(1990, 'female')]).toEqual([5, 8]);
    });

    it('gives a man 4 for the year 2023 and 3 for 2024 (computed, not a published value; the instant rule is the provider test)', () => {
      expect([kuaNumber(2023, 'male'), kuaNumber(2024, 'male')]).toEqual([4, 3]);
    });
  });

  describe('mountains.yaml', () => {
    it('lists the 24 mountains clockwise from zi with unique ids and names, a width of 15', () => {
      expect(mountains).toHaveLength(24);
      expect(mountainTable.width).toBe(15);
      expect(new Set(mountains.map((m) => m.id)).size).toBe(24);
      expect(new Set(mountains.map((m) => m.name.zh)).size).toBe(24);
      expect(new Set(mountains.map((m) => m.name.en)).size).toBe(24);
      expect(mountains.map((m) => m.name.zh).join('')).toBe(
        '子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬',
      );
      for (const m of mountains) expect(m.id).toMatch(ID);
    });

    it('tiles 0 to 360 once: each from is the previous to, each span is 15 wide, zi starts at 352.5 and every from is a multiple of 7.5', () => {
      expect(mountain('zi').from).toBe(352.5);
      mountains.forEach((m, i) => {
        const prev = need(mountains[(i + 23) % 24], 'previous');
        expect(m.from, m.id).toBe(prev.to);
        expect((((m.to - m.from) % 360) + 360) % 360, m.id).toBe(15);
        expect(m.from % 7.5, m.id).toBe(0);
        expect((m.from + 7.5) % 15, `${m.id} centre`).toBe(0);
      });
    });

    it('holds three mountains in each of the eight palaces, positions 1, 2, 3 clockwise, none in the centre', () => {
      for (const p of stars.palaces.filter((q) => q.id !== 'c')) {
        const ms = byPalace(p.id);
        expect(
          ms.map((m) => m.position),
          p.id,
        ).toEqual([1, 2, 3]);
        const idx = ms.map((m) => mountains.indexOf(m));
        expect(
          idx.map((x, k) => (k === 0 ? 1 : (x - need(idx[k - 1], 'idx') + 24) % 24)),
          p.id,
        ).toEqual([1, 1, 1]);
      }
      expect(mountains.every((m) => palaceNumber.has(m.palace) && m.palace !== 'c')).toBe(true);
    });

    it('has the polarity pattern of the palaces (yang, yin, yin for 1, 3, 7, 9 and yin, yang, yang for 2, 4, 6, 8) and the opposite mountain in the opposite palace at the same position (computed rule, not a published value)', () => {
      for (const p of stars.palaces.filter((q) => q.id !== 'c'))
        expect(
          byPalace(p.id).map((m) => m.polarity),
          p.id,
        ).toEqual(p.number % 2 ? ['yang', 'yin', 'yin'] : ['yin', 'yang', 'yang']);
      mountains.forEach((m, i) => {
        const o = need(mountains[(i + 12) % 24], 'opposite');
        expect(
          need(palaceNumber.get(m.palace), 'n') + need(palaceNumber.get(o.palace), 'n'),
          m.id,
        ).toBe(10);
        expect(o.position, m.id).toBe(m.position);
      });
    });

    it('gives each character the polarity of the published table (432 entries compared once with 0 differences; the table is written out here)', () => {
      const yang = '甲丙庚壬寅巳申亥乾坤艮巽';
      const yin = '乙丁辛癸子丑卯辰午未酉戌';
      for (const m of mountains)
        expect(m.polarity, m.name.zh).toBe(yang.includes(m.name.zh) ? 'yang' : 'yin');
      expect([...yang, ...yin].sort()).toEqual(sortedStr(mountains.map((m) => m.name.zh)));
    });

    it('reads a facing to the mountain whose span holds it, an edge going to the later one (status 7.4; computed, not a published value)', () => {
      const edges: [number, string][] = [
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
      for (const [d, id] of edges) expect(mountainAt(d).id, `${d}`).toBe(id);
      // the spans equal the formula index = floor(((facing + 7.5) mod 360) / 15) at every quarter degree
      for (let d = 0; d < 360; d += 0.25)
        expect(mountains.indexOf(mountainAt(d)), `${d}`).toBe(Math.floor(((d + 7.5) % 360) / 15));
      // the sitting mountain is 12 places on: of 90 (mao) it is yu, of 165 (bing) it is ren
      expect(chart(9, 90).sitting.id).toBe('yu');
      expect(chart(9, 165).sitting.id).toBe('ren');
    });
  });

  describe('stars.yaml', () => {
    it('has the nine Lo Shu palaces numbered 1 to 9 and the nine star names', () => {
      expect(sortedNum(stars.palaces.map((p) => p.number))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (const p of stars.palaces) expect(p.id).toMatch(ID);
      expect(stars.stars.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });

    it('flies from the centre in the order c, nw, w, ne, s, n, sw, e, se (numbers 5, 6, 7, 8, 9, 1, 2, 3, 4) and draws SE S SW / E C W / NE N NW', () => {
      expect(stars.flight).toEqual(['c', 'nw', 'w', 'ne', 's', 'n', 'sw', 'e', 'se']);
      expect(stars.flight.map((p) => palaceNumber.get(p))).toEqual([5, 6, 7, 8, 9, 1, 2, 3, 4]);
      expect(stars.grid).toEqual(['se', 's', 'sw', 'e', 'c', 'w', 'ne', 'n', 'nw']);
      expect(sortedStr(stars.grid)).toEqual(sortedStr(stars.palaces.map((p) => p.id)));
    });

    it('gives the annual star 1 in 2026, 1999, 2008 and 2017 (published anchors: the MIT repository README, Wikipedia) and 3 in 2024 (computed, not a published value)', () => {
      expect([annualStar(2024), annualStar(2026)]).toEqual([3, 1]);
      for (const y of [1999, 2008, 2017]) expect(annualStar(y), `${y}`).toBe(1);
    });

    it('orders the twelve months from yin and gives each branch to one group with a first star from 1 to 9', () => {
      expect(stars.months.order).toEqual([
        'yin',
        'mao',
        'chen',
        'si',
        'wu',
        'wei',
        'shen',
        'yu',
        'xu',
        'hai',
        'zi',
        'chou',
      ]);
      expect(sortedStr(stars.months.groups.flatMap((g) => g.branches))).toEqual(
        sortedStr(BRANCHES),
      );
      for (const g of stars.months.groups) expect(g.first >= 1 && g.first <= 9).toBe(true);
      expect(stars.months.step).toBe(-1);
    });

    it('gives the first month of a chen year the star 5 and the second month 4 (status 7.6; computed, not a published value)', () => {
      expect([monthStar(2024, 0), monthStar(2024, 1)]).toEqual([5, 4]);
    });

    it('runs the annual and monthly rules against lunar-typescript on 1900 to 2099 (computed, not a published value; library numbers only)', () => {
      const lib = createRequire(join(methodsDir, '../../core/package.json'))(
        'lunar-typescript',
      ) as {
        Solar: {
          fromYmdHms(y: number, m: number, d: number, h: number, mi: number, s: number): LibSolar;
          fromJulianDay(jd: number): LibSolar;
        };
      };
      type LibSolar = {
        getJulianDay(): number;
        getLunar(): {
          getJieQiTable(): Record<string, LibSolar>;
          getYearNineStar(sect: number): { getNumber(): string };
          getMonthNineStar(sect: number): { getNumber(): string };
        };
      };
      const NUM: Record<string, number> = {
        一: 1,
        二: 2,
        三: 3,
        四: 4,
        五: 5,
        六: 6,
        七: 7,
        八: 8,
        九: 9,
      };
      const JIE = [
        '立春',
        '惊蛰',
        '清明',
        '立夏',
        '芒种',
        '小暑',
        '立秋',
        '白露',
        '寒露',
        '立冬',
        '大雪',
        '小寒',
      ];
      const monthIndex = (b: string) => stars.months.order.indexOf(b);
      expect(JIE).toHaveLength(12);
      for (let y = 1900; y <= 2099; y++) {
        const mid = lib.Solar.fromYmdHms(y, 7, 1, 12, 0, 0).getLunar();
        expect(NUM[mid.getYearNineStar(2).getNumber()], `annual ${y}`).toBe(annualStar(y));
      }
      let n = 0;
      for (let k = 0; k < 17; k++) {
        const y = 1900 + 11 * k; // 11 is prime to 12: the steps run through all twelve year branches
        const tab = lib.Solar.fromYmdHms(y, 7, 1, 12, 0, 0).getLunar().getJieQiTable();
        const tabNext = lib.Solar.fromYmdHms(y + 1, 7, 1, 12, 0, 0)
          .getLunar()
          .getJieQiTable();
        JIE.forEach((jie, i) => {
          // 12 days after each 節; the 小寒 that closes the Li Chun year is in the next calendar year
          const s = need((jie === '小寒' ? tabNext : tab)[jie], `${y} ${jie}`);
          const date = lib.Solar.fromJulianDay(s.getJulianDay() + 12).getLunar();
          const got = NUM[date.getMonthNineStar(2).getNumber()];
          expect(got, `${y} ${jie}`).toBe(monthStar(y, i));
          n++;
        });
      }
      expect(n).toBe(204);
      expect(monthIndex('chou')).toBe(11);
    });
  });

  describe('the flying-star plates read from the parsed tables', () => {
    it('reproduces FS-1 to FS-3 of status 7.3 (each equal to the chart published for this period and facing in the Wikibooks book, recomputed and not copied)', () => {
      const FS: [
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
        // name, period, facing, base, mountain centre, forward, mountain plate, water centre, forward, water plate
        [
          'FS-1',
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
          'FS-2',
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
          'FS-3',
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
      ];
      for (const [name, p, deg, base, mc, mf, mg, wc, wf, wg] of FS) {
        const c = chart(p, deg);
        expect(g3(c.base), `${name} base`).toBe(base);
        expect([c.mountainStar, c.mForward, g3(c.mountain)], `${name} mountain`).toEqual([
          mc,
          mf,
          mg,
        ]);
        expect([c.waterStar, c.wForward, g3(c.water)], `${name} water`).toEqual([wc, wf, wg]);
      }
    });

    it('reproduces the three further charts of status 7.3 and the two property charts of 7.7 (computed, not published values)', () => {
      const more: [number, number, number, boolean, string, number, boolean, string][] = [
        [9, 120, 1, true, '9 5 7 / 8 1 3 / 4 6 2', 8, false, '9 4 2 / 1 8 6 / 5 3 7'],
        [5, 90, 7, false, '8 3 1 / 9 7 5 / 4 2 6', 3, false, '4 8 6 / 5 3 1 / 9 7 2'],
        [1, 270, 8, true, '7 3 5 / 6 8 1 / 2 4 9', 3, false, '4 8 6 / 5 3 1 / 9 7 2'],
        // 7.7: facing 165 with the period 9 typed, and with the period 8 read from 2005-06-15
        [9, 165, 5, true, '4 9 2 / 3 5 7 / 8 1 6', 4, false, '5 9 7 / 6 4 2 / 1 8 3'],
        [8, 165, 4, false, '5 9 7 / 6 4 2 / 1 8 3', 3, true, '2 7 9 / 1 3 5 / 6 8 4'],
      ];
      for (const [p, deg, mc, mf, mg, wc, wf, wg] of more) {
        const c = chart(p, deg);
        expect([c.mountainStar, c.mForward, g3(c.mountain)], `P${p} ${deg} mountain`).toEqual([
          mc,
          mf,
          mg,
        ]);
        expect([c.waterStar, c.wForward, g3(c.water)], `P${p} ${deg} water`).toEqual([wc, wf, wg]);
      }
    });

    it('holds for every period and sitting mountain (216 pairs, computed rules of status 3.6 and 3.7, no published chart): the plate centres are the base stars of the sitting and facing palaces, each plate is a flight, and the three statements of the star 5 rule agree', () => {
      let pairs = 0;
      let fives = 0;
      for (let p = 1; p <= 9; p++)
        for (const sit of mountains) {
          const facing = need(mountains[(mountains.indexOf(sit) + 12) % 24], 'facing');
          const centreDeg = (sit.from + 7.5 + 180) % 360; // the middle of the facing mountain
          const c = chart(p, centreDeg);
          pairs++;
          expect(c.facing.id).toBe(facing.id);
          expect(c.mountainStar).toBe(c.base[sit.palace]);
          expect(c.waterStar).toBe(c.base[facing.palace]);
          for (const [plate, star, fwd] of [
            [c.mountain, c.mountainStar, c.mForward],
            [c.water, c.waterStar, c.wForward],
          ] as const) {
            expect(plate.c).toBe(star);
            expect(stars.flight.map((q) => plate[q])).toEqual(
              stars.flight.map((_, k) => wrap9(fwd ? star + k : star - k)),
            );
          }
          // the star 5 never enters in period 5 (it is the centre of the base plate and stands in no palace)
          if (p === 5) expect([c.mountainStar, c.waterStar]).not.toContain(5);
          // the three statements of the rule: the palace numbered like the period, the palace that holds the 5 in the base
          // plate, and the mountain used (the polarity of the mountain itself) give one direction when the 5 is in the centre
          for (const [star, used] of [
            [c.mountainStar, sit],
            [c.waterStar, c.facing],
          ] as const) {
            if (star !== 5) continue;
            fives++;
            const like = goesForward(5, used, p);
            const holder = need(
              stars.flight.find((q) => c.base[q] === 5),
              'holder of 5',
            );
            expect(
              byPalace(holder)[used.position - 1]?.polarity === 'yang',
              `P${p} ${used.id} holder`,
            ).toBe(like);
            expect(used.polarity === 'yang', `P${p} ${used.id} used`).toBe(like);
          }
        }
      expect(pairs).toBe(216);
      expect(fives).toBeGreaterThan(0);
    });
  });

  describe('periods.yaml', () => {
    it('has nine consecutive blocks of 20 years from 1864', () => {
      expect([periods.first_year, periods.years, periods.count]).toEqual([1864, 20, 9]);
      expect(periods.rows).toHaveLength(9);
      periods.rows.forEach((r, i) => {
        expect(r.number).toBe(i + 1);
        expect(r.to - r.from).toBe(19);
        expect(r.from).toBe(periods.first_year + 20 * i);
      });
    });

    it('gives the period of a Li Chun year by the formula, the rows and the cycle (computed, not a published value; 2004 begins period 8 and 2024 period 9 in the read sources)', () => {
      for (const r of periods.rows)
        for (let y = r.from; y <= r.to; y++) expect(period(y), `${y}`).toBe(r.number);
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
      for (const [y, p] of Object.entries(want)) expect(period(Number(y)), y).toBe(p);
    });
  });

  describe('killings.yaml', () => {
    it('has the twelve branches in order, each standing on the mountain of its own id', () => {
      expect(killings.branches.map((b) => b.id)).toEqual(BRANCHES);
      for (const b of killings.branches) {
        expect(b.mountain, b.id).toBe(b.id);
        expect(mountains.some((m) => m.id === b.mountain)).toBe(true);
        expect((b.name as { zh: string }).zh, b.id).toBe(mountain(b.id).name.zh);
      }
    });

    it('gives the Tai Sui of a branch as the mountain of the same id and the palace of that mountain (status 7.6 rows; computed, not a published value)', () => {
      const tai = (year: number) => {
        const branch = need(BRANCHES[(((year - 4) % 12) + 12) % 12], 'branch');
        const b = need(
          killings.branches.find((x) => x.id === branch),
          branch,
        );
        return [b.mountain, mountain(b.mountain).palace];
      };
      expect([2024, 2025, 2026, 2027].map(tai)).toEqual([
        ['chen', 'se'],
        ['si', 'se'],
        ['wu', 's'],
        ['wei', 'sw'],
      ]);
    });

    it('has four triads that partition the twelve branches, and the three positions of each are the branch opposite its cardinal branch and one on each side, in the order jie-sha, zai-sha, sui-sha', () => {
      expect(killings.killings.map((k) => k.id)).toEqual(['jie-sha', 'zai-sha', 'sui-sha']);
      expect(killings.triads).toHaveLength(4);
      expect(sortedStr(killings.triads.flatMap((t) => t.branches))).toEqual(sortedStr(BRANCHES));
      const cardinal = ['zi', 'wu', 'yu', 'mao'];
      for (const t of killings.triads) {
        const c = t.branches.filter((b) => cardinal.includes(b));
        expect(c, `${t.branches}`).toHaveLength(1);
        const o = (BRANCHES.indexOf(need(c[0], 'cardinal')) + 6) % 12;
        expect([t['jie-sha'], t['zai-sha'], t['sui-sha']], `${t.branches}`).toEqual([
          BRANCHES[(o + 11) % 12],
          BRANCHES[o],
          BRANCHES[(o + 1) % 12],
        ]);
      }
      // the twelve positions of the four triads cover each branch exactly once
      expect(
        sortedStr(
          killings.triads.flatMap((t) => [t['jie-sha'], t['zai-sha'], t['sui-sha']] as string[]),
        ),
      ).toEqual(sortedStr(BRANCHES));
    });

    it('gives the Three Killings of the four years of status 7.6 by the triad that lists the year branch (computed, not a published value)', () => {
      const three = (year: number) => {
        const branch = need(BRANCHES[(((year - 4) % 12) + 12) % 12], 'branch');
        const t = need(
          killings.triads.find((x) => x.branches.includes(branch)),
          branch,
        );
        return [t['jie-sha'], t['zai-sha'], t['sui-sha']];
      };
      expect([2024, 2025, 2026, 2027].map(three)).toEqual([
        ['si', 'wu', 'wei'],
        ['yin', 'mao', 'chen'],
        ['hai', 'zi', 'chou'],
        ['shen', 'yu', 'xu'],
      ]);
    });

    it('gives the four annual plates of status 7.6 and the palace of the star 5 (computed, not a published value; the 2026 plate is the one the MIT repository names)', () => {
      const want: [number, number, string, string][] = [
        [2024, 3, '2 7 9 / 1 3 5 / 6 8 4', 'w'],
        [2025, 2, '1 6 8 / 9 2 4 / 5 7 3', 'ne'],
        [2026, 1, '9 5 7 / 8 1 3 / 4 6 2', 's'],
        [2027, 9, '8 4 6 / 7 9 2 / 3 5 1', 'n'],
      ];
      for (const [y, centre, plate, five] of want) {
        const p = fly(annualStar(y), true);
        expect(annualStar(y), `${y}`).toBe(centre);
        expect(g3(p), `${y}`).toBe(plate);
        expect(
          stars.flight.find((q) => p[q] === 5),
          `${y}`,
        ).toBe(five);
      }
    });
  });

  describe('schools.yaml', () => {
    it('has default and lunar-new-year, each naming tables that exist and a year_boundary the code knows', () => {
      expect(docs.schools.default).toBe('default');
      expect(Object.keys(schoolList)).toEqual(['default', 'lunar-new-year']);
      for (const [id, s] of Object.entries(schoolList)) {
        for (const k of ['mansions', 'mountains', 'stars', 'periods', 'killings'] as const)
          expect(Object.hasOwn(tables(docs[k]), s[k] as string), `${id}.${k}`).toBe(true);
        expect(['lichun', 'lunar_new_year'], id).toContain((s.conventions as Obj).year_boundary);
      }
      expect(schoolList.default).toMatchObject({ conventions: { year_boundary: 'lichun' } });
      expect(schoolList['lunar-new-year']).toMatchObject({
        conventions: { year_boundary: 'lunar_new_year' },
      });
    });
  });

  describe('names and numbers only', () => {
    const everything = (f: string) => text(f);
    const bad =
      /\b(auspicious|inauspicious|lucky|unlucky|favourable|favorable|unfavourable|unfavorable|fortunate|unfortunate|ominous|good|bad|harm|danger|evil|beneficial|harmful)\b|会|會/i;
    /** The data of every file with the comment lines and the `source` notes taken out. */
    const dataOf = (f: string) =>
      text(f)
        .split('\n')
        .filter((l) => !l.trimStart().startsWith('#') && !l.trimStart().startsWith('source:'))
        .join('\n');
    const strings = (n: unknown): string[] =>
      typeof n === 'string'
        ? [n]
        : typeof n === 'object' && n !== null
          ? Object.entries(n).flatMap(([k, v]) => [k, ...strings(v)])
          : [];

    it('holds no luck character of the library and no 会 in any pack file or in ATTRIBUTION.md', () => {
      for (const f of ['method.yaml', ...FILES.map((x) => `${x}.yaml`), 'ATTRIBUTION.md']) {
        expect(everything(f), f).not.toMatch(/[吉凶兇]/);
        expect(everything(f), f).not.toMatch(/[会會]/);
      }
    });

    it('holds no meaning word and no good or bad label outside the source notes (P2), no gloss key and no class key', () => {
      for (const f of ['method', ...FILES]) {
        expect(dataOf(`${f}.yaml`).match(bad), f).toBeNull();
        expect(dataOf(`${f}.yaml`), f).not.toMatch(
          /^\s*(gloss|meaning|label|class|grade|score|luck|auspicious):/m,
        );
      }
    });

    it('holds no second-person, future-tense or luck word in any name, description, note or source (the English P2 words)', () => {
      const words =
        /(?<![A-Za-zǒ])(you|your|yours|yourself|will|shall|should|ought to|going to|lucky|unlucky|favou?rable|unfavou?rable|auspicious|inauspicious|fortunate|unfortunate|ominous)(?![A-Za-zǒ])/i;
      for (const f of ['method', ...FILES])
        for (const s of strings(load(`${f}.yaml`)))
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

    it('stores no grouping of the eight mansion names: no id and no name carries a class, and the only groups are of Kua numbers', () => {
      for (const n of mansions.names) expect(n.id).toMatch(/^[a-z]+(-[a-z]+)?$/);
      expect(mansions.groups.every((g) => g.kuas.every((k) => typeof k === 'number'))).toBe(true);
      expect(JSON.stringify(mansions)).not.toMatch(/"(class|rank|tier|grade)"/i);
    });
  });

  it('validates as a folder with zero warnings (the engine validator; the adapter must be registered by the core)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});

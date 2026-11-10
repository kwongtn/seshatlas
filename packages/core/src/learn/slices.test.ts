// 流分 and 流秒 (M8.5 L3a, plan 5.4): the table-driven suite of plan section 12 "Slice mapping". The oracle is the plan's table written
// out again here, independent of the implementation. The real-iztro half (the 时辰 level against `hourly`, the 子 hour under both
// conventions) is in `providers/ziwei-slices.test.ts`.
import { describe, expect, it } from 'vitest';
import { ChartError } from '../providers/chart.js';
import {
  checkSliceRule,
  DEFAULT_SLICE_RULE,
  SLICE_SHI_SECONDS,
  type Slice,
  type SliceRule,
  type SliceTables,
  sliceAt,
} from './slices.js';

const STEM = '甲乙丙丁戊己庚辛壬癸';
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
const ROLES = [
  '命宫',
  '父母',
  '福德',
  '田宅',
  '官禄',
  '仆役',
  '迁移',
  '疾厄',
  '财帛',
  '子女',
  '夫妻',
  '兄弟',
];
// 四化 by stem in the order 禄 权 科 忌 (《紫微斗数全书》; 庚 as iztro's default), written out here.
const SIHUA: Record<string, string[]> = {
  甲: ['廉贞', '破军', '武曲', '太阳'],
  乙: ['天机', '天梁', '紫微', '太阴'],
  丙: ['天同', '天机', '文昌', '廉贞'],
  丁: ['太阴', '天同', '天机', '巨门'],
  戊: ['贪狼', '太阴', '右弼', '天机'],
  己: ['武曲', '贪狼', '天梁', '文曲'],
  庚: ['太阳', '武曲', '太阴', '天同'],
  辛: ['巨门', '太阳', '文曲', '文昌'],
  壬: ['天梁', '紫微', '左辅', '武曲'],
  癸: ['破军', '巨门', '太阴', '贪狼'],
};
const TABLES: SliceTables = { roles: ROLES, mutagen: SIHUA, natal_ming: 3 };

/** A reading `sec` seconds after 2024-03-05T00:00:00 (days roll over). */
const at = (sec: number) => {
  const d = new Date(Date.UTC(2024, 2, 5) + sec * 1000);
  return d.toISOString().slice(0, 19);
};
const epochOf = (reading: string) => Date.parse(`${reading}Z`) / 1000;
/** The 流分 and 流秒 slices of the default rule. */
const two = (...args: Parameters<typeof sliceAt>): [Slice, Slice] => {
  const r = sliceAt(...args);
  if (r.length !== 2 || !r[0] || !r[1]) throw new Error('expected two layers');
  return [r[0], r[1]];
};
const mod = (n: number, m: number) => ((n % m) + m) % m;
/** 五鼠遁: the stem of the 子 child of a parent stem. */
const rat = (stem: string) => (mod(STEM.indexOf(stem), 5) * 2) % 10;
const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ChartError ? e.code : `not a ChartError: ${String(e)}`;
  }
  return 'no error';
};

/** The plan's table 5.4 for a 时辰 with palace H and stem X: slice k of 10 minutes, then slice j of 50 seconds. */
function oracle(H: number, X: string, k: number, j: number) {
  const fenStem = STEM[(rat(X) + k) % 10] as string;
  const miaoStem = STEM[(rat(fenStem) + j) % 10] as string;
  const names = (idx: number) => Array.from({ length: 12 }, (_, i) => ROLES[mod(i - idx, 12)]);
  const row = (
    branch: string | undefined,
    stem: string,
    index: number,
    mutagen: string[] | undefined,
  ) => ({
    branch,
    stem,
    index,
    palaceNames: names(index),
    mutagen,
  });
  return [
    row(BRANCH[k], fenStem, (H + k) % 12, SIHUA[fenStem]),
    row(BRANCH[j], miaoStem, (H + k + j) % 12, SIHUA[miaoStem]),
  ] as [ReturnType<typeof row>, ReturnType<typeof row>];
}

describe('the default rule is the plan: 12 流分 of 10 minutes, 12 流秒 of 50 seconds, palace = parent + ordinal, 五鼠遁', () => {
  it('names its layers and carries its notes', () => {
    expect(DEFAULT_SLICE_RULE.layers.map((l) => [l.id, l.count, l.classical])).toEqual([
      ['liu_fen', 12, false],
      ['liu_miao', 12, false],
    ]);
    for (const l of DEFAULT_SLICE_RULE.layers) expect(l.note).toMatch(/^learn\.slices\./);
    expect(() => checkSliceRule(DEFAULT_SLICE_RULE)).not.toThrow();
    expect(Object.isFrozen(DEFAULT_SLICE_RULE)).toBe(true);
    expect(SLICE_SHI_SECONDS).toBe(7200);
  });

  it('gives every one of the 12 x 12 rows of a 时辰, at both ends and the middle of each 50-second slice', () => {
    const start = at(0);
    for (const [H, X] of [
      [0, '甲'],
      [7, '戊'],
    ] as const) {
      for (let k = 0; k < 12; k++)
        for (let j = 0; j < 12; j++)
          for (const inside of [0, 25, 49]) {
            const t = k * 600 + j * 50 + inside;
            const [fen, miao] = two({ clock: at(t), start, index: H, stem: X }, TABLES);
            const [ef, em] = oracle(H, X, k, j);
            expect(fen, `${k}.${j}+${inside}`).toMatchObject({
              layer: 'liu_fen',
              ordinal: k,
              count: 12,
              ...ef,
              from: at(k * 600),
              to: at(k * 600 + 600),
            });
            expect(miao, `${k}.${j}+${inside}`).toMatchObject({
              layer: 'liu_miao',
              ordinal: j,
              count: 12,
              ...em,
              from: at(k * 600 + j * 50),
              to: at(k * 600 + j * 50 + 50),
            });
          }
    }
  });

  it('holds for all twelve 时辰 of a day (start 23:00, 01:00, ... 21:00), every stem, every palace', () => {
    for (let s = 0; s < 12; s++) {
      const startSec = s === 0 ? -3600 : (2 * s - 1) * 3600; // 23:00 of the evening before, then 01:00 ... 21:00
      const stem = STEM[(s * 3) % 10] as string;
      const H = (s * 5) % 12;
      for (const t of [0, 1, 599, 600, 3599, 3600, 7199]) {
        const k = Math.floor(t / 600);
        const j = Math.floor((t % 600) / 50);
        const [fen, miao] = two(
          { clock: at(startSec + t), start: at(startSec), index: H, stem },
          TABLES,
        );
        const [ef, em] = oracle(H, stem, k, j);
        expect([fen.ordinal, fen.branch, fen.stem, fen.index]).toEqual([
          k,
          ef.branch,
          ef.stem,
          ef.index,
        ]);
        expect([miao.ordinal, miao.branch, miao.stem, miao.index]).toEqual([
          j,
          em.branch,
          em.stem,
          em.index,
        ]);
      }
    }
  });

  it('ordinal 0 is the parent: the first 流分 is the 流时 palace, the first 流秒 is the 流分 palace', () => {
    for (let H = 0; H < 12; H++) {
      const [fen, miao] = two({ clock: at(0), start: at(0), index: H, stem: '乙' }, TABLES);
      expect([fen.ordinal, fen.index, miao.ordinal, miao.index]).toEqual([0, H, 0, H]);
      const [fen2, miao2] = two({ clock: at(1234), start: at(0), index: H, stem: '乙' }, TABLES);
      expect(miao2.index).toBe((fen2.index + miao2.ordinal) % 12);
    }
  });

  it('tiles the 时辰: every second is in exactly one slice, the slices run in order and meet with no gap or overlap', () => {
    const start = at(0);
    let lastFen: { to: string; ordinal: number } | undefined;
    let lastMiao: { to: string; ordinal: number } | undefined;
    for (let t = 0; t < 7200; t++) {
      const [fen, miao] = two({ clock: at(t), start, index: 4, stem: '丙' }, TABLES);
      expect(fen.from <= at(t) && at(t) < fen.to).toBe(true);
      expect(miao.from <= at(t) && at(t) < miao.to).toBe(true);
      if (lastFen && fen.ordinal !== lastFen.ordinal) {
        expect(fen.from).toBe(lastFen.to);
        expect(fen.ordinal).toBe(lastFen.ordinal + 1);
      }
      if (lastMiao && miao.ordinal !== lastMiao.ordinal) expect(miao.from).toBe(lastMiao.to);
      lastFen = fen;
      lastMiao = miao;
    }
  });

  it('takes no place, latitude or sunrise: extra fields change nothing, and a shift of the used clock moves the edges and nothing else', () => {
    const base = sliceAt({ clock: at(1234), start: at(0), index: 6, stem: '己' }, TABLES);
    const noisy = sliceAt(
      {
        clock: at(1234),
        start: at(0),
        index: 6,
        stem: '己',
        lat: 64.1,
        lon: -21.9,
        sunrise: at(5),
        tz: 'Atlantic/Reykjavik',
      } as never,
      TABLES,
    );
    expect(noisy).toEqual(base);
    expect(sliceAt.length).toBeLessThanOrEqual(3);
    // 真太阳时: the caller reads both the moment and the 时辰 start on the shifted clock; the same civil moment lands in another slice
    // when the shift crosses an edge, and every edge moves by exactly the shift
    const shift = 183;
    for (const civil of [590, 1195, 3599]) {
      const shifted = sliceAt(
        { clock: at(civil + shift), start: at(0), index: 6, stem: '己' },
        TABLES,
      );
      const k = Math.floor((civil + shift) / 600);
      expect([shifted[0]?.ordinal, shifted[0]?.from, shifted[0]?.to]).toEqual([
        k,
        at(k * 600),
        at(k * 600 + 600),
      ]);
      // read back on the civil clock the edges are the grid minus the shift
      expect(epochOf(shifted[0]?.from as string) - shift).toBe(
        Date.UTC(2024, 2, 5) / 1000 + k * 600 - shift,
      );
    }
    const before = sliceAt({ clock: at(599), start: at(0), index: 0, stem: '甲' }, TABLES);
    const after = sliceAt({ clock: at(599 + shift), start: at(0), index: 0, stem: '甲' }, TABLES);
    expect([before[0]?.ordinal, after[0]?.ordinal]).toEqual([0, 1]);
  });
});

describe('boundary seconds, with the 时辰 starting at the hour the clock says', () => {
  // [seconds after 2024-03-05T00:00:00, start of its 时辰, 流分 ordinal, 流秒 ordinal]
  const rows: [string, number, number, number, number][] = [
    ['22:59:59', 82_799, 75_600, 11, 11],
    ['23:00:00', 82_800, 82_800, 0, 0],
    ['23:09:59', 83_399, 82_800, 0, 11],
    ['23:10:00', 83_400, 82_800, 1, 0],
    ['23:59:59', 86_399, 82_800, 5, 11],
    ['00:00:00', 86_400, 82_800, 6, 0],
    ['00:59:59', 89_999, 82_800, 11, 11],
    ['01:00:00', 90_000, 90_000, 0, 0],
  ];
  it('puts each of the plan boundary seconds where the plan says', () => {
    for (const [name, clock, start, fen, miao] of rows) {
      expect(at(clock).slice(11), name).toBe(name);
      const [a, b] = two({ clock: at(clock), start: at(start), index: 3, stem: '壬' }, TABLES);
      expect([a?.ordinal, b?.ordinal], name).toEqual([fen, miao]);
    }
  });
  it('one second either side of every 50-second edge of a 时辰 is in the neighbouring slices', () => {
    for (let e = 50; e < 7200; e += 50) {
      const [, before] = two({ clock: at(e - 1), start: at(0), index: 0, stem: '甲' }, TABLES);
      const [, after] = two({ clock: at(e), start: at(0), index: 0, stem: '甲' }, TABLES);
      expect([before?.ordinal, after?.ordinal], `${e}`).toEqual([(e / 50 - 1) % 12, (e / 50) % 12]);
      expect(before?.to).toBe(at(e));
      expect(after?.from).toBe(at(e));
    }
  });
});

describe('the rule is an argument', () => {
  const rule = (over: Partial<SliceRule['layers'][number]>[]): SliceRule => ({
    layers: DEFAULT_SLICE_RULE.layers.map((l, n) => ({ ...l, ...(over[n] ?? {}) })),
  });
  const run = (r: SliceRule, t = 4321) =>
    sliceAt({ clock: at(t), start: at(0), index: 5, stem: '丁' }, TABLES, r);

  it('a rule that is not classical and has no note is refused, whatever else it says', () => {
    expect(codeOf(() => run(rule([{ note: undefined }])))).toBe('OPTION_INVALID');
    expect(codeOf(() => run(rule([{}, { note: '' }])))).toBe('OPTION_INVALID');
    expect(codeOf(() => run(rule([{ classical: true, note: undefined }])))).toBe('no error');
  });
  it('refuses a rule outside the closed vocabulary', () => {
    const bad: Partial<SliceRule['layers'][number]>[] = [
      { count: 1 },
      { count: 25 },
      { count: 2.5 },
      { count: 'many' as never },
      { palace: { anchor: 'sunrise' as never, step: 1 } },
      { palace: { anchor: 'parent_index', step: 2 as never } },
      { stem: 'random' as never },
      { id: '' },
      { classical: 'no' as never },
    ];
    for (const b of bad)
      expect(
        codeOf(() => run(rule([b]))),
        JSON.stringify(b),
      ).toBe('OPTION_INVALID');
    expect(codeOf(() => run({ layers: [] }))).toBe('OPTION_INVALID');
    expect(codeOf(() => run(null as never))).toBe('OPTION_INVALID');
  });
  it('swapping the rule changes only what it lists', () => {
    const base = run(DEFAULT_SLICE_RULE);
    // only the 流秒 step: the 流分 slice is unchanged, the 流秒 palace walks the other way
    const back = run(rule([{}, { palace: { anchor: 'parent_index', step: -1 } }]));
    expect(back[0]).toEqual(base[0]);
    expect(back[1]?.ordinal).toBe(base[1]?.ordinal);
    expect(back[1]?.index).toBe(mod((base[0]?.index ?? 0) - (base[1]?.ordinal ?? 0), 12));
    expect([back[1]?.stem, back[1]?.from, back[1]?.to]).toEqual([
      base[1]?.stem,
      base[1]?.from,
      base[1]?.to,
    ]);
    // only the 流分 stem rule: the 流秒 layer inherits from a different parent stem, the palaces do not move
    const inh = run(rule([{ stem: 'inherit_parent' }]));
    expect(inh[0]?.stem).toBe('丁');
    expect(inh.map((s) => s.index)).toEqual(base.map((s) => s.index));
    expect(inh[0]?.ordinal).toBe(base[0]?.ordinal);
    // a count of 6 for the 流分 gives slices of 20 minutes and changes the 流秒 widths with them
    const six = run(rule([{ count: 6 }]), 1250);
    expect([six[0]?.ordinal, six[0]?.count, six[0]?.from, six[0]?.to]).toEqual([
      1,
      6,
      at(1200),
      at(2400),
    ]);
    expect([six[1]?.from, six[1]?.to]).toEqual([at(1200), at(1300)]);
    // palace_count is 12
    expect(run(rule([{ count: 'palace_count' }]))).toEqual(run(DEFAULT_SLICE_RULE));
    // anchored on the natal 命宫 (index 3): every palace is 3 + ordinal, not the parent's
    const ming = run(rule([{ palace: { anchor: 'natal_ming', step: 1 } }]));
    expect(ming[0]?.index).toBe((3 + (ming[0]?.ordinal ?? 0)) % 12);
    expect(
      codeOf(() =>
        sliceAt(
          { clock: at(5), start: at(0), index: 0, stem: '甲' },
          { ...TABLES, natal_ming: undefined },
          rule([{ palace: { anchor: 'natal_ming', step: 1 } }]),
        ),
      ),
    ).toBe('OPTION_INVALID');
  });
  it('widths are derived: any count from 2 to 24 tiles the 时辰, every second in one slice', () => {
    for (const count of [2, 3, 5, 7, 11, 13, 23, 24]) {
      const r = rule([{ count }, { count: 5 }]);
      let last = -1;
      for (let t = 0; t < 7200; t += 7) {
        const [fen] = run(r, t);
        expect(fen?.ordinal).toBe(Math.floor((t * count) / 7200));
        expect((fen?.from as string) <= at(t) && at(t) < (fen?.to as string)).toBe(true);
        expect(fen?.ordinal).toBeGreaterThanOrEqual(last);
        last = fen?.ordinal ?? last;
      }
      expect(last).toBe(count - 1);
    }
  });
});

describe('bad input is a typed error, never a guess', () => {
  const ok = { clock: at(100), start: at(0), index: 0, stem: '甲' };
  it('refuses a moment outside the 时辰, a malformed reading, an index or stem that is not one', () => {
    const code = (over: object) => codeOf(() => sliceAt({ ...ok, ...over } as never, TABLES));
    expect(code({ clock: at(-1) })).toBe('OPTION_INVALID');
    expect(code({ clock: at(7200) })).toBe('OPTION_INVALID');
    for (const clock of [
      '',
      'x',
      '2024-03-05',
      '2024-13-05T00:00:00',
      '2024-02-30T00:00:00',
      '2024-03-05T24:00:00',
      null,
      5,
    ])
      expect(code({ clock }), String(clock)).toBe('OPTION_INVALID');
    expect(code({ start: 'x' })).toBe('OPTION_INVALID');
    for (const index of [-1, 12, 1.5, Number.NaN, '3'])
      expect(code({ index }), String(index)).toBe('OPTION_INVALID');
    for (const stem of ['', 'x', '甲乙', 'jia', null])
      expect(code({ stem }), String(stem)).toBe('OPTION_INVALID');
    expect(codeOf(() => sliceAt(ok, { ...TABLES, roles: ROLES.slice(1) }))).toBe('OPTION_INVALID');
    expect(codeOf(() => sliceAt(ok, { ...TABLES, mutagen: {} }))).toBe('OPTION_INVALID');
  });
  it('is deterministic and does not touch its inputs', () => {
    const tables = JSON.stringify(TABLES);
    const a = JSON.stringify(sliceAt(ok, TABLES));
    expect(JSON.stringify(sliceAt(ok, TABLES))).toBe(a);
    expect(JSON.stringify(TABLES)).toBe(tables);
    const out = sliceAt(ok, TABLES);
    expect(out[0]?.palaceNames).not.toBe(TABLES.roles);
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
  });
});

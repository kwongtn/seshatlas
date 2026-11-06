import { join } from 'node:path';
import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { zonedTimestamp } from '../time.js';
import { ChartError } from './chart.js';
import { ziweiProvider } from './registry.js';
import { computeSnapshot } from './snapshot.js';
import type { ChartLanguage, ProviderInput, ProviderOptions } from './types.js';
import {
  timeIndexOf,
  trueSolarShiftSeconds,
  ZIWEI_PAYLOAD_SHAPE,
  type ZiweiPayload,
  ziweiFacts,
} from './ziwei.js';
import { renderZiweiBody, ziweiVariables } from './ziwei-render.js';

const STEM = '甲乙丙丁戊己庚辛壬癸';
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';

// Textbook 紫微斗数 rules, written out here on purpose and independent of iztro (ADR-0046).
const MING_ZHU = [
  '贪狼',
  '巨门',
  '禄存',
  '文曲',
  '廉贞',
  '武曲',
  '破军',
  '武曲',
  '廉贞',
  '文曲',
  '禄存',
  '巨门',
];
const SHEN_ZHU = [
  '火星',
  '天相',
  '天梁',
  '天同',
  '文昌',
  '天机',
  '火星',
  '天相',
  '天梁',
  '天同',
  '文昌',
  '天机',
];
const JU_NAME: Record<number, string> = {
  2: '水二局',
  3: '木三局',
  4: '金四局',
  5: '土五局',
  6: '火六局',
};
/** 四化 by year stem, in the order 禄 权 科 忌 (《紫微斗数全书》; 庚 as iztro's default). */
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
const HUA = ['禄', '权', '科', '忌'];
const MAJORS = [
  '紫微',
  '天机',
  '太阳',
  '武曲',
  '天同',
  '廉贞',
  '天府',
  '太阴',
  '贪狼',
  '巨门',
  '天相',
  '天梁',
  '七杀',
  '破军',
];

function oracle(
  lunar: { month: number; day: number; leap: boolean; yearStem: number; yearBranch: number },
  hour: number,
  fixLeap = true,
) {
  const month = lunar.month + (lunar.leap && fixLeap && lunar.day > 15 ? 1 : 0);
  const monthBranch = (2 + month - 1) % 12;
  const ming = (((monthBranch - hour) % 12) + 12) % 12;
  const shen = (monthBranch + hour) % 12;
  const mingStem = ((lunar.yearStem % 5) * 2 + 2 + ((ming - 2 + 12) % 12)) % 10;
  // 五行局: stem number (甲乙1 … 壬癸5) + branch number (子丑午未1, 寅卯申酉2, 辰巳戌亥3), minus 5 if over 5;
  // 1 木, 2 金, 3 水, 4 火, 5 土.
  let v = Math.floor(mingStem / 2) + 1 + ([1, 1, 2, 2, 3, 3, 1, 1, 2, 2, 3, 3][ming] ?? 0);
  if (v > 5) v -= 5;
  const ju = { 1: 3, 2: 4, 3: 2, 4: 6, 5: 5 }[v as 1 | 2 | 3 | 4 | 5];
  // 紫微: smallest x making day + x a multiple of ju; count quotient from 寅; odd x goes back, even forward.
  let x = 0;
  while ((lunar.day + x) % ju !== 0) x++;
  const at = 2 + (lunar.day + x) / ju - 1;
  const ziwei = (((x % 2 === 0 ? at + x : at - x) % 12) + 12) % 12;
  return {
    ming,
    shen,
    mingStem,
    ju,
    ziwei,
    mingZhu: MING_ZHU[ming],
    shenZhu: SHEN_ZHU[lunar.yearBranch],
    forwardYang: lunar.yearStem % 2 === 0,
  };
}

const lunarOf = (y: number, m: number, d: number) => {
  const l = Solar.fromYmd(y, m, d).getLunar();
  return {
    month: Math.abs(l.getMonth()),
    day: l.getDay(),
    leap: l.getMonth() < 0,
    yearStem: STEM.indexOf(l.getYearGan()),
    yearBranch: BRANCH.indexOf(l.getYearZhi()),
  };
};

const birth = (
  datetime: string,
  tz = 'Asia/Shanghai',
  time_known: EntityBirth['time_known'] = 'exact',
  lon?: number,
): EntityBirth => ({
  datetime,
  tz,
  time_known,
  ...(lon === undefined ? {} : { location: { lat: 30, lon } }),
});
const pad = (n: number) => String(n).padStart(2, '0');
const make = (
  datetime: string,
  opts: ProviderOptions = {},
  gender: ProviderInput['gender'] = 'female',
  extra: Partial<ProviderInput> = {},
) =>
  ziweiFacts(
    {
      occurred_at: '2024-06-15T10:00:00+08:00',
      tz: 'Asia/Shanghai',
      birth: birth(datetime),
      gender,
      ...extra,
    },
    opts,
  );

describe('structure and rules, against the textbook oracle (zh-CN)', () => {
  it('holds for 120+ charts: 12 palaces, 命宫/身宫, 五行局, 紫微, 命主/身主, 四化, 14 主星, 大限', async () => {
    let n = 0;
    for (let ms = Date.UTC(1931, 2, 3); ms < Date.UTC(2049, 0, 1); ms += 331 * 86_400_000) {
      const d = new Date(ms);
      const hour = (n * 5) % 23; // 0 … 22: never the late 子 hour, covered below
      const gender = n % 2 === 0 ? 'male' : 'female';
      // The zone's own clock (China had DST in 1940-45 and 1986-91), so the wall hour is the one given.
      const iso = zonedTimestamp(
        `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(hour)}:15:00`,
        'Asia/Shanghai',
      );
      n++;
      const p = await make(iso, {}, gender);
      const l = lunarOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      const want = oracle(l, timeIndexOf(hour));
      const a = p.astrolabe;
      const ctx = `${iso} ${gender}`;
      expect(a.palaces, ctx).toHaveLength(12);
      expect(new Set(a.palaces.map((x) => x.earthlyBranch)).size, ctx).toBe(12);
      expect(new Set(a.palaces.map((x) => x.name)), ctx).toEqual(
        new Set([
          '命宫',
          '兄弟',
          '夫妻',
          '子女',
          '财帛',
          '疾厄',
          '迁移',
          '仆役',
          '官禄',
          '田宅',
          '福德',
          '父母',
        ]),
      );
      expect(a.earthlyBranchOfSoulPalace, ctx).toBe(BRANCH[want.ming]);
      expect(a.earthlyBranchOfBodyPalace, ctx).toBe(BRANCH[want.shen]);
      const ming = a.palaces.find((x) => x.name === '命宫');
      expect(ming?.earthlyBranch, ctx).toBe(BRANCH[want.ming]);
      expect(ming?.heavenlyStem, ctx).toBe(STEM[want.mingStem]);
      expect(
        a.palaces.filter((x) => x.isBodyPalace).map((x) => x.earthlyBranch),
        ctx,
      ).toEqual([BRANCH[want.shen]]);
      expect(a.fiveElementsClass, ctx).toBe(JU_NAME[want.ju]);
      expect(
        a.palaces.find((x) => x.majorStars.some((s) => s.name === '紫微'))?.earthlyBranch,
        ctx,
      ).toBe(BRANCH[want.ziwei]);
      expect(a.soul, ctx).toBe(want.mingZhu);
      expect(a.body, ctx).toBe(want.shenZhu);
      // 主星: the 14 appear once each.
      expect(a.palaces.flatMap((x) => x.majorStars.map((s) => s.name)).sort(), ctx).toEqual(
        [...MAJORS].sort(),
      );
      // 四化 of the birth year stem sit on those stars.
      const hua = a.palaces
        .flatMap((x) => [...x.majorStars, ...x.minorStars, ...x.adjectiveStars])
        .filter((s) => s.mutagen)
        .map((s) => `${s.name}${s.mutagen}`)
        .sort();
      expect(hua, ctx).toEqual(
        (SIHUA[STEM[l.yearStem] ?? ''] ?? []).map((s, i) => `${s}${HUA[i]}`).sort(),
      );
      // 大限: ten years each from the 五行局 number, moving forward for 阳男/阴女 and backward otherwise.
      const forward = want.forwardYang === (gender === 'male');
      const byStart = [...a.palaces].sort((x, y) => x.decadal.range[0] - y.decadal.range[0]);
      expect(byStart[0]?.decadal.range, ctx).toEqual([want.ju, want.ju + 9]);
      expect(byStart[0]?.earthlyBranch, ctx).toBe(BRANCH[want.ming]);
      byStart.forEach((x, i) => {
        expect(x.decadal.range[0], ctx).toBe(want.ju + 10 * i);
        expect(BRANCH.indexOf(x.earthlyBranch), ctx).toBe(
          (((want.ming + (forward ? i : -i)) % 12) + 12) % 12,
        );
      });
    }
    expect(n).toBeGreaterThan(120);
  }, 60_000);

  it('the iztro sample chart (2000-08-16 寅时 female) agrees with a hand derivation', async () => {
    // 七月十七; 寅时; 庚辰 year. 命宫: 寅 + (7-1) = 申, back 2 時辰 = 午. 身宫 申 + 2 = 戌.
    // 命宫 stem: 庚 year -> 寅 is 戊, 午 is 4 on: 壬午; 壬 5 + 午 1 = 6 -> 1 木 -> 木三局.
    // 紫微: day 17 + 1 = 18 = 3 x 6 -> 寅 + 5 = 未, odd 1: back to 午. 命主 午 = 破军; 身主 辰 year = 文昌.
    const p = await make('2000-08-16T04:00:00+08:00');
    expect(p.astrolabe).toMatchObject({
      lunarDate: '二〇〇〇年七月十七',
      chineseDate: '庚辰 甲申 丙午 庚寅',
      earthlyBranchOfSoulPalace: '午',
      earthlyBranchOfBodyPalace: '戌',
      fiveElementsClass: '木三局',
      soul: '破军',
      body: '文昌',
    });
    expect(p.astrolabe.palaces.find((x) => x.name === '命宫')).toMatchObject({
      heavenlyStem: '壬',
      earthlyBranch: '午',
    });
    expect(
      p.astrolabe.palaces.find((x) => x.majorStars.some((s) => s.name === '紫微'))?.earthlyBranch,
    ).toBe('午');
  });
});

describe('periods (大限 / 小限 / 流年 / 流月 / 流日 / 流时)', () => {
  it("follow the stem-branch of the as-of date and carry that stem's 四化", async () => {
    const p = await make('2000-08-16T04:00:00+08:00');
    const h = p.horoscope;
    // 2024-06-15: 甲辰 year, 庚午 month (五月), 庚戌 day (JDN rule), 10:00 is 巳时.
    expect([h.yearly.heavenlyStem, h.yearly.earthlyBranch]).toEqual(['甲', '辰']);
    expect([h.monthly.heavenlyStem, h.monthly.earthlyBranch]).toEqual(['庚', '午']);
    const jdn = Math.round(Date.UTC(2024, 5, 15) / 86_400_000) + 2_440_588;
    expect([h.daily.heavenlyStem, h.daily.earthlyBranch].join('')).toBe(
      `${STEM[((jdn + 49) % 60) % 10]}${BRANCH[((jdn + 49) % 60) % 12]}`,
    );
    expect(h.hourly.earthlyBranch).toBe('巳');
    for (const period of [h.decadal, h.yearly, h.monthly, h.daily])
      expect(period.mutagen).toEqual(SIHUA[period.heavenlyStem]);
    // 虚岁 25 lies in the 大限 23-32, and the 大限 points at that palace.
    expect(h.age.nominalAge).toBe(25);
    const dec = p.astrolabe.palaces.find(
      (x) => x.decadal.range[0] <= 25 && 25 <= x.decadal.range[1],
    );
    expect(dec?.index).toBe(h.decadal.index);
    expect(dec?.decadal.range).toEqual([23, 32]);
    expect(p.as_of).toEqual({ at: '2024-06-15T10:00:00+08:00', date: '2024-6-15', time_index: 5 });
  });
  it('turn at 正月初一 by default and at 立春 with horoscope_divide exact', async () => {
    const asOf = '2024-02-06T12:00:00+08:00'; // after 立春 (02-04), before 正月初一 (02-10)
    const normal = await make('2000-08-16T04:00:00+08:00', { as_of: asOf });
    const exact = await make('2000-08-16T04:00:00+08:00', {
      as_of: asOf,
      horoscope_divide: 'exact',
    });
    expect(normal.horoscope.yearly.heavenlyStem + normal.horoscope.yearly.earthlyBranch).toBe(
      '癸卯',
    );
    expect(exact.horoscope.yearly.heavenlyStem + exact.horoscope.yearly.earthlyBranch).toBe('甲辰');
  });
});

describe('language independent keys and the 四化 table (ADR-0065)', () => {
  const kinds = ['majorStars', 'minorStars', 'adjectiveStars'] as const;
  const names = (p: ZiweiPayload) =>
    p.astrolabe.palaces.map((x) => kinds.map((k) => x[k].map((st) => st.name)));
  const keys = (p: ZiweiPayload) =>
    p.astrolabe.palaces.map((x) => kinds.map((k) => x[k].map((st) => st.key)));

  it('give every star, palace role, palace stem and period role the zh-CN name, whatever the payload language', async () => {
    const zh = await make('2000-08-16T04:00:00+08:00', { language: 'zh-CN' });
    expect(keys(zh)).toEqual(names(zh)); // in zh-CN the key is the name
    const stars = keys(zh).flat(2);
    expect(stars.length).toBeGreaterThan(40);
    expect(new Set(stars).size).toBe(stars.length);
    for (const language of ['zh-TW', 'en'] as const) {
      const p = await make('2000-08-16T04:00:00+08:00', { language });
      expect(keys(p), language).toEqual(keys(zh));
      expect(names(p), language).not.toEqual(names(zh));
      expect(p.astrolabe.palaces.map((x) => x.key)).toEqual(
        zh.astrolabe.palaces.map((x) => x.name),
      );
      expect(p.astrolabe.palaces.map((x) => x.heavenlyStemKey)).toEqual(
        zh.astrolabe.palaces.map((x) => x.heavenlyStem),
      );
      for (const k of ['decadal', 'age', 'yearly', 'monthly', 'daily', 'hourly'] as const)
        expect(p.horoscope[k].palaceKeys, `${language} ${k}`).toEqual(zh.horoscope[k].palaceNames);
      expect(p.mutagen_table).toEqual(zh.mutagen_table);
    }
    // A palace stem is a character 甲 … 癸 and runs on from 寅 by one stem per palace.
    const first = STEM.indexOf(zh.astrolabe.palaces[0]?.heavenlyStemKey ?? '');
    expect(zh.astrolabe.palaces.map((x) => x.heavenlyStemKey)).toEqual(
      zh.astrolabe.palaces.map((_, n) => STEM[(first + n) % 10]),
    );
  });

  it('carry the table the periods used: each period 四化 is its stem row of the table', async () => {
    const p = await make('2000-08-16T04:00:00+08:00');
    const table = p.mutagen_table;
    expect(Object.keys(table?.stems ?? {}).join('')).toBe(STEM);
    for (const row of Object.values(table?.stems ?? {})) expect(new Set(row).size).toBe(4);
    for (const k of ['decadal', 'age', 'yearly', 'monthly', 'daily', 'hourly'] as const)
      expect(p.horoscope[k].mutagen, k).toEqual(table?.stems[p.horoscope[k].heavenlyStem]);
    // Natal: the year stem's row marks the stars (庚 year: 太阳 武曲 太阴 天同).
    const marks = p.astrolabe.palaces.flatMap((x) => x.majorStars).filter((st) => st.mutagen);
    expect(['禄', '权', '科', '忌'].map((m) => marks.find((st) => st.mutagen === m)?.key)).toEqual([
      '太阳',
      '武曲',
      '太阴',
      '天同',
    ]);
    expect(table?.stems.庚).toEqual(['太阳', '武曲', '太阴', '天同']);
    expect(table?.id).toBeNull();
  });

  it('are the only change: removing them gives the shape written before, and the cache key changes', async () => {
    const i: ProviderInput = {
      occurred_at: '2024-06-15T10:00:00+08:00',
      tz: 'Asia/Shanghai',
      birth: birth('2000-08-16T04:00:00+08:00'),
      gender: 'female',
    };
    expect(ziweiProvider.cacheKey(i, {})).toContain(`"payload_shape":${ZIWEI_PAYLOAD_SHAPE}`);
    const p = await ziweiFacts(i);
    const added = ['key', 'heavenlyStemKey', 'palaceKeys', 'mutagen_table'];
    const old = JSON.parse(JSON.stringify(p), (k, v) => (added.includes(k) ? undefined : v));
    expect(JSON.stringify(old)).not.toContain('palaceKeys');
    expect(JSON.stringify(old)).not.toContain('"key"');
    // The text twin does not change with the keys.
    expect(renderZiweiBody(old, 'zh-CN')).toBe(renderZiweiBody(p, 'zh-CN'));
  });
});

describe('options', () => {
  it('year_divide moves the birth year boundary from 正月初一 to 立春', async () => {
    const n = await make('2024-02-06T12:00:00+08:00');
    const e = await make('2024-02-06T12:00:00+08:00', { year_divide: 'exact' });
    expect(n.astrolabe.chineseDate.split(' ')[0]).toBe('癸卯');
    expect(e.astrolabe.chineseDate.split(' ')[0]).toBe('甲辰');
    expect(e.options).toMatchObject({ year_divide: 'exact', horoscope_divide: 'normal' });
  });
  it('fix_leap: 闰月 after day 15 counts as the next month', async () => {
    // 2023-04-06 is 闰二月十六 (checked against lunar-typescript below).
    const l = Solar.fromYmd(2023, 4, 6).getLunar();
    expect([l.getMonth(), l.getDay()]).toEqual([-2, 16]);
    const fix = await make('2023-04-06T08:00:00+08:00', { fix_leap: true });
    const raw = await make('2023-04-06T08:00:00+08:00', { fix_leap: false });
    const base = lunarOf(2023, 4, 6);
    expect(fix.astrolabe.earthlyBranchOfSoulPalace).toBe(BRANCH[oracle(base, 4, true).ming]);
    expect(raw.astrolabe.earthlyBranchOfSoulPalace).toBe(BRANCH[oracle(base, 4, false).ming]);
    expect(fix.astrolabe.earthlyBranchOfSoulPalace).not.toBe(
      raw.astrolabe.earthlyBranchOfSoulPalace,
    );
    // Day 15 of the same 闰月 stays in 二月 in both.
    const d15 = await make('2023-04-05T08:00:00+08:00', { fix_leap: true });
    expect(d15.astrolabe.earthlyBranchOfSoulPalace).toBe(
      BRANCH[oracle(lunarOf(2023, 4, 5), 4, true).ming],
    );
  });
  it('the late 子 hour (23:00-23:59) belongs to the next day by default and to the same day with late_zi_next_day false', async () => {
    const next = await make('2000-01-01T23:30:00+08:00');
    const same = await make('2000-01-01T23:30:00+08:00', { late_zi_next_day: false });
    const nextEarly = await make('2000-01-02T00:30:00+08:00');
    const sameEarly = await make('2000-01-01T00:30:00+08:00');
    const key = (p: ZiweiPayload) => [
      p.astrolabe.lunarDate,
      p.astrolabe.earthlyBranchOfSoulPalace,
      p.astrolabe.fiveElementsClass,
      p.astrolabe.palaces.map((x) => x.majorStars.map((s) => s.name).join()).join('|'),
    ];
    expect(key(next)).toEqual(key(nextEarly));
    expect(key(same)).toEqual(key(sameEarly));
    expect(key(next)).not.toEqual(key(same));
    expect(next.birth.time_index).toBe(12);
    expect(next.options.late_zi_next_day).toBe(true);
    expect(same.options.late_zi_next_day).toBe(false);
  });
  it('algorithm zhongzhou changes some 杂曜 and is recorded', async () => {
    const d = await make('2000-08-16T04:00:00+08:00');
    const z = await make('2000-08-16T04:00:00+08:00', { algorithm: 'zhongzhou' });
    expect(z.options.algorithm).toBe('zhongzhou');
    expect(JSON.stringify(z.astrolabe.palaces)).not.toBe(JSON.stringify(d.astrolabe.palaces));
    expect(z.astrolabe.earthlyBranchOfSoulPalace).toBe(d.astrolabe.earthlyBranchOfSoulPalace);
  });
  it('language drives the names of the stars and palaces', async () => {
    const names = async (language: ChartLanguage) => {
      const p = await make('2000-08-16T04:00:00+08:00', { language });
      return [
        p.astrolabe.palaces.map((x) => x.name).slice(0, 2),
        p.astrolabe.soul,
        p.astrolabe.fiveElementsClass,
      ];
    };
    expect(await names('zh-CN')).toEqual([['财帛', '子女'], '破军', '木三局']);
    expect(await names('zh-TW')).toEqual([['財帛', '子女'], '破軍', '木三局']);
    expect((await names('en'))[1]).toBe('rebel');
  });
  it('records every option and the library version, and carries no clock-dependent field', async () => {
    const p = await make('2000-08-16T04:00:00+08:00', { year_divide: 'exact' });
    expect(p.options).toEqual({
      fix_leap: true,
      algorithm: 'default',
      true_solar_time: false,
      language: 'zh-CN',
      year_divide: 'exact',
      horoscope_divide: 'normal',
      age_divide: 'normal',
      late_zi_next_day: true,
      gender_other_as: null,
    });
    expect(p.library).toEqual({ name: 'iztro', version: '2.6.4' });
    expect(JSON.stringify(p)).not.toContain('copyright');
  });
});

describe('true solar time', () => {
  // Equation of time (NOAA): 3 Nov +16m24s, 11 Feb -14m14s, 25 Dec about 0, 15 Apr about 0. Tolerance 1 minute.
  const eot = (ymd: string) => {
    const t = Date.parse(`${ymd}T12:00:00Z`);
    return trueSolarShiftSeconds(t, 0, 12) / 60;
  };
  it('at longitude 0 the shift is the equation of time', () => {
    expect(eot('2024-11-03')).toBeCloseTo(16.4, 0);
    expect(eot('2024-02-11')).toBeCloseTo(-14.2, 0);
    expect(Math.abs(eot('2024-12-25'))).toBeLessThan(1);
    expect(Math.abs(eot('2024-04-15'))).toBeLessThan(1);
  });
  it('adds 4 minutes per degree east of the longitude of the clock, whatever the zone', async () => {
    // 23:10 at longitude 100 on UTC+8 (clock meridian 120): -80 min, and about -3.4 min of equation of time.
    const off = await make('2000-01-01T23:10:00+08:00');
    const on = await make('2000-01-01T23:10:00+08:00', { true_solar_time: true }, 'female', {
      birth: birth('2000-01-01T23:10:00+08:00', 'Asia/Shanghai', 'exact', 100),
    });
    expect(off.birth).toMatchObject({ time_index: 12, true_solar_shift_seconds: null });
    expect(on.birth.time_index).toBe(11); // about 21:46, the 亥 hour of the same day
    expect(on.birth.true_solar_shift_seconds).toBeGreaterThan(-5004 - 60);
    expect(on.birth.true_solar_shift_seconds).toBeLessThan(-5004 + 60);
    expect(on.options.true_solar_time).toBe(true);
    // The same moment written in UTC gives the same shift: DST and zone do not enter.
    const utc = await make('2000-01-01T15:10:00Z', { true_solar_time: true }, 'female', {
      birth: birth('2000-01-01T15:10:00Z', 'Asia/Shanghai', 'exact', 100),
    });
    expect(utc.birth.true_solar_shift_seconds).toBe(on.birth.true_solar_shift_seconds);
  });
  it('needs a longitude: a typed error, never a fallback to the zone', async () => {
    await expect(
      make('2000-01-01T12:00:00+08:00', { true_solar_time: true }),
    ).rejects.toMatchObject({ name: 'ChartError', code: 'LONGITUDE_REQUIRED' });
  });
});

describe('not computable, never guessed', () => {
  const code = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return e instanceof ChartError ? e.code : String(e);
    }
    return 'no error';
  };
  it('names the missing piece', async () => {
    const at = '2024-06-15T10:00:00+08:00';
    expect(await code(ziweiFacts({ occurred_at: at, tz: 'UTC', gender: 'male' }))).toBe(
      'BIRTH_REQUIRED',
    );
    for (const k of ['date_only', 'unknown'] as const)
      expect(
        await code(
          make('2000-08-16T04:00:00+08:00', {}, 'male', {
            birth: birth('2000-08-16T04:00:00+08:00', 'Asia/Shanghai', k),
          }),
        ),
      ).toBe('BIRTH_TIME_UNKNOWN');
    expect(await code(make('2000-08-16T04:00:00+08:00', {}, null))).toBe('GENDER_REQUIRED');
    expect(await code(make('2000-08-16T04:00:00+08:00', {}, 'other'))).toBe('GENDER_UNSUPPORTED');
    const asMale = await make('2000-08-16T04:00:00+08:00', { gender_other_as: 'male' }, 'other');
    expect(asMale.gender_used).toBe('male');
    // The ten days dropped from the calendar in October 1582 do not exist.
    expect(await code(make('1582-10-10T04:00:00+08:00'))).toBe('DATE_OUT_OF_RANGE');
  });
  it('flags an approximate time', async () => {
    const p = await make('2000-08-16T04:00:00+08:00', {}, 'female', {
      birth: birth('2000-08-16T04:00:00+08:00', 'Asia/Shanghai', 'approximate'),
    });
    expect(p.birth).toMatchObject({ time_known: 'approximate', approximate_time: true });
    expect(renderZiweiBody(p, 'en')).toContain('approximate');
  });
});

describe('time zone and DST', () => {
  it("reads the birth place's own clock: 12:00 BST in London is the 午时, and a 子 hour on UTC+8 is not", async () => {
    const p = await make('2000-07-01T12:00:00+01:00', {}, 'male', {
      birth: birth('2000-07-01T12:00:00+01:00', 'Europe/London'),
    });
    expect(p.birth).toMatchObject({
      local: '2000-07-01T12:00:00',
      date: '2000-7-1',
      time_index: 6,
    });
    const winter = await make('2000-01-01T12:00:00+00:00', {}, 'male', {
      birth: birth('2000-01-01T12:00:00+00:00', 'Europe/London'),
    });
    expect(winter.birth.time_index).toBe(6);
  });
});

describe('rendering and provider', () => {
  const i: ProviderInput = {
    occurred_at: '2024-06-15T10:00:00+08:00',
    tz: 'Asia/Shanghai',
    birth: birth('2000-08-16T04:00:00+08:00'),
    gender: 'female',
  };

  it('the five prompt variables are the sections, in order, and the natal table has 12 rows from 命宫', async () => {
    const p = await ziweiFacts(i);
    const v = ziweiVariables(p, 'zh-CN');
    expect(Object.keys(v)).toEqual(['natal', 'decadal', 'yearly', 'monthly', 'daily']);
    expect([v.natal, v.decadal, v.yearly, v.monthly, v.daily].join('\n\n')).toBe(
      renderZiweiBody(p, 'zh-CN'),
    );
    const rows = v.natal.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| 宫位'));
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatch(/^\| 命宫 \| 壬午 \| /);
    expect(v.natal).toContain('命主: 破军');
    expect(v.natal).toContain('五行局: 木三局');
    expect(v.natal.match(/化[禄权科忌]/g)).toHaveLength(4);
    for (const k of ['decadal', 'yearly', 'monthly', 'daily'] as const)
      expect(v[k].startsWith('### ')).toBe(true);
    expect(v.decadal).toContain('23-32');
    expect(v.yearly).toContain('甲辰');
  });
  it('is deterministic, ends with the footer, and the provider declares its contract', async () => {
    const a = await computeSnapshot(ziweiProvider, i, {}, { now: '2026-11-05T00:00:00Z' });
    const b = await computeSnapshot(ziweiProvider, i, {}, { now: '2026-11-05T00:00:00Z' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const t of Object.values(a.rendered_text))
      expect(
        t.endsWith('Computed by ziwei v1. This is a calculation, not an interpretation.'),
      ).toBe(true);
    expect(ziweiProvider).toMatchObject({
      id: 'ziwei',
      version: '1',
      appliesTo: ['entity'],
      requires: ['birth', 'gender'],
    });
  });
  it('keys the cache on every option, the birth, the gender, the longitude (only when used) and the libraries', () => {
    const k = ziweiProvider.cacheKey;
    expect(k(i, {})).toBe(k(i, { fix_leap: true, algorithm: 'default', language: 'zh-CN' }));
    const variants: ProviderOptions[] = [
      { fix_leap: false },
      { algorithm: 'zhongzhou' },
      { true_solar_time: true },
      { language: 'en' },
      { year_divide: 'exact' },
      { horoscope_divide: 'exact' },
      { age_divide: 'birthday' },
      { late_zi_next_day: false },
      { as_of: '2025-01-01T00:00:00Z' },
      { gender_other_as: 'male' },
    ];
    for (const o of variants) expect(k(i, o), JSON.stringify(o)).not.toBe(k(i, {}));
    expect(k({ ...i, gender: 'male' }, {})).not.toBe(k(i, {}));
    const withLon = (lon: number): ProviderInput => ({
      ...i,
      birth: birth('2000-08-16T04:00:00+08:00', 'Asia/Shanghai', 'exact', lon),
    });
    expect(k(withLon(100), {})).toBe(k(withLon(101), {}));
    expect(k(withLon(100), { true_solar_time: true })).not.toBe(
      k(withLon(101), { true_solar_time: true }),
    );
    expect(k(i, {})).toContain('"iztro":"2.6.4"');
  });
  it('renders golden text in en, zh-CN and zh-TW', async () => {
    const dir = join(import.meta.dirname, '../../../../fixtures/providers/golden');
    // The en snapshot text is the default zh-CN payload under English headings, as the app stores it.
    for (const [locale, language] of [
      ['en', 'zh-CN'],
      ['zh-CN', 'zh-CN'],
      ['zh-TW', 'zh-TW'],
    ] as const) {
      const p = await ziweiFacts(i, { language });
      await expect(renderZiweiBody(p, locale)).toMatchFileSnapshot(join(dir, `ziwei.${locale}.md`));
    }
    // iztro's English names are free translations; they are rendered as given, with a legend for 四化.
    const en = renderZiweiBody(await ziweiFacts(i, { language: 'en' }), 'en');
    expect(en).toContain('Soul star (命主): rebel');
    expect(en).toContain('Mutagen labels (iztro English)');
  });
});

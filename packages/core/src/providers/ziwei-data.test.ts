// Chart-data packs for 紫微斗数 (ADR-0052): the built-in pack changes nothing, an override pack changes exactly what it
// lists, schools set conventions, the cache key and the payload carry the pack, hostile data is refused.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN, births, loadChartPack, REPO } from './chart-data-test-util.js';
import { parseZiweiData } from './chart-data-ziwei.js';
import { ziweiProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import {
  resolveZiweiOptions,
  ZIWEI_PAYLOAD_SHAPE,
  type ZiweiPayload,
  ziweiFacts,
} from './ziwei.js';

// A pack changes `chart_data` and the id of the 四化 table; the stems of the table must still equal the library's.
const strip = (p: ZiweiPayload) => {
  const { chart_data: _c, mutagen_table: m, ...rest } = p;
  return { ...rest, mutagen_table: m && { ...m, id: null } };
};

describe('the built-in ziwei-default pack', () => {
  it('is valid and has no warnings', async () => {
    const { data, warnings } = await loadChartPack(BUILTIN('ziwei-default'));
    expect(warnings).toEqual([]);
    const parsed = parseZiweiData(data);
    expect(parsed.problems).toEqual([]);
    expect(parsed.data?.schools.map((s) => s.id)).toEqual([
      'default',
      'zhongzhou',
      'lichun-boundary',
      'zi-same-day',
    ]);
    expect(parsed.data?.default_school).toBe('default');
  });

  it('changes nothing: the default school applied to 132 charts is the identity', async () => {
    const { data, ref } = await loadChartPack(BUILTIN('ziwei-default'));
    for (const { input, opts } of births()) {
      const plain = await ziweiFacts(input, opts);
      const withPack = await ziweiFacts(input, { ...opts, chart_data: data, chart_pack: ref });
      expect(strip(withPack)).toEqual(plain);
      expect(withPack.chart_data?.changes).toEqual([]);
      expect(withPack.chart_data?.pack).toBe('ziwei-default@1.0.0');
    }
  }, 120_000);
});

const FIXTURE = join(REPO, 'fixtures/packs/valid/ziwei-alt');
const BR = '子丑寅卯辰巳午未申酉戌亥';
const input = (datetime: string, gender: 'male' | 'female' = 'female'): ProviderInput => ({
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: { datetime, tz: 'Asia/Shanghai', time_known: 'exact' },
  gender,
});
/** Every star by name: its palace branch, brightness and 四化 label. */
function stars(p: ZiweiPayload) {
  const out: Record<string, string> = {};
  for (const pal of p.astrolabe.palaces)
    for (const s of [...pal.majorStars, ...pal.minorStars, ...pal.adjectiveStars])
      out[s.name] = `${pal.earthlyBranch}|${s.brightness ?? ''}|${s.mutagen ?? ''}`;
  return out;
}
const diff = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys({ ...a, ...b })
    .filter((k) => a[k] !== b[k])
    .sort();

describe('the 14 辅星 rules against the textbook', () => {
  // The placement rules as 《紫微斗数全书》 states them, written out here on purpose and independent of iztro and of the pack
  // (ADR-0046 listed the 辅星 positions as not verified independently). The date numbers are read from the payload.
  const LU: Record<string, string> = {
    甲: '寅',
    乙: '卯',
    丙: '巳',
    丁: '午',
    戊: '巳',
    己: '午',
    庚: '申',
    辛: '酉',
    壬: '亥',
    癸: '子',
  };
  const KUI: Record<string, string> = {
    甲: '丑',
    戊: '丑',
    庚: '丑',
    乙: '子',
    己: '子',
    丙: '亥',
    丁: '亥',
    壬: '卯',
    癸: '卯',
    辛: '午',
  };
  const YUE: Record<string, string> = {
    甲: '未',
    戊: '未',
    庚: '未',
    乙: '申',
    己: '申',
    丙: '酉',
    丁: '酉',
    壬: '巳',
    癸: '巳',
    辛: '寅',
  };
  const MA: Record<string, string> = {
    寅: '申',
    午: '申',
    戌: '申',
    申: '寅',
    子: '寅',
    辰: '寅',
    巳: '亥',
    酉: '亥',
    丑: '亥',
    亥: '巳',
    卯: '巳',
    未: '巳',
  };
  const GROUPS: [string, string, string][] = [
    ['寅午戌', '丑', '卯'],
    ['申子辰', '寅', '戌'],
    ['巳酉丑', '卯', '戌'],
    ['亥卯未', '酉', '戌'],
  ];
  const at = (start: string, n: number) => BR[(((BR.indexOf(start) + n) % 12) + 12) % 12];

  it('left, right, 昌, 曲, 魁, 钺, 禄存, 羊, 陀, 马, 空, 劫, 火, 铃 are where the textbook puts them (132 charts)', async () => {
    for (const { input: i, opts } of births()) {
      const p = await ziweiFacts(i, { ...opts, language: 'zh-CN' });
      const raw = p.astrolabe.rawDates as {
        lunarDate: { lunarMonth: number; lunarDay: number; isLeap: boolean };
        chineseDate: { yearly: string[] };
      };
      const [stem = '', branch = ''] = raw.chineseDate.yearly;
      const ld = raw.lunarDate;
      const month = ld.lunarMonth + (ld.isLeap && opts.fix_leap && ld.lunarDay > 15 ? 1 : 0);
      const hour = p.birth.time_index % 12;
      const [, huo = '', ling = ''] = GROUPS.find(([g]) => g.includes(branch)) ?? [];
      const want: Record<string, string | undefined> = {
        左辅: at('辰', month - 1),
        右弼: at('戌', -(month - 1)),
        文昌: at('戌', -hour),
        文曲: at('辰', hour),
        天魁: KUI[stem],
        天钺: YUE[stem],
        禄存: LU[stem],
        擎羊: at(LU[stem] ?? '', 1),
        陀罗: at(LU[stem] ?? '', -1),
        天马: MA[branch],
        地空: at('亥', -hour),
        地劫: at('亥', hour),
        火星: at(huo, hour),
        铃星: at(ling, hour),
      };
      const got = stars(p);
      for (const [star, branchWanted] of Object.entries(want))
        expect(
          got[star]?.split('|')[0],
          `${star} ${i.birth?.datetime} ${JSON.stringify(opts)}`,
        ).toBe(branchWanted);
    }
  }, 120_000);
});

describe('the built-in rules are live, not silently skipped', () => {
  // The identity above holds trivially if a rule never ran. So move each rule by one palace: its star must move by exactly one.
  it('moving any one rule of the common sets by one palace moves its star by exactly one palace', async () => {
    const { data, ref } = await loadChartPack(BUILTIN('ziwei-default'));
    const born = input('1990-05-05T08:00:00+08:00', 'male');
    const plain = await ziweiFacts(born);
    const at = (p: ZiweiPayload, star: string) => BR.indexOf(stars(p)[star]?.split('|')[0] ?? '');
    let checked = 0;
    for (const [file, set] of [
      ['auxiliary-stars.yaml', 'default'],
      ['minor-stars.yaml', 'default'],
    ] as const) {
      const key = Object.keys(data).find((k) => k.endsWith(file)) ?? '';
      const rules =
        (data[key] as { sets: Record<string, { stars: { star: string; shift?: number }[] }> }).sets[
          set
        ]?.stars ?? [];
      for (const [i, rule] of rules.entries()) {
        const edited = structuredClone(data) as typeof data;
        const target = (
          edited[key] as { sets: Record<string, { stars: { star: string; shift?: number }[] }> }
        ).sets[set]?.stars[i];
        if (target) target.shift = (target.shift ?? 0) + 1;
        const moved = await ziweiFacts(born, { chart_data: edited, chart_pack: ref });
        expect(
          moved.chart_data?.changes.map((c) => c.star),
          `${file} ${rule.star}`,
        ).toContain(rule.star);
        expect(at(moved, rule.star), rule.star).toBe((at(plain, rule.star) + 1) % 12);
        checked++;
      }
    }
    expect(checked).toBe(14 + 38);
  }, 120_000);

  it('is the identity at the edges: 闰月 (both fix_leap), 立春 (both divides), 23:xx and 00:xx (both 子时 rules), both genders', async () => {
    const { data, ref } = await loadChartPack(BUILTIN('ziwei-default'));
    const dates = [
      '2023-04-10T10:00',
      '2023-03-25T10:00',
      '2020-06-01T10:00',
      '2017-07-30T10:00',
      '1984-02-03T10:00',
      '1984-02-04T23:30',
      '2000-02-04T20:40',
      '2000-08-16T23:30',
      '2000-08-17T00:20',
    ];
    for (const d of dates)
      for (const gender of ['male', 'female'] as const)
        for (const o of [
          { fix_leap: true },
          { fix_leap: false, late_zi_next_day: false },
          { year_divide: 'exact', horoscope_divide: 'exact' },
          { year_divide: 'normal', horoscope_divide: 'exact' },
          { algorithm: 'zhongzhou' },
        ] as ProviderOptions[]) {
          const b = input(`${d}:00+08:00`, gender);
          const plain = await ziweiFacts(b, o);
          const withPack = await ziweiFacts(b, {
            ...o,
            chart_data: data,
            chart_pack: ref,
            school: 'default',
          });
          if (o.algorithm === 'zhongzhou') continue; // the common 杂曜 set is not the 中州 one: the school 'zhongzhou' applies none
          expect(strip(withPack), `${d} ${gender} ${JSON.stringify(o)}`).toEqual(plain);
        }
  }, 120_000);
});

describe('the 四化 table in the payload (ADR-0065)', () => {
  it('is the table the chart was drawn with: the library own table without a pack, the pack table with one', async () => {
    const jia = input('2014-07-15T12:00:00+08:00'); // 甲午 year
    const mark = (p: ZiweiPayload, label: string) =>
      p.astrolabe.palaces.flatMap((x) => x.majorStars).find((x) => x.mutagen === label)?.key;
    const plain = await ziweiFacts(jia);
    expect(plain.mutagen_table?.id).toBeNull();
    expect(plain.mutagen_table?.stems.甲).toEqual(['廉贞', '破军', '武曲', '太阳']);
    expect([mark(plain, '禄'), mark(plain, '权'), mark(plain, '科'), mark(plain, '忌')]).toEqual(
      plain.mutagen_table?.stems.甲,
    );
    // The same chart under a pack whose 甲 row swaps 禄 and 权.
    const { data, ref } = await loadChartPack(BUILTIN('ziwei-default'));
    const edited = structuredClone(data) as Record<
      string,
      { tables: Record<string, { stems: Record<string, string[]> }> }
    >;
    const file = Object.keys(edited).find((f) => f.endsWith('transformations.yaml')) ?? '';
    const table = Object.values(edited[file]?.tables ?? {})[0];
    expect(table?.stems.甲).toEqual(['廉贞', '破军', '武曲', '太阳']);
    (table as { stems: Record<string, string[]> }).stems.甲 = ['破军', '廉贞', '武曲', '太阳'];
    const alt = await ziweiFacts(jia, { chart_data: edited, chart_pack: ref });
    expect(alt.mutagen_table?.id).toBe(alt.chart_data?.transformations);
    expect(alt.mutagen_table?.stems.甲).toEqual(['破军', '廉贞', '武曲', '太阳']);
    expect(alt.mutagen_table?.stems.乙).toEqual(plain.mutagen_table?.stems.乙);
    expect([mark(alt, '禄'), mark(alt, '权')]).toEqual(['破军', '廉贞']);
  });
});

describe('an override pack changes exactly what it lists', () => {
  // 2000-08-16 04:00 female: 农历七月十七, 寅时; 命宫 午 (hand-derived in ADR-0046).
  const born = input('2000-08-16T04:00:00+08:00');

  it('moves one 辅星, changes one 亮度 row, adds one star, and nothing else', async () => {
    const { data, ref } = await loadChartPack(FIXTURE);
    const plain = await ziweiFacts(born, { year_divide: 'exact' });
    const alt = await ziweiFacts(born, { chart_data: data, chart_pack: ref });
    expect(diff(stars(plain), stars(alt))).toEqual(['左辅', '测试星', '紫微'].sort());
    const [a, b] = [stars(plain), stars(alt)];
    // 左辅: 辰 + (7 - 1) = 戌 by the common rule; the pack starts at 戌: 戌 + 6 = 辰.
    expect(a.左辅).toBe('戌||');
    expect(b.左辅).toBe('辰||');
    // 紫微 is 庙 at 午 in the common table (this chart: 紫微 午, hand-derived in ADR-0046); the pack's row says 陷 everywhere.
    expect(a.紫微).toBe('午|庙|');
    expect(b.紫微).toBe('午|陷|');
    // 测试星: 命宫 午 + 3 = 酉, added to the 辅星 list, no brightness, no 四化.
    expect(b.测试星).toBe('酉||');
    expect(alt.chart_data).toEqual({
      pack: 'ziwei-alt@1.0.0',
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'alt',
      brightness: 'alt',
      auxiliary_stars: 'alt',
      minor_stars: null,
      transformations: null,
      changes: [
        { star: '左辅', from: '戌', to: '辰' },
        { star: '测试星', from: null, to: '酉' },
      ],
    });
    expect(alt.options.year_divide).toBe('exact'); // from the school's conventions
  });

  it('a value passed in the options beats the school; the plain school changes nothing', async () => {
    const { data, ref } = await loadChartPack(FIXTURE);
    expect(resolveZiweiOptions({ chart_data: data }).year_divide).toBe('exact');
    expect(resolveZiweiOptions({ chart_data: data, year_divide: 'normal' }).year_divide).toBe(
      'normal',
    );
    const plain = await ziweiFacts(born);
    const withPlain = await ziweiFacts(born, {
      chart_data: data,
      chart_pack: ref,
      school: 'plain',
    });
    expect(strip(withPlain)).toEqual(plain);
    expect(withPlain.chart_data?.school).toBe('plain');
  });

  it('a moved star takes its 四化 and 亮度 from the new palace (壬 year: 左辅 化科), in every language', async () => {
    const { data, ref } = await loadChartPack(FIXTURE);
    const ren = input('2012-07-15T12:00:00+08:00'); // 壬辰
    for (const [language, ke] of [
      ['zh-CN', '科'],
      ['zh-TW', '科'],
      ['en', 'C'],
    ] as const) {
      const plain = await ziweiFacts(ren, { language });
      const alt = await ziweiFacts(ren, {
        language,
        chart_data: data,
        chart_pack: ref,
        school: 'alt',
      });
      const names = Object.keys(stars(plain));
      const zuo = names.find(
        (n) => stars(alt)[n] !== stars(plain)[n] && stars(plain)[n]?.endsWith(`|${ke}`),
      );
      expect(zuo, language).toBeDefined();
      expect(stars(alt)[zuo ?? '']?.endsWith(`|${ke}`)).toBe(true);
      expect(stars(alt)[zuo ?? '']).not.toBe(stars(plain)[zuo ?? '']); // a different palace
    }
  });

  it('is deterministic, and the cache key and the payload carry the pack, its hash and the school', async () => {
    const { data, ref } = await loadChartPack(FIXTURE);
    const opts = { chart_data: data, chart_pack: ref };
    expect(JSON.stringify(await ziweiFacts(born, opts))).toBe(
      JSON.stringify(await ziweiFacts(born, opts)),
    );
    const key = (o: ProviderOptions) => ziweiProvider.cacheKey(born, o);
    const base = key({});
    expect(key(opts)).not.toBe(base);
    expect(key(opts)).toContain('ziwei-alt@1.0.0');
    expect(key({ ...opts, chart_pack: 'ziwei-alt@1.0.1' })).not.toBe(key(opts));
    expect(key({ ...opts, school: 'plain' })).not.toBe(key(opts));
    expect(key({ ...opts, school: 'alt' })).toBe(key(opts));
    // Editing the data (one brightness label) changes the hash and so the key; reordering keys does not.
    const edited = structuredClone(data) as Record<
      string,
      { tables: { alt: { stars: Record<string, string[]> } } }
    >;
    const file = Object.keys(edited).find((f) => f.endsWith('brightness.yaml')) ?? '';
    (edited[file]?.tables.alt.stars.紫微 as string[])[0] = '庙';
    expect(key({ chart_data: edited, chart_pack: ref })).not.toBe(key(opts));
    const reordered = Object.fromEntries(Object.entries(data).reverse());
    expect(key({ chart_data: reordered, chart_pack: ref })).toBe(key(opts));
    // Without a pack the key is the one M6 wrote plus the payload shape (ADR-0065); a school without data is ignored.
    expect(key({ school: 'alt' })).toBe(base);
    expect(JSON.parse(base)).toHaveLength(10);
    expect(JSON.parse(base).at(-1)).toEqual({ payload_shape: ZIWEI_PAYLOAD_SHAPE });
  });

  it("ignores another adapter's data in a shared options bag", async () => {
    const western = { './aspects.yaml': { aspects: [] }, './orbs.yaml': { presets: [] } };
    expect(await ziweiFacts(born, { chart_data: western })).toEqual(await ziweiFacts(born));
    expect(ziweiProvider.cacheKey(born, { chart_data: western })).toBe(
      ziweiProvider.cacheKey(born, {}),
    );
  });

  it('refuses an unknown school and invalid data with typed errors', async () => {
    const { data } = await loadChartPack(FIXTURE);
    await expect(ziweiFacts(born, { chart_data: data, school: 'nope' })).rejects.toMatchObject({
      code: 'SCHOOL_UNKNOWN',
    });
    await expect(
      ziweiFacts(born, {
        chart_data: { './brightness.yaml': { tables: { x: { stars: { 紫微: [] } } } } },
      }),
    ).rejects.toMatchObject({
      code: 'CHART_DATA_INVALID',
    });
  });
});

describe('the conventions are switches that change exactly what they should', () => {
  const pos = (p: ZiweiPayload, star: string) => stars(p)[star]?.split('|')[0];

  it('year boundary: 1984-02-03 is 甲子 by 正月初一 (2 Feb) and 癸亥 by 立春 (4 Feb 23:18), so the 四化 differ', async () => {
    const b = input('1984-02-03T10:00:00+08:00', 'male');
    const normal = await ziweiFacts(b);
    const exact = await ziweiFacts(b, { year_divide: 'exact', horoscope_divide: 'exact' });
    expect(normal.astrolabe.chineseDate.startsWith('甲子')).toBe(true);
    expect(exact.astrolabe.chineseDate.startsWith('癸亥')).toBe(true);
    // 甲 化禄 廉贞; 癸 化禄 破军.
    expect(stars(normal).廉贞?.endsWith('|禄')).toBe(true);
    expect(stars(exact).破军?.endsWith('|禄')).toBe(true);
    // The school sets the same two options.
    const { data } = await loadChartPack(BUILTIN('ziwei-default'));
    const school = await ziweiFacts(b, { chart_data: data, school: 'lichun-boundary' });
    expect(strip(school).astrolabe).toEqual(exact.astrolabe);
  });

  it('子时: 2000-08-16 23:30 is 十七 the same day (早晚子时) and 十八 on 夜子时 (23:00 换日), and the 日 stars follow', async () => {
    const b = input('2000-08-16T23:30:00+08:00');
    const next = await ziweiFacts(b, { late_zi_next_day: true });
    const same = await ziweiFacts(b, { late_zi_next_day: false });
    expect(next.astrolabe.lunarDate).toContain('十八');
    expect(same.astrolabe.lunarDate).toContain('十七');
    // 三台 = 左辅 + (日 - 1), 左辅 戌 (七月): 戌 + 17 = 卯 on the 18th, 戌 + 16 = 寅 on the 17th.
    expect(pos(next, '三台')).toBe('卯');
    expect(pos(same, '三台')).toBe('寅');
    const { data } = await loadChartPack(BUILTIN('ziwei-default'));
    const school = await ziweiFacts(b, { chart_data: data, school: 'zi-same-day' });
    expect(school.astrolabe.lunarDate).toContain('十七');
    expect(school.options.late_zi_next_day).toBe(false);
  });

  it('闰月: 2023 闰二月 二十 (10 Apr) counts as 三月 with fix_leap (左辅 午) and as 二月 without (左辅 巳)', async () => {
    const b = input('2023-04-10T10:00:00+08:00');
    const fixed = await ziweiFacts(b, { fix_leap: true });
    const raw = await ziweiFacts(b, { fix_leap: false });
    expect(BR.indexOf(pos(fixed, '左辅') ?? '')).toBe((4 + 2) % 12); // 辰 + 2
    expect(BR.indexOf(pos(raw, '左辅') ?? '')).toBe((4 + 1) % 12); // 辰 + 1
  });

  it('中州 is the iztro algorithm switch: the school sets it, the 杂曜 set of the common method is not applied', async () => {
    const { data } = await loadChartPack(BUILTIN('ziwei-default'));
    const b = input('1990-05-05T08:00:00+08:00', 'male');
    const direct = await ziweiFacts(b, { algorithm: 'zhongzhou' });
    const school = await ziweiFacts(b, { chart_data: data, school: 'zhongzhou' });
    expect(strip(school)).toEqual(direct);
    expect(school.chart_data?.minor_stars).toBeNull();
    expect(Object.keys(stars(direct))).toContain('龙德');
  });
});

describe('rendering', () => {
  it('shows the 亮度 of the active tables and the pack, in zh-CN, zh-TW and en; the footer is unchanged', async () => {
    const { data, ref } = await loadChartPack(FIXTURE);
    const born = input('2000-08-16T04:00:00+08:00');
    const payload = await ziweiFacts(born, { chart_data: data, chart_pack: ref });
    for (const [locale, bright, pack] of [
      ['zh-CN', '紫微(陷)', '数据包'],
      ['zh-TW', '紫微(陷)', '資料包'],
      ['en', '紫微(陷)', 'Chart-data pack'],
    ] as const) {
      const text = ziweiProvider.render(payload, locale);
      expect(text, locale).toContain(bright);
      expect(text, locale).toContain(`${pack}: ziwei-alt@1.0.0`);
      expect(text, locale).toContain('左辅 戌→辰');
      expect(text.trimEnd().endsWith('This is a calculation, not an interpretation.'), locale).toBe(
        true,
      );
    }
    const plain = ziweiProvider.render(await ziweiFacts(born, {}), 'en');
    expect(plain).not.toContain('ziwei-alt');
  });
});

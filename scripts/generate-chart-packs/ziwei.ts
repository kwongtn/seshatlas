// Writes `packages/packs/methods/ziwei-default`: iztro 2.6.4's own tables (亮度, 辅星 and 杂曜 placement, 四化) as YAML
// (ADR-0052). Every table is read from iztro's functions, so applying the pack to a chart changes nothing;
// `packages/core/src/providers/ziwei-data.test.ts` checks that on 130 charts.

import { star, util } from 'iztro';
import { Lunar } from 'lunar-typescript';

const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const branchOfPalace = (p: number) => BRANCHES[(p + 2) % 12] as string;

const MAJOR = '紫微 天机 太阳 武曲 天同 廉贞 天府 太阴 贪狼 巨门 天相 天梁 七杀 破军'.split(' ');
const AUX = '左辅 右弼 文昌 文曲 天魁 天钺 禄存 天马 地空 地劫 火星 铃星 擎羊 陀罗'.split(' ');

/** 亮度 rows, 子 first, from iztro's own lookup. */
function brightness(): string {
  const lines: string[] = [];
  for (const name of [...MAJOR, ...AUX]) {
    const byPalace = Array.from({ length: 12 }, (_, p) => util.getBrightness(name as never, p));
    if (!byPalace.some(Boolean)) continue;
    const row = Array.from({ length: 12 }, (_, b) => byPalace[(b + 10) % 12] || '~');
    lines.push(`      ${name}: [${row.join(', ')}]`);
  }
  return lines.join('\n');
}

// --- year-based tables, read from iztro for 60 consecutive years (1984 = 甲子) ---------------------------------
const YEARS = Array.from({ length: 60 }, (_, k) => 1984 + k);
const yearly = YEARS.map(
  (y) =>
    star.getYearlyStarIndex({
      solarDate: `${y}-7-1`,
      timeIndex: 3,
      gender: '男' as never,
      fixLeap: true,
    }) as Record<string, number>,
);

type Table = { from: 'year_stem' | 'year_branch' | 'year_ganzhi' | 'lunar_month'; list: string[] };
/** The shortest table that reproduces `values` (one palace per year): by 干 (10), by 支 (12) or by 干支 (60). */
function yearTable(values: number[]): Table {
  const by = (size: number, key: (k: number) => number) => {
    const t: (number | undefined)[] = Array(size).fill(undefined);
    for (let k = 0; k < 60; k++) {
      const v = values[k] as number;
      const i = key(k);
      if (t[i] !== undefined && t[i] !== v) return null;
      t[i] = v;
    }
    return t.map((p) => branchOfPalace(p as number));
  };
  const stem = by(10, (k) => k % 10);
  if (stem) return { from: 'year_stem', list: stem };
  const branch = by(12, (k) => k % 12);
  if (branch) return { from: 'year_branch', list: branch };
  return { from: 'year_ganzhi', list: values.map(branchOfPalace) };
}
const yearStar = (field: string) => yearTable(yearly.map((r) => r[field] as number));

// --- month-based tables ----------------------------------------------------------------------------------------
const monthly = Array.from({ length: 12 }, (_, m) => {
  const solarDate = Lunar.fromYmd(2002, m + 1, 10)
    .getSolar()
    .toYmd(); // 2002 has no leap month
  return star.getMonthlyStarIndex(solarDate, 3, true) as Record<string, number>;
});
const monthStar = (field: string): Table => ({
  from: 'lunar_month',
  list: monthly.map((r) => branchOfPalace(r[field] as number)),
});

const tableOf = (t: Table) => `{ from: ${t.from}, table: [${t.list.join(', ')}] }`;
const rule = (star: string, parts: string[], extra = '') =>
  `      - { star: ${star}, ${parts.join(', ')}${extra} }`;
const FLOW = ', year_of: horoscope_divide';

function auxiliary(): string {
  const stem = (name: string, fn: (s: string) => number) =>
    rule(name, [
      `start: ${tableOf({ from: 'year_stem', list: [...STEMS].map((s) => branchOfPalace(fn(s))) })}`,
    ]);
  const huo = (name: 'huoIndex' | 'lingIndex') =>
    rule(name === 'huoIndex' ? '火星' : '铃星', [
      `start: ${tableOf({ from: 'year_branch', list: [...BRANCHES].map((b) => branchOfPalace(star.getHuoLingIndex(b as never, 0)[name])) })}`,
      'step: hour',
    ]);
  return [
    rule('左辅', ['start: 辰', 'step: lunar_month']),
    rule('右弼', ['start: 戌', 'step: lunar_month', 'direction: backward']),
    rule('文昌', ['start: 戌', 'step: hour', 'direction: backward']),
    rule('文曲', ['start: 辰', 'step: hour']),
    stem('天魁', (s) => star.getKuiYueIndex(s as never).kuiIndex),
    stem('天钺', (s) => star.getKuiYueIndex(s as never).yueIndex),
    stem('禄存', (s) => star.getLuYangTuoMaIndex(s as never, '子' as never).luIndex),
    rule('天马', [
      `start: ${tableOf({ from: 'year_branch', list: [...BRANCHES].map((b) => branchOfPalace(star.getLuYangTuoMaIndex('甲' as never, b as never).maIndex)) })}`,
    ]),
    rule('地空', ['start: 亥', 'step: hour', 'direction: backward']),
    rule('地劫', ['start: 亥', 'step: hour']),
    huo('huoIndex'),
    huo('lingIndex'),
    rule('擎羊', ['start: { star: 禄存 }', 'shift: 1']),
    rule('陀罗', ['start: { star: 禄存 }', 'shift: -1']),
  ].join('\n');
}

function minor(): string {
  const y = (name: string, field: string) =>
    rule(name, [`start: ${tableOf(yearStar(field))}`], FLOW);
  const m = (name: string, field: string) => rule(name, [`start: ${tableOf(monthStar(field))}`]);
  return [
    rule('红鸾', ['start: 卯', 'step: year_branch', 'direction: backward']),
    rule('天喜', ['start: { star: 红鸾 }', 'shift: 6']),
    rule('天姚', ['start: 丑', 'step: lunar_month']),
    y('咸池', 'xianchiIndex'),
    m('解神', 'yuejieIndex'),
    rule('三台', ['start: { star: 左辅 }', 'step: day_count']),
    rule('八座', ['start: { star: 右弼 }', 'step: day_count', 'direction: backward']),
    rule('恩光', ['start: { star: 文昌 }', 'step: day_count', 'shift: -1']),
    rule('天贵', ['start: { star: 文曲 }', 'step: day_count', 'shift: -1']),
    rule('龙池', ['start: 辰', 'step: year_branch'], FLOW),
    rule('凤阁', ['start: 戌', 'step: year_branch', 'direction: backward'], FLOW),
    rule('天才', ['start: soul', 'step: year_branch'], FLOW),
    rule('天寿', ['start: body', 'step: year_branch'], FLOW),
    rule('台辅', ['start: 午', 'step: hour']),
    rule('封诰', ['start: 寅', 'step: hour']),
    m('天巫', 'tianwuIndex'),
    y('华盖', 'huagaiIndex'),
    y('天官', 'tianguanIndex'),
    y('天福', 'tianfuIndex'),
    y('天厨', 'tianchuIndex'),
    m('天月', 'tianyueIndex'),
    rule('天德', ['start: 酉', 'step: year_branch'], FLOW),
    rule('月德', ['start: 巳', 'step: year_branch'], FLOW),
    rule('天空', ['start: 子', 'step: year_branch', 'shift: 1'], FLOW),
    y('旬空', 'xunkongIndex'),
    y('截路', 'jieluIndex'),
    y('空亡', 'kongwangIndex'),
    y('孤辰', 'guchenIndex'),
    y('寡宿', 'guasuIndex'),
    y('蜚廉', 'feilianIndex'),
    y('破碎', 'posuiIndex'),
    rule('天刑', ['start: 酉', 'step: lunar_month']),
    m('阴煞', 'yinshaIndex'),
    rule('天哭', ['start: 午', 'step: year_branch', 'direction: backward'], FLOW),
    rule('天虚', ['start: 午', 'step: year_branch'], FLOW),
    rule('天使', ['start: soul', 'shift: 7'], FLOW),
    rule('天伤', ['start: soul', 'shift: 5'], FLOW),
    y('年解', 'nianjieIndex'),
  ].join('\n');
}

function transformations(): string {
  return [...STEMS]
    .map((s) => `      ${s}: [${util.getMutagensByHeavenlyStem(s as never).join(', ')}]`)
    .join('\n');
}

const SRC = 'iztro 2.6.4 (SylarLong, MIT), read from its own functions';
const head = (file: string, what: string) =>
  `# ${file}: ${what}. GENERATED by scripts/generate-chart-packs from ${SRC}; edit a copy, not this file.\n# Lists run 子 丑 寅 卯 辰 巳 午 未 申 酉 戌 亥. Format and examples: docs/CHART-DATA-PACKS.md.\n`;

export function ziweiFiles(): Record<string, string> {
  return {
    'brightness.yaml': `${head('brightness.yaml', '亮度 (brightness) of each star in each palace')}schema: seshatlas/ziwei-brightness/v1
tables:
  default:
    name: { zh-CN: "通行亮度表", en: "Common brightness table" }
    source: "The common 庙旺得利平不陷 table as iztro 2.6.4 implements it (14 主星 and the 辅星 that have a brightness). A star missing from a school's table keeps iztro's value."
    stars:
${brightness()}
`,
    'auxiliary-stars.yaml': `${head('auxiliary-stars.yaml', '辅星 placement rules')}schema: seshatlas/ziwei-auxiliary/v1
sets:
  default:
    name: { zh-CN: "通行安星法·辅星", en: "Common placement, auxiliary stars" }
    source: "The 14 辅星 placement of iztro 2.6.4 (algorithm default). 地空 is iztro's name for 天空 in this group. A rule replaces iztro's place for that star only."
    stars:
${auxiliary()}
`,
    'minor-stars.yaml': `${head('minor-stars.yaml', '杂曜 placement rules')}schema: seshatlas/ziwei-minor/v1
sets:
  default:
    name: { zh-CN: "通行安星法·杂曜", en: "Common placement, minor stars" }
    source: "The 杂曜 placement of iztro 2.6.4 (algorithm default); the 中州 stars 龙德 截空 劫杀 大耗 are not in this set. year_of: horoscope_divide marks the stars iztro places by the 运限 year."
    stars:
${minor()}
`,
    'transformations.yaml': `${head('transformations.yaml', '四化 by heavenly stem (禄 权 科 忌)')}schema: seshatlas/ziwei-transformations/v1
tables:
  default:
    name: { zh-CN: "通行四化表", en: "Common four-transformation table" }
    source: "The 四化 table of iztro 2.6.4 (甲 廉贞禄 破军权 武曲科 太阳忌 …). Other schools differ in a few stems; put theirs in another table."
    stems:
${transformations()}
`,
    'schools.yaml': `${head('schools.yaml', 'named schools: which table and set each uses, and the conventions it presets')}schema: seshatlas/ziwei-schools/v1
default: default
schools:
  default:
    name: { zh-CN: "通行", en: "Common" }
    description: { zh-CN: "通行排盘法（iztro 的默认值）。", en: "The common method, as iztro defaults." }
    source: "iztro 2.6.4 defaults."
    brightness: default
    auxiliary_stars: default
    minor_stars: default
    transformations: default
  zhongzhou:
    name: { zh-CN: "中州派", en: "Zhongzhou" }
    description: { zh-CN: "中州派安星法：iztro 的 zhongzhou 算法（杂曜、命主、十二神有差异）。", en: "The Zhongzhou method: iztro's zhongzhou algorithm (some 杂曜, the 命主 and the 十二神 differ)." }
    source: "iztro 2.6.4 algorithm zhongzhou. The 中州 地盘/人盘 charts are not offered. The 杂曜 are iztro's own for this algorithm (no set is applied)."
    brightness: default
    auxiliary_stars: default
    transformations: default
    conventions: { algorithm: zhongzhou }
  lichun-boundary:
    name: { zh-CN: "立春为界", en: "Year starts at 立春" }
    description: { zh-CN: "年柱和运限以立春而非正月初一换年。", en: "The birth year and the periods change at 立春 instead of 正月初一." }
    source: "iztro 2.6.4 yearDivide and horoscopeDivide exact."
    brightness: default
    auxiliary_stars: default
    minor_stars: default
    transformations: default
    conventions: { year_divide: exact, horoscope_divide: exact }
  zi-same-day:
    name: { zh-CN: "早晚子时分", en: "Late 子 hour keeps the day" }
    description: { zh-CN: "晚子时（23:00-23:59）仍算当日；默认为次日。", en: "23:00-23:59 stays on the same day; the default moves it to the next day." }
    source: "iztro 2.6.4 dayDivide current."
    brightness: default
    auxiliary_stars: default
    minor_stars: default
    transformations: default
    conventions: { late_zi_next_day: false }
`,
  };
}

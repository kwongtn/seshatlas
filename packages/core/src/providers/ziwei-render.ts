// 紫微斗数 rendering (zh-CN, zh-TW, en): deterministic Markdown. Headings and labels follow the render
// locale; star, palace and 干支 names are the payload's (`options.language`). The five sections are
// also the prompt variables `{{ziwei.natal|decadal|yearly|monthly|daily}}` (`ziweiVariables`).
// The provider adds the footer once, after all five.
import { isChinese, isTraditional } from './types.js';
import type { ZiweiPalace, ZiweiPayload, ZiweiPeriod, ZiweiStar } from './ziwei.js';

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
type Term = readonly [string, string, string];

const T = {
  natal: ['命盘', '命盤', 'Natal chart (命盘)'],
  decadal: ['大限', '大限', 'Decadal period (大限)'],
  yearly: ['流年', '流年', 'Yearly period (流年)'],
  monthly: ['流月', '流月', 'Monthly period (流月)'],
  daily: ['流日', '流日', 'Daily period (流日)'],
  born: ['出生（当地）', '出生（當地）', 'Born (local)'],
  approx: [
    '出生时间为大约值，时辰与命宫可能不准',
    '出生時間為大約值，時辰與命宮可能不準',
    'Birth time is approximate; the 时辰 and the palaces may be wrong',
  ],
  used: ['排盘使用', '排盤使用', 'Chart date used'],
  solarShift: ['真太阳时修正', '真太陽時修正', 'true solar time shift'],
  solar: ['阳历', '陽曆', 'Solar'],
  lunar: ['农历', '農曆', 'Lunar'],
  ganzhi: ['干支', '干支', 'Four pillars'],
  zodiac: ['生肖', '生肖', 'Zodiac'],
  sign: ['星座', '星座', 'Sign'],
  gender: ['性别', '性別', 'Gender'],
  soulBranch: ['命宫地支', '命宮地支', 'Soul palace branch'],
  bodyBranch: ['身宫地支', '身宮地支', 'Body palace branch'],
  soul: ['命主', '命主', 'Soul star (命主)'],
  body: ['身主', '身主', 'Body star (身主)'],
  fiveClass: ['五行局', '五行局', 'Five-element class (五行局)'],
  options: ['设置', '設定', 'Settings'],
  pack: ['数据包', '資料包', 'Chart-data pack'],
  school: ['流派', '流派', 'School'],
  placed: ['数据包改动的星', '資料包改動的星', 'Stars the pack placed differently'],
  added: ['新增', '新增', 'added'],
  head: [
    ['宫位', '干支', '主星', '辅星', '杂曜', '四化', '亮度'],
    ['宮位', '干支', '主星', '輔星', '雜曜', '四化', '亮度'],
    ['Palace', 'Stem-branch', 'Major stars', 'Minor stars', 'Minor 杂曜', '四化', 'Brightness'],
  ],
  bodyMark: ['（身宫）', '（身宮）', ' (body)'],
  readAt: ['读取时刻', '讀取時刻', 'Read at'],
  age: ['虚岁', '虛歲', 'Nominal age'],
  range: ['年龄范围', '年齡範圍', 'Age range'],
  gz: ['干支', '干支', 'Stem-branch'],
  lands: ['命宫落入本命', '命宮落入本命', 'Its 命宫 falls in the natal palace'],
  mutagen: ['四化', '四化', '四化'],
  minor: ['小限', '小限', 'Minor period (小限)'],
  hourly: ['流时', '流時', 'Hourly (流时)'],
  legend: [
    '四化标记（iztro 英文）: A = 化禄, B = 化权, C = 化科, D = 化忌',
    '四化標記（iztro 英文）: A = 化祿, B = 化權, C = 化科, D = 化忌',
    'Mutagen labels (iztro English): A = 化禄, B = 化权, C = 化科, D = 化忌',
  ],
  none: ['（无）', '（無）', '(none)'],
} as const satisfies Record<string, Term | readonly (readonly string[])[]>;

/** 四化 labels by payload language: zh-CN, zh-TW, en (iztro's own English labels). */
const HUA: readonly (readonly [string, string, string, string])[] = [
  ['禄', '权', '科', '忌'],
  ['祿', '權', '科', '忌'],
  ['A', 'B', 'C', 'D'],
];

export interface ZiweiVariables {
  natal: string;
  decadal: string;
  yearly: string;
  monthly: string;
  daily: string;
}

const palaceAt = (p: ZiweiPayload, i: number): ZiweiPalace | undefined => p.astrolabe.palaces[i];

/** Natal palace of a period, as `name 干支`. */
const landing = (p: ZiweiPayload, period: ZiweiPeriod) => {
  const pal = palaceAt(p, period.index);
  return pal ? `${pal.name} ${pal.heavenlyStem}${pal.earthlyBranch}` : '';
};

export function ziweiVariables(p: ZiweiPayload, locale: string): ZiweiVariables {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  // Star and palace names are the payload's: their separators and 四化 labels follow its language.
  const plang = p.options.language;
  const english = plang === 'en';
  const sep = english ? ', ' : '、';
  const hua = HUA[plang === 'zh-CN' ? 0 : plang === 'zh-TW' ? 1 : 2] ?? [];
  const names = (xs: readonly ZiweiStar[]) => xs.map((s) => s.name).join(sep) || ' ';
  const mutagens = (xs: readonly ZiweiStar[]) =>
    xs
      .filter((s) => s.mutagen)
      .map((s) => (english ? `${s.name} (${s.mutagen})` : `${s.name}化${s.mutagen}`))
      .join(sep);
  const bright = (xs: readonly ZiweiStar[]) =>
    xs
      .filter((s) => s.brightness)
      .map((s) => `${s.name}(${s.brightness})`)
      .join(sep);
  const periodMutagen = (period: ZiweiPeriod) =>
    period.mutagen
      .map((star, i) => (english ? `${star} (${hua[i]})` : `${star}化${hua[i]}`))
      .join(sep);
  const periodLine = (label: string, period: ZiweiPeriod) =>
    `- ${label}: ${period.heavenlyStem}${period.earthlyBranch}; ${t(T.lands)}: ${landing(p, period)}; ${t(T.mutagen)}: ${periodMutagen(period)}`;
  const a = p.astrolabe;
  const h = p.horoscope;
  const o = p.options;

  const soulIdx = Math.max(
    0,
    a.palaces.findIndex((x) => x.earthlyBranch === a.earthlyBranchOfSoulPalace),
  );
  const rows = Array.from({ length: 12 }, (_, k) => a.palaces[(soulIdx - k + 12) % 12]).filter(
    (x): x is ZiweiPalace => x !== undefined,
  );
  const head = T.head[lang];
  const natal = [
    `### ${t(T.natal)}`,
    '',
    `- ${t(T.born)}: ${p.birth.local.replace('T', ' ').slice(0, 16)} (${p.birth.tz})${p.birth.approximate_time ? ` — ${t(T.approx)}` : ''}`,
    `- ${t(T.used)}: ${p.birth.date}, ${a.time} ${a.timeRange}${p.birth.true_solar_shift_seconds === null ? '' : ` (${t(T.solarShift)} ${p.birth.true_solar_shift_seconds >= 0 ? '+' : '-'}${Math.abs(Math.round(p.birth.true_solar_shift_seconds / 60))} min)`}`,
    `- ${t(T.solar)}: ${a.solarDate}; ${t(T.lunar)}: ${a.lunarDate}; ${t(T.ganzhi)}: ${a.chineseDate}`,
    `- ${t(T.zodiac)}: ${a.zodiac}; ${t(T.sign)}: ${a.sign}; ${t(T.gender)}: ${a.gender}`,
    `- ${t(T.soulBranch)}: ${a.earthlyBranchOfSoulPalace}; ${t(T.bodyBranch)}: ${a.earthlyBranchOfBodyPalace}`,
    `- ${t(T.soul)}: ${a.soul}; ${t(T.body)}: ${a.body}; ${t(T.fiveClass)}: ${a.fiveElementsClass}`,
    `- ${t(T.options)}: fix_leap=${o.fix_leap}, algorithm=${o.algorithm}, year_divide=${o.year_divide}, horoscope_divide=${o.horoscope_divide}, age_divide=${o.age_divide}, late_zi_next_day=${o.late_zi_next_day}, true_solar_time=${o.true_solar_time}, language=${o.language}`,
    ...(p.chart_data
      ? [
          `- ${t(T.pack)}: ${p.chart_data.pack ?? '-'} (${p.chart_data.hash}); ${t(T.school)}: ${p.chart_data.school ?? '-'}`,
          ...(p.chart_data.changes.length
            ? [
                `- ${t(T.placed)}: ${p.chart_data.changes.map((c) => `${c.star} ${c.from ?? t(T.added)}→${c.to}`).join(', ')}`,
              ]
            : []),
        ]
      : []),
    ...(english ? [`- ${t(T.legend)}`] : []),
    '',
    `| ${head.join(' | ')} |`,
    `|${'---|'.repeat(head.length)}`,
    ...rows.map((x) => {
      const all = [...x.majorStars, ...x.minorStars, ...x.adjectiveStars];
      return `| ${x.name}${x.isBodyPalace ? t(T.bodyMark) : ''} | ${x.heavenlyStem}${x.earthlyBranch} | ${names(x.majorStars)} | ${names(x.minorStars)} | ${names(x.adjectiveStars)} | ${mutagens(all) || ' '} | ${bright([...x.majorStars, ...x.minorStars]) || ' '} |`;
    }),
  ].join('\n');

  const dec = palaceAt(p, h.decadal.index);
  const decadal = [
    `### ${t(T.decadal)}`,
    '',
    `- ${t(T.readAt)}: ${p.as_of.at} (${t(T.solar)} ${h.solarDate}; ${t(T.lunar)} ${h.lunarDate}); ${t(T.age)} ${h.age.nominalAge ?? ''}`,
    ...(dec ? [`- ${t(T.range)}: ${dec.decadal.range[0]}-${dec.decadal.range[1]}`] : []),
    periodLine(t(T.decadal), h.decadal),
  ].join('\n');

  const yearly = [
    `### ${t(T.yearly)}`,
    '',
    `- ${t(T.readAt)}: ${p.as_of.at} (${t(T.lunar)} ${h.lunarDate})`,
    periodLine(t(T.yearly), h.yearly),
    periodLine(t(T.minor), h.age),
  ].join('\n');

  const monthly = [
    `### ${t(T.monthly)}`,
    '',
    `- ${t(T.readAt)}: ${p.as_of.at} (${t(T.lunar)} ${h.lunarDate})`,
    periodLine(t(T.monthly), h.monthly),
  ].join('\n');

  const daily = [
    `### ${t(T.daily)}`,
    '',
    `- ${t(T.readAt)}: ${p.as_of.at} (${t(T.solar)} ${h.solarDate}; ${t(T.lunar)} ${h.lunarDate})`,
    periodLine(t(T.daily), h.daily),
    periodLine(t(T.hourly), h.hourly),
  ].join('\n');

  return { natal, decadal, yearly, monthly, daily };
}

export function renderZiweiBody(p: ZiweiPayload, locale: string): string {
  const v = ziweiVariables(p, locale);
  return [v.natal, v.decadal, v.yearly, v.monthly, v.daily].join('\n\n');
}

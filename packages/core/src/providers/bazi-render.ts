// 八字 rendering (zh-CN, zh-TW, en): deterministic Markdown tables of the facts in the payload. Chinese
// terms stay as written (SPEC §0); English adds glosses. The provider adds the footer.
import type { BaziPayload, Element } from './bazi.js';
import { isChinese, isTraditional } from './types.js';

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);

/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];
const L = (t: Term, lang: Lang) => t[lang];

const T = {
  title: ['八字', '八字', 'Bazi (Four Pillars)'],
  born: ['出生（当地）', '出生（當地）', 'Born (local)'],
  approx: [
    '出生时间为大约值，时柱可能不准',
    '出生時間為大約值，時柱可能不準',
    'Birth time is approximate; the hour pillar may be wrong',
  ],
  gender: ['性别（定顺逆）', '性別（定順逆）', 'Gender used for the direction'],
  male: ['男', '男', 'male'],
  female: ['女', '女', 'female'],
  late: [
    '晚子时（23:00 起）日柱算次日',
    '晚子時（23:00 起）日柱算次日',
    'Late 子 hour (from 23:00) takes the next day pillar',
  ],
  early: ['晚子时日柱算当日', '晚子時日柱算當日', 'Late 子 hour keeps the same day pillar'],
  pillars: [
    ['年柱', '月柱', '日柱', '时柱'],
    ['年柱', '月柱', '日柱', '時柱'],
    ['Year', 'Month', 'Day', 'Hour'],
  ],
  rowGz: ['干支', '干支', 'Pillar'],
  rowTg: ['十神（天干）', '十神（天干）', 'Ten God (stem)'],
  rowHidden: ['藏干（十神）', '藏干（十神）', 'Hidden stems (Ten God)'],
  rowEl: ['五行（干/支）', '五行（干/支）', 'Element (stem/branch)'],
  rowNayin: ['纳音', '納音', 'Nayin (纳音)'],
  rowStage: ['十二长生（对日主）', '十二長生（對日主）', 'Twelve stages (against the Day Master)'],
  yunMinute: ['起运按分钟折算', '起運按分鐘折算', 'Luck start counted to the minute'],
  jieDay: [
    '年柱、月柱自节令当日零点起换',
    '年柱、月柱自節令當日零點起換',
    'Year and month pillars change from 0:00 of the 节 day',
  ],
  solarShift: [
    '真太阳时修正（日柱、时柱）',
    '真太陽時修正（日柱、時柱）',
    'True solar time shift (day and hour pillars)',
  ],
  pack: ['数据包', '資料包', 'Chart-data pack'],
  school: ['流派', '流派', 'School'],
  master: ['日主', '日主', 'Day Master'],
  yang: ['阳', '陽', 'yang'],
  yin: ['阴', '陰', 'yin'],
  counts: ['五行计数', '五行計數', 'Element counts'],
  visibleC: ['八个字', '八個字', 'eight characters'],
  hiddenC: ['含藏干', '含藏干', 'with hidden stems'],
  dayun: ['大运', '大運', 'Luck Cycles (大运)'],
  forward: ['顺行', '順行', 'forward'],
  backward: ['逆行', '逆行', 'backward'],
  startIn: ['起运', '起運', 'Starts'],
  after: ['出生后', '出生後', 'after birth:'],
  y: ['年', '年', 'y'],
  m: ['个月', '個月', 'm'],
  d: ['天', '天', 'd'],
  h: ['小时', '小時', 'h'],
  startAge: ['起运虚岁', '起運虛歲', 'start age (nominal)'],
  colCycle: ['大运', '大運', 'Cycle'],
  colTg: ['十神', '十神', 'Ten God'],
  colAge: ['虚岁', '虛歲', 'Age (nominal)'],
  colYears: ['年份', '年份', 'Years'],
  liunian: ['流年', '流年', 'Annual (流年)'],
  age: ['虚岁', '虛歲', 'age (nominal)'],
  inCycle: ['所在大运', '所在大運', 'in cycle'],
  beforeCycle: ['尚未起运', '尚未起運', 'before the first cycle'],
  readAt: ['读取时刻', '讀取時刻', 'Read at'],
} as const satisfies Record<string, Term | readonly Term[] | readonly string[][]>;

const TEN_GOD: Readonly<Record<string, readonly [string, string]>> = {
  比肩: ['比肩', 'Friend'],
  劫财: ['劫財', 'Rob Wealth'],
  食神: ['食神', 'Eating God'],
  伤官: ['傷官', 'Hurting Officer'],
  偏财: ['偏財', 'Indirect Wealth'],
  正财: ['正財', 'Direct Wealth'],
  七杀: ['七殺', 'Seven Killings'],
  正官: ['正官', 'Direct Officer'],
  偏印: ['偏印', 'Indirect Resource'],
  正印: ['正印', 'Direct Resource'],
  日主: ['日主', 'Day Master'],
};
const ELEMENT_EN: Readonly<Record<Element, string>> = {
  木: 'Wood',
  火: 'Fire',
  土: 'Earth',
  金: 'Metal',
  水: 'Water',
};

const tg = (name: string, lang: Lang) => {
  const t = TEN_GOD[name];
  if (!t || lang === 0) return name;
  return lang === 1 ? t[0] : `${name} (${t[1]})`;
};
const el = (e: Element, lang: Lang) => (lang === 2 ? `${e} (${ELEMENT_EN[e]})` : e);

const LANG_INDEX = { 'zh-CN': 0, 'zh-TW': 1, en: 2 } as const;
/** A ten god written for the page in a chart language: as is, Traditional, or with its English gloss (ADR-0058). */
export const tenGodIn = (name: string, language: keyof typeof LANG_INDEX): string =>
  tg(name, LANG_INDEX[language]);
/** An element (木 ...) written for the page in a chart language: English adds the gloss, Chinese stays as it is. */
export const elementIn = (e: Element, language: keyof typeof LANG_INDEX): string =>
  el(e, LANG_INDEX[language]);

const counts = (c: Record<Element, number>, lang: Lang) =>
  (['木', '火', '土', '金', '水'] as const).map((e) => `${el(e, lang)} ${c[e]}`).join(', ');

/** The five prompt variables `{{bazi.pillars|dayMaster|elements|luck|yearly}}` (ADR-0047); each is Markdown without a footer. */
export interface BaziVariables {
  pillars: string;
  dayMaster: string;
  elements: string;
  luck: string;
  yearly: string;
}

export function baziVariables(p: BaziPayload, locale: string): BaziVariables {
  const lang = langOf(locale);
  const t = (term: Term) => L(term, lang);
  const names = T.pillars[lang];
  const cols = [p.pillars.year, p.pillars.month, p.pillars.day, p.pillars.hour] as const;
  const row = (label: string, cells: readonly string[]) => `| ${label} | ${cells.join(' | ')} |`;
  const pillars = [
    `### ${t(T.title)}`,
    '',
    `- ${t(T.born)}: ${p.birth.local.replace('T', ' ').slice(0, 16)} (${p.birth.tz})${p.birth.approximate_time ? ` — ${t(T.approx)}` : ''}`,
    `- ${t(T.gender)}: ${t(p.gender_used === 'male' ? T.male : T.female)}; ${t(p.options.late_zi_next_day ? T.late : T.early)}`,
    ...(p.options.yun_method === 'minute' ? [`- ${t(T.yunMinute)}`] : []),
    ...(p.options.jie_boundary === 'day' ? [`- ${t(T.jieDay)}`] : []),
    ...(p.birth.true_solar_shift_seconds === undefined
      ? []
      : [
          `- ${t(T.solarShift)}: ${p.birth.true_solar_shift_seconds >= 0 ? '+' : '-'}${Math.abs(Math.round(p.birth.true_solar_shift_seconds / 60))} min`,
        ]),
    ...(p.chart_data
      ? [
          `- ${t(T.pack)}: ${p.chart_data.pack ?? '-'} (${p.chart_data.hash}); ${t(T.school)}: ${p.chart_data.school ?? '-'}`,
        ]
      : []),
    '',
    row('', names),
    `|${'---|'.repeat(5)}`,
    row(
      t(T.rowGz),
      cols.map((c) => c.ganzhi),
    ),
    row(
      t(T.rowTg),
      cols.map((c) => tg(c.ten_god_stem, lang)),
    ),
    row(
      t(T.rowHidden),
      cols.map((c) =>
        c.hidden_stems.map((h, i) => `${h}: ${tg(c.ten_gods_hidden[i] ?? '', lang)}`).join('; '),
      ),
    ),
    row(
      t(T.rowEl),
      cols.map((c) => `${el(c.stem_element, lang)}/${el(c.branch_element, lang)}`),
    ),
    ...(cols.every((c) => c.nayin !== undefined)
      ? [
          row(
            t(T.rowNayin),
            cols.map((c) => c.nayin ?? ''),
          ),
        ]
      : []),
    ...(cols.every((c) => c.twelve_stage !== undefined)
      ? [
          row(
            t(T.rowStage),
            cols.map((c) => c.twelve_stage ?? ''),
          ),
        ]
      : []),
  ].join('\n');
  const dayMaster = `- ${t(T.master)}: ${p.day_master.stem} — ${p.day_master.yin_yang === '阳' ? t(T.yang) : t(T.yin)} ${el(p.day_master.element, lang)}`;
  const elements = [
    `- ${t(T.counts)}, ${t(T.visibleC)}: ${counts(p.element_counts.visible, lang)}`,
    `- ${t(T.counts)}, ${t(T.hiddenC)}: ${counts(p.element_counts.with_hidden_stems, lang)}`,
  ].join('\n');
  const s = p.da_yun.start;
  const luck = [
    `### ${t(T.dayun)}`,
    '',
    `- ${p.da_yun.forward ? t(T.forward) : t(T.backward)}; ${t(T.startIn)} ${t(T.after)} ${s.years}${t(T.y)} ${s.months}${t(T.m)} ${s.days}${t(T.d)} ${s.hours}${t(T.h)} (${p.da_yun.start_date}); ${t(T.startAge)} ${p.da_yun.start_age}`,
    '',
    `| ${[T.colCycle, T.colTg, T.colAge, T.colYears].map(t).join(' | ')} |`,
    `|${'---|'.repeat(4)}`,
    ...p.da_yun.cycles.map(
      (c) =>
        `| ${c.ganzhi} | ${tg(c.ten_god_stem, lang)} | ${c.start_age}-${c.end_age} | ${c.start_year}-${c.end_year} |`,
    ),
  ].join('\n');
  const ln = p.liu_nian;
  const cycle = ln.da_yun_index === null ? undefined : p.da_yun.cycles[ln.da_yun_index];
  const yearly = [
    `### ${t(T.liunian)}`,
    '',
    `- ${t(T.readAt)}: ${p.options.as_of}`,
    `- ${ln.year} ${ln.ganzhi}; ${t(T.colTg)}: ${tg(ln.ten_god_stem, lang)}; ${t(T.age)} ${ln.age}; ${
      cycle ? `${t(T.inCycle)} ${cycle.ganzhi}` : t(T.beforeCycle)
    }`,
  ].join('\n');
  return { pillars, dayMaster, elements, luck, yearly };
}

export function renderBaziBody(p: BaziPayload, locale: string): string {
  const v = baziVariables(p, locale);
  return [v.pillars, '', v.dayMaster, v.elements, '', v.luck, '', v.yearly].join('\n');
}

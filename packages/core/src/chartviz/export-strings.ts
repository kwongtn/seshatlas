// The words of an exported chart file (ADR-0071). The server owns them: a client never sends a string that lands in a file.
// English sits next to each scene (`*_STRINGS_EN`); here are Simplified Chinese, the header lines, and Traditional Chinese
// made from the Simplified table with the display converter of ADR-0044 (`toTraditional`, deterministic, browser-safe).
import { toTraditional } from '../i18n/hant.js';
import { BAZI_STRINGS_EN, type BaziStrings } from './bazi.js';
import {
  FENG_SHUI_FACING_STRINGS_EN,
  FENG_SHUI_FACING_STRINGS_ZH_CN,
  type FengShuiFacingStrings,
} from './feng-shui-facing-strings.js';
import {
  FENG_SHUI_HEADER_EN,
  FENG_SHUI_HEADER_ZH_CN,
  FENG_SHUI_STRINGS_EN,
  FENG_SHUI_STRINGS_ZH_CN,
  type FengShuiStrings,
} from './feng-shui-strings.js';
import {
  HEBREW_YEAR_STRINGS_EN,
  HEBREW_YEAR_STRINGS_ZH_CN,
  type HebrewYearStrings,
} from './hebrew-year-strings.js';
import {
  HUMAN_DESIGN_CENTRES_HEADER_EN,
  HUMAN_DESIGN_CENTRES_HEADER_ZH_CN,
  HUMAN_DESIGN_CENTRES_STRINGS_EN,
  HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN,
  type HumanDesignCentresStrings,
} from './human-design-centres-strings.js';
import type { BuiltinKind } from './kinds.js';
import {
  KP_SUBLORDS_HEADER_EN,
  KP_SUBLORDS_HEADER_ZH_CN,
  KP_SUBLORDS_STRINGS_EN,
  KP_SUBLORDS_STRINGS_ZH_CN,
  type KpSublordsStrings,
} from './kp-sublords-strings.js';
import {
  MESOAMERICAN_BIRTH_STRINGS_EN,
  MESOAMERICAN_BIRTH_STRINGS_ZH_CN,
  MESOAMERICAN_HEADER_EN,
  MESOAMERICAN_HEADER_ZH_CN,
  MESOAMERICAN_TW_FIXES,
  type MesoamericanBirthStrings,
} from './mesoamerican-birth-strings.js';
import {
  MESOAMERICAN_CYCLES_STRINGS_EN,
  MESOAMERICAN_CYCLES_STRINGS_ZH_CN,
  type MesoamericanCyclesStrings,
} from './mesoamerican-cycles-strings.js';
import {
  NUMEROLOGY_PINNACLES_STRINGS_EN,
  NUMEROLOGY_PINNACLES_STRINGS_ZH_CN,
  type NumerologyPinnaclesStrings,
} from './numerology-pinnacles-strings.js';
import type { Density } from './scene.js';
import {
  VEDIC_ASHTAKAVARGA_HEADER_EN,
  VEDIC_ASHTAKAVARGA_HEADER_ZH_CN,
  VEDIC_ASHTAKAVARGA_STRINGS_EN,
  VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN,
  type VedicAshtakavargaStrings,
} from './vedic-ashtakavarga-strings.js';
import {
  VEDIC_DASHA_HEADER_EN,
  VEDIC_DASHA_HEADER_ZH_CN,
  VEDIC_DASHA_STRINGS_EN,
  VEDIC_DASHA_STRINGS_ZH_CN,
  type VedicDashaStrings,
} from './vedic-dasha-strings.js';
import {
  VEDIC_NAKSHATRA_HEADER_EN,
  VEDIC_NAKSHATRA_HEADER_ZH_CN,
  VEDIC_NAKSHATRA_STRINGS_EN,
  VEDIC_NAKSHATRA_STRINGS_ZH_CN,
  type VedicNakshatraStrings,
} from './vedic-nakshatra-strings.js';
import {
  VEDIC_HEADER_EN,
  VEDIC_HEADER_ZH_CN,
  VEDIC_STRINGS_EN,
  VEDIC_STRINGS_ZH_CN,
  type VedicStrings,
} from './vedic-square-strings.js';
import { WESTERN_STRINGS_EN, type WesternStrings } from './western.js';
import {
  WESTERN_COUNTS_HEADER_EN,
  WESTERN_COUNTS_HEADER_ZH_CN,
  WESTERN_COUNTS_STRINGS_EN,
  WESTERN_COUNTS_STRINGS_ZH_CN,
  type WesternCountsStrings,
} from './western-counts-strings.js';
import type { WesternLayer } from './western-layers.js';
import { ZIWEI_STRINGS_EN, type ZiweiStrings } from './ziwei.js';

export type ExportLanguage = 'zh-CN' | 'zh-TW' | 'en';
/** The pictures a file can be: the rows of the registry (`kinds.ts`), so the header names below must name each of them. */
export type ExportKind = BuiltinKind;

/** The visible header lines above a picture. `{name}` holes are filled by the caller. */
export type ExportHeaderStrings = {
  /** The chart type, the first header line. */
  kinds: Readonly<Record<ExportKind, string>>;
  asOf: string;
  /** With a label: `{kind}`, `{label}`. */
  labelled: string;
  density: string;
  densities: Readonly<Record<Density, string>>;
  layers: string;
  layerNames: Readonly<Record<WesternLayer, string>>;
  period: string;
  layout: string;
  layouts: Readonly<Record<'horizontal' | 'vertical', string>>;
  gods: string;
  flying: string;
  /** `{palace}`: the palace (1 to 12, counted from 寅) the 飞化 lines start from. */
  flyingFrom: string;
  order: string;
  orders: Readonly<Record<'ltr' | 'rtl', string>>;
  on: string;
  off: string;
  /** `{when}`: the birth date, and the time when it is known and may leave. */
  born: string;
  /** `{place}`: the name of the birth place, only where it may leave. */
  place: string;
  /** A line under the header when the birth time is only approximate: the picture shows hour-dependent parts as if exact (review P1). */
  approx: string;
  /** The same line for the Vedic squares: the Ascendant and the houses, not the double hour (a 紫微 word). Picked by kind. */
  approxVedic: string;
  /** The same line for the Feng Shui pictures: the year read, not the double hour. Picked by kind. The Mesoamerican picture has none: it reads the civil date only, so the birth time never changes it. */
  approxFengShui: string;
  /** The same line for the Vedic dasha picture: the balance at birth and the dates of the periods, not the Ascendant. Picked by kind. The numerology pictures have none: the date of birth alone makes them. */
  approxDasha: string;
  /** The same for the Vedic nakshatra picture: the nakshatra and pada of the Moon. Picked by kind. */
  approxNakshatra: string;
  /** The KP sub lord picture: the longitudes, the lords and the cusps (a sub part is a few minutes of arc wide). Picked by kind. */
  approxKp: string;
  /** The Hebrew year picture: said only when the date turns at sunset (the payload's `options.day_begins` is `sunset`); under the midnight rule the time of birth changes nothing it draws. */
  approxHebrew: string;
  /** The Human Design centres picture: the defined centres and channels come from the Moon and the design moment, which the birth time moves. Picked by kind. */
  approxHumanDesign: string;
  /** The line under the header of the Mesoamerican picture that says which count its second panel uses (the label of the Dreamspell panel). */
  dreamspell: string;
  /** The Feng Shui options: which end of the compass is at the top, and which plate the plate picture shows. */
  orientation: string;
  orientations: Readonly<Record<'south_up' | 'north_up', string>>;
  plate: string;
  plates: Readonly<Record<'natal' | 'annual' | 'monthly', string>>;
  /** Between the items of one header line, and between a label and its value. */
  sep: string;
  colon: string;
};

/** Everything an export needs in one language. */
export type ExportStrings = {
  western: Required<WesternStrings>;
  ziwei: ZiweiStrings;
  bazi: BaziStrings;
  /** The North and South Indian squares of the Vedic chart (MM.5f). */
  vedic: VedicStrings;
  /** The Mesoamerican birth picture (MM.D): the traditional page and the Dreamspell panel. */
  mesoamerican: MesoamericanBirthStrings;
  /** The Eight Mansions compass and the Flying Stars plate (MM.D). */
  fengshui: FengShuiStrings;
  /** The Vedic dasha periods (MM.D wave 2). */
  vedicDasha: VedicDashaStrings;
  /** The numerology pinnacles and challenges (MM.D wave 2). */
  numerologyPinnacles: NumerologyPinnaclesStrings;
  /** The Vedic nakshatra ring (MM.D wave 2). */
  vedicNakshatra: VedicNakshatraStrings;
  /** The Hebrew year ring and Omer grid (MM.D wave 2). */
  hebrewYear: HebrewYearStrings;
  /** The Vedic Ashtakavarga points (MM.D wave 3). */
  vedicAshtakavarga: VedicAshtakavargaStrings;
  /** The Western element and modality counts (MM.D wave 3). */
  westernCounts: WesternCountsStrings;
  /** The KP sub lords (MM.D wave 3). */
  kpSublords: KpSublordsStrings;
  /** The Feng Shui facing ring of the 24 mountains (MM.D wave 3). */
  fengShuiFacing: FengShuiFacingStrings;
  /** The Mesoamerican cycles: the Tzolk'in table, the Haab ring and the Calendar Round (MM.D wave 3). */
  mesoamericanCycles: MesoamericanCyclesStrings;
  /** The Human Design centres and channels on a ring (MM.D wave 4). */
  humanDesignCentres: HumanDesignCentresStrings;
  header: ExportHeaderStrings;
};

const HEADER_EN: ExportHeaderStrings = {
  kinds: {
    western: 'Western natal chart',
    ziwei: 'Zi Wei Dou Shu chart',
    'bazi-pillars': 'Four Pillars (BaZi) chart',
    'bazi-sky': 'Sky at birth (BaZi ring)',
    ...VEDIC_HEADER_EN.kinds,
    ...MESOAMERICAN_HEADER_EN.kinds,
    ...FENG_SHUI_HEADER_EN.kinds,
    ...VEDIC_DASHA_HEADER_EN.kinds,
    'numerology-pinnacles': NUMEROLOGY_PINNACLES_STRINGS_EN.title,
    ...VEDIC_NAKSHATRA_HEADER_EN.kinds,
    'hebrew-year': HEBREW_YEAR_STRINGS_EN.title,
    ...VEDIC_ASHTAKAVARGA_HEADER_EN.kinds,
    ...WESTERN_COUNTS_HEADER_EN.kinds,
    ...KP_SUBLORDS_HEADER_EN.kinds,
    'fengshui-facing': FENG_SHUI_FACING_STRINGS_EN.title,
    'mesoamerican-cycles': MESOAMERICAN_CYCLES_STRINGS_EN.title,
    ...HUMAN_DESIGN_CENTRES_HEADER_EN.kinds,
  },
  asOf: 'As of {date}',
  labelled: '{kind}: {label}',
  density: 'Detail',
  densities: { glyphs: 'symbols', labelled: 'names', full: 'full' },
  layers: 'Layers',
  layerNames: {
    signs: 'signs',
    houses: 'houses',
    angles: 'angles',
    'aspects-major': 'major aspects',
    'aspects-minor': 'minor aspects',
    degrees: 'degrees',
    retrograde: 'retrograde marks',
    'aspect-grid': 'aspect grid',
    transit: 'transits',
  },
  period: 'Period',
  layout: 'Star names',
  layouts: { horizontal: 'horizontal', vertical: 'vertical' },
  gods: 'Gods (神煞)',
  flying: 'Flying 四化 (飞化)',
  flyingFrom: 'from palace {palace}',
  order: 'Order',
  orders: { ltr: 'year first', rtl: 'hour first' },
  on: 'on',
  off: 'off',
  born: 'Born {when}',
  place: 'Birth place: {place}',
  approx: 'Birth time approximate: the double hour and what depends on it may be wrong.',
  approxVedic: VEDIC_HEADER_EN.approxVedic,
  approxFengShui: FENG_SHUI_HEADER_EN.approxFengShui,
  approxDasha: VEDIC_DASHA_HEADER_EN.approxDasha,
  approxNakshatra: VEDIC_NAKSHATRA_HEADER_EN.approxNakshatra,
  approxHebrew: 'Birth time approximate: a date that turns at sunset may be wrong.',
  approxKp: KP_SUBLORDS_HEADER_EN.approxKp,
  approxHumanDesign: HUMAN_DESIGN_CENTRES_HEADER_EN.approxHumanDesign,
  dreamspell: MESOAMERICAN_HEADER_EN.dreamspell,
  orientation: FENG_SHUI_HEADER_EN.orientation,
  orientations: FENG_SHUI_HEADER_EN.orientations,
  plate: FENG_SHUI_HEADER_EN.plate,
  plates: FENG_SHUI_HEADER_EN.plates,
  sep: '; ',
  colon: ': ',
};

const HEADER_ZH_CN: ExportHeaderStrings = {
  kinds: {
    western: '西方本命星盘',
    ziwei: '紫微斗数命盘',
    'bazi-pillars': '八字命盘',
    'bazi-sky': '出生时的天象（八字天体图）',
    ...VEDIC_HEADER_ZH_CN.kinds,
    ...MESOAMERICAN_HEADER_ZH_CN.kinds,
    ...FENG_SHUI_HEADER_ZH_CN.kinds,
    ...VEDIC_DASHA_HEADER_ZH_CN.kinds,
    'numerology-pinnacles': NUMEROLOGY_PINNACLES_STRINGS_ZH_CN.title,
    ...VEDIC_NAKSHATRA_HEADER_ZH_CN.kinds,
    'hebrew-year': HEBREW_YEAR_STRINGS_ZH_CN.title,
    ...VEDIC_ASHTAKAVARGA_HEADER_ZH_CN.kinds,
    ...WESTERN_COUNTS_HEADER_ZH_CN.kinds,
    ...KP_SUBLORDS_HEADER_ZH_CN.kinds,
    'fengshui-facing': FENG_SHUI_FACING_STRINGS_ZH_CN.title,
    'mesoamerican-cycles': MESOAMERICAN_CYCLES_STRINGS_ZH_CN.title,
    ...HUMAN_DESIGN_CENTRES_HEADER_ZH_CN.kinds,
  },
  asOf: '推算日期 {date}',
  labelled: '{kind}：{label}',
  density: '详略',
  densities: { glyphs: '只有符号', labelled: '含名称', full: '完整' },
  layers: '图层',
  layerNames: {
    signs: '星座',
    houses: '宫位和编号',
    angles: '四轴',
    'aspects-major': '主要相位',
    'aspects-minor': '次要相位',
    degrees: '度数',
    retrograde: '逆行标记',
    'aspect-grid': '相位网格',
    transit: '行运',
  },
  period: '运限',
  layout: '星名',
  layouts: { horizontal: '横排', vertical: '竖排' },
  gods: '神煞',
  flying: '飞化',
  flyingFrom: '自第 {palace} 宫',
  order: '顺序',
  orders: { ltr: '年柱在先', rtl: '时柱在先' },
  on: '开',
  off: '关',
  born: '出生 {when}',
  place: '出生地：{place}',
  approx: '出生时间是大约值：时辰及相关内容可能不准。',
  approxVedic: VEDIC_HEADER_ZH_CN.approxVedic,
  approxFengShui: FENG_SHUI_HEADER_ZH_CN.approxFengShui,
  approxDasha: VEDIC_DASHA_HEADER_ZH_CN.approxDasha,
  approxNakshatra: VEDIC_NAKSHATRA_HEADER_ZH_CN.approxNakshatra,
  approxHebrew: '出生时间是大约值：以日落起算的日期可能不准。',
  approxKp: KP_SUBLORDS_HEADER_ZH_CN.approxKp,
  approxHumanDesign: HUMAN_DESIGN_CENTRES_HEADER_ZH_CN.approxHumanDesign,
  dreamspell: MESOAMERICAN_HEADER_ZH_CN.dreamspell,
  orientation: FENG_SHUI_HEADER_ZH_CN.orientation,
  orientations: FENG_SHUI_HEADER_ZH_CN.orientations,
  plate: FENG_SHUI_HEADER_ZH_CN.plate,
  plates: FENG_SHUI_HEADER_ZH_CN.plates,
  sep: '；',
  colon: '：',
};

const WESTERN_ZH_CN: Required<WesternStrings> = {
  title: '本命星盘图',
  desc: '本命星盘图：十二星座、行星和各点所在的位置，以及它们之间的相位线。',
  asc: '上升',
  mc: '天顶',
  retrograde: '逆',
  signs: {
    aries: '白羊',
    taurus: '金牛',
    gemini: '双子',
    cancer: '巨蟹',
    leo: '狮子',
    virgo: '处女',
    libra: '天秤',
    scorpio: '天蝎',
    sagittarius: '射手',
    capricorn: '摩羯',
    aquarius: '水瓶',
    pisces: '双鱼',
  },
  // A file has no tables below it, so the descriptions do not point at any.
  facts: '西方本命星盘，{houses}，{zodiac}，{bodies} 个天体，{aspects} 条相位。',
  housesWith: '{system}宫位',
  housesNone: '无宫位',
  systems: {
    placidus: '普拉西德制',
    koch: '科赫制',
    'whole-sign': '整宫制',
    equal: '等宫制',
    porphyry: '波菲利制',
    regiomontanus: '雷格蒙塔努斯制',
    campanus: '坎帕努斯制',
    topocentric: '站心制',
  },
  zodiac: { tropical: '回归黄道', sidereal: '恒星黄道' },
  noPlace: '出生地点不属于这张图。',
  transitCaption: '行运 {date}',
  transitDesc: '外圈显示 {date} 的行运天体，与本命盘有 {count} 条相位。',
  gridTitle: '相位网格',
  gridDesc: '相位网格：{bodies} 个天体，{aspects} 条相位。',
  aspectLine: '{a} {aspect} {b}，容许度 {orb}°',
};

const ZIWEI_ZH_CN: ZiweiStrings = {
  title: '紫微斗数命盘',
  desc: '紫微斗数命盘：十二宫及其星曜，中央为命盘摘要；禄、权、科、忌分别标示化禄、化权、化科、化忌。',
  note: '这是计算，不是解读。',
  sep: '、',
  soulMark: '命宫',
  bodyMark: '身宫',
  originalMark: '来因',
  soul: '命主',
  bodyStar: '身主',
  fiveElements: '五行局',
  yinYangGender: '阴阳男女',
  lunar: '农历',
  solar: '公历',
  time: '时辰',
  ganzhi: '干支',
  options: '所用选项',
  yin: '阴',
  yang: '阳',
  male: '男',
  female: '女',
  yes: '开',
  no: '关',
  none: '–',
  pack: '排盘资料包',
  school: '流派',
  builtIn: '内置',
  optionLabels: {
    fix_leap: '闰月处理',
    algorithm: '安星流派',
    true_solar_time: '真太阳时',
    language: '星曜与宫位名称的语言',
    year_divide: '出生年的分界',
    horoscope_divide: '运限年份的分界',
    age_divide: '虚岁何时增加',
    late_zi_next_day: '晚子时算次日',
    gender_other_as: '性别为“其他”时计算的盘',
  },
  periods: {
    natal: '本命',
    decadal: '大限',
    age: '小限',
    yearly: '流年',
    monthly: '流月',
    daily: '流日',
    hourly: '流时',
  },
  mutagen: { lu: '禄', quan: '权', ke: '科', ji: '忌' },
  mutagenName: { lu: '化禄', quan: '化权', ke: '化科', ji: '化忌' },
};

const ZIWEI_OPTIONS_EN: Readonly<Record<string, string>> = {
  fix_leap: 'Leap months',
  algorithm: 'Star placement',
  true_solar_time: 'True solar time',
  language: 'Name language',
  year_divide: 'Birth year turns',
  horoscope_divide: 'Period year turns',
  age_divide: 'Nominal age',
  late_zi_next_day: 'Late 子 is next day',
  gender_other_as: 'Chart for "other"',
};

const BAZI_ZH_CN: BaziStrings = {
  title: '八字命盘',
  desc: '八字命盘：年柱、月柱、日柱、时柱及其十神与藏干，十步大运和五行统计。',
  skyTitle: '出生时的天象（八字天体图）',
  skyDesc: '出生时的天象：太阳、月亮和五颗行星，位于十二月支与二十四节气的环上，上为南。',
  note: '这是计算，不是解读。',
  sep: '、',
  positions: { year: '年柱', month: '月柱', day: '日柱', hour: '时柱' },
  rowTenGod: '十神',
  rowStem: '天干',
  rowBranch: '地支',
  rowHidden: '藏干',
  rowNayin: '纳音',
  rowStage: '十二长生',
  luck: '大运',
  forward: '顺行',
  backward: '逆行',
  startAge: '起运虚岁',
  age: '虚岁',
  current: '当前',
  elements: '五行：八字个数（含藏干）',
  trueSolar: '使用真太阳时。',
  lateZi: '晚子时算次日。',
  jieDay: '换月按“节”所在的日子。',
  yunMinute: '起运精确到分钟。',
  sunLine: '{sun}：{branch}月，{from}至{to}',
  sidereal: '恒星黄道已换算为回归黄道（岁差 {degrees}°）',
  differs: '太阳在{sector}月；月柱为{pillar}。',
};

/** The converter reads 丑 as 醜 and 藏干 as 藏幹; in these tables they are the earthly branch and the hidden stems. The Mesoamerican calendar names follow the web catalog (曆, 克). */
const FIXES: readonly (readonly [string, string])[] = [
  ['醜', '丑'],
  ['藏幹', '藏干'],
  ...MESOAMERICAN_TW_FIXES,
  // The dasha picture's 周期 (週 is outside the outlined set) and the numerology tab's own Traditional wording of 请添加出生日期.
  ['週期', '周期'],
  ['請添加出生日期', '請新增出生日期'],
];
const traditional = (s: string) =>
  FIXES.reduce((t, [a, b]) => t.replaceAll(a, b), toTraditional(s));

/** Every string in `value` (any depth) converted; numbers, booleans and keys stay as they are. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return traditional(value) as T;
  if (Array.isArray(value)) return value.map(convert) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}

const EN: ExportStrings = {
  western: {
    ...WESTERN_STRINGS_EN,
    facts: 'Western natal wheel, {houses}, {zodiac}, {bodies} bodies, {aspects} aspects.',
    gridDesc: 'Aspect grid: {bodies} bodies, {aspects} aspects.',
  },
  ziwei: { ...ZIWEI_STRINGS_EN, optionLabels: ZIWEI_OPTIONS_EN },
  bazi: BAZI_STRINGS_EN,
  vedic: VEDIC_STRINGS_EN,
  mesoamerican: MESOAMERICAN_BIRTH_STRINGS_EN,
  fengshui: FENG_SHUI_STRINGS_EN,
  vedicDasha: VEDIC_DASHA_STRINGS_EN,
  numerologyPinnacles: NUMEROLOGY_PINNACLES_STRINGS_EN,
  vedicNakshatra: VEDIC_NAKSHATRA_STRINGS_EN,
  hebrewYear: HEBREW_YEAR_STRINGS_EN,
  vedicAshtakavarga: VEDIC_ASHTAKAVARGA_STRINGS_EN,
  westernCounts: WESTERN_COUNTS_STRINGS_EN,
  kpSublords: KP_SUBLORDS_STRINGS_EN,
  fengShuiFacing: FENG_SHUI_FACING_STRINGS_EN,
  mesoamericanCycles: MESOAMERICAN_CYCLES_STRINGS_EN,
  humanDesignCentres: HUMAN_DESIGN_CENTRES_STRINGS_EN,
  header: HEADER_EN,
};
const ZH_CN: ExportStrings = {
  western: WESTERN_ZH_CN,
  ziwei: ZIWEI_ZH_CN,
  bazi: BAZI_ZH_CN,
  vedic: VEDIC_STRINGS_ZH_CN,
  mesoamerican: MESOAMERICAN_BIRTH_STRINGS_ZH_CN,
  fengshui: FENG_SHUI_STRINGS_ZH_CN,
  vedicDasha: VEDIC_DASHA_STRINGS_ZH_CN,
  numerologyPinnacles: NUMEROLOGY_PINNACLES_STRINGS_ZH_CN,
  vedicNakshatra: VEDIC_NAKSHATRA_STRINGS_ZH_CN,
  hebrewYear: HEBREW_YEAR_STRINGS_ZH_CN,
  vedicAshtakavarga: VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN,
  westernCounts: WESTERN_COUNTS_STRINGS_ZH_CN,
  kpSublords: KP_SUBLORDS_STRINGS_ZH_CN,
  fengShuiFacing: FENG_SHUI_FACING_STRINGS_ZH_CN,
  mesoamericanCycles: MESOAMERICAN_CYCLES_STRINGS_ZH_CN,
  humanDesignCentres: HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN,
  header: HEADER_ZH_CN,
};
// shortcut: Traditional Chinese is the Simplified table put through the display converter (ADR-0044), not hand-set;
// the owner may replace any word here by writing a ZH_TW table of its own.
const ZH_TW: ExportStrings = convert(ZH_CN);

/** The words of a file in `language`. The tables are shared and must not be changed by the caller. */
export const exportStrings = (language: ExportLanguage): ExportStrings =>
  language === 'zh-TW' ? ZH_TW : language === 'zh-CN' ? ZH_CN : EN;

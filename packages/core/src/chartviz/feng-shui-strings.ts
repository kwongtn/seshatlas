// The words of the Feng Shui pictures, the Eight Mansions compass and the Flying Stars plate (MM.D slices F-1 and F-2,
// docs/handoffs/mm-diagrams-status.md 3.2). Names and numbers only (P2): nothing here says what a direction, a mansion, a trigram, a
// star, a palace, a period or a year means, no word grades anything, and no name carries a gloss (the names themselves come from the
// payload's `labels`, never from this file). English and Simplified Chinese are plain tables; Traditional Chinese is the Simplified
// one put through the display converter exactly as `vedic-square-strings.ts` does it (ADR-0044). Every Chinese word is a candidate
// for a native reader (docs/WORDING-REVIEW.md). The rule of the web tab's catalog applies here too: the refused words of
// `apps/web/src/lib/charts/feng-shui-words.test.ts` (and none of the two characters the Chinese lint refuses).
import { toTraditional } from '../i18n/hant.js';
import type { Compass } from '../providers/chart-data-feng-shui.js';

/** The two picture kinds of the Feng Shui provider (the 八字 pattern: one provider, two kinds). */
export type FengShuiKind = 'fengshui-mansions' | 'fengshui-plate';

/** The words a Feng Shui scene needs. No replaceable words at first (the family `cycles` has none). */
export type FengShuiStrings = {
  /** The scene titles; the redacted label, when there is one, follows. */
  mansionsTitle: string;
  plateTitle: string;
  annualTitle: string;
  monthlyTitle: string;
  /** The first words of the description. A description holds no number but the Kua number of the mansions. */
  mansionsDesc: string;
  mansionsDescGlyphs: string;
  plateDesc: string;
  annualDesc: string;
  monthlyDesc: string;
  /** The orientation line, and the same words inside the description: which end of the compass is at the top. */
  southUp: string;
  northUp: string;
  /** The drawing choice of the plate, said under it: where the mountain, the water and the base star stand in a cell. */
  corners: string;
  /** What a cell of an annual or a monthly plate holds. */
  oneStar: string;
  /** The compass letters, and the word for the middle palace. */
  compass: Readonly<Record<Compass | 'centre', string>>;
  kua: string;
  yearRead: string;
  yearFrom: string;
  rawNumber: string;
  boundary: Readonly<Record<'lichun' | 'lunar_new_year', string>>;
  /** The words of a cell's title (`SE, base 8, mountain 4, water 5`): the columns of the table twin. */
  base: string;
  mountain: string;
  water: string;
  star: string;
  facing: string;
  sitting: string;
  period: string;
  forward: string;
  reverse: string;
  mountainPlate: string;
  waterPlate: string;
  annualLine: string;
  monthlyLine: string;
  year: string;
  branch: string;
  taiSui: string;
  /** The name of the fifth star, written in the cell that holds it (the payload's labels hold the names of the centre stars only). */
  star5: string;
  /** The typed states: the plate asked for is not in this chart, so the natal plate is drawn and says so. */
  annualMissing: string;
  monthlyMissing: string;
  /** Punctuation of the language. */
  colon: string;
  semi: string;
  comma: string;
  /** The full stop that ends a sentence. */
  stop: string;
};

export const FENG_SHUI_STRINGS_EN: FengShuiStrings = {
  mansionsTitle: 'Feng Shui, Eight Mansions by direction',
  plateTitle: 'Feng Shui, Flying Stars plate',
  annualTitle: 'Feng Shui, annual stars plate',
  monthlyTitle: 'Feng Shui, monthly stars plate',
  mansionsDesc:
    'Feng Shui Eight Mansions: eight compass sectors, each with the name of one mansion, and the Kua number, the trigram and the group in the centre.',
  mansionsDescGlyphs:
    'Feng Shui Eight Mansions: eight compass sectors, each with the name of one mansion, and the Kua number in the centre.',
  plateDesc:
    'Feng Shui Flying Stars plate: the nine palaces of the Lo Shu square, each with the base star in the centre, the mountain star at the upper left and the water star at the upper right.',
  annualDesc:
    'Feng Shui annual stars plate: the nine palaces of the Lo Shu square, each with one star, and the palaces of star 5, Tai Sui and the Three Killings named.',
  monthlyDesc:
    'Feng Shui monthly stars plate: the nine palaces of the Lo Shu square, each with one star.',
  southUp: 'South at the top',
  northUp: 'North at the top',
  corners: 'Mountain star upper left, water star upper right, base star in the centre.',
  oneStar: 'One star of the plate in each cell.',
  compass: {
    N: 'N',
    NE: 'NE',
    E: 'E',
    SE: 'SE',
    S: 'S',
    SW: 'SW',
    W: 'W',
    NW: 'NW',
    centre: 'centre',
  },
  kua: 'Kua',
  yearRead: 'Year read',
  yearFrom: 'Year read from',
  rawNumber: 'Raw number',
  boundary: { lichun: '立春', lunar_new_year: 'lunar new year' },
  base: 'base',
  mountain: 'mountain',
  water: 'water',
  star: 'star',
  facing: 'Facing',
  sitting: 'Sitting',
  period: 'Period',
  forward: 'forward',
  reverse: 'reverse',
  mountainPlate: 'Mountain plate',
  waterPlate: 'Water plate',
  annualLine: 'Annual plate, year',
  monthlyLine: 'Monthly plate, month number',
  year: 'Year',
  branch: 'branch',
  taiSui: 'Tai Sui',
  star5: 'Star 5',
  annualMissing: 'The annual plate is not in this chart.',
  monthlyMissing: 'The monthly plate is not in this chart.',
  colon: ': ',
  semi: '; ',
  comma: ', ',
  stop: '.',
};

export const FENG_SHUI_STRINGS_ZH_CN: FengShuiStrings = {
  mansionsTitle: '风水八宅方位图',
  plateTitle: '风水飞星盘',
  annualTitle: '风水流年星盘',
  monthlyTitle: '风水流月星盘',
  mansionsDesc: '风水八宅：八个方位各标出一个八宅名称，中央标出命卦数、卦和组。',
  mansionsDescGlyphs: '风水八宅：八个方位各标出一个八宅名称，中央标出命卦数。',
  plateDesc: '风水飞星盘：洛书九宫，每宫中央为基盘星，左上为山盘星，右上为水盘星。',
  annualDesc: '风水流年星盘：洛书九宫，每宫一颗星，并标出五、太岁和三煞所在的宫。',
  monthlyDesc: '风水流月星盘：洛书九宫，每宫一颗星。',
  southUp: '南在上',
  northUp: '北在上',
  corners: '左上为山盘星，右上为水盘星，中央为基盘星。',
  oneStar: '每格一颗该盘的星。',
  compass: {
    N: '北',
    NE: '东北',
    E: '东',
    SE: '东南',
    S: '南',
    SW: '西南',
    W: '西',
    NW: '西北',
    centre: '中',
  },
  kua: '命卦',
  yearRead: '所读年份',
  yearFrom: '年份起算',
  rawNumber: '原始数',
  boundary: { lichun: '立春', lunar_new_year: '农历正月初一' },
  base: '基盘',
  mountain: '山',
  water: '水',
  star: '星',
  facing: '向',
  sitting: '坐',
  period: '运',
  forward: '顺飞',
  reverse: '逆飞',
  mountainPlate: '山盘',
  waterPlate: '水盘',
  annualLine: '流年盘，年份',
  monthlyLine: '流月盘，第几月',
  year: '年份',
  branch: '支',
  taiSui: '太岁',
  star5: '五黄',
  annualMissing: '此盘不含流年盘。',
  monthlyMissing: '此盘不含流月盘。',
  colon: '：',
  semi: '；',
  comma: '，',
  stop: '。',
};

/** The header lines a Feng Shui file adds to the export header strings: the chart type of each kind, the approximate-time sentence (the shared one says "double hour", a 紫微 word) and the words of the two options. */
export type FengShuiHeaderStrings = {
  kinds: Readonly<Record<FengShuiKind, string>>;
  approxFengShui: string;
  /** The option `orientation` (both kinds) and its two values. */
  orientation: string;
  orientations: Readonly<Record<'south_up' | 'north_up', string>>;
  /** The option `plate` (the plate only) and its three values. */
  plate: string;
  plates: Readonly<Record<'natal' | 'annual' | 'monthly', string>>;
};

export const FENG_SHUI_HEADER_EN: FengShuiHeaderStrings = {
  kinds: {
    'fengshui-mansions': FENG_SHUI_STRINGS_EN.mansionsTitle,
    'fengshui-plate': FENG_SHUI_STRINGS_EN.plateTitle,
  },
  approxFengShui: 'The birth time is approximate: the year read may be wrong.',
  orientation: 'Orientation',
  orientations: { south_up: FENG_SHUI_STRINGS_EN.southUp, north_up: FENG_SHUI_STRINGS_EN.northUp },
  plate: 'Plate',
  plates: { natal: 'flying stars', annual: 'annual', monthly: 'monthly' },
};

export const FENG_SHUI_HEADER_ZH_CN: FengShuiHeaderStrings = {
  kinds: {
    'fengshui-mansions': FENG_SHUI_STRINGS_ZH_CN.mansionsTitle,
    'fengshui-plate': FENG_SHUI_STRINGS_ZH_CN.plateTitle,
  },
  approxFengShui: '出生时间为大约值：所读年份可能有误。',
  orientation: '朝向',
  orientations: {
    south_up: FENG_SHUI_STRINGS_ZH_CN.southUp,
    north_up: FENG_SHUI_STRINGS_ZH_CN.northUp,
  },
  plate: '星盘',
  plates: { natal: '飞星', annual: '流年', monthly: '流月' },
};

// The same converter as `vedic-square-strings.ts` (copied, that file is not edited here): the Simplified table through
// `toTraditional`, deterministic and browser-safe.
const FIXES: readonly (readonly [string, string])[] = [
  ['醜', '丑'],
  ['藏幹', '藏干'],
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

export const FENG_SHUI_STRINGS_ZH_TW: FengShuiStrings = convert(FENG_SHUI_STRINGS_ZH_CN);
export const FENG_SHUI_HEADER_ZH_TW: FengShuiHeaderStrings = convert(FENG_SHUI_HEADER_ZH_CN);

/** The scene words and the header words of a file in `language`. */
export function fengShuiWords(language: 'en' | 'zh-CN' | 'zh-TW'): {
  scene: FengShuiStrings;
  header: FengShuiHeaderStrings;
} {
  return language === 'zh-TW'
    ? { scene: FENG_SHUI_STRINGS_ZH_TW, header: FENG_SHUI_HEADER_ZH_TW }
    : language === 'zh-CN'
      ? { scene: FENG_SHUI_STRINGS_ZH_CN, header: FENG_SHUI_HEADER_ZH_CN }
      : { scene: FENG_SHUI_STRINGS_EN, header: FENG_SHUI_HEADER_EN };
}

// The words of the North and South Indian square pictures of the Vedic chart (MM.5f, docs/handoffs/mm-5f-status.md section 6.1).
// Names and numbers only (P2): nothing here says what a sign, a house, a graha or a mark means. English and Simplified Chinese are
// plain tables; Traditional Chinese is the Simplified one put through the display converter exactly as `export-strings.ts` does it
// (ADR-0044). Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md). Each graha abbreviation is ONE Chinese
// character: 睺 (罗睺) is outside the outlined-text set, 罗 and 计 are inside it.
import { toTraditional } from '../i18n/hant.js';
import type { VedicGraha } from '../providers/chart-data-vedic.js';

/** The two picture kinds of the Vedic provider (the 八字 pattern: one provider, two kinds). */
export type VedicSquareKind = 'vedic-north' | 'vedic-south';

/** The words a square scene needs. `asc`, `retrograde` and `graha.<id>` are the ones a style pack may replace (`vedic.asc`, `vedic.retrograde`, `vedic.graha.<id>`). */
export type VedicStrings = {
  /** The scene titles; the redacted label, when there is one, follows. */
  northTitle: string;
  southTitle: string;
  /** The first words of the description, picked by what is drawn: the sign numerals show from the density `labelled` up. */
  northDesc: string;
  northDescPlain: string;
  /** With the Ascendant marked, and without it (no mark: a place-free chart, or the density `glyphs`). */
  southDesc: string;
  southDescNoAsc: string;
  asc: string;
  /** The retrograde mark (the letter R). */
  retrograde: string;
  /** The nine abbreviations. */
  graha: Readonly<Record<VedicGraha, string>>;
  /** The visible line under a North picture when the houses of the chart are the equal ones. A file has no table, so it points at none. */
  bySign: string;
  /** The word before the division's number in the line under a divisional chart (`Division D9, Navamsa`; V-3). */
  division: string;
};

export const VEDIC_STRINGS_EN: VedicStrings = {
  northTitle: 'Vedic chart, North Indian layout',
  southTitle: 'Vedic chart, South Indian layout',
  northDesc:
    'North Indian chart: the twelve houses, each with the number of its sign and the grahas in it.',
  northDescPlain: 'North Indian chart: the twelve houses, each with the grahas in it.',
  southDesc:
    'South Indian chart: the twelve signs in fixed boxes, with the grahas in each and the Ascendant marked.',
  southDescNoAsc: 'South Indian chart: the twelve signs in fixed boxes, with the grahas in each.',
  asc: 'Asc',
  retrograde: 'R',
  graha: {
    sun: 'Su',
    moon: 'Mo',
    mars: 'Ma',
    mercury: 'Me',
    jupiter: 'Ju',
    venus: 'Ve',
    saturn: 'Sa',
    rahu: 'Ra',
    ketu: 'Ke',
  },
  bySign: 'Drawn by sign: each box is a whole sign, counted from the sign of the Ascendant.',
  division: 'Division',
};

export const VEDIC_STRINGS_ZH_CN: VedicStrings = {
  northTitle: '吠陀命盘，北印度式',
  southTitle: '吠陀命盘，南印度式',
  northDesc: '北印度式命盘：十二个宫位，各宫标出星座序号和位于其中的九曜。',
  northDescPlain: '北印度式命盘：十二个宫位，各宫标出位于其中的九曜。',
  southDesc: '南印度式命盘：十二个星座各占一格，位置不变，格内标出九曜，上升点另有标记。',
  southDescNoAsc: '南印度式命盘：十二个星座各占一格，位置不变，格内标出九曜。',
  asc: '上升',
  retrograde: '逆',
  graha: {
    sun: '日',
    moon: '月',
    mars: '火',
    mercury: '水',
    jupiter: '木',
    venus: '金',
    saturn: '土',
    rahu: '罗',
    ketu: '计',
  },
  bySign: '按星座排布：各格是一个整星座，宫位自上升星座起数。',
  division: '分盘',
};

/** The lines a Vedic file adds to the export header strings: the chart type of each kind and the approximate-time sentence (the shared one says "double hour", a 紫微 word). */
export type VedicHeaderStrings = {
  kinds: Readonly<Record<VedicSquareKind, string>>;
  approxVedic: string;
};

export const VEDIC_HEADER_EN: VedicHeaderStrings = {
  kinds: {
    'vedic-north': VEDIC_STRINGS_EN.northTitle,
    'vedic-south': VEDIC_STRINGS_EN.southTitle,
  },
  approxVedic:
    'Birth time approximate: the Ascendant, the houses and what depends on them may be wrong.',
};

export const VEDIC_HEADER_ZH_CN: VedicHeaderStrings = {
  kinds: {
    'vedic-north': VEDIC_STRINGS_ZH_CN.northTitle,
    'vedic-south': VEDIC_STRINGS_ZH_CN.southTitle,
  },
  approxVedic: '出生时间是大约值：上升点、宫位及相关内容可能不准。',
};

// The same converter as `export-strings.ts` (copied, that file is not edited here): the Simplified table through `toTraditional`,
// deterministic and browser-safe; 丑 and 藏干 are kept as the earthly branch and the hidden stems.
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

export const VEDIC_STRINGS_ZH_TW: VedicStrings = convert(VEDIC_STRINGS_ZH_CN);
export const VEDIC_HEADER_ZH_TW: VedicHeaderStrings = convert(VEDIC_HEADER_ZH_CN);

/** The scene words and the header words of a file in `language`. */
export function vedicWords(language: 'en' | 'zh-CN' | 'zh-TW'): {
  scene: VedicStrings;
  header: VedicHeaderStrings;
} {
  return language === 'zh-TW'
    ? { scene: VEDIC_STRINGS_ZH_TW, header: VEDIC_HEADER_ZH_TW }
    : language === 'zh-CN'
      ? { scene: VEDIC_STRINGS_ZH_CN, header: VEDIC_HEADER_ZH_CN }
      : { scene: VEDIC_STRINGS_EN, header: VEDIC_HEADER_EN };
}

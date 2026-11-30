// The words of the Vedic nakshatra picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.3). Names and numbers only (P2): nothing
// here says what a nakshatra, a pada, a graha or a lord means, and no word names a "birth star". English and Simplified Chinese are plain
// tables; Traditional Chinese is the Simplified one put through the same converter as `vedic-square-strings.ts`. A `{names}` is filled by
// the builder. Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md). `Nakshatra` and `Pada` stay Latin in
// Chinese, as the tab writes them. The nakshatra and lord names are NOT here: they are the payload's `labels` in every language.
// The Chinese avoids the characters the outlined set lacks (checked with `outlineMissing`): 经 针 跨 保 画 绘 and, for the two nodes, 睺 都
// (a Chinese file names Rahu and Ketu in Latin; the abbreviations are the squares' 罗 and 计, which the set has).
import { toTraditional } from '../i18n/hant.js';
import type { VedicGraha } from '../providers/chart-data-vedic.js';
import { VEDIC_STRINGS_EN, VEDIC_STRINGS_ZH_CN } from './vedic-square-strings.js';

/** The words a nakshatra scene needs. `graha.<id>` (the abbreviations) is the one a style pack may replace (`vedic.graha.<id>`). */
export type VedicNakshatraStrings = {
  /** The scene title; the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description, picked by what is drawn: the names show from the density `labelled` up. */
  desc: string;
  descGlyphs: string;
  /** The word in the middle of the ring. */
  caption: string;
  /** Where 0 degrees is and which way the longitude goes: always drawn, the picture is unreadable without it. */
  zero: string;
  /** The width of a part, from the density `labelled`. */
  partSize: string;
  /** The width of a pada, at the density `full`. */
  padaSize: string;
  padaWord: string;
  lordWord: string;
  /** `{names}` are the abbreviations of the grahas the payload has no usable position for. */
  missing: string;
  /** The typed state: the payload holds no list of all 27 names (stored before the round R-5a2). */
  unnamed: string;
  /** The nine abbreviations (the squares'). */
  graha: Readonly<Record<VedicGraha, string>>;
  /** The nine names, for the description and the tooltips. */
  grahaName: Readonly<Record<VedicGraha, string>>;
  comma: string;
  semi: string;
  stop: string;
  colon: string;
};

export const VEDIC_NAKSHATRA_STRINGS_EN: VedicNakshatraStrings = {
  title: 'Vedic nakshatra ring',
  desc: 'Vedic nakshatra ring: the 27 parts of the sidereal zodiac, each with its number and name, and the nine grahas at their longitudes.',
  descGlyphs:
    'Vedic nakshatra ring: the 27 parts of the sidereal zodiac, each with its number, and the nine grahas at their longitudes.',
  caption: 'Nakshatra',
  zero: 'Sidereal longitude: 0 degrees at the top, increasing clockwise',
  partSize: 'Each part spans 13 degrees 20 minutes',
  padaSize: 'Each part holds four padas of 3 degrees 20 minutes',
  padaWord: 'Pada',
  lordWord: 'Lord',
  missing: 'Not placed: {names}',
  unnamed:
    'This chart was stored without the names of the 27 nakshatras, so the ring is not drawn.',
  graha: VEDIC_STRINGS_EN.graha,
  grahaName: {
    sun: 'Sun',
    moon: 'Moon',
    mars: 'Mars',
    mercury: 'Mercury',
    jupiter: 'Jupiter',
    venus: 'Venus',
    saturn: 'Saturn',
    rahu: 'Rahu',
    ketu: 'Ketu',
  },
  comma: ', ',
  semi: '; ',
  stop: '.',
  colon: ': ',
};

export const VEDIC_NAKSHATRA_STRINGS_ZH_CN: VedicNakshatraStrings = {
  title: '吠陀 Nakshatra 环',
  desc: '吠陀 Nakshatra 环：恒星黄道的 27 个部分，各标出序号和名称，并标出九曜所在的位置。',
  descGlyphs: '吠陀 Nakshatra 环：恒星黄道的 27 个部分，各标出序号，并标出九曜所在的位置。',
  caption: 'Nakshatra',
  zero: '恒星黄道：0 度在顶部，按时钟方向增加',
  partSize: '每个部分是 13 度 20 分',
  padaSize: '每个部分含四个 Pada，每个 3 度 20 分',
  padaWord: 'Pada',
  lordWord: '主星',
  missing: '未标出：{names}',
  unnamed: '此命盘没有附带 27 个 Nakshatra 的名称，所以不显示这个环。',
  graha: VEDIC_STRINGS_ZH_CN.graha,
  grahaName: {
    sun: '太阳',
    moon: '月亮',
    mars: '火星',
    mercury: '水星',
    jupiter: '木星',
    venus: '金星',
    saturn: '土星',
    rahu: 'Rahu',
    ketu: 'Ketu',
  },
  comma: '，',
  semi: '；',
  stop: '。',
  colon: '：',
};

/** The lines a nakshatra file adds to the export header strings: the picture's name and the approximate-time sentence. */
export type VedicNakshatraHeaderStrings = {
  kinds: Readonly<Record<'vedic-nakshatra', string>>;
  /** The Moon moves about half a nakshatra in twelve hours, so an approximate time can move its nakshatra and pada. */
  approxNakshatra: string;
};

export const VEDIC_NAKSHATRA_HEADER_EN: VedicNakshatraHeaderStrings = {
  kinds: { 'vedic-nakshatra': VEDIC_NAKSHATRA_STRINGS_EN.title },
  approxNakshatra: 'Birth time approximate: the nakshatra and pada of the Moon may be wrong.',
};

export const VEDIC_NAKSHATRA_HEADER_ZH_CN: VedicNakshatraHeaderStrings = {
  kinds: { 'vedic-nakshatra': VEDIC_NAKSHATRA_STRINGS_ZH_CN.title },
  approxNakshatra: '出生时间是大约值：月亮所在的 Nakshatra 和 Pada 可能不准。',
};

// The same converter as `vedic-square-strings.ts` (copied, that file is not edited here): the Simplified table through `toTraditional`.
const traditional = (s: string) => toTraditional(s);

/** Every string in `value` (any depth) converted; numbers, booleans and keys stay as they are. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return traditional(value) as T;
  if (Array.isArray(value)) return value.map(convert) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}

export const VEDIC_NAKSHATRA_STRINGS_ZH_TW: VedicNakshatraStrings = convert(
  VEDIC_NAKSHATRA_STRINGS_ZH_CN,
);
export const VEDIC_NAKSHATRA_HEADER_ZH_TW: VedicNakshatraHeaderStrings = convert(
  VEDIC_NAKSHATRA_HEADER_ZH_CN,
);

/** The scene words of a file in `language` (any `zh` other than `zh-TW` is Simplified; anything else is English). */
export const vedicNakshatraWords = (language: string): VedicNakshatraStrings =>
  language === 'zh-TW'
    ? VEDIC_NAKSHATRA_STRINGS_ZH_TW
    : language.startsWith('zh')
      ? VEDIC_NAKSHATRA_STRINGS_ZH_CN
      : VEDIC_NAKSHATRA_STRINGS_EN;

/** The header words of a file in `language`. */
export const vedicNakshatraHeaderWords = (language: string): VedicNakshatraHeaderStrings =>
  language === 'zh-TW'
    ? VEDIC_NAKSHATRA_HEADER_ZH_TW
    : language.startsWith('zh')
      ? VEDIC_NAKSHATRA_HEADER_ZH_CN
      : VEDIC_NAKSHATRA_HEADER_EN;

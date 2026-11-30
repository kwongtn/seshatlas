// The words of the Vedic Ashtakavarga picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.3). Names and numbers only (P2): nothing
// here says what a point, a table or a sign means, and no word grades a count. English and Simplified Chinese are plain tables;
// Traditional Chinese is the Simplified one put through the same converter as `vedic-nakshatra-strings.ts`. A `{table}` and an `{id}` are
// filled by the builder. Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md). `Ashtakavarga` stays Latin in
// Chinese, as the tab writes it; the table names are the tab's own words (the graha names, the Ascendant, "Seven added"). The sign names
// are NOT here: they are the payload's `labels.rashi` in every language. The Chinese avoids the characters the outlined set lacks (checked
// with `outlineMissing`): 需 纬 经 导 输 给 件 and so says "要有出生地点" and "不在这张图之内".
import { toTraditional } from '../i18n/hant.js';

/** The tables the picture can show: the seven grahas', the Ascendant's and the seven added (the payload's `sav`). */
export const VEDIC_ASHTAKAVARGA_TABLES = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'lagna',
  'sav',
] as const;
export type VedicAshtakavargaTable = (typeof VEDIC_ASHTAKAVARGA_TABLES)[number];

/** Why the block is not there (SPEC 12.13): the four reasons of a typed state. */
export const VEDIC_ASHTAKAVARGA_REASONS = [
  'location_required',
  'place_withheld',
  'not_in_pack',
  'ephemeris_not_loaded',
] as const;
export type VedicAshtakavargaReason = (typeof VEDIC_ASHTAKAVARGA_REASONS)[number];

/** The words a scene needs. `asc` is the one a style pack may replace (`vedic.asc`). */
export type VedicAshtakavargaStrings = {
  /** The scene title; the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description; `{table}` is the name of the table drawn. */
  desc: string;
  /** The word in the middle, over the name of the table (from the density `labelled`). */
  caption: string;
  asc: string;
  /** A box whose sign has no name in the payload is called `{sign} {n}` in the description and the tooltips. */
  sign: string;
  /** The line at the density `full` that gives the id of the pack's table (`{id}`). */
  packTable: string;
  /** The name of each table drawn. */
  tables: Readonly<Record<VedicAshtakavargaTable, string>>;
  /** The typed states: one sentence each, nothing else is drawn. */
  states: Readonly<Record<VedicAshtakavargaReason, string>>;
  comma: string;
  semi: string;
  stop: string;
  colon: string;
};

export const VEDIC_ASHTAKAVARGA_STRINGS_EN: VedicAshtakavargaStrings = {
  title: 'Vedic Ashtakavarga points',
  desc: 'Vedic Ashtakavarga points, {table}: the twelve signs in fixed boxes, each with its number of points.',
  caption: 'Ashtakavarga',
  asc: 'Asc',
  sign: 'Sign',
  packTable: 'Pack table: {id}',
  tables: {
    sun: 'Sun',
    moon: 'Moon',
    mars: 'Mars',
    mercury: 'Mercury',
    jupiter: 'Jupiter',
    venus: 'Venus',
    saturn: 'Saturn',
    lagna: 'Ascendant',
    sav: 'Seven added',
  },
  states: {
    location_required:
      'The Ashtakavarga is not drawn: it needs the birth place (latitude and longitude).',
    place_withheld: 'The Ashtakavarga is not drawn: the birth place is not part of this export.',
    not_in_pack: 'The Ashtakavarga is not drawn: this pack has no Ashtakavarga table.',
    ephemeris_not_loaded:
      'The Ashtakavarga is not drawn: the positions at the birth instant could not be calculated.',
  },
  comma: ', ',
  semi: '; ',
  stop: '.',
  colon: ': ',
};

export const VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN: VedicAshtakavargaStrings = {
  title: '吠陀 Ashtakavarga 点数',
  desc: '吠陀 Ashtakavarga 点数，{table}：十二个星座各占一格，位置不变，每格标出点数。',
  caption: 'Ashtakavarga',
  asc: '上升',
  sign: '星座',
  packTable: '资料包表：{id}',
  tables: {
    sun: '太阳',
    moon: '月亮',
    mars: '火星',
    mercury: '水星',
    jupiter: '木星',
    venus: '金星',
    saturn: '土星',
    lagna: '上升点',
    sav: '七曜相加',
  },
  states: {
    location_required: '未显示 Ashtakavarga：要有出生地点才能计算。',
    place_withheld: '未显示 Ashtakavarga：出生地点不在这张图之内。',
    not_in_pack: '未显示 Ashtakavarga：此资料包没有 Ashtakavarga 表。',
    ephemeris_not_loaded: '未显示 Ashtakavarga：无法计算出生时刻的行星位置。',
  },
  comma: '，',
  semi: '；',
  stop: '。',
  colon: '：',
};

/** The line a Vedic Ashtakavarga file adds to the export header strings: the picture's name. The approximate-time sentence is the shared Vedic one (it names the Ascendant). */
export type VedicAshtakavargaHeaderStrings = {
  kinds: Readonly<Record<'vedic-ashtakavarga', string>>;
};

export const VEDIC_ASHTAKAVARGA_HEADER_EN: VedicAshtakavargaHeaderStrings = {
  kinds: { 'vedic-ashtakavarga': VEDIC_ASHTAKAVARGA_STRINGS_EN.title },
};

export const VEDIC_ASHTAKAVARGA_HEADER_ZH_CN: VedicAshtakavargaHeaderStrings = {
  kinds: { 'vedic-ashtakavarga': VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN.title },
};

// The same converter as `vedic-nakshatra-strings.ts` (copied, that file is not edited here): the Simplified table through `toTraditional`.
const traditional = (s: string) => toTraditional(s);

/** Every string in `value` (any depth) converted; numbers, booleans and keys stay as they are. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return traditional(value) as T;
  if (Array.isArray(value)) return value.map(convert) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}

export const VEDIC_ASHTAKAVARGA_STRINGS_ZH_TW: VedicAshtakavargaStrings = convert(
  VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN,
);
export const VEDIC_ASHTAKAVARGA_HEADER_ZH_TW: VedicAshtakavargaHeaderStrings = convert(
  VEDIC_ASHTAKAVARGA_HEADER_ZH_CN,
);

/** The scene words of a file in `language` (any `zh` other than `zh-TW` is Simplified; anything else is English). */
export const vedicAshtakavargaWords = (language: string): VedicAshtakavargaStrings =>
  language === 'zh-TW'
    ? VEDIC_ASHTAKAVARGA_STRINGS_ZH_TW
    : language.startsWith('zh')
      ? VEDIC_ASHTAKAVARGA_STRINGS_ZH_CN
      : VEDIC_ASHTAKAVARGA_STRINGS_EN;

/** The header words of a file in `language`. */
export const vedicAshtakavargaHeaderWords = (language: string): VedicAshtakavargaHeaderStrings =>
  language === 'zh-TW'
    ? VEDIC_ASHTAKAVARGA_HEADER_ZH_TW
    : language.startsWith('zh')
      ? VEDIC_ASHTAKAVARGA_HEADER_ZH_CN
      : VEDIC_ASHTAKAVARGA_HEADER_EN;

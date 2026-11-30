// The words of the Western counts picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.6): the natal bodies counted by element
// (rows) and modality (columns). Names and numbers only (P2): nothing here says what an element, a modality or a count means, and no
// word grades a count. The names are the tab's own words (`charts.wc.*` of the web catalogs: Fire, Earth, Air, Water, Cardinal, Fixed,
// Mutable; 火 土 风 水, 本位 固定 变动), the sign names are the wheel's short names (`charts.wheel.sign.*`). English and Simplified Chinese
// are plain tables; Traditional Chinese is the Simplified one put through the same converter as `vedic-ashtakavarga-strings.ts`. Every
// Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md). The outlined character set does not hold 元 素 模 (the tab's
// words 元素 and 模式) or 固 动 (固定 and 变动, two of the modality names) yet: they are the tab's own names and have no synonym here, so
// the set is extended with `corepack pnpm chart:outlines` (checked by `outlineMissing` in the test, which lists them).

import { toTraditional } from '../i18n/hant.js';
import type { ZodiacSign } from '../providers/moon.js';
import type { WesternElement, WesternModality } from './western-counts.js';

/** Why the picture is not drawn although the chart exists (the one typed state): the natal chart could not be computed without a birth time. */
export const WESTERN_COUNTS_REASONS = ['birth_time_unknown'] as const;
export type WesternCountsReason = (typeof WESTERN_COUNTS_REASONS)[number];

/** The words a scene needs. The sign names are the ones a style pack may replace (`western.sign.<id>`). */
export type WesternCountsStrings = {
  /** The scene title; the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description; the twelve cells follow. */
  desc: string;
  /** The visible line over the grid (from the density `labelled`). */
  caption: string;
  /** The words over the rows and over the columns (the density `full`): the tab's group names. */
  elementsAxis: string;
  modalitiesAxis: string;
  elements: Readonly<Record<WesternElement, string>>;
  modalities: Readonly<Record<WesternModality, string>>;
  /** The short names of the twelve signs, as the wheel writes them (from the density `labelled`). */
  signs: Readonly<Record<ZodiacSign, string>>;
  /** The typed state: one sentence, nothing else is drawn. */
  states: Readonly<Record<WesternCountsReason, string>>;
  comma: string;
  semi: string;
  stop: string;
  colon: string;
};

export const WESTERN_COUNTS_STRINGS_EN: WesternCountsStrings = {
  title: 'Elements and modalities of the natal bodies',
  desc: 'Elements and modalities of the natal bodies: four elements in rows, three modalities in columns, with the number of bodies in each cell.',
  caption: 'Elements and modalities',
  elementsAxis: 'Elements',
  modalitiesAxis: 'Modalities',
  elements: { fire: 'Fire', earth: 'Earth', air: 'Air', water: 'Water' },
  modalities: { cardinal: 'Cardinal', fixed: 'Fixed', mutable: 'Mutable' },
  signs: {
    aries: 'Ari',
    taurus: 'Tau',
    gemini: 'Gem',
    cancer: 'Can',
    leo: 'Leo',
    virgo: 'Vir',
    libra: 'Lib',
    scorpio: 'Sco',
    sagittarius: 'Sag',
    capricorn: 'Cap',
    aquarius: 'Aqu',
    pisces: 'Pis',
  },
  states: {
    birth_time_unknown: 'The counts are not drawn: the birth time is not known.',
  },
  comma: ', ',
  semi: '; ',
  stop: '.',
  colon: ': ',
};

export const WESTERN_COUNTS_STRINGS_ZH_CN: WesternCountsStrings = {
  title: '本命天体的元素与模式',
  desc: '本命天体的元素与模式：四个元素各占一行，三种模式各占一列，每格标出其中的天体数。',
  caption: '元素与模式',
  elementsAxis: '元素',
  modalitiesAxis: '模式',
  elements: { fire: '火', earth: '土', air: '风', water: '水' },
  modalities: { cardinal: '本位', fixed: '固定', mutable: '变动' },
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
  states: {
    birth_time_unknown: '未显示元素与模式：出生时间不详。',
  },
  comma: '，',
  semi: '；',
  stop: '。',
  colon: '：',
};

/** The line a Western counts file adds to the export header strings: the picture's name. */
export type WesternCountsHeaderStrings = {
  kinds: Readonly<Record<'western-counts', string>>;
};

export const WESTERN_COUNTS_HEADER_EN: WesternCountsHeaderStrings = {
  kinds: { 'western-counts': WESTERN_COUNTS_STRINGS_EN.title },
};

export const WESTERN_COUNTS_HEADER_ZH_CN: WesternCountsHeaderStrings = {
  kinds: { 'western-counts': WESTERN_COUNTS_STRINGS_ZH_CN.title },
};

const traditional = (s: string) => toTraditional(s);

/** Every string in `value` (any depth) converted; numbers, booleans and keys stay as they are. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return traditional(value) as T;
  if (Array.isArray(value)) return value.map(convert) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}

export const WESTERN_COUNTS_STRINGS_ZH_TW: WesternCountsStrings = convert(
  WESTERN_COUNTS_STRINGS_ZH_CN,
);
export const WESTERN_COUNTS_HEADER_ZH_TW: WesternCountsHeaderStrings = convert(
  WESTERN_COUNTS_HEADER_ZH_CN,
);

/** The scene words of a file in `language` (any `zh` other than `zh-TW` is Simplified; anything else is English). */
export const westernCountsWords = (language: string): WesternCountsStrings =>
  language === 'zh-TW'
    ? WESTERN_COUNTS_STRINGS_ZH_TW
    : language.startsWith('zh')
      ? WESTERN_COUNTS_STRINGS_ZH_CN
      : WESTERN_COUNTS_STRINGS_EN;

/** The header words of a file in `language`. */
export const westernCountsHeaderWords = (language: string): WesternCountsHeaderStrings =>
  language === 'zh-TW'
    ? WESTERN_COUNTS_HEADER_ZH_TW
    : language.startsWith('zh')
      ? WESTERN_COUNTS_HEADER_ZH_CN
      : WESTERN_COUNTS_HEADER_EN;

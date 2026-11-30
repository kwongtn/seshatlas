// The words of the Vedic dasha picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.3). Names and numbers only (P2): nothing here
// says what a lord, a period or a balance means, and no word grades a period. English and Simplified Chinese are plain tables;
// Traditional Chinese is the Simplified one put through the same converter as `vedic-square-strings.ts`. A `{n}`, `{m}`, `{id}` or
// `{date}` is filled by the builder. Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md); where the tab already
// has a word (Level, Balance at birth, As of (UTC), Running periods, not in common use) the picture says the same thing, except that the
// Chinese balance is 出生时余下, not the tab's 出生时的余额: 额 is outside the outlined character set (so are 宽 成 画 剩 部 走 束, avoided here).
// The lord names are NOT here: they come from the payload's `labels.lord` in every language (the nine grahas as the pack spells them), so a
// Chinese file shows Latin lord names; a Chinese set would need 睺, which the outlined character set lacks.
import { toTraditional } from '../i18n/hant.js';

/** The words a dasha scene needs. */
export type VedicDashaStrings = {
  /** The scene title; the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description, and the caption of the picture on screen. */
  desc: string;
  /** `{n}` is the level 1 to 5. */
  level: string;
  birth: string;
  balance: string;
  /** `{n}` is the payload's number of years, exactly as it gives it. */
  years: string;
  /** `{n}` is the payload's number of days, exactly as it gives it. */
  days: string;
  /** `{date}` is the as-of date (UTC). */
  asOf: string;
  running: string;
  /** The typed state: no period runs at the as-of date (the payload's `running` is null). */
  none: string;
  /** `{id}` is the year length's id, `{n}` its days. */
  yearLength: string;
  /** After level 4 and 5 in the running list (the tab says the same). */
  notCommon: string;
  /** Why the first bar begins before the birth (the tab's own note). */
  firstNote: string;
  /** `{n}` levels are drawn of `{m}` the payload asks for. Said only when some level is left out. */
  barsShow: string;
  /** Between two dates. */
  to: string;
  comma: string;
  semi: string;
  stop: string;
  colon: string;
};

export const VEDIC_DASHA_STRINGS_EN: VedicDashaStrings = {
  title: 'Vedic dasha periods',
  desc: 'Vedic dasha periods: the lords in running order, each as wide as its years.',
  level: 'Level {n}',
  birth: 'Birth',
  balance: 'Balance at birth',
  years: '{n} years',
  days: '{n} days',
  asOf: 'As of {date} (UTC)',
  running: 'Running periods',
  none: 'None: the as-of date falls outside the periods drawn',
  yearLength: 'Year length: {id}, {n} days',
  notCommon: 'not in common use',
  firstNote:
    'The first period began before the birth: its start is where the whole period began, and the balance is what was left of it at birth.',
  barsShow: 'The bars show levels 1 to {n} of {m}',
  to: 'to',
  comma: ', ',
  semi: '; ',
  stop: '.',
  colon: ': ',
};

export const VEDIC_DASHA_STRINGS_ZH_CN: VedicDashaStrings = {
  title: '吠陀 Dasha 周期',
  desc: '吠陀 Dasha 周期：各主星按运行次序排列，每段的长度与其年数相对应。',
  level: '层级 {n}',
  birth: '出生',
  balance: '出生时余下',
  years: '{n} 年',
  days: '{n} 日',
  asOf: '计算时刻（UTC）{date}',
  running: '在计算时刻运行的周期',
  none: '无：计算时刻不在所示的周期之内',
  yearLength: '一年的长度：{id}，{n} 日',
  notCommon: '不常用',
  firstNote:
    '第一个周期在出生之前已开始：它的起点是整个周期的起点，出生时余下的是它在出生之后的一段。',
  barsShow: '周期条显示第 1 至 {n} 层，共 {m} 层',
  to: '至',
  comma: '，',
  semi: '；',
  stop: '。',
  colon: '：',
};

/** The lines a dasha file adds to the export header strings: the picture's name and the approximate-time sentence (the Vedic squares' own names the Ascendant and the houses, which this picture does not draw). */
export type VedicDashaHeaderStrings = {
  kinds: Readonly<Record<'vedic-dasha', string>>;
  /** The dasha moves with the Moon (about half a nakshatra in twelve hours), so an approximate time moves every date. */
  approxDasha: string;
};

export const VEDIC_DASHA_HEADER_EN: VedicDashaHeaderStrings = {
  kinds: { 'vedic-dasha': VEDIC_DASHA_STRINGS_EN.title },
  approxDasha:
    'Birth time approximate: the balance at birth and the dates of the periods may be wrong.',
};

export const VEDIC_DASHA_HEADER_ZH_CN: VedicDashaHeaderStrings = {
  kinds: { 'vedic-dasha': VEDIC_DASHA_STRINGS_ZH_CN.title },
  approxDasha: '出生时间是大约值：出生时余下的年数和各周期的日期可能不准。',
};

// The same converter as `vedic-square-strings.ts` (copied, that file is not edited here): the Simplified table through `toTraditional`.
// 周期 stays as it is: the converter writes 週期, and 週 is outside the outlined Traditional character set (周 is inside it).
const FIXES: readonly (readonly [string, string])[] = [
  ['醜', '丑'],
  ['藏幹', '藏干'],
  ['週期', '周期'],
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

export const VEDIC_DASHA_STRINGS_ZH_TW: VedicDashaStrings = convert(VEDIC_DASHA_STRINGS_ZH_CN);
export const VEDIC_DASHA_HEADER_ZH_TW: VedicDashaHeaderStrings = convert(VEDIC_DASHA_HEADER_ZH_CN);

/** The scene words of a file in `language` (any `zh` other than `zh-TW` is Simplified; anything else is English). */
export const vedicDashaWords = (language: string): VedicDashaStrings =>
  language === 'zh-TW'
    ? VEDIC_DASHA_STRINGS_ZH_TW
    : language.startsWith('zh')
      ? VEDIC_DASHA_STRINGS_ZH_CN
      : VEDIC_DASHA_STRINGS_EN;

/** The header words of a file in `language`. */
export const vedicDashaHeaderWords = (language: string): VedicDashaHeaderStrings =>
  language === 'zh-TW'
    ? VEDIC_DASHA_HEADER_ZH_TW
    : language.startsWith('zh')
      ? VEDIC_DASHA_HEADER_ZH_CN
      : VEDIC_DASHA_HEADER_EN;

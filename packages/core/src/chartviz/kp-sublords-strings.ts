// The words of the KP sub lord picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.3). Names and numbers only (P2): nothing here says
// what a lord, a part, a cusp or a planet means, and no word names a significator or a "ruling planet" (computed nowhere). English and
// Simplified Chinese are plain tables; Traditional Chinese is the Simplified one put through the same converter as the other Vedic strings.
// A `{parts}`, `{nak}` and `{names}` are filled by the builder (the counts come from the table: nothing here says 249 or 27). Every Chinese
// word is a candidate for a native reader (docs/WORDING-REVIEW.md). `Nakshatra` stays Latin in Chinese, as the Vedic tab writes it. The
// nakshatra, lord and sign names are NOT here: they are the payload's `labels` in every language.
// The Chinese avoids the characters the outlined set lacks (checked with `outlineMissing`): 经 and the rest of the list the test prints.
import { toTraditional } from '../i18n/hant.js';
import type { KpBody } from '../providers/kp.js';
import { VEDIC_STRINGS_EN, VEDIC_STRINGS_ZH_CN } from './vedic-square-strings.js';

/** The words a KP sub lord scene needs. `graha.<id>` (the abbreviations of the nine, the lords' short names too) is the one a style pack may replace (`vedic.graha.<id>`). */
export type KpSublordsStrings = {
  /** The scene title; the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description. */
  desc: string;
  /** Added to the description when the cusps are drawn. */
  descCusps: string;
  /** Always drawn: how to read the rows. */
  zero: string;
  /** From the density `labelled`: what the two bars of a row hold. `{parts}` and `{nak}` are counts. */
  tiers: string;
  /** The density `full`. */
  tiersFull: string;
  /** Where the planets and the cusps stand. */
  marks: string;
  /** The cusps are not drawn, by the reason the payload gives. */
  cuspsWithheld: string;
  cuspsNoPlace: string;
  cuspsUnusable: string;
  /** The cusps are the Porphyry ones (the place is inside the polar circle). */
  polar: string;
  /** `{names}` are the abbreviations of the planets the payload has no usable position for. */
  missing: string;
  /** The typed states: a payload stored before the table (SPEC 12.17, round R-5c2), and one without all the names. */
  tableMissing: string;
  namesMissing: string;
  /** The words of a tooltip and of the description. */
  signWord: string;
  nakshatraWord: string;
  cuspWord: string;
  signLord: string;
  starLord: string;
  subLord: string;
  subSubLord: string;
  /** The line before the lords in the description: the order of the four. */
  lordsLead: string;
  /** The nine abbreviations (the squares'). */
  graha: Readonly<Record<KpBody, string>>;
  /** The nine names, for the description and the tooltips. */
  grahaName: Readonly<Record<KpBody, string>>;
  comma: string;
  semi: string;
  stop: string;
  colon: string;
};

export const KP_SUBLORDS_STRINGS_EN: KpSublordsStrings = {
  title: 'KP sub lord table',
  desc: 'KP sub lord table: the sidereal zodiac as twelve rows, one for each sign, cut into the parts of the table, with the nine planets marked.',
  descCusps: 'The twelve cusps are marked under the rows.',
  zero: 'Sidereal zodiac: each row is one sign of 30 degrees, with 0 degrees at the left of the first row; a part is as wide as its arc',
  tiers:
    'Upper bar: the {parts} parts of the table. Lower bar: the {nak} nakshatras, each with its number',
  tiersFull:
    'Upper bar: the {parts} parts of the table, each with its sub lord. Lower bar: the {nak} nakshatras, each with its number and its star lord',
  marks: 'Planets are marked above a row and cusps under it, each at its longitude',
  cuspsWithheld: 'The cusps are not shown: the birth place is not part of this file.',
  cuspsNoPlace: 'No cusps: the birth place is not known.',
  cuspsUnusable: 'The cusps of this chart could not be drawn.',
  polar: 'The cusps are the Porphyry ones: the birth place is inside the polar circle.',
  missing: 'Not placed: {names}',
  tableMissing:
    'This chart was stored without the table of the parts of the zodiac, so the rows are not drawn.',
  namesMissing:
    'This chart was stored without the names of all the nakshatras and lords, so the rows are not drawn.',
  signWord: 'Sign',
  nakshatraWord: 'Nakshatra',
  cuspWord: 'Cusp',
  signLord: 'Sign lord',
  starLord: 'Star lord',
  subLord: 'Sub lord',
  subSubLord: 'Sub-sub lord',
  lordsLead: 'The lords of each point, in the order sign, star, sub and sub-sub',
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

export const KP_SUBLORDS_STRINGS_ZH_CN: KpSublordsStrings = {
  title: 'KP 细分守护星表',
  desc: 'KP 细分守护星表：恒星黄道分为十二行，每个星座一行，各行按表分段，并标出九颗行星。',
  descCusps: '十二个宫头标在各行下方。',
  zero: '恒星黄道：每行是一个 30 度的星座，0 度在第一行的开头；每段的长度对应它所占的度数',
  tiers: '上条：表中的 {parts} 段。下条：{nak} 个 Nakshatra，各标序号',
  tiersFull:
    '上条：表中的 {parts} 段，各标细分守护星。下条：{nak} 个 Nakshatra，各标序号和 Nakshatra 守护星',
  marks: '行星标在各行上方，宫头标在各行下方，各在各自的位置上',
  cuspsWithheld: '宫头未显示：图中不含出生地点。',
  cuspsNoPlace: '没有宫头：没有出生地点。',
  cuspsUnusable: '此命盘的宫头无法显示。',
  polar: '宫头按波菲利制计算，普拉西德制在此地点无法使用。',
  missing: '未标出：{names}',
  tableMissing: '此命盘没有附带黄道分段表，所以不显示各行。',
  namesMissing: '此命盘没有附带全部 Nakshatra 和守护星的名称，所以不显示各行。',
  signWord: '星座',
  nakshatraWord: 'Nakshatra',
  cuspWord: '宫头',
  signLord: '星座守护星',
  starLord: 'Nakshatra 守护星',
  subLord: '细分守护星',
  subSubLord: '再细分守护星',
  lordsLead: '各点的守护星，顺序为星座守护星、Nakshatra 守护星、细分守护星和再细分守护星',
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

/** The lines a KP sub lord file adds to the export header strings: the picture's name and the approximate-time sentence. */
export type KpSublordsHeaderStrings = {
  kinds: Readonly<Record<'kp-sublords', string>>;
  /** A sub part is a few minutes of arc wide, so an approximate time can move a point into another part. */
  approxKp: string;
};

export const KP_SUBLORDS_HEADER_EN: KpSublordsHeaderStrings = {
  kinds: { 'kp-sublords': KP_SUBLORDS_STRINGS_EN.title },
  approxKp: 'Birth time approximate: the longitudes, the lords and the cusps may be wrong.',
};

export const KP_SUBLORDS_HEADER_ZH_CN: KpSublordsHeaderStrings = {
  kinds: { 'kp-sublords': KP_SUBLORDS_STRINGS_ZH_CN.title },
  approxKp: '出生时间是大约值：位置、守护星和宫头可能不准。',
};

// The same converter as the other Vedic strings (copied, those files are not edited here): the Simplified table through `toTraditional`.
const traditional = (s: string) => toTraditional(s);

/** Every string in `value` (any depth) converted; numbers, booleans and keys stay as they are. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return traditional(value) as T;
  if (Array.isArray(value)) return value.map(convert) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}

export const KP_SUBLORDS_STRINGS_ZH_TW: KpSublordsStrings = convert(KP_SUBLORDS_STRINGS_ZH_CN);
export const KP_SUBLORDS_HEADER_ZH_TW: KpSublordsHeaderStrings = convert(KP_SUBLORDS_HEADER_ZH_CN);

/** The scene words of a file in `language` (any `zh` other than `zh-TW` is Simplified; anything else is English). */
export const kpSublordsWords = (language: string): KpSublordsStrings =>
  language === 'zh-TW'
    ? KP_SUBLORDS_STRINGS_ZH_TW
    : language.startsWith('zh')
      ? KP_SUBLORDS_STRINGS_ZH_CN
      : KP_SUBLORDS_STRINGS_EN;

/** The header words of a file in `language`. */
export const kpSublordsHeaderWords = (language: string): KpSublordsHeaderStrings =>
  language === 'zh-TW'
    ? KP_SUBLORDS_HEADER_ZH_TW
    : language.startsWith('zh')
      ? KP_SUBLORDS_HEADER_ZH_CN
      : KP_SUBLORDS_HEADER_EN;

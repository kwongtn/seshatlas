// The words of the Mesoamerican birth picture (MM.D slice D-1, docs/handoffs/mm-diagrams-status.md 3.1, 5.5 and 6.15). Names and numbers
// only (P2): nothing here says what a day, a lord, a position or a count means. English and Simplified Chinese are plain tables; the
// Traditional Chinese table is the Simplified one put through the same converter as `export-strings.ts`. A `{n}` or `{id}` is
// filled by the builder. Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md). The day, sign and period names
// are not here: they come from the payload's `labels`.
//
// Two wording calls for the owner, each one string:
//  - `day` is the caption of the fifth Long Count column. The traditional word is "kin", but "kin" is the Dreamspell word of panel B
//    and the two counts must never share one (status 3.1), so the column says "day" until the owner decides.
//  - `dreamLabel` is the owner's label, kept as written (status 5.5).
import { toTraditional } from '../i18n/hant.js';

/** The words a birth scene needs. */
export type MesoamericanBirthStrings = {
  /** The scene title; the redacted label, when there is one, follows, then `dreamLabel`. */
  title: string;
  /** The first words of the description. */
  desc: string;
  /** The caption of panel A (shown from the density `labelled` up). */
  traditional: string;
  longCount: string;
  baktun: string;
  katun: string;
  tun: string;
  winal: string;
  /** The fifth column of the Long Count (not "kin": see the note above). */
  day: string;
  tzolkin: string;
  /** `{n}` is the position 1 to 260. */
  positionOf: string;
  haab: string;
  calendarRound: string;
  group: string;
  /** `{n}` is the group 1 to 20. */
  groupOf: string;
  lord: string;
  /** `{n}` is 1 to 9. */
  lordName: string;
  yearBearer: string;
  aztec: string;
  /** `{id}` is the id of the alignment row. */
  alignment: string;
  correlation: string;
  dayCount: string;
  /** The label of panel B, drawn in the picture and put in the scene title and description. */
  dreamLabel: string;
  /** The five plain position words of the cross. */
  centre: string;
  top: string;
  left: string;
  right: string;
  bottom: string;
  /** `{n}` is the Dreamspell kin 1 to 260. */
  kin: string;
  /** `{n}` is the tone 1 to 13. */
  tone: string;
  /** The typed state of panel B: the chart has no Dreamspell block. */
  notInChart: string;
  /** The typed state of panel B: 29 February has no kin. */
  leapDay: string;
};

export const MESOAMERICAN_BIRTH_STRINGS_EN: MesoamericanBirthStrings = {
  title: 'Mesoamerican birth day',
  desc: 'Mesoamerican birth day: the traditional count, then the Dreamspell count.',
  traditional: 'Traditional count',
  longCount: 'Long Count',
  baktun: 'baktun',
  katun: 'katun',
  tun: 'tun',
  winal: 'winal',
  day: 'day',
  tzolkin: "Tzolk'in",
  positionOf: 'position {n} of 260',
  haab: 'Haab',
  calendarRound: 'Calendar Round',
  group: 'Thirteen-day group',
  groupOf: 'group {n} of 20',
  lord: 'Lord of the Night',
  lordName: 'G{n}',
  yearBearer: 'Year bearer',
  aztec: 'Aztec day',
  alignment: 'alignment {id}',
  correlation: 'Correlation',
  dayCount: 'Day count',
  dreamLabel: 'Dreamspell count (modern, 1990), not the traditional count',
  centre: 'Centre',
  top: 'Top',
  left: 'Left',
  right: 'Right',
  bottom: 'Bottom',
  kin: 'kin {n}',
  tone: 'tone {n}',
  notInChart: 'The Dreamspell count is not in this chart',
  leapDay: 'No Dreamspell kin on 29 February',
};

export const MESOAMERICAN_BIRTH_STRINGS_ZH_CN: MesoamericanBirthStrings = {
  title: '中美洲历法出生日',
  desc: '中美洲历法出生日：先是传统历法，再是 Dreamspell 计数。',
  traditional: '传统历法',
  longCount: '长计历',
  baktun: 'baktun',
  katun: 'katun',
  tun: 'tun',
  winal: 'winal',
  day: '日',
  tzolkin: '卓尔金历',
  positionOf: '第 {n} 位，共 260 位',
  haab: '哈布历',
  calendarRound: '历轮',
  group: '十三日组',
  groupOf: '第 {n} 组，共 20 组',
  lord: '夜之主',
  lordName: 'G{n}',
  yearBearer: '年载日',
  aztec: '阿兹特克日',
  alignment: '对位 {id}',
  correlation: '对应常数',
  dayCount: '日数',
  dreamLabel: 'Dreamspell 计数（现代，1990 年），不是传统历法',
  centre: '中心',
  top: '上',
  left: '左',
  right: '右',
  bottom: '下',
  kin: 'kin {n}',
  tone: '音调 {n}',
  notInChart: '此命盘不含 Dreamspell 计数',
  leapDay: '2 月 29 日没有 Dreamspell kin',
};

/** The lines a Mesoamerican file adds to the export header strings: the picture's name and the one line that says which count panel B uses (status 5.5, item 4). The birth time does not matter (the civil date only), so there is no approximate-time sentence. */
export type MesoamericanHeaderStrings = {
  kinds: Readonly<Record<'mesoamerican-birth', string>>;
  /** A header line of its own: the owner's label, as in the picture. */
  dreamspell: string;
};

export const MESOAMERICAN_HEADER_EN: MesoamericanHeaderStrings = {
  kinds: { 'mesoamerican-birth': MESOAMERICAN_BIRTH_STRINGS_EN.title },
  dreamspell: MESOAMERICAN_BIRTH_STRINGS_EN.dreamLabel,
};

export const MESOAMERICAN_HEADER_ZH_CN: MesoamericanHeaderStrings = {
  kinds: { 'mesoamerican-birth': MESOAMERICAN_BIRTH_STRINGS_ZH_CN.title },
  dreamspell: MESOAMERICAN_BIRTH_STRINGS_ZH_CN.dreamLabel,
};

/**
 * The calendar names the display converter gets wrong (the same terms as `apps/web/src/lib/i18n/zh-TW/overrides.ts`): they are written with
 * 曆 (the converter gives 歷, the word for history), and 克 is a syllable of 阿茲特克, not 剋. `export-strings.ts` applies them too.
 */
export const MESOAMERICAN_TW_FIXES: readonly (readonly [string, string])[] = [
  ['長計歷', '長計曆'],
  ['卓爾金歷', '卓爾金曆'],
  ['哈布歷', '哈布曆'],
  ['歷輪', '曆輪'],
  ['阿茲特剋', '阿茲特克'],
];

// The same converter as `export-strings.ts` and `vedic-square-strings.ts`: the Simplified table through `toTraditional`.
const FIXES: readonly (readonly [string, string])[] = [
  ['醜', '丑'],
  ['藏幹', '藏干'],
  ...MESOAMERICAN_TW_FIXES,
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

export const MESOAMERICAN_BIRTH_STRINGS_ZH_TW: MesoamericanBirthStrings = convert(
  MESOAMERICAN_BIRTH_STRINGS_ZH_CN,
);
export const MESOAMERICAN_HEADER_ZH_TW: MesoamericanHeaderStrings =
  convert(MESOAMERICAN_HEADER_ZH_CN);

/** The scene words of a file in `language`. */
export const mesoamericanBirthWords = (
  language: 'en' | 'zh-CN' | 'zh-TW',
): MesoamericanBirthStrings =>
  language === 'zh-TW'
    ? MESOAMERICAN_BIRTH_STRINGS_ZH_TW
    : language === 'zh-CN'
      ? MESOAMERICAN_BIRTH_STRINGS_ZH_CN
      : MESOAMERICAN_BIRTH_STRINGS_EN;

/** The header words of a file in `language`. */
export const mesoamericanHeaderWords = (
  language: 'en' | 'zh-CN' | 'zh-TW',
): MesoamericanHeaderStrings =>
  language === 'zh-TW'
    ? MESOAMERICAN_HEADER_ZH_TW
    : language === 'zh-CN'
      ? MESOAMERICAN_HEADER_ZH_CN
      : MESOAMERICAN_HEADER_EN;

// The words of the Mesoamerican cycles picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.1): the Tzolk'in as a table of its 260
// positions, the Haab as a ring of its 19 periods and the Calendar Round as two rings. Names and numbers only (P2): nothing here says what a
// position, a day sign, a period or a cycle means, and no word for a "gear" is used (the status calls it a metaphor, not a layout of any
// source). "Position n of 260" is the traditional count's word; "kin" is the Dreamspell word and is never written here. The Chinese words are
// the ones of the Mesoamerican tab and of the birth picture (`mesoamerican-birth-strings.ts`: 卓尔金历 哈布历 历轮 十三日组 对应常数 and
// 第 {n} 位，共 260 位), the Hebrew picture (日期) and the words of the outlined set elsewhere. Traditional Chinese is the Simplified table put
// through the same converter and the same calendar fixes as the birth strings (曆, not 歷, the word for history). A `{n}`, `{a}`, `{b}`,
// `{d}` or `{e}` is a number or a name filled in by the builder. The day sign and period names are not here: they come from the payload's
// `labels`. Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md).
import { toTraditional } from '../i18n/hant.js';
import { MESOAMERICAN_TW_FIXES } from './mesoamerican-birth-strings.js';

/** The words a cycles scene needs. */
export type MesoamericanCyclesStrings = {
  /** The scene title (the registry's header name of the kind); the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description. */
  desc: string;
  /** The captions of the three panels (shown from the density `labelled` up) and the words of the facts. */
  tzolkin: string;
  haab: string;
  calendarRound: string;
  /** The word on the day of the date (from `labelled`), the key of the heavy outline, and the table twin's mark. */
  date: string;
  /** Words of the axes (the density `full`) and of the table twin. */
  sign: string;
  number: string;
  period: string;
  days: string;
  position: string;
  name: string;
  correlation: string;
  /** What the numbers in the periods are, drawn at the density `full`. */
  daysNote: string;
  /** `{n}` is the position 1 to 260 or 1 to 365. */
  positionOf260: string;
  positionOf365: string;
  /** `{n}` is the thirteen-day group 1 to 20 (the key of the dashed outline). */
  groupOf: string;
  /** Labels. `{n}` a number, `{a}` a number or name, `{b}` a name, `{d}` the days of a period, `{e}` the day of the date in it. */
  cellLabel: string;
  cellDate: string;
  cellGroup: string;
  signLabel: string;
  numberLabel: string;
  periodLabel: string;
  periodDate: string;
  /** The two positions of the date as one fact: `{a}` the number, `{b}` the name, `{n}` the position. */
  tzolkinFact: string;
  haabFact: string;
  /** The heads of the table twin. */
  tzolkinNumber: string;
  tzolkinSign: string;
  position260: string;
  groupHead: string;
  haabDay: string;
  haabPeriod: string;
  position365: string;
  signNumber: string;
  roundDays: string;
  haabYears: string;
  tzolkinCycles: string;
  /** The marks of a list in a text: the colon, the separator and the full stop (Chinese uses its own). */
  colon: string;
  sep: string;
  stop: string;
  /** The typed state: a payload stored before the two lists of names were kept. */
  notStored: string;
  notComputed: string;
};

export const MESOAMERICAN_CYCLES_STRINGS_EN: MesoamericanCyclesStrings = {
  title: 'Mesoamerican calendar cycles',
  desc: "The Tzolk'in as a table of its 260 positions, the Haab as a ring of its 19 periods and the Calendar Round as two rings, with the position of the date marked in each.",
  tzolkin: "Tzolk'in",
  haab: 'Haab',
  calendarRound: 'Calendar Round',
  date: 'Date',
  sign: 'Day sign',
  number: 'Number',
  period: 'Period',
  days: 'Days',
  position: 'Position',
  name: 'Name',
  correlation: 'Correlation',
  daysNote: 'Days in the period',
  positionOf260: 'position {n} of 260',
  positionOf365: 'position {n} of 365',
  groupOf: 'Thirteen-day group {n} of 20',
  cellLabel: 'Position {n} of 260: {a} {b}',
  cellDate: 'Position {n} of 260: {a} {b}, the date',
  cellGroup: 'Position {n} of 260: {a} {b}, in the thirteen-day group of the date',
  signLabel: 'Sign {n}: {a}',
  numberLabel: 'Number {n}',
  periodLabel: 'Period {n}: {a}, {d} days',
  periodDate: 'Period {n}: {a}, {d} days, the date: day {e}',
  tzolkinFact: "Tzolk'in {a} {b}, position {n} of 260",
  haabFact: 'Haab {a} {b}, position {n} of 365',
  tzolkinNumber: "Tzolk'in number",
  tzolkinSign: "Tzolk'in day sign",
  position260: 'Position of 260',
  groupHead: 'Thirteen-day group of 20',
  haabDay: 'Haab day',
  haabPeriod: 'Haab period',
  position365: 'Position of 365',
  signNumber: 'Sign number',
  roundDays: 'Days in the Calendar Round',
  haabYears: 'Haab years in the Calendar Round',
  tzolkinCycles: "Tzolk'in cycles in the Calendar Round",
  colon: ': ',
  sep: ', ',
  stop: '.',
  notStored:
    'Not drawn: this chart was stored without the names of the day signs and the Haab periods; compute it again',
  notComputed: 'Not computed',
};

export const MESOAMERICAN_CYCLES_STRINGS_ZH_CN: MesoamericanCyclesStrings = {
  title: '中美洲历法周期',
  desc: '卓尔金历的 260 个位置列表，哈布历的 19 个时段排环，历轮以二环表示，各标出该日期所在的位置。',
  tzolkin: '卓尔金历',
  haab: '哈布历',
  calendarRound: '历轮',
  date: '日期',
  sign: '日符',
  number: '数字',
  period: '时段',
  days: '日数',
  position: '位置',
  name: '名称',
  correlation: '对应常数',
  daysNote: '本时段日数',
  positionOf260: '第 {n} 位，共 260 位',
  positionOf365: '第 {n} 位，共 365 位',
  groupOf: '十三日组第 {n} 组，共 20 组',
  cellLabel: '第 {n} 位：{a} {b}',
  cellDate: '第 {n} 位：{a} {b}，该日期',
  cellGroup: '第 {n} 位：{a} {b}，在该日期的十三日组内',
  signLabel: '日符 {n}：{a}',
  numberLabel: '数字 {n}',
  periodLabel: '时段 {n}：{a}，{d} 日',
  periodDate: '时段 {n}：{a}，{d} 日，该日期：第 {e} 日',
  tzolkinFact: '卓尔金历 {a} {b}，第 {n} 位，共 260 位',
  haabFact: '哈布历 {a} {b}，第 {n} 位，共 365 位',
  tzolkinNumber: '卓尔金历数字',
  tzolkinSign: '卓尔金历日符',
  position260: '260 位中的位置',
  groupHead: '20 组中的十三日组',
  haabDay: '哈布历日',
  haabPeriod: '哈布历时段',
  position365: '365 位中的位置',
  signNumber: '日符序号',
  roundDays: '历轮的日数',
  haabYears: '历轮内的哈布历年数',
  tzolkinCycles: '历轮内的卓尔金历周期数',
  colon: '：',
  sep: '，',
  stop: '。',
  notStored: '未列出：存下的结果里没有日符和哈布历各时段的名称，要再算一次',
  notComputed: '未计算',
};

const traditional = (s: string) =>
  MESOAMERICAN_TW_FIXES.reduce((t, [a, b]) => t.replaceAll(a, b), toTraditional(s));

export const MESOAMERICAN_CYCLES_STRINGS_ZH_TW: MesoamericanCyclesStrings = Object.fromEntries(
  Object.entries(MESOAMERICAN_CYCLES_STRINGS_ZH_CN).map(([k, v]) => [k, traditional(v)]),
) as MesoamericanCyclesStrings;

/** The scene words of a file in `language`. */
export const mesoamericanCyclesWords = (
  language: 'en' | 'zh-CN' | 'zh-TW',
): MesoamericanCyclesStrings =>
  language === 'zh-TW'
    ? MESOAMERICAN_CYCLES_STRINGS_ZH_TW
    : language === 'zh-CN'
      ? MESOAMERICAN_CYCLES_STRINGS_ZH_CN
      : MESOAMERICAN_CYCLES_STRINGS_EN;

// The words of the Hebrew year picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.5). Names and numbers only (P2): nothing here
// says what a month, a year, a day of the count or a pairing means, and no festival or holiday is named. The Chinese words are the ones of
// the Hebrew tab (`charts.he.*`: 年 月 日 闰年 平年 计数日) where the outlined character set held them; where it did not, a word of the set is
// used (组合 for the tab's 配对, 本年月数 for the tab's 年型, 未列出 sentences without 决 导 范 围). Five characters of the tab's own names of the
// calendar and of the count were not in the set and have no synonym in it: 希 伯 (希伯来历) and 俄 梅 珥 (俄梅珥计数). They are in the title and
// in the caption of the count; the set holds them since it was generated again from this file (`corepack pnpm chart:outlines`). Traditional Chinese is the Simplified table put
// through the converter of `numerology-pinnacles-strings.ts` (no word of this table is one the converter writes differently from the tab). A `{n}` is a number and `{a}`, `{b}`, `{d}`, `{m}`, `{y}` are names or numbers filled in by the builder. Every Chinese word is
// a candidate for a native reader (docs/WORDING-REVIEW.md). The text of a name is the name of the payload: no word is written for a value.
import { toTraditional } from '../i18n/hant.js';

/** The words a Hebrew year scene needs. */
export type HebrewYearStrings = {
  /** The scene title (the registry's header name of the kind); the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description. */
  desc: string;
  /** The captions of panel A (the months) and of panel B (the count), shown from the density `labelled` up. */
  caption: string;
  omerCaption: string;
  /** The word on the month and the cell of the date (from the density `labelled` up), and in a label. */
  date: string;
  /** The words of the table twin and of a label. */
  year: string;
  month: string;
  day: string;
  monthsInYear: string;
  position: string;
  name: string;
  pairing: string;
  /** The words of the centre of the ring: the year is a leap year (13 months) or a common one (12). */
  leapYear: string;
  commonYear: string;
  /** The count: the word of the day (shown from `labelled`), the axes (shown at the density `full`). */
  omerDay: string;
  week: string;
  dayOfWeek: string;
  /** The pairing of a day: `{a}` is the sefirah of the day of the week, `{b}` the sefirah of the week (the provider writes it alike in every language). */
  pairingName: string;
  /** The date as one text: `{d}` the day, `{m}` the month name, `{y}` the year. */
  dateFact: string;
  /** Labels. `{n}` is a number, `{a}` a name or a pairing, `{b}` a date. */
  monthLabel: string;
  monthMarked: string;
  weekLabel: string;
  dayLabel: string;
  omerLabel: string;
  /** The marks of a list in a text: the colon, the separator of names and the full stop (Chinese uses its own). */
  colon: string;
  sep: string;
  stop: string;
  /** The typed states of the whole picture: a date that turns at sunset without the place, a payload stored before the lists were kept, a time that is needed, any other reason. */
  placeWithheld: string;
  notStored: string;
  timeNeeded: string;
  notComputed: string;
};

export const HEBREW_YEAR_STRINGS_EN: HebrewYearStrings = {
  title: 'Hebrew year and Omer count',
  desc: 'The months of the Hebrew year in the order of the calendar with the month and day of the date, and the days of the Omer count when the date is in the count.',
  caption: 'Months of the year',
  omerCaption: 'Omer count, by week and day of the week',
  date: 'Date',
  year: 'Year',
  month: 'Month',
  day: 'Day',
  monthsInYear: 'Months in the year',
  position: 'Position',
  name: 'Name',
  pairing: 'Pairing',
  leapYear: 'Leap year',
  commonYear: 'Common year',
  omerDay: 'Day of the count',
  week: 'Week',
  dayOfWeek: 'Day of the week',
  pairingName: '{a} she-be-{b}',
  dateFact: '{d} {m} {y}',
  monthLabel: 'Month {n}: {a}',
  monthMarked: 'Month {n}: {a}, the date: {b}',
  weekLabel: 'Week {n}: {a}',
  dayLabel: 'Day {n} of the week: {a}',
  omerLabel: 'Day {n} of the count: {a}',
  colon: ': ',
  sep: ', ',
  stop: '.',
  placeWithheld:
    'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export',
  notStored:
    'Not drawn: this chart was stored without the names of the months of its year; compute it again',
  timeNeeded: 'Not drawn: the time of birth is needed',
  notComputed: 'Not computed',
};

export const HEBREW_YEAR_STRINGS_ZH_CN: HebrewYearStrings = {
  title: '希伯来历年与俄梅珥计数',
  desc: '本年各月按历法次序排列，标出该日期的月与日；日期在计数内时，另有计数的各日。',
  caption: '本年的各月',
  omerCaption: '俄梅珥计数，按周与周内日',
  date: '日期',
  year: '年',
  month: '月',
  day: '日',
  monthsInYear: '本年月数',
  position: '次序',
  name: '名称',
  pairing: '组合',
  leapYear: '闰年',
  commonYear: '平年',
  omerDay: '计数日',
  week: '周',
  dayOfWeek: '周内日',
  pairingName: '{a} she-be-{b}',
  dateFact: '{y} 年 {m} {d} 日',
  monthLabel: '第 {n} 月：{a}',
  monthMarked: '第 {n} 月：{a}，该日期：{b}',
  weekLabel: '第 {n} 周：{a}',
  dayLabel: '周内第 {n} 日：{a}',
  omerLabel: '计数第 {n} 日：{a}',
  colon: '：',
  sep: '，',
  stop: '。',
  placeWithheld: '未列出：此日期以日落起算，与出生地点有关，而此图不含出生地点',
  notStored: '未列出：存下的结果里没有本年各月的名称，要再算一次',
  timeNeeded: '未列出：要有出生时间',
  notComputed: '未计算',
};

const traditional = (s: string) => toTraditional(s);

export const HEBREW_YEAR_STRINGS_ZH_TW: HebrewYearStrings = Object.fromEntries(
  Object.entries(HEBREW_YEAR_STRINGS_ZH_CN).map(([k, v]) => [k, traditional(v)]),
) as HebrewYearStrings;

/** The scene words of a file in `language`. */
export const hebrewYearWords = (language: 'en' | 'zh-CN' | 'zh-TW'): HebrewYearStrings =>
  language === 'zh-TW'
    ? HEBREW_YEAR_STRINGS_ZH_TW
    : language === 'zh-CN'
      ? HEBREW_YEAR_STRINGS_ZH_CN
      : HEBREW_YEAR_STRINGS_EN;

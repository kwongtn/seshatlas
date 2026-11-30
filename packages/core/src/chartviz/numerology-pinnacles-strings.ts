// The words of the numerology pinnacles picture (MM.D slice N-1, docs/handoffs/mm-diagrams-status.md 3.5). Names and numbers only (P2):
// nothing here says what a number, a pinnacle or a challenge means. The names are the ones the numerology render and the tab already use
// (`numerology-render.ts`: 生命路径数, 巅峰数, 挑战数, 复合数, 请添加出生日期), so a file and the tab say the same word. English and Simplified
// Chinese are plain tables; Traditional Chinese is the Simplified one put through the converter of `mesoamerican-birth-strings.ts`, with the
// render's own wording kept where the converter differs. A `{a}` or `{b}` is an age filled by the builder. Every Chinese word is a candidate
// for a native reader (docs/WORDING-REVIEW.md). The text of a number is the number: no word is written for a value.
import { toTraditional } from '../i18n/hant.js';

/** The words a pinnacles scene needs. */
export type NumerologyPinnaclesStrings = {
  /** The scene title (the registry's header name of the kind); the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description. */
  desc: string;
  /** The caption of the picture (shown from the density `labelled` up). */
  caption: string;
  lifePath: string;
  pinnacle: string;
  /** The row word of the four challenge cells, and the word in each cell. */
  challenges: string;
  challenge: string;
  /** The word above the compound number, and in a label. */
  compound: string;
  /** The word of the age row. */
  age: string;
  /** The heads of the table twin's age columns. */
  fromAge: string;
  toAge: string;
  /** Drawn at the open end of the last band, where an end age would be. */
  openEnd: string;
  /** The label of a band: `{a}` is the first age, `{b}` the last. */
  ageRange: string;
  /** The label of a band that has no end age: `{a}` is the first age. */
  ageFrom: string;
  /** A note under the challenges: the payload holds no ages for them (shown from the density `labelled` up). */
  noAges: string;
  /** The typed states of a part: no birth date, and any other reason. */
  birthRequired: string;
  notComputed: string;
  /** The notes of the density `full`: the school, the way the life path was made, the master numbers the reduction stops at. */
  school: string;
  masters: string;
  none: string;
  methodParts: string;
  methodDigits: string;
};

export const NUMEROLOGY_PINNACLES_STRINGS_EN: NumerologyPinnaclesStrings = {
  title: 'Numerology pinnacles and challenges',
  desc: 'Numerology: the life path, the four pinnacles by age, and the four challenges.',
  caption: 'Pinnacles by age, and challenges',
  lifePath: 'Life path',
  pinnacle: 'Pinnacle',
  challenges: 'Challenges',
  challenge: 'Challenge',
  compound: 'compound',
  age: 'Age',
  fromAge: 'From age',
  toAge: 'To age',
  openEnd: 'no end age',
  ageRange: 'age {a} to {b}',
  ageFrom: 'from age {a}, no end age',
  noAges: 'no ages are given for the challenges',
  birthRequired: 'Add a date of birth',
  notComputed: 'Not computed',
  school: 'School',
  masters: 'Master numbers',
  none: 'none',
  methodParts: 'life path from the reduced parts',
  methodDigits: 'life path from all the digits',
};

export const NUMEROLOGY_PINNACLES_STRINGS_ZH_CN: NumerologyPinnaclesStrings = {
  title: '数字命理：巅峰数与挑战数',
  desc: '数字命理：生命路径数，按年龄的四个巅峰数，和四个挑战数。',
  caption: '按年龄的巅峰数，与挑战数',
  lifePath: '生命路径数',
  pinnacle: '巅峰数',
  challenges: '挑战数',
  challenge: '挑战数',
  compound: '复合数',
  age: '年龄',
  fromAge: '起始年龄',
  toAge: '结束年龄',
  openEnd: '无结束年龄',
  ageRange: '{a} 至 {b} 岁',
  ageFrom: '自 {a} 岁起，无结束年龄',
  noAges: '挑战数不附年龄',
  birthRequired: '请添加出生日期',
  notComputed: '未计算',
  school: '流派',
  masters: '大师数',
  none: '无',
  methodParts: '生命路径：各部分先化简',
  methodDigits: '生命路径：全部数字相加',
};

// The render's own Traditional wording, where the converter would give another word.
const FIXES: readonly (readonly [string, string])[] = [['請添加出生日期', '請新增出生日期']];
const traditional = (s: string) =>
  FIXES.reduce((t, [a, b]) => t.replaceAll(a, b), toTraditional(s));

export const NUMEROLOGY_PINNACLES_STRINGS_ZH_TW: NumerologyPinnaclesStrings = Object.fromEntries(
  Object.entries(NUMEROLOGY_PINNACLES_STRINGS_ZH_CN).map(([k, v]) => [k, traditional(v)]),
) as NumerologyPinnaclesStrings;

/** The scene words of a file in `language`. */
export const numerologyPinnaclesWords = (
  language: 'en' | 'zh-CN' | 'zh-TW',
): NumerologyPinnaclesStrings =>
  language === 'zh-TW'
    ? NUMEROLOGY_PINNACLES_STRINGS_ZH_TW
    : language === 'zh-CN'
      ? NUMEROLOGY_PINNACLES_STRINGS_ZH_CN
      : NUMEROLOGY_PINNACLES_STRINGS_EN;

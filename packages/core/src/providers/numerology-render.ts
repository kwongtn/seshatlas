// The Markdown of a numerology payload (SPEC §12.15, zh-CN, zh-TW, en). Numbers and the tradition's names only: a heading is the
// name of a number and nothing says what a number means (P2). Each number and each compound stands in its own table cell and the
// lists are separated by commas, never by a space, because the redactor reads a row of digits with spaces, or two numbers joined by
// a hyphen, as a telephone number (§10.5; the Long Count lesson of ADR-0119). The payload holds no spelling and no letter-by-letter
// value, so neither is here. The school's name comes from the payload's own `labels`, so a stored payload renders in every locale
// without the pack.
import {
  NUMEROLOGY,
  type NumerologyBridge,
  type NumerologyMissing,
  type NumerologyName,
  type NumerologyNumber,
  type NumerologyPayload,
} from './numerology.js';
import { isChinese, isTraditional } from './types.js';

/** The payload keys that are prompt variables `{{numerology.<key>}}`, and so the sections of the render, in order. */
export const NUMEROLOGY_VARIABLE_KEYS = [
  'life_path',
  'birthday',
  'expression',
  'soul_urge',
  'personality',
  'maturity',
  'karmic_debt',
  'karmic_lessons',
  'pinnacles',
  'challenges',
  'bridges',
] as const;
export type NumerologyVariableKey = (typeof NUMEROLOGY_VARIABLE_KEYS)[number];
export type NumerologyVariables = Record<NumerologyVariableKey, string>;

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];

const T = {
  title: ['数字命理', '數字命理', 'Numerology'],
  life_path: ['生命路径数', '生命路徑數', 'Life Path'],
  birthday: ['生日数', '生日數', 'Birthday'],
  expression: ['表达数', '表達數', 'Expression'],
  soul_urge: ['灵魂渴望数', '靈魂渴望數', 'Soul Urge'],
  personality: ['人格数', '人格數', 'Personality'],
  maturity: ['成熟数', '成熟數', 'Maturity'],
  karmic_debt: ['业力债数', '業力債數', 'Karmic Debt'],
  karmic_lessons: ['业力课题', '業力課題', 'Karmic Lessons'],
  pinnacles: ['巅峰数', '巔峰數', 'Pinnacles'],
  challenges: ['挑战数', '挑戰數', 'Challenges'],
  bridges: ['桥梁数', '橋梁數', 'Bridge Numbers'],
  number: ['数字', '數字', 'Number'],
  compound: ['复合数', '複合數', 'Compound'],
  from: ['来自', '來自', 'From'],
  between: ['两数之间', '兩數之間', 'Between'],
  nth: ['序号', '序號', 'No.'],
  fromAge: ['起始年龄', '起始年齡', 'From age'],
  toAge: ['结束年龄', '結束年齡', 'To age'],
  none: ['无', '無', 'none'],
  notComputed: ['未计算', '未計算', 'Not computed'],
  options: ['设置', '設定', 'Options'],
  masters: ['大师数', '大師數', 'Master numbers'],
  yConsonant: ['Y 为辅音', 'Y 為輔音', 'Y a consonant'],
  yVowel: ['Y 为元音', 'Y 為元音', 'Y a vowel'],
  partsReduced: [
    '生命路径：各部分先化简',
    '生命路徑：各部分先化簡',
    'life path from the reduced parts',
  ],
  allDigits: ['生命路径：全部数字相加', '生命路徑：全部數字相加', 'life path from all the digits'],
  and: [' 和 ', ' 和 ', ' and '],
  comma: ['、', '、', ', '],
  pack: ['数据包', '資料包', 'Pack'],
  school: ['流派', '流派', 'School'],
} as const satisfies Record<string, Term>;

/** The names of the two built-in schools, used when the payload's label has no name in the language (a pack may give its own). */
const SCHOOL_T: Record<string, Term> = {
  pythagorean: ['毕达哥拉斯', '畢達哥拉斯', 'Pythagorean'],
  chaldean: ['迦勒底', '迦勒底', 'Chaldean'],
};

const REASON: Record<NumerologyMissing, Term> = {
  birth_required: ['请添加出生日期', '請新增出生日期', 'Add a date of birth'],
  spelling_required: ['请在条目上输入拼写', '請在條目上輸入拼寫', 'Type a spelling on the entry'],
  spelling_unsupported: [
    '拼写中有表中没有数值的字母',
    '拼寫中有表中沒有數值的字母',
    'The spelling holds a letter that has no value in the table',
  ],
  no_letters: [
    '拼写中没有这类字母',
    '拼寫中沒有這類字母',
    'The spelling has no letter of this kind',
  ],
};

/** A value the payload holds, as one plain table cell or list item whatever a stored payload says: no line break, no `|`. */
const clean = (x: unknown) =>
  String(x)
    .replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('|', '/');

function sections(p: NumerologyPayload, locale: string): NumerologyVariables {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  const section = (term: Term, ...lines: string[]) => [`### ${t(term)}`, '', ...lines].join('\n');
  const table = (head: string[], rows: string[][]) =>
    [
      `| ${head.map(clean).join(' | ')} |`,
      `|${head.map(() => '---').join('|')}|`,
      ...rows.map((r) => `| ${r.map(clean).join(' | ')} |`),
    ].join('\n');
  const reasonOf = (r: NumerologyMissing) =>
    t(REASON[r] ?? ([clean(r), clean(r), clean(r)] as const));
  const notComputed = (term: Term, r: NumerologyMissing) =>
    section(term, `- ${t(T.notComputed)}: ${reasonOf(r)}`);
  const termOf = (key: string): Term => (T as Record<string, Term>)[key] ?? [key, key, key];
  const numeric = (term: Term, n: NumerologyNumber): string =>
    'status' in n
      ? notComputed(term, n.reason)
      : section(
          term,
          table([t(T.number), t(T.compound)], [[String(n.number), String(n.compound)]]),
        );
  /** One number a cell, joined by a comma and a space: never a run of digits and spaces. */
  const listOf = (xs: readonly number[]) => xs.map(String).join(', ');

  const bridgeRow = (b: NumerologyBridge) => [
    b.between.map((k) => t(termOf(k))).join(' / '),
    'status' in b ? `${t(T.notComputed)}: ${reasonOf(b.reason)}` : String(b.number),
  ];

  return {
    life_path: numeric(T.life_path, p.life_path),
    birthday: numeric(T.birthday, p.birthday),
    expression: numeric(T.expression, p.expression),
    soul_urge: numeric(T.soul_urge, p.soul_urge),
    personality: numeric(T.personality, p.personality),
    maturity: numeric(T.maturity, p.maturity),
    karmic_debt:
      'status' in p.karmic_debt
        ? notComputed(T.karmic_debt, p.karmic_debt.reason)
        : p.karmic_debt.length === 0
          ? section(T.karmic_debt, `- ${t(T.none)}`)
          : section(
              T.karmic_debt,
              table(
                [t(T.from), t(T.number)],
                p.karmic_debt.map((d) => [t(termOf(d.from)), String(d.number)]),
              ),
            ),
    karmic_lessons:
      'status' in p.karmic_lessons
        ? notComputed(T.karmic_lessons, p.karmic_lessons.reason)
        : section(
            T.karmic_lessons,
            `- ${p.karmic_lessons.length === 0 ? t(T.none) : listOf(p.karmic_lessons)}`,
          ),
    pinnacles:
      'status' in p.pinnacles
        ? notComputed(T.pinnacles, p.pinnacles.reason)
        : section(
            T.pinnacles,
            table(
              [t(T.nth), t(T.number), t(T.compound), t(T.fromAge), t(T.toAge)],
              p.pinnacles.map((r, i) => [
                String(i + 1),
                String(r.number),
                String(r.compound),
                String(r.first_age),
                r.last_age === null ? t(T.none) : String(r.last_age),
              ]),
            ),
          ),
    challenges:
      'status' in p.challenges
        ? notComputed(T.challenges, p.challenges.reason)
        : section(
            T.challenges,
            table(
              [t(T.nth), t(T.number)],
              p.challenges.map((c, i) => [String(i + 1), String(c)]),
            ),
          ),
    bridges: section(T.bridges, table([t(T.between), t(T.number)], p.bridges.map(bridgeRow))),
  };
}

/** The sections as prompt variables `{{numerology.<key>}}` (SPEC §12.15): Markdown without a footer. */
export const numerologyVariables = (p: NumerologyPayload, locale: string): NumerologyVariables =>
  sections(p, locale);

/** A name of the payload's labels in the language, else the built-in name of the school id, else English. */
function schoolName(label: NumerologyName | undefined, id: string, lang: Lang): string {
  const known = SCHOOL_T[id];
  if (lang === 2) return clean(label?.en ?? known?.[2] ?? id);
  const own = lang === 1 ? label?.['zh-TW'] : label?.['zh-CN'];
  return clean(own ?? known?.[lang] ?? label?.en ?? id);
}

/** "11, 22 and 33", "11 and 22", "11" or "none". */
function listIn(xs: readonly number[], lang: Lang): string {
  if (xs.length === 0) return T.none[lang];
  const sep = T.comma[lang];
  if (xs.length === 1) return String(xs[0]);
  return `${xs.slice(0, -1).join(sep)}${T.and[lang]}${xs[xs.length - 1]}`;
}

/** The title, the sections, the options line and the pack line; the provider adds the footer. */
export function renderNumerologyBody(p: NumerologyPayload, locale: string): string {
  const lang = langOf(locale);
  const v = sections(p, locale);
  const o = p.options;
  const options = [
    `${T.masters[lang]} ${listIn(o.master_list, lang)}`,
    (o.y_rule === 'vowel' ? T.yVowel : T.yConsonant)[lang],
    (o.life_path_method === 'sum-digits' ? T.allDigits : T.partsReduced)[lang],
  ].join('; ');
  const school = schoolName(p.labels.school, p.pack.school, lang);
  return [
    `## ${T.title[lang]} v${NUMEROLOGY.version} (${school})`,
    ...NUMEROLOGY_VARIABLE_KEYS.map((k) => v[k]),
    `${T.options[lang]}: ${options}`,
    `${T.pack[lang]}: ${clean(p.pack.pack ?? '-')} (${clean(p.pack.hash)}); ${T.school[lang]}: ${school}`,
  ].join('\n\n');
}

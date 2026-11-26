// The Markdown of a gematria payload (SPEC §12.16, zh-CN, zh-TW, en): one table of cipher names and numbers. Numbers only (P2): nothing
// says what a letter or a number means, no word with a matching value is listed and no value of a single letter or word is given. Each
// value stands in its own table cell (three to six digits; the redactor reads a run of digits as a telephone number, §10.5). The payload
// holds no spelling, so none is here. The names come from the payload's own `labels`, so a stored payload renders in every locale
// without the pack.
import { GEMATRIA, type GematriaName, type GematriaPayload } from './gematria.js';
import { isChinese, isTraditional } from './types.js';

/** The payload keys that are prompt variables `{{gematria.<key>}}`, and so the sections of the render, in order. */
export const GEMATRIA_VARIABLE_KEYS = ['values'] as const;
export type GematriaVariableKey = (typeof GEMATRIA_VARIABLE_KEYS)[number];
export type GematriaVariables = Record<GematriaVariableKey, string>;

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];

const T = {
  title: ['希伯来字母数值', '希伯來字母數值', 'Gematria'],
  values: ['数值', '數值', 'Values'],
  cipher: ['计算方式', '計算方式', 'Cipher'],
  value: ['数值', '數值', 'Value'],
  pack: ['数据包', '資料包', 'Pack'],
  school: ['流派', '流派', 'School'],
} as const satisfies Record<string, Term>;

/** The names of the built-in school and ciphers, used when the payload's label has no name in the language (a pack may give its own). */
const NAMES: Record<string, Term> = {
  default: ['通用', '通用', 'Common'],
  standard: ['标准值', '標準值', 'Standard'],
  'with-finals': ['含末尾字母', '含末尾字母', 'With final letters'],
  ordinal: ['序数值', '序數值', 'Ordinal'],
  small: ['小数值', '小數值', 'Small'],
  atbash: ['阿特巴什', '阿特巴什', 'Atbash'],
};

/** A value the payload holds, as one plain table cell or list item whatever a stored payload says: no line break, no `|`. */
const clean = (x: unknown) =>
  String(x)
    .replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('|', '/');

/** A name of the payload's labels in the language, else the built-in name of the id, else English, else the id. */
function nameIn(label: GematriaName | undefined, id: string, lang: Lang): string {
  const known = NAMES[id];
  if (lang === 2) return clean(label?.en ?? known?.[2] ?? id);
  const own = lang === 1 ? label?.['zh-TW'] : label?.['zh-CN'];
  return clean(own ?? known?.[lang] ?? label?.en ?? id);
}

function sections(p: GematriaPayload, locale: string): GematriaVariables {
  const lang = langOf(locale);
  const rows = Object.entries(p.values).map(([id, n]) => [
    nameIn(p.labels.ciphers[id], id, lang),
    clean(n),
  ]);
  const head = [T.cipher[lang], T.value[lang]];
  return {
    values: [
      `### ${T.values[lang]}`,
      '',
      `| ${head.map(clean).join(' | ')} |`,
      `|${head.map(() => '---').join('|')}|`,
      ...rows.map((r) => `| ${r.join(' | ')} |`),
    ].join('\n'),
  };
}

/** The section as the prompt variable `{{gematria.values}}` (SPEC §12.16): Markdown without a footer. */
export const gematriaVariables = (p: GematriaPayload, locale: string): GematriaVariables =>
  sections(p, locale);

/** The title, the table and the pack line; the provider adds the footer. */
export function renderGematriaBody(p: GematriaPayload, locale: string): string {
  const lang = langOf(locale);
  const v = sections(p, locale);
  const school = nameIn(p.labels.school, p.pack.school, lang);
  return [
    `## ${T.title[lang]} v${GEMATRIA.version} (${school})`,
    ...GEMATRIA_VARIABLE_KEYS.map((k) => v[k]),
    `${T.pack[lang]}: ${clean(p.pack.pack ?? '-')} (${clean(p.pack.hash)}); ${T.school[lang]}: ${school}`,
  ].join('\n\n');
}

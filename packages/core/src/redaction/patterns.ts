// Contact details stripped by `pseudonymize` and `strip` (SPEC §10.5). Every quantifier is bounded
// and every match must start at a token boundary, so scanning is linear on adversarial input.
import { replaceFolded } from './names.js';

export const EMAIL_PLACEHOLDER = '[email]';
export const PHONE_PLACEHOLDER = '[phone]';

// ASCII local part (so "邮箱alex@…" keeps "邮箱"); the domain may be an IDN.
const EMAIL =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,8}\p{L}{2,24}(?![\p{L}\p{N}-])/gu;

// 8 to 15 digits (E.164 allows 15) with up to two separators between digits, optional `+` or `(`.
// ASCII boundaries, so a number written right after Chinese text ("电话138…") still matches.
const PHONE = /(?<![A-Za-z0-9+(])[+(]?\d(?:[ .\-()]{0,2}\d){7,14}(?![A-Za-z0-9])/gu;

// Digit runs that are dates, year ranges or decimals, not phone numbers.
const NOT_A_PHONE = [
  /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/,
  /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/,
  /^\d{4}-\d{4}$/,
  /^\d+\.\d+$/,
];

// Matching runs on the folded view of the text (NFKC, invisible characters removed), so `１３８…` or
// `ａｌｅｘ＠ｅｘａｍｐｌｅ．ｃｏｍ` is still a contact detail; only the matched slices are replaced. Text with
// no `@` (or a compatibility form of it) or no digit of any kind cannot hold one, and skips the folding.
const MAYBE_EMAIL = /[@\uFF20\uFE6B]/;
const MAYBE_PHONE = /\p{N}/u;

export function stripEmails(text: string): string {
  return MAYBE_EMAIL.test(text) ? replaceFolded(text, EMAIL, () => EMAIL_PLACEHOLDER) : text;
}

export function stripPhones(text: string): string {
  return MAYBE_PHONE.test(text)
    ? replaceFolded(text, PHONE, (m) =>
        NOT_A_PHONE.some((re) => re.test(m)) ? undefined : PHONE_PLACEHOLDER,
      )
    : text;
}

// Token estimate for the bundle budget (SPEC §10.1): `latin_chars / 4 + cjk_chars / 1.5`, rounded up.
// A documented heuristic, not a tokenizer; replace it if a tokenizer library is ever added.
// "cjk" = Han, kana, Hangul, CJK punctuation and full-width forms; "latin" = every other code point,
// spaces and punctuation included.
const CJK =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u{3000}-\u{303f}\u{ff00}-\u{ffef}]/u;

export function estimateTokens(text: string): number {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    if (CJK.test(ch)) cjk++;
    else other++;
  }
  return Math.ceil(other / 4 + cjk / 1.5);
}

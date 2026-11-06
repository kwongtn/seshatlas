// `@` mentions in plain text (SPEC §9): finding the `@query` being typed at the caret and replacing
// it with `@Name`. Pure, so the rules are unit-tested; the field only wires them to the DOM.

/** A letter or digit right before `@` makes it part of a word (an email, `a@b`); CJK text has no spaces. */
const WORDISH = /[\p{L}\p{N}_]/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const MAX_QUERY = 50;

export interface MentionQuery {
  /** Index of the `@`. */
  start: number;
  /** Text between `@` and the caret (may be empty). */
  query: string;
}

/** The mention being typed at `caret`, or null. The query stops at whitespace or another `@`. */
export function mentionQuery(text: string, caret: number): MentionQuery | null {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at < 0) return null;
  const query = before.slice(at + 1);
  if (query.length > MAX_QUERY || /[\s@]/u.test(query)) return null;
  const prev = before.slice(0, at).at(-1) ?? '';
  if (prev && WORDISH.test(prev) && !CJK.test(prev)) return null;
  return { start: at, query };
}

/** Replaces the `@query` from `start` to `caret` with `@Name` and one space; returns the new caret. */
export function insertMention(
  text: string,
  start: number,
  caret: number,
  name: string,
): { text: string; caret: number } {
  const after = text.slice(caret);
  const token = `@${name}${/^\s/u.test(after) ? '' : ' '}`;
  return { text: text.slice(0, start) + token + after, caret: start + token.length };
}

/** Whether `@Name` (or `@alias`) still appears in any of the texts, as the server will find it. */
export function stillMentioned(
  texts: readonly string[],
  entity: { name: string; aliases: readonly string[] },
): boolean {
  const terms = [entity.name, ...entity.aliases].map((s) => `@${s}`.toLowerCase());
  return texts.some((t) => {
    const lower = t.toLowerCase();
    return terms.some((term) => lower.includes(term));
  });
}

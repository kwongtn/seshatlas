// Name and alias replacement (SPEC §10.5): Latin terms match case-insensitively on word boundaries
// (the one exception is a short all-caps alias, see `isCaseSensitiveTerm`), CJK and Hebrew terms as exact substrings
// (a Hebrew term also ignores the points in the text, SPEC 10.5), longest term first. One alternation of escaped
// literals, so the scan has no nested quantifiers. Matching runs on a folded view of the text (NFKC, invisible
// characters removed) so `Ａｌｅｘ` or `Al<ZWSP>ex` is still a name (D5); only the matched slices of
// the original are replaced, so everything else stays as written.

export interface NameTerm {
  /** Name, alias, or a replacement kept as itself (so redacting twice equals once). */
  text: string;
  /** `null`: the match stays as written (a term that only guards a longer name from a shorter one). */
  replacement: string | null;
  /**
   * An alias, as opposed to a person's primary name. Only an alias of 2-3 capitals in one word ("AT") is matched
   * case-sensitively; a term without this flag is always case-insensitive (ADR-0034).
   */
  alias?: boolean;
}

const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}';
const WORD = '[\\p{L}\\p{N}\\p{M}_]';
// Hebrew (U+0590 to U+05FF) is written with spaces, but a word takes a prefix letter (ה, ו, ל, ב), so a whole-word
// match would miss it: like CJK it is a substring match (SPEC 10.5, E6a).
const HEBREW = '\\u0590-\\u05FF';
const IS_CJK = new RegExp(`[${CJK}${HEBREW}]`, 'u');
const HAS_HEBREW = new RegExp(`[${HEBREW}]`, 'u');
// Points and accents: written after a letter, never part of the name as typed in a spelling (removed at save), so a term
// ignores them and the text may carry any number of them after each letter.
const HEBREW_MARKS = '[\\u0591-\\u05BD\\u05BF\\u05C1\\u05C2\\u05C4\\u05C5\\u05C7]';
const HEBREW_LETTER = /[\u05D0-\u05EA]/u;
const STRIP_MARKS = new RegExp(HEBREW_MARKS, 'gu');
const IS_WORD = new RegExp(`^${WORD}$`, 'u');
// A Latin side of a term needs a boundary; a CJK neighbour counts as one ("我和Alex去").
const BEFORE = `(?:(?<!${WORD})|(?<=[${CJK}]))`;
const AFTER = `(?:(?!${WORD})|(?=[${CJK}]))`;
const SYNTAX = /[\\^$.*+?()[\]{}|/]/g;

/** Terms shorter than this are ignored: a one-letter alias would rewrite every "a". */
export const MIN_TERM_LENGTH = 2;

const needsBoundary = (ch: string | undefined) => !!ch && IS_WORD.test(ch) && !IS_CJK.test(ch);

/**
 * Whether a term matches case-sensitively: only an ALIAS of two or three capitals in one word ("AT", "JT"), or "at"
 * would vanish from every sentence. A primary name ("BOB", "JOHN SMITH") never does, nor does a longer or multi-word
 * alias: over-redacting is the safe failure (ADR-0034, amends ADR-0006).
 */
export function isCaseSensitiveTerm(term: Pick<NameTerm, 'text' | 'alias'>): boolean {
  return term.alias === true && /^\p{Lu}{2,3}$/u.test(squash(fold(term.text).trim()));
}

/** The regex source of a term (already normalised): its words joined by `\\s+`, a Hebrew letter followed by any marks. */
function bodyOf(term: string): string {
  const part = (p: string) =>
    HAS_HEBREW.test(p)
      ? [...p]
          .map((c) => c.replace(SYNTAX, '\\$&') + (HEBREW_LETTER.test(c) ? `${HEBREW_MARKS}*` : ''))
          .join('')
      : p.replace(SYNTAX, '\\$&');
  return term.split(/\s+/).map(part).join('\\s+');
}

function pattern(term: string, mention: boolean): string {
  const chars = [...term];
  const body = bodyOf(term);
  // A mention is `@` after a boundary (so `me@alex.example` is an email, not one) and then the term.
  const head = mention ? `${BEFORE}@` : needsBoundary(chars[0]) ? BEFORE : '';
  return `${head}(${body})${needsBoundary(chars.at(-1)) ? AFTER : ''}`;
}

const squash = (s: string) => s.replace(/\s+/g, ' ');

// Zero-width characters, soft hyphen, bidi controls, variation selectors: invisible, never a separator.
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;
const HAS_IGNORABLE = /\p{Default_Ignorable_Code_Point}/u;
const MARK = /\p{M}/u;

// Smart punctuation (macOS and phone keyboards) is the same name: `O’Brien` is `O'Brien`, `Jean‑Luc` is `Jean-Luc`.
const TYPO_APOSTROPHE = /[‘’‛ʼ′]/g;
const TYPO_DASH = /[‐-―−]/g;
const HAS_TYPO = /[‘’‛ʼ′‐-―−]/;

// Letters whose capital is not a simple case pair of the lower case: German ß (WEISS, STRAUSS) and Turkish İ/i and ı/I
// (İSMAİL, ISMAIL). Folded to the letters a keyboard without them types, so all-caps writing of a name still matches (K4).
const HAS_LOCALE_CASE = /[ßẞİı]/;
const LOCALE_CASE: Readonly<Record<string, string>> = { ß: 'ss', ẞ: 'SS', İ: 'I', ı: 'i' };

const fold = (s: string) =>
  s
    .replace(IGNORABLE, '')
    .normalize('NFKC')
    .replace(TYPO_APOSTROPHE, "'")
    .replace(TYPO_DASH, '-')
    .replace(/[ßẞİı]/g, (c) => LOCALE_CASE[c] ?? c);

export interface Folded {
  text: string;
  /** Per UTF-16 unit of `text`: start and end of the original cluster it came from. */
  from: number[];
  to: number[];
}

/**
 * The text as names are matched against it: each character folded together with its combining marks
 * (so a decomposed accent composes); null when folding changes nothing (the fast path).
 * shortcut: folds per character, so halfwidth or decomposed Hangul jamo do not compose into
 * syllables; the redactor NFC-normalises first, which covers decomposed Hangul.
 */
export function folded(text: string): Folded | null {
  if (
    !HAS_IGNORABLE.test(text) &&
    !HAS_TYPO.test(text) &&
    !HAS_LOCALE_CASE.test(text) &&
    text.normalize('NFKC') === text
  )
    return null;
  let out = '';
  const from: number[] = [];
  const to: number[] = [];
  const memo = new Map<string, string>();
  for (let i = 0; i < text.length; ) {
    let j = i + ((text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1);
    while (j < text.length && text.charCodeAt(j) >= 0x300 && MARK.test(text[j] ?? '')) j++;
    const raw = text.slice(i, j);
    let f = j === i + 1 && raw.charCodeAt(0) < 0x80 ? raw : memo.get(raw);
    if (f === undefined) {
      f = fold(raw);
      memo.set(raw, f);
    }
    for (let k = 0; k < f.length; k++) {
      from.push(i);
      to.push(j);
    }
    out += f;
    i = j;
  }
  return { text: out, from, to };
}

/** A term as it is matched: folded, one space between words, a Hebrew term without its points. */
const normalised = (text: string) => {
  const t = squash(fold(text).trim());
  return HAS_HEBREW.test(t) ? squash(t.replace(STRIP_MARKS, '').trim()) : t;
};

/**
 * The regex source a term matches as, without the word-boundary parts: normalised exactly as `nameReplacer` does it,
 * or null for a term it ignores (too short). A match of the term's real pattern always contains a match of this body in
 * the folded view of the text, so "this body occurs nowhere" proves the term replaces nothing (ADR-0033). Look for it
 * case-insensitively: that covers a case-sensitive term too, which only ever matches a subset (ADR-0034).
 */
export function termBody(text: string): string | null {
  const t = normalised(text);
  return [...t].length < MIN_TERM_LENGTH ? null : bodyOf(t);
}

/**
 * A replacer for the given terms. Ties in length keep input order, so callers list real names before
 * kept replacements: privacy wins when a name equals another entity's pseudonym. Case-sensitive terms
 * (`isCaseSensitiveTerm`) come after all the others.
 */
export function nameReplacer(
  terms: readonly NameTerm[],
  options: { mentions?: boolean } = {},
): (text: string) => string {
  const mention = options.mentions === true;
  const seen = new Set<string>();
  const usable = terms
    .map((t) => {
      const text = normalised(t.text);
      const exact = !mention && isCaseSensitiveTerm({ ...t, text });
      return { text, replacement: t.replacement, exact };
    })
    .filter((t) => [...t.text].length >= MIN_TERM_LENGTH)
    // A case-sensitive term is its exact text, any other its lower case (never equal to a capitals-only key), so
    // alias `AT` and name `At` both stay while `ANNA` and `Anna` are one term.
    .filter((t) => {
      const key = t.exact ? t.text : t.text.toLowerCase();
      return !seen.has(key) && seen.add(key);
    })
    .map((t, i) => ({ ...t, i }))
    // The one regex is case-insensitive, so a case-sensitive term also hits other spellings and is rejected
    // afterwards (`termOf`). Listed after the others, such a rejection can never shadow a term that applies.
    .sort(
      (a, b) =>
        Number(a.exact) - Number(b.exact) || [...b.text].length - [...a.text].length || a.i - b.i,
    );
  if (!usable.length) return (text) => text;
  const re = new RegExp(usable.map((t) => pattern(t.text, mention)).join('|'), 'giu');
  /** The text for a match, or undefined to leave it as written. */
  const swap = (term: { replacement: string | null }) =>
    term.replacement === null ? undefined : mention ? `@${term.replacement}` : term.replacement;
  const termOf = (match: string, groups: readonly unknown[]) => {
    const term = usable[groups.findIndex((g, j) => j < usable.length && g !== undefined)];
    return !term || (term.exact && match !== term.text) ? undefined : term;
  };
  return (text) => {
    const view = folded(text);
    if (!view)
      return text.replace(re, (match: string, ...groups: unknown[]) => {
        const term = termOf(match, groups);
        return (term && swap(term)) ?? match;
      });
    let out = '';
    let last = 0;
    for (const m of view.text.matchAll(re)) {
      const term = termOf(m[0], m.slice(1));
      const to = term && swap(term);
      if (to === undefined) continue;
      const start = Math.max(last, view.from[m.index] ?? last);
      out += text.slice(last, start) + to;
      last = view.to[m.index + m[0].length - 1] ?? start;
    }
    return out + text.slice(last);
  };
}

/**
 * Replaces every match of `re` (global) found in the folded view of `text` (NFKC, invisible characters
 * removed) with `replace(match)`, or keeps the slice when it returns undefined. Only the matched slices
 * of the original change, so everything else stays as written (D5, ADR-0024).
 */
export function replaceFolded(
  text: string,
  re: RegExp,
  replace: (match: string) => string | undefined,
): string {
  const view = folded(text);
  if (!view) return text.replace(re, (m) => replace(m) ?? m);
  let out = '';
  let last = 0;
  for (const m of view.text.matchAll(re)) {
    const to = replace(m[0]);
    if (to === undefined) continue;
    const start = Math.max(last, view.from[m.index] ?? last);
    out += text.slice(last, start) + to;
    last = view.to[m.index + m[0].length - 1] ?? start;
  }
  return out + text.slice(last);
}

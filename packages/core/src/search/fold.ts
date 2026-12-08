// Search folding (ADR-0140): the one function that turns text into the form search compares. The write path folds the
// indexed columns into a `doc`, the read path folds the query tokens, and a token matches when the folded doc contains
// it (`doc LIKE '%' || likePattern(tok) || '%' ESCAPE '\'` on PostgreSQL). Pure and isomorphic: only `normalize`,
// `toLowerCase` (locale-independent) and Unicode property escapes, whose results for a character are the same in every
// engine of the same Unicode version (Node 24 ships Unicode 17). A character an older engine does not know yet may
// fold differently there; a reindex after an engine upgrade makes stored docs agree again.

/** At most this many query tokens count; the rest of the query is ignored (as FTS5 search did, ADR-0008). */
export const MAX_SEARCH_TOKENS = 16;

const LONE_SURROGATE = /\p{Cs}/gu;
// Dropped after NFKD: default-ignorable characters (zero-width space and joiners, soft hyphen, BOM, variation selectors,
// bidi controls), control characters other than whitespace (NUL among them, which PostgreSQL text rejects), and the
// accents: nonspacing marks of the Inherited script (the combining diacritics of Latin, Greek and Cyrillic, the Arabic
// harakat) and the Hebrew points. Not the kana voicing marks, so NFC puts ガ back together, and not the vowel signs and
// viramas of Indic scripts or the Thai marks, which spell the word rather than accent it.
const DROP =
  /\p{Default_Ignorable_Code_Point}|(?!\p{White_Space})\p{Cc}|(?![\u3099\u309A])(?=\p{Mn})[\p{Script=Inherited}\p{Script=Hebrew}]/gu;
// After upper- then lower-casing (which folds ı to i, so I, i, İ and ı are all i, and ᲀ to в): what that misses of full
// case folding (ẞ comes back as ß, a word-final σ lower-cases to ς again), the letters with a stroke and the æ and œ
// ligatures that NFKD keeps whole, and the typographic apostrophes and dashes a phone keyboard types for ' and - (as
// redaction folds them, ADR-0034).
const LETTER: Readonly<Record<string, string>> = {
  ß: 'ss',
  ς: 'σ',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ħ: 'h',
  ŧ: 't',
  æ: 'ae',
  œ: 'oe',
  '\u2018': "'", // ‘
  '\u2019': "'", // ’
  '\u201B': "'", // ‛
  '\u02BC': "'", // ʼ modifier letter apostrophe
  '\u2032': "'", // ′ prime
  '\u2010': '-', // hyphen (NFKD makes U+2011 one)
  '\u2012': '-', // figure dash
  '\u2013': '-', // en dash
  '\u2014': '-', // em dash
  '\u2015': '-', // horizontal bar
  '\u2212': '-', // minus sign
};
const LETTERS = new RegExp(`[${Object.keys(LETTER).join('')}]`, 'g');

/**
 * Text as search compares it: lone surrogates to U+FFFD, NFKD (full-width and half-width forms, ligatures, superscripts
 * and the like to their plain letters), invisible characters, controls and accents dropped, upper then lower case
 * without a locale, the letters above mapped, then NFC (Hangul syllables and voiced kana recomposed). Han characters
 * are left as they are: Simplified and Traditional are not unified. Whitespace and punctuation stay, in order.
 * Idempotent.
 */
export function foldForSearch(text: string): string {
  return text
    .replace(LONE_SURROGATE, '\uFFFD')
    .normalize('NFKD')
    .replace(DROP, '')
    .toUpperCase()
    .toLowerCase()
    .replace(LETTERS, (c) => LETTER[c] ?? c)
    .normalize('NFC');
}

/** The searchable document of one row: its fields folded, one per line, so no token (tokens hold no whitespace) spans two. */
export const searchDocument = (fields: readonly string[]): string =>
  fields.map(foldForSearch).join('\n');

/**
 * Query tokens as search matches them: split on whitespace as typed, each folded (and split again where folding made a
 * space, as NFKD does for a spacing accent), empties dropped, the first 16 kept, duplicates removed. Every token must
 * occur in a document (AND). An empty list means "no query".
 */
export function foldTokens(query: string): string[] {
  const tokens = query
    .split(/[\s\p{Z}]+/u)
    .flatMap((t) => foldForSearch(t).split(/\p{White_Space}+/u))
    .filter(Boolean)
    .slice(0, MAX_SEARCH_TOKENS);
  return [...new Set(tokens)];
}

/** A folded token for `LIKE '%' || ? || '%' ESCAPE '\'`: `%`, `_` and `\` escaped, so they match themselves. */
export const likePattern = (token: string): string => token.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Relevance of a matching document (plan section 5.2): how often the tokens occur, over the square root of its length
 * in UTF-16 units, so a short field that names the word beats a long one that mentions it once. Callers break ties by
 * recency. Replaces FTS5 `bm25` on PostgreSQL, computed in TypeScript over the candidate rows.
 */
export function searchScore(doc: string, tokens: readonly string[]): number {
  if (!doc) return 0;
  let hits = 0;
  for (const t of tokens) {
    if (!t) continue;
    for (let i = doc.indexOf(t); i >= 0; i = doc.indexOf(t, i + t.length)) hits++;
  }
  return hits / Math.sqrt(doc.length);
}

export interface SearchFold {
  /** `foldForSearch` of the whole text. */
  text: string;
  /** Per UTF-16 unit of `text`: start and end, in the original, of the run it was folded from. */
  from: number[];
  to: number[];
}

// A code point that folds to nothing, or whose decomposition starts with a mark or a Hangul vowel or final jamo, can
// change how the one before it folds (a mark composes with its base, ﾞ voices the kana before it): it stays in its run.
const JOINS = /^[\p{M}\u1160-\u11FF\uD7B0-\uD7FF]/u;
const joins = (ch: string) => foldForSearch(ch) === '' || JOINS.test(ch.normalize('NFKD'));

/**
 * `foldForSearch` with a map back to the original, for snippets: the text is cut into runs that fold independently (a
 * code point and whatever joins it), so the folds of the runs concatenate to the fold of the whole text, and each folded
 * unit knows its run. A match `[a, b)` in `text` is `[from[a], to[b - 1])` in the original.
 */
export function foldWithOffsets(text: string): SearchFold {
  let out = '';
  const from: number[] = [];
  const to: number[] = [];
  // A text repeats few characters and runs: folding each once keeps a 1.6 KB field well under a millisecond.
  const joining = new Map<string, boolean>();
  const folds = new Map<string, string>();
  let start = 0;
  let i = 0;
  const flush = () => {
    const run = text.slice(start, i);
    let f = folds.get(run);
    if (f === undefined) {
      f = foldForSearch(run);
      folds.set(run, f);
    }
    for (let k = 0; k < f.length; k++) {
      from.push(start);
      to.push(i);
    }
    out += f;
    start = i;
  };
  for (const ch of text) {
    let j = joining.get(ch);
    if (j === undefined) {
      j = joins(ch);
      joining.set(ch, j);
    }
    if (i > start && !j) flush();
    i += ch.length;
  }
  if (i > start) flush();
  return { text: out, from, to };
}

/**
 * Where folded tokens occur in an original text: `[start, end)` UTF-16 ranges of the original, sorted, overlaps merged.
 * The snippet of a search hit marks these, so `cafe` marks `Café` and `ss` marks `ß`.
 */
export function matchRanges(text: string, tokens: readonly string[]): [number, number][] {
  const f = foldWithOffsets(text);
  const found: [number, number][] = [];
  for (const t of tokens) {
    if (!t) continue;
    for (let i = f.text.indexOf(t); i >= 0; i = f.text.indexOf(t, i + t.length))
      found.push([f.from[i] ?? 0, f.to[i + t.length - 1] ?? text.length]);
  }
  found.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const merged: [number, number][] = [];
  for (const r of found) {
    const last = merged.at(-1);
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push(r);
  }
  return merged;
}

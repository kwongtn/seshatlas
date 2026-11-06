// Markdown fence and JSON brace scanning for trailer extraction (SPEC §10.2 rule 1). Linear in the
// input; the brace scanner works within an explicit step budget, so pathological input cannot stall.

export interface Fence {
  /** Offsets of the whole fence, opening line start to closing line end (end exclusive). */
  start: number;
  end: number;
  /** Content between the fence lines. */
  contentStart: number;
  contentEnd: number;
  /** First word of the info string, lowercased (`json`, `` for none). */
  lang: string;
}

// No backtick may follow the marker; checked apart from the regex, whose `[^`]*$` tail made a long
// line with a late backtick backtrack quadratically.
const OPEN = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)/;

interface Line {
  start: number;
  /** End without the line break. */
  end: number;
  /** End including the line break. */
  next: number;
}

function* lines(text: string): Generator<Line> {
  let start = 0;
  while (start <= text.length) {
    const nl = text.indexOf('\n', start);
    const next = nl === -1 ? text.length : nl + 1;
    let end = nl === -1 ? text.length : nl;
    if (end > start && text.charCodeAt(end - 1) === 13) end--;
    yield { start, end, next };
    if (nl === -1) return;
    start = next;
  }
}

/** CommonMark fenced code blocks (backtick or tilde, 3+ chars, closer at least as long). */
export function findFences(text: string): Fence[] {
  const out: Fence[] = [];
  let open: { start: number; marker: string; contentStart: number; lang: string } | null = null;
  for (const l of lines(text)) {
    const line = text.slice(l.start, l.end);
    if (!open) {
      const m = OPEN.exec(line);
      if (m?.[1] && !line.includes('`', m[0].length))
        open = {
          start: l.start,
          marker: m[1],
          contentStart: l.next,
          lang: (m[2] ?? '').toLowerCase(),
        };
      continue;
    }
    const trimmed = line.trim();
    if (
      /^ {0,3}[`~]/.test(line) &&
      trimmed.length >= open.marker.length &&
      trimmed === (open.marker[0] ?? '').repeat(trimmed.length)
    ) {
      out.push({ ...open, contentEnd: l.start, end: l.next, lang: open.lang });
      open = null;
    }
  }
  // An unclosed fence runs to the end of the document (CommonMark).
  if (open) out.push({ ...open, contentEnd: text.length, end: text.length });
  return out;
}

/** Steps a brace search may take in total: about 50 passes over a 200 000-character body. */
export const SCAN_BUDGET = 10_000_000;

export interface Budget {
  left: number;
}

/**
 * End (exclusive) of the balanced JSON-like object starting at `open` (a `{`), honouring strings
 * and escapes; -1 when it never closes or the budget runs out.
 */
export function matchBrace(text: string, open: number, budget: Budget): number {
  let depth = 0;
  let inString = false;
  for (let i = open; i < text.length; i++) {
    if (--budget.left < 0) return -1;
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 92)
        i++; // backslash: skip the escaped character
      else if (c === 34) inString = false;
    } else if (c === 34) inString = true;
    else if (c === 123) depth++;
    else if (c === 125 && --depth === 0) return i + 1;
  }
  return -1;
}

/** Attempts per key occurrence: how far back to look for the enclosing `{`. */
const OPENERS_PER_KEY = 32;
/** Key occurrences examined, last first. */
const KEYS_EXAMINED = 16;

const KEY = /"seshatlas_trailer"\s*:/g;

export interface Span {
  start: number;
  end: number;
}

/**
 * Balanced `{ … }` spans enclosing the last `"seshatlas_trailer":` key that has any, innermost
 * first. More than one only when a `{` inside a string fooled the scan; the caller keeps the first
 * that parses.
 */
export function trailerCandidates(text: string): Span[] {
  const keys = [...text.matchAll(KEY)].map((m) => m.index).slice(-KEYS_EXAMINED);
  const budget: Budget = { left: SCAN_BUDGET };
  const memo = new Map<number, number>();
  for (const key of keys.reverse()) {
    const spans: Span[] = [];
    let from = key;
    for (let n = 0; n < OPENERS_PER_KEY && budget.left > 0; n++) {
      const open = text.lastIndexOf('{', from - 1);
      if (open < 0) break;
      from = open;
      const end = memo.get(open) ?? matchBrace(text, open, budget);
      memo.set(open, end);
      if (end > key) spans.push({ start: open, end });
    }
    if (spans.length) return spans;
  }
  return [];
}

// The Markdown subset of guide text (SPEC §6.10): paragraphs, emphasis, strong, bulleted and numbered lists,
// blockquotes and links. No HTML, heading, image, table, code or autolink. A line scanner, not a parser: it
// answers "does this text stay inside the subset", which is all the validator needs. Pure and browser-safe.

export type MarkdownFindingKind = 'html' | 'unsupported' | 'link-scheme' | 'link-http';

export interface MarkdownFinding {
  kind: MarkdownFindingKind;
  /** What is wrong, with a short excerpt of the line. */
  message: string;
  /** 1-based line inside the text. */
  line: number;
}

// A `<` that starts a tag, comment, declaration, processing instruction or autolink (`<https://...>`).
const HTML = /(?<!\\)<(?:\/?[A-Za-z]|[!?])/;
const FENCE = /^\s{0,3}(?:```|~~~)/;
const HEADING = /^\s{0,3}#{1,6}(?:\s|$)/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const SETEXT = /^\s{0,3}=+\s*$/;
const REFERENCE = /^\s{0,3}\[[^\]]+\]:\s*\S/;
const LIST_ITEM = /^\s{0,3}(?:[-*+]|\d{1,9}[.)])(?:\s|$)/;
const INLINE_LINK = /\]\(\s*([^)\s]*)/g;

const excerpt = (line: string) => {
  const t = line.trim();
  return t.length > 40 ? `${t.slice(0, 37)}...` : t;
};

export function markdownFindings(text: string): MarkdownFinding[] {
  const out: MarkdownFinding[] = [];
  const add = (kind: MarkdownFindingKind, line: number, what: string, source: string) =>
    out.push({ kind, line, message: `${what} (line ${line}: "${excerpt(source)}")` });
  let blank = true;
  let inList = false;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    const n = i + 1;
    if (line.trim() === '') {
      blank = true;
      return;
    }
    const marker = LIST_ITEM.test(line);
    const indented = /^(?: {4}|\t)/.test(line);
    if (marker) inList = true;
    else if (!indented && !/^\s{1,3}\S/.test(line) && blank) inList = false;
    if (HTML.test(line)) add('html', n, 'Raw HTML or an autolink (`<` starting a tag)', line);
    if (FENCE.test(line) || line.includes('`')) add('unsupported', n, 'Code', line);
    else if (indented && blank && !inList) add('unsupported', n, 'An indented code block', line);
    if (HEADING.test(line) || SETEXT.test(line)) add('unsupported', n, 'A heading', line);
    else if (RULE.test(line)) add('unsupported', n, 'A horizontal rule', line);
    if (/^[\s|:-]+$/.test(line) && line.includes('|') && line.includes('-'))
      add('unsupported', n, 'A table', line);
    if (REFERENCE.test(line)) add('unsupported', n, 'A reference-style link definition', line);
    if (line.includes('![')) add('unsupported', n, 'An image', line);
    for (const m of line.matchAll(INLINE_LINK)) {
      const dest = (m[1] ?? '').toLowerCase();
      if (dest.startsWith('https://')) continue;
      if (dest.startsWith('http://')) add('link-http', n, 'A plain `http` link', line);
      else
        add(
          'link-scheme',
          n,
          `A link to \`${dest || '(nothing)'}\`; only https links are allowed`,
          line,
        );
    }
    blank = false;
  });
  return out;
}

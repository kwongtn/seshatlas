// The P2 lint (SPEC §6.10): looks in the plain fields of a guide for words that usually mean the text is
// interpretation, not a gloss or a history. Warnings only; the word lists are data (p2-words.ts).
import { P2_LANGUAGES, type P2Category, type P2Rule } from './p2-words.js';

export interface P2Finding {
  category: P2Category;
  /** The word as it appears in the text. */
  word: string;
}

const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const compiled = new Map<P2Rule, RegExp>();
function pattern(rule: P2Rule, boundary: boolean): RegExp {
  let re = compiled.get(rule);
  if (!re) {
    const alt = [...rule.words]
      .sort((a, b) => b.length - a.length)
      .map(escapeRe)
      .join('|');
    re = boundary
      ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt})(?![\\p{L}\\p{N}])`, 'giu')
      : new RegExp(alt, 'gu');
    compiled.set(rule, re);
  }
  return re;
}

/** Findings in `text` written in `locale`; none for a language without a word list. Distinct words once each. */
export function p2Findings(text: string, locale: string): P2Finding[] {
  const language = P2_LANGUAGES[locale.toLowerCase().split('-')[0] ?? ''];
  if (!language) return [];
  // Link targets are not prose: `[x](https://example.org/you)` is not second person.
  const plain = text.replace(/\]\([^)]*\)/g, ']').replaceAll('’', "'");
  const out: P2Finding[] = [];
  const seen = new Set<string>();
  for (const rule of language.rules) {
    let scan = plain;
    for (const x of rule.except ?? []) scan = scan.replaceAll(x, '\u0001'.repeat(x.length));
    for (const m of scan.matchAll(pattern(rule, language.boundary))) {
      const word = language.boundary ? m[0].toLowerCase() : m[0];
      if (seen.has(`${rule.category}:${word}`)) continue;
      seen.add(`${rule.category}:${word}`);
      out.push({ category: rule.category, word });
    }
  }
  return out;
}

export const P2_CATEGORY_TEXT: Record<P2Category, string> = {
  'second-person': 'speaks to the reader ("you")',
  predictive: 'says what will or should happen',
  value: 'judges (lucky, favourable, 吉, 凶 and the like)',
};

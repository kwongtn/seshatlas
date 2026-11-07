// Where the text of an (i) comes from (ADR-0078). `<Hint term="...">` asks `resolveTerm` and nothing else, so a new source of
// text is a new entry in `termTiers`, never a change to the component. M8.1 puts the person's guide pack, then the built-in
// guide for the scope, IN FRONT of the catalog tier; the first tier that knows the term wins and the others are not asked.
import { type CatalogLocale, catalogs, type MessageKey } from '../i18n/catalogs.js';
import { tIn } from '../i18n/index.svelte.js';

export interface ResolvedTerm {
  /** The name of the term, as the popover's title. */
  term: string;
  /** Plain text, at most 200 characters. */
  short: string;
  /** Markdown subset (see HintMarkdown), shown under "More". */
  body?: string;
  /** Where the explanation comes from, ready to show ("the app", or a guide's name). */
  from: string;
  /** The language of the text when it is not the interface language (a Chinese term in an English popover). */
  lang?: string;
}

/** A source of terms. Synchronous: whatever it needs is loaded before a Hint asks (`beginner.ensure`). */
export type TermTier = (id: string, locale: CatalogLocale) => ResolvedTerm | undefined;

const APP_TERM = /^app:([a-z][a-z0-9-]*)$/;

/** Tier U: terms about the app itself, in the lazy `help` catalog area (`help.app.<id>.term|short|body`). */
export const appTermTier: TermTier = (id, locale) => {
  const m = APP_TERM.exec(id);
  if (!m) return undefined;
  const base = `help.app.${m[1]}`;
  const key = (part: string) => `${base}.${part}` as MessageKey;
  // English is the complete catalog: a term it does not hold does not exist (so the area not being loaded yet reads the same).
  if (!(key('short') in catalogs.en) || !(key('term') in catalogs.en)) return undefined;
  const written = (k: MessageKey) =>
    catalogs[locale][k] !== undefined || (locale === 'zh-TW' && catalogs['zh-CN'][k] !== undefined);
  return {
    term: tIn(locale, key('term')),
    short: tIn(locale, key('short')),
    ...(key('body') in catalogs.en ? { body: tIn(locale, key('body')) } : {}),
    from: tIn(locale, 'help.from.app'),
    // A term the locale has no text for falls back to English: say so (WCAG 3.1.2).
    ...(locale !== 'en' && !written(key('short')) ? { lang: 'en' } : {}),
  };
};

/** In order of preference. */
export const termTiers: TermTier[] = [appTermTier];

/** The explanation of a term, or undefined when no tier knows it (the Hint then draws nothing). */
export function resolveTerm(id: string, locale: CatalogLocale): ResolvedTerm | undefined {
  for (const tier of termTiers) {
    const found = tier(id, locale);
    if (found) return found;
  }
  return undefined;
}

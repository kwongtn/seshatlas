// Where the text of an (i) comes from (ADR-0078). `<Hint term="...">` asks `resolveTerm` and nothing else, so a new source of
// text is a new entry in `termTiers`, never a change to the component. The guide tier (M8.1b) is IN FRONT of the catalog tier;
// the first tier that knows the term wins and the others are not asked.
import { resolve } from '$app/paths';
import { type CatalogLocale, catalogs, type MessageKey } from '../i18n/catalogs.js';
import { tIn } from '../i18n/index.svelte.js';
import { guides, textLang } from './guides.svelte.js';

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
  /** Where the term sits on the Glossary page (a guide term only), for the "Glossary" link of the popover. */
  glossary?: string;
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

/**
 * Tier G: the guides (ADR-0081). The server's merged view of the term's scope already ran the chain (the person's chosen guide, then
 * the built-in one), so this reads one term of what `guides.ensure` loaded. Nothing loaded, or no guide has the id: not here.
 */
export const guideTermTier: TermTier = (id, locale) => {
  if (!guides.ready) return undefined;
  const found = guides.term(id, locale);
  if (!found) return undefined;
  const { from } = found;
  const lang = textLang(from, locale);
  return {
    term: found.term,
    short: found.short,
    ...(found.body ? { body: found.body } : {}),
    from: tIn(locale, 'help.from.guide', { name: from.name }),
    glossary: `${resolve('/library/glossary')}#${id}`,
    ...(lang ? { lang } : {}),
  };
};

/** In order of preference. */
export const termTiers: TermTier[] = [guideTermTier, appTermTier];

/** The explanation of a term, or undefined when no tier knows it (the Hint then draws nothing). */
export function resolveTerm(id: string, locale: CatalogLocale): ResolvedTerm | undefined {
  for (const tier of termTiers) {
    const found = tier(id, locale);
    if (found) return found;
  }
  return undefined;
}

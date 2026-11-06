// i18n strings and locale chains (SPEC §5.2): `{ "<locale>": "text" }`, or a plain string as
// shorthand for the pack's default locale.
import type { I18N } from '../packs/types.js';

/**
 * The old stored `locale_chain` default (IMPLEMENTATION §4, SPEC §17 item 3). Since ADR-0020 it is no
 * longer used to resolve text: `effectiveLocaleChain` is. It still seeds the stored field.
 */
export const DEFAULT_LOCALE_CHAIN: readonly string[] = Object.freeze(['zh-CN', 'zh-TW', 'en']);

/** `card_language` value meaning "same as the interface language". */
export const CARD_LANGUAGE_AUTO = 'auto';

// Written Chinese comes in two scripts; a reader of one reads the other far better than English.
const HANS = ['zh-CN', 'zh-SG', 'zh-Hans'];
const HANT = ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant'];
const isHant = (l: string) => /^zh-(tw|hk|mo|hant)(-|$)/i.test(l);
// Bare `zh` has no script: the packs use it for I Ching names, some Simplified (既济), some not (乾).
const isHans = (l: string) => /^zh(-(cn|sg|hans)(-|$)|$)/i.test(l);

export interface LocalePrefs {
  /** The interface language (`en`, `zh-CN`, ...). */
  ui_locale: string;
  /** `auto` (or unset): follow the interface language; else a BCP 47 locale. */
  card_language?: string | null | undefined;
}

/** The language card names, meanings and bundle text are shown in first. */
export function preferredLocale({ ui_locale, card_language }: LocalePrefs): string {
  return card_language && card_language !== CARD_LANGUAGE_AUTO ? card_language : ui_locale;
}

/** Appends `deck_locales[0]` (the deck's first listed locale) unless the chain already has it. */
export function withDeckLocale(
  chain: readonly string[],
  deck_locales: readonly string[] | undefined,
): string[] {
  const first = deck_locales?.[0];
  return first && !chain.some((c) => sameLocale(c, first)) ? [...chain, first] : [...chain];
}

/**
 * The locale chain that resolves pack text for the reader (ADR-0020), most preferred first, each
 * locale once (compared case-insensitively):
 *   1. the card language when the person set one, else the interface language;
 *   2. its bare language (`zh-CN` -> `zh`, `pt-BR` -> `pt`);
 *   3. for Chinese, the other region of the same script, then the other script
 *      (`zh-CN` -> `zh-SG`, `zh-Hans`, `zh-TW`, `zh-HK`, `zh-MO`, `zh-Hant`; `zh-TW` the other way round);
 *   4. English;
 *   5. the deck's first listed locale (`deck_locales[0]`; pass `[]` for text that is not a deck's).
 * A pack that has none of these is read by `resolveI18n` from its default or first listed locale.
 */
export function effectiveLocaleChain(
  input: LocalePrefs & { deck_locales?: readonly string[] | undefined },
): string[] {
  const preferred = preferredLocale(input);
  const out: string[] = [];
  const add = (l: string) => {
    if (l && !out.some((o) => sameLocale(o, l))) out.push(l);
  };
  add(preferred);
  for (const l of expandLocaleChain([preferred])) add(l);
  if (/^zh(-|$)/i.test(preferred))
    for (const l of isHant(preferred) ? [...HANT, ...HANS] : [...HANS, ...HANT]) add(l);
  add('en');
  return withDeckLocale(out, input.deck_locales);
}

/**
 * The chain as given (first occurrence wins, compared case-insensitively), then the bare-language
 * parents of its entries that are not already listed: `[zh-CN, zh-TW, en]` -> `[zh-CN, zh-TW, en, zh]`.
 * Parents go last so an explicit later entry (`en`) still beats a parent (`zh`); a sibling region is
 * never implied (`zh-CN` does not imply `zh-TW`).
 */
export function expandLocaleChain(chain: readonly string[]): string[] {
  const out: string[] = [];
  const add = (l: string) => {
    if (l && !out.some((o) => sameLocale(o, l))) out.push(l);
  };
  for (const l of chain) add(l);
  for (const l of chain) {
    const parts = l.split('-');
    for (let n = parts.length - 1; n >= 1; n--) add(parts.slice(0, n).join('-'));
  }
  return out;
}

export function sameLocale(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Order `available` locales by preference: chain (expanded), then `defaultLocale`, then the rest in
 * their given order. Every available locale appears exactly once.
 */
export function rankLocales(
  available: readonly string[],
  chain: readonly string[],
  defaultLocale?: string,
): string[] {
  const preferred = [...expandLocaleChain(chain), ...(defaultLocale ? [defaultLocale] : [])];
  const out: string[] = [];
  for (const want of preferred) {
    const hit = available.find((a) => sameLocale(a, want));
    if (hit !== undefined && !out.includes(hit)) out.push(hit);
  }
  for (const a of available) if (!out.includes(a)) out.push(a);
  return out;
}

export interface ResolvedText {
  text: string;
  /** The locale key used; undefined for a plain string without a known default locale. */
  locale?: string;
}

/** Like `resolveI18n`, also returning which locale was used. */
export function resolveI18nEntry(
  value: I18N | undefined,
  chain: readonly string[],
  defaultLocale?: string,
): ResolvedText | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string')
    return defaultLocale ? { text: value, locale: defaultLocale } : { text: value };
  const [locale] = rankLocales(Object.keys(value), chain, defaultLocale);
  return locale === undefined ? undefined : { text: value[locale] ?? '', locale };
}

let traditionalizer: ((text: string) => string) | undefined;
/**
 * Registers the Simplified -> Traditional converter (`toTraditional`, hant.ts). It is not imported here so
 * the web app can load its 30 kB table only when the interface is Traditional Chinese; the server registers
 * it at start. Without one, `resolveI18nDisplay` returns the Simplified text as written.
 */
export function registerTraditionalizer(fn: ((text: string) => string) | undefined): void {
  traditionalizer = fn;
}

/** Whether the reader's chain prefers Traditional Chinese: its first Chinese locale is zh-TW/HK/MO/Hant. */
export function prefersTraditional(chain: readonly string[]): boolean {
  const first = chain.find((l) => /^zh(-|$)/i.test(l));
  return first !== undefined && isHant(first);
}

/** Whether text written in `locale` is shown converted: it is Simplified and the chain prefers Traditional. */
export function needsTraditional(locale: string | undefined, chain: readonly string[]): boolean {
  return locale !== undefined && isHans(locale) && prefersTraditional(chain);
}

/** `text` (written in `locale`) as the reader sees it: converted when `needsTraditional`, else as is. */
export function toDisplayText(
  text: string,
  locale: string | undefined,
  chain: readonly string[],
): string {
  return traditionalizer && needsTraditional(locale, chain) ? traditionalizer(text) : text;
}

/**
 * `resolveI18nEntry` for DISPLAY: when the chain prefers Traditional Chinese but the value only has the
 * text in Simplified (`zh-CN`, `zh-SG`, `zh-Hans`, or script-less `zh`), the text is converted character
 * by character (ADR-0044) and `converted` is true; Traditional text passes through. Never use this to
 * read text that will be saved.
 */
export function resolveI18nDisplayEntry(
  value: I18N | undefined,
  chain: readonly string[],
  defaultLocale?: string,
): (ResolvedText & { converted?: true }) | undefined {
  const r = resolveI18nEntry(value, chain, defaultLocale);
  if (!r) return r;
  const text = toDisplayText(r.text, r.locale, chain);
  return text === r.text ? r : { ...r, text, converted: true };
}

/** Like `resolveI18n` for display: Simplified-only text is converted when the chain prefers Traditional. */
export function resolveI18nDisplay(
  value: I18N | undefined,
  chain: readonly string[],
  defaultLocale?: string,
): string | undefined {
  return resolveI18nDisplayEntry(value, chain, defaultLocale)?.text;
}

/**
 * Text for the reader: the first locale of the (expanded) chain that the value has, else the
 * default locale, else the first locale the value lists. A plain string is returned as is (it is
 * the default-locale text and the only text there is). Undefined only for a missing value.
 */
export function resolveI18n(
  value: I18N | undefined,
  chain: readonly string[],
  defaultLocale?: string,
): string | undefined {
  return resolveI18nEntry(value, chain, defaultLocale)?.text;
}

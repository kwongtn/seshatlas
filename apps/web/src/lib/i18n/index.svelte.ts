// UI strings and locale-aware formatting. `t()` reads the current locale from a rune, so markup that
// calls it re-renders when the locale changes. Content text from packs is resolved by the server in
// the user's content locale chain; this module is only the app's own voice.
import { formatInTz, registerTraditionalizer } from '@seshatlas/core';
import {
  type CatalogLocale,
  catalogs,
  LAZY_AREAS,
  LAZY_ZH_TW,
  type LazyArea,
  loadZhTw,
  type MessageKey,
} from './catalogs.js';
import { formatMessage, type Params } from './format.js';

export type { LazyArea, MessageKey } from './catalogs.js';
export type { Params } from './format.js';

export const UI_LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

let current = $state<CatalogLocale>('en');
/** Bumped when an area's strings arrive, so text already on screen re-renders. */
let arrived = $state(0);
const loaded = new Map<LazyArea, Promise<void>>();

/** The strings of an area that comes with its screens; route loads await it before rendering. */
export function loadArea(area: LazyArea): Promise<void> {
  let p = loaded.get(area);
  if (!p) {
    p = LAZY_AREAS[area]()
      .then(([enArea, zhArea]) => {
        Object.assign(catalogs.en, enArea.default);
        Object.assign(catalogs['zh-CN'], zhArea.default);
        arrived++;
      })
      .then(() => (wanted === 'zh-TW' || toHant ? areaZhTw(area) : undefined));
    p.catch(() => loaded.delete(area));
    loaded.set(area, p);
  }
  return p;
}

/** The zh-TW part of a lazy area that is kept out of the zh-TW group (LAZY_ZH_TW), added to the catalog. */
async function areaZhTw(area: LazyArea): Promise<void> {
  const load = LAZY_ZH_TW[area];
  if (!load) return;
  Object.assign(catalogs['zh-TW'], (await load()).default);
  arrived++;
}

// Traditional Chinese (ADR-0044) is generated, bigger than a screen needs and rarely wanted, so its
// catalogs and the Simplified -> Traditional table (@seshatlas/core/hant) load only when it is chosen.
let toHant: ((text: string) => string) | undefined;
const localeLoads = new Map<CatalogLocale, Promise<void>>();
const ready = (locale: CatalogLocale) => locale !== 'zh-TW' || toHant !== undefined;

/** The strings (and for zh-TW the converter) of a UI locale; the others ship in the first load. */
export function loadLocale(locale: CatalogLocale): Promise<void> {
  if (ready(locale)) return Promise.resolve();
  let p = localeLoads.get(locale);
  if (!p) {
    p = Promise.all([
      loadZhTw(),
      import('@seshatlas/core/hant'),
      ...[...loaded.keys()].map(areaZhTw),
    ]).then(([areas, hant]) => {
      for (const area of areas) Object.assign(catalogs['zh-TW'], area);
      toHant = hant.toTraditional;
      registerTraditionalizer(hant.toTraditional);
      arrived++;
    });
    p.catch(() => localeLoads.delete(locale));
    localeLoads.set(locale, p);
  }
  return p;
}

let wanted: CatalogLocale = 'en';
export const i18n = {
  get locale(): CatalogLocale {
    return current;
  },
  /** Takes effect at once, or when the locale's catalogs have arrived (the old language stays until then). */
  set locale(value: CatalogLocale) {
    wanted = value;
    if (typeof document !== 'undefined') document.documentElement.lang = value;
    if (ready(value)) current = value;
    else
      loadLocale(value).then(
        () => {
          if (wanted === value) current = value;
        },
        () => {
          if (wanted === value) current = 'zh-CN'; // offline without the chunk: the closest shipped language
        },
      );
  },
};

/** Sets the locale and waits until it shows (tests, and screens that must not flash the old language). */
export async function setUiLocale(locale: CatalogLocale): Promise<void> {
  i18n.locale = locale;
  await loadLocale(locale).catch(() => {});
}

/** `t` in a given locale (the chart region reads in its own language, ADR-0058); the interface keeps `t`. */
export function tIn(locale: CatalogLocale, key: MessageKey, params?: Params): string {
  void arrived;
  let src = catalogs[locale][key];
  if (src === undefined && locale === 'zh-TW') {
    // A key the generator has not converted yet: the Simplified text, converted on the spot.
    const zh = catalogs['zh-CN'][key];
    if (zh !== undefined) src = toHant ? toHant(zh) : zh;
  }
  return formatMessage(src ?? catalogs.en[key] ?? key, params, locale);
}

export function t(key: MessageKey, params?: Params): string {
  return tIn(current, key, params);
}

/** Simplified-only text (the lunar calendar's names) as the interface language shows it. */
export function zhText(text: string, locale: CatalogLocale | string = current): string {
  void arrived; // the Traditional table may arrive after the first paint
  return locale === 'zh-TW' && toHant ? toHant(text) : text;
}

/** The `lang` of such text: Traditional in a Traditional interface, else Simplified. */
export const zhLang = () => (current === 'zh-TW' ? 'zh-TW' : 'zh-CN');

/** The browser's preference among the shipped UI locales (first run, before settings exist). */
export function preferredUiLocale(languages: readonly string[] = navigator.languages): UiLocale {
  for (const tag of languages) {
    const lower = tag.toLowerCase();
    // Taiwan, Hong Kong, Macau and anything written Hant read Traditional; every other Chinese, Simplified.
    if (lower.startsWith('zh')) return /^zh-(tw|hk|mo|hant)(-|$)/.test(lower) ? 'zh-TW' : 'zh-CN';
    if (lower.startsWith('en')) return 'en';
  }
  return 'en';
}

/** A reading's time, in the reading's own zone (never the browser's). */
export function formatWhen(
  ts: string,
  tz: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string {
  try {
    return formatInTz(ts, tz, current, options);
  } catch {
    return ts;
  }
}

export function formatDay(ts: string, tz: string): string {
  return formatWhen(ts, tz, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat(current).format(n);
}

/** "in 3 days", "2 days ago", "today". */
export function formatRelativeDays(days: number): string {
  return new Intl.RelativeTimeFormat(current, { numeric: 'auto' }).format(Math.round(days), 'day');
}

const collators = new Map<string, Intl.Collator>();
export function compareText(a: string, b: string): number {
  let c = collators.get(current);
  if (!c) {
    c = new Intl.Collator(current, { sensitivity: 'base' });
    collators.set(current, c);
  }
  return c.compare(a, b);
}

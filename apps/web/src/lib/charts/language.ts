// The language of the charts, apart from the interface language (ADR-0058). The person's choice (`auto` follows the
// interface) is resolved once by the chart section and handed down by context, so every chart component reads its
// own words (labels, table headers, notes) in that language while the rest of the page keeps the interface language.
import { type ChartLanguageChoice, type ChartProviderId, chartLanguageFor } from '@seshatlas/core';
import { getContext, setContext } from 'svelte';
import { i18n, type MessageKey, type Params, tIn } from '../i18n/index.svelte.js';
import type { WesternLabels } from './labels.js';

export type ChartLang = 'zh-CN' | 'zh-TW' | 'en';
/** The closed list of chart ids (core's `CHART_PROVIDER_IDS`): a new id makes every exhaustive table below a compile error. */
export type ChartProvider = ChartProviderId;

/** The `default` of an exhaustive `switch` over `ChartProvider`: a new id fails the typecheck here, and throws if it gets past it. */
export function unhandledProvider(p: never): never {
  throw new Error(`Chart provider "${String(p)}" has no entry here`);
}

const KEY = Symbol('seshatlas.chart-language');

/** The language the charts are written in: the choice, or the interface language when it is `auto`. */
export const resolveChartLang = (choice: ChartLanguageChoice, uiLocale: string): ChartLang =>
  chartLanguageFor(choice, uiLocale);

interface ChartLangState {
  lang: () => ChartLang;
  /** The person chose it (not `auto`): `auto` keeps today's look of an English interface, so the extras of English wait for a choice. */
  chosen: () => boolean;
}

/** Set by the chart section for everything below it. */
export function provideChartLang(state: ChartLangState) {
  setContext(KEY, state);
}

const OUTSIDE: ChartLangState = {
  lang: () => resolveChartLang('auto', i18n.locale),
  chosen: () => false,
};

/** A getter (so markup that calls it follows a change); outside a chart section, the interface language. */
export function chartLang(): () => ChartLang {
  return (getContext<ChartLangState | undefined>(KEY) ?? OUTSIDE).lang;
}

/** Did the person choose the chart language? */
export function chartChosen(): () => boolean {
  return (getContext<ChartLangState | undefined>(KEY) ?? OUTSIDE).chosen;
}

/** `t` for chart markup: the chart language, with English then the key as the fallbacks `t` has. */
export function chartT(): (key: MessageKey, params?: Params) => string {
  const lang = chartLang();
  return (key, params) => tIn(lang(), key, params);
}

/** Does every body and aspect of a western pack have a name in `lang`? (Chinese needs a `zh`/`zh-CN` or `zh-TW` name.) */
export function packNamesIn(labels: WesternLabels, lang: ChartLang): boolean {
  if (!labels) return true; // a chart stored before the pack's labels were kept: the built-in names have all three
  const has = (names: Readonly<Record<string, string>> | undefined) =>
    !names ||
    (lang === 'en'
      ? names.en !== undefined
      : [names[lang], names['zh-CN'], names.zh].some((n) => n !== undefined));
  return [...Object.values(labels.bodies), ...Object.values(labels.aspects)].every(has);
}

/**
 * What a provider cannot do in a chart language, as the sentence to show with its chart (null: it does it fully).
 * 紫微's English names are the chart library's free translation (ADR-0046), 八字 terms are Chinese by nature (English
 * adds a gloss to the ten gods and the elements), and a western pack may lack a language for some of its names.
 */
export function languageNote(
  provider: ChartProvider,
  lang: ChartLang,
  labels?: WesternLabels,
  chosen = true,
): MessageKey | null {
  // `auto` in an English interface is how the charts always looked: Chinese 紫微 names and 八字 terms, English labels.
  switch (provider) {
    case 'ziwei':
      return lang === 'en' && chosen ? 'charts.lang.note.ziwei' : null;
    case 'bazi':
      return lang === 'en' && chosen ? 'charts.lang.note.bazi' : null;
    case 'western-astrology':
      return packNamesIn(labels, lang) ? null : 'charts.lang.note.western';
    case 'mesoamerican':
      // The sign and period names are the pack's own (Latin script in every language); the headings follow the chart language.
      return null;
    case 'hebrew':
      // The month and name spellings are the pack's own (Latin script, with the Hebrew letters beside them); the headings follow the chart language.
      return null;
    case 'human-design':
      // Ids and numbers only: nothing in the tab is a name that a language could change; the headings follow the chart language.
      return null;
    case 'vedic':
      // The names of a rashi, nakshatra, tithi and the rest are the pack's own (Latin spellings of the Sanskrit); the headings follow the chart language.
      return null;
    case 'feng-shui':
      // The names of a mansion, a mountain, a branch, a killing and a star are the pack's own (pinyin with the Chinese); the headings follow the chart language.
      return null;
    case 'kp':
      // The names of a sign, a nakshatra and a lord are the pack's own (Latin spellings of the Sanskrit); the headings follow the chart language.
      return null;
    case 'numerology':
    case 'gematria':
      // Numbers and the tradition's names only: the school and cipher names are in the payload's labels, the headings follow the chart language.
      return null;
    default:
      return unhandledProvider(provider);
  }
}

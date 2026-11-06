// The words of the 八字 tab in the chart language (ADR-0058), shared by the tables and the two pictures. Call it while a
// component initialises (it reads the chart language from the context); each helper follows a later change of language.
import { type Element, elementIn, tenGodIn } from '@seshatlas/core';
import { zhText } from '../i18n/index.svelte.js';
import { chartChosen, chartLang, chartT } from './language.js';

/** The class key of an element (the colour tokens are `--c-wood` ... `--c-water`, tokens.css). */
export const ELEMENT_KEY: Readonly<Record<Element, string>> = {
  木: 'wood',
  火: 'fire',
  土: 'earth',
  金: 'metal',
  水: 'water',
};

export function baziWords() {
  const t = chartT();
  const chart = chartLang();
  const chosen = chartChosen();
  // The characters are the calculation's, written Simplified. In a Traditional chart they are converted; in an English
  // one they stay Chinese (八字 terms are Chinese by nature) and the ten gods and elements gain their English gloss.
  // An English interface left on `auto` keeps the characters alone, as the page always did; the glosses wait for a choice.
  const gloss = () => (chart() === 'en' && !chosen() ? 'zh-CN' : chart());
  return {
    t,
    chart,
    /** The `lang` of the calculation's own words. */
    lang: () => (chart() === 'zh-TW' ? ('zh-TW' as const) : ('zh-CN' as const)),
    // The converter reads 丑 as 醜 (ugly); in 八字 it is only ever the branch 丑, written the same in Traditional.
    zh: (s: string) => zhText(s, chart()).replaceAll('醜', '丑'),
    god: (s: string) => (s ? tenGodIn(s, gloss()) : s),
    elem: (e: Element) => elementIn(e, gloss()),
  };
}

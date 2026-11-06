// The language of the charts for a screen outside the Charts section (the person-page card, the print view): the person's
// choice from the settings (`auto` follows the interface), handed down by context as EntityCharts does. Call while initialising.
import { chartLanguageChoice } from '@seshatlas/core';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { provideChartLang, resolveChartLang } from './language.js';

export function provideChartLangFromSettings() {
  const choice = () => chartLanguageChoice(settings.current?.charts);
  const lang = () => resolveChartLang(choice(), i18n.locale);
  provideChartLang({ lang, chosen: () => choice() !== 'auto' });
  return { lang, choice };
}

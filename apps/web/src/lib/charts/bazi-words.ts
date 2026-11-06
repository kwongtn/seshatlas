// The words of the 八字 tab in the chart language (ADR-0058), shared by the tables and the two pictures. Call it while a
// component initialises (it reads the chart language from the context); each helper follows a later change of language.
import { type Element, elementIn, tenGodIn } from '@seshatlas/core';
import type { BaziStrings } from '@seshatlas/core/chartviz';
import { zhText } from '../i18n/index.svelte.js';
import { chartChosen, chartLang, chartT } from './language.js';

const keep = (...names: string[]) => Object.fromEntries(names.map((n) => [n, `{${n}}`]));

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
    /** The language the scenes are built in: `chart()`, but `zh-CN` (no glosses) for an English interface left on `auto`. */
    gloss,
    /** The `lang` of the calculation's own words. */
    lang: () => (chart() === 'zh-TW' ? ('zh-TW' as const) : ('zh-CN' as const)),
    // The converter reads 丑 as 醜 (ugly); in 八字 it is only ever the branch 丑, written the same in Traditional.
    zh: (s: string) => zhText(s, chart()).replaceAll('醜', '丑'),
    god: (s: string) => (s ? tenGodIn(s, gloss()) : s),
    elem: (e: Element) => elementIn(e, gloss()),
    /** What the two core scenes print besides the calculation's own characters (the catalogs), in the chart language. */
    strings: (): BaziStrings => ({
      title: t('charts.bz.fig.title'),
      desc: t('charts.bz.fig.desc'),
      skyTitle: t('charts.bz.fig.skyTitle'),
      skyDesc: t('charts.bz.fig.skyDesc'),
      note: t('charts.bz.fig.note'),
      sep: chart() === 'en' ? ', ' : '、',
      positions: {
        year: t('charts.bz.year'),
        month: t('charts.bz.month'),
        day: t('charts.bz.day'),
        hour: t('charts.bz.hour'),
      },
      rowTenGod: t('charts.bz.fig.rowTenGod'),
      rowStem: t('charts.bz.fig.rowStem'),
      rowBranch: t('charts.bz.fig.rowBranch'),
      rowHidden: t('charts.bz.fig.rowHidden'),
      rowNayin: t('charts.bz.fig.rowNayin'),
      rowStage: t('charts.bz.fig.rowStage'),
      luck: t('charts.bz.luck'),
      forward: t('charts.bz.fig.forward'),
      backward: t('charts.bz.fig.backward'),
      startAge: t('charts.bz.fig.startAge'),
      age: t('charts.bz.fig.age'),
      current: t('charts.bz.current'),
      elements: t('charts.bz.fig.elements'),
      trueSolar: t('charts.bz.fig.trueSolar'),
      lateZi: t('charts.bz.fig.lateZi'),
      jieDay: t('charts.bz.fig.jieDay'),
      yunMinute: t('charts.bz.fig.yunMinute'),
      // The scene fills these in: the catalog's placeholders are handed back as they are.
      sunLine: t('charts.bz.fig.sunLine', keep('sun', 'branch', 'from', 'to')),
      sidereal: t('charts.bz.fig.sidereal', keep('degrees')),
      differs: t('charts.bz.fig.differs', keep('sector', 'pillar')),
    }),
  };
}

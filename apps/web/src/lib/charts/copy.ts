// Copying a chart as text is a sensitive export (SPEC §10.5): it carries birth data. It follows the same
// gate as a bundle: the person's consent must allow exports, and a pseudonymized or stripped person's
// birth data stays in the app unless the owner chose to keep it. The server is the authority: it repeats the
// gate and writes the ExportRecord (ADR-0050); this file only decides what the page offers.
import type { EntityConsentState } from '@seshatlas/core';
import type { MessageKey } from '../i18n/index.svelte.js';
import type { ChartProvider } from './language.js';

/** The name of each chart provider, as the tabs and the "what left" list show it. A new id without a label does not compile. */
export const CHART_TAB: Record<ChartProvider, MessageKey> = {
  ziwei: 'charts.tab.ziwei',
  bazi: 'charts.tab.bazi',
  'western-astrology': 'charts.tab.western',
  mesoamerican: 'charts.tab.mesoamerican',
  hebrew: 'charts.tab.hebrew',
  'human-design': 'charts.tab.humanDesign',
  vedic: 'charts.tab.vedic',
  'feng-shui': 'charts.tab.fengShui',
  numerology: 'charts.tab.numerology',
  gematria: 'charts.tab.gematria',
  kp: 'charts.tab.kp',
};

/** The tab name of an id read from stored data (a record may name an id this version does not know): the section title then. */
export const chartTabKey = (id: string): MessageKey =>
  Object.hasOwn(CHART_TAB, id) ? CHART_TAB[id as ChartProvider] : 'charts.title';

export type CopyGate = 'ok' | 'consent' | 'birth';

export function copyGate(
  consent: Pick<EntityConsentState, 'export_allowed' | 'redaction_min'>,
  keepBirthData: boolean,
): CopyGate {
  if (!consent.export_allowed) return 'consent';
  return consent.redaction_min === 'none' || keepBirthData ? 'ok' : 'birth';
}

export type CopyLanguage = 'auto' | 'zh-CN' | 'zh-TW' | 'en';

export type ServerCopyLanguage = 'zh-CN' | 'zh-TW' | 'en';

/** The language the server renders the copy in; `auto` follows the chart language (ADR-0058; English where that has no chart text). */
export function copyLanguage(language: CopyLanguage, chartLocale: string): ServerCopyLanguage {
  const want = language === 'auto' ? chartLocale : language;
  return want === 'zh-CN' || want === 'zh-TW' ? want : 'en';
}

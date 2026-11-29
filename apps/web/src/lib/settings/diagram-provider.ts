// The name of the chart a diagram pack draws, from the words of the chart tabs (the picker and the import review say it).
import type { DiagramPackSummary } from '@seshatlas/core';
import type { MessageKey } from '../i18n/index.svelte.js';

export const PROVIDER_KEY = {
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
} as const satisfies Record<DiagramPackSummary['provider'], MessageKey>;

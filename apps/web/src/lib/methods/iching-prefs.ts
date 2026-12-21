// How this person sees and enters I Ching casts (ADR-0161): the `iching` group of the settings, with the traditional way for
// whatever is absent. Read where it is drawn or typed, so a change in Settings reaches an open entry without a reload.
import {
  DEFAULT_ICHING,
  type HexagramRef,
  hexagramNumber,
  type IChingSettings,
} from '@seshatlas/core';
import { t } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';

export function ichingPrefs(): IChingSettings {
  return { ...DEFAULT_ICHING, ...settings.current?.iching };
}

/** The number of a hexagram in the order the person chose; null when the method's table does not have it. */
export function shownNumber(hex: Pick<HexagramRef, 'number' | 'lines'>): number | null {
  const order = ichingPrefs().hexagram_order;
  return order === 'king-wen' || hex.number === null
    ? hex.number
    : hexagramNumber(order, hex.lines);
}

/** "Hexagram 11", or "Hexagram 8 (Fu Xi order)" when the person numbers them another way; null for a hexagram the table lacks. */
export function hexagramLabel(hex: Pick<HexagramRef, 'number' | 'lines'>): string | null {
  const n = shownNumber(hex);
  const order = ichingPrefs().hexagram_order;
  if (n === null) return null;
  return order === 'king-wen'
    ? t('hexagram.number', { n })
    : t('hexagram.numberIn', { n, order: t('iching.order', { order }) });
}

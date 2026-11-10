// The layers of the 紫微 time stack (plan 5.2) and how they relate to the kit's step units. Pure: no Svelte, no clock, no network.
// Names and indexes only (P2). 流分 and 流秒 are the extension by analogy (plan 5.4): they exist only behind the toggle.
import type { ZiweiPeriodName } from '@seshatlas/core/chartviz';
import type { MessageKey } from '../../i18n/index.svelte.js';
import { fallbackUnit, type Unit } from '../granularity.js';

/** The six layers iztro has, then the two it does not. */
export const FLOW_LAYERS = ['decadal', 'age', 'yearly', 'monthly', 'daily', 'hourly'] as const;
export const SLICE_LAYERS = ['liu_fen', 'liu_miao'] as const;
export const LAYER_IDS = [...FLOW_LAYERS, ...SLICE_LAYERS] as const;
export type FlowLayerId = (typeof FLOW_LAYERS)[number];
export type SliceLayerId = (typeof SLICE_LAYERS)[number];
export type LayerId = (typeof LAYER_IDS)[number];

export const isLayerId = (v: unknown): v is LayerId =>
  typeof v === 'string' && (LAYER_IDS as readonly string[]).includes(v);
export const isSliceLayer = (l: LayerId): l is SliceLayerId =>
  (SLICE_LAYERS as readonly string[]).includes(l);

/** The layer bar, in order: the Chinese name leads (a name, glossed in words by M8's rule), the gloss is the catalog's. */
export const LAYER_LABEL: Record<LayerId, MessageKey> = {
  decadal: 'learn.zw.layer.decadal',
  age: 'learn.zw.layer.age',
  yearly: 'learn.zw.layer.yearly',
  monthly: 'learn.zw.layer.monthly',
  daily: 'learn.zw.layer.daily',
  hourly: 'learn.zw.layer.hourly',
  liu_fen: 'learn.zw.layer.liu_fen',
  liu_miao: 'learn.zw.layer.liu_miao',
};

/** The period the picture builder reads (`payload.horoscope[period]`): a slice is drawn as the 流时 of the builder, renamed. */
export const PERIOD_OF: Record<LayerId, Exclude<ZiweiPeriodName, 'natal'>> = {
  decadal: 'decadal',
  age: 'age',
  yearly: 'yearly',
  monthly: 'monthly',
  daily: 'daily',
  hourly: 'hourly',
  liu_fen: 'hourly',
  liu_miao: 'hourly',
};

/** The layer that goes with a step size (the 小限 shares the year with the 流年). */
export const LAYER_OF_UNIT: Record<Unit, LayerId> = {
  decade: 'decadal',
  year: 'yearly',
  month: 'monthly',
  day: 'daily',
  shichen: 'hourly',
  slice10m: 'liu_fen',
  slice50s: 'liu_miao',
};
/** The step size a layer is stepped in. */
export const UNIT_OF_LAYER: Record<LayerId, Unit> = {
  decadal: 'decade',
  age: 'year',
  yearly: 'year',
  monthly: 'month',
  daily: 'day',
  hourly: 'shichen',
  liu_fen: 'slice10m',
  liu_miao: 'slice50s',
};

/** The layers the bar offers: the slices only while the extension toggle is on. */
export const layersShown = (extension: boolean): LayerId[] =>
  extension ? [...LAYER_IDS] : [...FLOW_LAYERS];

/** Turning the extension off while a slice layer is chosen falls back to 流时 (like the step size does). */
export const layerFallback = (layer: LayerId, extension: boolean): LayerId =>
  isSliceLayer(layer) && !extension
    ? LAYER_OF_UNIT[fallbackUnit(UNIT_OF_LAYER[layer], false)]
    : layer;

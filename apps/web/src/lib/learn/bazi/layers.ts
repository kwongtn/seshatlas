// The layers of the 八字 time stack (plan 5.2) and how they relate to the kit's step units. Pure: no Svelte, no clock, no network.
// Names and indexes only (P2). 八字 stops at the hour pillar (plan 5.4): there is no layer below 流时.
import type { MessageKey } from '../../i18n/index.svelte.js';
import type { Unit } from '../granularity.js';

/** The layer bar, in order. 小运 is offered only while the item has one (a birth time is known and the year is not before the birth). */
export const LAYER_IDS = ['dayun', 'xiaoyun', 'liunian', 'liuyue', 'liuri', 'liushi'] as const;
export type LayerId = (typeof LAYER_IDS)[number];
export const isLayerId = (v: unknown): v is LayerId =>
  typeof v === 'string' && (LAYER_IDS as readonly string[]).includes(v);

export const LAYER_LABEL: Record<LayerId, MessageKey> = {
  dayun: 'learn.bz.layer.dayun',
  xiaoyun: 'learn.bz.layer.xiaoyun',
  liunian: 'learn.bz.layer.liunian',
  liuyue: 'learn.bz.layer.liuyue',
  liuri: 'learn.bz.layer.liuri',
  liushi: 'learn.bz.layer.liushi',
};

/** The layer that goes with a step size (the 小运 shares the year with the 流年 and is chosen on the bar). */
export const LAYER_OF_UNIT: Partial<Record<Unit, LayerId>> = {
  decade: 'dayun',
  year: 'liunian',
  month: 'liuyue',
  day: 'liuri',
  shichen: 'liushi',
};
/** The step size a layer is stepped in. */
export const UNIT_OF_LAYER: Record<LayerId, Unit> = {
  dayun: 'decade',
  xiaoyun: 'year',
  liunian: 'year',
  liuyue: 'month',
  liuri: 'day',
  liushi: 'shichen',
};

/** The flowing pillars the picture and the table show for a layer: the stack grows downwards (流年, then 流月 ...); 小运 stands alone. */
export type FlowColumn = 'xiaoyun' | 'liunian' | 'liuyue' | 'liuri' | 'liushi';
export const COLUMNS_OF: Record<LayerId, readonly FlowColumn[]> = {
  dayun: [],
  xiaoyun: ['xiaoyun'],
  liunian: ['liunian'],
  liuyue: ['liunian', 'liuyue'],
  liuri: ['liunian', 'liuyue', 'liuri'],
  liushi: ['liunian', 'liuyue', 'liuri', 'liushi'],
};
export const COLUMN_LABEL: Record<FlowColumn, MessageKey> = {
  xiaoyun: 'learn.bz.col.xiaoyun',
  liunian: 'learn.bz.col.liunian',
  liuyue: 'learn.bz.col.liuyue',
  liuri: 'learn.bz.col.liuri',
  liushi: 'learn.bz.col.liushi',
};

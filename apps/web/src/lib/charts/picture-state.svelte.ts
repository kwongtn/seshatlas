// What the pictures on the page are showing right now, handed up to the Charts section by context so the "Save as a picture"
// dialog sends exactly that (ADR-0073): the Western layers and detail, the 紫微 period, layout, 神煞 rows and 飞化 palace, the
// 八字 pillar order. Each picture publishes its own live choices and withdraws them when it goes. Bounded values only: the
// dialog never sends a string, and nothing here is a setting of its own.
import type { ChartExportBody } from '@seshatlas/core';
import type { VedicDivision } from '@seshatlas/core/chartviz';
import { getContext, setContext } from 'svelte';

type Options = NonNullable<ChartExportBody['options']>;

export interface PictureState {
  /** `glyphs` when the written details are off. `layers` has every layer, on or off, as the picture has it. */
  western: { density: 'glyphs' | 'labelled'; layers: NonNullable<Options['layers']> } | null;
  ziwei: {
    period: NonNullable<Options['period']>;
    layout: 'horizontal' | 'vertical';
    gods: boolean;
    /** The palace (0 is 寅) whose 飞化 lines are drawn, when one is pinned. */
    flyFrom?: number | undefined;
  } | null;
  bazi: { order: 'ltr' | 'rtl' } | null;
  /**
   * The Vedic tab: its detail (what the file shows) and the picture on the page (which file the dialog opens on, which print view the link
   * opens; not an option): the North and South squares (MM.5f), the dasha bars and the nakshatra ring (MM.D, wave 2).
   */
  vedic: {
    density: 'glyphs' | 'labelled' | 'full';
    layout: 'north' | 'south' | 'dasha' | 'nakshatra';
    /** The division the squares draw (V-3): `d1`, the birth chart, or one the payload holds; an option of the two square files. */
    division?: VedicDivision | undefined;
  } | null;
  /** The Mesoamerican tab's birth-day picture: its detail (the only option of that file). */
  mesoamerican: { density: 'glyphs' | 'labelled' | 'full' } | null;
  /** The Numerology and Hebrew tabs' pictures (MM.D, wave 2): the detail, the only option of each file. */
  numerology: { density: 'glyphs' | 'labelled' | 'full' } | null;
  hebrew: { density: 'glyphs' | 'labelled' | 'full' } | null;
  /**
   * The Feng Shui tab's pictures: the detail, which end is at the top and the plate drawn (the options of the two files), and the
   * figure the dialog opens on (the compass when the chart holds one, else the plate).
   */
  fengshui: {
    density: 'glyphs' | 'labelled' | 'full';
    orientation: 'south_up' | 'north_up';
    plate: 'natal' | 'annual' | 'monthly';
    kind: 'fengshui-mansions' | 'fengshui-plate';
  } | null;
}

const KEY = Symbol('seshatlas.picture-state');

/** Set by the Charts section for everything below it. */
export function providePictureState(): PictureState {
  const state = $state<PictureState>({
    western: null,
    ziwei: null,
    bazi: null,
    vedic: null,
    mesoamerican: null,
    numerology: null,
    hebrew: null,
    fengshui: null,
  });
  setContext(KEY, state);
  return state;
}

/** The section's state, or undefined where a picture is shown on its own (the print view, a test). */
export const pictureState = (): PictureState | undefined => getContext<PictureState>(KEY);

/** The `options` of the export request for one picture: what it shows now, or `{}` (the defaults) when nothing was published. */
export function exportOptions(
  kind: ChartExportBody['chart'],
  state: PictureState | undefined,
): Options {
  if (!state) return {};
  if (kind === 'western' && state.western)
    return { density: state.western.density, layers: { ...state.western.layers } };
  if (kind === 'ziwei' && state.ziwei) {
    const z = state.ziwei;
    return {
      period: z.period,
      layout: z.layout,
      gods: z.gods,
      ...(z.flyFrom === undefined ? {} : { fly_from: z.flyFrom }),
    };
  }
  if (kind === 'bazi-pillars' && state.bazi) return { order: state.bazi.order };
  if (
    (kind === 'vedic-north' ||
      kind === 'vedic-south' ||
      kind === 'vedic-dasha' ||
      kind === 'vedic-nakshatra') &&
    state.vedic
  )
    return {
      density: state.vedic.density,
      // Only the squares have the option, and `d1` (the default) is left out: the request is what it was before the option existed.
      ...((kind === 'vedic-north' || kind === 'vedic-south') &&
      state.vedic.division &&
      state.vedic.division !== 'd1'
        ? { division: state.vedic.division }
        : {}),
    };
  if (kind === 'numerology-pinnacles' && state.numerology)
    return { density: state.numerology.density };
  if (kind === 'hebrew-year' && state.hebrew) return { density: state.hebrew.density };
  if (kind === 'mesoamerican-birth' && state.mesoamerican)
    return { density: state.mesoamerican.density };
  if (kind === 'fengshui-mansions' && state.fengshui)
    return { density: state.fengshui.density, orientation: state.fengshui.orientation };
  if (kind === 'fengshui-plate' && state.fengshui)
    return {
      density: state.fengshui.density,
      orientation: state.fengshui.orientation,
      plate: state.fengshui.plate,
    };
  return {};
}

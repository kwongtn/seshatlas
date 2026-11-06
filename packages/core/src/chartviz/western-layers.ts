// The layers of the Western wheel and what each one draws (ADR-0066). The list is the order of the layer toggles in the
// app; the scene draws them in this order too, with the always-on `bodies` between `aspects-minor` and `degrees`.
import type { Density } from './scene.js';

export const WESTERN_LAYERS = [
  'signs',
  'houses',
  'angles',
  'aspects-major',
  'aspects-minor',
  'degrees',
  'retrograde',
  'aspect-grid',
  'transit',
] as const;
export type WesternLayer = (typeof WESTERN_LAYERS)[number];
export type WesternLayerChoice = Partial<Record<WesternLayer, boolean>>;

/** Visible by default: all but the minor aspects, the degree labels and the transit ring (the caller asks for it). */
export const DEFAULT_WESTERN_LAYERS: Readonly<Record<WesternLayer, boolean>> = {
  signs: true,
  houses: true,
  angles: true,
  'aspects-major': true,
  'aspects-minor': false,
  degrees: false,
  retrograde: true,
  'aspect-grid': true,
  transit: false,
};

/** What a caller who passes no `layers` gets: the wheel of ADR-0064, every aspect, no grid, no transit. */
export const CLASSIC_LAYERS: Readonly<Record<WesternLayer, boolean>> = {
  ...DEFAULT_WESTERN_LAYERS,
  'aspects-minor': true,
  'aspect-grid': false,
};

/** These two change the size of the picture (a ring outside, a grid below), so a switch rebuilds the scene. */
export const CANVAS_LAYERS: readonly WesternLayer[] = ['aspect-grid', 'transit'];

/** The choice over the defaults; the full density shows the degrees unless the caller says otherwise. */
export function resolveLayers(
  choice: WesternLayerChoice,
  density: Density,
): Record<WesternLayer, boolean> {
  const out = { ...DEFAULT_WESTERN_LAYERS, degrees: density === 'full' };
  for (const l of WESTERN_LAYERS) {
    const v = choice[l];
    if (typeof v === 'boolean') out[l] = v;
  }
  return out;
}

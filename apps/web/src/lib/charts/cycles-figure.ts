// What the pictures of the cycles family (MM.D: the Mesoamerican birth day, the two Feng Shui pictures) share: the three details a
// picture can be drawn at, the same three words the export route takes as `density`.
export type CycleDensity = 'glyphs' | 'labelled' | 'full';
export const CYCLE_DENSITIES = [
  'glyphs',
  'labelled',
  'full',
] as const satisfies readonly CycleDensity[];

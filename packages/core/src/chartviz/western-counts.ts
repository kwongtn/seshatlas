// Element and modality counts of the natal chart (ADR-0066): arithmetic over the signs, counts only. No reading, no
// "strong" or "weak": the numbers are all there is. The web draws them as bars in HTML.
//
// Which bodies count: every body of `natal.bodies`, which is what the positions table shows (the ten planets, the
// nodes, Lilith and any asteroid the person chose), each once. The angles are left out: they have their own table and
// exist only with a birth place, so a count must not change with the privacy gate. The sign is the payload's, so a
// sidereal chart counts its sidereal signs.
import { ZODIAC_SIGNS, type ZodiacSign } from '../providers/moon.js';
import type { WesternPayload } from '../providers/western.js';

export const WESTERN_ELEMENTS = ['fire', 'earth', 'air', 'water'] as const;
export const WESTERN_MODALITIES = ['cardinal', 'fixed', 'mutable'] as const;
export type WesternElement = (typeof WESTERN_ELEMENTS)[number];
export type WesternModality = (typeof WESTERN_MODALITIES)[number];

// The zodiac starts at Aries: the element cycles with period four (fire, earth, air, water), the modality with three.
const ELEMENT_OF = (s: ZodiacSign): WesternElement =>
  WESTERN_ELEMENTS[ZODIAC_SIGNS.indexOf(s) % 4] as WesternElement;
const MODALITY_OF = (s: ZodiacSign): WesternModality =>
  WESTERN_MODALITIES[ZODIAC_SIGNS.indexOf(s) % 3] as WesternModality;

export const westernElementKey = (e: WesternElement) => `western.element.${e}`;
export const westernModalityKey = (m: WesternModality) => `western.modality.${m}`;

export type WesternCounts = {
  elements: Record<WesternElement, number>;
  modalities: Record<WesternModality, number>;
  /** How many bodies were counted (the sum of each of the two groups). */
  total: number;
};

/** The counts, or null when there is no natal chart. */
export function westernCounts(payload: WesternPayload): WesternCounts | null {
  const natal = payload.natal;
  if (natal?.status !== 'ok') return null;
  const elements = { fire: 0, earth: 0, air: 0, water: 0 };
  const modalities = { cardinal: 0, fixed: 0, mutable: 0 };
  for (const b of natal.bodies) {
    elements[ELEMENT_OF(b.sign)]++;
    modalities[MODALITY_OF(b.sign)]++;
  }
  return { elements, modalities, total: natal.bodies.length };
}

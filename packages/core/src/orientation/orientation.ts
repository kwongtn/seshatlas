// Orientation derivation (SPEC §5.6, §6.3). Pure; the only place degrees are normalised.
import type {
  DeckCard,
  DeckManifest,
  Lenient,
  OrientationBand,
  OrientationModel,
} from '../packs/types.js';

/** Any orientation model shape: generated pack type, Zod API type, or parsed JSON. */
export type OrientationModelInput = Lenient<OrientationModel>;
type Model = OrientationModelInput;

export interface DerivedOrientation {
  /** `upright`, `reversed`, a band key, or `deg:<0..359>` for continuous models. */
  key: string;
  /** The band's `fallback` (banded models only), used by meaning resolution. */
  fallback?: string;
}

export const NO_ORIENTATION: Readonly<OrientationModel> = Object.freeze({ type: 'none' as const });

/**
 * Normalise any finite angle to [0, 360): 360 -> 0, -15 -> 345, -0 -> 0, 720.5 -> 0.5. Values
 * that round up to 360 in floating point (e.g. -1e-15) become 0. Non-finite input throws.
 */
export function normalizeDegrees(deg: number): number {
  if (!Number.isFinite(deg)) throw new RangeError(`rotation must be a finite number, got ${deg}`);
  const r = ((deg % 360) + 360) % 360;
  return r === 360 || r === 0 ? 0 : r;
}

/** The model that applies to `card`: `reversible: false` forces `none`; a per-card model wins. */
export function orientationModelFor(
  deck: Lenient<Pick<DeckManifest, 'orientation_model'>>,
  card?: Lenient<Pick<DeckCard, 'reversible' | 'orientation_model'>>,
): Model {
  if (card?.reversible === false) return NO_ORIENTATION;
  return card?.orientation_model ?? deck.orientation_model;
}

/** Whether `deg` (already normalised) lies in the band's half-open range, wrapping when from > to. */
export function bandContains(band: Pick<OrientationBand, 'from' | 'to'>, deg: number): boolean {
  if (band.from === band.to) return false;
  return band.from < band.to
    ? deg >= band.from && deg < band.to
    : deg >= band.from || deg < band.to;
}

/** Derive the orientation key for a rotation (SPEC §5.6 rules 3-6). */
export function deriveOrientation(model: Model, rotationDeg: number): DerivedOrientation {
  const deg = normalizeDegrees(rotationDeg);
  switch (model.type) {
    case 'none':
      return { key: 'upright' };
    case 'binary':
      return { key: binaryKey(deg) };
    case 'continuous':
      return { key: `deg:${Math.round(deg) % 360}` };
    case 'banded': {
      const band = (model.bands ?? []).find((b) => bandContains(b, deg));
      if (!band) throw new RangeError(`orientation bands do not cover ${deg} degrees`);
      return band.fallback === undefined
        ? { key: band.key }
        : { key: band.key, fallback: band.fallback };
    }
  }
}

/** Derive for a card of a deck: `orientationModelFor` then `deriveOrientation`. */
export function deriveCardOrientation(
  deck: Lenient<Pick<DeckManifest, 'orientation_model'>>,
  card: Lenient<Pick<DeckCard, 'reversible' | 'orientation_model'>> | undefined,
  rotationDeg: number,
): DerivedOrientation {
  return deriveOrientation(orientationModelFor(deck, card), rotationDeg);
}

// [315,45) upright and [135,225) reversed are exactly "nearest of 0 and 180"; exact ties
// (90 and 270) resolve to upright, the key every fallback chain ends in (ADR-0004).
function binaryKey(deg: number): 'upright' | 'reversed' {
  return Math.abs(deg - 180) < Math.min(deg, 360 - deg) ? 'reversed' : 'upright';
}

/** The keys a model can produce, in model order (continuous: none are enumerable). */
export function orientationKeys(model: Model): string[] {
  switch (model.type) {
    case 'none':
      return ['upright'];
    case 'binary':
      return ['upright', 'reversed'];
    case 'banded':
      return (model.bands ?? []).map((b) => b.key);
    case 'continuous':
      return [];
  }
}

/** Centre of a key's range in degrees, for the dial: binary 0/180, band middle (wrap-aware), `deg:n`. */
export function bandCenter(model: Model, key: string): number | undefined {
  switch (model.type) {
    case 'none':
      return key === 'upright' ? 0 : undefined;
    case 'binary':
      return key === 'upright' ? 0 : key === 'reversed' ? 180 : undefined;
    case 'continuous': {
      const m = /^deg:(\d{1,3})$/.exec(key);
      return m && Number(m[1]) < 360 ? Number(m[1]) : undefined;
    }
    case 'banded': {
      const band = model.bands?.find((b) => b.key === key);
      if (!band) return undefined;
      const width = band.from < band.to ? band.to - band.from : 360 - band.from + band.to;
      return normalizeDegrees(band.from + width / 2);
    }
  }
}

/**
 * Snap a dial angle to what the model stores: `none` -> 0, `binary` -> 0 or 180 (SPEC §5.6 rule 4),
 * `banded`/`continuous` -> rounded to `step` degrees (default 1) in [0, 360).
 */
export function snapRotation(model: Model, rotationDeg: number, step = 1): number {
  const deg = normalizeDegrees(rotationDeg);
  if (model.type === 'none') return 0;
  if (model.type === 'binary') return binaryKey(deg) === 'upright' ? 0 : 180;
  if (!(step > 0)) throw new RangeError(`step must be positive, got ${step}`);
  return normalizeDegrees(Math.round(deg / step) * step);
}

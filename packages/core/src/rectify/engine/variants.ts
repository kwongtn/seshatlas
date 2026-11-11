// MRE engine/ (E2a): the combinations a search tries (civil rule x school x gender x place), contracts 3 and 4.2.
import { type CaseSettings, RECTIFY_LIMITS, type VariantKey } from '../types.js';
import { RectifyRangeError } from './limits.js';

/** `civil|school|gender|place`; a case with no place has `-` (ids are plain slugs, so neither `|` nor `-` can occur in one). */
export const variantKey = (v: VariantKey): string =>
  `${v.civil}|${v.school}|${v.gender}|${v.place ?? '-'}`;

/**
 * Every variant of a case, sorted by `variantKey`. Gender `unknown` tries both. With no place the `lmt` civil rule is dropped
 * (it needs a longitude), so the result can be empty when every civil rule was `lmt`. Over `max_variants` it throws.
 */
export function variantsOf(settings: CaseSettings): VariantKey[] {
  const places = settings.places.length ? settings.places.map((p) => p.id) : [null];
  const civil = settings.places.length
    ? settings.civil
    : settings.civil.filter((c) => c.kind !== 'lmt');
  const genders = settings.gender === 'unknown' ? (['female', 'male'] as const) : [settings.gender];
  if (
    civil.length * settings.schools.length * genders.length * places.length >
    RECTIFY_LIMITS.max_variants
  )
    throw new RectifyRangeError('VARIANTS_TOO_MANY', 'Too many variants to search');
  // A Map by key: two variants with the same ids would be one search, not two.
  const byKey = new Map<string, VariantKey>();
  for (const c of civil)
    for (const s of settings.schools)
      for (const gender of genders)
        for (const place of places) {
          const v: VariantKey = { civil: c.id, school: s.id, gender, place };
          byKey.set(variantKey(v), v);
        }
  return [...byKey.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v);
}

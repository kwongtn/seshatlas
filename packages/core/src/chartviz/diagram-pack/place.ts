// The static place check (chart-plugins.md 5.5, ADR-0134). An export may leave without the birth place (the place gate); the server then
// builds the payload with `withholdPlace`. A pack chooses its own node keys, so the key scan of the built-in pictures (`PLACE_KEY`)
// cannot carry over: the check is on what the template can READ. `reads` is the whole list of pointers the template may follow (the
// compiler refuses any pointer outside it), so a pack that can read a place-derived field must say `reads_place: true`.
//
// FAIL CLOSED. For the four providers the server gates (PLACE_GATED: western-astrology, hebrew, vedic, kp) a `reads` pattern counts
// as place-derived unless it lies inside a small allow-list of fields that are known not to depend on the place. A new payload field
// is therefore place-derived until somebody reads it and adds it here. The other providers never carry a place.
import type { DiagramProvider } from './types.js';

/** The providers whose payload may hold the place (the server's `PLACE_GATED`; a test holds the lists equal). */
export const PLACE_GATED_PROVIDERS = ['western-astrology', 'hebrew', 'vedic', 'kp'] as const;

/**
 * Pointer patterns (`*` is one segment) known to be free of the place, per gated provider. Each was read in the payload type of its
 * provider (`providers/western.ts`, `hebrew.ts`, `vedic.ts`, `kp.ts`): the bodies' longitudes and signs, the names, the options.
 * Deliberately short. A body's `house` and `natal_house`, the houses, the angles, the lots and everything built on the Ascendant are not here.
 */
const PLACE_FREE: Readonly<Record<(typeof PLACE_GATED_PROVIDERS)[number], readonly string[]>> = {
  'western-astrology': [
    '/natal/bodies/*/body',
    '/natal/bodies/*/longitude',
    '/natal/bodies/*/sign',
    '/natal/bodies/*/degree',
    '/natal/bodies/*/retrograde',
    '/transit/*/body',
    '/transit/*/longitude',
    '/transit/*/sign',
    '/transit/*/degree',
    '/transit/*/retrograde',
    '/labels/bodies',
    '/labels/aspects',
    '/as_of',
  ],
  hebrew: ['/labels/months', '/options'],
  vedic: [
    '/grahas/*/body',
    '/grahas/*/longitude',
    '/grahas/*/rashi',
    '/grahas/*/degree',
    '/grahas/*/nakshatra',
    '/grahas/*/pada',
    '/grahas/*/retrograde',
    '/labels',
    '/options',
  ],
  kp: [
    '/planets/*/body',
    '/planets/*/longitude',
    '/planets/*/sign_lord',
    '/planets/*/star_lord',
    '/planets/*/sub_lord',
    '/labels',
    '/options',
  ],
};

const segs = (p: string): string[] => p.split('/').slice(1);

/** True when the pattern lies inside an allow-list entry (it reads no more than that entry). */
function insideAllowed(pattern: readonly string[], allowed: readonly string[]): boolean {
  return allowed.some((a) => {
    const s = segs(a);
    return (
      pattern.length >= s.length && s.every((x, i) => x === '*' || x === pattern[i]) // the pattern is the entry or deeper
    );
  });
}

/** What the provider's place-derived fields make of a pack's `reads`: true when any pattern can read the place. */
export function derivedReadsPlace(
  provider: DiagramProvider,
  reads: readonly (readonly string[])[],
): boolean {
  if (!(PLACE_GATED_PROVIDERS as readonly string[]).includes(provider)) return false;
  const allow = PLACE_FREE[provider as (typeof PLACE_GATED_PROVIDERS)[number]];
  return reads.some((r) => !insideAllowed(r, allow));
}

/** Used by tests: the allow-list of a provider, and that every entry is a pointer pattern. */
export const placeFreePatterns = (provider: DiagramProvider): readonly string[] =>
  (PLACE_GATED_PROVIDERS as readonly string[]).includes(provider)
    ? PLACE_FREE[provider as (typeof PLACE_GATED_PROVIDERS)[number]]
    : [];

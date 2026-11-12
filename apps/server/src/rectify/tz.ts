// MRE R2a: the civil-time input of a server derive (docs/handoffs/mre-contracts.md 7.5, 6.1). The engine never asks ICU anything: whoever holds
// the case resolves the UTC-offset segments of every place once and passes them in `DeriveInput.tz`. This is the server's resolution,
// from the ICU of this process (`buildTzSegments`, the one place in core that touches `Intl`), recorded with its data version and hash.
import {
  type AnswersMap,
  buildDeriveInput,
  buildTzSegments,
  type CaseSettings,
  type DeriveInput,
  effectiveRange,
  TZ_PAD_DAYS,
  type TzSet,
  tzSetHash,
} from '@seshatlas/core';

const DAY = 86_400_000;
const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** `TzSource.data_version`: the ICU and tz database versions of this process, or null when Node does not say (at most 40 characters). */
export function tzDataVersion(): string | null {
  const { icu, tz } = process.versions as Record<string, string | undefined>;
  const v = [icu, tz].filter(Boolean).join('/');
  return v ? v.slice(0, 40) : null;
}

/**
 * The zone data of every place of the case, padded like the browser runner pads it (`resolveTz`): whole days from `TZ_PAD_DAYS` before the
 * search range `effectiveRange` returns to `TZ_PAD_DAYS` after it, which is also what `GET /api/rectify/tz-segments` serves for those dates. A
 * window near the edge of the range then gets the same civil-time variants on both runners. The engine refuses zone data that does not cover
 * the range (`INPUT_INVALID`, `tz_coverage`); the pad only adds look-around. No search range (or no place) gives empty places and nothing
 * to cover. Throws `RectifyRangeError` for a range outside the span, like `effectiveRange`.
 */
export function serverTzSet(settings: CaseSettings, answers: AnswersMap): TzSet {
  const cover = effectiveRange(settings, answers);
  const places: TzSet['places'] = {};
  if (cover && cover.end > cover.start) {
    const from = Date.parse(isoDay(cover.start - TZ_PAD_DAYS * DAY));
    const to = Date.parse(isoDay(cover.end + TZ_PAD_DAYS * DAY)) + DAY; // the last date is included
    for (const p of settings.places) places[p.id] = buildTzSegments(p.tz, from, to);
  }
  const data_version = tzDataVersion();
  return {
    source: { kind: 'server', ...(data_version ? { data_version } : {}), hash: tzSetHash(places) },
    places,
  };
}

/** The input of a derive on the server runner: `buildDeriveInput` with the server's capabilities and its own zone data (or the caller's `tz`). */
export function serverDeriveInput(
  a: Omit<Parameters<typeof buildDeriveInput>[0], 'runner' | 'tz'> & { tz?: TzSet },
): DeriveInput {
  const { tz, ...rest } = a;
  return buildDeriveInput({
    ...rest,
    runner: 'server',
    tz: tz ?? serverTzSet(a.settings, a.answers),
  });
}

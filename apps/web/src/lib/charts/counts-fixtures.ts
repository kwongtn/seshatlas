// Test fixtures of the Western elements and modalities grid (MM.D, wave 3): a real core payload of the Western chart (computed here by
// `westernWithHouses`, not a published value) with the signs of the natal bodies set by hand, so the twelve counts are known and several
// cells are empty. The entry is what the server sends for that payload.
import { type WesternPayload, westernAstrologyProvider } from '@seshatlas/core';
import { ok, westernWithHouses } from './test-fixtures.js';

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;

/** The signs given to the natal bodies in order (the list is used round if the chart has more bodies): Aries three times, then a spread; no body in Virgo, Libra, Sagittarius or Aquarius. */
export const COUNTS_SIGNS = [
  'aries',
  'aries',
  'aries',
  'taurus',
  'gemini',
  'gemini',
  'cancer',
  'leo',
  'scorpio',
  'scorpio',
  'capricorn',
  'pisces',
] as const;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** The sign of each natal body of `p`, as the grid reads it. */
export const signsOf = (p: WesternPayload): string[] =>
  (p.natal as Ok).bodies.map((b) => b.sign as string);

/** A chart of the Western tab whose natal bodies stand in `signs` (see `COUNTS_SIGNS`); everything else is as computed. */
export async function westernCountsPayload(
  signs: readonly string[] = COUNTS_SIGNS,
): Promise<WesternPayload> {
  const p = clone(await westernWithHouses());
  (p.natal as Ok).bodies.forEach((b, i) => {
    b.sign = signs[i % signs.length] as typeof b.sign;
  });
  return p;
}

/** A chart whose natal part could not be computed without a birth time (the typed state the grid answers with a sentence). */
export async function westernNoBirthTimePayload(): Promise<WesternPayload> {
  const p = clone(await westernWithHouses());
  p.natal = { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' };
  return p;
}

/** The chart entry the server sends for a Western payload (the payload as JSON and core's own copy in each language). */
export function westernEntryOf(payload: WesternPayload) {
  return {
    ...ok('western-astrology'),
    provider_version: '1',
    input_hash: 'hash',
    payload: clone(payload),
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [
        l,
        westernAstrologyProvider.render(payload, l),
      ]),
    ),
  };
}

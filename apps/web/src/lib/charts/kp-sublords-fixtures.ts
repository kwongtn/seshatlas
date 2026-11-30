// Fixtures of the KP sub lord picture (MM.D wave 3): the probe chart of the KP tab (`kpPayloadFixture`, with the 249-part table of the pack
// `kp-default`) with `labels.nakshatra` holding all 27 names and `labels.lord` all nine lords of the ring, as the provider writes them since
// SPEC 12.17 round R-5c2. The fixture of the tab alone names only the nakshatras its rows use, which is the typed state `names_missing`.
// Test fixture only: the table is the pack's own, the rows are computed (not a published value).
import type { KpPayload } from '@seshatlas/core';
import { KP_TABLE_FIXTURE } from './kp-table-fixture.js';
import { kpPayloadFixture } from './test-fixtures.js';

/** The 27 nakshatras in the order of the circle, by the ids of the pack `kp-default` (`swati`, not `svati`). */
export const KP_NAKSHATRAS = [
  'ashvini',
  'bharani',
  'krittika',
  'rohini',
  'mrigashira',
  'ardra',
  'punarvasu',
  'pushya',
  'ashlesha',
  'magha',
  'purva-phalguni',
  'uttara-phalguni',
  'hasta',
  'chitra',
  'swati',
  'vishakha',
  'anuradha',
  'jyeshtha',
  'mula',
  'purva-ashadha',
  'uttara-ashadha',
  'shravana',
  'dhanishta',
  'shatabhisha',
  'purva-bhadrapada',
  'uttara-bhadrapada',
  'revati',
] as const;

const title = (id: string) =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** The KP probe payload with every name the picture needs. */
export function kpSublordsPayload(): KpPayload {
  const p = kpPayloadFixture();
  return {
    ...p,
    table: KP_TABLE_FIXTURE,
    labels: {
      ...p.labels,
      nakshatra: Object.fromEntries(KP_NAKSHATRAS.map((id) => [id, title(id)])),
      lord: Object.fromEntries(KP_TABLE_FIXTURE.lords.map((l) => [l.id, title(l.id)])),
    },
  };
}

/** The same chart with the cusps `unavailable` for `reason` (`location_required` or `place_withheld`). */
export const kpSublordsWithout = (reason: string): KpPayload =>
  ({
    ...kpSublordsPayload(),
    cusps: { status: 'unavailable', reason },
  }) as unknown as KpPayload;

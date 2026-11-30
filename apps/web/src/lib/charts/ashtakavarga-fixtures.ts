// Fixtures of the Vedic Ashtakavarga picture (MM.D wave 3): the Vedic probe chart with the opt-in block `ashtakavarga` as core's provider writes
// it (`status`, the pack's table id, the seven tables of the grahas, the Ascendant's table and the seven added). The numbers are hand-made, not
// a published value and not computed: each table has its own, so a test can tell one table from another, and a count is 0 to 8, as the real tables hold.
// `labels.rashi` of the probe chart names the twelve signs and its Ascendant is Mesha. Test fixture only.
import type { VedicPayload } from '@seshatlas/core';
import { vedicRingPayload } from './cycles-fixtures.js';

export const AV_GRAHAS = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const;

/** The twelve counts of the table of the graha at position `t` of the seven. The seven added are the sum of the seven tables, sign by sign. */
const bavPoints = (t: number) =>
  Array.from({ length: 12 }, (_, i) => ((i + 2) * (t + 3) + i * i + t) % 9);
const lagnaPoints = Array.from({ length: 12 }, (_, i) => (i * 2 + 1) % 9);
const savPoints = Array.from({ length: 12 }, (_, i) =>
  AV_GRAHAS.reduce((sum, _g, t) => sum + (bavPoints(t)[i] as number), 0),
);

type Block = NonNullable<VedicPayload['ashtakavarga']>;

export const ASHTAKAVARGA_BLOCK: Block = {
  status: 'ok',
  table: 'pvr-form',
  hash: 'abcd',
  contributors: [...AV_GRAHAS, 'lagna'],
  bav: AV_GRAHAS.map((target, t) => ({ target, points: bavPoints(t) })),
  lagna: { points: lagnaPoints },
  sav: savPoints,
};

/** The probe chart (all 27 nakshatra names) with the Ashtakavarga block on, or with another block; `null` is the block switched off (no key). */
export function ashtakavargaPayload(
  block: VedicPayload['ashtakavarga'] | null = ASHTAKAVARGA_BLOCK,
): VedicPayload {
  const { ashtakavarga: _off, ...rest } = vedicRingPayload();
  return block === null ? rest : { ...rest, ashtakavarga: block };
}

/** The same chart whose block is a typed state (no counts): `location_required` and `place_withheld` also take the place's own fields away. */
export const ashtakavargaState = (reason: string): VedicPayload =>
  ashtakavargaPayload({ status: 'unavailable', reason } as unknown as Block);

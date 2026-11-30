// Test fixtures of the Feng Shui facing ring (MM.D, wave 3): the Feng Shui payload of `test-fixtures.ts` (computed, not a published value)
// with the 24 names of the mountains `labels.mountain` holds since round R-7.2, in the order of the ring (子 first, clockwise from North;
// the ids and the names are the built-in pack's `mountains.yaml`). The facing of the payload is 165 degrees: the mountain 丙 (12th) and its
// opposite, 壬 (24th). Without the 24 names the same payload is the typed state `not_stored`, as one stored before R-7.2 is.
import type { FengShuiPayload } from '@seshatlas/core';
import { fengShuiPayloadFixture, fengShuiPropertyPayloadFixture } from './test-fixtures.js';

/** The 24 mountains clockwise from North: id, English name, Chinese name. */
export const MOUNTAINS = [
  ['zi', 'Zi', '子'],
  ['gui', 'Gui', '癸'],
  ['chou', 'Chou', '丑'],
  ['gen', 'Gen', '艮'],
  ['yin', 'Yin', '寅'],
  ['jia', 'Jia', '甲'],
  ['mao', 'Mao', '卯'],
  ['yi', 'Yi', '乙'],
  ['chen', 'Chen', '辰'],
  ['xun', 'Xun', '巽'],
  ['si', 'Si', '巳'],
  ['bing', 'Bing', '丙'],
  ['wu', 'Wu', '午'],
  ['ding', 'Ding', '丁'],
  ['wei', 'Wei', '未'],
  ['kun', 'Kun', '坤'],
  ['shen', 'Shen', '申'],
  ['geng', 'Geng', '庚'],
  ['yu', 'Yǒu', '酉'],
  ['xin', 'Xin', '辛'],
  ['xu', 'Xu', '戌'],
  ['qian', 'Qian', '乾'],
  ['hai', 'Hai', '亥'],
  ['ren', 'Ren', '壬'],
] as const;

const withMountains = (p: FengShuiPayload): FengShuiPayload => {
  const q: FengShuiPayload = JSON.parse(JSON.stringify(p));
  q.labels.mountain = Object.fromEntries(
    MOUNTAINS.map(([id, en, zh]) => [id, { en, 'zh-CN': zh, 'zh-TW': zh }]),
  );
  return q;
};

/** The chart of a person with a property: the Kua block, the plate and the facing ring (165 degrees: 丙, sitting 壬). */
export const facingPayload = (): FengShuiPayload => withMountains(fengShuiPayloadFixture());
/** A property without a person: the plate and the ring, no compass. */
export const facingPropertyPayload = (): FengShuiPayload =>
  withMountains(fengShuiPropertyPayloadFixture());
/** No facing recorded: the typed state `facing_missing`. */
export const facingMissingPayload = (): FengShuiPayload => ({
  ...facingPayload(),
  flying_stars: { status: 'unavailable', reason: 'facing_missing' },
});
/** A reason other than a missing facing: the typed state `not_computed`. */
export const facingNotComputedPayload = (): FengShuiPayload => ({
  ...facingPayload(),
  flying_stars: { status: 'unavailable', reason: 'date_out_of_range' },
});

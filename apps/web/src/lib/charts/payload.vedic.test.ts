// `vedicPayload` (MM.5a): a stored chart is data, so the shapes the provider writes are checked before the tab reads them.
import { describe, expect, it } from 'vitest';
import { vedicPayload } from './payload.js';
import { vedicPayloadFixture } from './test-fixtures.js';

const base = () => JSON.parse(JSON.stringify(vedicPayloadFixture())) as Record<string, unknown>;
const set = (k: string, v: unknown) => ({ ...base(), [k]: v });
const unavailable = (reason: string) => ({ status: 'unavailable', reason });

describe('vedicPayload', () => {
  it('reads the payload the provider writes (the probe chart, computed, not a published value), also as JSON', () => {
    const p = vedicPayloadFixture();
    expect(vedicPayload(p)).toEqual(p);
    expect(vedicPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('reads a chart with no place: the Ascendant, the houses, the weekday and the day unavailable, any reason, and no house on a graha', () => {
    const p = base();
    const gone = unavailable('place_withheld');
    const grahas = (p.grahas as Record<string, unknown>[]).map((g) => ({ ...g, house: null }));
    const panchang = { ...(p.panchang as object), vara: gone, day: unavailable('later_reason') };
    expect(
      vedicPayload({ ...p, grahas, lagna: gone, houses: unavailable('x'), panchang }),
    ).not.toBeNull();
  });

  it('reads a chart with no running chain, with a level-1 tree only, and with no labels', () => {
    const p = base();
    const dasha = p.dasha as Record<string, unknown>;
    const periods = (dasha.periods as Record<string, unknown>[]).map(({ sub: _sub, ...x }) => x);
    expect(
      vedicPayload({ ...p, dasha: { ...dasha, running: null, levels: 1, periods } }),
    ).not.toBeNull();
    expect(vedicPayload({ ...p, labels: undefined })).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['a number', 5],
    ['an empty object', {}],
    ['no grahas', set('grahas', undefined)],
    ['grahas that are not rows', set('grahas', [{ body: 'sun' }])],
    [
      'a graha with a house that is a string',
      {
        ...base(),
        grahas: [{ ...(vedicPayloadFixture().grahas[0] as object), house: '10' }],
      },
    ],
    [
      'a graha with no dignity key',
      {
        ...base(),
        grahas: [{ ...(vedicPayloadFixture().grahas[0] as object), dignity: undefined }],
      },
    ],
    ['a lagna with no status', set('lagna', { longitude: 1 })],
    [
      'a lagna that is ok with no degree',
      set('lagna', { status: 'ok', longitude: 1, rashi: 'mesha' }),
    ],
    ['a lagna that is unavailable with no reason', set('lagna', { status: 'unavailable' })],
    [
      'houses with a cusp that is a string',
      set('houses', { status: 'ok', system: 'equal', cusps: ['0'] }),
    ],
    ['no dasha', set('dasha', undefined)],
    [
      'a dasha with periods that are not rows',
      set('dasha', { ...(base().dasha as object), periods: [1] }),
    ],
    [
      'a dasha whose tree has a bad child',
      set('dasha', {
        ...(base().dasha as object),
        periods: [{ lord: 'venus', start: 'a', end: 'b', sub: [{ lord: 1 }] }],
      }),
    ],
    [
      'a dasha whose running chain has no lord',
      set('dasha', {
        ...(base().dasha as object),
        running: { as_of: 'a', chain: [{ level: 1 }] },
      }),
    ],
    ['no panchang', set('panchang', undefined)],
    [
      'a panchang with no tithi',
      set('panchang', { ...(base().panchang as object), tithi: undefined }),
    ],
    [
      'a day that is ok with no sunrise',
      set('panchang', {
        ...(base().panchang as object),
        day: { status: 'ok' },
      }),
    ],
    ['no options', set('options', undefined)],
    ['no pack', set('pack', undefined)],
    ['no library', set('library', undefined)],
  ] as const)('refuses %s', (_name, bad) => {
    expect(vedicPayload(bad)).toBeNull();
  });
});

// `kpPayload` (MM.5c): a stored chart is data, so the shapes the provider writes are checked before the tab reads them.
import { describe, expect, it } from 'vitest';
import { kpPayload } from './payload.js';
import { kpPayloadFixture } from './test-fixtures.js';

const base = () => JSON.parse(JSON.stringify(kpPayloadFixture())) as Record<string, unknown>;
const set = (k: string, v: unknown) => ({ ...base(), [k]: v });
const planet = () => (base().planets as Record<string, unknown>[])[0];

describe('kpPayload', () => {
  it('reads the payload the provider writes (the probe chart, computed, not a published value), also as JSON', () => {
    const p = kpPayloadFixture();
    expect(kpPayload(p)).toEqual(p);
    expect(kpPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('reads a chart with no place (the cusps unavailable, any reason), with the sub-sub level off and with no labels', () => {
    const p = base();
    for (const reason of ['location_required', 'place_withheld', 'a_later_reason'])
      expect(kpPayload({ ...p, cusps: { status: 'unavailable', reason } })).not.toBeNull();
    const planets = (p.planets as Record<string, unknown>[]).map((g) => ({
      ...g,
      sub_sub_lord: null,
    }));
    const options = { ...(p.options as object), sub_sub: false };
    expect(kpPayload({ ...p, planets, options })).not.toBeNull();
    expect(kpPayload({ ...p, labels: undefined })).not.toBeNull();
  });

  it('reads Porphyry cusps with the fallback recorded', () => {
    const c = base().cusps as Record<string, unknown>;
    expect(
      kpPayload(set('cusps', { ...c, used: 'porphyry', fallback: 'polar_latitude' })),
    ).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['a number', 5],
    ['an empty object', {}],
    ['no planets', set('planets', undefined)],
    ['planets that are not rows', set('planets', [{ body: 'sun' }])],
    ['a planet with a lord that is a number', set('planets', [{ ...planet(), sub_lord: 7 }])],
    [
      'a planet with no fourth lord key',
      set('planets', [{ ...planet(), sub_sub_lord: undefined }]),
    ],
    ['cusps with no status', set('cusps', { system: 'placidus' })],
    [
      'cusps that are ok with no rows',
      set('cusps', { status: 'ok', system: 'placidus', used: 'placidus', fallback: null }),
    ],
    [
      'a cusp with no number',
      set('cusps', {
        status: 'ok',
        system: 'placidus',
        used: 'placidus',
        fallback: null,
        rows: [{ ...planet(), body: undefined }],
      }),
    ],
    ['cusps that are unavailable with no reason', set('cusps', { status: 'unavailable' })],
    ['no options', set('options', undefined)],
    [
      'options with no sub-sub flag',
      set('options', { ...(base().options as object), sub_sub: 'on' }),
    ],
    ['no pack', set('pack', undefined)],
    ['no library', set('library', undefined)],
  ])('refuses %s', (_name, p) => {
    expect(kpPayload(p)).toBeNull();
  });
});

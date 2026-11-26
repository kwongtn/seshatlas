// `vedicPayload` and the three blocks (MM.5b and MM.5d): the keys are optional, so a payload without them is returned as it came; a block that is
// not the shape the provider writes is left out and the rest of the chart still shows. Values are `computed, not a published value`.
import { describe, expect, it } from 'vitest';
import { vedicPayload } from './payload.js';
import { vedicPayloadFixture } from './test-fixtures.js';

const base = () => JSON.parse(JSON.stringify(vedicPayloadFixture())) as Record<string, unknown>;
const unavailable = (reason: string) => ({ status: 'unavailable', reason });
const NINE = Object.fromEntries(
  ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'].map((g) => [
    g,
    'mesha',
  ]),
);
const OK = {
  vargas: {
    status: 'ok',
    set: 'shodasavarga',
    rules: 'bphs',
    lagna: { status: 'ok' },
    rows: [{ varga: 9, lagna: 'mesha', grahas: NINE }],
  },
  ashtakavarga: {
    status: 'ok',
    table: 'pvr-form',
    hash: 'abcd',
    contributors: ['sun'],
    bav: [{ target: 'sun', points: Array(12).fill(1) }],
    lagna: { points: Array(12).fill(1) },
    sav: Array(12).fill(7),
  },
  rule_held: {
    status: 'ok',
    set: 'with-2',
    hash: 'ef01',
    searched: ['mars-with-2'],
    held: [
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'lagna', house: 7 },
    ],
    not_searched: [{ rule: 'mars-with-2', reference: 'moon', reason: 'ephemeris_not_loaded' }],
  },
};

describe('vedicPayload and the blocks (computed, not a published value)', () => {
  it('returns a payload without the keys as it came, and one with the three blocks whole', () => {
    const p = base();
    expect(vedicPayload(p)).toBe(p);
    const q = { ...p, ...OK };
    expect(vedicPayload(q)).toBe(q);
  });

  it('reads each block that is unavailable, whatever the reason', () => {
    const q = {
      ...base(),
      vargas: unavailable('not_in_pack'),
      ashtakavarga: unavailable('place_withheld'),
      rule_held: unavailable('a_later_reason'),
    };
    expect(vedicPayload(q)).toBe(q);
  });

  it.each([
    ['vargas', { ...OK.vargas, rows: [{ varga: '9', lagna: 'mesha', grahas: NINE }] }],
    ['vargas', { ...OK.vargas, rows: [{ varga: 9, lagna: 'mesha', grahas: { sun: 4 } }] }],
    ['vargas', 5],
    ['ashtakavarga', { ...OK.ashtakavarga, sav: ['7'] }],
    ['ashtakavarga', { ...OK.ashtakavarga, bav: [{ target: 'sun' }] }],
    ['rule_held', { ...OK.rule_held, searched: 'mars-with-2' }],
    ['rule_held', { ...OK.rule_held, held: [{ rule: 3 }] }],
    ['rule_held', null],
  ])('leaves out a %s block that is not the shape written, and keeps the rest', (key, bad) => {
    const q = { ...base(), ...OK, [key]: bad };
    const r = vedicPayload(q) as unknown as Record<string, unknown>;
    expect(key in r).toBe(false);
    for (const other of ['vargas', 'ashtakavarga', 'rule_held'].filter((k) => k !== key))
      expect(r[other]).toEqual((OK as Record<string, unknown>)[other]);
    expect(r.grahas).toEqual((q as Record<string, unknown>).grahas);
  });
});

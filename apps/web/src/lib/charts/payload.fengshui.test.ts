// `fengShuiPayload` (MM.7): a stored chart is data, so the shapes the provider writes are checked before the tab reads them.
import { describe, expect, it } from 'vitest';
import { fengShuiPayload } from './payload.js';
import { fengShuiPayloadFixture, fengShuiPropertyPayloadFixture } from './test-fixtures.js';

const base = () => JSON.parse(JSON.stringify(fengShuiPayloadFixture())) as Record<string, unknown>;
const set = (k: string, v: unknown) => ({ ...base(), [k]: v });
const unavailable = (reason: string) => ({ status: 'unavailable', reason });

describe('fengShuiPayload', () => {
  it('reads the payloads the provider writes (computed, not a published value), also as JSON', () => {
    for (const p of [fengShuiPayloadFixture(), fengShuiPropertyPayloadFixture()]) {
      expect(fengShuiPayload(p)).toEqual(p);
      expect(fengShuiPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
    }
  });

  it('reads a block that is unavailable for any reason, and a payload with no labels', () => {
    expect(
      fengShuiPayload({
        ...base(),
        kua: unavailable('a_reason_of_a_later_version'),
        flying_stars: unavailable('facing_missing'),
        annual: unavailable('target_required'),
        labels: undefined,
      }),
    ).not.toBeNull();
  });

  it('reads an annual block for a year (no month) and for a date (a month)', () => {
    const a = base().annual as Record<string, unknown>;
    expect(fengShuiPayload(set('annual', { ...a, month: undefined }))).not.toBeNull();
    expect(a.month).toBeDefined();
    expect(fengShuiPayload(base())).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['a number', 5],
    ['an empty object', {}],
    ['no kua', set('kua', undefined)],
    ['a kua with no status', set('kua', { year: 1990 })],
    ['a kua that is unavailable with no reason', set('kua', { status: 'unavailable' })],
    [
      'a kua that is ok with a number that is a string',
      set('kua', { ...(base().kua as object), number: '8' }),
    ],
    ['a kua whose mansions are not rows', set('kua', { ...(base().kua as object), mansions: [1] })],
    [
      'a kua whose converted flag is a number',
      set('kua', { ...(base().kua as object), converted: 1 }),
    ],
    ['no flying stars', set('flying_stars', undefined)],
    [
      'a facing that is a string',
      set('flying_stars', {
        ...(base().flying_stars as object),
        facing: { degrees: '165', mountain: 'bing', palace: 's', reading: 'compass' },
      }),
    ],
    [
      'a period from a source this version does not know',
      set('flying_stars', {
        ...(base().flying_stars as object),
        period: { number: 9, source: 'guess' },
      }),
    ],
    [
      'a plate that flies sideways',
      set('flying_stars', {
        ...(base().flying_stars as object),
        water_plate: { centre: 4, direction: 'sideways' },
      }),
    ],
    [
      'a palace row with a missing water star',
      set('flying_stars', {
        ...(base().flying_stars as object),
        palaces: [{ palace: 'se', base: 8, mountain: 4 }],
      }),
    ],
    ['no annual', set('annual', undefined)],
    [
      'an annual block with a plate that is not rows',
      set('annual', { ...(base().annual as object), palaces: 'x' }),
    ],
    [
      'an annual block with no Tai Sui',
      set('annual', { ...(base().annual as object), tai_sui: undefined }),
    ],
    [
      'an annual block whose killing has no id',
      set('annual', {
        ...(base().annual as object),
        three_killings: [{ branch: 'hai', mountain: 'hai', palace: 'nw' }],
      }),
    ],
    [
      'a month with a centre star that is a string',
      set('annual', {
        ...(base().annual as object),
        month: { ...((base().annual as { month: object }).month as object), centre_star: '4' },
      }),
    ],
    ['no options', set('options', undefined)],
    ['no pack', set('pack', undefined)],
    ['no library', set('library', undefined)],
  ] as const)('refuses %s', (_name, bad) => {
    expect(fengShuiPayload(bad)).toBeNull();
  });
});

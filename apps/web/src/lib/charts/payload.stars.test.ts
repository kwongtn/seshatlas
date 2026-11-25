// The Western payload guard and the fixed-star block (MM.4b): a payload with the block, ok or unavailable, is accepted as it is (the same
// object); a block that is not one is left out so the rest of the chart still shows; one without the block is as it was.
import { describe, expect, it } from 'vitest';
import { westernPayload } from './payload.js';
import { westernWithHouses } from './test-fixtures.js';

const clone = <T>(p: T): T => JSON.parse(JSON.stringify(p));

describe('westernPayload with the fixed stars', () => {
  it('returns a payload with the block, and one with every block, as the same object', async () => {
    const stars = await westernWithHouses({ fixed_stars: true });
    expect(westernPayload(stars)).toBe(stars);
    const all = await westernWithHouses({
      lots: true,
      patterns: true,
      parallels: true,
      fixed_stars: true,
    });
    expect(westernPayload(all)).toBe(all);
    expect(Object.keys((all.natal as object) ?? {})).toEqual(
      expect.arrayContaining(['fixed_stars']),
    );
  });

  it('accepts a block that says why it is unavailable', async () => {
    const p = clone(await westernWithHouses());
    Object.assign(p.natal as object, {
      fixed_stars: { status: 'unavailable', reason: 'needs_data_files' },
    });
    expect(westernPayload(p)).toBe(p);
  });

  it('leaves out a block that is not one and keeps the rest of the chart', async () => {
    const p = clone(await westernWithHouses({ lots: true }));
    Object.assign(p.natal as object, { fixed_stars: { status: 'fine' } });
    const out = westernPayload(p);
    const n = out?.natal as unknown as Record<string, unknown>;
    expect('fixed_stars' in n).toBe(false);
    expect(n.lots).toBeTruthy();
    expect(n.bodies).toBeTruthy();
  });
});

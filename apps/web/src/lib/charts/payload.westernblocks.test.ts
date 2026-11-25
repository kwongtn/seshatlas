// The Western payload guard and the extra blocks (MM.4b): a payload with the optional blocks (each present only while its option is on)
// is accepted as it is, the same object; a payload without them is as it was; a block that is not one is left out, so the chart shows.
import { describe, expect, it } from 'vitest';
import { westernPayload } from './payload.js';
import { westernWithHouses } from './test-fixtures.js';

const clone = <T>(p: T): T => JSON.parse(JSON.stringify(p));

describe('westernPayload with the extra blocks', () => {
  it('returns a payload with no block, and one with every block, as the same object', async () => {
    const none = await westernWithHouses();
    expect(westernPayload(none)).toBe(none);
    const all = await westernWithHouses({ lots: true, patterns: true, parallels: true });
    expect(westernPayload(all)).toBe(all);
    expect(Object.keys((all.natal as object) ?? {})).toEqual(
      expect.arrayContaining(['lots', 'patterns', 'parallels']),
    );
  });

  it('accepts a block that says why it is unavailable', async () => {
    const p = clone(await westernWithHouses());
    Object.assign(p.natal as object, {
      lots: { status: 'unavailable', reason: 'operand_not_shown' },
      patterns: { status: 'unavailable', reason: 'unsupported' },
    });
    expect(westernPayload(p)).toBe(p);
  });

  it('leaves out a block that is not one and keeps the rest of the chart', async () => {
    const p = clone(await westernWithHouses({ patterns: true }));
    Object.assign(p.natal as object, { lots: 5, parallels: { status: 'fine' } });
    const out = westernPayload(p);
    expect(out).not.toBeNull();
    const n = out?.natal as unknown as Record<string, unknown>;
    expect('lots' in n).toBe(false);
    expect('parallels' in n).toBe(false);
    expect(n.patterns).toBeTruthy();
    expect(n.bodies).toBeTruthy();
    expect(out?.transit).toEqual(p.transit);
  });

  it('still refuses what it refused', () => {
    expect(westernPayload(null)).toBeNull();
    expect(westernPayload({ options: {}, transit: 'x' })).toBeNull();
  });
});

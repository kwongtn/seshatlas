// `humanDesignPayload` (MM.6): a stored chart is data, so the shapes the provider writes are checked before the tab reads them.
import { describe, expect, it } from 'vitest';
import { humanDesignPayload } from './payload.js';
import { humanDesignPayloadFixture } from './test-fixtures.js';

describe('humanDesignPayload', () => {
  it('reads the payload the provider writes (Brussels 1992, computed, not a published value), also as JSON', () => {
    const p = humanDesignPayloadFixture();
    expect(humanDesignPayload(p)).toEqual(p);
    expect(humanDesignPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('reads an angle the pack lacks (null)', () => {
    const p = humanDesignPayloadFixture();
    p.cross.angle_id = null;
    expect(humanDesignPayload(p)).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['no cells', {}],
    [
      'a cell without a number',
      (p: Record<string, unknown>) => ({ ...p, birth: [{ body: 'sun' }] }),
    ],
    ['a missing set of cells', (p: Record<string, unknown>) => ({ ...p, design: undefined })],
    ['a list that is not strings', (p: Record<string, unknown>) => ({ ...p, centres: [1] })],
    ['no type', (p: Record<string, unknown>) => ({ ...p, type_id: undefined })],
    [
      'a cross without gates',
      (p: Record<string, unknown>) => ({ ...p, cross: { angle_id: 'angle-1' } }),
    ],
    ['no pack', (p: Record<string, unknown>) => ({ ...p, pack: undefined })],
    ['no library', (p: Record<string, unknown>) => ({ ...p, library: undefined })],
    ['no design moment', (p: Record<string, unknown>) => ({ ...p, design_instant: 5 })],
  ] as const)('refuses %s', (_name, bad) => {
    const base = humanDesignPayloadFixture() as unknown as Record<string, unknown>;
    expect(humanDesignPayload(typeof bad === 'function' ? bad(base) : bad)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { compareIds, Id, isId, newId, shortId } from './ids.js';

describe('ids', () => {
  it('newId makes lowercase, time-ordered UUIDv7s', () => {
    const ids = Array.from({ length: 50 }, newId);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(isId(id)).toBe(true);
    }
    expect([...ids].sort(compareIds)).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Id accepts any RFC 9562 UUID and normalises case', () => {
    expect(Id.parse('0192F3B2-7C4E-7A10-8F3D-1E2A3B4C5D6E')).toBe(
      '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e',
    );
    expect(Id.safeParse('0192f3b2-7c4e-7a10-0f3d-1e2a3b4c5d6e').success).toBe(false); // bad variant
    expect(Id.safeParse('not-an-id').success).toBe(false);
    expect(isId('0192F3B2-7C4E-7A10-8F3D-1E2A3B4C5D6E')).toBe(false); // stored ids are lowercase
  });

  it('compares case-insensitively and shortens for display', () => {
    expect(
      compareIds('0192f3b2-0000-7000-8000-000000000001', '0192F3B2-0000-7000-8000-000000000001'),
    ).toBe(0);
    expect(
      compareIds('0192f3b2-0000-7000-8000-000000000001', '0192f3b3-0000-7000-8000-000000000001'),
    ).toBe(-1);
    expect(shortId('0192F3B2-7c4e-7a10-8f3d-1e2a3b4c5d6e')).toBe('0192f3b2');
  });
});

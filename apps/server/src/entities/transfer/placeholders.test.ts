// The stub id of an entity-transfer placeholder (ET.1): derived from the pair of ids under the install secret.
import { Id, newId } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { placeholderId } from './placeholders.js';

const secret = new Uint8Array(32).fill(5);

describe('placeholderId', () => {
  it('is a valid UUID, the same for the same pair and secret, and different otherwise', () => {
    const [root, a, b] = [newId(), newId(), newId()];
    const id = placeholderId(secret, root, a);
    expect(Id.safeParse(id).success).toBe(true);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(placeholderId(secret, root, a)).toBe(id);
    expect(placeholderId(secret, root.toUpperCase(), a.toUpperCase())).toBe(id);
    expect(placeholderId(secret, root, b)).not.toBe(id);
    expect(placeholderId(secret, a, root)).not.toBe(id);
    expect(placeholderId(new Uint8Array(32).fill(6), root, a)).not.toBe(id);
  });

  it('shows nothing of either id', () => {
    const [root, a] = [newId(), newId()];
    const id = placeholderId(secret, root, a);
    for (const part of [...root.split('-'), ...a.split('-')]) expect(id).not.toContain(part);
  });
});

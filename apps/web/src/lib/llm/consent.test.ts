import { AppError } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { blockedEntityIds, profileReason } from './consent.js';

const CLARA = '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b';

describe('blockedEntityIds', () => {
  it('reads the entity ids of a consent refusal and nothing else', () => {
    const refusal = new AppError('CONSENT_REQUIRED', {
      errors: [
        { code: 'CONSENT_REQUIRED', detail: CLARA },
        { code: 'CONSENT_REQUIRED', detail: CLARA },
      ],
    });
    expect(blockedEntityIds(refusal)).toEqual([CLARA]);
    expect(blockedEntityIds(new AppError('NOT_FOUND'))).toEqual([]);
    expect(blockedEntityIds(new Error('x'))).toEqual([]);
  });
});

describe('profileReason', () => {
  const clara = { name: 'Clara Client', is_client: true, floor: 'pseudonymize' as const };
  it('names what raised the profile above the choice', () => {
    expect(profileReason('none', 'none', 'none', [clara])).toEqual({ kind: 'choice' });
    expect(profileReason('pseudonymize', 'none', 'none', [clara])).toEqual({
      kind: 'entity',
      name: 'Clara Client',
      client: true,
    });
    expect(profileReason('strip', 'none', 'strip', [clara])).toEqual({ kind: 'destination' });
  });
});

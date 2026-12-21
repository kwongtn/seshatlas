// Component tests of the I Ching conventions (ADR-0161): the person's `iching` settings, without a server. Undo with `vi.restoreAllMocks()`.
import { DEFAULT_ICHING, type IChingSettings, type Settings } from '@seshatlas/core';
import { vi } from 'vitest';
import { settings } from '../lib/settings.svelte.js';

export function withIching(group: Partial<IChingSettings>) {
  return vi
    .spyOn(settings, 'current', 'get')
    .mockReturnValue({ iching: { ...DEFAULT_ICHING, ...group } } as unknown as Settings);
}

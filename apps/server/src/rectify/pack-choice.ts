// Stub (MRE S1): E6 replaces this file whole. The signature is fixed because D1 (cases) already imports it.
import type { CasePacks } from '@seshatlas/core';
import type { AppContext } from '../context.js';

/** The rectification pack a new case records; null while no pack is wired in. */
export function activePackRef(_app: AppContext, _userId: string): CasePacks['rectification'] {
  return null;
}

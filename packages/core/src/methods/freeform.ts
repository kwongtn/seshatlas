// Freeform: a reading with no deck, cast or chart. Nothing to validate and no facts.
import { result } from './common.js';
import type { MethodAdapter } from './types.js';

export const freeform: MethodAdapter<null> = {
  id: 'freeform',
  inputKind: 'freeform',
  validate: () => result([]),
  derive: () => null,
  deriveFacts: () => null,
  renderBundleSection: () => '',
};

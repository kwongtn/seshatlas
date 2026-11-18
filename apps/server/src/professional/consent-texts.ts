// Consent texts (M9 slice B1, docs/handoffs/m9-contracts.md section 3): the library of versions a consent record cites.
// Slice A (foundation) ships stubs only: both routes answer 501 until B1 replaces them.
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';

const notImplemented = () => {
  throw new AppError('NOT_IMPLEMENTED');
};

export const consentTextHandlers = {
  // M9: scoped by uid
  'GET /api/consent-texts': notImplemented,
  // M9: scoped by uid
  'POST /api/consent-texts': notImplemented,
} satisfies Partial<Handlers>;

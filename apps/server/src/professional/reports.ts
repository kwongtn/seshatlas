// Reports (M9 slice B2, docs/handoffs/m9-contracts.md sections 3 and 5): a frozen snapshot of a session.
// Slice A (foundation) ships stubs only: every route answers 501 until B2 replaces them.
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';

const notImplemented = () => {
  throw new AppError('NOT_IMPLEMENTED');
};

export const reportHandlers = {
  // M9: scoped by uid
  'POST /api/readings/:id/reports': notImplemented,
  // M9: scoped by uid
  'GET /api/readings/:id/reports': notImplemented,
  // M9: scoped by uid
  'GET /api/reports/:id': notImplemented,
  // M9: scoped by uid
  'DELETE /api/reports/:id': notImplemented,
} satisfies Partial<Handlers>;

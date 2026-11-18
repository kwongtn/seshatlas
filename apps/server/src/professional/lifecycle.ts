// Client lifecycle (M9 slice B3, docs/handoffs/m9-contracts.md sections 6 to 8): retention, subject access, the per-client audit.
// Slice A (foundation) ships stubs only: every route answers 501 until B3 replaces them.
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';

const notImplemented = () => {
  throw new AppError('NOT_IMPLEMENTED');
};

export const lifecycleHandlers = {
  // M9: scoped by uid
  'GET /api/clients/retention': notImplemented,
  // M9: scoped by uid
  'GET /api/entities/:id/subject-export': notImplemented,
  // M9: scoped by uid
  'GET /api/entities/:id/audit': notImplemented,
} satisfies Partial<Handlers>;

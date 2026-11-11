// Stub (MRE S1): every route answers 404 until its owner brief replaces this file whole (docs/handoffs/mre-contracts.md section 2.2).
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';

const notYet = (): never => {
  throw new AppError('NOT_FOUND', { detail: 'not implemented yet' });
};

export const deriveHandlers = {
  'GET /api/rectify/tz-segments': notYet,
  'GET /api/rectify/cases/:id/estimate': notYet,
  'POST /api/rectify/cases/:id/derive': notYet,
  'GET /api/rectify/cases/:id/derive/:job': notYet,
  'DELETE /api/rectify/cases/:id/derive/:job': notYet,
} satisfies Partial<Handlers>;

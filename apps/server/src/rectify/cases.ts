// Stub (MRE S1): every route answers 404 until its owner brief replaces this file whole (docs/handoffs/mre-contracts.md section 2.2).
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';

const notYet = (): never => {
  throw new AppError('NOT_FOUND', { detail: 'not implemented yet' });
};

export const casesHandlers = {
  'GET /api/rectify/cases': notYet,
  'POST /api/rectify/cases': notYet,
  'GET /api/rectify/cases/:id': notYet,
  'PATCH /api/rectify/cases/:id': notYet,
  'POST /api/rectify/cases/:id/answers/:key/undo': notYet,
} satisfies Partial<Handlers>;

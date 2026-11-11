// Stub (MRE S1): E6 replaces this file whole. The two functions are fixed because D1 (cases) already imports them.
import { AppError, type QuestionPack } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Handlers } from '../http/handlers.js';

/** The built question pack for a pack ref, or null when none can be built. */
export function loadQuestionPack(_app: AppContext, _ref: string): QuestionPack | null {
  return null;
}

/** The content hash of the installed pack with this ref, or null when it is not installed. */
export function currentPackHash(_app: AppContext, _ref: string): string | null {
  return null;
}

const notYet = (): never => {
  throw new AppError('NOT_FOUND', { detail: 'not implemented yet' });
};

export const rectifyPackHandlers = {
  'GET /api/rectify/pack': notYet,
} satisfies Partial<Handlers>;

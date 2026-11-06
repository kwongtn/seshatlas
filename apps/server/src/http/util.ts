import { AppError } from '@seshatlas/core';
import type { Req } from './request.js';

/** The session user's id (session routes only reach handlers with a session). */
export function uid(req: Req): string {
  if (!req.session) throw new AppError('UNAUTHENTICATED');
  return req.session.userId;
}

export function notFound(what: string): AppError {
  return new AppError('NOT_FOUND', { detail: `${what} not found` });
}

// A POST whose answer is a file (ADR-0071). `client.call()` reads JSON, and the picture export answers an SVG or a PNG, so this is the
// one raw fetch next to it, with the same CSRF header, the same stale-token retry and the same problem+json -> AppError
// handling. Nothing is written by this module: whether a record exists is the server's business and only follows a 200.
import {
  AppError,
  type ChartExportBody,
  CSRF_HEADER,
  isAppError,
  PROBLEM_CONTENT_TYPE,
  Problem,
} from '@seshatlas/core';
import { apiUrl, session } from './client.svelte.js';

export interface FileAnswer {
  blob: Blob;
  /** From Content-Disposition, only when it is a plain file name; else null. */
  filename: string | null;
}

/** A 429 carries how long to wait (seconds, from Retry-After). */
export type Busy = AppError & { retryAfterS?: number };

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

async function problemOf(res: Response): Promise<AppError> {
  if ((res.headers.get('content-type') ?? '').startsWith(PROBLEM_CONTENT_TYPE)) {
    const parsed = Problem.safeParse(await res.json().catch(() => undefined));
    if (parsed.success) {
      const error: Busy = AppError.fromProblem(parsed.data);
      const wait = Number(res.headers.get('retry-after'));
      if (Number.isFinite(wait) && wait > 0) error.retryAfterS = wait;
      return error;
    }
  }
  return new AppError('RESPONSE_INVALID', { detail: `HTTP ${res.status} without a problem body` });
}

/** `POST /api/entities/:id/charts/export`: the file, or an AppError (the same ones `call()` throws). Aborts are rethrown as they are. */
export async function postChartFile(
  id: string,
  body: ChartExportBody,
  signal?: AbortSignal,
): Promise<FileAnswer> {
  const url = apiUrl('POST /api/entities/:id/charts/export', { params: { id } });
  const send = async (): Promise<Response> => {
    const headers = new Headers({
      accept: `image/svg+xml, image/png, ${PROBLEM_CONTENT_TYPE}`,
      'content-type': 'application/json',
    });
    const token = session.info?.csrf_token;
    if (token) headers.set(CSRF_HEADER, token);
    try {
      return await globalThis.fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        credentials: 'same-origin',
        ...(signal ? { signal } : {}),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new AppError('NETWORK_ERROR', { cause: error });
    }
  };

  let res = await send();
  if (!res.ok) {
    let error = await problemOf(res);
    // A stale CSRF token (the session rotated) is refreshed and the request sent once more: the server refused it before doing anything.
    if (error.code === 'CSRF_FAILED') {
      await session.refresh();
      res = await send();
      if (!res.ok) error = await problemOf(res);
    }
    if (!res.ok) {
      if (error.code === 'UNAUTHENTICATED') void session.refresh();
      throw error;
    }
  }
  // The file must be the type that was asked for: an SVG where a PNG was chosen would be saved under the wrong name.
  const type = body.format === 'png' ? 'image/png' : 'image/svg+xml';
  if (!(res.headers.get('content-type') ?? '').startsWith(type))
    throw new AppError('RESPONSE_INVALID', { detail: `Expected ${type}` });
  const name = /filename="([^"]*)"/.exec(res.headers.get('content-disposition') ?? '')?.[1];
  return { blob: await res.blob(), filename: name && SAFE_NAME.test(name) ? name : null };
}

/** Is this the "one at a time" answer (429 with the finding `EXPORT_BUSY`)? */
export const isBusy = (e: unknown): e is Busy =>
  isAppError(e) && e.code === 'RATE_LIMITED' && e.errors.some((x) => x.code === 'EXPORT_BUSY');

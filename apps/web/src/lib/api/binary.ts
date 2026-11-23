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
  type TransferExportRequest,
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

/** One POST that answers a file of `type`: the raw fetch, the CSRF header, the stale-token retry and the problem handling. */
async function postFile(
  url: string,
  body: unknown,
  accept: string,
  type: string,
  signal?: AbortSignal,
): Promise<{ file: FileAnswer; headers: Headers }> {
  const send = async (): Promise<Response> => {
    const headers = new Headers({ accept, 'content-type': 'application/json' });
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
  if (!(res.headers.get('content-type') ?? '').startsWith(type))
    throw new AppError('RESPONSE_INVALID', { detail: `Expected ${type}` });
  const name = /filename="([^"]*)"/.exec(res.headers.get('content-disposition') ?? '')?.[1];
  return {
    file: { blob: await res.blob(), filename: name && SAFE_NAME.test(name) ? name : null },
    headers: res.headers,
  };
}

/** `POST /api/entities/:id/charts/export`: the file, or an AppError (the same ones `call()` throws). Aborts are rethrown as they are. */
export async function postChartFile(
  id: string,
  body: ChartExportBody,
  signal?: AbortSignal,
): Promise<FileAnswer> {
  const type = body.format === 'png' ? 'image/png' : 'image/svg+xml';
  const url = apiUrl('POST /api/entities/:id/charts/export', { params: { id } });
  const accept = `image/svg+xml, image/png, ${PROBLEM_CONTENT_TYPE}`;
  return (await postFile(url, body, accept, type, signal)).file;
}

/**
 * `POST /api/entities/:id/transfer/export` (ET, ADR-0117): the transfer zip, and how many known names the placeholder scrub left
 * alone because another entry shares them (the `x-seshatlas-scrub-skipped` header; 0 when absent or not a count).
 */
export async function postTransferFile(
  id: string,
  body: TransferExportRequest,
  signal?: AbortSignal,
): Promise<FileAnswer & { skipped: number }> {
  const url = apiUrl('POST /api/entities/:id/transfer/export', { params: { id } });
  const { file, headers } = await postFile(
    url,
    body,
    `application/zip, ${PROBLEM_CONTENT_TYPE}`,
    'application/zip',
    signal,
  );
  const skipped = Number(headers.get('x-seshatlas-scrub-skipped'));
  return { ...file, skipped: Number.isInteger(skipped) && skipped > 0 ? skipped : 0 };
}

/** Hands a downloaded file to the browser's save flow; returns the name it was saved under. */
export function saveFile(file: FileAnswer, fallback: string): string {
  const href = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = file.filename ?? fallback;
  document.body.append(link);
  link.click();
  link.remove();
  // shortcut: the address is let go after a minute, when the browser has surely taken the file; a click can not tell us sooner.
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
  return link.download;
}

/** Is this the "one at a time" answer (429 with the finding `EXPORT_BUSY`)? */
export const isBusy = (e: unknown): e is Busy =>
  isAppError(e) && e.code === 'RATE_LIMITED' && e.errors.some((x) => x.code === 'EXPORT_BUSY');

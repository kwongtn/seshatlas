// The one place an /api request turns into a handler call: route match on the still-encoded path
// (pack refs carry %2F), auth, CSRF, bounded body, `parseRequest`, handler, response schema.
import {
  AppError,
  accessOf,
  allowedMethods,
  GLYPH_ZIP_LIMITS,
  isAppError,
  LIMITS,
  matchRoute,
  PROBLEM_CONTENT_TYPE,
  parseRequest,
  type RouteKey,
  TRANSFER_LIMITS,
} from '@seshatlas/core';
import type { Context } from 'hono';
import { readSession } from '../auth/session.js';
import type { AppContext } from '../context.js';
import { takeImportSlot } from '../entities/transfer/slot.js';
import { readJson, readMultipart } from './body.js';
import type { Handlers } from './handlers.js';
import { type Req, requestFacts } from './request.js';
import { applySecurityHeaders, checkCsrf } from './security.js';

/** Multipart limits per route (the file plus a little room for the other fields). */
const MULTIPART_LIMIT: Partial<Record<RouteKey, number>> = {
  'POST /api/readings/:id/attachments': LIMITS.attachment_bytes + 64 * 1024,
  'POST /api/packs/import': LIMITS.pack_zip_bytes + 64 * 1024,
  // CP-3: the review of a diagram pack takes the same zip as the import
  'POST /api/chart-diagrams/validate': LIMITS.pack_zip_bytes + 64 * 1024,
  // CP-3 T1: a glyph set's zip (both upload routes take the same files), plus the flags
  'POST /api/glyph-sets': GLYPH_ZIP_LIMITS.zip_bytes + 64 * 1024,
  'POST /api/glyph-sets/validate': GLYPH_ZIP_LIMITS.zip_bytes + 64 * 1024,
  // ET.2: the transfer zip is at most 64 MiB (TRANSFER_LIMITS.upload_bytes), plus the options and the flag
  'POST /api/entity-transfer/import': TRANSFER_LIMITS.upload_bytes + 256 * 1024,
};

/**
 * A slot a route holds for the whole request, taken after the session and CSRF checks and BEFORE the body is read (a second
 * request is refused before its bytes are buffered), released in a `finally`. The entity-transfer import buffers up to 64 MiB, and holds it several times over.
 */
const BODY_SLOT: Partial<Record<RouteKey, (app: AppContext) => () => void>> = {
  'POST /api/entity-transfer/import': takeImportSlot,
};

/** Smaller JSON limits per route. */
const JSON_LIMIT: Partial<Record<RouteKey, number>> = {
  'POST /api/learn/sky-window': LIMITS.learn_body_bytes,
  'POST /api/learn/flow': LIMITS.learn_body_bytes,
};

export function problemResponse(e: AppError, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(e.toProblem()), {
    status: e.status,
    headers: { 'content-type': PROBLEM_CONTENT_TYPE, 'cache-control': 'no-store', ...extra },
  });
}

/** Unknown errors become INTERNAL with no detail; the log keeps the stack (never the body). */
export function toProblem(app: AppContext, c: Context, error: unknown): Response {
  if (isAppError(error)) {
    const extra: Record<string, string> = {};
    const retry = (error as AppError & { retryAfterS?: number }).retryAfterS;
    if (retry !== undefined) extra['retry-after'] = String(retry);
    return problemResponse(error, extra);
  }
  app.log.error(
    { err: error, method: c.req.method, path: new URL(c.req.url).pathname },
    'unhandled',
  );
  return problemResponse(new AppError('INTERNAL'));
}

export function createDispatcher(app: AppContext, handlers: Handlers) {
  return async (c: Context): Promise<Response> => {
    const facts = requestFacts(app, c);
    const pathname = facts.url.pathname;
    let res: Response;
    let release: (() => void) | undefined;
    try {
      const match = matchRoute(c.req.method, pathname);
      if (!match) {
        const allowed = allowedMethods(pathname);
        const e = new AppError(allowed.length ? 'METHOD_NOT_ALLOWED' : 'NOT_FOUND');
        res = problemResponse(e, allowed.length ? { allow: allowed.join(', ') } : {});
      } else {
        const { key, spec } = match;
        const req: Req = { app, c, ...facts, session: await readSession(app, c, facts.secure) };
        if (spec.auth === 'session' && !req.session) throw new AppError('UNAUTHENTICATED');
        // `access: 'admin'` is declared in the route table (MU.0a) and enforced here, once; the role was read from the
        // database for this request by `readSession`.
        if (accessOf(spec) === 'admin' && req.session?.role !== 'admin')
          throw new AppError('ADMIN_ONLY');
        if (spec.csrf) checkCsrf(req, spec.auth === 'public');
        release = BODY_SLOT[key]?.(app);
        let body: unknown;
        if (spec.body)
          body =
            spec.bodyType === 'multipart'
              ? await readMultipart(c.req.raw, MULTIPART_LIMIT[key] ?? LIMITS.json_body_bytes)
              : await readJson(c.req.raw, JSON_LIMIT[key] ?? LIMITS.json_body_bytes);
        // a file upload is not kept for the handlers to look at again (only a JSON body is, by the settings route)
        if (spec.bodyType !== 'multipart') req.rawBody = body;
        const input = parseRequest(key, {
          params: match.params,
          query: facts.url.searchParams,
          body,
        });
        // The handler map is indexed by the matched key; RouteInput<K> narrows per entry at definition.
        const handler = handlers[key] as (i: typeof input, r: Req) => unknown;
        const out = await handler(input, req);
        if (out instanceof Response) res = out;
        else {
          const parsed = spec.response.safeParse(out);
          if (!parsed.success) {
            app.log.error({ route: key, issues: parsed.error.issues }, 'response broke its schema');
            throw new AppError('INTERNAL');
          }
          res = c.json(parsed.data as object, spec.status ?? 200);
          res.headers.set('cache-control', 'no-store');
        }
      }
    } catch (error) {
      res = toProblem(app, c, error);
    } finally {
      release?.();
    }
    applySecurityHeaders(res.headers, facts.secure);
    return res;
  };
}

/** AppError for 429 with a Retry-After header. */
export function rateLimited(retryAfterMs: number): AppError {
  const e = new AppError('RATE_LIMITED') as AppError & { retryAfterS?: number };
  e.retryAfterS = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return e;
}

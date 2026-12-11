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
  wellFormedDeep,
} from '@seshatlas/core';
import type { Context } from 'hono';
import { readSession } from '../auth/session.js';
import type { AppContext } from '../context.js';
import { type DbError, dbErrorOf, isOutcomeUnknown, isRetryable } from '../db/exec.js';
import { takeImportSlot } from '../entities/transfer/slot.js';
import { readJson, readMultipart } from './body.js';
import { cleanQuery } from './clean-input.js';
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

/** The path of a request as a log line may show it: a person's glyph set id is the name of a folder of theirs (P7). */
export const loggedPath = (path: string): string =>
  path.startsWith('/api/glyph-sets/') ? '/api/glyph-sets/:set/:key' : path;

/** Seconds a client should wait: contention clears at once, an outage takes a while. */
const RETRY_AFTER_S = { busy: 1, unavailable: 5 } as const;

/** The sentence of every outage answer, in every wire form: it asks for a retry and never says that nothing was written (ADR-0148). */
export const STORAGE_UNAVAILABLE_DETAIL =
  'The database is busy or cannot be reached. Try again in a moment.';

export type StorageOutage = AppError & { retryAfterS: number };

/**
 * A database that is busy or cannot be reached: 503 with Retry-After, in one wire form for every route. The code is
 * SERVICE_UNAVAILABLE (any route may return it) and the finding says which part, so a client can tell a storage outage
 * from a server that is still starting. The statement or transaction that failed wrote nothing: this error is raised only
 * before a write was sent or inside a transaction that never committed. A request that committed something earlier, in a
 * transaction or statement of its own (the OAuth code claim does), keeps that, so the answer never says that nothing was
 * written. A connection lost after a COMMIT or a write outside a transaction was sent leaves the outcome unknown, and that is
 * not this answer: it is `OUTCOME_UNKNOWN` (ADR-0155).
 */
export function storageUnavailable(kind: keyof typeof RETRY_AFTER_S): StorageOutage {
  const e = new AppError('SERVICE_UNAVAILABLE', {
    errors: [{ code: 'STORAGE_UNAVAILABLE', detail: STORAGE_UNAVAILABLE_DETAIL }],
  }) as StorageOutage;
  e.retryAfterS = RETRY_AFTER_S[kind];
  return e;
}

const storageWarned = new WeakMap<AppContext, number>();
/** One line in five seconds for the whole outage, not one per request (each request has its own `request` line). */
function warnStorage(app: AppContext, c: Context, stored: DbError): void {
  const now = app.clock();
  if (now - (storageWarned.get(app) ?? Number.NEGATIVE_INFINITY) < 5000) return;
  storageWarned.set(app, now);
  app.log.warn(
    { err: stored, method: c.req.method },
    'the database is busy or cannot be reached; answering 503',
  );
}

/**
 * `error` as the outage answer it is, after the throttled warning, or undefined for any other error: the one predicate
 * (`isRetryable`: a `DbError` of kind busy or unavailable) and the one answer. `toProblem` turns it into problem+json; the two
 * endpoints with a wire form of their own (`/mcp`: JSON-RPC, `/oauth/*`: an OAuth error) put `STORAGE_UNAVAILABLE_DETAIL` and
 * `retryAfterS` into theirs. The log keeps the `DbError` (kind, code, table: no query, no value), never a body.
 */
export function storageOutage(
  app: AppContext,
  c: Context,
  error: unknown,
): StorageOutage | undefined {
  const stored = dbErrorOf(error);
  if (!stored || !isRetryable(stored)) return undefined;
  warnStorage(app, c, stored);
  return storageUnavailable(stored.kind === 'busy' ? 'busy' : 'unavailable');
}

/**
 * A COMMIT, or a write outside a transaction, that lost its connection after it was sent (ADR-0155): the change may or may
 * not have been saved, so the answer is OUTCOME_UNKNOWN, a 503 without Retry-After that asks the client to look before it
 * sends the request again. Undefined for any other error.
 */
export function outcomeUnknown(app: AppContext, c: Context, error: unknown): AppError | undefined {
  if (!isOutcomeUnknown(error)) return undefined;
  app.log.warn(
    { err: dbErrorOf(error), method: c.req.method },
    'the connection to the database was lost after a write was sent: the outcome is unknown; answering 503',
  );
  return new AppError('OUTCOME_UNKNOWN');
}

/**
 * The one error boundary of the server. An AppError is its own answer. A database that is busy or unreachable is a 503
 * (storageOutage), a write whose outcome is unknown another 503 (outcomeUnknown); a facade misuse (`DbError` of kind
 * misuse) is a bug and a constraint violation that no handler caught is one too: both are INTERNAL with no detail, and the
 * log keeps the error (never the body).
 */
export function toProblem(app: AppContext, c: Context, error: unknown): Response {
  if (isAppError(error)) {
    const extra: Record<string, string> = {};
    const retry = (error as AppError & { retryAfterS?: number }).retryAfterS;
    if (retry !== undefined) extra['retry-after'] = String(retry);
    return problemResponse(error, extra);
  }
  const outage = storageOutage(app, c, error) ?? outcomeUnknown(app, c, error);
  if (outage) return toProblem(app, c, outage);
  app.log.error(
    { err: error, method: c.req.method, path: loggedPath(new URL(c.req.url).pathname) },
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
        // The input rule (ADR-0156): nothing is stored from a path or a query, but PostgreSQL refuses a NUL in a bound value (a 500).
        const input = parseRequest(key, {
          params: wellFormedDeep(match.params),
          query: cleanQuery(key, facts.url.searchParams),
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

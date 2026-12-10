// Route specification types (docs/IMPLEMENTATION.md §5.1, ADR-0003). A route is data: method + path
// as the key, Zod schemas for every part, auth and CSRF requirements.
import type { z } from 'zod';
import type { ErrorCode } from '../errors.js';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type RouteKeyPattern = `${HttpMethod} /api/${string}`;

/**
 * `public`: no session (session state, setup, login). `session`: cookie session. `feed_token`: the
 * read-only ICS feed secret in `?token=` instead of a session.
 */
export type AuthMode = 'public' | 'session' | 'feed_token';

/**
 * Whose data a `session` route may touch (MU contract section 3.1, ADR-0116). It is `access`, not `scope`, because
 * `scope` already means an OAuth grant scope.
 * - `own` (the default, never written out): the caller's own rows; a foreign id answers the same 404 as an unknown id.
 * - `admin`: an instance-level route (backups, the mirror's writer, pack import, the instance MCP switch). The
 *   dispatcher enforces it from MU.1; until then it is declared and read by tests only.
 * - `shared`: the handler reads no user-owned row at all (no `uid(req)`): global pack files, the ephemeris, calendars.
 *   A catalog route that merges the caller's locale or personal names stays `own`, so the cross-user matrix attacks it.
 */
export type RouteAccess = 'own' | 'admin' | 'shared';

export interface RouteSpec {
  /** One line for docs and the OpenAPI export. */
  readonly summary: string;
  readonly auth: AuthMode;
  /** Only the exceptions are declared: `session` routes default to `own`; see {@link accessOf}. */
  readonly access?: RouteAccess;
  /** State-changing routes need the CSRF header plus a same-origin `Origin`/`Sec-Fetch-Site`. */
  readonly csrf: boolean;
  /** Path parameters, already percent-decoded. Keys equal the `:names` in the path. */
  readonly params?: z.ZodObject;
  /** Query: strict; repeated keys decode to lists (see decodeQuery). */
  readonly query?: z.ZodType;
  readonly body?: z.ZodType;
  /** `multipart`: sent as FormData; file fields are `File`, other fields strings. Default `json`. */
  readonly bodyType?: 'json' | 'multipart';
  readonly response: z.ZodType;
  /** `binary` and `text` routes are used by URL (`<img src>`, downloads, calendar apps). Default `json`. */
  readonly responseType?: 'json' | 'binary' | 'text';
  /** Success status. Default 200. */
  readonly status?: 200 | 201;
  /** Route-specific codes, beyond the ones any route may return (see COMMON_ERRORS). */
  readonly errors?: readonly ErrorCode[];
}

/** A route's effective access: `public` and `feed_token` routes are exempt from the per-user rules. */
export type EffectiveAccess = RouteAccess | 'public' | 'feed';

export function accessOf(spec: Pick<RouteSpec, 'auth' | 'access'>): EffectiveAccess {
  if (spec.auth === 'public') return 'public';
  if (spec.auth === 'feed_token') return 'feed';
  return spec.access ?? 'own';
}

/** Codes any route may return. */
export const COMMON_ERRORS = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'CSRF_FAILED',
  'NOT_FOUND',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL',
  'SERVICE_UNAVAILABLE',
  'OUTCOME_UNKNOWN',
] as const satisfies readonly ErrorCode[];

export const CSRF_HEADER = 'x-csrf-token';

const MiB = 1024 * 1024;

/** Request size limits the server enforces before parsing, and the UI shows. */
export const LIMITS = Object.freeze({
  json_body_bytes: 2 * MiB,
  /** The learners' routes (ADR-0094): a window or 64 instants fit in a fraction of this. */
  learn_body_bytes: 16 * 1024,
  attachment_bytes: 25 * MiB,
  pack_zip_bytes: 128 * MiB,
  page_size_default: 30,
  page_size_max: 100,
});

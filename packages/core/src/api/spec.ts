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

export interface RouteSpec {
  /** One line for docs and the OpenAPI export. */
  readonly summary: string;
  readonly auth: AuthMode;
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

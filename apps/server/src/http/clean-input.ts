// The input rule at the request boundary (ADR-0156, owner 2026-12-10): when a person saves text, U+0000 is dropped and an unpaired
// surrogate becomes U+FFFD, on both backends, so a new diary never holds a value that PostgreSQL's `text` (22021) or `jsonb`
// (22P05, 22P02) refuses. This file holds the parts that know about requests; the walk itself is `wellFormedDeep` (core).
//
// THE TRAP: a credential that is cleaned on one path and not on another locks a person out. A passphrase, a token or a setup code
// is only hashed or compared, never stored, so it never reaches a column that refuses it, and it is NEVER altered (not at set, not at
// check): an account whose passphrase was set before this rule, with a NUL in it, would otherwise not log in with the same input.
// The fields are named per route below and pinned to the route table by clean-input.test.ts.
import { matchRoute, type RouteKey, wellFormed, wellFormedDeep } from '@seshatlas/core';

/**
 * JSON text that can hold U+0000 or a surrogate half: only an ESCAPE can spell either (a raw NUL is a syntax error, and a raw lone
 * surrogate does not survive the UTF-8 decode), in either case of hex digit. An exact prefilter of the walk, so an honest body is
 * never walked: it also matches a typed backslash-u text (`\\u0000`), which only costs the walk.
 */
export const ILL_FORMED_ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;

/** The top-level fields of a JSON body that carry a credential, by route (every one is hashed or compared, none is stored). */
export const CREDENTIAL_FIELDS: Readonly<Partial<Record<RouteKey, readonly string[]>>> = {
  'POST /api/setup': ['passphrase', 'setup_code'],
  'POST /api/login': ['passphrase'],
  'POST /api/session/passphrase': ['current', 'passphrase'],
  'POST /api/people/invites': ['passphrase'],
  'POST /api/invites/accept': ['token', 'passphrase'],
  'PATCH /api/people/:id': ['passphrase'],
  'POST /api/people/:id/reset-link': ['passphrase'],
  'POST /api/reset/accept': ['token', 'passphrase'],
  'DELETE /api/people/:id': ['passphrase'],
  'DELETE /api/me': ['passphrase'],
};

/** The form fields of `/oauth/token` and `/oauth/revoke` that carry a credential (the client secret, a code, its verifier, a token). */
export const OAUTH_CREDENTIAL_FIELDS: readonly string[] = [
  'client_secret',
  'code',
  'code_verifier',
  'refresh_token',
  'token',
];

/** The query fields of an `/api` route that carry a credential, by route key: the token of the calendar feed (`auth: 'feed_token'`). */
export const CREDENTIAL_QUERY_FIELDS: Readonly<Partial<Record<RouteKey, readonly string[]>>> = {
  'GET /api/feeds/checkins.ics': ['token'],
};

/** The credential fields of the body of `request`, by the route the dispatcher matched (the same method and path it matched). */
export function credentialFields(request: Request): readonly string[] {
  const key = matchRoute(request.method, new URL(request.url).pathname)?.key;
  return (key && CREDENTIAL_FIELDS[key]) || [];
}

/**
 * The bytes of a JSON-RPC message with the rule applied to every string and key (the whole message: the `id` of a request is text a
 * client chose, and a client that sends a NUL in it gets the cleaned one back). The same bytes come back when there is nothing to
 * clean, and when the body is not JSON (the SDK answers with its own parse error).
 */
export function cleanJsonBytes(bytes: Uint8Array): Uint8Array {
  const text = new TextDecoder().decode(bytes);
  if (!ILL_FORMED_ESCAPE.test(text)) return bytes;
  try {
    return new TextEncoder().encode(JSON.stringify(wellFormedDeep(JSON.parse(text))));
  } catch {
    return bytes;
  }
}

/**
 * A form (or a query string) with the rule applied to every name and value, except the values of the `keep` fields (credentials).
 * `keep` matches the cleaned name, so a credential sent under a name with a NUL in it is still the credential.
 */
export function cleanForm(form: URLSearchParams, keep: readonly string[] = []): URLSearchParams {
  const out = new URLSearchParams();
  for (const [name, value] of form) {
    const key = wellFormed(name);
    out.append(key, keep.includes(key) ? value : wellFormed(value));
  }
  return out;
}

/**
 * The query string of the `/api` route `key` with the rule applied (the dispatcher's call). Nothing is stored from a query, but
 * PostgreSQL refuses a NUL in a bound value (22021, a 500 where SQLite answers with an empty list), so a NUL is dropped here like
 * everywhere else; the credential fields of the route are not (`CREDENTIAL_QUERY_FIELDS`).
 */
export const cleanQuery = (key: RouteKey, query: URLSearchParams): URLSearchParams =>
  cleanForm(query, CREDENTIAL_QUERY_FIELDS[key] ?? []);

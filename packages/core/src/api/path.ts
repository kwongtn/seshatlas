// Path building, route matching and query encoding shared by the client and the server.
// A path parameter is one segment: `encodeURIComponent` keeps the `/` and `@` of a pack ref inside it
// (`kwongtn/rws-personal@0.3.0` -> `kwongtn%2Frws-personal%400.3.0`).
import { AppError, appErrorFromZod } from '../errors.js';
import { type RouteKey, routes } from './routes.js';
import type { HttpMethod, RouteSpec } from './spec.js';
import type { RouteInput } from './types.js';

const METHODS: readonly HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

export function parseRouteKey(key: string): { method: HttpMethod; path: string } {
  const [method, path] = key.split(' ');
  const m = METHODS.find((x) => x === method);
  if (!m || !path?.startsWith('/')) throw new TypeError(`Not a route key: ${key}`);
  return { method: m, path };
}

export interface RouteEntry {
  key: RouteKey;
  method: HttpMethod;
  path: string;
  spec: RouteSpec;
}

/** Every route, parsed once. The server registers handlers from this list. */
export const routeEntries: readonly RouteEntry[] = Object.entries(routes).map(([key, spec]) => ({
  key: key as RouteKey,
  spec,
  ...parseRouteKey(key),
}));

/** Fills `:name` segments, each percent-encoded as exactly one segment. */
export function buildPath(path: string, params: Readonly<Record<string, string>> = {}): string {
  return path
    .split('/')
    .map((segment) => {
      if (!segment.startsWith(':')) return segment;
      const value = params[segment.slice(1)];
      if (!value) throw new TypeError(`Missing path parameter ${segment} for ${path}`);
      return encodeURIComponent(value);
    })
    .join('/');
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new AppError('BAD_REQUEST', { detail: 'Malformed percent-encoding in the path' });
  }
}

/** Decoded params when `pathname` (still percent-encoded) fits `pattern`, else undefined. */
export function matchPath(pattern: string, pathname: string): Record<string, string> | undefined {
  const want = pattern.split('/');
  const got = pathname.split('/');
  if (want.length !== got.length) return undefined;
  const params: Record<string, string> = {};
  for (const [i, p] of want.entries()) {
    const segment = got[i] ?? '';
    if (p.startsWith(':')) {
      if (!segment) return undefined;
      params[p.slice(1)] = decodeSegment(segment);
    } else if (p !== segment) return undefined;
  }
  return params;
}

export interface RouteMatch extends RouteEntry {
  params: Record<string, string>;
}

/** The route for a request, or undefined. `allowedMethods` tells 404 from 405. */
export function matchRoute(method: string, pathname: string): RouteMatch | undefined {
  for (const entry of routeEntries) {
    if (entry.method !== method) continue;
    const params = matchPath(entry.path, pathname);
    if (params) return { ...entry, params };
  }
  return undefined;
}

export function allowedMethods(pathname: string): HttpMethod[] {
  return routeEntries.filter((e) => matchPath(e.path, pathname)).map((e) => e.method);
}

type QueryValue = string | number | boolean | null | undefined;

/** `?a=1&tags=x&tags=y` (lists repeat the key; null/undefined are left out), or '' when empty. */
export function encodeQuery(
  query: Readonly<Record<string, QueryValue | readonly QueryValue[]>> = {},
): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    const items: readonly QueryValue[] = Array.isArray(value) ? value : [value as QueryValue];
    for (const item of items) if (item !== undefined && item !== null) sp.append(key, String(item));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/** Query to the object the query schema parses: a repeated key becomes a list. Null prototype. */
export function decodeQuery(sp: URLSearchParams): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = Object.create(null);
  for (const key of new Set(sp.keys())) {
    const all = sp.getAll(key);
    out[key] = all.length > 1 ? all : (all[0] ?? '');
  }
  return out;
}

export interface RawRequest {
  /** Decoded path params (matchRoute, or the framework's router). */
  params: Readonly<Record<string, string>>;
  query: URLSearchParams;
  /** Parsed JSON, or the multipart fields as an object (files as `File`). Ignored without a body schema. */
  body?: unknown;
}

/** Validates every request part of a route; throws AppError VALIDATION_FAILED with JSON pointers. */
export function parseRequest<K extends RouteKey>(key: K, raw: RawRequest): RouteInput<K> {
  const spec: RouteSpec = routes[key];
  const query = decodeQuery(raw.query);
  if (!spec.query && Object.keys(query).length > 0)
    throw new AppError('VALIDATION_FAILED', {
      errors: Object.keys(query).map((k) => ({
        code: 'UNRECOGNIZED_KEYS',
        detail: 'This route takes no query parameters',
        pointer: `/query/${k.replaceAll('~', '~0').replaceAll('/', '~1')}`,
      })),
    });
  const parse = (part: 'params' | 'query' | 'body', value: unknown) => {
    const schema = spec[part];
    if (!schema) return undefined;
    const result = schema.safeParse(value);
    if (!result.success) throw appErrorFromZod(result.error, part);
    return result.data;
  };
  // The generic RouteInput<K> cannot be checked against the runtime lookup; the schemas guarantee it.
  return {
    params: parse('params', raw.params),
    query: parse('query', query),
    body: parse('body', raw.body),
  } as RouteInput<K>;
}

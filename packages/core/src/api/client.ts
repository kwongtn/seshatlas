// Typed isomorphic API client. `call(key, args)` is inferred from the route table, sends the CSRF
// header on state-changing routes, parses the response with the route's schema and throws AppError
// for problem+json bodies, network failures and responses that break the contract.
import { AppError, appErrorFromZod, PROBLEM_CONTENT_TYPE, Problem } from '../errors.js';
import { buildPath, encodeQuery, parseRouteKey } from './path.js';
import { type RouteKey, routes } from './routes.js';
import { CSRF_HEADER, type RouteSpec } from './spec.js';
import type { ArgsTuple, CallArgs, JsonRouteKey, RouteResponse, UrlArgs } from './types.js';

export interface ApiClientOptions {
  /** Origin and prefix to prepend, e.g. `''` (same origin, the default) or `http://localhost:8787`. */
  baseUrl?: string;
  /** Default: the global fetch. Pass SvelteKit's `fetch` in load functions. */
  fetch?: (input: string, init: RequestInit) => Promise<Response>;
  /** The CSRF token from `GET /api/session`; called before every state-changing request. */
  getCsrfToken?: () => string | null | undefined | Promise<string | null | undefined>;
}

export interface ApiClient {
  call<K extends JsonRouteKey>(key: K, ...args: ArgsTuple<CallArgs<K>>): Promise<RouteResponse<K>>;
  /** URL for `<img src>`, downloads and feeds (binary and text routes). */
  url<K extends RouteKey>(key: K, ...args: ArgsTuple<UrlArgs<K>>): string;
}

type QueryInput = Parameters<typeof encodeQuery>[0];

interface LooseArgs {
  params?: Record<string, string>;
  query?: QueryInput;
  body?: unknown;
  signal?: AbortSignal;
}

function toFormData(body: unknown): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(body ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item === undefined || item === null) continue;
      form.append(key, item instanceof Blob ? item : String(item));
    }
  }
  return form;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

async function readResponse(res: Response, spec: RouteSpec): Promise<unknown> {
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok) {
    if (type.startsWith(PROBLEM_CONTENT_TYPE)) {
      const problem = Problem.safeParse(await readJson(res));
      if (problem.success) throw AppError.fromProblem(problem.data);
    }
    throw new AppError('RESPONSE_INVALID', { detail: `HTTP ${res.status} without a problem body` });
  }
  if (!type.startsWith('application/json'))
    throw new AppError('RESPONSE_INVALID', {
      detail: `Expected JSON, got ${type || 'no content type'}`,
    });
  const parsed = spec.response.safeParse(await readJson(res));
  if (!parsed.success) throw appErrorFromZod(parsed.error, 'response');
  return parsed.data;
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = options.baseUrl ?? '';
  // Wrapped so a browser's window.fetch is not called with the wrong `this`.
  const fetchImpl = options.fetch ?? ((input: string, init: RequestInit) => fetch(input, init));

  const urlFor = (key: RouteKey, args: LooseArgs = {}) =>
    baseUrl + buildPath(parseRouteKey(key).path, args.params) + encodeQuery(args.query);

  async function call(key: JsonRouteKey, args: LooseArgs = {}): Promise<unknown> {
    const spec: RouteSpec = routes[key];
    const headers = new Headers({ accept: `application/json, ${PROBLEM_CONTENT_TYPE}` });
    let body: BodyInit | undefined;
    if (spec.body && spec.bodyType === 'multipart') body = toFormData(args.body);
    else if (spec.body) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(args.body ?? {});
    }
    if (spec.csrf) {
      const token = await options.getCsrfToken?.();
      if (token) headers.set(CSRF_HEADER, token);
    }
    const init: RequestInit = {
      method: parseRouteKey(key).method,
      headers,
      credentials: 'same-origin',
    };
    if (body !== undefined) init.body = body;
    if (args.signal) init.signal = args.signal;
    let res: Response;
    try {
      res = await fetchImpl(urlFor(key, args), init);
    } catch (error) {
      if (args.signal?.aborted) throw error; // callers treat aborts as aborts, not as failures
      throw new AppError('NETWORK_ERROR', { cause: error });
    }
    return readResponse(res, spec);
  }

  // The public generic signatures cannot be checked against the untyped runtime lookups above;
  // the route schemas are what make the results true.
  return {
    call: call as ApiClient['call'],
    url: urlFor as ApiClient['url'],
  };
}

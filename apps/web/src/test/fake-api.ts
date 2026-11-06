// An in-memory stand-in for the server in component tests. Requests go through the real route table:
// `parseRequest` validates them exactly as the server will (so a test fails when the UI sends
// something the contract rejects), and responses are parsed with each route's response schema.
import {
  AppError,
  isAppError,
  matchRoute,
  PROBLEM_CONTENT_TYPE,
  parseRequest,
  type RouteInput,
  type RouteKey,
  type RouteOutput,
} from '@seshatlas/core';
import { vi } from 'vitest';

export type Handler<K extends RouteKey> = (
  input: RouteInput<K>,
) => RouteOutput<K> | Response | Promise<RouteOutput<K> | Response>;
export type Handlers = { [K in RouteKey]?: Handler<K> };

export interface FakeCall {
  key: RouteKey;
  input: unknown;
  headers: Headers;
}

function problem(e: AppError): Response {
  return new Response(JSON.stringify(e.toProblem()), {
    status: e.status,
    headers: { 'content-type': PROBLEM_CONTENT_TYPE },
  });
}

/** Stubs the global fetch; returns the recorded calls. Unhandled routes answer 501. */
export function installFakeApi(handlers: Handlers) {
  const calls: FakeCall[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = new URL(url, 'http://localhost');
    const match = matchRoute(init.method ?? 'GET', u.pathname);
    if (!match) return problem(new AppError('NOT_FOUND'));
    let body: unknown;
    if (typeof init.body === 'string') body = JSON.parse(init.body);
    else if (init.body instanceof FormData) body = Object.fromEntries(init.body.entries());
    const headers = new Headers(init.headers);
    try {
      const input = parseRequest(match.key, { params: match.params, query: u.searchParams, body });
      calls.push({ key: match.key, input, headers });
      const handler = handlers[match.key] as Handler<RouteKey> | undefined;
      if (!handler) return new Response('not implemented in the fake', { status: 501 });
      const out = await handler(input as RouteInput<RouteKey>);
      if (out instanceof Response) return out;
      return new Response(JSON.stringify(match.spec.response.parse(out)), {
        status: match.spec.status ?? 200,
        headers: { 'content-type': 'application/json' },
      });
    } catch (e) {
      if (isAppError(e)) return problem(e);
      throw e;
    }
  });
  vi.stubGlobal('fetch', fetch);
  return {
    calls,
    fetch,
    callsTo: (key: RouteKey) => calls.filter((c) => c.key === key),
  };
}

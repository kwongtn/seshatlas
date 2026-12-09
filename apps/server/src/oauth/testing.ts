// Helpers for tests that walk the OAuth flow the way a connector does: register, authorize in a
// browser (the owner's session decides), exchange the code. Not imported by the server.
import { createHash, randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Hono } from 'hono';
import { expect } from 'vitest';
import type { TestClient, TestServer } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';
import { oauthState } from './issuer.js';
import { SlidingWindow } from './ratelimit.js';

export const ORIGIN = 'http://localhost';
export const RESOURCE = `${ORIGIN}/mcp`;
export const REDIRECT = 'http://localhost:7777/callback';

export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

export async function register(
  app: Hono,
  body: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Promise<Response> {
  return app.request('/oauth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({
      client_name: 'Test Connector',
      redirect_uris: [REDIRECT],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      ...body,
    }),
  });
}

export interface AuthorizeParams {
  client_id: string;
  redirect_uri?: string;
  state?: string;
  challenge: string;
  resource?: string | null;
  scope?: string;
  response_type?: string;
  method?: string | null;
}

export function authorizeUrl(p: AuthorizeParams): string {
  const q = new URLSearchParams({
    client_id: p.client_id,
    response_type: p.response_type ?? 'code',
  });
  if (p.redirect_uri !== undefined) q.set('redirect_uri', p.redirect_uri);
  q.set('code_challenge', p.challenge);
  if (p.method !== null) q.set('code_challenge_method', p.method ?? 'S256');
  if (p.resource !== null) q.set('resource', p.resource ?? RESOURCE);
  if (p.state !== undefined) q.set('state', p.state);
  if (p.scope !== undefined) q.set('scope', p.scope);
  return `/oauth/authorize?${q}`;
}

export const authorize = (app: Hono, p: AuthorizeParams) => app.request(authorizeUrl(p));

/** The `request` id from the consent redirect (`/oauth/consent?request=<id>`). */
export function requestId(res: Response): string {
  const loc = res.headers.get('location') ?? '';
  const id = new URL(loc, ORIGIN).searchParams.get('request');
  if (res.status !== 302 || !id) throw new Error(`no consent redirect: ${res.status} ${loc}`);
  return id;
}

export interface Approve {
  decision: 'approve';
  scopes: string[];
  redaction_profile?: 'none' | 'pseudonymize' | 'strip';
  can_see_clients?: boolean;
}

export const ALL = [
  'packs:read',
  'readings:read',
  'entities:read',
  'entities:read_sensitive',
  'context:read',
  'stats:read',
  'interpretations:write',
];

export async function decide(
  owner: TestClient,
  id: string,
  body: Approve | { decision: 'deny' } = { decision: 'approve', scopes: ALL },
): Promise<Response> {
  const d =
    body.decision === 'approve'
      ? { redaction_profile: 'pseudonymize', can_see_clients: false, ...body }
      : body;
  return owner.post(`/api/oauth/requests/${id}/decision`, d);
}

export const token = (
  app: Hono,
  form: Record<string, string>,
  headers: Record<string, string> = {},
) =>
  app.request('/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(form).toString(),
  });

export interface Granted {
  client_id: string;
  verifier: string;
  code: string;
  redirect_to: string;
  access_token: string;
  refresh_token: string;
  scope: string;
}

/** Register, authorize, approve as the owner and exchange the code. */
export async function connect(
  srv: TestServer,
  owner: TestClient,
  o: {
    approve?: Approve;
    scope?: string;
    name?: string;
    redirect?: string;
  } = {},
): Promise<Granted> {
  const reg = (await (
    await register(srv.app, {
      ...(o.name ? { client_name: o.name } : {}),
      redirect_uris: [o.redirect ?? REDIRECT],
    })
  ).json()) as { client_id: string };
  const { verifier, challenge } = pkce();
  const res = await authorize(srv.app, {
    client_id: reg.client_id,
    redirect_uri: o.redirect ?? REDIRECT,
    state: 'st-1',
    challenge,
    ...(o.scope ? { scope: o.scope } : {}),
  });
  const decision = await owner.ok<{ redirect_to: string }>(
    decide(owner, requestId(res), o.approve),
  );
  const code = new URL(decision.redirect_to).searchParams.get('code') as string;
  const t = await token(srv.app, {
    grant_type: 'authorization_code',
    client_id: reg.client_id,
    code,
    redirect_uri: o.redirect ?? REDIRECT,
    code_verifier: verifier,
    resource: RESOURCE,
  });
  const body = (await t.json()) as { access_token: string; refresh_token: string; scope: string };
  if (t.status !== 200) throw new Error(`token failed: ${JSON.stringify(body)}`);
  return {
    client_id: reg.client_id,
    verifier,
    code,
    redirect_to: decision.redirect_to,
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    scope: body.scope,
  };
}

// ---- helpers for the security tests (oauth*.test.ts) ----

/** `application/json` error body of an OAuth endpoint with the status and `Cache-Control: no-store` checked. */
export async function expectOAuthError(
  res: Response | Promise<Response>,
  status: number,
  error: string,
): Promise<{ error: string; error_description?: string }> {
  const r = await res;
  const text = await r.text();
  expect(r.status, text).toBe(status);
  expect(r.headers.get('cache-control')).toBe('no-store');
  const body = JSON.parse(text) as { error: string; error_description?: string };
  expect(body.error).toBe(error);
  return body;
}

/** MCP is off: a plain 404 problem+json, like a path that does not exist, and no OAuth challenge (ADR-0029). */
export async function expectMcpOff(res: Response | Promise<Response>): Promise<void> {
  const r = await res;
  const text = await r.text();
  expect(r.status, text).toBe(404);
  expect(r.headers.get('content-type')).toMatch(/^application\/problem\+json/);
  expect(JSON.parse(text)).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  expect(r.headers.get('www-authenticate')).toBeNull();
  expect(r.headers.get('location')).toBeNull();
}

/** A fixed-text HTML error page: no redirect at all, and nothing the caller sent is echoed back. */
export async function expectErrorPage(
  res: Response | Promise<Response>,
  status: number,
  echo: string[] = [],
) {
  const r = await res;
  const text = await r.text();
  expect(r.status, text).toBe(status);
  expect(r.headers.get('location')).toBeNull();
  expect(r.headers.get('content-type')).toMatch(/^text\/html/);
  expect(r.headers.get('cache-control')).toBe('no-store');
  for (const s of echo) expect(text).not.toContain(s);
}

/** The redirect an authorize error or a decision sends the browser to. */
export function redirectParams(res: Response): URL {
  expect(res.status).toBe(302);
  const loc = res.headers.get('location');
  expect(loc).toBeTruthy();
  return new URL(loc as string);
}

/** Forget every OAuth client (requests, grants, codes and tokens go with them) and the limiter counters. */
export async function resetOAuth(srv: TestServer): Promise<void> {
  await srv.ctx.db.rawExec(sql`DELETE FROM oauth_clients`);
  const s = oauthState(srv.ctx);
  s.register = new SlidingWindow();
  s.token = new SlidingWindow();
  s.mcp = new SlidingWindow();
}

/** The rows of a raw SELECT (`?` placeholders; write it so that it runs on both backends). */
export const dbAll = <T = Record<string, unknown>>(
  srv: TestServer,
  text: string,
  ...args: unknown[]
): Promise<T[]> => rowsOf<T>(srv.ctx.db, text, ...args);

/** Names of the tables with a column value that contains `needle`. */
export async function tablesHolding(srv: TestServer, needle: string): Promise<string[]> {
  const names = await dbAll<{ name: string }>(
    srv,
    srv.ctx.db.kind === 'sqlite'
      ? `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
      : `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  );
  const held: string[] = [];
  for (const { name } of names)
    if (
      (await dbAll(srv, `SELECT * FROM "${name}"`)).some((r) =>
        Object.values(r).some((v) => String(v).includes(needle)),
      )
    )
      held.push(name);
  return held;
}

export interface CodeGrant {
  client_id: string;
  verifier: string;
  challenge: string;
  code: string;
  request_id: string;
  redirect: string;
  redirect_to: string;
}

/** Register (unless `client_id` is given), authorize, approve as the owner; stops before the code exchange. */
export async function grantCode(
  srv: TestServer,
  owner: TestClient,
  o: {
    client_id?: string;
    reg?: Record<string, unknown>;
    redirect?: string;
    scope?: string;
    state?: string;
    approve?: Approve;
  } = {},
): Promise<CodeGrant> {
  const redirect = o.redirect ?? REDIRECT;
  const client_id =
    o.client_id ??
    (
      (await (await register(srv.app, { redirect_uris: [redirect], ...o.reg })).json()) as {
        client_id: string;
      }
    ).client_id;
  const { verifier, challenge } = pkce();
  const res = await authorize(srv.app, {
    client_id,
    redirect_uri: redirect,
    state: o.state ?? 'st-1',
    challenge,
    ...(o.scope ? { scope: o.scope } : {}),
  });
  const request_id = requestId(res);
  const decision = await owner.ok<{ redirect_to: string }>(decide(owner, request_id, o.approve));
  const code = new URL(decision.redirect_to).searchParams.get('code') as string;
  return {
    client_id,
    verifier,
    challenge,
    code,
    request_id,
    redirect,
    redirect_to: decision.redirect_to,
  };
}

/** The authorization_code token request for a grant; `over` replaces fields (`undefined` removes one). */
export function exchange(
  app: Hono,
  g: Pick<CodeGrant, 'client_id' | 'code' | 'verifier'> & { redirect?: string },
  over: Record<string, string | undefined> = {},
  headers: Record<string, string> = {},
): Promise<Response> {
  const form: Record<string, string | undefined> = {
    grant_type: 'authorization_code',
    client_id: g.client_id,
    code: g.code,
    redirect_uri: g.redirect ?? REDIRECT,
    code_verifier: g.verifier,
    resource: RESOURCE,
    ...over,
  };
  return Promise.resolve(token(app, defined(form), headers));
}

export function refresh(
  app: Hono,
  client_id: string,
  refresh_token: string,
  over: Record<string, string | undefined> = {},
  headers: Record<string, string> = {},
): Promise<Response> {
  return Promise.resolve(
    token(
      app,
      defined({ grant_type: 'refresh_token', client_id, refresh_token, ...over }),
      headers,
    ),
  );
}

const defined = (o: Record<string, string | undefined>): Record<string, string> =>
  Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => e[1] !== undefined));

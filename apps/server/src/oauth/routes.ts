// The OAuth 2.1 authorization server endpoints (ADR-0021): discovery metadata (RFC 9728, RFC 8414),
// dynamic registration (RFC 7591), authorize (code + PKCE S256 + resource indicator), token, revoke
// (RFC 7009). They sit outside `/api`: no cookie session, no CSRF, form or JSON bodies as the RFCs say.

import { timingSafeEqual } from 'node:crypto';
import { AppError, DEFAULT_OAUTH_SCOPES, GRANTABLE_SCOPES, wellFormed } from '@seshatlas/core';
import type { Context, Hono } from 'hono';
import { sha256Hex } from '../auth/crypto.js';
import { coarsenIp } from '../auth/device.js';
import type { AppContext } from '../context.js';
import { readLimited } from '../http/body.js';
import { cleanForm, OAUTH_CREDENTIAL_FIELDS } from '../http/clean-input.js';
import { outcomeUnknown, STORAGE_UNAVAILABLE_DETAIL, storageOutage } from '../http/dispatch.js';
import { requestFacts } from '../http/request.js';
import { applySecurityHeaders } from '../http/security.js';
import { mcpState } from '../settings/mcp.js';
import { recordAudit } from './audit.js';
import {
  type ClientRow,
  MAX_PENDING_CLIENTS,
  pendingClientTotal,
  REGISTER_BODY_BYTES,
  REGISTER_PER_HOUR,
  RegistrationBody,
  registerClient,
  sweepClients,
  usableClient,
} from './clients.js';
import { CHALLENGE_RE } from './crypto.js';
import {
  type Endpoints,
  mcpOffResponse,
  oauthEndpoints,
  oauthState,
  sameResource,
} from './issuer.js';
import { loopbackPortEquivalent, parseRedirect, redirectAllowed } from './redirect.js';
import { parseScopeParam } from './scopes.js';
import { createRequest, exchangeCode, OAuthFailure, refreshTokens, revokeToken } from './store.js';

const JSON_HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
  pragma: 'no-cache',
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

const oauthError = (
  error: string,
  description: string,
  status = 400,
  extra: Record<string, string> = {},
) => json({ error, error_description: description }, status, extra);

/**
 * A write whose connection was lost after it was sent (ADR-0155). RFC 6749 error-description grammar: printable ASCII, no quote,
 * no backslash. It names the consequence of a blind retry, because a client keys on `error` and cannot look at the database.
 */
const OUTCOME_UNKNOWN_DETAIL =
  'The connection to the database was lost while saving, so the result is unknown. Do not repeat this request blindly: a code or refresh token sent again after a change that was saved counts as reuse and ends the grant.';

/** A fixed-text page for errors that must not redirect (bad client or redirect URI). Echoes nothing. */
function errorPage(message: string, status: number): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Seshatlas</title></head><body><h1>This connection request cannot continue</h1><p>${message}</p><p>Nothing was shared. You can close this tab.</p></body></html>`;
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function endpoints(app: AppContext, c: Context): Promise<Endpoints | undefined> {
  const r = await oauthEndpoints(app, requestFacts(app, c).origin);
  return 'endpoints' in r ? r.endpoints : undefined;
}

export function authorizationServerMetadata(e: Endpoints) {
  return {
    issuer: e.issuer,
    authorization_endpoint: `${e.issuer}/oauth/authorize`,
    token_endpoint: `${e.issuer}/oauth/token`,
    registration_endpoint: `${e.issuer}/oauth/register`,
    revocation_endpoint: `${e.issuer}/oauth/revoke`,
    scopes_supported: [...GRANTABLE_SCOPES],
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_basic', 'client_secret_post'],
    revocation_endpoint_auth_methods_supported: [
      'none',
      'client_secret_basic',
      'client_secret_post',
    ],
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: false,
  };
}

export function protectedResourceMetadata(e: Endpoints) {
  return {
    resource: e.resource,
    authorization_servers: [e.issuer],
    // RFC 9728 / MCP authorization: the minimal set for basic use. More is asked for step by step (insufficient_scope).
    scopes_supported: [...DEFAULT_OAUTH_SCOPES],
    bearer_methods_supported: ['header'],
    resource_name: 'Seshatlas',
  };
}

// ---- helpers for the token-style endpoints ----

/** `application/x-www-form-urlencoded`, bounded; repeated parameters are refused (RFC 6749 section 3.2). */
async function readForm(c: Context, limit: number): Promise<URLSearchParams> {
  const type = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/x-www-form-urlencoded')
    throw new OAuthFailure('invalid_request', 'Send application/x-www-form-urlencoded.');
  let bytes: Uint8Array;
  try {
    bytes = await readLimited(c.req.raw, limit);
  } catch (e) {
    if (e instanceof AppError)
      throw new OAuthFailure('invalid_request', 'The request body is too large.');
    throw e;
  }
  const form = cleanForm(
    new URLSearchParams(new TextDecoder().decode(bytes)),
    OAUTH_CREDENTIAL_FIELDS,
  );
  const seen = new Set<string>();
  for (const k of form.keys()) {
    if (seen.has(k))
      throw new OAuthFailure('invalid_request', `Parameter ${k.slice(0, 40)} is repeated.`);
    seen.add(k);
  }
  return form;
}

const equalHash = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Client authentication per its registered method (RFC 6749 section 2.3). */
async function authenticateClient(
  app: AppContext,
  c: Context,
  form: URLSearchParams,
): Promise<ClientRow> {
  let id = form.get('client_id') ?? undefined;
  let secret = form.get('client_secret') ?? undefined;
  let basic = false;
  const auth = c.req.header('authorization');
  if (auth) {
    const m = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(auth); // RFC 7617: the scheme name is case-insensitive
    if (!m) throw new OAuthFailure('invalid_client', 'Unsupported client authentication.');
    const [u, p, ...rest] = Buffer.from(m[1] as string, 'base64')
      .toString('utf8')
      .split(':');
    if (u === undefined || p === undefined || rest.length)
      throw new OAuthFailure('invalid_client', 'Malformed client credentials.');
    let user: string;
    let pass: string;
    try {
      user = wellFormed(decodeURIComponent(u)); // the input rule (ADR-0156): an id; the password below is a credential
      pass = decodeURIComponent(p);
    } catch {
      throw new OAuthFailure('invalid_client', 'Malformed client credentials.');
    }
    if (id !== undefined && id !== user)
      throw new OAuthFailure('invalid_request', 'client_id does not match the credentials.');
    if (secret !== undefined)
      throw new OAuthFailure('invalid_request', 'Use one client authentication method.');
    id = user;
    secret = pass;
    basic = true;
  }
  if (!id || id.length > 200) throw new OAuthFailure('invalid_client', 'Unknown client.');
  const client = await usableClient(app, id);
  if (client?.kind !== 'oauth' || client.status !== 'approved')
    throw new OAuthFailure('invalid_client', 'Unknown client.');
  if (client.auth_method === 'none') {
    if (secret !== undefined)
      throw new OAuthFailure('invalid_client', 'This client has no secret.');
    return client;
  }
  const expected = client.auth_method === 'client_secret_basic' ? basic : !basic;
  if (
    !expected ||
    !secret ||
    !client.secret_hash ||
    !equalHash(sha256Hex(secret), client.secret_hash)
  )
    throw new OAuthFailure('invalid_client', 'Client authentication failed.');
  return client;
}

function failure(e: unknown, basicChallenge: boolean): Response {
  if (e instanceof OAuthFailure) {
    const status = e.code === 'invalid_client' ? 401 : 400;
    const extra: Record<string, string> =
      status === 401 && basicChallenge
        ? { 'www-authenticate': 'Basic realm="seshatlas", charset="UTF-8"' }
        : {};
    return oauthError(e.code, e.description, status, extra);
  }
  throw e;
}

function limited(
  app: AppContext,
  c: Context,
  bucket: 'register' | 'token',
  limit: number,
  windowMs: number,
) {
  const v = oauthState(app)[bucket].hit(
    `${bucket}:${requestFacts(app, c).ip}`,
    limit,
    windowMs,
    app.clock(),
  );
  return v.ok
    ? undefined
    : oauthError('temporarily_unavailable', 'Too many requests. Wait and try again.', 429, {
        'retry-after': String(Math.max(1, Math.ceil(v.retryAfterMs / 1000))),
      });
}

// ---- mounting ----

export function mountOAuth(web: Hono, app: AppContext): void {
  const wrap =
    (fn: (c: Context) => Promise<Response> | Response) =>
    async (c: Context): Promise<Response> => {
      let res: Response;
      try {
        // Off means off for every method and path below, before anything else is looked at (ADR-0029).
        res = (await mcpState(app)).enabled ? await fn(c) : mcpOffResponse();
      } catch (e) {
        const outage = storageOutage(app, c, e);
        const unknown = outage ? undefined : outcomeUnknown(app, c, e);
        if (outage)
          // RFC 6749 section 5.2; also when the switch itself could not be read. Nothing here says what was or was not written.
          res = oauthError('temporarily_unavailable', STORAGE_UNAVAILABLE_DETAIL, 503, {
            'retry-after': String(outage.retryAfterS),
          });
        // a write whose outcome is unknown (ADR-0155): never the outage's "retry later" code, and no Retry-After
        else if (unknown) res = oauthError('server_error', OUTCOME_UNKNOWN_DETAIL, 503);
        else {
          app.log.error({ err: e, path: new URL(c.req.url).pathname }, 'oauth endpoint failed');
          res = oauthError('server_error', 'Something went wrong on the server.', 500);
        }
      }
      applySecurityHeaders(res.headers, requestFacts(app, c).secure);
      return res;
    };
  const notFound = () => oauthError('not_found', 'OAuth is not available on this server.', 404);
  const getOnly = (fn: (c: Context) => Promise<Response> | Response) =>
    wrap((c) =>
      c.req.method === 'GET' || c.req.method === 'HEAD'
        ? fn(c)
        : oauthError('invalid_request', 'Use GET.', 405, { allow: 'GET, HEAD' }),
    );
  const postOnly = (fn: (c: Context) => Promise<Response> | Response) =>
    wrap((c) =>
      c.req.method === 'POST'
        ? fn(c)
        : oauthError('invalid_request', 'Use POST.', 405, { allow: 'POST' }),
    );

  // Metadata: no CORS headers (the hosted clients call from their servers; browser tools use their proxy).
  const metadata = (build: (e: Endpoints) => unknown) =>
    getOnly(async (c) => {
      const e = await endpoints(app, c);
      return e ? json(build(e), 200, { 'cache-control': 'public, max-age=300' }) : notFound();
    });
  web.all('/.well-known/oauth-protected-resource', metadata(protectedResourceMetadata));
  web.all('/.well-known/oauth-protected-resource/mcp', metadata(protectedResourceMetadata));
  web.all('/.well-known/oauth-authorization-server', metadata(authorizationServerMetadata));

  web.all(
    '/oauth/register',
    postOnly(async (c) => {
      if (!(await endpoints(app, c))) return notFound();
      const tooMany = limited(app, c, 'register', REGISTER_PER_HOUR, 3_600_000);
      if (tooMany) return tooMany;
      if (c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
        return oauthError('invalid_client_metadata', 'Send application/json.');
      let raw: unknown;
      try {
        raw = JSON.parse(
          new TextDecoder().decode(await readLimited(c.req.raw, REGISTER_BODY_BYTES)),
        );
      } catch (e) {
        if (e instanceof AppError)
          return oauthError('invalid_client_metadata', 'The registration is too large.', 413);
        return oauthError('invalid_client_metadata', 'The body is not valid JSON.');
      }
      const body = RegistrationBody.safeParse(raw);
      if (!body.success)
        return oauthError('invalid_client_metadata', 'The registration metadata is not valid.');
      await sweepClients(app);
      const from = coarsenIp(requestFacts(app, c).ip);
      // The cap count, the insert and its audit row in one transaction: registrations in flight cannot all pass the count.
      // pendingClientTotal and registerClient write through app.db, which joins this transaction (statements only).
      const reg = await app.db.tx(async (tx) => {
        if ((await pendingClientTotal(app)) >= MAX_PENDING_CLIENTS) return undefined;
        const r = await registerClient(app, body.data, from);
        if (r.ok)
          await recordAudit(app, tx, {
            userId: null,
            actor: `oauth:${r.client.id}`,
            action: 'oauth.client_registered',
            targetType: 'oauth_client',
            targetId: r.client.id,
            details: { redirect_hosts: r.client.redirect_uris.map((u) => new URL(u).host) },
          });
        return r;
      });
      if (!reg)
        return oauthError(
          'temporarily_unavailable',
          'Too many apps are waiting for approval. Approve or delete some in Seshatlas, then try again.',
          429,
          { 'retry-after': '3600' },
        );
      if (!reg.ok) return oauthError(reg.error, reg.description);
      return json(
        {
          client_id: reg.client.id,
          client_id_issued_at: Math.floor(reg.client.created_ms / 1000),
          ...(reg.secret ? { client_secret: reg.secret, client_secret_expires_at: 0 } : {}),
          client_name: reg.client.name,
          redirect_uris: reg.client.redirect_uris,
          token_endpoint_auth_method: reg.client.auth_method,
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
        },
        201,
      );
    }),
  );

  web.all(
    '/oauth/authorize',
    getOnly(async (c) => {
      const e = await endpoints(app, c);
      if (!e) return errorPage('This server does not accept remote connections yet.', 404);
      const limit = limited(app, c, 'token', 120, 60_000);
      if (limit) return errorPage('Too many requests. Wait a minute and try again.', 429);
      const q = cleanForm(new URL(c.req.url).searchParams); // the input rule (ADR-0156): `state` is stored
      const seen = new Set<string>();
      for (const k of q.keys()) {
        if (seen.has(k)) return errorPage('The request repeats a parameter.', 400);
        seen.add(k);
      }
      const clientId = q.get('client_id');
      const client =
        clientId && clientId.length <= 200 ? await usableClient(app, clientId) : undefined;
      if (client?.kind !== 'oauth') return errorPage('The app is not registered here.', 400);
      // The redirect URI is checked before anything can redirect (no open redirect). It must be the registered one, or
      // (loopback only, RFC 8252 section 7.3) the registered one with another port; it is stored as sent, and the token
      // endpoint later requires exactly that string. The allow-list is applied to what was sent, so an operator who
      // pinned a loopback port there keeps it pinned.
      let redirect = q.get('redirect_uri') ?? undefined;
      if (redirect === undefined && client.redirect_uris.length === 1)
        redirect = client.redirect_uris[0];
      const parsed = parseRedirect(redirect);
      if (
        !redirect ||
        !parsed ||
        !redirectAllowed(parsed.uri, app.config.mcp.redirectAllow) ||
        !(
          client.redirect_uris.includes(redirect) ||
          (app.config.mcp.loopbackAnyPort &&
            client.redirect_uris.some((r) => loopbackPortEquivalent(r, redirect as string)))
        )
      )
        return errorPage('The return address does not match what the app registered.', 400);

      const state = q.get('state') ?? undefined;
      const back = (error: string, description: string) =>
        redirectError(e, redirect as string, error, description, state);
      if (state !== undefined && state.length > 512)
        return back('invalid_request', 'state is too long.');
      if (q.get('response_type') !== 'code')
        return back('unsupported_response_type', 'Only response_type=code is supported.');
      const challenge = q.get('code_challenge');
      if (!challenge || !CHALLENGE_RE.test(challenge))
        return back('invalid_request', 'A PKCE code_challenge is required.');
      if (q.get('code_challenge_method') !== 'S256')
        return back('invalid_request', 'code_challenge_method must be S256.');
      const resource = q.get('resource');
      if (!resource) return back('invalid_target', 'The resource parameter is required.');
      if (!sameResource(resource, e.resource))
        return back('invalid_target', 'resource must be the MCP endpoint of this server.');
      const { scopes, unknown } = parseScopeParam(q.get('scope'));
      if (unknown.length) return back('invalid_scope', 'An unknown scope was requested.');
      const id = await createRequest(app, {
        client_id: client.id,
        redirect_uri: redirect,
        state: state ?? null,
        scopes: scopes.length ? scopes : [...DEFAULT_OAUTH_SCOPES],
        scope_defaulted: scopes.length === 0,
        code_challenge: challenge,
        resource: e.resource,
      });
      // The app was deleted or swept after the check above: the same page as an app that was never here.
      if (id === undefined) return errorPage('The app is not registered here.', 400);
      return new Response(null, {
        status: 302,
        headers: {
          location: `/oauth/consent?request=${encodeURIComponent(id)}`,
          'cache-control': 'no-store',
        },
      });
    }),
  );

  web.all(
    '/oauth/token',
    postOnly(async (c) => {
      if (!(await endpoints(app, c))) return notFound();
      const tooMany = limited(app, c, 'token', 120, 60_000);
      if (tooMany) return tooMany;
      const basic = !!c.req.header('authorization');
      try {
        const form = await readForm(c, 16 * 1024);
        const client = await authenticateClient(app, c, form);
        const grant = form.get('grant_type');
        const e = (await endpoints(app, c)) as Endpoints;
        const resource = form.get('resource') ?? undefined;
        if (resource !== undefined && !sameResource(resource, e.resource))
          throw new OAuthFailure(
            'invalid_target',
            'resource must be the MCP endpoint of this server.',
          );
        if (grant === 'authorization_code') {
          const code = form.get('code');
          if (!code || code.length > 256)
            throw new OAuthFailure('invalid_request', 'code is required.');
          return json(
            await exchangeCode(app, {
              client,
              code,
              redirectUri: form.get('redirect_uri') ?? undefined,
              verifier: form.get('code_verifier') ?? undefined,
              resource,
            }),
          );
        }
        if (grant === 'refresh_token') {
          const token = form.get('refresh_token');
          if (!token || token.length > 256)
            throw new OAuthFailure('invalid_request', 'refresh_token is required.');
          const scope = form.get('scope');
          const parsed = scope === null ? undefined : parseScopeParam(scope);
          if (parsed?.unknown.length)
            throw new OAuthFailure('invalid_scope', 'An unknown scope was requested.');
          return json(
            await refreshTokens(app, {
              client,
              refreshToken: token,
              scope: parsed?.scopes,
              resource,
            }),
          );
        }
        throw new OAuthFailure(
          'unsupported_grant_type',
          'Only authorization_code and refresh_token are supported.',
        );
      } catch (e) {
        return failure(e, basic);
      }
    }),
  );

  web.all(
    '/oauth/revoke',
    postOnly(async (c) => {
      if (!(await endpoints(app, c))) return notFound();
      const tooMany = limited(app, c, 'token', 120, 60_000);
      if (tooMany) return tooMany;
      try {
        const form = await readForm(c, 16 * 1024);
        const client = await authenticateClient(app, c, form);
        const token = form.get('token');
        if (!token || token.length > 256)
          throw new OAuthFailure('invalid_request', 'token is required.');
        await revokeToken(app, client, token);
        return json({}, 200);
      } catch (e) {
        return failure(e, !!c.req.header('authorization'));
      }
    }),
  );
}

/** An error response redirect to a redirect URI that already passed validation (RFC 6749 section 4.1.2.1). */
export function redirectError(
  e: Endpoints,
  redirectUri: string,
  error: string,
  description: string,
  state: string | undefined,
): Response {
  const url = new URL(redirectUri);
  url.searchParams.set('error', error);
  url.searchParams.set('error_description', description);
  if (state !== undefined) url.searchParams.set('state', state);
  url.searchParams.set('iss', e.issuer);
  return new Response(null, {
    status: 302,
    headers: { location: url.toString(), 'cache-control': 'no-store' },
  });
}

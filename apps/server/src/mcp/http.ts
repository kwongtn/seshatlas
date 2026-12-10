// `/mcp`: the Streamable HTTP endpoint (MCP 2026-07-28, with the 2025 revisions served statelessly by
// the SDK). Order of checks: enabled (the instance), Host (DNS rebinding), Origin, size, bearer token (audience,
// expiry, client status, account status, scopes on every call), the account's own switch, rate limit per client and
// per account, then the SDK.
import {
  createMcpHandler,
  OAuthError,
  OAuthErrorCode,
  ProtocolErrorCode,
  requireBearerAuth,
} from '@modelcontextprotocol/server';
import { AppError } from '@seshatlas/core';
import type { Context, Hono } from 'hono';
import type { AppContext } from '../context.js';
import { isOutcomeUnknown, isRetryable } from '../db/exec.js';
import { readLimited } from '../http/body.js';
import { cleanJsonBytes } from '../http/clean-input.js';
import { outcomeUnknown, STORAGE_UNAVAILABLE_DETAIL, storageOutage } from '../http/dispatch.js';
import { requestFacts } from '../http/request.js';
import { applySecurityHeaders } from '../http/security.js';
import { endpointsFor, mcpOffResponse, oauthEndpoints, oauthState } from '../oauth/issuer.js';
import { isLoopbackHost } from '../oauth/redirect.js';
import { type Principal, verifyBearer } from '../oauth/store.js';
import { mcpState } from '../settings/mcp.js';
import { buildMcpServer } from './server.js';

const MAX_BODY = 1024 * 1024;
/** Calls per minute over all of one account's apps (contract 3.16); a single app may still be set higher. */
export const MCP_USER_LIMIT_PER_MIN = 1200;
/** The SDK refuses larger JSON-RPC batches. */
const MAX_BATCH = 100;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6 = /^\[[0-9a-f:.]+\]$/i;

/** A real IP literal (octets 0..255, bracketed IPv6): no name can be rebound onto one. */
function isIpLiteral(host: string): boolean {
  const v4 = IPV4.exec(host);
  if (v4) return v4.slice(1).every((o) => Number(o) <= 255);
  if (!IPV6.test(host)) return false;
  try {
    return new URL(`http://${host}`).hostname === host;
  } catch {
    return false;
  }
}

function rpcError(
  status: number,
  message: string,
  headers: Record<string, string> = {},
  code = -32000,
): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', error: { code, message }, id: null }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
}

/**
 * A database outage met where the SDK would answer with a 500 of its own: its bearer gate (an error from the verifier) and its
 * factory (an error from building the server). The SDK swallows the error, so the request keeps it here (retryable ones and
 * a COMMIT whose outcome is unknown only, so every other error keeps its answer) and `serve` throws it again, where one place
 * answers it.
 */
interface Kept {
  error?: unknown;
}
function keep(kept: Kept | undefined, e: unknown): never {
  if (kept && (isRetryable(e) || isOutcomeUnknown(e))) kept.error = e;
  throw e;
}

const HOST_HEADER = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?$/i;

/**
 * Host names that may reach /mcp. IP literals cannot be rebound, so any is allowed. The header must be
 * exactly `host[:port]`: userinfo, paths and other tricks are refused rather than re-parsed.
 */
export function hostAllowed(app: AppContext, hostHeader: string | undefined): boolean {
  const m = hostHeader ? HOST_HEADER.exec(hostHeader) : null;
  if (!m || (m[2] !== undefined && Number(m[2]) > 65_535)) return false;
  const host = (m[1] as string).toLowerCase();
  if (isIpLiteral(host) || isLoopbackHost(host)) return true;
  const pub = app.config.publicUrl?.hostname.toLowerCase();
  return host === pub || app.config.mcp.allowedHosts.includes(host);
}

/** A present Origin must be this server's own (or an operator-listed one): no browser page may call /mcp. */
export function originAllowed(app: AppContext, origin: string | undefined, own: string): boolean {
  if (origin === undefined) return true;
  return (
    origin === own ||
    origin === app.config.publicUrl?.origin ||
    app.config.allowedOrigins.includes(origin)
  );
}

export function mountMcp(web: Hono, app: AppContext): void {
  const handler = createMcpHandler(
    async (ctx) => {
      const p = ctx.authInfo?.extra?.principal as Principal | undefined;
      if (!p) throw new Error('unauthenticated request reached the MCP factory');
      try {
        return await buildMcpServer(app, p);
      } catch (e) {
        return keep(ctx.authInfo?.extra?.kept as Kept | undefined, e);
      }
    },
    {
      legacy: 'stateless',
      maxRequestBodySize: MAX_BODY,
      maxSubscriptions: 0,
      onerror: (e) => app.log.warn({ err: e }, 'mcp transport error'),
    },
  );

  web.all('/mcp', async (c: Context) => {
    const facts = requestFacts(app, c);
    let res: Response;
    try {
      res = await serve(c, facts.origin);
    } catch (e) {
      const outage = storageOutage(app, c, e);
      const unknown = outage ? undefined : outcomeUnknown(app, c, e);
      if (outage)
        // the request did not complete, and nothing here says what was or was not written (ADR-0148)
        res = rpcError(
          503,
          STORAGE_UNAVAILABLE_DETAIL,
          { 'retry-after': String(outage.retryAfterS) },
          ProtocolErrorCode.InternalError,
        );
      // a COMMIT that lost its connection (ADR-0155): the same wire form, no Retry-After, and it says the outcome is unknown
      else if (unknown) res = rpcError(503, unknown.message, {}, ProtocolErrorCode.InternalError);
      else {
        app.log.error({ err: e }, 'mcp request failed');
        res = rpcError(500, 'Something went wrong on the server.');
      }
    }
    applySecurityHeaders(res.headers, facts.secure);
    return res;
  });

  async function serve(c: Context, ownOrigin: string): Promise<Response> {
    if (!(await mcpState(app)).enabled) return mcpOffResponse();
    if (!hostAllowed(app, c.req.header('host'))) return rpcError(403, 'Invalid Host header.');
    if (!originAllowed(app, c.req.header('origin'), ownOrigin))
      return rpcError(403, 'Invalid Origin header.');
    if (!['POST', 'GET', 'DELETE'].includes(c.req.method))
      return rpcError(405, 'Method not allowed.', { allow: 'POST' });
    const length = Number(c.req.header('content-length') ?? 0);
    if (length > MAX_BODY) return rpcError(413, 'The request is too large.');

    const eps = await oauthEndpoints(app, ownOrigin);
    const resource = 'endpoints' in eps ? eps.endpoints.resource : endpointsFor(ownOrigin).resource;
    const kept: Kept = {};
    const gate = requireBearerAuth({
      verifier: {
        verifyAccessToken: async (token) => {
          const p = await verifyBearer(
            app,
            token,
            'endpoints' in eps ? eps.endpoints.resource : null,
          ).catch((e: unknown) => keep(kept, e));
          if (!p)
            throw new OAuthError(
              OAuthErrorCode.InvalidToken,
              'The token is invalid, expired or revoked.',
            );
          return {
            token,
            clientId: p.clientId,
            scopes: p.scopes,
            expiresAt: Math.floor(p.expiresAt / 1000),
            resource: new URL(resource),
            extra: { principal: p, kept },
          };
        },
      },
      expectedResource: new URL(resource),
      ...('endpoints' in eps ? { resourceMetadataUrl: eps.endpoints.metadataUrl } : {}),
    });
    const auth = await gate(c.req.raw);
    if (auth instanceof Response) {
      if (kept.error !== undefined) throw kept.error; // the gate's own answer for it would be a 500
      return auth;
    }
    const p = auth.extra?.principal as Principal;
    // The account level of the switch, now that the token says whose it is: an account that has not switched MCP on meets
    // what an off server gives (a plain 404), whatever its tokens still say (ADR-0029, MU.4).
    if (!(await mcpState(app, p.userId)).enabled) return mcpOffResponse();

    // A JSON-RPC batch is up to 100 calls in one request, so each message counts against the limit
    // (M4 independent review I4). The body is read once, bounded, and the SDK gets the same bytes.
    let request = c.req.raw;
    let calls = 1;
    if (request.method === 'POST') {
      let bytes: Uint8Array;
      try {
        bytes = cleanJsonBytes(await readLimited(request, MAX_BODY)); // the input rule (ADR-0156)
      } catch (e) {
        if (e instanceof AppError) return rpcError(413, 'The request is too large.');
        throw e;
      }
      try {
        const message: unknown = JSON.parse(new TextDecoder().decode(bytes));
        if (Array.isArray(message)) calls = Math.min(Math.max(message.length, 1), MAX_BATCH);
      } catch {
        // not JSON: the SDK answers with a parse error
      }
      const headers = new Headers(
        [...request.headers].filter(([k]) => k !== 'content-length' && k !== 'transfer-encoding'),
      );
      request = new Request(request.url, { method: 'POST', headers, body: bytes as BodyInit });
    }
    for (let i = 0; i < calls; i++) {
      const verdict = oauthState(app).mcp.hit(
        `mcp:${p.clientId}`,
        p.rateLimitPerMin,
        60_000,
        app.clock(),
      );
      if (!verdict.ok)
        return rpcError(429, 'Rate limit reached for this connection.', {
          'retry-after': String(Math.max(1, Math.ceil(verdict.retryAfterMs / 1000))),
        });
      // One account's apps together: a busy app of one person does not use up what another person's apps may do. The cap
      // never lowers what a single app was set to (a client set above it keeps its own limit).
      const mine = oauthState(app).mcp.hit(
        `mcpuser:${p.userId}`,
        Math.max(MCP_USER_LIMIT_PER_MIN, p.rateLimitPerMin),
        60_000,
        app.clock(),
      );
      if (!mine.ok)
        return rpcError(429, 'Rate limit reached for this account.', {
          'retry-after': String(Math.max(1, Math.ceil(mine.retryAfterMs / 1000))),
        });
    }

    const out = await handler.fetch(request, { authInfo: auth });
    if (kept.error !== undefined) {
      await out.body?.cancel().catch(() => {}); // the SDK's 500 for a server that could not be built
      throw kept.error;
    }
    const res = new Response(out.body, out);
    res.headers.set('cache-control', 'no-store');
    return res;
  }
}

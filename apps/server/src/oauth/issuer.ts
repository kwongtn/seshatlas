// Where this server says it lives (RFC 8414 issuer, RFC 9728 resource, RFC 8707 audience).
// Remote OAuth needs an https `SESHATLAS_PUBLIC_URL`; plain http is accepted only on loopback in
// development, so a token is never issued for an address an attacker could pick through `Host`.
import { AppError, PROBLEM_CONTENT_TYPE } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { mcpState } from '../settings/mcp.js';
import { SlidingWindow } from './ratelimit.js';
import { isLoopbackHost } from './redirect.js';

export interface Endpoints {
  issuer: string;
  /** Canonical resource identifier of the MCP endpoint: `<issuer>/mcp`. */
  resource: string;
  metadataUrl: string;
}

export type OAuthOff = 'mcp_disabled' | 'no_https_public_url';

/**
 * What `/mcp`, `/oauth/*` and the OAuth metadata answer while MCP is off (ADR-0029): a plain 404 problem, the
 * same as for a path that does not exist, and nothing in the log beyond the usual request line.
 */
export function mcpOffResponse(): Response {
  return new Response(JSON.stringify(new AppError('NOT_FOUND').toProblem()), {
    status: 404,
    headers: { 'content-type': PROBLEM_CONTENT_TYPE, 'cache-control': 'no-store' },
  });
}

export function endpointsFor(issuer: string): Endpoints {
  return {
    issuer,
    resource: `${issuer}/mcp`,
    metadataUrl: `${issuer}/.well-known/oauth-protected-resource/mcp`,
  };
}

/** `requestOrigin`: scheme and host the request arrived on (used only in development on loopback). */
export /*@m11*/async function oauthEndpoints(
  app: AppContext,
  requestOrigin: string,
): Promise<{ endpoints: Endpoints } | { off: OAuthOff }> {
  if (!(await mcpState(app)).enabled) return { off: 'mcp_disabled' };
  return publicEndpoints(app, requestOrigin);
}

/**
 * Where OAuth would live if MCP were on: the part of `oauthEndpoints` that does not depend on the switch. The
 * Connected apps screen asks it before the owner turns MCP on, to say whether hosted connectors could reach it.
 */
export function publicEndpoints(
  app: AppContext,
  requestOrigin: string,
): { endpoints: Endpoints } | { off: 'no_https_public_url' } {
  const pub = app.config.publicUrl;
  if (pub) {
    if (pub.protocol === 'https:' || isLoopbackHost(pub.hostname))
      return { endpoints: endpointsFor(pub.origin) };
    return { off: 'no_https_public_url' };
  }
  if (app.config.env !== 'production') {
    try {
      const o = new URL(requestOrigin);
      if (isLoopbackHost(o.hostname)) return { endpoints: endpointsFor(o.origin) };
    } catch {
      /* fall through */
    }
  }
  return { off: 'no_https_public_url' };
}

/** `https://host/mcp` or `https://host/mcp/` (any case in scheme and host), nothing else. */
export function sameResource(candidate: string, canonical: string): boolean {
  try {
    const a = new URL(candidate);
    const b = new URL(canonical);
    if (a.hash || a.search || a.username || a.password) return false;
    return a.origin === b.origin && a.pathname.replace(/\/$/, '') === b.pathname.replace(/\/$/, '');
  } catch {
    return false;
  }
}

export interface OAuthState {
  register: SlidingWindow;
  token: SlidingWindow;
  mcp: SlidingWindow;
}

const states = new WeakMap<AppContext, OAuthState>();

/** Limiter state lives beside the context instead of inside it (tests build many contexts). */
export function oauthState(app: AppContext): OAuthState {
  let s = states.get(app);
  if (!s) {
    s = { register: new SlidingWindow(), token: new SlidingWindow(), mcp: new SlidingWindow() };
    states.set(app, s);
  }
  return s;
}

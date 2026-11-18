// Per-request facts derived once: who is calling, over what, from where.
import type { Context } from 'hono';
import type { AppContext } from '../context.js';

export interface SessionRef {
  tokenHash: string;
  userId: string;
  /** Read from the database for this request, never from the cookie (MU.1). */
  role: 'admin' | 'member';
}

export interface Req {
  app: AppContext;
  c: Context;
  url: URL;
  /** A valid, unexpired session of an active account, or null. */
  session: SessionRef | null;
  /** The caller's zone, read once by `reqTz` (time.ts). */
  tz?: string;
  ip: string;
  /** Request is (or the public URL says it arrives as) HTTPS: Secure cookies, HSTS. */
  secure: boolean;
  /** The origin this server answers as (public URL, else scheme + Host). */
  origin: string;
  /** The JSON body as sent, before schema defaults: lets a handler tell an omitted field from a defaulted one. */
  rawBody?: unknown;
}

// The last entry is the one the (single, trusted) proxy added; earlier ones are client-supplied.
function forwarded(c: Context, name: string): string | undefined {
  return c.req.header(name)?.split(',').at(-1)?.trim() || undefined;
}

/** The TCP peer (the proxy, when there is one); undefined for in-process requests. */
export function peerIp(c: Context): string | undefined {
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  return env?.incoming?.socket?.remoteAddress;
}

export function clientIp(app: AppContext, c: Context): string {
  if (app.config.trustProxy) {
    const ip = forwarded(c, 'x-forwarded-for');
    if (ip) return ip;
  }
  return peerIp(c) ?? 'unknown';
}

export function requestFacts(
  app: AppContext,
  c: Context,
): Pick<Req, 'url' | 'ip' | 'secure' | 'origin'> {
  const url = new URL(c.req.url);
  const proto = app.config.trustProxy ? forwarded(c, 'x-forwarded-proto') : undefined;
  const scheme = proto ? `${proto}:` : url.protocol;
  const pub = app.config.publicUrl;
  return {
    url,
    ip: clientIp(app, c),
    secure: pub?.protocol === 'https:' || scheme === 'https:',
    origin: pub ? pub.origin : `${scheme}//${c.req.header('host') ?? url.host}`,
  };
}

/** Origins allowed to make state-changing requests. */
export function allowedOrigins(req: Pick<Req, 'app' | 'origin'>): string[] {
  return [req.origin, ...req.app.config.allowedOrigins];
}

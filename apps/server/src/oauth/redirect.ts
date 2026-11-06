// Redirect URI validation (RFC 9700 section 2.1, OAuth 2.1 section 7.12.2, MCP security considerations):
// registered once against an allow-list of patterns, compared by exact string match afterwards (a loopback URI may
// differ in its port, RFC 8252 section 7.3, see `loopbackPortEquivalent`).

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

export const isLoopbackHost = (hostname: string) => LOOPBACK.has(hostname.toLowerCase());

export interface ParsedRedirect {
  uri: URL;
  loopback: boolean;
}

/**
 * A redirect URI we would ever redirect to: absolute, https (or http on a loopback host), no user info,
 * no fragment, no query, bounded length, printable ASCII. Returns null otherwise.
 */
export function parseRedirect(raw: unknown): ParsedRedirect | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return null;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point
  if (/[\u0000- \u007f-￿\\]/.test(raw)) return null;
  let uri: URL;
  try {
    uri = new URL(raw);
  } catch {
    return null;
  }
  if (
    uri.username ||
    uri.password ||
    uri.hash ||
    uri.search ||
    raw.includes('#') ||
    raw.includes('?')
  )
    return null;
  const loopback = isLoopbackHost(uri.hostname);
  if (uri.protocol === 'http:' && !loopback) return null;
  if (uri.protocol !== 'http:' && uri.protocol !== 'https:') return null;
  // `new URL` normalises; require the client's spelling to be the normalised one so exact matching is safe.
  if (uri.href !== raw) return null;
  return { uri, loopback };
}

/** `https://host/path/*`, `http://127.0.0.1:*\/*`. `*` stands for the port or the rest of the path. */
export function matchesPattern(uri: URL, pattern: string): boolean {
  const m = /^(https?):\/\/(\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::(\d{1,5}|\*))?(\/.*)?$/i.exec(pattern);
  if (!m) return false;
  const [, scheme, host, port, path = '/'] = m;
  if (uri.protocol !== `${scheme?.toLowerCase()}:`) return false;
  if (uri.hostname.toLowerCase() !== host?.toLowerCase()) return false;
  const defaultPort = uri.protocol === 'https:' ? '443' : '80';
  if (port !== '*' && (uri.port || defaultPort) !== (port ?? defaultPort)) return false;
  if (path.endsWith('*')) return uri.pathname.startsWith(path.slice(0, -1));
  return uri.pathname === path;
}

export const redirectAllowed = (uri: URL, patterns: readonly string[]) =>
  patterns.some((p) => matchesPattern(uri, p));

/**
 * RFC 8252 section 7.3, when `loopbackAnyPort` is on (the default, ADR-0035): same scheme, same loopback host and same
 * path, any port. `localhost`, `127.0.0.1` and `[::1]` are three different hosts here; a host that is not loopback never
 * gets this. Both URIs have already passed `parseRedirect`, so neither has a query, a fragment or user info.
 */
export function loopbackPortEquivalent(a: string, b: string): boolean {
  const x = parseRedirect(a);
  const y = parseRedirect(b);
  return (
    !!x &&
    !!y &&
    x.loopback &&
    y.loopback &&
    x.uri.protocol === y.uri.protocol &&
    x.uri.hostname === y.uri.hostname &&
    x.uri.pathname === y.uri.pathname
  );
}

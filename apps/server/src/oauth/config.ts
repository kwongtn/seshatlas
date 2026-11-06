// MCP and OAuth settings (SPEC §14.8, ADR-0021). Parsed once with the rest of the configuration.

export interface McpConfig {
  /**
   * `SESHATLAS_MCP_ENABLED` when the operator set it (`true` or `false`), else undefined (ADR-0029). It then
   * overrides the Settings switch in either direction. Never read this to decide a request: use `mcpState`
   * (`settings/mcp.ts`), which looks at the setting when there is no override.
   */
  enabledOverride: boolean | undefined;
  /** Redirect URI patterns a dynamically registered client may use (defaults plus extras). */
  redirectAllow: string[];
  /**
   * RFC 8252 section 7.3: a loopback redirect URI matches on any port (same scheme, same loopback host, same path; the
   * host names are not interchangeable). On by default, because native clients pick a free port per run; set
   * `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` for exact matching (ADR-0035).
   */
  loopbackAnyPort: boolean;
  /** Extra host names `/mcp` accepts in the `Host` header (DNS rebinding allow-list). */
  allowedHosts: string[];
}

/** The hosted clients checked on 2026-11-01 (docs/MCP-CLIENTS.md) plus loopback for desktop and CLI clients. */
export const DEFAULT_REDIRECT_ALLOW = [
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
  'https://chatgpt.com/connector_platform_oauth_redirect',
  'https://chatgpt.com/connector/oauth/*',
  'http://127.0.0.1:*/*',
  'http://localhost:*/*',
  'http://[::1]:*/*',
] as const;

const list = (v: string | undefined) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** A pattern is `scheme://host[:port or :*][/path or /prefix*]`; `*` is the only wildcard. */
export function validPattern(p: string): boolean {
  if (/[\s#?]/.test(p)) return false;
  const m = /^(https?):\/\/(\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::(\d{1,5}|\*))?(\/[^*]*\*?)?$/i.exec(p);
  if (!m) return false;
  // Plain http is for loopback only (OAuth 2.1 / RFC 9700 section 2.6).
  return m[1]?.toLowerCase() === 'https' || /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(m[2] ?? '');
}

export function parseMcpConfig(
  env: Readonly<Record<string, string | undefined>>,
  problems: string[],
): McpConfig {
  const optionalFlag = (name: string): boolean | undefined => {
    const v = env[name]?.trim().toLowerCase();
    if (v === undefined || v === '') return undefined;
    if (v === 'true' || v === '1') return true;
    if (v === 'false' || v === '0') return false;
    problems.push(`${name}: use true or false`);
    return undefined;
  };
  const flag = (name: string, fallback: boolean) => optionalFlag(name) ?? fallback;
  const extra = list(env.SESHATLAS_OAUTH_REDIRECT_ALLOW);
  for (const p of extra)
    if (!validPattern(p))
      problems.push(
        `SESHATLAS_OAUTH_REDIRECT_ALLOW: ${p} is not a valid pattern (https, or http loopback)`,
      );
  const defaults = flag('SESHATLAS_OAUTH_REDIRECT_DEFAULTS', true);
  const allowedHosts = list(env.SESHATLAS_MCP_ALLOWED_HOSTS).map((h) => h.toLowerCase());
  for (const h of allowedHosts)
    if (!/^(\[[0-9a-f:]+\]|[a-z0-9.-]+)$/.test(h))
      problems.push(`SESHATLAS_MCP_ALLOWED_HOSTS: ${h} is not a host name (no port, no scheme)`);
  return {
    enabledOverride: optionalFlag('SESHATLAS_MCP_ENABLED'),
    redirectAllow: [...(defaults ? DEFAULT_REDIRECT_ALLOW : []), ...extra],
    loopbackAnyPort: flag('SESHATLAS_OAUTH_LOOPBACK_ANY_PORT', true),
    allowedHosts,
  };
}

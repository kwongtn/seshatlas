# ADR-0021: OAuth 2.1 authorization server for MCP clients

Status: accepted, 2026-11-01 (M4 server lead). Code: `apps/server/src/oauth/`; session routes in `oauth/api.ts`.

## What was verified (2026-11-01, current text of each)

- MCP specification revision **2026-07-28** (latest): <https://modelcontextprotocol.io/specification/2026-07-28>,
  `basic/authorization`, `.../authorization-server-discovery`, `.../client-registration`,
  `.../security-considerations`, `basic/transports/streamable-http`. Requirements we implement: protected resource
  metadata (RFC 9728) with `authorization_servers`, `WWW-Authenticate: Bearer resource_metadata=...` on 401; AS metadata
  (RFC 8414) with `code_challenge_methods_supported`; PKCE `S256`; `resource` (RFC 8707) required in authorization and
  token requests and validated as the token audience; redirect URIs `localhost` or https, matched exactly; the
  redirect host is shown on the consent screen; `iss` in authorization responses (RFC 9207) and
  `authorization_response_iss_parameter_supported: true`; access tokens only in the `Authorization` header; refresh
  tokens rotate for public clients. **Dynamic Client Registration is "deprecated, kept for backward compatibility"** in
  this revision; **Client ID Metadata Documents (CIMD)** are the SHOULD mechanism. The brief asks for DCR (hosted clients
  use it) and CIMD means the server fetching a URL the client chooses (SSRF); we ship DCR only and advertise
  `client_id_metadata_document_supported: false`. ChatGPT prefers CIMD but supports DCR (below).
- OAuth 2.1 draft: `draft-ietf-oauth-v2-1-17` (2026-10-31, still an Internet-Draft). RFC 9700 (OAuth Security BCP):
  exact redirect matching except loopback ports (RFC 8252 section 7.3, off by default here), PKCE mandatory with
  downgrade protection, single-use codes that revoke what they produced when replayed, no CORS on the authorization
  endpoint, refresh-token rotation. RFC 7591 (DCR), RFC 7636, RFC 7009 (revocation), RFC 8414, RFC 9728, RFC 8707.
- Hosted clients today: Claude connectors call back to `https://claude.ai/api/mcp/auth_callback` (Anthropic notes it may
  move to `https://claude.com/api/mcp/auth_callback`) and support DCR (a 401 `invalid_client` from the token endpoint
  makes Claude re-register); ChatGPT uses `https://chatgpt.com/connector_platform_oauth_redirect` (stable URI) or
  `https://chatgpt.com/connector/oauth/{callback_id}`, prefers CIMD, supports DCR, always sends `resource`, needs
  `S256`, and treats `iss` as required when the AS claims support; Gemini CLI (replaced by the Antigravity CLI on
  2026-06-18 per its docs) and Claude Code use `http://localhost:<port>/...` callbacks and DCR. Sources:
  <https://developers.openai.com/plugins/build/auth>, <https://code.claude.com/docs/en/mcp>,
  <https://geminicli.com/docs/tools/mcp-server>, support.claude.com article 11503834 (seen through search only).
  **Not verified:** a real hosted client against this server (see docs/MCP-CLIENTS.md).

## Decisions

1. **Endpoints**: `GET /.well-known/oauth-protected-resource[/mcp]`, `GET /.well-known/oauth-authorization-server`,
   `POST /oauth/register`, `GET /oauth/authorize`, `POST /oauth/token`, `POST /oauth/revoke`. No CORS headers
   anywhere (the hosted clients call from their servers). The issuer is the origin of `SESHATLAS_PUBLIC_URL`; remote
   OAuth is refused (404) unless that URL is https; plain http is accepted only on a loopback host outside
   production. The `Host` header never sets the issuer when a public URL is configured.
2. **Registration** is anonymous, so it is an abuse surface: 8 KiB body, 10 per hour per address, at most 20 pending
   clients, pending clients are deleted after 24 h, redirect URIs must match an allow-list of patterns (defaults:
   the Claude and ChatGPT URIs above plus `http://127.0.0.1:*/*`, `http://localhost:*/*`, `http://[::1]:*/*`;
   `SESHATLAS_OAUTH_REDIRECT_ALLOW` adds patterns, `SESHATLAS_OAUTH_REDIRECT_DEFAULTS=false` drops the defaults), at
   most 5 URIs, no query or fragment, https or loopback http. Metadata we ignore (logo, contacts, jwks) is never
   stored or fetched. A client omitting `token_endpoint_auth_method` becomes a public client (`none`) with PKCE; the RFC
   default would be a secret, but a self-registering client's secret adds nothing and the MCP clients send `none`.
3. **Approval**: a new client is `pending`. It may reach the consent screen but cannot get a code or token (token
   endpoint: `invalid_client`). The owner's approve decision on the consent screen is the admin approval (SPEC 11.1).
   Consent text comes from server data: scope labels from a fixed table, the redirect host parsed from the stored
   URI, the client name cleaned (NFC, control, bidi and zero-width characters removed, 80 code points).
4. **Authorize**: code + PKCE `S256` only; `plain`, a missing challenge and a missing `resource` are errors;
   `resource` must equal `<issuer>/mcp` (a trailing slash is tolerated); unknown scopes are `invalid_scope`; `state`
   (<= 512) is returned untouched with `iss`. Invalid client or redirect URI never redirects (fixed-text page).
   Redirect URIs are matched exactly at authorize time and re-checked against the current allow-list.
   `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=true` enables RFC 8252 port flexibility on loopback; it is off because the brief
   asks for exact matching. Native clients that choose a new port per run must register again (or the operator turns
   the flag on).
   *Superseded, 2026-11-04: [ADR-0035](0035-loopback-any-port-unticked-risk-provenance.md) turns the flag on by default
   (owner decision 17); `false` still gives exact matching. The text above is kept as the record of M4.*
5. **Codes** live 60 s, are single use and bound to client, redirect URI, challenge and resource. A code is claimed
   before any other check, so a wrong verifier burns it, and a replay revokes the grant it produced. **Access tokens**
   (1 h) and **refresh tokens** (30 days) are opaque 256-bit values (`sla_`, `slr_` prefixes), stored as SHA-256.
   Refresh rotates on every use; replaying a rotated token revokes the whole grant. A refresh may narrow scope, never
   widen. Effective scope on every call = token scope intersected with the client's current scope, so narrowing a
   client takes effect immediately; widening needs a new authorization.
6. **Verification on every `/mcp` call**: token known, not revoked, not expired, audience equals this server's
   resource, grant and client live (`approved`), scopes. Revoking a client sets `revoked_ms` on its grants and tokens
   and its status; the next call fails.
7. **Local (stdio) tokens**: `POST /api/connected-apps/local-tokens` creates an approved `local` client and a `slp_`
   token (default 90 days, max 365), shown once, stored hashed, revocable like any client.
8. **State** lives in SQLite (`oauth_*` tables, migration `0005_mcp_oauth.sql`). Rate-limit counters are in memory
   (a restart buys an abuser at most one window; same trade-off as ADR-0014).
9. **Randomness** (codes, tokens, ids) is confined to `apps/server/src/oauth/` (allow-listed by the P1 guard); it never
   selects anything divinatory.

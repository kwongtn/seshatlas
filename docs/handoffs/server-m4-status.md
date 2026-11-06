# Server status, M4 (MCP server, OAuth, pending queue)

> **Superseded in part by [server-m41-status.md](server-m41-status.md):** MCP is off by default and switched in Settings; an authorize request
> without `scope` gets a minimal set; the owner can grant more than was asked and widen an app later (the token follows); apps that are
> refused for lack of a scope leave permission requests. The routes below are otherwise unchanged.

For the web agent and the next reviewer. Decisions: [ADR-0021](../adr/0021-oauth-authorization-server.md) (OAuth),
[ADR-0022](../adr/0022-mcp-server-and-visibility.md) (MCP, redaction, visibility),
[ADR-0023](../adr/0023-p10-write-path-review-m4.md) (P10 review). Security review: `docs/security-review.md`
"M4 review". How owners connect clients: `docs/MCP-CLIENTS.md`.

Everything the web app calls is in the contract (`packages/core/src/api/routes-mcp.ts`, shapes in
`api/views/mcp.ts`), so `api.call(...)` is typed. All of these are **cookie-session routes** (a bearer token is a 401
on every one of them); every non-GET needs the CSRF header. Errors are problem+json with stable codes; new codes:
`OAUTH_REQUEST_CLOSED` (409), `INTERPRETATION_NOT_PENDING` (409).

## Routes the web uses

| Route | Body / query | Response | Notes |
|---|---|---|---|
| `GET /api/session` | | `logged_in` now carries `pending_count` | the badge; refresh it after accept/reject |
| `GET /api/mcp/status` | | `McpStatus` | `enabled`, `endpoint_url` (copy this into a connector), `oauth_enabled`, `oauth_issuer`, `oauth_disabled_reason` (`mcp_disabled` \| `no_https_public_url`), `scopes[]` (`ScopeInfo`: scope, English label, sensitive, write), `redirect_allow_patterns`, `default_rate_limit_per_min`, `pending_clients` |
| `GET /api/connected-apps` | | `ConnectedApp[]` newest first | also sweeps never-approved clients whose 24 h ran out |
| `GET /api/connected-apps/:id` | | `ConnectedApp` | 404 for an unknown id |
| `PATCH /api/connected-apps/:id` | any of `name`, `scopes[]`, `redaction_profile`, `can_see_clients`, `rate_limit_per_min` (1..6000) | `ConnectedApp` | takes effect on the next call; narrowing scopes also narrows tokens already issued; widening needs the app to authorize again |
| `POST /api/connected-apps/:id/revoke` | | `ConnectedApp` (`status: revoked`) | access and refresh tokens fail at once; the row stays |
| `DELETE /api/connected-apps/:id` | | `{ id }` | deletes the client and its tokens; audit events and export records stay |
| `POST /api/connected-apps/local-tokens` | `{ name?="Local stdio", scopes?=all, redaction_profile?="pseudonymize", can_see_clients?=false, expires_in_days?=90 (1..365) }` | 201 `{ app: ConnectedApp, token }` | `token` (`slp_...`) is shown **once**; never stored in clear |
| `GET /api/oauth/requests/:id` | | `OAuthRequestView` | the consent screen; 409 `OAUTH_REQUEST_CLOSED` when expired (10 min) or already decided |
| `POST /api/oauth/requests/:id/decision` | `{ decision: 'approve', scopes[], redaction_profile, can_see_clients }` or `{ decision: 'deny' }` | `{ redirect_to }` | then `window.location.assign(redirect_to)`; 422 `VALIDATION_FAILED` (finding `SCOPE_NOT_REQUESTED`) when `scopes` is not a non-empty subset of what the app asked for |
| `GET /api/pending` | `limit` (30), `cursor`, `client_id` | `{ items: PendingItem[], next_cursor }` | oldest first (a queue) |
| `GET /api/pending/count` | | `{ count }` | |
| `POST /api/interpretations/:id/accept` | `{ body_markdown? }` | 200 `{ interpretation, predictions }` (as paste-back) | edited text is stored as given; its own trailer, if any, replaces the parsed one; 409 `INTERPRETATION_NOT_PENDING` |
| `POST /api/interpretations/:id/reject` | | `{ id, status: 'rejected', status_changed_at }` | kept for the audit log, shown nowhere else |
| `GET /api/audit-events` | `actor` (exact, or a prefix ending `:` such as `mcp:`), `action`, `target_type`, `limit` (50, max 200), `cursor` | `{ items: AuditEventView[], next_cursor }` | newest first; `details` are metadata only |

### Payloads

```jsonc
// GET /api/oauth/requests/:id  (OAuthRequestView)
{ "id": "req_...", "client_name": "Claude", "client_id": "mcp_...",
  "redirect_uri": "https://claude.ai/api/mcp/auth_callback", "redirect_host": "claude.ai",
  "redirect_is_loopback": false, "first_time": true, "client_status": "pending",
  "scopes_requested": [{ "scope": "readings:read", "label": "Read your readings, ...", "sensitive": false, "write": false }, ...],
  "scopes_default": ["packs:read", "readings:read", ...],
  "redaction_profile_default": "pseudonymize", "can_see_clients_default": false, "rate_limit_per_min": 60,
  "current": null,            // a returning app: { scopes, redaction_profile, can_see_clients }
  "resource": "https://journal.example/mcp", "expires_at": "2026-11-01T18:10:00+08:00" }

// PendingItem
{ "id": "...", "reading": { "id": "...", "occurred_at": "...", "tz": "...", "question": "...", "revision": 2 },
  "stale": true, "reading_revision": 1,
  "author": { "type": "llm", "name": "claude-...", "provider": "anthropic", "model": "...", "client_id": "mcp_..." },
  "client": { "id": "mcp_...", "name": "Claude", "status": "approved" },    // null when the app was deleted
  "received_at": "...", "body_markdown": "...", "structured": { "seshatlas_trailer": 1, ... } | null,
  "trailer_error": null, "language": "en",
  "predictions": [{ "text": "...", "horizon": {...}, "confidence": 0.6, "check_in_at": "..." }],   // what accepting would create
  "invented_cards": ["The Magician"],
  "warnings": ["invented_card", "trailer_error", "stale_reading", "no_trailer"] }

// ConnectedApp: id, kind ('oauth' | 'local'), status ('pending' | 'approved' | 'revoked'), name (untrusted),
// redirect_uris, redirect_hosts, client_uri (untrusted), confidential, scopes, redaction_profile,
// can_see_clients, rate_limit_per_min, created_at, approved_at, revoked_at, last_used_at,
// pending_expires_at, active_tokens, pending_interpretations, token_expires_at (local tokens)
```

## What the UI must show

**Consent screen** (SPA route `/oauth/consent?request=<id>`; the server redirects the browser there after validating
the request; if the person is logged out, log in first and come back with the same query):
- The app name as **plain text** (untrusted: never `{@html}`; it is capped at 80 characters and cleaned, but still
  user-chosen), and **the redirect host prominently** (`redirect_host`), with a warning when `redirect_is_loopback`
  ("any program on this computer could be listening here").
- `first_time: true`: say that approving also approves the app for the first time. Returning apps show `current`.
- The scopes as checkboxes from `scopes_requested` (checked by default, narrower allowed; `sensitive` and `write`
  scopes marked; `interpretations:write` explained: "proposes text that waits in your pending queue").
- The redaction profile that WILL apply (`pseudonymize` default; `none` needs a visible warning that real names
  leave the system; `strip` explained) and the `can_see_clients` toggle (default off, explain client entities).
- Approve / Deny. After a decision navigate to `redirect_to`. On `409 OAUTH_REQUEST_CLOSED` say the request expired
  and ask the person to start again from the app.

**Connected apps**: status banner from `GET /api/mcp/status` (copyable `endpoint_url`; when `oauth_enabled` is false
say hosted connectors need an https `SESHATLAS_PUBLIC_URL`, and that local tokens still work); the list with status,
scopes, profile, `can_see_clients`, rate limit, last used, `pending_interpretations`; pending apps with their expiry;
edit, revoke (explain "stops working at once"), delete; "Create a local token" (name, scopes, profile, expiry) with
a one-time reveal and a copy button, plus the `seshatlas-mcp` command from `docs/MCP-CLIENTS.md`.

**Pending queue**: the badge from `pending_count`; list with client name and time received, the body (sanitised
Markdown, label "written by <model> via <app>, not yet your record"), the predictions that accepting would create,
and the `warnings` (invented cards in particular, stale reading). Accept as it is, edit then accept, or reject. Nothing
here appears in readings, bundles, statistics or open loops until accepted; say so.

**Audit log**: filter by actor (`mcp:` prefix) and action; show tool, result code, ids, and that no content is
stored. Actions written: `mcp.tool_call`, `oauth.client_registered`, `oauth.client_approved`, `oauth.authorized`,
`oauth.denied`, `oauth.token_issued`, `oauth.token_revoked`, `oauth.code_reuse`, `oauth.refresh_reuse`,
`mcp.client_updated`, `mcp.client_revoked`, `mcp.client_deleted`, `mcp.local_token_created`,
`interpretation.accepted`, `interpretation.rejected`.

**"What has left the system"** (entity pages, reading export lists): ExportRecords with `destination: mcp:<client_id>`
and `prompt_ref: null` are tool responses (not bundles): show them as "sent to <app> by a tool call"; `variant` is
`minimal` and meaningless there. Search, open predictions and statistics write one record with `reading_id: null`.

## Protocol endpoints (not in the contract)

| Endpoint | |
|---|---|
| `GET /.well-known/oauth-protected-resource` and `/mcp` | RFC 9728 |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 (S256 only, `iss` supported, DCR, revocation) |
| `POST /oauth/register` | RFC 7591 JSON; 201 `{ client_id, client_secret? ... }`; 400 `invalid_redirect_uri` / `invalid_client_metadata`; 429 |
| `GET /oauth/authorize` | 302 to `/oauth/consent?request=<id>`; a fixed-text HTML page (no redirect) for a bad client or redirect URI |
| `POST /oauth/token` | form; `authorization_code` and `refresh_token`; errors per RFC 6749 plus `invalid_target` |
| `POST /oauth/revoke` | RFC 7009; always 200 for unknown tokens |
| `POST /mcp` | Streamable HTTP (2026-07-28; 2025 revisions served statelessly); `Authorization: Bearer` only |

Token lifetimes: code 60 s, access 1 h, refresh 30 days (rotating), consent request 10 min, pending client 24 h,
local token 90 days by default.

## Run it by hand

```sh
corepack pnpm --filter @seshatlas/server dev        # port 8731; SESHATLAS_DEV_PASSPHRASE='dev passphrase 123' pre-creates the user
# log in and create a local token (see server-status.md "curl sequence" for the CSRF dance), then:
curl -s -X POST http://127.0.0.1:8731/mcp -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' -H 'mcp-protocol-version: 2025-06-18' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
# OAuth in development: loopback origins issue tokens for http://127.0.0.1:8731/mcp. Use the MCP Inspector (see
# docs/MCP-CLIENTS.md) or `claude mcp add --transport http seshatlas http://127.0.0.1:8731/mcp`.
```

## Behaviour worth knowing (found by the tests)

- A call without the scope the tool needs is refused by the protocol layer with `403` and
  `WWW-Authenticate: Bearer error="insufficient_scope", scope="..."`; the audit log shows it as `mcp.tool_call` with
  `result: FORBIDDEN`. Tool-level failures come back as a normal result with `isError: true` and
  `{ "error": "NOT_FOUND" | "CONSENT_REQUIRED" | "INVALID_ARGUMENT" | "UNAVAILABLE" | "INTERNAL", "message" }`. A missing
  reading in a resource read or a prompt get is JSON-RPC `-32602`.
- `list_entities`, `get_entity`, `search_readings` and `get_statistics` match words and tags against what the client
  sees, so searching for a pseudonym ("Person A") finds nothing; the entity id and `querent_entity_id` work.
- A reading that names a client entity does not exist for an app without `can_see_clients`; with it, an entity that has
  not consented answers `CONSENT_REQUIRED` for reads and for `add_interpretation`.
- `seshatctl mcp token [--name] [--days] --data-dir <dir>` creates a local token without the web UI (same record as
  `POST /api/connected-apps/local-tokens`).
- `get_entity_chart` is withheld (`UNAVAILABLE`) under a profile other than `none` unless Settings has
  `redaction_options.keep_birth_data`, because the lunar date and moon phase at birth pin the birth day.

## Known limits

- Rate limits and the DCR hourly counter are in memory (reset on restart).
- Audit events sort by their RFC 3339 string (owner time zone); a DST change can misorder two events inside the hour.
- Loopback redirect ports are matched exactly unless `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=true`. (Since M4.1b the default is `true`: ADR-0035.)
- Resources: `seshatlas://decks/{id}` carries no resolved meanings (use `get_card`).
- The web screens above are not built yet; nothing in `apps/web` was touched.

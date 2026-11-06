# ADR-0029: MCP is off by default and switched in Settings

Status: accepted, 2026-11-04 (M4.1 server lead; owner decision 11 in `docs/AGENT-RULES.md`). Amends
[ADR-0021](0021-oauth-authorization-server.md) and [ADR-0022](0022-mcp-server-and-visibility.md). Code:
`apps/server/src/settings/mcp.ts`, `oauth/issuer.ts`, `oauth/routes.ts`, `mcp/http.ts`, `settings/routes.ts`.

## Deviation from the SPEC

SPEC §14.8 lists `SESHATLAS_MCP_ENABLED` with the default `true`. The owner decided that a journal that nobody asked to
open to programs must not open itself: **MCP is off by default everywhere** (server and `deploy/docker-compose.yml`).
`SPEC.md` is not edited (it belongs to the owner); this ADR is the record of the deviation.

## Decisions

1. **Where the switch lives.** A column of the settings row, `settings.mcp_enabled` (boolean, default false; migration `0006`
   gives every existing owner `false`), written only by **`PUT /api/mcp/enabled { enabled }`**. It is deliberately *not* a key of the
   settings document: `PUT /api/settings` replaces the whole document, so a stale tab that loaded settings while MCP was off and then
   saves its profile would silently flip a security switch (to off, or, the other way round, to on). With its own route nothing
   but an explicit act of the owner changes it, and the settings document, its schema and every client of it are untouched. (The
   owner's brief said "a Settings field"; this is the same switch, shown in Settings → Connected apps, kept out of the document on
   purpose.)
2. **Effective state** = the operator's `SESHATLAS_MCP_ENABLED` when it is set to `true`/`false`/`1`/`0`, else the owner's switch.
   An empty variable counts as unset (so `docker-compose.yml` can pass `${SESHATLAS_MCP_ENABLED:-}` through). The operator
   override works in both directions and **locks** the switch: `GET /api/mcp/status` says `source: 'operator'` and
   `locked_by_operator: true`, and `PUT /api/mcp/enabled` answers `409 MCP_LOCKED_BY_OPERATOR` (finding pointer
   `/body/enabled`) whatever it asks for. The stored value is kept; removing the variable gives the decision back to the owner.
3. **Checked per request, not at boot.** `mcpState(app)` is read by `/mcp`, `/oauth/register|authorize|token|revoke` and the
   three `.well-known` documents on every request (one indexed `SELECT`), so a toggle needs no restart. The consent
   endpoints behind the cookie session (`/api/oauth/requests/...`) answer `OAUTH_REQUEST_CLOSED` while off.
4. **What "off" answers.** `404` `application/problem+json` (`NOT_FOUND`), the same body as a path that does not exist, before the
   method, the `Host` header or the token are looked at: no `401` challenge that would advertise OAuth, no `405`. Nothing is
   logged beyond the usual request line (method, path, status, duration). Dynamic client registration therefore cannot be used
   while off, so a stranger cannot fill the pending slots of a server that exposes nothing.
5. **What "off" keeps.** Clients, grants, tokens and pending interpretations stay in the database and stay visible in Connected
   apps (the owner can revoke, delete, edit). They are unusable while off. Turning MCP back on restores them as they were; access
   tokens (1 h) and local tokens that expired in the meantime stay expired, refresh tokens (30 days) keep working.
6. **Audit.** A change of the switch writes an `AuditEvent` (`mcp.enabled` or `mcp.disabled`, actor `user`, target
   `settings`, details `{ enabled }`); a save that does not change it writes nothing. An operator override is not an event (it
   is configuration).
7. **Tests and fixtures.** The server test harness is the operator who turns MCP on (`SESHATLAS_MCP_ENABLED: 'true'`
   in `test/harness.ts`); `toggle.test.ts` runs with the variable unset. The browser tests that connect apps switch it on
   through the route (`e2e/fixtures.ts`, `Diary.enableMcp`).

## Consequences

- A fresh install exposes no `/mcp` and no OAuth endpoints. The owner opens Connected apps, reads what it means, and switches
  it on. Hosted connectors additionally need an https `SESHATLAS_PUBLIC_URL` (unchanged).
- The M4 reviews' remarks that "`deploy/docker-compose.yml` turns MCP on by default" and that open DCR floods the audit log no
  longer apply to a default deployment.
- `source: 'operator'` with `enabled: false` is how an operator makes MCP impossible to enable from the browser.

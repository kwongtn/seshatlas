# ADR-0030: Minimal default scopes, step-up and permission requests

Status: accepted, 2026-11-04 (M4.1 server lead; owner decision 12). Amends [ADR-0021](0021-oauth-authorization-server.md)
(decision 5: "widening needs a new authorization" no longer holds) and [ADR-0022](0022-mcp-server-and-visibility.md). Closes
the open I12 of the independent review. Code: `oauth/permissions.ts`, `oauth/store.ts` (`setClientScopes`), `oauth/api.ts`,
`mcp/server.ts`.

## What was read (2026-11-04)

MCP specification **2026-07-28**, which `https://modelcontextprotocol.io/specification/versioning` names the *current*
revision on that day. Page: <https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization>, sections
"Scope Selection Strategy", "Scope Challenge Handling" (Runtime Insufficient Scope Errors, Step-Up Authorization Flow),
and RFC 6750 section 3.1. What we conform to:

- A call with too few scopes gets **`HTTP 403`** with `WWW-Authenticate: Bearer error="insufficient_scope", scope="<scopes the
  operation needs>", resource_metadata="<protected resource metadata URL>", error_description="..."`. The SDK builds the
  header from our scope challenge (`mcp/server.ts`); `resource_metadata` is present whenever OAuth is available. The `scope`
  lists **every scope the operation needs in one challenge** (the spec asks servers not to challenge one scope at a time):
  `get_entity_chart` says `entities:read_sensitive context:read`. The description only uses the characters RFC 6750
  allows.
- Clients are expected to union what they asked for before with the challenged scopes and re-run authorization, a few
  times at most. We support that (below) and do not rely on it: a permission request also lets the owner grant without the
  app doing anything.
- "`scopes_supported` is the minimal set necessary for basic functionality; further scopes are requested incrementally through
  step-up": the **protected resource metadata** (RFC 9728) now advertises only the default set, and clients that follow the
  scope-selection priority (401 `scope`, else `scopes_supported`) therefore ask for it. The **authorization server metadata**
  (RFC 8414) keeps the whole catalogue (it is what the server can grant, and the consent screen can offer it).
- We do not put `scope` in the 401 challenge: the SDK's `requiredScopes` there would also enforce those scopes on every token.
- Servers must account for scope hierarchies; there are none here (each scope stands alone, `get_entity_chart` needs two).

## Decisions

1. **No `scope` means a small, non-personal default**: `DEFAULT_OAUTH_SCOPES = ['context:read']` (moon and lunar facts for a
   date). No decks, readings, entities, statistics or writes. The consent request records
   `scope_defaulted`, so the screen can say "this app did not say what it needs; these are the server's minimal defaults".
   Local tokens (`DEFAULT_CLIENT_SCOPES`, the Connected apps dialog, `seshatctl mcp token`) start from the same set; the owner
   ticks more explicitly.
   *Amendment, 2026-11-04.* `packs:read` was in this default and is out now. `get_card` returns the card meanings the owner
   uses, and those include the owner's personal card-overlay notes, so the set was not non-personal. `packs:read` stays a
   grantable scope (`low` risk) for the owner to tick.
   An app that sends `scope` is shown exactly that; an unknown scope is still `invalid_scope`; an empty `scope=` is "none".
2. **The owner may grant more than was asked** ("grant more") on the consent screen and in Settings. The decision route accepts any
   scope of the catalogue (`GrantableScope`: the seven the tools use; `readings:write` and `followups:write` do not exist
   in v1), not only the requested ones. The token response carries `scope`, as RFC 6749 section 3.3 requires when the granted
   scope differs. `entities:read_sensitive` and `interpretations:write` are `risk: high`; `readings:read`, `entities:read`,
   `stats:read` are `medium`; `packs:read`, `context:read` are `low`. The audit event of an approval lists `added_by_owner`.
3. **The client record is the single source of truth for allowed scopes.** An access token is checked against
   `token scopes ∩ client scopes` on every call (unchanged). The one writer of the client's scopes is `setClientScopes`.
   *Narrowing* needs nothing else (the intersection shrinks at once). *Widening* also adds the new scopes to the client's live
   tokens (access, refresh, personal) and grants in the same transaction, so **the token the app already holds works on its next
   call without authorizing again**, and a refresh can never exceed the grant (a refresh token is capped by the client
   too). A token the app deliberately narrowed (RFC 6749 section 6) keeps its narrower set apart from what is added. Nothing can
   put a scope on a token that the client does not hold: the intersection is the ceiling. Alternatives rejected: ignoring the token's scope
   at call time (a refresh that narrowed on purpose would no longer be narrow); making every token carry "all grantable
   scopes" (a stolen token would then be capped only by one value).
4. **Permission requests.** When an approved app is refused for lack of a scope, the refusal (HTTP 403, audited `FORBIDDEN` with
   `missing`) also upserts a `permission_requests` row: one per app and *set of missing scopes* (a tool may miss two),
   with the last tool refused, a count, first and last seen, an expiry 7 days after the last sighting, and a mute. Status
   `pending` / `granted` / `denied`. A refusal after the owner answered re-opens it (the grant was narrowed since, or the owner
   denied without muting). The table holds only scope names, a tool name of this server (`get_reading`, `resource:<name>`,
   `prompt:<id>`) and counters, never text a client chose.
   - **Flood bounds.** Only an approved app with a live token can be refused, so the row space is finite: at most the distinct
     missing sets the 16 tools produce (6 for an app that has only `packs:read`), and a per-app cap of 12 rows and a global cap of
     100 waiting rows; beyond a cap the call is still refused and nothing is queued. The per-app MCP rate limit already bounds the
     rate; an app that is refused 300 times leaves one row with count 300. Rows expire after 7 days. "Do not ask again for 24 h"
     keeps the refusals and queues nothing until then.
   - **Who answers.** `GET /api/permission-requests` (+ `/count`), `POST .../grant`, `POST .../deny`, `GET /api/permissions/overview`
     are cookie-session routes (CSRF on the writes); a bearer token is a 401 on all of them, so an app can neither see nor answer
     its own request. Granting accepts the request's scopes (default), fewer, or others; only grantable scopes are accepted.
     Granting only adds. Every grant and denial is an AuditEvent (`permission.granted` with `scopes_asked`, `scopes_added`,
     `scopes_beyond_request`; `permission.denied`).
   - A widening by any route (permission grant, `PATCH /api/connected-apps/:id`, a larger consent) marks the pending requests it
     covers as granted.
5. **`PATCH /api/connected-apps/:id` may widen as well as narrow** (same catalogue bound, audited with `scopes_added` /
   `scopes_removed`); a revoked or never-approved app has no grant to edit (404). `ConnectedApp.permissions` lists, per scope:
   `granted`, `requested_by_app`, `request` (`none | pending | denied`), `risk`, `last_used_at`, `call_count`.
   `requested_by_app` comes from `oauth_clients.requested_scopes`: the union of what the app asked at authorization (never the
   server's defaults), what it was refused for, and what a local token was created with. Use counters live in
   `client_scope_usage` (updated on every successful call), so the overview never scans the audit log.
6. **Re-authorization (step-up through OAuth)** works as the spec describes. The consent view of a returning app carries
   `current.scopes`, `scopes_new` (asked now, not held), `scopes_default` (asked now plus held, so approving drops nothing)
   and the whole catalogue, so the screen can say "this app already has X and is asking for Y".
7. **Jokes are not scopes.** The owner wants always-denied joke permissions in the UI. They live in the web app only; nothing in
   the contract, the catalogue or the database knows them.

## Consequences

- The P10 invariants are untouched: no scope lets an app accept, reject or draw; `interpretations:write` only creates pending
  items; the accept and reject routes still refuse bearer tokens (`permissions.test.ts` repeats these checks with a granted
  write scope).
- Local (stdio) clients cannot re-run OAuth, so the permission request is their only step-up path; the bridge's 403 message
  tells the model that the owner has been asked.
- Residual: the permission dialog is a new place for a look-alike app to ask for more (see "M4.1 changes" in
  `docs/security-review.md`); high-risk scopes are marked, and the owner decides.

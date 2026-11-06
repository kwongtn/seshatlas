# Server status, M4.1 (MCP off by default, step-up permissions, unlinked names)

For the web agent and the next reviewer. Decisions: [ADR-0029](../adr/0029-mcp-off-by-default.md) (default off, switch),
[ADR-0030](../adr/0030-step-up-permissions.md) (minimal scopes, step-up, permission requests, one source of truth),
[ADR-0031](../adr/0031-redact-unlinked-names-in-owner-exports.md) (unlinked names). Owner decisions 11 to 16 are in
`docs/AGENT-RULES.md`. Security: `docs/security-review.md`, "M4.1 changes". Builds on `server-m4-status.md` (routes there are
unchanged unless listed here). Spec read for the 403 format: MCP 2026-07-28, `basic/authorization`, "Scope Challenge Handling"
(fetched 2026-11-04, the *current* revision on `modelcontextprotocol.io/specification/versioning` that day).

Everything is in the contract (`packages/core/src/api/routes-mcp.ts`, `api/views/mcp.ts`, `domain/settings.ts`), so
`api.call(...)` is typed. All routes below are **cookie-session routes** (a bearer token is a 401); every non-GET needs the CSRF
header. New fields on existing read types are `.optional()` in the types (so the M4 web code and fixtures still compile) but
**the server always sends them**; treat them as present.

## Do these first

1. **The MCP switch is not in the settings document.** It is `PUT /api/mcp/enabled { enabled }` (a column of the settings row), so
   `PUT /api/settings` and `settings.toInput` are unchanged and cannot flip it, from a stale tab either (ADR-0029). The one new
   settings key is nested: `redaction_options.redact_unlinked_names` (boolean, optional on the wire, absent = on). A section save
   that copies `redaction_options` whole keeps it.
2. **MCP is off on a fresh install**, so Connected apps must lead with the switch, not with "create a token". The text
   `mcp.apps.status.off` ("The operator turned it off with SESHATLAS_MCP_ENABLED=false") is only true when
   `GET /api/mcp/status` says `source: 'operator'`; with `source: 'setting'` the owner can switch it on.
3. e2e: the M4 specs now switch MCP on through the route (see "e2e" below).

## Routes (new or changed)

| Route | Body / query | Response | Notes |
|---|---|---|---|
| `GET /api/mcp/status` | | `McpStatus` + `source: 'setting' \| 'operator'`, `locked_by_operator: boolean`, `default_scopes: GrantableScope[]` | `enabled` is the **effective** state (operator variable, else the owner's switch). `scopes[]` (`ScopeInfo`) gained `risk` and `description_key` |
| `PUT /api/mcp/enabled` | `{ enabled: boolean }` (strict) | `McpStatus` (the new state) | the owner's switch, read per request. Audit `mcp.enabled` / `mcp.disabled` only when the value changes. **`409 MCP_LOCKED_BY_OPERATOR`** (finding pointer `/body/enabled`) for any call while `SESHATLAS_MCP_ENABLED` is set. Session + CSRF only |
| `PUT /api/settings` | whole `SettingsInput`, now with `redaction_options.redact_unlinked_names` | `Settings` | otherwise unchanged. `GET /api/settings` has no MCP key: read the switch from `GET /api/mcp/status` |
| `GET /api/session` | | `logged_in` gained `permission_request_count` | next to `pending_count`; the badge. Refresh after answering a request |
| `GET /api/connected-apps`, `GET /api/connected-apps/:id` | | `ConnectedApp` gained `permissions: AppPermission[]` | one entry per grantable scope, catalogue order (below) |
| `PATCH /api/connected-apps/:id` | any of `name`, `scopes[]`, `redaction_profile`, `can_see_clients`, `rate_limit_per_min` | `ConnectedApp` | **`scopes` may now widen** as well as narrow (any `GrantableScope`; 422 for anything else); the app's live tokens follow, so its next call works. Audit `mcp.client_updated` has `scopes_added` / `scopes_removed`. `404` for a revoked or never-approved app when `scopes` is sent |
| `GET /api/oauth/requests/:id` | | `OAuthRequestView` (changed, below) | `409 OAUTH_REQUEST_CLOSED` also when MCP was switched off since |
| `POST /api/oauth/requests/:id/decision` | `{ decision: 'approve', scopes[], redaction_profile, can_see_clients }` or `{ decision: 'deny' }` | `{ redirect_to }` | `scopes` may be **any** grantable scopes (fewer than asked, or more: "grant more"); at least one. `SCOPE_NOT_REQUESTED` no longer exists. A scope outside the catalogue is 422 `VALIDATION_FAILED` |
| `GET /api/permission-requests` | `status=pending` (default) or `all` | `{ items: PermissionRequestView[] }` | newest sighting first; expired rows are swept; revoked apps have none |
| `GET /api/permission-requests/count` | | `{ count }` | pending only |
| `POST /api/permission-requests/:id/grant` | `{ scopes?: GrantableScope[] }` (strict, 1..7 scopes; default: the request's scopes) | `{ request: PermissionRequestView, app: ConnectedApp }` | adds `scopes` to the app (never removes). The token it holds works on its next call. `409 PERMISSION_REQUEST_CLOSED` if already granted; `404` for an unknown id or an app that is no longer connected |
| `POST /api/permission-requests/:id/deny` | `{ mute_24h?: boolean = false }` | `PermissionRequestView` | `409 PERMISSION_REQUEST_CLOSED` if already granted. Denied and not muted: the next refusal queues a new `pending` |
| `GET /api/permissions/overview` | | `PermissionsOverview` | the permissions screen |
| `GET /api/backups` | | `BackupStatus` | **unchanged**: `encrypted: boolean` (an age recipient is configured) and `items[].encrypted` exist since ADR-0025; the Settings indicator already uses them. The key is never in the response |

New error codes (`packages/core/src/errors.ts`): `PERMISSION_REQUEST_CLOSED` (409), `MCP_LOCKED_BY_OPERATOR` (409). Add
strings for both to the `en` and `zh-CN` catalogs (`error.<CODE>`) and to `lib/errors.ts` `KNOWN`.

New audit actions (show them in the audit log with sentences): `mcp.enabled`, `mcp.disabled` (actor `user`, target
`settings`), `permission.granted` (details `request_id`, `scopes_asked`, `scopes_added`, `scopes_beyond_request`),
`permission.denied` (`request_id`, `scopes`, `mute_24h`). `oauth.client_approved` / `oauth.authorized` gained `added_by_owner`.
`mcp.tool_call` with `result: FORBIDDEN` gained `missing: GrantableScope[]`.

### Payloads

```jsonc
// ScopeInfo (catalogue, status, consent)
{ "scope": "entities:read_sensitive", "label": "Also read their birth data, stories and gender",
  "sensitive": true, "write": false, "risk": "high", "description_key": "permission.entities.read_sensitive" }
// risk: low = packs:read, context:read; medium = readings:read, entities:read, stats:read;
//       high = entities:read_sensitive, interpretations:write. description_key = "permission." + scope with ":" as "."
// (the web owns the translations; `label` is the English fallback)

// AppPermission (ConnectedApp.permissions[], PermissionsOverview.apps[].permissions[])
{ "scope": "readings:read", "risk": "medium", "granted": false, "requested_by_app": true,
  "request": "pending",            // "none" | "pending" | "denied" (a live permission request for this scope)
  "last_used_at": null, "call_count": 0 }

// OAuthRequestView: M4 fields unchanged, plus
{ "scope_source": "default",       // "default": the app sent no scope; scopes_requested are the server's minimal defaults
  "scopes_requested": [ /* ScopeInfo of what it asked (or the defaults) */ ],
  "scopes_default": ["packs:read", "context:read", "readings:read"],   // pre-ticked: requested + what a returning app holds
  "scopes_new": ["readings:read"],     // requested and not held yet (first-time app: everything requested)
  "scopes_grantable": [ /* the whole catalogue as ScopeInfo[], for "grant more" */ ],
  "current": { "scopes": ["packs:read", "context:read"], "redaction_profile": "pseudonymize", "can_see_clients": false } }

// PermissionRequestView
{ "id": "...", "client": { "id": "mcp_...", "name": "Claude", "kind": "oauth", "status": "approved" },
  "scopes": ["context:read", "entities:read_sensitive"],   // what the refused call lacked (sorted); one request per app and set
  "risk": "high",                                           // highest among them
  "current_scopes": ["packs:read"],                         // what the app holds now
  "tool": "get_entity_chart",                               // last refused: a tool, "resource:<name>" or "prompt:<id>" of THIS server
  "status": "pending",                                      // "pending" | "granted" | "denied"
  "count": 3, "first_seen_at": "...", "last_seen_at": "...", "expires_at": "...",   // expires 7 days after last sighting
  "muted_until": null }                                     // set after "deny, do not ask for 24 h" (until then: refused, not queued)

// PermissionsOverview
{ "catalogue": [ /* ScopeInfo[] */ ], "default_scopes": ["context:read"],
  "apps": [ { "id": "...", "name": "...", "kind": "oauth|local", "status": "approved",
              "permissions": [ /* AppPermission[], catalogue order */ ], "pending_requests": 1 } ] }   // approved, not revoked, apps only
```

`client.name` and `tool` are text: render as text, never `{@html}` (the name is user-chosen by the app; capped at 80 characters).

## What the screens must show

**Connected apps header**: the MCP switch (label "Let apps connect", off by default). It reads `enabled` and calls
`PUT /api/mcp/enabled`; when `locked_by_operator` disable it and say which way the operator set it (`enabled` tells, with
`source: 'operator'`).
Explain: off means `/mcp` and the OAuth endpoints answer 404, existing apps and tokens are kept but unusable, turning it on restores
them. While `enabled` is false do not offer the copy-address box.

**Consent screen** (`/oauth/consent?request=<id>`):
- `scope_source: 'default'`: "This app did not say what it needs. It starts with the minimal set: ..." and list `scopes_requested`.
  Otherwise "This app asks for: ..." (exactly what it sent).
- A returning app (`first_time: false`, `current` set): "This app already has {current.scopes} and is asking for {scopes_new}".
- Checkboxes for **every** scope in `scopes_grantable`; the ones in `scopes_default` are ticked; the ones not in
  `scopes_requested` are visually a separate group "Also give it (it did not ask)". Mark `risk: high` loudly
  (`entities:read_sensitive`: birth data, stories, gender; `interpretations:write`: "proposes text that waits in your pending
  queue"). At least one must stay ticked (the button is disabled otherwise). The decision body is the ticked list, nothing else.
- Everything else as in `server-m4-status.md` (redirect host, loopback warning, profile, `can_see_clients`, closed requests).

**Permission request dialog** (badge from `permission_request_count`; list from `GET /api/permission-requests`):
- Per request: the app name as text and its kind (`oauth`/`local`), "was refused when it tried `<tool>`" with `count` and
  `last_seen_at`, the scopes it needs with `risk` and the description, and what it holds now (`current_scopes`).
- Buttons: **Allow** (default: the request's scopes, each tickable off; a "give more" disclosure with the rest of the catalogue,
  high risk marked), **Deny**, **Deny and do not ask again for 24 hours** (`mute_24h: true`). Warn before allowing `risk: 'high'`.
- Say what Allow does: "it can use this on its very next call, no new sign-in; you can take it back in Settings".
  After Allow/Deny refresh the app list, the badge and the overview. `409 PERMISSION_REQUEST_CLOSED`: "already answered".
- A denied request (`status=all`) may still be allowed later (the same grant route works).

**Permissions overview** (`GET /api/permissions/overview`): a matrix, apps by catalogue scopes. Cell states from `AppPermission`:
granted (with `last_used_at` and `call_count`), not granted and asked (`requested_by_app`), `request: 'pending'` (link to the dialog),
`request: 'denied'`, not granted and never asked. Clicking a cell toggles it through `PATCH /api/connected-apps/:id` (full `scopes`
list; the response carries the new `permissions`). **The joke permissions ("Cook your lunch", "Mow your lawn") are UI only**: draw
them from a local list, always denied and disabled, never send them to the server (they are not scopes; the server would answer 422).

**Settings**: a toggle "Replace names of people I did not link in my own exports" for `redaction_options.redact_unlinked_names`
(default on; says it applies under pseudonymize and strip only and that apps always have it); the backup indicator already exists.

## Behaviour worth knowing

- A refusal is `403` with `WWW-Authenticate: Bearer error="insufficient_scope", scope="<every scope the call needs>",
  resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp", error_description="..."`. A client re-authorizes asking for
  the union; that arrives as a returning-app consent request (`scopes_new`).
- Widening reaches **live tokens at once** (the grant is the source of truth); narrowing and revoking too. A revoked app's
  requests are deleted.
- A permission request is created only by an approved app's refused call, once per app and missing-scope set, at most 12 per app
  and 100 waiting overall; a muted one is not re-queued for 24 h; all expire after 7 days.
- `PATCH` with the same scopes the app already has is a no-op change but still audited as `mcp.client_updated`.

## e2e

Touched: `e2e/fixtures.ts` (new `Diary.enableMcp()`; the `diary` fixture calls it when the `oauth` option is set, which every `m4-*`
spec uses), `e2e/harness/m4.ts` (new `ALL_SCOPES`), `e2e/tests/m4-flow.spec.ts` (its authorize request now sends `scope=ALL_SCOPES`: with no
`scope` the consent screen starts from the two defaults, so the existing checkboxes "Private details of people" and "Statistics" are
only there when the app asks for them or the screen offers "grant more"), `e2e/tests/m4-paths.spec.ts` ("without a public https
address" and "a logged-out owner logs in" switch MCP on first, because they build their own owner and do not use the `oauth` fixture's
`diary`). A spec that needs MCP on and does not set `oauth: true` must call `diary.enableMcp()` itself.
Run in this session (chromium, rebuilt web app): `m4-flow`, `m4-paths`, `m4-a11y` (14 passed, 4 screenshot cases skipped by design),
`settings`, `privacy-exports` (passed). The screens for the switch, the permission dialog and "grant more" do not exist yet, so
their browser tests belong to the web agent.

## Tests added (server)

`mcp/toggle.test.ts` (10: off by default on every endpoint, no log, a whole-document settings save cannot flip it, switch round
trip with tokens kept and audit, closed consent request, operator override both ways, bearer, CSRF, origin and body validation), `mcp/permissions.test.ts` (22: 403 format, request
dedupe and caps, session-only, grant/deny/mute/expiry, widening and narrowing on the next call, refresh cannot exceed the grant,
step-up through OAuth, P10, overview, no jokes), `llm/unlinked-names.test.ts` (7), `llm/relevant.test.ts` (4: the relevance filter gives the same text as the full list), `db/migrate.test.ts` (M4 database upgrade: switch off, scopes kept),
`backup/age.test.ts` (indicator, never the key); changed: `oauth-authorize.test.ts` (defaults, grant more), `oauth.test.ts`,
`oauth-config.test.ts`, `access.test.ts`, `records.test.ts`, `packages/mcp/src/bridge.test.ts` (message).

# Server status, M4.1b (loopback any port, powerful permissions unticked, provenance)

Decisions: [ADR-0035](../adr/0035-loopback-any-port-unticked-risk-provenance.md). Owner decisions 17, 18, 19 in
`docs/AGENT-RULES.md`. Builds on `server-m41-status.md`; routes there are unchanged unless listed here.

## What changed

| Area | Change | Where |
|---|---|---|
| Loopback ports (17) | `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT` defaults to `true` (compose, README). The port is the only free part; the code and the token request stay bound to the exact `redirect_uri` that authorize saw | `oauth/config.ts`, `redirect.ts`, `routes.ts` (no logic change: the existing `loopbackPortEquivalent` path is now on) |
| Unticked powerful (18) | `OAuthRequestView.scopes_default` leaves out high-risk scopes the app asked for and does not hold; `POST /api/permission-requests/:id/grant` with no `scopes` gives the request minus high-risk scopes, `422 HIGH_RISK_MUST_BE_NAMED` if nothing is left. The decision route still gives exactly its `scopes` | `oauth/api.ts`, `oauth/permissions.ts` |
| Audit | an approval lists `left_out_by_owner` (asked, not ticked) next to `added_by_owner` | `oauth/store.ts` |
| Provenance (19) | migration `0007_good_scourge.sql`: `oauth_clients.registered_from` (nullable, coarse `coarsenIp`). New view `AppProvenance` on `OAuthRequestView.provenance` and `PermissionRequestView.provenance`; `ConnectedApp.registered_from` | `db/schema.ts`, `oauth/clients.ts`, `oauth/provenance.ts`, `routes.ts` (set at registration), `core/api/views/mcp.ts` |

## Contract notes for the web agent

- New fields are `.optional()` in the types, always sent by the server.
- `registered_from` is `null` for old apps, local tokens, and a caller the server could not place. Show "unknown", never a guess.
- `scopes_default` is the whole truth about what to tick; do not recompute it in the browser.

## Tests

- `oauth/oauth-config.test.ts`: default on, `false`/`0` off, typo is a config problem; any port with and without a registered
  port, IPv6, the three loopback names stay different; path, scheme, query, user info, non-loopback stay exact; a pinned
  allow-list wins.
- `oauth/oauth-risk-provenance.test.ts`: the whole any-port chain (consent view, redirect, code binding, token, refresh);
  powerful unticked, app told what it got, nothing widens; provenance recorded coarse and never echoed or logged; the permission
  grant default.
- `mcp/review-j.test.ts`: migration test now undoes 0006 and 0007. `mcp/permissions.test.ts`: an empty grant for a high-risk request is 422.

## Not done / for the next reader

- `docs/security-review.md` is not touched (another agent owns it this round); the independent reviewer adds the review.
- No retention or clean-up of `registered_from` is needed: it is one short string per client, deleted with the client.

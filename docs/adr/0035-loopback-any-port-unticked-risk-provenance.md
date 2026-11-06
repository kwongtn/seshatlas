# ADR-0035: Loopback callbacks on any port, powerful permissions never pre-ticked, where an app came from

Status: accepted, 2026-11-04 (M4.1b; owner decisions 17, 18 and 19 in `docs/AGENT-RULES.md`, second round). Amends
[ADR-0021](0021-oauth-authorization-server.md) (decision 4: the port rule), [ADR-0030](0030-step-up-permissions.md) (decisions 2 and 4:
what is ticked, what an empty grant means) and [ADR-0033](0033-m41-review-fixes.md) ("Not changed, on purpose": the screens pre-ticked
what the app asked for, high risk included). Code: `apps/server/src/oauth/` (`config.ts`, `redirect.ts`, `routes.ts`, `api.ts`,
`permissions.ts`, `provenance.ts`, `clients.ts`), migration `0007`, `packages/core/src/api/views/mcp.ts`, and in the web app
`lib/mcp/` (`Consent.svelte`, `PermissionDialog.svelte`, `ScopePicker.svelte`, `AppProvenance.svelte`, `AppCard.svelte`).
Tests: `oauth/oauth-config.test.ts`, `oauth/oauth-risk-provenance.test.ts`, the web specs beside the screens, and
`e2e/tests/m41b-risk-provenance.spec.ts`.

## 1. Loopback redirect URIs match on any port (decision 17)

RFC 8252 section 7.3: a native app cannot know which port is free until it runs, so a loopback redirect is the registered one with
any port. `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT` now defaults to **`true`** (server, `deploy/docker-compose.yml`, README); `false` is
exact matching again.

What "any port" means here, and what it does not:

- **Free: the port, and only the port.** Same scheme (`http`), same loopback host, same path, no query, no fragment, no user info.
  `localhost`, `127.0.0.1` and `[::1]` are **three different hosts**: a client registered on one cannot ask for another (the
  spellings `[::ffff:127.0.0.1]`, `[0:0:0:0:0:0:0:1]`, `127.1` are not loopback names to us and `parseRedirect` refuses
  any URI the URL parser would rewrite). A registration with no port and one with a port are equivalent in both directions.
  A host that is not loopback never gets port flexibility (claude.ai on `:8443` is refused).
- **The code is bound to the address that was used, as sent.** `/oauth/authorize` stores the `redirect_uri` of the request (not the
  registered one) on the consent request and on the code; the consent screen names its host and port; the decision sends the browser
  to exactly that URI; the token endpoint requires the **same string** (exact equality, as before): the registered address, another
  port, a trailing slash or a different case is `invalid_grant` and burns the code. Leaving `redirect_uri` out only works when the
  client has one registered address and it is the one the code was bound to, so it cannot hide a difference. A refresh token
  carries no redirect URI at all.
- **Knowing the client id is not enough to redirect elsewhere** (it is public). Only the port can differ; another path, host, scheme
  or a hosted callback is a 400 error page, never a redirect.
- **The allow-list still applies to what was sent.** The default patterns already have `:*` for all three loopback hosts. An operator
  who dropped the defaults and pinned `http://127.0.0.1:8123/cb` keeps it pinned: the flag cannot undo a deliberate restriction
  (tested).
- **The honest cost.** Any program on the same computer can listen on any port, so "the port" never proved who the receiver was. The
  protection is PKCE (a code is useless without the verifier, which stays with the real client), the single-use short-lived code and
  the consent screen, which names the exact address and, for a loopback one, warns that any program there could be listening.

## 2. Powerful permissions are never pre-ticked (decision 18)

A scope with `risk: high` (`entities:read_sensitive`, `interpretations:write`; `SCOPE_INFOS`) that an app asks for starts **unticked**
in both places the owner is asked, with the risk label and the line "The app asked for this. It is powerful: tick it only if you mean
to." in the row itself (part of the checkbox's accessible description, with the risk, so a screen reader hears it on the box). Low
and medium stay ticked when requested. The owner may tick any of them.

- **Consent screen.** The server computes `OAuthRequestView.scopes_default`: what the app asked for **minus** the high-risk scopes it
  does not hold yet, **plus** what a returning app already holds. A powerful permission the app *already holds* stays ticked and says
  "What it already has / untick to take it away": silently dropping a permission on a routine sign-in would be a surprise in the other
  direction, and nothing new is granted by keeping it. (A judgement call; the owner decision is about what a click *grants*.) A count
  line says how many powerful permissions were asked for and how many are still unticked. A request that asks only for powerful
  permissions opens with nothing ticked, Approve off, and a sentence next to the button (and as its accessible description) saying so.
- **Permission dialog.** The request's ordinary scopes are ticked, its powerful ones are not. If nothing is ticked, Allow is disabled
  with the reason beside it and as its description; Deny and "Deny and don't ask again for 24 hours" stay.
- **The server does not trust the screen.** Both routes give **exactly the list in the body**: `POST /api/oauth/requests/:id/decision`
  (`scopes` required, 1 to 7, each in the grantable catalogue, nothing is added from what the app asked) and
  `POST /api/permission-requests/:id/grant`. The one place the server decides what an absent list means is the grant: with no
  `scopes`, it used to give everything the refused call needed, powerful ones included; now it gives that **minus the high-risk
  scopes**, and if nothing is left it answers `422 VALIDATION_FAILED` (`HIGH_RISK_MUST_BE_NAMED`, pointer `/body/scopes`): a powerful
  permission is only ever given when it is named. The web app always sends the list. Owner decision "grant more" (ADR-0030 decision 2)
  is unchanged: any catalogue scope may be named, requested or not.
- **The app is told what it got** (RFC 6749 section 3.3). The token response has always carried `scope` (the code's scopes
  intersected with the client's); a test now pins that an app that asked for three and got one is told so, that a refresh asking for a
  left-out scope is `invalid_scope`, and that the audit event of an approval lists `left_out_by_owner` (asked, not ticked) next to
  `added_by_owner`. Nothing widens later except through the owner (permission request, PATCH, a new consent).
- **Not changed:** "Create a local token" already starts with the default scopes only; the Permissions overview still asks before
  allowing a high-risk permission.

## 3. Where the app came from, and when (decision 19)

The consent screen and the permission dialog show, in plain words: when the app **registered**, when it was **first approved** (or
that it was not), when it was **last used**, a rough **network** it registered from, and (dialog; the consent screen has the large
"Your browser goes back to" host) the **host it sends the owner back to**. The app card in Connected apps gains the network row (the
times were there). The text says the network is a hint, not proof of who the app is.

What was already stored (read before adding anything): `oauth_clients.created_at`, `approved_at`, `last_used_at` and the redirect
URIs. No client address was stored anywhere: the registration rate limiter keys on it in memory only, and the audit event
`oauth.client_registered` keeps just the redirect hosts. So one nullable column was added:

- **Migration `0007_good_scourge.sql`: `oauth_clients.registered_from text` (nullable).** Set once, at dynamic registration, to
  `coarsenIp(requestFacts(app, c).ip)`: the same function and the same trusted-proxy-aware address the session list uses
  (`sessions.ip_coarse`): IPv4 `/24`, IPv6 `/48`, `null` when the address is missing or not an IP. A full address is never stored,
  never returned to the app (the registration response is unchanged), never in the audit log or the request log. Old rows and local
  tokens stay `null` and read **"Unknown (not recorded)"**; nothing is back-filled or guessed. `127.0.0.0/24` and `0:0:0::/48` are
  shown as "This computer (...)". A migration test (`review-j.test.ts`) takes a populated database back to 0005 and checks that
  nothing is lost and old apps have no label.
- **Core views** (`packages/core/src/api/views/mcp.ts`, additive and optional on the wire, always sent): `AppProvenance`
  `{ registered_at, approved_at, last_used_at, registered_from, redirect_hosts }`, carried by `OAuthRequestView.provenance` and
  `PermissionRequestView.provenance`; `ConnectedApp.registered_from`. There are no generated schemas for these views
  (Appendix A schemas come from `SPEC.md`), so `schemas:check` is unaffected.
- **Why it is only a hint.** Anyone who can reach the server can register an app from anywhere (that is dynamic client registration),
  a proxy hides the real client unless it is the one trusted proxy, and `X-Forwarded-For` is honoured only when
  `SESHATLAS_TRUST_PROXY=true` (last entry only). So the label is shown as "Network 203.0.113.0/24" with a sentence saying it
  proves nothing about who the app is, and the redirect host and the name remain the things to check.

## Consequences and risks

- A native client that picks a port per run now just works; a malicious local program can receive a code on a port of its choosing
  only if it also holds the PKCE verifier (it does not), and the owner still sees and approves the exact address.
- Existing integrations that granted a powerful permission by posting an empty grant body now get a 422 (only the web app uses that
  route, and it names its scopes). Existing e2e and unit tests that assumed "everything asked is ticked" were updated.
- A returning app that holds a powerful permission and asks again keeps it ticked (see above). If the owner would rather have even
  held powerful permissions start unticked, it is a one-line change to `scopes_default` in `oauth/api.ts`, but approving would then
  silently take the permission away; flagged as an open question.
- The coarse network is as good as the address the server sees: behind a proxy with `SESHATLAS_TRUST_PROXY` unset every app shows the
  proxy's network (a hint that is wrong in a harmless way).

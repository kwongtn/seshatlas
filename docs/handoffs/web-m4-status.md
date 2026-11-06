# Web status, M4 (consent, connected apps, pending queue, audit log)

Kept by the web agent. Decisions: [ADR-0027](../adr/0027-web-m4-consent-pending-apps.md). Server side:
`server-m4-status.md` (every route and payload), ADR-0021 to 0023. Conventions: `apps/web/README.md`.

## Built

| Route | What |
|---|---|
| `/oauth/consent?request=<id>` | The consent screen. The server redirects here from `/oauth/authorize`; a logged-out person logs in on that very address (the app's own gate) and lands back on it. Shows the app's name as plain text in `<bdi>` (cleaned, capped at 80), the **redirect host** large with the full address under it and a loopback warning, "a new app is asking to connect" (first time) or what a returning app has today, the scopes as checkboxes grouped by risk (read the journal / read about people / propose text; private-details and waits-for-you marks), the redaction profile that will apply (pseudonyms default, people removed, no redaction with a warning), a client-entities switch (off), the rate limit, and Approve / Deny. Result states: approved, denied, "ended" (expired, already decided, unknown id: `OAUTH_REQUEST_CLOSED` or 404), "incomplete link", and "refused": the browser only follows `redirect_to` when its origin and path equal the registered `redirect_uri`. No timer, no auto-approve. |
| `/settings/apps` | MCP status (enabled, copyable endpoint, hosted connectors on or the plain-words "need a public https address" guidance, rate default, apps waiting), the list (status, kind, permissions, how people appear, clients, rate limit, last used, calls, redirect hosts, token expiry, "N waiting" link to the queue), **Edit** (scopes, profile, clients, rate; sends only what changed; warns when permissions are added or `none` is chosen), **Revoke** and **Delete** (each a confirmation saying what happens), **Create a local token** (name, scopes, profile, clients, days) with a reveal-once dialog (copy button, Claude Desktop JSON and Claude Code command carrying the real token, build command, closing without copying says so). |
| `/pending` | The queue, oldest first, `?client=<id>` (server filter) and `?reading=<id>` (picked from the queue here). Per item: app, time, the reading's question with a link, "Written by <model>, sent by the app <name>. Not your record yet", warnings (invented cards, stale reading, no or broken trailer), the body through the safe Markdown renderer on a visibly quoted block, the predictions accepting would create, **Accept as it is**, **Edit, then accept** (textarea, preview tab, says the author stays the model), **Reject** (confirmation: kept for the audit log, shown nowhere else). Empty state "Nothing is waiting for you." with a pointer to Connected apps. Accepting toasts what was created and offers "Open the reading"; there is no Undo, by design. |
| `/settings/audit` | `GET /api/audit-events` with filters in the address (`?actor=mcp:<id>&action=...`: who = anyone / you / the server / any app / one app, what = the 15 actions), readable sentences, result badge, target link, cursor "Load older events". Details are shown through an allow-list; no content, no names. |
| Navigation | "Pending" with a count in the sidebar while something waits (or you are on `/pending`); the same link with a badge in the **top bar on phones**. The count is `session.pendingCount`: refreshed after accept/reject, on each navigation and when the tab is shown again (no polling). |
| Reading | "N pending" badge by the Interpretations heading, linking to `/pending?reading=`; an accepted interpretation shows "via <app>" next to the author line. |
| Entity page, export history | "What has left the system": `mcp:<client>` rows with no prompt template read "Sent to <app> by a tool call" (the app by name, "a deleted app" if gone) and no longer show the meaningless variant. |
| Settings | New "Connected apps" section (links to the three screens). |

Routes used (all cookie-session): `GET /api/mcp/status`, `GET|PATCH|DELETE /api/connected-apps[/:id]`,
`POST /api/connected-apps/:id/revoke`, `POST /api/connected-apps/local-tokens`, `GET /api/oauth/requests/:id`,
`POST /api/oauth/requests/:id/decision`, `GET /api/pending`, `GET /api/pending/count`,
`POST /api/interpretations/:id/accept|reject`, `GET /api/audit-events`, and `pending_count` in `GET /api/session`.

## Tests

- Vitest (web): **413** (347 before M4; +66): `lib/mcp/text.test.ts` (name cleaning, redirect check, snippets, scope
  groups, audit sentences), `Consent.svelte.test.ts` (16: states, hostile and RTL names, narrowing, the `none` warning,
  deny, refused redirect, ended, incomplete, no decision without a click, Chinese), `PendingQueue.svelte.test.ts` (13:
  rendering, hostile body, accept, edit then accept, empty edit, reject with confirmation, stale item, filters, load
  more, Chinese), `AppsScreen.svelte.test.ts` (14: list, status banners, edit, revoke, delete, token reveal-once,
  closing without copying, validation, Chinese), `AuditLog.svelte.test.ts` (6), `llm/mcp-labels.svelte.test.ts` (5:
  "N pending", "via <app>", tool-call destination wording), four nav cases in `routes/layout.svelte.test.ts`. Each
  screen runs axe in English and Chinese.
- e2e (`e2e/tests/m4-*.spec.ts`): `m4-flow` (register through `POST /oauth/register`, PKCE, consent in the browser with
  two scopes unticked, token exchange, `initialize` and `tools/call add_interpretation` twice over `/mcp`, nothing visible
  in the reading, search, open loops, a bundle or through the app itself, bearer tokens get 401 on accept, reject, queue,
  apps and decision routes, badge and "2 pending", edit and accept, prediction in open loops and on the reading "via
  <app>", reject the other and it appears nowhere, accepting it again is 409, audit sentences, revoke and the token and
  refresh token are refused), `m4-paths` (deny, already decided and unknown request, login on the way, hostile name,
  unregistered redirect gets no consent screen, local token created, shown once, works within its scopes, revoked,
  "what has left the system", no https address), `m4-a11y` (axe en/zh x light/dark on 9 screens plus the edit, create,
  reveal, editing and reject dialogs; no sideways scroll at 390 px; consent buttons at least 44 px). Whole chromium
  suite: **102 passed, 4 skipped** (the screenshot walk), speed spec included. WebKit not run.
- `e2e/fixtures.ts` (additive): the `oauth` option starts the server with `SESHATLAS_PORT` and `SESHATLAS_PUBLIC_URL`
  set to its own loopback address (`harness/m4.ts`, which also has the connector-side helpers).

## Screenshots

Reviewed at 1280 and 390 px, light/en and dark/zh-CN, 12 screens each (consent, ended, pending, pending for a reading,
connected apps, audit log, audit log of an app, reading, settings, plus the create-token and reveal dialogs and an item
being edited). Not committed. Regenerate: `M4_SHOTS=/some/dir E2E_SKIP_BUILD=1 corepack pnpm e2e tests/m4-a11y.spec.ts -g screenshots`
(from this session: `/private/tmp/claude-501/-Users-kwongtn-seshatlas/ffb0d3ec-9d66-46e2-81b9-ba8e2df2748f/scratchpad/shots`).
Found and fixed on the way: the hosted-connectors pill overflowed its card on a phone, the apps facts grid left gaps.

## Bundle

First load of `/`: 466.6 kB, **158.1 kB gzip** (M3 reported 149.3 kB; I did not measure it without M4, the eager M4
pieces are the nav entry and badge, `appNames`, `PendingNote`, "via", the destination wording and a dozen strings).
The four screens are route chunks: consent 3.2 kB gzip, connected apps 7.1, pending 4.6, audit 2.8; their strings are one
lazy `mcp` area (en 7.5 kB + zh-CN 6.6 kB gzip, fetched together on the first visit to any of them).

## Contract changes

None in `packages/core` or `apps/server`. Web-side shared edits: `Icon` gains `inbox`; `ChoiceList` and the new
`ScopePicker` put the control above the label's click-anywhere overlay (so a pointer hits the control); `AuthorLine`,
`labels.ts` (`destinationLabel`, `isToolCall`), `AppShell`, `api/client.svelte.ts` (`pendingCount`, `refreshPending`),
`errors.ts` (two new codes), `vite.config.ts` (dev proxy for `/oauth/{authorize,token,register,revoke}`, `/mcp`,
`/.well-known`; `/oauth/consent` stays the SPA's).

## Open items

- **Edited text keeps the model as author.** The contract has no "edited" flag on an interpretation, so an accepted,
  edited text still reads "Written by <model>". The editor says so. An `edited_by_owner` field (or an audit-only fact
  shown on the reading) would be the honest fix; server and contract change.
- **No call counter on `ConnectedApp`.** The card counts the app's own `mcp.tool_call` audit events (newest 100,
  "100+"), one request per app. `calls_total` and `calls_24h` on the view would replace that.
- **No `reading_id` filter on `GET /api/pending`.** A reading's "N pending" reads the queue (up to 500 items) and picks;
  it only asks when the badge is above zero. A server filter makes it one cheap request.
- The ten-minute expiry is tested through the same code path (decided and unknown requests), not by waiting.
- Not checked: Safari/WebKit, a real phone, a real hosted client (claude.ai, ChatGPT, Gemini) against the consent screen.
- Phones have no fifth tab for Pending (the tab bar is full): the badge lives in the top bar and in Settings.
- A `/design` gallery entry for `Callout`, `Confirm` and the pickers was not added (they are M4 domain components).

## For the owner

- Is "Accept as it is" without a confirmation right? I chose one click plus an unambiguous toast (and the reading's
  delete-with-Undo stays available), because the queue is the confirmation. A confirm step is one line in `PendingQueue`.

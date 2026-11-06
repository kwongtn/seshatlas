# Web status, M4.1 (MCP switch, minimal permissions, permission requests, accept confirm)

Kept by the web agent. Decisions: [ADR-0032](../adr/0032-web-m41-switch-permissions-requests.md); owner decisions 11 to 16 in
`docs/AGENT-RULES.md`. Server side: `server-m41-status.md` (every route and payload), ADR-0029 to 0031. Conventions:
`apps/web/README.md`. Builds on `web-m4-status.md`.

## Built

| Where | What |
|---|---|
| Settings → Connected apps (`/settings/apps`) | Leads with the **Let apps connect** switch (`PUT /api/mcp/enabled`) and its plain explanation. Turning on opens a confirmation (what opens, nothing is shared, the starting set read from the server, a warning when no https public address is set); turning off is immediate. **Locked** (`locked_by_operator`): disabled, says which way and how to unlock. The stale `mcp.apps.status.off` is now two texts (owner's switch / operator). While MCP is off the page is readable, **Create a local token** is disabled with a hint, and no address box is offered. App cards link to Permissions and to a waiting request. A new local token ticks only `default_scopes`; the rest is folded, unticked, with risk. |
| `/oauth/consent` | Shows what the app asked for, or the minimal set it starts with when it sent no scope ("did not say what it needs"); a returning app reads "already has X and is asking for Y". Groups: asked / already has / **Also give it (it did not ask)**, folded and unticked; risk words on every row, high risk tinted and last; a tally line; decision body is exactly the ticked list. If the request is closed because MCP was switched off, it says "MCP is switched off" (operator variant too). |
| Pending → **Permission requests** (`/pending?tab=requests`) | A second tab on the same page (address-synced, `?client=` respected). Each request: app and kind, tool as a sentence, count and last seen, what it needs with risk, what it holds. **Review** opens the permission dialog. "Also show requests I already answered" (`status=all`); a denied one can still be allowed. Empty, loading, error with retry; focus moves to the next request after an answer. |
| Permission dialog | Who, what it tried, what it needs (ticked) and holds; a fold to give more; a high-risk warning that follows the ticks; **Allow** (disabled with nothing ticked), **Deny**, **Deny and don't ask again for 24 hours**; says "very next call, no new sign-in, take it back in Settings → Permissions". 409 "already answered" refreshes. Closing decides nothing. |
| The badge | `session.requestCount` (from `permission_request_count`, refreshed with `refreshPending()` on navigation and when the tab is shown, no polling). A second shield mark beside the Pending count in the sidebar and the phone bar, with words for screen readers; a quiet note on **Home**, **Connected apps** and **Permissions**. Nothing opens or takes focus. |
| Settings → **Permissions** (`/settings/permissions`) | The starting set (from the server), then per app a list of every catalogue permission: state in words, last use and calls, one button (Allow / Take away / Answer request). High-risk Allow confirms; the last permission cannot be taken away (points to Revoke). Below, "Things no app may ever do". |
| Things no app may ever do | Seven entries from a local list (`mcp/NeverList.svelte`): Cook your lunch, Mow your lawn, Water your plants, Reorganise your bookshelf by colour, Answer your mother's call, Fold your fitted sheets, and the real rule **Draw or pick a card for you** (P1) with a serious line. Plain list items, painted `aria-hidden` switch, "Always denied". No control, no tab stop, never sent. zh-CN equivalents. |
| Pending → Proposed text | **Accept as it is** and **Edit, then accept** open a confirm dialog (adds to reading X, labelled as written by the model, sent by the app; N predictions and check-ins; appears in search, exports, statistics, and to apps that may read readings). Cancel leaves it pending and returns focus; a failure stays in the dialog. New toast: "Accepted. It is now part of the reading, labelled as written by X, sent by Y." |
| Settings → Backups | One quiet line from `encrypted`: check mark and "New backups are encrypted with your age key", or a muted alert mark, "New backups are not encrypted: anyone who gets the file can read it" and a one-line how-to. Nowhere else. |
| Settings → What redaction keeps | **Also hide names of people who are not part of this reading** (`redaction_options.redact_unlinked_names`, on when absent), with a warning when off and the sentence that apps always have it. Saves the whole document as before. |

Routes used (all cookie-session): `GET /api/mcp/status`, `PUT /api/mcp/enabled`, `GET /api/permission-requests[/count]`,
`POST /api/permission-requests/:id/grant|deny`, `GET /api/permissions/overview`, `PATCH /api/connected-apps/:id` (scopes both ways),
`GET /api/oauth/requests/:id`, `POST /api/oauth/requests/:id/decision`, `GET /api/session` (`permission_request_count`),
`PUT /api/settings`, `GET /api/backups`. New error codes `PERMISSION_REQUEST_CLOSED` and `MCP_LOCKED_BY_OPERATOR` are in
`lib/errors.ts` and both catalogs.

## Tests

- Vitest (web): **502** (413 before; +89). New: `McpSwitch.svelte.test.ts` (16: off, confirm and Cancel, warning with and without an
  https address, turn on and off, failures, locked on and off, 409 from a stale page, Chinese; Connected apps while off),
  `PermissionRequests.svelte.test.ts` (17: wording, hostile name and tool, dialog, Allow default, fewer, more, high-risk warning,
  Deny, mute, close, 409, failure, focus, empty state from the server's defaults, retry, answered requests, Chinese),
  `PermissionsOverview.svelte.test.ts` (19: states, grant in place, high-risk confirm, take away, last permission, answer a request,
  empty, error, hostile name; and the jokes: separate section, required entries, the real rule last and styled alike, no control and
  no focusable element, never sent, Chinese), `words.test.ts` (a sentence for every tool in `packages/mcp`), `RequestsNote`
  (3), `Consent` (+10: default source, grant more, step-up, high risk, MCP off, operator off, Chinese), `PendingQueue` (+8: confirm
  wording, Cancel, edited text, failure, retry, Reject unchanged, Chinese, tabs), `AppsScreen` (+2: only the server's defaults ticked),
  `settings` (+4: unlinked names), `ops` (indicator both states), `layout` (+5: the second mark). Every screen and dialog runs axe in
  English and Chinese. **No test repeats the server's default scope list**: the fixtures take `FAKE_DEFAULTS`, and the tests that
  check "starts with the defaults" use a different set on purpose.
- Server: `oauth/oauth-possible.test.ts` (2), the toggle, access and oauth suites still pass.
- e2e (`e2e/tests/m41-*.spec.ts`, chromium): `m41-switch` (off by default: `/mcp`, registration and metadata are 404, a consent screen
  says MCP is off; turn on after a confirm, off again; the operator lock both ways; the no-https warning; a new local token starts
  with exactly the defaults), `m41-permissions` (connect with no scope, 403 `insufficient_scope`, the mark and the Home note without
  a dialog or focus, the request, Allow, the **same token works**, take it back in the overview and it is refused again, a new request;
  deny, deny with mute (nothing queued), answered requests, allow later; consent "grant more" and a step-up), `m41-accept` (Cancel leaves
  it pending, edit then accept asks, Reject unchanged, Accept), `m41-settings` (the list is inert and nothing is sent; the indicator
  both states, the encrypted one on a server with an age key; the redaction switch changes a copied export), `m41-a11y` (axe en and
  zh-CN, light and dark, on 8 screens and 6 dialogs; no sideways scroll at 390 px; targets at least 44 px; screenshots on request).
  `e2e/harness/m41.ts` is new, `fixtures.ts` is unchanged. The existing `m4-flow` (confirm step, toast wording) and `m4-paths` (token
  defaults) needed small edits and pass.

## Screenshots

Reviewed at 1280 and 390 px, light and dark, en and zh-CN (8 runs, 17 screens and dialogs each). Not committed. Regenerate:
`M41_SHOTS=/some/dir E2E_SKIP_BUILD=1 corepack pnpm e2e tests/m41-a11y.spec.ts -g screenshots` (from this session:
`/private/tmp/claude-501/-Users-kwongtn-seshatlas/ffb0d3ec-9d66-46e2-81b9-ba8e2df2748f/scratchpad/m41shots`). Found and fixed on the way: axe
`label-content-name-mismatch` on two links and a button whose label did not contain the visible text; the permission dialog repeated the
app's name three times; the overview announced a change twice (toast and a second live region).

## Bundle

First load of `/`: 475.3 kB, **160.6 kB gzip** (M4: 466.6 / 158.1): the second navigation mark, the Home note, `requestCount`, the
shell strings. The new screens are route chunks (consent 3.8 kB gzip, connected apps 8.4, pending 6.7, permissions 3.3; Dialog, picker
and badge code is shared) and their strings are the lazy `mcp` area (en 10.2 kB + zh-CN 11.3 kB gzip, fetched together on the first visit).

## Contract changes

One, additive, outside `apps/web`: `McpStatus.oauth_possible` (`packages/core/src/api/views/mcp.ts`, `apps/server/src/oauth/api.ts` and a
pure extraction of `publicEndpoints()` in `oauth/issuer.ts`; test `oauth/oauth-possible.test.ts`). While MCP is off
`oauth_disabled_reason` is always `mcp_disabled`, so the confirmation could not tell whether to warn about a missing https address.
Optional on the wire; the screen shows no warning when it is absent. Web-side shared edits: `Confirm` (tone, error), `ScopePicker`
(caller groups, risk badges, fold), `AppEditDialog` and `LocalTokenDialog` take the catalogue, `Callout` is also used by Settings.

## Open items

- **Deferred:** a `/design` gallery entry for the new pieces; WebKit not run; no real hosted client, phone or screen reader; the
  locked-switch screen is covered by component tests, axe and e2e but not photographed.
- The tab counts on Pending use the session counts (kept fresh by `refreshPending()`), not the loaded lists.
- A permission request that a muted app would have made is invisible by design; the owner only sees it under "also show answered" once
  the first one was answered with mute.
- Server wording for the Consent step-up: `scopes_new` is "requested and not held"; if the owner unticks what an app already holds, that
  is a revoke on approve, and the screen says so ("Untick one to take it away").
- Capitalised labels inside sentences ("asking for Your readings") read slightly odd in English; a lower-case label set would fix it.

## For the owner

- "Draw or pick a card for you" is listed last among the never-permissions, styled like the jokes with a serious line. Say if it should
  lead, or carry a visible "this one is not a joke" mark.
- Allow in the permission dialog does not ask a second time for high-risk scopes (the dialog itself is the warning, shown while the
  box is ticked); the overview does ask. Say if you want the second confirmation in the dialog too.

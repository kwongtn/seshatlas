# ADR-0032: Web M4.1: the MCP switch, permissions, permission requests, the accept confirm

Status: accepted, 2026-11-04. Owner decisions 11 to 16 (`docs/AGENT-RULES.md`); server side ADR-0029 to 0031. Status and routes
used: `docs/handoffs/web-m41-status.md`. Builds on [ADR-0027](0027-web-m4-consent-pending-apps.md).

- **The switch leads Connected apps and asks before it opens anything.** Turning it on opens a confirmation that says what becomes
  reachable (the MCP address and the sign-in addresses), that nothing is shared by it, what a new app starts with (read from the
  server), and, when no https public address is set, that apps in the cloud cannot reach the server while programs on this
  computer can. Turning it off is immediate and reversible, so it asks nothing. The switch never moves on a click by itself: it
  follows the server's answer. An operator's `SESHATLAS_MCP_ENABLED` locks it, and the screen says which way and how to unlock.
  While MCP is off the page stays readable, but creating a token is disabled with the reason beside it.
- **Small contract addition (the one outside `apps/web`).** `McpStatus.oauth_possible` (optional on the wire, always sent): hosted
  connectors could reach the server once MCP is on. While MCP is off `oauth_disabled_reason` is always `mcp_disabled`, so the
  confirmation could not otherwise know whether to warn. Server: `publicEndpoints()` in `oauth/issuer.ts` is the part of
  `oauthEndpoints()` that does not depend on the switch (a pure extraction), tested in `oauth/oauth-possible.test.ts`.
- **No scope list lives in the UI.** Which scopes exist, their risk and the starting set come from the server's catalogue and
  `default_scopes` (`GET /api/mcp/status`, the consent view, the overview). A new local token ticks only the defaults; the rest
  is folded one click away with its risk. A scope the catalogue does not describe is treated as medium risk, never as harmless.
- **Risk is a word, not only a colour.** "Low / Medium / High risk" badges, and high-risk rows tinted, last in their group, with
  the alert mark. A high-risk grant asks first in the overview; taking a permission away never does.
- **Consent offers more without pushing it.** What the app asked for (or "what it starts with") is ticked; what a returning app
  holds is ticked and says that unticking takes it away; everything else is folded under "Also give it (it did not ask for
  these)", unticked. A tally line says how many are given, how many beyond the request and how many are high risk. A returning
  app that asks for more reads "already has X and is asking for Y". The decision is exactly the ticked list.
- **Permission requests are quiet.** The count sits beside the Pending count (sidebar and phone bar, with words for screen
  readers), a note appears on Home, Connected apps and Permissions, and the Pending page has a second tab. Nothing opens by itself,
  nothing takes focus, nothing polls. Counts refresh on navigation and when the tab is shown, as for the queue.
- **The permission dialog** says who, what it tried (tool names are sentences; an unknown tool is named plainly), what it needs and
  what it already can do. Allow gives exactly what is ticked (fewer, or more from a fold); Deny and "Deny and don't ask again for
  24 hours" are separate buttons; closing the window decides nothing. Allowing says that it works on the very next call with no
  new sign-in and can be taken back under Permissions. A 409 says "already answered" and refreshes.
- **Permissions overview** (`/settings/permissions`): per app, every catalogue permission with its state in words (allowed, asking,
  asked and you said no, asked and not allowed, never asked), last use and calls, and one button per row (a single element, so
  focus survives the change). The last permission cannot be taken away here (the server needs at least one) and the page points
  to Revoke. A waiting request opens the same dialog.
- **"Things no app may ever do" is UI only.** Seven entries from a local list: six jokes and the real rule P1 ("Draw or pick a
  card for you") in the same style with a serious line. They are list items with a painted, `aria-hidden` switch and the words
  "Always denied": no input, button, link or tab stop, never in a request or the catalogue (tests post everything else and look at
  what was sent). The painted switch is not a `role=switch` on purpose: a disabled control would be announced seven times as
  clutter, and these are statements, not settings.
- **Accept asks first (decision 15)**, for "Accept as it is" and "Edit, then accept": a dialog says the text is added to reading X
  labelled as written by the model, sent by the app, how many predictions and check-ins are created, and that it then appears in
  search, exports and statistics and to apps that may read readings. Cancel returns focus to the button; a failure stays in
  the dialog. Reject keeps its own confirm.
- **Quiet backup status (decision 16)** is one line in Settings, Backups: a check mark and "encrypted with your age key", or a muted
  alert mark, the plain sentence and one line on how to fix it. No banner, modal or alert anywhere else.
- **Unlinked names (decision 13)**: a switch in "What redaction keeps", on when the document does not say, with a warning when it
  is turned off and the sentence that apps always have it. The section still sends the whole settings document.
- **Untrusted text stays text.** An app's name goes through `plainName` and `<bdi>`; inside a sentence of a dialog title or a toast
  it is wrapped in a bidi isolate. Tool names are shown through the same cleaning. No `{@html}`.
- **Lazy.** The new screens and strings are in the `mcp` area (route chunks and one lazy catalog); the first load only gains the
  navigation marks, the Home note and a few strings.

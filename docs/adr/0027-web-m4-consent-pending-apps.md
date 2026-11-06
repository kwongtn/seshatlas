# ADR-0027: Web M4 screens: consent, connected apps, pending queue, audit log

Status: accepted, 2026-11-04. Server side: ADR-0021 (OAuth), ADR-0022 (MCP, visibility), ADR-0023 (P10 review).
Status and routes used: `docs/handoffs/web-m4-status.md`.

- **The owner's click is the only way in.** The consent screen never decides by itself: no timer, no
  default-on-leave, Approve is a submit button and Deny a plain one, nothing is sent while the page just
  sits there (a test pins it). Accept and reject exist only as buttons in the pending queue; the routes are
  session-only, so a bearer token is a 401 (an e2e test calls them with a real token).
- **Untrusted text is text.** An app's name and its addresses are shown through `plainName` (NFC, control
  and format characters removed, capped at 80 characters) inside `<bdi>`, so a right-to-left name cannot
  reorder what is around it and `{@html}` is never used. The **redirect host** is the prominent line, with
  the full address under it and a warning when the host is loopback. An agent's interpretation is rendered
  by the existing Markdown renderer (no raw HTML, no images loaded, links only http/https/mailto).
- **Only follow the registered address.** After a decision the browser goes to the server's `redirect_to`
  only if its origin and path equal the request's registered `redirect_uri` (`leadsTo`); otherwise the page
  stays, says so, and offers no link. The code, `state` and `iss` ride in the query the server added.
- **Honest labelling of agent text.** Every pending item says "Written by <model>, sent by the app <name>.
  Not your record yet", lists what accepting would create (predictions and check-ins) and the server's
  warnings (invented cards, stale reading, no or broken trailer) before the buttons. After acceptance the
  reading shows the author line plus "via <app>" (`appNames`, loaded once from the connected-apps list).
  "Edit, then accept" keeps the author as the model: the contract has no "edited" flag, so the editor says
  that the text stays under the model's name and points to "Write your own" for the owner's own voice.
- **Rejecting says what happens.** "Kept for the audit log and shown nowhere else", with a confirmation.
  Accepting has no confirmation and no Undo: it is the explicit act, and the toast says what was created.
- **Defaults are the careful ones.** Scopes all ticked but narrowable (never widened beyond what the app
  asked for), profile `pseudonymize`, client entities off, local token 90 days. Choosing `none` shows a
  warning the moment it is chosen, in the consent screen, the edit dialog and the token dialog (one
  component, `ProfilePicker`). Adding scopes to an existing app warns that tokens already issued do not
  widen.
- **Local token: shown once.** The token exists only in the reveal dialog's props and is removed from the
  page the instant the dialog closes (not when its close event arrives); closing without having copied says
  so. Snippets for Claude Desktop and Claude Code carry the real token; the bridge path is the only
  placeholder.
- **The badge** (`session.pendingCount`) is held apart from the session object, so refreshing it (after
  accept or reject, on each navigation, when the tab is shown again) does not look like a new login to the
  layout's effects. The sidebar item shows only while something waits or you are on `/pending`; on phones
  the same link sits in the top bar. No polling timer.
- **A reading's "N pending"** reads the queue (up to 5 requests of 100) and picks the reading's items,
  because `GET /api/pending` filters by app but not by reading; it asks only when the badge is above zero.
  Asking the server for a `reading_id` filter would make it one cheap request (open item).
- **Per-app call counts** come from each app's own audit events (`mcp.tool_call`, newest 100, "100+" when
  there are more); the connected-app view has no counter. One small request per app, after the list.
- **Audit rows show metadata only**, through an allow-list (tool, result code, ids count, edited flag,
  prediction count, changed field names); a field the server adds later never reaches the screen unreviewed.
- **Lazy.** The four screens and their strings (`mcp` area, both locales) are separate chunks; the first
  load of `/` carries only the nav entry, the badge, "via <app>", the destination wording and the error codes.
- **Tests that have to be this way.** A browser-level check cannot wait ten minutes for a request to expire,
  so "ended" is tested with a decided request and an unknown id (same code path, `OAUTH_REQUEST_CLOSED`).
  The e2e server names itself as its public URL (`SESHATLAS_PUBLIC_URL=http://127.0.0.1:<port>`, accepted on
  loopback), the connector's callback host is answered by `page.route`, and axe runs with reduced motion so
  it does not measure a dialog half way through fading in.

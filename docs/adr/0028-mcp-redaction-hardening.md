# ADR-0028: MCP redaction hardening after the independent review

Status: accepted, 2026-11-04 (M4 independent security review, findings I1 to I8 in `docs/security-review.md`).
Amends [ADR-0022](0022-mcp-server-and-visibility.md); the P10 review of [ADR-0023](0023-p10-write-path-review-m4.md) is unchanged.

- **Every string a tool returns passes the redactor, not only the fields someone remembered.** The first review's canary
  journal filled the usual fields; real data fills the others. Now redacted: an entity's `relationship`
  (`get_entity`, `list_entities`), a reading's `question_category`, a prediction's horizon phrase (`horizon.relative`),
  and the free-form `correspondences` JSON of a personal card overlay, keys included (`redactJson`). Under `strip` the
  role word is built from the relationship, so core `createRedactor` now cleans a relationship with pseudonyms (names,
  aliases, emails, phone numbers) before it can become `[a ...]`. Name matching also folds smart punctuation
  (`O’Brien`, non-breaking hyphen, en dash) to the ASCII form, as it already did for full-width letters.
- **Cursors that leave through MCP are sealed.** The entity list's stored cursor is `base64url({"k":[<real name>, id]})`: any
  `pseudonymize` or `strip` client could read every entity name by paging. Reading and prediction cursors held exact
  times. `mcp/cursor.ts` seals cursors with AES-256-GCM under a key derived from the server secret (the nonce is a MAC
  of the plaintext, so no randomness is needed; P1). A cursor this server did not seal is `INVALID_ARGUMENT`.
- **Paging runs over what the client may see.** `list_entities` and `list_open_predictions` used the stored page and then
  dropped rows (hidden client, consent gate, redacted-text mismatch), so "an empty page with a cursor" counted real names
  and hidden readings, and `list_open_predictions` lost rows that were cut off mid-page. `pageVisible` scans stored pages
  (100 rows, at most 10 pages per call) and returns a cursor only when one more visible row exists; its state is
  `{stored cursor, visible rows already sent}`, sealed.
- **`coarsen_dates: month` applies to the tools**: reading, interpretation, follow-up, prediction and horizon dates are cut
  to `YYYY-MM`, trailer dates too, entity story dates too, and sky snapshots (lunar day and hour pin the instant) are
  withheld, as bundles already did. Limit: ids are UUIDv7 and carry their creation time to the millisecond; the bundle hides
  ids under this setting, a tool cannot (the client needs them). The setting reduces what a model reads; it does not hide
  when a record was made from a client that decodes ids.
- **A JSON-RPC batch counts as its messages** against the per-client rate limit (the SDK allows 100 per request). The body
  is read once, bounded at 1 MiB, and the SDK gets the same bytes.
- Caller mistakes (a cursor from another query, a date outside the calendars' years) are `INVALID_ARGUMENT`, not `INTERNAL`
  with a stack in the log. The stdio bridge never follows a redirect (a 307/308 would replay the message elsewhere).
- Not changed, on purpose: the entity list is sorted by real name, so under redaction its order shows the alphabetical
  order of names (never letters). Sorting by pseudonym would change the owner-facing order too.

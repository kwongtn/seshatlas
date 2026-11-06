# Web status, M4.1b (powerful permissions unticked, where the app came from)

Decisions: [ADR-0035](../adr/0035-loopback-any-port-unticked-risk-provenance.md); server side `server-m41b-status.md`.

## What changed (all under `apps/web/src/lib/mcp/` and the `mcp` catalogs)

- **`ScopePicker.svelte`**: `PickerGroup.caution` lists the powerful permissions the app asked for that start unticked. Each such row
  shows an alert mark and "The app asked for this. It is powerful: tick it only if you mean to." The sentence is part of the
  checkbox's `aria-describedby` with the risk badge, so a screen reader reads it on the box. Nothing else about the picker changed
  (still a fieldset of native checkboxes: Tab, Space).
- **`Consent.svelte`**: ticks exactly the server's `scopes_default` (the server leaves out powerful ones the app does not hold). A line
  counts the powerful permissions asked for and still unticked. Approve disabled with nothing ticked now says why next to the button
  and as its description.
- **`PermissionDialog.svelte`**: ordinary scopes of the request are ticked, powerful ones are not. With nothing ticked Allow is
  disabled and says why (description + visible line); Deny and the 24 h deny stay enabled.
- **`AppProvenance.svelte`** (new): "Where this app came from": registered, first approved, last used, registered from (rough
  network), and in the dialog the host it sends the owner back to; ends with the "a hint, not proof" sentence. Used in the consent
  screen and the permission dialog. **`AppCard.svelte`** gains a "Registered from" row for OAuth apps. `words.ts` `networkLabel`
  words it: "Unknown (not recorded)", "This computer (127.0.0.0/24)", "Network 203.0.113.0/24".
- **Strings**: `mcp.scope.askedPowerful`, `mcp.consent.powerful`, `mcp.consent.approveOff`, `mcp.perm.allowOff`, `mcp.from.*`, in `en`
  and `zh-CN` (the type check keeps them equal).
- **Fixtures** (`test-fixtures.ts`): `oauthRequest().scopes_default` is the non-high scopes, as the server sends; fixtures carry
  `provenance` and `registered_from`.

## Tests

Unit: `Consent.svelte.test.ts` (unticked, count line, keyboard, nothing ticked, returning app keeps a held one, zh-CN),
`PermissionRequests.svelte.test.ts` (unticked, Allow off with reason, mixed request gives only the ordinary one, keyboard,
provenance, unknown, zh-CN), `AppsScreen.svelte.test.ts` (card row). Browser: `e2e/tests/m41b-risk-provenance.spec.ts` (four tests:
consent unticked / ticked on purpose / approved as it opens; Approve off; dialog unticked with Allow off and keyboard; dialog gives
less) and `m4-flow.spec.ts` (ticks "Propose interpretations" on purpose now).

## For the next reader

- The consent screen and the dialog both pass axe in the e2e spec (`serious()`), nothing ticked included.
- Provenance text is built from the server's record only; the network label is shown as text, never as a link.

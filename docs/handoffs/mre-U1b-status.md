# MRE U1b status: permanent delete of trashed cases (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE permanent delete of trashed cases (MRE.3 U1b)`. No ADR (the brief names none).

## What exists
- `lib/rectify/start/PurgeCaseDialog.svelte`: modal on the existing `Dialog` and the typed-confirm pattern of `EntityPurgeDialog`. It states what is removed (the case with title, notes and settings; its answers from `answer_count`; its saved versions), that a person's birth data is not touched and that only a counts-only note of the deletion stays, then asks for `shortId(id)`. The button stays off until the typed id matches (trimmed, case-insensitive, as the route checks) and the versions are counted. Then it reports "N saved versions were removed with it" from `purged.revisions`.
- `CaseRow.svelte`: optional `onpurge`; in the trash view a second, danger-styled button "Delete permanently" sits under the existing Restore (which U1 already had).
- `routes/rectify/+page.svelte`: opens the dialog for the chosen row, drops the purged row from the list without a refetch, returns focus to the results heading on close (Cancel returns to the opener). `CASE_NOT_DELETED` (restored in another tab) shows a message and reloads the list.
- Catalog `rectifyStart`: `rectify.start.row.purge*` and `rectify.start.purge.*` (en, zh-CN, generated zh-TW). No second person, no predictive wording.

## Decisions
- **Versions are counted with `GET /api/rectify/cases/:id/revisions`** (`items.length`), not read from the case view: `CaseView.revision` is the newest revision number, and the oldest `leave` revisions are dropped at the cap, so it can overstate the count. The list route accepts a trashed case.
- **Adopted cases get one extra sentence**: Adopt's undo reads the previous birth from an `adopt` revision of the case, and purge deletes every revision, so the adoption can no longer be undone afterwards. The dialog says so (`status = 'adopted'`). The person's current birth data is untouched, as stated.
- No client-side mismatch message: the button is off until the id matches, so `PURGE_CONFIRMATION_MISMATCH` cannot be reached from this dialog; if it ever came back it shows the generic error text.
- No offline-cache clearing (the entity dialog does it): `/api/rectify/*` is excluded from the service worker cache (decision D-OFFLINE).

## Tests (all green)
`lib/rectify/start/PurgeCaseDialog.svelte.test.ts` (10): counts and kept-line, adopted warning, button gating on the typed id (partial, upper case, padded), the purge body and result with focus on Close, `CASE_NOT_DELETED`, failed count, axe in en and zh-CN, and the trash view (buttons only in the trash, open for the right case, delete drops the row, Cancel sends nothing). Also green: `src/lib/rectify`, `src/routes/rectify` (U1's 10), `src/lib/i18n`, `src/lib/help`, core `boundary.test.ts` (P2 lint over the new strings). Web `svelte-check` 0 errors, `i18n:zh-tw --check`, `guard`, Biome on my paths.

## Not checked
No real browser (390 px layout, WebKit, Firefox); the e2e specs of T2 do not cover the dialog. `corepack pnpm check` was not run in full (shared tree).

## Contract changes needed
None. Cosmetic: `api.ts` exports `CasePurgeResult` as a const only, with no `type CasePurgeResult = z.infer<...>` (like `AdoptUndoResult` in A2's note); the dialog does not need it.

## Open questions
None.

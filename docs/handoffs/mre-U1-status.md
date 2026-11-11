# MRE U1 status: Start screen (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE start screen (MRE.3 U1)`. No ADR (the brief names none).

## What exists
- `routes/rectify/+page.svelte` (replaces S3's stub whole; wrapper `data-screen="start"`, h1 `nav.rectify`): the honest paragraph, the New case form, the saved cases with a Cases / Trash switch.
- `lib/rectify/start/NewCaseForm.svelte`: title is the only required field (trimmed, empty shows an error and focuses the field, no request); optional person through the existing `EntityPicker`, shown as a removable chip; `POST /api/rectify/cases` then `goto('/rectify/<id>')` (U0b's page resumes at Set-up for a case with no answers).
- `lib/rectify/start/CaseRow.svelte`: title link, `Adopted` / `Archived` badge (open has none), `Out of date` badge plus one sentence per reason when `stale` holds `engine` or `pack` (`no_summary` shows "Not computed yet." instead), the cached summary as one line ("2 windows, 12 days, 4.5 h a day, narrowest 38 min."), conflicts count, "Computed <when> in a browser / on the server", answer count, updated / moved-to-trash time, linked person name (`entityNames`, one batched request), and Move to trash / Restore.
- Trash view is the address `?deleted=only` (like People). Moving to trash is `DELETE` with an Undo toast (`toastUndo` -> restore); Restore in the trash view; Load more on the cursor. Rows leave the view they were in without a refetch.
- Catalog `rectifyStart` (`rectify.start.*`, en, zh-CN, generated zh-TW). Mechanics only (P2).

## Tests (all green)
`routes/rectify/start.test.ts` (10: intro, row fields incl. stale/status/summary/person/origin, sub-minute and empty and wide wording, create from a title alone, person link add/remove and the POST body, trash + Undo, trash view + Restore, view switch through the address, Load more and empty state, axe in en and zh-CN). Also green: `src/routes/rectify`, `src/lib/i18n`, `src/lib/help`, `src/lib/rectify` (191 tests). Biome clean on my paths; `guard`, `portability` ok. Web `svelte-check`: no error in my files (its one error is `lib/rectify/adopt/adopt.ts`, U7's unfinished file).
I removed the `start` row from S3's `routes/rectify/rectify.test.ts` (it rendered the stub with no API; the real screen has its own test).

## Not checked
- No real browser: 390 px layout, WebKit and Firefox were not run (rows are flex-wrap, no fixed widths). T2's a11y spec covers the page.
- The narrowest window width is rounded UP to the minute (a 20 s window reads "narrowest 1 min"), so it is never reported narrower than it is.

## Deviations and gaps
- No hard delete (purge) in the UI: the brief lists only a trash view, and no later web brief owns a purge dialog for cases (the route exists, `confirm` = `shortId`). A case in the trash stays until someone adds it.
- `CaveatNote` is not mounted here: the Start paragraph covers the same ground (place, minute, resolution) in its own words; U0b mounts the note on the case pages.
- X1's uncommitted `boundary.test.ts` flags "you/your/will" (second person) in every `rectify*` English and zh-CN string, including the committed `rectify.ts` of U0a, not only mine. That is X1's rule to settle (contracts 11.2 pairs event/house words with meaning verbs; the lint also reports second person).

## Contract changes needed
None.

## Open questions
Does the owner want a purge button in the trash view (typed confirm of the short id)? One small follow-up brief if yes.

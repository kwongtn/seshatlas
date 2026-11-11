# MRE T2 status: e2e adopt, privacy, a11y (MRE.3)

Done 2026-11-12, brief T2 of `docs/handoffs/mre-contracts.md` section 10. Status PARTIAL: the specs are green, but six groups are skipped (`test.fixme`) on product bugs the specs found. No ADR (none named).

## What exists
- `e2e/tests/mre-adopt.spec.ts` (5 tests, 1 fixme): the typed code before a documented value (exact, or grade AA) is replaced, the server's 409 / 422 without it, a remembered value needs none, grade C and the source line on the person page, Restore as two steps puts the documented value back.
- `e2e/tests/mre-privacy.spec.ts` (6 tests): no case word (title, notes, place, event note, coordinates, zone) in a bundle preview, clipboard or file export, the entity zip, the Copy button, global search, any MCP list or tool answer; a bearer token cannot reach `/api/rectify`; the service worker keeps no `/api/rectify/` copy (control: `/api/entities` is kept) and the web storages hold no case text; the server log holds no title, notes, place, zone, window or input hash (control: it names the case paths). The mirror and backup DO hold cases (SPEC 14.3, D3): they are the owner's data directory, not an export.
- `e2e/tests/mre-a11y.spec.ts` (45 tests): axe (WCAG 2.2 AA) + reflow + 200% clipping, `sweep` of m85-learn, in 5 modes (en light 1280, zh-TW dark 1280, zh-CN dark 390, en forced colours 390, en 200% text 390) over 9 groups: list, set-up, questions, review, run panel (confirm, running, stopped), candidates (window, conflicts, Restore asks), Adopt dialog (3 states), compare, person grade row and Settings compute (axe inside the part only, the pages are older milestones').
- `e2e/harness/mre-t2.ts` (a new helper, not in the file map): persons, narrow cases, `openCandidates`.
- Chromium: 42 passed, 14 skipped. WebKit (`E2E_WEBKIT=1`) adopt + privacy: 9 passed, 2 skipped (the fixme, and the clipboard test: permissions are Chromium only). a11y in WebKit (retry, same day): 25 passed, 20 skipped (the 13 known plus the 7 forced-colours cases, skipped on WebKit: the same contrast check fails there in the older `m85-a11y` forced-colours tests, 11 of 12, so it is the engine). Firefox is installed but does not start in this environment (`Could not find profile folder`), so it is NOT run (contracts 15.6). Biome, e2e typecheck, `guard`, `portability` clean. Run with `E2E_SKIP_BUILD=1` and `--output <own dir>` (the shared `test-results` collided with T1b).

## Findings (product bugs; no web file was edited)
1. AdoptDialog (U7): its open effect reads `entityId` (a getter over the case) directly, so every reload of the case (after Adopt, or the run store's `tz_source` PATCH about 600 ms after the search) re-runs it: the person is read again and the result view ("Adopted.", its Restore) is wiped back to the form, which shows the adopted value as "what is there now"; a second press writes again and the Restore then returns the ADOPTED value. Fix, in `AdoptDialog.svelte`: add `const entity = $derived(entityId);` beside `wStart` and use `const id = entity;` in the effect. Then change `test.fixme` to `test` in `mre-adopt.spec.ts`.
2. `AdoptRestore` on the candidates screen: "Restored." is unmounted by the case reload (status is `open` again) at once, so nothing confirms the Restore. The spec checks the person's record instead.
3. A range that starts at 1900-01-01 (so "use the whole span") makes the run store ask `GET /api/rectify/tz-segments?from=1898-11-26`, a 422 `RANGE_OUT_OF_SPAN`: the padded range leaves the span, so the search fails. Not covered by a test yet (T1b may).
4. Start list (U1): the Move to trash, Restore and Delete permanently buttons have an `aria-label` that does not contain their visible text (WCAG 2.5.3, axe `label-content-name-mismatch`, serious, all modes). Fix: put the visible words first, e.g. `Move to trash: {title}`. Skipped: group "the list of cases", all modes.
5. Compare (C1): with two windows ticked, the 紫微 chart picture throws `Cannot read properties of undefined (reading 'index')` twice (`ZiweiChart.svelte` reads `h.decadal.index` / `r.period.index` of a flow without them); the tables render. Skipped: group "two windows compared", all modes.
6. At 200% text and 390 px the range fields of Set-up (page 497 px wide, values clipped), the review answer editor (394 px) and the Adopt dialog (date field over the Cancel button) fail reflow. Skipped: those three groups in that mode only.
Un-skip each group by deleting its entry in `KNOWN` (`mre-a11y.spec.ts`).

## Contract changes needed
None.

## Open questions
None for the owner.

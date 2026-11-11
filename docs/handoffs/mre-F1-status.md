# MRE F1 status: Adopt result survives a case reload (MRE.5)

Done 2026-11-12, brief F1 (fixes T2 findings 1 and 2 of `docs/handoffs/mre-T2-status.md`). No ADR (none named). Status DONE.

## What changed
- `apps/web/src/lib/rectify/adopt/AdoptDialog.svelte`: `const entity = $derived(entityId)`; the open effect reads `entity`, so it re-runs only when the dialog opens or the person id / window really changes. A case reload (after Adopt, or the run store's `tz_source` PATCH) no longer wipes the "Adopted." view or the typed code.
- `apps/web/src/lib/rectify/candidates/CandidatesScreen.svelte`: the Restore part stays mounted after a Restore from the screen (`restored` flag, reset by the next Adopt), so `AdoptRestore` keeps its own polite live region with "Restored." and the new birth value. While `restored`, the "Adopted" heading is dropped (the part has no label then). No new strings.
- Tests: `AdoptDialog.svelte.test.ts` (props set again with the same id: typed code and result view stay, the person is read once), `candidates.svelte.test.ts` (dialog result survives the reload; "Restored." survives the case going back to `open`). Both new groups were checked to FAIL without the fix.
- `e2e/tests/mre-adopt.spec.ts`: the Adopt-result `test.fixme` is a `test`; the Restore test asserts the "Restored." line.

## Numbers
- web vitest `rectify/adopt` + `rectify/candidates`: 48 passed. Biome, web typecheck (svelte-check), e2e typecheck clean.
- `mre-adopt.spec.ts` in Chromium (fresh build): 5 passed, 0 skipped. `mre-a11y.spec.ts` candidates + Adopt dialog groups in Chromium: 9 passed, 1 skipped (the known 200% text entry).

## Contract changes needed
None.

## Open questions
None for the owner.

# MRE.6 B1 status: the Life events step (2026-11-12)

Owner decision of 2026-11-12 (contracts section 16): life events are first-class and stay rank-only. The file name is `mre-B1-events-status.md` because `mre-B1-status.md` is the MRE.0 browser-spike brief of the same letter. `SPEC.md`, `README.md`, `types.ts`, `api.ts` untouched.

## What exists
- **Route** `routes/rectify/[id]/events/` and a tab "Life events" between Questions and Candidates (`screen.ts` SCREENS, `CaseFrame.svelte` ROUTES, label `rectify.tab.events` in the `rectify` area; the case address `+page.svelte` also routes a remembered `events` step). The Questions step has an "Add life events" link (shown when the pack has event questions).
- **Components** `lib/rectify/events/`: `events.ts` (pure), `EventsScreen.svelte`, `EntryForm.svelte`.
- **Area** `rectifyEvents` (`rectify.ev.`): `en`, `zh-CN`, generated `zh-TW`; `catalogs.ts` has five additive lines (import type, `MessageKey`, `LAZY_AREAS`, glob exclusion, `LAZY_ZH_TW`). The Questions route loads this area too (its link).
- **Behaviour.** Kinds = the active pack's soft questions whose id is an event category, in pack order and pack wording. Each entry is an ordinary answer of that question (`marriage#1`, `marriage#2`, ... value kind `event`), written with the existing `store.setAnswer`, so autosave, the frame's "Saved", Review and the engine need nothing new. Remove = state `cleared` (Undo = `store.undo`). The next entry takes the first slot that holds no entry, so a Skip mark is replaced by it. The pack's `repeat` is the limit per kind, said when reached.
- Form: exactness (year / month / day / not sure), the date to that length, Confidence (the Questions step's Segmented), optional note (`MentionText`, 200 chars, no name needed). Skip / I don't know / Prefer not to say only while a kind has no entry; "Enter dates after all" clears the mark. "N events entered" sits in a `role=status` region.
- **Copy** (P2): arithmetic only, the shifted-window count named, "techniques are not validated", "never remove one"; sensitive, kept in this server's database, in no export, bundle, clipboard copy or MCP tool, deleted with the case. A note appears while `settings.soft.enabled` is false (entries are saved, not compared) with a link to Set-up.

## Decisions to check
- **"Not sure"** is stored as the date as typed with stated `precision: 'year'` (the engine reads the coarser of length and stated precision). A year-only "not sure" reads back as "To the year": the stored data is identical.
- **A guess** is kept but left out of scoring by the engine (`softEvents`); the page says so.
- The page does NOT turn soft techniques on (brief B2 decides that).

## Run (Chromium only)
`apps/web` `src/lib/rectify`: 33 files, 528 tests pass (new: `events.test.ts` 9, `events.svelte.test.ts` 22: add several, edit, remove and Undo, keyboard, three leave states, limit, link, axe in en and zh-CN with empty / entries / form open). `e2e/tests/mre-events.spec.ts` 3 tests, 9 of 9 with `--repeat-each=3` (three events through the UI, reload, remove one, nothing in a bundle preview, axe and no sideways scroll at 390 px). `typecheck`, Biome, `i18n:zh-tw --check`, core `boundary.test.ts` (P2 lint) green.

## Not checked
WebKit, Firefox, the whole e2e suite, a real phone. A concurrent Playwright run by another agent emptied the shared `e2e/test-results` (ENOENT on artifacts, twice); passing `--output=<own dir>` fixed it.

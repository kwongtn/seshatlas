# MRE U6 status: Review screen (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE review screen (MRE.3 U6)`. No ADR (the brief names none; Z1 owns 0112). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
- `routes/rectify/[id]/review/+page.svelte` renders `lib/rectify/review/ReviewScreen.svelte` (props `store`, `run`, default `useCaseStore()` / `useRunStore()`; the `[id]` layout provides both). Area `rectifyReview` (en, zh-CN, generated zh-TW), keys `rectify.review.*`, mechanics only.
- Answers by pack category (pack order, repeats by number; an answer the pack lacks goes to "Not in this pack"; no pack yet: "Answers"). Per answer: value in words, precision, confidence, state, an Ignored badge, and the actions Edit/Answer, Clear (`cleared`), Skip (`skipped`), Ignore/Stop ignoring (`settings.ignored_answers`), Undo (when the server copy has history). All go through the case store (autosave, five-deep history). Button names are "<Action>: <question> #n" (e2e can use them); rows carry `data-answer="<key>"`, the screen `data-screen="review"`.
- `AnswerEditor.svelte`: fields for all 14 value kinds, precision (time family for clock and hour branches, date family for dates), confidence, "Enter as" when the question takes several kinds (date_between takes three). Saves through the same `AnswerInput` schema; an end before the start is its own message. A cleared or skipped answer is answered through the same editor.
- Live diff: `Meter` from the measure after the previous result to the measure after the new one, made when a result with another `input_hash` arrives while the screen is open. Not current: level `auto` says the search starts by itself; `run` gives a button (`run.run()`, never `confirmed`); `confirm` points to the run panel and starts nothing; running, failed and blocked have a sentence each. The older result stays under "Result of the earlier search".
- Audit column per answer: pruned (measure before and after), ranked, ignored, inert with the reason worded (`guess no_place polar_latitude value_refused missing_capability no_rule`; any other code is shown as a code), unavailable with the missing part. A "Last search" section names the runner (`ranOn`), the parts used (`capabilities_used`) and whether the answers moved on since.
- `review.ts` holds the pure parts (groups, value words, audit words, the editor fields to a value). `review.fake.svelte.ts` is test-only.
- Edit outside my paths: `routes/rectify/rectify.test.ts` (S3): the last stub screen row is gone because the page now needs both stores; the file also carries the U3, U4 and U5 stub removals that their commits left out.

## Tests (all green)
`review.test.ts` 57 (groups, kinds, every value kind round trip through the fields, refusals, value words, every audit role and reason), `review.svelte.test.ts` 24 (groups, repeats, no pack, empty, load error; clear/skip/ignore/undo with focus and the announcement; edit, refusal, answering a cleared date; audit rows; the diff at each level; axe en and zh-CN with an editor open; zh-CN text). Also green: `src/lib/i18n`, `src/lib/help`, `src/routes/rectify`, core `boundary.test.ts` (P2 over my catalogs). Web `svelte-check` 0 errors 0 warnings, Biome on my paths, `guard`, `portability`, `i18n:zh-tw --check`.

## For others
- T1: the diff needs the run store to deliver a second result; at level `auto` it does so by itself after the debounce.
- Follow-up (not needed now): `questions/AnswerFields.svelte` (U4) does the same job as `AnswerEditor`; the contract forbids depending on a sibling in a wave, so they stay two. A later dedupe is the orchestrator's call.
- The run store runs the hard stage only (U0b), so audit rows `ranked` and `no_rule` are worded but cannot appear yet.

## Not verified
A real browser at 390 px and a keyboard walk (jsdom axe only). The layout is a one-column stack under 48 rem and two columns above it, with `auto-fit` field grids.

## Contract changes needed
None. Optional: make `AuditRow.reason` a closed enum so the web can check its wording is complete.

## Open questions
None for the owner.

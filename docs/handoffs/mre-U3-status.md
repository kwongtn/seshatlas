# MRE U3 status: run panel (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE run panel - warning, estimate, progress, cancel (MRE.3 U3)`. No ADR (the brief names none; the decisions are ADR-0109's). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists (`lib/rectify/run/`, area `rectifyRun`)
- `RunPanel.svelte` (replaces S3's stub whole; no props; reads `useRunStore()` and `useCaseStore()`; mounted by `CaseFrame`). Shows, by need: `RunProgress` while running; a reason when `blockedBy` is set (unsaved, no pack, no runner, range outside 1900-2030 with a Set-up link, too many combinations, prepare failed with Try again); the way a search ended without a result (`failure`, a `role=alert`, "answers are saved", and the other runner offered: browser after a server failure, server after a browser failure when it is on); the one-line `EstimateBox`; the warning; then the notes: civil-time data differs, server unreachable (Try again), stale engine/pack, the whole-span offer, and `UnavailableList`.
- `EstimateWarning.svelte`: `auto` = one sentence (a Run button only after a cancel or a failure); `run` = where it runs, battery (browser only), "stopping loses nothing", Run; `confirm` = heavier edge, the estimate repeated by the button (`aria-describedby`), narrowing links to Set-up and Questions, "Run it on the server instead" when the server is on, "Run it anyway" (`run({ confirmed: true })`).
- `RunProgress.svelte`: step name, native `<progress>`, "n of m", time left from the store's observed rate (blank text until the step moved), Cancel.
- `UnavailableList.svelte`: pack-named rows with R4's plain reason and the part needed; `panel.ts` `mergeUnavailable` prefers `planDerive` rows and adds engine rows only for today's result.
- `panel.ts`: `leftIn`, `failureKey`, `mergeUnavailable`, capability keys. Catalog `rectify.run.*` (en, zh-CN, generated zh-TW), no second person or predictive words.
- Live region: a plain `aria-live` paragraph (not `role=status`: the frame already has Saved as the one status). It says "Search started / finished / stopped" only for searches above the `auto` level.

## Tests (all green)
`panel.test.ts` 6, `run-panel.svelte.test.ts` 22 (real run and case stores, fake runner/client: auto run and quiet line, Cancel then Run, warning words, Run starts nothing before the press, time left from the rate, earlier result kept after a change and a cancel, confirm repeats the estimate and offers the server only when on, over 60 years, lost worker, server too large, daily limit by finding, unavailable list en and zh-CN, whole-span sets the range through the case store, tz differs, offline, stale, blocked, axe in en and zh-CN for confirm, running, failed). Also green: `src/routes/rectify` (except U6's in-progress Review row), `src/lib/i18n`, `src/lib/help`, core `boundary.test.ts` (P2 lint over the new catalogs), `guard`, `portability`, `i18n:zh-tw --check`, Biome on my paths, web `svelte-check` clean in my files.

## Edits outside my paths (tests that named the stub)
`routes/rectify/shell.test.ts` (`[data-stub="run-panel"]` is now `[data-run-panel]`; committed) and `routes/rectify/rectify.test.ts` (the "RunPanel takes no props" test must go: it cannot render without the two stores). The second file is NOT committed by me: the working tree also holds U4/U5/U6 removals of their stub rows. Until it is committed, HEAD still has the old RunPanel stub test, which fails. The orchestrator sweep (or the last of U4-U6) commits it.

## Deviations
- The whole-span offer does not show the whole-span estimate beside the button (the run store does not expose the benchmark). Pressing it sets the range; 130 years is over 60, so the store gives the `confirm` level and the estimate is shown before anything runs.
- The soft stage is still not started by any screen (U0b's note); the panel lists techniques as unavailable but cannot run them.
- Not measured: a real browser at 390 px, forced colours, 200% text (jsdom axe only; contrast read from the tokens). Z2 repeats the live-region and focus checks.

## Contract changes needed
None.

## Open questions
None for the owner.

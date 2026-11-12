# MRE B2 status: the ranking turns on once dated events exist (MRE.6, 2026-11-12)

Brief B2 of the owner decision of 2026-11-12 ([ADR-0114](../adr/0114-mre-one-pack-events-and-techniques.md), contracts 16 item 4). Named `mre-B2-rank-status.md` because `mre-B2-status.md` already holds the older B2 (derive parity, MRE.2b). `SPEC.md`, `README.md` and `packages/core` untouched.

## Done
- `lib/rectify/case/events.ts` (pure): `datedEvents(answers, pack, ignored?)` = keys of answered, non-ignored `event` values with a date, to a soft question of the pack (skipped, unknown, declined, cleared are out); `autoTechniqueIds(pack)` = the pack's `enabled_default` ids, else every technique, capped at 20; `autoSoft(answers, settings, pack)` = the soft setting to save, or null.
- `CaseStore`: `setPack(pack)` and `pack`; every server copy it adopts (load, patch response, undo) goes through `autoSoft`, and a hit is an ordinary `patchSettings` (sent in order, one more PATCH). Untouched = off and no technique ids. Off with ids kept stays off, whatever follows. Removing the last event changes nothing.
- `RunStore` hands the pack to the case store after it loads it (`CaseSource.setPack?`, optional, so no fake breaks). `CaseFrame` is not edited.
- `SoftToggle`: label "Rank windows with life events", hint says it switches on by itself once a dated event is entered and can be switched off, a "N dated events" line (new prop `dated`; `SetupScreen` passes it, 6 added lines). The retired-pack note and the Method packs link are gone; a pack without techniques reads "This pack lists no techniques." Switching on with nothing ticked now ticks `autoTechniqueIds`, like the automatic rule.
- Run panel: one `[data-run-events]` line from `eventsLine` (panel.ts): none entered (events can be added on the Life events tab), switched off, pack lists no techniques, none ticked, checking, "N entered; M techniques ranking the windows" (+ "K not able to run here (listed below)"), or none can run with the plain reason of the first.
- Strings: `rectify-soft.ts` and `rectify-run.ts` in en and zh-CN, zh-TW generated. P2 lint green.

## Tests
- web: `case/events.test.ts` (new), `store.test.ts` (6 life-event tests with a fake server), `panel.test.ts`, `run-soft-panel.svelte.test.ts` (6, incl. the run-to-case pack hand-over, zh-CN, axe), `soft.svelte.test.ts` updated. `src/lib/rectify` and `src/lib/i18n`: 547 passed. Typecheck: no error in my paths. Biome, `i18n:zh-tw --check`, core boundary test (11) green.
- e2e `tests/mre-soft.spec.ts`: on the default pack, 5 tests; new: first dated event turns the ranking on (ticks all 5 techniques, windows identical), switch off in Set-up, a second event leaves it off. Chromium 5/5, then 15/15 with `--repeat-each=3`. A first repeat run showed ENOENT trace errors from another agent's Playwright wiping `e2e/test-results`; `--output=<private dir>` fixed it. Firefox and WebKit not run.

## Notes for the orchestrator
- The e2e adds events through the case API and reloads (B1's Life events screen was not finished). Once it lands, a UI variant can replace the PATCH.
- A person who unticks every technique and then switches off looks untouched again (off, no ids) and is switched on by the next saved copy. The setting has no spare field to tell them apart.
- The rule also runs when a case is opened that already holds a dated event with an untouched switch (old cases): one settings PATCH, no human action at that moment.
- A `guess` event counts as entered; the engine does not score it (contracts 5), so "M techniques ranking" can score nothing then.
- `routes/rectify/loads.test.ts` and `shell.test.ts` fail today on B1's new tab; `candidates/*` typecheck errors are B3's.

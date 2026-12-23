# MRE RG status: regression sweep of the older e2e specs (2026-11-12)

Done. Commits: `test(e2e): older specs follow the MRE packs and nav (MRE RG)` (b17c127) and this file. No code regression found. SPEC.md, README.md, `types.ts`, `api.ts` untouched.

## Run
`corepack pnpm e2e --project=chromium` over the 81 spec files that are not `mre-*` (5 workers, load average 4 to 16 from other processes): 714 tests, **670 passed, 23 skipped (the a11y specs' own skips: m4, m41, m5, m6, m61), 21 failed** in 37 min. Each failure was then rerun alone (one worker); the three stale files were rerun whole after the fix: 25 passed, 4 skipped, 0 failed.

## Failures
| Spec | Failure | Cause | Action |
|---|---|---|---|
| m61-a11y (6 axe tests, 2 phone tests; line 64) | `#methods li` has 10, expected 8 | MRE: two built-in `rectification-*` packs | expectation 8 to 10, comment why; passes |
| m61-chart-packs:56 | method-pack group headings gain "Reverse engineer: default questions" | MRE: new adapter group (titled by its first pack) | heading list updated; passes |
| m61-chart-packs:83 and 4 hostile-pack tests (:296) | "Use this one" count 1, expected 0 | MRE: two packs under one adapter, the soft pack offers the choice (ADR-0045, by design) | count 1, named button asserted; list items 7 to 9; passes |
| m6-method-packs:16 | same "Use this one" count at the start | same | scoped to the I Ching row; passes |
| m82-app-help:93 and :99 | 60 s timeout in `networkidle` / the loop over routes | Load (36 s and 25 s when run alone, no `/rectify` route in its list) | none; passes alone |
| m85-timestack-bazi:309, m85-timestack-ziwei:760 | frame-budget burst timing | Load; timing tests (m85-l8b-status.md) | none; pass alone |
| m85-perf:114 (ghost drawn) | median 43.5 fps, bar 50 | Not MRE: same 43.5 fps in 4 of 4 alone-runs before MRE (m85-l8b-status.md, owner question 2 there); Learn Western lab, nothing MRE touches | none; fails alone, listed untouched |
| m85-perf (ghost off, date slider) | one worst frame 61 to 66 ms | Flaky at this bar (passed on the retry the config gives these tests) | none |

## Checked and green with MRE in place (no failure in the run)
Nav counts and the phone More sheet (navigation, m85-shell), the person purge dialog and preview (m3-purge, privacy-purge), the birth form (m3-journey and others), the Settings index and sections (settings, m41-settings, ops-backups), all axe sweeps touching Dialog and ScrollRegion (a11y, m3 to m86 a11y), offline and service worker (offline).

## Contract changes needed
None.

## Open
- The owner question of m85-l8b still stands: the Western wheel's 50 fps bar is missed on this laptop with or without MRE.
- Trailer: the commits carry `Co-Authored-By: Claude Sonnet 5.5` (AGENT-RULES rule 4), not the `Claude Code` line the brief names; same as EF.
- Not run: WebKit, Firefox, a second full pass of the suite after the spec fixes (only the three files were rerun).

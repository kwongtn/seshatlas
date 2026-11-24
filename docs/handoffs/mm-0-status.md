# MM.0 status: groundwork (chart registration)

Written 2026-11-24. Contract: `docs/handoffs/mm-contracts.md` section 6.0. Decisions: `docs/adr/0118-mm0-chart-registration-groundwork.md`. No SPEC round is needed and none was applied; `SPEC.md`, `README.md` and `schemas/` are untouched. There is no evidence step in this slice (no pack, no table, no fixture from a source).

## What shipped
Nothing a person can see. A new id in `CHART_PROVIDER_IDS` now fails the type check or a test at each place that used to fall into "Western":
- **core:** `CHART_NEEDS`, `chartApplicability(id, input, opts)`, `requireBirthDate`, `ChartProviderId`, `BUILTIN_CHART_IDS`; guard `providers/registration.test.ts`.
- **server:** exhaustive `REASON` (no silent fallback), `chartText`, `chartOptionsFor`, `chartPackData`, `VARIABLE_GROUP`, `TAKES_SCHOOL`, `BUNDLE_CHART_IDS`, `CHART_ADAPTERS` from `CHART_PROVIDER_IDS`; guard `context/registration.test.ts`.
- **web:** `CHART_TAB`, `EXPORT_KINDS`, print kind, picture style family and `languageNote` exhaustive; `hasPicture` and `firstKind` in `charts/export.ts`; the tab list of `EntityCharts.svelte` is the built-in ids plus any id the server sent a state for; guards `charts/registration.test.ts` and `EntityCharts.tabs.svelte.test.ts`.

## Proof
- `corepack pnpm check`: exit 0 on the tree of this slice (596 test files passed, 1 skipped; 9,620 tests passed, 4 skipped; guard, portability, zh-TW and every typecheck green). The log line `app_template_missing` printed before the tests is not an error of this slice.
- **Existing tests unchanged.** One call changed its signature only: `bazi.test.ts` now calls `chartApplicability('bazi', ...)` (the id is the first argument). No expected value changed.
- **Fake-id run, done once by hand** (a fourth id appended to `CHART_PROVIDER_IDS`, then removed again; `git diff` of that file shows only the two added exports). Type errors: core `chart.ts` (`CHART_NEEDS`), server `chart-options.ts`, `chart-packs.ts` (3), `charts.ts` (2), `chart-choices.ts` (2), web `language.ts`, `copy.ts`, `ChartCard.svelte`, `export.ts`, `print.ts`. Tests that failed: core registration guard (2 of 4), server registration guard (file), web registration guard (1 of 5).
## Left as it was (named, not forgotten)
- `learn/routes.ts` `POINTER` falls back to `/body` for an unmapped code (the Learn API's own table).
- The pack registration points (`packs/context.ts` `BUILTIN_ADAPTERS`, `packs/check-other.ts`, `methods/pack-choice.ts`, `guides/choice.ts`): MM.3a registers its pack there with the parser.
- The three-id `reasons` list in `ChartCard.svelte`.
- If the state of the selected tab disappears (a switch turned off), `selected` is not reset: MM.3a, with the switch.

## Not verified
The e2e suite, a browser look at the three built-in tabs, and a Docker boot were not run (no built-in asset was added). Two subagent test runs timed out under load and passed with fewer workers and longer timeouts; the final `check` ran with the defaults and passed.

## Next
MM.3a needs R-0 (the switch moves to `charts.<group>.enabled`) and R-3a applied by the owner or the orchestrator first (contract 2.2). Its evidence step needs no round and can start earlier.

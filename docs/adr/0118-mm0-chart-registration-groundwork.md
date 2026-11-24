# ADR-0118: MM.0 Chart registration groundwork: a missing registration fails at compile or test time

Status: accepted, 2026-11-24. The contract is [docs/handoffs/mm-contracts.md](../handoffs/mm-contracts.md) (section 6.0); the index is [docs/handoffs/mm-status.md](../handoffs/mm-status.md). MM.0 needs no SPEC round: `SPEC.md`, `README.md` and `schemas/` are NOT touched, and the three built-in systems behave as before, byte for byte.

## The owner's inputs
The owner asked (2026-11-24) for the entity-page chart methods of the plan `docs/ideas/more-methods.md` to be built in the contract's order, starting with MM.0. Nothing else has been decided; every plan question stays open and the contract's defaults are assumptions (contract 2.1).

## Decisions
1. **`CHART_NEEDS` and `chartApplicability(id, input, opts)`** (core, `providers/chart.ts`). One row per chart id (`time`, `gender`, `place`). The three rows reproduce today's behaviour: ziwei and bazi need the time and a gender, western needs the time and no gender. The server no longer feeds Western a made-up `'male'`. `requireBirthDate` exists for the `time: 'date'` rows MM.3a adds; it only checks that a birth exists. The civil-date reading of a birth (contract 5.4) is built and tested in MM.3a, its first user.
2. **`REASON` is an exhaustive `Record<ChartErrorCode, ChartReason>`** and `refusedState` takes a `ChartErrorCode`. The silent fallback to `date_out_of_range` for an unmapped code is deleted.
3. **Exhaustive dispatch by chart id.** `chartText`, `chartOptionsFor`, `chartPackData`, the prompt-variable group of each id (`VARIABLE_GROUP`), the school loops of `chart-packs.ts` (`TAKES_SCHOOL`) and the web maps (`CHART_TAB`, `EXPORT_KINDS`, the print kind, the picture style family, `languageNote`) are `Record<ChartId, ...>` or a `switch` with a `never` check. The old chains ended in "Western".
4. **Lists derived from `CHART_PROVIDER_IDS`:** the bundle's charts section (`BUNDLE_CHART_IDS`; the ungated `['lunar','moon']` list stays as it was), `CHART_ADAPTERS`, the web's `known()` of the last chart, the `ChartProvider` type, and the tab list of `EntityCharts.svelte`. The tab list is the three built-in ids (`BUILTIN_CHART_IDS`, new, in core) plus any later id the server sent a state for.
5. **A chart with no picture** (`EXPORT_KINDS[id]` empty) shows no print link and no save-as-picture button. No such chart exists yet.
6. **Registration guards**, one per layer: core `providers/registration.test.ts` (every chart id is a registered entity provider with a `CHART_NEEDS` row; the entity-applicable providers are exactly the chart ids plus the declared on-demand ones, none yet), server `context/registration.test.ts`, web `charts/registration.test.ts` and `EntityCharts.tabs.svelte.test.ts`.

## Why
A new id used to compile and render as Western, or as 八字 on a card. Every later slice adds an id; the cheapest moment to make the compiler find each place is before the first one.

## Consequences
- One existing test line changed its call, not its expectation: `bazi.test.ts` calls `chartApplicability('bazi', ...)` because the id is now the first argument. No expected value changed anywhere.
- `BUILTIN_CHART_IDS` is added a slice earlier than the switch that uses it (MM.3a), because the tab list needs it now.
- Left alone on purpose: `learn/routes.ts` maps an unmapped code to `/body` (the Learn API's own table, not a chart id), `PROVIDERS`-style lists that are about packs and not chart ids (`packs/context.ts` `BUILTIN_ADAPTERS`, `packs/check-other.ts`, `pack-choice.ts`, `guides/choice.ts`: MM.3a registers its pack there), and the three-id `reasons` list in `ChartCard.svelte`.
- If a tab's state disappears while it is selected (a switch turned off), the selection is not reset yet; MM.3a handles it with the switch.

# MRE D status: which rule held in which window (MRE.6)

Done 2026-11-12, on B3's "Contract change needed" and the owner decision of the same day (contracts 16, item 6). Commits `feat(core): MRE per-rule outcomes in the soft result`, `feat(web): MRE exact held / not held lines per window`, `test(e2e): MRE support spec shows rule lines`. SPEC.md, README.md, `api.ts` untouched; `types.ts` has additive optional fields only.

## What exists
- **Shape** (`types.ts`): `DeriveResult.rules?` = table of `{ answer, technique, rule }` (tried in at least one window); `TimeWindow.support.held_rules?` (indices that held, one per variant, length = `held`) and `untried_rules?` (only where a listed rule was not tried). Zod-strict, `.max()` caps, absent in older results.
- **Core**: `scoreWindow(env, window, combos, outcomes?)` records what each rule did as it evaluates (nothing solved twice; the 12 control copies do not record). `soft/support/outcome.ts`: `foldOutcomes` (table plus per-window lists; rules tried nowhere are left out) and `ruleCounts(rules, window)` (held and tried per rule, in variants). `runSoftStage` fills it, `derive` passes `rules` through.
- **Web**: `mergeSoft` re-indexes the tables of separate runs into one and adds the lists (a rule in two tables is one entry; a run without lists drops the lists of all; the hold-out stays "Not tested"). `ruleLines` (candidates/support.ts) and `RuleLines.svelte`: `Rule of pack "X" (source Y): held | not held | held in h of t variants`, a rule not tried for the window is left out, older results keep the `counted` wording and its note. `SoftPanel` no longer ranks: its window list is now time order with the shifted-copy sentence and table only (no own count, no hold-out line; both are on the Candidates list).
- Strings: `rectify.cand.rules.some`, reworded `countedNote`, `rectify.soft.windows.title|lead`; removed `rectify.soft.windows.held|noneTried`. en, zh-CN, generated zh-TW.

## Numbers
500 windows, 30 dated entries, the pack's 51 rules over ten kinds (about 150 table entries): extra JSON 86 KB with a quarter of rules held, 274 KB with every rule held in every window (limit asserted: 300 KB). Each extra variant of a window repeats an index, so a case with many variants and many holds grows linearly in that product.

## Tests
Core 1063 in `src/rectify` (new: 7 in `support.test.ts` plus 3 size tests, 1 in `types.test.ts`): lists add up to `held` and `tried` per window, recording changes no count, two variants repeat an index, not-tried lists, determinism, browser and server runner give the same bytes through `derive` for all five technique kinds. Web: `soft-stage.test.ts` +5 (merge), `support.test.ts` +4, `support.svelte.test.ts` +6 (exact, fallback, strict wording, axe, zh-CN); `loads.test.ts` and `shell.test.ts` follow the Life events tab. E2E Chromium: `mre-support` 4 (run three times), `mre-soft` 4, `mre-derive-parity` 7, all green. Not run: WebKit, Firefox.

## Deviations and notes
- "Union, no duplicates" is kept for the TABLE. The held LISTS add like the counts (an index repeats per variant), because the brief's invariant "held indices = `support.held`" needs it; the runs serve different techniques, so no index is in two runs' lists.
- SoftPanel shrink changed 5 tests that asserted the panel's own `Rules held` line, hold-out line and best-first order; they now assert the Candidates list for the count (`mre-soft.spec.ts`, `windowList`) and time order in the panel. The hold-out wording stays tested in `support.svelte.test.ts`.
- Pack changed after a run: a table entry the pack no longer has is left out of the lines (no line, no error).

## Contract changes needed
None further.

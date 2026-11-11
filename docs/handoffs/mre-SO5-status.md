# MRE SO5 status: support, shifted-window control, hold-out (MRE.6)

Done 2026-11-12. No ADR (the brief names none; the conventions are below and in the code headers). Accept met: 27 new tests (`soft/support/support.test.ts`), core `engine` + `soft` suites 263 green, Biome and `tsc` clean on my paths, `guard` and `portability` green. `types.ts`, `api.ts`, SPEC, README, `schemas/` untouched. Mutation-checked: the control scoring the window itself, a hold-out that tries only neighbouring pairs, and a `support` summed over one event each fail a test.

## What exists
- `engine/soft-stage.ts` (replaces E2b's stub whole, same signature, `SoftStageResult` kept): `runSoftStage(input, windows, hooks)`.
- `soft/support/` (replaces SO1's stub barrel): `score.ts` (`softPredicates` = the kind-to-function table, exhaustive; `scoreWindow`), `control.ts` (`CONTROL_SHIFTS_MIN` = -120 to +120 step 20 without 0, twelve, `shiftedWindow`), `holdout.ts` (`holdoutStable`, pure arithmetic).
- Result: every window returned as `{...w, support}` and nothing else changed (start, end, id, variants, local, supported_by). `support = {held, tried, control[{shift_min, held, tried}], holdout_stable}`.
- Tests: known answers (a birth built so Saturn sits on the natal Ascendant: the window holds 4 of 4, the other window and all 12 copies 0 of 4); the hold-out unit cases; audit words; two variants add; missing zone data; progress and cancel; the 紫微 chart cap; **time ranges identical with soft on and off, equal to the hard stage's, same meter** (through `derive`, five techniques); **browser-worker and server runner give byte-identical results for each of the five technique kinds**; a `@ts-expect-error` twin of the prune-path guard.

## Conventions fixed here (tell the owner / SO6)
1. **Counts add.** A window fitting several variants is scored under each and the counts add (gender unknown doubles `tried`); the share held/tried is what compares. Copies keep the window's variants.
2. **Hold-out** = drop every pair of events in turn; a window is "stable" when its place at the front (best held/tried among windows that tried something, ties all in front) is the same after every drop. `null` for all windows with fewer than 4 live events, fewer than 2 windows, or nothing tried. A ranking where every window ties is "stable" (the control is what shows it says little).
3. **Control copies** use the window's own width; a shift whose zone data is missing is left out (fewer than 12 entries, not a zero). A window with no zone data at all is `INPUT_INVALID` / `tz_coverage` (as in the hard stage).
4. **紫微 cap**: the windows get charts first, the copies what is left of `max_charts`; `charts.made` = charts made, `charts.skipped` = distinct charts windows OR copies needed and did not get. A window or copy with a missing chart scores `{0,0}` (SO3), so a capped run shows control entries with `tried: 0`.
5. **Audit**: one row per answered soft event, key order: `ignored`, `inert/guess`, `ranked`, or `inert` with the first word of `no_place`, `polar_latitude`, `missing_capability`, `value_refused`, or the new word **`no_rule`** (no selected technique has a rule for that kind of event). U6 must word `no_rule`. `before` = `after` = the meter of the windows.
6. No live event, or no runnable technique: windows come back unchanged with no `support` (the `unavailable` list and the audit say why).

## Numbers (this laptop, Node)
100 windows x 8 events x 3 techniques x 5 rules, 13 copies each (168,000 rule evaluations, no 紫微): 6.3 s, about 37 us per evaluation. Pacing assumes 0.3 ms per evaluation (upper estimate), so a checkpoint comes about every 50 evaluations.

## For other briefs
- **R3/Z3**: `soft_units` (techniques x events x windows) leaves out the 13 copies and the rule count; the estimate undercounts the soft stage by about 13 x rules. Z3 should fix the units or the 3x bar fails.
- **SO6**: show `held of tried` with the control beside it ("the same rules held for 3 of 12 shifted copies"); never a probability or a sum across windows. `holdout_stable: null` means "not enough events", not "unstable".
- **B2/T1b**: parity here is in-process (same code both ways); a real-browser run of a Western and a 紫微 technique is theirs.

## Contract changes needed
None. Wording: section 10 SO5 "same counts for windows shifted every 20 minutes" is twelve copies (+-20 to +-120); the hold-out definition above.

## Open for the owner
Nothing new.

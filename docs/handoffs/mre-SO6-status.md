# MRE SO6 status: soft evidence panel (MRE.6)

Done 2026-11-12. No ADR (the brief names none). Accept met: 31 new tests green, web `svelte-check` 0 errors 0 warnings, Biome clean on my paths, `guard`, `portability` and `i18n:zh-tw --check` green, X1's P2 lint finds nothing in `rectify-soft`. `types.ts`, `api.ts`, SPEC, README, `schemas/` untouched.

## What exists (`apps/web/src/lib/rectify/soft/`, area `rectifySoft` in en, zh-CN, generated zh-TW)
- `SoftToggle.svelte` (S3's props, replaced whole): switch "Rank windows with soft techniques", off by default; when on, a checkbox per technique of the pack (name, rule count; at most 20 ticked, the contract cap). Turning it on ticks the pack's `enabled_default` ids (the built-ins set none, so nothing is ticked and "no technique is ticked, nothing is counted" shows). With no pack techniques the switch is disabled with the plain reason, names "Reverse engineer: with soft techniques" (`rectification-soft`) and links to Method packs; a switch that is already on can still be turned off. Ticked ids the pack lacks are counted in a line, not dropped silently. [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]
- `SoftPanel.svelte` (S3's props, replaced whole) and `WindowSupport.svelte`: the caveat is always first ("not validated", re-order only, a count is not a probability; the disclosure holds the one test found, the wide-orb point, and why counts are compared as shares). Then: "Rule of pack X. Techniques not validated." with each technique's source in a disclosure; techniques that cannot run (`result.unavailable`, what = technique) with the plain reason and what they need; the "Too many windows to chart: answer more questions first" note from `charts.skipped`; windows ranked by held/tried share (first 10, "Show all"), each with `held of tried`, the control sentence ("the same rules held at least as often in A of B shifted copies") plus a table of the twelve copies, and the hold-out line.
- `soft.ts`: `rankWindows`, `controlTally`, `windowClock` (pure; tested apart). Tests: `soft.test.ts` (9), `soft.svelte.test.ts` (22: toggle states, panel empty states, counts and control, hold-out words, ranking and show-all, unavailable reason, chart note, zh-CN, axe in each).

## Conventions (for U5, U6, T-briefs)
1. The components load the `rectifySoft` area themselves (`void loadArea`, idempotent), so a screen that mounts them early needs no route load.
2. Ranking is the panel's: the engine keeps time order. Cross-multiplied shares, no window with a count is hidden, a window with nothing tried is last. The compare is share vs share; counts are never summed across windows.
3. `holdout_stable: null` is worded "Not tested", never "unstable". A copy with `tried: 0` (no zone data, or no chart under the cap) is left out of the control sentence and shown in the table as `0 of 0`.
4. Unavailable reasons are the engine's three codes in plain words; the run panel's `planDerive` reasons (U3) are richer and may replace these when U5 passes them down: the props are fixed, so today the panel words what the result holds.
5. Unwired: nothing mounts `SoftToggle` yet. U2/U5 must (the toggle writes `settings.soft` through the case store's `patchSettings`); `SoftPanel` goes in U5's candidates page when `settings.soft.enabled`.

## Edit outside my paths
`routes/rectify/rectify.test.ts` (S3's stub test): the SoftToggle and SoftPanel stub assertions removed (they asserted the `data-stub` markers and a `{}` result); ChartCompare's stays for C1.

## Contract changes needed
None.

## Open for the owner
Approve or reword `rectify.soft.caveat.test` ("the one published test ... which was not peer reviewed, saw them do no better than chance"): it states the plan 3.5 finding as fact in the UI.

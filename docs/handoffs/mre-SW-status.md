# MRE SW status: the soft stage in the Run flow (MRE.6)

Done 2026-11-12 (Z3 finding 4 closed). No ADR (the brief names none). Commit scope `feat(web): MRE run the soft stage after the hard stage (MRE.6 SW)`. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
- `run/run.svelte.ts` (RunStore): after a completed hard stage the store plans the soft stage with R4's `planDerive` (it did already), builds one soft input per runner the plan chose (`buildDeriveInput` stage `soft`, the hard windows, the ticked ids that runner serves), prices it (browser: `countUnits` stage `soft` with `listed_windows`; server: `GET estimate?stage=soft&windows=n`) and starts it by itself at `auto`, else waits for `runSoft()` (`runSoft({confirmed:true})` at `confirm`). New reads: `softStatus` (`off waiting none preparing ready running done failed`), `softEstimate`, `softLevel`, `softResult`, `softCurrent`, `softFailure`, `softCancelled`. `cancel()` stops either stage. `status` stays the HARD stage's (a soft count never makes it `running`), so Questions and Review do not call the result stale.
- `run/soft-stage.ts`: `softGroups`, `combineEstimates`, `mergeSoft` (pure). `RunClient.estimate/derive` take an optional soft part; the server call sends `windows` and `technique_ids`.
- `RunPanel`, `EstimateWarning`, `RunProgress`: a soft part with its own estimate line, warning, strong confirmation, progress, Cancel, failure alert and live-region words (`rectify.run.soft.*`, en, zh-CN, generated zh-TW).
- `soft/SoftPanel.svelte`: reads `softResult` from the run store when one is in context (`tryRunStore`), else shows its props as before. This is the only wiring: CandidatesScreen is untouched (it already passed the plan's plain `unavailable` reasons).
- Tests: `soft-stage.test.ts` 5, `run-soft.test.ts` 15 (soft only after hard; off never runs; toggling does not rerun hard; levels; cancel and failure keep the hard result; unavailable technique listed with its reason; two runners add; a title edit does not restart a count; **real engine: hard windows and ids identical with soft on and off**), `run-soft-panel.svelte.test.ts` 9 (en, zh-CN, axe). E2E `e2e/tests/mre-soft.spec.ts` 4 in Chromium: windows equal with soft off and on, caveat, pack named, source disclosure, `Rules held: n of m tried`, shifted-copy control, no compute request; Set-up toggle on and off; server-first (two POSTs, hard then soft, the estimate query); server off with a pack copy whose first technique needs `ephemeris.swiss`.
- Mutation-checked: the SoftPanel overlay (unit and e2e) and the same-count restart guard each fail a test.

## Decisions to add to the contract (7.4)
1. One soft run goes to one runner. Techniques the plan puts on different runners run as one soft run each, in the order browser then server, and `mergeSoft` adds `held`, `tried` and each shifted copy per window. The sums are what one run would give (SO5 counts add over techniques); the hold-out is not additive, so a merged window reads `holdout_stable: null` ("Not tested"). Charts made and skipped add.
2. The soft `windows_total` shown is the hard stage's (the soft stage is given the listed windows only), so the panel's "only the first n of m" note can fire.
3. A soft estimate on the server counts every ticked technique (the estimate route takes no id list); the run itself counts only the ids sent. A mixed run is priced high on the server step: the safe side.

## Deviations and notes
- The brief's line "rule of pack ..., source ...: held / not held" is what SO6 built as: "Rule of pack “X”. Techniques not validated.", the source of each technique in a disclosure, and per window "Rules held: n of m tried" with the control. The spec asserts that, not per-rule lines.
- The built-in `rectification-soft` pack has no technique that needs `ephemeris.swiss` (a pack test says so), so the unavailable e2e imports a copy under another id whose first technique does. [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]
- A dated event answer is part of the hard `input_hash` (contract 4.9 lists every answered key), so adding one reruns the hard search; its windows are identical. Not changed (frozen).
- Not run: WebKit, Firefox, a real 紫微 count in a browser (the e2e techniques are Western transits and 八字), soft on a phone width.

## Contract changes needed
None to `types.ts` or `api.ts`. Optional: the three decisions above into section 7.4.

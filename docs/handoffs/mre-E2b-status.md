# MRE E2b status: derive (MRE.1)

Done 2026-11-12. ADR: `docs/adr/0106-mre-engine-and-questions.md` (the decisions; read it). Accept met: engine tests (153, 9 files), Biome and `tsc` clean on my paths, `guard` and `portability` green. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists (`packages/core/src/rectify/engine/`, barrel exports `derive`, `DeriveError`, `runSoftStage`, `SoftStageResult`)
| File | What |
|---|---|
| `derive.ts` | `derive(input, hooks?)`: validate, variants, start space, answers by phase then key, windows, meter, audit, conflicts, next questions, low input, soft seam |
| `plan.ts`, `evaluate.ts`, `pace.ts` | answer items and variants; one answer over one variant in padded chunks; cost-weighted checkpoints and progress (no clock) |
| `windows.ts`, `low-input.ts`, `feasible.ts`, `budget.ts` | window sweep and local clocks; the six low-input states; the callback of E4's finder; the question-phase budget |
| `error.ts`, `soft-stage.ts` | `DeriveError(code, detail)`; the stub SO5 replaces whole |
Tests: `derive.test.ts` (36: golden people KL 1982 / Shanghai 1988 / 70 N, the low-input table, order and inert-state identity, progress, cancel, refusals, contradictions incl. a school cause, the soft seam), `evaluate.test.ts` (chunked = one call, 12 kinds x 2 margins), `windows.test.ts`, `budget.test.ts`. A temporary sweep (24 golden people x 4 fact sets, 800-day ranges, unknown gender) kept the truth inside the windows 96 of 96 times (not committed; E5b owns the properties).

## Numbers (Node 24, one laptop, cold)
20 years, 4 pillar answers: 47 ms. Weekday + 农历: 5 ms. Sun + Moon: 2.9 s (sun phase 0.4 s). 真太阳时 hour branch: pillars phase 0.9 s. **Question phase: 5.0 s with no answers at 20 years** (E3's own 4.6 s); with 真太阳时 it was 214 s and is 4.4 s with the budget. A contradiction search on 4 answers: 0.1 s.

## Deviations and decisions to know
- **Phase order, then key order** (brief said key order): monotone progress phases, cheap kinds first. `before`/`after` follow this order.
- **"skipped/unknown/declined/cleared byte-identical" holds for the evidence**; the first three are identical in full, `cleared` equals "never answered" because E3 lets a cleared question be asked again (`next_questions`/`settle` differ). Tested that way.
- **Question budget** (ADR item 10) is an addition: without it the 真太阳时 school made one derive take minutes. It changes which questions E3 sees, never evidence.
- **Zone data must cover `effectiveRange` (padded) or the derive is `INPUT_INVALID` (`tz_coverage`)**: R2a's `tz.ts` and R1's `tz-source.ts` must fetch/build segments for the padded range, not the bare case range.
- A "think so" date answer alone gives `no_range` (E2a: only certain ones bound the search). If the owner wants it to bound the range with the pack margin, `effectiveRange` takes a margin argument (E2a's note).
- `unavailable` lists hard questions (`no_runner_provides`) and soft techniques; the plain reason is R4's.

## Contract changes needed
None to `types.ts` or `api.ts`. Wording for the contract: section 3 `derive` also throws `DeriveError`; add `DeriveError`, `runSoftStage(input, windows, hooks) -> {windows, audit, charts}` and the `INPUT_INVALID` details (`schema range_out_of_span variants_too_many no_variants technique tz_coverage range`) to section 3/7.2. Optional (additive): a `questions_trimmed` flag in `DeriveResult` if U4 should say "some questions wait for a smaller range".

## For other briefs
- **U6**: audit `reason` words `needs_capability guess no_place polar_latitude value_refused`; `ignored`/`unavailable` rows exist even with no range (zero measure).
- **R3/Z3**: the estimate omits the question phase (5 s at 20 y) and any contradiction search; Z3 should add them or the 3x bar fails cold.
- **R2a/R1**: `checkpoint()` may throw `DeriveError('CANCELLED')`; `derive` rethrows any error from it unchanged. Heartbeat spacing is by estimated cost (about 15 laptop-ms), not time; a phone 5x slower still checkpoints within about 100 ms of work.
- **SO5**: replace `soft-stage.ts` whole; the `input` you get has `technique_ids` already filtered to runnable techniques; `derive` sorts your windows and does the measures.
- **E5b**: the engine's cost for E3 is the walk per probe; a walk cache in E1 (open item from E3's status) would cut the question phase about 10x.
- Open for the owner: nothing new.

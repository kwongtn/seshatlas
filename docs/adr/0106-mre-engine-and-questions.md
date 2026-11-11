# ADR-0106: The hard-fact engine: derive, windows, low input, contradictions, the question budget (MRE.1 E2b)

Status: accepted, 2026-11-12. Brief E2b of the MRE build ([contract](../handoffs/mre-contracts.md) sections 3, 4.9, 7 and 10; [ADR-0101](0101-mre-contract.md)). Builds on E1 (predicates), E2a (helpers, hash), E3 (next question) and E4
(contradictions); their own decisions are in `docs/handoffs/mre-E1-status.md`, `mre-E2a-status.md`, `mre-E3-status.md`, `mre-E4-status.md`. `SPEC.md`, `README.md`, `schemas/`, `types.ts` and `api.ts` were NOT touched.

## Decisions

1. **`derive(input, hooks?)` is one pure async function** in `rectify/engine/derive.ts` (barrel: `derive`, `DeriveError`, `runSoftStage`). It validates with `DeriveInput.safeParse`, builds the variants (`combosOf`, sorted by `variantKey`), and
   starts each variant's feasible time as the search range (`effectiveRange`) cut to the exact civil days of the case range and of every certain date answer (`effectiveRange` pads the cover by 14 h and 12 h so no zone is cut; the cut removes the
   pad, so `measure_before` is the days the person gave). Then each hard answer cuts it.
2. **Answers are applied in phase order, then key order**: civil-clock kinds (`weekday`, `clock_between`, `date_between`: phase `tz`), pillar kinds (`pillars`), `sun_state` (`sun`), the angles and the Moon (`angles`). The brief said "key order";
   phase order is also deterministic, makes the progress phases monotone (`JOB_PHASES` order, a phase the case does not need is never begun), and runs the cheap kinds first so the dear kernels walk a smaller hull. `before` and `after` of an
   audit row are therefore the meter at that point of this order.
3. **A kernel is called in chunks over a padded cover** (`evaluate.ts`). A kernel cannot see past the range it is given (E1), so each chunk is evaluated over chunk plus a pad (2 days; 45 days for 起运, which reads a 节 up to a month away; plus the
   margin and the stated precision) and cut back to the chunk. The chunk length comes from a fixed cost table (laptop milliseconds per year of hull, E1's numbers) so one call costs about `CHECKPOINT_COST_MS` (15). A test holds the chunked result
   equal to one call over a generous look-around for all 12 kinds (whole-second kinds exactly, Sun/Moon/angles within 1 s), with and without a margin.
4. **No clock.** `derive` reads none (contract 7.1). Checkpoints are spaced by the same cost table: each call adds its estimated cost and `await hooks.checkpoint()` runs whenever the sum passes 15 (`pace.ts`), at every phase boundary, and once at the
   start (so a job cancelled before it began stops at once). Whatever `checkpoint()` throws (a `CANCELLED`) passes through unchanged. Progress is `{phase, done, total}` in chunks planned from the hulls at the start of the phase.
5. **Gender is shared across variants** except for 起运: two variants that differ in gender alone, with the same input space, are evaluated once (the R3 estimate counts walks per civil rule x school x place).
6. **Windows** (`windows.ts`): a sweep over the interval boundaries of all variants; a window is a maximal stretch over which the set of fitting variants is constant, so variants that fit the same instants share one window. Sorted by start; the first
   `limits.max_listed_windows` are listed, `windows_total` counts all. `local` is one entry per (civil rule, place), read through `utcToLocal`, rounded outward to whole seconds (`LocalDateTime` has no fraction), with the offset at the start.
   `supported_by` is the sorted keys of the answers that were evaluated for at least one of the window's variants.
7. **Audit roles and reasons.** `pruned` (evaluated for at least one variant; a variant that cannot be pruned by it keeps all its time), `ignored`, `unavailable` (`reason: needs_capability`, `requires`), `inert` with `guess` (a guess never prunes),
   `no_place`, `polar_latitude` (E1's `inertReason`) or `value_refused` (the value is not of a kind the question's predicate takes: a stale answer after a pack change is set aside, not fatal). The inert states `skipped`, `unknown`, `declined` and
   `cleared` are not rows at all; they are absent from the hash and from the evidence. U6 words `needs_capability`, `guess`, `no_place`, `polar_latitude`, `value_refused`.
8. **Low input** (`low-input.ts`): no effective range is not an error. `nothing` (no live hard answer), `time_axis_only` (only 时辰 / clock / Sun), `date_axis_only` (only weekday / 农历 / Moon), `no_range` (anything else, also a "think so" date
   answer, which does not bound the search: E2a), `ok`. `missing` is `range` and/or `place`; `bounding_questions` are the unanswered `date_between` questions, lowest effort first; `axes.time_of_day_minutes` is the open part of the 24 hours by the
   stated 时辰 and clock answers; `offer_whole_span` unless `ok`. The questions phase still runs (E3 then proposes only date questions).
9. **Contradictions.** When nothing is left, `findConflicts` (E4) gets the answers that pruned and a callback (`feasible.ts`) that evaluates each answer alone over the start space of each variant, caches it, and intersects the subset; the search range
   is recomputed from the kept answers, so a wrong date answer can be named. `widen` adds the civil rules `tz_rule` and `lmt` the case lacks, or every school preset of the pack the case lacks. A widened variant without zone data answers "cannot tell".
10. **The question phase has a work budget** (`budget.ts`, `QUESTION_BUDGET_MS`). E3 evaluates every probe of every question; with 真太阳时 that took 214 s for 20 years (measured), because each of 60 pillar probes walks the hull. Over the budget by
    the cost table, the dearest questions are left out (deterministically) until it fits, so the phase is 4.4 s there. A question left out is only not proposed yet; the cheap fix is a pillar-walk cache in E1/E3 (open item for the owner of those).
11. **Errors**: `DeriveError(code, detail)` with a `RunnerErrorCode`. `INPUT_INVALID` for a schema failure, a range outside the span, too many variants, no variant (mean time without a place), a technique the pack lacks, zone data that does not
    cover the search range (`tz_coverage`: a kernel cannot guess an offset it was not given, and "no" for time the data does not reach would prune the truth silently), and any kernel `RangeError`. The detail is a word, never data.
12. **The soft seam**: `runSoftStage(input, windows, hooks)` in `soft-stage.ts` is a stub that SO5 replaces whole (same signature, returns `{windows, audit, charts}`). `derive` hands it an input whose `technique_ids` are the techniques this runner can run
    (their `requires`, or an `accepts` alternative for the ephemeris) and lists the others as `unavailable` (`no_runner_provides`). The soft result keeps the given time ranges, asks nothing and has `low_input.state` `ok`.

## Consequences

- R2a and R1 must give `tz` zone data that covers `effectiveRange(settings, answers)` (padded) for every place read by a zone rule; otherwise `INPUT_INVALID` (`tz_coverage`).
- R3's estimate does not include the question phase or a contradiction search (measured numbers in the status file); Z3 repeats the bars on the real derive.
- The cost table is an estimate: it decides chunk sizes, checkpoint spacing and the question budget, never a result.

# MRE Z3 status: pilot and numbers (MRE)

Done 2026-11-12 (Z3 started it and died twice on API 502; Z3b judged its tree, finished and verified it). Commits `perf(core): MRE estimate retuned to measured numbers (MRE Z3)` and `docs: MRE measured numbers (MRE Z3)`. No ADR (the brief names none). SPEC.md, README.md, TRYING-IT-OUT.md, `schemas/`, `types.ts`, `api.ts` untouched. All tables, commands and the load of the machine at each run are in [mre-Z3-numbers.md](mre-Z3-numbers.md); this file is the summary and the owner's pilot.

## What exists
- `e2e/harness/mre-z3/` (Z3's own): `cli.ts` (`hard`, `browser <engine>`, `soft`), `measure.ts`, `cases.ts` (16 hard cases on the real default pack), `soft.ts`, `worker.ts`, `host.ts`. No random source, the clock is read only in `measure.ts`, `soft.ts`, `worker.ts` and the CLI.
- `estimate/` retune (committed): `SOFT_UNIT_FACTOR` 50 to 10, `SOFT_KIND_UNITS` (a weight per technique kind), `CHARTS_PER_WINDOW` 4; `units.ts` and its tests follow. The guess was one number for five techniques that cost 20 to 1,100 angle solves; before it measured / point ran 0.07x to 23x, after 0.11x to 1.02x.

## Numbers (Apple M5, Node 24.22, two passes, load average 2 to 6 from other agents; never an empty machine)
- Hard phase, first derive in a fresh worker, Node / Chromium / WebKit, pass 2: 20 y no answers 557 / 460 / 445 ms; 60 y no answers 1512 / 1062 / 996; 20 y sun + moon + ascendant 1064 / 921 / 827; 60 y the same 3476 / 3165 / 2713; 20 y 真太阳时 3236 / 2894 / 2361; 60 y three schools 4369 / 3421 / 3405; a year pillar answer 65 to 146 at 20 and 60 y; the whole span 1900-2030 with no answers 13229 / 16728 / 12356. Pass 1 agrees within 7% in Node and within about a third in the browsers.
- Estimator bars. R3's own 20 reference cases: 20 of 20 inside `[low, high]`, 5 of 5 whole-derive cases of E7 inside (bar: 18 of 20, within 3x always): pass. The 16 whole-derive cases here: inside 11 / 9 / 9 of 16, above `high` 0 of 96 over two passes, every miss an over-estimate; within 3x of the range in WebKit both passes, in Node pass 1 only (pass 2: 0.33 of low, the line is 0.333), in Chromium neither (60 y year pillar and the same with 2 civil rules, 0.25 to 0.29 of low).
- Soft stage, one (technique, event, window) in angle solves: transit 9 to 30, progression 103 to 130, solar arc 79 to 104, 八字 534 to 1129 (grows with the windows), 紫微 without charts 455 to 700, about 4 charts a window until `max_charts` (240). The committed weights are within 2x of all but two cheap cells, so `SOFT_UNIT_FACTOR` was not touched again.
- e2e, 109 MRE tests per engine, three passes each (numbers file section 5). Chromium: 108, 103 and 106 passed, 1, 6 and 3 failed. WebKit: 93, 74 and 95 passed, 2, 20 and 0 failed (14 or 15 skipped by their own conditions). Every failure had the run panel waiting for a press ("Estimated time ... about 1 to 2 seconds", Run the search): see finding 1. The failing tests differ from run to run and pass alone.
- Parity batteries B1 and B2 (500 cases per kernel, 30 people x 2 sets): no failure in any of the six runs.
- Firefox: NOT RUN (`Could not find profile folder`; clean HOME tried by Z3 twice and Z3b once). Not claimed. Not run either: a real phone, the Docker image, a screen reader.

## Findings for others (no contract change)
1. e2e flake, T1 and T2: the auto level needs `high_ms < 1000`; the benchmark is taken once and cold, and under load the narrow e2e cases came out at 1 to 2 s, so the run waits for a press and specs that do not press time out. Fix in the specs: call `pressRunIfAsked` (`harness/mre-flow.ts`) in `openCandidates` (`harness/mre-t2.ts:95`), the meter polls of `mre-review.spec.ts` (line 105), `mre-resume.spec.ts` and `searched` in `mre-a11y.spec.ts`. For the owner: the same happens to a person on a phone or a busy laptop, who then presses Run for a case that takes tens of milliseconds; `high` is 8 to 13x the point for such cases (the question phase's upper bound), which is why the line is crossed so easily. A decision for E7 and the owner, not made here.

   Update (DOC2, 2026-11-12): fixed by EF. The four specs call `pressRunIfAsked` (`edd4d0a`), and the benchmark is steadier, so narrow cases come out `auto` (`103b690`, `3c91ba3`). The auto threshold itself is still the owner's (MRE-27).
2. The hard estimate is 2 to 4 times too high after a pruning answer: `phases.ts` `ANSWERED_HULL_SHARE` 0.3, the real hull after a year pillar is about one year (5% of 20 y, 1.7% of 60 y). Safe side, but it is why 5 to 7 of 16 cases fall under `low`. E7's constant; not changed.
3. The whole span with no answers takes 8 to 17 s (plan aimed at under 10 s); the `confirm` level and its warning already apply.
4. No screen starts the soft stage (`run.svelte.ts` prices and runs stage `hard` only; `SoftToggle` and `SoftPanel` are mounted). The pilot below is hard-fact narrowing only. The server route and the engine do run it.

   Update (DOC2, 2026-11-12): fixed by SW (`49c06c6`). The run store plans, prices and runs the soft stage after the hard stage, with its own Run and Cancel, and `SoftPanel` reads that result. The pilot still asks for hard-fact narrowing only.
5. 八字 soft cost per unit grows with the window count (534, 692, 1129 solves at 6, 31, 121 windows): SO4 may want a look; the estimate uses 1100.

## Pilot on your own case (hard-fact narrowing)
Plan section 12 asks for a pilot before polish: real people may know far less than the golden cases assume. About 30 minutes, done twice. Use the default browser runner. Write on paper: note the machine, the browser, and for each search the estimate and the real wait.

Run 1, on a person whose birth time you KNOW from a document (yourself or a relative). Do not type that time anywhere: it is the hidden truth the tool must not lose.
1. Nav: Reverse engineer, then New case. Give a short title, leave Person empty, Create case.
2. Set-up. Date range: what you would honestly know for an unknown person (the birth year plus or minus a few; 5 to 20 years is the intended size). Places: Add a place with Name, Latitude, Longitude, Time zone (the zone the place had then). Gender: pick one or Not known (both are then tried). Leave Clock rules and the pillar conventions at their defaults.
3. Questions, one at a time, the most narrowing first. Answer only what you could know without the document: a printed 八字 or 紫微 pillar, the Chinese zodiac animal, the weekday, whether it was dark or light, a rough hour. For each choose Certain, I think so or A guess (a guess only ranks, it never removes time). Skip, I don't know and Prefer not to say are free and equal. Save answer.
4. The Run panel shows "Estimated time in this browser: about X to Y seconds". Write it down. If it asks, press Run the search and time the wait with a watch. Write the real wait beside the estimate.
5. Candidates: write down the number of windows, the time left (the headline), the next question suggested, and whether the hidden true time lies inside a listed window. A truth outside every window is the result that matters most: note which answers were "I think so" or "A guess".
6. Keep answering until the time left is under a day, then under a few hours, or until you run out of answers. Count the answers each threshold took.
7. Review: give one deliberately wrong fact (a weekday three days off, Certain). Check that Candidates names the set of answers that cannot all be true and does not say which is wrong. Press Ignore on the wrong one: the same windows must come back. In Review press Stop ignoring: the set returns.

Run 2, on a real unknown case, steps 1 to 6, with the person linked if the case is for someone in the app. Then, only if you mean to, on Candidates press Adopt this window, read what the dialog says it will write (an approximate time inside the window you choose, grade C, the old value kept), confirm, open the person page and check the provenance line; use Restore and check the old value is back. A person with an exact or documented time needs the typed code first.

Optional, 2 minutes: Settings, Heavy searches, switch "Run heavy searches on the server" off and on, and check the Run panel names the runner it will use.

Send back counts, not names or dates: minutes spent per run; the first estimate against the real wait; the number of answers before the time left fell under a day and under a few hours; questions you could not answer; any unclear word; whether the hidden truth stayed inside a window (yes or no, and how sure each answer was); the machine and browser.

## Contract changes needed
None to `types.ts` or `api.ts`. Wording for contract 7.3: `soft_units` = sum over the chosen techniques of `SOFT_KIND_UNITS[kind]` x events x listed windows; `charts` = min(`max_charts`, `CHARTS_PER_WINDOW` x listed windows).

## Open for the owner
Run the pilot above and send back the counts. Decide finding 1 (whether `auto` should look at the point and not at `high`, so that a busy device still starts a tiny case by itself): it is `ESTIMATE_THRESHOLDS` in the frozen `types.ts` and E7's `phases.ts`.

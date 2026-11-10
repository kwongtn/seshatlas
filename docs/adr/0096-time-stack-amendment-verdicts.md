# ADR-0096: The time stack spike (M8.5 L6): verdicts on the M7 amendments A7 to A10, the cost of one step, and how to slice L6

Status: accepted as a recommendation, 2026-11-10; the owner decides A7 to A10 (decision 30 in `docs/AGENT-RULES.md`: they are decided when L6 starts, with their own numbers). Analysis and measurement only: no product code, no test, no dependency, no SPEC, README, plan or `docs/IMPLEMENTATION.md` edit. It copies the method of [ADR-0089](0089-learners-spike-and-budgets.md) (the A1 to A6 table). Method, raw numbers and what was not measured: [m85-l6-spike](../handoffs/m85-l6-spike.md). Nothing here draws, shuffles, picks or interprets (P1, P2).

## What changed the question

Two of the four amendments are largely built already, and the flow providers of L2a and L3a (ADR-0090, 0091) supply the data the plan said was missing.

| What the L6 stack needs | In M7 as built | Fed by |
|---|---|---|
| Palace re-label per layer (`palaceNames`), the layer's four 四化 marks | **Yes.** `buildZiweiScene` takes `period` (natal, decadal, age, yearly, monthly, daily, hourly) and reads `payload.horoscope[period]` (`ziwei.ts`); the web chart has the period switch. A flow layer put in `horoscope[layer]` gives a scene **byte-identical** to `ziweiFacts`' own for all six layers | `ZiweiFlowItem.<layer>` (a `ZiweiPeriod` plus extras) |
| 四化 arrows in the order 禄 权 科 忌 from the layer stem, with draw-on | **Partly.** `flyFrom` draws lines (no arrowhead, no number) from the natal palace stem; that equals the layer stem for 12 of 12 大限 but for **0 of 24 流年, 0 of 24 流月, 0 of 24 流日**. No draw-on | `layer.fly` (the landings of the layer stem, already computed) |
| Flowing stars (流耀) | **Typed, not drawn.** `ZiweiPeriod.stars` is typed (ADR-0065) and `mutagen_table` is in the payload, so the data half of A8 is done | `layer.stars` (`FlowStar[][]`) |
| 流分 and 流秒 palace names | Fed to the builder as `horoscope.hourly` (checked), with the branch set and `strings.periods.hourly` renamed | `sliceAt` |
| Layer bar, scrubbers, clock | Not a builder matter: the L4 kit and the axes of L3a | `ziweiAxis`, `AxisSlider` |
| 八字 flow pillars (流年, 流月, 流日, 流时) under the natal four | **No.** The builder has four fixed columns and a 大运 grid, no flow input | `BaziFlowItem.liu_nian ... liu_shi` (with 十神, 纳音, spans) |
| 八字 relation marks (合冲刑害) | **No data at all.** `relations.yaml` does not exist and its SPEC 12.8 touch point is not authorised | none |
| Keys and terms to point at | `data-key` is on every node already. `data-term` is not in the DOM (terms live on the scene node; `SceneFigure` reads them from the scene) | the scene |

## Verdicts

Days are agent-days, hand estimates from the size of the stand-ins that were measured and of the files each option touches (not measured themselves). "Adopted" includes tests, goldens and the web pass-through. "Lab-local" is what L6 writes itself instead.

| # | Verdict | The numbers behind it | Cost if adopted | Cost of the lab-local workaround | Recommendation |
|---|---|---|---|---|---|
| **A7** 紫微 `period`, 飞化 arrows MUST, the layer stem's four 四化 | **Not needed** (half already built; the rest is nice) | The `period` input exists and a flow layer feeds it byte for byte. Layer-stem 飞化 is not what `flyFrom` draws (0 of 24 流年). A lab overlay of 4 arrows (line, head, number) adds about 0.2 ms to a scene build (1.0 / 1.5 against 0.8 / 1.2 ms) and a step with it is 3.2 / 4.4 ms script at 1x, 4.7 / 7.0 at 4x; its draw-on keeps every frame at 16.7 ms | about **2 days** (core: `flyStem`, arrowheads, numbers, all behind new options; `scene-words.ts` pass-through; about 8 tests and one new golden). Draw-on stays lab-side either way (+0.5) | about **1.25 days**: overlay 0.75, draw-on with a static numbered fallback under reduced motion 0.5 (the adapters are part of the picture glue in L6a). Duplicated: the dash and width table (4 rows); geometry comes from core's exports | **Skip.** Revisit only if an export of the time stack is wanted |
| **A8** `ZiweiPeriod.stars` typed, the 四化 table in the payload | **Done for the data; the drawing half is nice** | Typed in ADR-0065, the table is `mutagen_table`, and `FlowStar` is typed too. 流耀 appended as 杂曜 fit: 360 builds (24 charts, 5 layers, 3 settings), **0 overlaps or overflows**, at most 3 in a cell. A step with arrows and 流耀 is 2.8 / 4.1 ms script at 1x, 5.1 / 6.7 at 4x | about **1.5 to 2 days** (a `flowStars` option: keys, a tone, layout, vertical text, tests, golden). **Do not** add keys to the payload: that bumps `ZIWEI_PAYLOAD_SHAPE` and recomputes every stored 紫微 snapshot and ETag (ADR-0065) | about **0.5 day**: append the layer's stars to a payload copy as 杂曜. They show with their scope character (流, 运, 月, 日, 时) but are not set apart by tone, and have no terms | **Skip the amendment, keep the stars in v1** (they are in the MUST row of plan 5.2) |
| **A9** 八字 `flow` rows and relation marks | **Not needed for v1.** The relation half is blocked | No builder input; the existing pillars builder fed the four flow pillars works as a proxy with three faults (the 流日 column gets the 日主 frame, `bazi-pillar:*` terms, 164 of 180 keys clash). The flow pillars are 77 nodes: a step is 1.8 / 2.8 ms script at 1x (2.5 / 3.6 at 4x) as a second scene and 2.0 / 3.2 (3.3 / 4.4) inside one scene of 257 nodes, against 2.7 / 3.7 for the as-built order switch | about **2.5 to 3 days** (a flow block between pillars and 大运, which moves everything below it only when present; keys; new term ids and the `CHART-TERMS` table; web marks and navigation; strings made optional so `bazi-words.ts` and `export-strings.ts` need no edit). **Relation marks are not included: they need `relations.yaml`** (L2b, 2 to 3 days, and a SPEC edit) | about **1 day** (the proxy with re-keyed nodes, no terms, the frame reset) plus the table twin the plan needs anyway; 1.5 days if the strip is drawn from scratch | **Skip** A9 now. Reopen it as "relation marks only" once `relations.yaml` is authorised |
| **A10** `data-key`, `data-term`, a reserved `learn.*` namespace | **Not needed**, cheap | `data-key` exists. A lesson highlights through `SceneFigure` `bind:pinned` plus `also`, or `SceneSvg` `activeKey` and `linkedKeys`; terms are read from the scene. No M7 builder emits a `learn.` key (prefixes `western.`, `ziwei.`, `bazi.`, `ghost:`) | `data-term` one attribute, 0.25 day (the attribute test of `SceneSvg` lists the attributes it checks, so it does not break); the reservation is a rule, 0.1 day with a test | **0** | **Take the rule, not the code:** lab nodes use `learn.*`. Add a **key snapshot test** (sorted keys of the four scenes, test only, about 0.5 day) so a key rename cannot silently break L7's lessons. `data-term` only if L7 needs it |

## One discrete step, measured (Chromium, the real components, 3 loads x 48 steps; 1x and CDP 4x CPU throttle)

Script ms, p50 / p95 (full table in the handoff). Main-thread time for the whole step, including style and layout of the next two frames, p50 / p95 and the worst sample:

| Step | 1x script | 4x script | 1x main thread | 4x main thread (worst) |
|---|---|---|---|---|
| 紫微 layer change as built (period switch) | 2.2 / 4.1 | 4.0 / 5.9 | 4.1 / 8.2 | 6.5 / 11.2 (19.7) |
| 飞化 of one palace as built (pin) | 2.2 / 3.3 | 4.9 / 6.2 | 4.7 / 7.7 | 9.7 / 12.4 (25.1) |
| Lab: next 流年 (new `palaceNames` and 四化 marks) | 3.0 / 4.1 | 3.9 / 5.6 | 4.5 / 6.3 | 5.1 / 8.0 (9.8) |
| Lab: next 流年 with 4 arrows | 3.2 / 4.4 | 4.7 / 7.0 | 4.7 / 6.7 | 6.1 / 10.7 (16.8) |
| Lab: 四化 overlay on and off | 2.7 / 4.6 | 4.1 / 5.5 | 3.8 / 6.4 | 5.0 / 7.7 (14.6) |
| Lab: next 流年 with arrows and 流耀 | 2.8 / 4.1 | 5.1 / 6.7 | 3.9 / 6.4 | 6.7 / 10.6 (21.5) |
| 八字 pillars re-laid out as built | 2.7 / 3.7 | 2.9 / 3.8 | 5.5 / 8.6 | 5.2 / 7.4 (12.2) |
| 八字 next 流年, flow rows in one scene (257 nodes) | 2.0 / 3.2 | 3.3 / 4.4 | 3.5 / 6.3 | 5.2 / 8.3 (10.2) |

One step per animation frame for 120 frames, all four of the main lab steps: the frame interval is 16.7 ms at p50, p95 and maximum, at 1x and 4x: 0 of 354 frames over 33 ms, none over 50 ms. The draw-on of 4 arrows (about 1 s): 0 frames over 33 ms at both rates. **Judged against "no frame over 50 ms at 4x": met with margin** (worst main-thread sample 25.1 ms, worst script 9.5 ms; even four times the 1x p95 is at most 34 ms). **Judged against the live cadence:** palace labels change at most at each slice edge (every 50 s with 流秒 on), so the stack makes one step of 4 to 7 ms per 50 s; the 1 Hz clock readout does not rebuild the scene. The frame is discrete here, so A2 (numeric nodes) and A6 (frame mode) are not needed by the time stack either. The 4x column scales only 1.3 to 2x, not 4x; read the limit in the handoff.

## Exports: adopting must change no existing byte

All three options (A7, A8, A9) are new **optional** fields of the builders, absent by default. The proof is the one ADR-0093 used for A1:

1. The existing goldens stay byte-identical, untouched: `ziwei-*` (7 files) and `bazi-pillars-*`, `bazi-sky-en` (6 files) under `fixtures/charts/golden/`, plus the privacy matrix of `charts-export.test.ts` (43 tests).
2. A new test builds each scene with the option absent and with it explicitly `undefined` and compares the whole scene JSON (so the scene `id`, a hash of the keys, does not move either) in the three themes and with outlined text.
3. The export route cannot ask for them: its strict request schema lists the allowed fields per chart (`packages/core/src/api/views/context.ts`, `ziwei: density, period, layout, gods, fly_from`), and the new fields are not added; a server test that a stray one is refused or ignored, as `charts-export-ghost.test.ts` does for the reference. Arrowheads must sit behind their own flag, not on the existing `flyFrom` lines, which exports can already request.
4. No payload field is added (the A8 warning above), so `ZIWEI_PAYLOAD_SHAPE`, stored snapshots and ETags do not move.

If the owner later wants arrows or flow rows in an export, that is a separate decision: add the field to the allowed list and the dialog, and only files that ask for it change.

## L6 slicing and days (hand estimates)

L1, L2a, L3a and L4 are done, so what is left is the UI. Proposed slices:

| Slice | Scope | Days |
|---|---|---|
| **L6a 紫微 stack** | flow client and unit state (the axes, 童限 and twelve 大限, prefetch, abort, `as_of_tz`) 1.25; layer bar, scrubbers and live clock on the L4 kit 1.25; the picture glue (flow-layer and slice adapters, marks, navigation, the layer's table twin) 1.25; 四化 arrows with draw-on, static fallback and table 1.25; 流耀 0.5; 流分 and 流秒 rows with the "not in common use" note 1.0; tests, goldens, `m85-timestack`, axe in three locales 1.5 | 8.0 (7 to 9) |
| **L6b 八字 stack** | flow strip as the proxy 1.0; the 大运 grid of M7.3 reused with 起运 and the current cycle 0.5; tables and live wiring 1.0; tests 0.5 | 3.0 (2.5 to 3.5) |
| **L6c relation marks** | after `relations.yaml` (L2b, 2 to 3 days, and the SPEC edit): the highlight and its table | 1.5 to 2, blocked |

| Choice | Amendments | L6 | Total |
|---|---|---|---|
| (i) adopt all of A7 to A10 | 6.9 (A7 2.0, A8 1.75, A9 2.75, A10 0.35) | 9.5 (the lab saves about 1.5) | **about 16.5 (14.5 to 18.5)** |
| (ii) adopt none | 0 | 11 (9.5 to 12.5) | **about 11 (9.5 to 12.5)** |
| (iii) recommended: none, plus A10 as a rule and the key snapshot test | 0.5 | 11 | **about 11.5 (10 to 13)** |

L6c is not counted in any row. The plan's L6 line is 8 to 10 days; (ii) is 1 to 3 days above it because the arrows, the 流耀 and the strip are lab-local and the plan's line was written before the kit and the flow providers existed. **SHOULD and COULD rows to defer:** relation highlight (SHOULD, blocked); side by side compare (COULD); a horizontal 大运 strip (use the M7.3 grid as it is); tone-coding of flowing stars. Keep: 藏干, 纳音 and 十二长生 on flowing pillars (the flow items carry them), and the flowing stars.

## Questions the owner must still decide

1. **A7 to A10:** adopt none of A7, A8, A9; take A10 as a rule plus the key snapshot test (recommended), or adopt as asked (about 5 more days).
2. **真太阳时 on the as-of clock** (L2a, L3a): `ziweiFacts` reads the as-of 时辰 on the civil clock, `baziFlow` applies 真太阳时 to the 流日 and 流时. Recommended: 八字 follows 紫微 for the as-of layers (the civil clock of `as_of_tz`; 真太阳时 stays natal only), a change in `baziFlow` alone (about 0.25 day, new code). The other way changes a shipped chart.
3. **流分 walk under `late_zi_next_day: false`:** keep the plan's table (counted from 23:00 across midnight, the palace jumps by the 流日 step plus 1; recommended) or restart at each 流时 span (12 slices of 5 minutes).
4. **童限 and twelve 大限 as scrubber units** (ADR-0091 found twelve, not ten): recommended yes, the childhood years as a labelled group before the first 大限.
5. **飞化 from the layer stem, the natal palace stem, or both:** recommended layer stem only in the lab; the palace-stem 飞化 stays on the chart page (pin a palace). Both with a switch is about +0.5 day.
6. **The SPEC edit round for `slices.yaml` and `relations.yaml` (12.8):** until it is authorised, L6 uses `DEFAULT_SLICE_RULE` in code and draws no relation marks. Authorise it, or move relations after v1.
7. **闰月 with `fix_leap: false`** (iztro's `horoscope()` ignores it): accept and say so in "Options in use" (recommended), or ask for a 流月 override (new code).
8. **大运 changes by 流年 (the library's rule, equal to `baziFacts`) or on the 起运 anniversary:** recommended the library's.
9. **`baziFacts` refuses a birth without a time, `baziFlow` reads noon and says so:** recommended leave both (the sandbox people have times).
10. The wording flags of L4 (for example "Double-hour" for 时辰) stay with the owner's review in `docs/WORDING-REVIEW.md`.

## Not verified

No phone, no slow device, no WebKit or Firefox, no GPU raster, no screen reader. The 4x numbers do not scale like 4x (see the handoff). The lab pieces were stand-ins, not the L6 code, and 八字 "flow rows" were a proxy; the real glue will cost a little more. zh-CN only. The day figures are estimates. Draw-on of dashed lines was done by a line-end tween. The route latency of a fresh flow item was not re-measured (ADR-0094).

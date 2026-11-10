# M8.5 L6 spike: the time stack, the amendments A7 to A10, and what one step costs

Date: 2026-11-10. Slice "L6 spike" of `docs/ideas/m8-5-learners-section.md` (sections 4, 5.2, 5.4, 5.5, 6.3, 6.4, 7, 11 row L6, 13). Verdicts and the table for the owner: [ADR-0096](../adr/0096-time-stack-amendment-verdicts.md).
Docs only. No product code, no test, no dependency, no pack file and no SPEC, README, plan or `docs/IMPLEMENTATION.md` edit. The M7 amendments A7 to A10 are not adopted; every number below is M7 as built plus the flow providers of L2a and L3a.

## Method

- **Read, not guessed.** `chartviz/ziwei.ts` (`buildZiweiScene`, `flyingTransformations`, `flyingFromStem`), `chartviz/bazi.ts` (`buildBaziPillarsScene`), `chartviz/scene.ts`, `providers/ziwei.ts` (`ZiweiPeriod`), `ziwei-flow.ts`, `bazi-flow.ts`, `apps/web/src/lib/charts/` (`ZiweiChart`, `BaziPillars`, `SceneFigure`, `SceneSvg`, `figure.ts`, `scene-words.ts`), `apps/server/src/context/charts-export-scene.ts`, ADR-0064, 0065, 0067, 0068, 0083, 0089 to 0094 and the handoffs of L0, L1, L2a, L3a, L4 and A1.
- **Checked by running core (tsx, throwaway scripts in the session scratchpad, not committed):** a sample person (1990-03-15 08:30 Asia/Shanghai, female, read in Asia/Kuala_Lumpur, zh-CN) and 24 deterministic births for the cell-capacity test.
- **Measured in Chromium** (the repo's Playwright 1.64.1 browser, headless, a throwaway Vite page in the scratchpad that mounts the real `ZiweiChart`, `BaziChart`, `BaziPillars` and `SceneFigure`; production build; viewport 1280 x 1000; zh-CN). Three fresh page loads per row, 8 warm-up steps and 48 measured steps each, so 144 samples per row and rate. 1x, and CDP `Emulation.setCPUThrottlingRate` 4. "script" is `performance.now()` around the state change plus `flushSync()`; "main thread" is the change of CDP `Performance.getMetrics` `TaskDuration` over the step including the two animation frames that follow (script, style, layout, paint recording). A no-op step gives the overhead of the method: 0.5 ms p50 and 0.9 ms p95 at 1x, 0.1 and 1.0 at 4x. A "burst" does one step in every animation frame for 120 frames (3 loads, the first two frames of each dropped, 354 frames).
- The lab pieces in the harness are **stand-ins**, written only to measure: a flow-item adapter (a flow layer put in `payload.horoscope[layer]`), a 4-arrow overlay (line, head, number, appended as the scene's `flying` layer with `makeScene`), the layer's 流耀 appended to a payload copy as extra 杂曜, and for 八字 the existing pillars builder fed the four flow pillars of an item. None of it is the L6 code.

## What M7 as built can already take (verified)

| Check | Result |
|---|---|
| A flow layer in place of `payload.horoscope[layer]`, then `buildZiweiScene(..., { period: layer })` | The scene is byte-identical (JSON equal) to the one built from `ziweiFacts` for all six layers at the as-of instant. `ZiweiFlowLayer` is a `ZiweiPeriod` plus extras. So the 紫微 period input of A7 exists today |
| `flyFrom` (M7.2) against the layer stem | `flyFrom` uses the stem of the natal palace at that index. Palace-stem 飞化 equals layer-stem 飞化 for 12 of 12 大限, **0 of 24 流年, 0 of 24 流月, 0 of 24 流日** and 6 of 24 流时 (by chance). So `flyFrom` cannot draw the arrows of a 流年, 流月 or 流日 |
| The M7 飞化 drawing | Lines and a mark at the target, no arrowhead, no order number, no draw-on; geometry from `ZIWEI_PALACE_CELL`, `ZIWEI_CELL_W`, `ZIWEI_CELL_H`, all exported |
| 流耀 | `ZiweiPeriod.stars` is already typed (`ZiweiStar[][]`, ADR-0065) and `mutagen_table` is already in the payload. Not drawn. 10 or 11 flowing stars per layer, at most 3 in one palace. Appended as 杂曜 to 24 charts x 5 layers x 3 layout and density settings (360 builds): **0 cells overlap or overflow** (baseline 0) |
| 流分 or 流秒 slice as `horoscope.hourly` | Works: `sliceAt` gives the index, stem, `palaceNames` and 四化; its palace names equal the 流时 `palaceKeys` rotated by the index shift. The lab must set the branch and rename `strings.periods.hourly` |
| 八字 flow pillars in the pillars builder | Works as four more columns, with three faults: the 流日 column gets the heavy 日主 frame, all four columns carry the terms `bazi-pillar:*`, and 164 of 180 keys equal the natal scene's. The lab has to re-key, drop the terms and reset the frame |
| `data-key` | On every node already (`SceneSvg` `common()`). `data-term` is nowhere in the DOM; `SceneFigure` reads terms from the scene (`termsByKey`) |
| Highlight a key from outside | `SceneFigure` `bind:pinned` plus `also`, or `SceneSvg` `activeKey` and `linkedKeys` |
| Relation marks | No data source: `relations.yaml` does not exist and its SPEC 12.8 touch point is not authorised |

## Raw numbers (milliseconds; p50 / p95, maximum in brackets)

Scene sizes: the 紫微 scene is 254 nodes and 362 SVG elements (the page holds 1,009 DOM nodes with the table); with the 4 arrows 268 nodes, 377 elements; with 20 flowing-star nodes 290 nodes, 410 elements. 八字 natal 180 nodes, 232 elements; the four flow pillars 77 nodes, 84 elements; natal plus flow in one scene 257 nodes, 294 elements.

| Step | 1x script | 1x main thread | 4x script | 4x main thread |
|---|---|---|---|---|
| Z1 as built: period switch (real `ZiweiChart`; 本命, 大限, 小限, 流年, 流月, 流日, 流时) | 2.2 / 4.1 | 4.1 / 8.2 (13.6) | 4.0 / 5.9 | 6.5 / 11.2 (19.7) |
| Z2 as built: pin a palace (飞化 lines of that palace, lit and dim) | 2.2 / 3.3 | 4.7 / 7.7 (15.9) | 4.9 / 6.2 | 9.7 / 12.4 (25.1) |
| Z3 lab: next 流年 through the adapter (new `palaceNames`, new 四化 marks; scene build 0.8 / 1.2 at 1x, 1.1 / 1.6 at 4x) | 3.0 / 4.1 | 4.5 / 6.3 (7.7) | 3.9 / 5.6 | 5.1 / 8.0 (9.8) |
| Z4 lab: Z3 with the 4-arrow overlay rebuilt | 3.2 / 4.4 | 4.7 / 6.7 (12.7) | 4.7 / 7.0 | 6.1 / 10.7 (16.8) |
| Z5 lab: 4-arrow overlay on and off (scene rebuilt) | 2.7 / 4.6 | 3.8 / 6.4 (14.1) | 4.1 / 5.5 | 5.0 / 7.7 (14.6) |
| Z6 lab: Z4 plus the layer's 流耀 | 2.8 / 4.1 | 3.9 / 6.4 (14.8) | 5.1 / 6.7 | 6.7 / 10.6 (21.5) |
| B0 as built: 八字 order switch (natal pillars re-laid out) | 2.7 / 3.7 | 5.5 / 8.6 (10.2) | 2.9 / 3.8 | 5.2 / 7.4 (12.2) |
| B1 lab: next 流年, the flow pillars as a second scene | 1.8 / 2.8 | 3.2 / 5.4 (8.2) | 2.5 / 3.6 | 3.8 / 5.8 (6.9) |
| B2 lab: next 流年, natal and flow pillars as ONE scene | 2.0 / 3.2 | 3.5 / 6.3 (8.1) | 3.3 / 4.4 | 5.2 / 8.3 (10.2) |

Bursts (one step per animation frame, script p50 / p95, 1x then 4x): Z3 1.7 / 2.7 then 3.3 / 5.6; Z6 2.1 / 2.5 then 4.7 / 7.1; B2 1.4 / 2.3 then 2.7 / 3.6; Z1 2.4 / 3.6 then 3.4 / 5.3. In all four, at both rates, the frame interval was 16.7 ms at p50, p95 and maximum (16.8): **0 of 354 frames over 33 ms and 0 over 50 ms**.
Draw-on of the 4 arrows (a script tween of each line end, 250 ms each, one after the other, about 1 s; 630 frames per rate): frame interval 16.7 / 16.8 (maximum 16.8), 0 frames over 33 ms; main thread 48 ms (p50) over the whole 1.2 s window at 1x, 24 ms at 4x.

Reading: the worst single 4x sample of any step is 25.1 ms on the main thread (the as-built pin) and 9.5 ms of script. Taking the 1x p95 of the main thread and multiplying by four, which is a pessimistic reading (see below), the largest is 34 ms (B0, 8.6 x 4). Every step is far under the 50 ms bar. The palace labels change at most once per slice edge (a 50-second 流秒 slice at the finest), so the live cadence is one step of 4 to 7 ms every 50 s; the one-second clock readout does not rebuild the scene (plan 5.5).

## What I could not measure, or do not understand

- **The 4x column does not scale like 4x.** A hot busy loop in the same setup went from 1.5 ms to 6.0 ms (4.0x, checked), but these steps went up only 1.3 to 2x (script p50 3.0 to 3.9 for Z3). I did not find out why (a cold CPU in the 1x runs, or work that the throttle does not stretch). Read the 4x column as what CDP gave, not as a model of a slow phone; the pessimistic product above covers the other reading.
- No phone or real slow device, no WebKit or Firefox, no GPU raster (headless: paint is only the main-thread share), no screen reader, no touch. zh-CN only; en and zh-TW scenes were not timed (the node counts do not depend on the language, the star names are the same length class).
- The L6 UI does not exist: the harness stand-ins are not the real glue (marks, navigation, table twins, the layer bar), so a real L6 step will cost a little more than Z3 to Z6. The 八字 "flow rows" are a proxy of 77 nodes (the pillars layer of the builder with four flow pillars); the real rows of A9 would differ in size.
- Draw-on of dashed lines was done by tweening the line ends, not with `stroke-dashoffset`; a `clip` or mask variant was not tried.
- The flow route round trip and its iztro cost (ADR-0094: 600 to 640 ms for 64 instants, longest event-loop turn 84 to 135 ms) were not re-measured; a step of the lab that needs a fresh item waits for that, not for the draw.
- The day estimates in ADR-0096 are hand estimates from the size of the prototypes and the files each option touches, not measurements.

## Where the scripts were

In the session scratchpad (not in the repo, not committed): `gen.mts` (data and the builder checks), `cap.mts` (cell capacity), `fly.mts` (layer-stem against palace-stem 飞化), `proxy.mts` and `slice.mts`, the Vite harness (`Harness.svelte`, `ZLab.svelte`, `BLab.svelte`) and `measure.mjs`, `anim.mjs`, `thr.mjs`. They are throwaway and small; none was worth keeping in the repo.

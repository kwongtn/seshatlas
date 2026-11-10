# ADR-0097: The 紫微 time stack (M8.5 L6a)

Status: accepted, 2026-11-10. Slice L6a of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 5.2 to 5.5, 6.3 to 6.5, 7, 10, 11 row L6 (紫微 half), 12). It builds on [ADR-0091](0091-ziwei-flow-provider.md)
(the 紫微 flow and the 流分/流秒 mapping), [ADR-0092](0092-learn-controls-kit.md) (the controls kit), [ADR-0094](0094-learn-routes.md) (the routes) and [ADR-0096](0096-time-stack-amendment-verdicts.md) (the spike: adopt none of A7 to A9,
A10 only as a rule and a key snapshot test). `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were not touched. Status, numbers and the wording flags: [m85-l6a-status](../handoffs/m85-l6a-status.md).
Nothing here draws, shuffles, picks or interprets (P1, P2): names, indexes, 干支, which star flies where.

## What was built

An unlinked route `/learn/ziwei` (no navigation, palette or search entry; L8 owns the shell) that mounts the stack from `apps/web/src/lib/learn/ziwei/`. It is a lazy chunk (50 KB raw, 17.6 KB gzip); no chart engine is in
any script the page loads (an e2e test scans them); the words are in the lazy `learn` catalog area (en, zh-CN, zh-TW generated).

| Part | File | Notes |
|---|---|---|
| Sandbox person | `sample.ts` | A fixed fictional constant, marked as the placeholder for the sandbox pack file of L7 (the SPEC edit round for it is not authorised) |
| Flow client | `flow-client.ts` | The stack's only network file: `POST /api/learn/flow`, nothing else; CSRF, one refresh on 403, typed failures as data |
| State | `lab.svelte.ts` | The birth, the scene clock (the kit's `SceneTime`), the unit lists and flow items the server sent, the layer drawn, the loader |
| Units | `axes.ts`, `units-text.ts` | Which list belongs to which parent, which unit holds an instant, the twin text and the spoken text of a unit |
| Layer data | `payload.ts`, `facts.ts`, `layers.ts`, `scene.ts` | A layer (or a slice) as one `ResolvedLayer`; the payload `buildZiweiScene` draws; the table rows; the layer and step tables |
| Slices | `slices.ts` | 流分 and 流秒 with core's `sliceAt` and `DEFAULT_SLICE_RULE` |
| Arrows | `arrows.ts`, `ArrowOverlay.svelte` | Geometry, the draw-on schedule, an SVG serialiser for the goldens |
| UI | `ZiweiLabPage.svelte`, `BirthForm`, `LayerBar`, `Scrubbers`, `StackPicture`, `LayerTable` | On the kit's `AxisSlider`, `GranularitySelector`, `ClockReadout`, `LiveControls`, `LiveRegion`, `ReduceMotionSwitch` |

One shared component got one additive, optional prop: `SceneFigure` takes an `overlay` snippet, drawn inside the picture's box (the arrows). Nothing else of `apps/web/src/lib/charts` changed.

## The natal chart: what L1 and L3a lacked, and how it was closed

The spike (ADR-0096) put a flow layer into `payload.horoscope[layer]` and got a scene byte-identical to `ziweiFacts`', but it took the natal part of that payload (`astrolabe`: the twelve palaces
with their stars, 干支, 大限 ranges, 长生 and 神煞) from `ziweiFacts` itself, which the browser cannot run (no `iztro` in the bundle). The flow provider (`ziweiFlow`, ADR-0091) built that natal chart
internally and returned only `library, options, birth, gender_used, mutagen_table, slice_tables, items, chart_data`; the route (`POST /api/learn/flow`, ADR-0094) returned it untouched; and no route
returns a natal chart for typed birth data (`GET /api/entities/:id/charts` needs a stored person, and the sandbox reads none). So the web had everything for the layer overlay except the grid it overlays.

Closed, with the orchestrator's go (2026-11-10), by one additive field: **`ZiweiFlow.natal` is the `astrolabe` of the `ziweiFacts` payload at the birth, unchanged** (`packages/core/src/providers/ziwei-flow.ts`).
The route needed no change (the response schema carries the provider output as `z.custom<ZiweiFlow>`, and the cache key, the log and the limiter do not look inside it). With `options`, `birth`, `gender_used`,
`mutagen_table` and `chart_data` of the same flow and one item's layers as `horoscope`, it is the payload the 紫微 picture needs: a test builds `buildZiweiScene` from the flow pieces and from `ziweiFacts` for
every period, four people, four items each, and the scene JSON is equal. Nothing existing moved: `ziweiFacts`, its payload, `ZIWEI_PAYLOAD_SHAPE`, cache keys, stored snapshots and every export are untouched;
a flow response gains one field (the keys test lists it).

- **Size and cost.** A typical 12-item (12 时辰) response is 77.3 KB without and 86.8 KB with the natal chart: +9.5 KB (+12%). Extra compute: none (the chart was already built for the head and the spans; the
  field is a reference), and 0.013 ms to serialise it. The time of a 12-item flow is unchanged at about 81 ms warm (provider alone).
- **Privacy.** The natal chart is typed-input data returned only to the session that sent the birth. It is stored nowhere (the LRU holds it in memory with the rest of the answer, keyed by the hash of the
  birth, as before), logged nowhere (the request log is method, path, status and duration; the privacy test of the route still finds no typed value), and never leaves the page.
- **Tests.** `ziwei-flow.test.ts`: `natal` equals `ziweiFacts(...).astrolabe` for all ten people of the differential (both 子时 conventions, 真太阳时, a school, English, zh-TW, a 闰月 birth, another read
  zone) and does not depend on the instants or the read zone; the scene from the flow pieces equals the scene from `ziweiFacts` for every period. `routes.test.ts`: the route's `natal` equals the astrolabe of
  `ziweiFacts` at every instant, the strict response schema accepts it, the same request gives the same bytes from the cache. The existing tests pass unchanged apart from the key list of the shape test.

## Decisions

**1. The scene time is an instant; a unit sets it to its own start.** `SceneTime.value` is epoch ms. A scrubber unit sets it to that unit's `from` (the server's own boundary), through `scene.set` (grab, then
apply). The unit that holds the instant at every level is found by comparing instants against the lists the server sent (`unitHolding`): no calendar arithmetic, no knowledge of a leap month or an unequal 节 month
in the browser. A parent that is changed moves the instant to the parent's start, so the lists below follow by containment (they are read again for the new parent); an instant before or after a whole list
takes the nearest end. The two halves of a 闰月 are two units and the days list below holds only the days of the half chosen (`within`).

**2. One scrubber per unit, down to the step size; the lists are asked top down.** `decadal` (童限 years first, as a labelled group, then the twelve 大限 ADR-0091 found), `yearly` (of the 大限),
`monthly` (of the lunar year), `daily` (of the month), `hourly` (of the date). The 小限 shares the year scrubber with the 流年 (the item at the year's start gives both). The slices (extension on) are two more scrubbers
of twelve. Left and Right move one unit; Page Up and Page Down move the unit one list up (a capture-phase hook on the scrubber, so the kit's slider is not edited); Home and End go to the ends. A new list is
asked for while the previous one stays on screen (`aria-busy`), so a held key keeps its focus. Play steps one unit a second (presets 1x, 2x, 4x by the injected clock), never starts by itself, stops at the end of
the list and does not loop.

**3. The step size and the layer.** Choosing a step selects its layer (the 流月 layer for the month step ...), and the layer bar can then be set to any other: the picture shows a layer, the scrubbers step a unit. Turning the
extension off while a slice step or layer is chosen falls back to the 时辰 and the 流时 (`fallbackUnit`, `layerFallback`). The stack opens at the day step with the clock at now and goes live (SceneTime's cadence) from the 时辰 step.

**4. What is asked of the server, and when.** Items (`at`): the first request is twelve 时辰 from the instant, two hours apart, plus the instant an hour after any that reads 22 or 23 (the person's settings
may count the late 子 as the same day, which splits the 子 hour in two spans that two-hour steps would skip). Then the lists top down, one at a time. While a hand is on the controls, the items of the units around the
selection are asked for in a chunk, only when a unit close to it is missing (so stepping forward costs one request about every nine steps); while the clock is live the window is renewed when the held items cover less than the next four hours
(about one request every 20 hours of live time, none inside one 时辰). Each instant is asked for at most once (a guard that turned an item that never covers its instant into a loop; found by the browser run). The held items are kept
(a cap of 400 drops the farthest; a live session drops what is more than three days behind). The 流分 and 流秒 are never asked of the server.

**5. 流分 and 流秒 in the browser (plan 5.4).** `slicesAt` is core's `sliceAt` with `DEFAULT_SLICE_RULE` on the 流时 item and the response's `slice_tables` (no `slices.yaml`: the SPEC edit round is not authorised). The clock
is the as-of clock; the rule takes no place, no sunrise, no latitude, and the 真太阳时 option is not applied to the layers (ADR-0091, open question 1); the page says so in words, and that 流秒 is finer than any recorded birth minute.
Moving to slice k asks `sliceAt` for the slice that starts where the previous one ends (`startOfSlice`; no slice arithmetic). A difference of two clock readings is the elapsed time unless the clock itself jumps inside the 时辰
(a daylight-saving change at night in the as-of zone): the rule is clock-only and says so. The walk is counted across midnight as the plan's table says. The slice layer is drawn as the 流时 of the builder, renamed, with
role keys found through the natal roles, and has no flowing stars (iztro's stop at the 流时).

**6. The picture is M7's, fed by the layer.** `scenePayload` puts the layer into `horoscope[period]` (a test: the scene equals the one from `ziweiFacts`' payload for the six layers) and appends the layer's 流耀 to a COPY of the natal chart as
extra 杂曜 (the natal chart object is not touched; only `ziwei.star.*` nodes are added). The 四化 marks, the role names and the centre heading are the builder's own. `SceneFigure` brings the roving tabindex over the twelve palaces,
pin, tooltip and the skip link.

**7. The arrows are a lab-local overlay (ADR-0096: A7 not adopted).** From the layer's 命宫 palace to the palace holding each of the four stars of the LAYER stem (the server's `fly` for the six layers; a lookup in the natal
chart for the slices, a test holds the two equal), numbered 1 to 4 in the order 禄 权 科 忌, with the M7 dash and weight table (禄 plain, 权 long dashes, 科 dots, 忌 heavy), a head, a number badge and a text label each; a star in the layer's own
palace is a ring (自化); a star the chart lacks has no arrow (the table says so). Drawn over the picture inside `SceneFigure`'s box, `aria-hidden`. The draw-on is the spike's measured method: the kit's frame loop grows each line end
(250 ms each, one after the other, about a second); under reduced motion (the system setting or the lab's own switch, which wins) all four are whole at once, numbered and labelled, and no frame is asked for. Web Animations on
`stroke-dashoffset` would draw a dashed line as a solid one first; a line-end tween keeps the dash pattern.

**8. The table twin is the accessible alternative.** One row per palace in the order of the layer's own roles (the 命宫 first): role in the layer, palace 干支, natal role, stars, flowing stars, the 四化 landing here; then the four arrows
with where they start and end. It is built from the same `ResolvedLayer` as the picture (`facts.ts`); a test reads the picture's scene and the DOM and compares them for every layer and slice.

**9. Live, announcements, the link.** SceneTime's cadence by the finest active layer (a 50-second slice: every second; a 10-minute slice or 时辰: the minute; day or coarser: none); grab makes it manual; Follow now, Pause, Freeze;
a hidden tab makes no ticks (all the kit's). The picture is rebuilt only when a displayed value changes (a signature of the item, the layer and the slice, not the second). At most one polite message a minute, only when the 时辰 changed
(never a slice), through the kit. The fragment (`#s=1&lab=ziwei&...`) carries live as a flag or the instant, the step, the extension, the layer, the as-of zone and the sandbox birth as numbers (a day number, a 时辰 index, a gender index,
a place); it is written when something is chosen and when the clock's mode changes, never per tick. The birth zone is not in the link.

**10. The as-of clock.** Defaults to the viewer's zone (read once from `Intl`); the selector offers the zone of the BIRTH instead of the plan's "chart zone" (the route's default is the owner's configured zone, which a learner cannot see or
choose, so the lab always sends `as_of_tz` explicitly). A link carrying a zone that is neither the birth's nor the viewer's reads as the viewer's.

**11. "Options in use"** prints the school, the 四化 table, the brightness table, the pack, `year_divide`, `horoscope_divide`, `age_divide`, `late_zi_next_day`, `fix_leap` and the zone the layers are read on, from the answer. `fix_leap` follows
iztro as ADR-0091 documented (it changes the natal chart and the month list; `horoscope()` moves the 流月 at the 16th of a 闰月 either way): the page says it in one sentence.

**12. Inputs (plan 5.3).** Date, 时辰 (twelve choices, sent as the middle of its span, never a minute), gender, birth zone, and a place only when the person's 真太阳时 option is on (or the server asks for it). Each is optional: `planView` blocks the
view with its reason and nothing is asked; a 紫微 chart without a 时辰 says `BIRTH_TIME_UNKNOWN`, never a guess.

**13. A10 as a RULE (ADR-0096), no export changed.** A lesson names a mark by the key the M7 builder already gives it (`ziwei.palace.寅`, `ziwei.star.紫微`, `ziwei.mutagen.lu`, `ziwei.centre.period` ...). The namespace `learn.*` is reserved for
nodes a lab adds itself, and no builder emits it (a test). A snapshot test lists the stable keys of the six layers' scenes (`fixtures/charts/golden/m85-ziwei-keys.txt`): a renamed builder key changes that file, and the diff is the warning.

## Defaults applied for the open questions of ADR-0096

| # | Question | Applied |
|---|---|---|
| 1 | 真太阳时 on the as-of clock | As ADR-0091: the civil clock of the as-of zone; 真太阳时 stays natal; said in words for the slices |
| 3 | 流分 across midnight | Counted from the 时辰's start across midnight (the plan's table) |
| 4 | 童限 and twelve 大限 as units | Yes: the childhood years first, labelled |
| 5 | 飞化 from the layer stem or the palace stem | The LAYER stem only |
| 6 | The SPEC edit round for `slices.yaml` | Not authorised: `DEFAULT_SLICE_RULE` in code |
| 7 | 闰月 with `fix_leap: false` | Follows iztro; stated in "Options in use" |
| 8 | 大限 changes by 流年 | The library's rule (as ADR-0091) |

## Tests

Web, `corepack pnpm exec vitest run src/lib/learn/ziwei` in `apps/web` (123): `payload.test.ts` (22: the scene from the layer equals `ziweiFacts`' for six layers, 流耀 as extra nodes only, 飞化 by lookup equals the server's, the slices equal `sliceAt`), `picture.test.ts` (36: the table
equals the picture for every layer and slice, goldens of the picture with the four arrows and of the table text for the six layers and the two sub-layers with the note, the key snapshot and the `learn.*` rule), `arrows.test.ts` (8), `axes.test.ts` (4: real lists, the 闰月),
`slices.test.ts` (5: every slice of the 时辰 and of the 流分), `lab.test.ts` (34: opening, scrubbers and constraints, leap month, 童限, live requests over three days of a fake clock, the extension, play, optional inputs, a clock outside the chart's years, errors, the fragment, announcements),
`ZiweiLabPage.svelte.test.ts` (11: the page and the overlay in jsdom, with axe), `ziwei-guard.test.ts` (3). Core and server: see "The natal chart". Browser: `e2e/tests/m85-timestack-ziwei.spec.ts` (see the status file).

## Limits, said plainly

- The lab needs the user's own server; offline it says so. No screen reader, no touch device and no other browser were available: the names and roles are checked by attribute and by axe, not by listening.
- The slices step on clock readings: a daylight-saving change inside a 时辰 (at night, in the as-of zone) makes a slice's start differ from the elapsed time by the shift.
- With 真太阳时 on, the natal chart is shifted and the layers are not (ADR-0091, question 1, still open).
- A list is asked for per parent: a held Page Up asks for a month list per step (the limiter of ADR-0094 refills 200 ms of compute a second).
- A browser frame budget measured on a machine shared with other test runs moves with the load (see the status file).

## Skipped (SHOULD and COULD of the brief)

Side-by-side compare of two chosen units (COULD) and tone-coding of flowing stars (COULD): deferred. Relation marks, the 八字 stack and saved scenes: not this slice.

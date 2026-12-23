# M8.5 L6b status: the 八字 time stack

Status: DONE (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (5.2 to 5.5, 7, 10, 11 row L6, 12). ADR: [0098](../adr/0098-bazi-time-stack.md).
Builds on ADR-0090 (flow), 0092 (kit), 0094 (routes), 0096 (spike verdicts), 0097 (the 紫微 stack, whose patterns it reuses). `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were NOT touched.
Not started: relation marks (L6c, blocked), the shell (L8), lessons and the sandbox pack file (L7).

## ADR-0090 convention 4 is superseded

真太阳时 no longer shifts the as-of 流日 and 流时: `baziFlow` reads them on the civil clock of `as_of_tz`, like `ziweiFlow`, and the option stays natal only (`baziFacts` and the head of the flow still apply it). The change
is inside `baziFlow` and its tests (commit 8f40cea); `baziFacts` is byte-identical and **the differential test against it (2,100 instants, ten people, three with 真太阳时) stayed green and unchanged**. Two tests that
pinned the old behaviour were replaced by two that pin the new one; the reference helper `bornAt` reads the civil clock. Items lost two optional fields, `true_solar_clock` and `true_solar_shift_seconds` (nothing in the
web or the server read them). The route and its schema needed no change. Reasons: ADR-0098 section 1. `docs/handoffs/m85-l2a-status.md` still describes the old shape: read it with this note.

## Where it is

| Path | What |
|---|---|
| `packages/core/src/providers/bazi-flow.ts` (+ test) | the one authorised core change above |
| `apps/web/src/lib/learn/bazi/` | the stack: `lab.svelte.ts` (state, requests, live, fragment), `spans.ts` (cells, units, lists, the sampling), `picture.ts` (the two scenes from the M7.3 builder), `facts.ts` (the table data), `layers.ts`, `units-text.ts`, `flow-client.ts` (the only network file), `sample.ts` (the fictional person, marked as the placeholder for L7's sandbox pack file), `view.svelte.ts`, the components (`BaziLabPage`, `BirthForm`, `LayerBar`, `Scrubbers`, `StackPicture`, `StackTable`), tests and `test-data.ts` |
| `apps/web/src/routes/learn/bazi/` | the UNLINKED route (`+page.ts` loads the `learn` and `charts` areas; no nav, search or palette entry) |
| `apps/web/src/lib/i18n/{en,zh-CN}/learn.ts`, `zh-TW/learn.ts` | the strings (`learn.bz.*`), one block at the end of each (read right before editing; the diff held only my hunks); zh-TW generated |
| `apps/web/src/lib/learn/clock-guard.test.ts` | one entry: the 八字 flow client is the stack's network file (the same one-line change L6a made for its client) |
| `fixtures/charts/golden/m85-bazi-*` | goldens: the natal picture (with a time and without), the flowing pillars of each of 5 layers (`.light.svg`), the table text of each of 6 layers (`.table.txt`), and the key snapshot (`m85-bazi-keys.txt`) |
| `e2e/tests/m85-timestack-bazi.spec.ts` | the browser spec against the real server |
| `docs/adr/0098-bazi-time-stack.md`, this file | the decisions |

## MUST rows

All seven are done. (1) The natal four pillars (hour pillar withheld without a time, flagged in words) and the 大运 strip (the M7.3 grid as it is: two rows of five) with the 起运 age in its caption, the current cycle marked, and the
起运 line and the cycle's edges to the second in the table; "per the calendar library" is said in words beside it. (2) Layer bar 大运, 小运 (only while the item has one), 流年, 流月, 流日, 流时: the flowing pillars are appended under
the natal four with their 十神 of the stem and of the hidden stems, and 纳音 and 十二长生 when the person's options show them; the table twin lists the same facts (a test compares them for every layer). (3) One scrubber per
unit, lower lists inside the unit above, every `from` and `to` from the server's items (a 节 month that starts at 17:52:05, the 立春 year, a day that starts at 23:00), the kit's slider with typed twin, step buttons,
Page Up and Page Down one list up, Play (never autostarts) and Pause. (4) Live: opens at day, goes live at 时辰, kit cadence, grab, Follow now, Pause, Freeze, a hidden tab makes no ticks, at most one announcement a minute;
request cadence below. (5) Optional inputs through `planView`, the as-of clock selector, "Options in use" (school, pack, 起运 method, month boundary, late 子, 纳音, 十二长生, the zone, 真太阳时 as natal only, the 大运 rule),
scene state in the fragment (live is a flag; the birth as a day number and minutes). (6) A10 as a rule: the key snapshot, and a test that no builder emits a `learn.*` key while every flow node does. (7) Strings in en and zh-CN,
zh-TW generated, `corepack pnpm guard` green.

## SHOULD and COULD: skipped

- Relation highlight (合冲刑害): not built and not listed anywhere (no `relations.yaml`, SPEC edit not authorised; L6c blocked). A test greps the sources for it.
- Side-by-side compare (COULD): deferred. Saved scenes: not in v1 (owner). A real person's chart: L8.
- A horizontal 大运 strip of its own: the M7.3 grid is used as it is (ADR-0096 deferral).
- 小运 as a fifth column beside the 流年: the builder has four slots, so the 小运 is a layer of its own, shown alone under the natal four.
- The element bars and the option lines of the M7.3 natal picture are left out of the stack's natal figure (the options are printed in words under "Options in use").

## Requests (real provider, fake clock and fake server; measured in the unit tests)

- **Opening at day** (no ticking): 6 requests, all `POST /api/learn/flow` with `at`: 1 instant (the cell that holds now), then one list per level (11 instants for the 大运, 22 for the 流年, 28 for the 流月, 37 for the 流日), then a chunk of 15
  (the days around the selection). 0 to the sky route, 0 for anything below a 时辰, no `axis`.
- **Choosing 时辰**: one more list (33 instants, the 时辰 of the day). The cells the lists made already cover the next 8.75 hours, so no window is needed yet.
- **Three days live at the 时辰 step**, 4,320 minute ticks: **5 requests in all**: a window of 24 hourly instants about once a day (2 in 3 days) and the 33-instant 时辰 list once a day (3). **None inside one 时辰** (a test
  runs 59 ticks inside one and counts none; the browser spec runs 20 ticks and a day against the real server and asserts the same).
- Stepping a month of days by hand: no request while the units are held; one chunk about every nine steps; no instant asked twice.
- Sizes: about 1.4 KB per item, so the largest list request is about 50 KB. The server did the work in the browser run in a few milliseconds a request.

## Measured step costs

- **Browser, the bar**: `m85-timestack-bazi.spec.ts`, Chromium, CDP 4x CPU throttle, a keyboard step dispatched in each of 120 animation frames (12 warm-up steps first), flipping between two held days so every step rebuilds both pictures
  and the tables: frame interval **p50 16.7 ms, p95 33.4 ms, maximum 33.4 ms, none over 50 ms, no long task, no request**. The spec reruns the test twice before it counts as a failure; it passed the first time, on a machine
  with other agents' runs going (load not recorded: read the L6a status for what a contended CPU does to this test).
- **Scene builds** (node, 1x, 200 builds): the natal picture p50 0.30 ms, p95 0.74 ms; the four flowing pillars p50 0.26 ms, p95 1.05 ms. The spike's figure for the flow rows was 1.8 to 2.8 ms script per step at 1x and 2.5 to 3.6 ms at
  4x, for a stand-in; the real step has two figures and three tables on top, and the burst above is the number that counts.
- **Route chunk**: `nodes/12.*.js` is 44.1 KB raw, 14.8 KB gzip (the 紫微 stack's is 48.2 / 17.0). First load of `/`: 645.2 kB raw, 225.9 kB gzip (`apps/web/scripts/report-size.mjs`; L6a measured 644.6 / 225.8, other agents' work moves it too). No script
  holds `lunar-typescript` or `iztro` (the spec scans every script the page loads for their entry points).

## Tests

- Web unit and component under `apps/web/src/lib/learn/bazi`: 84 in 5 files (spans 10, lab 28, picture 29, page and layer bar 12, guard 5), all green. The kit's `clock-guard.test.ts` and `learn-catalog.test.ts` are green for the new files and strings.
  The spans test is the proof of the no-arithmetic claim: the list made from the sampled instants equals the list a dense scan finds, for three read zones, a late 子, the 1986 Shanghai clock change and the 节 day.
- Core: `bazi-flow.test.ts` 52 (two replaced), differential green. Server learn routes: 91 green.
- e2e `m85-timestack-bazi.spec.ts`: 29 passed against the real server (route and privacy 2, bundle 1, pictures and layer bar 3, scrubbers 6 including the 节 month day and the 立春 year, inputs 6 including no gender, no time and late 子,
  reduced motion 1, live follow 3, fragment 1, keyboard 1, axe in light, dark, Chinese, 390 px and forced colours per layer 5, 200% text 1, the 120-frame burst 1).
- Root `corepack pnpm check` green at the end: schemas, the P1 guard, SQL portability, Biome over the repo, `i18n:zh-tw --check`, every typecheck, and 362 test files (6,274 tests passed, 4 skipped).

## What the browser run found (all fixed; each has a test)

- Cells that a live window kept for days were dropped, but the instant stayed "asked", so a unit chosen three days back never got its item. The prune now forgets what it dropped, and lists are kept apart from cells.
- The 日主 frame and bold head of the builder's third slot reached the flow rows (the 十神 text sits outside the key prefix of the column). Reset by walking the groups, not the key names.
- The typed twin of the stretch before the first 大运 read "-": it has a name now.
- The scrubbers of a lower list keep the previous list while the new one loads (as in L6a): an immediate read after a jump can still see the old list, so the spec waits for it.

## Wording flags (every new visible string that is not obviously neutral; for `docs/WORDING-REVIEW.md`)

- Layer names: "大运 (10-year cycle)", "小运 (by age)", "流年 (year)", "流月 (month)", "流日 (day)", "流时 (double-hour)"; column heads "小运 (age)" and so on. Literal glosses; "cycle" for 运 (the charts catalog says "luck cycles").
- "Double-hour (时辰)" is the kit's (L4 flag, unchanged).
- "起运: counted backward / forward, from age 4": 逆 and 顺 as "backward" and "forward" (the chart tab says the same).
- "Per the calendar library, a 大运 is a run of whole 流年, from one 立春 to another, so it changes at a 立春 and not on the day of the 起运." and "The 大运 changes with the 流年 (the calendar library's rule), not on the anniversary of the 起运."
  They state a convention (ADR-0090 convention 2, owner question 8 of ADR-0096), not a claim about practice.
- "A 节 month is not 30 days, and the year turns at 立春" (the keys line): a fact about the calendar, said once.
- "True solar time: off. It applies to the birth pillars only; the flowing layers read the civil clock of {zone}." This is the superseded convention 4 in words.
- "八字 stops at the hour pillar (流时): this app defines no 流分 or 流秒 for it." and the kit's reason on the two disabled slices. Owner decision, said plainly.
- "No birth time: the hour pillar is not shown, and the start of the first 大运 is approximate (read at 12:00 on the birth date). Nothing is guessed."
- zh-CN: 命理数据包 for "chart-data pack", 流派 for "school", 起运算法, 盘 for "chart", 单位滑块 for "unit scrubbers", 第一步大运 for "the first 大运". The P2 lint caught two uses of 会 and they were rewritten.
- Sandbox sentences (copied in shape from the 紫微 stack): "an invented person born in an invented place (Sampleton)".

## Not verified

- No screen reader (VoiceOver, NVDA, TalkBack), no touch device, no WebKit or Firefox (Chromium only), no real slow device (the 4x CPU throttle is CDP's, and the spike found it scales 1.3 to 2x).
- zh-TW is generated and was not read by a person. The en and zh-CN catalogs were read by me only.
- The picture was looked at once in a screenshot at 1280 px (the layout is sound); axe, the overflow check and the 200% text check pass at 390 px for every layer, but a person has not looked at the phone layout.
- The 大运 list places one sample instant in the middle year of each cycle by whole mean years from a 流年 the server gave; a few days off is checked against a half-year margin for the sandbox's 1901 to 2100 births only. Beyond the last cycle (about age 104) the strip marks none
  and the scrubber clamps to the last cycle; the stretch after the last cycle is not a unit.
- Zones whose clock repeats a stretch that holds a 时辰 or day edge, dates before 1900 and before 1582 (ADR-0090 limits): the lists inherit them; the dense-scan test covers Shanghai 1986 only.
- The route's limiter under a real session: a 6-request opening and the 64-instant cap were fine in the browser run, but the burst and refill numbers of ADR-0094 were not stressed.
- A late 子 in the browser uses the app-level `late_zi_next_day` setting (the person's own); a pack school that sets it was tested only in core.
- `docs/WORDING-REVIEW.md` was not edited (the flags above are for the owner's review).

## Open questions

1. The 小运 as its own layer (alone under the natal four) or as a fifth column next to the 流年? The second needs a wider scene (the builder has four slots, 652 units wide).
2. After the last 大运 and before the first, the strip marks no cycle and says so: is "the stretch before 起运" enough, or should the last cycle stay marked?
3. The natal figure here leaves out the M7.3 element bars and foot lines. Keep them out (the options are in words), or put them back?
4. Owner question 9 of ADR-0096 stands: `baziFacts` refuses a birth without a time, `baziFlow` reads noon and says so.
5. `m85-l2a-status.md` and ADR-0090 still describe the solar clock on the as-of layers: should a one-line pointer to ADR-0098 be added there (decision 30 style), or is this file enough?

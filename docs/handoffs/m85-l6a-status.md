# M8.5 L6a status: the 紫微 time stack

Status: DONE (2026-11-10), with one open item that is not mine to close (the three shared catalog files, below). Plan: `docs/ideas/m8-5-learners-section.md` (5.2 to 5.5, 6.3 to 6.5, 7, 10, 11 row L6, 12). ADR: [0097](../adr/0097-ziwei-time-stack.md).
Builds on ADR-0091 (flow), 0092 (kit), 0094 (routes), 0096 (spike verdicts). `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were NOT touched. The 八字 half (L6b), relation marks (L6c), the shell (L8) and lessons (L7) are not started.

## A gap in L1 and L3a, closed first (the orchestrator said go)

`POST /api/learn/flow` (ziwei, `at`) returned the layers but not the natal chart the layers belong to, so the browser could not build the palace grid (no iztro in the browser). `ZiweiFlow` gained one
additive field, `natal`: the `astrolabe` of the `ziweiFacts` payload at the birth, unchanged. Files: `packages/core/src/providers/ziwei-flow.ts` (7 lines), tests in `ziwei-flow.test.ts` and
`apps/server/src/learn/routes.test.ts`. The route and the response schema needed no change. A typical 12-item response grows from 77.3 KB to 86.8 KB (+9.5 KB), no extra compute (0.013 ms to serialise). Details: ADR-0097.

## Where it is

| Path | What |
|---|---|
| `apps/web/src/lib/learn/ziwei/` | the stack: state (`lab.svelte.ts`), flow client, unit lists, layer data, slices, arrows, the components, the tests and `test-data.ts` (real providers for the tests) |
| `apps/web/src/routes/learn/ziwei/` | the UNLINKED route (`+page.ts` loads the `learn` and `charts` catalog areas, `+page.svelte` mounts the page); no nav entry, no palace or search entry |
| `apps/web/src/lib/charts/SceneFigure.svelte` | one additive optional `overlay` snippet (the arrows) |
| `apps/web/src/lib/learn/clock-guard.test.ts` | one line: the flow client is the stack's network file |
| `apps/web/src/lib/i18n/{en,zh-CN}/learn.ts`, `zh-TW/learn.ts` | the strings (`learn.zw.*`), one block at the end of each; zh-TW generated |
| `fixtures/charts/golden/m85-ziwei-*` | the goldens: the picture of each of 8 layers (`.light.svg`, four arrows whole), the table text of each (`.table.txt`, with the note on the sub-layers) and the key snapshot (`m85-ziwei-keys.txt`) |
| `e2e/tests/m85-timestack-ziwei.spec.ts` | the browser spec against the real server |
| `docs/adr/0097-ziwei-time-stack.md`, this file | the decisions |

## MUST rows

All eight are done: (1) layer bar with a roving tabindex and Left and Right, the overlay re-rotated through `buildZiweiScene` with the layer in `horoscope[period]`, the table twin equal to the picture (a test per layer); (2) one scrubber per unit from the server's lists, lower lists
inside the unit above, the kit's granularity selector, Left and Right, Page Up and Page Down one list up, play and pause with presets; (3) 四化 arrows in the order 禄 权 科 忌, drawn on in turn, static and numbered under reduced motion, an `aria-hidden` overlay with the table
as text; (4) 流分 and 流秒 from `sliceAt` in the browser, off by default, the note beside the toggle and on the rows, the fall back to 时辰, the clock-only sentence and the "finer than any recorded birth minute" sentence; (5) the live clock with the kit's cadence, grab, Follow now, Pause, Freeze,
hidden tab, announcements, and the request cadence; (6) optional inputs through `planView`, `as_of_tz`, "Options in use", the fragment; (7) A10 as a rule and the key snapshot; (8) en and zh-CN strings, zh-TW generated, `corepack pnpm i18n:zh-tw --check` and the P1 guard green.

## SHOULD and COULD: skipped

- Side-by-side compare of two chosen units (COULD): deferred.
- Tone-coding of the flowing stars (COULD): deferred; they show with their scope character and are not set apart by tone (as the spike said).
- Not this slice: the 八字 stack, relation marks, saved scenes, a real person's chart (L8), lessons (L7).

## What the browser run found (all fixed; each has a test)

- Items kept far from the instant were pruned relative to the instant and asked for again, in a loop (60 requests a pump). Now: pruned only while live, capped, and each instant is asked for at most once.
- The scrubbers vanished while the list of a new parent loaded, so a held Page Up lost its focus. The previous lists stay (`aria-busy`) until the new one arrives.
- With the person's `late_zi_next_day` off, the 子 hour is two spans and two-hour steps skipped one, so the live window had a hole and asked again at once. The window adds the instant an hour after any that reads 22 or 23.
- The year read as `2,030` (the message formatter groups numbers): years are passed as text.
- Pause, Follow now and Freeze did not update the link: the page now tells the lab when the scene's mode changes.
- A name `pick` is refused by the P1 guard (it looks for draw, shuffle, pick, random): the function is `unitHolding`.

## Measured

- **One discrete step** (`m85-timestack-ziwei.spec.ts`, Chromium, CDP 4x CPU throttle, a keyboard step dispatched in each of 120 animation frames, flipping between two held days so every step rebuilds the picture, the table and the arrows; 12 warm-up steps first): frame interval p50 16.7 ms, p95 16.8 ms in the quiet runs and 33.3 ms in some, maximum 16.8 to 33.4 ms, **no frame over 50 ms** and no long task, in seven of eight runs on a machine at load average 5 to 12 (shared with other agents' test runs). Three runs during a heavier load gave p50 33 to 50 ms and 3, 10 and 30 frames over 50 ms with 3 to 34 long tasks (up to 149 ms): the same code on a loaded CPU, not a regression, but the bar is only met when the CPU is not contended. The spec reruns this one test twice before it counts as a failure. The first steps after the page opens, without warm-up, cost one 100 ms frame (the JIT); the spike warmed up as well. The spike's numbers (script 3 to 5 ms a step) are the same order; the real glue was not timed separately.
- **Requests.** Opening at the day step: 1 window of 12 or 13 instants, then `decadal`, `yearly`, `monthly`, `daily` lists, then (if a hand is on the controls) one chunk of the units around the selection: 6 or 7 requests, 0 to the sky route, 0 for a sub-layer. A stepping hand: no request inside the loaded chunk; about one chunk every nine forward steps. Live at the 时辰 step on a fake clock for 3 days: **4 item requests in all** (the first window, then one about every 20 hours), the 时辰 list once a day, none inside a 时辰, none for 流分 or 流秒 (unit test over 4,320 minute ticks; the browser spec runs a day: at most 2 windows and 3 hour lists).
- **Sizes.** The route chunk is 50 KB raw (17.6 KB gzip). The first load of `/` is unchanged within noise (644.6 kB raw, 225.8 kB gzip against 644.1 and 225.7 after L5; other agents' work moves it too). No chunk holds `iztro`, `lunar-typescript` or the Swiss backend (the spec scans every script the page loads). A 12-item flow answer is 86.8 KB with the natal chart.

## Tests

- Web unit and component: 123 in 8 files under `apps/web/src/lib/learn/ziwei` (payload 22, picture 36, arrows 8, axes 4, slices 5, lab 34, page and overlay 11, guard 3), all green. The kit's `clock-guard.test.ts` (the clock, network, storage, engines) is green for the stack's files.
- Core and server: 11 new tests for `natal` (ziwei-flow) and two assertions and one test in the route suite; the existing ones pass unchanged apart from the keys of the shape test.
- Browser: `e2e/tests/m85-timestack-ziwei.spec.ts`, 28 tests in Chromium, all green: no `/api/learn` request until opened; nothing stored; no engine in the bundle; the layer bar; scrubbing each unit, the lower lists inside the unit above, a leap-month year (the 闰月 as two units with their own days), the 童限 group; play, pause, the end of the list, no loop; the extension off by default, on, the note on the control and on the rows, off again; the sub-layers ask nothing; reduced motion by the system and by the lab's switch; live follow; a change of 时辰 announced politely; no 时辰; a different birth; the as-of clock and the options in use; the fragment round trip; the Tab order; axe for each of the eight layers in light, dark, zh-CN, 390 px, forced colours and 200% text; the step burst.
- `corepack pnpm check`: see the end of this file.

## Wording flags for the owner's review (en | zh-CN; zh-TW is machine converted from zh-CN)

All in `apps/web/src/lib/i18n/{en,zh-CN}/learn.ts` under `learn.zw.*`. The P2 lint of core finds nothing in any of the three languages. Not obviously neutral:

| Key | en | zh-CN |
|---|---|---|
| `learn.zw.layer.*` (the glosses are literal) | 大限 (decade), 小限 (age), 流年 (year), 流月 (month), 流日 (day), 流时 (double-hour), 流分 (10-minute slice), 流秒 (50-second slice) | 大限（十年）, 小限（岁）, 流年（年）, 流月（月）, 流日（日）, 流时（时辰）, 流分（10 分钟段）, 流秒（50 秒段） |
| `learn.zw.fine.clockOnly` | These two layers read the civil clock only: no sunrise, sunset or latitude enters, and the true solar time option is not applied to them. | 这两层只读取民用时钟：不涉及日出、日落或纬度，真太阳时选项也不应用于它们。 |
| `learn.zw.fine.finer` | 流秒 is finer than any recorded birth minute. | 流秒比任何记录下来的出生分钟都更细。 |
| `learn.zw.sandbox` | Sandbox: an invented person born in an invented place ({place}). Nothing here is a real person. What is typed here is sent only to this app’s own server, to be calculated, and is stored nowhere. | 沙盒：一个虚构的人，出生在虚构的地方（{place}）。这里没有真实的人。此处输入的内容只发送给本应用自己的服务器用于计算，不保存在任何地方。 |
| `learn.zw.options.fixLeap` | The leap-month option follows the calculation library: it changes the natal chart and the month list, while the 流月 moves at the 16th of a leap month either way. | 闰月选项遵循计算库：它改变本命盘和月份列表，而流月无论如何都在闰月十六日移动。 |
| `learn.zw.unit.childhood` | 童限, age {age}, {ganzhi} | 童限，{age} 岁，{ganzhi} |
| `learn.zw.col.flowing` | Flowing stars (流耀) | 流耀 |
| `learn.zw.table.origin` | (命宫 of the layer) | （本层命宫） |
| `learn.zw.live.note` | The stack opens at day steps and follows the clock from the double-hour step down, until a control is taken hold of. Freeze keeps this moment in the link. | 时间层以“日”为步长打开；从时辰步长起跟随时钟，直到某个控件被操作。“固定此刻”把此刻写入链接。 |
| `learn.zw.asof.viewer`, `learn.zw.asof.birth` | This device’s clock ({zone}) / Clock of the birth zone ({zone}) | 本机时钟（{zone}）/ 出生地时区的时钟（{zone}） |
| `learn.zw.err.BIRTH_TIME_UNKNOWN` | A 紫微 chart needs the birth double-hour. None is guessed. | 紫微命盘需要出生时辰。不做猜测。 |

The 四化 names on the arrows and in the table are the chart catalog's own (`charts.zw.hua.*`, "Hua Lu (A)" and so on), glossed there. The kit's flags still stand ("Double-hour" for 时辰, the extension note).

## Not verified

- No screen reader (VoiceOver, NVDA, TalkBack), no touch device (the native range, the date field and the 44 px targets were checked in Chromium only), no Firefox or WebKit run of the stack.
- The step budget is met on a quiet machine and missed on a loaded one (above); no slow phone.
- The slices on a night with a clock change inside a 时辰 (a limit of the rule, said in the ADR); the 真太阳时 option on the layers (ADR-0091, question 1).
- zh-TW is generated, not reviewed. The Reduce motion switch resets on reload (the kit stores nothing).
- A person with the 真太阳时 option on: the place fields and the `LONGITUDE_REQUIRED` message are written and unit-tested at the lab level, not run in the browser.
- The lab was run against the server's default settings only (`late_zi_next_day` off, school default); another school changes what the server sends, and the differential tests of ADR-0091 cover that, not this page.

## Open items and questions

1. **The three catalog files are not committed.** `apps/web/src/lib/i18n/en/learn.ts`, `zh-CN/learn.ts` and `zh-TW/learn.ts` hold my finished block and the Western lab's uncommitted hunks. Rule 7 of the agent rules forbids committing another agent's unfinished hunks, so whoever commits those three (L5, or the orchestrator's sweep) commits both blocks. Until then the committed L6a web code shows raw keys.
2. **Owner: confirm "birth zone" for the as-of selector.** The plan says "the chart's zone"; the route's default is the owner's configured zone, which the lab cannot show or the learner choose, so the selector offers the viewer's zone and the birth's zone.
3. **Owner: 真太阳时 on the as-of clock** (ADR-0091, question 1, open): 紫微 reads the civil clock, 八字 reads 真太阳时. The slices follow 紫微.
4. **Limiter.** A held Page Up asks for a month list and its items per step (about 450 ms of the bucket): a learner paging fast through months waits for the bucket (the lab shows the wait in words and retries once). If that bites, the numbers of ADR-0094 section 8 are one constant.
5. **The kit's `AxisSlider` keeps its own Page Up and Page Down on the top list** (one unit): the "one list up" rule has nothing above the 大限 list. Said in the keys line.

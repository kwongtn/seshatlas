# M8.5 L8a status: the section shell

Status: DONE (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (3, 4 (c), 7, 8, 10, 11 row L8, 12 "Privacy"). Decisions: [ADR-0099](../adr/0099-learn-section-shell.md).
Builds on ADR-0092 (kit), 0094 (routes), 0095 (Western lab), 0097 (紫微 stack), 0098 (八字 stack), 0078 and 0080 (Beginner mode and the app terms).
`SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were NOT touched. No database change, no server change, no new dependency.
Not started on purpose: L7 (lessons, the sandbox pack file), L8b (the accessibility sweep, which follows), L2b, L3b.

## What exists

| Path | What |
|---|---|
| `apps/web/src/routes/learn/+layout.svelte`, `+layout.ts`, `+page.svelte` | The shared layout (the shell on top, the page below it, built again when the person changes, the person forgotten when the section is left), `loadArea('learn')`, and the `/learn` index |
| `apps/web/src/lib/learn/shell/` | `LearnShell` (paragraph, sandbox person named as fictional, link to People & things and Settings, offline message), `LabSwitcher`, `PersonControls` (the one button, picker dialog, banner, hide switch, way back), `person.svelte.ts` (the store: one no-store GET, memory only), `person.ts` (the record to a birth, the three lab adapters, `shichenOf`), tests and `shell-guard.test.ts` |
| `apps/web/src/lib/learn/sandbox.ts` | The three per-lab sample files in one (the placeholder for L7's sandbox pack file); the old `western/sandbox.ts`, `ziwei/sample.ts`, `bazi/sample.ts` are gone, importers updated |
| `apps/web/src/lib/learn/link.svelte.ts` | Whether the last request to the learners' routes got an answer; the three labs' network files report to it |
| the three labs (`lab.svelte.ts` and pages) | An optional `birth` input; with one they ignore the address's fragment and write `personLoaded` fragments; the Western lab gained `placeKnown` and `zoneClash` |
| `apps/web/src/lib/learn/scene-fragment.ts` | `personLoaded` also drops a fixed instant (the Western lab sits at the birth instant) |
| `apps/web/src/lib/shell/AppShell.svelte`, `routes/settings/+page.svelte` | "Learn" (zh-CN 学习) in the sidebar; Learn button in Settings > More (the phone path). There is no command palette in the app, and search is of readings |
| `apps/web/src/service-worker/index.ts` | One line: a `no-store` request is left alone (see "The finding") |
| `components/Page.svelte`, `Switch.svelte`, `Titled.svelte`, `help/Hint.svelte`, `learn/GranularitySelector.svelte` | Additive optional props: `docTitle`, `helpSubject`, `subject`, `extensionHelp`; `Hint.subject` accepts `undefined` |
| `apps/web/src/lib/i18n/{en,zh-CN}/{learn,help,shell}.ts`, generated `zh-TW/*` | `learn.shell.*`, `learn.west.note.zoneClash`, eight `help.app.learn-*` terms, `nav.learn`, `offline.learn` |
| `e2e/tests/m85-shell.spec.ts` (23), `e2e/tests/m85-privacy.spec.ts` (7) | The browser specs against the real server |
| `e2e/tests/m85-western.spec.ts`, `m85-timestack-*.spec.ts`, `m82-app-help.spec.ts` | One test changed (the lab is now linked), two header comments, four route rows in the density table |
| `docs/adr/0099-learn-section-shell.md`, this file, `docs/TRYING-IT-OUT.md` (item 39) | Docs |

## The finding that shaped the person flow

The service worker keeps a copy of every authenticated `GET /api` answer in Cache Storage. Reading a person's record through the existing endpoint therefore put the birth in Cache Storage, against
plan 12 ("no birth data in ... Cache Storage"). `m85-privacy` fails on that (checked by changing `cache: 'no-store'` to `'default'` in `person.svelte.ts` and running it: the copy is
`seshatlas-api-v1 .../api/entities/<id>?limit=1`). Fixed with a client that marks its requests `no-store` and one line in the worker that leaves a `no-store` request alone. A second find: with a person loaded the Western
lab sits AT the birth instant, so the kit's `encodeScene(state, {personLoaded})`, which dropped the controls and the zone, still wrote `at=<birth ms>`; it now drops a fixed instant too.

## Privacy results (plan 12; `m85-privacy.spec.ts`, 7 tests, all pass)

- After loading a person and using the three labs (a held slider, Freeze, the switcher): no part of the birth (date, the same instant in UTC, clock time, coordinates, place, the epoch ms) in the address or fragment of any lab, in
  `localStorage`, `sessionStorage`, cookies, IndexedDB (the same databases as before), Cache Storage (no copy of the person's record or of a learn route), or the server log (read the way the L1 test does: paths, never the
  birth or the name). A control in the same test: an ordinary read of the same record IS kept by the worker, so the check can see a copy when there is one.
- The birth travels only in the POST bodies of `/api/learn/flow` (seen to carry it) and `/api/learn/sky-window`; no request URL has it. The name appears in the picker's `GET /api/entity-suggestions?q=` (the app's ordinary name
  search, kept by the worker like everywhere else in the app); that is a name, not birth data, and the test says so.
- Every non-GET request of a full flow is one of the two calculation routes; none is an LLM, export, bundle, composer, MCP, backup or entity write; the person's record is equal field for field before and after
  (`updated_at` included) and its "what has left the system" is empty.
- A reload, a second tab, leaving the section by the sidebar, and back/forward all show the sandbox person; "Back to the sandbox person" drops the birth from the labs too (the date field is the sample's again).
- "Hide the name": no text node (hidden ones included), no attribute and not the tab title holds the name, in each lab; the banner says "the loaded person"; turning it off returns the name.
- The banner (a `role="status"` region) is on screen through every lab, a held slider, the hide switch, a phone width, until the way back. A link that carries a birth is not read as one while a person is loaded.

## The tests

- Web (`apps/web`, vitest): new `shell/person.test.ts` (19), `person.svelte.test.ts` (9), `PersonControls.svelte.test.ts` (10), `LearnShell.svelte.test.ts` (6), `shell-guard.test.ts` (5); additions to the three labs' `lab.test.ts`
  (Western 10, 紫微 4, 八字 3) and `scene-fragment.test.ts` (1 extended); the kit's `clock-guard.test.ts` lists the shell's one GET and the two tests that prove it keeps nothing. Whole web suite: see the end of this file.
- `e2e/tests/m85-shell.spec.ts` (23): the navigation and the index; the paragraph and the other places; every lab by keyboard from the switcher; the phone path; 学习 in Chinese; a closed section asks nothing (ten ordinary routes, no
  `/api/learn`, no learn words fetched) and the index asks nothing; the offline message in the Western lab (route blocked, last chart readable, cleared by Try again) and in the two stacks; deep links with a fragment into each lab; the
  person flow (button, banner, lab opens on 2000-08-16 04:00, the stacks' birth forms, hide, back); a date only, an approximate time, no place, no gender; a record with no birth; leaving the section; Beginner mode off over the four routes and
  the person flow (no (i), no help chunk, no `/api/guides`); Beginner mode on: the density budget at 1280 and 390 px, every (i) opens and Esc closes it in English and Chinese, the (i) takes no focus from a slider, axe with an (i) open;
  axe on the index, the open picker and a lab with the banner in light, dark, Chinese and 390 px (no sideways scrolling).
- `m82-app-help.spec.ts` now counts the four learn routes with the rest of the app (the density budget, every (i) opens, zh-CN and zh-TW).
- Re-run at the end, Chromium, against the real server: `m85-western`, `m85-timestack-ziwei`, `m85-timestack-bazi`, `m85-ghost`, `m85-learn-controls`, `m85-shell` and `m85-privacy` in one run: 155 passed and 1 failed (the bazi test of the
  time-of-day note under "Not verified"); `m85-perf` alone with one worker: 4 passed (median 59.9 fps as before); `m85-privacy` again after its last edit: 7 passed; `m80-beginner-hint`, `m81-guides` and `m82-app-help` (with the four new rows): passed.

## Follow-ups queued by the labs' agents

| | Verdict | Why |
|---|---|---|
| (a) The Western readout as a second tab at 390 px | **Skipped** | The wheel's "Skip to the table" link, the `aria-describedby` of the figure and thirty-odd e2e assertions at 390 px (axe dark 390, 200% text, the Tab order) all assume the tables are in the page; hiding them behind a tab needs the link retargeted and those specs reread. It is a layout decision for L8b's sweep, which will see the phone page whole. It needs: a `Tabs` panel below 40rem, the skip link opening the readout tab, and the m85-western phone tests updated |
| (b) A note when the browser's tz data and the server's `offsets` disagree | **Done** | The exact request carries the place's zone; one note with both offsets when the server's exact answer for the instant on screen differs from `Intl` (`zoneClash`, tested with an answer that disagrees, one that agrees, another zone, and a what-if offset). No new request |
| (c) The window response carries the active Western pack's aspects, orbs and names | **Skipped** | More than half a day. It needs a request flag so that existing responses keep their bytes (the cache key, the schema in `packages/core/src/api/views/learn.ts`, the route in `apps/server/src/learn`), a serialisation of the pack's bodies, aspects, orbs and per-language names, the lab reading them instead of `DEFAULT_WESTERN_DATA` in `lab.svelte.ts`, `sky.ts` and `readout.ts`, tests on both sides, and the L5 notes ("the lab reads aspects from the built-in data") removed. The lab still says so when the pack is not the built-in one |

## Wording flags for the owner's review (en | zh-CN; zh-TW is machine converted)

Strings that are not obviously neutral. The catalog's P2 lint (core `p2Findings`) finds nothing in any of the three languages; it refuses the second person in the `learn` area, hence "this device" and "this app's own server".

| Key | en | zh-CN |
|---|---|---|
| `nav.learn` | Learn | 学习 |
| `learn.shell.intro` | A sandbox for moving values and watching a chart change. Nothing here is saved, and nothing leaves this device except the calculations that this app's own server does. It explains how a chart is worked out. It never says what anything means. | 这一部分是一个沙盒，用来改动数值、观察星盘变化。这里做的一切都不保存；除了本应用自己的服务器所做的计算，没有任何内容离开本设备。它只讲解星盘是怎样算出来的，从不说明任何结果意味着什么。 |
| `learn.shell.sample` | The sandbox starts from a fictional person and an invented place, called Sampleton. Nobody real. | 沙盒从一位虚构的人物和一个虚构的地点（Sampleton）出发，与任何真实的人无关。 |
| `learn.shell.person.banner` | Showing the birth data of {name}, read from the records. It is held in this tab's memory only: not saved, not in the address, and sent only to this app's own server to be calculated. | 正在显示{name}的出生数据，读自已有的记录。它只保存在本标签页的内存中：不保存，不在网址里，只发往本应用自己的服务器用于计算。 |
| `learn.shell.person.hidden` | the loaded person | 已载入的人物 |
| `learn.shell.person.note.*` | No birth time is recorded. The labs show what the date alone allows and guess nothing. / No gender of female or male is recorded: the 紫微 and 八字 charts need one, and none is guessed. / The recorded gender is not female or male, which are the only two the 紫微 and 八字 calculations read. None is guessed. | 没有记录出生时间。实验室只显示仅凭日期能算出的内容，不做猜测。/ 没有记录女或男的性别：紫微和八字命盘需要它，这里不做猜测。 / 记录的性别不是女或男，而紫微和八字的计算只读这两种。这里不做猜测。 |
| `offline.learn` (in the eager shell area) | This section needs your server: the charts are calculated there. The last chart stays readable. | 这一部分需要你的服务器：星盘在那里计算。上一张星盘仍可阅读。 |
| `learn.west.note.zoneClash` | The browser and the server disagree about the UTC offset of {zone} at this moment: the browser says {browser}, the server says {server}. The instant above was worked out with the browser's offset; the sky is the server's for that instant. | 浏览器与服务器对{zone}此刻的 UTC 偏移看法不一致：浏览器是{browser}，服务器是{server}。上方的时刻按浏览器的偏移算出；天空是服务器针对该时刻算出的。 |
| `help.app.learn-*` (8 terms, titles) | Sandbox; Following the clock; Ghost chart; Interpolated and exact numbers; What-if UTC offset; Layers (大限 to 流时); Layers (大运 to 流时); 流分 and 流秒 | 沙盒；跟随时钟；幽灵层；插值与精确数字；假设的 UTC 偏移；层（大限至流时）；层（大运至流时）；流分与流秒 |
| `help.app.learn-settle.body` | ... the difference is under a thousandth of a degree for bodies and under two thousandths for the angles and house cusps. | ... 天体的差异小于千分之一度，轴点和宫头小于千分之二度。 |
| `help.app.learn-bazi-layers.body` | ... Its 十神 names how its stem relates to the day master. A 节 month is not 30 days and the year turns at 立春 ... | 它的十神说明它的天干与日主之间的关系。按节划分的月份不是 30 天，年在立春更替 ... |

The brief's ids (`learn:ghost`, `ziwei-layer:流月` ...) are guide-pack ids; an app term is `app:<slug>` (ADR-0080), and one term per stack's layer bar keeps the count down. `docs/WORDING-REVIEW.md` was not edited.

## Not verified

- No screen reader (VoiceOver, NVDA, TalkBack) and no touch device: the banner is a status region, the picker a modal dialog, the switcher plain links, the (i) a toggletip; all checked by attribute, axe and the keyboard in Chromium, none by listening.
  The order (the shell above the lab's `h1`) is for L8b.
- Chromium only; no Firefox, no WebKit. The service-worker rule (`request.cache === 'no-store'`) is Chromium's behaviour in the e2e; Safari and Firefox should expose `Request.cache` in a service worker too, but that was not run.
- The 紫微 and 八字 stacks with a person were run for the sample-like birth (2000-08-16, Kuala Lumpur) and one in 1987; births before 1901 or after 2100 are `dateOk`'s refusal in the stacks and the Western lab's clamp (not run with a stored record).
- A stored birth with a time zone that has repeated or skipped clock times at the birth moment: the Western lab reads it by the app's `compatible` rule and says so (`clockIssue`), the stacks send the stored clock time and the server applies the same rule; not run.
- `m85-timestack-bazi.spec.ts` "nothing is stored" clicks **Increase 流时** on a live scene. Between 23:00 and 24:00 in Kuala Lumpur (the suite's zone) the current 时辰 is the last of the day, the button is disabled and the test
  times out; it passed earlier and passes at any other hour. It is L6b's test and a time-of-day dependence, not caused by this slice (it failed at 23:0x here, with the button `aria-disabled`).
- `m85-perf.spec.ts` passed (4 of 4, run alone with one worker), but the 4x throttle is CDP's simulation, the machine was shared, and the bar still has no margin (the L5 note); the shell above the lab adds a few nodes and no frame cost that was seen.
- zh-TW is generated from zh-CN and was not read by a person.

## Open questions

1. **Sampleton** names two invented places (the Western lab: 49 N 12 E, Berlin; the stacks: 30 N 120 E, Shanghai). Merge them (this changes the stacks' sample chart and their goldens), or leave it?
2. **The tab title carries the person's name** (unless hidden) and so does browser history on the device. Hide by default, or keep the owner's one switch?
3. **Rebuilding the labs** when a person is loaded or dropped resets their state (live, the default layer). Keep the layer and the step across the change?
4. **`GET /api/entities/:id`** computes the person's derived charts on the server as a side effect of reading the birth (the existing behaviour of the person's page). A lighter read of the birth alone would be a new endpoint; wanted?
5. **A place name without coordinates** (the record has "Kuala Lumpur" but no lat/lon) leaves the Western lab planets-only. Should the shell offer to type the coordinates for this page only (the lab's own sliders are off in that case)?

## Numbers

- Root `corepack pnpm check` (2026-11-10, with the three commits of this slice in the tree): the schemas, the P1 guard, the SQL-portability guard, Biome over the repository, `i18n:zh-tw --check` and every typecheck passed; the tests:
  366 files passed, 1 failed, 1 skipped; 6,339 tests passed, 4 skipped, 1 failed. The one failure is `apps/web/src/routes/readings/[id]/export/composer.test.ts` ("starts from the standard template"), a `findByText` that timed
  out while the whole repository ran at once; it passes alone in 8 s (13 of 13).
- The web package alone, before the last additions: 152 files, 1,885 tests; this slice added 5 test files (49 tests) in `lib/learn/shell/` and 17 tests to the labs' existing test files (the kit's fragment test has one extended).
- The shell adds no bundle weight to the first load beyond one sentence (`offline.learn`), the sidebar item and the service worker's line; the `learn` and `help` areas, the layout and the labs are lazy chunks.

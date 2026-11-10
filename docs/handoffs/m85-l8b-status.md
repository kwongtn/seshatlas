# M8.5 L8b status: the accessibility, motion and performance sweep of the Learn section

Status: DONE (2026-11-11). Plan: `docs/ideas/m8-5-learners-section.md` (7, 11 row L8, 12). Decisions: [ADR-0100](../adr/0100-learn-a11y-sweep.md). The manual part: [m85-screen-reader-checklist](m85-screen-reader-checklist.md).
Builds on ADR-0087 and 0088 (the M8 sweep this repeats), 0092 (kit), 0095 (Western lab), 0097 and 0098 (the stacks), 0099 (shell).
`SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were NOT touched. No new dependency, no server or core change, no new feature, no new string except four (the skip link and the three tab words).

## Findings (blocker = a person cannot use it; serious = a WCAG 2.2 AA failure or a wrong announcement; minor = polish, a question, or a recorded exemption)

| # | Severity | Finding | State |
|---|---|---|---|
| 1 | serious | Forced colours, axe `color-contrast`: the pressed `1×` zoom Button of every `SceneFigure` and the sidebar's "New reading". Chromium paints the system colours but reports the author's `-webkit-text-fill-color` | **Fixed** at the token, `--c-on-accent: ButtonText` under `forced-colors: active` (`styles/tokens.css`, one hunk). Test fails without it (checked). The `color-contrast` exemptions of the Western lab, the two stacks and the Backgrounds spec are gone |
| 2 | serious | A stop in the Western lab made the page scroll sideways (603 px wide in a 390 px window) while cells were marked (they stay under reduced motion): the hidden "(changed)" is absolutely positioned and its box was the page | **Fixed**: `.cell.changed { position: relative }` (`ReadoutTables.svelte`). Test fails without it (checked) |
| 3 | serious | axe `list` in the "Notes" of all three labs: `<li role="status">` | **Fixed**: the role is on a `span` inside a plain `li` |
| 4 | plan (queued by L5 and L8a) | The Western readout as the second tab at 390 px | **Done**: `ViewTabs.svelte` and the page, below 40rem; the skip link opens it; desktop unchanged. Decision 2 |
| 5 | minor | Play-speed choices 32 px tall (the kit's rule is 44; 24 is the floor) | **Fixed**: `Segmented size="lg"` (additive prop and rule in the shared component) |
| 6 | minor | The shell sits above the one h1 on every page | **Decided and fixed**: one h1, three named landmarks, a first Tab stop "Skip to the page heading" that puts the focus on the h1. Decision 1 |
| 7 | serious (a test) | `m85-timestack-bazi` "nothing is stored" fails from 23:00 to 24:00 in Kuala Lumpur (Increase 流时 is disabled in the last 时辰) | **Fixed**: every learn spec starts its page clock at one instant (`e2e/harness/m85-clock.ts`). Passes at 23:25 here. No other real-clock reader found (grep of all `m85-*.spec.ts`) |
| 8 | minor, **left** | The chart's mark tooltip (`SceneFigure`, M7) cannot be rested on (`pointer-events: none`; 1.4.13 "hoverable"). It goes with Esc and with the focus, repeats the mark's name, holds no control | Left: a shared M7 component, outside this section |
| 9 | minor, **left**, a question | Pause is below the birth form in the 紫微 and 八字 labs: 987 and 1,104 px down at 1280 px, 1,561 and 1,609 px at 390 px (Western: 730 and 1,028). It is visible, reachable, uncovered in every state; it is not in the first window | Left; open question 1 |
| 10 | minor | `m85-backgrounds` (the Backgrounds spec) had a forced-colours `color-contrast` exemption, with the same cause as finding 1 | **Removed**; its four modes pass without it |
| 11 | minor, **left** | The held-key frame test of the Western wheel is below its bar today (see Numbers); it was at 59.9 in L8a | Not changed by this slice (A/B run); no bar weakened; open question 2 |
| 12 | minor, **left** | The chart's mark tooltips are not announced to a reader (they are `aria-hidden` on purpose; the mark's name carries the words) | Left, by design |
| 13 | minor, **left** | `zh-TW` strings are machine-converted from zh-CN and were read by nobody | Left (as before) |

Test-side exemptions, each with its reason in the code (ADR-0100 decision 5): the 1 px skip links in the 200% clip test; a mark under another mark's hit rectangle in the focus test; Han terms under six characters in the language-of-parts test;
`target-size` run without controls the app's own fixed bar covers at a phone's scroll position.

## What was added

| Path | What |
|---|---|
| `e2e/tests/m85-a11y.spec.ts` | The matrix (12 modes x the states of four routes, 60 tests) and the checks axe cannot make (headings and landmarks, the skip link, focus under the bar, targets, drags, text spacing, 1.4.13, names and roles, 3.1.2, forced colours, reflow with marked cells), the person flow, Beginner mode with every (i) open, offline |
| `e2e/tests/m85-motion.spec.ts` | Reduced motion both ways, flash safety, Pause, the live region |
| `e2e/harness/m85-learn.ts`, `m85-clock.ts` | The modes and routes; the starting instant of the clock |
| `apps/web/src/lib/learn/western/ViewTabs.svelte`, `WesternLabPage.svelte`, `ReadoutTables.svelte` | The phone tabs; the box of the marked cell |
| `shell/LearnShell.svelte` | The skip link |
| Shared, small and additive: `styles/tokens.css` (one media block), `components/Segmented.svelte` (`size="lg"`) | See findings 1 and 5 |
| `learn-catalog.test.ts` | One test: no value word and no prediction in any string of the section (the `learn` area, the eight `help.app.learn-*` terms, `nav.learn`, `offline.learn`), in en, zh-CN and zh-TW |
| `i18n/{en,zh-CN}/learn.ts`, generated zh-TW | `learn.shell.skip`, `learn.west.tabs.label`, `.chart`, `.readout` |
| The older `m85-*` specs | `beforeEach` that starts the clock; the forced-colours exemptions removed; `a.skip` in the clip filter; the Western 200% and 390 px tests read both tabs |
| `docs/adr/0100-learn-a11y-sweep.md`, this file, `m85-screen-reader-checklist.md` | Docs |

## Numbers

### Tests

- Root `corepack pnpm check` (2026-11-11, with every app change of this slice in the tree): the schemas, the P1 guard, the SQL-portability guard, Biome over the repository, `i18n:zh-tw --check` and every typecheck passed;
  367 test files passed and 1 skipped; **6,341 tests passed, 4 skipped, 0 failed**. New unit test: `learn-catalog.test.ts` "no string of the whole section contains a value word or a prediction" (en, zh-CN, zh-TW; the `learn` area, the
  eight `help.app.learn-*` terms, `nav.learn`, `offline.learn`).
- Browser (Chromium, real server), one run of the 18 files below with one retry, load average 11 to 14: **387 passed, 3 flaky (passed on the retry), 2 failed, 4 skipped** (the skips are `m61-a11y`'s own). The two failures are the
  stacks' frame-budget bursts, which are timing tests: run alone (one worker, three times each) they pass, see below. The three flaky ones were `m85-privacy` twice (fixed, see "Tests changed") and one matrix test
  (`every state: en dark 1280 > the Western lab`; 20 of 20 pass at three workers).

| File | Passed | Note |
|---|---|---|
| `m85-a11y` | 119 | new: 60 matrix tests (12 modes x 5), 3 reflow with marked cells, 2 forced-colours contrast, 8 focus under the bar, 8 targets, 3 drags, 9 text spacing, 5 names/roles, 2 for 1.4.13, 4 for 3.1.2, 8 headings and skip link, 3 person flow, 2 Beginner mode, 2 offline |
| `m85-motion` | 33 | new |
| `m85-western` 33, `m85-timestack-ziwei` 27 (+1 timing), `m85-timestack-bazi` 28 (+1 timing), `m85-shell` 23, `m85-privacy` 7, `m85-ghost` 13, `m85-learn-controls` 23, `m85-backgrounds` 19 | | |
| `m71`, `m73`, `m75`, `m76b`, `m7r`, `m61-a11y`, `m80`, `m82` | 9, 2, 9, 3, 5, 16 (+4 skipped), 16, 5 | the M7 chart specs and the Beginner-mode specs that count the learn routes |

### Performance (plan 12; `m85-perf`, alone, one worker, 4x CPU through CDP, 120 frames)

The machine was shared with other sessions (load average 3 to 7 during these runs, 11 to 14 during the full browser run), and the bar of the plan was **not met by the Western wheel today, by the code before this slice and by the code after it alike**.

| Run | Held key, ghost drawn | Held key, ghost off | Date hold (bar here: 25 fps, worst frame 50.2) | 1x, for the record |
|---|---|---|---|---|
| After this slice, `m85-perf` alone, 2 repeats | median 43.5 fps in 4 of 4 attempts (worst frame 41 to 86 ms) | 45.5, 50 and 52.6 | 35.7 to 38.5 fps (worst 44 to 66 ms; 2 of 5 attempts over 50.2) | 62.5 fps, worst 33 to 34 ms |
| Back to back, ghost drawn, 5 attempts each: code before this slice | median 47.6 fps (range 40 to 50) | | | |
| Same, code after this slice | median 47.6 fps (range 45.5 to 52.6) | | | |

Requests in those runs: a held key 0 windows and 0 exact requests, never more than 1 in flight; the date hold 2 windows, 0 exact, 1 in flight. So the wheel had no margin in L5 and has none; L8a recorded 59.9 fps on a quieter day.
An A/B showed the first form of the marked-cell fix (every cell positioned) at about 2 ms more per frame; only the marked cells are positioned now, and the back-to-back medians are equal. **No bar was weakened.** What is certain is that this slice did not
move the number beyond what the machine's state does; what is not certain is the number on a quiet machine (open question 2).

The discrete-step bursts of the stacks (a step per frame, 120 frames, 4x CPU, `frame budget` tests), alone, one worker, 3 runs each, all pass: 八字 p50 17 ms, p95 18 to 19, max 22 to 25, 0 frames over 50 ms; 紫微 p50 16 to 17 ms, p95 19 to 22, max 25 to 32,
0 over 50 ms; no long task, no request. In the full parallel run (load 11 to 14) both failed with 4 and 5 frames over 50 ms.

### Tests changed (each with its reason)

- Every learn spec starts its page clock at one instant (`e2e/harness/m85-clock.ts`); a test that installs its own clock is left alone (read from the spec's source: an early install changes how a stepping test's `pauseAt` plays out).
- `m85-timestack-bazi` "every unit steps": it pressed a key on a frozen clock and waited for a frame loop that does not run on a frozen clock; it failed about one run in ten, with or without this slice (checked: 1 of 10 with the harness line removed). It now runs the clock 500 ms after the key (16 of 16 pass).
- `m85-privacy` (two tests): "network idle" is already true after an in-app move to another lab, so the tests read the request list and the server log before the lab's request was made. They wait for the request now (42 of 42 pass at two workers).
- The forced-colours `color-contrast` exemptions of the Western lab, both stacks and the Backgrounds spec are removed. The 1 px clip filter reads `a.skip`. The Western 200% text and axe tests read both tabs of the phone layout.


## Not verified

- **No screen reader** (VoiceOver, NVDA, TalkBack, JAWS): everything is by attribute, by axe and by the keyboard in Chromium. The announcements are checked as DOM text arriving in the live region, not as speech.
- **No touch device.** Touch targets are measured (44 px), the range thumb at 4-minute resolution is not tried with a finger, nor are the OS reduce-motion settings (the test emulates the media query).
- **Chromium only.** No Firefox, no WebKit (a WebKit project exists in the config and was not run). `light-dark()`, `:has()` and the `popover` attribute are assumed from the browsers' tables.
- **Page zoom** is emulated by a 640 px window (200% of 1280) and by 320 px (400%), and text size by a root font size of 200%; the browser's own zoom was not driven.
- **Forced colours** is the media query as Chromium emulates it, not Windows High Contrast.
- The `zh-TW` words were not read by a person, and the Chinese terms were not heard with a Chinese voice.
- The wheel's frame bar was not met on the day (finding 11); the machine was shared.

## Open questions

1. **Pause in the 紫微 and 八字 labs** is below the birth form. Keep it, move the clock block above the form (it changes the Tab order of two labs and some tests), or add a sticky bar (a new control; it costs height on a 320 px window)?
2. **The Western wheel's frame bar** (median 50 fps at 4x CPU) is missed on a busy machine by the old code and the new alike (47.6 fps both). Is the bar to be kept as the plan's, or measured on a stated quiet machine?
3. **The chart's mark tooltip** (M7, every figure) is not hoverable. Make it so (a small change in `SceneFigure`, with a test), or leave it?

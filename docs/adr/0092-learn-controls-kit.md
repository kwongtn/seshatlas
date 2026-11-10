# ADR-0092: The learners' controls kit (`apps/web/src/lib/learn`, M8.5 L4)

Status: accepted, 2026-11-10. Slice L4 of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 5.3, 5.5, 6.4, 6.5, 7, 11 row L4, 12). It builds on
[ADR-0089](0089-learners-spike-and-budgets.md) (budgets), the lazy catalog areas of [ADR-0078](0078-beginner-mode-switch-and-hint.md) and [ADR-0081](0081-guides-in-the-web.md). `SPEC.md`, `README.md`
and `docs/IMPLEMENTATION.md` were not touched. The M7 amendments A1-A10 are undecided; nothing here depends on them. Handoff with the public API:
[m85-l4-status](../handoffs/m85-l4-status.md).

## What was built

Reusable blocks, no route, no nav entry, no server change, no new dependency, nothing a user can reach. All in `apps/web/src/lib/learn/`:

| Part | File | Notes |
|---|---|---|
| Clock service | `clock.ts` | `Clock { now(), after(ms, fn) }`. `realClock` is the only reader of `Date.now` in the folder. `viewerZone()` reads `Intl` once |
| Scene time | `scene-time.svelte.ts` | The live-follow state machine (plan 5.5) |
| Granularity | `granularity.ts`, `GranularitySelector.svelte` | Plan 5.3 as code; the units, the extension toggle and its note |
| Axis control | `AxisSlider.svelte`, `axis-format.ts` | Native range + typed twin + step buttons + play |
| Settle, announcer, live region | `settle.ts`, `announcer.svelte.ts`, `LiveRegion.svelte`, `ClockReadout.svelte`, `LiveControls.svelte` | One polite message per settle; at most one per 60 s for live ticks |
| Motion | `motion.svelte.ts`, `tween.ts`, `frame-loop.ts`, `ReduceMotionSwitch.svelte` | System setting plus the lab's switch; pure tweens; one rAF loop |
| URL state | `scene-fragment.ts` | `#s=1&...`, versioned, validated |
| Strings | `i18n/{en,zh-CN}/learn.ts`, generated `zh-TW/learn.ts` | A lazy `learn` area, like `help` and `guides` |
| Real-browser harness | `harness/` | Test-only page and its Vite config; see below |

## Decisions

**1. One clock, and a guard.** Every module that needs the time takes a `Clock`. `clock-guard.test.ts` scans the whole folder (tests and the harness included) and fails on
`Date.now`, `new Date`, `Date()` or `performance.now` anywhere but `clock.ts`. The same test fails on a network call, a geolocation call, `{@html}`, browser storage, a chart
engine or the ephemeris, and on a runtime import from `@seshatlas/core` (type-only is allowed). `corepack pnpm guard` (P1) stays green: the folder has no randomness. The kit does
no calendar arithmetic: a scene time is an instant (epoch ms); the lab formats it in the zone it chose. The viewer's zone is read once (memoised) only to pick a default.

**2. Live follow is a small state machine, not a timer loop.** `SceneTime` has `mode` (`live | manual | paused`) and a cadence from the finest active layer (`second` for the
50-second slice, `minute` for 时辰, the 10-minute slice or a shown time of day, none for a date alone). It arms ONE timer, due at the next boundary computed from the
clock's own reading (`(floor(now / period) + 1) * period`), and arms again from the clock after each tick, so a slow handler never shifts the boundaries. A timer that fires
a hair early (jitter against a wall clock that is not the timer's scale; tolerance `min(1 s, period / 2)`) waits the rest without a tick. A timer that fires outside that
tolerance, early (the clock was set back) or late (the machine slept), gives ONE `resync` tick at the clock's value and re-arms: no replay. A hidden tab cancels the timer;
the return gives one `return` tick. `grab()` (any time control), `set()`, `pause()`, `followNow()`, `freeze()` and `configure()` wrap their bodies in `untrack`, because a lab
calls them from `$effect`s and the controller reads the value it writes (found by the first real-browser run as `effect_update_depth_exceeded`; a test pins it).

**3. Granularity is data.** `planView(view, known, extension)` returns the controls and units of a view with, for each one that is off, the catalog key of its reason, and
`blocked` with `BIRTH_TIME_UNKNOWN` for a 紫微 view without a 时辰 (a 时辰 counts as known when a birth time is). The views are the rows of plan 5.3 plus one the table implies
(`bazi-flow`: 流年/流月/流日/流时 pillars, ladder to 时辰, the slices listed off with the reason that 八字 stops at the hour pillar). `ziwei-fine` with the toggle off is
`ziwei-hour`: the slices simply do not exist until the toggle is on. A natal view has no ladder. The test checks all 64 subsets of the six facts for every view against an
independent table.

**4. Dragging is never required.** `AxisSlider` is a native `<input type="range">` (keyboard, touch, forced colours, screen readers for free) with: a typed twin (`text` with
`inputmode`, or native `date` and `time`; a value outside the range or unreadable is refused in words and nothing moves), minus and plus buttons (`aria-disabled`, so focus is
not lost at the end of the range), an optional play button (text label Play/Pause, stops by itself at the end), Arrow = one unit, Page Up/Page Down = the next larger unit,
Home/End = the ends, the handler consuming the keys so the browser's 10% jump never runs, `aria-label` from the catalog with unit and bounds, `aria-valuetext` from a formatter
prop, visible key help (or the lab's own, by `describedby`), ticks in a `<datalist>`. Every control is 44 px or more.

**5. Settle and announce.** `createSettle` (250 ms, injectable timers) calls back once after the quiet period. `Announcer.settled` is one message per settle. `Announcer.live`
returns false for a 10-minute or 50-second slice and for the Western `minute`, and inside 60 s of the last live message; `read` is the on-demand hook. The clock readout is
`role="timer"`, `aria-live="off"`, and says its state in words.

**6. Reduced motion.** `Motion.reduced = lab ?? system`: the lab's switch, once touched, wins in either direction. `makeTween` returns the target at once when reduced.
`createFrameLoop` runs only while `step` returns true, stops at rest, drops its frame while the tab is hidden and resumes on return without handing the step the hidden time.

**7. The fragment.** `#s=1&lab=..&mode=..&live=1|at=<ms>&u=..&x=1&zone=..&layer=..&lesson=..&step=..&c.<id>=<number>`, in the fragment and never the query. Version 1
only; anything else, a fragment over 1024 characters, a lab that is not an id, or an unreadable pair is ignored (`undefined` or the pair dropped; never an exception).
Control ids are `^[A-Za-z][A-Za-z0-9]{0,23}$` (so `__proto__` cannot be one), at most 24 of them, finite numbers, optionally against the lab's bounds; the instant must lie in
years 1000-3001; the zone must be one the platform knows. A lesson never opens live. Live is the flag `live=1` (the recipient's now); manual writes the instant;
`freezeScene` converts. `SceneState` has no field for a person's birth data, `encodeScene` copies only known fields, and `personLoaded` writes no control and no zone.
`createFragmentWriter` skips an unchanged fragment, so a ticking live scene writes the URL once.

**8. The harness, and the proof it is absent from production.** axe, the 44 px targets, forced colours, 200% text, the real keyboard and Playwright's fake clock need a real
browser, and the kit has no route. `harness/` is a page that mounts every component, with its own Vite config (not the SvelteKit one). `e2e/tests/m85-learn-controls.spec.ts`
builds it into a temp folder, serves it on a loopback port, and its first test scans the production build (`apps/web/build`) for the harness marker text, its page title and any
file name containing "harness". `clock-guard.test.ts` adds that no source outside `harness/` refers to it. Nothing imports the harness, so a production build cannot hold it.

**9. Strings.** A lazy `learn` area (en, zh-CN; zh-TW generated and kept out of the zh-TW locale group like `help` and `guides`, and loaded with the area). Every string is
mechanics only; a test runs the P2 lint of `@seshatlas/core` (`p2Findings`) over all three languages and expects no finding. The note on the finer layers is the plan's wording.

## Consequences and limits

- **No screen reader and no touch device were available.** What is verified: the accessible names, descriptions and roles in jsdom and Chromium (axe WCAG 2.2 AA, light and
  dark, English and Chinese, 390 px, forced colours, 200% text), keyboard behaviour in Chromium, and the live-region and `role="timer"` semantics by attribute. How VoiceOver,
  NVDA and TalkBack speak a native range with `aria-valuetext`, and the native date and time pickers on a phone, are not verified; the manual checklist stays with L8.
- The native range follows the writing direction: in a right-to-left page Arrow keys would still increase to the right. The app has no RTL locale; the kit does not handle one.
- `aria-valuetext` on a native range is spoken on change; the quality of the sentence is the lab's (the `valueText` prop).
- The zone shape check in the fragment uses `Intl.DateTimeFormat`; a platform with an older tz database may refuse a newer zone name.
- Datalist ticks are drawn by Chromium and Safari but not by Firefox; the typed twin and the buttons cover that.
- Nothing is persisted: the kit uses no browser storage. The Reduce motion switch resets on reload; L8 decides whether to remember it.

## Alternatives not taken

- **A component per unit scrubber with `role="slider"`.** The plan says native range for linear controls; the dial remains the only custom slider.
- **An animation or state library.** Svelte runes, CSS and a 60-line frame loop are enough (plan 6.4).
- **`setInterval` for the live tick.** It drifts and cannot be re-synced after a sleep; boundaries computed from the clock do both.
- **Adding the harness as a development route** (like `/design`). The brief forbids a route, and the e2e suite serves the production build, where `/design` does not exist.

# M8.5 L4 status: the controls kit

Status: DONE (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (5.3, 5.5, 6.4, 6.5, 7, 11 row L4, 12). ADR: [0092](../adr/0092-learn-controls-kit.md).
Everything is in `apps/web/src/lib/learn/` plus the lazy `learn` i18n area. **Nothing is reachable by a user**: no route, no nav entry, no server change.
`SPEC.md`, `README.md` and `docs/IMPLEMENTATION.md` were not touched. The M7 amendments A1-A10 are undecided and nothing here depends on them.

## Public API (import from `apps/web/src/lib/learn/index.ts`)

Time and clock
- `Clock { now(): number; after(ms, fn): cancel }`, `realClock` (the ONLY reader of `Date.now`, `new Date` and `performance.now` in the folder, checked by
  `clock-guard.test.ts`), `viewerZone()` (the viewer's IANA zone from `Intl`, read for a default, never for arithmetic).
- `FakeClock` (`fake-clock.ts`, test helper): `advance(ms)` runs due timers in order; `setWall(ms)` sets the wall clock only (a clock set backward); `suspend(ms)` moves the wall clock
  while the machine "sleeps"; `pending`, `nextIn`, `calls`.
- `SceneTime` (`scene-time.svelte.ts`): `new SceneTime({ clock, layers: { unit, timeOfDay }, onTick, visibility?, mode?, value? })`. Reactive `value` (epoch ms), `mode`
  (`'live' | 'manual' | 'paused'`), `cadence`, `ticking`. Methods: `grab()` (call from ANY time control), `set(ms)` (grab and apply), `followNow()`, `pause()`,
  `freeze(): number` (live becomes manual at the instant; write it with `freezeScene`), `configure(layers)` (a unit or time-of-day change), `destroy()`.
  `onTick({ value, previous, reason })`: `reason` is `tick | resync | return | follow | configure`.
- `Announcer` (`announcer.svelte.ts`): `settled(text)` (one per settle), `live(changed, text)` (returns false for a slice, `'minute'`, or inside 60 s), `read(text)`.
  `changed` is the finest layer whose value changed at the tick: pass `'minute'` for the Western clock.
- `createSettle(clock, cb, quietMs = 250)`: `change(v)`, `cancel()`, `flush()`, `waiting`.
- `createFrameLoop(step(dt, ts) => boolean, host?, visibility?)`: `wake()`, `stop()`, `running`, `destroy()`. Runs only while `step` returns true; pauses while hidden.
- `motion` (shared) / `createMotion(matchMedia)`: `reduced` (derived), `system`, `lab` (set by the switch; undefined until touched; it wins in both directions).
- `makeTween(from, to, { duration, ease, reduced })`: `.at(elapsedMs)`, `.done(elapsedMs)`; `easings`, `lerp`, `shortestTurn`.

Granularity and controls
- `planView(view, known, extension): ViewPlan` with `controls: { id, enabled, reasonKey? }[]`, `units: { unit, enabled, reasonKey? }[]`, `missing`, `blocked?: { code, reasonKey }`
  (`BIRTH_TIME_UNKNOWN` for a 紫微 view without a 时辰), `extensionToggle`. `viewForUnit(chart, unit)`, `fallbackUnit(unit, extension)`, `cadenceOf(layers)`, `CADENCE_MS`,
  `announcesLiveChange(unit)`, `UNITS`, `VIEWS`, `FACTS`, `CONTROLS`.
- `<AxisSlider name value min max step pageStep unit? stepText? pageText? twin? format? parse? valueText? ticks? playable? playing? help? describedby? disabled?
  onchange? ongrab? onplaychange? />`. Call `scene.grab()` from `ongrab`.
- `<GranularitySelector plan value extension onchange onextensionchange />`, `<ClockReadout text mode />` (`role="timer"`), `<LiveControls scene onfreeze onread />`,
  `<LiveRegion announcer />`, `<ReduceMotionSwitch motion? />`.
- Formatters for the twin (pure, no `Date`): `formatIsoDate/parseIsoDate` (day number from 1970-01-01), `formatTimeOfDay/parseTimeOfDay`, `parseNumber`, `dayNumber`, `civilFromDay`.

URL fragment
- `encodeScene(state, { personLoaded? })`, `decodeScene(hash, bounds?)`, `freezeScene(state, at)`, `createFragmentWriter(write)`, `FRAGMENT_VERSION = 1`. Format
  `#s=1&lab=..&mode=..&live=1|at=<ms>&u=<unit>&x=1&zone=..&layer=..&lesson=..&step=..&c.<id>=<number>`. No field for a person's birth; `personLoaded` writes no control and no zone.

## Tests

- Unit and component (jsdom, `corepack pnpm exec vitest run src/lib/learn` in `apps/web`): **237 tests in 14 files**, all green: granularity 35 (all 64 fact subsets for each of
  11 views, against an independent table), fragment 37 (round trips, live flag vs frozen instant, hostile and truncated input, no person field, no per-tick write),
  scene-time 36 + 2 (cadence table, drift-free, grab to manual, Follow now, Pause, Freeze, hidden tab, clock set backward and forward, long sleep, jitter, calls from an
  `$effect`), AxisSlider 42 (keys, twin parse and refusal, step buttons, play, valuetext, ticks, date and time twins, axe en and zh-CN), components 25 (selector, readout,
  controls, live region, Reduce motion switch, axe), catalogs 8 (parity, P2 lint on en, zh-CN and zh-TW, lazy area), guards 11 (the clock, network, geolocation, `{@html}`,
  storage, chart engines, harness isolation), motion 16, announcer 8, live scene 5, axis formats 5, settle 4, clock 3.
- Whole `apps/web` suite: 126 files, 1524 tests green. `corepack pnpm typecheck` green in every package. `corepack pnpm guard` (P1) green. `i18n:zh-tw --check` green.
- Real browser: `e2e/tests/m85-learn-controls.spec.ts`, **23 tests in Chromium** (also 22 pass and 1 is skipped in WebKit with `E2E_WEBKIT=1`): the production build holds no trace of the
  harness; axe (WCAG 2.2 AA) clean in light, dark, Chinese, 390 px dark, forced colours and 200% text, also with a refusal and the finer layers showing; every control at least 44 px
  at 1280 and 390 px; no sideways scrolling; the real keyboard on the native range (Page Up is the page step, not 10%); typing, buttons and the native date and time fields;
  the live clock on Playwright's fake clock (minute cadence, Pause, Follow now, a grabbed control, a hidden tab); reduced motion in both directions; nothing but the harness's own
  files was requested.
- `corepack pnpm check` at the root stops in Biome on two files that are not this slice's: `packages/core/src/providers/bazi-flow.ts:156` (`useLiteralKeys`, an L2a file) and
  `packages/core/src/chartviz/western-ghost.ts` (unfinished work of another agent). Everything after Biome in that chain was run separately for this slice and is green.

## Wording flags for the owner's review (en | zh-CN; zh-TW is machine converted from zh-CN)

Strings that are not obviously neutral, all in `apps/web/src/lib/i18n/{en,zh-CN}/learn.ts`:

| Key | en | zh-CN |
|---|---|---|
| `learn.gran.extensionNote` (required wording) | Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid or invalid. | 并非通行做法：这是按类比做出的延伸，没有古典出处。它只演示这条规则如何重复，并不表示它成立或不成立。 |
| `learn.gran.extension` | Show 流分 and 流秒 | 显示流分和流秒 |
| `learn.reason.birthTimeUnknown` | A 紫微 chart needs the birth double-hour (时辰). None is guessed: enter a birth time or choose a double-hour. | 紫微命盘需要出生时辰。不做猜测：请输入出生时间，或选择一个时辰。 |
| `learn.reason.baziNoSlices` | 八字 stops at the hour pillar: this app defines nothing finer for it. | 八字到时柱为止：本应用没有为它定义更细的层。 |
| `learn.reason.planetsGeocentric` | Planets are measured from the centre of the Earth, so the place changes nothing here. | 行星以地球中心为基准测算，所以这里地点不起作用。 |
| `learn.unit.shichen` | Double-hour (时辰) | 时辰（2 小时）(the existing chart catalog says "时辰 · hour"; "double-hour" is the kit's gloss, please confirm) |
| `learn.unit.slice10m`, `learn.unit.slice50s` | 10-minute slice (流分), 50-second slice (流秒) | 10 分钟段（流分）, 50 秒段（流秒） |
| `learn.fact.gender` (in "This view needs: a gender.") | a gender | 性别 |
| `learn.live.freezeHint` | Turns the live time into a fixed time, so a shared link opens at this moment. | 把实时时间变成固定时间，分享的链接就停在此刻。 |
| `learn.motion.hint` | Changes apply at once, with no sweeps or fades. This switch overrides the system setting in either direction. | 变化立即生效，没有扫动或渐变。此开关优先于系统设置，两个方向都一样。 |

The P2 lint of core (`p2Findings`) finds nothing in any of the three languages.

## Not verified

- No screen reader (VoiceOver, NVDA, TalkBack) and no touch device: the names, descriptions, roles and `aria-valuetext` are checked by attribute and by axe, not by listening; the
  native date and time pickers on a phone and the touch drag of the range were not tried. The manual checklist stays with L8.
- Firefox was not run. WebKit ran only the harness spec (`E2E_WEBKIT=1`); Safari skips buttons when Tabbing by default, so the Tab-order test is skipped there.
- A right-to-left page (none exists in the app) would reverse the native range's arrow directions.
- The harness page is not a lab: layout in the real labs (L5, L6) and a ticking scene at 4x CPU throttle are theirs to measure.
- zh-TW is generated, not reviewed. The Reduce motion switch resets on reload (the kit stores nothing).

## For the L5, L6 and L8 agents

- Call `scene.grab()` from every time control's `ongrab`; call `scene.configure({ unit, timeOfDay })` when the selected unit or the shown time of day changes (safe in `$effect`).
- Pass `changed` to `announcer.live` as the finest layer whose value changed at the tick (`'minute'` for a Western minute); build the sentence from catalog templates, no verdict.
- Write the fragment with `createFragmentWriter(replaceState)` (SvelteKit's `replaceState`, not `history`), `personLoaded: true` when a real person is on screen, and give `decodeScene`
  the lab's `ControlBounds`. Read it once on load; do not rewrite per tick.
- `planView` is the source of truth for which controls show and why one is off; `viewForUnit` maps the selected unit to the view for a 紫微 or 八字 stack. Add `bazi-flow` to the
  layer bar's ladder only up to 时辰.
- Test helpers for your own tests: `fake-clock.ts` (`FakeClock`) and `visibility.ts` (`manualVisibility`); they are deliberately not in the barrel `index.ts`.
- Add `loadArea('learn')` where the section mounts (and in test setups that render kit components).

## Open questions

None that block L5. For the owner: confirm "Double-hour" as the English gloss of 时辰 in the unit labels, and whether the Reduce motion switch should be remembered (local to the
device) in L8.

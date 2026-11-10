# M8.5 L5 status: the Western lab

Status: DONE for the MUST rows and three SHOULD rows (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (5.1, 5.3, 5.5, 6.2, 6.4, 6.5, 7, 8, 10, 11 row L5, 12).
Decisions: [ADR-0095](../adr/0095-western-lab.md). Builds on ADR-0089 (budgets), 0092 (controls kit), 0093 (ghost layer), 0094 (routes).
`SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`, the plan file, `apps/server`, `packages/core`, `packages/packs` and the L6 files (`ZiweiChart*`, `BaziPillars*`, `chartviz/ziwei.ts`, `bazi*.ts`) were NOT touched.

## What exists

| Path | What |
|---|---|
| `apps/web/src/routes/learn/western/+page.ts`, `+page.svelte` | The UNLINKED route: loads the `learn` and `charts` catalog areas, mounts the lab, writes the fragment with SvelteKit's `replaceState`. No nav entry, no command-palette or search entry (L8 owns those and the sandbox / person flow). A test and an e2e test check there is no link |
| `apps/web/src/lib/learn/western/` | `sandbox.ts` (the invented place, a fixed constant marked as the placeholder for L7's sandbox pack file), `zone.ts`, `sky.ts` (windows read, window-backed `EphemerisBackend`, `assemble`), `window-client.ts` (the only network file), `windows.ts` (one in flight, abort, memo, 429), `lab.svelte.ts` (the state), `readout.ts`, `format.ts`, `wheel-aspects.ts`, `fade.ts`, components `WesternLabPage`, `LabControls`, `LabWheel`, `ReadoutTables`, tests, recorded fixtures |
| `apps/web/src/lib/charts/ChartWheel.svelte` | ONE additive prop, `transformScene` (a copy of the finished scene with the same keys: aspect lines by tightness). The only edit to a shared file besides the catalogs and the guard |
| `apps/web/src/lib/learn/clock-guard.test.ts` | Additive: `window-client.ts` may use the network; the type-only core rule covers the top of the folder (each lab has its own folder and guard: `western/western-guard.test.ts`) |
| `apps/web/src/lib/i18n/{en,zh-CN}/learn.ts`, generated `zh-TW/learn.ts` | 137 strings (`learn.west.*`), P2 lint clean in three languages |
| `apps/web/src/lib/learn/western/fixtures/*.json`, `fixtures/charts/golden/m85-west-*.svg` | Real Swiss windows recorded from a real server (a scratch script, `POST /api/learn/sky-window` through the e2e harness server), and the seven goldens |
| `e2e/tests/m85-western.spec.ts`, `e2e/tests/m85-perf.spec.ts` | The browser tests against the real server |

## MUST rows

1. Controls with numeric twins (kit `AxisSlider`): date, time of day (the PLACE's civil clock), time zone (IANA picker; changing it keeps the clock reading and moves the instant, said in words), the what-if UTC offset (a switch and a slider, "not a place"), latitude (the polar range is shaded and hatched, ticks at 66.56), longitude, house system. Two clocks and the UTC instant are always shown; the viewer's zone is read once through the kit; no geolocation (a test spies on it). Gaps and repeats of the clock are read by the `compatible` rule and said.
2. Window client: `POST /api/learn/sky-window` only; the server picks the steps; the 75% rule in the direction of travel; ONE request in flight, `AbortController` on a newer need, an in-memory memo of eight windows (no storage), typed errors in words (`DATE_OUT_OF_RANGE`, `WINDOW_TOO_LARGE`, ...), offline gives a plain "needs the server" message and the last chart stays, 429 waits `Retry-After`. Interpolation by the core `learn` functions; `assemble` = the window-backed backend + `westernFacts` per frame; the wheel is `ChartWheel` (house 1 at 9 o'clock, so the ring and cusps rotate); one rAF loop (the kit's) that runs only while something changes. Breaks (the Moon across 1800, an Ascendant that jumps in the polar circle) are never interpolated and the notes say so; the latitude slider is a latitude window up to 60 degrees and the exact route beyond; dates 1000 to 3000 with a clear clamp (twin refusal in words, a link moved to the nearest day); typed reasons for bodies the server cannot give (Chiron outside the data files: tested end to end).
3. Settle: 250 ms after the last move ONE exact single-instant request (unrounded) replaces the interpolated numbers; the readout says "interpolated" or "exact". Live ticks make no server call. A link that opens on a fixed instant, Pause and Freeze also ask for the exact numbers once.
4. Ghost (A1): the first chart is committed and stays as the ghost with its displacement ticks (switch, on by default, and a "commit this chart" button); the text twin "moved +3 deg 12 min 05 sec" is a column of the positions table from the unrounded longitudes. **The ghost is NOT switched off while a control is held: measured, it does not change the frame numbers (below).**
5. Aspect lines: tightness by weight AND dash AND text; entering and leaving lines fade (Web Animations over a lab-local key diff over the stable scene keys; skipped under reduced motion); entering is a "formed" row, leaving is listed under "Aspects lost at the last stop".
6. Readout beside the wheel: body, sign and degree to the second, house, speed with retrograde in words, applying or separating, moved since the committed chart; changed cells are marked on a stop only (a 900 ms fade, suppressed above two a second, static under reduced motion, the word "changed" for a table reader); the SVG is `aria-hidden` while a control is held (A6, a bare `SceneSvg`) and the labelled figure at rest.
7. Live (plan 5.5): opens live; grabbing any control makes it manual; Follow now / Pause / Freeze are the kit's `LiveControls`; cadence on the minute; no catch-up when hidden; one polite sentence per stop from catalog templates ("Ascendant 12 deg Cancer 34 min; Moon now in house 5; 2 aspects formed, 1 lost"), never per frame or tick, never a verdict.
8. Scene state in the fragment: `#s=1&lab=western&mode=chart&live=1|at=..&zone=..&c.lat=..&c.lon=..&c.hs=..` (never the query; written at the first chart, at a stop and at a mode change; never per tick; no field for a person).
9. Strings en + zh-CN in the lazy `learn` area, zh-TW generated (`corepack pnpm i18n:zh-tw`); mechanics only; P2 lint clean; `corepack pnpm guard` is green for my files (the `ziwei/` files of another agent were red when I last ran it).

## SHOULD rows

Done: the "what changed" strip (the same sentence as the announcement, under the chart; or "no body changed sign or house ..."); the sidereal time (RAMC) readout under the tables (checked against the Midheaven of the server by a test); the Moon's range over the day when only the date is known (as a text twin: "the Moon moves from Aries 3 deg ... to ... over the day"; **no arc is drawn**). The degree scale and the sign and house cusp ticks exist as the figure's own layer switches (`degrees`, `houses`, `signs`); nothing lab-specific was added.

**Skipped:** the mode "Move the sky" (natal fixed, transit ring moves, natal house of each transiting body; needs per-instant recording in the reader and a `layerDefaults` prop on `ChartWheel`); the house-system compare (a second set of cusps as ghost lines; it fits the ghost layer by passing a reference payload of the other system, about 60 lines and a second window slot); planet trails and retrograde loops with their text twin (needs a new scene layer).

## Numbers

Measured on an Apple M5 (shared with other agents: load average 4 to 26), Chromium headless, production build, `e2e/tests/m85-perf.spec.ts`: CDP CPU throttle 4x, a keyboard-held slider (one key press every 15 ms), the page's own `requestAnimationFrame` timestamps over 120 to 160 frames, run alone (`--workers=1`), Playwright's trace and screenshots OFF (with the trace on, a CPU profile showed 70% of the page's time in the tracer's own DOM snapshots, which looked like long frames). About twelve runs of each case:

| Case (4x) | Median | Worst frame | Frames over 50 ms | Requests |
|---|---|---|---|---|
| time slider held, ghost drawn while held | 59.9 fps in every run | 33.4 to 50.0 ms in most runs, 50.1 in one, **66.6 ms (four vsyncs) in one run, which failed once and passed on the repeat** | 0 (1 in that run) | 0 (the 120 minutes stay in one window); never two in flight |
| time slider held, ghost off | 59.9 fps in every run | 33.3 to 50.0 ms, 50.1 in one run | 0 | 0 |
| date slider held, 120 days | 59.9 fps in most runs, 30.1 in one | 33.4 ms (50.1 in a loaded run) | 0 | 2 windows; never two in flight; no exact request while held |
| time slider held at 1x | 59.9 fps | 16.8 to 33.3 ms | 0 | 0 |

**Decision, from the measurement: the ghost stays on while a control is held.** The medians and the worst frames are the same with it on and off (the 66.6 ms frame came in a ghost-on run, and a 50.1 ms one in a ghost-off run: noise of a shared machine, not a cost of the ghost). The bar (median at least 50 fps, no frame over 50 ms) is met in almost every run, but with NO margin: the worst frame is usually three vsyncs, exactly 50.0 ms, and one run in about twelve had a frame of four. The spec checks "over 50 ms" at 50.2 (the measure is rounded to 0.1 ms and jitters a hair past three vsyncs), repeats a failing run once, and says so in its header; a slower machine will show frames over 50 ms (ADR-0089 saw 50.1 ms once in six loads of the unadorned wheel). The cuts in the order the brief gave (ghost off while held, bare picture while held, fewer overlay marks while held) were not needed beyond the bare picture, which is built in. `GHOST_WHILE_HELD` in `LabWheel.svelte` is the switch if a slower device needs it. The perf spec also found a real defect that the unit tests had not: a held key that outruns the server aborted and re-asked for the window at every press (84 requests in 120 presses, so nothing ever landed); a request on its way that will cover the cursor is now kept (a unit test pins it).

Request counts: one hour of fake-clock ticks sends ONE window request, no exact request, no latitude or date window (a unit test, and an e2e test on Playwright's fake clock with ten ticks: no request at all after the first); a hold of 12 keys sends no exact request; a stop sends exactly one.

Bundle: the lab is one lazy route chunk of 79 KB raw (27 KB gzip); every other chunk of its import graph is shared with other routes, so the first load of `/` does not change (644.1 kB raw, 225.7 kB gzip). No chunk of the app holds `iztro`, `lunar-typescript` or the Swiss backend (no `bySolar`, `byLunar`, `getEightChar` or `swe_calc`; an e2e test scans every script the lab loads).

Tests: web unit and component 82 in `src/lib/learn/western` plus the kit's guard of 11 (sky 11, zone 8, readout 9, lab 30, page 10, goldens 9, guard 5; the whole web suite passes except tests that time out under load: rerun with `--testTimeout=60000`, all green); `e2e/tests/m85-western.spec.ts` 33 and `e2e/tests/m85-perf.spec.ts` 4 in Chromium (35 of 35 pass in the last full run with the ghost, M7.1 and kit specs: 78; the few failures seen on the way were load, each green alone); seven SVG goldens (`fixtures/charts/golden/m85-west-*.svg`). `corepack pnpm typecheck` is green for my files; it fails today only in `apps/web/src/lib/learn/ziwei/` (another agent's work in progress).

## Wording flags for the owner (en | zh-CN; zh-TW is machine converted)

Strings that are not obviously neutral, all in `apps/web/src/lib/i18n/{en,zh-CN}/learn.ts` under `learn.west.*`:

| Key | en | zh-CN |
|---|---|---|
| `tag.interpolated` / `tag.exact` | interpolated / exact | 插值 / 精确 |
| `band.tight`, `band.medium`, `band.wide` (an orb as a fraction of its limit) | tight, medium, wide | 紧, 中, 宽 (please confirm; a single character each) |
| `motion.applying`, `motion.separating` | applying, separating | 入相, 离相 (the usual terms are 入相位 / 出相位; please confirm) |
| `ghost`, `commit` | Show the committed chart (ghost); Commit this chart as the ghost | 显示固定下来的星盘（幽灵层）; 把当前星盘设为幽灵层 |
| `sandbox` | A sandbox: Sampleton is an invented place and the chart belongs to nobody. | 沙盒：...是虚构的地点，星盘不属于任何人。 |
| `known.off` | With only the date, the chart is read at 12:00 on the place's clock and has no place: planets only, no houses or angles. | 只有日期时，星盘按地点钟面 12:00 读取且没有地点：只有行星，没有宫位和轴点。 |
| `lat.polar` | Beyond 66.56 degrees north or south, Placidus and Koch are not defined and Porphyry is shown. | 南北纬 66.56 度以外，Placidus 和 Koch 宫位制无定义，改显示 Porphyry。 |
| `note.houseBreak`, `note.break` | The lab does not interpolate across a jump / a change of data set ... | 实验室不在跳变处插值 ... |
| `options.packNote` | The lab reads aspects, orbs and names from the built-in data; the active pack's own lists are not loaded here. | (see the open questions) |
| `say.*` | Ascendant 12 deg Cancer 34 min; Moon now in house 5; 2 aspects formed, 1 lost | 上升点 巨蟹12度34分；月亮进入第 5 宫；形成 2 个相位，失去 1 个 |
| `ramc`, `moonBand` | Local sidereal time ...; right ascension of the Midheaven (RAMC) ... degrees. The houses turn with it. / With only the date known, the Moon moves from ... to ... over the day | 地方恒星时 ...; 中天赤经（RAMC）... 度。宫位随它转动。 / 只知道日期时，月亮在这一天里从...移动到... |

The P2 lint of core finds nothing in any of the three languages (the zh lint flags `会`; four sentences were rewritten without it).

## Not verified

- No screen reader (VoiceOver, NVDA, TalkBack) and no touch device: names, descriptions, roles and live regions are checked by attribute and axe, not by listening; the drag by touch and the native date and time pickers on a phone were not tried.
- Chromium only (headless). No Firefox, no WebKit. The 4x throttle is CDP's simulation of a slow CPU, not a slow device; there is no GPU raster in headless, so paint is only in the main-thread share. A real network round trip was not measured (loopback).
- Zone data: the instant of a civil reading uses the browser's `Intl` data, the sky the server's. Seen working (Berlin at UTC+0:53 in 1500, Kuala Lumpur at UTC+6:55 before 1900, the data of both), but a difference between the two for an old date would show as a window that does not line up (a date axis would refuse its nodes and the exact request would then answer). No visible consistency note against the windows' `offsets` was built.
- The latitude slider beyond 60 degrees asks the exact route up to eight times a second; the limiter's numbers (ADR-0094) were not reached in a keyboard hold, and a mouse drag over the polar range was not stressed.
- The sidereal zodiac (a person with sidereal settings): the window carries sidereal longitudes, the lab sets `ayanamsa` to 0 for `westernFacts` and prints no shift; not run against a real sidereal window.
- The long dates (a drag across centuries) cover a window per jump: the chart is stale until the window lands (a few hundred milliseconds on loopback), measured only with a keyboard hold of 120 days.
- The visual quality of the lab at 390 px and in dark mode was looked at only through the e2e screenshots on failure and axe/overflow checks; not reviewed by the owner.

## Open questions

1. **Pack data.** The window response carries the pack's id, not its data, so the lab draws aspects, orbs and names from the built-in lists with the person's own orb preset and minor-aspect settings; a pack with other bodies or aspects is not followed there (the lab says so when the pack is not the built-in one). Should a route return the active pack's data for the lab (the plan's "bodies, orbs, aspects follow the person's packs" asks for it)?
2. **Browser tz data against the server's.** Keep the `Intl` conversion, or add the consistency note, or move the conversion to the server (a route that takes a civil reading)?
3. **Narrow screens.** The plan puts the readout on a second tab at 390 px; the lab stacks chart, controls and readout in one column (no horizontal scroll). Wanted as tabs?
4. **Exact tick at the open of a link.** A link that opens on a fixed instant asks for the exact numbers once, so the first screen already says "exact". Right?
5. **The "interpolated" and "exact" words, and 紧/中/宽, 入相/离相** (the flags above).
6. **A drawn arc for the Moon's range** (a scene extension), and the three skipped SHOULD rows.

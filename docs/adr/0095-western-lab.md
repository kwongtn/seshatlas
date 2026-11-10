# ADR-0095: The Western lab (M8.5 L5)

Status: accepted, 2026-11-10. Slice L5 of `docs/ideas/m8-5-learners-section.md` (5.1, 5.3 Western rows, 5.5, 6.2 client part, 6.4, 6.5, 7, 8, 10, 11 row L5, 12). It builds the web half of the window route
([ADR-0094](0094-learn-routes.md)) on the interpolation core and budgets of [ADR-0089](0089-learners-spike-and-budgets.md), the controls kit of [ADR-0092](0092-learn-controls-kit.md) and the ghost layer of
[ADR-0093](0093-wheel-reference-layer.md). Status file: [m85-l5-status](../handoffs/m85-l5-status.md). `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`, the plan, `apps/server`, `packages/core/src/providers`, `packages/packs` and the L6 files were
not touched. **No new dependency, no database change, no server change.** Nothing here draws, shuffles, picks or interprets (P1, P2).

## What was built

An **unlinked** route `/learn/western` (no navigation entry, no command-palette or search entry: L8 owns the section shell, the nav entry and the sandbox / person flow) that mounts the lab of
`apps/web/src/lib/learn/western/`. The route's `+page.ts` loads the `learn` and `charts` catalog areas; nothing of the lab is in the first load.

| Part | File | Notes |
|---|---|---|
| Sandbox | `sandbox.ts` | An invented place (Sampleton, 49 N 12 E, zone `Europe/Berlin`), the ranges of the controls. A fixed constant: the placeholder for the `sandbox` file of the `guide` pack kind (L7); the SPEC edit round for that file is not authorised |
| Zone | `zone.ts` | The place's civil clock and its instant, with `Intl.DateTimeFormat.formatToParts` on a number (no `Date` object). A fixed what-if offset is a rule of its own |
| Windows read | `sky.ts` | `WindowSky` (one answered window: Hermite series per body, Catmull-Rom per house series, exact points), `SkyReader` (sources in order of preference, what was read, what was refused and why), `windowBackend` (the ~40 line `EphemerisBackend` of ADR-0089) and `assemble` (`westernFacts` over it) |
| Windows asked | `window-client.ts`, `windows.ts` | The lab's only network file; one request in flight, `AbortController`, a memo of eight windows (memory only), a pause before the same failing request is sent again, 429 waits `Retry-After` |
| State | `lab.svelte.ts` | Controls, scene clock (the kit's `SceneTime`), frame loop (the kit's), settle, exact tick, ghost twin, changed cells, fragment |
| Readout | `readout.ts`, `format.ts`, `ReadoutTables.svelte` | Rows, tightness, applying or separating, the key diff, the text of every cell |
| Wheel | `LabWheel.svelte`, `wheel-aspects.ts`, `fade.ts` | Bare `SceneSvg` in an `aria-hidden` wrapper while a control is held; `ChartWheel` at rest; tightness and fades of aspect lines |
| Controls, page | `LabControls.svelte`, `WesternLabPage.svelte` | Kit `AxisSlider`s with typed twins, zone picker, what-if offset, house system select, switches; clocks, notes, Options in use |

## Decisions

### 1. The scene time is an instant; the person edits the place's clock

`SceneTime.value` is an instant (epoch ms), as the kit made it. The date and the time of day shown are **derived** from it in the place's zone, and a control that edits them computes a new instant
(`instantOf`). Changing the zone keeps the clock reading and moves the instant (said in words next to the control); the what-if UTC offset does the same with a fixed offset and is labelled "a teaching
mode, not a place". A reading the clock skipped is read after the gap, one it showed twice is the earlier (the app's `compatible` rule) and the lab says so. Two clocks are always shown: the place's
(the timer) and the device's (its zone read once through the kit), and the instant in UTC. No geolocation, ever.

**Deviation from the plan, stated.** The plan says the browser needs no tz database (the response carries `offsets`). The L1 routes take instants, so the civil to instant conversion has to happen in the
browser, and it does with `Intl` (the browser's data for the zone's name). The windows' `offsets` are not used. The risk (Intl in the browser and in Node can differ for old dates; the e2e run showed
Berlin at UTC+0:53 in 1500 and Kuala Lumpur at UTC+6:55 before 1900, which is the data, not a fault) is in the status file. A consistency note against `offsets` was not built.

### 2. Windows, per need, and what asks for them

Four kinds, one slot each, all in memory: a **time** window (bodies and houses, 36 hours, forward-biased in live mode and when the cursor moves forward: from 6 hours before the cursor; 30 hours before when
it moves back; 18 when it is not known), a **date** window (half a year, houses at the scene's clock time on whole local days, snapped, never interpolated), a **latitude** window (houses only, one instant,
60 S to 60 N) and one **exact** point (the settle request). Every request is built from the person's own options: the lab sends only `options.house_system`; node, Lilith, zodiac and extra bodies are what the server resolved
from the person's settings and pack (`Options in use` prints them from the response).

The rules, in `lab.svelte.ts`:

- The **frame** reads the windows in the order exact, time, date, latitude. A frame that some window cannot serve (`out_of_window`) is **not drawn**: the last chart stays, a window is asked for, and the lab says "fetching". A **break** (the Moon across 1800, a Placidus Ascendant that jumps inside the polar circle) is an answer, not a missing window: the body or the houses are absent from the payload and the notes say, in words, that the lab does not interpolate across it.
- **One request in flight.** A newer need aborts the older one unless it is the same request; the memo answers a window seen before; a request that failed is not sent again for five seconds (offline must not loop) unless "Try again" is pressed; a 429 waits as long as `Retry-After` said and asks once more.
- **The 75% rule, in the direction of travel**: when the cursor passes 75% of the time window going forward (25% going back) the next one is asked for. Live ticks read the window in memory. One hour of fake-clock ticks sends one window request and nothing else (a unit test and an e2e test).
- **The latitude slider** is served by a latitude window up to 60 degrees (one request, then no more while it is held) and by the exact route beyond (the polar range), at most one in flight and at most one every 120 ms. After release the time window is asked for again at the new latitude. **The longitude slider** needs no window: the houses are read at `jd + d / 360.98564736629` of the same window (ADR-0094), and a new window is asked for only when that shifted instant leaves it.
- **The date slider** is a date window while it is held. A date typed far away has no window for a moment: the last chart stays and the exact request of the stop gives the numbers.
- **Dates**: years 1000 to 3000, the first and last day left out (the slider and the twin refuse anything else in words); a link outside moves to the nearest day and the lab says so; no window crosses 1000-01-01 or 3001-01-01.

### 3. The settle and the exact tick

A control that is taken hold of makes the scene manual at its value and starts the kit's settle (250 ms). While it is held the numbers are read between nodes and the readout's tag says **interpolated**; the readout
itself follows ten times a second, not at the frame rate. 250 ms after the last move ONE exact single-instant request (unrounded) goes out; when it lands, the readout says **exact**, its sign, degree, minute and
second come from the server's own numbers, and the Ascendant a saved chart shows is the one on screen. Pause, Freeze and a link that opens on a fixed instant also ask for the exact numbers once. Live ticks never do.
The exact answer is used only for its own instant, place and house system (`isFor`); any other change makes it unusable at once.

### 4. The wheel: bare while held, full at rest

While a control is held (or a jump is being eased) the wheel is a bare `SceneSvg` inside an `aria-hidden` wrapper, drawn from the same `westernScene` as the figure. At rest it is the full `ChartWheel`
(caption, marks, chips, legend, keys, zoom). The readout beside it is the accessible text alternative at all times. The space of the full figure is kept while the bare picture is drawn, so the controls do not move
under a hand. A jump of a date, time, zone or offset (not a drag) is eased over 250 ms by the kit's tween, never under reduced motion; the readout always reads the target, not the step. House 1 stays at 9 o'clock
(the builder's own geometry), so the sign ring and the cusps rotate.

**Ghost.** The first chart drawn is committed and stays as the ghost (A1, ADR-0093), with a switch (on by default) and a button that commits the chart on screen. The text twin is a column of the positions table:
"moved +3 deg 12 min 05 sec", from the **unrounded** longitudes (the sampled series, or the exact tick) when both charts have them and from `ghostDisplacements` otherwise (0.01 degree). The committed chart is
refreshed with its exact numbers when they arrive, so an unmoved body reads "no change" and not a fraction of an arc second.

### 5. Aspects: tightness and fades

`tightenAspects` (lab-local, a copy of the finished scene with the same keys; `ChartWheel` takes it as the additive prop `transformScene`, the only edit to a shared file) draws every aspect line by its tightness: heavier
when the orb is under a third of its limit, thinner and sparser (a longer gap in its dash, or a dash where it had none) when it is over two thirds. The aspects table says the same in words ("tight: orb 0.42 of at most
8.00") with a line sample of the same weight and dash, so colour is never the only cue. A line that **enters** or **leaves** (a lab-local key diff over the stable scene keys, `western.aspect.<a>.<aspect>.<b>`) fades with
the Web Animations API over 400 ms; a leaving line is a copy taken before the update and faded out in a group of its own at the end of the same `<svg>`, so it keeps its place under zoom. Skipped under reduced motion
and when more than twelve lines change at once. A line that formed since the last stop is a row with "formed"; one that was lost is listed under "Aspects lost at the last stop".

### 6. Changed cells, announcements, live

A cell whose text changed between the last stop and this one is marked on the stop only, with a 900 ms fade; more than two marks in a second are not shown; under reduced motion (the system setting or the lab's own
switch, which wins) the mark is static until the next stop. The word "changed" is in the cell for a reader of the table. One polite sentence per stop is built from catalog templates
("Ascendant 12 deg Cancer 34 min; Moon now in house 5; 2 aspects formed, 1 lost"; at most three bodies and "and N more"); live minute ticks never speak (the kit's rule). "Read the current state" repeats the last
sentence on demand. The lab opens live; Pause, Follow now and Freeze come from the kit's `LiveControls`, and the lab learns of the mode by watching the scene.

### 7. The fragment

`#s=1&lab=western&mode=chart&live=1|at=<ms>&zone=<IANA>&c.lat=..&c.lon=..&c.hs=<index>[&c.off=<quarter hours>][&c.ghost=0][&c.known=0]`, written by the kit's writer at the first chart, at every stop and at every
change of the scene's mode, never per tick, never the query, and with no field for a person (there is none in this lab). `hs` is the index in `HOUSE_SYSTEMS`.

### 8. Options in use

Printed under the chart from the first response: house system, zodiac (and its ayanamsa), node, Lilith, extra bodies, the data pack, the ephemeris and its data. **Deviation, stated:** the window response carries the
pack's id, not its data, so the lab reads aspects, orbs and names from the built-in data (`DEFAULT_WESTERN_DATA`) with the person's own orb preset, minor-aspect switch and orb overrides from their settings (already
loaded after login), and says so when the pack is not the built-in one. Extra bodies the built-in list does not have are not drawn and are named.

## Cost

Measured in `m85-perf.spec.ts` at 4x CPU throttle (numbers, machine and the decision in the status file): a median of 59.9 fps in every run of a keyboard-held time slider, with the ghost drawn while held (it stays on: the frame numbers are the same with it off), the worst frame usually three vsyncs (50.0 ms) and, in one run of about twelve, four (66.6 ms): the bar has no margin, as ADR-0089 warned. A held key that outruns the server must not abort the request on its way at every press (the perf spec found 84 requests in 120 presses): a request that will cover the cursor is waited for. The bundle: the lab is one lazy route chunk of 79 KB (27 KB gzip), every other
chunk of its import graph is shared with other routes; the first load of `/` does not change; `iztro`, `lunar-typescript` and the Swiss backend are not in any chunk of the app (no `bySolar`, `byLunar`,
`getEightChar` or `swe_calc` in the build; the e2e test checks every script the lab loads).

## Consequences and limits

- The lab needs the user's server (P5): offline it says so and keeps the last chart readable. Dragging across years is limited by the round trip of a window: the date slider covers 730,000 days, so a fast drag sees the last chart until its window lands.
- Window requests are 36 hours of houses at 4, 2 or 1 minute (ADR-0089), so at 67 N the response is about 70 KB for six hours and about 400 KB for 36; the limiter (burst four seconds of compute) was not reached by a keyboard-held slider in the perf spec.
- A date axis serves the angles at the scene's clock time only; typing a new time of day asks for a new window.
- Not built (SHOULD rows left, see the status file): the list is there.

## Not decided here

- Whether the zone offset should be checked against the server's `offsets` (a visible note when they disagree).
- Whether the lab should read the active pack's data (a route that returns it) instead of the built-in lists.
- A phone layout with the readout as a second tab (plan 7); the lab stacks chart, controls and readout in one column.

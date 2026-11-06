# M8.5 ideas: learners' section (sliders, time stack, lessons)

Status: **Ideation, 2026-11-06, for the owner. Not started, and not to be started before M7 and M8 are built.** The owner asked for "a full
separate section" where sliders (or similar) let a person drag values and watch how the chart changes: Western natal planetary alignment,
紫微斗数 and 八字 time layers (大限 / 小限 / 流年 / 流月 / 流日), dates and times all optional, plus best practices and what is impossible.
The request sentence was cut off after "affects"; I read it as "affects the chart". Facts about this repository come from reading the files
named in section 2 on 2026-11-06; nothing was run or measured. Numbers marked "estimate" are derived by hand and are what the first slice
(L0) must confirm. Section 14 has the questions; section 15 has the roadmap row for the owner to paste into SPEC section 16.

Naming: M8's own plan numbers its slices M8.0 to M8.6 (M8.5 there is "Backgrounds, tranche 1"). To avoid two things called M8.5, the slices
below are **L0 to L9**. The milestone keeps the owner's name, M8.5; the M8 plan's slice names can change when that plan is next edited.

## 1. Summary and recommendation

- **What.** A top-level **Learn** section (`/learn`), a sandbox with a fictional sample person, in three labs on one set of controls:
  a **Western lab** (date, time, time zone, latitude, longitude sliders; the wheel moves, the committed chart stays as a ghost, aspects fade in
  and out, a readout table highlights what changed), a **紫微 time stack** and a **八字 time stack** (a layered scrubber 大限 -> 小限 -> 流年 ->
  流月 -> 流日 -> 流时, palaces re-labelled, 四化 arrows, pillar strips), and **lessons** (curated scenes as pack data).
- **Where the numbers come from (the key decision, section 6).** The native Swiss Ephemeris cannot run in a browser. Recommendation:
  **a "window" route**: the server (Swiss, the same numbers as every saved chart) returns nodes for a time window; the browser interpolates
  them at 60 fps with cubic Hermite (bodies, using the speed Swiss already gives) and a fine grid (angles and cusps). Estimated error is far
  inside a budget of **0.001 degrees for bodies and 0.002 for angles and cusps**, enforced by a test against direct Swiss calls. No WASM, no
  second ephemeris in v1. `astronomy-engine`, already a dependency of core, is a later offline fallback, labelled approximate.
- **紫微 and 八字 need no interpolation.** Their layers are discrete (a decade, a year, a lunar month, a day, a 时辰). One batch route returns
  the layer items for up to 64 instants; `iztro` and `lunar-typescript` stay on the server, as today, and the browser bundle stays free of them.
  Each item carries its own unit boundaries, so the client never does calendar arithmetic (leap months and 节 make months unequal).
- **Reuse, not rebuild.** The M7 scene builder draws every frame (stable keys already promised); M8's `<Hint>`, glossary keys and `guide` pack
  machinery explain and host the lessons. Section 4 lists what M7 and M8 must add for this (requested amendments, not edits).
- **Pluggable (owner rule).** Lessons, sandbox sample people, the 八字 relations table (合冲刑害) and step units are data in packs; several
  per area, the person chooses. Aspects, orbs, bodies, 四化 tables, schools and houses follow the person's active chart settings and packs.
- **Sandbox by default.** A fictional person; loading a real person's chart is an explicit act, kept in browser memory; nothing is stored, no
  scene is saved in v1, no LLM egress, no export (section 8). Scene state lives in the URL **fragment**, never the query.
- **No interpretation (P2).** The section shows mechanics and computed facts: degrees, houses, aspects as angles, which star flies where,
  which branches form a named relation. Lessons are linted like M8 glossary text.
- **Accessible motion.** Native range inputs with numeric twins, `aria-valuetext` in plain words, one debounced live-region summary per
  settle, no autoplay, `prefers-reduced-motion` gives instant steps, nothing is conveyed by motion alone (section 7).
- **Effort:** about **32-43 agent-days** for L0 to L8; thinnest useful cut (Western lab only, no lessons, no time stack) about **17-23**.
  Optional L9 (saved scenes, offline fallback) adds 4-6. Medium-low confidence: the unknowns are sweph cost per call, label stability under
  animation, and how much lesson text the owner will review.
- **Top 3 risks:** (1) M7's scene is not built for animation (no overlay input, path strings instead of numbers): the cost lands on M7.0 if
  asked now, on M8.5 if asked late. (2) A blocking synchronous `sweph` call per window: a large window stalls the server. (3) P2 drift in
  lesson captions and in the names of relations (刑, 害 read as value judgements).

## 2. What exists today (read in the code, 2026-11-06)

| Area | Fact | Consequence for M8.5 |
|---|---|---|
| Ephemeris interface | `packages/core/src/providers/ephemeris.ts`: `EphemerisBackend.body({body, jd, ayanamsa})` gives `lon, lat, speed, mode`; `houses({jd, lat, lon, system, ayanamsa})` gives `used, cusps[12], asc, mc, vertex`; typed `ok:false` reasons | The window route is a loop over these two calls; speed is already there (Hermite) |
| Swiss backend | `apps/server/src/ephemeris/swiss.ts`, `sweph` 2.10.3-8 in `apps/server/package.json` only; registered at boot; data 1800-2399 bundled (SPEC 12.8) | Native, Node-only, synchronous: cannot be sent to the browser |
| Browser-safe backend | `ephemeris-astronomy.ts`: `astronomy-engine` 2.1.19 (MIT) in core; Sun to Pluto only; no houses, nodes, Lilith, asteroids, sidereal | Usable as an approximate fallback; ADR-0051 measured it against Swiss: 0.0057 degrees (1950-2050), 0.0183 (1900-2100, the Moon) |
| Western chart | `westernFacts(input, opts)` in `western.ts`, synchronous, pure given a backend; takes `ProviderInput.birth`, not an entity; `aspectBetween`, `resolveOrbs`, `positionsAt` exported | A chart for typed birth data needs no stored person at the compute level; the client can compute aspects from interpolated longitudes with the same pure functions and the pack's aspects and orbs |
| Independent house maths | ADR-0051: an independent Placidus (astronomy-engine sidereal time + semi-arc iteration) matched Swiss within 0.0042 degrees for Asc, MC and four cusps; only in a test script | Closed-form local angles are feasible later (optional preview), not needed in v1 |
| Chart routes | Only `GET /api/entities/:id/charts` (stored entity, ETag from provider cache keys) and `GET /api/context?datetime&tz` (sky, no birth, no houses) | **No route computes a chart from ad-hoc birth data.** New routes are needed |
| 紫微 | `ziwei.ts`: `ziweiFacts` is async, `iztro` 2.6.4 imported lazily; payload `horoscope` has `decadal`, `age` (小限, with `nominalAge`), `yearly`, `monthly`, `daily`, `hourly`, each with `index`, 干支, `palaceNames[12]`, `mutagen[4]`; `stars?: unknown` is untyped. iztro also declares `decadalList()`, `yearlyList(palace)`, `monthlyList(year, fixLeap)` (types read, not run) | All layers exist for any date; stars (流耀) need typing; options `year_divide`, `horoscope_divide`, `age_divide`, `late_zi_next_day`, `school` already steer them |
| 八字 | `bazi.ts`: four pillars, `da_yun` (10 cycles with start and end age and year, `forward`, 起运 `start`), `liu_nian` for the as-of year only. `lunar-typescript` 1.8.6 declares `getLiuNian`, `getLiuYue`, `getXiaoYun`, `getTimeInGanZhi` | 流年 beyond one year, 流月, 流日, 流时 pillars and their 十神 are an additive provider change; no 合冲刑害 table exists anywhere (grep) |
| Browser bundle | `apps/web/src/lib/charts/payload.ts`: type-only imports "keep iztro and the ephemeris out of the browser bundle"; wheel geometry in `wheel.ts` is pure (house 1 at 9 o'clock, so the sign ring rotates as time passes) | Keep that rule: the server computes, the browser interpolates and draws |
| Slider precedent | `reading/OrientationDial.svelte`: `role="slider"`, keyboard, `aria-valuetext`, numeric twin field | Reuse the pattern and its tests; native `<input type="range">` for linear controls |
| Time handling | `core/src/time.ts`: IANA zones, never the browser's; `zonedTimestamp` with Temporal-style `compatible/earlier/later/reject`; `wall.ts` | The server converts wall clock to instant; the client only displays |
| Offline | `service-worker/index.ts` caches authenticated **GET** `/api` JSON network-first | Typed birth data must travel by **POST** (Cache Storage cannot hold it) |
| Logging | `log.ts`: method, path, status, duration; no query | Still use a POST body; a request body is never logged |
| Guards | `check-no-randomness.mjs` (P1), `corepack pnpm guard` (P2/P10), `i18n:zh-tw` | No `Math.random` in animation code; lessons pass a P2 lint |

## 3. Principles that apply (SPEC section 2)

| P | Meaning here |
|---|---|
| P1 | No random scene, no "surprise me" button, no jitter. Sandbox start values are fixed pack data. The no-randomness guard covers the new code |
| P2 | Readouts and captions state mechanics only. "Moon trine Sun, orb 1.2" yes; "an easy aspect" no. The 四化 labels and 合冲刑害 names are names (glossed literally by M8's rule), never verdicts |
| P3 | A scene stores inputs, never outputs, so every number is recomputed under the person's current options |
| P4 | Lessons, sandbox people, relations, step units are packs, loaded by the code path built-ins use |
| P5 | Local-first: the lab needs the user's own server for the ephemeris; offline it says so (section 10) |
| P6/P7 | Nothing leaves without an action; no LLM, no export, no MCP tool in v1. A later image or text export of a real person's scene passes the section 10.5 gate and is recorded |
| P8 | The time axis is a generic "axis of units" so a new method can add one; Western is not special-cased |
| P9 | A user's lesson pack is an additional pack beside the built-in one; it edits nothing |
| P10 | Nothing here writes to the record. Saving a scene (L9, optional) is a person's action. The "what changed" strip is arithmetic, labelled as such |

## 4. Dependencies and requested amendments

**Order.** M8.5 comes after M7 and M8. It needs: M7.0 (scene core, keys, serialisers), M7.1 (Western complete, transit ring), M7.2 (紫微 chart,
period switch), M7.3 (八字 picture; without it the 八字 lab shows tables only), M8.0 (`<Hint>`), M8.1 (`guide` pack kind, validator, P2 lint,
registry, Settings page) and M8.4 (chart glossary keys). The M7 "thinnest cut" skips M7.3. **M8.5 reuses the M7 renderers and the M8
hints and guides; it adds no second wheel, palace grid, glossary or popover.**

**Requested amendments to the M7 plan** (decisions for the owner or the M7 author; this document does not edit M7):

| # | M7 should add | Why M8.5 needs it |
|---|---|---|
| A1 | `buildScene(payload, opts, style, state?)` where `state` can carry a **reference layer** (the committed chart, drawn as `tone: 'ghost'`, keys prefixed) | Onion skin without a second renderer |
| A2 | Scene nodes keep **numbers** (`x`, `y`, `r`, `angle`, `opacity`) and a **rotate group** for the sign ring and house spokes; paths are derived at serialisation | Tweening a number is cheap; tweening a path string is not. Ring rotation becomes one attribute |
| A3 | `diffScenes(a, b)` keyed on `key`: added, removed, moved (distance), changed text | Drives "what changed" and highlights; cheap because keys are already stable |
| A4 | Western builder accepts a payload **assembled from samples**, not only a stored snapshot (same `WesternPayload` shape, `place_withheld` and "no houses" variants included) | The lab builds a payload per frame from interpolated nodes |
| A5 | `layoutBodies` is **stable**: hysteresis, or label offsets that tween instead of flipping | Cluster labels must not jump between frames |
| A6 | A `frame` mode that omits `<title>`/`<desc>` and marks the SVG `aria-hidden` while scrubbing; full text on settle | The tables are the text alternative; per-frame titles cost time and noise |
| A7 | 紫微 builder: `period` input (natal, decadal, age, yearly, monthly, daily, hourly) and **飞化 arrows as MUST** (M7 lists them as SHOULD), with the period stem's four 四化 | The 四化 arrow animation is the core of the time stack |
| A8 | `ZiweiPeriod.stars` typed (iztro `FunctionalStar[][]`), and the 四化 table used recorded in the payload (M7.2 already plans the latter) | Flowing stars (流耀) per layer |
| A9 | 八字 builder: optional `flow` rows (流年/流月/流日/流时 pillars) under the natal four, and relation marks | Section 5.2 |
| A10 | `data-key` and `data-term` on every mark (already planned) plus a `learn.*` key namespace reserved | Lessons point at keys to highlight |

**Requested amendments to the M8 plan:** (a) the `guide` pack schema gets an **optional `lessons` file** and an optional `sandbox` file (fictional
sample people) beside glossary and background (decision in question 4 of section 14), and its P2 lint covers lesson captions; (b) glossary terms for
the lab's own words (`learn:ghost`, `learn:settle`, `ziwei-layer:流月`, `bazi-relation:六冲` and so on) join the M8.4 term list; (c) `<Hint>` must work
inside a focus-managed panel that also holds a slider (no focus theft while a slider has focus).

## 5. Feature catalogue

Levels: MUST (v1), SHOULD (v1 if time), COULD or LATER.

### 5.1 Western lab

| Feature | Level | Notes |
|---|---|---|
| Controls: date, time of day, time zone (IANA picker; "what-if UTC offset" slider as a teaching mode), latitude, longitude, house system select | MUST | Each with a numeric twin (section 7). Time zone changes the **instant** for the same clock reading; the lab says so in words |
| Wheel redraws smoothly while a control moves. House 1 stays at 9 o'clock, so the sign ring and house spokes **rotate**: the Ascendant sweep is visible (about 1 degree per 4 minutes on average; sign rising time varies with latitude) | MUST | Scene rotate group (A2); bodies move by their own longitude; Moon about 0.5 degrees per hour, planets by the day |
| **Ghost** (shadow): the committed chart stays drawn beneath in a muted tone with thin displacement ticks from ghost to live position | MUST | A1. A toggle; on by default; also a text twin in the readout ("moved +3 deg 12 min") |
| Aspect lines fade in and out as orb crosses the threshold; weight or dash encodes tightness; entering/leaving is also a table row | MUST | Colour is never the only cue (dash pattern plus text); fade is skipped under reduced motion |
| Readout table beside the wheel: body, sign and degree, house, speed (retrograde marked in text), applying or separating; **changed cells highlighted** | MUST | Highlight on settle, not every frame (flicker, section 7). Same cells as M6's tables |
| "What changed" strip: counts and names (angles moved, bodies that changed sign or house, aspects formed or lost) | SHOULD | `diffScenes` (A3); sentence built from catalog templates, no valence |
| Two modes: **Change the birth inputs** (natal chart moves) and **Move the sky** (natal fixed, transit ring moves; natal house of each transiting body shown) | MUST / SHOULD | Same window route; M7.1's transit ring |
| Planet **trails** (short path history on the zodiac ring) and retrograde loops | SHOULD | Computed from nodes already fetched; trail length control; a text twin ("Mercury turned retrograde on ...") |
| Sign and house cusp ticks, degree scale readouts, sidereal time (RAMC) readout | SHOULD | The geometry behind "why the Ascendant moves" |
| Compare two house systems on one wheel (second set of cusps as ghost lines) | SHOULD | Needs one extra `houses` series; shows the latitude effect (lesson 3) |
| Moon uncertainty band when only the date is known (an arc covering its range over the day) | SHOULD | Pure range of the Moon's nodes; mechanical, not a judgement |
| Horizon and ecliptic diagram (the true cause of the Ascendant moving) | COULD | A new renderer; not in M7; LATER unless the owner wants it |

### 5.2 紫微斗数 and 八字 time stack

| Feature | Level | Notes |
|---|---|---|
| Layer bar: **大限** (10 years, a palace each) -> **小限** (age, one palace per year) -> **流年** (year) -> **流月** (month) -> **流日** (day) -> **流时** (时辰); choosing a layer re-rotates the palace overlay: the layer's 命宫 and role names (`palaceNames`), its four 四化, its flowing stars | MUST | M7.2 period switch plus A7/A8; the table twin lists the same facts |
| One **scrubber per unit**, lower layers constrained by higher ones (month inside the chosen year, day inside the month) | MUST | Items come from the server with their own `from`/`to`, so lunar leap months and unequal 节 months need no client arithmetic |
| **四化 arrows** animate in the fixed order 禄 -> 权 -> 科 -> 忌 (stroke draw-on) from the layer's 命宫 stem to the palace holding each star | MUST | Under reduced motion: all four arrows static with numbers 1-4 and text labels |
| Step units 大限 / year / month / day / 时辰, keyboard stepping (Left/Right = one unit, PageUp/PageDown = one layer-up unit), play/pause with speed presets | MUST | Play never starts by itself; stops at the end of the range; no loop by default |
| **八字**: natal four pillars; 大运 as a horizontal strip with 起运 age and the current cycle marked; flowing 流年/流月/流日/流时 pillars appended under the natal four with their 十神 | MUST | Provider additive change (L2) |
| Relations (天干五合/相冲, 地支六合/三合/六冲/三刑/六害/破) highlighted **when they arise** between a flowing pillar and a natal one; listed in a table | SHOULD | The table of relations is a **pack file** (`relations.yaml` in the 八字 chart-data pack, school-selectable); no relation list is hardcoded |
| Show 藏干, 纳音, 十二长生 per flowing pillar when the person's options show them | SHOULD | Existing options |
| Side-by-side compare of two chosen units | COULD | |

### 5.3 Controls and granularity: every input optional

Each view declares the **least input it needs**; the controls show only what the view can use, and say why a control is disabled.

| View | Needs at least | Adds with more input | Cannot do |
|---|---|---|---|
| Western, planets only | date | time: the Moon pins down (without it: a range band); place: nothing for planets (geocentric) | houses, angles, Moon exact |
| Western, houses and angles | date, time, place, zone | house system, true or mean node, extra bodies | Placidus/Koch inside the polar circle (Porphyry shown, said in words) |
| Western, move the sky | natal chart as above + as-of date | as-of time | |
| 八字 natal | date, gender | time: hour pillar, exact 起运, 日柱 near 23:00 (`late_zi_next_day`); place: true solar time when that option is on | hour pillar without a time |
| 八字 大运 strip | date, gender (cycles) | time: 起运 age exact (without it: approximate and flagged) | |
| 紫微 natal and layers | date, **时辰**, gender | place: true solar time shift | **Any 紫微 chart without a 时辰** (provider code `BIRTH_TIME_UNKNOWN`) |
| Layers 大限, 小限, 流年 | as natal | | |
| 流月, 流日 | + as-of date | | |
| 流时 | + as-of time of day (a 时辰) | | finer than a 时辰 |

Two separate optional dimensions: **what the person knows about the birth** and **what the learner chooses for the as-of moment**. The unit
selector offers only the units the inputs support; the finest layer is enabled only if an as-of time was given.

## 6. Architecture: where the numbers come from

### 6.1 Options for the Western positions

| Option | For | Against | Verdict |
|---|---|---|---|
| 1. One API call per slider value | Simplest; always authoritative | A drag is 60 events per second: latency, flooding, jank; sweph is synchronous and blocks the event loop | No |
| **2. Window route + client interpolation** | Same numbers as every saved chart; every body, node, Lilith, asteroid, sidereal option and house system; one implementation; works for the polar fallback | Needs the server (no offline lab); one request per window; edge refetch logic | **Recommended** |
| 3a. `astronomy-engine` in the browser | Already in core, MIT, no latency, works offline | 0.01-0.02 degrees off Swiss (can flip a displayed arc minute); no houses, nodes, Lilith, asteroids, sidereal; houses still need new code | Fallback only (L9) |
| 3b. A WASM build of Swiss | Same maths in the browser | Community builds, provenance and AGPL notice to vet, data files (a few MB) in the bundle, a second code path to test; **not evaluated here** | No in v1 |
| 4. Option 2 plus closed-form local angles | Instant first paint of the Ascendant while a window loads | A second implementation of houses (drift risk), though ADR-0051 already has a test version at 0.0042 degrees | LATER, only if latency hurts |

### 6.2 The window route (recommended)

`POST /api/learn/sky-window` (session required, JSON body, `cache-control: no-store`, a body never logged, zod schema in `packages/core/src/api`):

- **Request:** `{ from, step_s, count, series: ['bodies'|'houses'], place?: {lat, lon}, options?: {house_system, node, lilith, extra_bodies, zodiac} }`.
  Options default to the person's active chart settings and pack (read like `chartSource(app, uid)`); the lab may override only values from the
  enumerations. `from` is an instant; the response gives each node's local label and UTC offset, so the browser needs no tz database.
- **Response, bodies:** per node `{t, lon (unwrapped: continuous across 0/360), speed}` per body, plus `mode` and typed `unavailable` reasons per
  body (`needs_data_files`, `out_of_range`). Steps by tier (internal table, tuned by the test): fast tier (Moon, nodes, Lilith) **6 hours**; the
  rest **1 day** (slow planets coarser for long windows). The client interpolates with **cubic Hermite using the node speeds**.
- **Response, houses:** per node `{used, asc, mc, vertex, cusps[12]}` on a fine grid (**4 minutes** for a day window); the client uses a
  Catmull-Rom cubic. A node where `used` changes, or where a longitude jumps by more than a threshold (near the polar circle), is a **break**:
  the client does not interpolate across it and says so.
- **Caps:** `count x series x bodies` at most about 60k numbers; years 1000-3000 (SPEC 12.4) else typed `DATE_OUT_OF_RANGE`; coordinates
  validated; `step_s >= 60`. A per-session token bucket (only auth has a limiter today) and a small in-memory LRU keyed by a hash of the request
  and the backend version. Work per request is capped so one call cannot hold the event loop for long (estimate: 20k Swiss calls is tens to
  hundreds of milliseconds; **L0 measures it**, and moves the loop to a worker thread if needed).
- **Client:** windows of a day (time scrub), a month to a year (date scrub); fetch the next window when the cursor is within 25% of an edge;
  one request in flight, `AbortController` on a new drag; memo in memory only. **Settle request:** 250 ms after the last move, one exact
  single-instant request replaces interpolated numbers in the readout (an "exact" tick), so a displayed arc minute never disagrees with a saved chart.
- **Error budget (enforced, not hoped for).** Estimate from the cubic Hermite bound `h^4/384 x max|f''''|`: Moon at 6 h about 1e-6 degrees,
  at 1 day about 1e-4; Mercury at 1 day about 1e-6, through a station too (the longitude is smooth, only its speed changes sign). True Lilith
  is the worst case (the osculating apogee swings) and still about 1e-5 at 6 h. Angles at 4 minutes: about 0.002 degrees with linear
  interpolation at mid-latitudes, about 100 times less with Catmull-Rom. **Budget: <= 0.001 degrees for bodies, <= 0.002 for Asc, MC and
  cusps, against direct Swiss calls**, test in section 12. The budget is 10 times tighter than the measured astronomy-engine gap (0.0183).
- **Wraparound and stations.** Longitudes are unwrapped on the server before sending and re-wrapped (mod 360) after interpolation; the speed
  sign gives the retrograde flag at any instant; the test includes the 0/360 crossing, a Mercury station, the Moon near perigee, true node,
  True Lilith, Reykjavik 64.1 N, a 67 N polar fallback, the southern hemisphere, and the 1800 data-file boundary (mode change = break).

### 6.3 The flow route (紫微 and 八字)

`POST /api/learn/flow`: `{ chart: 'ziwei'|'bazi', birth: {date, time?, tz, place?}, gender, at: [<= 64 instants or unit ids] }` with options from the
person's settings and school. Returns per instant the layer items (紫微: the `horoscope` item of each layer with 干支, `palaceNames`, `mutagen`,
typed `stars`, `nominalAge`, plus `from`/`to`; 八字: 大运 cycle, 流年/流月/流日/流时 pillars with 十神 and the relations found). Compute is one chart
build plus cheap per-date calls (estimate: tens of milliseconds for 64; not measured). The item at the as-of instant must equal what
`ziweiFacts` / `baziFacts` return for the same input (test). Provider changes are **additive**; stored snapshots recompute (the M7.2 rule).
Conventions (小限 start, 年柱 boundary at 立春 or 正月初一, 起运 method, late-子) come from the active school and options; nothing is hardcoded.

### 6.4 Rendering and animation

- **One state, one loop.** A single `$state` holds the control values; one `requestAnimationFrame` loop runs only while something changes
  (drag, play, tween), pauses on `document.hidden`, and stops at rest. Each frame: interpolate -> assemble payload (A4) -> `buildScene` ->
  Svelte updates keyed nodes (attributes only). Estimate: well under 4 ms of script per frame on a laptop for about 300 nodes (**target, to be
  measured in L0**).
- **No animation library.** Svelte reactivity, CSS transitions and `Element.animate` (Web Animations) for one-shot effects (aspect fade, arrow
  draw-on), JS interpolation only for slider-driven positions. Compositor-friendly properties (`transform`, `opacity`). A library (GSAP, d3)
  buys nothing here and adds size and licence work.
- **Scene discipline.** Numbers in nodes (A2), keys stable, no `Math.random`, no `Date.now` in builders; time enters only as the state value.

## 7. UX, accessibility and performance practices

| Topic | Rule |
|---|---|
| Control type | Native `<input type="range">` for linear controls (keyboard, touch, forced colours, screen readers for free); `role="slider"` only for the dial (existing pattern). Styled with CSS; ticks via `<datalist>` where useful |
| Dragging is never required (WCAG 2.5.7) | Every slider has a numeric or date/time twin (native `type="date"`/`"time"`, text field with `inputmode` for degrees and offsets), and minus/plus step buttons. Targets at least 44 px (24 px is the AA floor) |
| Keys | Arrow = one unit; PageUp/PageDown = the next larger unit (hour, day, month, year; stated in the visible help); Home/End = range ends; the handler overrides the browser's 10% jump. Layer bar: roving tabindex, Left/Right |
| Names and values | `aria-label` from the catalog; `aria-valuetext` in plain words ("14:35 on 2 March 1995, Asia/Kuala_Lumpur, UTC+8"); the unit and the bounds in the label |
| Announcements | One **polite** live-region message per settle (about 300 ms after the last change), built from catalog templates from `diffScenes`: "Ascendant 12 deg Cancer 34 min; Moon now in house 5; 2 aspects formed, 1 lost". Never per frame; never a verdict |
| Reduced motion | `prefers-reduced-motion: reduce`: no autoplay, no tween (values apply at once), no trails animation, arrows static and numbered; step buttons stay. The lab also has its own "Reduce motion" switch that wins over the OS setting in either direction |
| Play and pause (WCAG 2.2.2) | Play is a button the person presses; Pause is the same button; speeds are presets; auto-stops; no flashing (changed-cell highlights fade over at least 400 ms and are suppressed above 2 changes per second) |
| Colour and contrast | Dash, weight and text carry every distinction (aspect kind, ghost vs live, 四化 kind); both themes and forced colours; ghost tone keeps 3:1 against the background |
| Text alternative | The readout tables and the layer table are the accessible version; the SVG is `aria-hidden` while scrubbing (A6) and labelled when at rest |
| Performance | Targets: 50 fps median and no frame over 50 ms at 4x CPU throttle on the wheel; one window request in flight; cached windows; no layout reads in the loop; the app's performance budget (SPEC 14.6) is not regressed |
| State in the URL | Scene state in the **fragment** (`#s=...`): lab, mode, control values, selected layer, lesson and step. Shareable, restorable, never sent to the server. A loaded real person's birth data is **not** put in it |
| i18n | Every string in `en` and `zh-CN`; then `corepack pnpm i18n:zh-tw` regenerates zh-TW (checked by `i18n:zh-tw --check`). Chinese terms stay in Chinese with the M8 gloss; the chart language follows the chart-language setting (ADR-0058) |
| Narrow screens | Controls under the chart at 390 px; the chart keeps 1:1; the readout becomes the second tab; no horizontal page scroll |

## 8. Privacy and security

- **Sandbox first.** `/learn` opens on a fictional sample person from a pack (never a real or famous person). Typing values is local.
- **Using a real person** is one explicit button ("Use a person's chart"). It reads the stored birth through the existing entity endpoints
  into browser memory only; a visible banner names whose data is on screen; the URL fragment omits the birth; no lesson runs on it (lessons use
  sandbox people); leaving the lab or closing the tab forgets it. On-screen use is the owner's own screen (ADR-0050, ADR-0056), so no section
  10.5 gate applies; an optional "hide the name" switch helps when sharing a screen (question 7).
- **No egress in v1.** No LLM call, no composer link, no MCP tool, no image or text export, no mirror or backup entry. A future export of a
  real person's scene passes the section 10.5 gate (`chartsMayLeave`, N1 on houses and angles) and writes an export record.
- **Routes.** POST only (Cache Storage cannot hold a POST, so typed birth data never reaches the offline cache; `no-store`); bodies never
  logged (the logger already omits queries; add a test that a window request leaves no coordinates in the log); session required; per-user
  options through `uid(req)` so multi-user needs no change; caps and a throttle against CPU abuse.
- **Typed data is not a person.** Typed values link to no entity and are not stored (v1); saved scenes (L9) would store typed values only, never an entity id, so purge has nothing to chase.
- **SVG.** Svelte renders scene nodes as attributes, never `{@html}` (the M7 rule); lesson captions are plain text through the catalog's
  escaping Markdown subset (M8.0).

## 9. Pluggability: lessons, sandbox people, relations

- **Lesson packs** (recommended: an optional `lessons` file inside M8's `guide` pack kind, so one schema and one Settings page; per locale;
  several packs, the person chooses the active one per area). A lesson is **declarative**, with no code and no expressions: `id`, `lab`,
  `sandbox` (a sample person id), `steps[]` each with `control` (which slider), `from`, `to`, `unit`, `show` (layers and keys to highlight),
  `watch` (keys), `caption` (mechanics only). Validator: closed vocabulary of controls and keys, bounds, size limits, a P2 lint on captions (a
  word list of valence terms plus a human-review flag, like M8 section 5), hostile-input fixtures.
- **Built-in lesson set (v1, drafted by an agent under M8 section 5.2, shipped with the "Draft, not yet reviewed" badge until signed off):**
  Western: (1) why the Ascendant is the time-sensitive point; (2) the Moon moves fast; (3) house systems differ with latitude (polar fallback);
  (4) longitude, 4 minutes per degree, and the time zone (including a place whose offset changed in history); 紫微: (5) how 大限 advance, one
  palace per ten years; (6) from 大限 to 流时, the stack of layers, and how 四化 fly; 八字: (7) pillars change at the 节, not on 1 January, and how
  大运 start. Illustrative captions are mechanical ("Each 大限 spans ten years; its 命宫 is the next palace in the chart's direction").
- **Sandbox people** are pack data too: fictional, with `birth`, `gender`, `place`, a label, no real names. Several per pack.
- **Relations** (`relations.yaml`) joins the 八字 chart-data files of SPEC 12.8 (declarative pairs and triples of stems and branches, a
  `source` note per table, a school may pick a set); the lab shows what the active pack lists and says when the pack has none.
- **Step units and granularity ladder** are data in the same pack family (which units exist per lab), so a school that counts differently
  changes the lab without code. The control kinds (slider, step button, play) are code.
- **Chart settings flow through**: house system, node, orb preset, aspects, bodies (Western pack); school, 四化 table, brightness (紫微 pack);
  school, boundaries, 起运 method (八字 pack). The lab prints "Options in use" (as M7 prints them).

## 10. Impossible or limited (said honestly in the UI where it bites)

| Limit | Detail and behaviour |
|---|---|
| Native Swiss in the browser | Impossible: `sweph` is a Node native addon. Hence the window route. A WASM build is possible in principle, unevaluated, not v1 |
| Offline | The lab needs the user's server. Offline it shows a plain message and keeps the last chart readable; the optional `astronomy-engine` fallback (L9) is Sun to Pluto only, no houses, labelled approximate |
| Long scrubs at fine steps | Decades by the minute is millions of nodes: impossible. Windows and tiers keep each request small; the minute slider exists only inside a day; wide scrubs are by day, month, year |
| Date range | Western 1000-3000 (SPEC 12.4); Swiss data files 1800-2399, Moshier outside (ADR-0051 measured the Moon off by up to 0.077 degrees before 1500 and 0.25 after 2100); Chiron and asteroids are marked unavailable outside the files; sliders clamp and say why. 紫微 and 八字: what their calendar libraries read; the dropped days of October 1582 are refused |
| Time zones and history | The slider is **local civil time** in an IANA zone, converted by the server. The tz database is the source and is itself less reliable before 1970; a place can have had another offset (Malaysia and Singapore were UTC+7:30 until 1982). Skipped and repeated clock times at DST changes follow the app's `compatible` rule and show a note. A "what-if UTC offset" mode is a teaching tool, not a place |
| Polar latitudes | Placidus and Koch are undefined inside the polar circle (about 66.56 degrees); Swiss returns Porphyry. The latitude slider shades that range, the chart says "Porphyry shown", the Ascendant may jump, the client does not interpolate across the break. Whole Sign and Equal stay defined |
| 紫微 without a 时辰 | No chart; the lab asks for a 时辰 (12 choices), not minutes. 流时 is a 时辰, never finer. With 真太阳时 on, the effective 时辰 boundary moves with longitude (shown as civil clock vs true-solar clock) |
| 八字 hour and month | Without a time: no hour pillar, 起运 approximate and flagged. The month pillar changes at the 节 moment (about a minute-exact), so on a 节 day the time matters and the lab shows the moment |
| School differences | 小限 start, 流月 rules, 年柱 boundary, 起运 method differ by school. The lab follows the active school and options and prints them; it offers no direction option that needs code (SPEC 12.8 declines a 大限 direction option) |
| Leap months, unequal 节 months | The month axis is a list from the server, not 30-day arithmetic |
| Retrograde loops | Trails need the window to span the loop (Mercury about 3 weeks, outer planets months to years); trail length is capped by the window |
| Accessibility of animation | A moving chart cannot be fully described to a screen reader; the tables and the settle summary are the equivalent, and nothing is conveyed by motion alone |
| Meaning | The section never says what a position, layer or relation means for a person (P2). That stays with the person and their sources |

## 11. Slicing (agent-days, like `docs/ideas/m7-chart-svgs.md`)

Each slice runs `corepack pnpm check`, adds en and zh-CN strings (zh-TW generated) and is safe to stop after. Nothing is visible to users before L8.

| Step | Scope | Tests | Days |
|---|---|---|---|
| **L0 Spike and budgets** | Pure `interpolate` module in core (unwrap, Hermite, Catmull-Rom, breaks); measure sweph cost per call and per window; measure scene build + DOM update per frame on `ChartWheel` today; fix step tiers; decide worker thread yes/no; confirm M7 amendments A1-A6 are feasible | error-budget test vs Swiss (section 12); a recorded measurement note (ADR draft) | 2-3 |
| **L1 Routes** | `POST /api/learn/sky-window` and `/api/learn/flow` (zod in core `api`), caps, throttle, LRU, typed errors, no-store, log test; flow compute for 紫微 (additive typing of `stars`, lists) | route tests (no stored person, uid scoping, 401, caps, out-of-range, polar, mode break); node at the committed instant equals `westernFacts` positions; flow item equals `ziweiFacts` horoscope | 3-4 |
| **L2 八字 flow** | Additive provider change: 流年/流月/流日/流时 pillars and 十神 for any instant, units with `from`/`to`; `relations.yaml` in the chart-data pack (schema, validator, school, docs in `docs/CHART-DATA-PACKS.md`) | goldens; flow item equals `baziFacts`; relation tables validated incl. hostile input; "pack changes only what it lists" | 2-3 |
| **L3 紫微 flow extras** | 飞化 data (if M7.2 left it), 小限 and layer lists, `age_divide`/school wiring, leap-month axis | 四化 arrows vs iztro `mutagen` for every stem; layer index arithmetic for all 12 palaces; school switch changes only what it lists | 2-3 |
| **L4 Controls kit** | `AxisSlider` (native range + twin + step buttons + play), granularity ladder, unit selector, settle logic, live region, reduced-motion switch, rAF loop with visibility pause, URL fragment state, tween helpers | keyboard unit tests (Arrow, PageUp/PageDown, Home/End, twin parse), `aria-valuetext`, settle debounce with fake timers, reduced motion, fragment round trip, axe | 4-5 |
| **L5 Western lab** | Window client (prefetch, abort, memo, settle), payload assembly (A4), wheel tween, ghost, aspect fade, readout with changed cells, what-changed strip, two modes, trails, polar and date-range UI, house compare, Moon band | SVG goldens at fixed states (natal, +10 min, +1 day, ghost, polar, date-only, southern); component tests; e2e `m85-western` | 6-8 |
| **L6 Time stack** | Layer bar, unit scrubbers, palace overlay re-label, 四化 arrows, 八字 pillar and 大运 strips, relations highlight, play | goldens per layer; keyboard e2e; `m85-timestack`; table equals picture | 6-8 |
| **L7 Lessons** | Lesson schema in the `guide` kind (after the owner's Appendix A edit), validator and P2 lint, runner UI (stepper, captions, highlighted keys, sandbox preset), 7 built-in lessons and 3 sample people (en, zh-CN) | validator fixtures (valid and invalid); lint fixtures; runner e2e; locale parity | 4-5 |
| **L8 Section shell and sweep** | `/learn` route and nav, sandbox default, "Use a person's chart" flow, banner, offline message, M8 toggle interplay (`<Hint>` on lab terms), full a11y sweep (3 locales, light/dark, forced colours, 320 px, 200% zoom), perf test, privacy e2e, ADR | all e2e in section 12 | 3-4 |
| **L9 Optional** | (a) Saved scenes: a small table with `user_id`, typed values only, mirror and backup entry; (b) `astronomy-engine` offline fallback labelled approximate; (c) horizon diagram | (a) portability guard, mirror round trip, purge neutrality; (b) fallback parity vs the 0.02 gap; (c) goldens | 4-6 |
| **Total L0-L8** | | | **32-43** |

**Thinnest useful cut:** L0, L1 (sky only), L4, L5, L8 (without the person flow), about **17-23 days**: the Western lab on a sandbox, no time stack, no
lessons. The time stack (L2, L3, L6) is the next block (10-14); lessons (L7) last, because they need M8.1 and the owner's schema edit.
Interplay: routes use `uid(req)` (MU not built); L9a carries `user_id` like M9's tables and is the only database change (schema lock and portability rules apply).

## 12. Tests and acceptance

- **Interpolation error (L0, runs in `apps/server` where sweph lives):** for each case in section 6.2, sample a window, interpolate with the
  **same core function the browser uses** at 500 deterministic instants (a fixed-seed sequence written in the test, not `Math.random`), compare
  with direct `backend.body/houses`; fail above 0.001 degrees (bodies) or 0.002 (angles, cusps); also assert breaks at polar fallback and at the
  1800 mode change, and exact equality at node instants.
- **Determinism:** the same request gives the same bytes; scene goldens (`toMatchFileSnapshot`, as M7) at six fixed states, twice.
- **Consistency:** the window node at the committed instant equals `westernFacts`; the flow item equals `ziweiFacts`/`baziFacts` at that instant;
  the chosen options and pack appear in "Options in use".
- **Granularity:** a table-driven test of the ladder in 5.3 (each input subset gives exactly the listed controls and units; `BIRTH_TIME_UNKNOWN`
  surfaces as a message, not a guess).
- **P2:** lint over every caption, relation name gloss and catalog string in the section; a test that no catalog string contains words from the
  valence list; the same `guard` as M8.
- **Accessibility and motion:** unit keyboard tests; axe in Playwright on every state in three locales, light and dark, forced colours, 320 px
  and 200% zoom; `m85-motion.spec.ts` with `emulateMedia({reducedMotion:'reduce'})` (no autoplay, no transition durations, arrows static,
  summary still announced once); live-region test (one message per settle, none per frame); a manual VoiceOver, NVDA and TalkBack checklist
  (cannot be automated), recorded in the PR.
- **Performance budget (`m85-perf.spec.ts`):** CPU throttle 4x through CDP, 120 frames of a keyboard-held slider: median at least 50 fps, no
  frame over 50 ms, one request in flight, request count below a cap per minute of dragging. Targets, to be set after L0 measurements.
- **Privacy (`m85-privacy.spec.ts`):** loading a person leaves no birth data in the URL, fragment, `localStorage`, Cache Storage or the server
  log; the section issues no LLM, export or MCP request; closing the lab clears memory; closed section makes no `/api/learn` call.
- **E2E names:** `m85-western.spec.ts`, `m85-timestack.spec.ts`, `m85-lessons.spec.ts`, `m85-a11y.spec.ts`, `m85-motion.spec.ts`,
  `m85-privacy.spec.ts`, `m85-perf.spec.ts`.
- **Acceptance sentence:** Dragging, stepping or typing a date, time, time zone, latitude or longitude redraws the Western wheel within the frame
  budget, with planets within 0.001 degrees and angles and cusps within 0.002 of the server's numbers and the committed chart shown as a ghost;
  the 紫微 and 八字 time stacks step through 大限, 小限, 流年, 流月, 流日 and 流时 with the finest layer enabled only when a time is given; every control
  has a numeric twin, keyboard and screen-reader support; reduced-motion users get no autoplay and instant steps; the section writes nothing to the
  record and sends nothing out; and no text it shows interprets a chart (P2).

## 13. Risks and unknowns

| Risk / unknown | Why | Mitigation |
|---|---|---|
| M7 scene not animation-ready | Path strings, no overlay input, label layout unstable | Ask for A1-A6 now (cheap in M7.0, costly later); L0 proves feasibility on today's `ChartWheel` |
| Synchronous sweph blocks the server | Native call on the main thread | Caps, per-request work limit, throttle, worker thread if L0 says so |
| Jank on phones | Svelte updates plus layout per frame | Numbers-only nodes, one rAF loop, frame mode, perf test at 4x throttle; drop trails and ghost ticks on low-end first |
| Label flicker and cluster jumps | `layoutBodies` re-solves every frame | A5 hysteresis; test with ten bodies inside 20 degrees |
| Interpolation wrong at edges | Wrap, stations, polar breaks, data-file boundary | Breaks, the enforced budget test, typed reasons |
| P2 drift | Captions, relation names (刑, 害), "what changed" sentences | Declarative lessons, lint, literal glosses (M8 rule 7a), human sign-off, no valence words in templates |
| Lesson volume and review | Seven lessons in two languages, the owner is the reviewer | Small built-in set, draft badge, tranche sign-off, packs let others contribute |
| M7 and M8 slip | Hard dependencies | The thinnest cut needs only M7.0-M7.1 and M8.0; time stack waits for M7.2/M7.3 |
| Time-zone surprises | Pre-1970 data, gaps and overlaps, Intl differences between server and browser | Server converts; browser displays server labels; visible notes; `compatible` rule |
| Scope creep | Horizon diagram, synastry, progressions, sound | The COULD list is closed for v1; LATER bundle |
| A person uses the lab on a client in front of others | Names on screen | Banner, optional hide-name switch; no new egress |

Unknowns: sweph cost per call and window; per-frame cost of the M7 scene; native range thumbs at 4-minute resolution on touch screens (may need a
fine-adjust twin); screen-reader behaviour of settle announcements; the exact `iztro` `stars` output per layer under pack-changed tables.

## 14. Questions for the owner (answer "defaults ok" to take all)

1. **Real people or sandbox only.** (a) Sandbox by default; "Use a person's chart" is an explicit act, memory only, no lessons on it. (b) Sandbox
   only in v1. (c) Real people by default. **Recommended: a.**
2. **Saved scenes.** (a) Not in v1: share by URL fragment; saved scenes as optional last slice L9a (typed values only). (b) In v1. **Recommended: a.**
3. **Which animation extras in v1.** (a) MUST and SHOULD rows of section 5 except the horizon diagram; COULD later. (b) MUST only. (c) Everything,
   including the horizon diagram. **Recommended: a** (trails and house compare are the first to cut).
4. **Lesson container.** (a) An optional `lessons` file inside M8's `guide` kind (one Appendix A edit by you, one Settings page). (b) A separate
   `lesson` pack kind. **Recommended: a.**
5. **Position source.** (a) Window route with Hermite nodes from the server (section 6.2). (b) `astronomy-engine` in the browser as primary. (c) WASM
   Swiss. **Recommended: a**; `astronomy-engine` only as the offline fallback in L9.
6. **Who writes the built-in lessons.** (a) An agent drafts under M8 section 5.2, ships with the draft badge, you sign off per tranche; zh-CN written
   from sources, zh-TW converted. (b) You write them. (c) Hidden until reviewed. **Recommended: a** (same as M8 question 5).
7. **Real-person safeguards.** (a) No extra gate on your own screen, plus a "hide the name" switch. (b) A confirmation for `is_client` people.
   **Recommended: a.**
8. **Conventions.** Should 小限, 流月, 年柱 and 起运 follow the active school and chart-data pack? (a) Yes, always; the lab prints the options in use.
   (b) The lab has its own fixed convention. **Recommended: a.**
9. **Relations table (合冲刑害).** (a) A new `relations.yaml` chart-data file, built-in default written from a cited source, school-selectable.
   (b) Leave relations out of v1. **Recommended: a**, with the file marked draft until you confirm its source.
10. **Amendments.** Ask M7 for A1-A10 now (section 4) so the scene is built animation-ready. (a) Yes. (b) Retrofit later. **Recommended: a.**
11. **Name.** Keep "M8.5" for the milestone and rename M8's slices M8.5/M8.6 when that plan is next edited (a), or call this milestone M8.7 (b).
    **Recommended: a.**

## 15. Ready-to-paste SPEC.md roadmap row (SPEC section 16; SPEC.md is owner-owned, so this is text only)

```
| **M8.5 Learners' section** | A separate Learn section: a sandbox with fictional sample charts and sliders for date, time, time zone, latitude and longitude that redraw the Western wheel (the committed chart shown as a ghost, aspect fades, a readout that marks what changed); a layered time stack for 紫微斗数 (大限, 小限, 流年, 流月, 流日, 流时) and 八字 (大运, 流年, 流月, 流日, 流时) with 四化 and pillar relations; every input optional and the granularity adapts to what is given; lesson packs (mechanics only, several per area, the person chooses); reuses the M7 renderers and the M8 hints and guides; en, zh-CN, zh-TW | Interpolated positions agree with the server (Swiss) within 0.001 degrees (bodies) and 0.002 (angles, cusps); deterministic SVG snapshots; every control has a numeric twin, keyboard and screen-reader support, reduced motion honoured; nothing is written to the record or sent out; no app-written interpretation (P2) |
```

Other SPEC touch points (owner edits): 12.8 (`relations.yaml` among the 八字 chart-data files); section 6 and Appendix A (`lessons` and `sandbox` files of the `guide` kind, if question 4 is a).

## Appendix A. What was read, and what was not

Read: `docs/AGENT-RULES.md`; SPEC sections 2, 12.4, 12.5, 12.6, 12.8, 16 and the headings of 9 and 10.5 (parts); `docs/ideas/m7-chart-svgs.md`
(sections 1, 4.1, 4.2, 5.1, 5.4, 6, 11, 12, 13) and `docs/ideas/m8-beginner-mode.md` (sections 1, 3.6, 7, 8, 9); ADR-0051 (parity and measured gaps);
`packages/core/src/providers/{ephemeris,ephemeris-astronomy,chart,types,wall,ziwei,bazi,western}.ts` (headings and the parts quoted); `apps/server/src/context/{charts-route,routes}.ts`,
`apps/server/src/ephemeris/swiss.ts` (outline) and `swiss.test.ts` (the parity tests); `apps/web/src/lib/charts/{wheel,payload}.ts`, `OrientationDial.svelte` (slider part),
`service-worker/index.ts` (header), `log.ts` (header); type definitions of `iztro` 2.6.4 and `lunar-typescript` 1.8.6 in `node_modules`.

Not verified: any timing (sweph per call, scene build, frame cost, route latency); the Hermite error figures (hand estimates from the standard bound
and rough amplitudes of the Moon, Mercury and True Lilith terms); iztro's actual `stars` output per layer; browser behaviour of native range inputs
at fine steps; screen-reader announcements; the availability, licence and size of any Swiss WASM build; the history of Malaysian time offsets (stated
from general knowledge; the tz database is the authority the app would use); WCAG wording (2.2.2, 2.3.1, 2.5.7, 2.5.8 cited from memory of WCAG 2.2);
nothing was run, and no web search was made.

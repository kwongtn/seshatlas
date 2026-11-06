# M8.5 ideas: learners' section (sliders, time stack, lessons)

Status: **Ideation, 2026-11-06, for the owner. Not started, and not to be started before M7 and M8 are built.** The owner asked for "a full
separate section" where sliders (or similar) let a person drag values and watch how the chart changes: Western natal planetary alignment,
紫微斗数 and 八字 time layers (大限 / 小限 / 流年 / 流月 / 流日), dates and times all optional, plus best practices and what is impossible.
The request sentence was cut off after "affects"; I read it as "affects the chart". Facts about this repository come from reading the files
named in section 2 on 2026-11-06; nothing was run or measured. Numbers marked "estimate" are derived by hand and are what the first slice
(L0) must confirm. Section 14 has the questions; section 15 records that the roadmap row is already in SPEC section 16. The owner answered
on 2026-11-06 (box below); the rest is still ideation.

Naming: M8's own plan numbers its slices M8.0 to M8.6 (M8.5 there is "Backgrounds, tranche 1"). To avoid two things called M8.5, the slices
below are **L0 to L8** (the post-v1 follow-up is called L9). The milestone keeps the owner's name, M8.5; the M8 plan's slice names can change when that plan is next edited.

> **Decisions of 2026-11-06 (owner answers; decisions, not recommendations)**
>
> 1. Sandbox with a fictional chart by default; a real person only by explicit opt-in. **Saved scenes are not in v1**: a labelled post-v1 follow-up (section 11, last row).
> 2. The time stack gains **流时 -> 流分 (10 min) -> 流秒 (50 s)** below 流日. The last two are an **extension by analogy**, not common usage, no classical source: a visible
>    "not in common use" note on the control, **off by default**, a toggle and a granularity selector (decade / year / month / day / 时辰 / 10-minute slice / 50-second slice).
>    The slice rule is pack data, not code (5.4).
> 3. Scene time defaults to **now**; with detail layers on it **follows the real clock** until the learner grabs a control; **Follow now** returns to live (5.5, 6.5).
> 4. Lessons: an optional file in M8's `guide` pack kind; an agent drafts, draft badge, owner signs off. **At the very end of the project** users get to generate their own
>    YAML packs (not a milestone, not specced here): the formats must stay stable and schema-validated (section 9).
> 5. M7 amendments A1-A10: **not now.** The orchestrator must raise them with the owner once M7 is finished (section 4 shows what is gated).
> 6. The roadmap row is applied to SPEC section 16 (section 15). The other SPEC touch points are **not** authorised and stay pending.

## 1. Summary and recommendation

- **What.** A top-level **Learn** section (`/learn`), a sandbox with a fictional sample person, in three labs on one set of controls:
  a **Western lab** (date, time, time zone, latitude, longitude sliders; the wheel moves, the committed chart stays as a ghost, aspects fade in
  and out, a readout table highlights what changed), a **紫微 time stack** and a **八字 time stack** (a layered scrubber 大限 -> 小限 -> 流年 ->
  流月 -> 流日 -> 流时, then the optional 流分 and 流秒, palaces re-labelled, 四化 arrows, pillar strips), and **lessons** (curated scenes as pack data).
  Scene time starts at **now** and follows the real clock while detail layers are on.
- **Where the numbers come from (the key decision, section 6).** The native Swiss Ephemeris cannot run in a browser. Recommendation:
  **a "window" route**: the server (Swiss, the same numbers as every saved chart) returns nodes for a time window; the browser interpolates
  them at 60 fps with cubic Hermite (bodies, using the speed Swiss already gives) and a fine grid (angles and cusps). Estimated error is far
  inside a budget of **0.001 degrees for bodies and 0.002 for angles and cusps**, enforced by a test against direct Swiss calls. No WASM, no
  second ephemeris in v1. `astronomy-engine`, already a dependency of core, is a later offline fallback, labelled approximate.
- **紫微 and 八字 need no interpolation.** Their layers are discrete (a decade, a year, a lunar month, a day, a 时辰). One batch route returns
  the layer items for up to 64 instants; `iztro` and `lunar-typescript` stay on the server, as today, and the browser bundle stays free of them.
  Each item carries its own unit boundaries, so the client never does calendar arithmetic (leap months and 节 make months unequal).
- **流分 and 流秒 are an extension by analogy (5.4).** 12 slices of 10 minutes in a 时辰, 12 of 50 seconds in a slice; each slice maps to a palace by iztro's own
  "parent plus ordinal" rule repeated; no classical source, said on the control, off by default, rule in pack data. 八字: no sub-hour layers recommended.
- **Reuse, not rebuild.** The M7 scene builder draws every frame (stable keys already promised); M8's `<Hint>`, glossary keys and `guide` pack
  machinery explain and host the lessons. Section 4 lists what M7 and M8 must add for this (requested amendments, not edits).
- **Pluggable (owner rule).** Lessons, sandbox sample people, the 八字 relations table (合冲刑害), step units and the 流分/流秒 slice rule are data in packs; several
  per area, the person chooses. Aspects, orbs, bodies, 四化 tables, schools and houses follow the person's active chart settings and packs.
- **Sandbox by default.** A fictional person; loading a real person's chart is an explicit act, kept in browser memory; nothing is stored, no
  scene is saved (saved scenes are post-v1), no LLM egress, no export (section 8). Scene state lives in the URL **fragment**, never the query.
- **No interpretation (P2).** The section shows mechanics and computed facts: degrees, houses, aspects as angles, which star flies where,
  which branches form a named relation. Lessons are linted like M8 glossary text.
- **Accessible motion.** Native range inputs with numeric twins, `aria-valuetext` in plain words, one debounced live-region summary per
  settle, play never starts by itself, `prefers-reduced-motion` gives instant steps, nothing is conveyed by motion alone (section 7). The **live clock**
  is not playback: it has a Pause, updates are discrete under reduced motion, ticks are never announced one by one (5.5).
- **Effort:** about **41-53 agent-days** for L0 to L8 (was 32-43 before the 2026-11-06 answers: live clock about +3.5, finer layers and the granularity
  selector about +6); thinnest useful cut (Western lab with the live clock, no lessons, no time stack) about **20-26**. The post-v1 follow-up
  (saved scenes and the rest of L9) is not counted. Medium-low confidence: the unknowns are sweph cost per call, label stability under
  animation, and how much lesson text the owner will review.
- **Top 3 risks:** (1) M7's scene is not built for animation (no overlay input, path strings instead of numbers): the owner defers A1-A10 until M7 is
  finished; if they are never adopted M8.5 carries a lab-local adapter (+3-5 days). (2) A blocking synchronous `sweph` call per window: a large window
  stalls the server. (3) P2 drift in lesson captions and in the names of relations (刑, 害 read as value judgements), and 流分/流秒 read as established practice.

## 2. What exists today (read in the code, 2026-11-06)

| Area | Fact | Consequence for M8.5 |
|---|---|---|
| Ephemeris interface | `packages/core/src/providers/ephemeris.ts`: `EphemerisBackend.body({body, jd, ayanamsa})` gives `lon, lat, speed, mode`; `houses({jd, lat, lon, system, ayanamsa})` gives `used, cusps[12], asc, mc, vertex`; typed `ok:false` reasons | The window route is a loop over these two calls; speed is already there (Hermite) |
| Swiss backend | `apps/server/src/ephemeris/swiss.ts`, `sweph` 2.10.3-8 in `apps/server/package.json` only; registered at boot; data 1800-2399 bundled (SPEC 12.8) | Native, Node-only, synchronous: cannot be sent to the browser |
| Browser-safe backend | `ephemeris-astronomy.ts`: `astronomy-engine` 2.1.19 (MIT) in core; Sun to Pluto only; no houses, nodes, Lilith, asteroids, sidereal | Usable as an approximate fallback; ADR-0051 measured it against Swiss: 0.0057 degrees (1950-2050), 0.0183 (1900-2100, the Moon) |
| Western chart | `westernFacts(input, opts)` in `western.ts`, synchronous, pure given a backend; takes `ProviderInput.birth`, not an entity; `aspectBetween`, `resolveOrbs`, `positionsAt` exported | A chart for typed birth data needs no stored person at the compute level; the client can compute aspects from interpolated longitudes with the same pure functions and the pack's aspects and orbs |
| Independent house maths | ADR-0051: an independent Placidus (astronomy-engine sidereal time + semi-arc iteration) matched Swiss within 0.0042 degrees for Asc, MC and four cusps; only in a test script | Closed-form local angles are feasible later (optional preview), not needed in v1 |
| Chart routes | Only `GET /api/entities/:id/charts` (stored entity, ETag from provider cache keys) and `GET /api/context?datetime&tz` (sky, no birth, no houses) | **No route computes a chart from ad-hoc birth data.** New routes are needed |
| 紫微 | `ziwei.ts`: `ziweiFacts` is async, `iztro` 2.6.4 imported lazily; payload `horoscope` has `decadal`, `age` (小限, with `nominalAge`), `yearly`, `monthly`, `daily`, `hourly`, each with `index`, 干支, `palaceNames[12]`, `mutagen[4]`; `stars?: unknown` is untyped. iztro also declares `decadalList()`, `yearlyList(palace)`, `monthlyList(year, fixLeap)` (types read, not run). In `FunctionalAstrolabe.js` the chain is `dailyIndex = monthlyIndex + (lunar day - 1)`, `hourlyIndex = fixIndex(dailyIndex + 时辰 branch index)`, and the scope object ends at `hourly` (read, not run) | All layers exist for any date; stars (流耀) need typing; options `year_divide`, `horoscope_divide`, `age_divide`, `late_zi_next_day`, `school` already steer them. **Nothing exists below the 时辰**: 流分 and 流秒 are new pure code (5.4) |
| 八字 | `bazi.ts`: four pillars, `da_yun` (10 cycles with start and end age and year, `forward`, 起运 `start`), `liu_nian` for the as-of year only. `lunar-typescript` 1.8.6 declares `getLiuNian`, `getLiuYue`, `getXiaoYun`, `getTimeInGanZhi` | 流年 beyond one year, 流月, 流日, 流时 pillars and their 十神 are an additive provider change; no 合冲刑害 table exists anywhere (grep) |
| Browser bundle | `apps/web/src/lib/charts/payload.ts`: type-only imports "keep iztro and the ephemeris out of the browser bundle"; wheel geometry in `wheel.ts` is pure (house 1 at 9 o'clock, so the sign ring rotates as time passes) | Keep that rule: the server computes, the browser interpolates and draws |
| Slider precedent | `reading/OrientationDial.svelte`: `role="slider"`, keyboard, `aria-valuetext`, numeric twin field | Reuse the pattern and its tests; native `<input type="range">` for linear controls |
| Time handling | `core/src/time.ts`: IANA zones, never the browser's; `zonedTimestamp` with Temporal-style `compatible/earlier/later/reject`; `wall.ts` | The server converts wall clock to instant; the client only displays. **The as-of clock is read in the chart's zone today** (`wallParts(asOf, input.tz)` in `ziwei.ts` and `bazi.ts`), so "now where the viewer is" needs an additive input (5.5) |
| Offline | `service-worker/index.ts` caches authenticated **GET** `/api` JSON network-first | Typed birth data must travel by **POST** (Cache Storage cannot hold it) |
| Logging | `log.ts`: method, path, status, duration; no query | Still use a POST body; a request body is never logged |
| Guards | `check-no-randomness.mjs` (P1), `corepack pnpm guard` (P2/P10), `i18n:zh-tw` | No `Math.random` in animation code; lessons pass a P2 lint |

## 3. Principles that apply (SPEC section 2)

| P | Meaning here |
|---|---|
| P1 | No random scene, no "surprise me" button, no jitter. Sandbox start values are fixed pack data. The no-randomness guard covers the new code. The real clock enters only through one injectable clock service (5.5) |
| P2 | Readouts and captions state mechanics only. "Moon trine Sun, orb 1.2" yes; "an easy aspect" no. The 四化 labels and 合冲刑害 names are names (glossed literally by M8's rule), never verdicts |
| P3 | A scene stores inputs, never outputs, so every number is recomputed under the person's current options. Live mode is a mode, not a stored instant |
| P4 | Lessons, sandbox people, relations, step units are packs, loaded by the code path built-ins use |
| P5 | Local-first: the lab needs the user's own server for the ephemeris; offline it says so (section 10) |
| P6/P7 | Nothing leaves without an action; no LLM, no export, no MCP tool in v1. A later image or text export of a real person's scene passes the section 10.5 gate and is recorded |
| P8 | The time axis is a generic "axis of units" so a new method can add one; Western is not special-cased |
| P9 | A user's lesson pack is an additional pack beside the built-in one; it edits nothing |
| P10 | Nothing here writes to the record. Saving a scene is post-v1 (L9a) and would be a person's action. The "what changed" strip is arithmetic, labelled as such |

## 4. Dependencies and requested amendments

**Order.** M8.5 comes after M7 and M8. It needs: M7.0 (scene core, keys, serialisers), M7.1 (Western complete, transit ring), M7.2 (紫微 chart,
period switch), M7.3 (八字 picture; without it the 八字 lab shows tables only), M8.0 (`<Hint>`), M8.1 (`guide` pack kind, validator, P2 lint,
registry, Settings page) and M8.4 (chart glossary keys). The M7 "thinnest cut" skips M7.3. **M8.5 reuses the M7 renderers and the M8
hints and guides; it adds no second wheel, palace grid, glossary or popover.**

**Requested amendments to the M7 plan: deferred (owner, 2026-11-06).** The owner does not decide A1-A10 now. **The orchestrator must raise them with the
owner once M7 is finished, so the owner can decide then.** This document does not edit M7. The list stays as the proposal to put to the owner:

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

**What the deferral gates, and what M8.5 does meanwhile.** M8.5 cannot start before M7 and M8 anyway, so the open point is what it assumes at its start:
**it plans as if A1-A10 are not adopted** (build against M7's renderers as they are) and uses an amendment if the owner adopts it.

| Amendments | Gate these slices | Without them M8.5 can |
|---|---|---|
| A1-A6 (overlay layer, numeric nodes and rotate group, `diffScenes`, assembled payload, stable labels, frame mode) | L0 (feasibility), L5 (Western lab), the animated half of L6 | L0 measures M7 as built. L5 redraws once per settle (no tween), draws the ghost as a second layer from lab code, uses a lab-local `diffScenes` over the stable keys and a lab-local payload adapter; tweening at 60 fps follows if A2/A5 land. If never adopted, L5 and L6 together grow about 3-5 days (hand estimate) |
| A7-A8 (紫微 `period` input, 飞化 arrows MUST, typed `stars`) | L6 (arrows); L3's data side is not gated | L3 computes 飞化 and 四化 from `mutagen` itself; L6 draws arrows as an overlay on the M7.2 grid; flowing stars (流耀) wait |
| A9 (八字 `flow` rows, relation marks) | the 八字 half of L6 | tables and a lab-local strip, no 八字 picture rows |
| A10 (`data-key`, `data-term`, `learn.*`) | L7 | lessons highlight by the existing stable keys; the namespace is a rename later |

Not gated: L1, L2, L3 (data), L4 (controls kit and live clock), L8 (shell), the lesson schema.

**Requested amendments to the M8 plan:** (a) the `guide` pack schema gets an **optional `lessons` file** and an optional `sandbox` file (fictional
sample people) beside glossary and background (decided in question 4 of section 14; the SPEC edit is still pending), and its P2 lint covers lesson captions; (b) glossary terms for
the lab's own words (`learn:ghost`, `learn:settle`, `ziwei-layer:流月`, `bazi-relation:六冲` and so on) join the M8.4 term list; (c) `<Hint>` must work
inside a focus-managed panel that also holds a slider (no focus theft while a slider has focus).

## 5. Feature catalogue

Levels: MUST (v1), SHOULD (v1 if time), COULD or LATER.

### 5.1 Western lab

| Feature | Level | Notes |
|---|---|---|
| Controls: date, time of day, time zone (IANA picker; "what-if UTC offset" slider as a teaching mode), latitude, longitude, house system select | MUST | Each with a numeric twin (section 7). Time zone changes the **instant** for the same clock reading; the lab says so in words |
| **Scene time starts at now** and, while time of day is shown, follows the real clock (the Western lab opens live); grabbing any control makes it manual and **Follow now** returns to live | MUST | 5.5; the sandbox place keeps two clocks visible; cost in 6.5 |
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
| Layer bar: **大限** (10 years, a palace each) -> **小限** (age, one palace per year) -> **流年** (year) -> **流月** (month) -> **流日** (day) -> **流时** (时辰) -> optional **流分** (10 min) -> **流秒** (50 s), see 5.4; choosing a layer re-rotates the palace overlay: the layer's 命宫 and role names (`palaceNames`), its four 四化, its flowing stars | MUST | M7.2 period switch plus A7/A8; the table twin lists the same facts |
| One **scrubber per unit**, lower layers constrained by higher ones (month inside the chosen year, day inside the month) | MUST | Items come from the server with their own `from`/`to`, so lunar leap months and unequal 节 months need no client arithmetic |
| **四化 arrows** animate in the fixed order 禄 -> 权 -> 科 -> 忌 (stroke draw-on) from the layer's 命宫 stem to the palace holding each star | MUST | Under reduced motion: all four arrows static with numbers 1-4 and text labels |
| **Granularity selector** (大限 / year / month / day / 时辰 / 10-minute slice / 50-second slice; the last two only behind the extension toggle, 5.4), keyboard stepping (Left/Right = one unit, PageUp/PageDown = one layer-up unit), play/pause with speed presets | MUST | Play never starts by itself; stops at the end of the range; no loop by default |
| **八字**: natal four pillars; 大运 as a horizontal strip with 起运 age and the current cycle marked; flowing 流年/流月/流日/流时 pillars appended under the natal four with their 十神 (no sub-hour pillars in v1, 5.4) | MUST | Provider additive change (L2) |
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
| 流时 | + as-of time of day (a 时辰; defaults to now) | | |
| 流分, 流秒 (optional, 5.4) | + as-of minute, second | | any classical source or common use; 紫微 only in the built-in pack, none for 八字 |

Two separate optional dimensions: **what the person knows about the birth** and **what the learner chooses for the as-of moment**. The as-of moment
defaults to now (5.5), so a time of day is always present; the granularity selector offers decade / year / month / day / 时辰 and, only while the
extension toggle is on, the 10-minute and 50-second slices.

### 5.4 Finer layers: 流分 and 流秒 (an extension by analogy)

Asked for below 流日: 流时 (one 时辰, 2 h), **流分** (the 120 minutes split into 12 slices of 10 minutes, one per palace) and **流秒** (a 流分 slice split into 12 of
50 seconds). Widths are derived, not fixed: each parent has `count` children (12 built in, or `palace_count`), so a pack with another count changes the widths.

**Status, said on the control.** 流时 is established (iztro has it). 流分 and 流秒 have **no classical source I know of** and are not in common use (general knowledge,
not checked; the nearest classical subdivisions I know are the 初/正 halves and the 刻, neither is twelve). They show how the layering rule behaves when repeated. Each
control carries a plain, visible note: "Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid
or invalid." Off by default; a toggle ("Show 流分 and 流秒") switches them off again (a selector at 流分 or 流秒 falls back to 时辰); the app writes no interpretation (P2).

**Mapping to palaces (紫微), from the code.** iztro's chain is "parent index plus the child's 0-based ordinal" (section 2, 紫微 row), so the analogy repeats it twice. With `t` =
seconds since the 时辰 began on the used clock (after the 真太阳时 shift when that option is on) and `H` = the 流时 palace index:

| Layer | Slice | Branch | Palace index |
|---|---|---|---|
| 流分 | `k = floor(t / 600)`, 0..11 | 子 + k | `(H + k) mod 12` |
| 流秒 | `j = floor((t mod 600) / 50)`, 0..11 | 子 + j | `(H + k + j) mod 12` |

`palaceNames` rotate with the index as for 流时. The layer's 四化 needs a stem: default **五鼠遁 applied to the parent's stem** (as the hour stem comes from the day stem);
the alternative, inherit the parent's stem, is a pack choice. The first slice of each parent shares its palace. Example 子时: 23:00-23:10 子, H; 23:10-23:20 丑, H+1; ...
00:50-01:00 亥, H+11. Edges: (a) under the default `current` day convention the 流日 changes at 00:00, so inside 子时 H grows by 1 and the walk **skips one palace at
00:00**; with `late_zi_next_day` the day changes at 23:00 and it is continuous (derived by reading the code, not run; L3's table pins it). (b) The rule is clock-only: **no sunrise, sunset
or latitude enters**; the longitude enters only through the 真太阳时 shift. (c) 流秒 is finer than any recorded birth minute and than a 真太阳时 shift; the note says so. (d) iztro's
flowing stars (流耀) stop at 流时: the sub-layers show palace names and 四化 only.

**八字: none recommended.** The hour pillar is the 时辰 branch plus a stem by 五鼠遁 from the day stem. The same analogy gives a sub-hour pillar (branch 子 + k, stem by 五鼠遁
from the hour stem; again for seconds): well defined, but nothing in 八字 reads below the hour pillar and the relations lab (合冲刑害) would fire twelve times as often against
nothing to compare with. **Recommendation: 八字 stops at the hour pillar in v1**; the rule format can express a 八字 sub-hour rule so a pack may add one; the 八字 selector
ends at 时辰 with a plain line saying why (question 12).

**Where the rule lives (P4, swappable).** `slices.yaml` in the 紫微 chart-data pack (a 八字 pack may carry one): per child layer `id`, `parent`, `count` (2-24 or `palace_count`),
`palace: { anchor: parent_index | natal_ming, step: 1 | -1 }`, `stem: five_rats | inherit_parent`, `classical: false` and a per-locale `note`, which the validator **requires** when
`classical` is false (the note cannot be dropped). Closed vocabulary, no expressions, size limits, hostile-input fixtures. The pure mapping function lives in `packages/core` and
runs on the server and in the browser.

### 5.5 Scene time: now, and live follow

| Topic | Rule |
|---|---|
| Default | The scene opens at **now**: the viewer's current local civil time through one injectable `Clock { now(), after(ms, fn) }`, the only reader of `Date.now` (a guard checks). The Western lab opens live (the angles move); the stacks open at day granularity and go live when 时辰 or finer is chosen |
| Time zones | Two clocks, both shown, never mixed silently. **Your clock:** the viewer's IANA zone, read once from `Intl` to pick a default (the only use of the browser's zone, never for arithmetic), shown in the zone control, editable. **The place's clock:** the sample place is pack data: a fictional name and coordinates with a real IANA zone for the offset rules. The instant is real; houses and angles use the place's coordinates; the readout shows both ("14:35 your clock, Europe/London; 21:35 at Sampleton, Asia/Kuala_Lumpur"); the time-of-day control edits the **place's** civil clock; "use my zone for the place" swaps the zone and keeps the fictional coordinates, saying so. No geolocation API, ever. 紫微 and 八字 read the as-of clock in the viewer's zone by default, with a selector for the chart's zone (additive provider input `as_of_tz`, L1/L2) |
| Follow rule | Live runs only while scene time is "now" and the granularity is finer than a day. Grabbing any time control (slider, twin field, step button, play, lesson step) switches to manual at the current value; **Follow now** returns to live; **Pause** (the same button, text label, not colour alone) stops it |
| Cadence | By the finest active layer: 流秒 on = every second; 流分, 时辰 or time of day = on the minute (a 流分 slice still changes at its 10-minute edge; the minute tick keeps the clock honest and moves the Ascendant about 0.25 degrees); date-only = no ticking. Ticks are scheduled to the next boundary from the clock, not a drifting interval, and re-synced after sleep or a clock change |
| Hidden tab | No ticks while `document.hidden`, no catch-up replay; on return one jump to now |
| Reduced motion | Discrete: each tick applies at once, no tween, no wheel sweep, no highlight fade; the chart redraws only when a displayed value changes (a slice edge or the Ascendant's displayed minute); the seconds text still updates. Live never autoplays (the person opens the Western lab or picks a detail layer) and Pause is always on screen (WCAG 2.2.2). The lab's own "Reduce motion" switch still wins |
| Announcements | The clock readout is `role="timer"` (not announced). One polite live message at most every 60 s, only when 流时 or a coarser layer changes; 流分/流秒 and Western minute changes are never announced by themselves; a "read the current state" button gives the summary on demand |
| URL and state | Live is a **flag** in the fragment, not an instant: a shared link opens live at the recipient's now. Manual mode writes the instant. **Freeze this moment** turns live into a fixed instant before sharing. The URL is never rewritten per tick. Lessons use fixed instants and are never live |

## 6. Architecture: where the numbers come from

### 6.1 Options for the Western positions

| Option | For | Against | Verdict |
|---|---|---|---|
| 1. One API call per slider value | Simplest; always authoritative | A drag is 60 events per second: latency, flooding, jank; sweph is synchronous and blocks the event loop | No |
| **2. Window route + client interpolation** | Same numbers as every saved chart; every body, node, Lilith, asteroid, sidereal option and house system; one implementation; works for the polar fallback | Needs the server (no offline lab); one request per window; edge refetch logic | **Recommended** |
| 3a. `astronomy-engine` in the browser | Already in core, MIT, no latency, works offline | 0.01-0.02 degrees off Swiss (can flip a displayed arc minute); no houses, nodes, Lilith, asteroids, sidereal; houses still need new code | Fallback only (post-v1 L9) |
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
Sub-layers are never requested: each 时辰 item carries `from`/`to` and the `slices` rule in use, and the core mapping function (5.4) derives 流分 and 流秒 on either
side. `as_of_tz` (default the viewer's zone) is an additive input (5.5).

### 6.4 Rendering and animation

- **One state, one loop.** A single `$state` holds the control values; one `requestAnimationFrame` loop runs only while something changes
  (drag, play, tween), pauses on `document.hidden`, and stops at rest. Each frame: interpolate -> assemble payload (A4) -> `buildScene` ->
  Svelte updates keyed nodes (attributes only). Estimate: well under 4 ms of script per frame on a laptop for about 300 nodes (**target, to be
  measured in L0**).
- **No animation library.** Svelte reactivity, CSS transitions and `Element.animate` (Web Animations) for one-shot effects (aspect fade, arrow
  draw-on), JS interpolation only for slider-driven positions. Compositor-friendly properties (`transform`, `opacity`). A library (GSAP, d3)
  buys nothing here and adds size and licence work.
- **Scene discipline.** Numbers in nodes (A2), keys stable, no `Math.random`, no `Date.now` in builders; time enters only as the state value.

### 6.5 Cost of live mode

- **Western (window route).** One window covers about `now - 2 h` to `now + 24 h` (Moon at 6 h nodes, angles at 4 minutes). A tick interpolates in the browser with the same core
  functions, so **a tick makes no server call**. The next window is prefetched when the cursor passes 75% of the current one (the 25% edge rule of 6.2): about one window request
  per 18 hours of live time, plus one when zone, place or options change. No per-tick "exact" request: live values carry a small "interpolated" tag; the exact request fires when the
  learner pauses or grabs a control (the settle rule of 6.2), so the per-session throttle never sees live traffic.
- **紫微 and 八字.** One flow request returns the next 12 时辰 items (up to 64 instants), about one request a day of live time; 流分 and 流秒 come from the core mapping function, so no
  request per slice.
- **CPU and battery.** At most one scene build per second (only with 流秒 on), far under the drag budget of 6.4; nothing runs while the tab is hidden.

## 7. UX, accessibility and performance practices

| Topic | Rule |
|---|---|
| Control type | Native `<input type="range">` for linear controls (keyboard, touch, forced colours, screen readers for free); `role="slider"` only for the dial (existing pattern). Styled with CSS; ticks via `<datalist>` where useful |
| Dragging is never required (WCAG 2.5.7) | Every slider has a numeric or date/time twin (native `type="date"`/`"time"`, text field with `inputmode` for degrees and offsets), and minus/plus step buttons. Targets at least 44 px (24 px is the AA floor) |
| Keys | Arrow = one unit; PageUp/PageDown = the next larger unit (hour, day, month, year; stated in the visible help); Home/End = range ends; the handler overrides the browser's 10% jump. Layer bar: roving tabindex, Left/Right |
| Names and values | `aria-label` from the catalog; `aria-valuetext` in plain words ("14:35 on 2 March 1995, Asia/Kuala_Lumpur, UTC+8"); the unit and the bounds in the label |
| Announcements | One **polite** live-region message per settle (about 300 ms after the last change), built from catalog templates from `diffScenes`: "Ascendant 12 deg Cancer 34 min; Moon now in house 5; 2 aspects formed, 1 lost". Never per frame; never a verdict. Live ticks follow 5.5 (at most one per 60 s) |
| Reduced motion | `prefers-reduced-motion: reduce`: no autoplay, no tween (values apply at once), no trails animation, arrows static and numbered; step buttons stay. The lab also has its own "Reduce motion" switch that wins over the OS setting in either direction. Live ticks apply at once (5.5) |
| Play and pause (WCAG 2.2.2) | Play is a button the person presses; Pause is the same button; speeds are presets; auto-stops; no flashing (changed-cell highlights fade over at least 400 ms and are suppressed above 2 changes per second) |
| Colour and contrast | Dash, weight and text carry every distinction (aspect kind, ghost vs live, 四化 kind); both themes and forced colours; ghost tone keeps 3:1 against the background |
| Text alternative | The readout tables and the layer table are the accessible version; the SVG is `aria-hidden` while scrubbing (A6) and labelled when at rest |
| Performance | Targets: 50 fps median and no frame over 50 ms at 4x CPU throttle on the wheel; one window request in flight; cached windows; no layout reads in the loop; the app's performance budget (SPEC 14.6) is not regressed |
| State in the URL | Scene state in the **fragment** (`#s=...`): lab, mode, control values, selected layer, lesson and step. Shareable, restorable, never sent to the server. A loaded real person's birth data is **not** put in it. Live mode is a flag, not an instant (5.5) |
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
- **Typed data is not a person.** Typed values link to no entity and are not stored (v1); saved scenes (post-v1) would store typed values only, never an entity id, so purge has nothing to chase.
  The browser's time zone is read once for a default and never sent as a location; no geolocation API.
- **SVG.** Svelte renders scene nodes as attributes, never `{@html}` (the M7 rule); lesson captions are plain text through the catalog's
  escaping Markdown subset (M8.0).

## 9. Pluggability: lessons, sandbox people, relations

- **Lesson packs** (**decided 2026-11-06:** an optional `lessons` file inside M8's `guide` pack kind, so one schema and one Settings page; per locale;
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
- **Step units, the granularity ladder and the 流分/流秒 slice rule** (`slices.yaml`, 5.4) are data in the same pack family (which units exist per lab), so a school that
  counts differently changes the lab without code. The control kinds (slider, step button, play) are code.
- **Chart settings flow through**: house system, node, orb preset, aspects, bodies (Western pack); school, 四化 table, brightness (紫微 pack);
  school, boundaries, 起运 method (八字 pack). The lab prints "Options in use" (as M7 prints them).
- **End of project (owner, 2026-11-06; not a numbered milestone, not specced here).** Users will be able to **generate their own YAML packs** (pack authoring). Consequence
  for this plan: the formats it introduces (`lessons`, `sandbox`, `relations.yaml`, `slices.yaml`) must be **stable, versioned (`schema_version`), checked by the same validator
  the loader uses (isomorphic, in core), and documented** (an authors' guide beside `docs/CHART-DATA-PACKS.md`), so a generator can emit them and the loader accepts the
  output unchanged. No format may depend on an undocumented loader quirk; the hostile-input fixtures double as the generator's negative tests.

## 10. Impossible or limited (said honestly in the UI where it bites)

| Limit | Detail and behaviour |
|---|---|
| Native Swiss in the browser | Impossible: `sweph` is a Node native addon. Hence the window route. A WASM build is possible in principle, unevaluated, not v1 |
| Offline | The lab needs the user's server. Offline it shows a plain message and keeps the last chart readable; the optional `astronomy-engine` fallback (post-v1 L9) is Sun to Pluto only, no houses, labelled approximate |
| Long scrubs at fine steps | Decades by the minute is millions of nodes: impossible. Windows and tiers keep each request small; the minute slider exists only inside a day; wide scrubs are by day, month, year |
| Date range | Western 1000-3000 (SPEC 12.4); Swiss data files 1800-2399, Moshier outside (ADR-0051 measured the Moon off by up to 0.077 degrees before 1500 and 0.25 after 2100); Chiron and asteroids are marked unavailable outside the files; sliders clamp and say why. 紫微 and 八字: what their calendar libraries read; the dropped days of October 1582 are refused |
| Time zones and history | The slider is **local civil time** in an IANA zone, converted by the server. The tz database is the source and is itself less reliable before 1970; a place can have had another offset (Malaysia and Singapore were UTC+7:30 until 1982). Skipped and repeated clock times at DST changes follow the app's `compatible` rule and show a note. A "what-if UTC offset" mode is a teaching tool, not a place |
| Polar latitudes | Placidus and Koch are undefined inside the polar circle (about 66.56 degrees); Swiss returns Porphyry. The latitude slider shades that range, the chart says "Porphyry shown", the Ascendant may jump, the client does not interpolate across the break. Whole Sign and Equal stay defined |
| 紫微 without a 时辰 | No chart; the lab asks for a 时辰 (12 choices), not minutes. 流时 is a 时辰; 流分 and 流秒 exist only as the optional analogy of 5.4 (a pack rule), never as a finer reading of the chart. With 真太阳时 on, the effective 时辰 boundary moves with longitude (shown as civil clock vs true-solar clock) |
| 八字 hour and month | Without a time: no hour pillar, 起运 approximate and flagged. The month pillar changes at the 节 moment (about a minute-exact), so on a 节 day the time matters and the lab shows the moment |
| School differences | 小限 start, 流月 rules, 年柱 boundary, 起运 method differ by school. The lab follows the active school and options and prints them; it offers no direction option that needs code (SPEC 12.8 declines a 大限 direction option) |
| Leap months, unequal 节 months | The month axis is a list from the server, not 30-day arithmetic |
| The device clock | "Now" is the device clock and zone (no network time, no geolocation); a wrong device clock gives a wrong now, and the lab shows the zone it uses |
| Retrograde loops | Trails need the window to span the loop (Mercury about 3 weeks, outer planets months to years); trail length is capped by the window |
| Accessibility of animation | A moving chart cannot be fully described to a screen reader; the tables and the settle summary are the equivalent, and nothing is conveyed by motion alone |
| Meaning | The section never says what a position, layer or relation means for a person (P2). That stays with the person and their sources |

## 11. Slicing (agent-days, like `docs/ideas/m7-chart-svgs.md`)

Each slice runs `corepack pnpm check`, adds en and zh-CN strings (zh-TW generated) and is safe to stop after. Nothing is visible to users before L8. Days were re-estimated on 2026-11-06 for the live clock, the finer layers and the granularity selector.

| Step | Scope | Tests | Days |
|---|---|---|---|
| **L0 Spike and budgets** | Pure `interpolate` module in core (unwrap, Hermite, Catmull-Rom, breaks); measure sweph cost per call and per window; measure scene build + DOM update per frame on `ChartWheel` today; fix step tiers; decide worker thread yes/no; record what M7 as built allows for animation (A1-A6 are deferred, section 4) | error-budget test vs Swiss (section 12); a recorded measurement note (ADR draft) | 2-3 |
| **L1 Routes** | `POST /api/learn/sky-window` and `/api/learn/flow` (zod in core `api`), caps, throttle, LRU, typed errors, no-store, log test; flow compute for 紫微 (additive typing of `stars`, lists) | route tests (no stored person, uid scoping, 401, caps, out-of-range, polar, mode break); node at the committed instant equals `westernFacts` positions; flow item equals `ziweiFacts` horoscope | 3-4 |
| **L2 八字 flow** | Additive provider change: 流年/流月/流日/流时 pillars and 十神 for any instant, units with `from`/`to`; `relations.yaml` in the chart-data pack (schema, validator, school, docs in `docs/CHART-DATA-PACKS.md`) | goldens; flow item equals `baziFacts`; relation tables validated incl. hostile input; "pack changes only what it lists" | 2-3 |
| **L3 紫微 flow extras** | 飞化 data (if M7.2 left it), 小限 and layer lists, `age_divide`/school wiring, leap-month axis; **`slices.yaml` schema, validator and the pure 流分/流秒 mapping function in core (5.4)**; additive `as_of_tz` | 四化 arrows vs iztro `mutagen` for every stem; layer index arithmetic for all 12 palaces; school switch changes only what it lists; **table-driven slice mapping (12 x 12 rows, all 12 时辰, boundary seconds, both 子时 conventions, same result at any latitude, true-solar shift moves the edges, ordinal 0 equals the parent, 时辰 level equals iztro `hourly`)** | 4-5 |
| **L4 Controls kit** | `AxisSlider` (native range + twin + step buttons + play), granularity ladder, unit selector, settle logic, live region, reduced-motion switch, rAF loop with visibility pause, URL fragment state, tween helpers; **granularity selector (decade to 50-second slice) with the extension toggle and its plain note; clock service and live follow (cadence, Follow now and Pause, hidden-tab pause, announcement throttle, freeze)** | keyboard unit tests (Arrow, PageUp/PageDown, Home/End, twin parse), `aria-valuetext`, settle debounce with fake timers, reduced motion, fragment round trip (live flag vs frozen instant), **fake-clock tests (cadence table, grab to manual, Follow now, hidden tab, backward clock jump, at most one announcement per 60 s)**, axe | 7-9 |
| **L5 Western lab** | Window client (prefetch, abort, memo, settle), payload assembly (A4), wheel tween, ghost, aspect fade, readout with changed cells, what-changed strip, two modes, trails, polar and date-range UI, house compare, Moon band, **live prefetch (75% rule), "interpolated" tag, sandbox place with two clocks** | SVG goldens at fixed states (natal, +10 min, +1 day, ghost, polar, date-only, southern); component tests; e2e `m85-western`; **request count (1 h of fake-clock ticks: at most 2 window requests, no exact request)** | 7-9 |
| **L6 Time stack** | Layer bar, unit scrubbers, palace overlay re-label, 四化 arrows, 八字 pillar and 大运 strips, relations highlight, play, **流时/流分/流秒 rows with the "not in common use" note, live-ticking layers** | goldens per layer (sub-layers with the note); keyboard e2e; `m85-timestack`; table equals picture | 8-10 |
| **L7 Lessons** | Lesson schema in the `guide` kind (after the owner's Appendix A edit), validator and P2 lint, runner UI (stepper, captions, highlighted keys, sandbox preset), 7 built-in lessons and 3 sample people (en, zh-CN) | validator fixtures (valid and invalid); lint fixtures; runner e2e; locale parity | 4-5 |
| **L8 Section shell and sweep** | `/learn` route and nav, sandbox default, "Use a person's chart" flow, banner, offline message, M8 toggle interplay (`<Hint>` on lab terms), full a11y sweep (3 locales, light/dark, forced colours, 320 px, 200% zoom, a ticking live scene), perf test, privacy e2e, ADR | all e2e in section 12 | 4-5 |
| **Total L0-L8** | | | **41-53** |
| *Post-v1 follow-up (not scheduled; not part of the v1 slices or acceptance)* | (a) **Saved scenes** (owner: not in v1): a small table with `user_id`, typed values only, mirror and backup entry; (b) `astronomy-engine` offline fallback labelled approximate; (c) horizon diagram | (a) portability guard, mirror round trip, purge neutrality; (b) fallback parity vs the 0.02 gap; (c) goldens | not counted (was 4-6) |

**Thinnest useful cut:** L0, L1 (sky only), L4, L5, L8 (without the person flow), about **20-26 days**: the Western lab on a sandbox with the live clock, no time stack, no
lessons. The time stack block (L2, L3, L6 plus its share of L1, L4, L8) is the next 17-22 days; lessons (L7, 4-5) last, because they need M8.1 and the owner's schema edit.
Interplay: routes use `uid(req)` (MU not built). The post-v1 saved scenes would carry `user_id` like M9's tables and would be the only database change (schema lock and portability rules apply); v1 has no database change.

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
- **Slice mapping (5.4):** a table-driven test of the whole mapping for one 时辰 (12 流分 x 12 流秒 rows: branch, stem, palace index, palace names, 四化) and for all 12 时辰;
  boundary seconds (22:59:59, 23:00:00, 23:09:59, 23:10:00, 23:59:59, 00:00:00, 00:59:59, 01:00:00, and one second either side of every 50-second edge) under both 子时
  conventions; the same result at any latitude and date (**sunrise-independent**: the function takes no place or sunrise argument; with 真太阳时 on only the longitude shift moves
  the edges); ordinal 0 equals the parent; the 时辰 level equals iztro's `hourly` for every day of a leap-month year; a rule without its note is refused; swapping the pack rule
  changes only what it lists.
- **Live mode (5.5, 6.5):** with a fake `Clock`: cadence per active layer (1 s / on the minute / none) and drift-free scheduling; grab a control to manual; Follow now to live; hidden
  tab gives zero ticks and one jump back; a system clock set back (instants are UTC, so DST changes the display, not the instant); reduced motion (no tween); announcements (at most
  one per 60 s, none for 流分/流秒 or Western minute changes); fragment (live flag, no per-tick write, freeze writes the instant); request count (1 h of ticks: at most 2 window
  requests, no exact request, no flow request inside one 时辰); a guard that `Date.now` is read only by the clock service.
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
  the 紫微 and 八字 time stacks step through 大限, 小限, 流年, 流月, 流日 and 流时, with 紫微 流分 and 流秒 off by default and plainly marked not in common use; the scene opens at
  the viewer's now and follows the real clock without per-tick server calls until a control is grabbed; every control
  has a numeric twin, keyboard and screen-reader support; reduced-motion users get no autoplay and instant steps; the section writes nothing to the
  record and sends nothing out; and no text it shows interprets a chart (P2).

## 13. Risks and unknowns

| Risk / unknown | Why | Mitigation |
|---|---|---|
| M7 scene not animation-ready | Path strings, no overlay input, label layout unstable | A1-A10 deferred to the owner's decision after M7 is finished (section 4); until then build against M7 as it is with a lab-local adapter (+3-5 days if never adopted); L0 proves feasibility |
| Synchronous sweph blocks the server | Native call on the main thread | Caps, per-request work limit, throttle, worker thread if L0 says so |
| Jank on phones | Svelte updates plus layout per frame | Numbers-only nodes, one rAF loop, frame mode, perf test at 4x throttle; drop trails and ghost ticks on low-end first |
| Label flicker and cluster jumps | `layoutBodies` re-solves every frame | A5 hysteresis; test with ten bodies inside 20 degrees |
| Interpolation wrong at edges | Wrap, stations, polar breaks, data-file boundary | Breaks, the enforced budget test, typed reasons |
| P2 drift | Captions, relation names (刑, 害), "what changed" sentences | Declarative lessons, lint, literal glosses (M8 rule 7a), human sign-off, no valence words in templates |
| Lesson volume and review | Seven lessons in two languages, the owner is the reviewer | Small built-in set, draft badge, tranche sign-off, packs let others contribute |
| M7 and M8 slip | Hard dependencies | The thinnest cut needs only M7.0-M7.1 and M8.0; time stack waits for M7.2/M7.3 |
| Time-zone surprises | Pre-1970 data, gaps and overlaps, Intl differences between server and browser | Server converts; browser displays server labels; visible notes; `compatible` rule |
| 流分/流秒 read as established practice | No classical source; looks authoritative on screen | Validator-enforced visible note, off by default, rule in pack data, no interpretation, no 八字 sub-hour layer in v1 |
| Live mode cost and annoyance | Ticks, battery, announcements, a "now" that moves under the learner | No per-tick requests, 75% prefetch, hidden-tab pause, Pause and Follow now, throttled announcements, discrete under reduced motion |
| Generator-ready formats (end of project) | A later YAML generator needs formats that do not change under it | `schema_version`, one isomorphic validator, an authors' guide, no loader quirks (section 9) |
| Scope creep | Horizon diagram, synastry, progressions, sound | The COULD list is closed for v1; LATER bundle |
| A person uses the lab on a client in front of others | Names on screen | Banner, optional hide-name switch; no new egress |

Unknowns: sweph cost per call and window; per-frame cost of the M7 scene; native range thumbs at 4-minute resolution on touch screens (may need a
fine-adjust twin); screen-reader behaviour of settle announcements; the exact `iztro` `stars` output per layer under pack-changed tables; iztro's `hourly` index at midnight inside 子时 (read, not run); the cost of a 1 Hz scene on phones.

## 14. Questions for the owner (answer "defaults ok" to take all)

1. **Real people or sandbox only.** **Answered 2026-11-06: (a) accepted as recommended** (fictional chart by default, a real person only by explicit opt-in). (a) Sandbox by default; "Use a person's chart" is an explicit act, memory only, no lessons on it. (b) Sandbox
   only in v1. (c) Real people by default. **Recommended: a.**
2. **Saved scenes.** **Answered 2026-11-06: not in v1, stricter than (a): saved scenes leave the v1 slices and acceptance and become a labelled post-v1 follow-up (section 11, last row).** (a) Not in v1: share by URL fragment; saved scenes as optional last slice L9a (typed values only). (b) In v1. **Recommended: a.**
3. **Which animation extras in v1.** *Still open (default a).* (a) MUST and SHOULD rows of section 5 except the horizon diagram; COULD later. (b) MUST only. (c) Everything,
   including the horizon diagram. **Recommended: a** (trails and house compare are the first to cut).
4. **Lesson container.** **Answered 2026-11-06: (a) accepted** (the SPEC Appendix A edit is still pending; the end-of-project pack generator is noted in section 9). (a) An optional `lessons` file inside M8's `guide` kind (one Appendix A edit by you, one Settings page). (b) A separate
   `lesson` pack kind. **Recommended: a.**
5. **Position source.** *Still open (default a).* (a) Window route with Hermite nodes from the server (section 6.2). (b) `astronomy-engine` in the browser as primary. (c) WASM
   Swiss. **Recommended: a**; `astronomy-engine` only as the offline fallback (post-v1, L9).
6. **Who writes the built-in lessons.** **Answered 2026-11-06: the authorship default stands (a).** (a) An agent drafts under M8 section 5.2, ships with the draft badge, you sign off per tranche; zh-CN written
   from sources, zh-TW converted. (b) You write them. (c) Hidden until reviewed. **Recommended: a** (same as M8 question 5).
7. **Real-person safeguards.** *Still open (default a).* (a) No extra gate on your own screen, plus a "hide the name" switch. (b) A confirmation for `is_client` people.
   **Recommended: a.**
8. **Conventions.** *Still open (default a).* Should 小限, 流月, 年柱 and 起运 follow the active school and chart-data pack? (a) Yes, always; the lab prints the options in use.
   (b) The lab has its own fixed convention. **Recommended: a.**
9. **Relations table (合冲刑害).** *Still open (default a).* (a) A new `relations.yaml` chart-data file, built-in default written from a cited source, school-selectable.
   (b) Leave relations out of v1. **Recommended: a**, with the file marked draft until you confirm its source.
10. **Amendments.** **Answered 2026-11-06: not now (deferred): the orchestrator must raise A1-A10 with the owner once M7 is finished, so the owner can decide then** (section 4 shows what is gated).
    Ask M7 for A1-A10 now (section 4) so the scene is built animation-ready. (a) Yes. (b) Retrofit later. **Recommended: a.**
11. **Name.** *Still open (default a).* Keep "M8.5" for the milestone and rename M8's slices M8.5/M8.6 when that plan is next edited (a), or call this milestone M8.7 (b).
    **Recommended: a.**
12. **Finer-layer details (new, from the 2026-11-06 request; still open).** (a) 紫微 only in the built-in pack: palace = parent's index plus the slice ordinal, 四化 by 五鼠遁 from the
    parent's stem; 八字 stops at the hour pillar (5.4). (b) 八字 gets sub-hour pillars in its built-in pack too. (c) You specify the rule. **Recommended: a.**
13. **Which clock is "now" for the 紫微/八字 as-of layers (new; still open).** (a) The viewer's zone, with a selector for the chart's zone (5.5). (b) The chart's zone, as the providers do
    today. **Recommended: a.**

## 15. SPEC.md roadmap row (applied)

The M8.5 row has been applied to SPEC.md section 16 on 2026-11-06, by the owner's authorisation (see `docs/handoffs/spec-edit-log.md`, round 3). It predates the live clock and the
optional 流分/流秒; refreshing it is a SPEC edit and is not authorised. **Other SPEC touch points are NOT authorised and stay pending:** 12.8 (`relations.yaml` and `slices.yaml`
among the chart-data files); section 6 and Appendix A (the `lessons` and `sandbox` files of the `guide` kind).

## Appendix A. What was read, and what was not

Read: `docs/AGENT-RULES.md`; SPEC sections 2, 12.4, 12.5, 12.6, 12.8, 16 and the headings of 9 and 10.5 (parts); `docs/ideas/m7-chart-svgs.md`
(sections 1, 4.1, 4.2, 5.1, 5.4, 6, 11, 12, 13) and `docs/ideas/m8-beginner-mode.md` (sections 1, 3.6, 7, 8, 9); ADR-0051 (parity and measured gaps);
`packages/core/src/providers/{ephemeris,ephemeris-astronomy,chart,types,wall,ziwei,bazi,western}.ts` (headings and the parts quoted); `apps/server/src/context/{charts-route,routes}.ts`,
`apps/server/src/ephemeris/swiss.ts` (outline) and `swiss.test.ts` (the parity tests); `apps/web/src/lib/charts/{wheel,payload}.ts`, `OrientationDial.svelte` (slider part),
`service-worker/index.ts` (header), `log.ts` (header); type definitions of `iztro` 2.6.4 and `lunar-typescript` 1.8.6 in `node_modules`; on 2026-11-06 also
`iztro`'s `FunctionalAstrolabe.js` (the hourly index chain) and the as-of handling in `ziwei.ts` and `bazi.ts`.

Not verified: any timing (sweph per call, scene build, frame cost, route latency); the Hermite error figures (hand estimates from the standard bound
and rough amplitudes of the Moon, Mercury and True Lilith terms); iztro's actual `stars` output per layer; browser behaviour of native range inputs
at fine steps; screen-reader announcements; the availability, licence and size of any Swiss WASM build; the history of Malaysian time offsets (stated
from general knowledge; the tz database is the authority the app would use); WCAG wording (2.2.2, 2.3.1, 2.5.7, 2.5.8 cited from memory of WCAG 2.2);
nothing was run, and no web search was made. Also not verified: the 流分/流秒 mapping against a running iztro (derived from reading its source; 5.4 edge (a) is the item most
likely to be wrong), and that 流分/流秒 have no classical source (general knowledge, no search).

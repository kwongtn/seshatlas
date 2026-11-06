# MRE ideas: reverse engineer a birth time (rectification) from what the person knows

Status: **ideation only. Nothing here is built or promised; the owner's answers of 2026-11-06 (box below) are decisions.** Written 2026-11-06 for the owner, who asked for a "Reverse engineer"
section (milestone id `MRE`): given a date and range information, work out the 八字 (Four Pillars) or the exact time of a person, with
the birth datetime AND location as the final goal; work with whatever the person has and get closer step by step; ask optional questions
that change as answers come in; let the person review and change answers; and make it savable so it can be picked up later. Facts about
this repository come from reading the files named below on 2026-11-06; a few throwaway measurements were run outside the repo (sections 3.2 to 3.4
and 6.3) and are marked "measured" or "computed". Facts about astrology practice come from general knowledge and two web searches (3.5, 5, Appendix A).
Section 13 has the questions.

> **Decisions of 2026-11-06 (owner answers; decisions, not recommendations)**
>
> 1. Location is an input only (accepted). **No input is required:** the engine starts from whatever the person has, in any combination; each extra answer narrows (6.2).
>    With nothing at all it cannot search an unbounded range: it asks for the least that bounds the search, never blocks, and shows the estimate for what it can do.
> 2. Slice 1 is hard-fact narrowing only; slice 2 is the soft life-event techniques (accepted).
> 3. Event-to-house/palace/ten-god tables are pack data, shown only as "rule held" with the pack and source named (accepted as P2-safe).
> 4. **Compute (architecture changed, 6.5):** run locally in the browser in a Web Worker where possible, otherwise on the server; pluggable runners (`browser-worker` default, `server`
>    fallback), each technique declares `requires`; a **setting disables server-side compute entirely** (for a possible hosted version); in all cases a **warning and a calibrated estimate**
>    come before any run, with progress and cancel. Cases and answers stay saved server-side (SQLite).
> 5. SPEC edits authorised and applied: the section 16 row, the `rectification` adapter and `questionnaire` input kind (6.6, A.9), the `cases/` mirror area (14.3), the optional
>    `reliability` field on `EntityBirth` (A.10). The compute setting and anything else are **not** authorised (section 11).
> 6. **Still open:** where MRE sits in the order; the maximum range (20 years stays the default, the estimate and warning are the real guard); personality questions; MCP and LLM; techniques per tradition; Adopt; name.

## 1. Summary and recommendation

- **What MRE is.** It is birth-time **rectification**, the practice of narrowing an unknown or doubtful birth time from what is known.
  The honest output is a ranked set of **time windows** with the evidence behind each, never one certain minute, and never a certain place.
- **Shape.** The person's **answers** are the only stored truth (plus engine and pack versions). Candidates, scores and the next question are a
  **pure, deterministic function of the answers**. Editing an answer is therefore "recompute"; saving is "store the answers"; stale detection
  is "versions differ". The same property makes the whole feature testable with golden cases.
- **Two kinds of evidence, never mixed.** *Hard* facts (documents, a known date or pillar, "it was dark outside", a printed 起运 age) **prune**
  the search space with a stated margin. *Soft* evidence (life events lined up against chart techniques) only **re-ranks** what is left, shows
  "support" and never a probability, and carries a visible caveat (sections 3.5 and 5). The research I found says the soft techniques do not beat
  chance (3.5), so the product must not let them look decisive.
- **Questions are pack data.** All questions are optional, live in YAML question-bank packs (several coexist, the person chooses; built-in
  default pack; en, zh-CN, zh-TW), and are chosen by **expected information gain over the hard-pruned set**, hidden when they cannot help.
- **Place is an input.** Birth location cannot be recovered from a chart (section 3.1). It is entered (country, region, city; usually known) and
  used as a constraint. The engine can show a *latitude band* and the *time and longitude trade-off* when the person supplies Ascendant data, and says
  it is degenerate.
- **Any input is a start.** Nothing is required; the engine works with whatever exists and says what is missing and which one answer would bound the search (6.2).
- **Where it runs (decided).** Pure kernels in `packages/core` (isomorphic, differential-tested against the existing providers) run as **pluggable runners**: `browser-worker`
  (default; slice 1 is all pure TypeScript, so fully browser-side) and `server` (`worker_threads`, for what needs the Swiss ephemeris). A setting can disable server compute entirely.
  Every run is preceded by a warning and a benchmark-calibrated estimate, with progress and cancel (section 6.5).
- **Adopt is explicit.** Nothing is written to a person's birth data without a confirmed "Adopt", which records provenance and keeps the previous
  value (section 6.9).
- **Slicing.** Slice 1 is hard-fact narrowing only, saveable and reviewable (MRE.0 to MRE.3, MRE.2b, plus adopt); soft techniques are slice 2 (MRE.6).
  **Effort:** about 49-62 agent-days for MRE.0 to MRE.7 (was 40-51 before the compute and low-input decisions); thinnest useful cut 33-42 (section 10). Medium-low confidence: the unknown is how much
  the person can really answer and how well the golden cases model real memories (section 12).
- **Leave out of v1:** primary directions, personality or "rising sign" self-description questionnaires, LLM help, MCP exposure, sharing or exporting a case,
  Vedic dasha rectification, any "most likely time" sentence, probabilities.

## 2. What exists today (read in the code)

| Need | Where it lives | Use for MRE | Gap |
|---|---|---|---|
| 八字 pillars | `packages/core/src/providers/bazi.ts` `baziFacts`, `baziOf` (library `lunar-typescript`). Year and month pillars are read on the UTC+8 clock of the **instant** (`chinaWall`); day and hour pillars on the birth place's civil clock, or the 真太阳时-shifted clock | Pillar kernel; differential oracle | `baziFacts` is a whole chart per call (大运 list, counts). A cheap pillars-only segment kernel is new |
| 紫微斗数 chart | `providers/ziwei.ts` `ziweiFacts` (async, `iztro`) | 命宫 and 四化 evidence on survivors | About 10 ms per chart (measured, section 6.3): never on the grid |
| 真太阳时 | `ziwei.ts` `trueSolarShiftSeconds(instantMs, lon, clockHours)`; independent of zone and DST | Longitude-dependent 时辰 schools | None |
| Western angles | `providers/ephemeris.ts` `EphemerisBackend.houses()` returns `asc`, `mc`; Swiss backend is server-only (`apps/server/src/ephemeris/swiss.ts`); the astronomy-engine fallback has **no houses** | Oracle for a closed-form ASC/MC kernel | ASC/MC from sidereal time is new core code (about 30 lines) |
| Sunrise and sunset | **No provider exists.** `astronomy-engine` has `SearchRiseSet` (75 µs per day for both, measured) | Dark/light windows from place and date | New small pure function |
| Civil time | `packages/core/src/time.ts` `zonedTimestamp` (handles gap and fold with `disambiguation`), `tzOffsetMinutes` via `Intl` (pre-1900 seconds rounded to minutes, a flagged shortcut) | Civil-time variants | Browser and server ICU tz data can differ: offset segments become an explicit, recorded input (6.5) |
| 农历, 生肖, 节气 | `providers/lunar.ts`, `apps/server/src/entities/birth.ts` | Lunar birthday, 生肖 and 节 constraints | None |
| Birth data | `EntityBirth` (`domain/entity.ts`): `datetime`, `tz`, `location`, `time_known` (`exact`, `approximate`, `date_only`, `unknown`), `calendar`, `source` (free text, max 500 in the form) | Adopt target; `source` carries provenance today | No structured reliability field yet; the optional `reliability` field (SPEC A.10, `strictObject`) is authorised 2026-11-06 (question 4); the code change is MRE.5 |
| Chart choices and schools | SPEC 12.8, `docs/CHART-DATA-PACKS.md`, `settings.charts` | Schools as search variants | None |
| Saved record with history | `revisions` table (`reading_id` FK, `snapshot`, `reason`), SPEC 8.3 | Pattern only | The table is reading-specific; a case needs its own |
| Derived cache | `context_snapshots` (`input_hash`, provider version) | Pattern for the case summary cache | Snapshots are per entity or reading |
| Backup | `apps/server/src/backup/backup.ts`: `VACUUM INTO` plus attachments and packs | A new table is covered automatically | None |
| Plain-file mirror | SPEC 14.3, `apps/server/src/mirror/*` (`entity-file.ts`) | Cases must round-trip | A new `cases/` area and importer are new; the SPEC layout edit is authorised 2026-11-06 |
| Chart privacy gate | `chartsMayLeave`, `chartPlaceMayLeave` (`packages/core/src/bundle/render.ts` lines 103, 115); SPEC 10.5, section 9 consent | Any egress of a case | Applies only once a case can leave (not in v1) |
| Pluggable packs | SPEC 6.6, ADR-0045, ADR-0052: several method packs per adapter, `method_packs.active[adapter]` | Question-bank and technique packs | A new adapter id needs code; the SPEC edit is authorised 2026-11-06 (question 3) |
| Heavy work off the request path | `apps/server/src/jobs/*`: only nightly backup and mirror, in process, one at a time. No `worker_threads`. No Web Worker in `apps/web/src`; CSP already has `worker-src 'self'` (`apps/server/src/http/security.ts`) | Where the runners go | Both runners are new (6.5) |
| Browser bundle | `packages/core` main entry is already imported at runtime by the web app, `sideEffects: false`; node-only code sits behind `@seshatlas/core/node` | Kernels can run in a Web Worker | Sizes and a real-browser run are MRE.0 (6.5.1) |
| `user_id` hooks | Present on `entities`, `readings`; AGENT-RULES decision 27 d | Case tables carry `user_id` from day one | None |
| M11 rules | `docs/ideas/m11-postgres.md` section 4 | Portable SQL: text ids, JSON as text, no `json_extract` | Constrains the storage shape (6.8) |

Not present: any rectification, event-dating or "birth time confidence" concept in SPEC, README, ADRs or ideas.

## 3. What is impossible or only partly possible

Read this before promising anything. Section 5 shows how the product tells the person each of these in plain words.

### 3.1 Location is not recoverable from chart data

The Western Ascendant and Midheaven at a moment depend only on local sidereal time and latitude:

```text
LST  = GMST(UT) + longitude              (4 minutes of time per degree of longitude, 3.99 to be exact)
MC   = f(LST)                            (obliquity only)
ASC  = g(LST, latitude)
```

So a known (ASC, MC) fixes (LST, latitude). The birth instant UT and the longitude only appear as the sum `GMST(UT) + longitude`: they are
**degenerate one to one**. Move the birth 4 minutes later and 1 degree west and the chart is unchanged. 八字 and 紫微 use the 2-hour 时辰 and carry
no location signal at all; with a 真太阳时 school the 时辰 is a function of the same sum (local solar time), so it adds nothing either.

Consequences, in order of honesty:

1. **Location must be an input** (usually it is known: a hospital, a town) and is used as a constraint. A person may give several candidate places
   (up to 5) and the engine shows which of them each window fits; it never invents one.
2. If the person supplies Ascendant and Midheaven (from a chart someone drew), the engine can show the **latitude band** and the **time versus
   longitude line**, labelled "these cannot be told apart".
3. With a **documented clock time to the minute plus a known tz rule** and (ASC, MC), longitude and latitude become solvable. That is the only case
   where place is an output, and the person then almost always knows the place already.
4. "Exact birth location" as an output from astrology alone is **not achievable**. Say so on the first screen.

### 3.2 Resolution: the best the methods give

| Evidence | Finest resolution it can give |
|---|---|
| 八字 four pillars, 紫微 chart | one of 12 时辰 (2 h); the 子时 convention (23:00 or 00:00 start) is a school option, not a measurement |
| 起运 age printed to the day (from a reading or software) | about 12 minutes of birth time **relative to the nearest 节** (1 day of 起运 = 3 days / 365.24 = 11.8 min; 1 hour of birth time = 5.07 days of 起运). Depends on which `yun_method` the source used and on its own input being right |
| Western Ascendant sign | the 2 h or so a sign takes to rise (about 1 to 4 h by latitude and sign) |
| Western Ascendant degree | 1 degree of ASC in about 1 to 7 minutes at mid-latitudes (computed: ASC moves 0.7 to 2.4 degrees per 4 minutes at 51.5 N, 0.9 to 1.1 at 3 N, 0.6 to 4.4 at 60 N) |
| Western Midheaven degree | 1 degree per 4 minutes (0.92 to 1.09 per 4 minutes by sign, computed) |
| Moon sign changing within the date range | gives a clock moment only if the birth is near an ingress; the Moon is about 2.3 days per sign |
| Dark or light outside at birth | a cut at sunrise or sunset, fuzzy by about 15 to 45 minutes of twilight depending on the definition |
| Life-event techniques | **in theory** one year of event-dating error is about 1 degree and about 4 minutes of birth time for directions and progressions; in practice bounded by how well the person dates events and by the technique's orb (3.5) |

**Exact to the minute is only ever certain from a documentary source** (birth certificate, hospital record, a contemporaneous note). Even those are
often rounded to 5, 15 or 60 minutes by the person who wrote them (general knowledge, not checked here), and the "AA" Rodden grade is known to
include approximate data. The honest output is **windows**, with support, and "what would settle it".

### 3.3 The date is not unique: pillars repeat about every 60 years

Measured on 2026-11-06 with the same `lunar-typescript` calls `bazi.ts` makes (default options, 12 samples per day at 00:30, 02:30 ... 22:30, 1900-01-01
to 2030-12-31, 47,847 civil days, one run; a 节 that falls inside a day could add a few extra sets):

| Pillars the person knows | Civil days in 1900-2030 that fit: median (max) |
|---|---|
| 年 only | 732 (1,100) |
| 月 only | 822 (873) |
| 日 only | 797 (798) |
| 时 only | 9,569: a fifth of all days |
| 年 + 月 | 63 (98) |
| 年 + 日, or 月 + 日 | 12 (19), 14 (16) |
| 年 + 月 + 日 (adding 时 changes nothing: it is fixed by the day stem and the 时辰) | **1 (3)** |

Of 34,878 distinct (年, 月, 日) sets, **14,104 (40%) occur on two or three civil days**, almost always exactly 60 years apart (13,559 gaps of 60 years, 11
of 120), and within about 15 days of the same calendar date (my reading of why: 60 years is 14.6 days off the 60-day cycle, and about half the time that shift stays inside one month). A full four-pillar chart therefore does **not** identify a date, and a pillar-only start needs a bounded date range (6.2). A
range under about 55 years is unique for a full set; the default maximum is 20 years (question 6, still open).

### 3.4 Historical civil time is itself uncertain

The clock a mother read in 1975 is not today's. Checked in this machine's tz data (Node 24, tzdata 2026e): `Asia/Kuala_Lumpur` was +07:30 in 1975, +07:20 in 1935,
+09:00 in 1945 and +08:00 from the turn of 1981/82; `Asia/Shanghai` was +09:00 in the 1988 summer (China's 1986-91 daylight time), and +08:05:43 (local mean time)
in 1895, which `time.ts` rounds to the minute. The tz database is dependable mostly after about 1970 and thinner before; some places changed by decree
and the records disagree. So **civil-time rule is a candidate dimension** with a visible caveat, offered as: the tz rule for the place and date (default),
a manual offset the person types, or local mean time. A clock time in a repeated or skipped hour (DST fold or gap) yields two instants or none; the engine
works in UTC instants and says so.

### 3.5 Life-event rectification is soft, and may be noise

Techniques (Western: primary directions, secondary progressions, solar arc, transits to the angles; 八字: 大运 and 流年 relations; 紫微: 流年 and 大限 with
四化 landing in a palace) have **no scientific validation**. A search (2026-11-06) found one empirical test, self-published and not peer reviewed
(the Stellium project: about 63 people with verified times and about 890 dated events): the timing techniques did no better than chance, and a control with
no events at all, weighted only by daylight fraction, beat every event signal. The same write-up calls the problem ill-posed: many times fit, and nudging one
event date can flip the answer. Practitioner sites claim the opposite without test data. I found nothing that tests confirmation bias directly, but orbs give
slack, one event can be signified many ways and a dozen techniques each offer a hook, so a flexible analyst can fit almost any event list to some time.

So the design is: soft evidence **only ranks**; it never prunes; it is labelled with the caveat; it shows "support" (how many pack-listed rules the event list
satisfies under each window, out of how many were tried, compared with the same count for fixed shifts of the window, say every 20 minutes either side) and never a probability; and an
overfitting guard ("hold out two events, did the ranking still hold?") is shown, not hidden. Personality questions ("do you feel like a Leo rising?") are
Barnum-prone and the person's belief about their sign is itself shaped by the chart they have seen: default **off**, in a separate optional pack.

### 3.6 What the engine can do that is real

Hard narrowing is real arithmetic: dates from pillars, weekday, lunar birthday and 生肖; time of day from a document, a remembered 时辰, dark or light; angle
signs and Moon signs from a known chart; 起运 age. The product value is **combining several weak hard facts**, showing the shrink after each, finding
contradictions, and telling the person which document would settle it.

## 4. Principles that apply (SPEC section 2)

| P | How MRE meets it |
|---|---|
| P1 | No sampling, no random restarts, no Monte Carlo; the grid and the question order are deterministic. A birth time is a calculation, not a divinatory outcome. The person chooses the final time |
| P2 | The app computes and never writes interpretation. It may print "under rule R of pack X, event E falls in window W of candidate T: true" and nothing about what the event means. The significator tables are person-chosen pack data (boundary accepted 2026-11-06, question 5) |
| P3 | Answers are observations stored as entered, with precision and confidence; windows, scores and next questions are derived and recomputable losslessly |
| P4 | Questions, event-to-significator maps, technique parameters and wording are packs validated by schema; the built-in default goes through the same loader |
| P5 | Cases are in the backup (new table) and in the mirror (new `cases/` files), and an import rebuilds an identical derive |
| P6 | A case records engine version, pack ids, hashes and chart schools; Adopt writes provenance |
| P7 | Local only (browser compute keeps working data on the device, 6.5.3); no LLM, no MCP, no export in v1; purge and per-person delete cover cases; the chart gate applies to anything that later leaves |
| P8 | Evidence providers and runners are registries (`bazi`, `ziwei`, `western`, `sun`, `civil`; `browser-worker`, `server`); the core never assumes one tradition or one place to compute |
| P9 | A personal overlay for question wording or a technique parameter follows the overlay and annotation pattern later; not in v1 |
| P10 | Every answer has a human origin; Adopt needs a confirm step; if an agent ever proposes answers (LLM help, later) they stay `pending` until accepted |

## 5. The evidence model

**Each answer** is `{ question id, value, precision, confidence, answered_at, skipped | unknown | declined }`.

| Class | Examples | Effect | Confidence handling |
|---|---|---|---|
| Hard, documentary | a birth certificate or hospital time; a baby-book or newspaper line | Prune to the written time plus the rounding the person states (exact, 5, 15, 60 minutes) | Sets the Rodden-style grade of the source (below) |
| Hard, known | date range, place, gender, a known full or partial 四柱, a known ASC or Moon sign, 起运 age, weekday, 农历 birthday, 生肖 | Prune | `certain` prunes with the stated precision; `think so` widens the margin (pack parameter); `guess` ranks only |
| Hard, remembered | "dark or light outside", "around noon", "before or after midnight", mother's recollection | Prune with a margin from the pack (twilight definition, ± minutes) | Same three levels |
| Soft | marriage, divorce, children, bereavement, relocation, education, career start or change, illness or accident, windfall or loss, each with a date precision (year, month, day, unknown) and optional category | Re-rank only | Precision sets the technique orb; `guess` is ignored |
| Excluded by default | personality or appearance questions | Not asked | Optional separate pack, flagged |

**Contradictions.** If an addition leaves nothing, the engine does not show an empty list: it names the smallest set of answers that conflict (leave-one-out),
offers "ignore this answer", and says the likeliest cause is a wrong memory, a wrong civil-time rule or a different school. This is the main protection against
a false "certain" answer silently deleting the truth, which the property tests cannot catch (they only add **true** facts).

**Provenance grades.** The case maps its best hard source to a closest Rodden-style grade for the person's record (the web search found the definitions differ
between sites and I did not reach AstroDataBank's own page, so the app offers its own words and a "closest Rodden grade" label, to be confirmed):

| App source | Closest Rodden grade (as I understand it) |
|---|---|
| documented (certificate, hospital record, family register) | AA |
| from the person, a relative or a close associate, from memory | A |
| from a biography or an unsourced quote | B or C ("caution") |
| conflicting quotes | DD |
| time unknown | X |
| rectified by this feature | one source files rectified times under C; this plan labels it "rectified" with the window and support, never AA or A |

## 6. Architecture

### 6.1 The shape

```text
answers (+ settings, pack ids@versions, engine version)  --derive-->  { windows[], audit[], meter, conflicts[], next_questions[] }
```

Nothing derived is stored except a small summary cache (counts, best three windows, `input_hash`), so a case list can show "180 windows left" without
recomputing, and a version change marks it stale. The challenge to a "store candidates and scores" design: stored candidates go stale on every pack edit, cannot be
reviewed without a recompute anyway, and fail P3's "recomputable losslessly".

### 6.2 Search space and the constraint-first algorithm

Dimensions: **date** (the range, solar or converted from 农历) x **time of day** x **civil-time variant** (3.4) x **school variants selected** (late 子时, 节 boundary,
真太阳时 on or off, 年 divide) x **gender** (both when unknown) x **place** (1 to 5 candidates, 3.1).

A minute grid is the wrong tool. Pillars are piecewise constant: they change only at the day boundary, at each 时辰 boundary (12 a day), and at the 24 节 moments.
So the engine works on **interval sets over UTC instants**, per variant:

1. Start with the date range, converted to instants.
2. Each hard answer is a **predicate kind** from a closed vocabulary in code (`pillar_equals`, `hour_branch_in`, `sun_up`, `sun_below`, `weekday`, `lunar_date`,
   `zodiac_animal`, `yun_age`, `moon_sign`, `asc_sign`, `mc_sign`, `clock_between`, and so on). Each turns into a union of intervals (a 时辰 window; the hours between
   sunset and sunrise; the hours in which ASC is Leo, solved by root-finding on the closed-form angles). The pack chooses kind, parameters and wording; it cannot ship code
   (the same "declarative, no expressions" rule as the placement rules of SPEC 12.8).
3. Intersect, per variant. Cluster adjacent surviving intervals into **windows**: `{ start, end, variants[], supported_by[] }`.
4. Only on the survivors, and only when the pack asks, compute the expensive things (a 紫微 chart per distinct date, 时辰 and gender, Swiss planets, the soft techniques).

**Starting from whatever the person has (decided 2026-11-06: no input is required).** The engine accepts any combination of answers and each extra one narrows. It works per
axis where it can: a time-of-day fact (a 时辰, "dark", a clock time) narrows the 24 hours with no date; a date fact narrows the calendar with no time; pillars couple the two.
With very little:

| Given | Behaviour |
|---|---|
| Nothing at all | Nothing is searched: with no range the search is unbounded and nothing prunes. It asks for the **least that bounds the search**, cheapest first (roughly when you were born, within how many years; your age now; the decade), offers "search the whole span measured here, 1900-2030" as one explicit choice with its estimate (about 3 s per variant on a laptop, computed from the measured 5 µs per segment), and keeps every other question open. It never blocks: any answer can be entered and saved first |
| A year only | The range is that year (365 days); runs at once. The first questions are those with most gain over the year (month, dark or light if a place is known) |
| A time-of-day fact only (a 时辰) | Reports "time of day: 2 of 24 h; date: open" and asks for a range |
| A pillar or 生肖, no range | They repeat (3.3), so nothing bounds the search: it asks for a decade or offers the whole span as above |
| A place only | Nothing to prune yet; it enables the sun-based questions and asks for a range |

What it can compute it shows an estimate for first (6.5.4); what it cannot, it explains in plain words with the one answer that would unlock it. A range over the cap (20 years by
default, up to 60 with a warning; the cap is still open, question 6) is allowed: the estimate and warning, not a refusal, are the guard.

### 6.3 Costs (measured here, Node 24, one machine, one run; treat as orders of magnitude)

| Step | Unit cost | Worst case for a 20-year range |
|---|---|---|
| Pillar kernel (`Solar` to `Lunar` plus four pillar calls) | about 5 µs per sample (574,164 samples in 2.8 s) | about 95,000 segments x 5 µs, about 0.5 s per variant |
| Sunrise and sunset | 75 µs per day | 7,305 days, about 0.55 s |
| Sidereal time | 0.19 µs | a full minute grid is 10.5 M cells; with angle maths (about 1 to 2 µs) about 10 to 20 s, so solve the angle boundaries instead (milliseconds) |
| 紫微 chart (`iztro`) | about 9.7 ms per chart | 8,760 charts per year of range and gender: about 85 s if brute forced. **Never on the grid**; survivors only, cached by (date, 时辰, gender, school, pack hash) |

Variants multiply the cost (3 civil-time rules x 4 schools x 2 genders = 24). A phone is commonly several times slower than a laptop for this kind of JavaScript (general
knowledge, not measured here), so the UI shows a benchmark-calibrated estimate range and a warning before every run (6.5.4); the default caps aim to keep the hard phase under
about 10 s on a laptop, and the estimate, not the cap, is the real guard (question 6).

### 6.4 Kernels and who calls whom

New pure modules in `packages/core/src/rectify/` (name provisional): interval algebra (sorted disjoint half-open intervals: union, intersect, complement, measure), the **pillar
segmenter**, the **civil-time variants** (built on `zonedTimestamp` rules), **sun windows**, the **angle kernel** (GMST from astronomy-engine `SiderealTime`, ASC and MC closed
forms), the predicate kinds, window clustering, the information-gain selector, and the contradiction finder. Every kernel has a **differential test** against the production
provider on thousands of random inputs: segmenter against `baziFacts` pillars, angle kernel against the Swiss `houses()` (agreement to 0.01 degree, with the polar cases
marked undefined), true-solar kernel against `trueSolarShiftSeconds`, civil variants against `zonedTimestamp` across the folds and gaps of KL 1982 and Shanghai 1986-91.
Kernels take no Node-only input (the pack JSON and tz segments are arguments), so the same code runs in a Web Worker and in the server runner; the parity test runs them in Node and in
Chromium, Firefox and WebKit (6.5.1).

### 6.5 Where it runs: pluggable runners (decided 2026-11-06; replaces the earlier "server worker" recommendation)

**Owner decision.** Run **locally in the browser in a Web Worker** where possible, otherwise on the server; a **setting can disable server-side compute entirely** (preparation for a
possible hosted version whose operator will not run heavy searches); **before any run, a warning and an estimate** (6.5.4). Cases and answers stay saved on the server (SQLite) either way.

#### 6.5.1 What can run in the browser (analysis, 2026-11-06)

| Capability (`requires` id) | Needs | Browser worker | Server |
|---|---|---|---|
| `kernel.pillars`: pillars, 时辰, 子时 conventions, 节 | `lunar-typescript` (esbuild, minified: 327 KB, 100 KB gzip) | yes | yes |
| `kernel.sun`: sunrise, sunset, twilight | `astronomy-engine` `SearchRiseSet` or a small closed form (107 KB, 44 KB gzip) | yes | yes |
| `kernel.angles`: ASC, MC, root-found sign edges | `astronomy-engine` `SiderealTime` plus about 30 lines | yes | yes |
| `civil.tz`: UTC-offset segments per place and date | an explicit input (below) | yes | yes |
| `chart.ziwei`: a 紫微 chart per survivor | `iztro` (519 KB, 151 KB gzip, a lazy chunk) | yes, survivors only | yes |
| `ephemeris.astronomy`: Sun to Pluto | `astronomy-engine`; gap to Swiss measured in ADR-0051: 0.0057 degrees (1950-2050), 0.0183 (Moon, 1900-2100) | yes | yes (same code) |
| `ephemeris.swiss`: nodes, Lilith, Chiron, asteroids, sidereal, houses | native `sweph` | **no** | yes only |

- **Slice 1 (hard facts) is pure TypeScript and can run fully in the browser.** Checked in the repo: the core main entry is already imported at runtime by the web app; `sideEffects: false`;
  only `node/read-dir.ts`, `node/checksum.ts` and a test util import `node:`, and they sit behind `@seshatlas/core/node`; `bazi.ts`, `lunar.ts` and `ziwei.ts` import only `lunar-typescript`,
  core modules and (lazily) `iztro`. All three libraries bundled for `platform=browser` with esbuild (sizes above: measured once, not tree-shaken further). **Not yet run in a real browser
  engine**: MRE.0 does it.
- **How many 紫微 charts does a search need?** None to prune (pillars, 时辰 and angles decide). A chart (about 10 ms on a laptop, measured) is needed to show or compare survivors and for 紫微
  soft techniques: one per distinct (date, 时辰, gender, school). Default cap 240 charts (about 2.4 s on a laptop); above it the list shows windows without charts and says why ("too many
  windows to chart: answer more first"), never silently skipped.
- **Time-zone data.** Browser and server ICU data can differ (3.4), so offset segments are an explicit input: resolved once by whoever holds the case, passed to the runner, and recorded
  in the case (`tz_source`); a difference between sources shows as a visible "civil-time data differs" note.
- **"Identical" across engines needs care.** Engines may differ in the last digit of trig functions. Pillar, 时辰 and 节 boundaries are whole seconds and compared exactly; root-found angle and
  sun edges are bisected to 0.5 s and compared within 1 s; the parity test runs in Node, Chromium, Firefox and WebKit.
- **Soft techniques (slice 2).** Transits, progressions and solar arc need planets. `ephemeris.astronomy` (Sun to Pluto) runs in the browser with the gap above, small against the orbs (about a
  degree) and event-date precision (months); nodes, Lilith, Chiron, asteroids, the sidereal zodiac and house cusps need `ephemeris.swiss`, server only. A browser WASM Swiss is not evaluated
  (provenance, licence, data files of a few MB) and not planned.

#### 6.5.2 Runners and `requires`

A job is a pure function of (case JSON, pack JSON, tz segments, capability set), so a run is replayable on either runner.

| Runner | Provides | Notes |
|---|---|---|
| `browser-worker` (default) | everything except `ephemeris.swiss` | module Web Worker (`worker-src 'self'` allows it); heavy libraries load lazily inside it; progress by `postMessage`; cancel is `terminate()`; a heartbeat every 500 ms (silence over 10 s means the browser killed it: say so, offer a rerun or the server) |
| `server` (fallback) | everything | `worker_threads` worker (the earlier recommendation is now this runner's implementation): inline when the estimate is under about 2 s, else a job (`POST /api/rectify/cases/:id/derive`, `GET .../derive/:job` with `{ phase, done, total }`, `DELETE` terminates); one running derive per process; time and memory budget; quotas (6.5.3) |

Each technique (`techniques.yaml`) and each predicate kind (code) declares `requires`. Per technique the chooser takes the first runner, in the person's order (default browser then server), that provides
it. If none does, the technique shows as **unavailable with a plain reason** ("Needs the Swiss ephemeris, which runs only on the server; server compute is turned off here"). **Never silently dropped,
never silently degraded:** a technique may list `accepts: [ephemeris.swiss, ephemeris.astronomy]` only with a stated error budget; the audit column names the runner and capability that ran, and the
capability is part of `input_hash`, so a result is never mixed across ephemerides.

#### 6.5.3 The setting to disable server compute (PROPOSAL; not an authorised SPEC edit)

Operator level, in the configuration area (SPEC 14.8; names provisional): `compute.server: { enabled: true, max_job_seconds: 60, max_concurrent: 1, per_user: { concurrent: 1, jobs_per_day: n } }`.
Person level: a Settings switch "Run heavy searches on the server" (`settings.compute.server`, default on; it can only be on when the operator allows it). Operator `enabled: false` wins:
derive routes answer a typed `COMPUTE_DISABLED`, the session's capabilities say so, the web hides the server runner, and techniques that need it show as unavailable (6.5.2). **When enabled,
quotas apply:** per-user concurrency, a daily job count, a global one-at-a-time cap, and a job whose estimate (6.5.4, same estimator) exceeds `max_job_seconds` is refused with an offer to run it in the
browser. Cheap routes (cases, packs) work either way; the browser writes the summary cache (counts, best windows, `input_hash`, runner) back with a size cap: it is the person's own recomputable cache.
**Privacy, honestly:** browser compute sends no derive input to a compute path or its logs and keeps an unsaved draft on the device, but the saved case lives on the server anyway, so the upside is
narrower than "birth data never leaves the device".

#### 6.5.4 Warning, estimate, progress, cancel (every run, either runner)

Before a run the person sees where it will run and an **estimate**: exact unit counts from the case (days, segments, variants, charts) times unit costs from a **short on-device benchmark** (about
200 ms of the real kernels, once per session; the server runner has its own at boot), shown as a **range** ("about 4 to 12 s on this device") that covers benchmark noise and thermal slowdown. The
**warning** says where it runs, that it may heat a phone and drain a battery, and that cancelling loses nothing. Thresholds (defaults, in settings): under about 1 s it starts by itself and the
one-line estimate stays visible (so the live diff on the Review screen still works); up to about 30 s the person presses Run after reading the warning; above that a **stronger confirmation** repeats the
estimate and offers narrowing first (fewer variants, a shorter range) or the server if enabled. Progress is `{ phase, done, total }` with time remaining recomputed from the observed rate; **Cancel**
always works (the worker is terminated; derive is pure, so nothing needs undoing).

### 6.6 Next-question selection

Choose by **expected information gain over the hard-pruned feasible set `F`**, not over soft scores (soft scores are not probabilities and must not be treated as such; this
refines the first idea of entropy over a "weighted candidate set"). For a question with a deterministic partition of `F` into answer options `o`:

```text
gain(q) = H(F) - sum_o P(o) H(F | o)      with F a uniform measure over feasible minutes, P(o) = |F_o| / |F|
```

then `effective_gain = reliability(q) x gain(q)` (a heuristic discount for memory; the pack sets `reliability`) and `rank = effective_gain / effort(q)` (effort is a pack field
so a one-tap question beats "find the certificate"). Rules: ties break by pack order then id (deterministic); a question whose `applies_when` fails (say `sun_up` without a
place) is hidden; a question whose best gain is under epsilon (default 0.05 bit) is hidden; **documents are shown separately as "what would settle it"** because they
usually beat every question and the engine cannot ask for them; soft questions appear only when no hard question clears epsilon, or when the person opens them. A uniform prior over
minutes is itself an assumption (births cluster by hour of day); a "neutral prior" is the v1 default and a pack may later offer another, shown, never silent.

Every question shows **why it is asked** ("it cuts the feasible time from about 14 h to about 6 h under your other answers") in plain words, a `Skip`, `I don't know` and `Prefer not to say` that behave
identically for the engine, and the **remaining-uncertainty meter** after each answer ("from 4,320 windows to 180; feasible time 52 days x 24 h to 9 days x 6 h").

### 6.7 Candidate presentation and compare

A list of windows (date, local clock range in each civil-time variant, the school variants that support it, the answers that pruned and the rules that ranked it) with the
headline "N windows; narrowest X, widest Y". "Compare" opens two or three candidates side by side: a table of pillars, 紫微 palace summary, ASC and MC at the window's ends;
with M7 present it draws the SVG charts (`docs/ideas/m7-chart-svgs.md`), without it the same tables the person page shows today. If the M8.5 learners' section exists
(`docs/ideas/m8-5-learners-section.md`, being written in parallel) the compare view may link a term to it; MRE does not depend on it.

### 6.8 Storage (portable SQL, MU-ready)

| Table | Columns (text ids, JSON as text, RFC 3339 text times; no `json_extract`; AGENT-RULES schema lock applies) |
|---|---|
| `rectification_cases` | `id`, `user_id`, `entity_id` null (set null on person purge; the case is detached, its notes scrubbed), `title`, `answers` (JSON), `settings` (JSON: range, places, civil-time variants, schools, ignored answers, `tz_source`, runner order), `engine_version`, `packs` (JSON of `id@version` and hash), `selection` (JSON: chosen window), `notes`, `status` (`open`, `adopted`, `archived`), `summary` (JSON cache), `input_hash`, `created_at`, `updated_at`, `deleted_at` |
| `rectification_case_revisions` | `id`, `case_id`, `revision`, `snapshot` (JSON of answers and settings), `reason`, `created_at` |

Autosave updates `answers` in place, with each answer holding its last five previous values and times (so "undo this change" works without a revision per keystroke). A revision is
written on leaving the page, "save a version", pack or engine upgrade, and Adopt. Soft delete and purge follow SPEC 8.3 and the entity purge preview. Everything a revision needs is the
answers, so the stale test is `engine_version` and pack hashes against today's.

### 6.9 Adopt

"Adopt this window" opens a dialog that states exactly what will be written: a birth time **inside** the window (the person picks one; the default is the middle, rounded to 5 minutes, labelled "a time
inside the window, not a measured time"), `time_known: approximate` (never `exact`), `tz` and `location` only if the person ticks them, and `source` set to
`rectified (MRE case <id>, window <a>-<b>, support <n of m>, <date>)` plus the reliability grade (the optional structured field, authorised 2026-11-06, question 4). If the person's current
birth data is documented or `exact`, Adopt refuses unless they choose "replace a documented value" with a typed confirmation; the previous value is kept in the case revision with a
**Restore** button. Existing consumers already flag `approximate` charts, so providers do not change.

## 7. Packs

Two optional file groups in one method pack with a new adapter id `rectification` (so the installer, registry, mirror folder `packs/methods/`, validation hook and the
"which is active" setting `method_packs.active.rectification` are reused; the new adapter and the `questionnaire` input kind are the SPEC edit to 6.6 and Appendix A.9 that the owner authorised on 2026-11-06, question 3):

| File | Content |
|---|---|
| `questions.yaml` | question id, category, predicate kind and parameters, option list, `applies_when`, `strength` (`hard`, `soft`), `reliability`, `effort`, wording per locale (en, zh-CN, zh-TW), "why asked" text, `help` |
| `techniques.yaml` | the soft rules: event category to significator (house, palace, 十神) maps per tradition, orbs by event precision, which techniques are enabled, and each technique's `requires` capability (and `accepts` with an error budget, 6.5.2) |
| `schools.yaml` | named presets of margins and defaults (like the chart schools of 12.8) |

Several packs may coexist (a strict "documents and dates only" bank, a fuller bank with soft techniques, a community bank in another language); the person picks one in Settings. The
built-in `rectification-default` ships only what the closed vocabulary can do. Illustrative, wording unverified:

```yaml
# questions.yaml (illustrative)
- id: dark_or_light
  category: circumstances
  strength: hard
  predicate: { kind: sun_state, dark_below_deg: -6, light_above_deg: -0.833 }
  options: [dark, light, dawn_or_dusk, unknown]
  applies_when: { place: known }
  reliability: 0.7
  effort: 1
  text: { en: "Was it dark or light outside when you were born?", zh-CN: "出生时外面是天黑还是天亮？" }
  why:  { en: "Sunrise and sunset at your birthplace split the day into two parts.", zh-CN: "出生地的日出和日落把一天分成两段。" }
```

Loader checks (like the chart-data packs): reserved keys refused, unknown predicate kinds refused, oversize tables refused, `applies_when` that refers to an unknown field refused, a
`soft` question without a `techniques` rule is a warning, wording missing in a locale is a warning with fallback. What it cannot check is whether a significator table is **right**:
every table carries a `source` note. **The P2 line (question 5, accepted 2026-11-06):** a table mapping "marriage" to "the 7th house" is traditional subject matter, which the M8 plan kept out of glossaries
(`docs/ideas/m8-beginner-mode.md` question 7a). Here it is a **rule the person selected**, the app displays only that the rule held or not, and every such screen says "rule of pack X, source Y;
techniques not validated". Ship a minimal built-in table with sources, off until the person turns soft techniques on.

## 8. The screens

| Screen | Purpose and rules |
|---|---|
| **Start** (`/rectify`) | One honest paragraph (3.1 and 3.2 in plain words); a list of saved cases with their summary and a stale mark; "New case" with an optional person link. Nav label "Reverse engineer"; zh-CN wording goes to `docs/WORDING-REVIEW.md` |
| **Set-up** | Everything optional (a case needs only a title). Date range (solar or 农历; 20 years by default, estimate shown), place (up to 5), gender, civil-time rule, schools to consider; the runner, the estimate and warning, and Run (6.5.4) |
| **Questions** | One question at a time, by gain; progress meter and "why asked" always visible; Skip, I don't know and Prefer not to say; a link "I have a document" opens the documents group; all optional; fully keyboard operable; question count shrinks or grows as answers change; with little input the screen says what is missing and which answer would bound the search (6.2) |
| **Candidates** | Windows list, meter, conflicts, "what would settle it", compare, select; techniques that cannot run here listed as unavailable with the reason (6.5.2) |
| **Review** | Every answer by category with edit, clear, skip and ignore; a **live diff** "this change takes the feasible time from X to Y, windows N to M"; undo; an **audit** column showing which answers pruned and which only ranked; the audit is the explanation, not a score |
| **Adopt** | 6.9 |

Autosave on every answer with a quiet "Saved" status region; leaving and returning restores the same screen; the case page works without the engine (answers editable) when a derive fails, and says why.
Accessibility is WCAG 2.2 AA like the rest; a screen-reader summary of the meter; no colour-only meaning in the windows list; en, zh-CN and zh-TW complete.

## 9. Privacy and security

- Birth data and life events (health, bereavement, marriage, children) are among the most sensitive things in the journal. A case stays on the server's database; it appears in backups and the mirror like any
  other record, and in **no** LLM bundle, composer, clipboard, file export or MCP tool in v1. If MCP read access is wanted later it needs a new scope that is never pre-ticked (decision 18) and the chart gate.
- Event entries store a category, date and precision by default. Free text is optional and uses the existing `@Name` redaction machinery; third parties (a spouse, a child) are never required.
- Cases for a client entity (M9) fall under the consent rules of SPEC 9; MRE sends nothing out, so consent gates only the later report.
- Logs hold counts, durations and error codes only, never answers, names or places (AGENT-RULES). Routes use the same `uid(req)` scoping as entities so MU needs no rewrite; a cross-user test row is added to the MU matrix.
- Derive input is bounded (range, places, answer count, JSON size), the server runner has a time and memory budget and quotas, the browser runner a timeout, heartbeat and cancel (6.5), and a pack cannot supply code, regex or file paths.
- Abuse note: rectifying **someone else's** birth time is a normal use (family, clients); the case is the owner's private working note, not a claim about that person.

## 10. Slicing (agent-days)

Every step runs `corepack pnpm check`, adds en, zh-CN and generated zh-TW strings, and is safe to stop after.

| Step | Scope | Tests | Days |
|---|---|---|---|
| **MRE.0 Kernels and spike** | `rectify/` interval algebra, pillar segmenter, civil variants, sun windows, angle kernel; throwaway harness reproducing the section 3.3 table inside the tests; **a worker harness that runs them in a real browser engine, bundle sizes, a prototype of the on-device benchmark** | differential tests of every kernel against production providers; 3.3 numbers pinned; polar and fold or gap cases; **kernel parity Node vs Chromium, Firefox, WebKit** | 6-7 |
| **MRE.1 Hard-fact engine** | predicate vocabulary, derive function (windows, meter, audit, conflicts), information-gain selector, built-in question set as pack-shaped data in code, golden synthetic people; **low-input behaviour (6.2): per-axis feasible sets, bounding questions, no-range handling** | golden cases, monotone shrink, order invariance, determinism, contradiction finder (section 11); **the 6.2 table (nothing, year only, 时辰 only, place only)** | 7-9 |
| **MRE.2 Cases and storage** | two tables (schema lock, portable subset), repository, routes with `user_id`, autosave, revisions, summary cache, backup check, mirror `cases/` writer and importer, purge and detach | save to reload identical; mirror round-trip derives identical; purge preview counts; no personal data in logs | 3-4 |
| **MRE.2b Runners, estimate, setting** (new) | job protocol; `browser-worker` runner (lazy libraries, progress, `terminate()`, heartbeat); `server` runner (`worker_threads`, inline or job routes, quotas); the `requires` chooser and plain-words unavailable states; the proposed compute setting and capabilities exposure; estimator, benchmark, warning and thresholds | runner parity (same case, identical candidate sets from both runners: boundaries exact, root-found edges within 1 s); disabled-server behaviour (typed error, runner hidden, unavailable techniques named); estimate sanity (range brackets the measured time within a factor of 3 on the CI machine, monotone in range and variants); cancel and heartbeat loss; quota refusals | 6-8 |
| **MRE.3 Web: questions, candidates, review** | the five screens of section 8, meter, compare (tables), autosave status, **warning, estimate, progress and cancel UI, unavailable-technique states, low-input guidance**, en, zh-CN, zh-TW | component tests; e2e `mre-flow`, `mre-review`, `mre-resume`; axe; keyboard; 390 px | 8-10 |
| **MRE.4 Question packs** | adapter `rectification`, schema, loader and validator, Settings choose, built-in pack moved to files, authors' guide `docs/RECTIFICATION-PACKS.md`, ADR (SPEC edit authorised 2026-11-06, question 3) | valid and invalid fixtures per error code; two packs coexist; swapping changes questions, not engine | 5-6 |
| **MRE.5 Adopt and provenance** | dialog, entity update, previous-value restore, structured `reliability` grade (authorised, question 4), audit event | adopt never overwrites a documented value without the typed confirm; restore round-trip; person page shows provenance | 3-4 |
| **MRE.6 Soft evidence** | `techniques.yaml`; Western transits, secondary progressions and solar arc to the angles (closed-form ASC and MC); 紫微 流年 四化 palace hits per 时辰; 八字 大运 and 流年 relations; support display, caveat, hold-out guard; job with progress; **a `requires` per technique (`ephemeris.astronomy` or `ephemeris.swiss`)** | golden event sets; shifted-window control shows support is not decisive; caveat always present; no soft rule prunes; **per-technique runner parity** | 9-11 |
| **MRE.7 Compare with charts** | SVG compare when M7 exists; optional M8.5 link | snapshot of the compare DOM; link absent when M8.5 absent | 2-3 |
| **MRE.8 LATER** | primary directions (needs a key and house-system convention), LLM-assisted help (pending-only), MCP read scope, Vedic dasha, personality pack, case report | each its own plan | - |
| **Total MRE.0-MRE.7** | | | **49-62** (was 40-51: runners and estimate +6-8, browser checks +1, low input +1, UI +1, soft +1, storage -1) |

**Thinnest useful cut:** MRE.0 to MRE.3, MRE.2b and MRE.5, about 33-42 days: savable hard-fact narrowing, fully browser-side, with the estimate and warning, review and an explicit adopt, built-in questions only. If
the cut must shrink, the `server` runner, quotas and the setting (about 2-3 days of MRE.2b) can slip to just before MRE.6, because slice 1 needs no server compute. Packs (MRE.4) and soft evidence (MRE.6)
follow. Splitting soft techniques out is deliberate (3.5): the part that is arithmetic ships first.

## 11. Tests and acceptance

- **Golden synthetic people.** A seeded generator (test code only; P1 is about divination, not fixtures) makes people with a known true instant, place and gender, then derives true facts (pillars, 时辰, dark or
  light, Moon sign, 农历 birthday, 起运 age, ASC sign) and feeds **degraded** subsets in several orders. Asserts: the truth stays inside the candidate set; the feasible measure never grows when a true fact is added;
  the same answers in any order give byte-identical derive output; question selection is deterministic.
- **Conflicts.** A deliberately false fact must not crash or silently empty: the finder names the conflicting set, "ignore this answer" restores the truth.
- **Kernels.** Differential tests (6.4), including KL 1982, Shanghai 1986-91, the 1582 gap, polar latitudes, 子时 both conventions, 真太阳时 on and off.
- **Persistence.** Save and reload identical; edit answer 3, then undo, gives the first state; mirror export and import rebuild an identical derive; backup contains the tables; stale flag when engine or pack
  version changes; purge removes or detaches cases and the preview counts match.
- **Packs.** Valid and invalid fixtures per code; two packs coexist; the chosen one changes questions only.
- **Runners (6.5).** *Parity:* the same case gives an identical candidate set from `browser-worker` and `server` (boundaries exact, root-found edges within 1 s), in Node, Chromium, Firefox and WebKit, and per
  technique for every technique both runners provide. *Disabled server:* with `compute.server.enabled` false the derive routes answer `COMPUTE_DISABLED`, the web hides the server runner, a browser-capable
  case still derives, and a technique needing `ephemeris.swiss` is listed unavailable with its reason, never dropped or degraded (a test that no result differs silently between settings). *Estimate sanity:* the
  range brackets the measured time within a factor of 3 on the CI machine, grows monotonically with range and variants, the warning and confirmation thresholds fire at the stated values, and cancel and
  heartbeat loss leave no partial result. *Low input:* the 6.2 table (nothing, year only, 时辰 only, pillar only, place only) never errors and never blocks saving.
- **Boundaries.** A grep or lint test that no app string states what an event or house "means"; no soft rule reaches the prune path (type-level: soft predicates return scores, hard ones return intervals).
- **UI.** axe in all states, keyboard-only flow, 390 px, forced colours; e2e specs `e2e/tests/mre-*.spec.ts` (flow, review and change, resume after reload, adopt, privacy: no case in any export).
- **Roadmap acceptance sentence** (the SPEC row): hard-fact narrowing with the listed golden cases passing is the slice-1 bar.

**SPEC section 16 row:** applied on 2026-11-06 by the owner's authorisation (see `docs/handoffs/spec-edit-log.md`, round 3). The row text was written before the compute and low-input decisions (it still speaks of "a date range"); refreshing it is a SPEC edit and is not authorised.

**SPEC touch points still NOT authorised (pending the owner):** (1) the compute configuration key (`compute.server`, 14.8) and the Settings switch of 6.5.3; (2) any new pack kind (none is proposed; the
method-pack adapter is authorised); (3) any SPEC data-model entry for the two case tables (AGENT-RULES schema lock applies); (4) a capabilities field in the session or config response. The `rectification`
adapter, the `questionnaire` input kind, the `cases/` mirror area and the optional `reliability` field are authorised (question 3, question 4).

**Where it sits (still open, question 12).** MRE has no hard dependency on M7 or M8 (M6.1, built, is enough). Recommended order: MRE.0 to MRE.2 (core and storage, disjoint from M7's chart code) may run beside M7; the UI (MRE.3) after
M8.0 (the toggletip, so "why asked" and term help use one component) and after M7.4 (so compare can draw); release after M8, **before M9 and MU**. MRE tables carry `user_id` from day one, as M9's do (decision 27 d).
It is independent of M8.5 and M11 except that its SQL stays inside the portable subset (AGENT-RULES). The owner decides.

## 12. Risks and unknowns

| Risk / unknown | Why | Mitigation |
|---|---|---|
| False confidence | A tidy list of windows reads as an answer | Windows not points; caveats on first screen and on soft evidence; no probabilities; "what would settle it" |
| A wrong "certain" memory deletes the truth | Hard prunes trust the person | Confidence levels with margins, conflict finder, "ignore this answer", audit column |
| Soft techniques are noise (3.5) | One small unreviewed study says so | Rank-only, shifted-window control, hold-out guard, shipped second, off by default |
| Wrong civil-time rule | Pre-1970 offsets, decrees, LMT | Variant dimension with a caveat; manual offset; fold and gap shown |
| School explosion | Variants multiply cost and confuse | Active school only by default; "also consider" is opt-in; estimate shown first |
| Cost blow-up | 紫微 about 10 ms per chart | Survivors only, cache, cap, benchmark-calibrated estimate and warning, cancel |
| Bundle size | The worker pulls `lunar-typescript` 100 KB, `astronomy-engine` 44 KB and `iztro` 151 KB gzip (about 295 KB together; shared code may shrink it) | Loaded only on `/rectify`, lazily inside the worker per capability (`iztro` only when a 紫微 step runs); measured and budgeted in MRE.0 against SPEC 14.6 |
| Mobile CPU and battery | Phones are commonly several times slower and drain a battery (general knowledge, not measured) | Calibrated estimate range, stronger confirm above about 30 s, narrowing offers, cancel, the server runner when enabled, no auto-run above about 1 s |
| Worker termination | A browser may kill a worker under memory pressure or suspend a backgrounded mobile tab | Heartbeat, pure derive so a rerun is safe, the case is already saved, a plain message |
| Parity across engines and tz data | Last-digit trig differences; browser and server ICU tz data differ | Whole-second boundaries compared exactly, 1 s tolerance on root-found edges, tz segments as a recorded input, parity run in four engines |
| WASM licensing | A browser Swiss would be a WASM build of Swiss Ephemeris code (licence, provenance, data files) | Not planned: Swiss stays server-only (`ephemeris.swiss`); `astronomy-engine` is MIT; any WASM capability is its own plan |
| Server compute on a hosted deployment | Abuse, cost | `compute.server` off or quota-limited, same-estimator refusal, `COMPUTE_DISABLED` (6.5.3) |
| Place leaks through angles (N1) | Two angles plus a time reveal a place | The case is local; any later egress passes `chartPlaceMayLeave`; Adopt writes place only on tick |
| Provenance misread | A rectified time later treated as exact | `approximate` only, structured provenance, person page shows it |
| Question bank is P2 drift | Wording slides into meaning | Same writer tests as M8 5.1; "why asked" is about arithmetic only |
| Sensitive life events stored | Health, bereavement | Category and date by default, no export, purge covers it |
| Unknowns | Real people may answer far less than golden cases assume; how many questions are actually useful; the kernels in a real browser engine and on a phone (bundles built, not run); `worker_threads` under the Docker image (not tried); whether Swiss and the closed-form ASC agree near the polar circle (the differential test decides) | Spike in MRE.0; pilot on the owner's own case before MRE.3 UI polish |

## 13. Questions for the owner (recommended default first)

1. [x] **Location.** **Answered 2026-11-06: (a) accepted; and no input is required: the engine starts from whatever the person has, each extra answer narrows (6.2).** (a) Input only, with candidate places and the latitude-band and time-longitude display when Ascendant data is supplied; no location output from astrology. (b) Try to output a place by default. (b) cannot work (3.1). **Default a.**
2. [x] **Slice order.** **Answered 2026-11-06: (a) accepted.** (a) Slice 1 is hard-fact narrowing only (MRE.0 to MRE.3, MRE.5); soft life-event techniques are slice 2 (MRE.6). (b) Both together. **Default a.**
3. [x] **SPEC edits** (all yours): **Answered 2026-11-06: applied to SPEC.md (see docs/handoffs/spec-edit-log.md, round 3).** (a) allow a method-pack adapter `rectification` (6.6, A.9, a `questionnaire` input kind), the `cases/` mirror area (14.3) and the roadmap row; (b) a separate pack kind as M8 did for `guide`. **Default a.**
4. [x] **Reliability on the person.** **Answered 2026-11-06: applied to SPEC.md (see docs/handoffs/spec-edit-log.md, round 3).** (a) Add an optional `reliability` enum to `EntityBirth` (SPEC A.10, and `entity.v1.json`); (b) keep it in the `source` text only, no schema change. **Default a**, with b as the interim.
5. [x] **The P2 line for event tables.** **Answered 2026-11-06: (a) accepted as P2-safe** (shown only as "rule held", pack and source named). (a) Allowed: a significator table is person-selected pack data; the app shows only that the rule held, with the pack and source named; a minimal sourced built-in, soft techniques off until enabled. (b) No built-in table; soft techniques only from a pack the person installs. **Default a.**
6. [ ] **Maximum range.** *Still open: the owner answered the compute question, not the range. 20 years stays the default; the estimate and warning (6.5.4) are the real guard.* (a) 20 years by default, up to 60 with a warning (full 四柱 repeats about every 60 years, 3.3), estimate shown. (b) Whole 1900-2030. **Default a.**
7. [x] **Where it computes.** **Answered 2026-11-06: neither alone. A Web Worker in the browser by default (b), the server `worker_threads` worker as a fallback runner (a), a setting to disable server compute entirely, and a warning plus a calibrated estimate before every run (6.5).** (a) Server `worker_threads` worker with progress and cancel; online only. (b) Web Worker, offline capable, more bundle. **Default a.**
8. [ ] **Personality and appearance questions.** *Still open (default a).* (a) Off, in a separate optional pack, with a warning why (Barnum). (b) In the default bank. **Default a.**
9. [ ] **MCP and LLM.** *Still open (default a).* (a) None in v1: no MCP tool, no bundle, no LLM-assisted answers; revisit with a read scope after MU. (b) A read-only MCP scope now. **Default a.**
10. [ ] **Techniques per tradition in v1.** *Still open (default a).* (a) Western: transits, secondary progressions, solar arc to ASC and MC; 紫微: 流年 四化 palace hits per 时辰; 八字: 大运 and 流年 relations; **no primary directions** (conventions differ, large cost). (b) Add primary directions. **Default a.**
11. [ ] **Adopt.** *Still open (default a).* (a) Always `approximate`, a chosen time inside the window, previous value kept with Restore, typed confirm to replace a documented value. (b) May set `exact`. **Default a.**
12. [ ] **Placement in the order.** *Still open (default a).* (a) Beside M7 for the engine, UI after M8.0 and M7.4, release before M9 and MU. (b) After M9. (c) Right now, before M7. **Default a.**
13. [ ] **Name.** *Still open (default a).* (a) "Reverse engineer" in the nav, "birth-time rectification" in the explanatory text; zh-CN 反推出生时间 (unverified, to WORDING-REVIEW). (b) "Rectification". **Default a.**
14. [ ] **The compute setting (new, from the 2026-11-06 decision; still open).** The proposed shape of 6.5.3: an operator key `compute.server` (enabled, caps, quotas) plus a per-person Settings switch. (a) Accept the shape and
    add it to SPEC 14.8 (your edit). (b) Operator key only, no per-person switch. **Default a.** Not an authorised SPEC edit until you say so.
15. [ ] **Ephemeris for soft techniques (new; still open).** (a) Western techniques that only need Sun to Pluto declare `ephemeris.astronomy` (browser-capable, documented gap of 0.0057 to 0.0183 degrees), the rest `ephemeris.swiss`
    (server only). (b) All Western soft techniques require `ephemeris.swiss`, so they are unavailable when server compute is off. **Default a.**

## Appendix A. What was verified and what was not

**Read in the repo (2026-11-06):** `docs/AGENT-RULES.md`; SPEC sections 2, 5.9, 6.6, 8.3, 9, 10.5, 12, 14.3, 16; the headings and slicing, risk and question sections of `docs/ideas/m7-chart-svgs.md`, `m8-beginner-mode.md`,
`multi-user.md`; `providers/types.ts`, `bazi.ts` (`baziFacts`, `baziOf`), `ziwei.ts` (`ziweiFacts`, `trueSolarShiftSeconds`), `wall.ts`, `ephemeris.ts`, `chart.ts` (`requireBirth`); `time.ts`; `domain/entity.ts`;
`entities/birth.ts`; `db/schema.ts` (`revisions`, `entities`, `contextSnapshots`); `jobs/run.ts`; `backup/backup.ts`; `mirror/entity-file.ts`; `bundle/render.ts` gate functions; ADR-0045; `docs/CHART-DATA-PACKS.md` headings.

**Measured outside the repo (scratchpad, not committed, one run each):** the pillar recurrence table (3.3; 574,164 samples, 2.8 s); `iztro` at about 9.7 ms per chart; `SiderealTime` at 0.19 µs; sunrise and sunset at 75 µs per day;
ASC and MC rates by latitude (computed from the standard formulas, obliquity 23.4393 degrees); historical offsets from Node's tz data (3.4). Also measured on 2026-11-06 (one esbuild 0.28.2 run each, minified, `platform=browser`,
nothing run): bundle sizes of `lunar-typescript` 1.8.6 (327 KB, 100 KB gzip), `iztro` 2.6.4 (519 KB, 151 KB gzip) and `astronomy-engine` 2.1.19 (107 KB, 44 KB gzip).

**Read for 6.5 (2026-11-06):** `packages/core/package.json` (exports, `sideEffects`), the `node:` imports under `packages/core/src`, the imports of `bazi.ts`, `lunar.ts`, `chart.ts`, `time.ts`, `apps/server/src/http/security.ts` (CSP `worker-src`), the web
app's use of the core entry.

**Web (2 searches):** Rodden grade definitions (conflicting between sites; AstroDataBank's own page not reached) and the rectification evidence (one self-published empirical study, practitioner claims without data). Nothing was
peer reviewed.

**Not verified:** that the segmenter will match `baziFacts` on every boundary (MRE.0's differential test decides); Swiss versus closed-form angles near the polar circle; `worker_threads` inside the production image;
that the three libraries run correctly in a real browser engine, the phone slowdown factor, bitwise agreement of trig across engines (a risk, 6.5.1); how often real birth records are rounded (general knowledge); how real people answer; every zh wording; any claim about how other rectification software works; the legal status of storing others' birth and life data
(a prompt for the owner, not advice).

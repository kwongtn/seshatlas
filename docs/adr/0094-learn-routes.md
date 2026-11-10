# ADR-0094: The learners' routes (M8.5 L1): `POST /api/learn/sky-window` and `POST /api/learn/flow`

Status: accepted, 2026-11-10. Slice L1 of `docs/ideas/m8-5-learners-section.md` (sections 2 rows "Chart routes", "Offline", "Logging"; 6.2, 6.3, 6.5, 8 "Routes", 11 row L1, 12). It builds the
server side of the window route that [ADR-0089](0089-learners-spike-and-budgets.md) proved, and serves the flow providers of [ADR-0090](0090-bazi-flow-provider.md) and [ADR-0091](0091-ziwei-flow-provider.md).
`SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`, the plan file, `packages/packs`, `packages/core/src/chartviz` and `apps/web` were not touched. **No database change** (no migration, no table), no new
dependency. Nothing here draws, shuffles, picks or interprets (P1, P2). Handoff with the exact shapes for the web agents: [m85-l1-status](../handoffs/m85-l1-status.md).

**ADR-0089's tiers and caps supersede the numbers of the plan** (section 6.2): the plan's `step_s` and `count`, one 4-minute house step, "about 60k numbers" and "a polar threshold" are replaced by the latitude-banded steps
(4, 2, 1 minute), the 6 and 12 hour fast tier, the 36-hour house window, the cap of 6,000 Swiss calls per request, the slices of 500 calls, the curvature rule (`findBreaks`) and the unrounded settle request. Where the plan
and ADR-0089 differ, ADR-0089 wins; this ADR only builds it.

## Decisions

### 1. Two routes, not three

`POST /api/learn/sky-window` and `POST /api/learn/flow`. The unit lists of 紫微 (`ziweiAxis`, ADR-0091) are a **discriminated body of `flow`**, not a third route: the body is `{ chart, birth, gender, as_of_tz?, at | axis }`
with exactly one of `at` (up to 64 instants) and `axis` (a layer and its parent; 紫微 only). Both need the same birth, the same options and the same limiter and cache; only the answer differs (`{ chart, flow }` or
`{ chart: 'ziwei', axis }`). One less route to document, to secure and to log. Both routes are `POST`, session required, CSRF required (they are `write` routes in the table, though they write nothing).

### 2. The sky-window request (steps are the server's)

```
{ from: RFC 3339 with offset,
  span_s?: 60 .. 366 days, exact?: boolean,
  series: ('bodies'|'houses')[],            // one or both, once each
  axis?: 'time' | 'date' | 'latitude',      // default 'time'
  place?: { lat, lon },                     // required for 'houses'
  tz?: IANA zone,                           // local labels and the whole days of a date axis; default the person's zone
  options?: { house_system, node, lilith, zodiac, ayanamsa, extra_bodies } }   // each optional
```

- **No `step_s`, no `count`.** The error budget is only proved at the ADR-0089 tiers; a client that chose its own step could void it. The server picks: Moon, nodes and Lilith every 6 hours (12 hours when the window is
  longer than 31 days), the Sun, planets, Chiron and asteroids every day, the houses every 4, 2 or 1 minute by `|latitude|` (up to 60, up to 66, above). The constants live in `packages/core/src/learn/tiers.ts`, shared
  with the budget test.
- **`axis`.** `time` is nodes along real time; houses at most **36 hours** (`WINDOW_TOO_LARGE` beyond). `date` (not in the brief's list; ADR-0089 requires it) puts the houses once per **whole local day at the local clock
  time of `from`** in `tz`, up to a year, flagged `snap: true`: the Ascendant, MC and cusps turn 361 degrees a day, so they are never interpolated along a date axis (the probe returned errors of 180 degrees). `latitude` is
  houses only, one instant, `place.lon`, 241 nodes every 0.5 degree from 60 S to 60 N (`place.lat` is not read). The longitude slider needs no axis: it is a time shift of the same window (`jd + d / 360.98564736629`).
- **`exact: true`** is the settle request: one instant, **no rounding**, speeds included, same route, same response shape with one node. No `span_s`, no axis. It costs about 28 Swiss calls.
- **Options.** The base is the person's own settings and active pack, read as the chart routes read them: `chartOptionsFor(app, 'western-astrology', chartSource(app, uid(req)))`. The request overrides key by key, each from an
  enumeration of the contract (`HOUSE_SYSTEMS`, `AYANAMSAS`, the node and Lilith kinds, the zodiac); `extra_bodies` replaces the setting and is checked by `resolveWesternOptions` against the ids of the active pack
  (`OPTION_INVALID`). An override changes the answer, never the settings (a test reads them back). `ayanamsa` was added to the brief's list: a sidereal request is meaningless without it.
- **Years 1000-3000** (SPEC 12.4): from `WESTERN_SPAN_MS` (exported beside the chart, so the constant is written once and a test ties it to `westernFacts`); the whole window must lie inside, else `DATE_OUT_OF_RANGE`.

### 3. The sky-window response

```
{ backend: { id, version, data },
  options: { house_system, node, lilith, zodiac, ayanamsa|null, extra_bodies, pack|null, bodies[] },   // "Options in use"
  tz, axis, exact,
  offsets: [{ from_jd, utc_offset_s }],     // the zone's UTC offset over the window, from each change on
  bodies?: { blocks: [{ t: number[], series: { <backend body>: { lon[], speed[], breaks[], modes[] } } }],
             unavailable: [{ body, reason }] },
  houses?: { status: 'ok', t: number[], snap, series: { asc, mc, vertex, cusp1..cusp12: { lon[], breaks[] } }, used: [{ from, system }] }
         | { status: 'unavailable', reason } }
```

- **Blocks.** Bodies that share a step share their nodes: the fast tier and the slow tier are two blocks. `t` is the Julian day (UT) of each node, written out (so a 4-minute grid is the same doubles the server used and
  `sampleAngleSeries` returns node values exactly). Houses carry their own `t`: Julian days on the time and date axes (a date axis is not uniform across a DST change), degrees of latitude on the latitude axis.
- **Longitudes are unwrapped** (continuous across 0/360, the plan's rule) and **rounded to 1e-6 degrees** (5e-7 of error, 2,000 times inside the budget; ADR-0089), speeds too. An `exact` answer is neither unwrapped nor rounded.
  `makeAngleSeries` takes them as they are and `sampleAngleSeries` wraps the answer.
- **Breaks come from the server, by the same function the browser would use.** `breaks` lists the node indexes `k` where the curve is not continuous between node `k-1` and `k`: a body's by a change of data mode
  (`findBreaks` with the `mode` tag); a house series' by a change of the system actually used, of the data mode, or a third difference above `HOUSE_CURVE_LIMIT` (the polar-circle Ascendant, the equatorial Vertex). The
  client builds `breaks: boolean[]` from the indexes. Nothing is left to be recomputed that could disagree. `modes` and `used` are the tag runs (`{from, mode}`, `{from, system}`) for display ("Moshier before 1800",
  "Porphyry shown"); `options.house_system` against `used` is how the page knows of a fallback.
- **`unavailable` per body, all or nothing.** A body the backend cannot give at ANY node of the window is listed with a typed reason (`needs_data_files`, `out_of_range`, `unsupported`, `error`) and has no series. Chiron
  across 1800-01-01, or entirely before it, is `needs_data_files`/`out_of_range`; the Moon across it is served with a break. A partial series would be a guess about where to stop; the page can ask for a shorter window.
- **Local labels.** The brief asked for the local label and the UTC offset per node. The same information is `offsets`: the offset changes at most a few times in a year (found by a daily scan and a bisection to the second),
  and the page writes `HH:mm` from `t` plus the offset with `getUTC*`, with no tz database. It is smaller by a factor of the node count (a 36-hour window at 1-minute nodes would carry 2,161 labels).
- **A houses block is `unavailable`** (`unsupported`) when the backend has no houses (Swiss failed to load): bodies the engine knows are still served, the nodes and Lilith are `unsupported`. A sidereal request without Swiss is `EPHEMERIS_UNAVAILABLE`.

### 4. The flow request and response

`{ chart: 'ziwei'|'bazi', birth: { date, time?: 'HH:mm', tz, place?: {lat, lon} }, gender?, as_of_tz?, at?: Instant[<=64], axis? }`. The birth becomes an `EntityBirth` in memory (`time_known: 'exact'`, or `date_only` read at noon with no
time: the providers' own rule); the options are the person's (`chartOptionsFor` for the chart, which brings the school and the pack); **the request cannot override them**. `chart.tz` is the person's zone, as entity charts
use it, and `as_of_tz` (the lab passes the viewer's zone) is the zone the instants are read on.

The response is the provider output **untouched**: `{ chart, flow }` with `BaziFlow` or `ZiweiFlow` (so `slice_tables` is there for `sliceAt`, and `options.as_of_tz` says the zone used), or `{ chart: 'ziwei', axis }` with `ZiweiAxis`.
The schema types them with `z.custom<...>` so the web gets the provider types; a response check does not walk 100 fields per item. No sub-layer (流分, 流秒) is ever requested.

### 5. Errors, in the existing problem format

All typed refusals are `VALIDATION_FAILED` (422) with `errors[].code` and a pointer, like `CONTEXT_DATE_UNSUPPORTED`; nothing new in `ERRORS`:

| `errors[].code` | When |
|---|---|
| the zod codes (`INVALID_TYPE`, `UNRECOGNIZED_KEYS`, `TOO_BIG`, ...) and `SPAN_REQUIRED`, `SPAN_UNEXPECTED`, `AXIS_UNEXPECTED`, `SERIES_DUPLICATE`, `SERIES_UNSUPPORTED`, `PLACE_REQUIRED`, `AT_OR_AXIS`, `AXIS_UNSUPPORTED` | the shape of the body |
| `DATE_OUT_OF_RANGE` | a window outside the years 1000-3000, or a date the 紫微/八字 libraries cannot read (also a `RangeError` from the calendars) |
| `WINDOW_TOO_LARGE` | houses along time over 36 hours, or more than 6,000 calls or 60,000 numbers (the detail names the counts) |
| `OPTION_INVALID`, `EPHEMERIS_UNAVAILABLE` | an `extra_bodies` id not in the pack; a sidereal zodiac without Swiss |
| `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`, `CHART_DATA_INVALID`, `SCHOOL_UNKNOWN`, ... | `ChartError` of the providers, passed on with their code |

Also 401 (no session), 403 (CSRF), 405 (`GET`), 413 `PAYLOAD_TOO_LARGE` (a **16 KiB** body cap for these two routes, `LIMITS.learn_body_bytes`, in the dispatcher beside the multipart caps; the default is 2 MiB), 400 (JSON that does not parse)
and 429 `RATE_LIMITED` with `Retry-After`. An error that is none of these is `INTERNAL`; its log line carries the route and the error's **name**, never its message (a library message can hold the birth date).

### 6. Caps

| Cap | Value | Why |
|---|---|---|
| Swiss calls per request (body nodes plus house nodes) | 6,000 | ADR-0089: 20 to 48 ms |
| Numbers per response | 60,000 | the largest request that passes the call cap carries about 43,000 (36 h of houses at 1-minute nodes is 34,576 plus the bodies), so the calls bind first; this one is a net |
| Houses along time | 36 hours | ADR-0089 |
| Window of bodies and of a date axis | 366 days | a year |
| Instants per flow request | 64 | ADR-0090/0091 |
| Body of a request | 16 KiB | a window is 300 bytes, 64 instants 2 KB |

A request over a cap is **refused, never trimmed**. A year of bodies with every extra body and Lilith is 8,000 calls: refused with `WINDOW_TOO_LARGE`; the page asks for a shorter window or fewer bodies.

### 7. The event loop

ADR-0089's rule (cap the work, give the loop a turn every 500 calls, no worker thread) is followed as measured:

- the window route samples a body's whole node list or a slice of 500 house nodes, then `await setImmediate` once 500 calls have accumulated (`pacer` in `routes.ts`); the sampling functions themselves are synchronous and
  shared with the error-budget test (`window.ts`: `sampleBody`, `sampleHouses`, `bodyBreaks`, `houseBreaks`), so what the test proves is what is served;
- `ziweiFlow` gained an optional fourth argument, `pace`, awaited after each item (additive; the result is the same with or without it, tested). The route passes `setImmediate`. One iztro cell costs about 9 ms; the natal
  chart built at the start (35 to 80 ms) is the atom that cannot be sliced;
- `ziweiAxis` is not paced (one natal chart plus a list, about 100 ms for the decadal axis); it is the one call that holds the loop for that long. The response text is stringified once (0.9 ms for 362 KB).

Measured through the route (Apple M5, Node 24, real Swiss with the bundled files, a machine shared with other agents, 3 repeats):

| Request | Total | Longest turn of the event loop | Response |
|---|---|---|---|
| a live window: 26 h, 11 bodies, houses at London | 13 ms | not sampled | 73 KB |
| **the largest by calls**: a year of bodies with Chiron (5,488 calls with the daily houses at 67 N, date axis) | 31 to 34 ms | **7 to 11 ms** | 178 KB |
| the largest by numbers: 36 h of houses at 67 N (2,161 nodes) with the bodies | 15 ms | 6 ms | 398 KB |
| 紫微 flow, 64 instants in 64 different years, with `pace` | 600 to 640 ms | **84 to 135 ms** (the natal chart) | 362 KB |
| the same call without `pace` (core, directly) | 510 to 585 ms | 510 to 585 ms | |
| a repeat of any of them (LRU hit) | 1 to 3 ms | | the same bytes |

The windows are far inside ADR-0089's rule (50 ms at p95). **The 紫微 flow is not**: its longest turn is 84 to 135 ms against a 50 ms rule, because one natal chart cannot be cut; a worker thread (`sweph` was shown to run in one,
ADR-0089; `iztro` was not tried) would be the exit. A first attempt that cut the instants into chunks of 8 calls of `ziweiFlow` held the loop for 145 ms and cost 1,000 ms (it rebuilt the chart for every chunk); the per-item `pace`
is the version kept. Typical live use (12 時辰 items, about one request a day of live time) is one call of 150 to 200 ms spread over a few turns.

### 8. The limiter

A **token bucket per session** (`TokenBucket`, `apps/server/src/auth/bucket.ts`, next to `LoginThrottle`, the only other limiter), held on the `AppContext` (`learnLimit`, overridable in `ContextOverrides` like `throttle`).
Tokens are **milliseconds of estimated compute**: capacity 4,000 (a burst of four seconds), refill 200 per second (a fifth of a core, sustained). The cost is estimated from the request alone, with no stopwatch, so a refusal
is the same on every machine and in every test: a Swiss call 0.01 ms, a day of the zone scan 0.1 ms, a 紫微 flow `40 + 10 x instants`, a 八字 flow `5 + instants`, an axis 120, a cache hit 1, never below 1. The largest window
costs about 90 and a 64-instant 紫微 flow 680, so one burst holds about 40 of the first or five of the second, and a session that goes on then waits; a refusal is `RATE_LIMITED` with `Retry-After` (seconds, rounded up). A cost above the capacity is held
to it, so no request is impossible. Keys are the session token hash, at most 1,000, least recently used out. In memory: a restart resets it, like the login throttle.

### 9. The LRU

`ResponseCache` (`learn/cache.ts`): 32 entries and 16 MiB, per `AppContext`, least recently used out; the value is the **response text**, so a hit is the same bytes as the miss (a test compares a hit, a second server and the same instant
written with another offset). The key is the SHA-256 of the normalised request (instants as epoch milliseconds, series sorted), the backend (`id`, `version`, `data`, data files, degraded reason), the **effective** options and the
pack reference; for a flow the birth, the school and the library versions (`LIB_VERSIONS`). An answer above half the byte cap is not kept. Birth data is part of a flow key: it is hashed, held in memory only, and gone with the
process; the cached text is as sensitive as `chartsAsOf`'s own cache (`charts.ts`), and no other session can ask for it without the same birth.

### 10. Nothing typed is a person, stored, or logged

- No entity read or write, no `context_snapshots` row, no audit or export record, no consent check (the owner's own screen, ADR-0050, ADR-0056), no MCP tool, no database change. A test counts the rows of **every** table
  before and after a window and two flows, and scans every table for the typed birth date and coordinates.
- The request log is method, path, status and duration (the logger omits queries and bodies); the one error line the routes add has the route and an error name. A test sends a window, two flows and two refused requests with
  sentinel coordinates, a birth date and time, and zone names, and asserts none appears in the captured log (while the paths do, so the test is not vacuous).
- **Offline.** The service worker returns before anything for every request that is not a `GET` (`if (request.method !== 'GET') return;`, `apps/web/src/service-worker/index.ts`), so a POST is never intercepted or put in
  Cache Storage, and the responses carry `cache-control: no-store`. A route test reads the guard from the worker's source (the worker cannot be imported in a server test) and checks the header. With the server unreachable the lab
  has nothing to show: it must say so (L8).
- **uid scoping.** The options come from `chartSource(app, uid(req))`; the bucket from the session. A test inserts a second user with other chart settings and a session, and each sees only their own.

## Tests (`apps/server/src/learn/routes.test.ts`, 59; plus 28 beside the new modules)

Real Swiss backend with the bundled data files, a real session and CSRF, through `app.request`: 401, 405, 403, `no-store`; no stored person and no row anywhere; **a node equals `westernFacts`** (every body, angle, cusp,
retrograde flag and house system, with the defaults and with Koch, mean node, true Lilith and Chiron), and the window's first node equals the exact answer; **the wire format keeps the budget** (a 30-day Moon through 0/360 and
a London day of houses, rounded and unwrapped, interpolated by the core functions, against direct calls); tiers (6 h, 1 day, 4, 2 and 1 minute), a 67 N Porphyry window with its breaks, a latitude axis, a date axis across the London
DST change, a year at 12 hours; the caps (36 hours exactly and one minute over, a year with every extra body, the largest window); years 999, 1000, 3000, 3001 and a window that crosses the end; the 1800 edge (the Moon's
two modes and its one break, Chiron `needs_data_files`/`out_of_range`, Chiron inside the files served, the houses across it unbroken); 25 hostile bodies and the malformed, nested and oversized ones; the flow (every layer
against `ziweiFacts`, `liu_nian` against `baziFacts`, `as_of_tz`, a date-only birth, the school's `show_nayin`, typed refusals, the axis against `ziweiAxis`, 64 instants equal to one direct call); the options and a second
user; determinism, the LRU (no new ephemeris call on a repeat, a different backend version is a different key, at most 32 entries); the limiter (refusal, `Retry-After`, a hit costs one token, recovery as the clock moves,
the 紫微 flow priced by its compute); the loop (bounded turn of the largest windows and of the 紫微 flow); the log; the engine without Swiss. Unit tests: `tiers` (4), `western-window` (6: the bodies a window must cover equal the bodies `westernFacts` asks
for, and the span equals the chart's), `ziwei-flow-pace` (1), `bucket` (5), `cache` (4), `window` (8: zone offsets through London, Lord Howe, Chatham and New York, local days across a gap and a repeat, packing).
The ADR-0089 budget test (19) now calls the route's own sampler, break functions and tier constants instead of its copies.

## Not decided here, for the owner or the next slice

- The numbers of the limiter are a first guess from the cost model (burst 4 s, 200 ms/s). L5 should check them against a real drag, a keyboard-held slider with settle requests and a live prefetch; they are one constant.
- `iztro` in a worker thread, if 84 to 135 ms for a 64-instant 紫微 flow is too much on a small host.
- Windows with bodies and houses on the time axis are limited to 36 hours because of the houses; a page that wants three days of bodies and a day of houses sends two requests.

## Consequences

- L5 builds the window-backed `EphemerisBackend` from `SkyWindow` (the L0 budget test has a working one) and the settle request; L6 reads `flow` items and calls `sliceAt` with `flow.slice_tables`. Both are in the status file.
- The web must not cache or persist a window or a flow with a typed birth in it beyond the page's memory (L8's privacy e2e).
- A new Swiss or iztro version must pass the budget test and the differential tests of the flows before a user sees it; the cache dies with the process, so a restart after an upgrade serves fresh numbers.

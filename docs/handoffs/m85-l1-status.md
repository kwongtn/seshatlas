# M8.5 L1 status: the learners' routes

Status: DONE (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (2, 6.2, 6.3, 6.5, 8, 11 row L1, 12). Decisions, caps, limiter, cache and the numbers measured: [ADR-0094](../adr/0094-learn-routes.md).
It builds on [ADR-0089](../adr/0089-learners-spike-and-budgets.md) (which replaces the plan's numbers), [ADR-0090](../adr/0090-bazi-flow-provider.md) and [ADR-0091](../adr/0091-ziwei-flow-provider.md).
`SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`, the plan file, `apps/web`, `packages/packs` and `packages/core/src/chartviz` were NOT touched. **No database change.** No `relations.yaml`, no `slices.yaml`.

## What exists

| Path | What |
|---|---|
| `packages/core/src/api/views/learn.ts` (+ two route keys in `api/routes.ts`) | The zod contracts: `SkyWindowRequest`, `SkyWindow`, `LearnFlowBody`, `LearnFlow`, `LearnAxisSpec`, `SKY_HOUSE_SERIES`. Exported from `@seshatlas/core` |
| `packages/core/src/learn/tiers.ts` | The ADR-0089 constants shared by server and tests: `bodyStepDays`, `houseStepMinutes`, `gridCount`, `FAST_BODIES`, `LATITUDE_*`, `LEARN_LIMITS` |
| `packages/core/src/providers/western.ts` | Two additive exports: `westernBackendBodies(opts)` (the backend bodies a chart with those options reads) and `WESTERN_SPAN_MS` |
| `packages/core/src/providers/ziwei-flow.ts` | `ziweiFlow(chart, at, opts, pace?)`: an optional callback awaited after each item. Nothing else changed |
| `apps/server/src/learn/routes.ts` | The two handlers, the plan, the caps, the cost estimate, the cache and bucket glue |
| `apps/server/src/learn/window.ts` | Synchronous sampling and packing (`sampleBody`, `sampleHouses`, `bodyBreaks`, `houseBreaks`, `packBody`, `packHouses`, `zoneOffsets`, `localDays`); the error-budget test uses them too |
| `apps/server/src/learn/cache.ts`, `apps/server/src/auth/bucket.ts` | The LRU of response texts; the per-session token bucket (on `AppContext.learnLimit`) |
| `apps/server/src/http/dispatch.ts`, `packages/core/src/api/spec.ts` | A 16 KiB body cap for the two routes (`LIMITS.learn_body_bytes`) |
| tests | `learn/routes.test.ts` (59, real Swiss + session + CSRF), `learn/window.test.ts`, `learn/cache.test.ts`, `auth/bucket.test.ts`, core `tiers.test.ts`, `western-window.test.ts`, `ziwei-flow-pace.test.ts`; `interpolate-budget.test.ts` (19) now uses the route's own sampler |

## `POST /api/learn/sky-window`

Session + CSRF header, JSON body, `cache-control: no-store`. Call it with the typed client (`api.call('POST /api/learn/sky-window', { body })`) or `fetch`; the client validates a response with zod (60,000 numbers cost a few ms), so a hot path may use `fetch` and trust the contract.

```ts
// request (z.input<typeof SkyWindowRequest>)
{
  from: string;                                 // RFC 3339 with offset: the first node (or the one instant)
  span_s?: number;                              // 60 .. 366*86400; absent with `exact` and with axis 'latitude'
  exact?: boolean;                              // ONE instant, unrounded: the settle request
  series: ('bodies' | 'houses')[];              // each once
  axis?: 'time' | 'date' | 'latitude';          // default 'time'
  place?: { lat: number; lon: number };         // required when series has 'houses'
  tz?: string;                                  // IANA; default the person's zone. Local labels, and the days of a date axis
  options?: { house_system?, node?, lilith?, zodiac?, ayanamsa?, extra_bodies?: string[] };   // overrides of the person's settings
}

// response (z.infer<typeof SkyWindow>)
{
  backend: { id: string; version: string; data: string };
  options: { house_system; node; lilith; zodiac; ayanamsa: string | null; extra_bodies: string[]; pack: string | null; bodies: string[] };   // "Options in use"
  tz: string; axis: 'time' | 'date' | 'latitude'; exact: boolean;
  offsets: { from_jd: number; utc_offset_s: number }[];       // the zone's UTC offset from each Julian day on; the first starts the window
  bodies?: {
    blocks: { t: number[];                                    // Julian day (UT) of every node
              series: Record<string /* backend body */, { lon: number[]; speed: number[]; breaks: number[]; modes: { from: number; mode: string }[] }> }[];
    unavailable: { body: string; reason: 'unsupported' | 'needs_data_files' | 'out_of_range' | 'error' }[];
  };
  houses?:
    | { status: 'ok'; t: number[]; snap: boolean;             // t: Julian days (time, date) or latitude degrees (latitude)
        series: Record<'asc' | 'mc' | 'vertex' | `cusp${1..12}`, { lon: number[]; breaks: number[] }>;
        used: { from: number; system: HouseSystem }[] }
    | { status: 'unavailable'; reason: 'unsupported' | 'needs_data_files' | 'out_of_range' | 'error' };
}
```

How to read it:

- **Bodies.** One block per step: the fast bodies (Moon, nodes, Lilith) and the rest are two blocks. A series is a Hermite series: `makeAngleSeries({ t: block.t, lon, speed, breaks: block.t.map((_, k) => breaks.includes(k)) })`, then `sampleAngleSeries(series, jd)`. `lon` is unwrapped and rounded to 1e-6; the sample is wrapped. `breaks` lists the nodes where the curve must not be crossed (a data-mode change at the 1800 edge); a sample inside a break is `{ ok: false, reason: 'break' }`: say so, do not draw. `modes` is for display. A body under `unavailable` has no series at all.
- **The backend names** are `sun ... pluto`, `true_node` or `mean_node`, `true_lilith` or `mean_lilith`, `chiron` ... (`options.bodies` lists what this chart reads). `westernFacts` maps `north_node` and `south_node` to `<node>_node` and `lilith` to `<lilith>_lilith` itself, so a window-backed `EphemerisBackend` answers `body({ body, jd })` by that name.
- **Houses.** `series.asc`, `mc`, `vertex`, `cusp1..12`, each Catmull-Rom (`makeAngleSeries({ t, lon, breaks })`, no speeds). `used[k].system` is the house system actually used from node `from` on; **compare with `options.house_system`** to say "Porphyry shown" (a window at 67 N is Porphyry throughout; its Ascendant has breaks). On a **date axis `snap` is true**: take the nearest node, never interpolate (`t` is one node per local day at the clock time of `from`). On the **latitude axis** `t` is latitude (241 nodes, 60 S to 60 N) at the instant `from` and the longitude `place.lon`; sample it at the slider's latitude, or use an `exact` request outside that range.
- **A longitude change is a time shift** of the same houses window: sample the houses series at `jd + d / 360.98564736629` (d in degrees east of `place.lon`); bodies are not shifted. No new request.
- **Local clock.** `offsets` has one entry unless a DST change falls inside the window. Local time of a node = UTC + the offset in force at its `jd`; format with `getUTC*`, no tz database.
- **Exact.** `exact: true` returns one node per series; read `t[0]`, `lon[0]`, `speed[0]` directly (`makeAngleSeries` needs two nodes). The numbers are Swiss's own. A readout in degrees, minutes and seconds should show these, or `sampleAngleSeries`'s value, never a payload longitude (`westernFacts` rounds to 0.01).

Windows to ask for (ADR-0089): live: `from = now - 2 h`, `span_s = 26 h` with bodies and houses (about 400 calls, 73 KB; prefetch the next when the cursor passes 75%, about one request per 18 hours of live time). A day scrub: the same. A date scrub: `axis: 'date'`, up to a year, bodies and the daily houses (178 KB). A settle: `exact: true` 250 ms after the last move. The latitude slider: one `axis: 'latitude'` request per instant.

## `POST /api/learn/flow`

```ts
// request (z.input<typeof LearnFlowBody>): exactly one of `at` and `axis`
{
  chart: 'ziwei' | 'bazi';
  birth: { date: 'YYYY-MM-DD'; time?: 'HH:mm'; tz: string; place?: { lat: number; lon: number } };   // no time = date only
  gender?: 'female' | 'male' | 'other' | null;
  as_of_tz?: string;                                        // the zone the instants are read on; default the person's zone
  at?: string[];                                            // 0 .. 64 RFC 3339 instants
  axis?: { layer: 'decadal' } | { layer: 'age' | 'yearly'; decadal: number } | { layer: 'monthly'; year: number }
       | { layer: 'daily'; year: number; month: number; leap?: boolean } | { layer: 'hourly'; date: 'YYYY-MM-DD' };   // 紫微 only
}
// response (z.infer<typeof LearnFlow>)
{ chart: 'ziwei'; flow: ZiweiFlow } | { chart: 'bazi'; flow: BaziFlow } | { chart: 'ziwei'; axis: ZiweiAxis }
```

`ZiweiFlow`, `BaziFlow` and `ZiweiAxis` are the provider outputs **untouched**: see [m85-l3a-status](m85-l3a-status.md) and [m85-l2a-status](m85-l2a-status.md) for every field. Notes for the route:

- The options (school, 四化 table, 真太阳时, 起运 method, 子时 rule, language, show 纳音 ...) are the person's own settings and pack; the request cannot change them; `flow.options` and `flow.chart_data` print what was used.
- `ZiweiFlow.slice_tables` is what `sliceAt` needs for 流分/流秒 (with `items[k].hourly.shichen.from_clock` and the item's `hourly.index` and `stem_key`). No sub-layer is requested from the server.
- A birth without a time is `date_only` for 八字 (noon, no hour pillar, flagged) and `BIRTH_TIME_UNKNOWN` for 紫微.
- 12 時辰 items for live use are one request of 12 instants. A response holds 5.6 KB per 紫微 item, 1.4 KB per 八字 item.

## Errors the pages must show (all `application/problem+json`)

`VALIDATION_FAILED` (422) with `errors[].code`: `DATE_OUT_OF_RANGE` (a window outside the years 1000-3000, or a date a library cannot read), `WINDOW_TOO_LARGE` (houses along time over 36 h; over 6,000 calls), `OPTION_INVALID`, `EPHEMERIS_UNAVAILABLE` (sidereal without Swiss), `PLACE_REQUIRED`, `SPAN_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`, and the shape codes. `RATE_LIMITED` (429) with `Retry-After`: the page waits and retries once, then says so. `UNAUTHENTICATED` (401), `CSRF_FAILED` (403), `PAYLOAD_TOO_LARGE` (413, a 16 KiB body). Offline there is no response at all: the lab says so.

## What to build in the web from this (not started; L5 and L6)

1. **A window-backed `EphemerisBackend`** (`id: 'window'`), about 40 lines, the one the L0 budget test already proves (`interpolate-budget.test.ts`, "a window served as a backend feeds the western provider unchanged"): `body({ body, jd })` samples the block series of that body (an `unavailable` body or a break answers `{ ok: false, reason }`), `houses({ jd, lat, lon, system })` samples the 15 series at `jd` (shifted for a longitude change) and builds `{ ok: true, used, asc, mc, vertex, cusps }` from `used`. `setEphemerisBackend` around the `westernFacts` call, as the budget test does; the page keeps the SkyWindow in memory only.
2. **Fetch discipline:** one request in flight, `AbortController` on a newer one, an in-memory memo by request, the 75% prefetch, `exact` only on settle or on grabbing a control (never per live tick); the live clock makes about one request per 18 hours (plan 6.5).
3. **"Options in use"** line from `SkyWindow.options` and `flow.options`.
4. **Never persist or share** a request body: no `localStorage`, no fragment, no Cache Storage (the service worker already ignores POST).

## Verified

- `corepack pnpm exec vitest run apps/server/src/learn apps/server/src/auth/bucket.test.ts packages/core/src/learn packages/core/src/providers/western-window.test.ts packages/core/src/providers/ziwei-flow-pace.test.ts`: all pass (59 route tests, 19 budget tests, 28 unit tests). The whole `server` project (1,802 tests) passed with the routes in; `corepack pnpm typecheck` clean; Biome clean on my paths; `scripts/check-no-randomness.mjs` passes.
- Measured through the route (ADR-0094 section 7): the largest window by calls 31 to 34 ms with a longest event-loop turn of 7 to 11 ms; 36 h of houses at 67 N 15 ms and 6 ms; a 64-instant 紫微 flow 600 to 640 ms with a longest turn of **84 to 135 ms** (unpaced 510 to 585 ms in one block). Cache hits 1 to 3 ms.

## Not verified

- No browser, no network round trip, no real drag: the bucket numbers (burst 4 s, 200 ms/s) are a cost model, not a measurement of a lab session.
- The 紫微 flow's longest turn is above ADR-0089's 50 ms rule (one natal chart is the atom); a worker thread was not tried for `iztro`. `ziweiAxis` is not paced (about 100 ms for the decadal axis).
- A host slower than this Mac (ARM board): the slice of 500 calls was sized for it by estimate.
- Zone offsets assume at most one change per day (no zone does otherwise); the zone scan and `localDays` were tested on London, New York, Lord Howe and Chatham only.
- Sidereal windows were run with Lahiri only; Ceres, Pallas, Juno and Vesta windows were never run on their own (ADR-0089 left them unmeasured); dates outside 1800-2399 beyond the 1800 edge.
- The service-worker property (a POST is never cached) is checked by reading its source in a server test, not by a browser test (L8's privacy e2e should).
- Multi-user: there is no sign-up flow, so the second user of the test is a row inserted by hand.

## Open questions

1. **The limiter's numbers** (ADR-0094 section 8): burst 4,000 ms of estimated compute, refill 200 ms/s. Fine for the plan's traffic; L5 should confirm with a real session.
2. **`iztro` off the main thread?** 84 to 135 ms for a 64-instant 紫微 flow is the longest hold of the event loop in these routes. A worker would remove it; it was not built (ADR-0089 decided against a worker for Swiss, which is far inside its rule).
3. **A window longer than 36 hours with houses** is two requests (houses and bodies). If L5 wants three days of bodies with a day of houses in one call, say so: the plan could be changed to take a separate `houses_span_s`.
4. **Partial bodies.** A body unavailable at any node is unavailable for the whole window. If the owner wants the Moon-style partial answer for Chiron across 1800, `unavailable` would carry the node range instead.

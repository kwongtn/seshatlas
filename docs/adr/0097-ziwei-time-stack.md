# ADR-0097: The 紫微 time stack (M8.5 L6a)

Status: IN PROGRESS (written early, 2026-11-10; the sections after "The natal chart" are filled in as the slice is built). Slice L6a of the Learners' section
([plan](../ideas/m8-5-learners-section.md), sections 5.2 to 5.5, 6.3 to 6.5, 7, 10, 11 row L6 (紫微 half), 12). It builds on [ADR-0091](0091-ziwei-flow-provider.md) (the 紫微 flow and the 流分/流秒
mapping), [ADR-0092](0092-learn-controls-kit.md) (the controls kit), [ADR-0094](0094-learn-routes.md) (the routes) and [ADR-0096](0096-time-stack-amendment-verdicts.md) (the spike: adopt none of A7 to A9,
A10 only as a rule and a key snapshot test). `SPEC.md` and `README.md` were not touched. Status and numbers: [m85-l6a-status](../handoffs/m85-l6a-status.md). Nothing here draws, shuffles, picks or interprets (P1, P2).

## The natal chart: what L1 and L3a lacked, and how it was closed

The spike (ADR-0096) put a flow layer into `payload.horoscope[layer]` and got a scene byte-identical to `ziweiFacts`', but it took the natal part of that payload (`astrolabe`: the twelve palaces
with their stars, 干支, 大限 ranges, 长生 and 神煞) from `ziweiFacts` itself, which the browser cannot run (no `iztro` in the bundle). The flow provider (`ziweiFlow`, ADR-0091) built that natal chart
internally and returned only `library, options, birth, gender_used, mutagen_table, slice_tables, items, chart_data`; the route (`POST /api/learn/flow`, ADR-0094) returned it untouched; and no route
returns a natal chart for typed birth data (`GET /api/entities/:id/charts` needs a stored person, and the sandbox reads none). So the web had everything for the layer overlay except the grid it overlays.

Closed, with the orchestrator's go (2026-11-10), by one additive field: **`ZiweiFlow.natal` is the `astrolabe` of the `ziweiFacts` payload at the birth, unchanged** (`packages/core/src/providers/ziwei-flow.ts`).
The route needed no change (the response schema carries the provider output as `z.custom<ZiweiFlow>`, and the cache key, the log and the limiter do not look inside it). With `options`, `birth`, `gender_used`,
`mutagen_table` and `chart_data` of the same flow and one item's layers as `horoscope`, it is the payload the 紫微 picture needs: a test builds `buildZiweiScene` from the flow pieces and from `ziweiFacts` for
every period, four people, four items each, and the scene JSON is equal. Nothing existing moved: `ziweiFacts`, its payload, `ZIWEI_PAYLOAD_SHAPE`, cache keys, stored snapshots and every export are untouched;
a flow response gains one field (the keys test lists it).

- **Size and cost.** A typical 12-item (12 时辰) response is 77.3 KB without and 86.8 KB with the natal chart: +9.5 KB (+12%). Extra compute: none (the chart was already built for the head and the spans; the
  field is a reference), and 0.013 ms to serialise it. The time of a 12-item flow is unchanged at about 81 ms warm (provider alone).
- **Privacy.** The natal chart is typed-input data returned only to the session that sent the birth. It is stored nowhere (the LRU holds it in memory with the rest of the answer, keyed by the hash of the
  birth, as before), logged nowhere (the request log is method, path, status and duration; the privacy test of the route still finds no typed value), and never leaves the page.
- **Tests.** `ziwei-flow.test.ts`: `natal` equals `ziweiFacts(...).astrolabe` for all ten people of the differential (both 子时 conventions, 真太阳时, a school, English, zh-TW, a 闰月 birth, another read
  zone) and does not depend on the instants or the read zone; the scene from the flow pieces equals the scene from `ziweiFacts` for every period. `routes.test.ts`: the route's `natal` equals the astrolabe of
  `ziweiFacts` at every instant, the strict response schema accepts it, the same request gives the same bytes from the cache. The existing tests pass unchanged apart from the key list of the shape test.

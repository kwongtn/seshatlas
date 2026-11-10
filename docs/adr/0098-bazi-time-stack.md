# ADR-0098: The 八字 time stack (M8.5 L6b)

Status: accepted, 2026-11-10. Slice L6b of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 5.2 to 5.5, 7, 10, 11 row L6 (八字 half), 12).
It builds on [ADR-0090](0090-bazi-flow-provider.md) (the 八字 flow), [ADR-0092](0092-learn-controls-kit.md) (the kit), [ADR-0094](0094-learn-routes.md) (the routes), [ADR-0096](0096-time-stack-amendment-verdicts.md)
(the spike: A9 is not adopted) and the pattern of [ADR-0097](0097-ziwei-time-stack.md) (the 紫微 stack). `SPEC.md` and `README.md` were not touched. Status and numbers:
[m85-l6b-status](../handoffs/m85-l6b-status.md). Nothing here draws, shuffles, picks or interprets (P1, P2).

## 1. The one core change: 真太阳时 is natal only (supersedes ADR-0090 convention 4)

Owner question 2 of ADR-0096, answered with the spike's recommended default. `baziFlow` used to read the 流日 and the 流时 on the apparent solar clock of the birth longitude when the person's
`bazi_true_solar_time` option is on. It now reads them on **the civil clock of `as_of_tz`**, like `ziweiFlow` does. 真太阳时 stays a natal option: `baziFacts` and the head of the flow (the four natal
pillars, the 起运) still apply it, and the item no longer carries `true_solar_clock` or `true_solar_shift_seconds`.

- **Why.** The as-of clock is the learner's moment ("now" on their clock, or the chart's), and the two stacks should agree on it. A solar clock for the as-of layers made `as_of_tz` meaningless
  for a person with the option on (the layers did not follow the zone), and put the 流时 edges at odd civil minutes (a 时辰 that ended at 12:31 on the wall clock), which the live cadence and the
  scrubbers could not show honestly. The natal chart is where the option has a classical use.
- **What moved.** `packages/core/src/providers/bazi-flow.ts` only: the clock of the day and hour search, the item shape (two optional fields gone), the header comment. `baziFacts` and everything else in
  core are byte-identical. In `bazi-flow.test.ts` the helper that builds the reference pillar (`bornAt`) reads the civil clock of the read zone without 真太阳时, and the two tests that pinned the old
  behaviour were replaced by two that pin the new one (the as-of layers are the same with the option on or off, and follow the read zone with it on). **The differential test against `baziFacts`
  (2,100 instants, ten people, three with 真太阳时) is green and unchanged**: `liu_nian`, the current 大运 and the head never depended on the solar clock.
- **Consequence for ADR-0090.** Its convention 4 ("真太阳时 ... applies to the 流日 and 流时") is superseded by this section; the rest of that ADR stands.

## 2. Decisions of the stack

**Where it lives.** `apps/web/src/lib/learn/bazi/` (state, lists, pictures, facts, components, tests) and the UNLINKED route `apps/web/src/routes/learn/bazi/` (`+page.ts` loads the `learn` and `charts`
catalog areas; no navigation, search or palette entry; L8 owns the shell). The sandbox person is a fixed fictional constant in `bazi/sample.ts`, marked as the placeholder for the sandbox pack file of L7.
Nothing reads an entity. The route chunk loads lazily; no chart engine is in the bundle (the e2e spec scans every script the page loads).

**The data: one route, one kind of request.** Only `POST /api/learn/flow` with `chart: 'bazi'` and `at` (up to 64 instants). There is no 八字 `axis` and none was added (ADR-0094, owner scope). A scrubber's list
is made from the items of a few sampled instants, and every `from` and `to` in it is a span the server wrote:

- An item holds five spans (大运, 流年, 流月, 流日, 流时). Its **cell** is where they overlap; two items share a cell or have disjoint ones (tested). The cell is the unit of "nothing changes inside it", so a
  live clock between two edges reads one object from memory.
- A **list** is the distinct spans of one level among the items asked for inside the unit above. The sample steps are fixed and below the shortest unit of the level (a 流年 is at least 364 days: step 180 days;
  a 节 month at least 29: 14 days; a day at least 23 hours: 20 hours; a 时辰 at least 1 hour: 45 minutes), so no unit is missed. This is **not calendar arithmetic**: the step only chooses which instants to
  ask about, and what a hit says (the 立春 year, a 节 month that starts at 17:52:05, a day that starts at 23:00) is the server's. A test compares the sampled list with a dense scan for three zones, a late 子, the
  1986 Shanghai clock change (a 时辰 of one hour) and the 节 day. The 大运 list places one instant in the middle year of each cycle from a 流年 the server gave (by whole mean years, a few days off against
  a half-year margin), plus the birth for the stretch before the first cycle.
- A day that holds a 节 moment is in the day lists of **both** months, with the same edges; choosing it in the earlier month starts at its own midnight, in the later at the 节 moment. The same holds for a 子
  hour that spans midnight, and for the late-子 convention (a 23:00 day: twelve 时辰 instead of thirteen). A 大运 is a run of whole 流年 spans (ADR-0090 convention 2) and the page says so, "per the calendar
  library", beside the 起运 line.
- **Requests.** In this order and one at a time: the held cell for the instant (one instant when the scene does not tick; a day of hours, one hour apart, when it does, so that a cell a 节 cuts out of an hour is not
  missed for long); the missing list top down; the units around the selection in a chunk when the near ones are missing; and, only while live, a new window when the held cells reach less than four hours ahead.
  No instant is asked twice. A live session drops what is three days behind the clock and forgets having asked for it; the lists are kept.

**The pictures.** The M7.3 pillars builder, and nothing else (ADR-0096: A9 is not adopted). The natal picture is the builder's own without its element bars and foot; without a birth time the hour column is
dropped (the builder needs a fourth pillar, so the day pillar stands in for it and every node of that column and the description are removed). The flowing pillars are the same builder fed the layer pillars in its
four slots, then: unused slots dropped, every key moved to `learn.bz.flow.<column>…`, terms dropped (a flow column is not the glossary's "year pillar"), the heavy 日主 frame and bold head of its third slot reset.
The stack grows downwards: 流年; 流年, 流月; and so on to 流时; the 大运 layer adds no flowing pillar (the strip marks the cycle that holds the instant); the 小运 is a layer of its own, offered only while the item has one
(a birth time is known and the year is not before the birth). Both pictures are drawn by the chart page's `SceneFigure` (pin, tooltip, one tab stop). The table twin lists the same facts and is the accessible alternative:
a test builds both from the same answer for every layer and compares them, and the text of both is a golden file.

**Layer, step, live.** The step ladder is the kit's `bazi-flow` view: it ends at 时辰 and lists 流分 and 流秒 off, with the plain reason (`learn.reason.baziNoSlices`), always on screen; the page passes the plan with
the extension toggle removed, and adds a sentence beside it. The stack opens at day granularity (no ticking) and goes live when 时辰 is chosen (kit cadence: on the minute); a grab is manual, and Follow now, Pause and
Freeze are the kit's. A tab that is hidden makes no ticks; the polite announcement is one sentence per stop and at most one a minute while live, written from names, 干支 and 十神 only.

**Inputs and options.** Date, birth time (optional), gender, the zone of the birth clock, a place only when the person's 真太阳时 option is on (natal only), and the clock the layers are read on (the viewer's zone by
default). A missing gender blocks the view with the kit's reason; a missing time asks for a date-only birth, and the page says in words that the hour pillar is not shown, that the 起运 is approximate (the flow
reads 12:00) and which natal pillars depend on the time. Nothing is guessed. "Options in use" prints the school, the chart-data pack, the 起运 method, the month boundary, the late 子 rule, whether 纳音 and 十二长生
are shown, the zone, that 真太阳时 is natal only, and that the 大运 changes with the 流年. The scene is in the URL fragment (`lab=bazi`, the unit, the layer, the zone, a live flag or the instant, and the birth as a
day number, minutes and a gender index); nothing is stored anywhere.

**Not built (owner decisions and scope).** Relation marks (合冲刑害): `relations.yaml` does not exist and its SPEC edit is not authorised, so none is drawn or listed (L6c is blocked; a test greps the sources).
Saved scenes: not in v1. Side-by-side compare: deferred. A real person's chart: L8. A 流分 or 流秒 for 八字: not in v1.

**Mechanics only (P2, P1).** Pillars, 十神 names, numbers, dates and edges; no sentence says what a pillar, a 十神 or a cycle means. No randomness and no system clock outside the kit's clock service (the kit's
guards scan these files too).

## 3. Consequences and numbers

- A 八字 learner's lab exists on an unlinked route; L8 mounts it, L7's lessons point at the builder keys (`bazi.pillar.day`, `bazi.dayun.3`) and the lab keys (`learn.bz.flow.<column>…`), and a rename shows up as a diff of
  `fixtures/charts/golden/m85-bazi-keys.txt`.
- Requests: 6 at opening (day step), 5 in three days live at 时辰, none inside one 时辰; the largest request is a list of 37 instants (about 50 KB). One discrete step at 4x CPU throttle: no frame over 50 ms (p50 16.7 ms, p95 33.4 ms
  over 120 steps). The route chunk is 44.1 KB raw, 14.8 KB gzip, and holds no calendar engine. Details and what was not verified: [m85-l6b-status](../handoffs/m85-l6b-status.md).
- The flow item shape lost `true_solar_clock` and `true_solar_shift_seconds`. A future 八字 sub-hour layer or relation marks (needs `relations.yaml` and its SPEC edit) would extend the lab-side flow figure, not the builder.
- Open for the owner: the 小运 as a layer or a fifth column; what the strip shows after the last 大运; whether the natal figure should regain the element bars (status file, "Open questions").

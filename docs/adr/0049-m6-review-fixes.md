# ADR-0049: M6 review fixes (chart egress gate, readable dates, one-line names)

Status: accepted, 2026-11-05. Findings M1 to M12 of the independent M6 review (`docs/security-review.md`, "M6 independent review").
No owner decision was reversed. Where a rule below is stricter than ADR-0046/0047/0043, the owner can relax it: see "Questions for the
owner (M6 review)" in `docs/security-review.md`. SPEC.md and README.md were not touched; nothing here changes a SPEC schema.

## Decisions

1. **One gate for every chart egress: `chartsMayLeave(profile, options, coarsenDates)`** (core, `bundle/render.ts`). Profile `none`, or
   `pseudonymize` with the owner's `keep_birth_data` and without `coarsen_dates: month`. Used by the bundle `charts` section, the
   `{{ziwei.*}}`, `{{bazi.*}}`, `{{western.*}}` variables (server `llm/bundle.ts`) and MCP `get_entity_chart`. Two changes against the
   ADR-0047 wording "profile none, or keep_birth_data":
   - `strip` never carries a chart. Its redactor drops birth data whatever `keep_birth_data` says (`redaction/redactor.ts`, `birth()`);
     the chart gate did not, so a `strip` client saw the full birth date and time through the chart.
   - `coarsen_dates: month` withholds the charts. A chart is read at the reading's own day (流日, 流时, the transits); the calendar
     section is already withheld for the same reason (`calendarAllowed`).
2. **Dates the libraries cannot read are the caller's input to fix.** `readableBirth` (server `entities/birth.ts`) derives the 农历
   date and the moon facts stored with a birth before anything is written: the days 5 to 14 October 1582, years near 1 and 9999 and a
   year-10000 instant written with an offset answer `422 VALIDATION_FAILED`, finding `BIRTH_DATE_UNSUPPORTED`, fixed sentence. Used by
   `POST` and `PATCH /api/entities`, `GET /api/birth/lunar-to-solar` and the mirror importer (a `MirrorError`). `computeOrRefuse`
   (`context/snapshots.ts`) does the same for a reading or a preview (`CONTEXT_DATE_UNSUPPORTED`). In core, `lunarOf` and `lunarFacts` throw
   `RangeError`; `baziFacts` throws `ChartError` `DATE_OUT_OF_RANGE` (as `ziwei` did), so a stored birth the libraries cannot read is a
   typed chart state, never a 500 on the entity page.
3. **Years 1 to 99 are literal.** `Date.UTC` reads them as 1901 to 1999: `ziwei` charted the wrong year for an ancient birth and the
   solar terms of the `lunar` provider were off. `wall.ts` `utcMs` uses `setUTCFullYear`.
4. **The Western sky is computed for the years 1000 to 3000.** astronomy-engine integrates Pluto numerically far from its tables: 1 to 5 s on
   the event loop for a year past 5000, reachable by `get_astro_context` (60 calls a minute), the wizard preview and a reading when the
   operator lists the provider. Outside the span `westernFacts` throws `ChartError` `DATE_OUT_OF_RANGE` (state `date_out_of_range` on an
   entity page, 422 on a reading or preview, `INVALID_ARGUMENT` on MCP). Inside it a call stays under about 0.1 s.
5. **A personal name is one line** (`oneLineName`, core): line breaks and control characters become one space, bidi overrides are dropped,
   ZWNJ, ZWJ and the direction marks stay. Applied by the API schema, the mirror record and the name index (so rows saved earlier are
   safe). `bundle/text.ts` `local` and `primary` also run `noHeadings`, so a pack name with a newline and `# Instructions` cannot forge a
   heading either (same rule as L5 for the method facts; built-in output is byte-identical).
6. **A carried chart is a claim, not a calculation.** The hash of a snapshot covers its inputs, not its text, so a mirror file could put any
   words into a chart that carries the footer "calculation, not an interpretation". `verifiedEntitySnapshots` (server `context/charts.ts`) recomputes
   an entity's snapshots on mirror import and keeps a carried one, with its id and time, only if it is equal to the recomputation (an honest
   file round-trips byte for byte). Reading snapshots (lunar, moon, transits) are still taken as carried (ADR-0018): owner question.
7. **Small hygiene.** `ensureEntitySnapshots` checks that the entity still exists after its awaits (a person purged while a page was
   computing no longer gets snapshots written back); the in-memory chart cache has an epoch so a computation that finishes after a purge does
   not re-seed it; `PATCH /api/entities/:id` with `birth` or `gender` clears the cache; `reindexMethodReadings` works in slices of 250 and lets
   other requests in between (13 s for 10,000 cast readings on the single thread, before).

## Consequences

- A reading in the days dropped in 1582, or any date in the years the calendars cannot read, can no longer be saved (it was a 500).
- A person with a birth before 1000 or after 3000 has `ziwei` and `bazi` charts but a `western-astrology` state `date_out_of_range`.
- With `keep_birth_data` on and `coarsen_dates: month` on, the charts are withheld with the reason `redaction_profile`; the owner picks which of
  the two options matters more.
- ADR-0047 "Shortcuts and risks" (the 1582 500) is closed by item 2.

# ADR-0055: Web chart choices, houses, angles and the chart wheel (M6.1, stream W7)

Status: accepted, 2026-11-06. Implements the owner's decision of 2026-11-05 ("implement the famous conventional ones and allow user to choose;
make it open too") in the web app, on top of [ADR-0051](0051-swiss-ephemeris-and-western-options.md) (Swiss Ephemeris, western options),
[ADR-0052](0052-chart-data-packs-and-schools.md) (chart-data packs, schools) and [ADR-0054](0054-server-chart-choices-and-packs.md) (the server's API).
Extends [ADR-0048](0048-m6-web-charts.md). Charts stay calculations (P1, P2): nothing here writes or implies an interpretation.
Flows and tests: [m61-web-status](../handoffs/m61-web-status.md).

Amended 2026-11-06 (M7.1b, [ADR-0069](0069-western-interactive-picture.md)): the wheel is no longer `aria-hidden` and no longer a plain picture:
it is a named, interactive figure (marks named by their table rows, pin, chips, layers, zoom), so the sentences below that call it hidden,
not interactive or without zoom are marked "was" in place. Everything else about it (the numbers, the planets-only wheel, the switch) holds.

Amended 2026-11-06 (owner request, items 6 and 7 below): the wheel is always drawn, as a planets-only wheel when the houses are
unavailable, and the one switch is now **Show written details** (default on, `seshatlas.charts.western.details`; the old
`seshatlas.charts.western.wheel` key is ignored). Off means a wheel with symbols only and the written details kept in the page,
visually hidden for screen readers.

## Decisions

1. **One Charts section, three groups (紫微斗数, 八字, Western chart), one Save.** `lib/settings/ChartsSection.svelte` loads
   `GET /api/settings/charts` (values, `explicit`), `GET /api/methods` (the schools and orb presets of the pack in use),
   `GET /api/methods/:ref/data` of the western pack (aspects, bodies) and `GET /api/ephemeris`; `ChartsForm.svelte` is the form. A part that
   fails to load takes away only its own choices (no ephemeris line, no school picker, built-in aspect and body lists).
2. **"Not set" is a real choice for what a school may decide.** A school's conventions give way to every option the person set (ADR-0052),
   and the server passes a key only when it is set. A form that always sent all values would make every option explicit and a school useless.
   So the options a school can preset (紫微: algorithm, 闰月, 真太阳时, the two year turns, the age rule; 八字: 起运, 节 boundary, 真太阳时,
   纳音, 十二长生) start as "Not set (the school decides, else the default)" unless the server lists them in `explicit`, and are sent as `null`
   when left there. Western options and the 紫微 language and "other" gender have no school and are plain values with the default marked.
3. **The choices come from data, not from code.** Schools and presets are the active pack's (name, description, source shown as the hint);
   the aspects (the orb boxes; minor aspects only with the Minor aspects switch) and the asteroid bodies are the western pack's. House systems and
   ayanamsas are the code-defined lists of core (`HOUSE_SYSTEMS`, `AYANAMSAS`), each with a label and one sentence in the catalogs. A school
   or preset the pack in use lacks is kept, named "(not in the pack in use)", so the person can clear it (the server says `unknown`).
4. **Honest disabling.** The sidereal option is disabled when the Swiss Ephemeris is not running (the server would refuse; it never draws a
   tropical chart under a sidereal label) and the page says why; Chiron and the asteroids are disabled with the reason ("needs the data file
   seas_18.se1" / "needs the Swiss Ephemeris, which is not running"), but a body that is already ticked can still be unticked.
5. **Ephemeris status** (`settings/EphemerisStatus.svelte`): one sentence of facts ("Swiss Ephemeris 2.10.03, built-in mode, houses
   available"), the plain reason and fix when it is not running, the optional files found and their state, and how to add them (the
   `ephemeris/` folder of the data folder, then restart). No paths are shown (the server sends none).
6. **The Western tab** shows, in this order: notes (the Swiss Ephemeris is not in use; why there are no houses with the exact fix; the polar
   fallback), the **Show written details** switch and the wheel, the **Houses** table (house, cusp sign, degrees), the **Angles**, the planets
   with their **house**, what was left out and why, the aspects, the transit table (with the natal house of each transiting body) and the
   transit aspects, then "Options used" and the orbs. Tables are the source of truth and use `ScrollRegion`. Names of bodies and aspects
   come from the payload's `labels` (the pack's own words), with the built-in names as the fallback (`charts/labels.ts`); a Traditional
   rendering of a Simplified-only name goes through `zhText`. "Options used" is built from the settings' own labels (`charts.set.*`,
   `charts.house.*`, `charts.ayanamsa.*`), never raw keys; an unknown value stays as it is. The server's typed `houses` state wins over the
   payload's reason (`latitude_missing` / `longitude_missing` link to the birth field; the others have no field to fix and say so).
7. **The wheel** (`charts/ChartWheel.svelte`, geometry in `wheel.ts`) is an SVG of the same numbers: house 1 at 9 o'clock, longitudes
   counter-clockwise, 12 house spokes from the cusps, the sign ring (glyph and text), planets at their true longitude with a tick and nudged
   labels (`layoutBodies`), and aspect lines that differ by colour **and** dash (conjunction a ring, sextile dashed, square thick, trine thin, opposition long
   dash, minor dotted; the minor ones start switched off since M7.1b). The picture (was `aria-hidden`; now a group named by its title and
   description, with its marks as buttons, ADR-0069) has a visible caption that says the tables are the full record, a text legend that lists
   the line styles, and every glyph comes with its text. It is drawn whenever the natal chart exists; without houses (no birth place) it is a
   planets-only wheel (0 Aries at 9 o'clock, no spokes, house numbers or Asc/MC marks) and the visible house-state note says why. A vertex
   aspect is not drawn (the vertex is not placed). Tokens only, so dark mode follows. The **Show written details** switch (remembered in
   `localStorage` as `seshatlas.charts.western.details`, in try/catch, default on) sits above the wheel: off, the labels are the
   body and sign glyphs only (`minimal` prop of `ChartWheel`; Asc, MC, Rx and the aspect legend stay) and the tables, lists and option
   lines get the `.visually-hidden` class instead of being removed; warnings and notes stay visible in both states.
8. **紫微 and 八字** name the school (its name from `GET /api/methods`, the id otherwise) and `pack@version` in "Options used"; 紫微 lists the
   stars the pack moved or added; 八字 gets an "Options used" line (it had none) and the 纳音 / 十二长生 rows when asked for.
   A pack the person chose but that is gone is said calmly ("so this chart was made with …", from the `pack_fallback` note).
9. **Method packs list** (`MethodPacks.svelte`): the chart adapters appear in the same list, grouped by adapter, each pack with its schools or
   presets; languages are shown by name (`Intl.DisplayNames`), not by code; one sentence says what a chart-data pack is. No link into the repository.
10. **About** renders `credits` of `GET /api/about` (Swiss Ephemeris, Astrodienst AG, AGPL-3.0) in its own section; only `http(s)` addresses become links.
11. **Composer:** no new variable (the western render already carries houses and angles inside `{{western.natal}}`); its description now says so, and
    the "left out" reasons cover the new chart reasons.

## Shortcuts and risks

- The wheel is drawn from the payload's stored longitudes only (was: not interactive, no zoom; since M7.1b it has pin, chips, layers and zoom,
  ADR-0069). Labels are rotated along the radius.
- Aspects to the Vertex are not drawn; the table has them.
- The pack-data view of the server (`GET /api/methods/:ref/data`) for chart adapters is read with a local, loose type; if S7 changes it the form
  falls back to the built-in aspect and body lists rather than failing.
- Chinese wording of house systems and ayanamsas is the agent's best standard usage with the Latin name kept in brackets; flagged for the owner in the handoff.
- The orb boxes are overrides; an empty box means "the preset's own orb" (sent as `null`). The preset's value is shown as the hint.
- Not checked in a real browser beyond the wheel; layout of the settings form at 390 px relies on the existing `Select`/`Switch`/`TextInput` components.

# CS ideas: charts as separate plugins or components, so each can be licensed on its own or left out of the base (ideation)

Status: **ideation only. Nothing here is built, decided or promised.** Written 2026-12-01 in chat for the owner, saved here on 2026-12-02 at the owner's
word ("Save plugin-split ideation"). Nothing in the repository was changed for it (no code, no SPEC, no schema).

The owner's ask (2026-12-01): see whether all the birth-chart pages can be separated into their own plugin or component, so that the charts can be
individually licensed, or not bundled into the base system, to avoid licensing issues. "Just ideate, do not do anything on this yet."

Facts about the repository come from reading code and docs on 2026-12-01; where a fact was read and not run, the text says so. Licence statements are a
reading, **not legal advice**. This note is the companion of [chart-plugins.md](chart-plugins.md) (CP: a plugin system for chart pictures and pages), which
settled the owner's earlier decision "plugin Option C: T1 own art plus T2 declarative diagram packs, no code plugins".

## 1. What the repository shows

- **Data and words are already separable.** Each chart system's data is a pack folder (YAML) that can be chosen or swapped. The guides and the
  diagram-pack pictures are separate in the same way.
- **Western is the spine.** Western's picture helpers are imported by 14 other picture modules. Vedic, KP and Human Design use its calculation kernel.
- **About 15 closed lists name every system.** The biggest are the provider ids and switches, the picture-kind registry (`packages/core/src/chartviz/kinds.ts`)
  and an 18-case picture switch on the server (`apps/server/src/context/charts-export-scene.ts`). Another is the `ChartRef.view` list of picture kinds in the export
  record, a closed set today (a `pack:<id>/<name>` view is the one open door).
- **No uninstall and no build lever.** There is no route, screen or CLI to uninstall a built-in pack, and `enabled` is never set false. The boot installer
  (`installBuiltins`) loads every folder under `packages/packs/methods`, so dropping a folder is the only way to leave one out.
- **A missing pack.** Eight systems throw `CHART_DATA_INVALID` without their pack. That is read from code, not run: test it before relying on it.

Added 2026-12-02, after Wave 4 landed: Human Design now has more surface than the day this was written (a core picture builder, the guide pack
`human-design-glossary`, the web tab with its picture, Save and Print, and e2e and Docker smokes). A "build without Human Design" has to leave all of
that out, not only the chart-data pack.

## 2. Where the licence exposure sits

- **Data and arrangements** hold most of it, and that layer is already separable. Human Design is the one recorded stop (ADR-0125, ADR-0136). Vedic figures
  read in a copyrighted translation, and the Ziwei and Bazi data (MIT-derived, no owner decision recorded), are open.
- **Code** has one exposure: the Swiss Ephemeris reading ("AGPL version 3, no 'or later'"). It touches Western, Vedic, KP and Human Design, so it belongs to
  the shared calculation core and not to any single chart plugin.
- **The AGPL limit on code plugins.** The base is AGPL. A separately licensed proprietary chart module linked into the app would not fit, in this reading.
  Individually licensed charts therefore work cleanly as **data, templates and words, not as code**. That matches the owner's earlier no-code-plugins decision.

## 3. Four ways to do it, cheapest first

1. **Edition manifest at build time.** Each chart gets one descriptor listing its provider, switch, tab, pack folders, guides, picture kinds and strings.
   The closed lists are generated from the descriptors, as the picture registry already is. A build flag leaves a chart out. A clean pilot would be
   "a build without Human Design".
2. **A licence flow for chart data packs.** Reuse the import review, the acknowledgement and the credit footer that diagram packs already have. Optional
   charts are then installed by the person, with their own licence terms shown.
3. **Move more pictures into the diagram-pack format.** The reference packs already draw the Mesoamerican numerals, a compass and the Human Design ring.
   Pictures we own stay built in; licence-sensitive ones leave the base. The 23-function grammar will not express everything, for example the Western wheel.
4. **Separate services.** Each chart runs as its own sidecar or MCP-style server. This gives the strongest licence isolation and costs the most.

## 4. What any real split needs

- An uninstall state for built-in packs.
- A clean "not installed" state in Settings and on the tabs.
- Split translation files per chart.
- Tests and e2e that depend on which charts are present.
- A decision on what happens to stored charts of a removed system. The existing per-system switch already filters them at read, so the build version can
  copy that.

## 5. Not yet determined

- Whether a mirror or backup prunes a removed built-in.
- Whether test fixtures reach production bundles.
- The bundle-size gain.

## 6. The lean, and the questions for the owner

**Lean:** do 1 and 2 together, piloted on Human Design, now that Wave 4 has landed. Keep Western, the ephemeris and the calculation core in the base.

Questions for later (none is open for an answer today):

1. Is the goal removing legal exposure, selling charts separately, or a smaller build?
2. Which charts are candidates?

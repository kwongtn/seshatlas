# Web status, M3 (people and things, mentions, consent, calendar and sky, statistics)

Kept by the web agent. Conventions: `apps/web/README.md`. Decision: [ADR-0019](../adr/0019-web-m3-entities-mentions-stats.md).
Server side: `server-m3-status.md`; stats shapes: `stats-core.md`.

## Built

| Route | What |
|---|---|
| `/entities` | Search (name, aliases, summary, stories), type and client filters, Entries / Trash view, consent badges, Load more |
| `/entities/new`, `/entities/[id]/edit` | One form: type, name, aliases (chips; hint that first names belong there), relationship, summary (`@` mentions), gender (with why), birth data, privacy class, "This is a client" (what consent means), pseudonym |
| `/entities/[id]` | Summary; both stored birth dates (公历 and 农历 with 闰月); stories timeline (add, edit, delete with Undo); readings with querent/reader/mentioned badges; consent status, recording form and history (`#consent`); derived charts in the shared "Calendar and sky" panel with Recompute (`#charts`); related entries and link editing; "What has left the system" (exports with destination, profile, time and reading; zip downloads); per-entity zip link; "In exports" choice (real name / pseudonym / removed, non-clients); trash, restore, purge (dialog: dry-run counts, required placeholder or anonymous, `@mention` and plain-name scrub with warnings, result summary; ADR-0024) |
| `/stats` | Filters in the URL (method, deck, querent, dates, tags, roles, granularity); overview; card frequency with the expected count; recurring cards labelled a heuristic with n, expected, ratio, p and caveats; orientation; suit and element balance; readings by month, ISO week, 农历 month, moon phase, weekday; categories and tags over time; interpretation quality by provider/model and template ("your own judgement"); Lenormand when present. Each chart has a table |
| Wizard | Querent radios (Self, recent people, Anonymous) plus "Someone in your diary"; reader; `@` in question and notes; mention chips; live 农历/moon line; Ctrl/Cmd+Enter saves (in the `?` sheet) |
| Reading | Querent, reader and mention chips (linked); "Calendar and sky" (农历, 干支, 节气, 时辰; moon phase, light, next new/full, sign; footer per provider) with Recompute |
| Export | Who is in the bundle with consent and "appears as"; effective profile with its reason; `CONSENT_REQUIRED` names the blockers, links to `#consent`, disables Copy/Download and says nothing was exported or recorded; note under related readings; "Redaction: …" in the history (E2E-013) |
| Settings | "New people in exports" (default for the form), "What redaction keeps" (keep birth data, keep places, month-only dates) and "Calendar and sky" (providers read-only, late 子 hour); People and Statistics in "More" for phones |

Findings fixed: E2E-010 (warm-up stamped only after every reading went through a controlling worker;
re-warm on `controllerchange`; one run at a time), E2E-011 (no chooser autofocus on coarse pointers),
E2E-012 (Ctrl/Cmd+Enter), E2E-013, E2E-014 (failed logout says so). The WebKit `fixme` in
`offline.spec.ts` (server fixer's file) can be retried. Drafts: kept across session expiry (written on
unmount), removed by an explicit logout after the screens unmount.

## Run

```sh
corepack pnpm exec vitest run --project web                        # 219 tests
corepack pnpm e2e tests/m3-journey.spec.ts tests/m3-a11y.spec.ts   # or all m3-*.spec.ts
```

E2E specs: `m3-journey` (person with aliases and a 闰月 birth → wizard with `@` and entity querent →
entity page with the reading and lunar chart → export refused → consent → pseudonymised clipboard
without the name or aliases → "what has left"), `m3-purge`, `privacy-purge` (person, two readings, placeholder and scrub, revisions, search, export), `privacy-exports` (Settings default, form, page choice, export reason), `m3-drafts`, `m3-stats`, `m3-zh`, `m3-a11y`
(axe on 11 screens in en/zh-CN x light/dark; no sideways scroll at 390 px). Seed helpers:
`e2e/harness/m3.ts`.

Bundle: first load of `/` 141.7 kB gzip before M3, 149.3 kB after (the entities and statistics
catalogs load with their routes: `loadArea`, `routes/entities/+layout.ts`, `routes/stats/+page.ts`;
without that it was 161.8 kB). Statistics are their own route chunk (~11 kB gzip). No calendar or
ephemeris library reaches the browser.

## For the server owner

- (Done) The consent route refuses `redaction_min: none` for a client, and the gate raises a stored `none`
  to `pseudonymize` for an entry that became a client later.
- (Done, ADR-0025) Batch names: `lib/mentions/names.svelte.ts` asks `GET /api/entity-names?ids=` once per 50
  ids instead of one `GET /api/entities/:id` per chip. A dry-run conversion `GET /api/birth/lunar-to-solar`
  gives the 公历 day of a 农历 date in one request (it was a binary search of about nine `GET /api/context`
  calls) and works with the lunar provider off.

## Known gaps

- "What has left" refreshes on reload after a per-entity zip download (the link itself is now offered for
  entries in the trash too).
- Birth "date only"/"unknown" stores 12:00 local time as a placeholder; `time_known` is the truth (no chart,
  no hour, no 时辰 is computed or shown for it; pinned by `context/time-known.test.ts`, ADR-0026).
- Lenormand card names fall back to keys without a deck detail; no reading-days heatmap (the calendar
  route takes no stats filter). The timeline's "asked for" filter (`browse/FilterPanel.svelte`) offers only
  Myself and Someone unnamed (it keeps a person already in the address, name-less); the statistics one now
  searches every person (`stats/QuerentFilter.svelte`) and could be shared with it.
- Mention suggestions open under the caret's line (`mentions/caret.ts`) in a field of two or more lines on
  screens wider than 40rem; below the field otherwise, or whenever the caret cannot be measured.

Screenshots reviewed (1280 and 390 px, light and dark, en and zh-CN, 11 screens) were taken from a
private server with seeded data; the script is not part of the repo.

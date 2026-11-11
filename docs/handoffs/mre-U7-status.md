# MRE U7 status: Adopt dialog and provenance (MRE.5, 2026-11-12)

Brief U7 of `docs/handoffs/mre-contracts.md` section 10. Done: all deliverables, tests green. No ADR (the brief names none; the server side is ADR-0108).

## What exists
- `lib/rectify/adopt/AdoptDialog.svelte`. Props: `open` (bindable), `caseId`, `entityId` (`case.entity_id`, null shows "not linked to a person"), `window` (`{start,end}` ms, `[start,end)`), `places` (`case.settings.places`), `onadopted(AdoptResult)`, `onrestored(AdoptUndoResult)`, `onclose`.
  Reads the person (`GET /api/entities/:id`) on every opening, then states the write: birth time (date and time fields, default `defaultAdoptTime`, "a time inside the window, not a measured time"), zone and place ticks (place chooser when the case has several), what is there now, the exact list "What will be written", the typed code (`shortId(entity)`) when `isDocumentedBirth`, then the result with Restore. A changed zone keeps the instant and moves the fields. A time outside the window is refused before any request.
- `AdoptRestore.svelte` (props `caseId`, `onrestored`): Restore as a two-step act (it overwrites later manual edits, ADR-0108 decision 6). Usable alone for an adopted case.
- `Provenance.svelte` (`reliability`, `source`, `layout: row | note`): the grade, read only, with its SPEC A.10 words and the "written by Reverse engineer" line. Mounted in `EntityDetail.svelte` (a row after the source) and `BirthDataField.svelte` (a note under Source). Loads area `rectifyAdopt` only when a grade exists.
- `adopt.ts`: `adoptPlan` (the preview of what the server writes; mirrors `rectify/adopt.ts` rules) and `placeLine`.
- `lib/entities/entity.ts`: `BirthDraft.reliability`, copied by `birthDraft` and sent by `birthBody`, so a save of another birth field keeps the grade (and `source`, which was already in the draft).
- Area `rectifyAdopt`: `rectify.adopt.*` in en, zh-CN and generated zh-TW (zh-TW committed for this area only).

## Tests (all green)
`adopt/adopt.test.ts` (7), `adopt/AdoptDialog.svelte.test.ts` (9: default and exact body, zone/place ticks and field move, window edges, typed code, server refusal at the field, no person, Restore two-step, nothing to restore, axe en/zh-CN/result), `entities/entity.test.ts` (grade round trip), `EntityForm.svelte.test.ts` (PATCH body keeps `reliability: C` and `source`), `EntityDetail.svelte.test.ts` (grade row, axe). Also green: `src/lib/{entities,i18n,help,rectify/case,rectify/shared}`. Biome clean on my paths, `svelte-check` has no error in my files, `guard`, `portability`, `i18n:zh-tw --check`. Full `corepack pnpm check` not run (other briefs have unfinished hunks: `lib/rectify/setup/` does not compile yet).

## For U5 (candidates)
Mount `<AdoptDialog bind:open caseId={c.id} entityId={c.entity_id} window={{start,end}} places={c.settings.places} onadopted={reload} onrestored={reload} />` with `reload = () => store.load()`: the server changed `status` and wrote an `adopt` revision. For an already adopted case show `<AdoptRestore caseId onrestored>` on its own. The dialog loads its own area, so the route does not need `rectifyAdopt`.

## Findings for others
- X1's `boundary.test.ts` (uncommitted, another brief) fails its P2 string lint on 93 strings across all `rectify*` catalogs, 26 of them in `rectify-adopt` ("you", "will", 会, 将要). The lint targets interpretation text; these are mechanics ("What will be written"). X1 or the orchestrator should scope it before it is made strict; I did not bend the UI wording.
- `lib/rectify/setup/SetupScreen.svelte` (U2, in progress) does not compile (`<Select<RunnerChoice>`), so `routes/rectify/rectify.test.ts` fails to load until U2 lands.

## Contract changes needed
None. (`AdoptUndoResult` now has its type in `api.ts`, as A2 asked.)

## Deferred / owner questions
None. Contract 12.12 holds as built: a manual birth edit keeps `reliability: C` and the `rectified (...)` source; clearing them would be a one-line change in `BirthDataField.svelte`/`entity.ts`.

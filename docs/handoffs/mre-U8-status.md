# MRE U8 status: compute switch in Settings (MRE.2b)

Done 2026-11-12. Commit scope `feat(web): MRE compute switch in Settings (MRE.2b U8)`. No ADR (the brief names none).

## What exists
- `apps/web/src/lib/rectify/settings/ComputeSection.svelte`: a `SettingsSection` (id `compute`) with:
  - the switch "Run heavy searches on the server" (`compute.server` of the settings document; absent = on). It saves at once with `PUT /api/settings` through `sectionSave`, is disabled while saving, and then re-reads `GET /api/rectify/capabilities`.
  - the state line (`available` / `unavailable`) and, only while the server can run, the three limits (seconds, concurrent, per day).
  - the operator lock (`rectify.compute.locked`) when `operator_enabled` is false. The switch stays usable: the stored intent survives, as S4 says.
  - a `SavedStatus` region ("Saved", or a failure with Try again). A failed save keeps the chosen value on screen.
  - a pointer to Method packs (`/settings/packs#methods`, same anchor as the charts section), and the privacy note.
  - It loads the `rectify` area itself, because the settings page loads only `charts`.
- `apps/web/src/routes/settings/+page.svelte`: one import and one mount line `<ComputeSection />` (after the packs section).
- `rectify.packs.pointer` added to `en/rectify.ts` and `zh-CN/rectify.ts` (zh-TW regenerated). See deviations.

## Tests (all green)
`apps/web/src/lib/rectify/settings/ComputeSection.svelte.test.ts`, 5 tests: default on with limits and axe; operator lock keeps the switch usable; save sends the whole document, shows Saved and re-reads capabilities; a failed save keeps the choice, shows the alert, and Try again sends it; the link to Method packs.
Also green: `vitest run src/lib/rectify src/lib/i18n src/routes/settings src/routes/rectify` (11 files, 107 tests).
Checked: Biome on my paths, `corepack pnpm guard`, `corepack pnpm portability`, `corepack pnpm i18n:zh-tw --check` for the `rectify` area.
Web typecheck: 2 errors, both in `src/lib/rectify/adopt/` (U7 work in progress, not mine). Nothing in my paths.

## Deviations
- The string `rectify.packs.pointer` was added to U0a's `rectify` catalog files (en, zh-CN). The brief gave no string and U0a's files had none; the edit is one additive key. zh-CN wording goes to `docs/WORDING-REVIEW.md` (contract 12.3).
- The section is not in the in-page index (`toc`). The index labels need the area loaded before the page renders, and the page loads only `charts`. Adding it means the page's `+page.ts` loads `rectify` too (contract 9 allows it). Left for the owner or the orchestrator.
- `corepack pnpm i18n:zh-tw` also rewrote `zh-TW/rectify-adopt.ts` and `zh-TW/rectify-start.ts` (other agents' uncommitted work). I did not commit them. `i18n:zh-tw --check` now fails on U7's uncommitted key `rectify.adopt.when`.

## Contract changes needed
None.

## Open questions
- Should the section also be in the Settings index? (see deviations)
- Trailer: the commit carries the attribution line of my system instructions (Claude Haiku 5.5). Contract 15.3 and the brief say `Claude Code <noreply@anthropic.com>`. The orchestrator should decide which one the other MRE commits use.

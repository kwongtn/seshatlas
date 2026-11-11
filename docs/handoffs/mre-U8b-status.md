# MRE U8b status: compute section in the Settings in-page index (MRE.2b)

Done 2026-11-12. Commit scope `feat(web): MRE compute section in the Settings index (MRE.2b U8b)`. No ADR (the brief names none).

## What exists
- `apps/web/src/routes/settings/+page.ts`: the load now awaits `charts` and `rectify` (contract section 9, the additive seam). The `rectify` area was not loaded before, so the index label of the compute section would show a raw key until ComputeSection's own resource fetched it.
- `apps/web/src/routes/settings/+page.svelte`: one index entry `{ id: 'compute', label: t('rectify.compute.title') }`, between `packs` and `calendar`, which is the order of the mounted sections. Same pattern as the other entries.

## Tests (all green)
- `apps/web/src/lib/settings/settings.test.ts`, one new test in "Settings page": the index lists "Heavy searches" with `href="#compute"`, directly after "Packs" and before "Calendar feed".
- `apps/web/src/routes/settings/loads.test.ts`, one new test: the load asks for `charts` and `rectify`, in that order.
- Run: `vitest run src/lib/settings/settings.test.ts src/routes/settings src/lib/rectify/settings`, 29 tests passed (3 files).

## Checks
- Biome `check --write` on the four paths: clean, no fixes.
- `corepack pnpm --filter @seshatlas/web typecheck`: 0 errors, 0 warnings.
- `corepack pnpm guard` and `corepack pnpm portability`: green.

## Deviations
- None from the brief. The seam is the one section 9 allows; no other file was touched.

## Contract changes needed
None.

## Open questions
- Trailer: this commit carries `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`, the line from this agent's attribution instructions (AGENT-RULES item 4). The brief and contract 11.13 and 15.3 name `Claude Code <noreply@anthropic.com>`. The orchestrator should pick one for the remaining MRE commits; U8 raised the same question.

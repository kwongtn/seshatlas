# MRE D4 status: person purge detaches cases (MRE.2)

Done 2026-11-12. No ADR (the brief names none; the decision record is ADR-0104's mirror and purge slot, written by D3). Commit scope `feat(server): MRE person purge detaches cases (MRE.2 D4)`.

## What exists
- `apps/server/src/rectify/purge.ts`: `planCasePurge(db, userId, entityId, fix)` (read only, so the preview and the purge count the same rows) and `applyCasePurge(tx, plan)`.
  For every case with `entity_id` = the person (live and trashed, this user only): `entity_id` set null; with the scrub on, `title`, `notes`, every `event` answer `note` and `text` answer, their five-deep history, and the same answers inside every saved version go through the purge's `textScrubber`.
  Rewritten text is cut to its schema cap (title 200, notes 5000, note 200, text 500) so a longer replacement cannot make the row invalid. A case whose answers changed loses `summary` and `input_hash` (they described the old answers, contracts 6.1).
- Additive hunks: `entities/purge.ts` (import, `Plan.cases`, `removed.cases_detached`, `applyCasePurge` before the entity row is deleted), `api/views/entities.ts` (`PurgeRemoved.cases_detached`, optional), `entities/privacy.test.ts` (the exact audit details gain `cases_detached: 0`).
- Audit and the result's `purged` carry the count through `...p.removed`; nothing else of a case reaches them.
- Web: `EntityPurgeDialog.svelte` shows one preview row when `removed.cases_detached` is above 0, plus a sentence when a scrub option is on; strings `entities.purge.cases`, `entities.purge.casesScrub` in en and zh-CN, zh-TW generated (`i18n:zh-tw`; only `zh-TW/entities.ts` committed).

## Beyond the brief (judgement, easy to reverse)
- A saved version loses `previous_birth` (Adopt's copy of the purged person's birth data) whether or not the purge scrubs; nothing can adopt back into a deleted entry, and keeping it would leave that birth data in the database. Counts and routes are unchanged.
- Text answers (`kind: 'text'`) and answer history are scrubbed with the event notes, since they are free text too.
- Cases that merely mention the name but are not linked to the person are not touched (contract: linked cases only).

## Checked
Biome on my paths; core, server and web typecheck (server: only `case-versions.test.ts` of D2 fails to compile, not mine); `vitest run src/rectify/purge.test.ts src/entities` (all green; 4 new server tests: preview equals purge and writes nothing, live and trashed detached, scrub on and off, saved versions, unlinked case untouched, audit counts only, old payload without the field parses; 2 new web tests), web dialog and i18n tests (48), `guard`, `portability`. Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree (`adopt.test.ts`, `case-versions.test.ts` fail today).

## Contract changes needed
None.

## Open questions
None.

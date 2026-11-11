# MRE E6 status: the engine reads packs (MRE.4)

Done 2026-11-12. No ADR (the brief names none; the adapter is ADR-0105). Commit scope `feat(server): MRE active pack and pack route (MRE.4 E6)`.

## What exists
- `apps/server/src/rectify/pack.ts` (replaces S1's stub whole): `activePackRow(app, userId)`, `loadQuestionPack(app, ref)`, `currentPackHash(app, ref)`, `rectifyPackHandlers` (`GET /api/rectify/pack`).
- `apps/server/src/rectify/pack-choice.ts` (replaces the stub whole): `activePackRef(app, userId)` = `{ ref, hash }` or null.
- `apps/server/src/rectify/pack.test.ts`: 11 tests on a real server (built-in installed at boot and default; served questions equal `questions.yaml`; wrong value kind is `VALIDATION_FAILED`
  `ANSWER_VALUE_KIND`; two packs coexist; the choice changes questions, not `engine_version`; `?ref=` serves the recorded pack; an unknown ref gives `pack: null`; a replaced pack makes a case
  `stale: ['pack']` and the next PATCH writes one `upgrade` revision and moves the recorded hash; back to the built-in; 401 logged out).

## Rules as built
- Active pack = `settings.method_packs.active.rectification` if installed and enabled, else the enabled pack with id `rectification-default`, else the first enabled one (registry order).
  Core's `BUILTIN_PACK_ID` has no entry for `rectification`, so the rule is spelled in `pack.ts` (an imported pack with an id sorting first would otherwise win). Optional later tidy: add
  `rectification: 'rectification-default'` to `BUILTIN_PACK_ID` in `packages/core/src/methods/pack-choice.ts` and call `activeMethodPack`.
- `loadQuestionPack` serves any installed rectification pack, enabled or not (a case keeps the pack it was made with). The cache is a `WeakMap` on the loaded pack, which is a new object after every
  install (`app.packs.reload()`), so it is keyed by ref and content by construction. `currentPackHash` is the built pack's hash, null when not installed or unbuildable.
- `GET pack`: `installed` lists the enabled rectification packs (the choosable ones) with `active`; a `ref` that is not an installed rectification pack answers `pack: null` (200), not 404.
- `QuestionPack.name` comes from the manifest name (a plain string becomes `{ en }`); `source` is left out (the method manifest has no such field).
- `PUT /api/settings` needed no change; `METHOD_PACK_UNKNOWN` for an unknown id is covered in the test.

## Edit outside my paths
- `apps/server/src/rectify/capabilities.test.ts` (S4, committed): one line, `active_pack` is now `'rectification-default@1.0.0'` instead of null, because this brief wires the pack in.

## For other briefs
- D1's `validateAnswers` is live with the real pack: a test that sets an answer with a value kind the question does not take now fails (D2's WIP `case-versions.test.ts` did once, with `year_pillar` and a weekday value; it
  passed on my last run). D1's own `cases.test.ts` mocks `./pack.js` and `./pack-choice.js` and is unaffected.
- A2's `adopt.test.ts` was red in the tree during my run for an unrelated reason (`entity_id: null` on create); not touched.
- The rectify wording of the settings packs page (adapter label) is still the web owners' call (P2 note).

## Checked
Biome on my paths, server `tsc` (no errors in my files), `vitest run src/rectify` (my 11 pass), `src/readings/method-packs.test.ts`, `src/settings`, `corepack pnpm guard`, `portability`. Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree.

## Contract changes needed
None.

## Open questions
None.

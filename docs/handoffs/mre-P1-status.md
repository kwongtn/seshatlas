# MRE P1 status: rectification pack adapter (MRE.4)

Done 2026-11-12. ADR: `docs/adr/0105-mre-question-pack-adapter.md`. Accept met: `corepack pnpm check` green (schemas:check, guard, portability, Biome, all typechecks, 386 test files), no change under `schemas/`.

## What exists
- `packages/core/src/rectify/pack/`: `parse.ts` (`parseRectifyData`, `rectifyDataIssues`, `rectifyPackHash`, `PackProblem`, `ParsedRectifyData`, `RECTIFY_DATA_FILES`, `MAX_RULES`, `MAX_STRING`),
  `build.ts` (`buildQuestionPack`), `index.ts` barrel, `pack.test.ts` (28 tests, in memory, no `node:` import).
- Hooks (additive): `'rectification'` in `BUILTIN_ADAPTERS` (`packs/context.ts`); a branch in `checkMethod` (`packs/check-other.ts`): `input_kind` must be `questionnaire`, data problems are `SCHEMA` errors.
- Fixtures: `fixtures/packs/valid/rectify-mini` (all three files, a `personality` question), `valid/rectify-strict` (second pack, questions only), and 11 `invalid/rectify-*` (input kind, unknown key = "no code",
  unknown predicate, option outside, options without a choice, duplicate id, unknown reference, unknown capability, bidi character, string too long, reserved key). `fixtures.test.ts` walks them.
- Not fixtures but unit-tested: the 400 / 40 / 200 caps, `strength` mismatch, tradition/kind mismatch, duplicate rule ids, school `default`, unknown margin kind, empty wording, `sun_state` threshold order.

## Rules a pack author (P2, SO1) must know
- `sun_state` options are a subset of `dark`, `light`, `dawn_or_dusk`; `unknown` is NOT an option. Only `sun_state` may list `options`.
- The wording of `text` and `why` needs at least one language; a missing `en`, `zh-CN` or `zh-TW` is a counted warning, not a refusal.
- At most 200 rules in all (not per technique); a technique `kind` must start with its `tradition` (`western.`, `ziwei.`, `bazi.`).
- Any string over 1,000 characters, or with a control, direction or line-separator character (a newline and a tab are fine), is refused.

## Deviations from the contract text
- `buildQuestionPack(ref, files, meta?)` has an optional third argument `{ name?, source? }` (the manifest values); without it the name is `{ en: <pack id> }`. Callers of the 2-argument form are unaffected.
- Warnings are returned by the parser and stored in `QuestionPack.warnings`; they are NOT reported as pack issues (no fitting warning code exists, see below).

## Contract changes needed
None to `types.ts` or `api.ts`. Optional, outside P1's paths, for the orchestrator or the owner of the pack loader:
- To show pack warnings at install, add to `packs/issues.ts` `RECTIFY_DATA_WARNING: ['warning', 'A rectification pack has wording missing in a language, or a soft question whose technique or rule it lacks.']`,
  a row in `packages/core/README.md` (a test keeps the table in sync), and in `check-other.ts` `for (const w of rectifyDataIssues(loaded.data).warnings) report(run, 'RECTIFY_DATA_WARNING', w.message, { file: resolveRef(base, w.file) ?? w.file })`.

## Open questions / notes
- Under load (load average 40 here) three unrelated timing tests flaked in `src/packs` (deck 100 ms bar, zip bomb) and passed on re-run; the final full check was green.
- The settings packs page (`MethodPacks.svelte`) shows an unknown adapter by its id; a label for `rectification` is the web owners' call.

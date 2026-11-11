# MRE E4 status: contradiction finder (MRE.1, 2026-11-12)

Brief E4 of `docs/handoffs/mre-contracts.md` section 10. Done: all deliverables and tests green.

## What exists
- `packages/core/src/rectify/conflicts/find-conflicts.ts` (barrel `index.ts`): `findConflicts(args, hooks?)`, types `FeasibleFn`
  and `FindConflictsArgs`, constant `CONFLICT_LIMITS` (5,000 calls, max set 4, checkpoint every 100, 6 answers per conflict, 20 listed).
- `find-conflicts.test.ts`: 13 tests on a synthetic callback (a table of incompatible groups).
- Imports `types.ts` only. No `node:`, no clock, no randomness (tests use `mulberry32`; the seeded permutation is named `permute`).

## How it behaves
- Keys are de-duplicated and sorted by code unit, so the result does not depend on input order.
- `feasible(all)` true, or no keys: `[]`. Otherwise leave-one-out by size 1, 2, ... `maxSet` (default 4, at most 6): the first size
  where some removal makes the rest feasible ends the search.
- Output: ONE `Conflict` whose `answers` are the union of all smallest removals (a contradicting pair is one conflict of two,
  each can be ignored; an answer in two contradictions is named alone). If the union exceeds six answers (the `Conflict` cap),
  each removal is listed on its own (at most 20).
- `likely_causes`: `memory`, plus `civil_time_rule` / `school` when `feasible(all, widen)` is true.
- Budget: at most 5,000 callback calls in all (two are kept for the cause checks); `checkpoint()` is awaited every 100 calls and
  a cancellation thrown by it propagates. Nothing found inside the bounds returns `[]` ("returns what it has").

## Decision inside the brief
- The brief says "the smallest sets of keys whose removal makes it true"; `Conflict.answers` (types.ts) is "the smallest set of
  answers that cannot all be true together". Two sets of size 1 for one contradicting pair would hide that they conflict, so the
  union is reported. For two independent contradictions (needs two removals) the union holds both pairs in one conflict.

## Numbers
- `vitest run src/rectify/conflicts`: 13 tests pass. 200 keys with one bad answer: 203 calls. 200 keys with no small fix:
  just under 5,000 calls (never over), deterministic across input orders.
- `corepack pnpm --filter @seshatlas/core typecheck`, `corepack pnpm guard`, `corepack pnpm portability`, Biome: green.

## Contract changes needed
- None. `types.ts` and `api.ts` are untouched.

## For other briefs
- E2b: the callback must treat an empty key list as feasible (removing every answer) and accept `widen`.
- E5b: the false-fact test finds the false key inside `conflicts[0].answers` (it may sit beside the true answer it contradicts).

## Deferred
- No ADR (the brief names none; E4 appends here for ADR-0106). No owner questions.

# MRE R4: runner chooser (status)

Brief R4 (contracts section 10). Owns `packages/core/src/rectify/runner/`. Imports `types.ts` only. No ADR named by the brief.

## What exists
- `runner/chooser.ts`: `chooseRunner`, `planDerive`; types `ServerOff`, `Switches`, `RunnerChoice`, `HardNeed`, `TechniqueNeed`, `DerivePlan`.
- `runner/chooser.test.ts`: 31 tests. A table of server switch x runner order x requires (60 cells), the blocking capability and reason, technique and hard-stage rules, and two seeded sweeps (`mulberry32`, `GOLDEN_SEED`).
- `runner/index.ts`: the barrel (`export * from './chooser.js'`).
- `types.ts` and `api.ts` are untouched.

## Rules as built
- A runner is usable when it is available here and, for the server, `serverOff` is null. The person's order decides.
- Hard stage: a question is servable when a usable runner in the order provides all its requires. The stage runs once, on the first runner that provides the union of the servable questions. Unservable questions are listed.
- Technique: the first runner in the order that serves one of its sets. The sets are its requires, then the requires with one capability replaced by an accepted alternative (`accepts`). `serves` names the set used.
- Reason: `server_disabled_by_operator` or `_person` only when the server is in the order, provides the blocking capability, and is switched off. Otherwise `no_runner_provides`.

## Contract changes needed (section 3 text; the code follows these)
1. `chooseRunner` failure: `requires: Capability | null`. Null only when the need names no capability and no runner is usable.
2. `planDerive` soft entries gain `serves: readonly Capability[]` (additive).
3. `planDerive` with no usable runner: a capability-free hard question gets no `Unavailable` row (the type needs a Capability), and `hard` is null. The web must show "no runner available here" when `hard` is null and hard questions exist. A reason field for the stage would close this.
4. `planDerive` throws `RangeError` for a technique with empty requires (the pack schema already requires at least one).
5. `planDerive`'s `hard` parameter is a structural `{ question, requires }[]`, not `ReturnType<typeof requiredCapabilities>`, so R4 does not import the engine.

## Numbers and checks
- `vitest run src/rectify/runner`: 31 passed. `vitest run src/rectify src/domain/parity.test.ts`: 260 passed.
- Typecheck, Biome on R4 paths, `guard` and `portability`: green.

## Open questions for the orchestrator
- Accepted alternatives follow the order literally. With the browser first, a declared alternative (with an error budget) beats the server's exact Swiss. Exact-first across the order is a small change in `planDerive`; the owner or pack author decides.
- The ADR for runners is 0107, written by R2a. R4 wrote none.

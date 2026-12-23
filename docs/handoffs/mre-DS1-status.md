# MRE DS1 status: docs sync after W3

Date: 2026-11-12. Brief DS1 (docs only). Edited: `docs/handoffs/mre-contracts.md` only. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` and all code untouched. No ADR named.

## What changed in mre-contracts.md

| Where | Change | Source |
|---|---|---|
| 2.1, K0 row | `variantKey` removed (E2a owns it) | K0 status |
| 3, engine | `inputHash` renamed `deriveInputHash` (core already exports another `inputHash`); same name in the E2a, D3 and E2b briefs; 4.9 explains it | E2a status |
| 3, angles | `gmstDeg` is the apparent sidereal time; `signIntervals`: `marginDeg` is ecliptic longitude, RangeError for `asc` above `ASC_MAX_ABS_LAT` (66.5) | K3 status |
| 3, predicates | `resolveMargin` takes `Pick` types; `inertReason`, `PredicateError`, `DEFAULT_MARGINS` listed | E1 status |
| 3, runner | `chooseRunner` failure `requires: Capability \| null`; `planDerive` `hard` is structural, soft entries gain `serves`, `hard` null means "no runner available here", RangeError for empty `requires` | R4 status |
| 3 and 7.3, estimate | `countUnits` `listed_windows`, `estimateNotes`; `runBenchmark` sync with `chart_ms` from `measureChartMs`; `days` unpadded; `segments` 0 without `kernel.pillars`; Moon costs `days` solves; 真太阳时 adds 3 solves per segment | R3 status, brief |
| 15 | New section "Decisions after W3" (7 items) | orchestrator |

## Checked, nothing to change

- R2b and U0b briefs name no hash function; nothing renamed there.
- The P1 `RECTIFY_DATA_WARNING` request is code, not wording; recorded as decision 7 in section 15.

## Checks

- `corepack pnpm guard`: ok. `corepack pnpm portability`: ok.
- Biome and typecheck not run: the only file is Markdown, which Biome skips by rule (AGENT-RULES).

## Contract changes needed

None to `types.ts` or `api.ts`.

## Open

- Decision 1 names brief E1b (W4); section 10 has no E1b entry yet. The orchestrator adds it.
- Commit: only `docs/handoffs/mre-contracts.md` was committed (2b49390). This status file was swept into the Z4 closing commit (2026-11-12).

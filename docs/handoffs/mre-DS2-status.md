# MRE DS2 status: contract wording after W7 (docs sync)

Date: 2026-11-12. Brief DS2, docs only. Edited: `docs/handoffs/mre-contracts.md` only. Not touched: SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts`, any code. No ADR (none named). The brief names no plan section, so the plan was not re-read; the wording follows the status files and the code.

## Applied
- Section 3: `planQuestions` and `informationGain` (questions/, E3); `DeriveError`, `runSoftStage` and the derive line now calling `planQuestions` (E2b); `zodiacIntervals` note: E1 calls it with the 农历 divide (E1b).
- Section 7.2 and 7.3: the `INPUT_INVALID` details (E2b). Server benchmark "once per process, on first use" in 7.5, replacing "once at boot" in 7.3 and in the R2a brief line (R2a).
- Section 2.2: `swiss-backend.ts` (R2a). Section 2.3: `worker-handler.ts` (R1); area `rectifyCompare` (C1). Section 9: the `rectifyCompare` row and a note that there are ten areas.
- Section 2.4 seams: `apps/web/vite.config.ts` worker format `es` (R1); `lib/i18n/catalogs.ts` for the tenth area (C1).
- Section 10 briefs: E3 and E2b name `planQuestions` (the E2b brief calls it).
- Section 15: items 8 to 12 (E3, SO3, X1 fixed in 4717e5b, the question-phase cost, the U1 and U8 follow-ups). The intro now says which items came after W3 and which after W7.

## Not applied (not wording, or optional)
- R1 item 4, a conflict to decide before R2b: R1 asks `tz-segments` for the case range +/- 400 days, and E2b's derive needs zone data over the padded `effectiveRange`. Section 6.1 limits `tz-segments` to the span (else `VALIDATION_FAILED`). Not changed here.
- Optional code items (frozen `api.ts`/`types.ts` or worker messages): R1 items 2 and 3, E2b `questions_trimmed`.
- SO3 conventions 2 to 6 (the cap, natal palaces, flow-year rule, cache key, palace table): only the 时辰 rule (item 9) is in the contract.
- E7 (item 11) and U1b/U8b (item 12) have no entry in section 10: the orchestrator cuts them.

## Checks
- `corepack pnpm guard`: ok. `corepack pnpm portability`: ok.
- No code changed, so no typecheck or tests. Biome skips `.md` by design (AGENT-RULES).

## Commits
- `docs: MRE contract wording after W7`: only `docs/handoffs/mre-contracts.md`.
- `docs: MRE DS2 status`: this file, its own commit.
- Trailer: `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`, from my attribution reminder (AGENT-RULES step 4). The brief and contract 15.3 say `Claude Code`. The orchestrator should pick one for the MRE commits.

## Deferred / not checked
- Nothing in the plan was checked against the new wording.

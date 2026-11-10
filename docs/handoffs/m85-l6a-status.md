# M8.5 L6a status: the 紫微 time stack

Status: IN PROGRESS (written early, 2026-11-10; updated at the end). Plan: `docs/ideas/m8-5-learners-section.md` (5.2 to 5.5, 6.3 to 6.5, 7, 10, 11 row L6, 12). ADR: [0097](../adr/0097-ziwei-time-stack.md).
Builds on ADR-0091 (flow), 0092 (kit), 0094 (routes), 0096 (spike verdicts). `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md` and the plan were NOT touched.

## A gap in L1 and L3a, closed first (the orchestrator said go)

`POST /api/learn/flow` (ziwei, `at`) returned the layers but not the natal chart the layers belong to, so the browser could not build the palace grid (no iztro in the browser). `ZiweiFlow` gained one
additive field, `natal`: the `astrolabe` of the `ziweiFacts` payload at the birth, unchanged. Files: `packages/core/src/providers/ziwei-flow.ts` (7 lines), tests in `ziwei-flow.test.ts` and
`apps/server/src/learn/routes.test.ts`. The route and the response schema needed no change. A typical 12-item response grows from 77.3 KB to 86.8 KB (+9.5 KB), no extra compute. Details: ADR-0097.

## Where it is

To be filled as the slice is built: the files, the SHOULD/COULD skipped, the measured step costs, request counts, wording flags, what is not verified.

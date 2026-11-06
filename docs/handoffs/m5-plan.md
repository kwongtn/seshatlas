# M5 Methods: plan and ownership (orchestrator, 2026-11-05)

Owner approved M5 ("be frugal: Auto, Sonnet 5.5 or Haiku 5.5 only"). Acceptance (SPEC 16): method E2E tests pass; adapter
facts appear in bundles. Everything is P1/P2/P10-safe: the person types or taps what was drawn or cast; nothing draws,
casts, shuffles or interprets.

## Waves

| Wave | Stream | Owns | Depends on |
|---|---|---|---|
| 1 | **C: core method adapters** | `packages/core/src/methods/**`, `packages/core/src/bundle/*` (method facts section), `packages/core/src/stats/*` hooks | none |
| 1 | **P: packs and data** | `packages/packs/decks/**`, `packages/packs/methods/**`, `packages/packs/prompts/**`, built-in registration, `fixtures/packs/**` for methods | none (code against SPEC 7.3-7.7, A.9) |
| 2 | **S: server** | `apps/server/src/readings/**`, bundle wiring, search/mirror/stats for cast + method decks | C, P |
| 2 | **W: web entry and display** | `apps/web/src/lib/reading/**`, new reading flow, reading page | C, P (S for API) |
| 2 | **X: full prompt composer UI** | `apps/web/src/routes/readings/[id]/export/**`, `apps/web/src/lib/llm/**` | C |
| 3 | Review, e2e per method, docs | `e2e/tests/m5-*.spec.ts`, `docs/security-review.md` | all |

## ADR numbers

0037 method adapters (C), 0038 method packs and content (P), 0039 server (S), 0040 web entry (W), 0041 composer (X).

## Reports

Each agent writes `docs/handoffs/m5-<stream>-status.md` (short) and returns a final report under 250 words.

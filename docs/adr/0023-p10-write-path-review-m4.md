# ADR-0023: P10 write-path review after M4

Status: accepted, 2026-11-01 (M4 server lead). SPEC section 15 "Human presence" asks for this review. It extends
[ADR-0013](0013-p10-write-path-review.md); rows not repeated there are unchanged.

Every server write that touches placements, casts, interpretations, predictions and follow-ups, and where its origin
is a person or an accepted item:

| Write | Where | Origin |
|---|---|---|
| Placement / reading create and edit | `readings/store.ts` | the person's cookie-session request. No MCP tool creates or edits a reading (`create_reading` is v2) |
| `cast` | refused (`METHOD_UNSUPPORTED`) | n/a |
| Interpretation, `manual` / `paste` | `llm/routes.ts` | the person typing or pasting; starts `accepted` |
| Interpretation, `mcp` (insert) | `mcp/tools-readings.ts` `addInterpretation` | an agent, **not on record**: status `pending`, no Prediction, no check-in, no FTS row, invisible to every read surface |
| Interpretation accepted / edited then accepted | `mcp/queue.ts` `POST /api/interpretations/:id/accept` | the person: cookie session + CSRF; the only code that moves `pending` to `accepted`; creates predictions through `acceptedPredictionRows`, the same function paste-back uses |
| Interpretation rejected | `mcp/queue.ts` `POST /api/interpretations/:id/reject` | the person; row kept for audit, read by nothing but the audit trail |
| Predictions from a trailer | `llm/records.ts` `acceptedPredictionRows` | called for `accepted` items only (paste-back save, queue accept) |
| Follow-ups | `llm/routes.ts` | the person; no MCP tool writes follow-ups (`add_followup` is v2) |
| Connected apps, consent, local tokens | `oauth/api.ts` | the person (cookie session + CSRF); a dynamically registered client is `pending` until the person approves it on the consent screen |
| Other writes on an MCP call | `mcp/disclose.ts`, `oauth/store.ts` | metadata only: ExportRecord, AuditEvent, `last_used`; derived, recomputable context snapshots when a bundle is rendered (P3) |

Why an agent cannot move its own item: the accept and reject routes are session routes in the contract
(`routes-mcp.ts`); the dispatcher authenticates `/api` by cookie alone, so a bearer token is a 401 there; `/mcp`
exposes no tool that changes a status (architecture test: tool names and descriptions against a deny-list); the
`interpretations:write` scope maps to exactly one tool. No client setting, scope or token changes this (SPEC 11.1,
17 Q14: a trusted-client mode is not built).

Read side: every surface reads interpretations through `acceptedInterpretation` (`status = 'accepted' AND deleted_at IS
NULL`): reading detail, lists, search and the FTS row, card pages, bundles, statistics, open loops, the ICS feed, the
MCP read tools. Tests insert pending and rejected rows through the MCP and REST paths and assert none appears
(`apps/server/src/mcp/p10.test.ts`).

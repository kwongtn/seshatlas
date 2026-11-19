# MU status index (Multi-user)

Index only, written 2026-11-19 by the orchestrator. Each slice's facts (what exists, deviations, risks) are in its own status file. **Read first:** the contract `docs/handoffs/mu-contracts.md` (binding; corrections are dated in it), the decision record `docs/adr/0116-mu-multi-user-decisions.md`, the plan `docs/ideas/multi-user.md`, the owner questions in `docs/OPEN-QUESTIONS.md` section "MU (Multi-user)" (MU-1 to MU-20), the wording for the owner's review in `docs/WORDING-REVIEW.md` (the "MU (Multi-user)" sections) and the review in `docs/security-review.md` sections "MU.0 triage" and "MU Multi-user" (MU6-1 to MU6-17). `SPEC.md`, `README.md` and `schemas/` were not edited. The one-person path is unchanged: the whole pre-MU suite, plus `e2e/tests/mu3-two-users.spec.ts` and the specs that pin `SESHATLAS_MAX_USERS=1`, prove it.

| Slice | Scope | Status file | Commits |
|---|---|---|---|
| MU.0a | static user-scope guard (`scripts/check-user-scope.mjs`), `RouteSpec.access`, triage of 134 statements | [mu-0a-status.md](mu-0a-status.md) | 5eb3546, f19de9f, 0dc075d, 3e5c33d |
| MU.0b | `addUser()` harness, the route-table cross-user matrix, canaries, the mutation proof (`corepack pnpm mutation:user-scope`, now 16 mutations) | [mu-0b-status.md](mu-0b-status.md) | 20f6fff, f6d6fff |
| MU.1a | migration 0014 (username, role, status, `instance_settings`, `invites`, `identities`), per-request status and role, username login, `reqNow`, no `currentUser()` | [mu-1a-status.md](mu-1a-status.md) | 3195459, 8203988, bab4927 |
| MU.1b | web login with username, session role, account error codes, service-worker exclusions | [mu-1b-status.md](mu-1b-status.md) | cd891c3, 1182b8b, a3bed02 |
| MU.2 | invitations, reset links, People routes and screen, accept screens | [mu-2-status.md](mu-2-status.md) | 2f1501a, a96d8a0, d70317e, e4eeecf, c5f4088 |
| MU.3 | pack replace guard, per-user time zones, settings split, per-user device storage, `user.id` in the session | [mu-3-status.md](mu-3-status.md) | 271d467, 0214071, 8583005, be6b680 |
| MU.4 | OAuth and MCP bound to one account (migration 0015), the two-level MCP switch, consent banner, per-account cap | [mu-4-status.md](mu-4-status.md) | 0e73ff6, ed6cd3c, 4717729, e1c40f7 |
| (orchestrator) | sweep: MCP status never cached, member's zone in the account audit, wording and questions merged | | 2c0d992 |
| MU.5a | per-user mirror, per-user jobs, `import mirror --as`, Download my data | [mu-5a-status.md](mu-5a-status.md) | b7bfc31, e261cf6, 1ca7bfd |
| MU.5b | reading purge extraction, account deletion, quota and disk guard, `seshatctl users`, Settings > Account, DEPLOY.md | [mu-5b-status.md](mu-5b-status.md) | 8c262b2, cc65284, 9b25e29, fc20ebb, 0e05dcd, f9f36d6, c3958df |
| MU.6a | two-user e2e journeys and accessibility; reset step-up and the default of 10 in the e2e | [mu-6a-status.md](mu-6a-status.md) | 11b1c4a, 241b080, and the follow-up commits named in its status file |
| MU.6b | independent review (MU6-1 to MU6-17), purge-completeness guard, timing and race tests, small fixes | [mu-6b-status.md](mu-6b-status.md) | 63351d1 to efdaede |

## Not covered (all slices)
WebKit and Firefox, a real phone, a screen reader, the zh-CN and zh-TW screens by eye (strings are in WORDING-REVIEW), the browser's service worker and cache clearing in a real two-user session beyond the Chromium e2e, a real invite expiry (server tests use the harness clock), the streamed download through a real 1 GiB container, a second process racing the conditional UPDATEs, bm25 timing at scale, Windows reserved names as usernames.

## Open (owner)
MU-1 to MU-20 in OPEN-QUESTIONS; the ones that change behaviour: MU-13 (reset needs the passphrase: applied), MU-14 (per-account cookie-API bucket not built), MU-9 (the operator's `SESHATLAS_MCP_ENABLED` decides both MCP levels), MU-5 (default 10: applied).

## Hand-off to M10 and M11
The user-scope guard, the matrix and the purge-completeness test are dialect-neutral: they are the "P7 holds on any storage" proof that `docs/ideas/m11-postgres.md` wants, and the M11.0 async codemod over the query sites is now protected by them. M10's list gains: MU-14 and the cookie-API limiter, CIMD and DPoP (unchanged), the quota screen (MU-20).

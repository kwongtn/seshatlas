# M9 status index (Professional)

Index only, written 2026-11-19 by the orchestrator. Each brief's facts (what exists, deviations, risks) are in its own status file. **Read first:** the contract `docs/handoffs/m9-contracts.md` (binding; section 9 has a correction), the decision record `docs/adr/0115-m9-professional-decisions.md`, the owner questions in `docs/OPEN-QUESTIONS.md` section "M9 (Professional)" (M9-1 to M9-17), the wording for the owner's review in `docs/WORDING-REVIEW.md` (four "M9 (Professional)" sections) and the review in `docs/security-review.md` section "M9 Professional". `SPEC.md`, `README.md` and `schemas/` were not edited.

| Slice | Scope | Status file | Code commit |
|---|---|---|---|
| A | migration 0013, field crypto, domain types, route specs, 501 stubs | [m9-A-status.md](m9-A-status.md) | ec28b16 |
| B1 | clients, consent texts, consent flow, mirror | [m9-B1-status.md](m9-B1-status.md) | d48cdf2 |
| B2 | sessions, reports, ICS, `images_in_report` | [m9-B2-status.md](m9-B2-status.md) | a65c7bb |
| B3 | retention route and job, subject export, client audit, purge | [m9-B3-status.md](m9-B3-status.md) | 07c5c65 |
| W2 | Settings: Professional, disclaimers, consent texts | [m9-W2-status.md](m9-W2-status.md) | a59e2ce |
| W1a | client fields, consent flow, clients list | [m9-W1a-status.md](m9-W1a-status.md) | 544d57c |
| W3 | report builder, print view, lifecycle cards | [m9-W3-status.md](m9-W3-status.md) | 4f3d680 |
| W1b | sessions in the reading screens | [m9-W1b-status.md](m9-W1b-status.md) | 00abe99, 9cdfcdb |
| (orchestrator) | mounting the lifecycle cards, i18n registration, gating on Professional | | 382be3c, a7903f4, 0474072 |
| G1 | e2e (13 tests, Chromium) and accessibility | [m9-G1-status.md](m9-G1-status.md) | f19f504, 2c248aa, d7fcea0 |
| G2 | security review, fixes, deploy key passthrough | [m9-G2-status.md](m9-G2-status.md) | 758d3c2, 883a152, 33f339b, 9e1a95e |

## Not covered (all slices)
WebKit and Firefox, a real phone, a screen reader, the zh-CN and zh-TW screens by eye (strings are in WORDING-REVIEW), the Docker image booted with a key, photos in the subject zip end to end in a browser, and the monthly retention job outside the server's own tests.

## Hand-off to MU
Every M9 table and route carries `user_id` and the `// M9: scoped by uid` comment, so MU.0's guard and cross-user matrix find them. Open for MU: the service worker's per-user offline cache (M9-14), the per-user key (not built, multi-user plan 3.3), `reports` and `consent_texts` ownership in a per-user mirror, and the subject export per owner.

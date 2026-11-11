# MRE status index (Reverse engineer, MRE.0 to MRE.7)

Index only. Each brief's facts (what exists, what is deferred, numbers, open questions) are in its own status file, not repeated here. Written 2026-11-12 by brief DOC (`docs/handoffs/mre-contracts.md` section 10, W9). Commit hashes are the code commit of each brief; see `git log --grep MRE` for the rest.

**Read first:** the plan `docs/ideas/mre-reverse-engineer.md`; the contract `docs/handoffs/mre-contracts.md` (binding; section 15 holds the decisions after W3 and W7); the ADRs `docs/adr/0101-mre-contract.md` to `0113-*` (0112 is Z1's, not written yet); the SPEC change proposal `docs/handoffs/mre-spec-proposal.md` (not applied: SPEC.md and README.md are not edited for MRE).

**Owner questions:** `docs/OPEN-QUESTIONS.md`, section "MRE (Reverse engineer)". **Wording:** `docs/WORDING-REVIEW.md`, section "MRE (Reverse engineer)".

## Briefs and their status files

Status = landed (code committed, status file present) unless noted.

### MRE.0 Kernels and browser spike
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| K0 | interval algebra, sun windows | [mre-K0-status.md](mre-K0-status.md) | 30193dc |
| K1 | civil time (tz segments, clock intervals) | [mre-K1-status.md](mre-K1-status.md) | 8a61339 |
| K2a | pillar segmenter | [mre-K2a-status.md](mre-K2a-status.md) | 721edb5 |
| K2b | calendar helpers (农历, 起运) | [mre-K2b-status.md](mre-K2b-status.md) | 6a24d36 |
| K3 | angle kernel (ASC, MC, Moon) | [mre-K3-status.md](mre-K3-status.md) | 4c12f02 |
| B1 | browser spike; Chromium and WebKit run, Firefox not run | [mre-B1-status.md](mre-B1-status.md), [mre-spike-status.md](mre-spike-status.md) | 17e2162 |

### MRE.1 Hard-fact engine
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| E1 | hard predicates | [mre-E1-status.md](mre-E1-status.md) | 6bab5f9 |
| E1b | `zodiac_animal` follows the 农历 year | [mre-E1b-status.md](mre-E1b-status.md) | 60bfcce |
| E2a | engine helpers, input hash, `buildDeriveInput` | [mre-E2a-status.md](mre-E2a-status.md) | af7a5e2 |
| E2b | derive (windows, low input, audit) | [mre-E2b-status.md](mre-E2b-status.md) | f49e1a6 |
| E3 | next question by information gain | [mre-E3-status.md](mre-E3-status.md) | 2da92c2 |
| E4 | contradiction finder | [mre-E4-status.md](mre-E4-status.md) | 47fa41b |
| E5a | seeded golden synthetic people | [mre-E5a-status.md](mre-E5a-status.md) | 463c49f |
| E5b | golden-case property tests | [mre-E5b-status.md](mre-E5b-status.md) | 657c8af |
| E7 | question-phase cache; estimate counts it (ADR-0113) | [mre-E7-status.md](mre-E7-status.md) | e7ae833 |
| X1 | boundary rules as tests (isomorphic, P1, P2, P7, P10) | [mre-X1-status.md](mre-X1-status.md) (**stale**, see below) | 774b1d3, wording fix 4717e5b |

### MRE.2 Cases and storage
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| S1 | route contract, server stubs, error codes | [mre-S1-status.md](mre-S1-status.md) | 580abb9 |
| S2 | case tables, migration 0012 | [mre-S2-status.md](mre-S2-status.md) | 0a6a12f |
| D1 | repository, autosave, undo, upgrade revision | [mre-D1-status.md](mre-D1-status.md) | e13cb88 |
| D2 | trash, saved versions, summary cache | [mre-D2-status.md](mre-D2-status.md) | eb7a74b |
| D3 | cases in the mirror and the backup (ADR-0104) | [mre-D3-status.md](mre-D3-status.md) | 565b1cf |
| D4 | person purge detaches and scrubs cases | [mre-D4-status.md](mre-D4-status.md) | 43521bd |

### MRE.2b Runners, estimate, compute setting
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| S4 | compute setting and capabilities route | [mre-S4-status.md](mre-S4-status.md) | 27f254a |
| R1 | browser worker runner | [mre-R1-status.md](mre-R1-status.md) | a87ce6a |
| R2a | server worker, jobs, server benchmark, zone data (ADR-0107) | [mre-R2a-status.md](mre-R2a-status.md) | 54584b6 |
| R2b | derive and estimate routes, quotas | [mre-R2b-status.md](mre-R2b-status.md) | 7f8a619 |
| R3 | estimator | [mre-R3-status.md](mre-R3-status.md) | 52485e0 |
| R4 | runner chooser, plain unavailable reasons | [mre-R4-status.md](mre-R4-status.md) | b6d818b |
| B2 | derive parity in real browsers | [mre-B2-status.md](mre-B2-status.md) | 71dd9df |
| U8 | compute switch in Settings | [mre-U8-status.md](mre-U8-status.md) | e316bb0 |
| U8b | compute section in the Settings in-page index | [mre-U8b-status.md](mre-U8b-status.md) | 13df2af |

### MRE.3 Web screens
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| S3 | web seams: routes, stubs, nav, catalogs | [mre-S3-status.md](mre-S3-status.md) | f8b8ecd |
| U0a | case store and shared pieces | [mre-U0a-status.md](mre-U0a-status.md) | 24fa101 |
| U0b | run store and case frame | [mre-U0b-status.md](mre-U0b-status.md) | 0723bce |
| T0 | e2e harness | [mre-T0-status.md](mre-T0-status.md) | 9034e42 |
| U1 | Start screen | [mre-U1-status.md](mre-U1-status.md) | 3e2c69a |
| U1b | permanent delete of trashed cases | [mre-U1b-status.md](mre-U1b-status.md) | a425064 |
| U2 | Set-up screen | [mre-U2-status.md](mre-U2-status.md) | 59c3afa |
| U3 | run panel: warning, estimate, progress, cancel | [mre-U3-status.md](mre-U3-status.md) | 4f5b15f |
| U4 | Questions screen | [mre-U4-status.md](mre-U4-status.md) | de6ce19 |
| U5 | Candidates screen | [mre-U5-status.md](mre-U5-status.md) | c9550da |
| U6 | Review screen (answers, live diff, audit column) | [mre-U6-status.md](mre-U6-status.md) | 5a47098 |
| T1, T1b, T2 | e2e flow, runners, adopt, privacy, accessibility | **not landed** (W9 siblings of DOC; only scratch specs in `e2e/tests/`) | - |

### MRE.4 Question packs
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| P1 | pack adapter and validator (ADR-0105) | [mre-P1-status.md](mre-P1-status.md) | cacb091 |
| P2 | default question pack and authors' guide | [mre-P2-status.md](mre-P2-status.md) | 0c34654 |
| E6 | engine reads packs; active pack and pack route | [mre-E6-status.md](mre-E6-status.md) | 5ac88b1 |

### MRE.5 Adopt
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| A1 | adopt helpers, `EntityBirth.reliability` (ADR-0108 is A2's) | [mre-A1-status.md](mre-A1-status.md) | 5c155f6 |
| A2 | adopt on the server, provenance, restore (ADR-0108) | [mre-A2-status.md](mre-A2-status.md) | 7dc5232 |
| U7 | adopt dialog and provenance on the person page | [mre-U7-status.md](mre-U7-status.md) | f7c6cb0 |

### MRE.6 Soft evidence
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| SO1 | technique tables, soft pack, scoring helpers (ADR-0110) | [mre-SO1-status.md](mre-SO1-status.md) | d589575 |
| SO2 | Western soft techniques | [mre-SO2-status.md](mre-SO2-status.md) | 9c4a3b3 |
| SO3 | 紫微 流年四化 technique | [mre-SO3-status.md](mre-SO3-status.md) | d30f12a |
| SO4 | 八字 soft technique | [mre-SO4-status.md](mre-SO4-status.md) | 6fd7b4f |
| SO5 | support, shifted-window control, hold-out | [mre-SO5-status.md](mre-SO5-status.md) | 3c17ecb |
| SO6 | soft evidence panel | [mre-SO6-status.md](mre-SO6-status.md) | 4e975e4 |

### MRE.7 Compare
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| C1 | compare with chart pictures (ADR-0111) | [mre-C1-status.md](mre-C1-status.md) | 00564e5 |

### Architect, contract and docs
| Item | Status file | Commits |
|---|---|---|
| Architect: contract, SPEC proposal, shared types, ADR-0101 | `mre-contracts.md`, `mre-spec-proposal.md` (no brief file) | ef51eca, f8916a3, 1c2d2c3 |
| Contract additions to `types.ts` and `api.ts` between waves (W3, W5, W6, W7, W8) | section 15 of the contract | 7c8306c, 4a00345, 902a6c1, 25f306c, ce0988f |
| DS1 (docs sync after W3) | [mre-DS1-status.md](mre-DS1-status.md) (**not committed**) | 2f8f0c1 |
| DS2 (contract wording after W7) | [mre-DS2-status.md](mre-DS2-status.md) | 0b3df24, ec6a5c8 |
| DOC (this index, wording review, open questions) | [mre-DOC-status.md](mre-DOC-status.md) | this commit |

Not started: Z1 (security and privacy review, ADR-0112), Z2 (accessibility sweep), Z3 (measured numbers), Z4 (closing status). Waves W10 and W11 of the contract.

## Routes for the MU matrix (22)

Multi-user (MU) comes after M9 (decision 27 d). Every route below is in `apps/server/src/rectify/*.ts`, spread into the app by `rectify/routes.ts` (`rectifyHandlers`, `app.ts`). All are cookie session only (`auth: 'session'`); none is reachable with a bearer token or through MCP (X1 test P10 keeps that true). Routes that touch a person's data take `uid(req)`; `tz-segments` takes no user data. Case routes read cases only through `ownCase` (`user_id = ?`, `NOT_FOUND` otherwise). Job ids are scoped the same way. Routes marked "no case" do not read a case.

| # | Method and path | Handler file | Scope | Also writes or reads |
|---|---|---|---|---|
| 1 | `GET /api/rectify/capabilities` | `capabilities.ts` | the caller's compute switch | none |
| 2 | `GET /api/rectify/cases` | `cases.ts` | the caller's cases | none |
| 3 | `POST /api/rectify/cases` | `cases.ts` | new case for the caller | audit `rectify.case.create`; may link a person (`REFERENCE_INVALID`) |
| 4 | `GET /api/rectify/cases/:id` | `cases.ts` | case | none |
| 5 | `PATCH /api/rectify/cases/:id` | `cases.ts` | case | may write a revision (upgrade rule) |
| 6 | `POST /api/rectify/cases/:id/answers/:key/undo` | `cases.ts` | case | none |
| 7 | `DELETE /api/rectify/cases/:id` | `case-trash.ts` | case (to trash) | audit `rectify.case.delete` |
| 8 | `POST /api/rectify/cases/:id/restore` | `case-trash.ts` | case (from trash) | audit `rectify.case.restore` |
| 9 | `POST /api/rectify/cases/:id/purge` | `case-trash.ts` | trashed case only | audit `rectify.case.purge`; deletes the case rows |
| 10 | `GET /api/rectify/cases/:id/revisions` | `revisions.ts` | case | none |
| 11 | `POST /api/rectify/cases/:id/revisions` | `revisions.ts` | case | writes a `leave` or `manual` revision |
| 12 | `GET /api/rectify/cases/:id/revisions/:revision` | `revisions.ts` | case | none |
| 13 | `POST /api/rectify/cases/:id/revisions/:revision/restore` | `revisions.ts` | case | writes a `before_restore` revision; never touches the person |
| 14 | `PUT /api/rectify/cases/:id/summary` | `summary.ts` | case | summary cache on the case |
| 15 | `GET /api/rectify/pack` | `pack.ts` | no case (the pack is not personal) | none |
| 16 | `GET /api/rectify/tz-segments` | `derive.ts` | no case | none |
| 17 | `GET /api/rectify/cases/:id/estimate` | `derive.ts` | case | none |
| 18 | `POST /api/rectify/cases/:id/derive` | `derive.ts` | case | audit `rectify.derive` (counts only); summary cache for a hard job |
| 19 | `GET /api/rectify/cases/:id/derive/:job` | `derive.ts` | the caller's job on this case | none |
| 20 | `DELETE /api/rectify/cases/:id/derive/:job` | `derive.ts` | the caller's job on this case | none |
| 21 | `POST /api/rectify/cases/:id/adopt` | `adopt.ts` | case and the linked person | writes the person's birth (`entities`), an `adopt` revision |
| 22 | `POST /api/rectify/cases/:id/adopt/undo` | `adopt.ts` | case and the linked person | restores the person's previous birth |

Shared tables (`rectification_cases`, `rectification_case_revisions`, migration 0012) carry `user_id` from the start (decision 27 d). The MU matrix must also cover the purge of a person (`entities/purge.ts`, D4) and the mirror and backup (D3), which read and write case rows without a route.

## Open items in the status files (for the orchestrator)

- **X1 status is stale.** It says "BLOCKED: not committed" and 59 P2 findings. The test is committed (774b1d3), the wording was fixed (4717e5b), and `packages/core/src/rectify/boundary.test.ts` passes 11 of 11 as checked by DOC on 2026-11-12. Its owner should update the file.
- **Commit trailer.** The contract (section 11.13, decision 15.3) says `Co-Authored-By: Claude Code <noreply@anthropic.com>`. AGENT-RULES says to use the line of the agent's own attribution instructions, and U8 raised the same question. Commits differ across briefs; the orchestrator decides.
- **DS1 status file is not committed** (`docs/handoffs/mre-DS1-status.md`, untracked). Its contract edit is in 2f8f0c1.
- **Contract changes from the status files** that DOC could check: `UnitCounts` question fields (E7), `AdoptUndoResult` type (A2), `planDerive` `serves` (R4) and `worker: { format: 'es' }` in `apps/web/vite.config.ts` (R1) are all in the code. The section 3 and 7 wording notes of E1, E2b, E3, K0 and K3 are in the contract.
- **Not measured yet:** the real hard-phase time at 20 and 60 years, and the soft-unit cost (Z3). The constants in `estimate/` and `E7`'s question cost are one machine's (E7 status).
- **SO3 conventions** (one chart per 时辰, the cap counts new charts, flow year on the 农历 or 立春 school) are in `mre-SO3-status.md` and not in ADR-0110. Read that file before changing soft scoring.

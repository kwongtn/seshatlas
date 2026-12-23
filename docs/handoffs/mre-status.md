# MRE status index (Reverse engineer, MRE.0 to MRE.7)

Index only. Each brief's facts (what exists, what is deferred, numbers, open questions) are in its own status file, not repeated here. Written 2026-11-12 by brief DOC (`docs/handoffs/mre-contracts.md` section 10, W9); **closing docs by brief Z4, 2026-11-12** (waves W10 and W11 landed; the one open gate is a green `corepack pnpm check` on a quiet machine, see Open items). Commit hashes are the code commit of each brief; see `git log --grep MRE` for the rest.

**Updated by DOC2, 2026-11-12:** rows for SW, EF and RG (section "After the close") and the open items they leave. The soft stage is started from the Run panel (SW), and the e2e flake of Z3 finding 1 is fixed (EF).

**Updated by INT, 2026-11-12:** the section "Life events first-class (owner decision of 2026-11-12)": rows for PK, B1, B2, B3, D and INT, and open questions MRE-36 to MRE-42. Read it after the closing notes: it changes what is on the default path (one pack, ranking on by itself once dated events exist).

**Read first:** the plan `docs/ideas/mre-reverse-engineer.md`; the contract `docs/handoffs/mre-contracts.md` (binding; section 15 holds the decisions after W3 and W7); the ADRs `docs/adr/0101-mre-contract.md` to `0113-*` (0112 is Z1's security review; 0113 is E7's question-phase cache); the SPEC change proposal `docs/handoffs/mre-spec-proposal.md` (not applied: SPEC.md and README.md are not edited for MRE).

**Owner questions (final list at close):** `docs/OPEN-QUESTIONS.md`, section "MRE (Reverse engineer)", MRE-1 to MRE-42 (MRE-32 to MRE-35 added by DOC2 from the SW, EF and RG status files; MRE-36 to MRE-42 by INT). **Wording:** `docs/WORDING-REVIEW.md`, section "MRE (Reverse engineer)".

## Briefs and their status files

Status = landed (code committed, status file present) unless noted.

### MRE.0 Kernels and browser spike
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| K0 | interval algebra, sun windows | [mre-K0-status.md](mre-K0-status.md) | d602a22 |
| K1 | civil time (tz segments, clock intervals) | [mre-K1-status.md](mre-K1-status.md) | 50d35cb |
| K2a | pillar segmenter | [mre-K2a-status.md](mre-K2a-status.md) | 18dbaf3 |
| K2b | calendar helpers (农历, 起运) | [mre-K2b-status.md](mre-K2b-status.md) | 6c195ec |
| K3 | angle kernel (ASC, MC, Moon) | [mre-K3-status.md](mre-K3-status.md) | c641d46 |
| B1 | browser spike; Chromium and WebKit run, Firefox not run | [mre-B1-status.md](mre-B1-status.md), [mre-spike-status.md](mre-spike-status.md) | cbac2d0 |

### MRE.1 Hard-fact engine
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| E1 | hard predicates | [mre-E1-status.md](mre-E1-status.md) | 213354d |
| E1b | `zodiac_animal` follows the 农历 year | [mre-E1b-status.md](mre-E1b-status.md) | 6f4a2e9 |
| E2a | engine helpers, input hash, `buildDeriveInput` | [mre-E2a-status.md](mre-E2a-status.md) | 9545736 |
| E2b | derive (windows, low input, audit) | [mre-E2b-status.md](mre-E2b-status.md) | db3f573 |
| E3 | next question by information gain | [mre-E3-status.md](mre-E3-status.md) | 9064f5b |
| E4 | contradiction finder | [mre-E4-status.md](mre-E4-status.md) | 523944f |
| E5a | seeded golden synthetic people | [mre-E5a-status.md](mre-E5a-status.md) | 87de2ac |
| E5b | golden-case property tests | [mre-E5b-status.md](mre-E5b-status.md) | c112dc6 |
| E7 | question-phase cache; estimate counts it (ADR-0113) | [mre-E7-status.md](mre-E7-status.md) | 590f8b2 |
| X1 | boundary rules as tests (isomorphic, P1, P2, P7, P10); 11 of 11 green at close | [mre-X1-status.md](mre-X1-status.md) | d03783c, wording fix cd993d2 |

### MRE.2 Cases and storage
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| S1 | route contract, server stubs, error codes | [mre-S1-status.md](mre-S1-status.md) | 56060c2 |
| S2 | case tables, migration 0012 | [mre-S2-status.md](mre-S2-status.md) | 183e50c |
| D1 | repository, autosave, undo, upgrade revision | [mre-D1-status.md](mre-D1-status.md) | f81202f |
| D2 | trash, saved versions, summary cache | [mre-D2-status.md](mre-D2-status.md) | 00ac353 |
| D3 | cases in the mirror and the backup (ADR-0104) | [mre-D3-status.md](mre-D3-status.md) | 0c16d93 |
| D4 | person purge detaches and scrubs cases | [mre-D4-status.md](mre-D4-status.md) | 1aab222 |

### MRE.2b Runners, estimate, compute setting
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| S4 | compute setting and capabilities route | [mre-S4-status.md](mre-S4-status.md) | 6463231 |
| R1 | browser worker runner | [mre-R1-status.md](mre-R1-status.md) | a1752b5 |
| R2a | server worker, jobs, server benchmark, zone data (ADR-0107) | [mre-R2a-status.md](mre-R2a-status.md) | f56e805 |
| R2b | derive and estimate routes, quotas | [mre-R2b-status.md](mre-R2b-status.md) | 510a0e0 |
| R3 | estimator | [mre-R3-status.md](mre-R3-status.md) | 95c3493 |
| R4 | runner chooser, plain unavailable reasons | [mre-R4-status.md](mre-R4-status.md) | 2e53636 |
| B2 | derive parity in real browsers | [mre-B2-status.md](mre-B2-status.md) | e4d7f20 |
| U8 | compute switch in Settings | [mre-U8-status.md](mre-U8-status.md) | b995e04 |
| U8b | compute section in the Settings in-page index | [mre-U8b-status.md](mre-U8b-status.md) | 6e316c8 |

### MRE.3 Web screens
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| S3 | web seams: routes, stubs, nav, catalogs | [mre-S3-status.md](mre-S3-status.md) | 88f8ecf |
| U0a | case store and shared pieces | [mre-U0a-status.md](mre-U0a-status.md) | 6466c29 |
| U0b | run store and case frame | [mre-U0b-status.md](mre-U0b-status.md) | 8e97f6b |
| T0 | e2e harness | [mre-T0-status.md](mre-T0-status.md) | 1e3a122 |
| U1 | Start screen | [mre-U1-status.md](mre-U1-status.md) | c3145b5 |
| U1b | permanent delete of trashed cases | [mre-U1b-status.md](mre-U1b-status.md) | 44feeea |
| U2 | Set-up screen | [mre-U2-status.md](mre-U2-status.md) | f049ae5 |
| U3 | run panel: warning, estimate, progress, cancel | [mre-U3-status.md](mre-U3-status.md) | 1e0e85b |
| U4 | Questions screen | [mre-U4-status.md](mre-U4-status.md) | b71be9a |
| U5 | Candidates screen | [mre-U5-status.md](mre-U5-status.md) | 3923460 |
| U6 | Review screen (answers, live diff, audit column) | [mre-U6-status.md](mre-U6-status.md) | b674a43 |
| T1 | e2e flow, review, resume | [mre-T1-status.md](mre-T1-status.md) | c813c51 |
| T1b | e2e runners (warning, cancel, compute switch, lost worker, parity) | [mre-T1b-status.md](mre-T1b-status.md) | f8c4e15 |
| T2 | e2e adopt, privacy, accessibility (WebKit added later) | [mre-T2-status.md](mre-T2-status.md) | 1696711, df8bf90 |

### MRE.4 Question packs
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| P1 | pack adapter and validator (ADR-0105) | [mre-P1-status.md](mre-P1-status.md) | 6eb3274 |
| P2 | default question pack and authors' guide | [mre-P2-status.md](mre-P2-status.md) | 3865432 |
| E6 | engine reads packs; active pack and pack route | [mre-E6-status.md](mre-E6-status.md) | 6571671 |

### MRE.5 Adopt
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| A1 | adopt helpers, `EntityBirth.reliability` (ADR-0108 is A2's) | [mre-A1-status.md](mre-A1-status.md) | e3c1c09 |
| A2 | adopt on the server, provenance, restore (ADR-0108) | [mre-A2-status.md](mre-A2-status.md) | 12cfa7e |
| U7 | adopt dialog and provenance on the person page | [mre-U7-status.md](mre-U7-status.md) | 87519d1 |

### MRE.6 Soft evidence
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| SO1 | technique tables, soft pack, scoring helpers (ADR-0110) | [mre-SO1-status.md](mre-SO1-status.md) | 28d7ee5 |
| SO2 | Western soft techniques | [mre-SO2-status.md](mre-SO2-status.md) | 266e4cb |
| SO3 | 紫微 流年四化 technique | [mre-SO3-status.md](mre-SO3-status.md) | 2c6f78c |
| SO4 | 八字 soft technique | [mre-SO4-status.md](mre-SO4-status.md) | 541bfc2 |
| SO5 | support, shifted-window control, hold-out | [mre-SO5-status.md](mre-SO5-status.md) | bd2e5f5 |
| SO6 | soft evidence panel | [mre-SO6-status.md](mre-SO6-status.md) | df8eca5 |

### MRE.7 Compare
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| C1 | compare with chart pictures (ADR-0111) | [mre-C1-status.md](mre-C1-status.md) | d3a1b98 |

### Architect, contract and docs
| Item | Status file | Commits |
|---|---|---|
| Architect: contract, SPEC proposal, shared types, ADR-0101 | `mre-contracts.md`, `mre-spec-proposal.md` (no brief file) | cea46bc, dc90dea, b2a7315 |
| Contract additions to `types.ts` and `api.ts` between waves (W3, W5, W6, W7, W8) | section 15 of the contract | 2f96927, 28573b9, 6ffa82a, 5db9885, 76f61ef |
| DS1 (docs sync after W3) | [mre-DS1-status.md](mre-DS1-status.md) (committed by Z4) | 2b49390 (contract), Z4 close (status) |
| DS2 (contract wording after W7) | [mre-DS2-status.md](mre-DS2-status.md) | 612393a, af9816b |
| DOC (this index, wording review, open questions) | [mre-DOC-status.md](mre-DOC-status.md) | a08c2c0 |

### Fixes after W9, and waves W10 and W11 (closing)
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| F1 | Adopt result survives a case reload (T2 findings 1, 2) | [mre-F1-status.md](mre-F1-status.md) | 8dca459 |
| F2 | tz-segments accepts the padded span (whole-span search) | [mre-F2-status.md](mre-F2-status.md) | f5b7381 |
| F3 | accessible names contain the visible text (T2 finding 4) | [mre-F3-status.md](mre-F3-status.md) | 0cbb0b5 |
| F4 | compare view builds the chart flow (T2 finding 5) | [mre-F4-status.md](mre-F4-status.md) | fa6fe94 |
| F5 | question budget follows the measured costs (`QUESTION_BUDGET_MS`) | [mre-F5-status.md](mre-F5-status.md) | 72283b7 |
| F6 | server zone data padded like the browser (closes F2's open point) | [mre-F6-status.md](mre-F6-status.md) | 54ee9a3 |
| Z1 | security and privacy review; three fixes; ADR-0112 | [mre-Z1-status.md](mre-Z1-status.md) | 59cf5f5 |
| Z2 | accessibility sweep of `/rectify` (reflow, focus, names) | [mre-Z2-status.md](mre-Z2-status.md) | 384249e |
| Z2b | retry of Z2: shared Dialog and ScrollRegion at narrow width; a11y matrix | [mre-Z2b-status.md](mre-Z2b-status.md) | 0a79edd, b8e5160 |
| Z3 | pilot instructions and measured numbers (no ADR) | [mre-Z3-status.md](mre-Z3-status.md), [mre-Z3-numbers.md](mre-Z3-numbers.md) | 09095c7 (estimate retune), 1b5cfdb (numbers) |
| Z3b | finish and verify Z3 after two API failures | [mre-Z3b-status.md](mre-Z3b-status.md) | 09095c7, 1b5cfdb |
| Z4 | close: X1 status, DS1 committed, this index and the owner list | [mre-Z4-status.md](mre-Z4-status.md) | this commit |

### After the close: SW, EF, RG (indexed by DOC2)
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| SW | soft stage in the Run flow: planned, priced and run after the hard stage, with its own Run and Cancel (closes Z3 finding 4) | [mre-SW-status.md](mre-SW-status.md) | 49c06c6 |
| EF | benchmark steadier, so narrow cases start by themselves; specs press Run when asked (closes Z3 finding 1) | [mre-EF-status.md](mre-EF-status.md) | 103b690, 3c91ba3, edd4d0a |
| RG | regression sweep of the older e2e specs: 14 stale expectations updated for MRE, 7 load or timing failures listed untouched | [mre-RG-status.md](mre-RG-status.md) | b17c127, 0cdfd13 |
| DOC2 | this index, open questions MRE-32 to MRE-35, the Z3 updates | [mre-DOC2-status.md](mre-DOC2-status.md) | this commit |

### Life events first-class (owner decision of 2026-11-12; indexed by INT)
Life events are first-class and stay rank-only: one built-in pack, a Life events step, the ranking on by itself once a dated event exists, Candidates ordered by support, and the exact rule that held. [ADR-0114](../adr/0114-mre-one-pack-events-and-techniques.md); contract section 16. The status file of B1 is `mre-B1-events-status.md`, of B2 `mre-B2-rank-status.md` (the older `mre-B1-status.md` and `mre-B2-status.md` are MRE.0 and MRE.2b briefs of the same letter).
| Brief | Scope | Status file | Code commit |
|---|---|---|---|
| PK | one built-in pack `rectification-default` with the hard questions, 10 event questions and 5 techniques; `rectification-soft` retired | [mre-PK-status.md](mre-PK-status.md) | 35b7b56 (tests bcfd368, docs 6c8ed6a) |
| B1 | Life events step: a tab, entries per kind, Undo, the page's copy | [mre-B1-events-status.md](mre-B1-events-status.md) | 5b44fa5 |
| B2 | the ranking turns on by itself once dated events exist; Set-up toggle and run-panel line follow | [mre-B2-rank-status.md](mre-B2-rank-status.md) | 42d95e5 (e2e 117cfb9) |
| B3 | Candidates ordered by support: headline in counts, badge, control, order control | [mre-B3-status.md](mre-B3-status.md) | 7938e03 |
| D | which rule held in which window: per-rule outcomes in the soft result, exact held / not held lines | [mre-D-rules-status.md](mre-D-rules-status.md) | 4b5d19b, 8c2eb02 (e2e 15bbd9c, docs 2f934a8) |
| INT | integration: full gate, the e2e specs, the owner's journey run once for real with screenshots; fixes; open questions MRE-36 to MRE-42 | [mre-INT-status.md](mre-INT-status.md) | 1dc4ffe, 99a9fe3, 7c068cf, 42dd5c0 (journey spec 78968f0); docs: this commit |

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

- **`corepack pnpm check` is green (Z4 retry, 2026-11-12: 458 files passed, 8052 tests, exit 0, load about 5 to 10) but flaky on a busy machine.** Three earlier full runs at load 12 to 15 failed on different timing-sensitive tests (MRE: `rectify/derive` gates, `rectify/mirror` timeout, `rectify/estimate/reference` 90% bar; and M5 `composer.test.ts`, server `attachments`, `auth`, `mirror/import`, `oauth/review-k`). Each file passes alone. The owners of R2b, R3, D3 should make the timing tests load-proof (no default 20 s timeout on real work, no assumption that a cold benchmark is fast). No test was weakened.
- **X1 resolved.** Committed (d03783c, cd993d2); 11 of 11 at close. Its status file is updated.
- **DS1 committed** by the Z4 close (its contract edit is 2b49390).
- **Commit trailer (MRE-29).** The contract (11.13, 15.3) says `Co-Authored-By: Claude Code`; AGENT-RULES says the line of the agent's own attribution instructions. Most MRE commits carry Claude Code; some carry Claude Haiku 5.5 or Claude Sonnet 5.5 (`git log --format='%h %(trailers:key=Co-Authored-By,valueonly)'`). Commits are not amended. The owner decides the rule for later work.
- **Contract changes from the status files** that DOC could check: `UnitCounts` question fields (E7), `AdoptUndoResult` type (A2), `planDerive` `serves` (R4) and `worker: { format: 'es' }` in `apps/web/vite.config.ts` (R1) are all in the code. The section 3 and 7 wording notes of E1, E2b, E3, K0, K3 and Z3 are in the contract. Still missing: contract section 10 has no E1b entry (DS1 open point; E1b is in `6f4a2e9`).
- **Measured (Z3):** hard phase, estimator bars and the soft-unit costs are in `mre-Z3-numbers.md`, from one Apple M5 under load. Not run: Firefox (MRE-5), a real phone, the Docker image smoke, a screen reader.
- **e2e flake, fixed by EF (Z3 finding 1).** The run panel waits for a press when the estimate's high end is over 1 s; before EF only `e2e/harness/mre-flow.ts` called `pressRunIfAsked`. The specs named in `mre-Z3-status.md` (`mre-t2.ts` `openCandidates`, the meter polls of `mre-review.spec.ts`, `mre-resume.spec.ts`, `searched` in `mre-a11y.spec.ts`) did not press before EF (`edd4d0a`), which made them press when asked. The auto threshold stays open (MRE-27). The e2e run is not part of `corepack pnpm check`.
- **ADR-0107 wording (F6).** It may still say the server zone cover is exactly `effectiveRange`; the code (`tz.ts`, F6) covers the padded span like the browser. Doc fix, not made here.
- **Cast kept in M7 code (F4).** `apps/web/src/lib/charts/payload.ts` still casts `as unknown as ZiweiPayload` (and two more). The compare path now builds the full payload, so the flow gap is closed, but the cast would hide a new gap again.
- **Z1 findings not fixed (ADR-0112 has the reasons).** Soft windows are bounded in count and span, not in width (contained by the worker heap and `max_job_seconds`). The request log holds the answer key of an undo (fix in the shared logger). The mirror export reads all users' cases: MU must scope it. The learners' route cache (MRE-22).
- **Z3 estimator notes.** `ANSWERED_HULL_SHARE` (E7) makes the hard estimate 2 to 4 times too high after a pruning answer (safe side). The 八字 soft cost grows with the window count (SO4). The soft stage is started from the Run panel after the hard stage (SW, `49c06c6`); the pilot is still hard-fact narrowing only.
- **Closed by F6:** F2's open point (the server's zone set covered only `effectiveRange`).
- **Owner-only checks still open:** the pilot in `mre-Z3-status.md` (MRE-6), SPEC edits SE1 to SE6 (MRE-1), the wording review (MRE-3).
- **SO3 conventions** (one chart per 时辰, the cap counts new charts, flow year on the 农历 or 立春 school) are in `mre-SO3-status.md` and not in ADR-0110. Read that file before changing soft scoring.

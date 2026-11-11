# ADR-0101: MRE (Reverse engineer) contract, and the compute setting recorded as a deviation from SPEC

Status: accepted, 2026-11-12. The owner said "implement MRE" after the plan (`docs/ideas/mre-reverse-engineer.md`) and its answers of 2026-11-06 (decision 28). Open questions 6 to 15 of the plan take
their recommended defaults (`docs/handoffs/mre-contracts.md` section 1). This ADR records the decisions that shape the build; the contract itself is `docs/handoffs/mre-contracts.md` and the shared code is
`packages/core/src/rectify/types.ts` and `api.ts`. Builds on [ADR-0045](0045-pluggable-method-packs.md) and [ADR-0052](0052-chart-data-packs-and-schools.md) (packs several per adapter, data checked in code),
[ADR-0094](0094-learn-routes.md) (handler and problem+json conventions), [ADR-0060](0060-sqlite-postgres-migration-pathway.md) (portable SQL). SPEC.md, README.md and `schemas/` were NOT touched.

## Decisions

1. **The answers are the only stored truth.** Windows, scores, audit, conflicts and the next question are a pure function of (answers, settings, pack, engine version, tz segments, capability set); nothing derived is stored except a small
   summary cache that carries its `input_hash` and is never trusted (plan 6.1). `input_hash` is a sha256 over a canonical payload that includes the capability set but not the runner kind, so a browser run and a server run of the same
   case agree while a result is never mixed across ephemerides (contracts 4.9).
2. **Layers.** Pure, isomorphic code in `packages/core/src/rectify/` (kernels, predicates, engine, questions, conflicts, pack parsing, runner choice, estimate, adopt helpers, soft techniques); server in `apps/server/src/rectify/`
   (repository, routes, mirror, purge, server runner); web in `apps/web/src/routes/rectify` and `lib/rectify`. A hard predicate returns intervals and a soft one returns a count, by type; only hard evaluations reach the prune path.
3. **Question and technique packs need no SPEC edit and no JSON Schema.** The adapter `rectification` and the `questionnaire` input kind are already in SPEC (6.6, A.9). The data files (`questions.yaml`, `techniques.yaml`,
   `schools.yaml`) are checked in code like the chart-data packs (ADR-0052): Zod in `rectify/types.ts`, a validator hooked into `packs/check-other.ts`, and the adapter id added to `BUILTIN_ADAPTERS`. `scripts/extract-schemas.mjs`
   only writes the Appendix A blocks of SPEC, so nothing under `schemas/` is added or changed. A pack cannot ship code: strict objects, closed unions, bounded numbers, no regex, expression, path or fetched URL.
4. **Compute: pluggable runners.** `browser-worker` (default) and `server` (`worker_threads`), each step declaring `requires` capability ids; a chooser takes the first runner in the person's order that provides them and otherwise
   lists the step as unavailable with a plain reason. A warning and a benchmark-calibrated estimate precede every run; the level is decided on the high end of the range (auto under 1 s, confirm above 30 s). Cancel is `terminate()`;
   the engine yields every 100 ms so a heartbeat can be sent every 500 ms, because a synchronous loop cannot send one.
5. **The compute setting is a deviation from SPEC 14.8 and 5.13 until the owner decides.** Operator level: five environment variables, `SESHATLAS_COMPUTE_SERVER_ENABLED` (default `true`), `..._MAX_JOB_SECONDS` (60),
   `..._MAX_CONCURRENT` (1), `..._PER_USER_CONCURRENT` (1), `..._JOBS_PER_DAY` (50). Person level: `settings.compute.server` (default on, effective only while the operator allows it), an optional group of the settings document
   like `beginner_mode` (ADR-0078). The server enforces the AND: every server derive or estimate answers `COMPUTE_DISABLED` (403) when either is off. The state is reported by a route of its own,
   `GET /api/rectify/capabilities`, not by a field of the session response (the session shape is shared and hot). The exact SPEC text for the owner is `docs/handoffs/mre-spec-proposal.md` (SE1 to SE6). The same was done for
   `method_packs` in ADR-0045 before SPEC listed it.
6. **Storage.** Two tables, `rectification_cases` and `rectification_case_revisions`, migration 0012, portable subset only, `user_id` on cases (decision 27 d), `entity_id` set null on person purge (D4 also scrubs and counts it in the
   preview), soft delete with the entity-style trash, `updated_ms` for ordering. Autosave keeps each answer's last five previous states instead of a revision per keystroke; revisions are written on leaving, "save a version", upgrade,
   Adopt and before a restore. They travel in the mirror as marker blocks so that a restored mirror can still undo an Adopt (a small extension of the 14.3 sentence; proposal SE6).
7. **Adopt is explicit.** It writes `time_known: approximate` and `reliability: C` itself (the body cannot ask for more), a time chosen inside the window, `tz` and `location` only if ticked, a `source` line naming the case, window
   and support, and keeps the previous birth in an `adopt` revision for Restore. A current `exact` or documented birth needs the typed confirmation (`shortId` of the entity), like a purge.
8. **No egress in v1.** No MCP tool, no bundle, no composer, no clipboard or file export, no LLM help; routes are cookie-session only. The service worker does not cache `/api/rectify/*` (life events stay off the device's cache
   storage); the owner may reverse this.
9. **Names.** The window type is `TimeWindow` (`Window` is the DOM global in web code); the gender enum is `CaseGender` (`Gender` is taken). The nav label is "Reverse engineer" (`nav.rectify`).

## Alternatives not taken

- *A session-response field for the capabilities* (plan point 4): changes a shared shape that every screen reads; a route of its own costs one request and leaves the shape alone.
- *A JSON Schema file per pack data file*: would need an Appendix A block in SPEC (not authorised) or a hand-written file that `schemas:check` does not guard; the chart-data packs already settled on code.
- *Storing candidates and scores*: go stale on every pack edit and fail "recomputable losslessly" (P3).
- *A revision per autosave*: noise; a five-deep history per answer gives the same undo.

## Risks and shortcuts

- The estimator band (0.6 to 2.5 of the point estimate) and the 20 / 60 year thresholds are first guesses; R3 and Z3 measure them.
- A `worker_threads` worker inside the Docker image and under `tsx` is the least certain piece of the server runner (R2a proves it in vitest, tsx and the image).
- Last write wins on autosave (single owner; revisit with multi-user). The daily server-job quota is counted from audit rows by the wall-time prefix of `created_at` (an unindexed scan; fine for one owner).
- Firefox is not installed in this environment; the parity battery reports it as not run until it is.
- Reserved ADR numbers: 0102 kernels, 0103 storage and routes, 0104 mirror and purge, 0105 pack adapter, 0106 engine and questions, 0107 runners and estimate, 0108 adopt, 0109 web, 0110 soft, 0111 compare, 0112 review.

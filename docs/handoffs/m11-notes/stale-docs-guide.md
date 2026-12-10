# Stale statements in the docs: what to fix after Tier 4 lands, what to leave

Raw data: /private/tmp/claude-501/s/361461587217/scratchpad/m11/notes/all-hits.tsv (563 rows: pattern letter, file:line, quoted line). Collected 2026-12-10 by a Haiku collector; most "C" rows are the astrological "orb", not OrbStack.
Patterns: A VACUUM (FULL) as the purge plan (decision: plain REPACK); B PostgreSQL versions other than 19; C OrbStack (runtime is kiri); D "SQLite only" claims; E "no search tables / cannot save a reading" claims; F "seshatctl db ... not built".

## Done already
- 16 `scripts/docker-*-smoke.mjs` header comments: OrbStack -> kiri (commit "the Docker smoke scripts name kiri").

## Fix after the code has landed (a docs agent, paths disjoint from every track)
- A: `deploy/docker-compose.postgres.yml:59` (H1a is asked to fix it now), `docs/adr/0142-pg-test-tooling.md:20` (decision 11: add an amendment line "REPACK, see ADR-0157", keep the history), `docs/ideas/m11-postgres.md:313,402` (the plan: add a dated "superseded" note, do not rewrite).
- B: `docs/OPEN-QUESTIONS.md:64` (answered: 19 only, ADR-0142), `docs/ideas/m11-postgres.md` (lines 142, 296, 334, 345, 349, 370: one banner at the top listing what the later decisions superseded: PostgreSQL 19 only, kiri, REPACK).
- C: `docs/DEPLOY.md:6` (dated run record: say which runtime then) and `:71` (present tense: kiri; add the PostgreSQL pointer to docs/POSTGRES.md). Leave every dated record ("Docker (OrbStack): image built in 42 s") and every "rebuild the image on OrbStack" in the old status files: they are history; AGENTS.md says kiri. Leave the astrological "orb".
- D: `docs/IMPLEMENTATION.md:24` (M11 row: planned -> built and what remains), `docs/adr/0147-claims-after-async-conversion.md:39` ("Evidence so far is SQLite only": add that Tier 3 ran the claims on PostgreSQL).
- E (true until M11.2 / M11.3 land; update when they do): `docs/adr/0139-pg-schema-generator.md:73-75,82`, `docs/adr/0148-boot-and-storage-guards.md:41,141,153-158` (the "Not done here" list: close what Tier 4 closed), `docs/handoffs/m11-pg-triage.md` (add a "resolved by S1/S2/S3" note per stand-in row, keep the facts), `docs/handoffs/m11-stage3-backlog.md:162,167` and section 6, `docs/handoffs/m11-status.md` (rewrite for Tier 4), `scripts/docker-pg-smoke.mjs:9-10,226` (`--reading` becomes the default once M11.2 has landed; keep the flag as a no-op or remove it).
- F (C1 builds `seshatctl db`): `docs/handoffs/m11-boot.md:53,67`, `m11-cli-matrix.md:11,96,127-132`, `m11-dbtool.md:1,144,152`, `m11-pg-migrate.md:47`, `docs/adr/0145-db-dump-format.md:1,7`, `docs/ideas/m11-postgres.md` (36,123,130,171,176). `docs/handoffs/m11-cli-matrix.md:68,99` (backup refused on PostgreSQL) changes with C2.

## Never edit (owner's files); mention to the owner
- SPEC.md:2869 and 3067, README.md:134 say M11 is "planned, not built"; SPEC.md:2899 lists only the FTS5 tables; docs/AGENT-RULES.md:68 says "is built in M11" in the future tense. Track P1's proposal file covers the SPEC and README lines; AGENT-RULES.md and AGENTS.md are the owner's and are not touched.

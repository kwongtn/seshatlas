# T4-DOCS notes: making the M11 documents true after Tier 4

Track DOCS (Sonnet 5.5 with the advisor). Brief: `briefs/T4-docs.md` (with its additions of 2026-12-12). Started 2026-12-12 on branch `m11-t4`
(HEAD f525e116). PART 1 is everything that does not describe `db export|import|verify|migrate`, `backup` on PostgreSQL or the outage
answers; PART 2 waits for C1 and H2 and for main's message.

Every claim written into a document was read at HEAD (`git grep ... HEAD -- <path>`, `git show HEAD:<path>`), not in the working tree,
because C1 and H2 had uncommitted edits in `dbtool/`, `backup/`, `packages/cli`, `db/pg.ts`, `oauth/` and `mcp/`. Where a fact sits in a file
that C1 or H2 are still changing, the text points to the document or ADR instead of describing the behaviour, and the line is listed under
"Check after C1 and H2" below.

## What I changed, per file (PART 1)

### Group C: the stale lines (one commit)
- `docs/OPEN-QUESTIONS.md`: a dated update under the M11 heading; questions 2 and 3 carry their answers (PostgreSQL 19 only, ADR-0142 and
  decision 31a; purge option (a), status decision 2, built as `REPACK`, ADR-0157). Questions 4 to 8 are said to have gone ahead by default
  (status decision 3). The history of the question text is untouched.
- `docs/IMPLEMENTATION.md`: the M11 row says built (2026-12-09 to 2026-12-12), verification pending, not tried on the owner's own diary, and
  names what exists and where the open list is.
- `docs/DEPLOY.md`: line 6 keeps OrbStack as the runtime of that dated run and says kiri since 2026-12-09; the Recipe 1 sentence names kiri
  (no URL: I know of none) and points to POSTGRES.md; the serverless paragraph no longer says "planned but not built"; two one-line
  pointers (Backups, Deleting an account) say that PostgreSQL storage differs.
- `docs/ideas/m11-postgres.md`: one dated banner at the top, listing what later decisions replaced. The plan text is untouched.

### Group A and B: `docs/POSTGRES.md` and the compose header
- `docs/POSTGRES.md`: the top note (what is built, who checked what, `Verification: pending, filled in by main`, what is open, and "not for a
  diary you cannot lose"); the section **Search** (ADR-0140 and ADR-0150 as they stand: tables, fold, `strpos` and `LIKE`, the relevance order
  in TypeScript, the cap of the newest 2,000 matches counted in readings not bytes, the cursor that can repeat or skip after a change,
  snippets, tag and card fold, what each backend finds that the other does not, `pg_trgm` and the locale check at boot, the rebuild, what
  was not checked); the section **Purge** (new; what the server does, the cost per instance with measured and derived figures kept
  apart, WAL and the PANIC risk, `statement_timeout`, what holds the rewrite back, what is retried and what is not, a restart forgets, only
  the log says, and the seven things a purge does not erase); two wording fixes in Secrets (the superuser password in the job's `psql`
  environment) and Roles (an administrator without SET on the logging parameters sets the roles by hand and keeps own logs clean).
  Roles and TLS were already corrected after review R4 by H1a (checked against `roles.sql`, `apply-roles.sh` and ADR-0153: no change
  needed beyond the two lines). Headings that code points to ("Roles") are unchanged. "Backups", "Outage behaviour" and "Moving a diary"
  stay "not written yet": PART 2.
- `deploy/docker-compose.postgres.yml`: the header comment only. The "RUNS, BUT NOT FOR A REAL DIARY YET" paragraph and the sentence
  about `seshatctl backup` and `pg_dump` are replaced by the state of 2026-12-12 and pointers; every line is still a comment;
  `docker compose -f docker-compose.yml -f docker-compose.postgres.yml config -q` exits 0 with `SESHATLAS_DOMAIN` set. No service, image
  or setting changed. The header no longer says anything about outage answers, `db` or backup behaviour: PART 2 revisits whether it
  should.

## Found, not fixed (files I do not own, PART 1)
1. `docs/handoffs/m11-search-pg.md`, "Rebuilding the index": "Nothing calls it yet: `seshatctl db migrate` (track C1) is the first caller."
   Since 3c2af12a `apps/server/src/dbtool/reindex.ts` calls `rebuildSearch` and `db import` and `db migrate` run it after a load.
2. `docs/handoffs/m11-differential.md` and `t4-D1.md` carry today's result as of before S1 (6 same, 34 DIFFERENT). It is dated history, but
   the differential smoke was not rerun after S1 to S3 landed: that run is main's. Nobody should read the old table as the current state.
3. `deploy/docker-compose.postgres.yml`, the comment on the `postgres-data` volume (not header): it says a purge needs free space of
   the largest table plus its indexes and says nothing of the write-ahead log (ADR-0157 decision 6: a full `pg_wal` volume PANICs the
   cluster). The header now points at "Purge" for it; the volume comment is left as it is.
4. SPEC.md:2869, 2899 and 3067, README.md:134 and `docs/AGENT-RULES.md:68` say M11 is planned, not built, and SPEC.md:2899 lists only the
   FTS5 tables (from the stale-docs guide; the owner's files; the proposal is `docs/handoffs/m11-spec-readme-proposal.md`).

### Group D: ADR amendments, dated, history kept (one commit)
- ADR-0139: the search-table consequence and "Not done here" (the tables are a PostgreSQL-only migration, no pairing; the migrator, the `server-pg`
  project and `db migrate` are done). ADR-0142: decision 11 (`REPACK`, not `VACUUM (FULL)`) and a dated paragraph (CI jobs, the guide, roles and
  secrets replaced decisions 10 and 12 and the superuser consequence). ADR-0145: a dated paragraph before "Context" (the CLI exists, ADR-0151).
  ADR-0147: Tier 3 ran every claims file on PostgreSQL (13 of 16 green, the other three failed only at `MATCH`); the Tier 4 run is pending.
  ADR-0148: the marker bullet and a dated paragraph at the end (what closed, what is still open). ADR-0150: the trigram warning (`b5503b27`) and
  the rebuild after a load (`3c2af12a`). ADR-0153: "Not done here" is done (compose header, 32813492). ADR-0157 decision 7: `CLUSTER` and the
  clustered-index flag (review R4 S4). ADR-0156 needed nothing: its limits were stated in 24d98d68.
- `t4-S2.md`, `t4-H4.md`, `t4-H5.md`: one dated update line each.
- `docs/POSTGRES.md` Purge: the `pg_stat_activity` query, the hand finish, `ALTER ROLE ... SET statement_timeout = 0` and the statistics steps from
  H5's proposal.

### Group E: `docs/handoffs/m11-boot.md`
- The row "wrong login, no such database, TLS refused | exit 1" is split. Read in `boot-pg.ts` `refusal()` at HEAD: a TLS failure is a
  `StorageGuardError` (exit 78, ADR-0153 decision 6); a wrong login (28P01), a missing `pg_hba.conf` line (28000) and a missing database (3D000)
  are `StorageUnavailableError` (exit 1). The row now says both, with a dated amendment.
- The marker paragraph: `seshatctl db migrate` is built; it never writes the marker, removes it on a move back into a SQLite folder, refuses
  a marked SQLite source and opens its PostgreSQL end itself (`dbtool/run.ts` `postgresEnd`, `dropMarker`, `postgresMarker`; ADR-0151 decision 10).
- The `backup` sentence: it works on PostgreSQL now (portable dump); a pointer to the CLI matrix and `m11-backup.md`.
- Left alone: the "database stops while running" row (503, `Retry-After: 5`). H2 changed what a write whose reply is lost answers
  (`OUTCOME_UNKNOWN`); that is the outage answers, so PART 2 revisits this row.

### Group F and G: the status doc, the backlog and the triage (one commit)
- `m11-status.md`: a new state paragraph (2026-12-12; the Tier 3 state is kept below it as dated history), `Verification: pending, filled in by main`; decisions 17 to
  25 (both backends stay, legacy rows, `REPACK`, the room lock, `OUTCOME_UNKNOWN`, the cap, silent importers, CI v7, three agents at once); the slice rows M11.2 to
  M11.5 rewritten; a new "Tier 4" section (one row per track with its commits taken from each note's `## Commits` and checked against `git log 7745fa28..HEAD`; the
  five reviews with what each found and the commit that fixed it); a new "Open at the end of Tier 4" section with the eight items the brief names, the orchestrator's owed
  questions and the smaller open items; a banner on "Paused after Tier 3" (kept as written); the Owner-only item for the SPEC and README proposal.
- `m11-stage3-backlog.md`: banners on sections 5 and 6, and a new section 6a: one row per item of section 6 with what Tier 4 did (closed with the commit, still open, or unchanged).
- `m11-pg-triage.md`: a new section 11 "Resolved by Tier 4": the stand-in rows, the write side, the 43 `MATCH` tests (verification pending), the `sqlite-only` twins (open), the
  57P01 error (not looked at again).
- Claims I could not verify, kept out of the text or marked: whether the 43 tests pass on the final tree (main's run); the cap of 2,000 as the owner's choice or main's call
  (the orchestrator's log and the S2 notes disagree: written as "not settled"); the CI jobs on GitHub (never run there); `mcp/queue.ts` like escape is still at `:254`
  (read at HEAD, not run); that the web still maps `SERVICE_UNAVAILABLE` to "took too long" (not re-read).

## PART 2 (after C1 `52ba7223` and H2 `ee999433` finished; one commit)

Read first: `t4-C1.md` and `t4-C2.md` (after review R3), ADR-0151, 0152 and 0155, and `m11-cli-matrix.md` (C1's, read only). Every command and flag was
copied from `packages/cli/src/db.ts` and `data.ts` at HEAD and checked against how `packages/cli/src/db.test.ts` runs them (`tsx main.ts db <args>`;
the way back is `migrate --from postgres --data-dir <new folder> --via <dump>`, which the test runs; `--to sqlite` as well is the form ADR-0151 spells).

- `docs/POSTGRES.md`: the three stubs are now written, in the order they stood. **Backups** (one archive shape on both backends, what the PostgreSQL dump is and
  holds and leaves out, the plain copy in `tmp/backup-<id>/`, `backup verify` and `--restore-to` with the R3 S1 and R4 S3 rules, the steps to restore a
  PostgreSQL archive into PostgreSQL, what was run and what was not). **Outage behaviour** (the 60-second wait and the exits, the 503 with its `Retry-After`
  values, the pool, `/mcp` and `/oauth/*`, the one-server lock and its retake, `OUTCOME_UNKNOWN` with both cases, the read rule, the six audit rows, what was
  not checked). **Moving a diary** (the four commands, the ends, SQLite to PostgreSQL step by step, the checks, the backup that no flag skips, the copy,
  the comparison against the source read again and against the dump, the plain-text dump, `--clean`, `--resume` and `--restart`, back to SQLite, the marker, what
  was run and what was not). The line "are not written yet" at the top is gone; the top note's "Verification: pending, filled in by main" stays.
- `docs/handoffs/m11-contracts.md` section 5: `unavailable` says what the route answers (`503 SERVICE_UNAVAILABLE` with the finding `STORAGE_UNAVAILABLE`, `Retry-After`
  5 s or 1 s) and what it means; `outcome_unknown` covers a write outside a transaction (R4 B2), the read rule, the MCP tool error and the OAuth `server_error`
  (R4 S1, S2). Dated, with one line that says what the paragraph said before.
- `docs/handoffs/m11-dbtool.md`: one dated paragraph after C1's: "Left: the CLI" and S2 (the CI jobs `check-pg` and `e2e-pg`, never run on GitHub; the CLI's ten
  PostgreSQL process tests are in no job), the "Open points for the CLI agent" are the brief as it stood and not a to-do list (N6, N10, N11 settled), the R3 behaviours
  stated so that the file does not contradict the code. C1's own paragraphs were left as they are.
- `docs/handoffs/m11-backup.md`: one dated paragraph (R3 and R4 changes are already in the body, written by C1 and C2; the Docker image took a backup), the by-hand
  restore says to give the environment the migration login too, and "Not checked" says V1 ran a backup in the image and what is still not run there.
- `docs/handoffs/m11-pg-migrate.md`: a dated paragraph at the top: `migratePg` is called (boot, `seshatctl db`, `--restore-to`), `drizzle-pg/` has two migrations, the image
  carries `pg`, the open points are settled (boot wiring, the 60-second bound on the lock wait, the CLI). The evidence of 2026-12-09 is untouched.
- `docs/handoffs/m11-boot.md`: the row "database stops while running" carries a dated note about `OUTCOME_UNKNOWN` (the item PART 1 left for PART 2).

### Where the brief or the coordinator's list and the code differ
- The coordinator's list says "`db verify` of a dump against a database that has changed since reports a note, not a mismatch caused by the export". At HEAD it reports a
  **difference** in the tables that changed (exit 1): `run.pg.test.ts` asserts `[last, 20, 19]` for exactly one table, and C1's notes (departure 2) say the brief's wording
  "cannot hold literally". The only note `db verify` prints is for a SQLite folder that carries the PostgreSQL marker (`run.ts` `dbVerify`). I wrote what the code does,
  in POSTGRES.md ("With a dump you keep") and in `m11-dbtool.md`.
- The coordinator's list says `backup verify --restore-to` "never takes the live deployment's password for the scratch": true for `SESHATLAS_DATABASE_PASSWORD` and
  `SESHATLAS_DATABASE_MIGRATE_URL` (`scratch.ts`, R4 S3); written as C2's file has it.

### Found, not fixed (files I do not own, PART 2)
1. **`docs/handoffs/m11-cli-matrix.md` (C1's, which I was told not to edit) is stale about the account cap.** Lines 21, 67-68 ("the account cap can end one over"), note 1 (line 79-82:
   "ADR-0149 'Not done' ... names a third lock (`room`) it does not add. The result is one account over `SESHATLAS_MAX_USERS`"), the `users enable` and `import mirror --as` rows of
   section 4 and its first paragraph ("What they do not close: the cap"). ADR-0155 (H2, 2026-12-10) added the `room` lock; `enableAccount` and `import mirror --as` take it, and
   `auth/m11-locks.test.ts` proves the race closed. The matrix needs: `users enable` and `import --as` are exact on PostgreSQL too, and ADR-0149 now lists `room`.
2. `packages/core/src/errors.ts` (comment above `OUTCOME_UNKNOWN`): "The connection to the database was lost at the instant of COMMIT". Since review R4 B2 it also covers a
   write outside a transaction. The title text is right; the comment is narrower than the code.
3. `scripts/docker-pg-smoke.mjs` still accepts a `--reading` flag that does nothing (V1's notes say so). Not a document; listed so the owner knows.
4. No document says how to run `seshatctl` against the **bundled** PostgreSQL: the image has no `seshatctl`, and the database has no published port. POSTGRES.md says
   "not written down, and not tried" rather than invent a recipe. A recipe (a container on the compose network, or a temporary published port) needs someone to run it.
5. `m11-notes/t4-H2.md` lines about the OAuth and MCP hunks being uncommitted (from PART 1's list) are still as they were; dated notes, not changed.

### What I could not verify (PART 2)
- That the web still shows the text of `error.SERVICE_UNAVAILABLE` for the outage 503 (I read the three language files, not the call sites).
- A start of the server while PostgreSQL is down in the bundled stack (V1 did not run it); the 60-second wait is proved by the boot tests.
- `db import --to sqlite` and `db migrate` of an archive's `dump/` by hand (C2 and C1 say the same; POSTGRES.md says "neither was run by hand").
- The CI jobs on GitHub; the counts of C1 and C2 after review R3 were taken from their notes, not re-run (docs only: no test was run by this track).
- That `docker compose ... config` still passes after PART 2 (no deploy file changed in PART 2).

## Commits (branch `m11-t4`, all by explicit path)
`5eb8b91c` group C, the stale lines; `17d8f2a5` POSTGRES.md (search, purge) and the compose header; `d6ac914d` the ADR amendments and the three notes; `d07307b0` `m11-boot.md`;
`27c89306` the status doc, the backlog and the triage; `c9f56b5b` PART 2 (POSTGRES.md Backups, Outage behaviour and Moving a diary; the contract, dbtool, backup, pg-migrate and boot
handoffs); and the commit that adds this section (review fixes: the nightly-backup sentence of the outage section, three small wordings, the status row).

# T4-DOCS notes: making the M11 documents true after Tier 4

Track DOCS (Sonnet 5.5 with the advisor). Brief: `briefs/T4-docs.md` (with its additions of 2026-12-12). Started 2026-12-12 on branch `m11-t4`
(HEAD da709af2). PART 1 is everything that does not describe `db export|import|verify|migrate`, `backup` on PostgreSQL or the outage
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
   Since 95b0c5d9 `apps/server/src/dbtool/reindex.ts` calls `rebuildSearch` and `db import` and `db migrate` run it after a load.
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
  ADR-0148: the marker bullet and a dated paragraph at the end (what closed, what is still open). ADR-0150: the trigram warning (`354dbacb`) and
  the rebuild after a load (`95b0c5d9`). ADR-0153: "Not done here" is done (compose header, 209e46dd). ADR-0157 decision 7: `CLUSTER` and the
  clustered-index flag (review R4 S4). ADR-0156 needed nothing: its limits were stated in 3d36395f.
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
  M11.5 rewritten; a new "Tier 4" section (one row per track with its commits taken from each note's `## Commits` and checked against `git log 24da079c..HEAD`; the
  five reviews with what each found and the commit that fixed it); a new "Open at the end of Tier 4" section with the eight items the brief names, the orchestrator's owed
  questions and the smaller open items; a banner on "Paused after Tier 3" (kept as written); the Owner-only item for the SPEC and README proposal.
- `m11-stage3-backlog.md`: banners on sections 5 and 6, and a new section 6a: one row per item of section 6 with what Tier 4 did (closed with the commit, still open, or unchanged).
- `m11-pg-triage.md`: a new section 11 "Resolved by Tier 4": the stand-in rows, the write side, the 43 `MATCH` tests (verification pending), the `sqlite-only` twins (open), the
  57P01 error (not looked at again).
- Claims I could not verify, kept out of the text or marked: whether the 43 tests pass on the final tree (main's run); the cap of 2,000 as the owner's choice or main's call
  (the orchestrator's log and the S2 notes disagree: written as "not settled"); the CI jobs on GitHub (never run there); `mcp/queue.ts` like escape is still at `:254`
  (read at HEAD, not run); that the web still maps `SERVICE_UNAVAILABLE` to "took too long" (not re-read).

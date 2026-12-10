# Review T4-R5: the purge rewrite on PostgreSQL (H5, dialog text H3)

Reviewer R5 (Opus 5.5, read-only), 2026-12-11. Committed state of `m11-t4` at `7854fab8` (`git show HEAD:<path>`). Proofs ran in my own
container `seshatlas-m11-r5` (postgres:19, 19.0, 127.0.0.1:55465, no tmpfs, `autovacuum_naptime=1`), scratch database `m11r5_av`, then removed.
No vitest was run and no throwaway test was written.

## Blockers

**B1. The older-snapshot check misses an autovacuum ANALYZE: the rewrite answers `done`, but the deleted rows are copied into the new file.**
`apps/server/src/db/purge-rewrite.ts:125` (`AND a.usename IS NOT NULL`). The comment at :119-121 says "the autovacuum workers hold no
horizon", and ADR-0157 decision 5 (lines 68, 71) says "the background workers have none ... so none is missed". Both claims are false.
- Input (ran): table `big` (200,000 rows, `autovacuum_analyze_threshold=1`, `_scale_factor=0`, `autovacuum_vacuum_cost_delay=100`,
  `_cost_limit=1`, vacuum thresholds off) keeps an autovacuum `ANALYZE` running. Table `t` has autovacuum off and three marker rows. While
  `pg_stat_activity` showed `autovacuum worker | usename <null> | backend_xmin 680 | autovacuum: ANALYZE public.big`, the script ran
  `DELETE FROM t WHERE id > 1000`, then read the bound (`pg_snapshot_xmax(pg_current_snapshot())` = 681), then ran HEAD's `holders()` SQL
  verbatim.
- Output: `holders (HEAD query) = 0`, and the same query without the `usename` filter `= 1`. Then `BEGIN; set_config('lock_timeout','2000ms',true);
  REPACK t; COMMIT; CHECKPOINT`: the new file `base/16390/16403` held the marker **3 times**. Control: after cancelling the worker, `REPACK t`
  gave a new file with 0.
- Why: an autovacuum ANALYZE runs without `PROC_IN_VACUUM`, so its snapshot holds back the horizon `REPACK` uses. In `pg_stat_activity` an
  autovacuum worker has no user name.
- Result: `attempt` answers `{ done: true }`, clears the owed tables and logs nothing. The text stays in the heap, TOAST and indexes of every
  table repacked while that ANALYZE ran, until a later purge rewrites that table.
- Window: an ANALYZE that began before the purge's COMMIT and is still running at the check. Autovacuum starts one after about 50 rows plus
  10 % of a table have changed.
- An unprivileged login sees that worker's `backend_xmin` (682) with `usename` and `backend_type` NULL (ran, role `r5app`). So the fix works
  for `seshatlas_app`, and `backend_type` cannot be used to narrow it.
- **Fix:** remove `a.usename IS NOT NULL`. A process with no horizon has NULL `backend_xmin` and `backend_xid`, so `age(NULL) > …` is not true
  and it drops out. The cost: a lazy autovacuum VACUUM (which `REPACK` ignores) also holds the rewrite back, a spurious `snapshot` that the
  retries absorb. Correct the comment and ADR decision 5.

**B2. The dialog says the purge "then rewrites the tables that held them". In three reachable cases it never does, and only the server's log knows.**
`apps/web/src/lib/i18n/en/settings.ts:272` (`settings.purge.pg.erased`; zh-CN and zh-TW say the same). The three cases:
- (a) A login without MAINTAIN gets 42501. That gives reason `privilege` and no retry (`purge-rewrite.ts:254`), and the request still
  answers success. H5's role test shows this; I did not re-run it. The bundled role now has MAINTAIN (4aedf5a8), but an operator's own login
  may not.
- (b) A holder that stays open longer than the 14 s of `RETRY_MS`: an operator's `psql` transaction, a `pg_dump`, or a `seshatctl backup` or
  `db export` from another process. After it, `RETRY_GAVE_UP`, and the debt lives only in a `WeakMap` (:96) until the next purge.
- (c) A restart or redeploy before the next purge forgets the debt (ADR decision 8).

In each case the text stays in the table files with no time limit. Reasoned from code, plus H5's test for (a). H5 and the ADR (decisions 8 to
10) know this, but the dialog copy was not changed. It is a blocker under the common rule (a claim the code does not make true).
**Fix:** copy only, in en, zh-CN and zh-TW. For example: "If another database session is open, or the server may not rewrite the tables,
the rewrite waits: it is tried again shortly and at the next deletion, a restart of the server forgets it, and only the server's log says so."
Or persist what is owed (the ADR's open item).

## Should-fix

**S1. The cost scales with the instance, not with one diary.** Each `REPACK` rewrites a whole table, and the tables are shared by every
account (up to `MAX_USERS`).
- Measured by H5: 10,000 readings take 0.55 s and write 96 MB of WAL.
- Derived (linear, not measured): an instance of 100,000 readings (10 people with 10,000 each) takes about 5.5 s and writes about 1 GB of WAL
  for every single-reading purge. An account deletion rewrites 41 tables at about the same cost.
- The longest single stall is about the size of `readings_search` (about 2.8 s). During it every request of this server waits (the gate),
  and so does any other session that touches that table (ACCESS EXCLUSIVE).
- Each `REPACK` is its own `db.tx`, so the gate is free between tables (reasoned from `mutex.ts` `Gate`, not measured).
- With WAL archiving or a lagging slot, each purge adds about the size of the instance's tables to the archive.
- **Fix:** say it per instance in ADR decision 4 and in the proposed `docs/POSTGRES.md` section. Optionally skip a table the purge changed no
  row in.

**S2. A rewrite that cannot succeed is retried in full.**
- An operator's `statement_timeout` shorter than the largest table's `REPACK` gives 57014 on every attempt: 1 + 3 attempts per purge, each
  stalling the server for up to the timeout and writing WAL, and none ever finishes.
- On disk full (53100) the retries rewrite again. If `pg_wal` shares the volume and fills, PostgreSQL PANICs and the whole cluster restarts.
- Reasoned, not run. The ADR lists 57014 and 53100 as "not tested".
- **Fix:** start no chain for 57014 and 53100 (as for 42501), with a warning naming the setting or the space. Name the PANIC risk in POSTGRES.md.

**S3. The drift test does not see writers outside its six `SOURCES` files** (`purge-tables.test.ts:239`).
- The entity purge's `reindexReading` (`readings/store.ts`), `reindexEntity` (`entities/store.ts`) and `dropEntityIndex` (`search/index.ts`)
  are not scanned. The search tables are named only through `PG_TABLE` in `search/fts.ts`, which the regex does not read.
- So a new UPDATE in one of those helpers of a table outside the `entity` list passes, and that table is not rewritten after an entity
  purge. Loose references are matched only by `_id|_ids|_by`.
- Reasoned, not mutated.
- **Fix:** in `purge-wired.test.ts` on PostgreSQL, read `pg_stat_user_tables` (`n_tup_upd + n_tup_del`) before and after each kind's purge.
  Assert that every table whose counts rose is in that kind's list. That catches any writer, wherever it lives.

## Nits

- N1. ADR-0157 decision 9 (line 100) still calls the statistics line "a line the dialog does not have yet". 2c5b1e21 added it
  (`PurgeStorageNote.svelte:22`, all three languages).
- N2. `kept.copies` (:278) says "the backups Seshatlas has already written". A `seshatctl backup` or `db export` in another process that
  began before the purge also holds the text when it finishes after it, and it holds the rewrite back. In-process backups hold the gate
  (`backup.ts:97`) and cannot overlap a purge. Fix: "has written or is still writing".
- N3. The plain-file mirror keeps a purged reading's files until the next mirror export. `readings/purge.ts` does not touch the tree. This
  holds on both backends, and neither note says so ("so the mirror knows it is gone"). Reasoned. Outside H5's scope.
- N4. Memory is not on the list: the page cache, freed shared buffers and swap keep pages of the unlinked files until they are reused, and
  "the disk itself" does not cover them. This holds on both backends.

## Checked and sound

- **The lists cover the schema.** 41 schema tables plus 2 search tables equals `person` (41) plus `NOT_REWRITTEN` (2). `packs` and
  `instance_settings` hold no text of a person.
- **Each list matches the statements of its purge.** Checked against `readings/purge.ts`, `entities/purge.ts` (the scrub UPDATEs,
  `applyCasePurge`, the index drop and reindex) and `rectify/case-trash.ts`. `readings_search.entities` holds entity names and is in the
  `entity` list. Audit rows carry counts only (entity export, transfer export and import).
- **Table names come only from the fixed lists.** A name outside `PURGE_TABLE_NAMES` is refused before any SQL, and the name reaches SQL
  through `sql.identifier`.
- **REPACK never runs inside the caller's transaction.** `db.checkpoint()` first refuses inside a transaction (`IN_TX`). `db.tx` from the
  root issues a real BEGIN. There is one table per transaction, with `lock_timeout` local to it, never looser than the operator's.
- **The byte tests are not vacuous.** `purge-wired.test.ts` asserts the "before" set (10 and 14 relations, trigram keys above 0) before it
  asserts nothing is left. It also asserts that every listed table got a new file (lines 119, 123).
- **The epoch and bound logic is safe.** A later call's bound is newer, so it flags more sessions. A table owed again during an attempt
  stays owed.
- **Shutdown is not delayed.** The server's shutdown calls `db.close()` (`main.ts:52`), not `closeDataDir`, so there is no 14 s wait.
- **SQLite behaviour is unchanged.** `checkpointWal` only adds an early return for `pg`, and the SQLite call and log line are unchanged.
  `rewriteSettled` has no state on SQLite. The recipe changes are comments only. `SKIP_TABLE` `_search$` matches no SQLite table.
- **No values in the statistics views.** The statements are parameterised, so `pg_stat_statements` and `pg_stat_activity` show no values
  (reasoned).
- **The zh-CN and zh-TW lines are real translations.**

## Not checked

- vitest: none run.
- Byte proof of an entity purge, a case purge and the scrub options.
- Prepared transactions, replication slots and a standby with `hot_standby_feedback` as holders.
- A real diary of 100,000 readings, a full disk, `statement_timeout`.
- The Docker image, and `seshatctl` purging beside a running server.

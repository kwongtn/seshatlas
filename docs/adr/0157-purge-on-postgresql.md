# ADR-0157: Purge on PostgreSQL: the delete, then a plain `REPACK` of the tables it touched

Status: accepted, 2026-12-11 (M11.5, agent T4-H5). The shape is the owner's, taken on 2026-12-09 ([m11-status.md](../handoffs/m11-status.md)
decision 2; plan question 3, option a): delete in one transaction, rewrite the touched tables, say plainly what is not erased. Builds on
[ADR-0138](0138-db-facade.md) (the facade: one statement at a time per process, `Db.checkpoint()`), [ADR-0149](0149-transaction-options.md)
(`db.tx`), [ADR-0150](0150-pg-search-tables-and-adapter.md) (the search tables are copies of the text). The facts are measured in
[m11-pg19-facts.md](../handoffs/m11-pg19-facts.md) section 5; the working notes are [t4-H5.md](../handoffs/m11-notes/t4-H5.md).

## Context
On SQLite a purge ends in `secure_delete`, FTS5 secure-delete and `wal_checkpoint(TRUNCATE)` (SPEC section 8.3, security review D1): the text
is gone from the file and its log. PostgreSQL has no `secure_delete` (facts 5.5). A `DELETE` only marks the row dead: its bytes stay in the
heap, in the TOAST table, in btree pages and in the trigram index until the table is rewritten, and the write-ahead log keeps a copy of
every change for as long as its segments live. Tier 3 built the delete and nothing after it: `Db.checkpoint()` is a no-op on PostgreSQL, so a
purge left the deleted text in dead tuples. The purge dialogs on PostgreSQL (`settings.purge.pg.*`, commit 0eb37357) already say that the
touched tables are rewritten. This decision makes that true, and since review R5 the dialog also says when the rewrite waits or does not run
(decision 9). It is **a downgrade from SQLite** and the owner took it knowingly: PostgreSQL can rewrite the files of the tables, and cannot
promise the rest (decision 9).

## Decisions
1. **A plain `REPACK`, after the commit, one table at a time.** The purge deletes in one transaction as before. When it has committed,
   `checkpointWal(app, kind)` (`readings/purge.ts`, the one place the four purge paths end in) calls `rewriteAfterPurge(app.db, PURGE_TABLES[kind])`
   (`db/purge-rewrite.ts`). On SQLite `checkpointWal` is the checkpoint it was, with the line it logged, byte for byte (tested for each kind).
   - **Not `VACUUM (FULL)`:** deprecated in 19, defined as `REPACK` without `USING INDEX`; the same measured result (facts 5.4).
   - **Not `REPACK (CONCURRENTLY)`:** "not MVCC-safe", it spools every concurrent change in plaintext temp files, needs a logical replication
     slot, a primary key, and cannot run in a transaction block (facts 5.4).
   - Measured (facts 5.2, and our byte tests): after a plain `REPACK` with no older snapshot, no file of the touched table holds the text (heap,
     TOAST, btree, GIN: 0), and the old files are unlinked. **Unlinking is not wiping** (decision 9). The byte tests
     (`purge-rewrite.test.ts`, `purge-wired.test.ts`, opt-in: `SESHATLAS_TEST_PURGE_CONTAINER`) search every file of the database directory for
     a marker through the real routes: a reading with the marker in its question, notes, tag, an edit reason, an interpretation and a follow-up
     is in 10 relations before its purge (`readings`, `readings_search`, `revisions`, `interpretations`, `followups`, `tags`, `reading_tags` and
     three of their indexes) and in 3 trigram keys of the GIN index; after the purge, in no file and no key. The same for an account deleted with a
     reading and a person (14 relations before, none after). The write-ahead log still holds the text in both (1 segment): decision 9.
2. **The tables are listed per kind in one file, with a test that fails when the list is wrong.** `db/purge-tables.ts`: `reading` 14 tables,
   `entity` 20, `person` 41 (every table but `packs` and `instance_settings`, which hold nothing of a person), `case` 2; the search tables
   (`readings_search`, `entities_search`) are in the lists because they hold the folded text of a reading and of an entity, with a trigram index.
   The order is the order of the rewrites: the most text first, so a rewrite that is cut short has done the most. A table name that is not
   in the lists is never put into a statement (`rewriteAfterPurge` refuses it before any SQL). The drift test (`purge-tables.test.ts`) knows
   every table of the schema and fails, saying what to do, when: a table is in no list and not in `NOT_REWRITTEN`; a table that the foreign keys
   of a purge root reach is missing from that kind; a reference without a foreign key (`owner_id`, `entity_id`, the ids of an export record) is
   missing from the kinds of the records it names; a purge file deletes from or updates a table its lists do not name; on PostgreSQL, the
   lists differ from the tables of the migrated database. Mutation-checked (notes).
   The scan reads six files and misses a writer that lives elsewhere (the helpers `reindexReading`, `reindexEntity` and `dropEntityIndex`, the
   search index) or is added later (review R5, S3). A second test, on PostgreSQL (`purge-wired.test.ts`, "every table a purge writes is in the
   list of its kind"), runs each kind of purge against a fixture that reaches those helpers (an entity that is named in a reading, a card note,
   another entry, a story and a link note, and has an alias, a story, a link, a consent record and a case with a saved version; the scrub on) with a
   trigger on every table that records each UPDATE, DELETE and TRUNCATE, cascades included, and asserts that every table written is in the kind's
   list. It fails for a writer the scan cannot read (a table name that is built, not written), which the scan lets through. Triggers rather than
   `pg_stat_user_tables`, which was the first idea: each backend of the pool flushes its counts lazily, so there is no moment at which a read is
   certain to see them. What the fixture does not reach (a photo, a client report, an export record) is not detected.
3. **One table, one transaction, `lock_timeout` 2 s.** Each `REPACK` runs inside its own `db.tx` that first does
   `set_config('lock_timeout', ..., true)`: the facade gives a statement a connection of its own only through a transaction, and a session
   `SET` cannot be pinned on a pool. This **deviates from the brief** ("outside a transaction block"): the PostgreSQL 19 documentation
   refuses only the no-table form, `ANALYZE`, `CONCURRENTLY` and partitioned tables inside a block, and a single-table `REPACK` in a block
   was run on 19.0; its old files are unlinked at that `COMMIT`. The wait is the smaller of 2 s and the operator's own `lock_timeout`.
   Why 2 s: the facade runs one statement at a time per process, so while `REPACK` waits for a lock every request of this server waits too
   (SQLite's checkpoint waits 100 ms for the same reason). 2 s outlasts a statement of an operator's `psql` or `seshatctl`; a reader that holds
   the table longer (an export) is what the retries are for. An attempt stops at the first table it cannot lock, so it waits once, never once
   per table.
4. **Costs, and who waits.** `REPACK` holds `ACCESS EXCLUSIVE` on the table for its run: every request of this server waits (decision 3), and
   any other session that touches the table. Free disk space of the largest table plus its indexes is needed, one table at a time (the old
   files are unlinked at each commit, so it is not the sum). Every touched table is rewritten whole whatever was deleted, so the WAL is
   about the size of the data: **measured** on the perf diary (10 000 readings, 100 000 placements, 114 MB in the tables; PostgreSQL 19.0 in
   a container on a Mac, `fsync` on, `shared_buffers` 160 MB, three runs, other work on the machine): the 14 tables of a reading purge took
   529, 552 and 565 ms and wrote 96.0 MB of WAL; all 41 tables of an account purge 512, 562 and 584 ms and 96.4 MB; one reading purged
   through `POST /api/readings/:id/purge`, the whole request, took 533, 540 and 554 ms. By table: `readings_search` 250 to 293 ms (17.5 MB of
   WAL), `placements` 108 to 127 ms (31.4 MB), `context_snapshots` 38 to 52 ms (25.8 MB), `revisions` up to 26 ms (10.8 MB), `readings` about
   20 ms (6.4 MB); every other table 20 ms or less.
   Every other request of the server waits for those half a second. The measurement is repeatable:
   `SESHATLAS_PERF=1 ... vitest run --config vitest.pg.config.ts src/db/purge-measure.test.ts` (`SESHATLAS_PERF_READINGS` sets the size).
   - **The cost is per instance, not per diary** (review R5, S1). The tables are shared by every account of the server (up to `MAX_USERS`), and
     a rewrite copies a whole table whatever was deleted from it: purging one reading of one person rewrites the readings of everybody. The
     perf diary is one account of 10 000 readings. **Derived, not measured** (linear in the size of the tables, as the facts' one 854 MB table was:
     1406 MB of WAL): an instance of 100 000 readings (ten people with 10 000 each) takes about 5.5 s and writes about 1 GB of WAL for **every
     single-reading purge**, and an account deletion, which rewrites 41 tables, takes about the same.
   - **The longest stall** is about the size of `readings_search`: 2.5 to 2.9 s at that size. It holds `ACCESS EXCLUSIVE` on that table, so
     every request of this server waits (the gate) and so does any other session that touches it. Each table is its own transaction, so the gate
     is free between tables (reasoned from the gate's FIFO order, not measured).
   - **With WAL archiving, or a replication slot that lags,** each purge adds about the size of the instance's tables to the archive or to what
     the slot keeps (see also the full-volume risk in decision 6).
   - **Not built:** skipping a table in which the purge changed no row. It would need to know which tables a purge changed, which neither the
     facade nor the statistics tell at a moment one can rely on (the statistics are flushed lazily, as the S3 test found). The cost above is what
     a purge pays; a larger instance pays more. The text for `docs/POSTGRES.md` says so (the notes).
5. **An older snapshot defeats a rewrite, so it is looked for first.** A session whose snapshot began before the purge committed still
   sees the deleted rows, and `REPACK` copies them into the new file ("3 of 3 copies stayed", facts 5.2; our byte test shows the same through
   the module). Before it rewrites anything the module reads the horizon: `pg_stat_activity.backend_xmin` and `backend_xid` (visible to every role,
   no privilege needed), `pg_prepared_xacts`, `pg_replication_slots.xmin`, each compared with the next transaction id at the moment of the
   call (`pg_snapshot_xmax(pg_current_snapshot())`, read right after the commit). A holder is a session of this database, or one with no
   database (a standby's walsender with feedback), other than the one asking; a session in another database does not hold these rows back
   (tested). If there is one, **nothing is rewritten** (that would stop the server for nothing), `done` is false with the reason `snapshot`,
   and the retries of decision 6 take over.
   - **No session is skipped for its name** (corrected after review R5, B1: the first version skipped the ones with no user name, "the
     background workers have none", and that is false). An autovacuum worker has no user name and, while it runs an `ANALYZE`, holds a
     snapshot: with one running, a `REPACK` copied the deleted rows (3 line pointers in the new file, 1 without the worker; the reviewer saw the
     marker 3 times in the file), and the check said nothing. An unprivileged login sees that worker's `backend_xmin`, with the user name and
     `backend_type` empty, so the name cannot narrow the check either. A process with no horizon has no `backend_xmin` and no `backend_xid` and
     drops out by itself.
   - **The price, accepted:** a lazy autovacuum `VACUUM` (which `REPACK` ignores: measured, 1 line pointer during one) shows a `backend_xmin` too
     and is counted, so a rewrite that meets one is held back for nothing. The retries (1, 3 and 10 s) absorb a short one; a `VACUUM` of a
     large table, which can run for minutes under the default cost delay, can outlast the 14 s, and then the rewrite is owed until the next deletion
     (decision 8) and the log says so (decision 6).
   - Tested (`purge-rewrite.test.ts`): with `pg_stat_activity` shadowed, for the pool of the test only, by a view that adds a process with no user
     name and an old horizon (any server), and with a real worker: a table whose `autovacuum_analyze_*` and cost settings keep one analysing,
     on a server with `autovacuum_naptime` of 2 s or less (a container of its own; it skips elsewhere). Both fail when the filter is put back.
   - **Reliability:** every session whose snapshot predates the purge's commit has a horizon below the
     bound, so none is missed (tested for `REPEATABLE READ`, and for a snapshot of another role: the view needs no privilege). The bound is read
     at the call, a few milliseconds after the commit, so the check errs on the safe side: a session that took its snapshot between the commit
     and the call is flagged when another transaction finished in between (tested only for the case where none did, which is not flagged), and
     the tables are held back until it ends. The check cannot tell what a snapshot reads either, so an export that never touches the purged rows
     holds the rewrite back too; that is also what `REPACK` does, which copies a deleted row whenever any session's horizon is that old, whatever
     the session reads.
   - **The other holders are exercised** (review R6, `review-t4-R6.md` "Checked and sound" item 1, on a container of its own with prepared
     transactions and a streaming standby; the measure was `REPACK` and `heap_page_items`). `holders()` reads exactly these columns:
     `pg_stat_activity.backend_xmin` and `backend_xid` for this database and for no database (the walsender), `pg_prepared_xacts.transaction`
     for this database, and `pg_replication_slots.xmin`. A **prepared transaction** is counted through `pg_prepared_xacts` (also by an
     unprivileged role); a `REPACK` run by hand meanwhile left 3 line pointers in the new file, and 1 after `COMMIT PREPARED`. A **standby with
     `hot_standby_feedback` and no slot** is counted through the walsender's own row (`datname` NULL, `backend_xmin` below the bound; 3 line
     pointers). **The same standby through a physical slot** is counted through the slot's `xmin` (the walsender's `backend_xmin` is NULL then;
     the 2 deleted rows were kept). A logical slot holds only `catalog_xmin`, which does not matter for the tables of the diary, and is not
     read. The prepared transaction is also a test of ours (`purge-rewrite.test.ts`: a container of its own with
     `max_prepared_transactions` above 0, opt-in through `SESHATLAS_TEST_PURGE_CONTAINER`; it fails when the `pg_prepared_xacts` part of the
     query is removed); the standby and the slot are the reviewer's run only, because a test would need a second server.
6. **The purge has committed, so a failed rewrite is a warning, never an error of the purge.** `rewriteAfterPurge` does not throw for the
   database's own failures: it answers `{ done: true }`, or `{ done: false, reason, code? }` with the reason `snapshot`, `lock` (SQLSTATE
   55P03, the wait ran out), `privilege` (42501), `timeout` (57014), `disk` (53100) or `error`, and the SQLSTATE (`reasonOf` maps one to the
   other and nothing else: a message could carry a value). A closed database or a misuse (`IN_TX`: it refuses to run inside a
   transaction, tested) still throws. `checkpointWal` logs one fixed line per reason (`REWRITE_HELD`) with the code and nothing else: no table,
   no value, nothing a person wrote (tested). The request answers success either way (tested through the route with a lock held and with an
   older snapshot open). A held back (`snapshot`), locked (`lock`) or otherwise failed (`error`) rewrite is tried again after 1 s, 3 s and 10 s (the schedule of SQLite's checkpoint),
   from timers that do not keep the process alive, one chain per database, and by the next purge, which also rewrites what an earlier one still owes;
   the chain ends when it succeeds, when the schedule does, or at its next wake-up after the database closed. `seshatctl` exits right after a
   purge, so `closeDataDir` waits for the chain (`rewriteSettled`: the 14 s of the schedule and the time of its attempts).
   - **Three reasons start no chain** (review R5, S2; `retryHelps`): a login without `MAINTAIN` (`privilege`), a time limit of the database
     that stops the statement (`timeout`, 57014: the operator's `statement_timeout`, or a cancel) and a full disk (`disk`, 53100). Waiting changes
     none of them, and a retry costs what the attempt cost. Before this, 57014 and 53100 were `error` and were retried in full: an operator's
     `statement_timeout` shorter than the largest table's `REPACK` stops every attempt after the limit, and each of them holds the whole server
     (decision 3) for that long, 1 + 3 attempts per purge, none finishing; on a full disk each retry wrote the table's WAL again before it
     failed. Now the attempt that fails this way is the caller's one warning, a chain that was already running (it began with a `snapshot` or a
     `lock`) ends at such a result with the fixed line of that reason instead of "gave up", and the tables stay owed for the next purge. Each line
     names the setting (`statement_timeout`) or the space and points to `docs/POSTGRES.md`; none carries a table or a value. Since review R6
     (S1) the lines of every reason but `snapshot` say "purged text (of this purge or of an earlier one) is still in the files of at least one
     table": the purge that logs one may have rewritten all of its own tables before an older debt (tried last) failed, and the stuck table may
     belong to an older purge (next bullet). `snapshot` returns before any table is touched, so its sentence stays.
   - **A table that cannot be rewritten does not hold up the others** (review R6, S1; `attempt`). `attempt` used to walk the owed tables in
     `PURGE_TABLES.person` order, which starts with `readings_search`, and to end at the first failure. With a table that retrying does not
     help (a time limit shorter than its `REPACK`, no `MAINTAIN` on it, a full disk) every later purge, of any kind, stalled the server for the
     limit and rewrote none of its own tables, not even a case purge's two small ones, for as long as the setting stayed (the reviewer ran it:
     a pool with `statement_timeout=300`, another session holding `ACCESS SHARE` on `readings_search`). Now:
     1. The tables of the newest call come first, the older debt after them, each group in `person` order (a stable sort by the number of the
        call that last owed the table). What a person has just asked to be gone is rewritten before a debt that may be stuck.
     2. A failure for which `retryHelps` is false (`privilege`, `timeout`, `disk`) leaves that table owed and the attempt **goes on** with the
        others. Each table is tried once in an attempt: the stuck one is not tried again in it.
     3. A failure that waiting can end (`snapshot`, `lock`, `error`) stops the attempt at once, as before: the next try is soon.
     4. The answer is the first failure of the kind in 2, if there was one, **even when the attempt ended on a failure of the kind in 3**. So
        no retry chain starts then: each retry would meet the stuck table and pay its limit again. The table that failed in 3 stays owed for the
        next purge, like the stuck one. (Reasoned and tested through a renamed table that fails with 42P01 after a table the limit stopped.)
     5. **The price:** the stuck table is tried at the end of every purge that owes it, so a time limit stalls the server for the limit, once
        per table it stops, on every purge, for as long as the setting stays. Only the largest table is expected to exceed a limit that a
        deployment chose to be short, so it is one limit in practice; a limit that stops several tables costs one limit for each. A missing
        privilege fails at once and costs nothing.
     Tested (`purge-rewrite.test.ts`, three tests, each red on the old code or with its part removed): after a reading purge ended with 57014
     on `readings_search`, the reading's other tables have new files and `readings_search` has not; a case purge then rewrites its own two tables
     while the debt stays owed, in one limit of waiting, not more; with a lock held on the old debt the newer call's tables are rewritten
     before it; and a 42P01 after a stuck table answers with the limit and starts no chain.
   - **A full volume of the write-ahead log stops the whole database.** A rewrite writes about the size of the touched tables to the WAL
     (decision 4). The file of a relation that cannot grow is an ordinary error (`disk`, 53100: the transaction rolls back and the new files are
     removed), but when the file system that holds `pg_wal` fills up PostgreSQL does a PANIC shutdown: "No committed transactions will be lost, but
     the database will remain offline until you free some space" (PostgreSQL documentation, "Setting Up WAL Archiving"). A purge can bring that
     about on a small WAL volume, and more easily when WAL archiving fails or a replication slot lags, because those keep the segments that the
     rewrites add. The module cannot see the free space of a disk from SQL, so it does not check it; the operator keeps headroom of about the size
     of the instance's tables on that volume. That is the reason a full disk gets no retry of the table that failed. The attempt in which it
     failed goes on with the other tables (previous bullet), each of which needs only the space of its own files and is tried once; the next
     try of the table that failed is the next purge. This goes into `docs/POSTGRES.md`.
7. **The database login needs `MAINTAIN` on the tables.** The documentation: "To repack a table, one must have the `MAINTAIN` privilege on
   the table" (the owner has it). A login with `SELECT, INSERT, UPDATE, DELETE` only gets 42501 (tested, with the same login after
   `GRANT MAINTAIN`: done). The runtime role of the bundled deployment had none (ADR-0153 decision 8 as first accepted), so every rewrite there failed with 42501
   while the purge answered success: this track found it, and the roles track fixed it (`deploy/postgres-init/roles.sql` grants `MAINTAIN` on
   the tables and as a default privilege; [ADR-0153](0153-tls-modes-and-roles.md) decision 8 amended; commit 347bc0c5). The warning for a login that still lacks it
   says what to grant and points to `docs/POSTGRES.md` (the Roles section). `MAINTAIN` also allows
   `VACUUM`, `ANALYZE`, `CLUSTER`, `REINDEX` and `LOCK TABLE` on the table; it allows no schema change and reads no row *(amended 2026-12-12, review R4 S4: it does let the role run `CLUSTER <table> USING <index>`, which sets the clustered-index flag that `pg_dump --schema-only` prints as `ALTER TABLE ... CLUSTER ON ...`; no column, constraint or index changes. ADR-0153 and `docs/POSTGRES.md` say so)*. A boot check can ask
   for the tables the login may not rewrite (the query is in the notes and in `purge-rewrite.test.ts`).
8. **What a restart forgets.** The tables a purge still owes are kept in memory. A held back rewrite whose retries ran out, or a server that
   stops meanwhile, leaves the text in the table files until the next purge in a running process rewrites every table that is still owed;
   nothing persists the debt. Open (see below).
9. **What is not erased.** The first five items are the dialog's lines (`settings.purge.pg.kept.*`, apps/web `i18n/en/settings.ts`), in its
   words (the planner statistics line was added in commit `d69ba079`); the mirror and memory, at the end, are not in the dialog:
   - "The write-ahead log, which keeps a copy of every change until PostgreSQL removes or overwrites its segments. There is no time limit for
     that." Measured after a rewrite: the marker was in 1 WAL segment (facts 5.3: it ages out only when later traffic overwrites it).
   - "Replicas, log archives, base backups and dumps of the database, and the backups (until newer ones replace them) and database exports that
     Seshatlas has written or is still writing." (Corrected after review R5, N2, and after R6 B1: only the archives in `<data>/backups` rotate, nothing
     replaces a `db export` folder or a kept `migrate --via` dump: a `seshatctl backup` or `db export` in another process that began
     before the purge keeps the text when it finishes after it, and holds the rewrite back meanwhile. A backup made inside the server holds the
     gate and cannot overlap a purge.)
   - "The database server’s own log and the application’s logs." (Seshatlas logs carry no value, tested; the server's log can carry an
     error `DETAIL`, facts 6.4.)
   - "The disk itself: a deleted file is not wiped from the storage medium."
   - **The planner statistics** (the dialog's fifth line). `ANALYZE` (autovacuum runs it after about 50 changes to a table) stores in `pg_statistic` a
     sample of each column: up to 100 common values and up to 101 histogram bounds, real values, those under about 1 kB (a name, a tag, a short
     question; the long texts are skipped). A rewrite does not touch a catalog. Measured (byte test, `ANALYZE tags` before the purge): after the
     rewrite the only file of the database that still holds the text is `pg_statistic`'s. Running `ANALYZE` on the touched tables right after the
     `REPACK` **does not remove it from the file**: it replaces the live statistics (the planner and `pg_stats` no longer show the value) but the
     replaced row stays in the catalog's file as a dead row version, still found after two analyses and a checkpoint (measured with a sample of
     3 values and of 60). A plain `VACUUM pg_statistic` by a superuser cleared the 3 and left all 60 copies (a vacuum frees the space of a dead
     row without overwriting it: facts 5.2); what removes it is a rewrite of the catalog, `REPACK pg_statistic`, by a superuser after the
     `ANALYZE` (new file, 0 copies; measured in a scratch database). The login of the application cannot do it, and should not. What prevents it is
     `ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 0` on the free-text columns (no sample is ever made: measured, no copy anywhere), which costs
     the planner its estimates for those columns. The dialog's line (key `settings.purge.pg.kept.stats`, under its lead "The person who runs
     this server decides when they go"): "The database’s query-planner statistics: a small sample of short values from each column (names, tags,
     short questions). The next analysis of the table replaces it, but the replaced copy stays in the catalog’s file until that file is
     rewritten."
   - **The plain-file mirror** (not in the dialog; review R5, N3; the same on both backends). A purge of a reading, an entity or a case does not
     touch `mirror/` (`readings/purge.ts`, `entities/purge.ts` and `rectify/case-trash.ts` have no mirror code): the files of what was purged
     stay in the tree until the next export replaces it whole (`POST /api/mirror/export`, `seshatctl`, the nightly job). Deleting an account
     removes that account's mirror folder (`people/purge.ts`, `removeMirrorOf`). The reading dialog's line "Only a tombstone stays: a note that
     this reading’s id was deleted, so the mirror knows it is gone" is true of the diary and does not say the mirror's files are gone (the
     entity purge's closing message, `entities.purge.doneKept`, does: "Backups, mirror files and exports you made earlier still contain what
     they contained"), so it was left as it is; a mirror line for the PostgreSQL note is the owner's to ask for.
   - **Memory** (not in the dialog; review R5, N4; the same on both backends). The operating system's page cache, shared buffers that were
     freed, and swap keep pages of the unlinked files until the memory is reused; "the disk itself" does not cover them.
   - **When the rewrite waits or does not run** (decisions 5, 6 and 8) the text stays in the files, with no time limit. The dialog is shown
     before the purge and cannot know, so its second sentence is conditional ("Once the rewrite has finished, and no older database session is
     still open, the current files of those tables and their indexes hold no copy of the deleted text": true then, tested). Its first sentence
     ("then rewrites the tables that held them") promised more than the code keeps, and the dialog said nothing of the cases below; review R5
     (B2) found three of them. It now goes on to say them, in `settings.purge.pg.erased`: the rewrite can be delayed or fail; if another
     database session is open it may have to wait and is tried again for a few seconds and at the next deletion on this server; if the server
     may not rewrite the tables or cannot (no free disk space, a time limit set on the database), it is tried again only at the next deletion
     on this server; a restart forgets a rewrite that is still waiting; only the server's log says whether one is (decision 10). The words
     avoid "search index" outside the first sentence (the case dialog has none). The web tests check them in the reading, entity, case and
     account dialogs and in Simplified Chinese.
10. **The answer of the purge does not say whether the rewrite finished.** Only the server's log does. A way for the person or the
    administrator to see "a rewrite is still owed" (a count on `GET /api/settings/storage`) is not built.

## Consequences and open items
- **Open, owner:** the planner statistics (decision 9; the dialog says so since `d69ba079`): accept them, or a migration that sets `STATISTICS 0` on the
  free-text columns (no copy, worse plans on those columns), or a superuser's `ANALYZE` of the touched tables and `REPACK pg_statistic` as an operator step. Running `ANALYZE` on the touched tables
  right after each rewrite would end the *live* exposure at once (through `pg_stats`, which any role that may read the table can read, and
  through the planner) and costs one sample read per table; it does not touch the bytes (decision 9), so it is not built.
- **Open:** a rewrite owed at a restart is forgotten (decision 8). The module already rewrites any list: a boot step or `seshatctl db`
  command that runs `rewriteAfterPurge(db, PURGE_TABLES.person)` would close it; it needs a record that a purge happened (an audit row
  exists: `reading.purge` and the others) or just runs after every start.
- **Open:** the duration on an instance larger than 10 000 readings is derived, not measured (decision 4: per instance, 5.5 s and 1 GB of WAL per
  purge at 100 000); the half second is on one machine.
- The operator's `statement_timeout` applies to `REPACK`: a rewrite that exceeds it fails with 57014 (reason `timeout`, no retries; decision
  6) and has held the server for as long as the limit, once per table it stops in every purge that reaches that table (decision 6, review R6 S1: the
  purge's other tables are still rewritten). Tested with the limit set for the pool of the test (a connection option,
  so no role is made): the rewrite waits for a lock that is held and the limit ends the wait, first as the first attempt and then as the retry
  of a chain, which ends with the warning of its reason (`purge-rewrite.test.ts`). Not tested: a limit that stops a rewrite in the middle of
  the copy (the same code path, a longer stall).
- A rewrite that fails halfway (disk full, 53100) rolls back and leaves the old files: the text stays (reason `disk`, no retries). Not run with
  a full disk (one cannot be made on the shared container): the mapping of the SQLSTATE and the no-retry rule are tested as functions
  (`reasonOf`, `retryHelps`), and the chain's ending by the same code path as the time limit.
- **Not checked by a test of ours:** a replication slot and a standby with feedback as holders of an old snapshot (decision 5: the reviewer ran
  them, review R6; a test needs a second server); **not checked at all:** a table
  with an invalid index (`REPACK` refuses it: reason `error`); a managed service's behaviour of `MAINTAIN` and `REPACK`; a second process:
  `seshatctl` takes no one-server lock (ADR-0148) and may purge beside a running server, then its `REPACK` and the server's statements wait for
  each other at the database (the lock and snapshot paths are tested with sessions of their own, not with a second process); a byte search
  of the files for an entity purge, a case purge, and the `scrub` options (those are proven by the lists and by the new files of every
  listed table, not by bytes).

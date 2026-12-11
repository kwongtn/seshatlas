# Review T4-R6: the fixes of reviews R1 to R5

Reviewer R6 (Opus 5.5, read-only), 2026-12-12. Committed state of `m11-t4` up to `adcf9de7` (the fix commits after `4c8b26c1`; HEAD
`eeab12c0` touches only `scripts/differential-smoke.mjs`).
- Throwaway tests, deleted: `zz-r6-dbtool`, `zz-r6-order`. They ran on the shared container, prefix `m11r6_`, one worker; 0 such
  databases are left (checked with `psql "$U"`).
- My own container: `seshatlas-m11-r6`, postgres:19, 127.0.0.1:55466, `autovacuum_naptime=1`, `max_prepared_transactions=10`, with a
  streaming standby inside it. It is removed.
- Collector: the roles job evidence (item 4) comes from a collector I directed. Its raw outputs are in the scratchpad,
  `r6-roles/c1-*` to `c9-*`.

Counts: 2 blockers (both under the brief's rule on claims in a dialog or doc; low impact, copy only), 2 should-fix, 3 nits.

## Blockers (rule: "a claim in a dialog or doc that the code does not make true"; low impact, copy-only fix)
**B1. The purge dialog says database exports are replaced by newer backups.** Introduced by `40ea526a` (the R5 N2 fix).
- Where: `kept.copies` in `apps/web/src/lib/i18n/en/settings.ts:279`, `zh-CN/settings.ts:261`, `zh-TW/settings.ts:247`.
- zh-CN and zh-TW: 「已经写出或仍在写出的备份和数据库导出（直到被更新的备份替换）」. This literally says the exports are replaced by newer backups.
- en: "(until newer ones replace them)". This reads the same way.
- What the code does: nothing rotates a `seshatctl db export` folder or a kept `migrate --via` dump. Only the archives in
  `<data>/backups` rotate (`backup_keep`, `settings/store.ts:105`).
- How I know: reasoned from the code and the strings.
- Fix: close the parenthesis after "backups" ("the backups (until newer ones replace them) and the database exports Seshatlas has
  written or is still writing"), in all three languages.

**B2. "PUBLIC keeps CONNECT and TEMPORARY on `postgres` and `template1`" is false for `template1`.** Introduced by the R4 B3 fix.
- Where: `deploy/postgres-init/roles.sql:8`, `docs/POSTGRES.md:150`, and `docs/adr/0153-tls-modes-and-roles.md:61-62` ("can ...
  make temporary tables there").
- What PostgreSQL does: `template1`'s ACL is `{=c/...}`. Ran: `pg_database` on a fresh postgres:19 printed
  `template1|{=c/seshatlas,seshatlas=CTc/seshatlas}`. As `seshatlas_app` after the job, `CREATE TEMP TABLE` in `template1` was refused
  (42501), and in `postgres` it was allowed (collector).
- Impact: the claim overstates the app's reach.
- Fix: "CONNECT on both, TEMPORARY on `postgres` only".

## Should-fix
**S1. A table that a time limit stopped blocks every later purge: each one stalls the server for the limit and rewrites none of its
own tables.** This is the answer to focus question 2.
- Where: `db/purge-rewrite.ts:209-217`. `attempt` walks the owed tables in `PURGE_TABLES.person` order, which starts with
  `readings_search` (`purge-tables.ts:71`), and returns at the first failure. The owed tables stay (`:295`).
- Ran (`zz-r6-order`, PostgreSQL):
  - Setup: a pool with `-c statement_timeout=300`, and another session holding `LOCK readings_search IN ACCESS SHARE`.
  - A reading purge: `{"done":false,"reason":"timeout","code":"57014"}`.
  - Then a case purge: the same result after 310 ms, and `rectification_cases` and `rectification_case_revisions` were not rewritten.
  - After the lock was released: `done`, and the case tables were rewritten.
- With a real `statement_timeout` shorter than the `REPACK` of `readings_search`, the same happens to every purge of every kind, for
  as long as the setting stays:
  - each purge holds the gate for the whole limit (ADR-0157 decision 3);
  - each purge rewrites nothing, not even a case purge's two small tables.
- e83145a5 is right that a retry would not help. The stop at the first failure and the debt that is merged with later purges were
  already there before it.
- Fix: on a reason for which `retryHelps` is false, skip that table and go on with the others (or rewrite the call's own tables before
  the older debt). Say this in ADR-0157 decision 6.

**S2. The second half of R4 B2 is not fixed, only documented** (ADR-0155 "Not done", `t4-H2.md`). Reasoned only.
- OAuth: the code claim commits on its own (`oauth/store.ts:406`). An outage at the token transaction (`:456`) then answers
  `temporarily_unavailable` with Retry-After (`oauth/routes.ts:246-249`). The client's retry finds the code claimed, revokes the grant
  and records a false `oauth.code_reuse`.
- MCP, the same shape: the tool's transaction commits, and an outage in `recordDisclosure`, `recordScopeUse` or `recordCall` gets a
  retryable answer. A second `add_interpretation` then saves a second pending interpretation.
- Fix: after a successful claim, answer a retryable failure with `invalid_grant` ("authorize again"), without Retry-After. Move the MCP
  records into the tool's transaction.

## Nits
- N1. ADR-0157 decision 5 (`:110`, "Not exercised ... (the code reads the same horizon columns)") and `POSTGRES.md:530-531`
  ("read from the same columns and were not exercised") are out of date. All three are exercised now (see item 1 below). They are
  read from `pg_prepared_xacts.transaction`, `pg_replication_slots.xmin` and the walsender's `backend_xmin` (`datname` NULL), not the same columns.
- N2. One snapshot for a whole `db export`, `migrate` or `backup` (`0e2d7f01`) also stops autovacuum from removing dead rows for that
  long. POSTGRES.md "Purge" says it holds back a rewrite. "Moving a diary" and "Backups" do not mention the vacuum cost.
- N3. Nothing at boot reads `_seshatlas_migrate`. A person who ignores the MISMATCH of a run like the one in item 3 can still start a
  server on that target, which holds the purged row. In a new folder no marker stops it either. Fix: say so in the MISMATCH line, or
  refuse a boot while the progress row is not `done`.

## Checked and sound
1. **Holders (d61a24a5).** Ran in my own container, with `REPACK` and `heap_page_items` as the measure of whether the deleted rows
   were copied:

   | Holder | What the query counted | `REPACK` meanwhile |
   |---|---|---|
   | Prepared transaction | `pg_prepared_xacts` 1 (also as an unprivileged role) | 3 line pointers; 1 after `COMMIT PREPARED` |
   | Standby with `hot_standby_feedback`, no slot | the walsender row (`datname` NULL, `backend_xmin` 691 < bound 692) | 3 |
   | Same standby through a physical slot | the slot (`xmin` 694; walsender `backend_xmin` NULL) | the 2 deleted rows kept |

   - Autovacuum ANALYZE: H5's two B1 tests passed on that container (2 passed). The REPEATABLE READ holder test passed on the
     shared container.
   - A logical slot holds only `catalog_xmin`, which does not matter for user tables.
   - No starvation by a chain of vacuums: a VACUUM that starts after the call has `xmin` ≥ bound and is not counted. One long VACUUM
     holds back every rewrite while it runs. ADR-0157 decision 5 says so, and the ADR matches the code.
2. **Copy and no-retry (40ea526a, e83145a5).**
   - The `erased` lines are true in all three languages: 1, 3 and 10 s is "a few seconds"; privilege, timeout and disk wait for the
     next purge; a restart forgets; only the log says so.
   - `retryHelps` is false for 42501, 57014 and 53100, and a chain that is running ends at them.
   - Nothing of the app makes a 57014: there is no app `statement_timeout`, and `txFailMs` is set from the environment, by tests only.
3. **The move tool (b8cc11f8, 0e2d7f01).** Ran `zz-r6-dbtool`:
   - Setup: a partial load from dump D1, then a row purged in the source, then `migrate --via D2 --resume` (D2 a new folder).
   - Result: `ok:false`, `context_snapshots 2 3 MISMATCH`, no `next:`. A second run (D2 now equal to the source) was also `ok:false`,
     and `db verify` was false.
   - The author's tests cover a stale dump refused in both directions, and a purge during the run. The reverse direction uses the
     same `verifyAgainstSource` (reasoned).
   - `db import` of an older dump brings purged rows back by design: it is a restore, and the dialog's "dumps" line covers it.
   - `inSnapshot` wraps the export, the reuse check, the verify against the source and `db verify`.
4. **Roles job (ec43bcdc, 6f87f729), from the collector, as compose runs it, with sentinel passwords.**
   - No sentinel was found in: the job output, the server log, `docker logs`, `docker top` of both containers, `/proc/*/cmdline`,
     `pg_stat_activity` (query empty, `state=disabled`), `docker inspect`, `compose config`, the data files and the WAL. The same held
     after a lock wait, a lock timeout, a SIGKILL, and a server set to `log_statement=all` with debug output.
   - A control `ALTER ROLE ... PASSWORD` in a plain session leaked 2 times under the same wait. The mechanism is real; the job's
     `SET`s stop it.
   - The admin password is in the job's `/proc/1/environ` only, as documented.
   - Second and third runs exited 0, with an identical ACL diff. A password change and CRLF files both work.
   - The app role's rights match the POSTGRES.md row, except B2. A concurrent `ALTER ROLE` on the owner that commits makes the job
     exit 3; nothing leaks then.
5. **Outcome unknown (96575fa0, 97840ed5, d7572fcb, 05aa4f1a).**
   - Every root statement goes through `alone`.
   - A failed `pool.connect()` is outside the `try`, so a refused connection or a full pool stays `unavailable` (the LOST regex).
   - Grep for SELECTs with side effects finds only seshatctl's `setval` (idempotent), and `set_config` and advisory locks inside
     transactions or on clients of their own. No root read starts with WITH or `(`.
   - The code that retries: `waitForPg` retries only idempotent boot steps. The web client has no automatic retry.
   - The throttle: only a link that `openLink` found good reaches `succeed`. A wrong token still counts.
6. **Search (f8c8aacd, ddbde11c).**
   - A text that folds to nothing gives `[]` for both tags and cards.
   - The `LIMIT` is in the same statement as `WHERE filterConditions(userId)` and the FTS join, and comes after them. The order is
     total (by `id` last).
   - The offset cursor walks a deterministic set, and `next_cursor` is null at the last reading.
   - ADR-0150 decision 12 matches the code.
7. **Input rule (92b33555, 19d81037, ae28fc99, 85e7e53a, 69c172fe, f0313b3a).**
   - Cursors: the 6 decoders and the readings one refuse a NUL with the existing 400. The MCP search cursor is sealed.
   - Ran in node: `wellFormed` leaves valid text unchanged: ZWJ emoji, flags, astral CJK, combining marks, U+FFFD, U+FEFF,
     noncharacters, U+10FFFF.
   - Checksums: `packChecksum` is taken over the raw files, the glyph `sha256` over the zip, and the transfer photos over their bytes.
     None is recomputed after cleaning.
- Focused runs, one worker:
  - PostgreSQL: 10 files (tag-fold, relevance-cap, cursor-nul, list-cursor, the 4 importer input-rule files, commit-lost,
    purge-rewrite), 64 passed, 7 skipped.
  - SQLite: the 8 portable files, 35 passed, 4 skipped.

## Not checked
- A full disk (53100).
- A managed PostgreSQL.
- The app container on the roles job: its migrations and its start-up grant check.
- A capture of the job's cleartext link.
- The reverse direction of the run in item 3.
- The OAuth and MCP residual (S2): not run.
- Real clients' retries.
- The web and e2e tests of the copy (read only).
- The full suite.

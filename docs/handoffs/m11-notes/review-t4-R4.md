# Review T4-R4: the facade, locks, COMMIT outcome, boot, TLS and roles (H2, H1a, H1b)

Reviewer R4 (Opus 5.5, read-only), 2026-12-11. Committed state of `m11-t4` at `274aae1a` (`git show HEAD:<path>`); HEAD moved to
`569408b6` while I wrote, and those commits touch none of the paths below. Proofs: throwaway tests `zz-r4-*` on the shared container
(prefix `m11r4_`, one worker) and my own container `seshatlas-m11-r4` (postgres:19, 127.0.0.1:55464); all deleted, no `m11r4_` database left.

## Blockers

**B1. The roles job puts both role passwords in the process list, and PostgreSQL's default logging writes them to the server log.**
`deploy/postgres-init/apply-roles.sh:18-20` passes them as `psql -v owner_password=... -v app_password=...`; `roles.sql:43-44` sends them in
cleartext `ALTER ROLE ... PASSWORD`. Ran (own container, sentinel secret files, the job run as compose runs it): with a second session holding
the role row (`BEGIN; ALTER ROLE seshatlas_owner CONNECTION LIMIT 5`), `docker top` showed the job's real psql with both `-v ...password=<sentinel>`
(1 line each). The server log, at PostgreSQL 19 defaults (`log_statement=none`, `log_lock_waits=on`, `log_min_error_statement=error`), then held
the owner password 3 times: `LOG: still waiting for ShareLock ... after 1005 ms`, `LOG: acquired ShareLock`, and an `ERROR: canceling statement
due to lock timeout`, each followed by `STATEMENT: ALTER ROLE "seshatlas_owner" ... PASSWORD '<sentinel>'`. Any error of that statement does the
same (for example a managed service's permission refusal). So the advice "keep `log_statement` at `none`" (`roles.sql:16-17`, `POSTGRES.md:162`,
ADR-0153 limits) is not enough, and `POSTGRES.md:51` ("none in a log line") is false.
Fix: read the files inside psql (``\set owner_password `cat ...` ``), and start `roles.sql` with `SET log_min_error_statement = panic; SET
log_lock_waits = off;` (the job is a superuser), or send a SCRAM verifier instead of the password.

**B2. A write outside a transaction whose reply is lost is answered "try again in a moment", although it was saved: the retry saves it twice.**
Root statements autocommit; `db/pg.ts:74-82` maps the lost connection to `unavailable`, so the request gets `503 SERVICE_UNAVAILABLE`,
`Retry-After: 5`. Ran (`zz-r4-autocommit`, PostgreSQL): `POST /api/interpretations/:id/predictions` (`llm/routes.ts:344`, a root insert), the
pool query executed and then failed `ECONNRESET`: printed `503 5 ... "Try again in a moment."`, rows **1**; the same POST again: `201`, rows **2**.
This is the outcome ADR-0155 made `OUTCOME_UNKNOWN` for, met one level lower (22 direct root writes, plus `audit()`, `recordCall`). It also
falsifies `http/dispatch.ts:78` ("the request wrote all or nothing"), which fails as well for requests that commit twice: the OAuth code claim
(`oauth/store.ts:405-414`, its own statement by design) followed by an outage gets `temporarily_unavailable` with Retry-After, and the retry
burns the claimed code, revokes the grant and records `oauth.code_reuse` (reasoned only, not run).
Fix: in `pg.ts`, a statement run on the pool (no transaction) that is not a read and loses its connection after it was sent becomes
`outcome_unknown`; and correct the comment.

**B3. The app role can reach other databases, which the roles script and the guide say it cannot** (low impact; a claim in a doc).
`roles.sql:7` ("cannot ... create a temporary table ... or touch another database"), `POSTGRES.md:132` ("Cannot: ... temporary tables, ...
other databases"). Ran after the job: `psql -U seshatlas_app -d postgres`: `CREATE TEMP TABLE` + insert succeeded; `-d template1` connected; in
`seshatlas` the temp table is refused (42501), as intended. The job revokes PUBLIC only on the diary database.
Fix: say "its own database" in both places, or add `REVOKE CONNECT, TEMPORARY ON DATABASE postgres, template1 FROM PUBLIC` to the bundled job.

## Should-fix

- **S1. MCP: a tool whose COMMIT is lost answers "Something went wrong on the server."** (`mcp/server.ts:113-118`), then `recordCall` writes
  again. ADR-0155:52 says this "invites no retry"; an agent that gets a generic server error from `add_interpretation` usually calls it again,
  and that is a second pending interpretation. Reasoned only. Fix: in `run()`, `isOutcomeUnknown(e)` fails with the `OUTCOME_UNKNOWN` title.
- **S2. OAuth: the unknown outcome carries the outage's machine-readable code** (`oauth/routes.ts:245`, `temporarily_unavailable`; RFC 6749
  defines it only for the authorization endpoint, meaning "retry later"). A client keys on `error`, not on the description. After a refresh
  rotation whose COMMIT landed (`store.ts:510-559`), a retry with the old token is a replay: the grant is revoked and the owner sees a false
  `oauth.refresh_reuse`. Reasoned only. Fix: `server_error` for the unknown outcome, and say the consequence in ADR-0155.
- **S3. `seshatctl backup verify --restore-to postgres://...` ignores `SESHATLAS_DATABASE_SSL`** (`backup/scratch.ts:56,66,67` open a bare
  `connectionString`): a remote scratch database is reached in plaintext unless the URL carries `sslmode`, against ADR-0153 decision 2. Reasoned
  only; overlaps R3 (its notes list TLS as not checked). Fix: build the login with `clientConfig` and the configured mode.
- **S4. MAINTAIN lets the app change what pg_dump emits as DDL.** Ran as `seshatlas_app` on an owner's table: `CLUSTER r4t USING r4t_pkey`
  succeeded, `indisclustered` became true, and `pg_dump --schema-only` now prints `ALTER TABLE public.r4t CLUSTER ON r4t_pkey;` (the direct
  `ALTER TABLE ... CLUSTER ON` is refused, "must be owner"). ADR-0153:54-55 and `POSTGRES.md:156` say MAINTAIN "changes no schema". No column,
  constraint or index changes. Fix: name CLUSTER and the clustered-index flag in both texts.
- **S5. Stale operator and handoff text.** The compose header (`docker-compose.postgres.yml:23-33, 38-39`) still says nothing that writes the
  search index can be saved and that backup does not cover PostgreSQL ("run pg_dump yourself", pointing at a section that is "Not written yet").
  This is already queued for main. `m11-boot.md:78` says a refused TLS start exits 1; ADR-0153 decision 6 and the code (`boot-pg.ts` `refusal()`)
  make it 78.

## Nits
- N1. `import mirror --as` holds `room` for its whole import transaction (`mirror/import.ts:848`). Meanwhile the server's invite, accept and
  PATCH-enable answer 503 busy after 5 s, and the accept has already counted a throttle failure. ADR-0155 does not say this, and ADR-0149's
  "the wait is bounded" names only `setup` and `users delete`.
- N2. `t4-H2.md:15, 62-65` still calls the OAuth and MCP hunks uncommitted. `2e57eeb5` carries them.

## Checked and sound
1. **Locks.** Ran `zz-r4-roomlock` (PostgreSQL). Another session held each advisory key, and I polled `pg_locks` for the waiter:
   - invite, accept and PATCH `status:'active'` waited on `room`; a quota-only PATCH did not;
   - `bootAccounts` with a nameless account waited on `setup`; without one it did not.

   Every flow that adds an active account or an open invitation found by grep is covered: `insert(users)`, `status:'active'`, `insert(invites)`. Setup and import take `setup`; accept, invite, PATCH-enable, CLI enable and `--as` take `room`. `acceptReset` and `resetAccount` change no status.

   No deadlock: locks are taken first, in `TX_LOCKS` order, before any row lock, and nested lock requests are refused (`IN_TX`). `m11-locks.test.ts` passed. The `lock_timeout` is bounded per name and restored.
2. **COMMIT outcome.** Ran on PostgreSQL: `commit-lost`, `m11-locks`, `m11-audit`, `tls-refusal`, and both `storage-unavailable` files for OAuth and MCP: 6 files, 67 passed.
   - Only `commit()` raises `outcome_unknown`; `isRetryable` excludes it.
   - The facade never retries; only SQLite's checkpoint retries.
   - The scheduler makes one attempt per slot.
   - The CLI prints the DbError's message.
   - Boot retries only steps it can repeat.
   - `ServerLock` is unchanged since `24da079c`; the gap is documented in ADR-0148.
3. **Audit.** All 14 `audit()` sites read:
   - 4 moved into the transaction;
   - 4 were already inside one (`adopt.ts:158,222`, `case-trash.ts:55`, `store.ts:451`);
   - 6 are not database writes.

   `jobs/run.ts:93` now has its `.catch`, which closes H2's finding.
4. **TLS.** Ran `zz-r4-tls` against my container, which has no TLS.
   - A remote host with no setting gets `verify-full`.
   - `require` maps to `{rejectUnauthorized:false}`, `verify-full` to `{...:true}`. Both modes are refused with `StorageGuardError` (exit 78), naming `SESHATLAS_DATABASE_SSL`. There is no plaintext fallback, and the password is in no message or log line.
   - `sslmode` in the URL is refused (`config.ts:205`).
   - Every server-side connection uses `clientConfig`; S3 is the exception.
5. **Roles.** After the job:
   - the app's temporary table in `seshatlas` and its `ALTER TABLE` were refused;
   - default privileges carry MAINTAIN;
   - the job exits non-zero on a missing secret (read).
6. **Boot.** `localeProblem` requires UTF8 and the builtin `C`, `C.UTF-8` or `PG_UNICODE_FAST` locale, or libc `C`/`POSIX`. The boot waits on `outcome_unknown`, on a codeless `MigrationError`, and on transient codes (`ECONNRESET` via `MigrationError.code`); `42501` refuses at once.
7. **Redaction.** No log call passes `req`, `app` or a context whole (grep), so the four-level `password` path covers today's calls.
8. **Rule conflict for main, not Tier 4.** The setup code is printed to the log at boot (`auth/setup.ts:41-44`, ADR-0014, unchanged since `24da079c`), and this brief forbids it.

## Not checked
H1a's `tls-roles.test.ts` and the compose stack were not re-run. A Linux host process list was not checked: the proof was `docker top` on kiri. Not checked either: a managed PostgreSQL, the lock coverage of `import --as` and CLI enable by a test of mine, real MCP or OAuth clients' retry behaviour, and areas R1, R3 and R5.

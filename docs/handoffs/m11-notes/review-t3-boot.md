> Copied from the 2026-12-10 session scratchpad when Tier 3 landed. The proof files, mutation logs and the throwaway copy of the clone that it names are not kept; the committed tests (`m11-claims.test.ts`, `tx-options.test.ts`, the dbtool and boot tests) are the standing proof.

# R-boot: review of the boot wiring, the one-server lock and the outage boundary (T3-N2), 2026-12-10

Reviewer: R-boot (Opus, read-only). Clone `m11-t3` at `767d6ce` (no boot file changed since `ebe632a`). Code read: `db/{open,boot-pg,storage-guards,pg,exec,facade,migrate-pg,pg-locks,pg-codecs}.ts`,
`main.ts`, `lib.ts`, `context.ts`, `log.ts`, `http/dispatch.ts`, `app.ts`, and their tests. Experiments ran in a throwaway APFS copy
(`review-t3/boot-copy`). The probe scripts are in `review-t3/boot-probes/`. The mutation log is `review-t3/boot-mutations.txt`. The one PostgreSQL probe used a
scratch database `m11rb_lock_<pid>` on the shared container, which it dropped afterwards (checked: no `m11rb%` database and no session left).

Counts: **0 blockers, 4 should fix, 12 notes.**

## Should fix

### S1. The lock connection can sit idle forever, so PostgreSQL can end it on a schedule, and a dead peer goes unnoticed for about 2 h (proved + read)
**Where:** `db/boot-pg.ts:369-370` (the lock client is `{ ...clientConfig(...), keepAlive: true }`) and `ServerLock` (`:179-256`). Nothing else talks on that connection after `pg_try_advisory_lock`.
- **(a) Proved.** PostgreSQL ends the lock session by itself whenever `idle_session_timeout` is set, by a DBA or a provider, for the server, the role or the database.
  - The probe was `boot-probes/idle-lock.mts`: the real `ServerLock` and real `pg.Client`s in a scratch database with `ALTER DATABASE ... SET idle_session_timeout = '2s'`.
  - **Without a thief,** the lock was lost and taken back every 3 s: "lost; taking the lock again" / "held again" three times in 9 s. The lock was free about 1 s in every 3.
  - **With a second session** asking every 20 ms, that session took the lock at 2013 ms and `onLost('another server holds the lock now')` fired. So on such a database, a second server's start is refused or admitted depending on the moment it starts. When it is admitted, the first server exits 1.
- **(b) Read.** pg 8.23.1 passes `keepAliveInitialDelayMillis || 0` (`pg/lib/client.js:96`) to `stream.setKeepAlive(true, 0)` (`pg/lib/connection.js:49`). Per Node's docs, a delay of 0 leaves the OS default, which is 7200 s idle on Linux and macOS. The lock client also has no `query_timeout` and no heartbeat. Server-side `tcp_keepalives_*` are 0, the OS default (`m11-pg19-facts.md:671`). So with a half-open connection (the PostgreSQL host dies, a managed failover, a NAT that drops an idle mapping):
  - **Failover to a new host.** The pool reconnects through DNS and serves. The lock socket still points at the dead primary and goes unnoticed for about 2 h. During that time this server holds no lock, and a second server can start and keep running beside it.
  - **The server's host dies** (a Kubernetes node failure). The backend left behind on PostgreSQL keeps the lock until PostgreSQL's keepalive gives up, about 2 h. Until then the replacement server exits 78 with "Another Seshatlas server is already running".
  - **The client sees a reset but the backend lives on** (a NAT or a middlebox). The retake meets its own old session, gets `false`, and the server exits 1 (`:236`). It then exits 78 on every restart until that session dies.
  - ADR-0148 says such a connection "is noticed by TCP keepalive (set on the lock connection), not at once". In practice that means hours.
- **Smallest fix,** a few lines in `ServerLock.take()`:
  1. After connect, set on the lock session `SET idle_session_timeout = 0; SET tcp_keepalives_idle = 30; SET tcp_keepalives_interval = 10; SET tcp_keepalives_count = 3`. All four are settable by any user.
  2. Give the client `keepAliveInitialDelayMillis: 30_000` and `query_timeout: 10_000`.
  3. Add a heartbeat every ~15 s, an unref'd timer, that runs `SELECT 1` and calls `c.end()` when it fails or times out. The existing `end` listener then starts the retake.
  4. Update ADR-0148's limits to say the bound is about a minute.
- **Severity:** should fix, not a blocker. Every two-server case needs a second server started inside the window. The data invariants that matter across processes are held by ADR-0149's transaction locks. The ~2 h refusal after a node death is an outage, not a data risk.

### S2. "The whole start waits" has a hole: a failure at the pool step ends the start at once (proved)
**Where:** `db/boot-pg.ts:73-74`, `:134` and `:388`.
- **What happens:** `isOurs` counts every `DbError` as ours, so `waitForPg` rethrows it without retrying. `openPgDb` (`db/pg.ts:213-225`) pings through the facade, and the facade maps an outage, a lost connection or 53300 to `DbError` kind `unavailable`.
- **Proof** (`boot-probes/wait-vs-pool.mts`): `waitForPg(() => openPgDb({ port: 1, ... }), ..., { windowMs: 10000, stepMs: 500 })` threw `DbError unavailable ECONNREFUSED` after 9 ms, with no retry line.
- **Consequence:** PostgreSQL restarting, or running out of connections, between the migrations and the pool means exit 1. `main.ts` then prints the whole `DbError`, which is safe. That contradicts ADR-0148 decision 2, item 1: "a server that goes away, or has no connection to give (53300), between two of them is waited for too".
- **Fix** (`:134`): `if (!isRetryable(e) && (isOurs(e) || !isTransient(e))) throw safe(where, e);`, with `isRetryable` from `db/exec.ts`. That retries a `DbError` whose kind is `busy` or `unavailable`. Add one fake-attempt test.

### S3. seshatctl writes the marker wherever it opens PostgreSQL, so a stray URL makes a SQLite folder refuse to start, with a message that does not say how to recover (read)
**Where:** `db/boot-pg.ts:390` (the marker for every caller), `lib.ts:39-52` (seshatctl takes `SESHATLAS_DATABASE_URL` from the shell), `storage-guards.ts:60` (guard b's message). The process test "seshatctl opens the database beside a running server ... and writes the marker" (`boot-process.test.ts`) shows the write.
- **What happens:** an operator runs `seshatctl export mirror --data ./sqlite-folder` (or `users reset ...`) with `SESHATLAS_DATABASE_URL` still exported, pointing at a populated PostgreSQL database.
  - Guard (a) does not fire, because PostgreSQL is not empty.
  - seshatctl silently works on the PostgreSQL diary, not the SQLite one beside it. The wrong diary is exported or changed.
  - It writes `.storage-backend` into the SQLite folder. The next SQLite start exits 78: "This data folder was last used with PostgreSQL ... set the URL again, or move the data back to SQLite". The data never left SQLite, and the message never names the file to remove.
- **The same dead end without the CLI:** a fresh install (no `db.sqlite`) that tries PostgreSQL gets the marker before the start dies at `Scheduler.start()` (`json_extract`, N2's Found 1). It can then not go back to SQLite without deleting a file no message names.
- **Smallest fix:**
  1. Write the marker only when `o.server` is set, or never from seshatctl while its folder holds a non-empty `db.sqlite`.
  2. Make guard (b)'s message name `<data>/.storage-backend` and say it may be deleted if this folder never held a diary on PostgreSQL.
- **Not recommended yet:** a stricter guard ("non-empty `db.sqlite` and no marker → refuse"). Nothing writes the marker after a dbtool copy, and `seshatctl db migrate` is not built, so that rule would refuse a legitimate migrated start. Leave it to whoever builds `db migrate`, which per the handoff should write the marker.

### S4. Test strength: one lock race is not tested, and the real-PostgreSQL lock tests run in no routine project (proved)
- **Mutations:** five mutations of `ServerLock`, each run against `boot-pg.test.ts` with no database (log in `boot-mutations.txt`).

  | Mutation | Result |
  |---|---|
  | M1a: no `released` check after the sleep | killed |
  | M2: ignore `held` (retake without checking who holds it) | killed |
  | M3: return on a transient error (never reconnect) | killed |
  | M4: never start the retake | killed (5 tests) |
  | **M1b: no `released` check after `take()`** | **survives** |
  | M1c: no `released` check in `lost()` | survives |

- **M1b is a real gap.** `FakeClient.connect` resolves at once, so no test lands `release()` while a retake's connect is in flight. A retake that then succeeds would hold the lock and keep a connection after `db.close()`. In the server, `process.exit` hides it. In a test process, the next server on that database would be refused.
- **M1c is harmless redundancy:** `release()` clears `this.client` first.
- **Fix:** a fake whose `connect()` waits on a deferred: drop the connection, call `release()` while connect is pending, resolve it, then assert the lock was unlocked and ended.
- **Where the real-PostgreSQL tests run:**
  - `corepack pnpm check` runs plain vitest, with no URL unless the shell exports one, so the 12 PostgreSQL cases of `boot-pg.test.ts` and the 6 of `boot-process.test.ts` skip.
  - `test:pg` skips the six that end a backend.
  - So the real retake and thief paths (`boot-pg-lock.test.ts`) run only when someone sets `SESHATLAS_TEST_OUTAGE_CONTAINER`.
- **A non-destructive form exists,** proved by `idle-lock.mts`. The orchestrator decides whether to use it: `ALTER DATABASE <scratch> SET idle_session_timeout` ends only that scratch database's sessions. Once S1 sets it to 0 on the lock session, a `pg_terminate_backend` limited to the lock pid inside the test's own scratch database is equally contained.

## Notes

- **N1. `safe()` blames the connection for any error that has a code** (proved). `codeOf(e) !== undefined` counts as a driver error (`boot-pg.ts:84`). A run of `wait-vs-pool.mts` printed "PostgreSQL at 127.0.0.1:1 could not be used (ERR_MODULE_NOT_FOUND): the connection failed". So `writeMarker` failing with EACCES or ENOSPC after the migrations ran (`:390`) would read as a connection failure. **Fix:** treat only `pg.DatabaseError` and transient errors as driver errors, and wrap `writeMarker` failures in a message that names the data folder.
- **N2. `isTransient` also matches bug text** (read). Without a code, the regex `/timeout|terminated|ended/i` (`boot-pg.ts:48`) matches a bug such as `TypeError: ... reading 'ended'`. That bug is retried for 60 s, then reported as "did not answer within 60 s".
- **N3. The serializer is sound for driver errors; four leaks remain** (proved, unless marked read; `boot-probes/serializer.mts`).
  - **Clean:**
    - A `pg.DatabaseError` 22P02 with the marker in message, `detail`, `where` and `query`.
    - An `AggregateError` of such errors (its `errors` are dropped).
    - An `Error` whose `cause` is one.
    - A `TypeError` from `new URL` (its `input` is not kept).
    - `database.password`, `migrate.password`, `sessionSecret` and a top-level `password` are all redacted.
  - **Leaks:**
    1. A thrown non-`Error` is logged whole (`log.ts:65`): `{detail, query}` came out verbatim.
    2. An `Error` under a key other than `err` or `error` is written by pino with its enumerable `detail`, `where` and `query`. No call site does that today (grep).
    3. `setupCode` is not redacted. It is printed on purpose, as N2's Found 6 says.
    4. **Read, not proved end to end.** `jsonText` (`pg-codecs.ts:9`) runs `JSON.parse` on PostgreSQL `text` columns (settings, pack manifests, overlays). V8 quotes the input: `Unexpected token 'm', "{"a": m11rbSECRET}" is not valid JSON`. `mapPgError` returns that `SyntaxError` unchanged, and `toProblem` logs its message as `unhandled`. So a corrupt row would put part of a person's text in the log. The same was true of SQLite's json mode before.
  - **Fix:** for a `SyntaxError`, keep only the type. For a non-`Error`, log `typeof`.
- **N4. A digit-first password with an unencoded `/` ends up in the printed port and database name** (proved; `boot-probes/url.mts`).
  - `postgres://seshatlas:2024/Winter@db.internal`, with no database path, parses as host `seshatlas`, port `2024` and database `Winter@db.internal`.
  - The "opening PostgreSQL" and "listening" lines print that, and so do the messages "PostgreSQL at seshatlas:2024 ...".
  - `p@ss` and `abc/def` are handled correctly.
  - **Fix** (in `config.ts`, not this task's path): refuse a database name that contains `@`.
- **N5. The 503 tells the client to retry even when the outcome is unknown** (read).
  - **COMMIT:** a connection lost at COMMIT becomes `DbError unavailable` and so a 503 "Try again in a moment", with the outcome unknown. That invites a duplicate create. ADR-0148 states the limit; the answer could differ instead. Map a connection error raised by `commit` to a 500 or a distinct finding.
  - **SQLite:** a handler that writes outside a transaction and meets `SQLITE_BUSY` on its second statement gives a 503 after a partial write. Before, that was a 500. Inside a transaction SQLite rolls back, and COMMIT in WAL after `BEGIN IMMEDIATE` does not return BUSY, so that case is all-or-nothing.
  - **Audit trail:** `jobs/audit.ts:8-31` `audit()` writes through `app.db` outside the caller's transaction (14 call sites, for example `annotations/routes.ts:40`). An outage between the committed change and its audit row gives a 503 after a committed change, and no audit row. The operator audit of `people/cli.ts` is written inside its transaction, so it is unaffected.
  - **Login:** a correct passphrase whose transaction fails during an outage has already counted a `throttle.attempt` (`auth/routes.ts:185`) and never reaches `succeed`. Retrying through an outage piles up throttle failures. This predates the change; it was a 500 before.
  - **Web:** `apps/web/src/lib/charts/export.ts:286` maps any `SERVICE_UNAVAILABLE` to "took too long".
- **N6. `createContext` leaks the opened database when a later step fails** (read).
  - **What happens:** if `packs.load()` or `loadSecret()` fails after `openDb` (`context.ts:90-100`), the pool and, for the server, the lock stay open.
  - **Effect:** the server exits through `fatal()`, so no harm. A seshatctl run that hits it hangs until the pool's 10 s idle timeout ends.
  - **Fix:** a try/catch in `createContext` that closes `db`.
- **N7. If the retake loop ever crashed, the server would keep serving with no lock** (read). The outer catch of `retake` (`boot-pg.ts:242-244`) only logs, so the server would go on without the lock and never retry. Unreachable today, since the inner catch takes every `take()` error. The safe default is `onLost(...)` there too.
- **N8. Item 7, which seshatctl commands are safe beside a server:**
  - **Data invariants now hold across processes.** `disableAccount` takes `ADMINS_LOCKED` (`people/cli.ts:91`), and `deleteAccount` goes through `purgeAccount`, which takes it too (`people/purge.ts:170`). `resetAccount` (`people/cli.ts:114-145`) sets a new hash and, when asked, promotes. It never demotes and never changes the status, so it needs no lock, and its audit rows are written in its own transaction. Setup and the import into an empty instance take `setup` (`mirror/import.ts:826`). What remains is in-memory state: the throttle, charts and the pack registry. "Stop the server first" stays right for `import mirror` and `users delete` (many transactions, the registry). For `disable` and `reset` it is a matter of caches, not of data.
  - **A missing caveat, as on SQLite.** `openDataDir` runs `migratePg` whenever something is pending, so a **newer** seshatctl migrates the schema under an **older** running server. "Export and list are fine" holds only when both are the same build.
  - **Cheap fix:** when something is pending, look without taking anything. Run `SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND classid = <high 32 bits> AND objid = <low 32 bits> AND objsubid = 1 AND granted`, and if a row comes back, refuse with "stop the server first". Do not use a try-lock and unlock: a server starting at that instant would exit 78.
- **N9. The runtime login's rights are never checked at boot** (read). `inspect` and the migrations use the migration login (`boot-pg.ts:379-386`), and the pool's ping is `SELECT 1`. A runtime role that was never granted the tables the migration role created starts fine, then answers 500 to everything (42501 maps to kind `other`). **Fix:** run one `SELECT 1 FROM users LIMIT 0` with the runtime login before `writeMarker`, and refuse with a grant hint.
- **N10. The guard (a) flake** (item 8). N2's likely cause is a connect timeout or 53300 at a step after the first probe, which used to fail at once. It fits the old code; `git show cf75257` shows the lock and the inspection outside the wait. `cf75257` fixes it, except at the pool step (S2). Still not retried: class 53 codes other than 53300 (53000, 53100 disk full on the tmpfs container, 53200 out of memory), 57P04 and 57P05. Under heavy load on the shared tmpfs container these would still give exit 1.
- **N11. Two test files ignore the scratch-database prefix.** `boot-pg.test.ts` (`seshatlas_boot_`) and `test/pg-cluster.ts` (`seshatlas_proc_`) hardcode their prefixes and ignore `SESHATLAS_TEST_DB_PREFIX`. The `pg-scratch.ts` sweep never collects their leftovers from a killed run.
- **N12. Smaller behaviours in `main.ts`** (read).
  - A second SIGINT does not force an exit: it waits out the 10 s timer.
  - A signal during the boot (before the handlers are set) uses the default action, exit 143 or 130. That is harmless: each migration is its own transaction, and the lock goes with the socket.
  - `createContext` creates the data folder and five subfolders before the guards run (`context.ts:86-88`). Nothing else is written before a refusal.

## Looked at and found sound
- **Retake instead of exit 1** (ADR-0148 decision 4), judged sound. Exit 1 would not shrink the window. With either design, a second server can take the lock only in the gap. The retake makes the loser stop within about 1 s once PostgreSQL answers, and a database that is down refuses everyone.
  - A thief in the gap makes the first server stop. `idle-lock.mts` proved on real pg that `onLost` fires. That the process then exits 1 rests on N2's destructive process test, which I did not re-run.
  - The overlap is that ~1 s plus the shutdown, which is at most 10 s for requests in flight, while the new server is still booting.
  - The only real hole is the detection time of S1.
- **ServerLock races, traced:**
  - A lost connection's `error` and `end` events reach `lost()` only once `this.client === c`. Events from a discarded or in-flight client are ignored, and the `end` that follows a FATAL still arrives after the assignment, so no loss is missed.
  - One loop at a time: `lost()` clears `this.client` before `void this.retake()`.
  - `release()` sets `released` before it ends the client, so its own `end` starts nothing.
  - `release()` during the sleep: proved by M1a.
  - `release()` during a take: correct by reading, untested (S4).
  - `close()` twice: the facade memoizes it, and `release()` is idempotent.
  - The `error` listener is present on every `pg.Client` of the boot (`connectOnce`, `inspect`, `waitForMigrations`, the lock, `migratePg`, the pool).
  - The unref'd sleep.
  - Order at close: the pool, then the lock.
  - No client leaks on any failure path of `openPostgres`: `connectOnce`, `inspect` and `waitForMigrations` end in `finally`; `openPgDb` ends its pool when the ping fails; the catch at `:404-406` releases the lock; `writeMarker` closes the pool.
- **Guards:**
  - Guard (b) runs before anything SQLite.
  - Guard (a) runs before any write to PostgreSQL. The test proves it: no journal, no `users`, no marker.
  - "Empty" means no `users` table, or no row in it. When `users` is `denied` it is not empty, which is safe. A database whose migration failed sits at its last completed migration (`migratePg` uses one transaction per migration), so it is read correctly.
  - Guard (e) uses the runner's own skip rule.
  - The marker is written only after the pool answers.
  - Two data folders on one database are refused at the same time by the lock (attachments live in the folder, so using them one after the other is the operator's business).
- **Migrations at boot:**
  - The inspection and `migratePg` both use the migration login, and the pool uses the runtime login.
  - `waitForMigrations` bounds the wait for someone else's run. Then `migratePg` re-reads the journal under the blocking lock, so a migration can run neither twice nor be skipped.
  - A role without CREATE starts on a migrated database without calling the runner, and gets the 42501 hint when something is pending.
  - A failed migration releases the lock, and no pool exists yet.
  - A transient error inside a migration is a `MigrationError` with a transient code, so it is retried from the probe and resumes after the last completed migration.
- **The outage boundary:**
  - `toProblem` handles `/api`, the static handler, `onError` and `/readyz`.
  - `readSession` is inside the dispatcher's try.
  - `/healthz` touches no database and stays the liveness probe in `deploy/kubernetes/statefulset.yaml`; `/readyz` is the readiness probe there.
  - The 5 s warn throttle.
  - `loggedPath` is used on the `unhandled` line.
  - The ICS feed (`GET /api/feeds/checkins.ics`) is in the route table, so it goes through the dispatcher.
  - Only MCP and OAuth stay outside (known). seshatctl has no HTTP boundary: a storage error prints as the command's error and it exits.
- **Logging on the boot path:**
  - Every refusal message holds a code and a fixed hint, never the server's text. `where` is host:port only.
  - The retry line carries `{attempt, code, retryInMs}`.
  - `fatal()` prints only the message for our error classes.
  - Every log call in the server passes errors as `err` (grep).
  - The `pg` 22P02 message, `detail`, `where` and `query` are all dropped (proved).
- **Shutdown:**
  - It is idempotent, so a lost lock during a shutdown changes nothing.
  - The 10 s timer is unref'd.
  - `onLockLost` during the boot exits 1 either way.
  - `closeDataDir` ends the pool and takes no lock, so a normal seshatctl run exits promptly. The exception is N6.

## Could not check
- **A real half-open connection** (a partition, a host death, a NAT drop). S1(b) is from the pg source and Node's documented `setKeepAlive` behaviour, not a reproduction.
- **The destructive tests.** The six that end a backend or stop a container were not re-run; I did not start a container of my own. I relied on N2's evidence and on the non-destructive `idle-lock.mts`.
- **The cause of the guard (a) flake.** Not reproduced, because I did not loop the PostgreSQL process tests on the shared container: they ignore the prefix (N11).
- **The rest:** TLS and socket hosts; the web client's behaviour on the new 503 beyond reading `export.ts`; the Docker image; `corepack pnpm check`.

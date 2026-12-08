# ADR-0143: The PostgreSQL migration runner and the advisory lock keys

Status: accepted, 2026-12-09. Part of M11.1 (optional PostgreSQL; AGENT-RULES decision 31; plan `docs/ideas/m11-postgres.md` 6.1 to 6.3). The migration folder is ADR-0139's `apps/server/drizzle-pg/`. Code: `apps/server/src/db/migrate-pg.ts`, `apps/server/src/db/pg-locks.ts`. Evidence: `docs/handoffs/m11-pg-migrate.md`.

## Decisions
1. **Two fixed lock keys** in `pg-locks.ts`. Each is the 8 ASCII bytes of a text read as a big-endian signed 64-bit integer, so it cannot drift. `MIGRATE_LOCK_KEY` is `SeshMigr` (6009336169608341362) and `SERVER_LOCK_KEY` is `SeshServ` (6009336169708745334). In `pg_locks` they show as classid 1399157608 and objid 1298753394 or 1399157366. PostgreSQL scopes advisory locks to one database, so two Seshatlas databases on one cluster never block each other. A test pins both values.
2. **A second migrator waits; a second server is refused.** `migratePg` takes `MIGRATE_LOCK_KEY` with the blocking `pg_advisory_lock`. A server that starts at the same moment waits, then finds nothing to apply. The boot code will take `SERVER_LOCK_KEY` with `pg_try_advisory_lock` for the life of the process. A second server is refused because the server keeps state in memory (throttles, the scheduler, the pack registry) that two processes would not share (ADR-0025).
3. **One dedicated `pg.Client`, not a pool.** A session advisory lock belongs to one connection, so the whole run uses one client. The order is: connect, lock, create the journal schema and table, read the last journal row, apply. The lock comes first because two concurrent `CREATE SCHEMA IF NOT EXISTS` can collide on `pg_namespace` with 23505. The test reproduced that collision with the lock removed. The runner unlocks in `finally` and then ends the client. Each of those swallows its own error so that it cannot hide the first one.
4. **Our own loop, in drizzle's journal.** drizzle-orm 0.45.4's node-postgres migrator was read in `node_modules` and not used, for three reasons:
   - It runs every pending migration in one transaction.
   - It cannot say which migration failed.
   - Its `DrizzleQueryError` puts the SQL and the parameters in the message.

   The runner keeps what makes `drizzle-kit migrate` agree with it. It reads files with drizzle's own `readMigrationFiles` (same split, same sha256), writes to the same table `drizzle.__drizzle_migrations` with the same DDL, and uses the same skip rule (apply an entry whose `when` is newer than the newest `created_at`). A test runs drizzle's migrator and then ours, and the reverse, and nothing is applied twice.
5. **Each migration is atomic.** Each one runs as `BEGIN`, its statements, its journal row, `COMMIT`. On failure the runner runs `ROLLBACK`, so the database stays at the last migration that completed and the lock is released.
6. **Errors carry no secret.** A failure is a `MigrationError` (`name` is `MigrationError`). It holds `tag` (absent before the first migration starts), `code` and `hint`:
   - `code` is the SQLSTATE or the socket code. It is kept only if it looks like a code token.
   - `hint` is one of three fixed texts. 42501 gets "set SESHATLAS_DATABASE_MIGRATE_URL to a role that may create tables". Before the connection is up the hint is "could not connect to the PostgreSQL database". Otherwise it is "the database stays at the last migration that completed".
   - It never holds the SQL, the parameters, the server's message or `detail`, the connection string, the password, or a `cause`.

   The client is built inside the boundary because a connection string that does not parse throws an error that holds the string. The runner attaches a no-op `error` listener, because without it a backend that dies between statements would end the process.
7. **A database newer than the code is accepted, as on SQLite.** drizzle's SQLite migrator reads the newest `created_at` and applies only newer entries. It does not refuse journal rows that it does not know, it never checks hashes, and it skips an entry older than the newest row. The PostgreSQL runner behaves the same way. No refusal was invented.
8. **Shipping.** `apps/server/scripts/build.mjs` copies `drizzle-pg/` to `dist/drizzle-pg` next to `dist/drizzle`. The CLI build copies it to `packages/cli/dist/drizzle-pg` and removes the old copy first, so a second build does not nest it. `pgMigrationsDir()` looks in `SESHATLAS_PG_MIGRATIONS_DIR`, then `<here>/../../drizzle-pg`, then `<here>/drizzle-pg`, the same order as `migrationsDir()`. `deploy/Dockerfile` is unchanged because it copies the whole `dist`. `pg` is bundled. esbuild 0.28.2 with the server's options bundles it without a warning. The only bare import left is `require("pg-native")` behind pg's lazy `native` getter. So `dist/package.json` stays as it is.

## Consequences
- The boot code (not built here) calls `migratePg` before it opens the pool, with `SESHATLAS_DATABASE_MIGRATE_URL` when set. A least-privilege runtime role cannot run it even when nothing is pending: PostgreSQL 19 checks the CREATE privilege before the `IF NOT EXISTS` shortcut, for both the schema and the table (checked by hand). The boot code either always migrates with the migrate role, or adds a read-only "is anything pending" check first.
- The lock wait has no limit. A migrator that hangs keeps every other starter waiting. The boot code may set `lock_timeout` or its own timer.
- A migration that cannot run inside a transaction (`CREATE INDEX CONCURRENTLY`) is not supported. drizzle has the same limit.
- Until something on the `main.ts` graph imports `pg`, the real `dist/main.js` does not contain it. The bundling proof used a scratch bundle built with the same options.

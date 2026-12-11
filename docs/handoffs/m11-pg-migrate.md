# M11.1 track: the PostgreSQL migration runner, the lock keys and shipping `drizzle-pg/` (2026-12-09)

Decision record: [ADR-0143](../adr/0143-pg-migration-runner.md). Index of M11: [m11-status.md](m11-status.md).

**Amended 2026-12-12 (T4-DOCS).** This file is the record of the runner as it was built on 2026-12-09; the evidence below is that day's and is not repeated.
What changed since, checked at HEAD of `m11-t4`:
- `migratePg` is called: by the boot (`db/boot-pg.ts`, after a bounded wait for the migration lock and a read of what is pending, ADR-0148), by `seshatctl db`
  when it makes a target's tables (`dbtool/run.ts`, with the migration login, ADR-0151) and by `backup verify --restore-to` for a bare PostgreSQL scratch
  (`backup/scratch.ts`). The sentences "Nothing calls `migratePg` yet" and "seshatctl does not call `migratePg` yet" below were true on 2026-12-09 and are not now.
- `drizzle-pg/` holds two migrations, `0000_baseline` and `0001_search` (M11.2, PostgreSQL only: `pg_trgm`, the search tables and their GIN indexes). The counts
  in the evidence (one tag, 41 tables) are those of the baseline.
- The Docker image carries `pg` and `drizzle-pg/` and boots on PostgreSQL 19 (`scripts/docker-pg-smoke.mjs`, `m11-notes/t4-V1.md`), so "`dist/main.js` does not contain `pg` yet"
  is no longer true.
- The open points are settled as follows. Boot wiring: done (the boot migrates with the migration login when something is pending, and a server with no migration
  login starts on a database that is already migrated). No time limit: the boot bounds its wait for the migration lock to 60 s (ADR-0148; the migration itself is not
  bounded). The CLI: `seshatctl db migrate` is built (ADR-0151). "Same behaviour as SQLite" and "Transactions only" are unchanged.

## What exists
| Path | What |
|---|---|
| `apps/server/src/db/pg-locks.ts` | `MIGRATE_LOCK_KEY` (`SeshMigr`) and `SERVER_LOCK_KEY` (`SeshServ`), fixed 64-bit advisory lock keys |
| `apps/server/src/db/migrate-pg.ts` | `pgMigrationsDir()`, `migratePg(conn, { dir? })` returning `{ applied }`, `MigrationError` |
| `apps/server/src/db/migrate-pg.test.ts` | 2 tests that always run, and 6 that run on PostgreSQL 19 when `SESHATLAS_TEST_DATABASE_URL` is set |
| `apps/server/scripts/build.mjs` | also copies `drizzle-pg/` to `dist/drizzle-pg` |
| `packages/cli/package.json` (`build`) | also copies `apps/server/drizzle-pg` to `dist/drizzle-pg`, after removing the old copy |

Nothing calls `migratePg` yet. The boot wiring and the facade's PostgreSQL driver come later.

## Evidence (PostgreSQL 19.0 in the kiri container `seshatlas-m11-mig`, pg 8.23.1, drizzle-orm 0.45.4, esbuild 0.28.2)
1. `vitest run --project server src/db/migrate-pg.test.ts` with the URL set: 8 passed. Without it: 2 passed and 6 skipped. Every PostgreSQL test makes its own database with `CREATE DATABASE ... TEMPLATE template0` and drops it afterwards. The tests prove these things:
   - A fresh database gets every tag. The journal count equals the folder's. The catalog equals the SQLite one (`compareCatalogs` from `scripts/pg-parity.ts`, no difference). A second run applies nothing.
   - The runner agrees with drizzle-orm's `migrate` in both orders, so nothing is applied twice.
   - Two runs start while a third client holds the lock. The test waits until `pg_locks` shows both waiting, then releases the lock. Exactly one run applies everything, the other applies nothing, and both resolve.
   - A copy of the folder gets one more migration: it creates a table, then runs `SELECT 'sql-marker-7f3a'::integer`. The run gives tag `9999_broken` and code `22P02`. The journal stays at 1 row, the new table does not exist, the baseline tables do, and another client can take the lock. The marker and the table name are absent from the message, the stack, the own properties and a deep `inspect`.
   - A role without CREATE on the database gets 42501 with no tag, at the journal schema. With CREATE on the database but not on `public`, it gets 42501 with tag `0000_baseline`. Both carry the `SESHATLAS_DATABASE_MIGRATE_URL` hint, and the role's password is not in either error.
   - Connection failures produce no secret and do not hang. A wrong password gives 28P01, a closed port gives ECONNREFUSED, and a connection string that does not parse gives the connect hint. Neither the password marker nor `postgres://` appears in any of them.
   - `schema-pg-catalog.test.ts` (agent C) passed in the same run.
2. **Negative controls.** These were run by editing the runner temporarily, then restoring it. Each one turned its test red:
   - Without the advisory lock, the parallel runs collided on `CREATE SCHEMA IF NOT EXISTS` with 23505, and the race test failed.
   - Without `BEGIN`, the probe table survived the failure.
   - With the server's message used as the error text, the error tests failed.
3. **Shipping:**
   - `corepack pnpm --filter @seshatlas/server build` wrote `dist/drizzle-pg/0000_baseline.sql` and `dist/drizzle-pg/meta/_journal.json`.
   - `dist/main.js` does not contain `pg` yet, because nothing on its import graph imports it.
   - A scratch bundle of `migrate-pg.ts` built with the exact esbuild options of `build.mjs` printed no warning. Its only bare import that is not a Node built-in is `require("pg-native")`, behind pg's lazy `native` getter.
   - Run from a scratch folder outside the repository, with no environment variable and `drizzle-pg/` copied next to it, that bundle found `<here>/drizzle-pg`. It applied `["0000_baseline"]` (41 tables), then `[]`.
   - The CLI build run twice leaves `packages/cli/dist/drizzle-pg/{0000_baseline.sql,meta/}` with no nested copy.
   - `deploy/Dockerfile` and `deploy/Dockerfile.dockerignore` need no change: the image copies the whole `dist`, and nothing excludes `drizzle-pg`.
4. Biome is clean on these paths, and `corepack pnpm --filter @seshatlas/server typecheck` passes. The portability guard reports nothing for the new files.

## Commands
- `export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)` after `corepack pnpm pg:up`, then `corepack pnpm exec vitest run --project server apps/server/src/db/migrate-pg.test.ts`.
- From code: `await migratePg({ connectionString })`. It finds `drizzle-pg/` the same way `migrationsDir()` finds `drizzle/`. `SESHATLAS_PG_MIGRATIONS_DIR` overrides the folder.

## Open points
- **Boot wiring.** The boot code calls `migratePg` before it opens the pool, and holds `SERVER_LOCK_KEY` with `pg_try_advisory_lock` for the life of the process. A least-privilege runtime role cannot run `migratePg` even when nothing is pending: PostgreSQL 19 checks the CREATE privilege on the database and on the schema before the `IF NOT EXISTS` shortcut (checked by hand with `psql`). So the boot code either always migrates with `SESHATLAS_DATABASE_MIGRATE_URL`, or first runs a read-only check for pending migrations.
- **No time limit.** The lock wait has no limit, so a migrator that hangs keeps every other starter waiting. The boot code may want `lock_timeout` or a timer.
- **Same behaviour as SQLite, by choice.** A database newer than the code is accepted silently. Hashes are never checked. A migration whose `when` is older than the newest journal row is skipped silently. drizzle's SQLite migrator does all three.
- **Transactions only.** Every migration runs inside `BEGIN`/`COMMIT`, so `CREATE INDEX CONCURRENTLY` cannot be used in `drizzle-pg/`.
- **CLI.** seshatctl does not call `migratePg` yet. The `seshatctl db migrate` tool is M11.3.

# T3-N2b working notes: /mcp and /oauth during an outage, and seshatctl on a PostgreSQL deployment (2026-12-10)

Agent: Sonnet 5.5 with the advisor (one call before the build, one before declaring done). Follows T3-N2 ([t3-N2.md](t3-N2.md), ADR-0148 and its
review [review-t3-boot.md](review-t3-boot.md), N5 and N8). Handoff: [m11-cli-matrix.md](../m11-cli-matrix.md). Branch `m11-t3` of the scratch
clone; nothing was pushed. No boot file was edited (`db/{open,boot-pg,storage-guards}.ts`, `main.ts`, `lib.ts`, `context.ts`, `log.ts`, `config.ts`,
ADR-0148, `m11-boot.md`).

## What I built
1. **A busy or unreachable database answers 503 on `/mcp` and on every OAuth endpoint** (`8f8fe22a`). The one predicate and the one set of
   values stay in `http/dispatch.ts`: new there are `STORAGE_UNAVAILABLE_DETAIL` (the wording that never promises that nothing was written),
   `StorageOutage` and `storageOutage(app, c, error)` (returns the outage, with its `retryAfterS`, for a retryable `DbError`, after the throttled
   warning; undefined for anything else). `storageUnavailable()` and `toProblem` use them, so the three boundaries cannot drift.
   - `mcp/http.ts`: the `/mcp` catch maps an outage to HTTP 503, `Retry-After` (1 s busy, 5 s unavailable), body a JSON-RPC error with the
     internal-error code (`-32603`, `ProtocolErrorCode.InternalError`). Anything else is the 500 it was, logged as before.
   - `oauth/routes.ts`: `wrap` maps an outage to `temporarily_unavailable`, 503, `Retry-After`; every other error stays `server_error` 500. The
     instance switch read (`mcpState`) moved inside the `try`, so an outage there is an outage too. RFC 6749 section 4.1.2.1 defines that code for
     the authorization endpoint only; the brief asked for it on every OAuth endpoint, and the token and registration endpoints use it with the
     same 503 and `Retry-After`, which is what a client acts on.
   - Two new test files, 12 tests (`mcp/storage-unavailable.test.ts`) and 22 (`oauth/storage-unavailable.test.ts`).
2. **seshatctl accepts a PostgreSQL deployment's data folder** (`e3371b48`). `withDataDir` in `packages/cli/src/data.ts` is exported and
   `users.ts` uses it in place of its own copy; a command that needs a deployment accepts a folder with `db.sqlite` or `.storage-backend`, and
   stops before it opens or makes anything for a folder with neither. Tests: 2 on SQLite (`data.test.ts`), 4 on PostgreSQL
   (`postgres.test.ts`, new).
3. **[m11-cli-matrix.md](../m11-cli-matrix.md)**: every command by backend (works, refused with which message, beside a server), the refusal
   messages in the order a command meets them, and N2's claim checked against the code and the two ADR-0149 locks.

## Decisions
- **An error the SDK swallows has to be carried out of it.** `@modelcontextprotocol/server` 2.4.0 answers for itself with a 500 in two places that
  read the database for us: its bearer gate (the verifier throws, the gate answers `server_error`) and `createMcpHandler`'s factory (a failure
  while building the server becomes its own JSON-RPC -32603 with status 500). A catch around the route alone would never see either. The request
  makes a small holder (`Kept`) that it passes to both through `authInfo.extra`; `keep()` records an error there only when `isRetryable` says it
  is an outage, then rethrows; `serve` throws the recorded error again after the gate and after the handler, into the one catch. Everything that
  is not an outage is not recorded, so a bug keeps the answer it had.
- **A tool that fails once the answer has started stays a tool error.** The POST answer of `/mcp` is an event stream: after its first byte the
  status line is gone, so a `DbError` inside a tool is reported as the tool's `INTERNAL` error result (`run()` in `mcp/server.ts`, as the audit of
  ADR-0022 requires) and is not a 503. A test pins it. A client sees a 503 only when the database is down at the gate, at the factory or in
  the OAuth endpoints.
- **The authorize endpoint answers JSON, not the error page.** `errorPage` says "Nothing was shared.", which is a promise this code cannot keep
  when the outcome is unknown (N5), and the redirect URI is not validated yet at that point, so a redirect with the error is not allowed.
- **Metadata documents.** "The authorization server metadata needs no database" is true only with `SESHATLAS_MCP_ENABLED` set (the operator
  override: `mcpState` reads no row). Without it the instance switch is the row `instance_settings.mcp_available`, so `wrap` reads the database
  and the metadata answers 503 `temporarily_unavailable` during an outage. Both cases are tested. This differs from the brief's wording and
  is the honest consequence of the switch being a row.
- **The folder rule is `db.sqlite` or the marker, and seshatctl does not write the marker.** The marker is the server's alone (N2: a URL left in a
  shell must not mark a SQLite folder). So a PostgreSQL database that no server has started on, such as a restore in progress, has a folder
  that the commands refuse; `import mirror` is the one command that works there, and it is the command that fills such a database. The constant
  is copied (`POSTGRES_MARKER`), with a comment naming `MARKER_FILE`: `data.ts` must not import the server library before the check, because
  ADR-0146 picks the table objects when that library loads.
- **PostgreSQL tests for the CLI never load the server library in the test process** (same reason). They seed the scratch database with raw SQL
  through `Cluster.ask` after `migratePg`, write the marker with `writeMarker` (a module that imports no driver), and run seshatctl as a child
  process in a scrubbed environment (the way an operator runs it).
- **The matrix says what is read from code and what was run.** The database parts (locks, claims) are proved by tests; the three effects
  outside the database (chart cache, mirror folder, photo files) are read from comments and code, and the doc says no test races two
  processes over them.

## Evidence
| What | SQLite | PostgreSQL |
|---|---|---|
| `apps/server/src/http`, `mcp`, `oauth` (`--project server`) | 758 passed, 37 files | |
| the three outage files (`http`, `mcp`, `oauth` `storage-unavailable.test.ts`), `vitest.pg.config.ts`, 2 workers | | 44 passed, 3 files |
| `packages/cli` (`corepack pnpm exec vitest run packages/cli`) | 28 passed, 4 skipped (the PostgreSQL file) | 32 passed, 0 skipped, 5 files |
| new in `packages/cli` | 2 (`data.test.ts`) | 4 (`postgres.test.ts`, about 31 s) |

- **Mutations.** Reverting `mcp/http.ts` to the old catch fails 6 of the 12 MCP tests; reverting `oauth/routes.ts` fails 11 of the 22 OAuth tests.
  Accepting only `db.sqlite` in `withDataDir` fails 3 tests: the SQLite marker test and the first two PostgreSQL tests (the second only because it
  needs the mirror the first one writes).
- **Probes through the real binary** (one-off scripts, not in the repo): guard (a) (empty PostgreSQL, `db.sqlite` with content), guard (f) (marker,
  empty database), a folder with neither file, a missing folder, a migrated database with no account (`users list` prints the header only, `mcp token`
  says "Set up Seshatlas in the browser first."), an unreachable PostgreSQL (29 warning lines over 59 s, then the message of the matrix, exit 2, no
  password in any line), and the first-account import (the account is nameless until the next start: `username` null, `role` member, no
  passphrase, 0 instance rows; after `users list`: `owner`).
- **Guards**: `check-async-misuse`, `check-db-access`, `check-user-scope`, `check-sql-portability`, `check-no-randomness` all exit 0 after the last commit.
  `corepack pnpm run typecheck` of `packages/cli` and of `apps/server` is clean; Biome is clean on every path I changed.
- **Privacy** (P7): the 503 bodies hold the fixed text and no query, parameter or driver text (a marker in the error's message is searched for in
  every body and log line); the PostgreSQL CLI test asserts that the connection password is in no output of any command.
- No scratch database of mine is left (`m11b_` prefix; checked with a count query after the last run).

## Found, not fixed
1. **The SDK's bearer gate hides a verifier bug.** An error from the verifier that is not an outage is swallowed by the gate and answered as its own
   500 `server_error`, with no log line. `keep()` could log the non-outage case too; I left it because the answer for a bug must not change in this
   task. (`mcp/http.ts`, around the verifier.)
2. **`app.ts`: `web.onError(...)` answers with `toProblem` and no security headers** (`nosniff` and the rest are applied by each route's own
   path, not by `onError`). It is reached only by an error that nothing caught. Not my file; not tested.
3. **A refused `backup` on PostgreSQL leaves a made `<dest>` and `<data>/tmp`, and says `backupTo()`**, the facade's internal name. Fine for the
   developer who reads it, odd for an operator. The right place to mend it is the M11.3 `backup` that does something on PostgreSQL.
4. **The server's nightly backup fails every night on PostgreSQL** (`jobs/run.ts` calls `backup()`; audit `backup.failed`, a log line). Known and
   waiting for M11.3, but nothing in the settings page or the compose file says so beyond the compose comment.
5. **The marker does not say which database** (it holds `postgres`). A right folder with another deployment's URL passes every guard.
6. **ADR-0149 "Not done": the `SESHATLAS_MAX_USERS` cap** (`enable`, `import --as`, accepting an invitation) can end one over across two processes
   on PostgreSQL. A third lock (`room`) would close it; the matrix lists it under note 1.
7. **A PostgreSQL deployment whose server has never started has a folder that most seshatctl commands refuse** (no marker yet). By design (N2).
   The message names the marker and says that a server leaves it once it has run on PostgreSQL; it does not say what to do about it.
8. **N8 has no SQLite counterpart, and nothing guards the built-in packs on either backend** (the advisor's catch before the handback). Opening applies
   the checkout's migrations on SQLite with no check that a server has the file open, and `installBuiltins` (every open) writes the built-in rows
   that a different build changed or added (`installPackFiles` with `source: 'builtin'` refreshes a changed built-in and adds a new one), which a running server never sees: its
   registry loads at boot (`context.ts:95`) and reloads only after installs made in its own process. So "beside a server" in the matrix means a
   server of the same build, and the matrix says so first. A guard would be a build stamp compared at open; not built.
9. **Other agents' uncommitted work in the clone** (left alone), at the time of the last check: modified `apps/server/src/db/facade.ts`,
   `apps/server/src/db/sqlite.test.ts`, `apps/server/src/readings/purge.ts`; untracked `scripts/docker-pg-smoke.mjs`. During the work
   `check-db-access` once reported D8 findings in `apps/server/src/readings/purge.test.ts` (T3-C's work in progress); a later run was green.
10. **Stale lines in files I may not edit**, for the coordinator:
   - ADR-0148, the limits: the bullet "The MCP endpoint and the OAuth endpoints catch their own errors and answer 500 during an outage, not 503"
     is no longer true (`8f8fe22a`). The same sentence is in `m11-boot.md` ("the follow-up of T3-N2b").
   - `m11-boot.md`: the bullet about `data.ts:20` and `users.ts:28` (done: `e3371b48`, and the check is "`db.sqlite` or the marker", not "the
     configuration names PostgreSQL", on purpose: a stray URL must not decide); the paragraph "Commands that must not run beside a server" can
     point at the verdict of the matrix (section 4: `delete` and `import` stay, `disable`, `enable` and `reset` do not need it). The sentence
     "so 'export and list are fine' now holds without the build caveat" is true on PostgreSQL only, and only for the schema (item 8).
   - `docs/DEPLOY.md` "When nobody can log in" is SQLite-only (the matrix, section 5).
   - `lib.ts` ("Stop the server before an import") stays right. The `users.ts` header ("Stop the server first, or restart it afterwards") is right
     for `delete` and broader than needed for `disable`, `enable` and `reset` (only `reset` leaves anything in the server's memory, the login throttle).

## Not checked
- What an older seshatctl does on a database that a newer build has migrated (the boot looks only for migrations still to apply).
- Two seshatctl processes (or a server and one) opening a brand-new PostgreSQL database at the same instant: `installBuiltins` and `bootAccounts`
  are the claims question of ADR-0147; nothing here races them.
- `import mirror --as` when a second process takes the same username between the check and the insert (only a clash on `id` is turned into the
  plain message by `idCollision`).
- `export mirror` aimed at the server's own `<data>/mirror` while the server's scheduled export runs (two processes swapping one folder).
- The effects outside the database of `users delete` and `import mirror` beside a server (chart cache, mirror folder, photo files, pack
  registry): read from the code, not raced.
- Prompts: the PostgreSQL test uses `--passphrase-file` and `--confirm`; the TTY paths are the same code on both backends.
- TLS (`verify-full`), a pooler, a least-privilege runtime role with a separate migration login, through seshatctl: the boot tests cover them for
  `openPostgres`, the CLI test uses the container's superuser over a plain connection.
- A real outage during a real MCP session (a client over the network, a database stopped mid-request). The outage tests make the facade fail
  and run the real server in process, on both backends; the real stop and start is T3-N2's `boot-process.test.ts`, which does not call `/mcp`.

## Files changed
- `apps/server/src/http/dispatch.ts`, `apps/server/src/mcp/http.ts`, `apps/server/src/oauth/routes.ts`
- `apps/server/src/mcp/storage-unavailable.test.ts` (new), `apps/server/src/oauth/storage-unavailable.test.ts` (new)
- `packages/cli/src/data.ts`, `packages/cli/src/users.ts`, `packages/cli/src/data.test.ts`, `packages/cli/src/postgres.test.ts` (new)
- `docs/handoffs/m11-cli-matrix.md` (new), this file (new)

## Commits
- `8f8fe22a` feat(server): /mcp and /oauth answer a busy or unreachable database with 503 and Retry-After, in their own wire forms
- `e3371b48` feat(cli): seshatctl accepts a PostgreSQL deployment's data folder (db.sqlite or the .storage-backend marker); users and data commands share one opener
- `8b8c5e72` docs: seshatctl on SQLite and PostgreSQL, command by command (works, refused, beside a server), and the notes of T3-N2b
- `0c3c4315` docs: the CLI matrix says 'beside a server' means a server of the same build (after the advisor's review)
- the commit that wrote these hashes into this list

## Commands to re-run
```sh
corepack pnpm exec vitest run --project server apps/server/src/http apps/server/src/mcp apps/server/src/oauth
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url) SESHATLAS_TEST_DB_PREFIX=m11b_
( cd apps/server && corepack pnpm exec vitest run -c vitest.pg.config.ts --maxWorkers=2 src/mcp/storage-unavailable.test.ts src/oauth/storage-unavailable.test.ts src/http/storage-unavailable.test.ts )
corepack pnpm exec vitest run packages/cli   # with the variable unset: the PostgreSQL file is skipped
```

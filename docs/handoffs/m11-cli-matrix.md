# seshatctl on SQLite and on PostgreSQL: what works, what is refused, what may run beside a server

Written 2026-12-10 by T3-N2b (M11 Tier 3) on branch `m11-t3`. It answers the open point of [m11-boot.md](m11-boot.md) ("Commands that must not
run beside a server"). Decisions behind it: [ADR-0148](../adr/0148-boot-and-storage-guards.md) (the boot guards),
[ADR-0149](../adr/0149-transaction-options.md) (the `setup` and `admins` locks), [ADR-0147](../adr/0147-claims-after-async-conversion.md)
(check-then-write claims). Tests: `packages/cli/src/postgres.test.ts` (PostgreSQL) and `packages/cli/src/data.test.ts` (SQLite). No command was
added, removed or renamed.

## In short
- On PostgreSQL every command that exists works, except `backup` (refused: the dump that replaces `VACUUM INTO` is M11.3, not built).
  `seshatctl db migrate|dump|restore` do not exist yet; the message of guard (a) names `db migrate`.
- **A precondition for everything "beside a server" below: seshatctl is the same build as the server** (`docs/DEPLOY.md`: "a checkout of the same
  version as the image"). Nothing enforces it on SQLite: opening applies the checkout's migrations to the file the server has open. On PostgreSQL
  N8 refuses only when a migration is pending and a server holds the lock, so it catches schema drift and nothing else. On either backend, a
  different build's `installBuiltins` (it runs on every open) writes the built-in pack rows that its bundle changed or added, and the running
  server's pack registry is a snapshot that never reloads them.
- **Safe beside a running server of the same build, on both backends:** `pack validate`, `backup decrypt`, `users list`, `export mirror`,
  `users export`, `mcp token`, `users disable`, `users reset`. `users enable` too, with one caveat on PostgreSQL (the account cap can end one over).
- **Stop the server first:** `users delete` and `import mirror` (both modes). `import mirror --as` is safe beside a server only when it reports
  `0 installed` packs.
- N2's claim ("`import mirror` and `users disable|enable|reset|delete` must not run beside a server") is **right for `delete` and `import`, too
  broad for `disable`, `enable` and `reset`**, and its reason is out of date for the two that remain: since ADR-0149 the last-administrator rule
  and the first-account claim are exact between the server and seshatctl on PostgreSQL (and always were on SQLite). What is left is the server's
  memory and the files, which no database lock reaches, on both backends (section 4).

## 1. How seshatctl finds its storage
- **By environment, never by option.** The variables are the server's: `SESHATLAS_DATABASE_URL` names PostgreSQL (with
  `SESHATLAS_DATABASE_PASSWORD`/`_PASSWORD_FILE`, `_SSL`, `_CA_FILE`, `_MIGRATE_URL`/`_MIGRATE_URL_FILE`, `_POOL_MAX`); without the URL it is SQLite
  in the data folder. A `SESHATLAS_DATABASE_*` setting without the URL is a configuration error. `SESHATLAS_MAX_USERS` and
  `SESHATLAS_BACKUP_AGE_RECIPIENT` count as for the server. `SESHATLAS_ENV` is forced to `development` (unless `test`): none of production's required
  secrets are needed, and a throwaway session secret is used.
- **A PostgreSQL deployment is two places**, the database and the data folder (`--data-dir` or `SESHATLAS_DATA_DIR`: photos, thumbnails, packs,
  the mirror, the marker). A command needs both, the real ones. Nothing ties a folder to one database: the marker says only `postgres`, so the
  right folder with another deployment's URL passes every guard.
- **The folder rule** (every command except `import mirror`, `pack validate` and `backup decrypt`): the folder must exist and hold `db.sqlite`
  or `.storage-backend`, else the command stops before it opens or makes anything. The marker is written only by the server, after its first
  successful start on PostgreSQL, and never by seshatctl. So a PostgreSQL database that no server has started on yet (a restore in progress)
  has a folder with neither file: `import mirror` works there (it writes no marker); the others refuse until the server has started once.
- **The guards of ADR-0148 run as for the server**, without the one-server lock and without writing the marker (section 3). A refusal is
  `seshatctl: <message>` on stderr and **exit 2** (the server uses 78 for the same guards).
- **Opening is not read-only**, for any command that opens a data folder: pending migrations are applied, the built-in packs are installed and
  nameless accounts are named (`installBuiltins`, `bootAccounts`), as at the server's start. On PostgreSQL the migration is refused while a
  server holds the one-server lock (N8); **SQLite has no such check**, so a newer seshatctl migrates a journal that a running server has open.
  Of the same build, the pack and account writes are idempotent (nothing to write), and two opens at once are the claims question of ADR-0147,
  not a lock question; of another build, `installBuiltins` writes rows (see "In short").
- **PostgreSQL that does not answer:** the command waits up to 60 s, one JSON `warn` line per 2 s on stderr, then
  `seshatctl: PostgreSQL at <host>:<port> did not answer within 60 s (<code>): is it running, and are the host and port right?` (exit 2; measured
  59 s against a closed port; the password is in no line).

## 2. The matrix
"Beside a server" = a server of the same build runs on the same database and folder while the command runs (see "In short" for what a different
build adds). "Cap" = `SESHATLAS_MAX_USERS` (`assertRoom`, no lock).

| Command | SQLite | PostgreSQL | Beside a server |
|---|---|---|---|
| `pack validate <path>` | works; opens no storage, needs no folder | the same | yes |
| `backup decrypt <file> --identity <key>` | works; opens no storage (every archive so far is a SQLite one) | the same | yes |
| `export mirror <dir> [--user]` | works; replaces a mirror in `<dir>`, refuses a `<dir>` that is not one; with several accounts `--user` is required: "There is more than one account: say whose mirror to write." | works the same (tested with two accounts, with and without `--user`) | yes: one read-only snapshot of the rows (ADR-0149); photos copied after it are not part of it. Not into the server's own `<data>/mirror`. |
| `users export <username> <dir>` | works; `<dir>` must not exist; no size limit | works (tested) | yes, as above |
| `users list` | works | works | yes |
| `mcp token [--user] [--scopes] [--days] [--name]` | works; one client row and one hashed token; no account: "Set up Seshatlas in the browser first."; several: "There is more than one account: say whose with --user <username>." | works (tested: one `oauth_clients`, one `oauth_tokens` row) | yes: the server checks tokens against the database on every request |
| `users disable <username>` | works; ends sessions and apps; last active administrator: "The last active administrator cannot be demoted, disabled or removed." | works (tested); the rule is exact against the server's own disable, demote and delete (`admins` lock) | yes |
| `users enable <username>` | works; no-op when active; over the cap: "This server already has as many accounts and open invitations as it allows." | works | yes; on PostgreSQL the cap can end one over (note 1) |
| `users reset <username> [--make-admin] [--passphrase-file <f>]` | works; new passphrase from a prompt or file, ends sessions and apps; `--make-admin` promotes | works (tested) | yes; the server's login throttle may still hold the person's earlier failures (note 2) |
| `users delete <username> [--confirm <username>]` | works; same last-administrator refusal | works (tested: removes the rows, refuses the last administrator) | **no** (note 3) |
| `import mirror <dir>` | works into an empty database; creates the folder; otherwise "The database is not empty (it has a user or readings). Import a mirror into a new, empty data directory." | works, also on a database no server has started on: it migrates it, writes no marker (tested); refused by guard (a) when the database is empty and the folder holds a `db.sqlite` | **no** (note 4) |
| `import mirror <dir> --as <username>` | works into an instance with accounts: a new member with no passphrase, packs the instance lacks are installed; refused when there is no account yet ("--as adds a mirror to a database that already has accounts; this one has none. Import without --as."), when the username or the id exists, or over the cap | works (tested: into the database imported just before) | only when it printed `0 installed`; otherwise restart the server (note 4); on PostgreSQL also note 1 |
| `backup [dest] [--no-gzip]` | works: a `VACUUM INTO` snapshot, tarred, gzipped, age-encrypted when `SESHATLAS_BACKUP_AGE_RECIPIENT` is set | **refused**: `seshatctl: backupTo() is SQLite only: on PostgreSQL the portable dump is the backup.` (exit 2; tested). It has already made `<dest>` (default `<data>/backups`) and `<data>/tmp`; no archive is written. | SQLite: yes (that is what it is for). PostgreSQL: not applicable. |

Notes.
1. **The cap.** `enable`, `import --as` and accepting an invitation count accounts and then write; across two processes on PostgreSQL both can pass
   the count. ADR-0149 "Not done" says so and names a third lock (`room`) it does not add. The result is one account over `SESHATLAS_MAX_USERS`
   in a race of two account-making operations at the last free place; nothing is lost.
2. **`reset`.** Sessions, tokens and grants are rows (`revokeAccess`) that the server reads on each request, so the reset takes effect at the
   server's next request. Only `LoginThrottle` (`auth/throttle.ts`) is in memory: failures older than an hour are forgotten, the back-off is at most 15 minutes.
3. **`delete`** is one transaction under `admins`, exact across processes, but then it touches what the lock does not (section 4): the server's
   chart cache keeps the person's computed charts (birth data, ADR-0047) until it restarts; the person's mirror folder is removed behind the CLI
   process's own export queue, so a server export that is writing it can bring the journal back; unreferenced photos are removed behind
   per-process file locks, so a server upload of the same photo at that moment can end with a row and no file. A `delete` that runs long makes a
   server `PATCH /api/people/:id` wait for the `admins` lock and answer 503 after 5 s (ADR-0149 "Not done"). The three file and memory effects
   are read from the code (`purge.ts`, `files.ts`, `export.ts` say so in their comments); no test races two processes over them.
4. **`import`.** Without `--as` it claims the first account under `setup`, exact against a `POST /api/setup` in the server (one of the two is
   refused: "The database is not empty ..."). The rest is the server's memory: its pack registry is a snapshot taken at its start and reloaded only by
   installs made in that process, and the import installs packs (`onConflict: 'replace'` without `--as`); the imported first account has no username,
   the role `member`, no passphrase and no instance row until the next start of the server or the next seshatctl command (`bootAccounts`; measured:
   right after the import `username` null, after `users list` `owner`). With `--as` nothing of another account is replaced and a pack already present
   with the same checksum stays; only a pack the instance lacks is installed, and a running server does not see it until it restarts.

## 3. Refusals, in the order a command meets them
| Where | When | Message (start) |
|---|---|---|
| folder rule | the folder has neither `db.sqlite` nor `.storage-backend`, or does not exist | `no database in <dir>: it has no db.sqlite, and no .storage-backend (the file a server leaves there once it has run on PostgreSQL)` |
| (b) | no URL, and the folder has the marker | `This data folder was last used with PostgreSQL (the file <dir>/.storage-backend says so), but SESHATLAS_DATABASE_URL is not set, ...` (also for `import mirror`) |
| waiting | a URL is set and PostgreSQL does not answer | see section 1 |
| (f) | the folder has the marker and PostgreSQL has no `users` table | `This data folder was last used with PostgreSQL (...), but the PostgreSQL database that SESHATLAS_DATABASE_URL names has no tables: ...` |
| (a) | PostgreSQL has no tables and `db.sqlite` holds data | `SESHATLAS_DATABASE_URL points at an empty PostgreSQL database, but this data folder holds a SQLite journal (db.sqlite): run seshatctl db migrate ...` (that command is not built) |
| N8 | a migration is pending and a server holds the one-server lock | `A migration is pending on this PostgreSQL database, and a Seshatlas server is running on it (it holds the one-server lock): stop the server first, then run seshatctl again ...` (proved by `db/boot-pg.test.ts`) |
| N9 | the runtime login may not read the tables | `The login of SESHATLAS_DATABASE_URL may not read the tables of the diary (42501): grant it SELECT, INSERT, UPDATE and DELETE ...` |
| `backup` | PostgreSQL | `backupTo() is SQLite only: on PostgreSQL the portable dump is the backup.` |

The folder rule, (b), the guards (a) and (f) and the unreachable case were run through the real binary while writing this: the folder rule and
(b) are tests in `data.test.ts`; (a), (f) and the wait were one-off probes against a scratch database whose output matched the messages above.
N8 and N9 are proved only by the boot tests (`db/boot-pg.test.ts`), not through seshatctl.

## 4. N2's claim, checked against the code and the locks
What the locks of ADR-0149 close: **`admins`** (taken by `PATCH /api/people/:id`, `disableAccount`, `purgeAccount`, so also `deleteAccount`,
`DELETE /api/me`, `DELETE /api/people/:id`) makes "the last active administrator stays" exact; **`setup`** (taken by `POST /api/setup` and by
`importMirror` without `--as`) makes "the first account is claimed once" exact. On SQLite `BEGIN IMMEDIATE` is the file's write lock, so both always
were. What they do not close: the cap, and everything outside the database.

| Command | Database part | Outside the database | Verdict on PostgreSQL now |
|---|---|---|---|
| `users disable` | one transaction, `admins` | nothing in memory (sessions and tokens are rows) | **safe beside a server** (N2's claim is too broad) |
| `users enable` | one transaction, no lock; the cap is a count | nothing | safe, cap by one (note 1) |
| `users reset` | one transaction, no lock needed: it promotes at most, which cannot break the last-administrator rule | login throttle (comfort, not correctness) | **safe beside a server** (too broad) |
| `users delete` | one transaction, `admins`: exact | chart cache, mirror folder, photo files (note 3) | **stop the server**: for a new reason, not the claims |
| `import mirror` | one transaction, `setup`: exact | pack registry, naming at start, pack files (note 4) | **stop the server**, same |
| `import mirror --as` | one transaction, no claim | packs it installs (note 4), cap | safe when it installs no pack |

Everything in the "outside" column is true on SQLite as well; what PostgreSQL changed is that the database rows are no longer a reason for the
rule. The lasting rule for an operator is "stop the server for `users delete` and `import mirror`". The comment in `lib.ts` ("Stop the server
before an import") stays right as it is. The header of `users.ts` ("Stop the server first, or restart it afterwards") is right for `delete` and
broader than needed for the rest: nothing has to be stopped for `disable`, `enable` or `reset`, and only `reset` leaves anything in the server's
memory (the login throttle).

## 5. What is not here
- `seshatctl db migrate|dump|restore` and a backup of a PostgreSQL deployment (M11.3). The server's nightly backup calls the same `backup()`, which
  refuses on PostgreSQL, so each run is recorded as failed (`runBackup` in `jobs/run.ts`: audit `backup.failed`; read from the code, not run) until
  that exists; the compose file says to snapshot the volume or run `pg_dump`.
- A tie between a data folder and its database (section 1). Not checked: what an older seshatctl does on a database that a newer build has
  migrated (the boot looks only for migrations still to apply).
- `docs/DEPLOY.md` ("When nobody can log in") still describes SQLite only: it says to run seshatctl against the volume with the container
  stopped (or to restart it afterwards). On PostgreSQL the environment must also carry the database settings, and section 2 says which commands
  need the stop at all.

## Evidence
- `corepack pnpm exec vitest run packages/cli`: SQLite alone, 28 passed and 4 skipped (the PostgreSQL file); with the shared container
  (`SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)`), 32 passed in 5 files. Without the new folder rule (only `db.sqlite`
  accepted) three of the new tests fail: the SQLite marker test and the first two PostgreSQL tests.
- `packages/cli/src/postgres.test.ts` (4 tests, about 31 s): each command above run as a real process (tsx) in a scrubbed environment against a
  scratch database (`SESHATLAS_TEST_DATABASE_URL`, prefix `m11b_`), in a folder with only the marker; checks that no `db.sqlite` appears, that
  the marker is not touched, and that the connection password is in no output.
- `packages/cli/src/data.test.ts`, two tests: neither file refused before anything is made; marker only and no URL reaches guard (b).

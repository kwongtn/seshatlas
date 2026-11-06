# M11 ideas: optional PostgreSQL storage

Status: **PARKED by the owner on 2026-11-05 (kept in the docs on purpose).** **Ideation only. Nothing here is built, decided or promised.** Written 2026-11-04 for the owner
(AGENT-RULES decision 21). SQLite stays the default and the zero-setup path in every option below.
Counts come from `grep` and a small TypeScript-AST script over `apps/server/src` on 2026-11-04 (the tree was moving:
+/- a few). Library facts come from `npm view`, live docs and throwaway experiments (Postgres 17.11 and 18.6 in
Docker/OrbStack, PGlite 0.5.15, Drizzle 0.45.4). Appendix A lists what was verified and what was not.

## 0. Read this first

- **Recommendation:** a 2-3 day spike (M11.-1) first. If it confirms the estimate, build **option A, trimmed**: one async
  data layer, the SQLite schema stays the source of truth, a *generated and checked* Postgres schema, a tiny dialect
  seam for the ~10 places SQL differs, the whole Vitest suite on both backends, and a portable
  `seshatctl db export/import/migrate` that doubles as the Postgres backup and the SQLite/Postgres migration.
- **Effort:** XL, about 33-48 agent-days (7-10 weeks for one agent, 4-6 calendar weeks with parallel agents).
  Low-to-medium confidence. A quarter to a third of it (M11.0) is making the code async, which helps nobody who stays on
  SQLite.
- **Biggest risks:** (1) synchronous code was silently atomic and `await` makes it racy (setup claim, token rotation);
  (2) database errors carry user text into logs, and purge cannot promise forensic erasure on Postgres; (3) a
  permanent double test matrix and double SQL for every later milestone.
- **Honest alternative:** if the need is "backups and replication", two days of docs plus a Litestream recipe cover it
  (1.3). Postgres is only *necessary* for network volumes and for a database on another host.

## 1. Why and for whom, why not

### 1.1 Reasons (strongest first)

| # | Reason | Strength | Notes |
|---|---|---|---|
| 1 | **Network volumes** (NAS over NFS/SMB, some Kubernetes storage classes). SQLite's docs: "WAL does not work over a network filesystem" (sqlite.org/wal.html). | Strong | Postgres moves the only mutable database off that volume. Attachments are immutable sha256-named files and tolerate it better. |
| 2 | **Database on another host; stateless app container.** Replace or move the pod without volume affinity for the database. | Strong for Kubernetes, none for others | One instance only, so `Recreate` rollout (7). |
| 3 | **Operators who already run Postgres** and trust its backups (managed PITR, pgBackRest, replicas, monitoring). | Medium | One more database in an existing routine instead of a `db.sqlite` special case. |
| 4 | **Credential and network separation** (password, TLS, network policy between app and data). | Weak | The app still holds the credentials. |
| 5 | **A door to multi-user.** SPEC 14.1 names Postgres "if multi-user is prioritised". | Weak today | `user_id` hooks exist, nothing else is multi-user. Not a reason alone. |

### 1.2 Why not (what we lose)

- **Zero setup, one-file backup, local-first feel.** Today one container and one `/data` volume; `VACUUM INTO` is one
  consistent snapshot; copy the folder and move laptops. Postgres adds a server, role, password, TLS and upgrades that the
  *user* runs, and a backup becomes a dump plus the volume in two places (still consistent: attachments are append-only).
- **Erasure guarantee.** Security review D1 made purge forensic (`secure_delete`, FTS5 secure-delete, WAL checkpoint,
  tested by scanning files). Postgres has no equivalent (5.3).
- **Attack surface.** A network listener, credentials, roles, TLS mistakes. The SQLite file is reachable only by the process.
- **Permanent tax.** Every later milestone writes migrations, raw SQL and tests twice and runs CI twice; bugs that exist
  on one backend only. For a hobby project this is the real cost.

### 1.3 Should we do this at all? Smaller things first

| Smaller thing | Effort | Covers | Does not cover |
|---|---|---|---|
| Docs: keep `/data` on local disk or block storage, never NFS/SMB; Kubernetes StatefulSet + PVC with `Recreate` | S, half a day | Reason 1 by avoidance | People with only network storage |
| Litestream sidecar recipe (replicates `db.sqlite` to S3/SFTP/disk; v0.5 line, "actively maintained" per litestream.io) | S, 1-2 days with compose example and restore drill | Reason 3 backup/replication wishes | Attachments, packs, a database on another host |
| `seshatctl backup`, nightly, age-encrypted | done | Off-host copies via any sync tool | |

**Honest take:** if the motive is "someone asked for managed backups", do the two small things and park M11. If it is
NAS/Kubernetes without local disk or a shared database host, only Postgres (or libSQL, 3.5) does it. The owner has said
M11 is planned, so this plans it, with the spike as the exit door.

## 2. What is SQLite-specific today (measured)

Server: 105 non-test TypeScript files (18,099 lines), 61 test files (17,884 lines); Vitest runs 63 server files, 1,144
tests, 48 s wall on this Mac. Schema: 32 tables, 36 indexes, 38 foreign keys, 7 migrations (522 lines).

| Group | What we found | Count |
|---|---|---|
| **Sync query style** | Drizzle terminal calls (non-test): `.get()` 59, `.all()` 109, `.run()` 156. 205 functions call a terminal or `.transaction()` directly, in 47 files; 190 are synchronous. | 324 call sites |
| | Their callers must become `async` too (name-based call graph, so a range): about 330-370 functions in 70-75 of 105 files. `app.db` references: 239 sites in 55 files; the `Exec` (db or tx) type: 63 in 15 files. | ~350 functions |
| **Transactions** | `db.transaction((tx) => ...)` with a *synchronous* callback: 41 sites in 14 files (40 functions); helpers take `tx` and call `.run()`. | 41 |
| | Implicit atomicity: 56 functions run 2+ statements outside any transaction (24 files); 18 mix reads and writes (auth, oauth store/permissions, entities, llm records, mcp). Safe today only because synchronous JS cannot interleave. | 18 to audit |
| **FTS5 search** | 2 virtual tables (`readings_fts` 6 columns, `entities_fts` 4), `trigram remove_diacritics 1`, hand-written in migrations 0001 and 0003; 24 references in 10 source files; no triggers. | |
| | Writes: 4 `DELETE FROM *_fts` and 2 `INSERT` (`reindexReading`, `reindexEntity`, two purge paths). Reads: `matchingRowids`/`ftsRowids` in 4 callers plus the snippet read `readings/list.ts:206`. `bm25()` 1, `rowid` 16 references in 10 files. | 6 writes, 5 reads |
| **Pragmas, WAL, raw handle** | 5 pragmas at open (WAL, foreign_keys, synchronous, busy_timeout, secure_delete), 2 `wal_checkpoint(TRUNCATE)` after purges, FTS5 `secure-delete` at boot. `$client` in production code: 5 places (`VACUUM INTO`, 2 checkpoints, 2 closes); 9 more are test-helper modules. Tests: 71 `$client` sites in 31 files, `.prepare(` 96 in 33 files. | 8 + 5 |
| **Backup / CLI** | `backup.ts` writes `VACUUM INTO` as `db.sqlite` in the tarball; `seshatctl` refuses a data dir without `db.sqlite` (`packages/cli/src/data.ts:22`). | |
| **JSON** | 35 JSON columns stored as text. 17 lines use `json_extract` (10), `json_each` (6), `json_group_array` (1) in 10 files. | 17 lines |
| **Dialect SQL** | `sql` template 105 sites in 20 files; raw `db.all/get/run(sql...)` 18 in 10 files; `instr()` 1; `LIKE ... ESCAPE` 1; `1/0` booleans in raw SQL 1 (`entities/list.ts:55`). | |
| **Types** | 8 boolean columns; 47 `integer()` columns, 25 of them `*_ms` epoch milliseconds (need `bigint`); 2 `real`. | |
| **Already portable** | `onConflictDoUpdate/DoNothing` 10 sites (builder). Zero uses of `INSERT OR`, `COLLATE`, `GLOB`, raw `RETURNING`, `strftime`, user functions, backup API. Ids are text UUIDv7, timestamps RFC 3339 text, plain B-tree indexes, no views or generated columns. | good news |
| **Migrations** | `drizzle-kit` dialect `sqlite`; migrations run synchronously inside `openDb`; AGENT-RULES lock guards `generate`. `PackRegistry` loads rows lazily and synchronously. | 7 files |
| **Tests** | 53 server test files use `testServer()`; 34 touch `s.ctx.db...` directly (88 sites, sync `.run()`/`.get()`); 3 suites scan database files for purged text (`readings/purge.test.ts`, `entities/privacy.test.ts`, `entities/purge.test.ts`). Source-scanning guards (`mcp/architecture.test.ts`, `pnpm guard`) pin code shapes. | |
| **Docker** | Debian `node:24-bookworm-slim`; natives external and locked (`better-sqlite3`, `sharp`, `@node-rs/argon2`); no `pg_dump`; HEALTHCHECK hits `/healthz`; compose `read_only`, `cap_drop: ALL`. `pg` is pure JavaScript, so it bundles. | |

Dialect traps not in the counts (verified on Postgres unless marked): `ORDER BY x ASC` puts NULL **last** (SQLite:
first); raw `count(*)` arrives as a string (Drizzle `bigint({mode:'number'})` is fine); Drizzle's pg `real` is a 4-byte
float (use `doublePrecision` for `rotation_deg`); text containing a NUL byte is an error; `GROUP BY tags.name` while
selecting `color` (`search/routes.ts` `tagCounts`) is an error; `IN ()` with an empty list is an error (legal in
SQLite); `LIKE` is case-sensitive; default collations are not byte order, which matters for the `(occurred_ms, id)` and
`name_key` cursors; sequences need `setval` after bulk loads.

## 3. Architecture options

### 3.0 The sync-to-async problem, in plain words

Drizzle's SQLite dialect has a *sync* mode (better-sqlite3 returns rows directly). Its Postgres dialect has no sync mode;
every query is a Promise. Verified on Drizzle 0.45.4: `await db.select()...` works on a sync SQLite query, but
`db.transaction(async (tx) => ...)` on better-sqlite3 throws `TypeError: Transaction function cannot return a promise`.
So Postgres support means: every function that touches the database becomes `async`; every transaction callback becomes
async; and every sequence that was atomic because nothing could interleave now has `await` yield points. That
conversion is the bulk of M11. Options differ in whether they pay it once (A, B, E) or also pay a rewrite (C).

### 3.1 Summary

| | Idea | Effort | Verdict |
|---|---|---|---|
| **A** | Full dual dialect: async data layer, two schemas, two migration histories, dialect branches in raw SQL | XL, 7-10 weeks | Baseline. Recommended *trimmed*, with B2. |
| **B1** | One schema source, switched at runtime | L-XL | Loses the types that justify Drizzle. No. |
| **B2** | One schema source; Postgres twin **generated, committed, drift-checked** | saves ~1 week of upkeep | **Fold into A.** Matches the repo's `schemas:sync/check` habit. |
| **C** | Repository/ports layer, ~100 operations, two adapters | XL+, 10-14 weeks | Purest; rewrites 18k lines, doubles all SQL. No. |
| **D** | Postgres as write-through replica or backup target; SQLite stays live | M, 2-3 weeks | Delivers neither network volumes nor off-host database. No. |
| **E1** | PGlite (Postgres in WASM) as a backend | A's dialect work, less ops | Single connection and process; not for people with a server. Not even needed for tests. |
| **E2** | libSQL/sqld, networked SQLite | L, 3-5 weeks | Same async port, keeps schema and FTS5; not for "I already run Postgres". Park. |
| **F** | Policy: new installs only vs a migration path | S inside A | Explicit, offline migration (6). |
| **G** | The smaller thing: docs + Litestream | S | Do regardless. |

### 3.2 Option A: full dual dialect

- **Sketch.** A `Db` facade (`kind`, `q` = the Drizzle db, `tx(fn)`, `rows(sql)`, `row(sql)`, `close()`). A `db/tables.ts`
  re-exports each table from the SQLite or Postgres schema module according to the configured backend, typed as the
  SQLite tables. Shared code uses only the builder subset both dialects share (`select/from/where/orderBy/limit`,
  `insert...values...onConflict*`, `update`, `delete`, `sql`, `eq/and/inArray`).
- **Async handling.** Shared code becomes `const [row] = await db.q.select()...limit(1)` and `await db.q.insert(...)`.
  `tx` is our own function, not Drizzle's. SQLite: an async mutex plus `BEGIN IMMEDIATE` ... `COMMIT` on the one
  connection, with the rule that a transaction body awaits only database calls (so no other request runs in between;
  a test fails if a transaction stays open across a macrotask turn; a second read-only connection is the fallback if that
  proves brittle). Postgres: pool plus Drizzle `transaction`, plus the same async mutex around write transactions, which
  reproduces today's single-writer behaviour and avoids `SERIALIZABLE` retries.
- **Risks.** The type lie (shared code typed as SQLite, runs as Postgres) is caught only by running tests on both. The
  atomicity audit is judgement work. A hand-kept second schema drifts without a check.
- **Codebase impact.** About 70 source and 55 test files, mostly mechanical. A codemod on the TypeScript compiler API
  (`.get()` to `limit(1)`+destructure, `.all()`/`.run()` to `await`, add `async`) should cover most sites; the rest by hand.

### 3.3 Option B: one schema source

- **B1 (runtime switch):** a `table()` factory returning `sqliteTable` or `pgTable`; TypeScript cannot infer column types
  without `any`. Rejected. Drizzle has no cross-dialect table object (discussion #6356 ends in the same place); 1.0 is at
  `rc.5`, not adopted.
- **B2 (generate, commit, check):** `scripts/gen-pg-schema.mjs` reads `schema.ts` (tiny vocabulary: `sqliteTable, text,
  integer, real, index, uniqueIndex, primaryKey` plus local `bool` and `json`) and writes `schema.pg.ts`: `*_ms` to
  `bigint({mode:'number'})`, `bool` to `boolean`, `json` to `json` (not `jsonb`, see 5.2), `real` to `doublePrecision`,
  autoincrement `seq` to identity. `pnpm check` runs it with `--check`. `drizzle-kit generate` runs twice (second config);
  the `.lock` rule covers both. Search tables and other Postgres-only DDL are hand-written migrations, like FTS5 today.
  The Postgres history starts from **one baseline migration** of the current schema, not a replay of seven SQLite steps.

### 3.4 Options C, D, E, F

- **C (ports).** Most "business logic" files *are* the SQL (stores, list builders, routes), so a store interface rewrites
  them instead of wrapping them, and the filter builders in `readings/list.ts` and `llm/bundle.ts` would exist twice by design.
- **D (replica).** A second writer path with lag and partial-failure modes, no gain for reasons 1-3. "Export to Postgres
  for my own analytics" is already covered by `seshatctl db export`.
- **E1 (PGlite).** 0.5.15 is Postgres 18.6 compiled to WASM (26 MB, ~2 s to boot, one exclusive connection; CJK trigrams
  work, verified). A different build (32-bit, no pool, no TLS) that hides the failures operators will hit.
- **E2 (libSQL).** `@libsql/client` 0.18 with Drizzle's `libsql` driver keeps the schema, FTS5 and JSON functions but is
  async too, so it pays the same conversion. Its README: "actively maintained, but new features are being developed in
  Turso" (a Rust rewrite, "currently in beta"). I could not verify `sqld`'s status.
- **F (policy).** New installs may set the URL; existing installs migrate with a command, never automatically.

### 3.5 Recommendation (one)

**Option A, trimmed: async seam first on SQLite (M11.0), generated Postgres schema (B2), a tiny dialect seam, everything
proved by running the whole suite on both backends, gated by a spike.** It is the only option that delivers reasons 1-3
without a second code base (C) or a half-feature (D, E). Doing the async conversion first, on SQLite, with no
behaviour change, makes the riskiest part testable against 1,144 existing tests before Postgres exists, and gives the
owner a stop point with a working product.

Rules that keep it small:
1. No repository layer. Dialect differences go through ~10 helpers in `db/dialect.ts`: `jsonText(col, path)`,
   `jsonArrayHas`, `jsonArrayRemove`, `strpos`, `bool`, search match, search write, `rows/row`, `lockWrite`.
2. Replace `rowid` with the existing integer `seq` columns; search tables key on `seq`.
3. Fix atomicity in SQL, not hope: setup claim, auth-code redemption, refresh rotation and permission counters use
   `ON CONFLICT`, unique constraints or `UPDATE ... WHERE state = 'x'` and check the row count. This hardens SQLite too.
4. A repo guard (like `pnpm guard`) fails on `.get()/.all()/.run()` and `$client` outside `db/`.
5. One server process per database, enforced with `pg_try_advisory_lock` (7).

**What I would not do:** a repository layer; a runtime-switched schema; a sync-over-async bridge with `Atomics.wait`
(blocks the event loop, and Drizzle's pg builders would still need rewriting); `jsonb` for stored documents; `pg_dump`
inside the app image; any silent fallback from Postgres to SQLite; MySQL; Kysely or Prisma (rewrite of ~300 call sites
for nothing); testcontainers; `postgres.js` v4 (a below-the-API rewrite released 2026-10-29) or Drizzle 1.0 RC for this;
pgroonga/zhparser (4). Driver: **`pg` 8.23.1** with Drizzle's `node-postgres` driver (pure JS, mature). Register a type
parser so raw `count(*)` (int8) is a number, or cast to `int` in the six raw queries.

## 4. Search design on Postgres

**Contract to keep.** Substring match in any language; case and accent insensitive; all tokens must match (AND, at most
16, whitespace-split); 1-2 character tokens work (Chinese words); only accepted, non-deleted interpretation text is
indexed (P10 is enforced in TypeScript in `reindexReading`, so it is storage-independent); snippets computed in JS; no
external search service (P7).

**Design (S1).** One plain table per kind: `readings_search(seq pk -> readings.seq on delete cascade, question,
context_notes, tags, cards, interpretations, entities, doc)`, same for entities. `doc` is the columns concatenated after
a shared `foldForSearch()` in `packages/core` (NFKD, strip combining marks, lower-case; each query token is folded the
same way). Match is `doc LIKE '%tok%' ESCAPE '\'` per token, AND-ed; original columns stay for snippets;
`reindexReading` writes both. Folding in TypeScript means no `unaccent`, no `ILIKE`, and no dependence on database
locale. **Index (optional):** `CREATE EXTENSION IF NOT EXISTS pg_trgm` (a *trusted* extension: a database owner without
superuser can create it, verified) and `GIN (doc gin_trgm_ops)`; if it cannot be created, skip it and log once.

Measured on Postgres 18.6, 10,000 documents of ~1.6 KB (the SPEC 14.6 count), OrbStack on Apple silicon:

| Query | No index | With GIN trigram |
|---|---|---|
| 5-char Latin token, one hit | 9 ms (seq scan) | 0.06 ms |
| 2-char CJK token, one hit | 12 ms | 12 ms (planner picks seq scan) |
| 8-char mixed Latin/CJK, one hit | not run | 0.08 ms |
| 4-char CJK in nearly every row, `LIMIT 31` | 0.05 ms | not run |
| Size | heap 16 MB | index 36 MB (2.2x the table) |

At hobby scale the index is a nicety: plain `LIKE` meets p95 < 200 ms (about 120 ms near 100k documents, extrapolated,
not measured). Ship the table first; the index in the same migration, optional.

**Locale pitfall (verified).** With `LC_CTYPE=C` (common `initdb --locale=C`), `pg_trgm` produces **zero trigrams for
Chinese**, so the index is useless, and `ILIKE` does not fold non-ASCII. With `builtin C.UTF-8` (PG 17+), ICU or any
UTF-8 libc locale it yields 5 trigrams for `灯塔项目`. Plain `LIKE` on folded text stays *correct* in every locale. So the
server (1) runs `SELECT array_length(show_trgm('灯塔项目'),1)` at boot and warns "Chinese search will scan the table
(database created with LC_CTYPE=C)", not an error; (2) docs and compose create the database with `LOCALE_PROVIDER
builtin BUILTIN_LOCALE 'C.UTF-8' ENCODING UTF8` (verified with `CREATE DATABASE` on 17.11 and 18.6; passing it via the
image's `POSTGRES_INITDB_ARGS` is untested), which also gives code-point ordering equal to SQLite's `BINARY` for cursors.

**Relevance sort.** FTS5 uses `bm25`; trigram Postgres has no equivalent. Proposed: total token occurrences over the
square root of document length (~5 lines of SQL), ties by recency (today's tie-break). Only `search.test.ts` "pages by
relevance" (query `pentacles`) depends on order; expect to adjust fixtures, not code.

**Rejected.** `pgroonga`, `zhparser`, `pg_bigm` need server-side install: absent from the official `postgres:18-alpine`
image (checked); managed-service availability not verified. `tsvector` with `simple` does not segment Chinese, so
substring search fails. External search services break P7.

## 5. Data safety and security

### 5.1 Access, secrets, transport

- **Roles.** Default: one dedicated database and one login role that owns it (no superuser, no `CREATEDB`); document the
  three SQL lines. Hardened, optional: `seshatlas_owner` for migrations via `SESHATLAS_DATABASE_MIGRATE_URL[_FILE]` and
  `seshatlas_app` with DML only. Why: Drizzle's pg migrator (read in 0.45.4) runs `CREATE SCHEMA IF NOT EXISTS drizzle`
  and creates a bookkeeping table, so the app role needs DDL unless migrations use the owner URL. It also takes **no
  advisory lock** and reads the last migration outside its transaction, so we wrap `migrate()` in `pg_advisory_lock`.
- **TLS.** Do not trust URL `sslmode` semantics (node-postgres vs libpq equivalence not verified). Read
  `SESHATLAS_DATABASE_SSL` = `verify-full` (default for any non-loopback host), `require` or `off`, plus
  `SESHATLAS_DATABASE_CA_FILE`, and build the `ssl` object ourselves. `off` must be explicit (the compose override sets it
  for the private bridge network, with a comment). Fail closed at boot, exit 78 like other config errors.
- **Secrets.** `SESHATLAS_DATABASE_URL` and `_FILE` through the existing `secret()` helper, plus
  `SESHATLAS_DATABASE_PASSWORD_FILE` so the URL can be plain and the password a mounted secret (Docker, Kubernetes).
  The URL is never logged; startup logs `host:port/dbname`, role and TLS mode only; Settings shows the same, no password.
- **Encryption at rest** is the operator's job (encrypted volume, managed-service KMS). Documented next to the existing
  "disk encryption" note; `SESHATLAS_FIELD_KEY` (M9, in-app) works on both backends.

### 5.2 No names or text in logs (reopen S11)

Security review S11 was accepted *because* better-sqlite3 errors carry no values: "Revisit if the driver ever changes."
It changes. Verified on Drizzle 0.45.4 + `pg` 8.23.1: a unique violation throws `DrizzleQueryError` whose **message** is
`Failed query: insert into "pt" ... params: a,1` and whose cause has `detail: 'Key (id)=(a) already exists.'`. A reading's
question or an entity's name would reach pino through any `log.error({ err })` (about ten such call sites). Required: one
database-error boundary in the `Db` facade that rethrows a `DbError` with only SQLSTATE, constraint and table; a pino
`err` serializer dropping `query`, `params`, `detail`, `where`, `cause`; and a test that provokes a violation with a
marker string and asserts the marker appears in no captured log or problem response.

Store documents as `json`, not `jsonb`. Verified: `json` keeps text, key order and whitespace exactly, so mirror import
keeps its "JSON key order ... byte-identical" promise; `jsonb` reorders keys. Both support `->>` and
`json_array_elements_text` for the 17 JSON lines.

### 5.3 Purge, honestly

D1 made purge forensic on SQLite. On Postgres, deleted rows stay as dead tuples until `VACUUM`; a plain vacuum frees
space without zeroing it; WAL segments, archives, replicas, PITR backups and freed blocks may still hold the text.
Plan: purge runs in a transaction, then `VACUUM (FULL)` on the touched tables (cheap at our size; cannot run inside a
transaction), and on Postgres only the purge dialog says what is and is not erased (en and zh-CN). Encrypted volumes and
backup retention do the rest. The three file-scanning purge suites stay SQLite-only; Postgres twins assert the text is
gone from every table and from the portable dump. This is a real downgrade of a guarantee: owner question 3.

### 5.4 P7 and P10 are storage-independent: how we prove it

- Both live in TypeScript queries (`status = 'accepted' AND deleted_at IS NULL`, redaction, consent), not in SQLite
  features. The proof is running **the whole suite on both backends** (`p10.test.ts`, `privacy.test.ts`,
  `architecture.test.ts`, `pnpm guard`), not a subset.
- Add a differential smoke: import one fixture mirror (deterministic ids) into a SQLite and a Postgres instance and diff
  ~30 read-endpoint responses. This catches ordering, NULL, collation and type drift unit tests miss.

### 5.5 Backups and restore drills

- Operators keep native tools (`pg_dump`, PITR, snapshots). We document but do not ship `pg_dump`: its major version must
  be >= the server's, and a `postgresql-client-18` on a Debian image means another apt source and a version matrix.
- `seshatctl backup` on Postgres writes the same tarball with `db.sqlite` replaced by `db/`, the portable dump (6); gzip,
  age and retention are unchanged. `seshatctl backup verify <archive>` decrypts, checks per-table hashes, restores into a
  throwaway database, compares counts and deletes it: a monthly restore drill on both backends.
- Mirror export reads through the same async layer, so it works on both once ported; `mirror.test.ts` (663 lines) is the proof.

## 6. Migration paths

**Vehicle: a portable dump** (`seshatctl db export <dir>`, `db import <dir>`, `db migrate --to <url|sqlite-path>`). One
NDJSON file per table (~32), ordered by primary key, plus `manifest.json` (schema version, row counts, sha256 per file).
Driven by Drizzle's table metadata, so a new table is included without new code; written and read identically on both
backends (JSON stays text, booleans normalised, epoch ms stay numbers). FTS tables are derived and rebuilt, not dumped.
Attachments, thumbs and packs stay in the data dir.

`db migrate`: offline (refuses if the server holds the SQLite file or the advisory lock); target must be empty and at the
current migration; one transaction; `setval` on `seq` sequences; rebuilds search.

**Verification** (printed as a table, non-zero exit on mismatch; source untouched on failure): per table, source rows vs
target rows; sha256 of canonical rows re-read from the *target* vs the source hash; every attachment sha256 exists on
disk; ten sample searches (top tokens plus a Chinese one) return the same id sets on both.

**Lossy:** FTS rank order (rebuilt; ranking differs by design); SQLite internals (rowids, free pages); sessions are
dropped by default (log in again), `--keep-sessions` opts in; text with a NUL byte fails the import naming the row
(SQLite allowed it); thumbnails are regenerated. Passphrase hash, OAuth clients, grants, tokens and the ICS feed id **are
carried** (the mirror cannot do this).

**Free path before the tool exists:** `seshatctl export mirror`, set `SESHATLAS_DATABASE_URL`, `seshatctl import mirror`
(works once M11.1 lands). Mirror losses: passphrase hash (run setup again), sessions, OAuth clients and tokens (apps
reconnect), the ICS feed id (URL changes), the MCP switch. **Back to SQLite** is the same command with a `sqlite:` target;
new installs just set the URL. Guards: URL set, non-empty `db.sqlite`, empty Postgres: refuse to start ("run
`seshatctl db migrate`"). No URL but a `.storage-backend=postgres` marker in the data dir: refuse ("this folder was last
used with PostgreSQL"). Both prevent the "my journal is empty" moment after an env typo.

## 7. Operations UX

| Setting | Default | Notes |
|---|---|---|
| `SESHATLAS_DATABASE_URL` / `_FILE` | unset = SQLite file as today | `postgres://user@host:5432/db` |
| `SESHATLAS_DATABASE_PASSWORD_FILE` | unset | merged into the URL at boot |
| `SESHATLAS_DATABASE_SSL`, `_CA_FILE` | `verify-full` off-host | `off` must be explicit |
| `SESHATLAS_DATABASE_MIGRATE_URL` / `_FILE` | unset | owner role for DDL; else the main URL migrates |
| `SESHATLAS_DATABASE_POOL_MAX` | 4 | single user: one writer plus a few readers; idle 30 s, connect timeout 5 s, keepalive on |
| (fixed) | `statement_timeout` 30 s, `idle_in_transaction_session_timeout` 15 s, `application_name=seshatlas` | no knobs |

- **Compose.** `deploy/docker-compose.postgres.yml` as an override (`-f docker-compose.yml -f docker-compose.postgres.yml`):
  a `postgres:18` service, named volume, `POSTGRES_PASSWORD_FILE`, `pg_isready` healthcheck, the app's
  `SESHATLAS_DATABASE_*` and `depends_on: postgres: service_healthy`; the default file stays byte-identical. A profile in
  the main file needs `depends_on: ... required: false` (verified, Compose 5.5.0: a profile-only service in a plain
  `depends_on` invalidates the project) and cannot change the app's environment, so an override is simpler.
- **Health.** `/healthz` stays process liveness. `/readyz` already runs `SELECT 1` and returns 503 when the database is
  down: the load balancer drains, the container is not restarted for a database outage.
- **Postgres down.** Boot: retry with backoff for 60 s (compose ordering), then exit non-zero with a plain message.
  Running: `503 STORAGE_UNAVAILABLE` problem+json with `Retry-After`; the open transaction rolls back (no partial
  writes); the pool reconnects by itself; the web app says "The journal database is not reachable. Nothing was lost;
  unsaved drafts stay in this browser." No fallback to SQLite, ever. A job that fails while the database is down is
  logged (the audit table is unreachable) and the scheduler tries the next slot.
- **One instance.** At boot take `pg_try_advisory_lock` on a dedicated connection; a second instance exits with "another
  Seshatlas is using this database". Kubernetes: `strategy: Recreate`. (ADR-0025 already says two servers per data
  directory are unsupported.)
- **Settings.** A read-only "Storage" block (new endpoint beside `GET /api/backups`): "PostgreSQL 18.6, host:port/db, role,
  TLS verify-full, pool 4, migrations 0007" or "SQLite file, WAL, 14 MB"; en and zh-CN, no secrets.
- **Versions and docs.** Support 16, 17, 18 (18.6 is current, 19 is at RC1), no version-specific SQL. `docs/POSTGRES.md`:
  setup in five commands, hardened roles, TLS, Kubernetes recipe, restore drill, purge caveat.

## 8. Testing strategy and CI

- **Same suites, two backends.** The harness reads `SESHATLAS_TEST_DATABASE_URL`; Vitest gets a second project `server-pg`
  with the same `include` and that env. Each test file gets its own database via `CREATE DATABASE ... TEMPLATE
  seshatlas_template` (migrated once in `globalSetup`; per-file cost assumed tens of milliseconds, **not measured**). Test
  helpers (`rawAll`, `rawGet`, `count`) rewrite `?` to `$n`, replacing the 71 raw `$client` sites. Backend-specific tests
  use `describe.runIf(backend === ...)`.
- **Local Postgres on the owner's Mac.** OrbStack works: `/var/run/docker.sock` points at OrbStack's socket here
  (checked), and `docker compose` 5.5.0 and `docker run postgres:18-alpine` ran fine. Provide `pnpm pg:up` / `pg:down`
  (one `docker run`, port 55432) and `pnpm check:all` (SQLite then Postgres). `testcontainers` 12.2.1 would work but
  brings ~15 dependencies for what a 20-line `globalSetup` does; skip.
- **Time and cost.** SQLite server project: 48 s. The Postgres project is guessed at 1.5-2x (round trips, per-file
  databases), i.e. 70-100 s more in `check:all`. **Not measured; the spike measures it.** Plain `pnpm check` stays as
  fast as today unless `SESHATLAS_TEST_DATABASE_URL` is set; CI always sets it.
- **CI.** Add job `check-pg` to `.github/workflows/ci.yml` with `services: postgres`, matrix 16 and 18; one Playwright
  smoke on Postgres (set up, create reading, Chinese search, purge, backup); the rest of e2e stays SQLite.
- **New tests.** Differential smoke (5.4); log-leak marker (5.2); outage (stop the container mid-request); advisory lock;
  locale self-check; Postgres baseline migration; dump round trip both ways with the verification table; atomicity
  (parallel setup claims, parallel refresh rotation: exactly one wins).
- **Not on Postgres:** the three file-scanning purge suites and FTS5 token tests (SQLite-only by nature).

## 9. Proposed sub-milestones

| | Scope | Effort | Acceptance criteria |
|---|---|---|---|
| **M11.-1 Spike** | Port readings create, list, search, purge to Postgres on a branch; measure suite time | S, 2-3 days | Slice passes on both backends; real diff size known; revised estimate. **Kill rule:** if over half the touched call sites need non-mechanical change, stop and do option G |
| **M11.0 Async seam** (SQLite only) | `Db` facade, async everywhere, own `tx` with mutex, codemod, 18 atomicity fixes in SQL, repo guard, eager `PackRegistry.load()` | L, 8-12 days | All server tests green (1,144 today); no `.get()/.all()/.run()`/`$client` outside `db/`; perf test within 10%; parallel-claim tests for setup and token rotation pass; no user-visible change |
| **M11.1 Postgres core** | `pg` driver, generated `schema.pg.ts` + check, baseline migration, advisory-locked migrate, dialect helpers, config and boot guards | M, 5-7 days | App boots and passes the suite on 16 and 18 except search and backup tests; drift check in `pnpm check`; `real` and `*_ms` types right |
| **M11.2 Search and raw SQL** | `foldForSearch`, search tables, optional trigram index, 17 JSON lines, 18 raw queries, NULL/collation fixes | M, 5-7 days | English and Chinese (1, 2, 3+ characters, accents, full-width) fixtures give identical id sets on both; p95 < 200 ms on the 10,000-reading perf seed; locale warning works |
| **M11.3 Dump, backup, migrate** | `db export/import/migrate`, backup via dump, `backup verify`, mirror on Postgres | M, 5-7 days | SQLite to Postgres to SQLite round trip with every verification row green; age-encrypted backup restores into both; mirror round trip passes on both |
| **M11.4 Security and ops** | DB error boundary and log serializer, roles doc, TLS, secrets, advisory lock, outage behaviour, `/readyz`, Settings block, compose override, `docs/POSTGRES.md`, ADRs, S11 updated | M, 4-6 days | Log-leak and TLS fail-closed tests; outage gives 503 with no partial write; second instance refused; compose override passes a container smoke test on OrbStack |
| **M11.5 Hardening** | Purge on Postgres (`VACUUM FULL`, dialog copy), differential smoke, CI job, Playwright smoke, soak | S-M, 3-5 days | CI green on 16 and 18; purge copy reviewed in en and zh-CN; four weeks of the owner's own journal on Postgres without a surprise |

Total about 33-48 agent-days. M11.0 can ship alone (a stop point). M11.2 and M11.3 can run side by side after M11.1.

**Decide before starting:** questions 1-3 and 8 below; whether M11.0 may touch ~125 files while other milestones are in
flight (schedule a quiet window; AGENT-RULES assume small edits); an ADR for "SQLite default, Postgres opt-in, one
instance" and one reopening S11; who owns `db/` during M11.

## 10. Questions for the owner (recommended default first)

1. Is the motive NAS/Kubernetes volumes or a shared database host, rather than "managed backups"? **Default: run the 2-3
   day spike, then decide.** (yes = spike / no = do only the smaller things in 1.3 and park M11)
2. Support Postgres 16, 17 and 18 only (tested on 16 and 18)? **Default: yes.**
3. Is it acceptable that purge on Postgres is a logical delete plus a table rewrite, with a plain warning, instead of
   the forensic guarantee SQLite gives? **Default: yes** (a); or block purge on Postgres (b).
4. Migration: build the portable dump (`db export/import/migrate`; lossless, sessions dropped) or rely on the mirror
   only (lossy: passphrase reset, apps reconnect)? **Default: dump (a).**
5. Is a simpler relevance sort on Postgres (occurrence-count rank, not `bm25`) acceptable? **Default: yes.**
6. Backup on Postgres: portable dump plus files in our tarball, operators use their own `pg_dump`/PITR, no `pg_dump` in
   the image? **Default: yes** (a); or ship the Postgres client (b).
7. Compose: a separate `docker-compose.postgres.yml` override rather than a profile in the main file? **Default: override (a).**
8. May M11 add exactly one runtime dependency (`pg`), and no Kysely, testcontainers or PGlite? **Default: yes.**

Decided by default, tell me if wrong: one server instance per database; no automatic migration; no silent fallback;
`json` not `jsonb`; a Postgres baseline migration instead of replaying SQLite history; SPEC and README untouched (a SPEC
14.2/14.8 update for `SESHATLAS_DATABASE_*` and "Postgres optional" is the owner's to make).

## Appendix A. What was verified, and what was not

**Verified by running something (2026-11-04):**
- Section 2 counts: `grep -c` per pattern (non-test vs `*.test.ts`) plus two TypeScript-compiler-API scripts in the session
  scratchpad (call graph by name; functions with 2+ statements). Call-graph numbers are heuristic; the lower bound
  (identifier calls only) was 328 functions in 70 files.
- Drizzle 0.45.4: awaiting a sync SQLite query works; an async transaction callback on better-sqlite3 throws. With `pg`
  8.23.1 on Postgres 18.6: `IN ${array}` expands; raw `count(*)` is a string; `DrizzleQueryError` message and
  `cause.detail` carry bound and key values; pg `real` is float4 (source); the pg migrator takes no advisory lock (source).
- Postgres 17.11 and 18.6: `json` vs `jsonb`; NUL byte rejected; NULL ordering; `pg_trgm` trusted and creatable by a
  non-superuser owner; CJK trigrams under `C`, `builtin C.UTF-8`, ICU and libc `C.UTF-8`; the `LIKE` timings in 4;
  `uuidv7()` only in 18 (not needed); data checksums on by default in 18.
- PGlite 0.5.15 (Postgres 18.6, `C.UTF-8`, CJK trigram works, 2.1 s boot, 26 MB); Compose 5.5.0 profile behaviour;
  sqlite.org/wal.html (fetched).
- Server Vitest project: 63 files, 1,144 tests, 48 s. One test failed during my run in an OAuth suite; not investigated,
  unrelated to this study.

**Not verified (assumptions):** every effort figure; Postgres suite wall time and the per-file `CREATE DATABASE ...
TEMPLATE` cost; node-postgres `sslmode` vs libpq; `POSTGRES_INITDB_ARGS` for the builtin locale; managed-service
availability of `pg_bigm`/`pgroonga`/`zhparser`; `sqld` maintenance status; Drizzle 1.0 RC behaviour beyond its release
notes; `VACUUM (FULL)` runtime on a large journal; how much of the codemod is really mechanical.

Sources: orm.drizzle.team (transactions, upgrade-v1), drizzle-orm discussion #6356, postgresql.org/support/versioning,
postgres.js v4.0.0 release notes, pglite.dev, the libSQL README, litestream.io, sqlite.org/wal.html, node-postgres docs.

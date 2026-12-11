# M11: PostgreSQL storage and the SQLite-to-PostgreSQL migration pathway

> **Banner, 2026-12-12.** This file is the plan as it was written (2026-11-04 and 2026-11-06) and is kept as written. **M11 has been built**
> since the owner's go of 2026-12-09 (state, tracks and what is open: `docs/handoffs/m11-status.md`; operator guide: `docs/POSTGRES.md`).
> Where the text below disagrees with the list here, the list is what happened:
> - PostgreSQL **19** is the only supported version; there is no 16, 17 or 18, and no two-version CI matrix (AGENT-RULES decision 31a, ADR-0142).
> - The container runtime is **kiri**, not OrbStack (decision 31b).
> - A purge deletes in one transaction and then rewrites the touched tables with a plain **`REPACK`**, not `VACUUM (FULL)` (deprecated in 19);
>   the dialog says what is not erased (ADR-0157; the owner's answer to question 3, option a).
> - Legacy rows that PostgreSQL refuses (U+0000, an unpaired surrogate escape): the move refuses and names the row, `seshatctl db migrate
>   --clean` mends the copy and prints a report, and an input rule on BOTH backends drops U+0000 and turns an unpaired surrogate into U+FFFD
>   when a person saves text (the owner's decision; ADR-0156).
> - The search tables exist: `readings_search` and `entities_search` with a folded `doc` column and a GIN `pg_trgm` index, made by migration
>   `0001_search` (PostgreSQL only, no SQLite twin). Relevance is `searchScore` in TypeScript over the newest 2,000 matches, not `bm25` and not
>   a count over all matches (ADR-0140, ADR-0150).
> - `json` columns became `text` plus a codec, every `integer` a `bigint`, and there are no repository modules (ADR-0138, ADR-0139).
> - The move is `seshatctl db export|import|verify|migrate` (ADR-0145, ADR-0151) and a backup on PostgreSQL is the portable dump plus a
>   manifest, not `pg_dump` (ADR-0152).
> - The login of the app is a role that cannot change the schema, and TLS has three modes that fail closed (ADR-0153).

Status: **Planned. The migration pathway is a standing requirement since 2026-11-06; Postgres storage itself is built in M11
after M10; MU comes after M9.** The pathway part is enforced from today (guard, rules, ADR-0060). The storage part is
ideation: nothing of it is built. SQLite stays the default and the zero-setup path in every option below.

Written 2026-11-04 (study), rewritten 2026-11-06 after the owner decision. Counts marked "today" come from
`node scripts/check-sql-portability.mjs --report` and `grep` on 2026-11-06; counts marked 2026-11-04 come from the first
study and were not redone. Library facts (Drizzle 0.45.4, `pg` 8.23.1, Postgres 17.11 and 18.6, PGlite) are from that study.

> **Update, 2026-12-09: approved and started.** The owner said "According to the specs, please do M11" (AGENT-RULES decision
> 31); progress is in `docs/handoffs/m11-status.md`. Changes to the text below, folded in by the final docs sweep:
> PostgreSQL **19** is the only supported version (the text says 16, 17 and 18: question 2 is answered and the CI matrix is
> one version); the container runtime is kiri, not OrbStack; PostgreSQL `json` columns are replaced by `text` plus a codec
> (section 5.3: `json` has no equality operator, `jsonb` reorders keys); every SQLite `integer` is a `bigint` there; there are
> no per-aggregate repository modules (section 5.5 stage 1 is replaced by the `Db` facade and a guard, ADR-0138); purge on
> PostgreSQL is delete, rewrite the tables, and say plainly what is not erased (question 3, answered: option a).
>
> **Owner decision, 2026-11-06:** "Multi user after M9, safe migration pathway from SQLite to Postgres required and should
> be maintained long-term."
>
> What it changes:
> - Postgres is no longer parked (AGENT-RULES decisions 21 and 24 are superseded; M11 is planned, not approved to start).
> - The pathway is a **standing requirement**: from today every schema change, migration and query keeps a safe move from
>   SQLite to PostgreSQL possible, and a script (`pnpm portability`, inside `pnpm check`) enforces it. It is not left to memory.
> - Nothing of Postgres **storage** is built now. M7 and later have not started; M11 comes after M10.
> - Multi-user (`docs/ideas/multi-user.md`) is wanted after M9, so a bigger and busier database is now the expected
>   long-term case, which is the main reason to keep the road open.

## 1. Read this first

- **What is enforced today.** A guard counts SQLite-only constructs per file and fails `pnpm check` when a count grows
  past `scripts/sql-portability-baseline.json`. Every entry in that file has a written reason. The rules are in
  `docs/AGENT-RULES.md` ("Database portability") and ADR-0060. Cost to an ordinary change: none, unless it adds
  `json_extract`, `rowid`, FTS SQL, a PRAGMA and the like, and then it says why in one sentence.
- **What is deferred to M11.** The Postgres driver, the async data layer, `seshatctl db migrate`, search on Postgres.
- **The single biggest structural fact.** better-sqlite3 is synchronous; every Postgres driver is async. Today 354
  Drizzle terminal calls (`.get()/.all()/.run()`, `db.run(sql...)`) in 52 files and 45 synchronous `.transaction(...)`
  callbacks in 17 files assume that nothing can interleave. That conversion is about a quarter of M11 and is the
  main risk (section 5.4). Section 5.5 spreads it over the milestones in between instead of one big bang.
- **The road exists already, partly.** The plain-file mirror leaves SQLite with no database at all, but it drops the
  passphrase hash, sessions and all OAuth state (3.1). The backup keeps everything but only as a SQLite file. Neither is a
  safe, complete move between databases; the portable dump in 3.2 is the missing piece.
- **Effort.** About 34-52 agent-days in total (section 7), of which 1 day is done (guard and docs) and 30-46 is M11 proper.
  Medium-low confidence; everything except the guard is unmeasured.
- **Biggest risks.** (1) Synchronous code was silently atomic and `await` makes it racy (setup claim, token rotation).
  (2) A real journal holds values SQLite tolerated and Postgres refuses (text in integer columns, NUL bytes, bad JSON text),
  found only at migration time. (3) The guard is a regex tripwire: it cannot see NULL ordering, case rules or collations.
  (4) A permanent double test matrix. (5) Purge cannot promise forensic erasure on Postgres.

## 2. What ties the data layer to SQLite today (measured 2026-11-06)

Scanned: 117 non-test TypeScript files in `apps/server/src` (test files and the helpers `testing.ts`, `fixtures-*.ts`,
`test/` left out) and 12 migration files (547 lines) in `apps/server/drizzle`. Schema: 34 tables, 33 indexes, 6 unique
indexes, 40 foreign keys, 2 FTS5 virtual tables in hand-written migrations. 94 server test files.

### 2.1 Counts by pattern (from the guard's `--report`)

| Guard pattern | What it is | Count | Files | Where it is |
|---|---|---:|---:|---|
| `sync-call` (info) | Drizzle `.get()/.all()/.run()` and `db.`/`tx.` `run/all/get/values(` | 354 | 52 | everywhere |
| `sync-transaction` (info) | `db.transaction((tx) => ...)` with a synchronous callback | 45 | 17 | auth, oauth, entities, readings, llm, mcp... |
| `fts-table` | `*_fts` tables, `VIRTUAL TABLE`, `fts5`, FTS5 `secure-delete` | 25 | 10 | 2 migrations, `db/open.ts`, `search/fts.ts`; the other 6 source files are leaks (below) |
| `json-fn` | `json_extract` 12, `json_each` 5, `json_group_array` 1 | 18 | 10 | `entities/purge.ts` 6, `entities/store.ts` 3, `llm/bundle.ts` 2, 7 files with 1 |
| `rowid` | FTS5 rowid joins and deletes (`= readings.seq`) | 14 | 10 | 8 source files, 1 migration, `search/fts.ts` |
| `pragma` | 5 at open (WAL, foreign_keys, synchronous, busy_timeout, secure_delete), 2 `wal_checkpoint(TRUNCATE)` after purges | 7 | 3 | `db/open.ts` 5, `entities/purge.ts`, `readings/routes.ts` |
| `raw-handle` | `$client`: 2 closes, 2 checkpoints, backup snapshot, type | 6 | 6 | `main.ts`, `lib.ts`, `backup/backup.ts`, 2 purge paths, `db/open.ts` |
| `driver-import` | `better-sqlite3`, `drizzle-orm/sqlite-core` | 5 | 2 | `db/open.ts`, `db/schema.ts` |
| `autoincrement` | `seq` keys (2 in `schema.ts`, 2 in migrations) | 4 | 3 | `readings.seq`, `entities.seq` |
| `fts-match` | `MATCH`, `bm25()` | 2 | 1 | `search/fts.ts` only |
| `like` | `LIKE ... ESCAPE` fallback for 1-2 character tokens; one `like()` audit filter | 2 | 2 | `search/fts.ts`, `mcp/queue.ts` |
| `raw-statement` | `.prepare(`, `client.exec(` | 2 | 2 | `db/open.ts`, `backup/backup.ts` |
| `schema-default-sql` | `.default(sql\`'[]'\`)` | 1 | 1 | `schema.ts` |
| `string-fn` | `instr()` (Postgres: `strpos`) | 1 | 1 | `search/routes.ts` |
| `vacuum` | `VACUUM INTO ?` for backups | 1 | 1 | `backup/backup.ts` |
| Zero today | `INSERT OR`, `strftime/datetime/julianday/unixepoch`, `COLLATE`, `WITHOUT ROWID`, `STRICT`, `GLOB`, `ATTACH`, `sqlite_master` (non-test), `BEGIN IMMEDIATE`, `last_insert_rowid`, `changes()`, `LIMIT a, b`, `->`/`->>`, generated columns, triggers, views | 0 | 0 | the guard keeps it at 0 |

Other facts: `sql\`...\`` templates 110 lines in 22 files (most are portable `coalesce`, `IN`, `EXISTS`); `onConflict*` 11 in 7
files (builder, portable); `ORDER BY` in raw SQL 9, builder `orderBy(` 61; `LIMIT n OFFSET m` in 2 places (standard form), the
rest keyset cursors; one integer boolean in raw SQL, `e.is_client = ${... ? 1 : 0}` in `entities/list.ts:55` (Postgres wants `true/false`;
no pattern can find these). Tests: 39 `*.test.ts` files use `$client` directly (102 lines in 50 files overall) and `.prepare(`
114 times; they stay SQLite-only and get helpers in M11 (6.4).

**FTS is not isolated yet.** The adapter `search/fts.ts` holds the `MATCH`/`bm25` side, but index SQL also sits in 6 other
files (writes and deletes in `readings/store.ts`, `entities/store.ts`, `entities/purge.ts`, `readings/routes.ts`; reads in
`readings/list.ts`, `entities/list.ts`) and `rowid` joins in `llm/bundle.ts` and `mcp/tools-readings.ts`. Each is a baseline
entry with its reason; folding them into `search/fts.ts` is stage 1 of section 5.5.

### 2.2 The synchronous fact, in plain words

Drizzle's SQLite dialect has a sync mode; its Postgres dialect has none, every query is a Promise (checked 2026-11-04, Drizzle
0.45.4). `await` on a sync SQLite query works, so code can be made `async` while still on SQLite. But
`db.transaction(async (tx) => ...)` on better-sqlite3 throws `Transaction function cannot return a promise`. So Postgres means:
every function that touches the database becomes `async` (about 330-370 functions in 70-75 files, 2026-11-04 estimate), every
transaction body becomes async, and every sequence that was atomic only because JavaScript could not interleave now has
`await` points. 56 functions run 2+ statements outside a transaction, 18 of them mixing reads and writes (auth, OAuth store
and permissions, entities, llm records, mcp); those 18 need an audit (2026-11-04).

### 2.3 Already portable

Ids are text UUIDv7. Instants are RFC 3339 text; 25 `*_ms` integer columns hold epoch milliseconds for ordering (bigint in
Postgres). Plain B-tree indexes, one partial unique index, no views, no triggers, no generated columns, no `AUTOINCREMENT`
except two integer `seq` keys. 8 boolean columns go through one `bool()` helper, 37 JSON columns through one `json()` helper
(JSON stored as text). Attachments are files named by sha256, not blobs. 46 `integer()` and 2 `real()` columns.

### 2.4 Traps that no grep finds (Postgres behaves differently; verified 2026-11-04 unless marked)

`ORDER BY x ASC` puts NULL last (SQLite: first); raw `count(*)` arrives as a string; Drizzle's pg `real` is a 4-byte float
(use `doublePrecision` for `rotation_deg`); text with a NUL byte is an error (no application check found today by grep);
`GROUP BY` with a non-grouped column is an error (`search/routes.ts` `tagCounts`); `IN ()` with an empty list is an error;
`LIKE` is case-sensitive; default collations are not byte order, which matters for the `(occurred_ms, id)` and `name_key`
cursors; sequences need `setval` after a bulk load; SQLite accepts any value in any column (type affinity), Postgres does
not. The guard cannot see these; the rules in section 4 and the differential tests in 6.4 cover them.

## 3. The pathway

### 3.1 Exits and entries that exist today

| | Mirror (`seshatctl export/import mirror`, nightly) | Backup (`seshatctl backup`, nightly, age optional) |
|---|---|---|
| Database independent | Yes: Markdown and YAML files | No: a `VACUUM INTO` copy named `db.sqlite` |
| Carries | Readings with every child row (pending, rejected and deleted interpretations, predictions, follow-ups, revisions, exports, attachments with files, context snapshots, mentions), entities with aliases, stories, links, consent, pseudonym counters, every installed pack, the settings document, personal overlays and annotations, user prompts, audit events, tombstones | All 34 tables and the FTS tables byte for byte, plus `attachments/`, `thumbs/`, `packs/` |
| Lacks | Passphrase hash, sessions, ICS feed id, the MCP switch, all 7 OAuth tables (clients, requests, grants, codes, permission requests, scope usage, tokens), FTS (derived), thumbnails (derived) (ADR-0009, ADR-0007) | Session secret and config (env, not data); not readable by anything but SQLite; a `seshatctl` restore command does not exist (restore is: decrypt, extract into an empty volume) |
| Import | Only into an empty database (no user, no readings) | Replaces the data dir |
| Use for the pathway | The lossy fallback exit, the only one that works if nothing else does | The safety copy before any migration |

Conclusion: today a move to another database loses logins and connected apps (the user sets a passphrase again and apps
reconnect). That is acceptable as a fallback, not as "safe". The dump below carries everything except derived data.

### 3.2 `seshatctl db migrate`: design (built in M11.3, not now)

Same code as `db export` and `db import`, which are its two halves and also the safety valve (3.3). Offline: the server is
stopped. Source and target are adapters (SQLite file, Postgres URL), so the reverse direction is the same tool.

1. **Dry run (`--dry-run`).** Runs steps 2 and the counts of step 4, writes nothing anywhere, prints the plan and what would be
   dropped, exits non-zero if any check fails. Always run first.
2. **Preflight, each a named check with a plain message:**
   - server not running (the CLI refuses when the SQLite file or the Postgres advisory lock is held);
   - source at the **current migration** (journal hash equals the tool's build; else "start this version once so it migrates");
   - **schema hash**: sha256 over `(table, column, type, nullable, pk)` read from the Drizzle schema, from the source
     catalog and from the target catalog; any difference refuses;
   - target reachable, Postgres 16-18, empty (only the bookkeeping table), `pg_trgm` creatable (warn if not), locale check (4.3);
   - free disk at least 2x the source file in the temp folder; every attachment sha256 file exists in the data dir;
   - **data fitness scan** of the source: `integrity_check`, `foreign_key_check`, every value has the storage class its column
     declares (`typeof`), no NUL byte in text, every JSON column parses. Failures name table and primary key, never the value.
3. **Backup first.** `seshatctl backup` of the source, same code path, must succeed and be non-empty. No flag skips it.
4. **Copy.** Tables in dependency order from the foreign-key graph (a test fails on a cycle). Per table: rows streamed in
   primary-key order, in batches (default 500); **one target transaction per batch**, which also writes `(table, last key, rows,
   batch hash)` to a `_seshatlas_migrate` progress table. Values are mapped from the Drizzle column kinds: text to text, integer
   to integer or bigint, `bool()` to boolean, `json()` text to `json` (never `jsonb`, which reorders keys), real to double precision.
   Dropped by default: sessions (`--keep-sessions` copies them; token hashes are SHA-256, so they stay valid). Kept: passphrase
   hash, ICS feed id, MCP switch, all OAuth state. After the load: `setval` for every `seq`, then the search index is rebuilt from
   the data by the app's own reindex code (derived, never copied).
5. **Verify** (printed as a table, non-zero exit on any mismatch; the target is not declared ready otherwise):
   - rows per table, source against target;
   - **per-table checksum**: sha256 of canonical rows (Drizzle column order, JSON canonical form, integers as decimal text) in
     primary-key order, computed on the source and again by **re-reading the target**, never from memory;
   - **sampled round trips**: every k-th row by primary key (deterministic, no randomness, P1) of readings, entities and
     interpretations read through the app's data layer on both sides and compared as API objects;
   - search: indexed rows equal eligible rows; ten sample searches (top tokens plus one Chinese) return the same id sets;
   - foreign keys valid, `seq` sequences at or above their maxima, accepted-and-live interpretation count equal (P10 view).
6. **Source untouched.** The SQLite file is opened read-only and never written, renamed or deleted. Rollback before the first start
   on Postgres is: unset `SESHATLAS_DATABASE_URL`. After the first writes on Postgres, rollback is the reverse path (3.3), because
   the SQLite file is then stale.
7. **Resumable and idempotent.** A failed run leaves the progress table; `--resume` continues after the last committed batch,
   `--restart` drops what a previous migrate created (only if its progress table is present) and starts over. Re-running on a
   finished migration only re-verifies. `--via <dir>` keeps the NDJSON dump (one file per table, `manifest.json` with schema
   hash, tool version, counts and sha256 per file), which can be inspected with `jq` and re-imported.

Boot guards (they prevent "my journal is empty" after an environment typo): URL set, non-empty `db.sqlite`, empty Postgres:
refuse to start and say "run `seshatctl db migrate`". No URL but a `.storage-backend=postgres` marker (written at the first
successful start on Postgres): refuse, "this folder was last used with PostgreSQL".

### 3.3 The reverse path: Postgres to SQLite (safety valve)

`seshatctl db migrate --from postgres://... --to sqlite:<data dir>` is the same tool with the adapters swapped. The target is a
new SQLite file created by the normal `openDb`, so Drizzle migrations and FTS5 tables exist; rows are inserted in the same
order; search is rebuilt; the same verify table runs. `db export <dir>` alone gives a Postgres operator an NDJSON dump at any
time, readable without Seshatlas. Why it matters: it makes the move to Postgres reversible, so the owner can try it. What it
costs: the Postgres schema must be at the same migration level (the schema hash check), and FTS ranking differs by design.
A standing test (M11.3) runs SQLite, dump, Postgres, dump, SQLite and compares every table checksum: any later change that
breaks the round trip fails CI.

## 4. Rules for every migration and query (the portable subset)

Enforced by `scripts/check-sql-portability.mjs` where a regex can see it, by review and the differential tests elsewhere.

### 4.1 Schema and migration files

| Rule | Why |
|---|---|
| `schema.ts` uses only `sqliteTable`, `text`, `integer`, `real`, `index`, `uniqueIndex`, `primaryKey` and the local `bool()` and `json()` helpers. No `blob`, `numeric`, `customType`, generated columns, views, triggers, collations, `mode: 'timestamp'`. | The Postgres schema is generated from it (5.1); these types map one to one |
| Ids are text (UUIDv7 or ULID). The only integer keys are the `seq` columns that exist for the search index. | `AUTOINCREMENT` becomes an identity column |
| Instants are RFC 3339 text; ordering columns are `*_ms` integer epoch milliseconds. Never `CURRENT_TIMESTAMP`, `datetime('now')`; the app computes the time and binds it. | The same bytes on both databases |
| JSON is stored as text through `json()`, parsed in TypeScript. A new need to filter inside JSON gets a join table or a real column. | `json_extract` and Postgres `->>` differ |
| Values written match the declared type (no text in an integer column, no NUL in text). | Postgres is strict where SQLite is lenient |
| A migration is generated by `drizzle-kit` under the `.lock` rule, never edited afterwards, and SQLite-only DDL in it (virtual tables, PRAGMA, table rebuild with PRAGMA) needs a baseline entry. | History is SQLite-specific; the Postgres side starts from one generated baseline (5.1) |

### 4.2 Queries

- Drizzle builder first. Raw `sql` only for expressions both databases share: `coalesce`, `cast(x as integer)`, `IN`, `EXISTS`,
  `CASE`, `||`, `count`. Bound parameters only; never build SQL from user text.
- Every `ORDER BY` has a total order and states `NULLS FIRST` or `NULLS LAST` for nullable columns (both databases accept it).
- Upsert with `onConflictDoUpdate/DoNothing`, never `INSERT OR`. Count with `cast(count(*) as integer)` or Drizzle `count()`.
- Case and accent folding happens in TypeScript on both sides (`name_key` columns, `foldForSearch`), never `COLLATE NOCASE`,
  `LIKE` as a case-insensitive match, or `ilike`.
- No `rowid`, no reliance on the order of an unordered `SELECT`, no `typeof()`.
- State changes that must happen once (claim a setup code, redeem an auth code, rotate a refresh token) are one statement:
  `UPDATE ... WHERE state = 'x'` and check the row count. Transaction bodies are short and contain no I/O.
- New data access goes through the aggregate's repository module and is `async` from day one (5.5).

### 4.3 Where SQLite-only code may live

Only in named adapters, listed in `scripts/sql-portability-baseline.json` under `adapters`: `db/open.ts` (driver, PRAGMAs, FTS5
secure-delete), `db/schema.ts` (the SQLite schema), `search/fts.ts` (FTS5 query side). Anything else needs an `entries` row with
`file`, `pattern`, `max` and a `reason` that says why and what replaces it in M11. Rows are a ratchet: when you remove a use, the
guard prints a note to lower `max`.

### 4.4 What the guard does and does not do

Does: scans 12 migrations and 117 sources in about 50 ms; 23 gated patterns plus 2 informational (the sync counts, printed on
every run so the trend is visible); fails on growth with the exact line to add or the way to fix. Does not: parse SQL, see
boolean `1/0`, NULL order, LIKE case rules, collation or JSON path semantics, or whether a baseline reason is true. A reviewer
reads new baseline rows like a security exception. From M11.1 on, the Postgres test project is the real check.

## 5. Getting the code ready

### 5.1 Schema: one source, a generated twin

`schema.ts` stays the source of truth (it carries the types). M11.1 adds `scripts/gen-pg-schema.mjs` that reads its small
vocabulary (4.1) and writes `schema.pg.ts` (`*_ms` to `bigint({mode:'number'})`, `bool()` to `boolean`, `json()` to `json`,
`real` to `doublePrecision`, `seq` to identity); `pnpm check` runs it with `--check` like `schemas:check`. The Postgres history
starts from **one baseline migration** of the schema at cutover, not a replay of SQLite steps; from then on each schema change
generates both migrations, under the same `.lock`. Rejected: a runtime-switched table factory (loses types), Drizzle 1.0 RC.

### 5.2 Search: one interface, two implementations

Contract to keep: substring match in any language, case and accent insensitive, all tokens must match (at most 16), 1-2
character tokens work (Chinese words), only accepted non-deleted interpretation text is indexed (P10, enforced in TypeScript),
snippets computed in JavaScript, no external service (P7).

Target interface (stage 1): `indexReading`, `removeReading`, `indexEntity`, `removeEntity`, `matchReadings(tokens)`,
`matchEntities(tokens)`, `rebuild()`, `eraseDeleted()`. Callers never see `rowid`, `MATCH` or a `_fts` name. SQLite implements
it with FTS5 as now.

Postgres equivalent: one plain table per kind (`readings_search(seq pk, question, ..., doc)`), `doc` = the columns folded by one
shared `foldForSearch()` in TypeScript (NFKD, strip marks, lower-case); a token matches with `doc LIKE '%tok%' ESCAPE '\'`,
AND-ed. Optional `pg_trgm` extension (trusted, creatable by a database owner) with a GIN trigram index. Why not `tsvector`:
the `simple` configuration does not segment Chinese, so substring search fails; it is the right tool only for Latin word
search or ranking, and the trigram index plays the role the FTS5 `trigram` tokenizer plays today.

CJK consequences (measured 2026-11-04, Postgres 18.6, 10,000 documents of 1.6 KB): 5-character Latin token 9 ms without index,
0.06 ms with; 2-character Chinese token 12 ms either way (trigrams need 3 characters, the planner scans); index 36 MB against a
16 MB table. With `LC_CTYPE=C`, `pg_trgm` yields **zero trigrams for Chinese**, so the index is useless; plain `LIKE` on folded text
stays correct. Boot runs `show_trgm('灯塔项目')` and warns; docs create the database with `LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`.
Ranking changes: FTS5 `bm25` becomes occurrence count over the square root of length, ties by recency; only the "pages by relevance"
test cares. `pgroonga`, `zhparser`, `pg_bigm` are not in the official image.

### 5.3 JSON, time, booleans, ids

Postgres `json` (not `jsonb`) keeps text, key order and whitespace, so mirror import keeps its byte-identical promise. The 18
`json-fn` uses are replaced at the seam by join tables (`reading_mentions` exists) or dialect helpers (`jsonText`,
`jsonArrayHas`). Booleans and times need nothing: they are already `bool()` and text or epoch milliseconds.

### 5.4 Sync to async: what exactly changes

(1) Every data function gets `async` and callers `await`; mechanical, done with a TypeScript-API codemod (about 70 source and 55
test files). (2) `db.transaction` becomes our own `db.tx(fn)`; on SQLite an async mutex plus a rule that a body awaits only
database calls, on Postgres a pool plus the same mutex around write transactions, which keeps today's single-writer behaviour.
(3) The 18 mixed read-write functions are fixed **in SQL** (`ON CONFLICT`, unique constraints, `UPDATE ... WHERE state` with a row
count), which also hardens SQLite. (4) Tests: a test fails if a transaction stays open across a timer turn; parallel-claim tests
for setup and token rotation. (5) Never a sync-over-async bridge (`Atomics.wait` blocks the event loop).

### 5.5 Staged plan: reach async without a big bang

| Stage | When | What | Rule that keeps it honest |
|---|---|---|---|
| 0 | done 2026-11-06 | guard, baseline, rules, this document | `pnpm check` |
| 1 | opportunistic, with every milestone that touches an aggregate (readings, entities, interpretations, oauth, sessions, llm records, audit...) | one repository module per aggregate (`readings/repo.ts`...): `async` functions taking and returning plain objects, no Drizzle types in signatures, **one** implementation on Drizzle; FTS SQL moves into `search/fts.ts`; raw `$client`, PRAGMA and `json_*` uses move behind named functions | touching a file with a baseline entry for something the repo could own: shrink `max` |
| 2 | first quiet window after M10 (M11.0) | codemod the remaining sync callers, `db.tx`, atomicity fixes, a repo guard (`.get()/.all()/.run()/$client` only under `db/` and `*/repo.ts`) | the tests that already exist (1,000+) run unchanged |
| 3 | M11.1-2 | Postgres implementation of the few dialect helpers and of the adapters; the repos do not change | the whole suite on both databases |

This changes the 2026-11-04 advice "no repository layer". The objection then was two full adapters of about 100 operations. Here
a repository is only an organising and async boundary with a single implementation; dialect differences stay in about ten
helpers in `db/dialect.ts` (`jsonText`, `jsonArrayHas`, `strpos`, search match and write, `rows/row`, `lockWrite`). It also gives
multi-user's scope guard (`check-user-scope.mjs`) one place to look. Do it where a file is edited anyway; no refactor-only
commits are required.

## 6. Postgres storage in M11 (condensed)

### 6.1 Architecture: option A, trimmed

A `Db` facade (`kind`, `q` the Drizzle db, `tx(fn)`, `rows/row`, `close()`); generated `schema.pg.ts`; `db/dialect.ts`;
driver **`pg` 8.x** with Drizzle's node-postgres driver (pure JavaScript, bundles). One server process per database, enforced
by `pg_try_advisory_lock` (ADR-0025 already says two servers per data dir are unsupported); Kubernetes uses `Recreate`.
Support Postgres 16, 17, 18. No silent fallback to SQLite, ever.

| Rejected | Why |
|---|---|
| Two full repository adapters (old option C) | rewrites 18k lines and doubles every SQL |
| Postgres as write-through replica (D), PGlite (E1), libSQL/sqld (E2) | deliver neither a shared database nor a stable operator story; E2 pays the same async cost |
| Kysely, Prisma, testcontainers, `postgres.js` v4, Drizzle 1.0 RC | a rewrite of about 300 call sites or churn, for nothing |
| `pg_dump` inside the app image | its major version must be >= the server's; operators keep their own tools |

### 6.2 Security and data safety

- **S11 reopens** (security review: "revisit if the driver ever changes"). Drizzle + `pg` errors carry bound values in the message
  and `cause.detail`; a name or question would reach the log. Needed: one database-error boundary rethrowing only SQLSTATE,
  constraint and table; a pino `err` serializer dropping `query`, `params`, `detail`, `where`, `cause`; a test with a marker string.
- **Access and transport:** one dedicated database and login role; optional separate migration role; TLS `verify-full` by default
  off-host, `off` only explicit; URL and password through the existing `secret()` helper; never logged.
- **Purge, honestly.** SQLite purge is forensic (secure_delete, FTS5 secure-delete, WAL checkpoint). On Postgres, deleted rows are
  dead tuples until vacuum and WAL, replicas and backups may keep the text. Plan: purge in a transaction, then `VACUUM (FULL)` of
  the touched tables, and a purge dialog that says what is and is not erased (en, zh-CN). A real downgrade: question 3.
- **P7 and P10 are storage-independent** because they live in TypeScript queries; proof is the whole suite on both backends, the
  existing architecture and guard tests, and a differential smoke (one fixture mirror imported into both, about 30 read
  endpoints diffed).

### 6.3 Operations

| Setting | Default |
|---|---|
| `SESHATLAS_DATABASE_URL` / `_FILE` | unset = SQLite file as today |
| `SESHATLAS_DATABASE_PASSWORD_FILE`, `_SSL`, `_CA_FILE`, `_MIGRATE_URL`, `_POOL_MAX` | unset; `verify-full` off-host; pool 4 |

`deploy/docker-compose.postgres.yml` as an override file; `/readyz` already runs `SELECT 1` (503, no restart on a database outage);
boot retries 60 s then exits with a plain message; while running, `503 STORAGE_UNAVAILABLE` with `Retry-After`, no partial write;
Settings shows a read-only "Storage" block. `docs/POSTGRES.md` and `docs/DEPLOY.md` get the recipes (not written now).

### 6.4 Tests and CI

Same suites on two backends: a second Vitest project `server-pg` with `SESHATLAS_TEST_DATABASE_URL`, one database per test file
from a migrated template; helpers replace the 114 raw `.prepare(` calls and the test-side `$client` uses; the file-scanning purge suites and FTS5
token tests stay SQLite-only. CI job `check-pg` on 16 and 18 and one Playwright smoke on Postgres. Local: OrbStack, `pnpm pg:up`.
Time, per-file database cost and the suite on Postgres are **not measured**; the spike measures them.

## 7. Effort (agent-days), sub-milestones, risks

| Step | Scope | Acceptance | Effort |
|---|---|---|---|
| **P0 Guard and rules** (done) | `check-sql-portability.mjs`, baseline (41 entries, 3 adapters), test, AGENT-RULES block, ADR-0060, this document | `pnpm check` green with the guard; growth fails with instructions | 1 |
| **P1 Seam per aggregate** | stage 1 of 5.5, spread over M7-M10 and MU; about 0.5-1 day per milestone that touches an aggregate | baseline `max` values only fall; repos exist for readings, entities, oauth, sessions | 3-5 |
| **M11.-1 Spike** | readings create, list, search, purge on Postgres on a branch; measure suite time | slice passes on both; real diff size known. **Kill rule:** if over half the touched call sites need non-mechanical change, stop and re-plan (not park) | 2-3 |
| **M11.0 Async seam** (SQLite only, can ship alone) | `Db` facade, `db.tx`, codemod, 18 atomicity fixes in SQL, repo guard | all server tests green; no sync call outside `db/` and repos; perf within 10%; parallel-claim tests pass | 5-9 (was 8-12 before P1) |
| **M11.1 Postgres core** | `pg`, generated `schema.pg.ts` + check, baseline migration, advisory-locked migrate, dialect helpers, config and boot guards | app boots and passes the suite on 16 and 18 except search and backup | 5-7 |
| **M11.2 Search and raw SQL** | `foldForSearch`, search tables, optional trigram index, the 18 JSON uses, NULL and collation fixes | identical id sets for English and Chinese fixtures (1, 2, 3+ characters, accents, full width); p95 < 200 ms on the 10,000-reading seed | 5-7 |
| **M11.3 Dump, migrate, reverse, backup** | `db export/import/migrate`, both directions, verify table, resume, backup via dump, `backup verify`, mirror on Postgres | SQLite to Postgres to SQLite round trip with every checksum equal; encrypted backup restores into both | 6-9 |
| **M11.4 Security and ops** | error boundary and serializer, roles and TLS, advisory lock, outage behaviour, Settings block, compose override, `docs/POSTGRES.md`, ADRs | log-leak and TLS fail-closed tests; outage 503 without partial write; second instance refused | 4-6 |
| **M11.5 Hardening** | purge on Postgres, differential smoke, CI job, Playwright smoke, soak | CI green on 16 and 18; four weeks of the owner's journal on Postgres | 3-5 |
| **Total** | | | **34-52** (M11 proper 30-46) |

Order (AGENT-RULES 27 e): M9, then multi-user, M10, then M11. MU's guard and cross-user matrix then
protect the async refactor, which touches the same 195 read sites (multi-user.md 6.2). At the scale MU implies, one writer on SQLite
is the first thing to feel pressure; that is why the road must stay open, not a reason to start earlier.

Risks (ranked): (1) async conversion makes sequences racy: the 18 functions, mitigated by SQL-level atomicity and parallel tests.
(2) Real data SQLite tolerated but Postgres refuses: the fitness scan and dry run exist for this; never alter the source.
(3) Silent drift past the guard (semantic traps in 2.4): differential tests from M11.1. (4) Permanent double test matrix and double
SQL for every later milestone. (5) Purge guarantee downgrade and S11 reopening. (6) A baseline that grows by habit: reasons are
reviewed, the ratchet prints when a count falls, and a quarterly read of the file is cheap. (7) Cost of P1 landing as noise in
unrelated pull requests: only where the file is edited anyway.

## 8. Questions for the owner (recommended default first)

The eight earlier questions, with what the 2026-11-06 decision settles:

1. Is the motive NAS/Kubernetes volumes or a shared database host, rather than "managed backups"? **Answered in substance:** the
   motive is multi-user growth and a safe exit and entry; M11 is planned. The 2-3 day spike stays as an estimate check with the
   reworded kill rule (re-plan, not park).
2. Support Postgres 16, 17 and 18 only (tested on 16 and 18)? **Open. Default: yes.**
3. Is it acceptable that purge on Postgres is a logical delete plus a table rewrite, with a plain warning, instead of the forensic
   guarantee SQLite gives? **Open. Default: yes** (a); or block purge on Postgres (b). It matters more with several users.
4. Migration: build the portable dump (`db export/import/migrate`; lossless, sessions dropped) or rely on the mirror only (lossy)?
   **Answered by "safe migration pathway": (a) the dump, plus the reverse path.** Tell me if lossy would do.
5. Is a simpler relevance sort on Postgres (occurrence count, not `bm25`) acceptable? **Open. Default: yes.**
6. Backup on Postgres: portable dump plus files in our tarball, operators use their own `pg_dump`/PITR, no `pg_dump` in the image?
   **Open. Default: yes** (a); or ship the Postgres client (b).
7. Compose: a separate `docker-compose.postgres.yml` override rather than a profile in the main file? **Open. Default: override.**
8. May M11 add exactly one runtime dependency (`pg`), and no Kysely, testcontainers or PGlite? **Open. Default: yes.**

New, from the decision:

9. Build `db export/import` (the dump, SQLite only, no Postgres yet) in M10 so the exit format is exercised for months before it is
   needed? **Default: yes.** It needs no driver. (No: it waits for M11.3.)
10. May the repository seam (5.5 stage 1) be done in files an agent edits anyway, from the first milestone after work resumes?
    **Default: yes.** (No: only in M11.0, one big refactor.)
11. May a growing baseline entry block a milestone's release? **Default: yes**, it is part of `pnpm check`.

Decided by default, tell me if wrong: one server instance per database; no automatic migration; no silent fallback; `json` not
`jsonb`; a Postgres baseline migration instead of replaying SQLite history; SQLite file never modified by the migration; SPEC
and README untouched (a SPEC 14.2/14.8 update for `SESHATLAS_DATABASE_*` is the owner's to make).

## Appendix A. What was verified, and what was not

**Verified 2026-11-06:** every count in section 2 comes from the guard's report on this tree (12 migrations, 117 sources) and
`grep` with the same exclusions; the guard passes on the real repository, its 25 patterns each catch a sample line, and the
baseline equals today's counts (`corepack pnpm exec vitest run scripts/check-sql-portability.test.ts`).
**Carried from 2026-11-04, not redone:** Drizzle sync/async behaviour, pg error contents, `json` against `jsonb`, NUL and NULL
ordering, `pg_trgm` and locale results, the search timings, PGlite, Compose profile behaviour, the 56/18 function counts and
the 330-370 call-graph estimate (heuristic).
**Not verified (assumptions):** every effort figure; Postgres suite wall time and per-file database cost; `sslmode` equivalence;
`POSTGRES_INITDB_ARGS` for the builtin locale; managed-service availability of search extensions; `VACUUM (FULL)` time; how much of
the codemod is mechanical; that the dump verify will finish in a useful time on a very large journal (batch size and checksums are
guesses); whether any live database already holds values that fail the fitness scan; the exact `seshatctl` restore flow.

Sources: orm.drizzle.team (transactions, upgrade-v1), postgresql.org/support/versioning, sqlite.org/wal.html, pglite.dev, the
libSQL README, litestream.io, node-postgres docs.

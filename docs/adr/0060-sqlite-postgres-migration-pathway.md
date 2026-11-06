# ADR-0060: A safe SQLite-to-PostgreSQL migration pathway is a standing requirement

Status: accepted, 2026-11-06. Owner decision: "Multi user after M9, safe migration pathway from SQLite to Postgres required and
should be maintained long-term." Supersedes the "parked" status of M11 recorded in AGENT-RULES decisions 21 and 24 (the plan is
now "planned, not approved to start"). Full design, measurements and effort: `docs/ideas/m11-postgres.md`.

## Decision

1. SQLite stays the default and the zero-setup path. PostgreSQL becomes an optional second storage backend, built in M11 after M10.
   Multi-user comes after M9. Nothing of Postgres storage is built before then.
2. **From today, every change keeps a safe move from SQLite to PostgreSQL possible**, and this is enforced by a script, not left to
   memory. "Safe" means: a dry run, a backup first, a copy in dependency order, verification by row counts, per-table checksums
   and sampled round trips, the SQLite file left untouched as the rollback, resumable and idempotent, and a reverse path.
3. The pathway is maintained for as long as Postgres is a goal: a schema change that cannot be moved, or a SQLite-only construct
   outside a named adapter, is a failed build.

## What is enforced now

- `scripts/check-sql-portability.mjs` (`corepack pnpm portability`, also inside `corepack pnpm check`, about 50 ms) counts 23
  SQLite-only patterns per file in `apps/server/drizzle/*.sql` and `apps/server/src/**/*.ts` (tests and test helpers excluded) and
  fails when a file+pattern count is higher than `scripts/sql-portability-baseline.json`. Patterns: raw driver handle and imports,
  `prepare`, PRAGMA, `VACUUM`, FTS5 (`MATCH`, `bm25`, `*_fts`, virtual tables), `rowid`, `AUTOINCREMENT`, `json_*` and `->>`,
  SQLite date functions, `INSERT OR`, `COLLATE`, table options, `GLOB`, `sqlite_master`/`ATTACH`, transaction modes,
  `last_insert_rowid`, `instr`/`ifnull`/`group_concat`, `LIMIT a, b`, `LIKE`, and two schema-only checks (column types outside the
  generator vocabulary, raw SQL defaults). Two more patterns (synchronous Drizzle calls and synchronous transaction callbacks:
  354 and 45 today) are printed on every run but never fail: they measure the later async work.
- The baseline holds 3 `adapters` (modules where a construct is the point: `db/open.ts`, `db/schema.ts`, `search/fts.ts`) and 41
  `entries` seeded from today's real counts, each with a written reason and what replaces it in M11. A failure prints the file,
  the pattern, why it matters, how to fix it, and the exact JSON line to add if the use is justified. A count that falls prints
  a note to lower the cap (a ratchet).
- `docs/AGENT-RULES.md` carries a short block, "Database portability (standing, 2026-11-06)". The portable subset of schema and
  queries is written out in `docs/ideas/m11-postgres.md` section 4.
- `scripts/check-sql-portability.test.ts` proves each pattern catches a sample, the baseline arithmetic, the adapter exemption,
  rejection of an entry without a reason, and that the real repository passes.

## What is deferred to M11 (not built, planned)

- The `pg` driver and the generated `schema.pg.ts` with a drift check; `db/dialect.ts`; the Postgres search tables (a trigram
  `LIKE` design that keeps Chinese substring search; `tsvector` rejected for CJK).
- The async data layer (354 sync calls in 52 files, 45 sync transactions): staged, starting now as an opportunistic repository
  seam per aggregate while still on SQLite, finished as M11.0 with `db.tx`, SQL-level atomicity fixes and a repository guard.
- `seshatctl db export | import | migrate` in both directions, with the preflight, dry run, verification table and resume
  described in the idea document (3.2, 3.3); boot guards against starting on the wrong store.
- Security work that Postgres reopens: S11 (driver errors carry values), purge without a forensic guarantee, TLS and roles.

## Consequences

- An agent adding `json_extract`, an FTS statement outside `search/fts.ts`, a PRAGMA, a `rowid` join or a non-portable column type
  now has to justify it in one sentence in the baseline, and a reviewer sees it as a diff to `scripts/sql-portability-baseline.json`.
- Existing uses are grandfathered at their counts; the largest groups are the FTS leaks (25 matches in 10 files) and `json_*` in
  raw SQL (18 in 10 files). Shrinking them is encouraged where a file is edited anyway, never a refactor of its own.
- Limits, stated plainly: the guard is a regex tripwire. It cannot see NULL ordering, case rules, collations, integer-for-boolean
  literals or whether a reason is true. The real proof is the whole suite on both databases from M11.1, a differential smoke, and the
  verification table of `db migrate`. The biggest remaining risk is the synchronous-to-asynchronous conversion of code that was
  atomic only because JavaScript could not interleave.
- Open owner questions (defaults in the idea document, section 8): purge on Postgres as a logical delete plus rewrite, relevance
  sort, backup shape, building the dump (SQLite only) already in M10, and doing the repository seam inside files that are edited anyway.

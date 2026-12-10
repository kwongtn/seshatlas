# T4-H1b: M11.4, nothing a person wrote reaches a log or an error; boot checks; outage without a partial write (Sonnet + advisor)

Scratch prefix `m11h1b_`. Container of your own: `seshatlas-m11-h1b` on 127.0.0.1:55462 (the outage test stops it; no tmpfs). ADR 0154. Notes `docs/handoffs/m11-notes/t4-H1b.md`. Size: medium.

## Goal
The M11.4 exit of the plan: "log-leak and TLS fail-closed tests; outage 503 without partial write; second instance refused" (the TLS half is H1a's; the second-instance refusal has tests since Tier 3).

## Read first
`docs/ideas/m11-postgres.md` 6.2 and 6.3, ADR-0148, `apps/server/src/log.ts` and `log.test.ts` (REDACT_PATHS, the `err` serializer), `db/boot-pg.ts`, `db/pg.ts` (`mapPgError`), `http/dispatch.ts`, `docs/handoffs/m11-boot.md`, `m11-notes/t3-N2.md`, `review-t3-boot.md`, backlog section 6 ("Limits of the boot work").

## Build
1. Log-leak tests on PostgreSQL: drive failing statements and failing requests whose parameters hold sentinel values (a name, a reading question, a passphrase, a token) and assert that the sentinel is in no log line (capture the pino output), no error `message`, `stack`, `detail`, `query` or `parameters`, no Problem body and no `DbError` property.
   Cover the serializers, `mapPgError`, the dispatch boundary, the MCP and OAuth wire forms and the `STORAGE_UNAVAILABLE` finding. Fix a leak you find in `log.ts`; in `db/pg.ts` make a minimal `mapPgError` edit and tell main; report one in any other file.
2. `REDACT_PATHS` in `log.ts`: add the older secrets (`sessionSecret`, `setupToken`, `devPassphrase`, `fieldKey` and every other secret field of `Config`: read config.ts) with a test that logs a Config-shaped object and finds none of them.
3. Boot checks in `db/boot-pg.ts`: (a) collation and encoding: import `localeProblem` from `dbtool/backend.ts` (do not edit it) so a server pointed at a non-UTF8 or non-byte-order database refuses with exit 78 and says how to create the database (`scripts/pg.mjs` INITDB args);
   (b) ADR-0140 decision 4: `SELECT cardinality(show_trgm('灯塔项目')) > 0`, a WARNING (not a refusal) when false, once at boot. Tests on scratch databases of the shared container (`dbtool/fixtures-pg.ts` shows how a libc `C` database is made).
4. Outage without a partial write: a test with the container of your own that stops PostgreSQL in the middle of a multi-statement write, proves the request answers 503 and that no partial rows exist after PostgreSQL returns. Reach it through routes that do not need the search tables (accounts, users, settings; readings and entities wait for track S1).

## Paths you own
`apps/server/src/log.ts` (+ test), `apps/server/src/db/boot-pg.ts` (+ `boot-pg.test.ts`, `boot-process.test.ts`), `apps/server/src/db/storage-guards.ts`, new tests `apps/server/src/db/leak-*.test.ts`, `apps/server/src/http/dispatch.ts` for leaks only, ADR-0154, `docs/handoffs/m11-boot.md`, your notes.
Not yours: `config.ts`, `deploy/**` (H1a), `db/pg.ts` beyond `mapPgError` (H2).

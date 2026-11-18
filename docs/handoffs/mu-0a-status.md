# MU.0a status: the user-scope guard, the triage and the route `access` field

Written 2026-11-19 by the MU.0a writer. Contract: `docs/handoffs/mu-contracts.md` sections 3.1, 3.2, 5, 6. The triage itself (one row per statement) is in `docs/security-review.md`, section "MU.0 triage".

## What exists
- **`scripts/check-user-scope.mjs`** (+ `scripts/check-user-scope.test.ts`, 14 tests). Runs in `corepack pnpm guard` and `corepack pnpm check`. It parses every non-test `.ts` file under `apps/server/src` (about 160; skips
  `*.test.ts`, `test/`, `perf/`, `testing.ts`, `fixtures-*.ts`, `*.fixture(s).ts`) with the `typescript` package, derives the user tables from `db/schema.ts` (every `sqliteTable` with a `user_id` column: 18 today),
  follows `const X = <table>` aliases, import aliases and a namespace import of the schema, and judges each statement that holds a `.from/.update/.delete/.insert` on one of them (or a `sql` template naming one, or `.limit(1)`
  on `users` or `settings`). `node scripts/check-user-scope.mjs --list` prints every annotated statement with its reason.
- **`RouteSpec.access`** (`'own' | 'admin' | 'shared'`) and the pure helper `accessOf(spec)` in `packages/core/src/api/spec.ts`, exported from `@seshatlas/core`. `public` gives `'public'`, `feed_token` gives `'feed'`,
  a `session` route defaults to `'own'`. `packages/core/src/api/access.test.ts` lists all 161 routes with their result, so a new route's default shows in review.
  Declared: `admin` on `GET /api/backups`, `POST /api/backups/run`, `POST /api/mirror/export`, `POST /api/packs/import`, `PUT /api/mcp/enabled`; `shared` on `GET /api/ephemeris`, `GET /api/birth/lunar-to-solar`,
  `GET /api/decks/:ref/cards/:card_key/image`, `GET /api/decks/:ref/back-image`, `GET /api/guides/:id/:version/terms/:locale`, `GET /api/guides/:id/:version/background/:locale`, `GET /api/rectify/tz-segments`.
  The dispatcher reads nothing yet (a comment in `http/dispatch.ts` marks where MU.1 enforces `admin`).
- **134 triage comments** in the source, `// scope: <reason>` in 44 files of `apps/server/src`, and 2 holes fixed (below).

## Commits
`5eb3546` (fix: the two holes, their tests and the triage comments of those two files), `f19de9f` (the guard, `accessOf` and the route declarations, `package.json`; at this commit alone `corepack pnpm guard` is red because the 42 annotated files
follow), `0dc075d` (134 comments in the other 42 server files plus the dispatcher comment; guard green from here), and the docs commit with this file and the `docs/security-review.md` section.

## Counts
| | |
|---|---|
| Statements that touch a user table | 244 |
| Named the user when the guard first ran | 107 |
| Flagged | 137 |
| Fixed | 3 statements (2 holes) |
| Annotated, safe for the reason written | 104 |
| Deferred to a slice (annotated `single-user assumption, MU.<n>` or `(MU.<n>)`) | 30: MU.1 3, MU.3 1, MU.4 13, MU.5 13 |
| After this slice | 244 checked, 134 annotated, 0 flagged (`user-scope: 244 statements checked, 134 annotated`) |

The crude scan said 71 of 228; the AST scan counts statements and wants the user in the statement itself, so a `where[]` built above or an id taken from a checked row is now an annotation that says so.

## Holes found and fixed (tests in `apps/server/src/entities/mu0-left-system.test.ts`, each fails without the fix)
1. **M0-1** `entities/page.ts` `leftSystem`: export records and `entity.export` audit rows were read by entity id with no owner (the G10 of the M9 review). Now filtered by `user_id`.
2. **M0-2** `entities/purge.ts`: the purge rewrote `export_records.entity_ids` of every account. Now `WHERE user_id = ...`.
Neither is reachable through the API today (no call can write a foreign row naming my id); both matter the moment a second account exists. Severity LOW in `docs/security-review.md`.

## Surprising
- The first version of the rule ("the statement mentions `user_id`") let three real sites pass: `leftSystem` (a `({ user_id: _u, ...e }) =>` that drops the column), `checkinsFeed` (`select({ user_id: settings.user_id })`) and
  `approveRequest` (`set({ user_id: userId })`). Reading, writing or dropping the column no longer counts as naming the user (the arguments of `select`, `selectDistinct`, `set` and destructuring patterns are skipped).
- Biome moves a comment written between `for (...)` and its unbraced body to above the `for`; the guard accepts a `// scope:` above an unbraced `for` or `if` for the statement it controls.
- **`checkinsFeed` needs no rewrite**: it already finds the owner by comparing the feed token with every settings row and scopes the rest by the owner found. The contract lists it among the single-user assumptions; it is annotated as a lookup before the user is known.
- `entityPaths` (mirror, per-entity export, subject export) numbers file names over every account's entities (M0-3, MU.5).
- `GET /api/connected-apps` (`oauth/api.ts`) lists every client today and `own()` treats a null-owner client as everyone's: annotated MU.4, exploitable only with a second account.
- The contract says five routes never touch a user id; reading the handlers gives six more that touch none and are now `shared` (the two deck images, guide terms and background, `lunar-to-solar`, `tz-segments`), while the catalog
  reads that merge the caller's locale or personal names (`GET /api/decks`, `/spreads`, `/methods`, `/packs`, `/prompts`, `/guides`) stay `own` so the matrix attacks them.
- `scripts/sql-portability-baseline.json` and the portability guard are unchanged by this slice; at the time of writing the guard also reports `apps/server/src/test/cross-user/engine.ts` (MU.0b's work in progress, raw handle use).

## What MU.1 must rewrite first
`node scripts/check-user-scope.mjs --list | grep 'MU\.1'` gives three statements: `currentUser()` (`auth/session.ts`), `createUser`'s claim of the sole `users` row (`auth/routes.ts`), `ownerTz()` (`time.ts`). The guard
does not see the 12 callers of `currentUser()` (`main.ts`, `auth/routes.ts`, `mcp/cli.ts`, `auth/setup.ts`, `jobs/scheduler.ts`, `jobs/run.ts`): remove them with the function. Then the dispatcher check for `accessOf(spec) === 'admin'`
(the five routes above are already declared). MU.3 owns `settings/mcp.ts` (`mcpState`), MU.4 the 13 OAuth statements (`own()`, `connected-apps`, `pendingClientCount`, `approveRequest`), MU.5 the mirror's 12 whole-table reads, its import and the job audit rows.
Every one is annotated in place; when a slice rewrites a statement the comment goes with it (a rewritten statement that names the user needs none).

## Deviations from the contract and the brief
- **Catalog reads stay `own`**, although contract 3.1 lists "pack catalogs" as `shared`: `GET /api/decks`, `/decks/:ref`, `/decks/:ref/meanings/...`, `/spreads`, `/methods`, `/packs`, `/prompts`, `/guides`, `/guides/scopes/:scope` merge the caller's locale or
  personal names, so they read user rows and the matrix should attack them. `shared` means "reads no user-owned row at all" (seven routes).
- **Two `admin` routes beyond the three the brief names**: `POST /api/packs/import` (contract 3.12) and `PUT /api/mcp/enabled` (the instance switch today; MU.3 decides its future).
- **`.limit(1)` on `users` or `settings`** is flagged only when its statement does not name the user (`where(eq(settings.user_id, uid))` followed by `.limit(1)` is an ordinary keyed lookup).
- **The guard also reads `sql.raw(...)`** and treats the control statement above an unbraced `for` or `if` as the anchor of its body.

## For the orchestrator
- MU.0b's `matrix.test.ts` asserts `accessOf(spec) !== 'exempt'`; `accessOf` returns `'public'` or `'feed'` for exempt routes and never `'exempt'`, so that assertion cannot fail. It is their path (`apps/server/src/test/cross-user/`), not changed here.
- `apps/server/src/test/cross-user/engine.ts` makes `corepack pnpm portability` red (raw handle use) and two of its files fail `biome check`; `corepack pnpm check` stops there. These are MU.0b's work in progress.

## Not done, on purpose
No role enforcement, no migration, nothing under `apps/web`, no new dependency. `PUT /api/mcp/enabled` is declared `admin` because it is the instance switch today; MU.3 decides what it is next to the personal switch.

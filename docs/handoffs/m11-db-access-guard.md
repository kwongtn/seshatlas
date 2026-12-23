# M11 database access guard: status (2026-12-09)

The guard that keeps every database execution behind the `Db`/`Exec` facade (contract section 10 of
`docs/handoffs/m11-contracts.md`). Decision record: [ADR-0144](../adr/0144-db-access-guard.md). The conversion patch
(m11-status decision 9) is accepted only when it reports zero.

## What exists
- `scripts/check-db-access.mjs`: rules D0 to D11, the escape `// db-access-ok: <reason, 8+ characters>`, the
  `// sqlite-only: <reason>` marker for SQLite-only tests, the `ADAPTERS` constant (`db/`, `dbtool/`, `context.ts`),
  `--report`. It imports `buildProgram` from `scripts/check-async-misuse.mjs` (exported there already; that script is
  unchanged).
- `scripts/check-db-access.test.ts`: fixtures in a temp directory with the real `drizzle-orm`, `@types/better-sqlite3`,
  `@types/pg` and `@types/node` symlinked in and a copy of the real `db/exec.ts`, so the facade-versus-raw-handle
  distinction is tested on real types. 5 tests, about 2 s: every marked line and nothing else (one pass and one fail
  sample per rule, aliased imports, `Map.get`, `URLSearchParams.get`, a job's `.run()`, `process.exit`,
  `insert(t).values(v)`, a sync helper returning a builder, `BEGIN:VEVENT`, a certificate, a trigger body), the scope
  (`packages/cli/src` in, `apps/server/scripts` out, `db/` only for D10), escapes, markers, the output format, the
  command line.
- Root `package.json`: the script line `"db-access-guard": "node scripts/check-db-access.mjs",` after `"async-guard"`.
  **Left uncommitted** (a shared file); the orchestrator sweeps it.
- **Not in `pnpm check` yet** (it fails until the conversion lands). The line to add then, in `check`, right after
  `node scripts/check-async-misuse.mjs`: `&& node scripts/check-db-access.mjs`.

## Commands
- `corepack pnpm db-access-guard` (or `node scripts/check-db-access.mjs`): exit 1 and one line per finding,
  `file:line  rule  what  fix`; the header says how many escapes and markers are in use.
- `node scripts/check-db-access.mjs --report`: TSV `count, rule, file`, then `#` lines per rule (findings, files,
  non-test findings, non-test files) and the totals; exit 0.
- `corepack pnpm exec vitest run scripts/check-db-access.test.ts`.
- Mutation proof: `node /private/tmp/claude-501/s/361461587217/scratchpad/m11/dbguard/mut/run.mjs` (scratch, not in the repo).

## Baseline: `--report` on the tree (2026-12-09, HEAD 50a6e21 plus the working tree; 537 files)

"Test" below is test support: `*.test.ts`, `testing.ts`, `fixtures-*.ts`, `apps/server/src/test/**`.

| Rule | Findings | Files | Non-test findings | Non-test files | What it is today |
|---|---:|---:|---:|---:|---|
| D1 sync-terminal | 1067 | 188 | 534 | 83 | `.get()` 215, `.all()` 412, `.run()` 440 on builders (contract rows 1 to 8) |
| D2 raw-execution | 30 | 14 | 28 | 13 | `db.all(sql)`, `db.run(sql)`, `app.db.get(sql)` (rows 14 to 16; `app.ts:109` is the `/readyz` probe) |
| D3 transaction | 77 | 36 | 73 | 32 | `.transaction(` (rows 11, 12) |
| D4 client | 211 | 101 | 6 | 6 | non-test: `main.ts:54`, `lib.ts:61`, `backup/backup.ts:111`, `readings/purge.ts:99`, `entities/purge.ts:587`, `rectify/case-trash.ts:95` (rows 17 to 19); 88 `*.test.ts` files |
| D5 builder-as-promise | 1 | 1 | 0 | 0 | `context/numerology-wiring.test.ts:167` awaits `db.query...findFirst()` |
| D6 import | 46 | 39 | 31 | 31 | 34 imports of `db/open.js`: the 31 non-test ones are `import type { Exec/Db }` (row 22), the tests take `openDb` and `migrationsDir`; 12 imports of `better-sqlite3`, `drizzle-orm/better-sqlite3`, its migrator and `pg` in 8 tests |
| D7 sqlite-client | 0 | 0 | 0 | 0 | `sqliteClient` exists only in `db/sqlite.ts` so far |
| D8 transaction-sql | 3 | 1 | 0 | 0 | `test/cross-user/testing.ts:63, 67, 68`: the matrix's `SAVEPOINT` helper (contract 11: a `db.tx` that throws a sentinel) |
| D9 open-driver | 10 | 7 | 0 | 0 | `new Database(` and `drizzle(` in migration replays and backup tests; `new pg.Client(` in `search/fold.diff.test.ts:456, 466` |
| D10 detach | 0 | 0 | 0 | 0 | `db/mutex.ts` uses `store.disable()` only, which is not a D10 call |
| D11 relational-query | 1 | 1 | 0 | 0 | the same `numerology-wiring.test.ts:167` |
| total | 1446 | | | | 0 escapes, 0 sqlite-only markers |

Cross-check against the brief's work list ("561 terminal calls in 89 files, 73 `.transaction(` in 32 files, 87 test
files with `$client`"): D1 plus D2 outside test support are 562 in 86 files; counting only `*.test.ts` as tests they are
571 in 91 files (the 89 sits between the two ways of counting). D3 outside tests is exactly 73 in 32. D4 is in 88
`*.test.ts` files (one more test file than when the brief was counted). `.all()` calls that are not Drizzle's were checked
and correctly left alone: `app.packs.all()` (the pack registry's own method; its builder `.all()` inside
`packs/registry.ts` is flagged), better-sqlite3 `Statement.all()` behind `$client` (flagged as D4 instead). Full TSV of
this run: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/dbguard/report.tsv`.

## Mutation proof (scratch copy, not the repo)
Copy: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/dbguard/mut/copy` (`apps/server/src`, `apps/server/scripts`,
`packages/cli/src`, the tsconfigs, both guard scripts; `node_modules` symlinked). The runner appends one violation per rule
to real files (so no existing line moves), prepends one marker, runs the guard before and after and diffs `file:line rule`.

Result: baseline exit 1 with 1445 distinct findings, 0 escapes; mutated 1468, 1 escape in use; **23 new findings, 23 of
23 injected violations caught, 0 findings gone, none of the 11 appended lines meant to pass flagged**:

| Rule | Injected (file: line) |
|---|---|
| D0 | a `// sqlite-only:` marker on `fs.ts:1`, a production file |
| D1 | `db.select().from(readings).values()` (`readings/store.ts:651`); `return app.db.select()...limit(1).get()` (`annotations/routes.ts:121`) |
| D2 | `db.values(sql\`SELECT 1\`)` (`readings/store.ts:652`) |
| D3 | `db.transaction(...)` (`auth/accounts.ts:202`); `app.db.transaction(...)` in the CLI (`packages/cli/src/users.ts:182`) |
| D4 | `const { $client } = app.db` (`backup/backup.ts:133`); `app.db.$client` in the CLI (`users.ts:181`) |
| D5 | `.then(` on a builder (`readings/store.ts:653`); an async function returning a builder (`:654`); `await app.db.select()...limit(1)` (`annotations/routes.ts:120`) |
| D6 | `import { createDb as mutCreate } from '../db/facade.js'`, `import type { Pool } from 'pg'` (`people/audit.ts:46, 47`); aliased `drizzle` and `sqliteClient` imports (`entities/store.ts:557`, `stats/routes.ts:245`) |
| D7 | `sqliteClient(app.db)` and the aliased `mutRaw(app.db)` (`stats/routes.ts:248, 246`) |
| D8 | `` sql`SAVEPOINT s1` `` and `'ROLLBACK TO s1'` (`search/fts.ts:119, 120`) |
| D9 | `mkOrm(':memory:')`, an aliased `drizzle` (`entities/store.ts:558`) |
| D10 | `als.exit(...)` on an aliased `AsyncLocalStorage` (`jobs/scheduler.ts:135`); `s.enterWith(1)` inside `db/mutex.ts:315` (D10 applies in `db/`) |
| D11 | `db.query` (`readings/store.ts:655`) |

Not flagged, as intended: `Map.get`, a job's `get()`/`run()`, `Promise.all([])`, `BEGIN:VEVENT`, a certificate header,
`'Begin here'`, `db.insert(readings).values(...)` (builds only), the `AsyncLocalStorage` import and `new`, and a
`.all()` under `// db-access-ok: <reason>` (counted as 1 escape in use). Outputs: `run-baseline.txt`, `run-mutated.txt`,
`result.txt` in `/private/tmp/claude-501/s/361461587217/scratchpad/m11/dbguard/mut/`.

## Runtime
4.5 to 4.9 s wall for the whole tree at a load average of 5 to 9 (8.8 s CPU); 14 s at a load average of 12 to 30 with
other agents' test runs. The fixture test takes about 2 s. The Program is built once per guard; with the async misuse
guard also in `check` it is built twice.

## For the conversion
- Run `corepack pnpm db-access-guard` (or `--report` to watch the counts fall) after each codemod batch, with
  `corepack pnpm async-guard`.
- Tests that stay SQLite-only (migration replays, `VACUUM INTO`, WAL bytes, FTS5 internals, triggers as fault
  injection) get `// sqlite-only: <why>` in their first comment lines; every other test is portable and runs on
  PostgreSQL. The marker lets a file make its own raw handle; a chain on the application's `Db` stays flagged there.
- `import type { Db, Exec } from '.../db/exec.js'` replaces the `db/open.js` type imports.

## Open points
1. Add the guard to `check` when the conversion lands (the line above).
2. **`lib.ts` is not in `ADAPTERS`**, although the coordinator named it: it opens nothing (it calls `createContext`, and
   its `$client.close()` becomes `await app.db.close()`). If it ever opens a database itself, add
   `{ path: 'apps/server/src/lib.ts', allow: ['D6'], why: '...' }`. `main.ts` is in the same position.
3. `search/fold.diff.test.ts` (track E) connects to PostgreSQL directly (`import('pg')`, `new pg.Client`): D6 and D9.
   After the conversion it needs a `// db-access-ok:` per line, or a `pg-only` marker that this guard does not have yet.
4. The PostgreSQL test project (another track) must skip the files whose leading comment lines match
   `^\s*//\s*sqlite-only:`; nothing reads the marker yet except this guard.
5. Not covered (ADR-0144): a builder awaited through a generic helper, a terminal behind a hand-written structural type,
   `END`, lower-case transaction words in a plain string, `AsyncLocalStorage.disable()`.

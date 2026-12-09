# M11.0 conversion to the async `Db`/`Exec` facade: handoff (2026-12-09)

The server's data access went from synchronous better-sqlite3/Drizzle calls to the async facade of contract
`docs/handoffs/m11-contracts.md`, on SQLite only. Built in a private clone (branch `m11-async`) and delivered as one
patch against main. Nothing here changes behaviour beyond what `await` requires; the open race list (section 9) is the
input of the separate check-then-write audit, not a fix.

## 1. Codemod

`/private/tmp/claude-501/s/361461587217/scratchpad/m11/codemod/m11-async.mjs` (scratch, not in the repo; ts-morph 28,
TypeScript 6.0.2, over `apps/server/tsconfig.json` and `packages/cli/tsconfig.json`). `node m11-async.mjs <root> 1|2|clean [--dry]`.

- **Phase 1** (rewrite statements). Drizzle methods are recognised by their declaring file (`sqlite-core/db.d.ts`: raw or
  transaction; other `sqlite-core` files: builder). Each terminal becomes `await ROOT.row/rows/exec(chain)` where ROOT is
  the database handle the chain starts from (followed through variables and one-argument helpers); raw
  `db.get/all/run(sql)` become `rawRow/rawRows/rawExec`; `.transaction(cb)` becomes `await ROOT.tx(async (tx) => ...)`.
  Counts: `.get()` 216, `.all()` 411, `.run()` 447, `.transaction(` 77, raw `run` 9, raw `all` 18, raw `get` 3,
  `$client` in tests 205, `Db`/`Exec` type imports moved to `db/exec.js` 33; 289 file edits.
- **Phase 2** (propagate). Every function that now awaits becomes `async` with `Promise<...>` on its declared return type;
  its callers are found by the checker (also through element-access names such as `packHandlers['GET /api/decks']`) and
  awaited, to a fixpoint. Methods and interface members are followed through `/*@m11*/` markers, stripped at the end
  (`clean`). A callback is made async only when its contextual return type accepts a Promise; array methods and zod
  callbacks are always refused and reported for hand work. `expect(() => f()).toThrow` became
  `await expect(f()).rejects.toThrow` (20). Totals over four passes: 633 functions made async, 2215 awaits added,
  13 functions that already returned a Promise gained `async` without a marker (`exportMirror` is one: its declaration
  already said `Promise<...>`, so only `async` was added).
- Idempotent: a dry rerun of both phases changes 0 files. The final REPORT holds two informational lines
  (`rectify/adopt.test.ts:35` passes `m.audit` to a mock; `settings/store.ts:101` names `typeof loadSettings`, handled in 3).

## 2. Hand edits and the choices behind them

Array callbacks: `Promise.all` only where the reads are independent and the order of the result comes from the array,
never from completion; a sequential `for...of` for writes and for anything whose side effects or order matter.

- `Promise.all` over pure reads: `readings/list.ts` (`toReading`), `people/list.ts`, `people/routes.ts`, `oauth/api.ts`,
  `oauth/permissions.ts` (3 sites), `plan.ts` (`decided`), `llm/bundle.ts` (`placementsOf`), `mcp/queue.ts`,
  `mcp/tools-entities.ts` (links), `mcp/tools-packs.ts` (meanings), `mcp/tools-readings.ts` (items, mentions, kept).
- Sequential: `packs/install.ts` (the `staged.map` inside the transaction became `for...of` with `push`);
  `llm/bundle.ts` (the readings `flatMap`: the `entityIds` set keeps reading order); `mirror/import.ts` (`held`, and the
  tag `forEach` became `for (const [position, name] of tags.entries())`); `mcp/cursor.ts` (`pageVisible` awaits its
  callback per row, so paging stops at the same row as before).
- Hoisted reads: `packs/routes.ts` reads `chain(req)` and `names(req)` once before its synchronous maps.
- Signatures: `llm/records.ts` `asChild` takes `find: () => Promise<T>`; `mcp/ctx.ts` `Ctx.redactor` returns
  `Promise<Redactor>`; `mcp/tools-packs.ts` `guard` is async; `me/export.ts` zipStream's `done` may return a Promise and
  `report` is awaited before `controller.close()`; `settings/store.ts` uses
  `NonNullable<Awaited<ReturnType<typeof loadSettings>>>`; `oauth/api.ts` awaits `permissionRequestView` at both sites
  (called through an export alias the propagation could not see).
- Unique-violation checks use the predicates of `db/exec.ts` instead of message parsing:
  `entities/transfer/commit.ts` (`isUniqueViolation`), `mirror/import.ts` `idCollision` (`uniqueViolationOn(e, 'id')`).
- `/readyz` uses `await app.db.ping()`.

## 3. Caches of database values (collector c8)

- **`PackRegistry`** is a snapshot. `load()` reads the `packs` table once and sorts it; `reload()` reloads; the
  accessors (`all`, `byRef`, `resolve`, `ofKind`, `isLatest`, `overlaysFor`, `manifests`) stay synchronous and throw if
  `load()` never ran. Wired: `await packs.load()` in `createContext`; `await app.packs.reload()` after every write to
  `packs` outside the registry, which are the transactions of `packs/install.ts` (install, remove, enable) and
  `mirror/import.ts:908`. Tests that write `packs` directly call `reload()` (`diagrams/diagrams.test.ts`, 2 sites).
- **`Req.tz`**: `reqTz` is async and keeps its per-request memo (`req.tz ??= await userTz(...)`).
- **Time helpers**: `instanceTz`, `userTz`, `reqTz`, `serverNow`, `userNow`, `reqNow` are async. The three default
  parameters that read the database moved into the body: `serverNow(app, tz?)` (`tz ?? await instanceTz(app)`),
  `context/snapshots.ts` (`now?`, `now ?? await serverNow(app)`), `auth/accounts.ts` `ensureInstanceRow` (`at?`).
- **`Scheduler`**: `start()` is async and awaits `lastScheduledSlot` per job before the first `settle()`; `settle()` is
  async; `main.ts` awaits `start()`. The ticking was already async.
- **`ctx.redactor()`** (MCP): async; the lazy per-`Ctx` list of entities is kept. Two concurrent first calls may both
  read it; the reads are identical, so the last write wins harmlessly.
- **`statsReadings`**: `cardOf = cached(async ...)` memoises the promise; callers await it.
- **`setupCode`**: `prepareSetup` is async and awaited at boot (`main.ts`) and in the harness.

## 4. The `$client` mapping

- Production: `main.ts` shutdown `app.db.close()` (exit 1 when closing fails); `lib.ts` `closeDataDir` awaits
  `app.db.close()`; `backup/backup.ts` `await app.db.backupTo(snapshot)`; `readings/purge.ts`, `entities/purge.ts`,
  `rectify/case-trash.ts` `await app.db.checkpoint()`; the harness closes with `await ctx.db.close()`.
- Tests that need the raw handle use `sqliteClient(db)` and carry `// sqlite-only: <why>` as their first line. The CLI
  tests (`packages/cli/src/__tests__/users.test.ts`, `data.test.ts`) import it by relative path from
  `apps/server/src/db/sqlite.js`, as they already import the server.
- `db/open.ts` re-exports the facade types and `openDb(file)` returns `openSqliteDb(file)`.
- `apps/server/vitest.config.ts` sets `SESHATLAS_TX_STRICT=1` and `SESHATLAS_TX_FAIL_MS=10000`.

## 5. Test adaptations

- `expect(() => f()).toThrow` to `await expect(f()).rejects` (20 by the codemod, `mu6-usernames.test.ts` by hand).
- Fault injection that replaced `db.transaction` now replaces `db.tx` (`mirror/import-hardening.test.ts`,
  `mirror/import-merge.test.ts`; `mesoamerican-gate.test.ts` spies on `tx`).
- `numerology-wiring.test.ts`: the relational `db.query...findFirst()` became `row(select ...)`.
- **The cross-user matrix's rollback** (`test/cross-user/testing.ts` `rolledBack`): the raw `SAVEPOINT xuser` through
  `$client` collided with the facade's `BEGIN IMMEDIATE` ("cannot start a transaction within a transaction", 105 of 419
  tests failed with 500). It is now a `db.tx` whose body throws a sentinel, as contract section 11 asks: `app.request`
  runs in that async context, so the app's own transactions nest as savepoints under it, as they nested under the raw
  savepoint before.

## 6. P10: the MCP one-write architecture test (`mcp/architecture.test.ts`), option (a)

The test pinned "the MCP tools write only through one `.insert(interpretations)...run()`". After the conversion the write
is `await ctx.app.db.exec(ctx.app.db.insert(interpretations)...)`. The test now requires, at equal or greater strength:
exactly one `.exec(` across `mcp/tools-*.ts`, in `tools-readings.ts`, with the single `.insert(interpretations)` inside
its parentheses (found by a parenthesis walker that skips strings and comments); none of `rawExec(`, `sqliteClient(`,
`$client`, `.prepare(`, `.tx(`, `.transaction(` in the tool files; the field checks run on the slice from
`.insert(interpretations)` to the parenthesis that closes that `exec(`. The other two tests are unchanged.
Mutation proof (`/private/tmp/claude-501/s/361461587217/scratchpad/m11/teeth.sh`, log `teeth.log`): baseline 3 passed;
a second `.exec(` 2 failed; a `rawExec` write, an `.update(`, and `'accepted'` inside the insert 1 failed each; restored
3 passed.

## 7. Guards

PENDING

## 8. User-scope mutations

Biome's re-indentation moved six anchors of `scripts/mutation-user-scope.mjs` (`interpretation-accept`,
`permission-requests`, `connected-apps-list`, `sessions-list`, `mirror-readings`, `mirror-attachments`); they were
re-anchored to the formatted text with the same meaning (`interpretation-accept` still drops
`eq(readings.user_id, userId)` from the pending-queue lookup). PENDING

## 9. Where an await now sits between statements that ran in one synchronous stretch

Before, a handler's statements ran back to back on one thread, so no other request could interleave between them. Now
each `await` is a point where another request can run. This is the starting list for the check-then-write audit
(m11 doc 5.4; brief `c3-brief-P2.md`, map `c3-hall.txt`, 209 files); the audit itself was not part of this step.
Scan: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/hscan/scan.mjs`, output `candidates.tsv`. It lists
production functions, outside any `tx` body, whose own body awaits two or more statements with a write among them
(R read, W write, T a whole `tx`, with line numbers). It does not follow helper calls, so a helper that its caller runs
inside a `tx` (`writeRows`, `insertReading`, `writeEntities`, `writeAliases`) shows up although it is safe there, and a
handler that calls a read helper and then a write helper does not show up; `c3-hall.txt` covers those.

PENDING

## 10. Survivors of the sync idioms

PENDING

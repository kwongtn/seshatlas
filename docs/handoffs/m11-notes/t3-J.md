# T3-J working notes: JSON documents that PostgreSQL's jsonb refuses (2026-12-10)

Agent: Sonnet 5.5 with the advisor (one call before the build, one before the handback). Brief: [briefs/T3-J.md](briefs/T3-J.md). The problem was
found by T3-C ([t3-C.md](t3-C.md), "Found, not fixed" 1) and widened by the independent review of the port (R-port: B1, S1, S2, N1; its notes
and the probe `probes/zz-review-poison.test.ts` live in the coordinator's scratch folder, not in the repo). Branch `m11-t3` of the scratch
clone; nothing was pushed. I did not edit `db/fragments.ts`, the facade, the boot, `m11-status.md`, `m11-stage3-backlog.md`, or any file of T3-K
(`entities/`, `search/`) or T3-F (`db/pg.ts`, the facade, ADR-0149).

## The problem in one paragraph
PostgreSQL's `jsonb` (and `json`) refuses a document that holds `\u0000` or an unpaired surrogate escape in ANY string or key: 22P05 for the
NUL, 22P02 for the lone surrogate (an escaped valid pair is accepted). A `text` column keeps such a document, SQLite never casts, and the
portable fragments (`jsonAt`, `jsonArrayHas`) cast whole columns, so one poisoned row fails the query for every account that reads that column
(the failure is deliberate and loud: a NULL would let a privacy filter keep a hidden reading). Who can write one: an approved app (its name), a
person (a reader or querent label, up to 100 characters, a question that a snapshot keeps, a file handed to the mirror import), the server
itself (`safeError` cuts a job's error text at 200 UTF-16 units, which can split a pair).

## What I built, in the order of the commits
1. **`wellFormed(s)`** (`32987562`): `packages/core/src/search/well-formed.ts`, exported from `@seshatlas/core`. An unpaired surrogate becomes
   U+FFFD, U+0000 is removed (`/\p{Cs}/gu` matches only an UNPAIRED surrogate, a valid pair is one code point under `u`). `search/fold.ts`
   uses it in one line (`foldForSearch` starts with `wellFormed(text)`) and its own `LONE_SURROGATE` is gone. Old fold against new fold over
   4.49 million generated inputs (lone high and low at every position, pairs, NUL, mixed): no difference. 4 unit tests.
2. **An app's name** (`39f5bfa7`): `oauth/clients.ts` `cleanName` is `wellFormed(raw.normalize('NFC').replace(CONTROL, ' '))...`. The order
   matters: a NUL still becomes a space as before (`'a\0b'` gives `'a b'`); only an unpaired surrogate changes. `cleanName` serves
   registration, the PATCH of a name, `mcp/cli.ts` and the author `name` of `add_interpretation` (`mcp/tools-readings.ts`, unchanged: it
   already called `cleanName`). New: `mcp/author-jsonb.test.ts` (4 tests).
3. **A mirror or an entity file** (`f9427282`): `mirror/import.ts` `insertInterpretations` builds the author through `wellFormedAuthor`
   (`name`, and `client_id` of an app author); the spread keeps the key order, so an honest document is byte for byte what it was. The entity
   transfer (`entities/transfer/commit.ts`) calls the same function, so it is covered. New: `mirror/author-jsonb.test.ts` (1 test, four
   interpretation rows: two app rows, two manual or human rows, one of them with an escaped valid pair that must stay).
4. **The dump preflight** (`bd89b133`): `dbtool/format.ts` `problemOf`, json-text branch: after the document parses, when the text holds `\u`
   (an exact prefilter: a raw NUL or surrogate is refused earlier in the same function), an iterative walk (`illFormedJson`, a stack, so a deep
   document cannot overflow) checks every string AND every object key. Wording: "holds a NUL or a lone surrogate in a JSON string or key, which
   PostgreSQL's jsonb refuses". Same severity and same naming as the neighbours (table, row ordinal in key order, opaque key columns, column;
   never a value). It is `problemOf`, so the scan of a database and the reader of a dump file both use it. ADR-0145 decision 8 and
   `m11-dbtool.md` (the `format.ts` row) say so.
5. **The PostgreSQL JSON codec** (`8decd4a7`, `04954ba8`, `dee15e19`), the item the coordinator marked most important: `db/pg-codecs.ts`
   `toJsonText` is the `toDriver` of `jsonText`. It is `JSON.stringify(value)`; only when that text holds an escape of U+0000 or of an
   unpaired surrogate (`/\\u(?:0000|d[89a-f][0-9a-f]{2})/`) does it stringify again with a replacer that applies `wellFormed` to every string
   VALUE. Every one of the 46 JSON columns of `schema.pg.ts` goes through it (`readings.reader`, `querent`, `revisions.snapshot`,
   `interpretations.author`, the audit `details`, ...), which is why field-by-field cleaning is no longer the fix. SQLite's `json<T>` is
   untouched. Object KEYS are not reached by a replacer: said in the comment (in the `shortcut:` form) and in ADR-0139; the dump preflight
   reports such a document. ADR-0139 describes it where it describes `jsonText`.
   - Tests (`db/pg-codecs.test.ts`, 22, portable): honest documents byte for byte equal to `JSON.stringify` (nested, an emoji as a character
     and as two code units, a person's typed backslash-u text, empty values, other control characters, a reader label, an array, `""`, `null`,
     a number); a poisoned document comes out well-formed with no escape left; seven single-kind cases (first and last high, first and last
     low, a high that ends the text, NUL inside, NUL alone) so that a gap in the detection pattern cannot hide behind another kind; the typed
     backslash-u text stays as typed beside a cleaned string; an object key is left as it is and `problemOf` reports it; and the end-to-end
     test: account A (own entity) posts a reading whose reader label ends in a lone high surrogate and whose querent label holds a NUL, account
     B (one entity, one reading naming it) and A each list, open, export and delete their entity: eight answers, all 200; on PostgreSQL the
     stored `reader`, `querent` and the revision snapshot hold no escape, on SQLite they still do (nothing changed there).
   - Cost: on a 2.4 MB document `JSON.stringify` took 4.3 ms, the detection `test` 0.27 ms, the second pass with a replacer 8.4 ms (only for a
     document that holds a match; a typed backslash-u text also takes it, with the same bytes).

## Decisions and why
- **`provider` and `model` are not cleaned, and the MCP handler is unchanged.** `packages/mcp/src/tools.ts` holds them to the `ProviderId` and
  `ModelId` patterns before the handler runs, in both protocol shapes (2025-06-18 `callTool`, 2026-07-28 `modernTool`), so they cannot carry a
  surrogate or a NUL, and the fallback of `cleanName(name ?? model, model)` only ever sees a pattern-valid model. A test sends both shapes
  and asserts a refusal and an unchanged count of interpretations. Cleaning them in the handler would be dead code. This differs from the
  brief's wording ("provider, model and the fallback"); the reason is the schema.
- **`llm/routes.ts` is unchanged.** Its strings come from the person's own request (the paste channel), not from an app: the person's own text
  is M11.4's lane, and on PostgreSQL the codec now cleans what it writes.
- **The codec, not the call sites, is the fix on PostgreSQL; the earlier cleaning stays for SQLite and as the early boundary.** After the codec,
  `cleanName` and the import cleaning no longer change what PostgreSQL stores (see the mutation table: the PostgreSQL integration tests pass
  without them), so the brief's acceptance test for item 2 ("remove the cleaning, the test fails on PostgreSQL") now holds on SQLite (3 of 4
  and 1 of 1) and, on PostgreSQL, only for the unit test of `cleanName` (1 of 4); the codec's own mutation is the PostgreSQL proof. They still decide what a SQLite journal keeps, and a journal that holds a poisoned document is refused by the dump preflight
  when it is moved to PostgreSQL. A reader who wants the smallest code can delete `wellFormedAuthor` (import.ts) and the `wellFormed` in
  `cleanName`, and loses exactly that.
- **`wellFormed` removes a NUL instead of replacing it.** It is what ADR-0140 decision 6 does for the search fold; the codec follows. `cleanName`
  keeps its older rule (a control character becomes a space) because it runs first.
- **A json-text document that holds the escape is a finding of the preflight, not something the copy cleans.** The dump is a byte-identical
  copy (ADR-0145); changing a stored value during a move is the owner's call (see "Needs the owner").
- **B1 and S1 stay with T3-K.** I did not touch `entities/store.ts` (B1: `readingIdsOf`, `readingCounts` without a `user_id`) or
  `entities/purge.ts` (S1). The codec closes the NEW-write trigger of all four review items (B1, S1,
  S2, N1: reader and querent, snapshots, the job `details`, authors), so a poisoned row can now only be a row that was written before the
  codec (a SQLite journal moved over, or a PostgreSQL database that ran before this commit).

## Evidence
All focused, as the brief says; the guards and the typecheck were run after the last code commit; the orchestrator runs the full check.

| What | SQLite | PostgreSQL 19 |
|---|---|---|
| `packages/core/src/search` (the 4 `wellFormed` tests and the fold tests) | 55 passed, 2 files | |
| `db/pg-codecs.test.ts` | 22 passed | 22 passed |
| `mcp/author-jsonb.test.ts` | 4 passed | 4 passed |
| `mirror/author-jsonb.test.ts` | 1 passed | 1 passed |
| `dbtool/format.test.ts` | 9 passed | 9 passed |
| `dbtool/pg.verify.test.ts` (PostgreSQL only) | skipped without the URL | 11 passed |
| the five files together | 36 passed, 4 files (server project) | 47 passed, 5 files (`server-pg` project) |

Beyond my own files (the codec is now the write path of all 46 JSON columns on PostgreSQL, and I changed `cleanName` and the mirror import):
- SQLite, `src/oauth src/mirror src/dbtool src/db`: 872 passed, 125 skipped (the PostgreSQL-only files), 52 files passed and 4 skipped.
- PostgreSQL, every portable test file that names a NUL or an unpaired surrogate or touches the fragments (15 files: `attachments`,
  `dbtool/pg.roundtrip`, `dbtool/source`, `entities/json-isolation`, `entities/transfer/zip-read`, `ephemeris/star`, `llm/relevant-prefilter`,
  `me/mu6-export`, `oauth/oauth-authorize`, `oauth/oauth-register`, `people/mu6-privilege`, `search/search`, `search/tag-counts`,
  `db/fragments`, `db/fragments-sites`): 302 of 308 passed. The 6 that fail are all in `search/search.test.ts` and all say
  `42601 syntax error at or near "MATCH"` at `readings/list.ts:189`: the full-text search twin is not ported yet (T3-K's lane), not the codec.
- The schema-sync steps of `check` load `schema.pg.ts` (and so `pg-codecs.ts`, which now imports `@seshatlas/core`) through drizzle-kit:
  `node scripts/db-generate.mjs --check` and `node scripts/gen-pg-schema.mjs --check` both pass.

Guards: `check-async-misuse`, `check-db-access`, `check-user-scope`, `check-sql-portability` and `check-no-randomness` exit 0; `tsc --noEmit` is
clean in `apps/server` and `packages/core`; Biome is clean on every path I changed. No scratch database of mine is left: after the last run
`pg_database` of the shared container lists `postgres`, `template0` and `template1` only.
Privacy (P7): no test title and no finding holds a value; the finding names table, row ordinal and column only.

**Mutations** (each: one line changed in a committed file, the tests run, the file restored and checked with `git diff --quiet`).

| Mutation | SQLite | PostgreSQL |
|---|---|---|
| codec: `ILL_FORMED_ESCAPE.test(text)` replaced by `false` (no normalization) | 9 of 22 fail (the unit tests; the codec is not on SQLite's path) | 11 of 22 fail, both end-to-end tests among them |
| codec pattern: no NUL alternative / high surrogates only / a gap among the lows / no `d8` | each fails at least one single-kind test (unit tests, the same on both backends; run on SQLite) | |
| codec pattern: only `d` plus one digit, without the tail | passes: an equivalent mutant (it only fires the second pass more often, same bytes) | |
| `cleanName` without `wellFormed` | 3 of 4 fail | 1 of 4 fails (the unit test of `cleanName`: the codec cleans the stored document anyway) |
| import: `author: i.author` instead of `wellFormedAuthor(...)` | 1 of 1 fails | passes (the codec cleans it); before the codec commit it failed on both |
| preflight: the new check replaced by `false` | 2 of 9 fail (`format.test.ts`) | 3 of 20 fail (those two and the one in `pg.verify.test.ts`) |
| preflight: object keys not looked at | 1 of 9 fails | 1 of 20 fails |
| preflight: no surrogate half | 2 of 9 fail | 3 of 20 fail |
| preflight: no NUL half | 2 of 9 fail | 2 of 20 fail |

The end-to-end mutation was first run when B's pages (`readingIdsOf`, `readingCounts`) had no account condition, and then B's calls failed.
The last run is at `dee15e19` plus T3-K's `be201533` (the entity pages read the owner's readings only): B's four answers stay 200, A's own
four are 500 (A's own reader cast fails), and the stored-text test fails, so the end-to-end tests still need the codec.

## Found, not fixed
1. **The header of `db/fragments.ts` is wrong** ("Documents of ids and fixed words cannot hold one"): it misses `readings.reader` and `querent`,
   `revisions.snapshot`, the audit `details` and `interpretations.author`. The coordinator is correcting it. With the codec it can say: new
   writes on PostgreSQL are cleaned in `jsonText`; a row written earlier is not.
2. **A poisoned row that exists already is not repaired.** A SQLite journal keeps new poison too (the person's text on SQLite is untouched),
   and a PostgreSQL database that ran before `8decd4a7` may hold some. The preflight finds them at export or scan time, by table and row;
   nothing rewrites them, and the copy stops. A repair path (a `db` subcommand or a `--clean-json` option that applies `wellFormed` to every
   string value of the json-text columns and reports the rows it changed) does not exist.
3. **S1, S2 and N1 of the review still read other accounts' documents** (B1 is T3-K's `be201533`, now on the branch): `entities/purge.ts:274-281`
   casts `revisions.snapshot` with the account scope only in a semi-join (S1); `jobs/run.ts:217` `latest` casts every `mirror.*` job row, which
   `Scheduler.start()` awaits before the server serves (S2); `mcp/queue.ts:132` casts `interpretations.author` with the account condition on the
   joined table (N1). With the codec they fail only on a row written before it (see 2), so they are a legacy-row risk, not a new-write one,
   and the review's `wellFormed(safeError(...))` for S2 is no longer needed on PostgreSQL (the `details` column goes through the codec). Their
   account scoping would still be right on its own terms. T3-K's notes ([t3-K.md](t3-K.md)) name the same three.
4. **Plain `text` columns and NUL** (PostgreSQL 22021) and the person's own text on SQLite are the M11.4 input rule; the codec does not cover
   them. A lone surrogate in a plain text column is turned into U+FFFD by the node driver (the reviewer saw it for `readings.question`).
5. **`docs/handoffs/m11-pg-schema.md`** (row 12 and the byte-for-byte line 36) still says "JSON as PostgreSQL `text`" and "exactly
   `JSON.stringify(value)`"; true for honest values, and the one exception is now in ADR-0139. Not my path.
6. Seen once and not mine: `mcp/queue.test.ts`, the mirror round trip, failed on PostgreSQL at a `MATCH` (the search twin was not ported
   yet). T3-K's search work may have mended it; I did not look again.
7. Other agents' uncommitted work that I met and left alone: hunks in `db/facade.ts`, `db/sqlite.ts`, `db/sqlite.test.ts`,
   `db/fragments-sites.test.ts` and the `entities/` files (all committed since), and the untracked `scripts/docker-pg-smoke.mjs` (still
   there). For a while the entity endpoints answered 500 on SQLite because a signature in `entities/store.ts` had changed before its callers
   did; it settled, and my tests were run again against the committed result.

## Not checked
- **The key space of each JSON column.** The codec cannot reach an object key (a replacer sees values). I read no column's schema to prove that
  its keys are field names and ids and never a person's text (`cast`, `answers`, `spellings`, `payload`, `details` are the ones to look at). The
  preflight reports one; `pg-codecs.test.ts` pins that the codec leaves it as it is.
- **A real hash-join plan** with a poisoned legacy row (S1, N1) on realistic statistics. The review proved it under `enable_nestloop = off`; I did
  not re-run it, and the codec removes the new-write trigger, so the case left is a legacy row.
- **A repair of a legacy row on a running PostgreSQL deployment** (see Found 2): nothing was built, so nothing was tried.
- **Every `jsonText` column end to end.** The end-to-end test uses reader, querent and snapshot; the other columns pass through the same
  `toDriver` (the unit tests), not through a request each.
- **Raw SQL that writes a JSON document**: I grepped `apps/server/src` for `json_set`, `jsonb_set`, `json_object` and raw `UPDATE ... SET
  <json column>` and found none outside tests, so no write bypasses the codec; a later raw write would.

## Needs the owner
- **What should the move do with a poisoned legacy row?** Today the preflight refuses and names the row (table, ordinal, column). Whether the
  person can mend it depends on the column: a reading's reader or querent label can be retyped (the PATCH of a reading), but the snapshot of
  an earlier revision keeps the old label; an app's author document and a job's `details` have no edit at all, so those need a hand edit of
  the journal. Options: keep refusing (the copy stays byte-identical, ADR-0145); `db migrate --clean-json` (the copy applies `wellFormed` to every
  string value and prints the rows it changed, so the copy is no longer byte-identical for them); or the M11.4 input rule on SQLite, so that no
  new poison enters a journal. Recommended: the input rule at the zod boundary (the same `wellFormed`), plus the option for rows that exist.

## Files changed
- `packages/core/src/search/well-formed.ts` (new), `well-formed.test.ts` (new), `fold.ts`, `packages/core/src/index.ts`
- `apps/server/src/oauth/clients.ts`, `apps/server/src/mcp/author-jsonb.test.ts` (new)
- `apps/server/src/mirror/import.ts`, `apps/server/src/mirror/author-jsonb.test.ts` (new)
- `apps/server/src/dbtool/format.ts`, `format.test.ts`, `pg.verify.test.ts`, `docs/adr/0145-db-dump-format.md`, `docs/handoffs/m11-dbtool.md`
- `apps/server/src/db/pg-codecs.ts`, `apps/server/src/db/pg-codecs.test.ts` (new), `docs/adr/0139-pg-schema-generator.md`
- this file (new)

## Commits
- `32987562` feat(core): wellFormed(), unpaired surrogates to U+FFFD and U+0000 removed, for text that reaches a JSON document (M11)
- `39f5bfa7` fix(server): an app's name is well-formed before it reaches an author document: one unpaired surrogate no longer stops every app on PostgreSQL (M11)
- `f9427282` fix(server): a mirror or an entity file cannot bring an author document that PostgreSQL's jsonb refuses (M11)
- `bd89b133` feat(server): the dump preflight finds a JSON document that PostgreSQL's jsonb refuses: an escaped NUL or lone surrogate in a string or key (M11.3)
- `8decd4a7` fix(server): the PostgreSQL JSON codec cleans a string value that jsonb refuses: one person's reader label no longer fails other accounts' queries (M11)
- `04954ba8` test(server): each kind of string that jsonb refuses is cleaned on its own, so a gap in the codec's detection pattern cannot hide (M11)
- `dee15e19` docs(server): the codec's limit on object keys is written as a shortcut, and says the keys were not audited column by column (M11)
- `bec66cf6` docs: the T3-J notes: JSON documents that PostgreSQL's jsonb refuses, the helper, the preflight and the codec, with the evidence and what is left
- the commit that edits this file after the advisor's review (it touches this file only)

## Commands to re-run
```sh
corepack pnpm exec vitest run packages/core/src/search
( cd apps/server && corepack pnpm exec vitest run --project server --maxWorkers=2 src/db/pg-codecs.test.ts src/mcp/author-jsonb.test.ts src/mirror/author-jsonb.test.ts src/dbtool/format.test.ts )
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url) SESHATLAS_TEST_DB_PREFIX=m11j_   # from the clone root
corepack pnpm test:pg --maxWorkers=2 apps/server/src/db/pg-codecs.test.ts apps/server/src/mcp/author-jsonb.test.ts apps/server/src/mirror/author-jsonb.test.ts apps/server/src/dbtool/format.test.ts apps/server/src/dbtool/pg.verify.test.ts
node scripts/db-generate.mjs --check && node scripts/gen-pg-schema.mjs --check   # drizzle-kit still loads schema.pg.ts
```

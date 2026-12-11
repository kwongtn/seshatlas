# M11 PostgreSQL triage: what fails when the portable server suite runs on PostgreSQL 19

T3-N3, 2026-12-10. This is the work list of M11.2 (search and raw SQL). Every number below comes from the three runs of section 1; the commands to repeat them are in section 9. Product SQL is NOT fixed here: the brief of N3 left it to M11.2. What N3 could fix on the test side is fixed (section 6).

## 1. The runs

The two PostgreSQL runs ran back to back from the repository root at commit `767d6ce` of branch `m11-t3` (clean tree). The SQLite run came first, at `542669c` with 12 uncommitted files of other agents: `db/boot-pg-lock.test.ts`, `db/boot-pg.test.ts`, `db/boot-pg.ts`, `db/boot-process.test.ts`, `db/exec.types.test.ts`, `entities/purge.ts`, `test/pg-cluster.ts` and 5 documents in the tree, so it ran the same files up to a few commits of other areas. All ran with `--maxWorkers=40%` on the shared Mac; load averages (1, 5, 15 minutes) at the start and the end: SQLite 5.20 13.36 16.00 ; 6.70 8.15 11.79; PostgreSQL as is 3.02 6.69 10.93 ; 6.54 6.87 9.53; probe 6.54 6.87 9.53 ; 7.33 7.21 8.66. Each was made once.

| | SQLite (`--project server`) | PostgreSQL 19 as is (`server-pg`) | PostgreSQL 19 with the three probe functions |
|---|---|---|---|
| test files collected | 322 | 228 | 228 |
| files with a failure | 0 | 103 | 24 |
| tests passed | 5489 | 2858 | 4439 |
| tests failed | 0 | 323 | 70 |
| tests skipped | 106 | 1338 | 10 |
| tests in all | 5595 | 4519 | 4519 |
| wall time (`time`) | 9:47 (587 s) | 6:08 (368 s) | 7:09 (429 s) |
| Vitest's own `Duration` | 585.83 s | 368.18 s | 428.61 s |
| CPU time user + sys | 2341 s + 385 s | 1314 s + 210 s | 1485 s + 244 s |

Reading it: SQLite passes everything it does not skip on purpose. On PostgreSQL the same portable files (4519 tests) pass 2858 as is, fail 323 and skip 1338 (1328 of them behind failed hooks). 270 of the 323 failures pass once SQLite's `json_extract`, `json_each` and `instr` exist: that first layer is 83 % of what fails. What is still red with them, 70 tests (17 of them were hidden behind a failed hook as is), is three product statements and what follows from them: full-text search (41), the purge statement (23), the tag query (5); 1 more is a consequence. The wall times are not a test-for-test comparison: SQLite ran 94 more files (1076 tests) than PostgreSQL collects, and PostgreSQL as is skipped 1338 tests (most of them behind failed hooks). The probe run, in which nearly everything ran, took 7:09 (429 s) for 4439 passing tests, against 9:47 (587 s) for 5489 on SQLite.

The probe run is not a fix. It defines SQLite's `json_extract`, `json_each` and `instr` as PostgreSQL functions in the run's template database (`apps/server/src/test/pg-probe-shims.sql`), so that the tests get past the first layer of product SQL and show the second one. Nothing of it is in the product or in a migration.

## 2. What did not run on PostgreSQL, and why

1. **94 of 322 test files are not collected** by `server-pg`: their first comment lines say `// sqlite-only: <reason>` (`apps/server/src/test/sqlite-only.ts` reads the marker, no list is kept by hand). They hold 1076 tests, of which 1072 pass on SQLite in the run above. Reasons:

   - 87 files: raw SQLite handle (`sqliteClient`)
   - 3 files: opens the backup's db.sqlite with better-sqlite3
   - 1 file: plants raw values and reads raw bytes with sqliteClient to prove what the dump keeps byte for byte.
   - 1 file: corrupts a copied SQLite target with raw statements and shifts sqlite_sequence; the PostgreSQL targets are
   - 1 file: plants raw values in a target and reads sqlite_sequence with sqliteClient; the PostgreSQL ends of the same
   - 1 file: the SQLite side of the opener (assertBackend refuses a SQLite configuration in the PostgreSQL project)

   Files per directory: mcp 11, entities 11, mirror 9, professional 6, readings 6, oauth 5, jobs 5, auth 4, llm 3, dbtool 3, me 3, people 3, rectify 3, (top) 2, context 2, packs 2, review 2, db 2, account 2, backup 2, learn 1, test 1, lookup 1, search 1, guides 1, attachments 1, perf 1, stats 1. Most of these marks were made by the conversion (tests that read or plant rows through the SQLite handle `sqliteClient`); they are the part of the suite whose assertions about the database have no PostgreSQL twin yet. N3 added no mark (every failure below is product SQL, a consequence of it, or the load of the machine).
2. **10 tests are skipped inside collected files** when the product is out of the way (the probe run). They are the tests that name their own reason. (SQLite skips 106: 102 are the PostgreSQL-gated tests of the collected files, which need `SESHATLAS_TEST_DATABASE_URL` and run in `server-pg`, and 4 sit in sqlite-only files.)

   - `db/boot-pg-lock.test.ts`: 2 need `SESHATLAS_TEST_OUTAGE_CONTAINER`: a PostgreSQL container of their own, which they stop and start (the file was deleted by the N2 review fixes; its cases moved into `db/boot-pg.test.ts` and `db/boot-process.test.ts`)
   - `db/boot-process.test.ts`: 4 the same variable (the server process against a container of its own)
   - `db/tx-options.test.ts`: 3 each belongs to one backend and skips on the other (the SQLite `query_only` and file-lock tests, the PostgreSQL snapshot control)
   - `professional/review-g2-input.test.ts`: 1 the one test that reads database pages, the WAL and `backup()`: a per-test skip on PostgreSQL

3. **As is, 1338 tests are skipped**, 1328 of them in 27 files that failed: a `beforeAll` of the file (or of a `describe`) failed on a 500 (the setup makes a person, a chart or a reading, and that SQL does not exist on PostgreSQL yet) or timed out, and Vitest skips every test behind a failed hook. They run in the probe run (4439 tests pass there), so they are coverage hidden by the first layer, not lost. The other 10 are skips of the tests themselves: `db/boot-pg-lock.test.ts` 2, `db/boot-process.test.ts` 4, `db/tx-options.test.ts` 3, `professional/review-g2-input.test.ts` 1.

## 3. The causes

Class = what the first failing statement of the test was (the harness prints the SQLSTATE, the message and the product line behind every 500: `[server log: 42883 function json_extract(text, unknown) does not exist at readings/list.ts:64 on /api/readings]`). Owner is M11.2 for every class below: there is no harness bug left and no test that needs a `sqlite-only` mark.

| class | what it is | tests failing as is | still failing with the three functions |
|---|---|---|---|
| `json_extract` | SQL semantics: `json_extract(col, '$.x')` on a JSON text column (SQLite JSON1) | 259 | 0 |
| `json_each` | SQL semantics: `json_each(col)` over a JSON array in a text column | 3 | 0 |
| `json_group_array` | SQL semantics: `json_group_array(...)` over `json_each` (purge rewrites `export_records.entity_ids`) | 9 | 23 |
| `instr` | SQL semantics: `instr(a, b)` (SQLite string function) | 2 | 0 |
| `group_by` | SQL semantics: a `GROUP BY` that selects columns not in the group (SQLite allows it, PostgreSQL does not) | 1 | 5 |
| `fts_match` | SQL semantics: full-text search (FTS5 `MATCH`, `bm25`, `rowid`, `snippet` side tables); the PostgreSQL search tables do not exist yet | 25 | 41 |
| `json_family` | SQL semantics, found by difference: fails as is, passes with the three functions, the log line did not show which | 23 | 0 |
| `consequence` | consequence of an earlier failure (state left behind, or a transaction the product left aborted) | 1 | 1 |
| all | | 323 | 70 |

- **JSON in text columns** (`json_extract` 259, `json_each` 3, `instr` 2, found by difference 23; 287 tests in all as is, 0 with the three functions). JSON columns are `text` on PostgreSQL (ADR-0139) and SQLite's JSON1 functions do not exist there. The statements read an id out of a stored document (`readings.reader`, `interpretations.author`, `audit_events.details`, `revisions.snapshot`) or walk a stored array (`readings.mentions`, `export_records.entity_ids`). M11.2 picks one portable form (a helper in `db/` that renders per backend, or a column or a link table that makes the document unnecessary: `reading_mentions` already holds the mentions as rows); the sites are listed below. The `instr` is the tag filter, which decision 11 of `m11-status.md` already moves to `foldForSearch` in M11.2.
- **The purge statement** (`json_group_array` over `json_each`, `entities/purge.ts`): one `UPDATE export_records SET entity_ids = ...` that every entity purge runs. It is why every purge answers 500 on PostgreSQL: 9 tests as is, 23 with the three functions (the purge tests of `entities/`, `professional/`, `rectify/`, `context/` and `mirror/`, which race a purge against something else).
- **Search (FTS5), stated once**: 25 tests fail on it as is and 41 with the three functions (`search/`, the `q` filter of the reading and person lists, the history bundle's text filter, the MCP `search_readings` and `list_entities` queries, the reindex tests, and the routes the cross-user matrices run). SQLite's search is two FTS5 virtual tables (`readings_fts`, `entities_fts`) read with `MATCH`, `bm25`, `rowid` and `snippet`; PostgreSQL has none of that and the write side of the index runs today only against the harness's stand-in tables. It is the one piece of M11.2 that is design (ADR-0140, `m11-search-fold.md`), not a port. The tests need no change.
- **The tag query** (`GROUP BY tags.name` selecting `color` and `description`, `search/routes.ts`): PostgreSQL wants the grouped columns; the table's primary key is `(user_id, name)`, so grouping by both fixes it. 1 as is, 5 with the three functions (the tag list, the search page, the card page).
- **Consequences** (1 as is, 1 with the three functions): a test that fails after changing state (a language setting) leaves it for the next one. The cross-user tests (`test/cross-user/`) fail on PostgreSQL in a second way, "A statement failed inside this transaction and the error was swallowed": they read the database inside a transaction that the failing route has aborted. They are counted under the route's own cause (search or the tag query), not here.
- **Environment**: none in this run (the run of `2afbeac` at load 14 to 28 timed out three hooks and one test that pass alone).
- **Owner**: M11.2 for every class above. No harness bug is open, no failure is a product bug of another kind, and none needs a `sqlite-only` mark.

### The product SQL behind them (this tree)

Found by reading the product code (tests, test helpers, `db/`, `dbtool/` left out). Each line is a place M11.2 has to port or replace; the SQL portability guard's baseline (`scripts/sql-portability-baseline.json`) lists the same families.

**`json_extract`**: 12 lines

```
entities/purge.ts:206  sql`json_extract(${readings.reader}, '$.id') = ${id}`,
entities/purge.ts:276  fix.idle ? sql`json_extract(${revisions.snapshot}, '$.querent.id') = ${id}` : undefined,
entities/store.ts:311  OR json_extract(r.reader, '$.id') = ${entityId}
entities/store.ts:623  UNION ALL SELECT json_extract(r.reader, '$.id'), r.id FROM readings r
entities/store.ts:624  WHERE r.deleted_at IS NULL AND json_extract(r.reader, '$.id') IN (${list})
jobs/run.ts:216  ...(scheduledOnly ? [sql`json_extract(${auditEvents.details}, '$.trigger') = 'schedule'`] : []),
llm/bundle.ts:164  return sql`NOT (r.querent_key IN ${ids} OR coalesce(json_extract(r.reader, '$.id'), '') IN ${ids}
mcp/queue.ts:131  where.push(sql`json_extract(${interpretations.author}, '$.client_id') = ${query.client_id}`);
mcp/tools-readings.ts:525  sql`json_extract(${interpretations.author}, '$.client_id') = ${ctx.p.clientId}`,
mcp/visibility.ts:9  return sql`NOT (r.querent_key IN ${ids} OR coalesce(json_extract(r.reader, '$.id'), '') IN ${ids}
oauth/clients.ts:262  sql`json_extract(${interpretations.author}, '$.client_id') = ${c.id}`,
readings/list.ts:64  sql`(r.querent_key = ${entityId} OR json_extract(r.reader, '$.id') = ${entityId} OR EXISTS (SELECT 1 FROM reading_ment
```

**`json_each`**: 5 lines

```
entities/page.ts:144  sql`EXISTS (SELECT 1 FROM json_each(${exportRecords.entity_ids}) j WHERE j.value = ${id})`,
entities/purge.ts:207  sql`EXISTS (SELECT 1 FROM json_each(${readings.mentions}) j WHERE j.value = ${id})`,
entities/purge.ts:614  SET entity_ids = (SELECT json_group_array(j.value) FROM json_each(export_records.entity_ids) j WHERE j.value <> ${row.
entities/purge.ts:616  AND EXISTS (SELECT 1 FROM json_each(export_records.entity_ids) j WHERE j.value = ${row.id})`);
llm/bundle.ts:143  parts.push(sql`EXISTS (SELECT 1 FROM json_each(r.mentions) j WHERE j.value = ${m})`);
```

**`json_group_array`**: 1 line

```
entities/purge.ts:614  SET entity_ids = (SELECT json_group_array(j.value) FROM json_each(export_records.entity_ids) j WHERE j.value <> ${row.
```

**`instr`**: 1 line

```
search/routes.ts:54  contains ? sql`instr(${tags.name}, ${fold(contains)}) > 0` : undefined,
```

**`fts_match`**: 14 lines

```
entities/list.ts:59  where.push(sql`e.seq IN (SELECT rowid FROM (${fts.sql}))`);
entities/purge.ts:633  await tx.rawExec(sql`DELETE FROM entities_fts WHERE rowid = ${row.seq}`); // rowid = entities.seq
entities/store.ts:286  await db.rawExec(sql`DELETE FROM entities_fts WHERE rowid = ${row.seq}`);
entities/store.ts:300  sql`INSERT INTO entities_fts(rowid, name, aliases, summary, stories)
llm/bundle.ts:190  if (fts) where.push(sql`r.seq IN (SELECT rowid FROM (${fts.sql}))`);
mcp/tools-readings.ts:112  where.push(sql`r.seq IN (SELECT rowid FROM (${fts.sql}))`);
readings/list.ts:173  const from = fts ? sql`readings r JOIN (${fts.sql}) f ON f.rowid = r.seq` : sql`readings r`;
readings/list.ts:226  sql`SELECT interpretations AS b, entities AS e FROM readings_fts WHERE rowid = (SELECT seq FROM readings WHERE id = ${
readings/store.ts:233  await db.rawExec(sql`DELETE FROM readings_fts WHERE rowid = ${row.seq}`);
readings/store.ts:261  sql`INSERT INTO readings_fts(rowid, question, context_notes, tags, cards, interpretations, entities)
search/fts.ts:61  if (long.length) where.push(sql`${t} MATCH ${long.map(ftsString).join(' AND ')}`);
search/fts.ts:72  sql: sql`SELECT rowid${long.length ? sql`, bm25(${t}) AS rank` : sql`, 0 AS rank`} FROM ${t} WHERE ${sql.join(where, s
search/fts.ts:79  await db.rawExec(sql`DELETE FROM readings_fts WHERE rowid = ${seq}`);
search/fts.ts:83  await db.rawExec(sql`DELETE FROM entities_fts WHERE rowid = ${seq}`);
```

**`GROUP BY`**: `search/routes.ts:38` (`tagCounts`: selects `tags.name`, `tags.color`, `tags.description` and `count(...)`; the `.groupBy(tags.name)` is at `:57`; the primary key is `(user_id, name)`).

Not in the list because it is not a failure today: the write side of the index (`readings/store.ts`, `entities/store.ts`, `entities/purge.ts`, `search/fts.ts`) runs on PostgreSQL only because the harness creates the two stand-in tables.

## 4. By directory

| directory | files failing as is | tests failing as is | classes as is | tests failing with the three functions |
|---|---|---|---|---|
| `context` | 42 | 188 | json_extract 171, json_family 16, json_group_array 1 | 1 |
| `entities` | 8 | 43 | json_extract 27, json_group_array 7, json_family 5, json_each 3, fts_match 1 | 17 |
| `oauth` | 6 | 19 | json_extract 18, json_family 1 | 0 |
| `mcp` | 3 | 16 | json_extract 16 | 3 |
| `search` | 2 | 12 | fts_match 10, instr 1, group_by 1 | 12 |
| `readings` | 2 | 8 | fts_match 8 | 8 |
| `professional` | 3 | 7 | json_extract 5, fts_match 1, json_group_array 1 | 5 |
| `(top)` | 1 | 7 | json_extract 7 | 0 |
| `rectify` | 4 | 6 | json_extract 6 | 2 |
| `llm` | 3 | 4 | fts_match 3, json_extract 1 | 3 |
| `jobs` | 1 | 4 | json_extract 4 | 0 |
| `annotations` | 1 | 3 | instr 1, consequence 1, json_extract 1 | 2 |
| `review` | 2 | 3 | json_extract 2, fts_match 1 | 1 |
| `mirror` | 1 | 2 | json_extract 1, json_family 1 | 1 |
| `settings` | 1 | 1 | fts_match 1 | 1 |
| `test` | 0 | 0 |  | 14 |
| all | 80 | 323 | | 70 |

80 files hold failing tests; 23 more failed in a hook with every test skipped (below), so 103 files fail in all. The directory `test` is `test/cross-user`: its tests are skipped behind a failed hook as is.

### Per file

| file | failed as is | skipped as is | class(es) as is | failed with the three functions | class(es) with them |
|---|---|---|---|---|---|
| `annotations/annotations.test.ts` | 3 | 0 | instr 1, consequence 1, json_extract 1 | 2 | group_by 1, consequence 1 |
| `context/chart-options.test.ts` | 4 | 0 | json_extract 3, json_family 1 | 0 |  |
| `context/charts-copy.test.ts` | 2 | 0 | json_extract 2 | 0 |  |
| `context/charts-export-review.test.ts` | 4 | 0 | json_family 3, json_extract 1 | 0 |  |
| `context/charts-houses.test.ts` | 3 | 0 | json_extract 3 | 0 |  |
| `context/charts-privacy.test.ts` | 8 | 0 | json_extract 7, json_family 1 | 0 |  |
| `context/charts.test.ts` | 8 | 0 | json_extract 7, json_family 1 | 0 |  |
| `context/feng-shui-states.test.ts` | 3 | 0 | json_extract 3 | 0 |  |
| `context/feng-shui-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/feng-shui-wiring.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/gematria-states.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `context/gematria-switch.test.ts` | 8 | 0 | json_extract 8 | 0 |  |
| `context/gematria-vectors.test.ts` | 3 | 0 | json_extract 3 | 0 |  |
| `context/hebrew-gate.test.ts` | 2 | 120 | json_extract 2 | 0 |  |
| `context/hebrew-states.test.ts` | 5 | 0 | json_extract 4, json_family 1 | 0 |  |
| `context/hebrew-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/hebrew-web-contract.test.ts` | 2 | 0 | json_extract 1, json_family 1 | 0 |  |
| `context/human-design-states.test.ts` | 5 | 0 | json_extract 4, json_family 1 | 0 |  |
| `context/human-design-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/kp-states.test.ts` | 4 | 0 | json_extract 4 | 0 |  |
| `context/kp-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/kp-wiring.test.ts` | 6 | 0 | json_extract 6 | 0 |  |
| `context/m11-claims.test.ts` | 2 | 0 | json_group_array 1, json_extract 1 | 1 | json_group_array 1 |
| `context/mesoamerican-dreamspell.test.ts` | 3 | 0 | json_extract 3 | 0 |  |
| `context/mesoamerican-gate.test.ts` | 9 | 0 | json_extract 9 | 0 |  |
| `context/mesoamerican-states.test.ts` | 5 | 0 | json_family 3, json_extract 2 | 0 |  |
| `context/mesoamerican-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/mesoamerican-web-contract.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `context/numerology-leak.test.ts` | 6 | 0 | json_extract 5, json_family 1 | 0 |  |
| `context/numerology-states.test.ts` | 3 | 0 | json_extract 3 | 0 |  |
| `context/numerology-switch.test.ts` | 7 | 0 | json_extract 7 | 0 |  |
| `context/numerology-vectors.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `context/numerology-wiring.test.ts` | 6 | 0 | json_extract 6 | 0 |  |
| `context/time-known.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/timing-states.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `context/timing-switch.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `context/vedic-blocks-gate.test.ts` | 14 | 0 | json_extract 14 | 0 |  |
| `context/vedic-blocks-identity.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `context/vedic-gate.test.ts` | 6 | 100 | json_extract 6 | 0 |  |
| `context/vedic-states.test.ts` | 7 | 0 | json_extract 4, json_family 3 | 0 |  |
| `context/vedic-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `context/western-blocks-settings.test.ts` | 2 | 0 | json_extract 2 | 0 |  |
| `context/western-blocks-switch.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `entities/clients.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `entities/entities.test.ts` | 6 | 0 | json_extract 5, fts_match 1 | 2 | fts_match 1, json_group_array 1 |
| `entities/export-names.test.ts` | 1 | 0 | json_family 1 | 0 |  |
| `entities/exports-choice.test.ts` | 6 | 0 | json_each 3, json_extract 2, json_family 1 | 0 |  |
| `entities/m11-claims.test.ts` | 17 | 0 | json_extract 10, json_group_array 7 | 14 | json_group_array 14 |
| `entities/mu0-left-system.test.ts` | 3 | 0 | json_extract 3 | 1 | json_group_array 1 |
| `entities/transfer/left-system.test.ts` | 2 | 0 | json_extract 2 | 0 |  |
| `entities/transfer/m11-claims.test.ts` | 3 | 0 | json_family 3 | 0 |  |
| `jobs/m11-claims.test.ts` | 4 | 0 | json_extract 4 | 0 |  |
| `llm/bundle.test.ts` | 1 | 0 | fts_match 1 | 1 | fts_match 1 |
| `llm/m11-claims.test.ts` | 2 | 0 | fts_match 2 | 2 | fts_match 2 |
| `llm/review-k.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `mcp/m11-claims.test.ts` | 2 | 0 | json_extract 2 | 0 |  |
| `mcp/queue.test.ts` | 0 | 10 |  | 1 | fts_match 1 |
| `mcp/review-i.test.ts` | 13 | 4 | json_extract 13 | 1 | fts_match 1 |
| `mcp/sdk-client.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `mcp/tools.test.ts` | 0 | 29 |  | 1 | fts_match 1 |
| `mirror/import.test.ts` | 2 | 0 | json_extract 1, json_family 1 | 1 | json_group_array 1 |
| `oauth/m11-claims.test.ts` | 2 | 0 | json_family 1, json_extract 1 | 0 |  |
| `oauth/oauth-authorize.test.ts` | 5 | 0 | json_extract 5 | 0 |  |
| `oauth/oauth-register.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `oauth/oauth-secrets.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `oauth/oauth-users.test.ts` | 2 | 0 | json_extract 2 | 0 |  |
| `oauth/review-k.test.ts` | 8 | 0 | json_extract 8 | 0 |  |
| `professional/clients-canary.test.ts` | 3 | 0 | json_extract 2, fts_match 1 | 2 | fts_match 2 |
| `professional/m11-claims.test.ts` | 3 | 0 | json_extract 2, json_group_array 1 | 3 | json_group_array 3 |
| `professional/review-g2-input.test.ts` | 1 | 1 | json_extract 1 | 0 |  |
| `readings/m11-claims.test.ts` | 7 | 0 | fts_match 7 | 7 | fts_match 7 |
| `readings/sessions.test.ts` | 1 | 0 | fts_match 1 | 1 | fts_match 1 |
| `rectify/adopt.test.ts` | 2 | 0 | json_extract 2 | 0 |  |
| `rectify/cases.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `rectify/m11-claims.test.ts` | 2 | 0 | json_extract 2 | 2 | json_group_array 2 |
| `rectify/routes.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `review-n.test.ts` | 7 | 0 | json_extract 7 | 0 |  |
| `review/m6-annot.test.ts` | 2 | 0 | json_extract 1, fts_match 1 | 1 | fts_match 1 |
| `review/m6-privacy.test.ts` | 1 | 0 | json_extract 1 | 0 |  |
| `search/mu6-fts-scope.test.ts` | 5 | 0 | fts_match 5 | 5 | fts_match 5 |
| `search/search.test.ts` | 7 | 0 | fts_match 5, instr 1, group_by 1 | 7 | fts_match 5, group_by 2 |
| `settings/language.test.ts` | 1 | 0 | fts_match 1 | 1 | fts_match 1 |
| `test/cross-user/admin-attacker.test.ts` | 0 | 166 |  | 4 | fts_match 3, group_by 1 |
| `test/cross-user/canaries.test.ts` | 0 | 6 |  | 2 | fts_match 2 |
| `test/cross-user/matrix.test.ts` | 0 | 194 |  | 5 | fts_match 4, group_by 1 |
| `test/cross-user/mcp-matrix.test.ts` | 0 | 34 |  | 3 | fts_match 3 |

### Files that failed in a hook (their tests were skipped, not failed)

| file | tests skipped behind the hook | the hook's error | with the three functions |
|---|---|---|---|
| `context/cycles-pictures-gate.test.ts` | 49 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 49 passed |
| `context/feng-shui-gate.test.ts` | 55 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 55 passed |
| `context/gematria-gate.test.ts` | 56 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 56 passed |
| `context/human-design-gate.test.ts` | 55 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 55 passed |
| `context/human-design-picture-gate.test.ts` | 29 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 29 passed |
| `context/kp-gate.test.ts` | 59 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 59 passed |
| `context/numerology-gate.test.ts` | 56 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 56 passed |
| `context/vedic-division-gate.test.ts` | 27 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 27 passed |
| `context/vedic-pictures-gate.test.ts` | 41 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 41 passed |
| `context/wave2-pictures-gate.test.ts` | 67 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 67 passed |
| `context/wave3-pictures-gate.test.ts` | 81 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 81 passed |
| `context/western-blocks-gate.test.ts` | 54 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 54 passed |
| `llm/default-template.test.ts` | 7 | `42883 function json_extract(text, unknown) does not exist at oauth/clients.ts:254 on /api/connected-apps/local-tokens` | 7 passed |
| `mcp/architecture.test.ts` | 12 | `42883 function json_extract(text, unknown) does not exist at oauth/clients.ts:254 on /api/connected-apps/local-tokens` | 12 passed |
| `mcp/methods.test.ts` | 4 | `42883 function json_extract(text, unknown) does not exist at oauth/clients.ts:254 on /api/connected-apps/local-tokens` | 4 passed |
| `mcp/queue.test.ts` | 10 | `42883 function json_extract(text, unknown) does not exist at oauth/clients.ts:254 on /api/connected-apps/local-tokens` | 9 passed, 1 failed |
| `mcp/tools.test.ts` | 29 | `42883 function json_extract(text, unknown) does not exist at oauth/clients.ts:254 on /api/connected-apps/local-tokens` | 28 passed, 1 failed |
| `review/m6-mirror.test.ts` | 2 | `42883 function json_extract(text, unknown) does not exist at readings/list.ts:188 on /api/entities/<id>` | 2 passed |
| `test/cross-user/admin-attacker.test.ts` | 166 | `42883 function json_extract(text, unknown) does not exist at entities/store.ts:309 on /api/entities/<id>` | 162 passed, 4 failed |
| `test/cross-user/canaries.test.ts` | 6 | `42883 function json_extract(text, unknown) does not exist at entities/store.ts:309 on /api/entities/<id>` | 2 failed, 4 passed |
| `test/cross-user/matrix.test.ts` | 194 | `42883 function json_extract(text, unknown) does not exist at entities/store.ts:309 on /api/entities/<id>` | 189 passed, 5 failed |
| `test/cross-user/mcp-matrix.test.ts` | 34 | `42883 function json_extract(text, unknown) does not exist at entities/store.ts:309 on /api/entities/<id>` | 31 passed, 3 failed |
| `test/cross-user/mu6-attacks.test.ts` | 11 | `42883 function json_extract(text, unknown) does not exist at entities/store.ts:309 on /api/entities/<id>` | 11 passed |

## 5. Every failing test

One line per test: the name Vitest prints (describe path and title), the class, and what the probe run says. The 25 tests of class `fts_match` are counted per file in section 4 and not listed again (search is one cause: section 3).

<details><summary><code>(top)</code>: 7 tests</summary>

`review-n.test.ts`

- N1: the Ascendant and Midheaven give the birth place away, so they follow keep_locations keeps the planets but not the houses, angles or house numbers in the bundle, the variable, the copy and MCP (json_extract; with the functions: passes)
- get_astro_context over hostile dates (M6 finding M6 stays closed with Swiss) answers 0001-01-01T00:00:00Z with a typed error, quickly (json_extract; with the functions: passes)
- get_astro_context over hostile dates (M6 finding M6 stays closed with Swiss) answers 0999-12-31T23:59:59Z with a typed error, quickly (json_extract; with the functions: passes)
- get_astro_context over hostile dates (M6 finding M6 stays closed with Swiss) answers 3001-01-01T00:00:00Z with a typed error, quickly (json_extract; with the functions: passes)
- get_astro_context over hostile dates (M6 finding M6 stays closed with Swiss) answers 9999-12-31T23:59:59Z with a typed error, quickly (json_extract; with the functions: passes)
- get_astro_context over hostile dates (M6 finding M6 stays closed with Swiss) answers the ends of the supported span with a chart (json_extract; with the functions: passes)
- the chart settings route is the owner only an MCP bearer token cannot read or change them, and a polluting body changes nothing (json_extract; with the functions: passes)

</details>

<details><summary><code>annotations</code>: 3 tests</summary>

`annotations/annotations.test.ts`

- personal annotations applies to the card page, search, the reading and the search index (instr; with the functions: group_by)
- personal annotations position labels, spread names and hexagram names are resolved the same way (consequence; with the functions: consequence)
- personal annotations bundles and MCP tools carry the wording, never the notes (json_extract; with the functions: passes)

</details>

<details><summary><code>context</code>: 188 tests</summary>

`context/chart-options.test.ts`

- chart-data packs for the three adapters chooses a pack by the person only, validated, and records it in the chart (json_extract; with the functions: passes)
- chart-data packs for the three adapters makes only the charts of an updated pack stale (json_extract; with the functions: passes)
- chart-data packs for the three adapters falls back to the built-in with a visible reason when the chosen pack is disabled or gone (json_extract; with the functions: passes)
- chart-data packs for the three adapters says so, as a typed state, when the school that is set is not in the pack that serves (never a silent default) (json_family; with the functions: passes)
`context/charts-copy.test.ts`

- copying a chart records it writes one ExportRecord and one audit entry per copy, and shows it on the entity page (json_extract; with the functions: passes)
- the gates needs the CSRF token, a valid body, and an entity of this user that is not in the trash (json_extract; with the functions: passes)
`context/charts-export-review.test.ts`

- O2: a style pack with any valid pack ref can be used for a file, and the record stays readable kwongtn/tidy-look@1.0.0 (json_family; with the functions: passes)
- O2: a style pack with any valid pack ref can be used for a file, and the record stays readable upper-pre@1.0.0-RC1 (json_family; with the functions: passes)
- O2: a style pack with any valid pack ref can be used for a file, and the record stays readable build-meta@1.0.0+build.5 (json_family; with the functions: passes)
- who may call the route, and what a tampered body can do a bearer token (OAuth or local) is refused: the route is for the signed-in browser (json_extract; with the functions: passes)
`context/charts-houses.test.ts`

- houses and angles are typed states give Placidus houses and angles when the birth has a place, and say which system (json_extract; with the functions: passes)
- houses and angles are typed states keeps the entity list free of calculation, with Swiss and houses on (json_extract; with the functions: passes)
- the privacy gate covers houses and angles MCP get_entity_chart carries them for a profile that keeps birth data and refuses the others (json_extract; with the functions: passes)
`context/charts-privacy.test.ts`

- {{ziwei.*}}, {{bazi.*}} and {{western.*}} in a bundle refuses a client without consent exactly like other entity data, and lists the querent in the export (json_family; with the functions: passes)
- the reading keeps its own sky, and no birth data stores a western transit snapshot when the provider is on, with no natal part (json_extract; with the functions: passes)
- MCP tools get_astro_context adds the western sky (planets, signs, aspects) and no personal data (json_extract; with the functions: passes)
- MCP tools get_astro_context has the western sky even when the operator did not list it (json_extract; with the functions: passes)
- MCP tools get_entity_chart returns ziwei, bazi and western for a profile that keeps birth data, with periods (json_extract; with the functions: passes)
- MCP tools lists what cannot be computed as a reason, never an error or a guess (json_extract; with the functions: passes)
- MCP tools is unavailable (typed, no data) under pseudonymize and strip, and returns after the owner keeps birth data (json_extract; with the functions: passes)
- MCP tools refuses a bad as_of or period before running (json_extract; with the functions: passes)
`context/charts.test.ts`

- derived charts of an entity computes 紫微, 八字 and the western natal chart next to lunar and moon (json_extract; with the functions: passes)
- derived charts of an entity says why a chart is missing (a typed state, never a guess) and updates when the data does (json_extract; with the functions: passes)
- derived charts of an entity needs a longitude for true solar time and never falls back to the zone (json_extract; with the functions: passes)
- caching and performance reads 100 entities with charts and computes nothing; a new day recomputes once (json_extract; with the functions: passes)
- caching and performance recompute makes every snapshot new and reports the states (json_extract; with the functions: passes)
- chart settings are validated, merged key by key, and default to ADR-0046 (json_extract; with the functions: passes)
- chart settings pass the 晚子时 setting to 八字 and 紫微 and go stale with it (json_extract; with the functions: passes)
- chart settings travel in the whole settings document and in the mirror (json_family; with the functions: passes)
`context/feng-shui-states.test.ts`

- the entity type decides which input a chart with no block asks for a property with nothing typed is FACING_REQUIRED / facing_missing, not a request for a gender (the page says the same, with no snapshot) (json_extract; with the functions: passes)
- the Kua block: GENDER_UNSUPPORTED, BIRTH_TIME_UNKNOWN, DATE_OUT_OF_RANGE a gender `other` is GENDER_UNSUPPORTED / gender_unsupported until the shared gender_other_as setting is set; then it is read like 八字 reads it (json_extract; with the functions: passes)
- the Kua block: GENDER_UNSUPPORTED, BIRTH_TIME_UNKNOWN, DATE_OUT_OF_RANGE a date-only or unknown time on the 立春 day is BIRTH_TIME_UNKNOWN / birth_time_unknown, and the day before is computed (2024-02-04: the year changes at 16:27) (json_extract; with the functions: passes)
`context/feng-shui-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/feng-shui-wiring.test.ts`

- a PATCH of `property` refreshes the stored chart at once replaces the stored snapshot (new facing, new period, new hash) before any read, and removes it when the facts are cleared (json_extract; with the functions: passes)
- a PATCH of `property` refreshes the stored chart at once a property with only a date as its period source follows the birth too (the period is read from it) (json_extract; with the functions: passes)
- a mirror round trip keeps the carried chart of a property (the import recomputes it with the type and the property) imports into a fresh server with the same snapshot ids, payloads and texts (json_extract; with the functions: passes)
- a mirror round trip keeps the carried chart of a property (the import recomputes it with the type and the property) a mirror file whose carried feng-shui text was changed is not trusted: the recomputed chart replaces it (json_extract; with the functions: passes)
- an entity transfer writes the chart of a brought property and of a merge that changes only the facing a merge that changes only the facing leaves the target with the chart of the new facing, before any read (json_extract; with the functions: passes)
`context/gematria-states.test.ts`

- SPELLING_REQUIRED: the one state of a missing input an entity with no spelling is SPELLING_REQUIRED / spelling_missing, and the page says the same with no snapshot (json_extract; with the functions: passes)
`context/gematria-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no derived chart in the mirror (json_extract; with the functions: passes)
- off (the default): nothing of the system is anywhere the entity still holds its spelling while the system is off (the field is the owner's own data, SPEC 5.9) (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again a spelling typed while it is off leaves the row, which is not read: on again the chart is computed from the new spelling (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
- switching on, then off again an entity with no Hebrew spelling has no chart of this system and no stored row, switch on or off (json_extract; with the functions: passes)
`context/gematria-vectors.test.ts`

- through the API: the Hebrew spelling is typed with its points and read back without them the stored spelling is שלום, and the chart is the one of the unpointed word (376 and 936) (json_extract; with the functions: passes)
- through the API: the Hebrew spelling is typed with its points and read back without them the presentation form of a shin with its dot (U+FB2A) is read as the letter and its mark: the same chart (json_extract; with the functions: passes)
- through the API: the Hebrew spelling is typed with its points and read back without them a PATCH of the spelling changes the chart and its hash; a PATCH of the name changes neither; null clears it (json_extract; with the functions: passes)
`context/hebrew-gate.test.ts`

- the place gate does not touch the owner or the other charts the western chart still computes beside it and keeps its own place gate (json_extract; with the functions: passes)
- the place gate does not touch the owner or the other charts a text made without the place is its own cache entry: the owner page is unchanged afterwards (json_extract; with the functions: passes)
`context/hebrew-states.test.ts`

- BIRTH_REQUIRED and DATE_OUT_OF_RANGE (midnight) an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same) (json_extract; with the functions: passes)
- the sunset states (day_begins: sunset) no place is LONGITUDE_REQUIRED / longitude_missing, and a place with only a name is the same (json_extract; with the functions: passes)
- the sunset states (day_begins: sunset) a birth place inside the polar circle at midsummer is SUNSET_UNAVAILABLE / sunset_unavailable, never the midnight date (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and the pack status says so (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess (json_family; with the functions: passes)
`context/hebrew-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/hebrew-web-contract.test.ts`

- 1. a chart state only while the switch is on sends no state while off, and a state with the 7 payload keys (`labels` last) while on (json_extract; with the functions: passes)
- 1. a chart state only while the switch is on a date outside the count has an omer of null and no pairing label; no angel dating has a null angel and label (json_family; with the functions: passes)
`context/human-design-states.test.ts`

- BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same, with no snapshot) (json_extract; with the functions: passes)
- BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE a date-only and an unknown time are BIRTH_TIME_UNKNOWN / birth_time_unknown: the design moment and the Moon need the time (json_extract; with the functions: passes)
- EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no lunar node plain astronomy-engine (Swiss never tried) is EPHEMERIS_UNAVAILABLE / ephemeris_unavailable with no payload, the other charts untouched (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and the pack status says so (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess (json_family; with the functions: passes)
`context/human-design-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/kp-states.test.ts`

- BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same, with no snapshot) (json_extract; with the functions: passes)
- BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE a date-only and an unknown time are BIRTH_TIME_UNKNOWN / birth_time_unknown: the Moon and the cusps need the time (json_extract; with the functions: passes)
- EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no sidereal zodiac, no lunar node and no houses plain astronomy-engine (Swiss never tried) is EPHEMERIS_UNAVAILABLE / ephemeris_unavailable with no payload, the other charts untouched (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown; the pack status says so (json_extract; with the functions: passes)
`context/kp-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/kp-wiring.test.ts`

- a PATCH of the birth refreshes the stored chart at once replaces the stored snapshot (new longitudes, new hash) before any read, and removes it when the birth is cleared (json_extract; with the functions: passes)
- a PATCH of the birth refreshes the stored chart at once a birth place alone moves the cusps and nothing else; clearing the place leaves `location_required` and the same nine bodies (json_extract; with the functions: passes)
- a PATCH of the birth refreshes the stored chart at once a PATCH of the settings moves the key: the stored row is replaced by the next read, with the new option in it (json_extract; with the functions: passes)
- a mirror round trip keeps the carried chart (the import recomputes it with the birth) imports into a fresh server with the same snapshot ids, payloads and texts, and the switch (json_extract; with the functions: passes)
- a mirror round trip keeps the carried chart (the import recomputes it with the birth) a mirror file whose carried KP text was changed is not trusted: the recomputed chart replaces it (json_extract; with the functions: passes)
- an entity transfer writes the chart of a brought entity and of a merge that changes only the place a merge that changes only the place leaves the target with the cusps of the new place, before any read (json_extract; with the functions: passes)
`context/m11-claims.test.ts`

- H-H4a-06: page loads of a person with a birth and no stored charts, started together, all answer 200 and store one set (json_group_array; with the functions: passes)
- H-H4a-06: a person purged just before the chart snapshots are written gets none (json_extract; with the functions: json_group_array)
`context/mesoamerican-dreamspell.test.ts`

- the Dreamspell block and the stored snapshots a new snapshot has the block, and the pack hash of the payload is the hash that covers the file (json_extract; with the functions: passes)
- the Dreamspell block and the stored snapshots a snapshot stored before the file (old pack hash, no key, another input hash) is recomputed, and the key arrives (json_extract; with the functions: passes)
- the Dreamspell block and the stored snapshots a stored payload that is still current but lacks the key (a user pack of before) is served as stored, not recomputed (json_extract; with the functions: passes)
`context/mesoamerican-gate.test.ts`

- none MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- none, dates coarsened to the month (coa… MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data off MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on, dates… MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data off, date… MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data off, keep… MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on, keep_… MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
- strip, keep_birth_data on MCP get_entity_chart returns the chart exactly when the gate allows it, and records what left (json_extract; with the functions: passes)
`context/mesoamerican-states.test.ts`

- BIRTH_REQUIRED and DATE_OUT_OF_RANGE an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same) (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a value saved for the pack the person chose, when that pack goes away, is OPTION_INVALID (never a silent default) (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID an Aztec alignment saved for a pack that is gone is OPTION_INVALID too (json_family; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and the pack status says so (json_family; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess (json_family; with the functions: passes)
`context/mesoamerican-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/mesoamerican-web-contract.test.ts`

- 1. a chart state only while the switch is on sends no state while off, and a state with the 13 payload keys (`dreamspell` last, after `labels`) while on (json_extract; with the functions: passes)
`context/numerology-leak.test.ts`

- under none the bundle (markdown and JSON), the prompt, the copy of each chart and every MCP answer hold no letter of the spelling, and the charts leave only where the gate lets them (json_extract; with the functions: passes)
- under pseudonymize with keep_birth_data (the numbers travel beside the pseudonym) the bundle (markdown and JSON), the prompt, the copy of each chart and every MCP answer hold no letter of the spelling, and the charts leave only where the gate lets them (json_extract; with the functions: passes)
- under pseudonymize without keep_birth_data the bundle (markdown and JSON), the prompt, the copy of each chart and every MCP answer hold no letter of the spelling, and the charts leave only where the gate lets them (json_extract; with the functions: passes)
- under strip the bundle (markdown and JSON), the prompt, the copy of each chart and every MCP answer hold no letter of the spelling, and the charts leave only where the gate lets them (json_extract; with the functions: passes)
- what was stored, recorded and logged while all of that happened the stored snapshots (payload, rendered text, hash) hold no letter of the spelling, and the numbers are there (json_extract; with the functions: passes)
- the control: the probes above would have seen a spelling where it belongs the entity page and the entity export carry the spelling, and so does the log of a request that sends it (as a body is not logged, it does not) (json_family; with the functions: passes)
`context/numerology-states.test.ts`

- no part can be computed: the chart is a typed state with an exact code and reason no birth and no spelling is BIRTH_REQUIRED / birth_missing, and the page says the same with no snapshot (the name is not a spelling) (json_extract; with the functions: passes)
- no part can be computed: the chart is a typed state with an exact code and reason no birth and a spelling with a letter that has no value is SPELLING_UNSUPPORTED / spelling_unsupported (the Polish L with a stroke has no base letter) (json_extract; with the functions: passes)
- the options: OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a set of master numbers the pack does not hold is accepted at save (it is a plain id) and is OPTION_INVALID / option_invalid at compute, with no echo of the id (json_extract; with the functions: passes)
`context/numerology-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no derived chart in the mirror (json_extract; with the functions: passes)
- off (the default): nothing of the system is anywhere the entity still holds its spelling while the system is off (the field is the owner's own data, SPEC 5.9) (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again a spelling typed while it is off leaves the row, which is not read: on again the chart is computed from the new spelling (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/numerology-vectors.test.ts`

- through the API: the entity carries the spelling, a PATCH of it changes the chart, and the name is never read a PATCH of the spelling changes the chart and its hash; a PATCH of the name changes neither; null clears the name numbers (json_extract; with the functions: passes)
`context/numerology-wiring.test.ts`

- a PATCH of `spellings` refreshes the stored charts at once replaces the stored snapshot of each system (new numbers, new hash) before any read, leaves the other one as it is, and removes it when the spelling is cleared (json_extract; with the functions: passes)
- a PATCH of `spellings` refreshes the stored charts at once an entity with no birth: the Latin spelling alone makes the chart, and clearing it removes the row (json_extract; with the functions: passes)
- a mirror round trip keeps the carried charts (the import recomputes them with the spellings) imports into a fresh server with the same snapshot ids, payloads and texts, and the same spellings on the entity (json_extract; with the functions: passes)
- a mirror round trip keeps the carried charts (the import recomputes them with the spellings) a mirror file whose carried text was changed is not trusted: the recomputed chart replaces it (json_extract; with the functions: passes)
- an entity transfer writes the charts of a brought entity and of a merge that changes only a spelling a merge that changes only the spellings leaves the target with the charts of the new spellings, before any read (json_extract; with the functions: passes)
- an entity transfer writes the charts of a brought entity and of a merge that changes only a spelling a merge with `mine` keeps the spellings and the charts of the target, and fills a spelling it had none of (json_extract; with the functions: passes)
`context/time-known.test.ts`

- birth time known computes the hour pillar for an exact or approximate time (json_extract; with the functions: passes)
- birth time known computes no chart at all for a date-only or unknown time: no hour pillar, no 时辰 (json_extract; with the functions: passes)
- birth time known removes a stale hour pillar when the time becomes unknown, and computes one when it becomes known (json_extract; with the functions: passes)
- birth time known a 农历 date with an unknown time is stored at 12:00 with the flag, and converts the same day (json_extract; with the functions: passes)
- birth time known the mirror keeps the flag and still computes nothing for it after a rebuild (json_extract; with the functions: passes)
`context/timing-states.test.ts`

- a trashed entity is still readable (nothing leaves), and an entity that is not there is the 404 of an unknown id (json_extract; with the functions: passes)
`context/timing-switch.test.ts`

- it is not a chart: nothing else learns of it the charts, the page, the bundle, the variables, MCP and the mirror are the same bytes with the switch on, off and after views were asked (json_extract; with the functions: passes)
`context/vedic-blocks-gate.test.ts`

- the probe, with all three blocks on, whole on the owner page stores a snapshot with the place and the blocks (the one that no closed place gate may serve) (json_extract; with the functions: passes)
- none MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- none, dates coarsened to the month (coa… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data off, keep… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data off, keep… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on, keep_… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on, keep_… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on, keep_… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- pseudonymize, keep_birth_data on, keep_… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- strip, keep_birth_data on, keep_locatio… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- strip, keep_birth_data on, keep_locatio… MCP get_entity_chart returns what the gates allow, and records what left (json_extract; with the functions: passes)
- the place gate does not touch the owner, and the stored snapshot is not served where the place may not leave the bundle `charts` section of a closed place gate has no Ascendant cell and no points row although the stored snapshot has them (json_extract; with the functions: passes)
- the place gate does not touch the owner, and the stored snapshot is not served where the place may not leave a text made without the place is its own cache entry: the owner page is unchanged afterwards (json_extract; with the functions: passes)
- the redaction trap: one value per cell, so the tables do not read as a telephone number pseudonymize with keep_birth_data and keep_locations: the three blocks reach the bundle, the variables, the copy and MCP, and none is a [phone] (json_extract; with the functions: passes)
`context/vedic-blocks-identity.test.ts`

- with every block off a block that is switched on and off again leaves the stored snapshot, the payload and the text exactly as they were (json_extract; with the functions: passes)
`context/vedic-gate.test.ts`

- the weekday under sunrise is never swapped for the civil one (a birth before the sunrise: Sunday by the sunrise, Monday by the clock) the owner page and a place-open egress read the Vedic weekday, Sunday (json_extract; with the functions: passes)
- the weekday under sunrise is never swapped for the civil one (a birth before the sunrise: Sunday by the sunrise, Monday by the clock) with the place gate closed the weekday is "not shown": neither Sunday nor Monday, and no day block (json_extract; with the functions: passes)
- the weekday under sunrise is never swapped for the civil one (a birth before the sunrise: Sunday by the sunrise, Monday by the clock) under `midnight` the weekday survives the closed place gate (the civil Monday, by the person's own choice), the day block does not (json_extract; with the functions: passes)
- the place gate does not touch the owner or the other charts the other charts still compute beside it and keep their own place gates (json_extract; with the functions: passes)
- the place gate does not touch the owner or the other charts a text made without the place is its own cache entry: the owner page is unchanged afterwards (json_extract; with the functions: passes)
- the redaction trap (status 8.4): the instants of the probe do not read as a telephone number pseudonymize with keep_birth_data and keep_locations: the day block and the dasha reach the bundle, the variables, the copy and MCP, and none is a [phone] (json_extract; with the functions: passes)
`context/vedic-states.test.ts`

- BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE an entity with no birth is BIRTH_REQUIRED / birth_missing (and the page says the same, with no snapshot) (json_extract; with the functions: passes)
- BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN and DATE_OUT_OF_RANGE a date-only and an unknown time are BIRTH_TIME_UNKNOWN / birth_time_unknown: the Moon and the Ascendant need the time (json_extract; with the functions: passes)
- EPHEMERIS_UNAVAILABLE: the astronomy-engine fallback has no sidereal zodiac and no lunar node plain astronomy-engine (Swiss never tried) is EPHEMERIS_UNAVAILABLE / ephemeris_unavailable with no payload, the other charts untouched (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a school saved for a pack that is gone is SCHOOL_UNKNOWN / school_unknown, and a year length of it is OPTION_INVALID; the pack status says so (json_extract; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a year length of a pack that is gone is OPTION_INVALID / option_invalid (the pack is back: it computes again) (json_family; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID a save is checked against the pack only for what it changes: a stale year length does not block an unrelated PUT, a change of pack re-checks it (json_family; with the functions: passes)
- OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess (json_family; with the functions: passes)
`context/vedic-switch.test.ts`

- off (the default): nothing of the system is anywhere has no state, no snapshot, no pack row, no bundle text, no variable, no MCP output, no copy, no file, no mirror part (json_extract; with the functions: passes)
- switching on, then off again on: the state, the snapshot, the bundle text, the variables, MCP, the copy and the mirror all carry it (json_extract; with the functions: passes)
- switching on, then off again off again with the snapshot still in its row: filtered at read everywhere, not deleted (json_extract; with the functions: passes)
- switching on, then off again on again: the stored snapshot is current and is read, nothing is recomputed from nothing (json_extract; with the functions: passes)
- switching on, then off again an entry written while it is off drops the stale row for good (the next write of the snapshots) (json_extract; with the functions: passes)
`context/western-blocks-settings.test.ts`

- a pack of the person that declares its own lot sets and sect rules a lot set the pack no longer holds is a typed state for the entity chart, and never an error for a sky that has no natal part (json_extract; with the functions: passes)
- a pack of the person that declares its own star sets a star set the pack no longer holds is a typed state for the entity chart, and never an error for a sky that has no natal part (json_extract; with the functions: passes)
`context/western-blocks-switch.test.ts`

- the entity page keeps the stored snapshot while the options are unchanged a snapshot stored before the blocks existed is current while they are off: same row, same hash, not recomputed (json_extract; with the functions: passes)
- the mirror and the entity transfer a snapshot computed with lots round-trips through the mirror: kept, with its id, and with the setting that made it (json_extract; with the functions: passes)
- the mirror and the entity transfer a transfer file carries no snapshot, so the receiving person gets blocks only if their own settings have them (json_extract; with the functions: passes)
- the fixed-star block a stored snapshot is current while the options are unchanged, and the star block makes it stale only while it is on (json_extract; with the functions: passes)
- the fixed-star block a snapshot with the star block round-trips through the mirror with the setting that made it, and a transfer file carries no star (json_extract; with the functions: passes)

</details>

<details><summary><code>entities</code>: 43 tests</summary>

`entities/clients.test.ts`

- client fields creates a client with an encrypted contact and shows it decrypted to the owner (json_extract; with the functions: passes)
- client fields will not drop the client flag while details remain (409 CLIENT_DATA_PRESENT) (json_extract; with the functions: passes)
- client fields shows a contact it cannot open as locked, never as a 500, and keeps the ciphertext (json_extract; with the functions: passes)
- consent flow with professional on, a client’s consent to export names a text version and a channel (json_extract; with the functions: passes)
- consent flow reports the newest text and whether the consent cites an older one (D8) (json_extract; with the functions: passes)
`entities/entities.test.ts`

- entities trashes, restores and lists; the trash is separate and suggestions skip it (json_extract; with the functions: passes)
- entities links entities (validated targets) and shows them both ways (json_extract; with the functions: passes)
- entities records consent with history; clients without consent are blocked (json_extract; with the functions: passes)
- entities stores lunar birth input in both calendars and derives lunar and moon charts (json_extract; with the functions: passes)
- entities purges only a trashed entity, with the typed id, and replaces a querent (ADR-0024) (json_extract; with the functions: json_group_array)
`entities/export-names.test.ts`

- file names of the per-entity and subject exports are the same as if no other account existed, even when the other account owns many entities with the same names (json_family; with the functions: passes)
`entities/exports-choice.test.ts`

- a person who is not a client appears as written until the person chooses otherwise (json_each; with the functions: passes)
- a person who is not a client can be pseudonymized or removed in exports, and shown again (json_each; with the functions: passes)
- a person who is not a client is max(destination default, the export choice, the entity choice) (json_each; with the functions: passes)
- a person who is not a client keeps an explicit refusal as a block, whatever the choice says (json_family; with the functions: passes)
- a client is raised to pseudonymize when an entry became a client after choosing none (json_extract; with the functions: passes)
- the default for new people is none, can be set, and is validated (json_extract; with the functions: passes)
`entities/m11-claims.test.ts`

- entity purge (H-H4a-01, H-H5-09) a purge and a restore of one trashed person, started together (purge first), end as one serial order (json_extract; with the functions: json_group_array)
- entity purge (H-H4a-01, H-H5-09) a purge and a restore of one trashed person, started together (restore first), end as one serial order (json_extract; with the functions: json_group_array)
- entity purge (H-H4a-01, H-H5-09) a double click on purge answers 200 then 404 and writes one tombstone and one audit row (json_extract; with the functions: json_group_array)
- entity purge (H-H4a-01, H-H5-09) a photo that lands after the purge was read is removed with its file (json_extract; with the functions: json_group_array)
- entity purge (H-H4a-01, H-H5-09) a case linked to the person after the purge was read is scrubbed with the rest (json_extract; with the functions: json_group_array)
- entity purge (H-H4a-01, H-H5-09) an edit of a linked case that lands after the purge was read is kept (scrubbed), not overwritten from the old read (json_extract; with the functions: json_group_array)
- patchEntity decides from the row inside its transaction (H-H4a-02) a patch of a person who was trashed meanwhile answers 404 and edits nothing (json_group_array; with the functions: passes)
- patchEntity decides from the row inside its transaction (H-H4a-02) a patch of a person who was purged meanwhile answers 404 (json_group_array; with the functions: json_group_array)
- stories (H-H4a-03, H-H4a-12, H-H4a-14) a delete of a story whose person was purged meanwhile answers 404 (json_group_array; with the functions: json_group_array)
- stories (H-H4a-03, H-H4a-12, H-H4a-14) a story added to a person purged after the check answers 404, not 500 (json_group_array; with the functions: json_group_array)
- links and consent (H-H4a-11, H-H4a-13) links to a target purged after the check answer 422 REFERENCE_INVALID, not 500 (json_group_array; with the functions: json_group_array)
- links and consent (H-H4a-11, H-H4a-13) links of a person purged after the check answer 404, not 500 (json_group_array; with the functions: json_group_array)
- links and consent (H-H4a-11, H-H4a-13) a consent for a person purged after the check answers 404, not 500 (json_group_array; with the functions: json_group_array)
- links and consent (H-H4a-11, H-H4a-13) a grant held back while a refusal commits leaves the stored consent and the newest history row in agreement (json_extract; with the functions: passes)
- trash and restore of an entity (H-H4a-14) a trash that meets a purge of the same person answers 404, not 200 for a person who is gone (json_extract; with the functions: json_group_array)
- a purge reaches only the caller's own account (P7) a purge and its preview with every scrub on rewrite and count only the caller's own link notes (json_extract; with the functions: json_group_array)
- the purge preview reads one snapshot in a read-only transaction (ADR-0149) a write on its transaction is refused as TX_READ_ONLY, and the preview answers and writes nothing (json_extract; with the functions: passes)
`entities/mu0-left-system.test.ts`

- MU.0a: the person page lists only my own exports shows no export record of another user (json_extract; with the functions: passes)
- MU.0a: the person page lists only my own exports shows no entity.export audit row of another user (json_extract; with the functions: passes)
- MU.0a: purging my entity leaves another user’s export record alone does not rewrite a foreign record that names the purged id (json_extract; with the functions: json_group_array)
`entities/transfer/left-system.test.ts`

- left_system.entity_exports counts the transfer export and keeps counting the old export (json_extract; with the functions: passes)
- left_system.entity_exports shows no export line of another account, either kind (json_extract; with the functions: passes)
`entities/transfer/m11-claims.test.ts`

- a merge target changed after the plan (H-H4a-07) an alias set after the plan is not written over: the import is refused, and importing again keeps it (json_family; with the functions: passes)
- a merge target changed after the plan (H-H4a-07) a target merged from two entries is compared once and refused once (json_family; with the functions: passes)
- a merge target changed after the plan (H-H4a-07) an edit of an entry the import does not touch, and a new entry, do not refuse it (json_family; with the functions: passes)

FTS (not listed): `entities/entities.test.ts` 1.

</details>

<details><summary><code>jobs</code>: 4 tests</summary>

`jobs/m11-claims.test.ts`

- Scheduler.start() and stop() (A F3) two start() calls in one tick arm one timer chain, and stop() clears it (json_extract; with the functions: passes)
- Scheduler.start() and stop() (A F3) stop() while start() is still reading leaves the scheduler stopped (json_extract; with the functions: passes)
- Scheduler.start() and stop() (A F3) start(), stop(), start() before the first one resumes arms exactly once (json_extract; with the functions: passes)
- Scheduler.start() and stop() (A F3) a start() that fails does not block the next one (json_extract; with the functions: passes)

</details>

<details><summary><code>llm</code>: 4 tests</summary>

`llm/review-k.test.ts`

- K4, K7, K8: through a real owner export and a real MCP bundle hides strangers written in capitals, with ß, named in a role word, or decomposed (json_extract; with the functions: passes)

FTS (not listed): `llm/bundle.test.ts` 1, `llm/m11-claims.test.ts` 2.

</details>

<details><summary><code>mcp</code>: 16 tests</summary>

`mcp/m11-claims.test.ts`

- the per-client cap of waiting interpretations (H-H3-01) 8 calls of one app in one tick with 98 waiting: two are stored, six are UNAVAILABLE, another app is not touched (json_extract; with the functions: passes)
- the per-client cap of waiting interpretations (H-H3-01) the same race with the other app’s calls in the same tick: each app keeps its own count (json_extract; with the functions: passes)
`mcp/review-i.test.ts`

- I2/I3: free text the first canary journal did not fill pseudonymize: a name in the question category, a horizon phrase or a relationship never leaves (json_extract; with the functions: passes)
- I2/I3: free text the first canary journal did not fill strip: a name in the question category, a horizon phrase or a relationship never leaves (json_extract; with the functions: passes)
- I6: "show dates by month" (coarsen_dates) applies to the tools too rounds every date a redacted client receives, and leaves a client with profile none alone (json_extract; with the functions: passes)
- I2: the free-form JSON in a personal card overlay pseudonymize: correspondences are redacted, keys included (json_extract; with the functions: passes)
- I2: the free-form JSON in a personal card overlay strip: correspondences are redacted, keys included (json_extract; with the functions: passes)
- I4: a JSON-RPC batch is not a way around the rate limit counts every message of a batch (json_extract; with the functions: passes)
- I4: a JSON-RPC batch is not a way around the rate limit still counts a plain call as one (json_extract; with the functions: passes)
- I4: a JSON-RPC batch is not a way around the rate limit refuses a body over 1 MiB even when it arrives without a Content-Length (json_extract; with the functions: passes)
- a caller mistake is an INVALID_ARGUMENT, not an INTERNAL error with a stack in the log list_entities {"cursor":"garbage"} (json_extract; with the functions: passes)
- a caller mistake is an INVALID_ARGUMENT, not an INTERNAL error with a stack in the log list_entities {"cursor":"e30"} (json_extract; with the functions: passes)
- a caller mistake is an INVALID_ARGUMENT, not an INTERNAL error with a stack in the log list_open_predictions {"cursor":"garbage"} (json_extract; with the functions: passes)
- a caller mistake is an INVALID_ARGUMENT, not an INTERNAL error with a stack in the log get_astro_context {"datetime":"9999-12-31T10:00:00+08:00","tz":"Asia/Kuala_Lumpur"} (json_extract; with the functions: passes)
- a caller mistake is an INVALID_ARGUMENT, not an INTERNAL error with a stack in the log get_astro_context {"datetime":"0001-01-01T00:00:00+00:00","tz":"UTC"} (json_extract; with the functions: passes)
`mcp/sdk-client.test.ts`

- official client SDK against the app is cut off when the owner revokes the app: the call fails and the refresh fails too (json_extract; with the functions: passes)

</details>

<details><summary><code>mirror</code>: 2 tests</summary>

`mirror/import.test.ts`

- mirror import refuses an entity that index.yaml lists as purged (json_extract; with the functions: json_group_array)
- mirror import carried entity charts (ADR-0026) does not put the charts in the per-entity export (json_family; with the functions: passes)

</details>

<details><summary><code>oauth</code>: 19 tests</summary>

`oauth/m11-claims.test.ts`

- connected apps: the app is read inside the transaction that changes it (H-H2-07, H-H2-08, H-H2-09) a scope edit that meets an app revoked a moment before answers 404 and leaves the scopes alone (json_family; with the functions: passes)
- what the MCP side records for an app that is gone or revoked (H-H2-03, H-H2-04) recordPermissionRequest: an app revoked after its call was refused queues nothing (json_extract; with the functions: passes)
`oauth/oauth-authorize.test.ts`

- authorize: the redirect URI is checked before anything can redirect answers 400 pages for unknown, malformed, revoked and local clients (json_extract; with the functions: passes)
- decision approves, makes the client approved, and returns code, state and issuer (json_extract; with the functions: passes)
- decision lets the owner grant more than the app asked for, but only what the catalogue holds (json_extract; with the functions: passes)
- decision a decision with fewer scopes than asked still narrows (json_extract; with the functions: passes)
- decision a revoked app cannot be approved through an old request (json_extract; with the functions: passes)
`oauth/oauth-register.test.ts`

- registration abuse limits deletes registrations nobody approved after 24 h, with their authorization requests (json_extract; with the functions: passes)
`oauth/oauth-secrets.test.ts`

- confidential clients registration returns the secret once, for client_secret_basic and client_secret_post (json_extract; with the functions: passes)
`oauth/oauth-users.test.ts`

- an app belongs to the account that first approves it refuses another account that authorises it: APP_FOREIGN_USER, and nothing of the app changes (json_extract; with the functions: passes)
- what each account sees lists only its own apps and counts only the registrations waiting on its own consent page (json_extract; with the functions: passes)
`oauth/review-k.test.ts`

- K: what a consent answer can grant a request that the owner revoked the app under, or that expired, cannot be approved (json_extract; with the functions: passes)
- K: the 24-hour mute is the app's, not one request's an app muted for one set of missing scopes is not queued again for another, until the day is over (json_extract; with the functions: passes)
- K: the 24-hour mute is the app's, not one request's a mute on one app does not silence another (json_extract; with the functions: passes)
- K: answering a permission request gives exactly what is named, only adds, and never the powerful ones by default (json_extract; with the functions: passes)
- K: answering a permission request one request answers for its own app only, once, and not after it ended (json_extract; with the functions: passes)
- K: answering a permission request a request of an app the owner revoked or deleted cannot be answered, denied requests can be changed (json_extract; with the functions: passes)
- K: answering a permission request needs the session, the CSRF token and a same-site origin; an app token is nobody (json_extract; with the functions: passes)
- K: answering a permission request the audit event has scope names and the request id, nothing a client chose (json_extract; with the functions: passes)

</details>

<details><summary><code>professional</code>: 7 tests</summary>

`professional/clients-canary.test.ts`

- a consented client’s private fields stay home the client is exportable at all (the gate is unchanged), so the tests below mean something (json_extract; with the functions: passes)
- a consented client’s private fields stay home are in no MCP tool or resource result, even for an app that may see clients (json_extract; with the functions: fts_match)
`professional/m11-claims.test.ts`

- H-H3-10: creating a report while a purge lands P1: a person the report names is purged first: the report is built from the scrubbed text (json_extract; with the functions: json_group_array)
- H-H3-10: creating a report while a purge lands P1b: a person the report names is purged after the report was made: the purge scrubs the report too (json_extract; with the functions: json_group_array)
- H-H3-10: creating a report while a purge lands P2: the client is purged first: no report is made, and no orphan report with the client name is left (json_group_array; with the functions: json_group_array)
`professional/review-g2-input.test.ts`

- the subject zip holds only names this code made (attack list 5) has entry names from ids and hashes alone, whatever the client is called, and refuses a bearer token (json_extract; with the functions: passes)

FTS (not listed): `professional/clients-canary.test.ts` 1.

</details>

<details><summary><code>readings</code>: 8 tests</summary>


FTS (not listed): `readings/m11-claims.test.ts` 7, `readings/sessions.test.ts` 1.

</details>

<details><summary><code>rectify</code>: 6 tests</summary>

`rectify/adopt.test.ts`

- adopt keeps the chart cache current (a date-only person has no charts until the adoption) (json_extract; with the functions: passes)
- adopt refuses a case without a person, a trashed person and a place the case lacks (json_extract; with the functions: passes)
`rectify/cases.test.ts`

- entity reference accepts a live or trashed person of this user and refuses any other (json_extract; with the functions: passes)
`rectify/m11-claims.test.ts`

- the person of a case, purged between the check and the write (H-H5-13) E-6: a case created for a trashed person who is purged before the case is written is refused, and nothing is written (json_extract; with the functions: json_group_array)
- the person of a case, purged between the check and the write (H-H5-13) E-6: a case moved to a trashed person who is purged before the update is written is refused, and keeps its person (json_extract; with the functions: json_group_array)
`rectify/routes.test.ts`

- MRE routes refuses a logged-out request and a bearer token with 401, on every route (json_extract; with the functions: passes)

</details>

<details><summary><code>review</code>: 3 tests</summary>

`review/m6-annot.test.ts`

- a personal name cannot forge structure in a bundle MCP get_card applies the name under the client profile (a person named in it is redacted) (json_extract; with the functions: passes)
`review/m6-privacy.test.ts`

- keep_birth_data does not apply to strip (the redactor drops birth data there whatever the option says) MCP get_entity_chart: strip + keep_birth_data is unavailable (json_extract; with the functions: passes)

FTS (not listed): `review/m6-annot.test.ts` 1.

</details>

<details><summary><code>search</code>: 12 tests</summary>

`search/search.test.ts`

- full-text search finds Chinese text with two-character and longer queries (instr; with the functions: group_by)
- full-text search serves the card page for a canonical key and a card ref (group_by; with the functions: group_by)

FTS (not listed): `search/mu6-fts-scope.test.ts` 5, `search/search.test.ts` 5.

</details>

<details><summary><code>settings</code>: 1 tests</summary>


FTS (not listed): `settings/language.test.ts` 1.

</details>

### 5b. Failures that only show with the three functions

17 tests fail in the probe run that did not fail as is: they were skipped behind a failed hook (or sit in a file whose setup failed) and only run once the first layer is out of the way. Same classes, same owner. `fts_match` ones are counted, not listed.

<details><summary><code>mcp</code>: 3 tests</summary>


FTS (not listed): `mcp/queue.test.ts` 1, `mcp/review-i.test.ts` 1, `mcp/tools.test.ts` 1.

</details>

<details><summary><code>test</code>: 14 tests</summary>

`test/cross-user/admin-attacker.test.ts`

- an administrator attacks every route that holds content GET /api/tags (group_by; as is: skipped)
`test/cross-user/matrix.test.ts`

- every route has a cross-user recipe and holds GET /api/tags (group_by; as is: skipped)

FTS (not listed): `test/cross-user/admin-attacker.test.ts` 3, `test/cross-user/canaries.test.ts` 2, `test/cross-user/matrix.test.ts` 4, `test/cross-user/mcp-matrix.test.ts` 3.

</details>

## 6. Harness bugs found and fixed by N3

Everything here is in `apps/server/src` test code and was fixed by N3; none of it is left open.

| what failed | why | fix | commit |
|---|---|---|---|
| every test that reads the database through a helper (`oauth/testing.ts`, `mcp/testing.ts`, `mcp/fixtures-a.ts`, `mcp/fixtures-b.ts`, `entities/transfer/testing.ts`, `test/cross-user/testing.ts`) and about 36 tests with raw reads | the helpers used the SQLite handle (`sqliteClient`), synchronous and SQLite only | `test/raw.ts` `rowsOf(db, text, ...args)`: `?` binding, read through the facade (`rawRows`), so the same text runs on both backends; `digest` lists the tables per `db.kind` | f6f732b |
| tests that pin `1` and `0` for a boolean column | PostgreSQL returns `true` and `false` | `rowsOf` turns booleans into numbers | 2afbeac |
| `oauth/review-k.test.ts` (3 reads), `mcp/tools.test.ts` (2 reads) | `ORDER BY rowid`; PostgreSQL has no `rowid` | order by the UUIDv7 `id` of an audit event or an export record, or read back by the ids the calls returned | 2afbeac, 767d6ce |
| `professional/review-g2-input.test.ts` (1 test) | it reads database pages, the WAL and `backup()`, which are SQLite files | `it.skipIf(backend === 'pg')`: the portable dump is the backup there | 2afbeac |
| every test that makes a reading or a person (hundreds) | the write side of the search index (`INSERT INTO readings_fts ...`) needs tables that PostgreSQL does not have yet | two plain stand-in tables in the template (`SESHATLAS_TEST_PG_NO_STAND_IN=1` leaves them out); delete them when M11.2 creates the real ones | e5c8594 |
| a 500 in a test said only `INTERNAL` | the cause was in a log line nobody saw | the error tap in `test/harness.ts`: a 5xx failure of `ok()` carries `[server log: <SQLSTATE> <message> at <product file:line> on <path>]`, value-free (the `err` serializer of `log.ts`) | cc16fcf |
| a test log nobody could attribute | one logger for every test | `SESHATLAS_TEST_LOG_LEVEL=<level>` turns the test logger on and names the file and the test | e5c8594, 2a6ab6e |
| a busy machine looked like an outage | pg-pool times "wait for a connection" and "connect" with one timer, and `mapPgError` reads it as `SERVICE_UNAVAILABLE` | pool of 2 with `connectionTimeoutMillis: 60_000` | 858182f |
| a developer's PostgreSQL settings could reach the SQLite project | `db/backend.ts` decides once from `SESHATLAS_DATABASE_URL(_FILE)` | `vitest.config.ts` sets both to the empty string | 858182f |

## 7. Per-file database cost

Measured on this commit with a temporary test file (not committed, deleted again) that called `startRun`, `openScratch` and `testServer()` four to five times each, alone, `--maxWorkers=1`, on a quiet machine (load average about 2), twice on PostgreSQL and once on SQLite. Read them as orders of magnitude.

| step | cost |
|---|---|
| once per run: create the template (`CREATE DATABASE ... TEMPLATE template0`, builtin `C.UTF-8`), `migratePg`, the two stand-in tables, wait until no session is left on it | 58 to 97 ms (8 runs) |
| per `testServer()`: `CREATE DATABASE <copy> TEMPLATE <template>` and open the pool (two connections) | 14 to 38 ms (most 14 to 20) |
| per `testServer()`: close the pool | 0 ms |
| per `testServer()`: `DROP DATABASE ... WITH (FORCE)` | 7 to 14 ms |
| all of `testServer()` (the copy and open above, `createContext`, `installBuiltins` (the packs), accounts, setup) | 0.82 to 1.23 s on PostgreSQL (the first server in a process is often the slowest), 0.65 to 0.78 s on SQLite |
| `close()` of a server (the drop above and the temp directory) | 21 to 31 ms on PostgreSQL, 14 to 18 ms on SQLite |

So the database lifecycle costs about 20 to 50 ms of every server (copy and open before the test, drop after it). A server takes about 0.25 s longer to build on PostgreSQL than on SQLite (medians 0.91 s against 0.66 s); the copy and open are 14 to 38 ms of that and I did not split the rest (the packs are written with many small statements, over a socket here). 243 of the 322 test files call `testServer()`, some in many places (`mirror/import.test.ts` in 15).

The first measurements, on a loaded machine (load average about 5, one test file, timers inside `testServer()`), were two to three times higher for the database steps: copy and open 47 to 77 ms, drop 26 ms, a whole server 0.93 to 1.57 s. In the whole runs the load was 3 to 51 (see the notes of N3, Found 7), so expect the larger numbers there.

## 8. What to do first

In order of tests unblocked (as is, with the three functions):

1. **The JSON family, one helper**: 287 tests as is. Port `json_extract` (12 lines), `json_each` (5), `instr` (1). After it the run is the third column of section 1 without the probe file.
2. **The purge statement** (`entities/purge.ts:614`): 23 tests that the probe leaves red, from one statement.
3. **The tag query** (`search/routes.ts:57`, group by the primary key): 5 tests (two of them cross-user).
4. **Search**: 41 tests (12 of them are the cross-user tests, which fail in an aborted transaction); delete `SEARCH_STAND_IN` in `test/pg-scratch.ts` when the real tables exist (`IF NOT EXISTS` makes it a no-op meanwhile).
5. Run `corepack pnpm test:pg` again after each port; then delete `pg-probe-shims.sql` and the `SESHATLAS_TEST_PG_TEMPLATE_SQL` hook once the first column needs neither.
6. Then look at the 94 `sqlite-only` files (section 2) and decide which get a PostgreSQL twin; and add `test:pg` to `check` when it is green.

These are suggestions for the order, M11.2 decides.

## 9. Commands

```sh
corepack pnpm pg:up                                    # once: the shared container seshatlas-pg-test on 127.0.0.1:55433 (never pg:reset)
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)
export SESHATLAS_TEST_DB_PREFIX=<your own prefix>_     # optional: scratch databases are <prefix><pid>_<time>_..., the next run drops what a dead run left

# PostgreSQL as is: the second column of section 1
corepack pnpm test:pg --maxWorkers=40% --reporter=default --reporter=json --outputFile.json=/tmp/pg-as-is.json
# with SQLite's json_extract, json_each and instr defined in the template: the third column
SESHATLAS_TEST_PG_TEMPLATE_SQL=apps/server/src/test/pg-probe-shims.sql corepack pnpm test:pg --maxWorkers=40% --reporter=default --reporter=json --outputFile.json=/tmp/pg-probe.json
# SQLite, the first column (leave SESHATLAS_TEST_DATABASE_URL out, or the PostgreSQL-gated tests run in it too)
corepack pnpm exec vitest run --project server --maxWorkers=40% --reporter=default --reporter=json --outputFile.json=/tmp/sqlite.json

# one directory or one file on PostgreSQL
corepack pnpm test:pg src/entities
# a 500 explained by its log line, and the log of a test (level trace, debug, info ...)
SESHATLAS_TEST_LOG_LEVEL=debug corepack pnpm test:pg src/search/search.test.ts
# the product without the stand-in search tables (every reading and person fails at relation "readings_fts" does not exist)
SESHATLAS_TEST_PG_NO_STAND_IN=1 corepack pnpm test:pg src/readings
```

Every `testServer()` keeps its own database (a copy of the template), so no test file sees another's rows, and a killed run leaves nothing behind that the next run does not drop.
The tables of this document were built from the three JSON reports of section 1 by a throwaway script (the `assertionResults` of each file; a failure's text holds the `[server log: ...]` line that names the statement). The reports and the script are in the author's scratch directory and are not kept; repeating the runs gives the same tables up to load noise (a hook that times out on a loaded machine).

## 10. After T3-C

T3-C, 2026-12-10. The raw SQL that is not search is ported (`docs/handoffs/m11-notes/t3-C.md`): sections 8.1 to 8.3 are done. `pg-probe-shims.sql` is deleted, so the third column of section 1 and the second command of section 9 no longer exist; the template hook `SESHATLAS_TEST_PG_TEMPLATE_SQL` stays. Sections 1 to 9 above describe the tree before this work and are not rewritten.

One whole `server-pg` run, `SESHATLAS_TEST_DB_PREFIX=m11c_ corepack pnpm test:pg --maxWorkers=40%`, with `SESHATLAS_TEST_PG_TEMPLATE_SQL` unset, started 02:23:50 at `abba639` (the code of `8001b3d`; `abba639` is documents only), load average 2.15 at the start and 8.8 at the end (other agents were running focused tests). Nobody else ran the whole suite.

| | as is (section 1) | with the probe (section 1) | after T3-C |
|---|---|---|---|
| test files collected | 228 | 228 | 234 |
| files with a failure | 103 | 24 | 18 |
| tests passed | 2858 | 4439 | 4554 |
| tests failed | 323 | 70 | 43 |
| tests skipped | 1338 | 10 | 6 |
| tests in all | 4519 | 4519 | 4603 |
| files whose hook failed (their tests skipped) | 27 | 0 | 0 |
| wall time | 6:08 (368 s) | 7:09 (429 s) | 6:54 (414 s) |

The 84 tests more than in section 1 are 33 of T3-C's (six portable files: `db/fragments.test.ts`, `db/fragments-sites.test.ts`, `jobs/scheduled-slot.test.ts`, `entities/purge-json.test.ts`, `oauth/pending-count.test.ts`, `search/tag-counts.test.ts`) and 51 that other agents added. No failure names a missing function (SQLSTATE 42883) or a GROUP BY (42803); the only SQLSTATE in a server log line is `42601` at `MATCH`.

**What still fails: 43 tests in 18 files, all of them search (full text) or what search leaves behind.**

| cause | tests | where |
|---|---|---|
| `MATCH` at `readings/list.ts:189` (the reading list and `/api/search` with a text query) | 22 | `readings/m11-claims` 7, `search/search` 5, `search/mu6-fts-scope` 3, `llm/m11-claims` 2, `mcp/queue` 1, `readings/sessions` 1, `professional/clients-canary` 1, `review/m6-annot` 1, `settings/language` 1 |
| `MATCH` at `entities/list.ts:66` (the people list with a text query) | 3 | `entities/entities` 1, `entities/m11-claims` 1, `search/mu6-fts-scope` 1 |
| `MATCH` at `llm/bundle.ts:199` (a history bundle with a text filter) | 2 | `llm/bundle` 1, `search/mu6-fts-scope` 1 |
| the same statement, seen from a bundle export: HTTP 500 on `history_filter.q` | 2 | `test/cross-user/canaries` 2 |
| an MCP tool with a text query answers `INTERNAL` (`search_readings`, `list_entities`) | 3 | `mcp/tools` 1, `mcp/review-i` 1, `professional/clients-canary` 1 |
| the FTS5-syntax test: `/api/search` answers 500 | 1 | `search/search` |
| consequence: the cross-user runner takes each attack inside a transaction; the route's `MATCH` statement fails in it, PostgreSQL cannot continue, and the runner's next statement (`digest`) is refused as `misuse` ("A statement failed inside this transaction and the error was swallowed") | 10 | `test/cross-user/matrix` 4, `admin-attacker` 3, `mcp-matrix` 3: exactly the three routes and the two MCP tools that take a text query |

The 10 consequence rows are read from the stack (`run.ts:189`, `testing.ts:20`) and from which routes fail, not from a log line of their own; the other cases of those files pass (`matrix` 190, `admin-attacker` 163, `mcp-matrix` 31). Of the 16 `m11-claims.test.ts` files, 13 are green on PostgreSQL; the three with failures (`entities` 1, `llm` 2, `readings` 7) fail only at `MATCH`.

The 6 skipped tests all name their reason: `db/boot-process` 2 (the outage cases need `SESHATLAS_TEST_OUTAGE_CONTAINER`), `db/tx-options` 3 (each belongs to one backend), `professional/review-g2-input` 1 (it reads database pages).

The run also printed one unhandled error, `terminating connection due to administrator command` (57P01), attributed to `db/schema-pg-catalog.test.ts`. It is not a test failure, but it makes the command exit 1. It did not repeat when that file ran alone (twice). Likely cause, read from the code and not proven: `withScratchDatabase` in `apps/server/scripts/pg-parity.ts` ends a raw `pg.Pool` that has no `'error'` listener and then drops the database `WITH (FORCE)`, so a client that is still closing gets the FATAL as an unhandled error; the product's own pool ignores that event (`db/pg.ts`). One line, `pool.on('error', () => {})`, would end it. See "Found, not fixed" 2 in the notes of T3-C.

Next, in order: the search twin (section 8.4) should take the 43 to 0, the consequence rows with it; then delete `SEARCH_STAND_IN` in `test/pg-scratch.ts`, look at the unhandled error, and decide which of the 94 `sqlite-only` files get a PostgreSQL twin (8.6).

**Found afterwards (the Docker smoke, 2026-12-10):** the 43 above are what the suite can see. On a real database, without the stand-in tables, every write to the search index fails too: saving a reading answers 500 (`42P01`, `relation "readings_fts" does not exist`). The write side of the index is part of the search twin (8.4); `SESHATLAS_TEST_PG_NO_STAND_IN=1` runs the suite without the stand-ins: on the tree of the Tier 3 landing 136 of the 240 test files fail (414 tests fail, 2,022 are skipped behind failed hooks, 2,257 pass), and every server log line behind the failures is `42P01` at `entities_fts` (364) or `readings_fts` (95). That is how much of the suite waits for the real tables.

## 11. Resolved by Tier 4 (S1, S2, S3), 2026-12-12

Sections 1 to 10 above are the facts as they were on 2026-12-10 and are not rewritten. What Tier 4 did with the rows that name the stand-in search tables or the search failures:

| Row (section and line) | Resolved by |
|---|---|
| The two stand-in tables of the template (sections 3, 4, 6 and 7: "two plain stand-in tables in the template", "the write side of the index runs on PostgreSQL only because the harness creates the two stand-in tables") | **S1.** `SEARCH_STAND_IN` in `test/pg-scratch.ts` and the variable `SESHATLAS_TEST_PG_NO_STAND_IN` are deleted (`b8ac74fa`); the template database now gets the real tables `readings_search` and `entities_search` from the PostgreSQL migration `0001_search` (`263ffcca`, ADR-0150). The command in section 9 that leaves the stand-ins out has nothing left to leave out. The 58 to 97 ms per-run template cost of section 7 was not measured again (the template now runs the second migration too). |
| The write side of the index: every save of a reading, an interpretation or a person (section 10, "Found afterwards") | **S1.** The write paths call the adapter (`b8ac74fa`); `search/index.test.ts` and `4d8b3fa8` test them on both backends; the Docker smoke saves and searches a reading on a real database (`209e46dd`). |
| The 43 tests at `MATCH` and the 10 "consequence" rows of the cross-user runner (section 10 table) | **S2 and S3.** The query side: `1f61fdb5` (relevance), `c6faaf29` (tag fold), `c4cba969` (MCP), `b40c145c` (snippets), and the tests of S3 (`2cf4eb7e`, `91f15de0`, `c302d439`). Whether the whole `server-pg` run is now free of them is main's `test:pg` run: **Verification: pending.** The tracks report their own files green on PostgreSQL in `t4-S1.md`, `t4-S2.md`, `t4-S3.md`. |
| Which of the `sqlite-only` files get a PostgreSQL twin (section 10, last line; 8.6) | **Open.** S3 left 26 test files in its paths `// sqlite-only:` with the reason in each; a twin is not written (`m11-status.md`, "Open at the end of Tier 4"). |
| The unhandled error `57P01` attributed to `db/schema-pg-catalog.test.ts` (section 10) | Not looked at again by any Tier 4 track (S1 extended the file to pin the search tables). Not verified. |

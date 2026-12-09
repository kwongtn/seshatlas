# T2-F: professional reports and exports, context snapshots (Sonnet + advisor)

Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t2`, base `bf1a190`. Written 2026-12-09. Paths owned:
`apps/server/src/professional/**`, `apps/server/src/context/**`. Tests: `professional/m11-claims.test.ts` (new), `context/m11-claims.test.ts` (extended).
Method as in `briefs/T2-common.md`: claim test first (red on the current code), smallest fix, focused tests, the four guards and tsc, one commit per flow.

State of T2-B1 (the entity purge) when I started and now: its fix, `2759364` "entity purge checks, plans and applies in one transaction", was already in the
clone. So the brief's "P1 waits for T2-B1" no longer applies: P1 is closed by my fix alone, and P1b (the other order) is closed by B1's.

Seeds (`review/F-work/proof/f-proof{1,2,3}.test.ts`) reproduced on the unmodified clone: P1 `nameSurvives:true`, P2 `orphanReports:1`, P3 `statuses:[200,200]`,
S1 `nameInExport:true`. Q1 no longer reproduces: its hook spies on `db.row`, and since `1524f64` the alive check goes through `tx.row`, so the hook never fired
(`armedLeft:true`, `purgeStatus:0`). I adapted it (F3 below). Two corrections to the review, from my reading:
- **S1 as written is not a violation.** The stranger is created after the `people` read and the reading text already existed, so the zip equals the serial order
  "export, then create the person". A real torn state needs the person AND a text that names them to land after the `people` read (serial order allows "both
  before the export" or "both after", never "the text in, the person out"). My F2 test does that.
- The seed P1 (hook at the report's first transaction) goes green with the F1 fix alone; only the other order needs B1.

## F1 (H-H3-10): `POST /api/readings/:id/reports` built from many reads, inserted by a transaction that re-checked nothing
- R/W before (`professional/reports.ts` at `bf1a190`): :53 `ownReading` R, :55 `loadReading` R, :63-75 client row R, :82 `localeChain` + `readingDetail` R (about ten
  statements), :98 `settingsDoc` R, :120 `reqNow` R, :155-185 `db.tx` W insert + W audit, :186 `ownReport` R. Every `await` is a gap.
- Verdict: RACY, privacy (P1 purged text survives in a frozen report, P2 orphan report of a purged client with its name, P2b FK 500 where serial order gives 404).
  A "still live" re-check cannot close P1 (the purge only rewrites text), so the reads that build `content` move into the insert transaction.
- Tests (`professional/m11-claims.test.ts`, hook = a spy on `db.tx` that runs the competing request before the first transaction the request opens, asserted with `fired`):
  - P1 red: `AssertionError: expected '{"title":"Yara Client A · 2026-10-31"…' not to contain 'Qzxjvmom Lina'` (the summary still names the purged person).
  - P2 red: `AssertionError: expected 201 to be 422` (a report was made for a purged client). Fixed: 422 `SESSION_CLIENT_REQUIRED`, no row.
  - P2b red: `AssertionError: expected 500 to be 404`. Fixed: 404, no row.
  - P1b (the report lands between the purge's plan and its transaction): GREEN on arrival, because B1's `2759364` reads the plan inside the purge's transaction. I did not see it red
    (that needs the pre-B1 purge, which I do not own). It is the cross-area proof: it fails if the purge goes back to planning outside its transaction.
- Fix (`reports.ts:56-193`): the handler body is `return await app.db.tx(async (tx) => { ... })`: `ownReading`, `loadReading(tx)`, the client row on `tx`, `readingDetail`,
  `settingsDoc`, `reqNow` (root handles join by async context), the insert, the audit, and the `ownReport` read-back (so a delete in between cannot turn the 201 into a 404).
  Everything in the body is a statement or pure work (checked: no fs, sharp, fetch, timer in `readingDetail`, `readingMethodView`, `personalNames`, `settingsDoc`, `time.ts`); strict mode is green.
  HTTP answers are unchanged (an `AppError` thrown in the body rolls back an empty transaction and comes out as it did).
- Cost: a refusal (422, 404) now also takes the write gate for the few statements it ran. Not measured separately.
- Green: `professional/` 11 files, 68 tests (final run), after F1: 11 files, 66 tests.

## F2 (H-H3-07): `subjectExport` read its subject in a dozen-plus statements
- R/W before (`professional/subject-export.ts` at `bf1a190`): :106 `ownEntity`, :110 `aliasesOf`, :111-165 links, stories, consents, photos, reports, consent texts, :168-178
  links back, :179 `people` (the redaction set), :192 `aliasesOf` for them, :201 `asQuerent`, :217 mentions, :244 `renderJournal` (all rows of the account, then one `toReading` per kept
  reading), :277 `reqNow`, :382 the `readFile` loop, :391 `clientTimeline` (after the files), :417 the audit insert. Everything before :382 was one synchronous stretch before M11.
- Verdict: RACY, privacy (a stranger's real name can reach the zip), plus README and `audit.csv` counts from a later moment than the rest.
- Test `professional/m11-claims.test.ts` "H-H3-07: ...": a module mock of `aliasesOf` fires at the second call of an armed export (just after the `people` read); the hook creates a person and then a
  reading of the client that names them. With no transaction open (old code) both land inside the export and finish before it goes on. With one open (new code) the hook starts them from an
  `AsyncLocalStorage.snapshot()` taken in the test body (a request started inside a transaction body inherits its frame and would join it), they wait for the gate, and the test awaits them after the export.
  Asserts `fired`, the name is not in the zip, the reading count is 1 (serial "export first") or 2 (landed inside), and both rows exist afterwards.
  Red: `AssertionError: the writes landed inside the export: expected 'Everything Seshatlas 0.0.0 holds abou…' not to contain 'Zed Zane'` (README: readings (2), 0 people found).
  Green under `SESHATLAS_TX_STRICT=1`: the not-awaited competitor does not trip `TX_YIELDED`.
- Fix (`subject-export.ts:104-278`): `const { row, aliases, links, stories, consents, photos, reportRows, texts, aliasesBy, kept, others, journal, timeline } = await db.tx(async (tx) => { ... })`.
  The body is the old statements in the old order on `tx` (`ownEntity(req, id, false, tx)`, `aliasesOf(tx, ...)`, `tx.rows`), then `renderJournal` and `clientTimeline` (moved up from after the files: the
  audit timeline and its README count now come from the same snapshot). `frontOf`, the contact decryption, the redaction, the zip and the `readFile` loop stay outside. `attachmentPath` and `safeJoin` only build a path.
  The zip is byte-identical for the same data: `subject-export.test.ts` and the other export tests compare it and are green.
- COST (asked for): the transaction holds the write gate for the whole render. Measured with a scratch test that wraps `db.tx` and seeds readings over HTTP (2 interpretations and 1 follow-up each, one eighth of them the client's),
  SQLite in memory, Node 24, Apple silicon, other agents running:
  - 300 readings (38 the client's), zip 125 KB: gate held 17 to 25 ms (4 runs), whole request 62 to 82 ms.
  - 1500 readings (188 the client's), zip 616 KB: gate held 97 to 107 ms, whole request 384 to 472 ms.
  About linear in the size of the account's diary (`renderJournal` loads every related row of the account and filters in memory, as its own shortcut comment says). Far below one second, so the fix stands.
  Over 10 s (`TX_HELD_TOO_LONG` in tests) would need a diary of the order of 100,000 readings. On PostgreSQL every statement is a round trip, so the hold is longer there; not measured (no server).
- Green: `professional/` 11 files, 68 tests.

## F3 and F4 (H-H4a-06, H-H5-04, H-H5-05): the purge guard of the snapshot write
- Verdict, entity path (`context/charts.ts:480-501` `ensureEntitySnapshots`): ALREADY FIXED by `1524f64` (alive check on `tx`, then `writeSnapshots(tx)`, one `db.tx`). Verified, not redone.
  Regression test (adapted Q1, `context/m11-claims.test.ts` "H-H4a-06: a person purged just before the chart snapshots are written gets none"): the spy runs the purge at the first `db.tx` of the page request,
  asserts `fired`, purge 200, entity row gone, no snapshot rows. It passes on the current code. Mutation proof that it can fail: with the alive check moved out of the transaction (before `app.db.tx`) it is red
  (`expected [ Array(3) ] to deeply equal []`: lunar, moon, western-astrology, the 3 orphan rows of the reviewer's Q1); `charts.ts` restored byte for byte (`git diff` empty) before any other edit. The page answers 200 after the purge
  (as if the read came first); nothing for `entities/page.ts`.
- Verdict, reading path (`context/snapshots.ts:176-198` `ensureSnapshots`, callers `context/routes.ts:22` and `llm/bundle.ts:482`): RACY and still open after Tier 1 (the W note's "no alive check for readings"):
  a reading purged between the compute and the write got its snapshots (date, place, sky) stored under an id nothing deletes. Test "H-H5-05: a reading purged just before its context snapshots are written gets none"
  (trashes the reading, wipes its snapshots so `fresh.changed`, purges it at the first transaction of `GET /api/readings/:id/context`). Red: `AssertionError: expected [ 'lunar', 'moon' ] to deeply equal []`.
- Fix (`snapshots.ts:186-196`): inside the existing `db.tx`, an existence check of the owner (readings or entities by id, `// scope:` comment) and `writeSnapshots(tx)` only if it exists. Existence only: the route
  reads a trashed reading too. The answer is 200 with the computed snapshots, as serial order "read, then purge".
- F4 (`writeSnapshots` is two statements for a root-handle caller): every caller in the repo passes a `tx` (verified by grep: `ensureSnapshots`, `ensureEntitySnapshots`, `readings/store.ts` x2, `mirror/import.ts` x2,
  `entities/transfer/commit.ts`). Not changed: the reviewer's "make `writeSnapshots` open its own `db.tx`" would add a savepoint to all of them for no case that exists.
- Green: `context/` and the callers (`llm/`, `readings/`, `mirror/`, `review/m6`) 88 files, 2017 tests before F6; final `professional/` + `context/` run below.

## F5 (H-H3-11): `DELETE /api/reports/:id` answered 200 twice with two audit rows
- R/W before (`reports.ts:213-229`): `ownReport` R outside, then in a `db.tx` `delete ... where id = ?` with `changes` unread, then the audit always. Reports are only ever hard-deleted (`deleted_at` has no writer).
- Verdict: RACY. Red (`m11-claims.test.ts` "H-H3-11: ..."; 8 DELETEs started together): `expected [ 200, 200, 200, 200, 200, 200, …(2) ] to deeply equal [ 200, 404, 404, ... ]`.
- Fix (`reports.ts:223-232`): `delete ... where id and user_id and deleted_at is null`, `changes !== 1` throws `notFound('Report')` (rollback, no audit). One 200, seven 404, one `report.delete` audit row, row gone.

## F6 (C7): `chartsAsOf` took the cache epoch after its first await
- Verdict: RACY in the way the review says (memory only, keyed by input hash, so it cannot serve another input). Test "C7: ..." starts `chartsAsOf`, calls `clearChartCache()` while it waits at its first await, then checks
  the cache is empty. Red: `AssertionError: expected 3 to be +0`.
- Fix (`charts.ts:347`): `const startedAt = epoch;` is the first line (one-line move). Note: it does not cover `entitySnapshots`' own earlier awaits (`freshSnapshots`, `serverNow`), which run before `chartsAsOf`
  starts; that window existed in the old code too (the compute always awaited), memory only.
- Green: `charts.test.ts`, `registration.test.ts`, `chart-options.test.ts`, `charts-privacy.test.ts`, `m11-claims.test.ts` 5 files, 61 tests.

## Final focused run (after the last code commit)
`corepack pnpm exec vitest run --project server --maxWorkers=2 apps/server/src/professional apps/server/src/context`: 86 files, 1976 tests passed (131 s).
Guards after every commit: `check-async-misuse`, `check-db-access`, `check-user-scope` (303 statements, 125 annotated), `check-sql-portability` ok; `tsc --noEmit -p apps/server` clean; Biome clean on the changed files.
Couplings: the mutation anchor `report-by-id` (`scripts/mutation-user-scope.mjs`, `professional/reports.ts`, the `ownReport` line) is untouched and still matches once (checked with `staleness`). No P10 / `mcp/**` change.

## Found, not fixed
- F7 as the review says: `ensureSnapshots` and `ensureEntitySnapshots` compute from a row read before the compute, and a slower older compute can be stored last. Self-healing (`input_hash` is compared by every reader). No fix.
- `clientAuditPage` (`professional/client-audit.ts`, `GET /api/entities/:id/audit`) reads export records, consent records and audit events in separate statements, so a listing can mix moments. Read-only, no privacy effect.
- The subject export reads the attachment files after its transaction: a purge in between makes a photo "missing" (counted in `attachments_missing`, as for a file that is gone). Real I/O, as before M11.
- `ensureSnapshots` for a reading still computes from the reading read by the route; a PATCH of its date in between stores stale snapshots (F7, self-healing).

## Not checked
PostgreSQL itself (no server here; every statement is reasoned from the facade, so the F1 and F2 transactions are as long as their statements' round trips, which I did not measure); the gate hold of F1; `corepack pnpm check` and the whole suite (not run, by the brief);
`scripts/mutation-user-scope.mjs` as a whole (it runs the full suite); the web app, e2e, the Docker image.

## Files changed
`apps/server/src/professional/reports.ts`, `apps/server/src/professional/subject-export.ts`, `apps/server/src/professional/m11-claims.test.ts` (new),
`apps/server/src/context/snapshots.ts`, `apps/server/src/context/charts.ts`, `apps/server/src/context/m11-claims.test.ts`, this file.

## Commits
- `d40d405` fix(server): a session report is read and inserted in one transaction (F1)
- `20bb785` fix(server): deleting a report is a claim, so a second delete is a 404 (F5)
- `f19ea97` fix(server): the subject export reads its whole subject in one transaction (F2)
- `1181844` fix(server): a reading purged before its context snapshots are written gets none (F3/F4)
- `547f87c` fix(server): chartsAsOf reads the cache epoch before its first await (F6)
- the notes commit (this file)

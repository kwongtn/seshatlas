> Copied from the 2026-12-09 session scratchpad when Tier 2 landed. The proof files and the throwaway copy of the clone that it names are not kept; the committed `m11-claims.test.ts` files are the standing proof.

# R3 review: readings, predictions and follow-ups (T2-C1); settings, scheduler and OAuth connected apps (T2-A) (M11 Tier 2)

Reviewer R3 (Opus, read-only), 2026-12-09. Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t2`.
- HEAD moved to cf97df3 while I worked (the R1/R2 fixes). `git diff 783511f..HEAD` is empty for `readings/ llm/ settings/ oauth/ jobs/`, so every line number below holds at both commits.
- Commits reviewed:
  - T2-C1: 846e727, a6b7419, 1b57ebc, 49c62e4, 416d15f, 00bf0d0.
  - T2-A: e21b517, b7c39d8, 682dd57, 53d44b0, 783511f, 7fbdc4b.
- All paths are under `apps/server/src` unless the path says otherwise.
- Proof files are under `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t2/`:
  - `R3-copy/`: a `git archive m11-t2` with the clone's `node_modules` symlinked in, holding two scratch tests (`readings/R3-probe.test.ts`, `jobs/R3-sched.test.ts`).
  - logs: `R3-probe.log`, `R3-sched.log`, `R3-T2A-red.log`;
  - reverse patches: `R3-b7c39d8.patch`, `R3-682dd57.patch`.

Count: **0 blockers, 0 should fix, 5 notes.**

## Blocker

None. I found no regression of a status, an error code, an audit row, P7 scope or P10:
- The new transaction bodies await only statements (strict suite; read).
- The orchestrator's `patchReading` design gives no false "changed" in an uncontended request (proved; see "Looked at and found sound").

## Should fix

None.

## Notes

### N1. A timer chain still leaks when `stop(); start()` runs while a tick is in flight (proved; predates M11; not a regression of 7fbdc4b)
- **Where:** `jobs/scheduler.ts:79-87`, `arm()`.
  - The callback re-arms in `.finally(() => { if (this.handle !== null) this.arm(); })`.
  - It decides on `handle`, not on the new `epoch`.
- **The failure:**
  1. A tick is running.
  2. `stop()` clears the spent handle.
  3. `start()` arms a new chain (handle h2).
  4. The old tick ends, sees `handle !== null`, and arms h3. Two chains are now live, and the next `stop()` clears only one.
- **Proof:** `R3-copy/apps/server/src/jobs/R3-sched.test.ts` (fake timers; `tick` held on a promise) answers `expected 2 to be 1` (`R3-sched.log`).
- **Scope:**
  - The old synchronous `start()` had the same hole.
  - Production never does this: `main.ts` starts once and stops at shutdown.
  - The commit subject says "start() and stop() no longer race each other". That is true for start against stop. It is not true for a tick against stop and start.
- **Smallest fix:** in `arm()`, take `const mine = this.epoch` and re-arm only `if (this.handle !== null && mine === this.epoch)`.

### N2. `PATCH /api/readings/:id`: four or more overlapping non-core patches answer 409 where serial order gives 200 (read and measured by the fixer; the orchestrator's design)
- **Where:** `readings/routes.ts:73-82`.
- **What happens:**
  - The retry budget is three loads, so the fourth and later patches that started together answer `REVISION_CONFLICT` (the fixer's probe: `200,200,200,409,409`).
  - Serial order gives five 200s. This departs from the serial-equivalence rule. It is the safe direction: nothing of a refused patch is stored, and the client retries.
  - It is documented in `t2-C1.md` flow 5 ("Behaviour to know").
- **Smaller drift:** the third-try conflict is `new AppError('REVISION_CONFLICT')` with no `detail`. The ordinary conflict (`readings/store.ts:599-601`) carries `detail: "The reading is at revision N"`.
  - If the web client shows `detail`, add the same one.
  - The revision really is unchanged at that point, so another wording may be more honest.
- **Progress is guaranteed:** each `ReadingChanged` means another write committed in between, so no request loops without the system moving, and the cap bounds each request's work. I see no case where the cap is wrong for correctness; only the availability trade above.

### N3. The fixer's notes overstate the `exchangeCode` client-snapshot gap: a revoke in the window is already refused (read)
- **The notes:** `docs/handoffs/m11-notes/t2-A.md:171` (Found, not fixed) says a revoke between `authenticateClient` and the issue yields "a 200 and a dead token ... plus an `oauth.token_issued` row".
- **What the code does:**
  - The revoke route calls `revokeClientTokens` (`oauth/store.ts:362-382`), which sets `revoked_ms` on every grant of the client.
  - The issue transaction re-reads the grant with `tx` and throws on `grant.revoked_ms !== null` (`oauth/store.ts:458-461`).
  - So a revoke in the window answers 400 `invalid_grant`: no token row, no `oauth.token_issued` row, and the code is burnt.
  - Serial order gives 401 `invalid_client` (`oauth/routes.ts:191` maps only `invalid_client` to 401). The drift is the error code alone.
- **The residual gap is narrowing:** a scope set narrowed in the window is issued from the snapshot (`oauth/store.ts:462`). The token is capped by the live client scopes on every call (`verifyBearer`), but the `oauth.token_issued` audit row lists the snapshot's scopes.
- LOW, as the notes say. The notes' description of the revoke case should be corrected when they are next edited.

### N4. A placement's `canonical` is not in the compared view, so a patch prepared before a deck replace can write back a stale `canonical` (read; derived cache only)
- **Where:**
  - `readings/store.ts:105-117`: `toReading` placements carry `orientation_key` but not `canonical`.
  - `readings/store.ts:646`: the compare.
  - `readings/store.ts:326`: `writeRows` writes `canonical` from the patch's own `checkReading`.
- **The failure:**
  1. A patch runs `checkReading` against the old pack registry.
  2. A pack install commits and `rederivePlacements` changes only `canonical`.
  3. The patch's transaction finds the view unchanged and writes the old `canonical` back.
- The value stays wrong until the next re-derive of that deck.
- A change of `orientation_key` is caught, because it is in the view.
- P3: derived data, no revision, no person's text.
- **Smallest fix:** none needed now. If it matters, include `canonical` in the in-transaction compare: read the placements' `canonical` with the reload, or compare the stored placements rows.

### N5. The reading PATCH read-back answers 500 when a trash and a purge both commit between the patch's COMMIT and the read-back (read; M11-opened, outside the fix)
- **Where:** `readings/routes.ts:83-84`: `const after = await loadReading(...)`, then `if (!after) throw new AppError('INTERNAL')`.
- **Why it matters:** serial order [patch, trash, purge] answers 200.
- **Reach:** two other requests must land in that gap. On SQLite that needs in-process interleaving; on PostgreSQL it is a narrow window.
- **The same class:** the connected-apps read-back that T2-A left alone (`t2-A.md`, Found, not fixed), the same shape with a 404.
- **Smallest fix:** answer 404 instead of 500 when the read-back finds nothing, as the connected-apps read-back does. Building the answer inside the transaction is safe only if `readingDetail` awaits statements alone, which I did not check.

## Looked at and found sound

- **416d15f `patchReading` (H-H4b-02), reviewed hardest.**
  - **No false "changed" in an uncontended request (proved).**
    - `current` and `stored` both come from `loadReading` → `toReading` (`readings/store.ts:61-147`). Every field is a stored column or a parsed JSON column; nothing is derived or time-dependent.
    - Every list has a deterministic order:
      - placements by `sequence`, which is unique per reading (`SEQUENCE_DUPLICATE`, `packages/core/src/domain/reading.ts:113`);
      - tags by `position`, written 0..n by `writeRows`;
      - photos by `(created_at, id)`;
      - snapshots by `provider_id`, unique per owner (`context_snapshots_owner`).
    - Nothing in the pipeline mutates `current`. I read `mergeReadingPatch` (a zod re-parse into new objects), `referencedMentions`, `methodPackToStore`, `assertSessionClient`, `checkReading`, `storedPlacements` (copies, sorts a copy) and `coreChanged`.
    - `freshSnapshots(..., false, ...)` writes nothing (`context/snapshots.ts:113-146`). Snapshots are written only inside the transaction.
    - `R3-copy/apps/server/src/readings/R3-probe.test.ts` spies on `store.patchReading` and sends one PATCH per shape. Every PATCH answered 200 with exactly one call (`R3-probe.log`: 4 tests passed). The shapes:
      - plain three-card: tags, notes, core question, a placement rotation, `occurred_at` (snapshots changed);
      - an I Ching cast with a note;
      - a `session` with a client querent and an `@Bob Zed` mention;
      - a reading with a photo;
      - a reading with a location.
  - **The retry cannot re-merge against stale `expected_revision` semantics.**
    - Every attempt re-runs `patchReading`'s first check (`patch.expected_revision !== current.revision`) on the fresh load.
    - So a core patch that landed between attempts is the ordinary 409 with its detail, and a non-core one is merged on top.
    - Revisions only increase, so content equal plus the same revision cannot hide a change.
  - **The loser of two core patches still gets 409:**
    - the winner bumps the revision (`changed` → `revision + 1`);
    - the loser's transaction sees `stored.revision !== current.revision` before the deep compare.
    - The guard test "two core patches started together" covers it.
  - **Trash and purge in the gap:** `notFound('Reading')` inside the transaction, the answer `ownReading(live)` gives in serial order. `ReadingChanged` is a plain `Error`. `db.tx` rethrows the body's error unchanged (contract 4.1 rule 7), and the route catches only that class. There is one caller (grep).
  - **Columns `writeRows` writes that are not in the view** (`occurred_ms`, `querent_key`, `deck_id`, `spread_id`, `user_id`) are all derived from fields that are in it, except `canonical` (N4).
- **846e727 (prediction and follow-up PATCH).**
  - **Null versus absent is unchanged:**
    - `text`, `confidence`, `status`, `outcome`, `rating` and `recorded_at` use `!== undefined`, so `null` clears;
    - a falsy `horizon` keeps the stored one, as the old `body.horizon ? … : p.horizon` did;
    - `check_in_at` explicit (including `null`) wins, else the default of a new horizon, else untouched.
  - The `WHERE id AND deleted_at IS NULL ... RETURNING` answer is the stored row, which is the serial answer for whatever committed first.
  - A trashed or purged row is the 404 that `ownPrediction` / `ownFollowUp` give in serial order.
  - The follow-up `syncPredictionStatus` uses `row.prediction_id` from the returned row, inside the same transaction.
- **a6b7419 (`softDelete` claim).**
  - The second delete or restore answers 404, which is exactly what the old synchronous code answered:
    - `ownInterpretation` / `ownFollowUp` with `'live'` refuse a trashed row;
    - with `'trashed'` they refuse a live one (`llm/records.ts:40-75`).
  - The trash and the reindex or sync commit together. `reindexReading` is a savepoint under the caller's transaction. One `now` replaces two clock reads; harmless.
- **1b57ebc (`purgeReading`).**
  - **The transaction body** awaits only statements: `readingRow`, the five plan reads, `dropReadingIndex`, `DELETE ... RETURNING`, `deleteSnapshots`, the tag sweep, the reading delete, tombstone, audit. No fs, no clock await.
  - **The file list** comes from the transaction's own `RETURNING`. `removeUnreferencedFiles` (per-sha lock, re-checks for any row) and `checkpoint()` run after the commit, outside the gate.
  - **The answers:**
    - a double click: 404, the serial answer, from the route's `ownReading`;
    - a restore in the gap: 409 `READING_NOT_DELETED`;
    - another owner: 404.
    - The confirm check is against the immutable id, so its order before the in-transaction re-check is safe.
  - **The audit counts** and the deleted files come from one snapshot.
  - **`setDeleted`:** `changes !== 1` → 404 after a purge. Trash after trash stays 200 (no state clause), as before.
  - **The other caller:** `people/purge.ts` ignores the new return value.
  - **Gate cost:** the plan plus about twelve statements, as the notes say.
- **49c62e4 (`rederivePlacements`).**
  - The SELECT is the first statement of the writing transaction (`tx.rawRows`).
  - `derivePlacement` is synchronous.
  - The caller `packs/install.ts` keeps its signature.
- **00bf0d0 (follow-up POST).**
  - `liveReadingOf(req, id, tx)` (the owner and live check, P7) and `assertPredictionOfReading(..., tx)` are the first statements of the inserting transaction.
  - The order of answers is kept: 404 before 422. `reqNow` moved before them; it is only a read.
  - The other callers of the two helpers take the default `req.app.db`.
  - The anchors `reading-by-id` and `interpretation-chain` match once each (checked by script, without running the mutation suite).
- **e21b517 (`saveInstance`).**
  - The first insert takes the full `next` (defaults plus the given keys). The conflict branch writes `given` plus `updated_at`: `null` clears, `undefined` is filtered out.
  - An unknown key in `given` would have broken the old `set: next` just the same.
  - **The four callers:**
    - `instance-routes.ts:7`;
    - `settings/routes.ts:266`, now inside the PUT's transaction;
    - `oauth/api.ts:168`, inside its transaction;
    - `mirror/import.ts:852`, inside the import transaction, with five named keys.
  - None relied on a whole-row overwrite: the old code wrote back the keys it had just read, so no caller ever reset `default_quota_bytes` or `mcp_available`.
- **b7c39d8 (settings PUT and PATCH).**
  - Between `row(req)` and the write there are only synchronous validators (`keepAbsentGroups`, `checkActive*`, `checkChart*`, `chartChoiceProblems`, `changedChoices`, `mergeCharts`) and statements (`loadSettings`, `instanceDoc`, `serverNow` → `instanceTz`, `soleAccount`, `saveInstance`). I read each one.
  - `ADMIN_ONLY`, `VALIDATION_FAILED` and 404 are thrown in the same order as before and roll back unchanged.
  - The answers are built after the commit from the transaction's values.
  - Other writers of `settings` touch other columns: `mcp_enabled` (`settings/mcp.ts:52`), `ics_feed_id`, and setup inside its own transaction.
- **682dd57 (connected apps).**
  - `own(await clientById(tx, id))` and the approved check are the first statements of each transaction.
  - `cleanName` (now before `own`) never throws, so the order of answers is unchanged.
  - A second DELETE gives 404 and no audit row. A double revoke still gives 200 twice with two rows; that is the serial result, since the old code had no status guard.
- **53d44b0 and 783511f (oauth).**
  - **`createRequest`:**
    - It returns `string | undefined`, and its one caller (`oauth/routes.ts:385-395`) answers the same 400 error page as the earlier check.
    - The in-transaction `usableClient(app, id, tx)` is the same predicate, and `kind` is immutable.
  - **RFC 9700 reuse detection is untouched.** A lost claim with a live code row still revokes the grant and writes `oauth.code_reuse` once per replay. Code rows vanish only by expiry sweep (an hour after `expires_ms`, `oauth/clients.ts:99`) or by cascade, never on use.
  - **`recordScopeUse`:**
    - It is one transaction with an exists check, and its only caller is `mcp/server.ts:103`.
    - The early return for an empty scope list runs no statement, as the old loop did.
  - **`recordPermissionRequest` (H-H2-03):**
    - The approved check covers the insert path. The update path cannot meet a revoked app, because revoking deletes its requests.
    - Local MCP clients are created `approved` (`oauth/store.ts:713-714`), so they are not suppressed.
    - **The granted half, left open, is bounded as the notes say.** `denyPermissionRequest` (`oauth/permissions.ts:310-328`) only sets `denied` and the mute; it never removes a scope. A re-opened request after a grant is a stale dialog, not a loss of access. It predates M11 (the MCP SDK's own awaits sit between `verifyBearer` and the challenge).
  - **Test helper change (783511f):**
    - `resetOAuth` also deleted every `oauth_clients` row and reset the token and MCP limiters.
    - The new describes reset only the register limiter.
    - Their assertions filter by client id (`audits(srv, action, client_id)`, `permissionRequests.client_id`, `clientScopeUsage.client_id`), so no assertion depended on the cleared state, and the file stays portable.
- **7fbdc4b (Scheduler).** Every interleaving of `start()` against `start()` and `stop()` arms at most one chain, and a `stop()` during `start()` stays stopped:
  - two starts: only the newest epoch arms;
  - `start, stop`: the epoch moved, no arm;
  - `start, stop, start`: one arm;
  - a failed start leaves no flag.
  - N1 is the remaining tick-versus-restart hole.
- **Tests (brief item 4):**
  - No existing test file outside the `m11-claims.test.ts` files was changed by these 12 commits (`git show --stat`).
  - The removed lines inside those files are imports and the old `before` hook signature, whose default (`times = 1`) still asserts it fired.
  - **The independent red check on T2-A:**
    - I reverse-applied the production hunks of b7c39d8 and 682dd57 in `R3-copy`. 7 of 22 failed (`R3-T2A-red.log`): the 3 settings tests and the 4 connected-apps tests, with exactly the assertions the fixer quotes.
    - The hook tests assert `hook.fired`.
    - The copy was then restored and matches the clone, apart from my two scratch tests.
  - T2-C1's red logs are on disk with the counts the notes state: `item1-red.log` 9 failed, `flow2-red.log` 4, `flow3-red.log` 3. I did not re-run them.
- **P7 and the guards:**
  - In `R3-copy` at the branch state: `check-user-scope.mjs` 307 statements (124 annotated), `check-sql-portability.mjs` ok, `check-async-misuse.mjs` ok.
  - The mutation anchors of `readings/`, `llm/` and `oauth/` each match exactly once, counted on disk without running the suite.
  - `mcp/**` and `mcp/architecture.test.ts` are untouched by these commits.
- **Brief item 6:**
  - The new transactions do not wait on anything that needs the gate.
  - `ADMIN_ONLY` in the settings PUT and the connected-apps 404 now refuse after taking the gate. These are authenticated, owner-only routes, not a brute-force surface, so they are not findings.
- **Privacy:** no new log line, error message or test title carries a person's text. The only new error text is the fixed `ReadingChanged` message, which never reaches a response.

## Could not check

- PostgreSQL itself (no server). On PostgreSQL the deep compare relies on the same driver and type parsers for the root read and the transaction read; this is read, not run.
- The whole suite, `corepack pnpm check`, e2e and the web client's handling of a third-try 409 (N2).
- Real HTTP concurrency over sockets.
- Outside my group, seen in passing and not judged:
  - `context/snapshots.ts` `ensureSnapshots` computes from an input read before its transaction and checks only that the owner exists. A core patch that moves `occurred_at` in that gap could have its fresh snapshots overwritten by ones for the old time. They are self-healing by `input_hash` on the next ensure.
  - That is T2-E's or the context group's area (H-H5-05).

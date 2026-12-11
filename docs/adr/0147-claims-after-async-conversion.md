# ADR-0147: Check-then-write claims after the async conversion

Status: accepted, 2026-12-09 (M11.0 Stage 3, Tiers 1 and 2; AGENT-RULES decision 31). [ADR-0138](0138-db-facade.md) made every database
statement an `await`. A read followed by a write that depends on it used to run in one synchronous stretch, so nothing could come between
the two; now another request can, on SQLite wherever real I/O (argon2, sharp, fs) sits between them and on PostgreSQL at every statement.
Tier 1 closed the eight critical flows, Tier 2 the rest of the backlog (`docs/handoffs/m11-stage3-backlog.md`). This record keeps the rules
the fixes followed and the places where they knowingly differ from the old behaviour.

## Decisions
1. **Serial equivalence is the rule.** N overlapping requests must end as one of the results of running them one after another on the old
   synchronous code: the same statuses, error codes, audit rows (none twice, none missing) and database state, and no 500 where serial order
   gives a clean 404, 409 or 422. The exceptions are listed in decision 5; each loses no data and shows no new status or code.
2. **A claim is one conditional statement, or one `db.tx` whose first statements re-read what decides the write.** One statement: the
   condition is in the `WHERE` and the code reads `changes` (a double trash, a double delete, a case purge). One transaction: the guard
   comes first, then the work (the entity purge plans and applies inside it). Slow work (argon2, sharp, fs, fetch, timers) stays outside and
   what it depended on is checked again inside; a body may await only statements and pure CPU (`SESHATLAS_TX_STRICT=1` fails any other await).
3. **Authority is part of the claim.** The maker of an invitation or reset link must still be an active administrator in the transaction that
   consumes the link (`makerHolds`, used by `openLink` and `claimLink` alike). The acting administrator is read again as the first statement
   of the invite, role-change, reset-link and purge transactions (`assertStillAdmin`, dispatch's own check). A passphrase change requires the
   request's own session row and the hash it verified; a login opens its session only while the verified hash and status still stand.
4. **Some reads now hold the write gate for their whole build** so that they see one state: the entity and reading purge plans, the session
   report, the subject export and the mirror render (one read-only `db.tx`). Measured on SQLite: subject export about 20 ms for 300 readings;
   mirror render 160 ms for 300 and 417 ms for 1,000. The old code blocked the whole event loop for the same stretches. Known cost: on
   SQLite a transaction is `BEGIN IMMEDIATE`, so a second process (`seshatctl`) that writes during a render longer than the 5 s busy timeout
   (about 12,000 readings) fails with `SQLITE_BUSY`. A read-only or snapshot transaction option in the facade removes it (Tier 3).
5. **Where the answer differs from serial order (accepted, nothing is lost):**
   (a) the entity import commit refuses a plan that no longer holds, with the existing 422 `TRANSFER_BLOCKED` "check again"
   ([ADR-0117](0117-et-entity-transfer-decisions.md) decision 15), also when a merge target changed in a way the merge would not have written from;
   (b) `patchReading` reloads the reading in its transaction and, when a non-core edit landed with the same revision, retries from a fresh read up to
   three times, then answers 409 `REVISION_CONFLICT`;
   (c) a role change that carries a passphrase but was not stepped up because the role matched at the first read answers `STEP_UP_REQUIRED`
   when another administrator moved the role meanwhile;
   (d) login and step-up throttle bookkeeping differs slightly when a competing change commits during the verify, and a reset to the same
   passphrase during a login refuses that one login (the stored hash includes its salt); a retry works.
6. **Every claim has a parallel-claim test** (`m11-claims.test.ts` beside the code) that failed on the old code first; a hook that opens a window
   asserts that it fired. Tests use the facade only, so they run on the PostgreSQL project once it exists.

## Consequences
- *(Amended 2026-12-12: Tier 3 ran every `m11-claims.test.ts` on PostgreSQL 19 in the `server-pg` project: all 16 files, 13 green and the three with
  failures (`readings`, `llm`, `entities`: 10 tests) failing only at the full-text `MATCH` that M11.2 has since ported. The Tier 4 run of those
  files on PostgreSQL is not recorded here: the orchestrator's final `test:pg` is pending.)* Evidence so far is SQLite only. A claim that holds on SQLite rests, on PostgreSQL, on contract 4.1 (one `db.tx` is atomic in one process);
  writers in other processes (the CLI, `dbtool`) are not covered until the boot wiring and the server lock exist (M11.1, Tier 3): the setup
  claim and import into an empty instance (H-H5-01), and the last administrator across processes.
- Statements on tables without a `user_id` column (`entity_links`) are invisible to `check-user-scope.mjs`; the entity purge once rewrote other
  accounts' link notes for that reason (fixed in Tier 2). A statement on such a table needs a `// scope:` comment and a cross-user test.
- A new write path that reads before it writes must follow decisions 2 and 3 and carry a parallel-claim test; the guards cannot see this.

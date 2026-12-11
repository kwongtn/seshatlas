# ADR-0155: The room lock, account naming at boot, a COMMIT whose outcome is unknown, and the audit rows

Status: accepted, 2026-12-10 (M11.4, agent T4-H2); amended 2026-12-12 after review T4-R4 (B2, S1, S2, N1: a write outside a
transaction, the MCP and OAuth answers, the room lock under `import --as`). Builds on [ADR-0149](0149-transaction-options.md) (the named locks, amended here
with a third name), [ADR-0148](0148-boot-and-storage-guards.md) (the outage answer; its limit on COMMIT is closed here) and
[ADR-0147](0147-claims-after-async-conversion.md) (claims). Contract: [m11-contracts.md](../handoffs/m11-contracts.md) sections 4.5
and 5. Work notes: [t4-H2.md](../handoffs/m11-notes/t4-H2.md).

## Context
Tier 3 left four facade items open (`m11-stage3-backlog.md` section 6): the `SESHATLAS_MAX_USERS` cap could be exceeded by one across
two processes on PostgreSQL; `bootAccounts` named legacy accounts with a check-then-write that two processes could interleave; a
connection lost at the instant of COMMIT answered "try again in a moment" although the change may have been saved; and `audit()`
writes outside the caller's transaction.

## Decisions
1. **A third lock name, `room`** (`SeshRoom` = 6009336169692622701, classid 1399157608, objid 1383034733), last in `TX_LOCKS`
   (`['setup', 'admins', 'room']`; the order is the one global order, so `admins` before `room` when a flow takes both).
   `ROOM_LOCKED` (`auth/invites.ts`, beside `assertRoom`) is taken by every transaction that checks the cap and then adds an active
   account or an open invitation:
   - accepting an invitation (`acceptInvite`): it adds nothing to the count (an open invitation becomes an account), but
     `assertRoom` is two statements, active accounts then open invitations, and under READ COMMITTED a commit between them makes
     the other process count one too few;
   - `POST /api/people/invites`;
   - `PATCH /api/people/:id` when the body sets `status: 'active'` (`{ lock: ['admins', 'room'] }`; any other PATCH keeps
     `ADMINS_LOCKED`, because only an enable can run `assertRoom` there);
   - `seshatctl users enable` (`enableAccount`, `people/cli.ts`);
   - `seshatctl import mirror --as` (`writeRows`, `mirror/import.ts`: `SETUP_LOCKED` without `--as`, `ROOM_LOCKED` with it).
   The check is the first thing after the lock that reads the count (`assertRoom` inside the transaction); the early `assertRoom`
   before the transaction (invite, accept, import) only refuses sooner. SQLite needs nothing: `BEGIN IMMEDIATE` is the file's lock.
   - `import mirror --as` holds `room` for its whole import transaction, which can be long. Meanwhile the server's invite, accept
     and PATCH-enable wait the bounded `lock_timeout` (5 s, ADR-0149) and answer `503` busy with Retry-After: the import is the
     operator's own, so the wait is accepted. The accept counted that answer as a failed link attempt until review R4 (three such
     answers and the good link was told to wait, `429`); since then a retryable failure (busy or an outage) of the accept's
     transaction gives the throttle back (`succeed`, which clears the address and token keys, as the accept that follows would; only
     a link `openLink` found good gets that far). The same outage before that transaction (the early reads) still counts.
2. **`bootAccounts` names legacy accounts under the `setup` lock, and only then.** The server's start and every `seshatctl` command
   run it. On PostgreSQL two of them could each list the accounts without a username and pick names before the other's commit; the
   second then renamed every account the first had named, to the next free number (measured: `ada-3` where serial order gives
   `ada-2`), and a setup naming its account in the same instant could meet a unique violation. The transaction now takes
   `SETUP_LOCKED` (the setup's own naming takes it too) and its first statement re-reads the accounts without a username, so the
   second process finds none. The lock is taken only when a pre-check (`username_key IS NULL`, `limit 1`) finds such an account:
   only a database from before usernames has one, and a start must not wait behind `seshatctl import mirror` into an empty
   instance, which holds `setup` for its whole transaction. Not a new name: the choice of a username for an account that has none
   and the first-account claim of setup are the same kind of claim on the same rows.
3. **A connection lost at COMMIT, or after a write outside a transaction was sent, is `outcome_unknown`, answered
   `503 OUTCOME_UNKNOWN` without Retry-After.**
   - `DbError` gains the kind `outcome_unknown`. The PostgreSQL driver's `commit` raises it when `COMMIT` fails with what would
     otherwise map to `unavailable` (a socket error such as `ECONNRESET`, pg's "Connection terminated", SQLSTATE `08xxx`, `57P0x`);
     `code` keeps the original code. All of them, `57P01` too: a backend ended while it waits for synchronous replication answers
     `57P01` after its commit is already local. `busy` at COMMIT (`40001`, `40P01`) and the `TX_ABORTED` path are unchanged: they
     are a known rollback. The facade then rolls back as for any failed commit (the broken client is destroyed).
   - **A statement outside a transaction** (review R4 B2) commits on its own, so a lost reply leaves it as open as a lost COMMIT;
     the reviewer measured the old answer: `POST /api/interpretations/:id/predictions` got the outage's 503 with Retry-After and the
     retry saved the prediction twice. The driver now takes the pool's client itself (`alone` in `db/pg.ts`, in place of
     `pool.query`), so it knows which side of the send a failure is on. No client (a refused or timed-out connect, no free client
     in time) means nothing was sent: whatever `mapPgError` says, `unavailable` for an outage, and retryable. A failure after the
     client was had, which `mapPgError` maps to `unavailable`, is `outcome_unknown` unless the statement only reads. A read is told
     by its first keyword, `SELECT` or `SHOW`: Drizzle's select starts with `select`, and no SELECT run outside a transaction here
     writes (the one function call that does, `setval` in seshatctl's copy, is idempotent). Everything else counts as a write, a raw
     statement and a `WITH` included, so a doubt never invites a retry. Rejected: a flag on each call (22 direct root writes,
     `audit()`, `recordCall` and every later one would need it, and a forgotten flag fails in the unsafe direction); the driver's
     command tag (there is none when the reply is lost); every statement that returned no rows (nothing is returned on a failure).
     Inside a transaction nothing changes: a lost statement there means the transaction never committed (`unavailable`).
   - `isRetryable` does not include it (`isOutcomeUnknown` is its predicate): a retry of a write could save it twice. No caller
     retries it but the boot's `waitForPg` (ADR-0154), whose attempts may be repeated from their first line by design and write
     nothing through the facade (the open only pings, a read).
   - The problem code is new and top-level, `OUTCOME_UNKNOWN` (503, in `COMMON_ERRORS`), not a finding under
     `SERVICE_UNAVAILABLE`: every client, the web one included, reads `SERVICE_UNAVAILABLE` as "try again in a moment", which is the
     blind retry to avoid. Its title says the change may or may not have been saved and to check before trying again. No
     Retry-After header. One warning line with the `DbError` (kind and code, never a value).
   - `/oauth/*` answers it `server_error` with HTTP 503 and no Retry-After (review R4 S2), never the outage's
     `temporarily_unavailable`, which RFC 6749 defines as "retry later" and which a client keys on. Its description says the result
     is unknown and not to repeat the request blindly, because a client cannot look: after a refresh rotation whose COMMIT did land,
     a retry with the old refresh token is a replay, so the grant is revoked and the owner sees a false `oauth.refresh_reuse`; after
     a code claim (its own statement, `oauth/store.ts`) whose reply was lost, the same code again is refused and recorded as
     `oauth.code_reuse`, which revokes what the code produced. Either way the client authorizes again.
   - `/mcp` answers it from its bearer gate and factory with a JSON-RPC internal error and HTTP 503 without Retry-After, the title
     of `OUTCOME_UNKNOWN` as its text. A tool that meets it (review R4 S1, for instance the lost COMMIT of `add_interpretation`)
     answers the tool error `{ "error": "OUTCOME_UNKNOWN", "message": <the same title> }`, not "Something went wrong on the
     server.", which an agent answers with a second call. The call is recorded as `result: 'INTERNAL'` with
     `extra: { outcome: 'unknown' }` (the record's result list in `mcp/disclose.ts` is not widened); that record is a write of its
     own, so its failure is logged and does not replace the answer.
   - SQLite is unchanged: a commit there is a local file operation and never yields this kind.
   - The web side (the `error.OUTCOME_UNKNOWN` text in three languages, the `KNOWN` set, the chart export's mapping) is track H3's.
4. **An audit row is written in the transaction of the change it records**, where there is one. `audit()` (`jobs/audit.ts`) writes
   through `app.db`, and a root statement inside a body joins the transaction (contract 4.1 rule 3), so the fix is to call it inside
   the body: the session revocations (`DELETE /api/sessions/:id`, `POST /api/sessions/revoke-others`), `POST /api/consent-texts`,
   and `PUT`, `DELETE` and restore of an annotation (the annotation save's own transaction becomes a savepoint). Four sites already
   call it inside their transaction (the rectification adopt and its undo, the case trash and restore, the case creation). Six
   record something that is not a database write and have no transaction to join: the account export's two (a download that was
   streamed, the operator's export to a folder), the backup's two and the mirror failure (`jobs/run.ts`), and the end of a
   rectification job (`settle`, which swallows its errors). For those, an outage after the action loses the audit row; accepted,
   because the action happened outside the database and a transaction cannot undo it.

## What is proved, and how
- `auth/m11-locks.test.ts` (PostgreSQL, two contexts on one database for the two processes, `bothChecked` from
  `db/fixtures-tx.ts`, `raced()` asserted): the people route enabling one account while `seshatctl users enable` enables another,
  and an invitation against the operator's enable, with `SESHATLAS_MAX_USERS=2`: one `MAX_USERS_REACHED`, and accounts plus open
  invitations stay at 2. Mutations: the lock left out of the CLI enable fails both; out of the PATCH fails the first; out of the
  invitation fails the second. `bootAccounts` on two processes over two legacy accounts: `bob` and `ada-2`; the old code gave `ada-3`.
- `db/commit-lost.test.ts`: under a real PostgreSQL facade, the client's `COMMIT` throws `ECONNRESET` before it reaches the server
  (the row is absent) or after the server committed (the row is there): both are `outcome_unknown`, not retryable, and the next
  transaction commits; a statement inside a transaction that loses its connection after it ran stays `unavailable` and leaves
  nothing. On both backends the route answers 503 `OUTCOME_UNKNOWN` without Retry-After and logs one warning. The driver and HTTP
  cases failed on the old code (`unavailable`, or a 500).
- The same file, after review R4 (PostgreSQL; the fault is injected in both call forms of `pg`, so it also runs against the old
  driver): a root insert that the server ran before its reply was lost is `outcome_unknown` and the row is there; the reviewer's
  case, `POST /api/interpretations/:id/predictions`, answers 503 `OUTCOME_UNKNOWN` without Retry-After and the prediction is there
  once. Both failed on the old driver (`unavailable`; `Retry-After: 5`). A pool that cannot hand out a client stays `unavailable`
  with no row, and a SELECT lost after it was sent stays `unavailable`: each failed under a mutation (the connect inside the
  `try`; the read exception removed).
- `mcp/storage-unavailable.test.ts`: `add_interpretation` whose real COMMIT landed and whose reply was lost (PostgreSQL) answers the
  `OUTCOME_UNKNOWN` tool error, the interpretation is there once and the call is recorded; on both backends, with the record of the
  call failing as well (an outage), the answer is still `OUTCOME_UNKNOWN`. Both failed on the old code (`INTERNAL`); the second
  failed again with the record's `.catch` removed.
- `oauth/storage-unavailable.test.ts`: every endpoint answers an unknown outcome `server_error`, 503, no Retry-After, a description
  in the RFC 6749 grammar (both backends); on PostgreSQL a lost reply of the code claim (the code is spent, the same code again is
  `invalid_grant` and one `oauth.code_reuse`) and a lost COMMIT of a refresh rotation (the old token again: `invalid_grant`, one
  `oauth.refresh_reuse`, the grant revoked). All six failed on the old code (`temporarily_unavailable`).
- `auth/m11-locks.test.ts` (both backends): four accepts that meet a busy room lock all answer 503 and the fifth accepts (201); the
  old code answered the fourth `429`.
- `auth/m11-audit.test.ts` (both backends): the audit write fails as in an outage; the session revocations, the consent text and the
  annotation changes answer 503 and leave nothing changed. Each failed on the old code (the change had committed).

## Not done, and what a reader must not assume
- `room` holds only for flows that take it; a new flow that calls `assertRoom` must open its transaction with `ROOM_LOCKED`.
  `import --as` and `acceptInvite` are covered by their lock and by reading, not by a two-process test of their own (the accept's
  case, a commit between the two statements of `assertRoom`, cannot be held open with `bothChecked`).
- `OUTCOME_UNKNOWN` tells the client to look; nothing on the server tells it what happened. An idempotency key per request would.
- A request that commits in two steps can still invite a retry after the first step committed: the outage answer is right for the
  step that failed, not for the request. Known cases: the OAuth code claim (its own statement) followed by an outage in the token
  transaction answers `temporarily_unavailable` with Retry-After, and the retry burns the claimed code (`oauth.code_reuse`, the
  grant revoked); an MCP tool whose own transaction committed, followed by an outage in its bookkeeping (`recordDisclosure`,
  `recordScopeUse`, `recordCall`, root writes after the tool), fails, and an agent that calls `add_interpretation` again saves a
  second pending interpretation. The fix of the second belongs in the tool files (the records in the tool's transaction).
- A pooled client that is already broken when it is handed out fails before anything is sent ("not queryable"), and a write that
  meets it is answered `OUTCOME_UNKNOWN` although nothing was saved: the safe direction, and the pool drops a broken idle client as
  soon as its socket reports it. A read written as `WITH ... SELECT` outside a transaction is answered `OUTCOME_UNKNOWN` when its
  reply is lost, for the same reason.
- A correct login during an outage has already counted a throttle failure (ADR-0148, unchanged).

# ADR-0155: The room lock, account naming at boot, a COMMIT whose outcome is unknown, and the audit rows

Status: accepted, 2026-12-10 (M11.4, agent T4-H2). Builds on [ADR-0149](0149-transaction-options.md) (the named locks, amended here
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
2. **`bootAccounts` names legacy accounts under the `setup` lock, and only then.** The server's start and every `seshatctl` command
   run it. On PostgreSQL two of them could each list the accounts without a username and pick names before the other's commit; the
   second then renamed every account the first had named, to the next free number (measured: `ada-3` where serial order gives
   `ada-2`), and a setup naming its account in the same instant could meet a unique violation. The transaction now takes
   `SETUP_LOCKED` (the setup's own naming takes it too) and its first statement re-reads the accounts without a username, so the
   second process finds none. The lock is taken only when a pre-check (`username_key IS NULL`, `limit 1`) finds such an account:
   only a database from before usernames has one, and a start must not wait behind `seshatctl import mirror` into an empty
   instance, which holds `setup` for its whole transaction. Not a new name: the choice of a username for an account that has none
   and the first-account claim of setup are the same kind of claim on the same rows.
3. **A connection lost at COMMIT is `outcome_unknown`, answered `503 OUTCOME_UNKNOWN` without Retry-After.**
   - `DbError` gains the kind `outcome_unknown`. The PostgreSQL driver's `commit` raises it when `COMMIT` fails with what would
     otherwise map to `unavailable` (a socket error such as `ECONNRESET`, pg's "Connection terminated", SQLSTATE `08xxx`, `57P0x`);
     `code` keeps the original code. All of them, `57P01` too: a backend ended while it waits for synchronous replication answers
     `57P01` after its commit is already local. `busy` at COMMIT (`40001`, `40P01`) and the `TX_ABORTED` path are unchanged: they
     are a known rollback. The facade then rolls back as for any failed commit (the broken client is destroyed).
   - `isRetryable` does not include it (`isOutcomeUnknown` is its predicate): a retry of a write could save it twice.
   - The problem code is new and top-level, `OUTCOME_UNKNOWN` (503, in `COMMON_ERRORS`), not a finding under
     `SERVICE_UNAVAILABLE`: every client, the web one included, reads `SERVICE_UNAVAILABLE` as "try again in a moment", which is the
     blind retry to avoid. Its title says the change may or may not have been saved and to check before trying again. No
     Retry-After header. One warning line with the `DbError` (kind and code, never a value).
   - `/oauth/*` keeps its wire form (`temporarily_unavailable`, 503) and `/mcp` its own (a JSON-RPC internal error with HTTP 503),
     both without Retry-After and with the title of `OUTCOME_UNKNOWN` as their text; `/mcp` keeps such an error from its bearer gate
     and factory like an outage. A tool that fails this way after the stream started is still a tool error (`INTERNAL`, "Something
     went wrong on the server."), which invites no retry either.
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
  transaction commits; a statement that loses its connection stays `unavailable`. On both backends the route answers 503
  `OUTCOME_UNKNOWN` without Retry-After and logs one warning. The driver and HTTP cases failed on the old code (`unavailable`, or
  a 500). The OAuth and MCP cases (their `storage-unavailable.test.ts`) follow from the same predicate and were not run red.
- `auth/m11-audit.test.ts` (both backends): the audit write fails as in an outage; the session revocations, the consent text and the
  annotation changes answer 503 and leave nothing changed. Each failed on the old code (the change had committed).

## Not done, and what a reader must not assume
- `room` holds only for flows that take it; a new flow that calls `assertRoom` must open its transaction with `ROOM_LOCKED`.
  `import --as` and `acceptInvite` are covered by their lock and by reading, not by a two-process test of their own (the accept's
  case, a commit between the two statements of `assertRoom`, cannot be held open with `bothChecked`).
- `OUTCOME_UNKNOWN` tells the client to look; nothing on the server tells it what happened. An idempotency key per request would.
- A correct login during an outage has already counted a throttle failure (ADR-0148, unchanged).

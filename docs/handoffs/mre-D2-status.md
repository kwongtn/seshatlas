# MRE D2 status: case trash, saved versions, summary cache (MRE.2)

Done 2026-11-12. No ADR (the brief names none; D1's ADR-0103 covers storage and routes). Commit scope `feat(server): MRE case trash, versions and summary (MRE.2 D2)`.

## What exists
- `apps/server/src/rectify/case-trash.ts`: `DELETE` (trash), `POST restore`, `POST purge`, replacing S1's stub whole. Trash and restore are idempotent (a second DELETE keeps the first `deleted_at`; a change audits once as `rectify.case.delete` / `rectify.case.restore`, details `{}`). Purge needs the case in the trash (`VALIDATION_FAILED`, finding `CASE_NOT_DELETED`), then the typed short id (trimmed, case-insensitive, else `PURGE_CONFIRMATION_MISMATCH`); one transaction deletes the revisions (explicitly, not only by cascade) and the case, writes a `tombstones` row (`rectification_case`) and an audit row `rectify.case.purge` with `{ revisions: n }` only; then `wal_checkpoint(TRUNCATE)` like the reading purge.
- `apps/server/src/rectify/revisions.ts`: list (newest first, counts only), save (`leave` or `manual`, via D1's `writeRevision`), get one with its snapshot, restore (writes `before_restore` of the current state first, then replaces answers, settings, packs, selection and engine_version, clears `summary` and `input_hash`, bumps `updated_at`/`updated_ms`; notes, title, status, entity and the person's birth data stay).
- `apps/server/src/rectify/summary.ts`: `PUT summary` refuses another engine version (`VALIDATION_FAILED`, finding `SUMMARY_STALE`), guards `max_summary_bytes` (`PAYLOAD_TOO_LARGE`), stores `summary` and `input_hash`.
- `apps/server/src/rectify/case-versions.test.ts`: 9 tests, real server and database.
- `scripts/sql-portability-baseline.json`: two entries (`pragma`, `raw-handle`, max 1 each) for the purge checkpoint in `case-trash.ts`, same reason text as `readings/routes.ts`. AGENT-RULES asks for exactly this; the guard's own hint (a named function in `db/open.ts`) is not in D2's paths, so it can replace both entries later.

## Checked
Biome on my four files, server `tsc`, `vitest run src/rectify src/db` (88 of 89 pass; the one failure is `adopt.test.ts`, A2's unfinished work, not mine), `corepack pnpm guard`, `corepack pnpm portability`. Full `corepack pnpm check` not run (other briefs have unfinished hunks in the tree).

## Behaviour to know
- `PUT summary` returns the case's own `updated_at`, unchanged: a cache write is not an edit, so it must not reorder the list or change the mirror. The server cannot verify the numbers (contracts 6.1).
- The `max_summary_bytes` guard cannot be reached today (the strict Zod bounds keep a valid summary near 400 bytes) and has no test, because `RECTIFY_LIMITS` is frozen. It stays as the trust-boundary check the contract names.
- Reading routes (list, get one) reach a trashed case; save, restore of a version and summary need a live one (404 otherwise).
- Saving a `leave` version is not deduplicated: an unchanged case writes another revision each time. Cheap to add later (compare the newest snapshot); left out because the contract does not ask and `leave` revisions go first at the cap.
- The version list parses every snapshot for its `answer_count` and `engine_version` (no JSON query is allowed): at most 200 rows (`shortcut:` comment in the code).

## Contract changes needed
None.

## Open questions
None.

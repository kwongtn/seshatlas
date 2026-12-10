# Tier 4: the orchestrator's log (decisions taken while the tracks run)

Started 2026-12-10 on branch `m11-t4` (base 24da079c). Newest at the bottom. The tracks' own notes are `t4-<id>.md` in this folder; the briefs are in `briefs/`.

## Owner decisions in force
- Both backends stay (the owner asked whether dropping SQLite would be easier; answer: the Tier 1 to 3 work is needed either way, a PostgreSQL-only product is a separate clean-up, not decided).
- Legacy rows PostgreSQL refuses (NUL, lone surrogates in JSON): refuse and name the row (table and key, never the value); `seshatctl db migrate --clean` repairs the copy and prints a report; and an input rule on BOTH backends drops U+0000 and repairs unpaired surrogates (to U+FFFD) when a person saves text (track H4, ADR-0156).
- Purge on PostgreSQL (status decision 2, plan question 3 option a, 2026-12-09): delete in one transaction, then rewrite the touched tables (plain `REPACK`, including the search tables), and say plainly what is not erased.

## Calls made by the orchestrator (not asked of the owner)
1. S1 may apply the write-side call-site edits itself (readings/store.ts, entities/store.ts, entities/purge.ts, the snippet read-back helper, `SKIP_TABLE` in test/cross-user/testing.ts), because deleting the stand-in tables breaks every save until those four call sites move and S2/S3 had not started. Reason: the milestone "a real database can save a reading" must be provable by S1 alone.
2. H3 may make five small edits outside its paths (route contract in packages/core, access test, roles test, cross-user recipe, `SessionInfo.storage` optional field on logged-in sessions only). Reason: a route cannot exist without its contract entry; members purge too and need the backend from a payload every account gets. Condition: `git diff -- <path>` shows only its hunk before it commits a path another track owns.
3. H2 may make four one-line room-lock edits (people/routes.ts x2, people/cli.ts, mirror/import.ts) and adds a NEW public error code `OUTCOME_UNKNOWN` (503, no Retry-After) for a COMMIT whose result is unknown, instead of overloading `SERVICE_UNAVAILABLE`. Reason: a blind retry of a non-idempotent request could save twice; clients show SERVICE_UNAVAILABLE as "try again". This is a public contract addition: tell the owner in the report.
4. A new track H5 builds the purge rewrite (plain `REPACK` of the touched tables, held-back path when an older snapshot is open, ADR-0157). Found by H3: Tier 3 built only the delete, `checkpoint()` is a no-op on PostgreSQL, and no Tier 4 brief covered the rewrite although the owner's decision 2 requires it. H3 writes the dialog for the end state; at landing the copy and the code must match, or the copy is swapped.
5. New tracks E1 (CI job `check-pg` and a Playwright smoke on PostgreSQL), P1 (a proposal file for SPEC.md and README.md wording; never edits them), and a Haiku collector of stale statements in the docs (`scratchpad/m11/notes/stale-docs.md`).

## Open at the time of writing
- Wave 2 (S2 readings side, S3 entities side) starts when S1 reports its milestone.
- H5 phase 2 (wiring into `checkpointWal` and its four callers) starts after S2, S3 and H2 have finished their edits of those files.
- H2's `audit()` call-site change (14 sites) waits until the files it touches have no other writer.
- Independent Opus reviews (search P7/P10 and perf; dbtool and backup; H2 concurrency and COMMIT outcome; H4 credentials; H5 purge) wait for the code to land.

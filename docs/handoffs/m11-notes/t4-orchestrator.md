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

## Stopped at the owner's word, 2026-12-10 (the usage limit was near)
"Stop all agents -- the limit is near." All 11 running agents were stopped with TaskStop (S1, S2, S3, C1, C2, H1a, H1b, H2, H3, H4, H5; they can be resumed with SendMessage by agent id, which comes from the session's agent list, not from any file). D1, E1, P1 and the Haiku collector had finished. The owner's main is untouched at 24da079c; this branch (`m11-t4`) is 45 commits ahead, never pushed. The two containers my agents left (`seshatlas-m11-h5`, `seshatlas-m11-h1b`) were removed; the shared `seshatlas-pg-test` was left.

### Committed (on this branch)
S1 milestone (263ffcca migration, b8ac74fa adapter + write-path call sites + stand-ins deleted); C2 backup through the dump and `backup verify` (c7003eb4, 54513a3f, 16f87f25); C1 `--clean` (f1c6cf92); H1a SSL modes (95cdd1dd) and the POSTGRES.md headings; H1b logger leak fix, leak tests, boot checks with the grant check, `mapPgError` SyntaxError (25b5425a, 1c574e64, 354dbacb, 6b00e6ae); H2 room lock (2ac8f69b, c3a74a12), `OUTCOME_UNKNOWN` in core (8ebbe831), `bootAccounts` under the lock (e06f3a3d); H3 Storage route and block, purge wording (caf2f2e5, d2135078); H5 purge lists and drift test (c8f05c5e); D1 differential smoke (4 commits); E1 CI jobs and the PostgreSQL Playwright smoke (5 commits); P1 SPEC/README proposal (2 commits); docs and the 16 smoke-script comments.
Known blemish: commit 16f87f25 (C2's one-line lib.ts export) also swept C1's uncommitted lib.ts exports, which name files that were still untracked, so that commit does not typecheck on its own; the branch tip is whole once C1's files are committed.

### NOT committed (in the working tree of the clone, 19 modified and 14 untracked paths; backup: scratchpad/m11/wip/tier4-wip-tracked-a42017d9.patch and tier4-wip-untracked-a42017d9.tgz)
- C1: `packages/cli/src/db.ts` (untracked), `apps/server/src/dbtool/run.ts`, `reindex.ts`, `endpoints.ts`, `sqlite-file.ts`, `packages/cli/src/data.ts`: `seshatctl db` is unfinished and unreviewed.
- C2: `packages/cli/src/backup.test.ts`, `postgres.test.ts` edit, `docs/adr/0152-backup-on-postgresql.md`.
- H1a: `docs/adr/0153-tls-modes-and-roles.md`; its roles.sql, compose service and container test are not on disk or unfinished.
- H2: `db/exec.ts`, `db/pg.ts`, `http/dispatch.ts`, `mcp/http.ts`, `oauth/routes.ts`, `oauth/storage-unavailable.test.ts` (the `OUTCOME_UNKNOWN` server mapping), `db/commit-lost.test.ts`, `auth/m11-audit.test.ts`, `docs/adr/0155-facade-items-after-tier-3.md`.
- H3: the web side of `OUTCOME_UNKNOWN` (`lib/errors.ts`, `i18n/{en,zh-CN,zh-TW}/common.ts`, `charts/export*.ts`, `ChartExportButton*`), `docs/handoffs/m11-notes/t4-H3.md`.
- H4: `mcp/input-rule.test.ts`, `oauth/input-rule.test.ts`, edits in `http/`, `oauth/`, `mcp/`. DELETE BEFORE LANDING: `apps/server/src/oauth/zz-h4-mutation2.test.ts` and `zz-routes-mut.ts` (H4's mutation scratch files, never to be committed).
- H5: `db/purge-rewrite.ts` and its test (phase 1 unfinished; no ADR-0157 yet; phase 2 wiring not started).
- S2, S3: nothing (they had run for two minutes).

### Resume order (after the limit resets; a few agents at a time, Sonnet + advisor, as the owner asked)
1. S2, S3, then S1 (notes, advisor review): the product-critical search work. S3 tells main when the PostgreSQL perf seed works; S2 waits for it.
2. H2 (finish the server mapping of `OUTCOME_UNKNOWN`, the `audit()` call sites), H4 (finish the input rule and ADR-0156; prove a passphrase with a lone surrogate still logs in).
3. C1 (finish `seshatctl db`; commit its untracked dbtool files first), C2 (CLI backup integration), H1a (roles.sql, compose service, container test, ADR-0153), H1b (notes, ADR-0154), H3 (web text, notes), H5 (phase 1, then phase 2 after S2, S3, H2 finish).
4. E1 phase 2 (resume after H3 lands: turn the two `fixme` into tests; reading specs on the committed tree), then the docs sweep (`scratchpad/m11/notes/stale-docs-guide.md`), POSTGRES.md sections, independent Opus reviews (search P7/P10 and perf, dbtool and backup, H2 concurrency, H4 credentials, H5 purge), then the full verification and the landing as before.

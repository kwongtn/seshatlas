# Tier 4: the orchestrator's log (decisions taken while the tracks run)

Started 2026-12-10 on branch `m11-t4` (base 7745fa28). Newest at the bottom. The tracks' own notes are `t4-<id>.md` in this folder; the briefs are in `briefs/`.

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
"Stop all agents -- the limit is near." All 11 running agents were stopped with TaskStop (S1, S2, S3, C1, C2, H1a, H1b, H2, H3, H4, H5; they can be resumed with SendMessage by agent id, which comes from the session's agent list, not from any file). D1, E1, P1 and the Haiku collector had finished. The owner's main is untouched at 7745fa28; this branch (`m11-t4`) is 45 commits ahead, never pushed. The two containers my agents left (`seshatlas-m11-h5`, `seshatlas-m11-h1b`) were removed; the shared `seshatlas-pg-test` was left.

### Committed (on this branch)
S1 milestone (a2192eb3 migration, d4ffcecf adapter + write-path call sites + stand-ins deleted); C2 backup through the dump and `backup verify` (95a42a56, 6487c6ff, c9f576fe); C1 `--clean` (4c94360b); H1a SSL modes (e892307b) and the POSTGRES.md headings; H1b logger leak fix, leak tests, boot checks with the grant check, `mapPgError` SyntaxError (2c148b7c, f1f4a31d, b5503b27, 9b21b404); H2 room lock (ebd42df8, 2fceed0c), `OUTCOME_UNKNOWN` in core (30898897), `bootAccounts` under the lock (243f5046); H3 Storage route and block, purge wording (e419aa58, 3204e996); H5 purge lists and drift test (579c3e13); D1 differential smoke (4 commits); E1 CI jobs and the PostgreSQL Playwright smoke (5 commits); P1 SPEC/README proposal (2 commits); docs and the 16 smoke-script comments.
Known blemish: commit c9f576fe (C2's one-line lib.ts export) also swept C1's uncommitted lib.ts exports, which name files that were still untracked, so that commit does not typecheck on its own; the branch tip is whole once C1's files are committed.

### NOT committed (in the working tree of the clone, 19 modified and 14 untracked paths; backup: scratchpad/m11/wip/tier4-wip-tracked-2d60e961.patch and tier4-wip-untracked-2d60e961.tgz)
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

## Resumed 2026-12-11 (owner: "continue with the agents, but only resume 3 at a time just in case of limits")
Standing rule from here: never more than 3 agents running at once, and a new agent counts. Every track finished its build work (S1, S2, S3, C1, C2, H1a, H1b, H2, H3, H4, H5, D1, E1, P1); the branch is 111 commits ahead of 7745fa28, never pushed, the owner's main untouched.

### Independent reviews (Opus, read-only, notes in this folder)
- R1 search on PostgreSQL (review-t4-R1.md, a5fa8a1b): 1 blocker (a query that folds to nothing lists every card and tag), 3 should-fix (uncapped relevance candidates, "never repeats or skips" is false across an edit, a stale "DELETE is the erase"), 2 nits. P7 and P10 hold at every site. Assigned to S2 (it knows the code); the candidate cap is a call made without the owner: newest N = 2,000 after the filters, chosen by measurement (7.12 MB and a held root gate for one letter at 10,000 readings before it).
- R2 input rule and credentials (review-t4-R2.md, 02e91bc0): 0 blocker, 2 should-fix, 4 nits. Credentials are sound (no lockout, no identity collision, both backends). Should-fix: a list cursor that decodes to a NUL is a 500 on PostgreSQL (six decoders; refuse with the existing 400, do not clean); the entity-transfer zip import stores NUL on SQLite and answers 500 on PostgreSQL. Assigned to H4, except `readings/list.ts` (S2's file, S2 does it). H4 also checks the mirror import and the pack, glyph and diagram zips, fixing only what is a few lines at one choke point.
- R5 the purge rewrite: running. R3 (dbtool, CLI, backup) and R4 (locks, `OUTCOME_UNKNOWN`, boot, TLS, roles): not started yet; they start when a slot frees.

### Still owed to the owner (questions for the final report)
1. Four commits (all C2's) carried the work e-mail as author because a hook refused the environment identity in that agent's shell. Asked of the owner with a recommendation (land as is); the owner chose "Rewrite those four first" (2026-12-12). Done once with `git filter-branch --env-filter` on the unlanded branch in the scratch clone: author and committer e-mail of those four commits only, no tree changed (tree 01fb409f before and after), all 184 commit hashes changed, the citations in the docs updated from the map (`t4-hash-map.md`). The branch before the rewrite is kept in the clone as `m11-t4-before-rewrite`.
2. Mirror import: clean the text and count the repairs (my recommendation) or refuse the file.
3. CI actions are pinned @v4; E1 believes v7 is current (not verified). Owner's call.
4. PostgreSQL twins of the SQLite-only tests (S3 found 26 files in its paths; the entity-transfer merge test is the one that matters).
5. An owed purge rewrite is forgotten at a restart (H5); the boot grant sweep refuses a schema shared with another application (H1b; R4 weighs it).

### Review results and fixes (2026-12-11, continued)
- R1 fixes done by S2 (f9a4c9e0 empty needle, 32f0cb3a cap of the newest 2,000 matches counted after every filter, a56eea1e wording, 4bb415b3 and e2c31180 snippet never starts or ends inside a surrogate pair, d9d2f553 ADR-0150 decision 12). The cap counts readings, not bytes (2,000 x 100 KB would be 200 MB in one request): open, small, for the owner. The UI does not say that a broad relevance search covers the newest 2,000 only. The annotation re-index after commit (annotations/routes.ts) is pre-existing and not fixed.
- R2 fixes done by H4 (44c82ca3 cursors, 63449491 transfer zip, 48172861 MCP resource id, b10f2c6a drift test, ed2f5e7d mirror import, c4d80c54 packs, 1e4901cd glyph sets) and S2 (7fa8aecf, the readings cursor). Call made by the orchestrator: the importers clean silently (as every save does); counting the repairs would need a counter through about twenty parser call sites and is left to the owner. H4 edited `packs/packs.test.ts` unasked (the dispatcher cleans path parameters, so a NUL in a card id is the card): kept. `db/pg-codecs.test.ts` was the one other test the rule flipped on SQLite: edited by the orchestrator (35899f31: no escape on either backend through the route; the codec's own cases stay above).
- R5 fixes done by H5: B1 the check for older snapshots no longer skips sessions with no user name (b2106b12; the autovacuum ANALYZE proof ran on a naptime-1 container), B2 the dialog says when the rewrite waits or does not run (3f9f4a64), no retry chain for 57014 and 53100 (38814aa7), the drift test is a trigger on every table (989b204b, because statistics flush lazily), ADR-0157 says the cost is per instance and lists the mirror files (kept until the next export on both backends; account deletion removes its folder) and memory as not erased (245bcb69).
- R3 (move and backup): 3 blockers, 1 should-fix, 6 nits (review-t4-R3.md, f94f9f65). B1 `db migrate --via --resume` verifies the target against a stale dump; B2 a PostgreSQL source is not read in one snapshot; B3 help text and matrix. All given to C1 (resumed, still running).
- R4 (locks, boot, TLS, roles): running. V1 (the Docker smoke on PostgreSQL with roles, search, backup, purge, built from `git archive HEAD`, not the working tree): running.
- CI: the two PostgreSQL jobs now use the v7 majors of checkout, setup-node and upload-artifact (dfbb820d; the current releases were looked up 2026-12-11: checkout v7.0.1, setup-node v7.2.0, upload-artifact v7.0.2; their breaking changes since v4 are the Node 24 runtime and, for setup-node, automatic caching only for npm, none of which touches these jobs). The owner's two older jobs stay on v4.

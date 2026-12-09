# Task T2-A (Sonnet + advisor): instance and user settings, scheduler, OAuth connected apps

Read `T2-common.md` (same folder) first: the method, the rules and the output format bind you. This file is your task.
Model: Sonnet, with the `advisor` tool (at most three calls). Notes file: `docs/handoffs/m11-notes/t2-A.md`.

## You own (nobody else writes these)
`apps/server/src/settings/**`, `apps/server/src/jobs/**`, `apps/server/src/oauth/**`. Extend `oauth/m11-claims.test.ts` (it exists, Tier 1); add `settings/m11-claims.test.ts` and `jobs/m11-claims.test.ts`.
You may NOT edit `mcp/**` (`mcp/architecture.test.ts` P10 pins it), `mirror/**` (T2-E; `mirror/import.ts` also calls `saveInstance`, your fix in `settings/instance.ts` covers it).
Tier 1 already fixed refresh rotation and the client registration cap (151b98a): do not redo them.

## Flows, in priority order (spend your budget in this order; stop and report when it is used up)
Sources: `docs/handoffs/m11-notes/review-A.md` (F1 to F3 and N1), `stage3-Y.md` "Found, not fixed", backlog section 3 group A. Proof scripts (run with `corepack pnpm exec tsx <file>` from `apps/server`, they are scratch):
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/A-work/prove-saveinstance.mts`, `prove-settings-put-patch.mts`, `prove-scheduler-start.mts`.

1. **A F1 / H-H1-05 (MEDIUM): `saveInstance` loses a concurrent write and can undo "MCP off"** (`settings/instance.ts` ~45-62): it reads the whole row, merges the patch, and the conflict branch writes ALL columns (`set: next`) from that stale copy. Two saves in one tick lose one; an admin switching MCP off while another admin saves an unrelated key can leave MCP on.
   The reviewer's smallest fix (checked in scratch): write only what the caller named: keep `values: next` for the first insert and make the conflict branch `set: { ...given, updated_at: next.updated_at }` (`given` already drops `undefined`, `null` still clears). Verify it with a red test first (two saves in one tick; MCP-off against an unrelated save). Callers: `settings/instance-routes.ts`, `settings/routes.ts` PUT, `oauth/api.ts` (inside a tx), `mirror/import.ts`.
2. **A F2 / H-H1-06 (LOW to MEDIUM): PUT /api/settings and PATCH /api/settings/charts overwrite each other** (`settings/routes.ts` ~217-290): both write the whole `settings.data` document from a copy read earlier. A PUT that omits a group fills it from its stale read and erases a PATCH that landed meanwhile; the PATCH writes `{ ...r.data, charts }` from its own earlier read.
   Reviewer's fix: one `db.tx` from `row(req)` through the final `update(settings)` and `saveInstance` in the PUT, and from `row(req)` through the update in the PATCH (the validators between are synchronous; `instanceDoc`, `serverNow`, `soleAccount` are database-only). Alternative: a conditional `UPDATE ... WHERE updated_at = ?`.
   Do NOT chase a PUT that explicitly sends `charts` overwriting a PATCH: that is ordinary last-write-wins and was so before the conversion.
3. **OAuth connected apps, LOW (stage3-Y found them, did not fix them)**: H-H2-07..09 (connected-apps PATCH, revoke and DELETE use a stale `own` read outside the transaction: duplicate or late audit rows, 200 where serial order gives 404); H-H2-03 (`recordPermissionRequest` re-opens a granted request or a pending row for a revoked app);
   H-H2-04 (`recordScopeUse` hits a foreign key after an app delete: 500 for a call that ran); H-H2-05 (`exchangeCode`: an app deleted or swept between read and claim writes a spurious `oauth.code_reuse` row); H-H2-06 (authorize against an app delete or sweep: a foreign-key `DbError` answered 500 instead of the error page).
   Fix each one that is one conditional statement or one `db.tx` (the method in `stage3-Y.md` is the worked example: re-read inside the tx, claim with `WHERE` plus `changes`); for the rest write the reason and the proposed change in your notes. Keep reuse detection (RFC 9700) exactly as it is.
4. **A F3 (LOW): `Scheduler.start()` is not re-entrant and `stop()` during it is undone** (`jobs/scheduler.ts` ~62-68): a `starting` flag set at the top of `start()` (return when set or when `handle` is set), cleared by `stop()`, checked once more just before `arm()`. Not reachable in production today (`main.ts` awaits `start()` before registering the stop handler): small fix, with a test.
5. Not yours: N1 (root-handle helpers inside tx bodies: note only), A F4 (done in Tier 1), `mcp/**`, `mirror/**`.

## Pitfalls
- Anchors in `scripts/mutation-user-scope.mjs` for oauth (`oauth-request-holder`, `connected-apps-list`, `connected-app-own`, `permission-requests`): report if a line they match changes; do not edit the script.
- Settings documents are validated by synchronous validators: keep them outside any change of behaviour; the HTTP answers (400 problems, 200 documents) stay as serial order gives.
- Audit rows for oauth (grant, revoke, reuse) exactly once per effective action.

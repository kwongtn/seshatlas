# T2-A: instance and user settings, scheduler, OAuth connected apps (clone m11-t2, base bf1a190)

Fixer T2-A (Sonnet, advisor consulted once before the first edit). Method and rules: `briefs/T2-common.md`, task: `briefs/T2-A.md`.
Tests are in `settings/m11-claims.test.ts` (new), `oauth/m11-claims.test.ts` (extended), `jobs/m11-claims.test.ts` (new); the facade only,
no `sqlite-only` marker. PostgreSQL was not available: every "live on PostgreSQL" statement is reasoning from contract 4.4, not a run.

## A F1 / H-H1-05 `saveInstance` loses a concurrent write (MEDIUM)

R/W sequence before (`settings/instance.ts`): R `instanceDoc` (:51, the whole row), R `instanceTz` (:53), W upsert whose conflict branch
was `set: next` (:59, EVERY column from the copy read at :51), R `instanceDoc` (:61). Callers: `settings/instance-routes.ts` (PUT
/api/instance-settings, no tx), `settings/routes.ts` PUT /api/settings (no tx), `oauth/api.ts` PUT /api/mcp/enabled (inside `db.tx`),
`mirror/import.ts:852`.
Verdict: RACY. A save that commits between the read and the write is overwritten with the stale copy of every key the first save never
named; the security-relevant shape is "MCP off" undone by an unrelated save.
Tests (`settings/m11-claims.test.ts`, red on the unfixed code):
- `two admin saves of different keys in one tick keep both`: `expected null to be 5000000000` (the quota is gone, both calls answered 200).
- `"MCP off" is not undone by an unrelated save that read the document earlier` (`saveInstance` outside a tx next to `db.tx(saveInstance
  mcp_available:false)`): `expected true to be false`.
- `null still clears a key and an absent key is left alone`: red before, green after (the cleared quota or the MCP flag was written back).
- A route-level version (PUT /api/mcp/enabled against PUT /api/instance-settings, own server with the operator lock off) PASSED on the
  unfixed code: through HTTP the two pipelines never interleave inside `saveInstance` on SQLite, so it could not fail. Deleted, not kept as
  a test that proves nothing.
Fix (`settings/instance.ts:56-64`): the first insert still takes `values: next` (a row that does not exist yet needs every column), the
conflict branch is `set: { ...given, updated_at: next.updated_at }`, so only the keys the caller named (`null` still clears, `undefined`
was already dropped) and the stamp are written. The statement is atomic per column; two saves of different keys commute, two saves of the
same key are last-write-wins, which is what serial order gives. The read-back `instanceDoc` after the write is left as it is (a response body
may show a save that committed meanwhile; the equivalence rule covers statuses, codes, audit rows and state).
Green: `settings/` + `mcp/toggle.test.ts` + `mirror/{import,import-as,per-user}.test.ts`: 10 files, 75 tests passed.

## A F2 / H-H1-06 PUT /api/settings and PATCH /api/settings/charts overwrite each other (LOW to MEDIUM)

R/W sequence before (`settings/routes.ts`): PUT: R `row(req)` (:218), R `instanceDoc` (:221), sync validators (:226-245: `keepAbsentGroups`,
`checkActiveMethodPacks`, `checkActiveGuidePacks`, `checkChartStyles`, `checkChartDiagrams`, `chartChoiceProblems`, `changedChoices`),
R `serverNow` (:246, database only when `body.tz` is absent), W `update(settings) SET data = body` (:247), R `soleAccount` (:256),
W `saveInstance` (:258). PATCH: R `row(req)` (:275), sync `chartChoiceProblems` and `mergeCharts`, R `serverNow` (:280), W `update(settings)
SET data = { ...r.data, charts }` (:281). Both write the WHOLE `settings.data` from a copy read earlier; the PUT also fills the groups the
client left out (N12) from that copy.
Verdict: RACY, and the PATCH against another PATCH too (each writes `{ ...r.data, charts }`; not named by the reviewer).
Tests (`settings/m11-claims.test.ts`, three, all red on the unfixed code):
- `a rename and a chart option started in one tick both survive (the PUT first)` and `(the PATCH first)`: `expected [] to include
  'bazi.jie_boundary'` (statuses 200 and 200, the name kept, the chart choice gone), in both start orders.
- `two chart patches of different groups in one tick both survive`: `expected [ 'western.house_system' ] to deeply equal
  ArrayContaining{ 'bazi.jie_boundary', 'western.house_system' }`.
Fix (`settings/routes.ts`): each handler runs from `row(req)` through the final write in ONE `req.app.db.tx` (the PUT through `saveInstance`
too); the new write names `tx`, the helpers that take `req`/`app` (`row`, `instanceDoc`, `soleAccount`, `serverNow`, `saveInstance`) join the
transaction by async context (contract 4.1 rule 3). The validators are synchronous and the other awaits are statements, so no `TX_YIELDED`
under the strict suite. A thrown `AppError` (ADMIN_ONLY, VALIDATION_FAILED, 404) rolls back and comes out unchanged, so every HTTP answer is
the one serial order gives. The responses (`settingsView`, `chartsView`) are built after the commit from what the tx returned. A PUT that
explicitly sends `charts` over a PATCH stays last-write-wins (as before the conversion).
Green: `settings/` + `jobs/` + `auth/auth`, `annotations`, `review-n`, `context/{chart-options,chart-language,chart-style,kp-switch}`:
19 files, 180 tests passed.
Other writers of `settings.data` read: `auth/routes.ts:134` (setup) reads `prior` and writes inside one `tx`: not racy. `setFeed`
(`settings/routes.ts:49`) and `people/revoke.ts:18` write other columns (`ics_feed_id`, `updated_at`) and do not conflict.

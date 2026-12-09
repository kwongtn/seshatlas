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

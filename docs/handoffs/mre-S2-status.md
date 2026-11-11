# MRE S2 status: case tables and migration 0012

Done 2026-11-12. Commit scope: `feat(server): MRE case tables and migration 0012 (MRE.2 S2)`.

## What exists
- `apps/server/src/db/schema.ts`: appended section with `rectificationCases` and `rectificationCaseRevisions`, exactly the columns of contract section 5 (`json<T>()` columns typed from `rectify/types.ts`, `entity_id` is `ON DELETE SET NULL`, revisions are `ON DELETE CASCADE`, `updated_ms` carries the list order, unique `(case_id, revision)`).
- `apps/server/drizzle/0012_mre_cases.sql`: 2 `CREATE TABLE`, 4 indexes, no `ALTER`. `meta/0012_snapshot.json` and the `_journal.json` entry (prevId is the 0011 snapshot). Generated under the schema lock; the lock is released.
- `apps/server/src/db/rectify-tables.test.ts`: inserts a case and revisions, a duplicate revision number is refused, deleting the case cascades its revisions, deleting an entity sets `entity_id` null.

## Additive edits outside S2's paths (both are test-only)
- `apps/server/src/mcp/review-j.test.ts`: the migration-0006 rewind test lists an undo line for every later migration; two `DROP TABLE` lines for the 0012 tables added.
- `apps/server/src/auth/auth.test.ts`: the "every session route answers 401" sweep builds each path from a sample map; S1's routes need `key`, `revision` and `job`, so three samples were added. This was S1's miss (it broke once S1 landed); it is a separate commit.

## Checked
- Full `apps/server` vitest: 111 files passed, 1 skipped, 1820 tests passed (run after both fixes).
- Biome on every path above, server `tsc` (0 errors), `corepack pnpm portability`, `corepack pnpm guard`.
- Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree.

## Notes for later briefs
- Any new migration must add its undo lines to the list in `review-j.test.ts`, or that test fails.
- Any new route path parameter must get a sample in the `auth.test.ts` sweep.

## Contract changes needed
None.

## Open questions
None.

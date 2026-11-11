# MRE D1 status: case repository and CRUD (MRE.2)

Done 2026-11-12. ADR: `docs/adr/0103-mre-cases-storage-and-routes.md`. Commit scope `feat(server): MRE cases - repository, autosave, undo (MRE.2 D1)`.

## What exists
- `apps/server/src/rectify/store.ts`: `CaseRow`, `caseRow(db, id)`, `ownCase(req, id, { live? })` (async), `caseSummary(app, row)`, `caseView(app, row)` (sync mappers), `answerCount(answers)`, `staleOf(app, row)`,
  `validateAnswers(patch, pack)`, `writeRevision(app, tx, row, reason, extra?)` (sync, inside `app.db.transaction`), `ensureUpgradeRevision(app, tx, row)`, and the async `listCases`, `createCase`, `patchCase`, `undoAnswer`.
- `apps/server/src/rectify/cases.ts`: the 5 handlers (list, create, get, patch, answer undo), replacing S1's stub whole. `export casesHandlers` is unchanged.
- `apps/server/src/rectify/cases.test.ts`: 18 tests, real server and database; the pack is faked with two `vi.mock`s of `./pack.js` and `./pack-choice.js` (E6 owns the real ones).

## Checked
Biome on my paths, server `tsc`, `vitest run src/rectify src/db src/auth/auth.test.ts` (76 passed, `routes.test.ts` included: the stub check drops `cases.ts` by itself), `corepack pnpm portability` and `guard`. Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree.

## Deviations from the contract text (no change to `types.ts` or `api.ts`)
- **`writeRevision(app, tx, row, reason, extra?)`**: `app` comes first (the contract text had `(tx, row, reason, extra?)`), because `created_at` is `serverNow(app)` in the owner's zone and `tx` carries no clock. D2 and A2 must pass `app`.
- `ensureUpgradeRevision(app, tx, row)` persists the version fields itself and returns the updated row; it also drops `summary` and `input_hash`.
- The summary is also dropped when `ignored_answers`, `soft` or `max_charts` change (they enter `input_hash`); the contract listed the other five.
- `undo` does not run the upgrade rule (the contract says PATCH only).
- `choice` is checked against `options`; a `branches` value is not (its numbers are hour branches, not option ids; P1 allows `options` only on `sun_state`).

## Notes for later briefs
- D2: `ownCase(req, id)` without `live` reaches a trashed case (restore, purge); with `{ live: true }` it does not. Trash fields are `deleted_at` only (no `updated_ms` change is made here, set it yourself if a restore should reorder the list).
- A2: call `writeRevision(app, tx, row, 'adopt', { previous_birth })` inside your transaction with the CURRENT row; then update `status`.
- E6: when `loadQuestionPack` returns a pack, answer validation is live for create and patch; `currentPackHash` drives `stale: ['pack']` and the upgrade.
- A case over the byte cap refuses any edit that leaves it over, including a small one; the person must shrink it with a patch that ends under the cap.

## Contract changes needed
None.

## Open questions
None.

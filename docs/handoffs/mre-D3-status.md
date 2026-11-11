# MRE D3 status: MRE cases in the mirror and the backup (MRE.2)

Done 2026-11-12. ADR: `docs/adr/0104-mre-mirror-and-purge.md`. Commit scope `feat(server): MRE cases in the mirror and backup test (MRE.2 D3)`.

## What exists
- `apps/server/src/rectify/mirror.ts`: `renderCaseFiles(app, entityPaths)` (the `cases/*.md` text by mirror path), `parseCases(files, { purged, people })` (validate, report), `writeCases(tx, userId, cases)`, `CASE_SCHEMA`.
- Additive hooks (each re-read right before editing): `mirror/export.ts` (import + one `for` line in `render`), `mirror/import.ts` (import, read `cases/` after the entities check, `cases` in the "records but no user" test, a `cases` parameter of `writeRows`, `writeCases` after the entity snapshots, `cases` and `warnings` on `MirrorImportResult`).
- `apps/server/src/rectify/mirror.test.ts`: 7 tests, real servers and databases (A exports, empty B imports, B exports: the whole tree is identical, cases included).

## Checked
Biome on my four paths, server `tsc`, `vitest run src/mirror src/rectify src/backup src/entities/purge.test.ts` (126 passed, the old mirror and import suites untouched and green), `corepack pnpm guard` and `portability`. Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree.

## Behaviour worth knowing
- Written: front matter, notes, answers with history, every saved version (with `previous_birth`), trashed cases with `deleted_at`. NOT written: `summary`, windows. `input_hash` is written and imported as it was, so an imported case has `input_hash` set and `summary` null (`stale` shows `no_summary`).
- The answers block is a fenced YAML map (SPEC 14.3 says "list"); text with `<!-`, a fence or `---` survives (`escapeText` on every region).
- A person missing from the mirror: `entity_id` becomes null and `MirrorImportResult.warnings` gets `case <shortid>: ...` (short id only, no title). A bad file, a tombstoned case (`rectification_case` in `index.yaml`) and a version newer than the case's `revision` are `MirrorError` naming the file.
- Backup: no code; the test restores a backup into a fresh data directory and compares both tables (the cache travels there).
- `counts` of `index.yaml` and `MirrorExportResult` have no `cases` key (frozen core type, nobody reads it).

## Deviations from the contract text
None in `types.ts` or `api.ts`. The brief said "unknown entity_id becomes null with a report line": the report is `MirrorImportResult.warnings` (new field).

## Notes for later briefs
- E6: an imported case has the recorded pack ref and hash as written; `stale: ['pack']` is computed on read, so nothing to do. The derive-level check `inputHash(imported) === inputHash(original)` works from the answers and settings.
- D2: purge must write the tombstone with `record_type: 'rectification_case'` (the import refuses a stale file by that key; the mirror already exports every tombstone row).
- CLI owner: `packages/cli/src/data.ts` could print `r.cases` and `r.warnings` (one line, not mine).

## Contract changes needed
None.

## Open questions
None.

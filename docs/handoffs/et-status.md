# ET status index (Entity transfer)

Index only, written 2026-11-24 by the ET.4 documentation agent. **Read first:** the contract `docs/handoffs/et-contracts.md` (binding, with the two later changes named in the ADR), the decision record `docs/adr/0117-et-entity-transfer-decisions.md`, the owner questions in `docs/OPEN-QUESTIONS.md` section "ET (Entity transfer)" (ET-1 to ET-11), the zh-CN wording for the owner in `docs/WORDING-REVIEW.md` (section "ET (Entity transfer): ET.3") and the review in `docs/security-review.md` section "ET Entity transfer" (ET4-1 to ET4-8). `SPEC.md`, `README.md` and `schemas/` were NOT edited, so SPEC's mirror and export sections do not mention the transfer zip. The old subject-access export is unchanged. The owner's five answers of 2026-11-23 are in the ADR.

## What it does
Moves ONE "People and things" entry, with the readings it is in and their photos, from one instance or account to another, in either direction, into an existing journal. At export the person chooses, for each connected entry, to bring it along or to replace it with a named placeholder. At import the person sees a dry run, then chooses per entry: create, create with a new id, merge into one of their own, or skip.

## Routes (all access `own`: the owner's own file action, never an MCP tool)
| Route | What |
|---|---|
| `GET /api/entities/:id/transfer/related` | the entries connected to this one, the counts of readings and photos, and `sessions_excluded` |
| `POST /api/entities/:id/transfer/export` | the zip; headers `content-disposition`, `no-store`, `x-seshatlas-scrub-skipped` (a count) |
| `POST /api/entity-transfer/import` | multipart: `file`, `options` (JSON text), `dry_run` (default `"true"`; writing needs `"false"`) |

## Where the code lives
- Core: `packages/core/src/domain/transfer.ts` (manifest, limits, export request), `transfer-import.ts` (options, report, issue codes), `packages/core/src/packs/zip.ts` (`readZipEntries`, the generic reader behind `readPackZip`).
- Server: `apps/server/src/entities/transfer/` (`related`, `export`, `placeholders`, `ids`, `zip-read`, `plan`, `merge`, `commit`, `slot`, `routes`, `import-routes`), the shared prose walkers in `apps/server/src/entities/scrub.ts` (the entity purge uses the same ones), the mirror import's row writers (`mirror/import.ts`, now exported), the upload's photo pipeline (`attachments/image.ts`, now shared with the importer), `http/dispatch.ts` (`MULTIPART_LIMIT`, `BODY_SLOT`), the route specs in `packages/core/src/api/routes.ts`.
- Web: `apps/web/src/lib/entities/EntityTransferExportDialog.svelte`, `EntityTransferImportDialog.svelte`, `EntityTransferImportCard.svelte`, `TransferIssueList.svelte`; the Export button on the entry page and the Import button of People and things; strings in the `entities` i18n area; `sw-shared.ts` never caches `transfer/related`.
- E2E: `e2e/tests/et-transfer.spec.ts`.

## Slices
| Slice | Scope | Commits |
|---|---|---|
| ET.1 export | related set, placeholders with derived ids, the shared scrub, the zip, the leak test, the two route specs, cross-user recipes | a0ac99a, 489f367, f95fa16 |
| ET.2 import | generic zip reader, mirror row writers made functions, options and report types, plan (dry run), merge, commit, `ALREADY_IMPORTED`, counts in "what left the system", cross-account tests | 5d4d556, eb4ea14, c3e74a3, 27150ab, 40d7ca4, 3257718 |
| ET.3 web and e2e | export dialog, import dialog and cards, issue list, e2e spec, wording notes | e4055f1, 5dc2c54, 6e053bc |
| Review and its fixes | independent adversarial review of the server half, eight findings (ET4-1 to ET4-8): limits, one instance-wide slot, P10, consent refusal, client sessions, photo pipeline, file lock and timing, `horizon.relative` | 16a239b, 16e5193, 29f053a, 08aea3a |
| ET.4 docs | ADR-0117, this file, OPEN-QUESTIONS ET-1 to ET-11, the review section, IMPLEMENTATION row, TRYING-IT-OUT how-to, DEPLOY note | 7bbd18e (ADR and this file), d2887ce, 934aa3f, 5414397, f6d4d5a, 3c0df77 |

## What proves it
Counts below are read from the test files, not from a run made for this document.
- **Server tests** in `apps/server/src/entities/transfer/*.test.ts`: about 120 cases in 11 files. The ones to read first:
  - `export.test.ts` "LEAK TEST": a fixture where one entry has a name, an alias and a pseudonym spread over many fields (the fixture lists them), including a reading where it was only an EARLIER querent; with it as a placeholder, no byte of the unzipped zip holds its name, alias, pseudonym or id; the control, same fixture with it brought along, does hold them.
  - `import-xuser.test.ts`: an id, a story, a consent record, a reading and every row under it held by ANOTHER account are never overwritten and never attached to; one child id is enough to trigger the new ids; `merge into` another account's entry answers like an unknown id; `prefer: theirs` with a story id of another entry adds a story and leaves the other alone; a photo file two accounts hold survives the purge of one.
  - `import.test.ts`: the dry run writes no row, no search entry, no file; importing a file into the account it came from changes nothing but the audit line; the slot (see below); the stub of a placeholder.
  - `import-hardening.test.ts`: P10, consent refusal, sessions, photos, file cleanup after a failed commit, the nesting cap, the event-loop turn.
  - `zip-read.test.ts`, `merge.test.ts`, `import-merge.test.ts`, `import-again.test.ts`, `left-system.test.ts`, `ids.test.ts`, `placeholders.test.ts`.
- **Cross-user matrix:** the three routes have recipes in `apps/server/src/test/cross-user/recipes-transfer.ts` and `recipes-transfer-import.ts`; the matrix fails without one.
- **`corepack pnpm mutation:user-scope`:** 16 of 16 mutations caught on the final tree (log of 01:54 on 2026-11-24, after `08aea3a`; baseline 405 tests green). All 16 are the MU-era mutations. None mutates transfer code, so this shows that nothing in ET weakened the existing scope checks. The ET scope proof is the matrix recipes and `import-xuser.test.ts`.
- **The slot** (`import.test.ts`): holding the slot by hand, a second import from either of two accounts answers 409 `IMPORT_BUSY` before its body is read (a body declared at 400 MiB gets the busy answer, not 413), a dry run included, and the slot is freed after a refused file, an oversized body, a bad form and a failed commit. Two real uploads racing each other were not run.
- **Web:** component tests for both dialogs and the issue list (24 cases), and the e2e spec: export with one brought and one placeholder entry, import into the same account and read the check (merges for existing ids, a created stub), switch a decision, import, open the imported entry, and the refusal of a subject-access zip; an axe scan of the open check.
- **`corepack pnpm check`:** result pending (orchestrator). The last finished full run (01:40 to 01:46) had one failure: a timing bound in `zip-read.test.ts` ("refuses by the declared sizes before inflating"), which was changed afterwards (bound now 1500 ms). The final run was still going when this was written. Do not read this file as "green".

## Defaults now in force
Readings and photos travel with the entry (`include_readings` turns them off). A related entry with no choice becomes a placeholder named with its pseudonym. Dry run is the default of the route. Id free: create and keep it; id is this account's: merge into itself and keep mine; id held by another account: new id, silently; id purged here: new id and a warning. A merge keeps mine where both have a value. A grant of consent is reset, a refusal is kept. Agent text is pending. Client sessions stay behind. Photos are re-encoded. One import at a time on the instance. No new environment variable.

## Where the build departs from the contract
All in `docs/adr/0117-et-entity-transfer-decisions.md`. Short list: placeholder ids use `app.secret` (3.2); the import slot is instance-wide (4.1); a consent refusal is kept (4.4); photos are re-encoded and get new hashes (4.5, 4.8); agent text arrives pending (4.5); client sessions never travel (new); text caps 1 MiB and 16 MiB, nesting 32 (4.1); `exported_at` makes two real exports differ (section 2).

## Not covered
- WebKit and Firefox (the full e2e ran in Chromium only, if at all; whether the whole Chromium suite is green after the review fixes is not recorded here), a real phone, a screen reader (the export and import dialogs, the live region of the check), the zh-CN and zh-TW strings by eye (they are in WORDING-REVIEW).
- A Docker image rebuilt and booted with these routes (AGENTS.md asks for it after adding built-in assets; this slice adds none, but nobody booted the image with it).
- Two real instances: an entry exported on one and imported on the other, with two different `SESHATLAS_FIELD_KEY` values. The tests run both ends in one process, or one account against another.
- The memory peak of a 256 MiB import (unverified; the review measured the CPU and memory of the old limits, and those numbers are scratch notes, not in the repo).
- Two real uploads racing; a photo of the maximum size; a transfer of a client with Professional on across two instances in a browser.
- Anything with CLI commands or MCP: not built.

## Open (owner)
ET-1 to ET-11 in OPEN-QUESTIONS. The ones that change behaviour: ET-1 (a merge is not remembered), ET-3 (agent text arrives pending), ET-4 (a refusal is kept, which narrows the owner's answer 5), ET-5 (client sessions do not travel), ET-8 (the purge gaps, older than ET).

## Hand-off
To M10: ET-8 (widen the purge scrub) and the memory peak of the import. To the MM plan: the sequencing note in MM-15 says MM.3c and MM.7 wait for the entity-transfer work; it has landed.

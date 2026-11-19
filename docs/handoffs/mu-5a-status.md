# MU.5a status: per-user mirror, per-user jobs, `import mirror --as`, "Download my data"

Written 2026-11-19 by the MU.5a writer. Contract: `docs/handoffs/mu-contracts.md` sections 3.9, 3.10, 3.14, 5, 7.3; decisions: [ADR-0116](../adr/0116-mu-multi-user-decisions.md). MU.5b (purge, account deletion, quota, `seshatctl users`, web account section, DEPLOY.md) works beside this slice; nothing of its paths is touched.

## What exists

### Per-user mirror (`apps/server/src/mirror/export.ts`)
- `renderMirror(app, userId, exportedAt)` (was `render`) reads **every** table by user id: reading and entity children through their parent (an inner join to the owner, because children carry no `user_id`), context snapshots through the owning reading or entity, tombstones by the new `tombstones.user_id`, audit events by user, cases and their revisions by user, settings, tags, overlays, prompts, annotations, consent texts and pseudonym counters by user. The packs list is the registry as before. `renderJournal(app, userId, ...)` and `entityDocs(app, userId, ...)` take the account (the old calls with none are gone).
- **One account: the layout is unchanged** (`mirror/` is the mirror). On an instance with exactly one account the rows that belong to no account (a backup's audit line, a tombstone written before accounts existed) stay in that person's mirror, as they always did; from the second account on they are in nobody's.
- **From the second account on: `mirror/<username>/`**, each folder written by the same swap code (`.<name>.tmp-<id>` and `.<name>.old-<id>` siblings, directory mode 0700). The folder is `mirrorFolderOf(account)`: the username as a file name (`[a-z0-9._-]`, a leading dot written `%2E` so a folder never hides; an account with no username gets its id). Once person folders exist the layout stays (a deleted account does not turn it back and strand the others). `mirrorTargets(app, root)` (inside the export queue) decides the layout and returns `{ userId, dir }` for every active account; a disabled account keeps its folder as it was and is not written again.
- **Migration of the one-account layout**: the first time a second account is seen, the mirror at the top of `mirror/` is **renamed whole** into its owner's folder (the owner is the user id in its `settings.yaml`), so no file is left at the top; the owner's folder is then replaced by its own export like every other. A flat mirror whose owner no longer exists is removed. A crash between the two renames leaves a `.mirror.old-<id>` sibling (the same limit the swap code always had: nothing sweeps temp directories, because another process may own them).
- `exportMirror(app, dir, { userId })` writes one account's mirror to `dir` (default: the only account; with several and no `userId` it refuses, "There is more than one account: say whose mirror to write"). `seshatctl export mirror --user <username>` is that call. The `mirror.export` audit row and the file stamps use `userNow(app, userId)`. The log line carries the user id, not the path (the path holds the username).

### Per-user jobs (`jobs/run.ts`, `jobs/routes.ts`)
- `runMirror(app, trigger, slot?, forUser?)`: `mirrorTargets`, then one `exportMirror` per active account. A failure writes **that account's** `mirror.failed` row (the folder name, which is the username, is replaced by `<user>` in the record and in the log) and does not stop the others; the first error is rethrown at the end (the scheduler swallows it, `POST /api/mirror/export` answers a bare 500 INTERNAL, so one person's error text never reaches the administrator). The answer of the manual route is the caller's own result. The instance slot zone is still `instance_settings.default_tz` (scheduler untouched); each person's rows use `userNow`.
- `lastRun(app, 'mirror', userId)` and `backupStatus(app, userId)`: the Settings mirror line is the asking admin's own. The scheduler's slot lookup stays instance-wide (annotated: it reads a slot number only).
- Retention: verified, no change needed. `retentionOf(app, userId)` reads that person's clients, their `purge_after_months` and their zone; `retention-per-user.test.ts` proves it with two accounts in two zones.

### `import mirror --as <username>` (`mirror/import.ts`, `packages/cli/src/data.ts`)
- `importMirror(app, dir, { as })` into a database that already has accounts: a NEW account, `member`, `active`, **no passphrase**, every id as in the file. The plain import (no `as`) still demands an empty database. Refused before anything is copied: an invalid or taken username, the mirror's user id already in the database, no room under `SESHATLAS_MAX_USERS` (default 1, so the operator raises it for the command), an empty database ("import without --as").
- Id collisions with another account's rows are caught at insert (`UNIQUE constraint failed: <table>.id`): the error names the table (the kind of record) and never the content; the transaction rolls back and the copied attachment files are removed.
- A hand-edited mirror is refused before any write when a child row names a record of another account (an interpretation, prediction, follow-up or revision of another reading, a photo whose owner another account holds).
- Nothing of the others changes: the instance settings are not written, a pack that is already installed stays as it is (a different checksum is refused, a new one is installed and its source and date restored), only audit rows carrying the mirror's own user id are written, tombstones get the new account as owner.
- **How the new account gets in** (the CLI prints it): an administrator issues a reset link on the People screen (MU.2, `POST /api/people/:id/reset-link`; proved in `import-as.test.ts`), or the operator does the same from `seshatctl users` (MU.5b).
- `freshSnapshots` now gets the importing person's stamp (MU.3's note).

### "Download my data" (`me/export.ts`, `packages/core/src/api/routes-me.ts`, `views/me.ts`)
- `GET /api/me/export`, `access: 'own'`, cookie session only (a bearer token never reaches a `session` route), `cache-control: no-store`, `content-disposition: attachment`. A zip of the account's mirror text files plus its photos (`attachments/`) and thumbnails (`thumbs/`), **not the packs** (they are the instance's; so the zip is the person's data, not a restorable mirror: the operator's `seshatctl export mirror --user` is). Built in memory one file at a time with fflate's streaming `Zip` (text deflated, photos stored), never written to disk.
- Cap: `ME_EXPORT_MAX_BYTES` = 512 MiB of photos and thumbnails (`packages/core/src/api/views/me.ts`). Over it: **413 `EXPORT_TOO_LARGE`** (new, `errors.ts`; the web already has its text from MU.5b). **How a person gets a bigger one: the operator runs `seshatctl users export <username> <dir>`** (no cap, any account, a disabled one too; it refuses an existing directory).
- One at a time per account: a second request while one runs answers **429 `RATE_LIMITED`**; another account is not blocked. Audited as `account.export` with counts only (`readings`, `entities`, `attachments`, `thumbnails`, `bytes`); the operator's export writes the same row with actor `system`.

### The M0-3 fix
`entityDocs(app, userId)` only reads that account's entities, so the per-entity export (`entities/export.ts`) names its files from the one account. The subject export already scoped its own list; it now passes the account to `renderJournal`. Regression: `entities/export-names.test.ts` (account B owns ten "Alex Tan" and ten "Sam Lee" created first; A's per-entity and subject zips are identical, entry by entry, to the same journal on an instance with no B). It fails against the old all-accounts behaviour (checked by re-introducing it).

## Files
Server: `apps/server/src/mirror/{export,import,routes}.ts`, `mirror/testing.ts` (new), `mirror/per-user.test.ts`, `mirror/import-as.test.ts`; `jobs/{run,routes}.ts`, `jobs/instance-jobs.test.ts` (the old "mirror refuses a second account" tests became per-person ones), `jobs/retention-per-user.test.ts`; `me/export.ts`, `me/export.test.ts`, `me/export-cap.test.ts`; `rectify/mirror.ts` (`renderCaseFiles(app, userId, ...)`, outside the brief's list but it is the case half of the mirror), `entities/export.ts`, `entities/export-names.test.ts`, `professional/subject-export.ts`, `lib.ts` (`exportAccountToDir`, `accountByUsername`, `resolveAccount`).
Core: `packages/core/src/api/routes-me.ts`, `views/me.ts` (new), the spread in `routes.ts`, `index.ts`, `errors.ts` (`EXPORT_TOO_LARGE`), `access.test.ts` (one line).
CLI: `packages/cli/src/data.ts`, `data.test.ts`.
Matrix: `test/cross-user/recipes-me-export.ts` (new) with a two-line import in `recipes.ts`, `canaries.test.ts` (the mirror known hole is gone: three accounts, each folder holds none of the others' canaries or ids, each holds its own; the download of A holds nothing of B; the download is in `outputs()` too), `scripts/mutation-user-scope.mjs` (two mutations added).

## Proof
Run on the shared working tree (it holds MU.5b's work in progress), not on `HEAD` alone.
- Focused vitest over mirror, jobs, me, entities, professional, rectify, settings, context, annotations, guides, readings, packs, cross-user (matrix, canaries, MCP, OAuth, admin attacker), cli, core and scripts: 5089 tests passed; the failures seen along the way were all MU.5b's (`DELETE /api/me` without a recipe in the matrix, `people/purge.ts` flagged by the guard), and both were gone from later runs of `corepack pnpm check`.
- `corepack pnpm check` today stops at Biome, on three formatting diffs in MU.5b's files (`routes-people.ts`, `views/people.ts`, the `DISK_LOW` line of `errors.ts`); everything before it is green: schemas, P1 guard, `check-user-scope` (282 statements, 0 flagged; the `// scope: single-user assumption, MU.5` annotations of the mirror, jobs, case mirror and import are gone, replaced by real filters), portability. Server, CLI and core typecheck clean. Biome clean on my paths. The vitest half of `check` was run by hand (above).
- Guard note: `files.set(...)` on a Map reads as a drizzle `.set()` to the user-scope guard and hides everything inside it, so the two YAML files are built into a variable first.
- Mutation proof: `corepack pnpm mutation:user-scope` stops at its own baseline while the matrix has a red row of MU.5b's; the two mutations added here (the reading and the attachment filter of the mirror) were each run by hand with the mutation config and are caught by the three-accounts canary test (and by "Download my data", which renders the same files). None of the original eight anchors is in a file this slice edited.
- Review fix (commit after `e261cf6`): a failure while the layout changes (`mirrorTargets` throws) writes the same text to every active account, so that text now has every account's folder name replaced by `<user>` (`jobs/mirror-layout-failure.test.ts`), and an unreadable `settings.yaml` in the old top-level mirror no longer fails the migration for everybody (the owner is then unknown and the old tree is replaced).

## Deviations
- The brief's list of changed `jobs/**` and `mirror/**` files plus `rectify/mirror.ts` (case rows) and `lib.ts` (CLI entry points).
- The one-account mirror keeps instance rows (audit lines with no account, tombstones with no owner); the brief said "that user's rows only". Byte-identical output of the one-account layout is the contract's first acceptance test, and the old file held them. With the existing mirror tests green unchanged, that is the golden test; there is no stored golden file (ids are random).
- `Download my data` leaves the packs out (see above).
- The folder of a person is the username, and `mirror/<username>/` appears in that person's own `mirror.export` audit row (`details.path`); the logs hold the id only.

## For other slices and the orchestrator
- **`seshatctl users`**: `users export` is registered in `data.ts` with `cli.commands.find(c => c.name() === 'users') ?? cli.command('users')`; MU.5b's `users.ts` does the same, so the order of the two registrations does not matter.
- MU.5b's account deletion should remove `mirror/<mirrorFolderOf(account)>` (exported from `mirror/export.ts`), and the whole `mirror/` content of a one-account layout when the last other account goes (the flat layout stays flat only while no person folders exist).
- `corepack pnpm mutation:user-scope` needs the matrix baseline green: it stops today on `DELETE /api/me` (recipe missing, MU.5b).
- Shared files committed by hunk (index written from `HEAD` plus my edit only): `packages/core/src/api/{routes,index,access.test}.ts`, `errors.ts`, `test/cross-user/recipes.ts`. MU.5b's own hunks in them are left in the working tree.

## Risks
- A crash between the two renames of the layout migration, or inside a swap, leaves a dot directory next to the folders (no sweeper, on purpose: another process may own it).
- Every person's mirror holds its own copy of the pack files (as the one-account mirror always did): disk use grows with accounts.
- `import --as` installs packs the mirror carries that are new here; if a later step fails they stay (as with the plain import).
- The download holds one zip in memory (text deflated, photos stored): up to the 512 MiB cap plus the text.

## Owner questions
None blocking. For the owner to confirm: the 512 MiB cap, and that the download leaves the packs out.

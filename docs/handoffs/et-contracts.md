# ET: entity transfer (contract)

Status: contract, 2026-11-24. Built in slices ET.1 (export), ET.2 (import), ET.3 (web and e2e), ET.4 (review, docs, ADR-0117).
Read first: `AGENTS.md`, `docs/AGENT-RULES.md`, `docs/handoffs/mu-contracts.md` (user scoping), the facts in the scratchpad notes
`c1`..`c4` if your brief points at them. `SPEC.md`, `README.md` and `schemas/` are NOT touched.

## 1. What the owner asked for (2026-11-23, verbatim decisions)
Move ONE "People and things" entry (not a whole account) from one instance or account to another, in either direction, and
restore it into an existing journal. The owner's answers to the design questions:
1. **Ids.** The exported ids are kept by default. At import the person may instead point an incoming entry at an EXISTING entry
   of theirs, and the two are then **merged**. The person selects the entry; the app **warns accordingly with a dry run** (a
   "dummy test": a full plan that writes nothing).
2. **Same entry on both sides.** The person decides, per entry (skip, merge, import as new).
3. **At export** the person decides, for every other entry connected to the exported one, whether to **bring it along** or to
   **replace it with a placeholder whose name they define**.
4. (Not answered; the default stands.) Readings and photos travel with the entry; one switch `include_readings` turns them off.
5. **Consent** is reset: the history comes along, the status starts as "not recorded".
Not built: CLI commands (the API and the web cover it), MCP exposure (an entity transfer is never a tool: P7).

## 2. The zip (`seshatlas/entity-transfer/v1`), made by `POST .../transfer/export`
```
transfer.yaml                      TransferManifest (packages/core/src/domain/transfer.ts)
entities/<entity-id>.md            the mirror's entity file (parseEntityFile / renderEntityFile format): root, brought, placeholders
readings/<reading-id>.md           the mirror's reading file (parseReadingFile / renderReadingFile format), live readings only
attachments/<xx>/<sha256>.<ext>    the photos of those readings, as in the mirror
```
- File names never contain a name or a question: they are ids only (the mirror's `<date>-<slug>` names leak text).
- Only live readings where the root is querent, reader or mentioned (`readingIdsOf`), and only live stories. Trashed rows,
  audit events, export records (what was sent to an LLM), context snapshots, cases, reports and **revision history** are NOT
  carried. `interpretation.export_record_id` is written as null. Derived charts and snapshots are recomputed by the importer.
  Why no revisions: a revision snapshot holds an EARLIER querent and old text, so a person who is no longer in the reading
  would still be named (and pass the placeholder scrub); the imported reading starts from its current state, and its
  `revision` counter is kept as written unless an invariant needs it changed (ET.2 checks). Say so in the report to the owner.
- Deterministic: a fixed mtime and sorted entries, so the same data gives the same bytes (as `exportEntity` does today).
- `GET /api/entities/:id/export` (the old subject-access zip, no `transfer.yaml`) stays exactly as it is. The importer refuses
  a zip without `transfer.yaml` with a clear message ("export again with Export for another instance").

## 3. Export (ET.1)
Routes (access `own`, no `access` field; see section 7):
- `GET  /api/entities/:id/transfer/related` -> `TransferRelated`: the entries connected to this one: outgoing link targets, plus
  the querent, reader and mentioned entries of the readings that would travel. Never the root itself. Trashed ones are listed
  with `trashed: true`. Also the counts of readings and attachments. Works for a trashed root (the old export does).
- `POST /api/entities/:id/transfer/export`, body `TransferExportRequest` -> the zip. Normal CSRF (it is a POST). Headers:
  `content-type: application/zip`, `content-disposition: attachment; filename="seshatlas-transfer-<shortid>.zip"`, `cache-control:
  no-store`, `x-content-type-options: nosniff`, and `x-seshatlas-scrub-skipped: <n>` (a count, section 3.3).
- A choice may name only an id that `related` lists (else 422 `REFERENCE_INVALID`, code `ENTITY_UNKNOWN`: no oracle). A related
  entry without a choice is a placeholder named with its pseudonym. Placeholder names must differ from each other and from the
  folded name, aliases and pseudonym of the root and of every brought entry (else 422 `PLACEHOLDER_NAME_TAKEN`).
- `include_readings: false`: no readings, no attachments; only the link targets are related.
- Audit: `entity.transfer_export`, actor user, target the root, details counts only (`entities`, `brought`, `placeholders`,
  `readings`, `attachments`, `bytes`, `sha256`). Never a name, a text or a placeholder name.

### 3.1 Brought entry (`role: bring`)
Its whole mirror entity file: fields, aliases, live stories, consent history, `client` (as stored: `client.contact` stays the
`enc:v1:` ciphertext, never decrypted into a file). Its links are kept only when the target is in the zip. Its own readings
are NOT added (only the root's readings travel). `derived_charts` are not written.

### 3.2 Placeholder (`role: placeholder`) for a related entry R named N
A stub entity file: `type` = R's type, `name` = N, nothing else (no aliases, summary, birth, client, consent, stories, links,
pseudonym). Its id is `placeholderId(rootId, R.id)`: an HMAC-SHA256 of the two ids under the instance's existing purge key
(`placeholderFor`, `entities/purge.ts:69`, same key and same hashing style), shaped as a valid UUID (set the version and
variant bits so `Id` accepts it). Deterministic per instance, reveals nothing of R's id, so a second export of the same data
gives the same stub id and a re-import finds it.
Everything that named R in the exported records is rewritten to the stub:
- root links to R -> to the stub (`relation` and `note` are scrubbed of R's name, aliases and pseudonym -> N);
- reading `querent`, `reader`, `mentions` ids -> the stub id (the readings stay coherent: a person is still the querent);
- `entity_ids` in any carried record, revision snapshots of querent -> the stub id;
- text: R's name, aliases and pseudonym become N wherever prose is carried: the fields `entities/purge.ts` already scans for a
  purge (question, context_notes, question_category, cast.note, session.client_visible_summary, booking_ref, placement notes,
  revision snapshots, interpretation body and trailer, predictions, follow-ups, attachment captions) PLUS what purge misses and
  an export must not: `location.name`, `tags`, `interpretation.author.name`, and the root's own and brought entries'
  `summary`, `relationship`, `stories`, `client.intake_notes`, `client.referral_source`, consent notes, link `relation`.
  Reuse `textScrubber` (`entities/scrub.ts:33`) and `nameReplacer` (`packages/core/src/redaction/names.ts:143`): `@Name` mode
  and plain mode, the case rule of owner decision 20, a term shared with another entry is skipped and COUNTED. That count is
  `x-seshatlas-scrub-skipped`. Share the field walker with purge instead of copying it (extract a function; purge's tests stay green).
- The stub must not appear under R's name anywhere: file names, `transfer.yaml`, wikilinks (links use the id form), the zip's
  directory names.
The export dialog must say honestly that a placeholder is not anonymisation (section 6).
**Leak test (required, ET.1):** build a fixture where R has a distinctive name, an alias and a pseudonym that occur in many
fields (every field the list above names, plus a reading where R was only an EARLIER querent, visible in a revision snapshot);
export with R as a placeholder; assert that NO byte of the unzipped zip (every entry, decoded) contains R's name, alias,
pseudonym or id, and that the same fixture with R brought along does contain them. Before writing the walker, grep the carried
record schemas for EVERY field that can hold an entity id (`session`, `cast`, `exports[].entity_ids`, placements, trailer
blocks) and list the result in your report; the byte scan above is the safety net, not the design.

### 3.3 Limits of the scrub (documented, honest)
Only names and aliases the app knows are replaced. A different spelling, a nickname that is not an alias, a name inside an
image caption in a photo, or a name of an entry that is not related to the root, stays. The header count says how many known
terms were skipped because another entry shares them.

## 4. Import (ET.2)
One route: `POST /api/entity-transfer/import` (the literal segment `entity-transfer` avoids the `:id` route clash), multipart
with `file` (the zip), `options` (JSON text of `TransferImportOptions`, default `{}`) and `dry_run` ("true" or "false"; the
default is **true**, writing needs an explicit "false"). Answer: `TransferImportReport` (both modes). Types live in
`packages/core/src/domain/transfer-import.ts` (ET.2 writes them; ET.3 reads them). Multipart limit entry in
`MULTIPART_LIMIT` (`http/dispatch.ts:22`): 256 MiB plus the fields. JSON-in-multipart is parsed with the schema; unknown
keys are refused (strict).

### 4.1 Reading the zip safely (it is untrusted)
- Reuse the checks of `readPackZip` (`packages/core/src/packs/zip.ts:135`, `357-400`): CRC-32, declared sizes, overlaps, no
  encryption, no Zip64, no symlinks, the ratio cap. Extract that into a generic reader (additive; the pack tests stay green)
  and give it the `TRANSFER_LIMITS` of `domain/transfer.ts`.
- Allowed paths, exactly: `transfer.yaml`, `entities/<uuid>.md`, `readings/<uuid>.md`, `attachments/<2 hex>/<64 hex>.<ext>`
  (`ext` `^[a-z0-9]{1,8}$`). Anything else, a duplicate, a path with `..`, a backslash, an absolute path or a different case:
  refuse the whole file (422 `TRANSFER_INVALID`, a generic message, never echoing the path). The manifest must list exactly
  the entity and reading files present.
- Every record is validated with the mirror's schemas (`Entity`, `ReadingFile`, the block schemas); attachment files by their
  sha256, as the mirror import does. Parse errors name the file by id, never by content.
- One import at a time per account (a second gets 409 `IMPORT_BUSY`), like the `/api/me/export` limiter pattern
  (`me/export.ts:132-148`). A dry run counts as an import.

### 4.2 Options and decisions
`TransferImportOptions = { decisions: Record<incomingEntityId, Decision>, readings: 'import' | 'skip' }`.
`Decision`: `create {name?}` (keep the id when free, else a new one), `create_new_id {name?}`, `merge {into: entityId,
prefer: 'mine'|'theirs'}`, `skip`. `name` renames the new entry at import (section 4.4, `NAME_IS_PSEUDONYM`). `into` must be an entity of THIS account (`ownEntity`: a foreign or unknown id is the same 404/422 as nothing).
**Defaults when no decision is sent** (these are what the dry run shows first):
- the incoming id is not held by anything -> `create` (id kept);
- the incoming id is one of THIS account's entries -> `merge into` itself, `prefer: 'mine'` (non-destructive);
- the incoming id is held by another account -> `create` with a new id, **silently**: the report must not tell the two cases apart
  (no existence oracle for another account's id); the report never says whether an id was kept;
- the incoming id has a tombstone in this account (purged here) -> `create_new_id` with the warning `PURGED_HERE`;
- a placeholder stub -> same rules as above (its id is synthetic, so a fresh import creates it and a re-import merges into it).
Per incoming entry the report also lists **candidates**: this account's live entries with the same folded name or alias (id,
name, type), so the person can switch to `merge into`.

### 4.3 What a merge does (target T, incoming I)
Non-destructive and additive; `prefer` only decides conflicts.
- Refused (blocking issue, nothing written) when T is trashed (`TARGET_TRASHED`) or `type` differs (`TYPE_MISMATCH`).
- Scalars `relationship, summary, gender, birth, privacy_class`: `mine`: take I's value only when T's is empty; `theirs`: take
  I's when I's is non-empty. `name`: same rule; whichever name loses is added to T's aliases. `type` never changes.
  **A `role: placeholder` stub contributes nothing but the mapping** (its references point at T): never its name, never an alias.
  (The default placeholder name is the source's pseudonym, "Person A"; making it an alias of T would collide with the entry
  that is pseudonymised "Person A" here and break redaction, P7.)
  `birth` -> `birth_lunar` recomputed as the mirror import does. `pseudonym`, `is_client`, `client`, `consent` and consent history
  are NEVER changed by a merge (a client flag cannot arrive through a merge: `CLIENT_NOT_MERGED` if I is a client and T is not).
- Aliases: union (cap 50; `ALIASES_TRUNCATED`); an incoming alias equal to the folded pseudonym of another entry here is dropped
  (`NAME_IS_PSEUDONYM`, a warning). Stories: story ids are global, so match ONLY among T's own stories (`entity_id = T.id`):
  an incoming story id that is one of T's -> `theirs` overwrites date, text, tags, `mine` keeps; an id held by ANY other entry
  (this account's or another's) or absent -> a story with a NEW id is added, never an overwrite. Links: union by
  `(target, relation)` after the targets are remapped; the note by `prefer`.
- The `reindexEntity` runs after. `updated_at` becomes now only when something changed.

### 4.4 What a create does
New entity row in this account: id kept when free (else `newId()`); fields from I; `pseudonym` ALWAYS freshly allocated
(`allocatePseudonym`, `entities/store.ts:313`; the incoming one is ignored: the counters differ per instance); `created_at`
and `updated_at` kept from the file; `deleted_at` null; `birth_lunar` recomputed; `entities.consent` = **null** ("not recorded").
Consent history rows are carried with new ids when the id is taken, value, note and date kept; a row whose cited consent-text
version or hash is not found in this account loses only the citation fields. The warning `CONSENT_RESET` is shown.
Aliases, live stories (story ids are global: one held by anything gets a new id), links (remapped; a link whose target is skipped or
absent is dropped and counted `LINKS_DROPPED`). **Name against pseudonyms:** read `store.ts:360-377` first; if the incoming name
or an alias, folded, equals the pseudonym of another entry in this account (the default placeholder name "Person A" will),
that is the blocking issue `NAME_IS_PSEUDONYM` until the person gives the entry another name: `create` and `create_new_id` take
an optional `name` override for that (and for any rename at import), validated like a create's name.
`client`: only while this account's Professional setting is on (else `is_client` false, `client` null, `privacy_class`
`private`, warning `CLIENT_NOT_IMPORTED`). `client.contact` ciphertext is kept only when this instance's `SESHATLAS_FIELD_KEY`
can decrypt it; otherwise the contact alone is dropped with `CONTACT_NOT_IMPORTED` (never stored undecryptable, never
plain-written). Store the ciphertext raw (do not run it through the create path: it would be encrypted twice).
Never create an `is_client` entry by the normal path's rules being bypassed: keep what `createEntity` demands of a client.
Derived charts are recomputed (`verifiedEntitySnapshots`, as `importMirror` does).

### 4.5 Readings
Only when `readings: 'import'` (default). Per reading, in the zip order:
- if the reading id OR any of its child ids (placements, interpretations, predictions, follow-ups, attachments) is held by THIS
  account, or the reading id has a tombstone here -> the reading is **already here**: not imported, counted in `already_here`.
  Readings are never merged.
- else, if any of those ids is held by anything else (another account of this instance: the move between two profiles on one
  instance is a main use), give the WHOLE reading subtree new ids (`newId`): the reading, placements, interpretations,
  predictions, follow-ups, attachment rows, and repoint every cross-reference (`reading_id` of each child, attachment
  `owner_id` to a reading or interpretation, an interpretation id cited by a prediction or follow-up, and so on: list them from
  the schemas and test each). The entity ids inside are remapped by the entity map anyway. A free id and a foreign-held id
  therefore both come out "imported": there is no existence oracle. Never overwrite or attach to another account's row.
- if its querent or reader entry resolves to `skip` -> not imported, counted `unresolved`. A mentioned entry that resolves to
  `skip` -> the mention is dropped, counted `MENTIONS_DROPPED`.
- else: the reading row with the importing account's `user_id`, ids kept, querent/reader/mentions remapped through the final
  entity map (merges point at T), `reading_mentions` rows, tags (created when missing), placements (orientation re-derived),
  interpretations (**status carried as it is: an agent's `pending` text stays `pending`, P10**), predictions,
  follow-ups, attachment rows and files (verified by hash, copied content-addressed, **counted against the account's quota**,
  `attachments/files.ts:84-93`), snapshots recomputed (`freshSnapshots`), `reindexReading`. A reading whose pinned deck or spread
  pack is not installed here is imported with the pin as written (the mirror does the same) and the warning `PACK_MISSING`.
- A reading file that names an entity neither in the zip nor already resolved: the whole zip is refused (`TRANSFER_INVALID`).

### 4.6 Plan, then commit (the dry run)
`plan(app, userId, zip, options)` is pure: it reads, validates and decides, returns the report, and writes **nothing** (no row,
no file, no counter, no audit). `commit` runs `plan` again on the same bytes (state may have changed), refuses when the plan has
a blocking issue (422 `TRANSFER_BLOCKED`, with the report), copies the files, then writes everything in ONE transaction with the
other writes of the mirror import's order (entities, then links, then readings and their rows), removes the copied files if the
transaction fails, and writes the audit row `entity.transfer_import` (counts only). The dry run is audited nowhere.
Required test: row counts of every table and the file tree are identical before and after a dry run.

### 4.7 The report (`TransferImportReport`)
`{ dry_run, blocking, entities: [{ id, role, name, type, action, merge_into?: {id,name}, prefer?, candidates: [...],
diffs: [{field, mine, theirs}], counts: {stories_added, aliases_added, links_added, links_dropped}, issues: [{code, params?}] }],
readings: {in_zip, to_import, already_here, unresolved}, attachments: {count, bytes}, issues: [...] }`.
- `diffs` carry the two values for the scalar fields that differ (each cut to 200 characters), never client notes or contact.
- `issue.code` is a stable machine code; the web renders localised copy. Codes (extend as needed, each with en and zh-CN):
  `ID_EXISTS_HERE, NAME_MATCH_OTHER, NAME_IS_PSEUDONYM (blocking until renamed), TYPE_MISMATCH, TARGET_TRASHED, PURGED_HERE, PLACEHOLDER_STUB, CONSENT_RESET, CLIENT_NOT_MERGED,
  CLIENT_NOT_IMPORTED, CONTACT_NOT_IMPORTED, ALIASES_TRUNCATED, LINKS_DROPPED, MENTIONS_DROPPED, PACK_MISSING, QUOTA_EXCEEDED
  (blocking), TARGET_UNKNOWN (blocking)`.
- Never log or audit a name, text or placeholder name. Errors name files by id.

### 4.8 Shared files and purge (verify, then test)
Fix 4.5 makes a same-instance import reuse content-addressed attachment files. Before relying on "an existing file is the same
file", ET.2 reads the account purge and attachment purge code and confirms they count references before deleting a file; a test
imports a photo into a second account, purges the first account (or its reading), and asserts the second account's photo file
still exists and serves. If purge does not count references, that is a finding: report it, do not paper over it.
Required cross-user tests (ET.2): (a) a story id, a consent-record id, a reading id and a child id each held by another account
are never overwritten and never attached to; (b) `merge into` another account's entry is the same answer as an unknown id;
(c) `prefer: theirs` with a story id belonging to another entry of the same account adds a new story and leaves that story alone.

## 5. Product and security rules for this slice
P1/P2: nothing here draws or writes interpretation text. P10: imported interpretations keep their status and author; nothing
becomes accepted by importing. P7: a transfer is the owner's own file action, never an MCP tool, never reachable by an app token
(`access` stays `own`), and the old LLM-consent gate is not involved; consent is reset on create. MU: every read and write is
scoped by `userId`; by-id writes carry a `// scope:` line; a foreign id is indistinguishable from an unknown one; the cross-user
matrix has a recipe for every new route and `corepack pnpm mutation:user-scope` stays green. Portability: only the Drizzle
builder, text ids, no `json_extract`, no new table (this slice adds none). `no-randomness` guard: ids come from `newId`.

## 6. Web (ET.3, after ET.1 and ET.2 are committed)
- **Export dialog** (`EntityTransferExportDialog.svelte`, a native `Dialog`, pattern of `EntityPurgeDialog`) on the entry page,
  beside the existing Export link (which stays and is labelled as the subject-access file). It loads `.../transfer/related`,
  lists each connected entry with a choice "Bring along" or "Replace with a placeholder" and a name field that starts as the
  entry's pseudonym; a checkbox "Include readings and photos"; an honest note: a placeholder replaces the names the app knows,
  not every way someone could be recognised; a stronger warning when a client is brought along. Download with `postChartFile`'s
  pattern (POST returning a file); after the download show the skipped-term count from the header when it is above 0.
- **Import dialog** (`EntityTransferImportDialog.svelte`) opened by an "Import" button in the toolbar of
  `apps/web/src/routes/entities/+page.svelte`. Steps: choose a zip -> automatic dry run -> the report: one card per incoming
  entry with its default action, a select (Create / Merge into... / Skip), for a merge an entry picker (search over this
  account's entries via the existing list route) and "when they differ keep mine / take theirs", the candidate suggestions, the
  diffs, every issue in plain words; totals for readings and photos; "Check again" re-runs the dry run with the choices;
  "Import" is disabled while the report is `blocking` and runs the commit; the result screen links to the root entry.
  Never shows a toast with a name. States: busy, error (the problem code), empty.
- All strings in `en` and `zh-CN` (area `entities`), then `corepack pnpm i18n:zh-tw`. Accessible: labels, focus after each
  step, a live region for the report, keyboard complete, no colour-only status. The device-storage namespacing and the service
  worker rules are unchanged (the upload is a POST; nothing is cached).
- e2e: one spec: export with one brought and one placeholder entry, then import the file into the same account and check the
  report (merges for existing ids, a created stub), then switch a decision and import; also the error for a non-transfer zip.

## 7. Checklist per new route (from the collectors)
Spec key in `packages/core/src/api/routes.ts` (omit `access`, never write `'own'`); `EXPECTED` in `access.test.ts`; a recipe in
`apps/server/src/test/cross-user/recipes-<area>.ts` (the matrix test fails without one); error codes in `errors.ts` with
`error.<CODE>` in `apps/web/src/lib/i18n/{en,zh-CN}/common.ts`; handler map spread in `app.ts`; `MULTIPART_LIMIT` for the
upload; `path.test.ts` clash rule; `corepack pnpm check`; `corepack pnpm mutation:user-scope`.

## 8. Work split and file ownership
- **ET.1 export** owns `apps/server/src/entities/transfer/{related,export,placeholders,routes}.ts` and tests; the two export
  route specs; it commits its shared-file hunks (routes.ts, errors.ts, access.test.ts, app.ts, recipes) as soon as they are green.
- **ET.2 import** owns `apps/server/src/entities/transfer/{zip-read,plan,commit,merge}.ts` and tests,
  `packages/core/src/domain/transfer-import.ts`, the generic zip reader, `recipes-transfer-import.ts`. It builds in its own files
  first and edits the shared files LAST, when `git diff -- <file>` shows no hunk that is not its own; if ET.1 still holds
  uncommitted hunks there it waits (sleep 60, retry, up to 30 minutes), never commits another agent's hunk.
- Open question for the owner (do not build silently): a merge decision is not remembered, so the next import of a fresh export
  of the same entry proposes `create` again. Remembering needs a new `user_id` mapping table with its own cross-user recipe.
  List it as OPEN-QUESTIONS ET-1 in ET.4. Revision history not travelling (section 2) is ET-2.
- **ET.3 web and e2e**, **ET.4 review, docs, ADR-0117**: later; the briefs follow once ET.1 and ET.2 are committed.
- Everyone: Biome only on own paths; `corepack pnpm check` green for the area; commit with explicit paths as the owner
  (AGENT-RULES "Commit as you go"); no push; final report under 300 words.

# MU.0b status: the `addUser()` harness and the cross-user matrix

Written 2026-11-19 by the MU.0b writer. Contract: `docs/handoffs/mu-contracts.md` (sections 1, 2, 3.1, 3.2, 5, 6 "MU.0b"); plan:
`docs/ideas/multi-user.md` 5.1. Only test code was written (plus one root script line and two files in `scripts/`); no non-test source
was changed. Every hole below is REPORTED, not fixed.

## Findings first: holes exploitable by an ordinary second account (slice `hole`, for MU.0a)

All 11 are one class: **an existence oracle**. A foreign id answers the same status (404) as an unknown id but a different problem
`detail`, so a second account can tell a real id of another account from an unknown one. Nothing leaks and nothing changes; the contract
rule (section 3.2 and 4: "a foreign id is always the same 404 as an unknown id") is broken. Ids are UUIDv7, so the practical risk is
low, and the fix is one line per helper (look the row up with the owner in the same statement, answer one detail).

| Route keys | Cause |
|---|---|
| `PATCH` and `DELETE /api/interpretations/:id`, `POST /api/interpretations/:id/restore`, `POST /api/interpretations/:id/predictions`, `PATCH /api/predictions/:id`, `PATCH` and `DELETE /api/followups/:id`, `POST /api/followups/:id/restore` (8) | `apps/server/src/llm/records.ts`: `ownInterpretation`, `ownPrediction`, `ownFollowUp` call `liveReadingOf()`. A foreign id gets "Reading not found", an unknown id "Interpretation not found" (or "Prediction", "Follow-up"). |
| `PATCH` and `DELETE /api/stories/:id`, `POST /api/stories/:id/restore` (3) | `apps/server/src/entities/routes.ts`: `ownStory` finds the story by id alone, then `liveRow()` answers "Entity not found" for a foreign story and "Story not found" for an unknown id. |

These show in the matrix as `KNOWN_HOLES` entries with `slice: 'hole'`, kind `status`. When MU.0a fixes a helper the matrix goes
red on the entry ("now passes: remove the entry"); delete it then.

No other 'hole' was found: every other id route, list, search, stats, bundle, export, history, audit, retention, feed, MCP tool,
resource and prompt holds against a second account, including the body-carried ids (mentions, querent, links, `interpretation_ids`,
`text_version`, `export_record_id`, `prediction_id`, a case's `entity_id`, history filters naming the other account's person).

## What exists

| Path | What |
|---|---|
| `apps/server/src/test/harness.ts` | `server.addUser({ name?, passphrase?, tz? })`: inserts `users`, `settings` (as `createUser` writes them) and `sessions` rows (as `startSession`) and returns a `TestClient` logged in as that account (`client.userId`). Throws before `setup()`. `server.addSession(userId)` adds another session row. The 74 existing files are unchanged. |
| `apps/server/src/test/harness.test.ts` | Two clients see two different `GET /api/session` users; B cannot read, nor patch, A's reading by id (same answer as an unknown id). |
| `cross-user/seed.ts` | `seedUser(server, client, userId, 'A' or 'B')`: one of everything (reading, trashed, client and session readings, accepted, manual, trashed and pending interpretations, predictions, follow-ups, tag, annotation, overlay, prompt block and template, entities incl. a client with M9 fields and consent, consent texts, story, link, mention, photo, trashed photo, context snapshot, export record, saved filter, report, rectification case with a revision, a personal token, an OAuth app with grant and token, an undecided request, a pending client, a permission request, a second session, an audit row, an ICS feed) and 70 plus canaries `CANARY_<table>_<field>_<A or B>`; tokens and the ICS token are canaries too. Returns the id map. A and B differ where an attack needs it (A has consent text version 2, two pending interpretations and two permission requests, its own calendar days, other photo bytes). |
| `cross-user/engine.ts`, `run.ts`, `testing.ts` | The `Recipe` type and the phases run for every recipe (below). `testing.ts` holds the raw-SQL helpers (table digest, SAVEPOINT) so that the portability guard accepts them. |
| `cross-user/recipes-*.ts` | One recipe per route key, per area (`readings`, `professional`, `entities`, `rectify`, `settings`, `mcp`), each with its `holes`. `recipes.ts` merges them and refuses a key in two files. |
| `cross-user/matrix.test.ts` | Generated from `routes` (all route files). A route without a recipe FAILS naming the key: "no cross-user recipe for GET /api/x: write how to attack it". |
| `cross-user/mcp-matrix.test.ts` | The same over the 16 MCP tools (`Record<ToolName, McpRecipe>`: a new tool does not compile and fails at run time), the 4 resource templates and the prompts. |
| `cross-user/oauth-matrix.test.ts` | 7 scenarios over the connected-app routes and the OAuth endpoints, written for the correct multi-user behaviour. |
| `cross-user/canaries.test.ts` | The non-API leaks (below). |
| `scripts/mutation-user-scope.mjs`, `scripts/vitest.mutation.config.mjs`, root script `mutation:user-scope` | The mutation proof (below). Not part of `pnpm check`. |

## Proof

`corepack pnpm check` is green on the final tree: 517 test files passed and 1 skipped (518), 8731 tests passed and 4 skipped (baseline
before MU.0: 509 files, 8494 tests; the rest is MU.0a's tests and the 5 files of this slice). `corepack pnpm guard`, `portability` and
`node scripts/check-user-scope.mjs` are green. The mutation config is not a vitest project config (it is not named `vitest.config.*`),
so the `scripts` project of the root config still runs its tests.

## How to run

```
corepack pnpm exec vitest run apps/server/src/test/cross-user --testTimeout=20000   # about 6 s: 213 tests (+3 in test/harness.test.ts)
XU_ONLY='^(GET|PATCH) /api/readings' corepack pnpm exec vitest run apps/server/src/test/cross-user/matrix.test.ts   # a regex on the route key
corepack pnpm mutation:user-scope [id-part]                                       # about 70 s
```

## What the matrix checks (per route key)

Both accounts are seeded with the same shape on one shared server. For each recipe, every phase runs inside a SAVEPOINT that is
rolled back (and the cookie jar restored), so an attack that works leaves nothing behind:

1. **anonymous** (no cookie): must be `401 UNAUTHENTICATED`.
2. **control**: the owner A sends the same request with its own ids. `same-404-as-unknown`: A must not get 404. `no-canary`: A's
   answer must hold one of A's canaries. Otherwise the check below could pass for any text (kind `vacuous`).
3. **baseline** (`same-404-as-unknown`): B sends the attack with unknown ids of the same shape; it must be a refusal (404, or 422
   `REFERENCE_INVALID` for a body id), never a validation error.
4. **attack**: B sends it with A's ids. Same status and problem body as the baseline (ids made comparable); no canary of A and no id
   of A in the answer or its headers (ids the request itself carried are not a leak); no 5xx; the whole database identical afterwards
   (a table digest; `new-rows-ok` or `foreign-only` for the few routes where B legitimately writes its own rows).
   Body-carried ids: the path holds B's OWN parent and only the body holds A's id, so the body check is the one reached.

Recipes: `same-404-as-unknown` 85, `no-canary` 66, `exempt:<reason>` 10. The exempt ones: 4 public (`GET /api/session`, `POST /api/setup`,
`POST /api/login`, `GET /api/about`), the feed (`GET /api/feeds/checkins.ics`, covered by `canaries.test.ts`) and the 5 `access: 'admin'`
routes (`POST /api/packs/import`, `GET /api/backups`, `POST /api/backups/run`, `POST /api/mirror/export`, `PUT /api/mcp/enabled`: "instance
route until MU.1"; MU.1 turns them into role runs with `addUser({ role })`). The matrix FORCES `exempt:` for `public`, `feed` and `admin`
routes (`accessOf` from core) and for nothing else. `shared` routes (7) run as `no-canary` with no owner control.

Self-checks (`matrix.test.ts`): with the attacker rigged to send A's own cookie, the engine reports `leak`+`status` on a read by id,
`leak` on a list and `mutated`+`status` on a write.

## KNOWN_HOLES by slice

A hole entry says which failure kinds the recipe is expected to fail with (`leak`, `status`, `mutated`, `not-refused`) and, where the
recipe has several attacks, which attack index. The test fails if the recipe passes (remove the entry) or fails differently (a seed bug,
a 500, a worse leak).

| Slice | Entries | What |
|---|---|---|
| `hole` | 11 | The existence oracles above. |
| MU.4 | 8 in the HTTP matrix | `GET /api/mcp/status` (`pending_clients` counts every client), `GET /api/connected-apps` (lists every client), `GET`, `PATCH`, `POST .../revoke`, `DELETE /api/connected-apps/:id` (`own()` treats a null-owner client as everyone's; attack 3 only, the two approved apps are refused already), `GET /api/oauth/requests/:id` and `POST .../decision` (`oauth_requests` has no owner: B reads and denies A's request) |
| MU.4 | 5 in `oauth-matrix.test.ts` | 1b (pending client), 2 (open request), 3 (B authorising A's approved client: `approveRequest` rewrites user_id, scopes, redaction, `can_see_clients`; kinds leak, mutated, not-refused), 5 (consequence of 3: A's OAuth token gets 403), 6 (the list and counts) |
| MU.5 | 1 in `canaries.test.ts` | The mirror export of two accounts: `render()` throws "More than one user" (and reads whole tables). |
| MU.1, MU.2, MU.3 | 0 | Nothing shows today. `POST /api/session/passphrase` is attacked with each account's own `current`: B gets `401 AUTH_FAILED` because `currentUser()` checks the first account's hash (MU.1); nothing leaks or changes, so it is a functional gap, recorded in the recipe (`status: 401`; it becomes 200 when MU.1 lands). `MCP_HOLES` is empty: every MCP tool, resource and prompt holds today. |

## Non-API leaks (`canaries.test.ts`)

Both accounts also carry the same tag, the same person's name and the same wording, so a missing user filter would pull the other
account's rows in. For A and for B (and each output must hold a canary of its own): bundles (full, minimal, continue, history by tag,
by entity, by text and the default; profiles `none` and `pseudonymize`), history and full exports and the export list, the per-entity
export zip and the M9 subject-access zip (unzipped and scanned), the ICS feed, `get_context_bundle` (with the history toggle),
`search_readings` and `list_entities` over MCP. All hold. The mirror: a one-account instance puts its canaries in the mirror (control);
the two-account export is the MU.5 known hole. `seshatctl export mirror` is `exportMirror` from `@seshatlas/server/lib`, the same call.
Not covered: the backup (instance-wide and operator-only by design: one tarball of the whole database), `seshatctl mcp token`
(it has no `--user` until MU.4; it always uses `currentUser()`), `seshatctl import mirror` (empty database only until MU.5).

## Mutation proof (`corepack pnpm mutation:user-scope`)

Mechanism: a vite plugin (`scripts/vitest.mutation.config.mjs`) rewrites ONE statement of one source file in memory while vite loads
it (`XU_MUTATE_FILE`, `XU_MUTATE_FIND`, `XU_MUTATE_REPLACE`); nothing on disk changes and no copy of the repo is made. The script
runs the baseline first (must be green), then each mutation: the anchor must match exactly once (else "STALE ANCHOR", the run
fails), the exit code must be non-zero, and the route it names must be among the failing tests. Result of the last full run on the final tree (one `corepack pnpm mutation:user-scope`, 2026-11-19): baseline green
(213 tests) and **8 of 8 mutations caught on the named route**: the reading list filter (`GET /api/readings`, 12 failing tests),
`ownEntity` (`GET /api/entities/:id`, 19), `ownAttachment` (`GET /api/attachments/:id`, 4), the pending-queue lookup
(`POST /api/interpretations/:id/accept`, 2), the permission-request list (`GET /api/permission-requests`, 5), `own()` of the connected
apps (`GET /api/connected-apps/:id`, 5), the MCP reading lookup (`tool get_reading`, 7) and the session list (`GET /api/sessions`, 2).
Deviation: the brief names "oauth clients list"; `GET /api/connected-apps` has no user filter to remove (that IS the MU.4 hole), so the
permission-request list, `own()` and the session list were sampled instead. The anchors are source text: when MU.1 to MU.5 move these
statements the script says "STALE ANCHOR" and the anchor must be updated (it never passes silently). The vitest module cache is off in
that config (`fsModuleCache: false`): with it on, a cached mutated module was served to the next run.

## Hand-off to MU.1 (the first slice to break this harness)

`addUser()` inserts `users` rows directly. When migration `0014_mu_accounts` adds `username`, `role` and `status` (NOT NULL or with
defaults), the insert in `apps/server/src/test/harness.ts` must be extended (`addUser({ username, role })`, a `member` by default) or
every file that seeds a second account (the whole `cross-user/` folder and the 17 hand-made inserts) breaks at seed time. The same
change turns the 5 `admin` exemptions in `recipes-settings.ts` (4) and `recipes-mcp.ts` (1) into role runs: B as a
member must be refused with `ADMIN_ONLY`, and the "instance route until MU.1" recipes become `refused:403`. `POST /api/session/passphrase`
(`recipes-settings.ts`, `status: 401`) and `seed.ts` (the second session of A is a real `POST /api/login`, B's is inserted) assume that
login checks the first account only: both change with username login. The mutation anchors (`scripts/mutation-user-scope.mjs`) are
source text: update them when a slice moves a statement.

## Not covered, and limits

- `purge` of an entity, a case or a reading cannot run to success inside a SAVEPOINT (`wal_checkpoint(TRUNCATE)` answers 500 there),
  so those recipes send a wrong confirmation: the ownership check is reached, the destructive step is not. MU.5 reuses that purge.
- No derive job exists in the seed: `GET` and `DELETE /api/rectify/cases/:id/derive/:job` have no owner control (`control: 'none'`, noted).
- Controls weakened with a note (nothing readable to leak, or a date the engine cannot prove visible): `GET /api/calendar` (checked
  with `needles`: the days only A has), `/api/context`, the two learn routes, `POST /api/consent-texts` (a version counter), the shared
  routes. `POST /api/readings/:id/bundle-preview` attacks the history filters, not the path id (the path check is the one of `exports`).
- A KNOWN_HOLE can only say "fails with these kinds (on these attacks)": a leak that gets worse inside the same kinds on the same
  attack is not seen. The mutation script covers the stores above against that.
- Time zones, throttle, per-user jobs and the browser (contract section 2) are other slices' tests.
- Roles do not exist: no member/admin run. The admin routes are exempt until MU.1; `addUser()` has no `role` yet.
- The two accounts share one process, one clock and the Argon cost of the test harness; nothing here measures timing.

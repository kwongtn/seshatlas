# MU.3 status: per-user settings and packs, per-user time zones, device storage and cache clearing

Written 2026-11-19 by the MU.3 writer. Contract: `docs/handoffs/mu-contracts.md` sections 3.7, 3.8, 3.12, 3.13 (plan T15, T16); decisions: [ADR-0116](../adr/0116-mu-multi-user-decisions.md). Commits: `271d467` (the session names the account id), the server commit (pack replace guard, per-user zones) and `8583005` (web). The web half was written by a forked helper of the same writer; the e2e proof is `e2e/tests/mu3-two-users.spec.ts`.

## What exists

### Server
- **Replace guard** (`packs/install.ts`, `pinnedByReadings`). With `on_conflict: 'replace'` and a person's import (not the boot-time refresh of a built-in), a pack whose id@version already exists with DIFFERENT content is refused `409 PACK_CONFLICT` when any reading of any account pins that ref: `readings.deck_ref`, `spread_ref`, `method_pack` or `placements.deck_override`. Trashed readings count (they can come back). The reason names the ref and tells the admin to import a new version or choose rename; it never says how many readings or whose (P7). `rename` and a replace of a pack nothing pins are unchanged. Identical content never reaches the guard: it was and stays `409 PACK_ALREADY_INSTALLED` (the existing contract of the importer; nothing is replaced, so I did not turn it into a 201). The route was already `access: 'admin'`: `auth/roles.test.ts` (generated from the route table) and the new test show a member gets `403 ADMIN_ONLY` with a valid zip and nothing is installed.
- **`userNow(app, userId)`** (`time.ts`): now in that person's settings zone; a null or unknown id gets the instance zone (`userTz` already falls back). One settings read per call.
- **Per-user stamps.** The store-level `serverNow(app)` sites that have a person in scope now use `userNow`: entities (create, patch), annotations, rectify cases (revision, create, patch, undo; the `checkQuotas` day, so the quota day and the audit rows of the day are in the same zone), the rectify summary cache, jobs (`jobs/audit.ts` and the retention rows of `jobs/run.ts`), the v1 mirror's `exported_at` and its audit row (zone of the one account), MCP (the disclosure export record, `add_interpretation`, `get_astro_context`), OAuth (`recordAudit`, `approved_at`, `last_used_at`, local-token rows), and the context snapshots (`freshSnapshots(..., now)` and `ensureSnapshots(..., now)` take the stamp; readings, bundles, charts and the context routes pass the person's). 
- **Still the instance zone, on purpose:** `packs/install.ts` (`installed_at` and the pack audit row, `user_id` null: an instance record), `oauth/clients.ts` (an anonymous registration has no person until the first approval), the backup rows (`user_id` null), and the readings, which keep `serverNow(app, draft.tz)` (the reading's own zone, as before).
- **`GET /api/session`** carries `user.id` (additive, optional in core).

### Web (details in the commit)
- **`storage.ts`**: personal keys live under `seshatlas:u:<user id>:` (drafts, `recent:*` including `rectify-screen`, `offline:warmed`, `llm:recent`, the rectify sort, and the raw `seshatlas.charts.*` keys, which become `charts.*` inside the namespace). `theme` and `last-user` stay device-wide. `bindUser(id)` records `last-user`; keys from before MU.3 move under the first account only when no `last-user` was ever recorded, otherwise they are dropped.
- **`offline.ts`**: `clearOfflineData({drafts:true})` removes every personal key of every account (the old `removePrefix` left `llm:recent` and the charts keys behind); without `drafts` it clears `offline:` and `recent:` so an expired session still keeps the drafts. `enterAccount(id)` runs in `session.adopt` BEFORE the session is shown: when the id differs from `last-user` it clears the keys and sends `clear-session-caches` to the worker and waits for the worker's acknowledgement on a message port (the worker answers after it deleted both caches; the wait is capped at 2 s so a stuck worker cannot block a sign-in), then records the id.
- **Settings split**: a member sees no Mirror, Backups and nightly-schedule sections (nor their index entries) and no Pack import; `ErrorState` shows `ADMIN_ONLY` as a calm "Only an administrator can do this" state. `isAdmin()` counts a session with no role as an administrator. The instance MCP toggle is MU.4's screen and was not touched here.
- **Tests**: `storage.test.ts`, `offline.test.ts` (including the order: the clear is awaited before the next request, and the one-person upgrade path), `session-switch.svelte.test.ts`, `sw-shared.test.ts` (the worker's CLEAR path acknowledges after the caches are gone), `members.svelte.test.ts`. e2e: `mu3-two-users.spec.ts` with `e2e/harness/mu.ts` and `mu-add-user.mjs` (inserts a second account and a session straight into the database, because MU.2's invite flow did not exist when the spec was written).

## Proof
Full `corepack pnpm check` on the tree (other writers' uncommitted MU.2 work included): everything before vitest passed (schemas, randomness and P1 guards, `check-user-scope` 266 statements and 0 flagged, portability, Biome, `i18n:zh-tw --check`, every typecheck); vitest 548 files, 9226 tests passed, 4 skipped, **1 failed: `packages/core/src/rectify/estimate/reference.test.ts` (a timing bar of the estimator, 16 of 20 inside the range under four agents' load); it passes alone** (3 of 3). The two-user Playwright spec passed twice in Chromium, run one after the other (`--repeat-each=2 --workers=1`); with two parallel workers on the shared e2e server one repeat hit `ECONNRESET` on an API call during a heavily loaded run and passed on the rerun (a transport flake, not an assertion). Firefox and WebKit not run.

## Server tests added
`packs/replace-guard.test.ts` (8; five fail without the guard: deck pin through the real route, `spread_ref`, `method_pack`, `deck_override`, a trashed reading; plus the member 403, rename, identical content, unpinned replace), `user-zones.test.ts` (two accounts in Los Angeles and Kolkata, neither the instance's Kuala Lumpur, do the same things at the same instant; every `created_at`, `updated_at` and `deleted_at` of every table with a `user_id` is read back: reading, entity, attachment, export record, audit (route, job and OAuth helper), consent text, report, rectify case, annotation, trash; fails with `userNow` pointed at the instance), `auth/session-user-id.test.ts`, `packages/core/.../session.test.ts`.

## Existing tests that changed
Three tests replaced a pack that readings pin, which is exactly what the guard now refuses for a person's import: `packs/packs.test.ts` (P3 re-derive), `readings/method-packs.test.ts` (rebuild of the search text, two steps). They now assert the refusal and then reach the re-derive and reindex paths the way the app does (a newer build refreshing its own built-in pack: the row is marked `builtin` and installed with `source: 'builtin'`). The behaviour tested is unchanged; only the way into it is.

## Deviations and gaps
- Identical content on `replace` stays `PACK_ALREADY_INSTALLED` (409), not a 201 (see above).
- Rectification cases pin their question pack in a JSON column; they are not in the guard (the brief lists readings). A replace of the active rectification pack is still allowed. Per-pack personal layers (annotations, overlays) key on the pack id, not the version, so they survive a replace by design.
- `people/audit.ts` (MU.2, uncommitted-work path) still stamps with `serverNow(app)`; it writes a row for `e.userId`, so it should be `userNow(app, e.userId)`. Not touched: it is MU.2's file.
- `mirror/import.ts` calls `freshSnapshots` without a stamp (instance zone); only stale snapshots are recomputed there. MU.5 owns the mirror.
- The MCP personal switch and the instance MCP toggle are MU.4's.
- Firefox and WebKit were not run; the two-user spec ran twice in Chromium.

## What other slices need
- MU.5: use `userNow(app, userId)` for the per-user mirror's `exported_at` and audit row (the v1 code uses the zone of the one account); pass the owner's stamp to `freshSnapshots` in `mirror/import.ts`.
- MU.4: nothing; its `mcp/status` is cached by the worker and is cleared at an account change by `enterAccount`.
- MU.6: the status of the service worker's cached `/api/session` (MU.1b's note) is not changed here: the cache is cleared at an account change and at a logout, but a same-person offline start still reads the cached session (the owner's trade).

## Risks
- Two concurrent `session.adopt` calls for the same account share one clear; a key written between a first-ever sign-in and the move of old keys is not handled.
- A clear is capped at 2 s on a worker that does not answer; the page caches are deleted directly in any case.
- `userNow` is one settings read per stamp; the busiest caller (OAuth `last_used_at`) is rate-limited to once per minute per client.

## Owner questions
None blocking.

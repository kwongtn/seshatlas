# MU.6b status: the independent security and privacy review of multi-user

Written 2026-11-19 by the MU.6b writer (with two forked helpers: W1 on T1, OAuth/MCP and M9, W2 on the data threats and the one-person path). The full text is the section "MU Multi-user (MU.6 review)" at the end of `docs/security-review.md`; this file is the hand-off. The common rules file the brief named (`mu-brief-common.md` in the scratchpad) did not exist when this slice started, so the slice worked from `docs/AGENT-RULES.md`, `AGENTS.md` and `docs/handoffs/mu-contracts.md`.

## Result
- **No HIGH and no MEDIUM is open.** Two MEDIUM were found and fixed: MU6-1 (a reset link needed no passphrase: an administrator's stolen cookie could take any account over) and MU6-2 ("Download my data" built the whole zip in memory: about twice the photo bytes, against a 1 GiB container limit).
- Eight LOW fixed (MU6-3 to MU6-10), one LOW open and not blocking (MU6-11, the cookie API's per-account bucket of contract 3.16), the rest INFO and accepted.
- **Proof**: `corepack pnpm check` and the mutation proof are in "Proof" below.

## What changed in behaviour (for the orchestrator and MU.6a)
1. **`POST /api/people/:id/reset-link` now needs `{ passphrase }` in the body** (the caller's own, like a role change): `403 STEP_UP_REQUIRED` without it, `401 AUTH_FAILED` when wrong, `429` when throttled. The People dialog asks for it with the existing "Your passphrase" label (no new string). **This breaks three places in `e2e/` that MU.6a owns and this slice did not touch**:
   - `e2e/harness/mu.ts` `resetLink()` (line 160) sends no body; it must send `{ passphrase }` (the administrator's), and a body is now required (a request with no JSON body is a 415).
   - `e2e/tests/mu6-two-users.spec.ts` the reset journey (around lines 335 to 341): type the passphrase in the dialog before "Create the link".
   - `e2e/tests/mu6-a11y.spec.ts` "confirm a reset link" (around lines 194 to 199): the same, and the dialog now has a password field to scan.
2. An invitation or reset link made by an administrator who has since been demoted or disabled answers the same `INVITE_INVALID` (MU6-5).
3. A reset, a disable (route or `seshatctl users disable`) clears the person's calendar link; they make a new one in Settings (MU6-4). A disabled account's old link answered before; it is a 404 now (MU6-3).
4. `GET /api/me/export` is a stream (the same bytes, the same 512 MiB cap on photos, `content-length` is no longer sent) and two downloads at a time are allowed on the instance, one per account; a third request is a 429 (MU6-2).
5. `REDACT_PATHS` gained `*.invite`, `*.reset_token`, `*.username`, `*.display_name`, `*.current`; `seshatctl users reset --passphrase-file` takes the first line.

## Commits
Forks: `63351d1`, `7a22200`, `589bb7a` (W1: calendar link, OAuth audit, four more mutations), `a283e75`, `7cffbc4`, `2b6c90e`, `82dc3e2`, `476148f` (W2: redaction, purge race and folder names, streamed export, CLI, the guard tests). This slice: `334a962` (MU6-1, MU6-4, MU6-5 with tests and the web dialog), `f9bc536` (timing, race, throttle and fixation tests), and the docs commit with this file and the security-review section.

## Tests added (`mu6-*.test.ts`, all in `apps/server/src` unless said)
`auth/mu6-timing.test.ts` (3), `auth/mu6-accounts.test.ts` (24), `auth/mu6-throttle.test.ts` (8), `people/mu6-privilege.test.ts` (15), `account/mu6-purge-completeness.test.ts` (the guard over every table of `db/schema.ts`), `people/mu6-one-person.test.ts` (1 against 10), `people/mu6-max-users.test.ts` (the ceiling on every path), `people/mu6-logs.test.ts`, `people/mu6-purge-race.test.ts`, `search/mu6-fts-scope.test.ts`, `attachments/mu6-dedup.test.ts`, `mirror/mu6-usernames.test.ts`, `me/mu6-export.test.ts`, `me/mu6-export-stream.test.ts`, `oauth/mu6-oauth.test.ts`, `test/cross-user/mu6-attacks.test.ts`. Existing tests that call the reset-link route (`people.test.ts` and six more) now send the passphrase; `me/export.test.ts` reads the streamed bodies; `PeopleScreen.svelte.test.ts` types the passphrase.
Each fix has a test that fails without it: the fork tests and MU6-1, MU6-4, MU6-5 were each put back in memory (`scripts/vitest.mutation.config.mjs` style, one anchor) and went red; the three race tests and the timing test were loosened the same way (`claimLink`'s row count, `assertNotLastAdmin`, the dummy verify) and went red.

## One-person instance with `SESHATLAS_MAX_USERS` 10: exactly what changes
With 10, **only the web changes** (`people/mu6-one-person.test.ts` runs the same one-account instance under 1 and 10 and compares every id-free `GET`): the administrator gets (1) a **People** section in Settings (`apps/web/src/lib/people/PeopleLink.svelte:16`) and (2) an **Account** section (`apps/web/src/lib/settings/AccountSection.svelte:18`: Download my data, Delete my account; a sole administrator's delete always answers `LAST_ADMIN`, question MU-16). In the API only `max_users` in `GET /api/people` differs and an invitation is accepted instead of refused. The login screen, the first-run screen, the session (`username_required` needs two accounts that can log in), the mirror layout (flat while one account), backups, quota, MCP (`only_account` counts accounts, not the ceiling) and exports are unchanged.

**Ready patch (NOT applied; the orchestrator decides):**
- `apps/server/src/config.ts:185`: `...env.SESHATLAS_MAX_USERS?.trim(), 1);` becomes `..., 10);`; the comment on line 46 `(1 to 100, default 1)` becomes `(1 to 100, default 10)`.
- `apps/server/src/config.test.ts:46-49`: the title `defaults to 1 and treats empty as unset` and the two `toBe(1)` become 10 (line 54, the explicit `'1'`, stays).
- `apps/server/README.md:39`: the default cell `1` becomes `10`, and "`1` keeps the app as a one-person diary with no People screen" becomes "`1` keeps the app as a one-person diary with no People screen and no invitations".
- `docs/DEPLOY.md:211-214`: "By default Seshatlas is a one-person diary: `SESHATLAS_MAX_USERS` is `1` ..." becomes "`SESHATLAS_MAX_USERS` is `10` by default: the administrator sees People in Settings and can invite up to nine others. Set it to `1` to keep a one-person diary (no People screen, invitations refused) or to a bigger number (up to 100; a few trusted people is the design)."
- `deploy/docker-compose.yml` (after line 35): `SESHATLAS_MAX_USERS: ${SESHATLAS_MAX_USERS:-}` (empty means the default; `config.test.ts` pins that empty is unset); `deploy/kubernetes/statefulset.yaml` (after line 57): a commented `# - name: SESHATLAS_MAX_USERS` / `#   value: "1"` example.
- Tests that pin the default and must say `1` explicitly: `apps/server/src/people/people.test.ts:67-81` (`world({})` becomes `world({ SESHATLAS_MAX_USERS: '1' })`), `apps/server/src/mirror/import-as.test.ts:166` (`testServer()` becomes `testServer({ SESHATLAS_MAX_USERS: '1' })`), `packages/cli/src/data.test.ts` near line 270 (the `tight` run).
- e2e (MU.6a's, not edited): `e2e/tests/mu5b-account.spec.ts:30` "a one-person diary has no Account section" fails on the default server (set `SESHATLAS_MAX_USERS: '1'` for it or invert it). Every spec that opens `/settings` as the administrator now also sees the People and Account sections: re-run the `a11y`, `m3-a11y`, `m4-a11y`, `m41-a11y`, `m41-settings`, `m41-switch`, `m41-permissions`, `m4-flow`, `m4-paths`, `m6-a11y`, `m61-a11y`, `m9-a11y`, `m9-lifecycle`, `m9-professional`, `mirror`, `privacy-exports`, `language-card`, `chart-language`, `m82-app-help`, `m82-app-help-mcp`, `m85-shell` and `mre-a11y` specs for locator collisions ("Download", "Delete") and axe.
- Docs that state the default (the orchestrator's): `docs/adr/0116-mu-multi-user-decisions.md:9` (decision 4), `docs/handoffs/mu-contracts.md` 3.15 and 7.4, `docs/OPEN-QUESTIONS.md:255` (MU-5), `docs/ideas/multi-user.md:241,294,358`.

## Owner questions (numbered for `docs/OPEN-QUESTIONS.md`; the orchestrator adds them)
| # | Question | Recommended default |
|---|---|---|
| MU-13 | MU6-1: a reset link now needs the administrator's passphrase (contract 3.6 and MU-12 said "none"). Keep? The cost is one more field in the People dialog and a body in the API (and the three e2e places above). | Keep: it closes the one way a stolen administrator cookie reached another person's journal. |
| MU-14 | MU6-11: build the cookie API's per-account soft bucket of contract 3.16 (600 a minute) before the default goes to 10, and a tighter one for the routes that spend Argon2 (`POST /api/session/passphrase`)? Heavy-call concurrency caps do little on one SQLite thread. | Yes, as a small follow-up; it does not block 10 (trusted people). |
| MU-15 | MU6-2: the 512 MiB cap of "Download my data" existed because the zip lived in memory. It streams now. Keep the cap (the operator exports bigger ones with `seshatctl users export`) or raise it? | Keep. |
| MU-16 | With 10, a sole administrator sees "Delete my account", which always answers `LAST_ADMIN`. Hide the button while the account is the only active administrator? | Leave it (the refusal is clear). |
| MU-17 | M9-14 (offline cache of the person page): multi-user adds no exposure (a switch clears the caches); what is left is the old same-person, same-device question. | Keep the offline person page. |
| MU-18 | MU6-12 and MU6-13 extend MU-11: after 20 failures at unknown names a new name is told apart from a real one (one address per three candidates), and failed logins at a known name also hold that account's step-up for the back-off. Accept both, or give step-up its own throttle key and drop the global counter? | Accept (a few trusted people; usernames are not secrets). |

## Could not check
A real browser (service worker, cache clearing at an account change, the Cache Storage versus `localStorage` gap, the banner, 390 px, axe on the new password field of the reset dialog beyond jsdom); Firefox and WebKit; the streamed download through the real Node server and a 1 GiB container; a second process racing the conditional UPDATEs; bm25 timing at scale; pack image sanitising; Windows reserved names as usernames; e2e (the reset journeys need MU.6a's update first).

## Proof
Filled in at the end of the run: see the report of the orchestrator's `corepack pnpm check`.

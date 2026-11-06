# Multi-user ideas: several people on one Seshatlas

Status: **ideation only. Nothing here is built, decided or promised.** Written 2026-11-05 for the owner, after the answer to
SPEC section 17 question 7 ("Yes. Multi user from day 1 preferable."). SQLite stays the default; the one-person path stays
zero-setup. Counts come from `grep` and small scripts over `apps/server/src`, `packages/core/src/api` and `apps/web/src` on
2026-11-05 (the tree was moving: +/- a few). Nothing was run or changed. Appendix A lists what was verified and what was not.

**Update 2026-11-06 (owner): multi-user comes AFTER M9 (professional features)**, no longer "recommended before M9".
Section 6.3 says what that means for M9. The rest of this note is unchanged.

## 0. Read this first

- **Recommendation:** option A below. Local accounts that an admin invites (username + passphrase, roles `admin` and
  `member`), one database and one data directory, every journal private to its owner **even from the admin inside the app**.
  Prove isolation before the second person exists: a static guard plus a route-table-driven cross-user test (MU.0). Then
  accounts, per-user jobs and mirror, OAuth/MCP bound to a user, and only then lift the one-account cap.
- **Effort:** about 27-34 agent-days (M11 Postgres is 33-48). Medium-low confidence: the unknown is how many of the 76
  unscoped-looking query sites (2.1) hide a real hole.
- **Three biggest risks:** (1) one missed user filter lets one person read another's journal: 120 routes, 195 read sites,
  110 raw SQL fragments, and today's only cross-user test is one attachments test. (2) The honest limit: the database is
  not encrypted, so the operator can read everyone, and an admin passphrase reset is an account takeover by design (3.3).
  (3) Things that are quietly single-user: the nightly mirror refuses a second user, OAuth re-approval overwrites a client's
  owner and scopes, browser drafts and caches are not per user.
- **Honest alternative:** one container per person behind one proxy (option E) costs a compose template and a page of docs,
  and gives stronger isolation than any in-process design. It is the right answer for a hosted service.

## 1. Who and why, and what multi-user must not break

### 1.1 Who

The owner has not said who the users are. Design target: **a handful (2-10) of trusted people on one instance**, each with a
separate private journal. What changes for the other readings of "multi-user":

| Scenario | Fits the design? | What changes |
|---|---|---|
| Family or friends on one server (the target) | Yes | Nothing beyond this document. |
| Small practice, each practitioner with a private journal | Mostly | The practice owner is admin, so a passphrase reset can read a practitioner's journal. Offer the recovery-code mode (question 2). TOTP or passkeys become mandatory. Field encryption for client data (SPEC 14.4, not built) comes before M9 ships. |
| Small practice, staff **sharing** one client book | No | That is a workspace model (`workspace_id` ownership, roles such as practitioner/assistant/bookkeeper, per-client access audit), not isolated journals. Separate decision, not before M9 for a solo practitioner. |
| Hosted service for strangers | No, not as in-process multi-user | Use one instance per customer (option E) plus a control plane. Needs open signup, email verification, abuse handling, per-user encryption, per-user FTS, billing, terms. AGPL-3.0 section 13 (offer the source to network users of a modified version): I found no source link in the web app (`grep -i agpl apps/web/src` = 0 hits). Not legal advice. |

### 1.2 What multi-user must not break

| Rule | Decision | Why |
|---|---|---|
| **P7 privacy** | A journal is readable only by its owner. The admin has **no** content route, no "view as", no impersonation. The admin sees metadata only: username, display name, role, status, created, last login, active session count, attachment bytes, quota. Not reading, entity or tag counts, not connected apps, not audit contents. Members cannot see each other at all (no directory). | The product promise is a private diary. A "support" back door is the first thing a breach or a nosy admin would use. Metadata is what the admin needs to run a server. |
| Operator is not admin | Say it in the UI when inviting: "The person who runs the server can technically read the files; in the app, nobody but you can." | The DB and the attachments are plaintext on disk (`docs/security-review.md` "Encrypt the disk"). An app role cannot beat file access. Honesty over comfort. |
| **P10 human origin** | MCP tokens are bound to one user; an agent's text stays `pending` in that user's queue; only that user accepts (`mcp/queue.ts` already scopes by user, 5 `uid` uses). No admin can accept, edit or create anything in a member's journal. | P10 is a hard requirement. Admin power over accounts must never become power over records. |
| P1/P2 | Nothing new draws or writes interpretation text. Invite and reset tokens need randomness: put them in `apps/server/src/auth/`, which the randomness guard already allows. | `scripts/check-no-randomness.mjs` ALLOW = `ids.ts`, `auth/`, `oauth/`. |
| Zero-setup one-person path | First run is today's screen (name, passphrase, setup code). That person is the admin of a one-person instance. No username field, no "People" noise: login stays passphrase-only until a second account exists. Settings gets one quiet "People" section, admin only. | The default experience must not get heavier for the likely case. |
| Local-first, privacy-first | No email sending, no external identity service, no telemetry, no new outbound call. Invitations are links the admin passes on. | Self-hosters often have no SMTP. |
| Security baseline | ADR-0014 setup code, throttle, Argon2id, CSRF-by-HMAC, no names or text in logs. Do not regress. | `docs/AGENT-RULES.md`. |

## 2. Inventory (measured)

### 2.1 Summary

34 tables: **15 carry `user_id`** (13 NOT NULL; `audit_events` and `oauth_clients` are nullable), **16 are children** owned
through a parent, **3 are global** (`users`, `packs`, `tombstones`). 120 JSON routes in `packages/core/src/api/routes.ts`
(100) and `routes-mcp.ts` (20): 116 need a session, 3 are public (`session`, `setup`, `login`), 1 is a feed token. 63 take
a path parameter that is not pack content. `uid(req)` is called 81 times in 23 files; the shared pattern is fetch, compare
owner, answer the same 404 for "foreign" and "missing" (`llm/records.ts:22`, `oauth/api.ts:79`).

Query sites on the 15 user tables: 174. **76 do not mention a user id within 12 lines** (a crude script). I read about 25
and they fall into: (a) by-id lookups behind an `own*` check (attachments, entities, readings: roughly 30 of the 76, fine
but unproven); (b) OAuth rows reached by client id or token hash (about 36, ownership is `own()` or the token row); (c) truly
global or unscoped: the mirror export (about 10 whole-table reads), `ownerTz`, the MCP switch, the jobs (about 6). Triage
of all 76 is the first job of MU.0. Also 195 `.from(` read sites and 110 `sql` fragments in non-test server code.

### 2.2 By area

**Auth**

| Item | Today | Where | Single-user by assumption? |
|---|---|---|---|
| `users` table | `id`, `passphrase_hash`, 2 timestamps. No username, role, status, last login. | `db/schema.ts:46` | Yes |
| `currentUser()` | `select ... from users limit(1)`. 11 call sites in 6 files. | `auth/session.ts:129` | **Yes** |
| Login | Passphrase only, verified against that row. Body is `strictObject({passphrase})`. | `auth/routes.ts:107`, `core/api/views/session.ts:58` | Yes |
| Setup | Only while no user has a passphrase; one-time code (ADR-0014), cleared after use. `createUser` claims `users limit(1)`. | `auth/routes.ts:43-105`, `auth/setup.ts` | Yes |
| Sessions | Per user: 256-bit cookie, SHA-256 stored, idle 14 d, absolute 30 d, rotated at login and at setup, CSRF = HMAC of the session. List and revoke own (3 routes). | `auth/session.ts`, `auth/sessions.ts` | No, already per user |
| Throttle | In memory. Key = client IP, plus **one global counter** (20 free failures per hour for the whole instance). | `auth/throttle.ts` | Yes: becomes a lock-out lever |
| Argon2id | 64 MiB, t=3, p=1. No concurrency cap. | `auth/passphrase.ts` | Shared cost |

**Data model and ownership**

| Item | Today | Where |
|---|---|---|
| Foreign keys | `readings`, `entities`, `attachments`, `export_records` reference `users` **without** cascade (deleting a user is refused until purged: good). Settings, sessions, overlays, prompts, tags, annotations, OAuth rows cascade. `audit_events.user_id` is SET NULL, so audit rows survive a deleted user. | `db/schema.ts` |
| Body-carried ids | Link targets are checked with `missingEntities(db, uid, ids)`; same class: `mentions`, `querent.id`, `deck_id`, tags. Each is its own IDOR path. | `entities/routes.ts:155` |
| Polymorphic owners | `context_snapshots` and `attachments` use `owner_type` + `owner_id` with no FK. | schema |
| `tombstones` | No owner column (mirror and future sync read it). | schema |
| IDs | UUIDv7: random part unguessable, creation time visible. Not a secret. | `core/ids.ts` |

**Files in the data dir** (nothing is namespaced by user)

| Path | Content | Note |
|---|---|---|
| `db.sqlite` | everything | `secure_delete=ON`; purge ends with `wal_checkpoint(TRUNCATE)` |
| `attachments/<sha[0:2]>/<sha>.<ext>`, `thumbs/` | photos, **content-addressed** | Same bytes from two users share one file; `removeUnreferencedFiles` keeps it while any row, of any user, uses it (`attachments/files.ts`). Quota counts row bytes. A purge by A cannot remove a file B also holds. |
| `packs/<kind>/<id>@<ver>` | pack files | global |
| `mirror/`, `backups/`, `tmp/`, `cache/`, `session-secret` | | `session-secret` is excluded from backups; hashes, feed ids and session hashes are inside the DB |

**Search**: three FTS5 tables (`readings_fts`, `readings_fts_m3`, `entities_fts`), **no user column**, `rowid` = `seq`. Every
query joins back to `readings.user_id` / `entities.user_id` (17 user-id uses in `search/routes.ts`). `bm25()` ranks use
corpus-wide statistics; snippets are built in the app from the caller's own rows.

**Packs, prompts, settings**

| Item | Today |
|---|---|
| Built-ins | 4 decks, 10 spreads, 1 method (I Ching), default prompts, from `packages/packs`; global, read-only. |
| Imports | `POST /api/packs/import` is a plain session route: **any logged-in person installs for everyone**, and `on_conflict: replace` can overwrite an id@version that other people's readings pin (`readings.deck_ref`). Registry `app.packs` is global, in memory; 39 call sites. |
| Personal layers (already per user) | `pack_overlays`, `user_annotations`, `user_prompts`, `settings.method_packs.active`, `tags`, `pseudonym_counters`, `saved_filters`. |
| `settings` | One row per user. Contains **instance things**: `backup_enabled`, `backup_time`, `backup_keep`. Also `mcp_enabled` (own column) and `ics_feed_id`. `providers` comes from env. |
| Time zone | `ownerTz()` = first `settings` row's `tz` (`time.ts:9`); **48** `serverNow(app)` calls stamp every `created_at` / `updated_at` / `deleted_at` with it. 9 pass a zone. |

**Jobs, backup, mirror**

| Item | Today |
|---|---|
| Scheduler | 2 nightly jobs (backup, mirror). The schedule and the zone come from the first user's settings (`jobs/scheduler.ts:88`); audit rows go under that user. |
| Backup | `VACUUM INTO` + attachments + thumbs + packs as one tarball; optional `age` recipient set from env. Whole instance. Listing and "run now" are session routes with no admin check (`jobs/routes.ts`). |
| Mirror export | `render()` **throws "More than one user; the v1 mirror holds one"** (`mirror/export.ts:331`). About 10 whole-table reads (readings, attachments, interpretations, export records, tags, overlays, counters, audit events) with no user filter. So the nightly mirror fails every night once a second account exists. |
| Mirror import | `assertEmpty`: refuses a non-empty database (`mirror/import.ts:225`); one `settings.yaml`. |

**OAuth and MCP**

| Item | Today |
|---|---|
| Tables | 8. Tokens and grants have `user_id` NOT NULL. `oauth_clients.user_id` is **null until first approval** (anonymous DCR). |
| `own()` | Lets any logged-in user see, patch or revoke a pending client (`oauth/api.ts:79-84`). |
| `approveRequest` | On every approval it sets `oauth_clients.user_id = <approver>` and rewrites scopes, redaction profile and `can_see_clients` (`oauth/store.ts:~137`). Scopes and redaction live on the **client row**, so a second person authorizing the same client id would overwrite the first person's settings. Read, not run. |
| MCP | 16 tools (10 touch user data, 6 are pack/policy). `ctx.userId` comes from the token (17 uses). Rate limit is per client row. |
| On/off switch | `mcpState()` reads `settings limit(1)`; 7 call sites (`oauth/*`, `mcp/http.ts`) decide before the user is known. |
| CLI | `seshatctl mcp token` uses `currentUser()` (`mcp/cli.ts:15`). |

**Web** (178 Svelte files, 75 web tests, 49 e2e specs, 3 catalogs: en, zh-CN, zh-TW, about 2.8k entries in en)

| Item | Today |
|---|---|
| Login | One passphrase field; no username. Setup: name, passphrase, code. `SessionInfo.user` = name, ui_locale. |
| Settings | 17 sections. Instance-level: Backups, Mirror, Pack import (and the MCP lock by env). The rest is personal. |
| Device storage | `localStorage` keys `seshatlas:*` (drafts, recent cards, offline stamp, theme) and service-worker caches `seshatlas-api-v1` plus images. Cleared on explicit logout; drafts deliberately survive an **expired** session. **Not namespaced by user.** |

**Ops, config, deploy**: `seshatctl` has `pack validate`, `export mirror`, `import mirror`, `backup`: whole data dir, no user
concept. Env: `SESHATLAS_DEV_PASSPHRASE` creates user "Dev" when none exists (`main.ts:27`, refused in production),
`SESHATLAS_SETUP_TOKEN`, `SESHATLAS_BACKUP_AGE_RECIPIENT`, `SESHATLAS_MCP_ENABLED`. `SESHATLAS_FIELD_KEY` is in SPEC 14.4 but
**not in the code**. `deploy/docker-compose.yml`: one container, one volume `/data`. `docs/DEPLOY.md` does not exist yet.

**Tests**: 812 `it`/`test` cases in 84 server files. 74 files (131 calls) use `testServer()`, which creates **one** user
through `POST /api/setup` (`test/harness.ts`). 2 files insert a second `users` row by hand; **1 test** checks a foreign id
(`attachments.test.ts:299`). Nothing is generated from the route table.

**SPEC**: `multi-user` appears in section 3 (v1.x/v2 list), 14.1 (Postgres and external IdP "if multi-user is prioritised"),
the M10 row and question 7; `docs/OPEN-QUESTIONS.md` M10-1 still says "open" (the owner has now answered; not edited here).

## 3. Design options

### 3.1 Account models

| Option | What | For | Against | Verdict |
|---|---|---|---|---|
| **A. Local accounts, admin-invited** | `username` + passphrase, roles `admin`/`member`, invite links, one DB. Passkeys/TOTP later. | No new service, fits local-first and zero-setup, small surface. | We own every account-security detail. | **Recommended** |
| B. OIDC only | Authentik/Keycloak/Google login; no passphrases in Seshatlas. | Strong auth for free, SSO for a practice. | Breaks zero-setup and local-first, needs a second service, no login if the IdP is down. | No for v1 |
| C. Hybrid | A, plus an `identities(user_id, provider, subject)` seam so OIDC can be added as a second login method. | OIDC later without a rewrite. | One table of seam code now. | **Take the seam, not the feature** |
| D. One database per user | `users/<id>/db.sqlite`, a request-scoped connection, a small system DB for accounts and token lookup. | IDOR across users becomes structurally hard; per-user backup, export, delete is a directory; per-user encryption possible later. | 195 read sites move to a request-bound handle; N migrations at boot; OAuth/token lookup, packs and jobs need a system DB; harder for M11. | Not now; revisit if the hosted case appears |
| E. One container per person | No multi-user code. Compose template per person, subdomain per person. | Perfect isolation, operator-level separation, zero code. | Per-person RAM (not measured), no shared packs, admin overhead, no "invite" UX. | The honest baseline, and the hosted answer |
| F. Trusted proxy header | `Remote-User` from Authelia/Caddy forward_auth. | Homelab friendly. | One misrouted request is a full takeover. | Only as an operator opt-in later |

### 3.2 Decisions (recommended answers)

| Topic | Decision | Reason and honest limit |
|---|---|---|
| Identity | `username` (lowercase `a-z0-9._-`, 3-32, unique) + display name (today's `settings.name`). No email. | No SMTP needed. Email as login adds a field that implies mail will be sent. |
| Login | Username + passphrase. While exactly one active account exists the username may be omitted. | Old scripts and the e2e harness keep working. |
| Invitation | Admin creates an invite (role, 72 h expiry, single use, max 10 open). The link carries a 256-bit token **in the URL fragment** (`/#invite=...`), never in the path or query. Stored as SHA-256. The invitee picks username, display name, passphrase; the session starts. | Request logs record paths (`log.ts`); a fragment never reaches the server or Caddy's log. Same family as the ADR-0014 setup code. |
| Roles | `admin` (manage people and instance things) and `member`. Role is read from the DB on every request, never from the cookie. At least one admin always; the last one cannot be demoted, disabled or deleted. Role change and admin invites need the admin's passphrase again. | Two roles are enough for a handful. No groups, no ACLs. |
| Instance things | New `instance_settings` row: backup on/off/time/keep, default zone and locale, default quota, MCP availability. `backup_*` leave the per-user document. Admin only. | Today they hide in the first user's settings. |
| Passphrase reset | Admin issues a one-time reset link (same machinery as invites, 24 h). Using it sets a new passphrase, **revokes every session and MCP token** of that account, writes an audit event the member sees, and shows a banner at next login. | Needs no email. **Limit:** the admin can open the link themself and take the account over. See 3.3. |
| Admin can see | Metadata only (1.2). No counts of content. | |
| Pack scoping | Built-ins global. **Imports admin-only** and `replace` refused for an id@version that any reading pins (unless the checksum is identical). Personal layers (overlays, annotations, prompts, method choice) stay per user as today. Shared spreads, decks and prompt packs = packs the admin installs. | Per-user private decks touch 39 registry call sites and file layout; later (about 4-6 days). Admin-only import also closes pack content as an attack route between members. |
| Sharing | None in v1. Later: "share one reading read-only" as an explicit copy with its own id and an expiry, never a live view. | A copy cannot leak later edits; live sharing breaks the P7 story. |
| Quotas | `users.quota_bytes` (null = instance default, default none) counted over attachment row bytes at upload, plus a free-disk guard (refuse uploads under 1 GiB free). Existing caps stay (25 MiB per photo, 128 MiB per pack zip). | One person filling the shared volume stops everyone. |
| Own export | "Download my data": that user's mirror + attachments as an archive, built as a job in `tmp/`, size-capped. | Portability without backup access. |
| Delete | Self: passphrase + typed confirmation, immediate. Admin removal: disable first (sessions and tokens die, data kept), purge as an explicit second step. Purge reuses the reading and entity purge code, deletes the user's audit rows too (`SET NULL` would keep them), ends with `wal_checkpoint(TRUNCATE)`. | The reading purge lives inside the route handler (`readings/routes.ts:~92-160`); it has to be extracted first (about 1 day). Backups keep the data until they rotate (`backup_keep`, default 7): say so in the dialog. |
| Backups | Instance-wide, one age recipient (the operator's key), operator-only restore through `seshatctl`; no route downloads an archive. Admin-only `GET /api/backups` and `POST /api/backups/run`. | A restore is all-or-nothing, so it is not a per-user feature; per-user portability is the export above. |
| Mirror | Per user. One user: layout unchanged (`mirror/`). From the second account on: `mirror/<username>/` per person, each written by the same swap-directory code. Nightly job loops users; one failure does not stop the others. `import mirror --as <username>` into a non-empty DB (refuses an existing user id). | Keeps today's layout for the person who versions `mirror/` with git. |
| OAuth/MCP | A client is bound to one user at first approval; a different user authorizing it is refused ("set up by another account; add the app again from yours"); DCR makes that cheap. Pending clients are decidable only from the consent page. The consent page and the permission dialog show "Signed in as NAME (username)" with "Not you? Switch account". Tokens, grants and the audit already carry `user_id`. | Closes the cross-user overwrite (2.2). |
| MCP switch | Two levels: availability (operator env, or admin toggle; still OFF by default, decision 11) and a **personal** switch each person flips themselves. Checked after the bearer is verified. Discovery endpoints answer when the instance level is on. | Keeps ADR-0029 and decision 11. |
| ICS feed | Already per user (`settings.ics_feed_id`, HMAC token, generic event text). No change. | |
| Jobs | Backup: one per instance. Mirror: one per user. The slot zone is the instance default zone. Chart and lunar settings stay per user (`settings.charts`, `late_zi_next_day`); providers stay env. | |
| Time zone | Replace `ownerTz` with the caller's zone: `serverNow(req)`; mechanical change at 48 sites. | Stamps would otherwise use whichever settings row SQLite returns first. |
| Rate limits | See 3.4. | |
| Audit | Per user (`audit_events.user_id`, already scoped in `GET /api/audit-events`). Admin actions on accounts are written to the **affected member's** audit as well as an instance log with no content. | The member can see who reset what. |

### 3.3 Encryption and the honest limit

| Approach | What it stops | What it breaks |
|---|---|---|
| None (today): disk encryption + `age` backups | A stolen disk or backup | The operator and the admin-by-reset read everything. |
| Instance field key (`SESHATLAS_FIELD_KEY`, SPEC 14.4, not built) | A stolen database file without the env | Nothing the operator can't do; right size for M9 client contact fields. |
| Per-user key wrapped by the passphrase | The operator with a copy of the DB | FTS5 holds plaintext (trigram index), unattended jobs (mirror, backups) and MCP bearer tokens need the key while the person is offline, charts and the ICS feed too; a forgotten passphrase loses the data; no admin recovery. It is a different, zero-knowledge product. |

Decision: **no per-user encryption in v1.** Say plainly in the invite dialog and in `docs/DEPLOY.md` that the operator can
read the files and that a reset lets the admin take over an account. Mitigations that are real: reset revokes sessions and
tokens, the member is told, the audit shows it, the admin has no content route. Optional later mode (question 2): resets
need a recovery code the member holds; a lost code then locks that account's data, and the admin can only disable it.

### 3.4 Rate limits and fairness

| Surface | Today | Proposed |
|---|---|---|
| Login | per IP + one global counter | per IP + per username + a global counter only for unknown usernames; known-user lock-out stays per account |
| Setup, invite accept, reset | `setup:<ip>` | per IP + attempts per token hash; one generic error for every failure |
| OAuth public endpoints | sliding window per address | same |
| MCP calls | per client row | same, plus a per-user cap over all of that user's clients |
| Cookie API | none | per-user soft bucket (600 per minute) and 2 concurrent heavy calls (search, stats, bundle, export) |
| Argon2 | none | semaphore of 2 parallel hashes (64 MiB each) |
| Uploads | 25 MiB per file | plus quota and free-disk guard |

SQLite access is synchronous in one Node process (no per-statement interrupt that I know of), so one heavy request pauses
everyone. Not measured; fine for a handful, a reason for option E at scale.

### 3.5 Recommendation (one)

**Option A with the identities seam of C**, in the existing database. Isolation comes from three layers that do not trust
each other: (1) a mandatory ownership check in every store (as now), (2) a static guard that fails on an unscoped query,
(3) a generated cross-user test over every route and every MCP tool (5.1). Single-user instances migrate in place (4).

**What I would not do:** per-user encryption keys; SSO in v1; open sign-up; email sending; per-user private pack
installs; live sharing between users; groups, teams or ACLs; admin "view as"; a database per user (D) before there is a
hosted case; touching M11 for this.

## 4. Migration

| Topic | Plan |
|---|---|
| Schema | One migration (hand-edited SQL next to Drizzle, as the FTS ones are): `users` gets `username` (unique, NOCASE), `role`, `status`, `last_login_ms`, `quota_bytes`; new `instance_settings`, `invites`, `identities` (empty); `tombstones.user_id`. Backfill: the sole user becomes `role='admin'`, `status='active'`, username = slug of `settings.name` (fallback `owner`); backup fields copied to `instance_settings`. |
| Data | **No data moves.** All 13 NOT NULL owner columns already hold that user's id; files stay where they are. |
| Setup flow | Unchanged for a person: same screen, same code (ADR-0014). The server condition becomes "no account has a passphrase" instead of `limit(1)`. A mirror-imported user with no passphrase is still claimed by setup, as admin. Later people use invites, not the setup code. |
| API | `LoginBody` gains optional `username` (omittable while one account exists). `SessionInfo` gains `username` and `role` (additive). Regenerate `schemas/` (`extract-schemas --check` is in `pnpm check`). |
| Env | `SESHATLAS_DEV_PASSPHRASE` creates admin `dev`; still refused in production. `SESHATLAS_SETUP_TOKEN` unchanged. New: `SESHATLAS_MAX_USERS` (default 1 until MU.6 passes, then 10; `1` hides People and refuses invites). |
| Mirror and CLI | Single-user layout unchanged. `seshatctl mcp token --user`, `seshatctl users list|disable|reset|export|delete` for the operator (also the lock-out recovery path: no admin left can log in). |
| Old backups | Restore into the new build works; migrations run at boot. |
| Downgrade | Safe only with **one** account: the extra columns and tables are ignored by the old build (not tested; MU.1 adds a test that opens a migrated DB with the previous build). With two or more accounts the old build's `limit(1)` logs people in as an arbitrary account and its mirror refuses to run. Procedure: `seshatctl users export` each person to a mirror, remove the extras, then downgrade. |

## 5. Security analysis

### 5.1 How isolation is proved

1. **Static guard** (`scripts/check-user-scope.mjs`, in `pnpm guard`, TypeScript AST, a tripwire like the randomness
   guard). Fails when a `.from/.update/.delete/.insert` on one of the 15 user tables, or a `sql` fragment naming one, has no
   `user_id`/`userId` in the statement and no `// scope: <reason>` comment on the line above (for example "by id after
   ownReading"). Also forbids `limit(1)` on `users` and `settings`. The 76 flagged sites are fixed or annotated in MU.0.
2. **Route table drives the test.** Add `scope: 'own' | 'admin' | 'public' | 'pack' | 'feed'` to each route spec (one source of
   truth; the dispatcher enforces `admin`). A generated test seeds user A with one of everything (reading, accepted and pending
   interpretation, prediction, follow-up, entity, story, attachment, snapshot, tag, annotation, overlay, prompt, export
   record, connected app, permission request, OAuth request, session, audit row) and a canary string in each text field. Then
   user B calls every route: id routes must answer the **same status and body as an unknown id** (404); list, search, stats
   and bundle routes must contain none of A's canaries; body-carried ids (`mentions`, `querent`, `links`, `deck_id`) are
   attacked too. A route with no entry in the matrix fails CI until someone writes how to attack it. Same matrix over the 16
   MCP tools and the OAuth/MCP HTTP endpoints. A second generated test runs every route as anonymous, member and admin.
3. **Canary tests for the non-API leaks:** mirror export of A contains no byte of B (and the reverse), bundles, history exports,
   the ICS feed, `seshatctl export`.
4. **Mutation proof:** the suite must fail when the user filter is removed from five sampled stores (the repo already
   writes tests "that fail without the fix", `docs/security-review.md`).
5. `testServer()` gains `addUser({username, role})` returning a logged-in client; the 74 existing files keep working
   unchanged because the first user is still made by `POST /api/setup`.

### 5.2 Threats

| # | Threat | Where | Defence | Proof |
|---|---|---|---|---|
| T1 | IDOR across users | all 63 id routes, body-carried ids, 195 read sites | 5.1 layers 1-3; uniform 404 (never 403) | generated matrix; mutation proof |
| T2 | Registration abuse | invite accept, setup | no open sign-up; 256-bit tokens, hashed, 72 h, single use, max 10 open; generic `INVITE_INVALID` for unknown, used, expired, revoked; throttled per IP and per token hash; `SESHATLAS_MAX_USERS` | unit + e2e |
| T3 | Username enumeration (response, timing) | login, invite accept | same error and status for unknown user and wrong passphrase; a **dummy Argon2 verify** for unknown names so the time matches; username availability is checked only after a valid invite | timing test with tolerance |
| T4 | Login lock-out as a weapon | global counter (20 failures per hour for all) | per-account and per-IP back-off; global counter only for unknown names; a valid session cookie is unaffected; admin sees "throttled" | throttle tests |
| T5 | Privilege escalation | admin routes, role change | role read from DB each request; `scope: 'admin'` enforced once in the dispatcher; step-up passphrase for role changes and admin invites; last-admin guard | role matrix test |
| T6 | Session fixation or survival | login, accept, reset | rotate cookie at login, accept and reset (the existing pattern); disabled or deleted users fail the per-request status check; reset, disable and delete revoke sessions and MCP tokens | test per path |
| T7 | Admin takeover through reset | reset link | no content route; member notified, audit visible to the member, all sessions and tokens revoked; honest limit in the UI; recovery-code mode optional | e2e; documented |
| T8 | Foreign OAuth client reuse | `approveRequest` rewrites `user_id`, scopes, redaction | bind once; refuse a different approver; `own()` stops treating `null` as everyone's; harness case for connected apps and permission requests | named regression test |
| T9 | Consent confusion | consent screen with no account shown | account banner and "Not you?"; request ids stay unguessable UUIDv7 | e2e |
| T10 | Shared FTS leakage | `bm25()` uses corpus-wide statistics; match time grows with others' rows | the FTS subquery is joined to `readings r` with the owner filter in the same WHERE (`readings/list.ts:166-185`), so rows never cross; but with `sort=relevance` the order comes from `bm25()`, so **rank order and timing carry a tiny signal about others' vocabulary**. Accepted for trusted people; hosted needs one FTS table per user or time ordering. Whether every other FTS caller (bundle, MCP search, stats) joins the same way is for the MU.0 triage | canary test on results, counts and snippets; documented |
| T11 | Mirror and backup leakage | mirror export reads whole tables | user-filter every read (about 10); per-user directory 0700; backups are operator-only and age-encrypted; restore through the CLI only | canary test |
| T12 | Storage exhaustion | shared volume, shared `tmp/` for backups and exports | per-user quota, free-disk guard, export size cap, one backup at a time (exists) | upload test |
| T13 | Fairness and DoS | sync SQLite, Argon2 64 MiB, no API limiter | 3.4 | load smoke (not measured) |
| T14 | Cross-user dedup side channel | content-addressed photos | upload answers do not reveal that a file existed; accepted: purge cannot delete a file another person still holds, and quota counts rows | documented |
| T15 | Shared browser | `localStorage` drafts, service-worker API cache | namespace keys by user id; at login, if the id differs from the last one, clear drafts, recent, offline stamp and both caches before the first request; keep "drafts survive expiry" for the same user only | Playwright, two users, one profile (not verified in a browser) |
| T16 | Pack content as an attack route | import by any member | admin-only import; `replace` guard; the existing zip limits stay | pack tests (image sanitising not checked) |
| T17 | Log hygiene | new invite, reset, account lines | log the user **id** only; never username, display name, invite or reset tokens; fragments keep tokens out of paths; add `*.invite`, `*.reset_token` to `REDACT_PATHS`; audit details stay counts and ids | log test |
| T18 | Deleted user lingers | `audit_events` SET NULL, WAL, backups | explicit purge of audit rows, checkpoint, dialog states backup retention | purge test (reuse the D1 approach) |

## 6. Sub-milestones

Every step ships behind `SESHATLAS_MAX_USERS=1`, so the second account cannot exist until MU.6 passes. Effort is agent-days.

| Step | Scope | Acceptance | Effort |
|---|---|---|---|
| **MU.0 Guard and harness** | `check-user-scope.mjs`; triage of the 76 sites (fix real holes, annotate the rest); `scope` field on routes; generated cross-user and role matrices; canary and mutation tests; `addUser()` | guard has its own test (an unscoped query fails it); matrix covers 120 routes and 16 tools; 5 mutations are caught; no behaviour change for one user; `pnpm check` green | 4-5 |
| **MU.1 Accounts and roles** | migration (4); drop `currentUser` (11 sites) and `createUser` claim; username login; throttle keys; dummy verify; `instance_settings` and `backup_*` move; `serverNow` per caller (48 sites); status check; web Login/Setup/Profile; 3 catalogs | existing tests pass; a first run looks and works as today; a pre-migration DB fixture migrates (user = admin); admin routes give 403 to a member in the matrix; previous-build opens the migrated DB | 5-6 |
| **MU.2 Invitations and admin UI** | invites, reset links, People screen (list, invite, disable, role, reset), last-admin guard, step-up, member notice, metadata view, audit, `SESHATLAS_MAX_USERS` | two browsers: invite works once, expires, can be revoked; every failure looks the same; reset kills sessions and tokens; admin has no content route (matrix) | 4-5 |
| **MU.3 Per-user settings and packs** | instance vs personal settings split in UI and API; two-level MCP switch (7 sites); admin-only import and `replace` guard; per-user zone in jobs; device storage namespacing and cache clearing | a member sees no Backups, Mirror or Pack import; two zones stamp correctly; A's drafts never show for B; pinned pack cannot be replaced | 3-4 |
| **MU.4 OAuth and MCP per user** | client binding; pending clients; consent account banner; `seshatctl mcp token --user`; token revocation on disable, reset, delete; per-user limiter | B cannot list, patch, revoke or re-authorize A's app; A's scopes and redaction stay; matrix over OAuth/MCP green | 3-4 |
| **MU.5 Backups, export, delete** | per-user mirror and nightly loop; `import mirror --as`; "Download my data"; extract reading purge; account deletion (self, admin two-step); quota and disk guard; DEPLOY.md section | mirror job passes with 3 users; export of A has no byte of B; deleting A leaves B byte-identical and A's strings absent from db, files and WAL; quota refuses with a clear message | 5-6 |
| **MU.6 Security review and release** | independent review in the format of `docs/security-review.md`; two-user Playwright journeys (invite, use, MCP connect, delete); timing test; ADRs; raise the default cap to 10; wording for the owner to put in SPEC | no open HIGH or MEDIUM; e2e green; owner signs off | 3-4 |
| **Total** | | | **27-34** |

Thinnest useful cut: MU.0, MU.1, MU.2, the MU.4 client binding and the MU.5 mirror loop (about 17-20 days). I would not let a
second person in before that; lifting the cap needs the rest.

### 6.1 Interaction with M9 (professional features)

**After M9 (owner, 2026-11-06); this note first recommended doing multi-user before M9, and the reasons are kept below because they
are the cost of the order the owner chose (see 6.3).** M7 and M8 do not depend on multi-user and may go first. (1) M9 adds the most sensitive tables (clients, contact details, consent, fees, reports,
retention). They are cheaper to build already scoped, under the guard and the matrix, than to retrofit. (2) M9's "subject
access export" and "one-click deletion" are the same machinery as MU.5 (per-user export, bulk purge). (3) The question
"a practice with staff?" is not answered by isolated journals (1.1): decide it before M9 designs `is_client`. If staff must
share clients, ownership becomes `workspace_id`; keep the scoping behind one helper (`scope(req)`) so that is a bounded
change later. Do not build it now. (4) Field encryption for client data should use the instance key and say so; per-user
keys are the zero-knowledge product rejected in 3.3.

### 6.2 Interaction with M11 (optional PostgreSQL)

M11 is no longer parked (owner, 2026-11-06: planned, with a required and maintained SQLite-to-PostgreSQL migration path; see
6.3). Multi-user needs no Postgres at this size (`docs/ideas/m11-postgres.md` reason 5 stays weak). MU.0's guard
and matrix are dialect-neutral and become the "P7 holds on any storage" proof that document wants (its 5.4); Postgres could
add row-level security with a per-transaction user setting as a second layer, which SQLite cannot. Order matters: the M11.0
async codemod touches the same 195 read sites, so finish MU.0-MU.2 first and let the matrix protect that refactor. More
users add pressure on the single-writer, synchronous SQLite process, but a handful of people does not change M11's case.

### 6.3 Consequences of building MU after M9

The order is M9 Professional, then MU, then M10 Hardening, then M11 PostgreSQL (owner, 2026-11-06). What that asks of M9, so that
MU needs no rewrite:

- **Every M9 table carries `user_id` from its first migration** (NOT NULL, indexed, owner of the row), the hook SPEC already asks
  for. Child tables (sessions, fees, reports, consent records) are owned through a parent that has it. No M9 table is global.
- **Every M9 route scopes by the same helper** the current routes use, `uid(req)`, then the fetch-compare-owner-answer-404 pattern
  (2.1). No query on a client, session, report or consent record without the owner in the `WHERE`, and no `// scope:` exception
  without a reason. Keep the scoping behind one helper so a later `workspace_id` (6.1) is a bounded change.
- **Client, session and report data is per-user from day one**: files (report PDFs, photos) under a path that includes the owner,
  export and purge by owner, audit rows with `user_id`, retention jobs that walk one owner at a time, and nothing in a cache,
  draft or job queue keyed without the user. The M9 "subject access export" and "one-click deletion" are written per owner, so MU.5
  reuses them instead of redoing them.
- **The retrofit list shrinks if that is done.** MU.0's triage (about 76 unscoped-looking sites, 2.1) then covers only what exists
  today, and the guard and the cross-user route matrix of 5.1 are extended to the M9 routes as they are written, not after. If M9
  skips the hooks, every M9 site joins the triage and the M9 tables need a data migration with a backfill of the sole user.
- **Multi-user is the same data model on SQLite or PostgreSQL.** The ownership columns, the guard and the matrix are
  dialect-neutral, and the maintained migration pathway of `docs/ideas/m11-postgres.md` has to carry `user_id` and the MU tables
  (`invites`, `identities`, `instance_settings`) like any other table. M9 and MU migrations must therefore follow the portability
  rules written there, so MU does not become a reason to break the SQLite-to-PostgreSQL path.

## 7. Questions for the owner (recommended default first)

1. Is the target "a few trusted people, each with a private journal" (a) or must staff share one set of clients (b)? **Default a.** (b) is a separate workspace design after M9 for a solo practitioner.
2. Admin passphrase reset: (a) admin issues a reset link, the member is told, the admin could take the account over; or (b) resets need the member's recovery code, a lost code locks the data? **Default a.**
3. May members import packs (decks with images) themselves? (a) no, admin only; (b) yes, into a private space (4-6 more days, touches 39 registry sites). **Default a.**
4. Login by (a) username or (b) email address as the identifier (still no mail sent)? **Default a.**
5. After MU.6, default `SESHATLAS_MAX_USERS`: (a) 10, People section visible to the admin in Settings; (b) stay 1 until the operator raises it. **Default a.**
6. Per-person storage quota default: (a) none, with a free-disk guard; (b) 2 GiB. **Default a.**
7. Admin removing a person: (a) disable first, then an explicit purge; (b) purge in one step. **Default a.**
8. Confirm P7 as designed: the admin sees only metadata (1.2) and the UI says the operator can still read the files. (a) yes; (b) the admin may also see content counts. **Default a.**

## Appendix A. What was verified and what was not

**Read in the code (2026-11-05, nothing executed, no tests run):** `db/schema.ts` (34 tables, ownership columns, FKs);
`auth/*`, `http/dispatch.ts`, `http/util.ts`; `settings/*`; `jobs/*`; `mirror/export.ts` and `import.ts` (single-user refusals);
`backup/backup.ts`; `attachments/files.ts`; `search/fts.ts`, `search/routes.ts`; `oauth/store.ts`, `oauth/api.ts`,
`oauth/permissions.ts`, `oauth/ratelimit.ts`; `mcp/ctx.ts`, `mcp/http.ts`, `mcp/queue.ts`; `packs/routes.ts`; `config.ts`;
`main.ts`; web login, setup, storage and offline code; the route tables; `test/harness.ts`; SPEC sections 2, 13, 14.4, 17.

**Counts are from `grep` and a 12-line-window script**, not from an AST. The "76 of 174" figure over-counts (many are fine)
and may under-count (a `user_id` mention near an unrelated query hides a hole). I classified about 25 by hand.

**Not verified:**
- Whether an older build tolerates a database migrated by a newer one (the downgrade claim).
- Any timing: Argon2 versus the dummy verify, event-loop pauses from search or export with several users, the cost of a
  bulk purge of thousands of readings, per-container memory for option E.
- Browser behaviour of the service-worker cache across two users (`Vary`, offline fallback) and of `Clear-Site-Data`.
- Pack image and SVG sanitising, and whether the chart cache key (`context/charts.ts:141`) mixes users (its values are a
  pure function of the input, so sharing is probably benign).
- Whether `approveRequest` really overwrites a second approver's settings at run time (read, not reproduced).
- That the reading purge can be lifted out of its route handler without side effects.
- Legal points (AGPL section 13, PDPA, GDPR) are prompts, not advice.
- `docs/DEPLOY.md` is still being written; this document does not change it.

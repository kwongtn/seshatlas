# M9 contract: milestone M9 Professional (clients, sessions, reports, consent flow, retention, subject access, audit)

Status: the contract the build agents work to. Written 2026-11-18 by the orchestrator after three read-only collections (server hooks, web and infra, baseline `corepack pnpm check` green: 466 test files, 8206 tests). The owner said "implement M9 and MU respectively, but in sequence"; as for M8, M8.5 and MRE, the open questions take their recommended defaults (section 1). The spec is SPEC.md section 13 and the M9 row of section 16; the decision record is [ADR-0115](../adr/0115-m9-professional-decisions.md).
`SPEC.md` and `README.md` are NOT edited (no authorisation for M9). **Where this file and the code disagree, the code wins and this file is the bug.**

## 1. Scope and the defaults taken

**In:** clients (the `entities.client` column), sessions (`kind: 'session'`), consent texts and the consent flow, the disclaimers library, reports (print view, "Save as PDF"), retention (per-client policy, monthly job), subject access (export zip, delete), per-client audit, the ICS feed of sessions, `images_in_report`. **Out:** payments and booking (link fields only), outbound webhooks, field encryption of anything but `client.contact`, a workspace (shared client book) model (multi-user plan 1.1, scenario "staff share a client book"), any MCP tool or resource for clients, sessions, reports or consent texts.

| # | Default taken | Why |
|---|---|---|
| D1 | **PDF = the print view plus the browser's "Save as PDF"**, no PDF library, no Chromium in the image. The e2e proves it with `page.pdf()` like `m74-chart-card-print.spec.ts`. | OPEN-QUESTIONS M7-8 (answered, default a). SPEC 13 allows "browser print CSS as fallback". |
| D2 | **No Handlebars.** The report is a fixed Svelte print template. The only editable text is the disclaimers library (and the practitioner's name). The template has an integer `template_version`. | A user-edited template engine is an injection surface; nothing in the report may be authored by the app (P2). |
| D3 | **A report is a row of its own (`reports`), not an `attachments` row.** It holds a frozen JSON snapshot. | `attachments` is content-addressed image storage (sha, ext, width); a frozen snapshot needs none of it. The `report` value in `attachments.kind` stays unused. |
| D4 | **`client.contact` is the only encrypted field** (AES-256-GCM, key `SESHATLAS_FIELD_KEY`, 32 bytes base64). No key: writing a contact answers 409 `FIELD_KEY_REQUIRED` and says what to set; reading never fails, an encrypted value with no key shows as "locked". Stored as `enc:v1:<base64 iv|ciphertext|tag>`. Mirror and backup carry the stored (ciphertext) string; the subject export decrypts it. | SPEC 14.4. Consent texts and the other client fields are not encrypted (see D5, D6). |
| D5 | **Consent texts are policy, not personal data**: stored plain, immutable once written, a new version is a new row, identified by `text_hash` (sha256 of the body). | SPEC 14.4 lists "consent texts" for encryption; a template holds no client data. Deviation recorded in ADR-0115. |
| D6 | **`intake_notes` and `referral_source` are plain text.** They never enter a bundle, an MCP result, a statistic or the chart egress (omission, plus a canary test). | They are the owner's own notes about the person, as `entities.summary` is. |
| D7 | **The gate is not rewritten.** `mayExport` and `resolveProfile` (client needs `llm_export === true`, floor `pseudonymize`) stay the decision. M9 adds a `professional.enabled` switch (default false). When on, `POST /api/entities/:id/consent` for a client with `llm_export: true` must cite an existing `text_version` and a `channel`, else 422 `CONSENT_TEXT_REQUIRED`. | SPEC 13 consent flow; the existing gate (`entities/store.ts` `gateOf`, `llm/bundle.ts`, `mcp/ctx.ts`) already enforces refusal. The switch keeps today's one-person experience unchanged. |
| D8 | **A consent given for an older text version still counts.** The client page shows "the consent text changed since (v2, now v3)" and offers to record again. | The client agreed to what they read. Blocking would silently cut off exports. |
| D9 | **A session needs a client querent** (an entity with `is_client`). Fee is a number with at most 2 decimals and an ISO-4217 `currency`; both optional. | SPEC 13. A session without a client has no report audience. |
| D10 | **Purging a client deletes every report of that client** and rewrites the text fields of its sessions (`session.client_visible_summary`, `session.booking_ref`) with the same replacer as the reading text. Tombstones and audit rows stay (SPEC 13, "Retention"). | A frozen report holds the client's name; keeping it would defeat the purge. |
| D11 | **Retention never deletes by itself.** A monthly job writes the audit event `retention.due` (counts and entity ids) and the web shows the list; purge stays the existing typed-confirmation flow. | SPEC 13: "purge requires confirmation". |
| D12 | **`images_in_report` default**: true for built-in decks; for an imported deck it follows the same default as `images_in_bundle` (false for imported commercial decks, SPEC 6.1). The report shows card names only when it is false. | SPEC 13 and 6.1; the field is in `schemas/common.v1.json` but no code reads it. |
| D13 | **Report text is only person-written text**: `session.client_visible_summary`, accepted interpretations the person ticks (`status = 'accepted' AND deleted_at IS NULL`), the person's follow-up text, the disclaimers. Nothing the app composes, ranks or picks (P1, P2, P10). | Product rules. |
| D14 | **No new MCP surface.** A test (section 9) keeps clients' contact, intake notes, consent texts, sessions' fee and reports out of every tool and resource. | P7. |

Owner questions raised (OPEN-QUESTIONS section "M9 (Professional)", M9-1 to M9-8): the defaults above stand until the owner answers.

## 2. Data model (one migration, `0013_m9_professional`, one writer)

Portable column kinds only (`text`, `integer`, `real`, `bool()`, `json()`; AGENT-RULES "Database portability"). Every new table has `user_id TEXT NOT NULL` and an index that starts with it (MU consequence, multi-user plan 6.3). Child rows are owned through a parent that has it.

| Table / column | Definition |
|---|---|
| `consent_texts` (new) | `id` text pk (UUIDv7), `user_id` (FK users), `version` integer (1, 2, ...), `title` text (1-200), `body` text (1-20000), `text_hash` text (sha256 hex of `body`), `created_at` text. Unique `(user_id, version)`. Never updated, never deleted (a retired text stays so the history resolves). |
| `consent_records` (extend, additive, nullable) | `text_version` integer, `text_hash` text, `channel` text enum `in_person | online | email | paper | other`. Existing columns and rows unchanged. |
| `reports` (new) | `id` text pk, `user_id`, `reading_id` (FK readings, cascade), `entity_id` (the client; plain text, no FK, so a purge can find it), `template_version` integer, `title` text, `content` json (the frozen snapshot, section 5), `created_at`, `deleted_at` null. Index `(user_id, reading_id)`, index `(user_id, entity_id)`. |
| `entities.client` (existing json column, was "unused") | `{ contact: string \| null (stored encrypted), preferred_language: string \| null (BCP 47, 2-35), intake_notes: string \| null (up to 5000), referral_source: string \| null (up to 200), purge_after_months: integer \| null (1-240) }`. Valid only when `is_client` is true. |
| `readings.session` (existing json column) | `{ duration_min: integer \| null (1-1440), mode: 'in_person' \| 'online' \| 'email' \| 'recorded', fee: number \| null (0 to 1e9, 2 decimals), currency: string \| null (3 capital letters), booking_ref: string \| null (up to 500), client_visible_summary: string \| null (up to 5000) }`. Required and only valid when `kind = 'session'`. |
| `settings.professional` (new key of the settings document) | `{ enabled: boolean (default false), practitioner_name: string \| null (up to 200), disclaimers: Disclaimer[] (up to 10) }`, `Disclaimer = { id: string (stable slug 1-40), title: string (1-120), body: string (1-2000), in_reports: boolean }`. |

No existing migration is edited. The migration is written under `apps/server/drizzle/.lock` (AGENT-RULES). `corepack pnpm portability` stays green; a new baseline entry needs a reason.

## 3. API (one writer adds every spec in `packages/core/src/api/routes.ts`, slice A)

All routes: `session` auth, CSRF on writes, scoped by `uid(req)`, fetch then compare owner then answer the same 404 for "foreign" and "missing". Types live in `packages/core/src/domain/professional.ts` (zod, storage and write forms) and `packages/core/src/api/views/professional.ts` (views); the existing `domain/entity.ts`, `domain/reading.ts`, `domain/settings.ts` and `api/views/entities.ts`, `readings.ts` change additively.

| Route | What |
|---|---|
| `PATCH /api/entities/:id`, `POST /api/entities` (existing) | Accept `client` (a `ClientWrite`; `contact` is plaintext on the wire, stored encrypted). `EntityView.client` returns `ClientView` (`contact` decrypted for the owner, or `null` and `contact_locked: true` when the key is missing or wrong). Errors: 422 `CLIENT_REQUIRED` (`client` on a non-client), 409 `CLIENT_DATA_PRESENT` (`is_client: false` while `client` is non-null and the patch does not send `client: null`), 409 `FIELD_KEY_REQUIRED`. |
| `POST /api/readings`, `PATCH /api/readings/:id` (existing) | `kind` may be `session`; `session` is the `SessionFields` object. Errors: 422 `SESSION_FIELDS_REQUIRED`, 422 `SESSION_CLIENT_REQUIRED` (querent is not a client), 422 `SESSION_ONLY` (`session` on another kind). A session is a reading in every other respect (revisions, trash, search, export). |
| `GET /api/consent-texts` | `{ items: ConsentTextView[] }`, newest version first, `body` included. |
| `POST /api/consent-texts` | `{ title, body }` creates the next version. 201. Same body twice in a row answers 409 `CONSENT_TEXT_UNCHANGED`. |
| `POST /api/entities/:id/consent` (existing) | `RecordConsent` gains `text_version?` and `channel?`; see D7. `ConsentRecordView` gains `text_version`, `text_hash`, `channel`. `EntityConsentState` gains `current_text_version` and `text_changed: boolean` (D8). |
| `PATCH /api/settings` (existing) | Accepts `professional`. Disclaimer ids must be unique (422 `DISCLAIMER_DUPLICATE`). |
| `POST /api/readings/:id/reports` | Body `{ interpretation_ids: Id[], include_followups: boolean, include_fee: boolean, disclaimer_ids: string[] }`. Builds and stores the snapshot, 201 `ReportView`. 422 `REPORT_NOT_SESSION` for a reading that is not a session; 422 `REPORT_NOTHING_SELECTED` when the summary is empty and no interpretation is ticked; ids that are not accepted interpretations of this reading answer 422 `INTERPRETATION_NOT_ACCEPTED`. Audit `report.create`. |
| `GET /api/readings/:id/reports`, `GET /api/reports/:id`, `DELETE /api/reports/:id` | List (newest first), read, delete (hard; audit `report.delete`). |
| `GET /api/clients/retention` | `{ due: RetentionRow[], upcoming: RetentionRow[] }` computed live (section 6). |
| `GET /api/entities/:id/subject-export` | The zip (section 7). Audit `entity.subject_export`. Only for `is_client` entities (409 `NOT_A_CLIENT`). |
| `GET /api/entities/:id/audit` | `{ items: ClientAuditItem[], next_cursor }`, merged timeline (section 8). Only for clients. |
| `GET /api/feeds/checkins.ics` (existing) | Adds one `VEVENT` per live session (section 6.1). |

Error codes are stable strings in `packages/core/src/errors.ts` (the existing registry); each answers with the existing problem-document shape.

## 4. Field crypto and configuration

- `apps/server/src/auth/field-crypto.ts` (inside the randomness guard's allowed path `apps/server/src/auth/`; no allow-list change): `parseFieldKey(env)`, `encryptField(key, plaintext)`, `decryptField(key, stored)`, the `enc:v1:` envelope, a fresh 12-byte IV per call from `node:crypto`. Tampered or wrong-key ciphertext throws `FieldDecryptError`, which maps to `contact_locked: true`, never a 500.
- `SESHATLAS_FIELD_KEY` joins `Config` (`apps/server/src/config.ts`): absent is allowed; a malformed value (not 32 bytes of base64) stops the server at boot with a plain message (like the other config errors). `docs/DEPLOY.md` and the Settings page say what the key protects and that losing it loses the contacts.
- The key is never logged and never stored in the database, the mirror or a backup. `REDACT_PATHS` gains `*.contact`.

## 5. The report

- `content` (frozen at creation, versioned by `template_version`, now 1): `{ title, created_at, practitioner_name | null, client: { name }, session: { occurred_at, tz, duration_min, mode, fee? (only if include_fee) }, spread: { id, name, positions: [{ key, label, card_key | null, orientation, card_name, image_ref | null }] }, summary | null, interpretations: [{ id, body, position_key | null }], followups: [{ text }]?, disclaimers: [{ id, title, body }] }`.
- `image_ref` is filled only when the deck's `export_policy.images_in_report` is true (D12). The web print view draws the spread from `positions`; it does not recompute anything.
- The print view is the web route `/readings/[id]/report/[rid]` (bare page like `/entities/[id]/chart/print`: no shell chrome, light palette, `@media print` rules, a Print button that calls `window.print()`, and **printing is not an export**: no record is written by the button).
- A report is never sent anywhere by the app. It is not added to a bundle, a mirror reading file or an MCP result. The mirror carries `reports` in a new `reports/` area of the plain-file mirror only if the slice owner can do it additively; otherwise reports are listed in the open items (they are regenerable from the reading). Decision for slice B2: **omit reports from the mirror in M9**, record it in the status file.

## 6. Retention and the monthly job

- Reference date of a client = the latest of: `occurred_at` of any live reading or session that has the client as querent or mention, the entity's `created_at`. Due when `reference + purge_after_months` (calendar months, owner zone) is on or before today. `upcoming` = due within the next 60 days.
- `JobKind` gains `retention` (`apps/server/src/jobs/run.ts`, `scheduler.ts`). It runs once per month: at the backup slot on the first day of the month in the owner's zone (the scheduler's existing "one attempt per slot, restart-safe" rule; `lastScheduledSlot` reads the audit rows). It writes `retention.due` (`details: { count, entity_ids }`) when `count > 0`, nothing otherwise. It never touches data.
- The web shows the list in Settings and as a quiet banner on the clients' page; "Review" opens the client with the purge flow.

### 6.1 ICS

One `VEVENT` per live session (`kind = 'session'`, `deleted_at` null) from 7 days ago onward: `UID <reading id>@seshatlas-session`, `DTSTART` = `occurred_ms`, `DTEND` = start + `duration_min` (30 min when null), `SUMMARY` fixed "Seshatlas session", `DESCRIPTION` and `URL` link to `<origin>/readings/<id>`, `TRANSP OPAQUE`. No name, question, fee or summary (the existing rule: calendar apps sync to third parties, P7).

## 7. Subject access

`GET /api/entities/:id/subject-export` returns a zip built with `fflate` (as `entities/export.ts` does): `README.txt` (what is inside, the date, the app version), `client.yaml` (the entity with the decrypted `contact`, consent history with text versions and hashes), `consent-texts/v<N>.md` for each version the client's records cite, `readings/<id>.yaml` and `readings/<id>.md` for every live reading or session that has the client as querent or mention (the same renderers as the mirror), `reports/<id>.html` (a standalone, script-free HTML of each snapshot), `attachments/<sha>.<ext>` for the client's own and its readings' photos, `audit.csv` (the section 8 timeline). It is written for the person it is about: names of OTHER people not linked to the client are redacted as in the owner's pseudonymized export (decision 13). Deleting: the existing typed-confirmation purge (trash, then `POST /api/entities/:id/purge`), extended per D10; the client page links the two steps and says what exactly will happen.

## 8. Per-client audit timeline

`ClientAuditItem = { at, kind: 'export' | 'mcp' | 'report' | 'consent' | 'subject_export' | 'retention', summary (a fixed phrase key, never user text), ref: { type, id } | null, actor }`. Sources: `export_records` whose `entity_ids` contain the client (kind `export`, or `mcp` when `destination` starts with `mcp:`), `consent_records`, `audit_events` with action `report.create`, `report.delete`, `entity.subject_export`, `retention.due` where the client id is in `target_id` or `details.entity_ids`. Keyset cursor on `(at, id)`, limit 1-200, default 50.

## 9. Tests every slice owes, and the cross-cutting ones (slice G)

- Per slice: behaviour tests beside the code; a cross-user test for each new route (user B, a second `users` row inserted by hand as `attachments.test.ts:299` does, gets the same 404 as for an unknown id and no canary in any list).
- Canary test (P7, D6, D14): a canary string in `contact`, `intake_notes`, `referral_source`, `booking_ref`, `fee`, a report body and a consent text appears in no bundle, no MCP tool or resource result, no statistic, no chart egress, no log line; and the contact appears in the mirror only as `enc:v1:` ciphertext. (Correction 2026-11-19, from B2: the mirror's reading file DOES carry a session's `fee`, `booking_ref` and `client_visible_summary`, because a restore must round-trip them and the mirror is the owner's own plain-file copy of the diary, like the reading text. The canary rule for the mirror therefore covers `contact` only.)
- P10: a report cannot select a `pending` or `rejected` interpretation; no new route accepts an agent origin.
- Purge: after purging a client, no string of that client remains in `db.sqlite` (hex scan like the D1 purge test), no report, no session text, and the tombstone and audit row remain.
- The generated cross-user matrix of MU.0 will cover these routes; each route spec carries the same one-line comment `// M9: scoped by uid` so MU.0's triage can find them.

## 10. Slices (disjoint paths; a path has one writer at a time)

| Slice | Owns | Delivers |
|---|---|---|
| **A** foundation (first, alone) | `apps/server/drizzle/*` (the one migration), `apps/server/src/db/schema.ts`, `apps/server/src/auth/field-crypto.ts` (+test), `apps/server/src/config.ts`, `packages/core/src/domain/professional.ts`, `packages/core/src/api/views/professional.ts`, `packages/core/src/api/routes.ts` (all specs of section 3), `packages/core/src/errors.ts`, the additive edits to `domain/entity.ts`, `domain/reading.ts`, `domain/settings.ts`, `api/views/entities.ts`, `api/views/readings.ts`, stub handlers in `apps/server/src/professional/{consent-texts,reports,lifecycle}.ts` that answer 501 `NOT_IMPLEMENTED`, wiring in `apps/server/src/app.ts` | `corepack pnpm check` green with stubs; `docs/DEPLOY.md` paragraph on the key |
| **B1** entities side | `apps/server/src/entities/{store,routes,page,list,views}.ts` (client fields, consent extension), `apps/server/src/professional/consent-texts.ts`, `apps/server/src/mirror/entity-file.ts` and the entity side of `mirror/{export,import}.ts` (client json, consent columns) | clients, consent texts, consent flow, `FIELD_KEY_REQUIRED` |
| **B2** readings side | `apps/server/src/readings/{store,views,routes}.ts` (session), `apps/server/src/professional/reports.ts`, `apps/server/src/llm/loops.ts` (ICS), `apps/server/src/packs/views.ts` and `packages/core/src/api/views/packs.ts` (`images_in_report`), the reading side of `mirror/{reading file,import}` | sessions, reports, ICS, `images_in_report` |
| **B3** lifecycle | `apps/server/src/professional/lifecycle.ts`, `apps/server/src/jobs/{run,scheduler}.ts`, `apps/server/src/entities/{export,purge}.ts` | retention route and job, subject export, per-client audit, purge extension |
| **W1** web clients and sessions | `apps/web/src/lib/professional/` (clients, sessions form, consent flow), `entities/EntityForm.svelte`, `EntityDetail.svelte`, `ExportsCard.svelte` (additive), `routes/clients/`, `reading/` draft for `session`, `i18n/*/professional.ts` (area `professional`) | the screens |
| **W2** web settings | `apps/web/src/lib/settings/Professional*.svelte`, `routes/settings/consent-texts/` | professional switch, practitioner name, disclaimers, consent texts |
| **W3** web report and lifecycle | `routes/readings/[id]/report/`, `lib/professional/report/`, the client page cards for retention, subject access and audit | print view, retention banner, export and delete flow |
| **G** e2e and review | `e2e/tests/m9-*.spec.ts`, the canary and purge tests, `docs/security-review.md` section, ADRs, status files | acceptance of section 11 |

Order: A; then B1, B2, B3 in parallel (three writers); then W1, W2, W3 (three writers; W1 after B1 and B2 land, W2 after A, W3 after B2 and B3); then G. Every writer commits its own paths (AGENT-RULES "Commit as you go") when its focused tests, Biome and typecheck pass.

## 11. Acceptance (SPEC 16, M9 row, and what we add)

1. A report PDF is generated: the e2e opens the print view and `page.pdf()` returns bytes that start with `%PDF-`.
2. Subject export and delete pass end to end: export the zip (contents checked), delete the client, nothing remains (section 9).
3. A client's consent is recorded against a text version and a channel; a consent-less client stays blocked at the bundle and MCP gate; an edited text shows "changed since".
4. Retention: a client past its policy appears in `GET /api/clients/retention` and in the monthly job's audit row; nothing is deleted by itself.
5. `corepack pnpm check` green, `corepack pnpm e2e` green for the new specs, axe clean in en and zh-CN at phone width, en and zh-CN complete and `i18n:zh-tw` run.
6. A one-person instance that never switches `professional.enabled` on sees no new screen and no new required field.

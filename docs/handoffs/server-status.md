# Server status (apps/server)

Kept current by the server agent. Last update: every M1 + M2 contract route implemented; mirror, backup and CLI data commands done.

## Start it

```sh
corepack pnpm install
corepack pnpm --filter @seshatlas/server dev        # port 8731, data in ./.data (repo root), dev secret generated
SESHATLAS_DEV_PASSPHRASE='dev passphrase 123' corepack pnpm --filter @seshatlas/server dev   # user pre-created (dev only)
SESHATLAS_WEB_DIR=apps/web/build corepack pnpm --filter @seshatlas/server dev                # also serve the web build
```

Production (`SESHATLAS_ENV` unset or `production`) refuses to start without `SESHATLAS_SESSION_SECRET`
(>= 32 chars, or `SESHATLAS_SESSION_SECRET_FILE`); exit code 78. Container: `docker build -f deploy/Dockerfile -t seshatlas .`
(verified: non-root, read-only rootfs, healthcheck healthy). Env vars and layout: `apps/server/README.md`.

## Web dev server (Vite on 5173 proxying `/api`)

State-changing requests need the CSRF header **and** a same-origin `Origin` / `Sec-Fetch-Site`. The server
derives its origin from `Host` (or `SESHATLAS_PUBLIC_URL`). `apps/web/vite.config.ts` proxies with
`changeOrigin: false`, which works; otherwise start the server with `SESHATLAS_ALLOWED_ORIGINS=http://localhost:5173`.

Cookies are `HttpOnly; SameSite=Lax; Path=/`: `seshatlas` / `seshatlas-pre` over http, `__Host-seshatlas` /
`__Host-seshatlas-pre` + `Secure` over https. The client never reads them.

## Setup code (web must implement)

A fresh instance can no longer be claimed by whoever reaches it first (ADR-0014, docs/security-review.md S1).

- `GET /api/session` in the `needs_setup` state now carries `setup_code_required: boolean`.
- When it is `true`, the setup screen shows one more text field, "Setup code", with help text along the lines
  of "Printed in the server log when Seshatlas starts (`docker compose logs seshatlas`), or the value of
  `SESHATLAS_SETUP_TOKEN`." Send it as `setup_code` in `POST /api/setup` (`SetupBody`, optional, max 256). Leave
  the field out when `setup_code_required` is `false` (local development on localhost).
- A missing or wrong code is `401 SETUP_CODE_INVALID` (new code; show it on the field and keep the other
  inputs). Repeated wrong codes give `429 RATE_LIMITED` with `Retry-After`, like login.
- The code is required in production mode, behind an https `SESHATLAS_PUBLIC_URL`, when the operator set
  `SESHATLAS_SETUP_TOKEN`, and whenever the request does not come straight from loopback (non-loopback `Host`,
  peer or forwarded headers). The generated code looks like `3f9a-c2d1-07be-5a44-e910` and changes on every
  restart until setup is done; it is accepted with surrounding spaces, otherwise exactly.

## curl sequence

```sh
B=http://localhost:8731; J=/tmp/jar
CSRF=$(curl -s -c $J -b $J $B/api/session | jq -r .csrf_token)            # pre-session token
CSRF=$(curl -s -c $J -b $J -H "origin: $B" -H "x-csrf-token: $CSRF" -H 'content-type: application/json' \
  -d '{"name":"Ada","passphrase":"correct horse battery staple","tz":"Asia/Kuala_Lumpur"}' \
  $B/api/setup | jq -r .csrf_token)                                         # 201, logged_in, new token
curl -s -c $J -b $J -H "origin: $B" -H "x-csrf-token: $CSRF" -H 'content-type: application/json' -d '{
  "kind":"reading","method":"tarot","occurred_at":"2026-10-31T17:48:00+08:00","tz":"Asia/Kuala_Lumpur",
  "question":"Beta now or later?","deck_ref":"rws-1909@1.0.0","spread_ref":"three-card@1.0.0",
  "placements":[{"role":"position","position_key":"p1","card_ref":"rws-1909/pentacles-08","sequence":1},
                {"role":"position","position_key":"p2","card_ref":"rws-1909/swords-02","rotation_deg":180,"sequence":2}]
}' $B/api/readings                                                          # 201 ReadingDetail
curl -s -b $J "$B/api/readings?limit=5"
curl -s -b $J "$B/api/decks/rws-1909%401.0.0/cards/major-18/image?size=thumb" -o moon.webp
```

`GET /api/session` returns a `csrf_token` in every state; `setup`, `login`, `logout` and the passphrase
change return the next one. Login and passphrase change rotate the session.

## Implemented (every contract route)

- Ops: `/healthz`, `/readyz` (ready once a deck is installed). Unknown `/api/*` -> problem+json 404, wrong method -> 405 + `Allow`.
- Session, setup (needs the one-time setup code outside local dev, see above), login (Argon2id; throttled:
  429 `RATE_LIMITED` + `Retry-After`), logout,
  **`POST /api/session/passphrase`** (new, see below).
- Settings `GET/PUT`; ICS feed enable/rotate/disable (`settings.ics_feed_url`).
- Packs: built-ins installed at boot through the user-pack path (`rws-1909@1.0.0`, all spreads,
  `default-prompts@1.0.0`); decks, deck detail, meanings with provenance, card/back images (WebP; pinned refs
  cached `immutable`), atlas slices, spreads, packs, prompts, personal overlay, `POST /api/packs/import`
  (zip; `PACK_INVALID` with located issues, `PACK_CONFLICT` -> retry with `on_conflict: replace|rename`,
  `PACK_ALREADY_INSTALLED`).
- Readings: create, detail, list (all SPEC §8.5 filters, opaque cursors, `q`), patch with
  `expected_revision`, revisions, trash, restore, purge (typed `shortId`, tombstone, audit event).
- Attachments: upload (JPEG/PNG/WebP/AVIF; re-encoded to WebP, orientation applied, metadata stripped,
  GPS always), file, thumb, delete, restore. HEIC is refused (415): convert on the client.
- Search, tags, card page, calendar. CJK works; snippets are plain text with highlight offsets.
- LLM loop: bundle preview (no record), exports (ExportRecord + audit event), interpretations (manual,
  paste with trailer extraction and `export_record_id` provenance), invented-card flags, rating/edit,
  soft delete/restore, manual predictions, prediction edit/withdraw, follow-ups (status derivation),
  open loops, ICS feed.
- Mirror: `POST /api/mirror/export` writes `<data>/mirror` (SPEC §14.3, ADR-0009; trashed readings under
  `trash/`). `seshatctl export mirror <dir>`, `import mirror <dir>` (empty data dir only; the imported user
  has no passphrase, so the app shows `needs_setup` and setup sets one while keeping imported settings except
  name, tz and locales) and `backup [dest]` (`VACUUM INTO` + attachments + thumbs + packs, `.tar.gz`, 0600).
  Round trip tested: identical re-export bytes, identical reading JSON, identical bundle hashes.
- Sessions: `GET /api/sessions`, `DELETE /api/sessions/:id`, `POST /api/sessions/revoke-others` (ADR-0025).
- Backups: `GET /api/backups` (schedule, last backup and mirror runs, the archives), `POST /api/backups/run`; the
  in-process nightly scheduler (backup + mirror at `backup_time`, default 03:30, retention `backup_keep`, default 7;
  Settings `backup_enabled`, `backup_time`, `backup_keep`), `age` encryption with `SESHATLAS_BACKUP_AGE_RECIPIENT`
  and `seshatctl backup decrypt` (ADR-0025). Lookups: `GET /api/entity-names?ids=`, `GET /api/birth/lunar-to-solar`.
- M3 (entities, stats, providers) is built: see `server-m3-status.md`. Not built: MCP/OAuth are another work
  package.

## Performance (SPEC §14.6, opt-in test `SESHATLAS_PERF=1 ... src/perf`)

10 000 readings / 100 000 placements (seeded through the real write path, FTS included, 15 s), Apple
silicon laptop, file database in WAL mode: search p95 **17 ms** (150 requests: `/api/search` and
`/api/readings?q=` with filters, English, Chinese 2- and 3-character, card names), filtered list p95
**6 ms**, bundle preview p95 **8 ms** with 20 related readings. Targets: 200 ms and 300 ms.

## Notes for web

- The HTML CSP is `script-src 'self'` plus the SHA-256 of each inline `<script>` the server finds in the
  served HTML (SvelteKit hash mode works without `'unsafe-inline'`); `style-src 'self'` plus hashes of
  inline `<style>` elements. Inline `style="..."` attributes in markup are blocked: use classes or CSSOM.
- Scripts (`.js`, `.mjs`, so `/service-worker.js`) are served with the document CSP without hashes
  (`default-src 'self'`, `connect-src 'self'`, no `sandbox`), so the service worker can fetch same-origin;
  other non-HTML files keep `default-src 'none'; sandbox`. Offline reading verified in Chromium on the build.
  `frame-ancestors 'none'`, `Permissions-Policy: camera=(self), geolocation=(self)`.
- Default content locale chain is `zh-CN, zh-TW, en`, so names and labels arrive in Chinese where the pack
  has them (`name_i18n` carries every locale).
- A trashed reading still opens by id (`deleted_at` set); every list, search and other surface hides it.
  `PATCH`, attachments and interpretations on a trashed reading are 404 (restore first).
- `mentions` and entity querents are accepted since M3; see docs/handoffs/server-m3-status.md.
- Line spreads: `GET /api/spreads/:ref?cards=N`; reading detail expands them to the number of position cards.
- Bundle errors: unknown template -> 422 `REFERENCE_INVALID` (`TEMPLATE_UNKNOWN`); consent refusal ->
  409 `CONSENT_REQUIRED` (cannot happen before M3 entities).
- "Related readings" in bundles = readings sharing a tag (or an entity querent / mention in M3); with
  querent `self` and no tags the section is empty by design.
- The ICS feed shows a generic "Seshatlas check-in" with a link back, never prediction text (P7: calendars
  sync to third parties).

## Contract changes made by the server agent (all additive)

0. Operations work (ADR-0025): `GET /api/backups`, `POST /api/backups/run` (201), `GET /api/sessions`,
   `DELETE /api/sessions/:id`, `POST /api/sessions/revoke-others`, `GET /api/entity-names`,
   `GET /api/birth/lunar-to-solar` (views in `api/views/ops.ts`); new codes `JOB_RUNNING` (409),
   `SESSION_CURRENT` (409), `BACKUP_FAILED` (500); `Settings` gains `backup_enabled`, `backup_time`, `backup_keep`
   (defaults apply when absent, so older documents and mirrors load); `sessions.ip_coarse` (migration 0004).

1. `POST /api/session/passphrase` with body `ChangePassphraseBody { current, passphrase }` (in
   `api/views/session.ts`), response `SessionInfo`, error `AUTH_FAILED`. Revokes every other session and
   rotates this one.
2. `CONSENT_REQUIRED` (409, "An entity in this export has not consented to LLM export.") in `ERRORS`
   (`packages/core/src/errors.ts`, at the orchestrator's request) and in the `errors` of
   `POST /api/readings/:id/bundle-preview` and `POST /api/readings/:id/exports`.
3. `BundleJson` in `api/views/llm.ts` is now the bundle module's strict `BundleSidecar` (requested by
   LLM-core); parity tests green.

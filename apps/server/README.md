# @seshatlas/server

The Seshatlas server: a Hono API over the route contract in `@seshatlas/core`, SQLite (better-sqlite3 +
Drizzle, FTS5), Argon2id auth, photo attachments, pack installation, the LLM loop (bundles, exports,
paste-back, predictions, follow-ups, ICS), entities with `@` mentions, consent and per-entity
export/purge, statistics, lunar/moon context snapshots, and the plain-file mirror. It serves the built
web app. It never draws, shuffles or picks a card (P1) and never writes interpretation text (P2). M3
routes and UI notes: `docs/handoffs/server-m3-status.md`; decisions: ADR-0017.

## Run

```sh
corepack pnpm --filter @seshatlas/server dev       # tsx watch, port 8731, data in ./.data, dev secret generated
SESHATLAS_DEV_PASSPHRASE='dev passphrase 123' corepack pnpm --filter @seshatlas/server dev   # pre-created user (dev only)
corepack pnpm --filter @seshatlas/server build     # esbuild bundle -> dist/ (main.js, drizzle/, built-in packs)
cd apps/server/dist && npm ci --omit=dev --ignore-scripts && SESHATLAS_SESSION_SECRET=... node main.js
docker build -f deploy/Dockerfile -t seshatlas .   # see deploy/docker-compose.yml + deploy/Caddyfile
#   pin the base image: --build-arg NODE_IMAGE=node:24-bookworm-slim@sha256:<digest> (see the Dockerfile header)
```

Tests: `corepack pnpm exec vitest run --project server` (repo root). Performance (opt-in, seeds 10 000
readings): `SESHATLAS_PERF=1 corepack pnpm exec vitest run --project server src/perf`.

## Environment

| Variable | Default | Notes |
|---|---|---|
| `SESHATLAS_ENV` | `production` (unless `NODE_ENV` says otherwise) | `development` / `test` relax the secret requirement |
| `SESHATLAS_DATA_DIR` | `/data` (prod), `.data` (dev) | db.sqlite (0600, WAL), attachments/, thumbs/, packs/, cache/, mirror/ (all 0700) |
| `SESHATLAS_SESSION_SECRET` / `_FILE` | required in production | >= 32 chars; HMAC key for CSRF and ICS tokens (ADR-0007) |
| `SESHATLAS_PUBLIC_URL` | none | https here makes cookies `Secure` + `__Host-`, sets HSTS and the CSRF origin |
| `SESHATLAS_TRUST_PROXY` | `false` | trust the last `X-Forwarded-For/Proto` entry (exactly one proxy, e.g. Caddy) |
| `SESHATLAS_ALLOWED_ORIGINS` | none | extra CSRF origins (a dev server proxying `/api`) |
| `SESHATLAS_HOST`, `SESHATLAS_PORT` | `0.0.0.0` prod / `127.0.0.1` dev, `8787` (8731 in `dev`) | |
| `SESHATLAS_WEB_DIR` | none | adapter-static output to serve (SPA fallback, strict CSP) |
| `SESHATLAS_DEFAULT_TZ`, `SESHATLAS_LOCALE_CHAIN`, `SESHATLAS_UI_LOCALE` | `Asia/Kuala_Lumpur`, `zh-CN,zh-TW,en`, `en` | first-run defaults |
| `SESHATLAS_LOG_LEVEL` | `info` | pino; cookies, tokens, passphrases and bodies are never logged |
| `SESHATLAS_DEV_PASSPHRASE` | none | development only; refused in production; creates the admin `dev` when nobody has set up |
| `SESHATLAS_MAX_USERS` | `10` | integer 1 to 100: how many accounts this instance may hold (ADR-0116). Read at boot; invitations (MU.2) enforce it, and `1` keeps the app as a one-person diary with no People screen and no invitations. A malformed value stops the boot |
| `SESHATLAS_SETUP_TOKEN` / `_FILE` | none (a code is generated and logged at boot) | >= 16 chars; the first-run setup code (ADR-0014) |
| `SESHATLAS_MIGRATIONS_DIR` | auto | where `drizzle/` lives if not next to the code |
| `SESHATLAS_PROVIDERS` | `lunar,moon` | context providers computed when a reading is saved; empty = none; an unknown id stops the boot |
| `SESHATLAS_BACKUP_AGE_RECIPIENT` / `_FILE` | none (backups are plain) | public `age` key(s) (`age1...`, whitespace or comma separated, `#` lines allowed) every backup is encrypted to; an invalid key stops the boot; see "Backups" below |
| `SESHATLAS_SOURCE_URL` | none | https URL where you offer the source code of this running version (AGPL-3.0-or-later section 13: required if other people use your server, your changes included); the About page links to it, and with no value it tells visitors that you owe them one. The licence text is served at `/LICENSE` and `GET /api/about` reports both. See `docs/LICENSING.md` |

M4 (MCP and OAuth, ADR-0021, ADR-0022; routes and payloads in `docs/handoffs/server-m4-status.md`):

| Variable | Default | Notes |
|---|---|---|
| `SESHATLAS_MCP_ENABLED` | unset (empty counts as unset) | **Off by default** (ADR-0029). Unset: two switches decide, read per request: the instance's (an administrator's `PUT /api/mcp/enabled`, stored in `instance_settings.mcp_available`, default off; discovery, registration, authorize and `/mcp` answer only while it is on) and each account's own (`PUT /api/me/mcp`, stored in the account's settings row, default off; checked once the token or the signed-in person is known, so an account with its own switch off meets an off server). On an instance with one account `PUT /api/mcp/enabled` moves both, as before accounts existed. `true` / `false`: operator override in either direction, for both levels at once; it locks both switches (`PUT /api/mcp/enabled` and `PUT /api/me/mcp` are `409 MCP_LOCKED_BY_OPERATOR`; `GET /api/mcp/status` shows `source: operator`). Off = `404` problem+json on `/mcp`, `/oauth/*`, the OAuth `.well-known` documents; clients and tokens are kept but unusable |
| `SESHATLAS_PUBLIC_URL` | none | **must be https** for hosted connectors (claude.ai, ChatGPT): it becomes the OAuth issuer and `<url>/mcp` the token audience. Without it OAuth is off (404); local stdio tokens still work |
| `SESHATLAS_OAUTH_REDIRECT_ALLOW` | none | extra redirect URI patterns a client may register (comma list, `*` = port or path rest, https or http loopback only) |
| `SESHATLAS_OAUTH_REDIRECT_DEFAULTS` | `true` | `false` drops the built-in patterns (claude.ai, claude.com, chatgpt.com, loopback) |
| `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT` | `true` | RFC 8252 section 7.3 (ADR-0035): a loopback redirect URI matches on any port; scheme, host (`localhost`, `127.0.0.1` and `[::1]` are three different hosts) and path stay exact, and a host that is not loopback never gets this. `false` = the registered port, exactly |
| `SESHATLAS_MCP_ALLOWED_HOSTS` | none | extra host names accepted in `Host` at `/mcp` (public host, loopback and IP literals are always accepted) |

M9 (Professional, ADR-0115; the contract is `docs/handoffs/m9-contracts.md`):

| Variable | Default | Notes |
|---|---|---|
| `SESHATLAS_FIELD_KEY` / `_FILE` | none | 32 random bytes as base64 (`openssl rand -base64 32`); AES-256-GCM key for a client's contact (SPEC §14.4). Absent is allowed: a contact then cannot be saved (`409 FIELD_KEY_REQUIRED`) and a stored one shows as locked. A value that is not 32 bytes of base64 stops the boot, without echoing it. The key is never logged and never stored in the database, the mirror or a backup (they carry the ciphertext): **lose the key and the contacts are gone**, the rest is unaffected. See `docs/DEPLOY.md` |

M11 (optional PostgreSQL 19; plan `docs/ideas/m11-postgres.md`). The settings are read and checked at boot, and a malformed one
stops it without echoing the value. With the URL set the diary lives in PostgreSQL: `docs/POSTGRES.md` is the operator guide and says
what is not supported yet. Each setting below the URL needs the URL: set alone, it stops the boot.

| Variable | Default | Notes |
|---|---|---|
| `SESHATLAS_DATABASE_URL` / `_FILE` | unset = SQLite in the data dir, as before | `postgres://user@host:5432/database` (or `postgresql://`); host and database name are required, the port defaults to 5432. A unix socket: `postgres://user@/database?host=/run/postgresql`. No other query parameters: TLS is `SESHATLAS_DATABASE_SSL`, the password can be `SESHATLAS_DATABASE_PASSWORD`. Percent-encode special characters in the user and password |
| `SESHATLAS_DATABASE_PASSWORD` / `_FILE` | none | the password, when it is not in the URL. In both places stops the boot |
| `SESHATLAS_DATABASE_SSL` | `verify-full`; `off` for `localhost`, `127.x.x.x`, `::1` and a unix socket | `verify-full` (TLS, certificate and host name checked, against `SESHATLAS_DATABASE_CA_FILE` or the system's roots), `require` (TLS, certificate not checked: it keeps out an eavesdropper, not a server in the middle) or `off` (plain). Anything else (libpq's `disable`, `prefer`, `verify-ca`, ...) stops the boot; a blank value is the default. A TLS mode never falls back to plain: a server that offers no TLS, or a certificate that is not trusted, stops the boot (exit 78). `off` for any other host only when set, e.g. on the internal network of `deploy/docker-compose.postgres.yml` |
| `SESHATLAS_DATABASE_CA_FILE` | none (the system's roots) | PEM bundle that `verify-full` trusts instead of the system's roots; must be readable at boot; refused with `require` or `off` |
| `SESHATLAS_DATABASE_MIGRATE_URL` / `_FILE` | none (the main login migrates) | a separate role for migrations (the owner role: it makes the tables, the main login only reads and writes them; `deploy/postgres-init/roles.sql` makes the pair, see `docs/POSTGRES.md`), with its own user and password; must name the same host, port and database as the main URL |
| `SESHATLAS_DATABASE_POOL_MAX` | `4` | connections in the pool, 1 to 100 |

## Layout

| Path | What |
|---|---|
| `src/main.ts` | process entry: config, context, migrations, built-in packs, listen, graceful stop |
| `src/app.ts` | Hono app: `/healthz`, `/readyz`, `/api/*` dispatcher, web build; the `handlers` map |
| `src/http/` | `dispatch.ts` (route match on the encoded path, auth, CSRF, bounded body, `parseRequest`, response schema, problem+json), `security.ts` (headers, CSRF/Origin check), `static.ts`, `body.ts` |
| `src/auth/` | Argon2id, sessions + CSRF (ADR-0007), login throttling, session/setup/login/logout/passphrase routes, the session list and revoke (`sessions.ts`, `device.ts`; ADR-0025). The only place besides core `ids.ts` allowed to touch the CSPRNG |
| `src/db/` | Drizzle schema and opener; migrations in `drizzle/` (`drizzle-kit generate` after schema edits; `0001_fts.sql` is hand-written) |
| `src/packs/` | install path for built-in and user packs (validate, write, read back, atomic rename), registry, catalog views, images, meanings, routes |
| `src/readings/` | the one write path (entity references and `@` mentions, adapter checks, derived orientation, context snapshots, revisions, FTS), list filters and cursors, detail/summary views |
| `src/entities/` | the one entity write path (`store.ts`: pseudonyms, aliases, FTS), `@` parsing (`mentions.ts`), lunar birth entry (`birth.ts`), list/suggestions, page, purge, per-entity zip export |
| `src/context/` | context snapshots (lunar, moon) for readings and entity birth data: compute, cache by `input_hash`, routes |
| `src/stats/` | `GET /api/stats`: one `StatsReading` per live reading for core's `computeStats` |
| `src/search/` | FTS5 query building (ADR-0008), search, tags, card pages, calendar |
| `src/attachments/` | upload pipeline (sniff, sharp re-encode, metadata strip, content-addressed files) |
| `src/llm/` | bundle input gathering, exports, interpretations, predictions, follow-ups, open loops, ICS |
| `src/oauth/` | the OAuth 2.1 authorization server: metadata, dynamic registration, authorize, token, revoke (`routes.ts`), grants and tokens (`store.ts`), clients (`clients.ts`), consent, connected-apps and permission-request routes (`api.ts`), permission requests, scope usage and `setClientScopes`, the one writer of a client's scopes (`permissions.ts`; ADR-0030). The only other place allowed to use the CSPRNG (`crypto.ts`) |
| `src/settings/` | the settings document and routes (`store.ts`, `routes.ts`), and `mcp.ts`: `mcpState(app)`, whether MCP is on right now (operator variable, else the owner's switch; ADR-0029) |
| `src/mcp/` | `/mcp` (`http.ts`: Host, Origin, bearer, rate limit), the per-request `McpServer` (`server.ts`), tool implementations (`tools-*.ts`), redaction and visibility (`ctx.ts`, `visibility.ts`), ExportRecord and AuditEvent writers (`disclose.ts`), the pending queue and audit log routes (`queue.ts`). Tool definitions live in `packages/mcp` |
| `src/jobs/` | the nightly scheduler (`scheduler.ts`, `schedule.ts`), the backup and mirror runs with their audit records (`run.ts`), `GET /api/backups`, `POST /api/backups/run` |
| `src/lookup/` | `GET /api/entity-names` (names for many ids) and `GET /api/birth/lunar-to-solar` (dry run) |
| `src/mirror/`, `src/backup/`, `src/lib.ts` | mirror export/import (ADR-0009), backups, the programmatic API `@seshatlas/server/lib` used by `seshatctl` |
| `src/test/harness.ts` | temp data dir + `app.request` + cookie jar + CSRF for integration tests |

## How to add a route

1. Add it to the contract (`packages/core/src/api/routes.ts`, shapes in `api/views` or `domain`).
2. Add the handler to a module's `xxxHandlers` object (`satisfies Partial<Handlers>`) and spread it into
   `handlers` in `src/app.ts`; `Handlers` is total over `RouteKey`, so a missing route does not compile.
   Handlers receive the validated `{ params, query, body }` and a `Req` (`uid(req)`, `req.app`); return
   the JSON output (validated against the response schema) or a `Response` for binary/text routes.
   Throw `AppError(code)` for every failure.
3. Read interpretations only through `acceptedInterpretation` / `readings/views.ts` helpers (P10), write
   readings only through `readings/store.ts` and entities through `entities/store.ts`, and add an
   integration test with the harness. Hide trashed entities from every surface but their own page,
   yet pass them to redaction and the consent gate (`redactableEntities`). Never log names or text.

## MCP and OAuth rules worth knowing

- Every `/mcp` call re-checks the token (audience, expiry, revocation, client status, scopes). Redaction and
  client-entity visibility come from the client record, never from a request argument. Add a tool by adding its spec
  in `packages/mcp/src/tools.ts` and an implementation in `mcp/tools-*.ts` (`Impl` in `server.ts` is total over the
  tool names); read journal data only through helpers that filter accepted interpretations, apply `gateReading` /
  `profileFor`, and return an `Outcome` (disclosure and audit are written by `run()`). No tool may draw, pick or
  change an interpretation's status (architecture test).
- The accept and reject routes are session-only on purpose; never add a bearer path to `/api`. The same holds for the
  permission-request routes: an app must not see or answer its own request.
- Never read `config.mcp.enabledOverride` to decide a request: call `mcpState(app)`. Write a client's scopes only through
  `setClientScopes` (it widens live tokens, narrowing needs nothing else). A tool that needs a scope declares it in
  `packages/mcp/src/tools.ts`; the refusal (403 `insufficient_scope` and a permission request) is generic.
- Tests: the harness (`src/test/harness.ts`) sets `SESHATLAS_MCP_ENABLED=true`; a test of the switch passes
  `SESHATLAS_MCP_ENABLED: ''` (see `mcp/toggle.test.ts`).

## Privacy checks worth knowing

- `entities/privacy.test.ts`: after an entity purge, no row, FTS segment, database file, WAL or
  `VACUUM INTO` snapshot contains its text; entity names never reach the log.
- `llm/consent.test.ts`: a client without consent cannot leave in any bundle variant or format
  (trashing it is no bypass); pseudonymize replaces names and aliases (full-width and zero-width
  spellings too) everywhere; ExportRecords keep the profile and entity ids.

## Backups, the nightly jobs and age encryption

At the time set in Settings (`backup_time`, default 03:30 in your time zone, switch `backup_enabled`, default on) the
server writes a backup and refreshes the plain-file mirror, then keeps the newest `backup_keep` archives (default 7)
in `<data>/backups`. A missed night is caught up once after the next start. Each run, and each failure, is an audit
event and shows in Settings (last run, size, reason). "Back up now" and `POST /api/backups/run` do the same by hand;
`seshatctl backup [dest]` works offline. Folders are 0700, files 0600. Design and limits: ADR-0025.

Archives are `seshatlas-backup-<UTC stamp>.tar.gz`. To encrypt them (recommended whenever they leave the machine):

```sh
# once, on your own computer (not on the server): make a key pair with the age tool ...
age-keygen -o seshatlas-backup-key.txt          # prints "Public key: age1..."; the file holds the PRIVATE key
# ... or, without installing age, with the library Seshatlas already ships (writes the same file format):
node -e "import('age-encryption').then(async a => { const i = await a.generateIdentity(); console.log('# public key: ' + await a.identityToRecipient(i)); console.log(i) })" > seshatlas-backup-key.txt
chmod 600 seshatlas-backup-key.txt              # keep this file OFF the server, in a password manager or offline

# give the server only the PUBLIC key (env, or a mounted file):
SESHATLAS_BACKUP_AGE_RECIPIENT=age1xxxxxxxx...  # docker compose: put it in deploy/.env
SESHATLAS_BACKUP_AGE_RECIPIENT_FILE=/run/secrets/age_recipient
```

(Run the `node -e` line from a folder where `age-encryption` resolves, for example `apps/server`.) With a key set, every
backup (nightly, button, `seshatctl backup`) is written as `.tar.gz.age`; there is no plaintext fallback. Lose the
private key and the archives are unreadable: store it somewhere that survives the machine. To restore:

```sh
seshatctl backup decrypt seshatlas-backup-20261101T033000Z.tar.gz.age --identity seshatlas-backup-key.txt
mkdir restored && tar -xzf seshatlas-backup-20261101T033000Z.tar.gz -C restored   # db.sqlite, attachments/, thumbs/, packs/
# the stock tool reads the same file: age -d -i seshatlas-backup-key.txt FILE.age > FILE.tar.gz
```

The mirror (`<data>/mirror`) is not encrypted: it is the readable copy of the journal. Protect it as you protect the
data folder (disk encryption), or leave the nightly switch off and export on demand.

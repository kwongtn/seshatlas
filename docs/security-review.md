# Security review, 2026-11-01

Independent review of `apps/server`, the security-relevant parts of `packages/core` and `deploy/`, against
`docs/IMPLEMENTATION.md` section 6, the non-negotiables (P1, P2, P7, P10) and the ADRs. Every finding below was
reproduced with a real request or test before it was fixed, and every fix has a regression test. The web app
(`apps/web`) was out of scope.

Severity: **HIGH** someone can get in or take data without your help; **MEDIUM** a real weakness that needs a
mistake or an unusual setup on your side; **LOW** a small gap or hardening; **INFO** worth knowing, no change.

## Findings

| ID | Sev | Title | Status |
| --- | --- | --- | --- |
| S1 | HIGH | A fresh instance could be claimed by whoever reached it first | fixed |
| S2 | MEDIUM | Parallel login attempts slipped past the throttle | fixed |
| D1 | MEDIUM | Purge left the reading's words recoverable from the database files | fixed |
| D2 | MEDIUM | History exports ignored the text filter and sent unselected readings | fixed |
| D3 | MEDIUM | A crafted pasted answer could freeze the server for tens of seconds (ReDoS) | fixed |
| U1 | MEDIUM | An imported pack could silently replace a built-in pack | fixed |
| S3 | LOW | Behind an append-style proxy, a client-chosen `X-Forwarded-For` keyed the throttle | fixed |
| S4 | LOW | The P1 guard (`pnpm guard`) was easy to sidestep | fixed (partly, see below) |
| D4 | LOW | Mirror import could bring back a purged reading | fixed |
| D6 | LOW | Purge kept photos attached to the reading's interpretations | fixed |
| U2 | LOW | Two imports of the same pack at once could corrupt the install | fixed |
| D5 | LOW | Name redaction misses full-width and zero-width spellings | fixed in M3 (ADR-0017) |
| S10 | INFO | The service worker was blocked by its own CSP (offline reading broken) | fixed |
| S5 | INFO | The global login throttle lets a stranger delay your next login | accepted |
| S6 | INFO | Per-address throttling does not group IPv6 addresses | accepted |
| S7 | INFO | Photos stay in the browser cache after logout or purge | fixed (E2E-005) |
| S8 | INFO | Docker build resolves native-module dependencies without the lockfile | fixed |
| S9 | INFO | Development-only dependency advisories | accepted |
| U3 | INFO | Attachment downloads use the MIME type stored in the database | accepted |
| U4 | INFO | Very long non-ASCII file names in a pack can fail on Linux with a 500 | open |
| U5 | INFO | Pack import can use a lot of CPU and memory | accepted |
| D7 | INFO | Export records and previews: three small gaps | open |
| D8 | INFO | Mirror import trusts the mirror; backups hold credential hashes | accepted |
| S11 | INFO | Database errors could log query values if the database driver changes | accepted |
| S12 | INFO | No way to see where you are logged in, or to end one session | fixed (ADR-0025) |
| D9 | LOW | Backups were plain archives of the whole journal | mitigated: optional `age` encryption (ADR-0025) |

### S1 (HIGH, fixed): first-run setup could be claimed by anyone

- **What:** `POST /api/setup` worked for whoever called it first while no user existed. A scanner finding a new
  deployment before you finish setting it up, or any web page you visit using DNS rebinding against a
  development server on `localhost:8787`, could create the account and lock you out.
- **Where:** `apps/server/src/auth/routes.ts` (`POST /api/setup`).
- **Reproduce (before):** with a fresh dev server, send `GET /api/session` and `POST /api/setup` with
  `Host: attacker.example:8787` and `Origin: http://attacker.example:8787`: 201, logged in as the attacker.
- **Fix:** ADR-0014. Outside plain local development (production mode, an https `SESHATLAS_PUBLIC_URL`, a
  non-loopback `Host` or peer, or any forwarded header), setup needs a one-time code. The server prints it once at
  boot (`Setup code ...: xxxx-xxxx-xxxx-xxxx-xxxx`, 80 random bits) or uses `SESHATLAS_SETUP_TOKEN` /
  `SESHATLAS_SETUP_TOKEN_FILE`. Compared in constant time, throttled like login, checked before any hashing,
  cleared after use. `GET /api/session` reports `setup_code_required`; a wrong code is `401 SETUP_CODE_INVALID`.
  Files: `apps/server/src/auth/setup.ts` (new), `auth/routes.ts`, `config.ts`, `context.ts`, `main.ts`,
  `http/request.ts`, `packages/core/src/api/views/session.ts`, `errors.ts`, `api/routes.ts`. Tests:
  `apps/server/src/auth/setup-code.test.ts`. **The web setup screen still has to add the field**
  (`docs/handoffs/server-status.md`, "Setup code (web must implement)").

### S2 (MEDIUM, fixed): parallel login attempts slipped past the throttle

- **What:** the throttle was checked before the slow Argon2 check and only updated after it, so a burst of
  parallel requests all got through. 12 parallel wrong guesses were all evaluated (expected 3), and a large
  burst also queued unbounded Argon2 work (64 MiB each), an easy way to pin the CPU.
- **Where:** `apps/server/src/auth/routes.ts` (login, passphrase change), `auth/throttle.ts`.
- **Reproduce (before):** `Promise.all` of 12 `POST /api/login` with a wrong passphrase: twelve 401s, no 429.
- **Fix:** `LoginThrottle.attempt()` counts the attempt before the check and `succeed()` gives it back. Test:
  `auth.test.ts`, "counts concurrent attempts before the passphrase check finishes" (now 3 x 401, 9 x 429).

### U1 (MEDIUM, fixed): an imported pack could replace a built-in pack

- **What:** the only guard against taking over a built-in id (`rws-1909`, the spreads, `default-prompts`) was the
  pack's own `publisher` field, which anyone can write. A downloaded pack claiming `publisher: builtin` with a
  higher version silently became the default deck or prompts for new readings. SPEC §6.8 says this must ask.
- **Where:** `apps/server/src/packs/install.ts` (conflict check in `install()`).
- **Reproduce (before):** copy `packages/packs/decks/rws-1909`, set `version: 9.0.0`, zip it,
  `POST /api/packs/import`: 201, and `GET /api/decks/rws-1909` now answers 9.0.0.
- **Fix:** an import that shares an id with a built-in pack is a `PACK_CONFLICT` unless you choose
  `on_conflict=replace` or `rename`. Test: `packs.test.ts`, "asks before an import takes over a built-in id, even
  claiming its publisher".

### S3 (LOW, fixed): client-chosen X-Forwarded-For

- **What:** with `SESHATLAS_TRUST_PROXY=true` the server took the first `X-Forwarded-For` entry. Caddy (our
  `deploy/`) overwrites the header, so the shipped setup was fine, but nginx's usual
  `$proxy_add_x_forwarded_for` appends, so the first entry is whatever the client sent: a fresh "address" per
  guess, bypassing the per-address limit (the global limit still held). Same for `X-Forwarded-Proto`.
- **Fix:** use the last entry, the one the trusted proxy added (`http/request.ts`). Test: `auth.test.ts`, "keys
  the throttle on the address the trusted proxy saw".

### S4 (LOW, fixed in part): the P1 guard was easy to sidestep

- **What:** `scripts/check-no-randomness.mjs` matched `Math.random` and friends by name, so
  `globalThis['Math']['random']()`, `Math['rand' + 'om']()`, `import('node:' + 'crypto')`,
  `import shuffle from 'lodash/shuffle'`, `new Function(...)` and `export default function shuffle` all passed.
  (`import { randomInt as r }` and `crypto['getRandomValues']` were already caught.)
- **Fix:** the guard also flags computed access on `Math`/`crypto`/`globalThis`, computed `import()`/`require()`,
  `new Function`/`eval`, whole-module handles on `crypto`, and known randomness packages, outside the allow-list
  (comments ignored). Tests: `scripts/check-no-randomness.test.ts`. A TypeScript-AST scanner was considered; these
  patterns catch the same cases at a fraction of the code.
- **Still possible:** a determined contributor can derive a "pick" from bits that are random for other reasons
  (a UUIDv7 id, the clock) or hide it in a dependency. No static check stops that; code review is the control.
  A manual review of the current code found no randomness, no card selection or suggestion, and no generated
  interpretation text.

### U2 (LOW, fixed): concurrent imports of the same pack raced

- **What:** two imports of the same `id@version` at once (a double-click is enough) could both "win", or one's
  rollback deleted the other's freshly installed folder, leaving a database row pointing at nothing.
- **Fix:** installs run one at a time (`install.ts`). Test: `packs.test.ts`, "serialises concurrent imports of one
  pack".

### D1 (MEDIUM, fixed): purge left the words recoverable

- **What:** after "purge" (the hard delete), the reading's text was still in the database files. The tag name
  stayed in the `tags` table (and so went into mirrors and backups); SQLite left deleted pages in the file and the
  write-ahead log; and the full-text index kept the deleted row's trigrams with positions, enough to rebuild the
  text, and `VACUUM INTO` backups copied them.
- **Where:** `apps/server/src/readings/routes.ts` (purge), `apps/server/src/db/open.ts`.
- **Reproduce (before):** plant a marker word in question, notes, tag, interpretation and follow-up, trash and
  purge, then search the table rows, `db.sqlite`, `db.sqlite-wal` and a `VACUUM INTO` snapshot for it: found.
- **Fix:** `PRAGMA secure_delete = ON` and FTS5 `secure-delete`, purge drops tags no other reading uses, and
  purge checkpoints and empties the WAL. Test: `readings/purge.test.ts`.
- **For an existing database** with earlier purges or edits, run once (server stopped):
  `sqlite3 db.sqlite "INSERT INTO readings_fts(readings_fts) VALUES('optimize'); VACUUM;"`.

### D2 (MEDIUM, fixed): history exports ignored the text filter

- **What:** a "history" bundle with a text query (`history_filter.q`) ignored the query, so every reading went
  into the export, not just the ones you picked (P7: nothing leaves without an explicit choice).
- **Where:** `apps/server/src/llm/bundle.ts` (`relatedReadings`).
- **Fix:** related readings use the same full-text match as the reading list. Test: `llm/bundle.test.ts`.

### D3 (MEDIUM, fixed): ReDoS when reading a pasted answer

- **What:** the regular expression that finds code fences in a pasted LLM answer backtracked badly; one crafted
  200 000-character line took about 27 seconds, during which the (single-threaded) server answered nothing.
  The same code runs in the browser's paste page.
- **Where:** `packages/core/src/trailer/scan.ts` (`OPEN`).
- **Fix:** the pattern no longer backtracks; behaviour checked case by case against the old one. Test:
  `trailer/extract.test.ts`, "scans a long would-be fence line in linear time".

### D4 (LOW, fixed): mirror import could resurrect a purged reading

- **What:** if an old copy of a reading's file ends up in a mirror next to its tombstone (a sync conflict, a git
  merge), `seshatctl import mirror` restored it. Fix: import refuses a reading listed in the tombstones
  (`mirror/import.ts`). Test: `mirror/import.test.ts`.

### D6 (LOW, fixed): purge kept interpretation photos

- **What:** purge removed photos attached to the reading but not those attached to its interpretations (only a
  mirror can create those today); the row and the file stayed. Fix: purge includes them
  (`readings/routes.ts`). Test: `purge.test.ts`, "also removes photos attached to its interpretations".

### D5 (LOW, fixed in M3 — see ADR-0017): name redaction misses some spellings

- `pseudonymize` matches names after NFC normalisation only, so `Ａｌｅｘ` (full-width letters, common with CJK
  input methods) or a name with a zero-width character inside is not replaced. Nothing passes names to the
  redactor before M3 entities, so this is not reachable yet. NFKC would rewrite Chinese punctuation; the M3 work
  should match names ignoring width and zero-width characters.
- Follow-up (ADR-0024): emails and phone numbers are now matched on the same folded view (NFKC, invisible characters
  removed), so full-width digits and `＠`, or a zero-width character inside a number, are stripped too; only the
  matched slices change. Tests: `redaction/redaction.test.ts` ("full-width phones", "full-width emails").

### S10 (INFO, fixed): the service worker could not fetch

- Every non-HTML file got the API policy `default-src 'none'; sandbox`. A service worker runs under its own
  script's CSP, so its fetches failed and offline reading never worked (reported by the web agent). Scripts are now
  served with the document policy (`default-src 'self'`, no inline, no eval, no sandbox); a page ignores the CSP of
  scripts it loads, so nothing else loosens. Verified in Chromium against the real build: a reading opened while
  offline. Test: `http/static.test.ts`, "lets a worker script fetch same-origin".

### INFO items

- **S5** The global throttle (20 free failures an hour, then doubling up to 15 minutes) means a stranger who can
  reach the login page can keep new logins slow. Existing sessions (30 days) keep working. This is the intended
  trade-off for a single-user instance; ADR-0014 also explains why the throttle stays in memory.
- **S6** Someone with many IPv6 addresses gets a fresh per-address budget each time; the global limit still caps
  them at roughly one guess per 15 minutes once it trips.
- **S7 (fixed, E2E-005)** Photos and thumbnails were sent `private, max-age=31536000, immutable`, so a copy could be
  used from the browser's HTTP cache after logout without asking the server. They are now `private, no-cache` with a
  strong ETag (the content hash): the browser must revalidate on every use, the answer (200 or 304) is produced only
  after the session and ownership checks, so a conditional request without a session is a 401, never a 304, and a
  trashed photo is a 404. `POST /api/logout` also sends `Clear-Site-Data: "cache"`, which Chromium and Firefox honour
  (Safari ignores it; revalidation still protects it). Verified in Chromium (`e2e/tests/security.spec.ts`: the cache
  holds the thumbnail before logout and not after). Bytes may still sit on disk in a browser that ignores the header;
  on a shared computer clear the site data. Pack card images stay immutable (they are not the person's photos).
- **S8 (fixed)** The image installed the three native modules with `npm install`: their own versions were pinned,
  their dependencies were resolved fresh without integrity hashes. The server build now writes
  `dist/package-lock.json` from `pnpm-lock.yaml` (exact versions, sha512 integrity, per-platform builds marked
  optional; `apps/server/scripts/native-lock.mjs`, tested), and the Dockerfile runs `npm ci --omit=dev
  --ignore-scripts`, which refuses any tarball whose hash differs (checked). The base image is the build argument
  `NODE_IMAGE` (default `node:24-bookworm-slim`, `caddy` likewise via `CADDY_IMAGE` in compose); to pin it, pass
  `NODE_IMAGE=node:24-bookworm-slim@sha256:<digest>` (the Dockerfile header shows how to get the digest). No digest is
  committed, because a stale one would silently stop Node and Debian security updates.
- **S9** `pnpm audit` (all deps) reports esbuild 0.18 (via drizzle-kit) and deepmerge (via the Svelte Vite
  plugin). Both are build-time tools, never shipped or run as a server; `pnpm audit --prod` is clean.
- **U3** `GET /api/attachments/:id` serves the stored MIME type. Uploads always store `image/webp`; only the
  owner's own `seshatctl import mirror` could store another, and the response is `nosniff` with a sandboxed CSP.
- **U4** A pack file name under 255 characters but over 255 bytes (long CJK names) works on macOS but would be a
  500 instead of a validation error on ext4. Not a security problem.
- **U5** Pack import has no per-image `sharp` timeout; a 128 MiB pack of large images can take minutes and about
  0.5 GB of memory. Only a logged-in owner can start one.
- **D7** (a) The bundle preview always uses the clipboard redaction profile, so it can differ from a file export
  when your clipboard and file defaults differ. (b) A history or full export records only the anchor reading in
  its ExportRecord, not every related reading that went with it (the bundle hash still covers the exact text).
  (c) See D1 for cleaning an existing database.
- **D8** (backups: see D9 for encryption) `seshatctl import mirror` restores what the mirror says, including interpretation status and channel, and
  follows symlinks inside the mirror folder; it only runs on an empty database, from your own command line, so
  whoever wrote the mirror decides the whole new journal anyway. Packs from a mirror are installed like built-ins
  (images not re-encoded); they are still served as images with `nosniff` and a sandboxed CSP. Backups include the
  passphrase hash, session token hashes and the ICS feed id (not the session secret).
- **S11** The privacy reviewer noticed that Drizzle can wrap database errors with the bound values (question,
  notes), which the server would log. Checked: with our synchronous `better-sqlite3` driver, errors carry neither
  values nor parameters. Revisit if the driver ever changes.

### S12 and D9 (added with the operations work, ADR-0025)

- **S12 (INFO, fixed):** Settings now lists every session (device summary from the user agent, a coarse network
  recorded once at login: IPv4 /24 or IPv6 /48, created, last used, expiry) and can log one other session out or all
  others. The public id is an HMAC of the stored hash under the server secret, so neither the cookie nor its hash is
  ever returned (a test searches the whole response and the database). The current session cannot be revoked there
  (`409 SESSION_CURRENT`); the routes need a session and the CSRF header with a same-site `Origin` (tested: no token,
  cross-site, logged out), and a session id replayed as a cookie is refused. Full addresses are not stored by this
  feature.
- **D9 (LOW, mitigated):** a backup holds everything, including the passphrase hash and session token hashes (D8).
  `SESHATLAS_BACKUP_AGE_RECIPIENT` makes every backup an `age` file for your public key; the server never holds the
  private key, an invalid key stops the boot, and there is no plaintext fallback while a key is set. Tests: round trip with
  a generated pair, the file contains none of the content and is not gzip, a wrong key or damaged file fails clearly and
  leaves nothing, recipient parsing refuses a private key without echoing it. The nightly mirror stays plain by design.
  Unencrypted archives are still the default (Settings says so); the plaintext snapshot exists in `<data>/tmp` (0600) while
  a backup is being written.

## Verified OK

Auth, sessions, CSRF and proxy (all with requests against a running server or the test harness):

- Every `session` route answers 401 without a session (existing test walks the whole route table); only
  `GET /api/session`, `POST /api/setup`, `POST /api/login` and the ICS feed are not session routes, and every
  state-changing route needs the CSRF token.
- Path tricks do not reach data: `//api/settings`, `/API/settings`, `/api/%73ettings`, `/api/settings%2F`,
  `/api/./settings`, `;` suffixes, `%2e%2e`, encoded backslashes and NUL. Unknown variants get a 404 or the web
  app shell (HTML, no data). Static files cannot escape the web folder (`..%2F` to the data dir: 404).
- No CORS headers anywhere, no method override (`X-HTTP-Method-Override` ignored), `OPTIONS`/`TRACE` get 405.
- Malformed `Host` headers are refused by the HTTP layer (400). A rebinding `Host` now needs the setup code.
- Session tokens are 256-bit, only SHA-256 stored, rotated on login and passphrase change, deleted on logout,
  idle (14 d) and absolute (30 d) expiry; cookies `HttpOnly; SameSite=Lax; Path=/`, `Secure` + `__Host-` over
  https. CSRF tokens are HMACs bound to the session (or pre-session), compared in constant time; foreign
  `Origin`, `Origin: null` and `Sec-Fetch-Site: cross-site/same-site` are refused.
- Bodies: 2 MiB JSON limit before parsing, `application/json` required, unknown keys refused, a 1.8 MB body
  nested 900 000 levels deep and `__proto__` keys are refused cleanly; the body is only read after the session
  and CSRF checks.
- Headers on `/`, hashed assets, API JSON, API errors and binary routes: strict CSP (script and style by hash, no
  `unsafe-inline`; non-HTML gets `default-src 'none'; sandbox`), `nosniff`, `frame-ancestors 'none'`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, COOP/CORP same-origin, HSTS over https. JSON is
  `no-store`; only `_app/immutable/` is cached publicly.
- Config fails closed in production (no secret, short secret, dev passphrase, bad URL, short setup token);
  the default mode is production. `umask 077`; the data dir and its folders are 0700, the database, WAL and
  `session-secret` 0600 (checked on disk). Argon2id 64 MiB / t=3 / p=1, NFC-normalised.
- Caddy 2.11.7 validates `deploy/Caddyfile`; run in front of the server it replaced a client-sent
  `X-Forwarded-For` and its access log redacts `Cookie` and `Set-Cookie` (the token query parameter is removed
  by our filter). By reading `deploy/` (the image was not rebuilt for this review): Docker runs as `node`,
  read-only root, `cap_drop: ALL`, `no-new-privileges`, port 8787 only on the internal network, the secret from a
  mounted file, no secrets in build args, and the runtime stage copies only the build output.
- `pnpm audit --prod`: no known vulnerabilities. Only `esbuild` may run install scripts.

Uploads and pack import (summary of the uploads review):

- Photos: GPS, EXIF, XMP, IPTC and ICC canaries are gone from the stored file and the thumbnail (read back from
  disk); "keep metadata" keeps only make, model and time. SVG/HTML refused, animated WebP keeps one frame, pixel
  bombs and polyglots refused, downloads are `image/webp` with a fixed file name (the client's name is never stored
  or echoed), 400 000 tiny multipart parts are refused in about half a second.
- Pack zips: traversal, absolute, drive-letter, backslash and NUL names, symlinks, duplicate and case/Unicode
  collisions, Zip64, encryption and overlapping entries are refused; size and ratio limits are checked before
  inflating and again while inflating; CRC is verified. YAML: alias bombs, custom tags, merge keys and 1 M-level
  nesting are refused cleanly. Pack images are re-encoded and stripped; ids cannot form a path.

Privacy, P10 and injection (summary of the privacy review):

- Pending, rejected and soft-deleted interpretations (inserted directly as `channel: mcp`) and a trashed reading
  never appear in lists, `?q=`, search and snippets, tags, the card page, calendar, detail, interpretations, open
  loops, the ICS feed, any bundle variant, exports or the FTS content.
- 29 hostile search queries (quotes, `NEAR(`, column filters, `*`, `^`, `OR`, brackets, `%`, `_`, `\`, CJK, NUL,
  SQL fragments) match literally; cursors are parameterised and bound to the filter; strict schemas refuse
  `__proto__`/`constructor`; the prompt template renders user text literally and never re-scans it.
- Redaction runs before hashing; `bundle_hash` is the SHA-256 of what was exported; ExportRecords store no text;
  the preview creates none. Redaction, names, snippets, tokeniser, horizon parser and template all run under 50 ms
  on 2 MB adversarial input. ICS events are generic ("Seshatlas check-in" plus a link); the token is compared in
  constant time and never logged.
- Mirror folders are 0700 with no group/other bits; backups 0600 in a 0700 folder; the mirror holds no passphrase
  hash, sessions, ICS feed id or secret.

## Notes for the web app (not reviewed in depth here)

- The setup screen already sends `setup_code`; keep `setup_code_required` / `setup_code` stable (S1).
- SvelteKit's route announcer sets one inline `style` attribute, which `style-src 'self'` blocked (one console report
  per load, E2E-001). The web build declares `style-src-attr 'unsafe-hashes' 'sha256-…'` for exactly that value in its
  `<meta>` policy and the server header repeats the hashes it finds there (`documentCsp`, `styleAttrHashes`): no
  `'unsafe-inline'`, no other attribute or `<style>` element is allowed, and only well-formed sha256 tokens are copied.
- Browser caching of photos after logout: the service worker clears its caches on logout (web) and the server now
  revalidates photos and asks the browser to drop its HTTP cache (S7).

## Residual risks and recommendations for you

- **Finish setup right after the first start.** Until you do, the setup code in the server log is the only thing
  between the internet and your instance. `docker compose logs seshatlas | grep "Setup code"` shows it; or set
  `SESHATLAS_SETUP_TOKEN_FILE` before the first start. The code is logged at `warn`, so do not start a fresh
  instance with `SESHATLAS_LOG_LEVEL=error`.
- **Use the reverse proxy.** Run behind Caddy as in `deploy/` with `SESHATLAS_PUBLIC_URL=https://...` so cookies
  are `Secure`, HSTS is on and the CSRF origin is fixed. Only set `SESHATLAS_TRUST_PROXY=true` when exactly one
  proxy sits in front and nothing else can reach port 8787. Do not publish 8787 to the internet directly.
- **Backups contain everything.** The nightly job, "Back up now" and `seshatctl backup` write the database, photos
  and packs (0600) to `<data>/backups`. Anyone with a backup can read the whole journal. Set
  `SESHATLAS_BACKUP_AGE_RECIPIENT` to your public `age` key (apps/server/README.md, "Backups") so every archive is
  encrypted, keep the private key off the server, and copy the archives off the same disk. The mirror
  (`<data>/mirror`) is plain files by design: protect it with the disk.
- **Check Settings > Where you are logged in** after using a shared computer or after any doubt: log out what you do
  not recognise, then change the passphrase (which also ends every other session).
- **Encrypt the disk** the data volume lives on (FileVault, LUKS, an encrypted cloud volume). The database is not
  encrypted at rest.
- **Keep the passphrase long** (a few unrelated words); throttling slows guessing to about a hundred tries a day
  but does not stop a weak passphrase forever.
- **Shared computers:** log out and clear the site data; a browser that ignores `Clear-Site-Data` (Safari) may keep photo
  bytes on disk after logout, although it cannot show them without the server saying yes (S7).
- **Updates:** rebuild the image now and then for Node, Debian and dependency fixes, and run
  `corepack pnpm audit --prod`.

---

# M4 review: MCP server and OAuth authorization server, 2026-11-04

Written by the M4 server lead for whoever reviews it next. Scope: `apps/server/src/oauth/`, `apps/server/src/mcp/`,
`packages/mcp`, the contract routes in `packages/core/src/api/routes-mcp.ts`, `deploy/Caddyfile`. Decisions: ADR-0021
(OAuth), ADR-0022 (MCP, redaction, visibility), ADR-0023 (P10 write path). External specs were read on 2026-11-01 and
2026-11-04 (list and URLs in ADR-0021). Nothing in this section was tested against a real hosted client (claude.ai,
ChatGPT, Gemini): see "Not verified".

Findings below were all reproduced by a failing test first. Severity as above.

| ID | Sev | Title | Status |
| --- | --- | --- | --- |
| M1 | MEDIUM | MCP bundles redacted only entities linked to the reading; a name typed in the question, notes or an accepted interpretation went out in clear | fixed |
| M2 | MEDIUM | An entity's links named an unconsented client (and its note) to an app allowed to see clients | fixed |
| M3 | LOW | Tag filters were a name oracle under redaction (`search_readings`, `get_statistics`) | fixed |
| M4 | LOW | `add_interpretation` skipped the consent gate that every read applies | fixed |
| M5 | LOW | `Host` at `/mcp` accepted `evil@localhost`, `localhost/x`, port 99999 and `999.999.999.999` (the last one ended in a 500) | fixed |
| M6 | LOW | A scope refusal (403 from the SDK gate) left no AuditEvent | fixed |
| M7 | LOW | An expired, never-approved registration could still be approved before the sweep ran | fixed |
| M8 | LOW | Old authorization requests, codes and tokens were never deleted | fixed |
| M9 | INFO | `seshatlas://entities/{id}` always failed; a missing reading in a resource or prompt answered "internal error"; the last search page returned a cursor; `active_tokens` counted spent refresh tokens; `Basic` scheme was case-sensitive | fixed |
| M10 | INFO | Rate limits and DCR counters are in memory | accepted |
| M11 | INFO | The pending-client cap is global (20): two addresses can hold new registrations back for 24 h | accepted |
| M12 | INFO | Free text outside a link can still name another entity under profile `none` | accepted |

### What was attacked, and where the tests are

- **OAuth** (`apps/server/src/oauth/oauth*.test.ts`, 269 tests, run through the HTTP layer): wrong PKCE verifier; `plain`
  and missing challenge/method; code replay (revokes what it produced), expiry (60 s), binding to client, redirect URI and
  resource; missing or wrong `resource` at authorize, token and refresh; audience mismatch at `/mcp`; scope escalation at
  consent and on refresh (only narrowing works); refresh replay revokes the whole grant; a pending, revoked or deleted
  client gets nothing; open redirect (about 50 hostile redirect URIs at registration, host/port/path/slash variants at
  authorize); invalid client or redirect never redirects; `state` and `iss` returned untouched; duplicate parameters;
  wrong methods, content types and body sizes; DCR abuse limits (10 per hour per address, 20 pending, 24 h expiry, 8 KiB);
  confidential client secrets (hash only, `WWW-Authenticate: Basic`); OAuth off without an https `SESHATLAS_PUBLIC_URL`
  and under `SESHATLAS_MCP_ENABLED=false`; the issuer never follows the `Host` header; no CORS; no code, token, secret,
  verifier or client name in any log line.
- **The official SDK client** (`apps/server/src/mcp/sdk-client.test.ts`, 9 tests): discovery from the 401 challenge,
  dynamic registration, PKCE, `resource`, automatic refresh with rotation, revocation cutting both tokens, the SDK refusing
  a callback whose `iss` is not ours, an off-list redirect URL refused at registration.
- **MCP access** (`mcp/access.test.ts`, 43): no token, garbage, expired, revoked, deleted; token in the query string;
  other audience; scope refusal for each of the 16 tools (and for resources and prompts) with proof the body did not run;
  narrowing and revoking take effect on the next call; `Host`, `Origin`, `OPTIONS`, 1 MiB body, rate limit with
  `Retry-After`, MCP off; a cookie without a bearer is 401 at `/mcp`; a bearer without a cookie is 401 on `/api`
  (pending, accept, reject, connected apps, readings, local tokens); batches and the 2026-07-28 header/body mismatch.
- **Privacy** (`mcp/privacy.test.ts`, 28): canary names, aliases, an email and a phone number in every field a reading
  can carry; every read tool, resource and prompt under `pseudonymize`, `strip` and `none`; search is no oracle for names or
  tags; client entities hidden by default, consent gate with and without `can_see_clients`, consent floor raising a client
  to `strip`; trashed data; birth data coarsened and charts withheld; a client cannot pick its own profile.
- **P10** (`mcp/p10.test.ts`, 26 + `architecture.test.ts`, 12): a pending or rejected item is on no surface (reading
  detail, lists, `q` search, `/api/search`, the FTS table itself, bundles, statistics, card pages, calendar, open loops,
  ICS, entity pages, MCP reads); no Prediction or check-in until accepted; accept and reject are session + CSRF only and
  refuse a bearer token holding `interpretations:write`; no tool can change a status; tool names and descriptions against a
  deny-list of draw/shuffle/pick/random/accept/reject words.
- **Records** (`mcp/records.test.ts`, 16, `queue.test.ts`, 10, `regressions.test.ts`, 7): one ExportRecord per
  content-bearing call with the right profile, hash and byte count; an AuditEvent for every call including failures and
  scope refusals, with no content; paging and filters of the audit log; the mirror round trip keeps pending, rejected and
  accepted items and `author.client_id`.
- **stdio bridge** (`packages/mcp/src/*.test.ts`, 39) and **`seshatctl mcp token`** (`mcp/cli.test.ts`).

### Fixes in detail

- **M1** (`llm/bundle.ts`, `nameOnlyEntities`): for the `mcp` destination every entity the bundle does not name is passed
  to the redactor as a name-only entity (no consent fields, so it neither gates the bundle nor lands in `entity_ids`).
  Owner exports (clipboard, file) are unchanged: see M12 and the owner question in the report.
- **M2** (`mcp/tools-entities.ts`): links to hidden entities or entities failing the consent gate are dropped; the rest are
  named under max(client profile, target consent floor); linked ids are recorded in the ExportRecord.
- **M3** (`tools-readings.ts`, `tools-entities.ts`): under redaction the tag filter runs on redacted, lower-cased tags, not
  in SQL. With profile `none` the SQL filter stays and is re-checked against the reading's own (possibly raised) profile.
- **M5** (`mcp/http.ts`): `Host` must match `host[:port]` exactly; IPv4 octets and the port are range-checked; IPv6 is parsed.
- **M6** (`mcp/server.ts`): the scope challenge is our handler (same 403 and `scope=` as the SDK's `requireScopes`), and
  it writes the AuditEvent with result `FORBIDDEN`.
- **M7, M8** (`oauth/store.ts`, `oauth/clients.ts`): approval refuses a registration past its 24 h; `sweepClients` also
  deletes requests and codes an hour after expiry and tokens a week after expiry.

### Residual risks (read these first)

1. **Redaction is name-based.** It replaces entity names and aliases, and strips emails and phone numbers. Nicknames the
   owner did not list as aliases, descriptions ("my boss in Penang"), and a phone number in parentheses (the country code
   `+60` survives, core `redaction/patterns.ts`) are not caught. Profile `none` replaces nothing. The owner can narrow what a
   client gets; the consent screen says which profile applies.
2. **M12.** Text outside a link is redacted only by names we know. Under profile `none` an unconsented client's name written
   inside another entity's summary or story is shown to an app with `can_see_clients`: the gate works on links and mentions,
   not on free text. The default profile is `pseudonymize` and `can_see_clients` is off.
3. **Owner exports are not widened.** The M1 fix is MCP-only. A file or clipboard export with `pseudonymize` still redacts only
   the entities the reading links (existing M3 behaviour, `docs/handoffs/server-m3-status.md`). Whether to apply the same to the
   owner's own exports is a question for the owner.
4. **Searching for a pseudonym finds nothing** (the index holds stored words). A usability limit, not a leak.
5. **Statistics** use the client's profile; a consent floor of `strip` on one entity does not change how its name shows in a
   tag (the pseudonym appears, not a role word).
6. **Tokens.** Access tokens last 1 hour, local tokens 90 days by default; a stolen one works until it expires or the owner
   revokes the app. Not sender-constrained (no DPoP/mTLS, RFC 9700 SHOULD). Tokens are 256-bit, stored as SHA-256, and never
   logged; failed bearer attempts at `/mcp` are not rate-limited per address (guessing is infeasible; it costs one hash and
   one lookup).
7. **Registration is anonymous** (DCR). The name an app gives itself is untrusted (cleaned and capped, shown as text) and
   the redirect host is the thing to read. Redirects are limited to three hosted-vendor hosts plus loopback, matched exactly,
   so a registered redirect cannot send a code to an arbitrary website; a program on the owner's own machine listening on a
   loopback port can receive a code, but PKCE ties it to the client that registered. The cap of 20 pending clients is global
   (M11); the owner can delete pending clients, nothing else is affected.
8. **In-memory limiters** (M10) reset on restart; one window of extra calls at most.
9. **A public URL exposes the whole app**, not only `/mcp` (login, API, setup screen). `docs/MCP-CLIENTS.md` says what stands
   in front and what to do first (finish setup, long passphrase). `SESHATLAS_TRUST_PROXY` behind Tailscale Funnel or
   cloudflared was not verified.
10. **Resource deviation from SPEC 11.4:** `seshatlas://decks/{id}` carries the manifest and cards, not every resolved meaning
    (ADR-0022).

### Verified OK

- Bearer tokens never reach `/api` and cookies never reach `/mcp`; accept and reject exist only as session + CSRF routes.
- Every `/mcp` call re-checks the token (audience, expiry, revocation, grant, client status, scopes), so revoking, narrowing
  or deleting a client takes effect on the next call.
- No CORS headers on any M4 endpoint; `nosniff` and the API CSP on every response; `Cache-Control: no-store` on tokens.
- The P1 guard passes: randomness for codes, tokens and ids is only in `apps/server/src/oauth/` (allow-listed) and tests
  take it from `oauth/testing.ts`.
- Caddyfile validated with `caddy validate` (Caddy 2 image): `/mcp`, `/oauth/*` and `/.well-known/*` are unbuffered,
  uncompressed, 1 MB body limit; the access log drops `Authorization` and OAuth query values.

### Not verified

- Any real hosted client; their redirect URIs and DCR behaviour come from vendor documentation.
- The MCP Inspector was run by hand once (`docs/MCP-CLIENTS.md`); it is not in CI.
- Behaviour behind Tailscale Funnel and Cloudflare Tunnel (forwarded headers).
- Concurrency beyond a handful of simultaneous requests; very large journals through the MCP tools (search scans at most
  1000 rows per call and continues with a cursor).

---

# M4 independent review, 2026-11-04

A second reviewer, who did not write the M4 code, tried to break it. Scope: `apps/server` (`oauth/`, `mcp/`, `http/`, `auth/`),
`packages/mcp`, the redaction code in `packages/core`, `deploy/`. Method: read every file, then attack with real requests
(the Hono harness for logic; a real server on a throwaway data directory and `curl` for HTTP behaviour: `Host`, `Origin`,
framing, size limits, log content). The claims in the M4 review above were treated as unverified. Every finding below was
reproduced before it was fixed and has a regression test (`apps/server/src/mcp/review-i.test.ts` unless noted). Decision
record: [ADR-0028](adr/0028-mcp-redaction-hardening.md). Severity as above. The web app was read only where it touches
these flows (see "Web side").

## Findings

| ID | Sev | Title | Status |
| --- | --- | --- | --- |
| I1 | HIGH | `list_entities` handed every real name to a `pseudonymize`/`strip` app inside its paging cursor | fixed |
| I2 | MEDIUM | Free text outside the usual fields reached the app unredacted: `relationship`, `question_category`, prediction horizon phrase, card `correspondences` | fixed |
| I3 | MEDIUM | Under `strip`, a name in a relationship became the "role word" used everywhere (names, bundles, statistics) | fixed |
| I4 | LOW | A JSON-RPC batch counted as one call: the per-client rate limit was off by up to 100 | fixed |
| I5 | LOW | Redaction missed names written with smart punctuation (`O’Brien`, non-breaking hyphen, en dash) | fixed |
| I6 | LOW | "Show dates by month" (`coarsen_dates`) did not apply to the tools (sky facts, dates, horizons) | fixed, with a limit |
| I7 | LOW | The stdio bridge followed redirects (a 307/308 replays the message, text included, to another origin) | fixed |
| I8 | LOW | Caller mistakes (bad cursor, date outside the calendars) were `INTERNAL` with a stack in the log | fixed |
| I9 | INFO | Caddy access log kept the consent request id in the query string | fixed (not re-validated, see below) |
| I10 | INFO | An invalid IPv4 `Host` (`999.1.1.1`) is a 500 on every route; M5 was only fixed in the in-process harness | open, harmless |
| I11 | INFO | `list_entities` is sorted by real name: under redaction the order shows the alphabetical order of names | accepted |
| I12 | INFO | No `scope` in an authorize request means every scope is requested and pre-checked | open, recommendation |
| I13 | INFO | Behind a tunnel without `SESHATLAS_TRUST_PROXY`, every visitor shares one rate-limit bucket | open, operator note |

### I1 (HIGH, fixed): the entity cursor held the real names

- **What:** `list_entities` returns a `next_cursor` for paging. That cursor is the owner-side one:
  `base64url({"f":"<hash>","k":["alexandra quill","<id>"]})`, the real (folded) name of the last entity on the page. An app
  with the default profile reads every non-client entity name by calling `list_entities` with `limit: 1` and decoding the
  cursor. The reading and prediction cursors held exact times (`<ms>|<id>`), which also defeats `coarsen_dates`.
- **Related oracle:** the tool took the stored page and then dropped hidden or non-matching rows, so `list_entities`
  `{query: "alexandra", limit: 1}` came back as an empty page *with* a cursor whenever two or more stored entities matched:
  an existence test for a real name. `list_open_predictions` had the same shape for predictions of hidden readings and, by reading
  the code, could skip rows that were cut off mid-page.
- **Where:** `apps/server/src/mcp/tools-entities.ts`, `tools-readings.ts`.
- **Reproduce (before):** the canary journal, `list_entities {limit: 1}` as `pseudonymize`: cursor decodes to
  `{"f":"9730eed87fd4d8b5","k":["alexandra quill","01a1a51e-..."]}`; `strip` the same.
- **Fix:** `apps/server/src/mcp/cursor.ts`: cursors that leave through MCP are sealed (AES-256-GCM, key from the server
  secret, nonce a MAC of the plaintext so no randomness is needed). `pageVisible` pages over what the client may see and sets
  a cursor only when one more visible row exists. Tests: "cursors do not carry names or times" (round trip, tamper, the count
  oracle for limit 1 and 2, open predictions paging by one).

### I2 (MEDIUM, fixed): fields the canary journal never filled

- **What:** with a name written into these fields, a `pseudonymize` or `strip` app saw it in clear: an entity's
  `relationship` (`get_entity`, `list_entities`), a reading's `question_category` (`search_readings`, `get_reading`), a
  prediction's `horizon.relative` ("until Zephyrine Okonkwo birthday": `get_reading`, `list_open_predictions`), and the
  free-form `correspondences` JSON of a personal card overlay, keys included (`get_card`). Bundles already redacted the
  relationship and the category, so the owner-side guarantee and the tool-side one differed.
- **Fix:** each goes through the redactor (`redactNullable`, `redactHorizon`, `redactJson` in `mcp/visibility.ts`).
  `list_open_predictions` now returns exactly six prediction fields instead of spreading the stored object. Tests: the
  `I2/I3` and card-overlay blocks (whole HTTP bodies for seven tools under both profiles).

### I3 (MEDIUM, fixed): the role word was the raw relationship

- **What:** `roleWord()` put the relationship text into `[a ...]`. Under `strip` every mention of that entity, in every tool,
  bundle and statistics key, became `[a Zephyrine Okonkwo's sister-in-law]`, and an email in the relationship survived too.
  It also reached the owner's own `strip` exports.
- **Fix:** `packages/core/src/redaction/redactor.ts`: under `strip` a relationship is cleaned with pseudonyms, emails and
  phone numbers before it is used (`[a Person A's sister-in-law]`). Test: `redaction.test.ts`, "does not let a name, alias or
  email in a relationship reach the role word".

### I4 (LOW, fixed): batches against the rate limit

- **What:** the SDK accepts a JSON-RPC batch of up to 100 messages. The limiter counted the HTTP request. One request ran
  100 `tools/call`s (each also writes an AuditEvent and an ExportRecord): 6000 calls a minute against a limit of 60. Needs an
  approved app, so LOW.
- **Fix:** `mcp/http.ts` reads the body once (bounded at 1 MiB, which also bounds a chunked body without `Content-Length`)
  and charges one hit per message. Tests: "counts every message of a batch", "refuses a body over 1 MiB ... without a
  Content-Length".

### I5 to I8 (LOW, fixed)

- **I5** (`core/redaction/names.ts`): the matching view folds `‘ ’ ‛ ʼ ′` to `'` and `‐ ‑ ‒ – — ― −` to `-`, as it already
  folded full-width letters. Tests: `redaction.test.ts`, "smart punctuation in names". *Still not matched, by design:* a
  spelling without accents (`Jose` for `José`) or a nickname that is not an alias; add the variant as an alias.
- **I6** (`mcp/tools-readings.ts`, `tools-entities.ts`, `visibility.ts`): with `coarsen_dates: month` the tools cut every date
  to `YYYY-MM` (reading, interpretation, follow-up, prediction, horizon, trailer, story dates) and withhold sky snapshots
  (the 干支 day and hour pin the instant), as bundles do. **Limit:** reading and entity ids are UUIDv7 and carry their
  creation time; bundles hide ids under this setting, a tool cannot. The setting reduces what a model reads; a client that
  decodes ids still learns when a record was made.
- **I7** (`packages/mcp/src/bridge.ts`): `redirect: 'error'`. Node's `fetch` should strip `Authorization` on a cross-origin
  redirect (not tested), but a 307/308 would still replay the JSON-RPC message (question and notes) to the new origin. Test:
  `bridge.test.ts`, "never follows a redirect".
- **I8** (`mcp/ctx.ts`, `tools-entities.ts`): `BAD_REQUEST` and a calendar `RangeError` become `INVALID_ARGUMENT`.

### INFO items

- **I9** `deploy/Caddyfile` now also deletes the `request` query parameter (the consent request id) from the access log. Caddy
  and Docker were not available in this environment, so the edit (one line, the same form as its neighbours) was not run
  through `caddy validate`: do that before deploying.
- **I10** `curl -H 'Host: 999.1.1.1'` gets an empty 500 from the Node HTTP layer on every route, before any handler runs: no
  data, no log line. The M5 fix (a 403 at `/mcp`) holds only for requests that reach the app, as in the harness.
- **I11** Documented in ADR-0028. Sorting by pseudonym would change the owner's list too.
- **I12** A client that omits `scope` (claude.ai does) gets every scope pre-checked on the consent screen, including
  `entities:read_sensitive` and `interpretations:write`. The owner can untick, and the consent screen marks both. Consider a
  smaller default (`scopes_default` without the sensitive scope).
- **I13** See the operator recommendations.

## Verified OK (tried and failed to break)

- **OAuth redirect handling:** 36 more hostile redirect URIs (on top of the ~50 in the M4 review) through the parser and the allow-list (userinfo, `@`, case, trailing
  dot or slash, default ports, `%2e`/`%2f`/`%252e`, `..`, backslash, NUL, tab, IDN, decimal/hex/short IPv4, IPv6 forms, `0.0.0.0`,
  `javascript:`, `data:`, `file:`, custom schemes, fragments, queries, port 0/65536/leading zero): refused, or allowed only
  where the pattern says so. An invalid client or redirect never redirects. The code, `iss` and `state` leave only through a
  redirect that passed both checks.
- **OAuth state machine:** read `store.ts` end to end. Exchange and refresh run synchronously inside one SQLite transaction in
  one thread, so two parallel exchanges or refreshes cannot both win (the existing tests exercise replay, binding to client,
  redirect, challenge and resource, narrowing, revocation, deletion). Tokens, codes and secrets are 256-bit and stored as
  SHA-256; comparisons are constant time.
- **No bearer token on cookie routes, no cookie on `/mcp`:** `/api/pending`, `/pending/count`, `/connected-apps`, `/audit-events`,
  `/mcp/status`, `/readings` with only a bearer: 401; accept with a bearer: 401; accept with a cookie and no CSRF token: 403;
  with a foreign `Origin`: 403; a cookie at `/mcp`: 401.
- **`/mcp` gates, on a real server:** 20 `Host` forms (case, trailing dot, port 99999, `@`, `/`, `,`, hex and decimal IPv4,
  IPv4-mapped IPv6, empty), 7 `Origin` forms (`null`, other host, `localhost` vs `127.0.0.1`, upper-case scheme, trailing
  slash), GET/DELETE/OPTIONS (405 or 403, no CORS headers), token in the query string (401), 2 MiB body with and without
  `Content-Length` (413), a `Content-Length` smaller than the body (400). Batches over 100, a 500 kB id, invalid JSON with a
  canary, invalid UTF-8, 200 000-level nesting, notifications, cancellation, progress tokens, unknown methods: clean replies,
  no stack, no body in the log.
- **Metadata is not poisoned** by `Host`, `X-Forwarded-Host` or `X-Forwarded-Proto` (issuer and resource come from
  `SESHATLAS_PUBLIC_URL`; in development only a loopback `Host` is believed). Production without an https public URL: OAuth
  endpoints 404, `/mcp` answers local tokens only; `SESHATLAS_MCP_ENABLED=false`: `/mcp`, the metadata and every OAuth
  endpoint 404.
- **Consent screen framing:** the SPA fallback for `/oauth/consent` carries `frame-ancestors 'none'`, `X-Frame-Options: DENY`,
  `form-action 'self'`, `Referrer-Policy: no-referrer`. The decision is a session + CSRF route, single use, and applies the
  scopes, profile and `can_see_clients` the form sent (a subset of what the request asked); a client revoked in between cannot
  be approved.
- **P10:** the architecture test (names, descriptions, exports, the single `INSERT`) is a text check, and it caught a
  `.delete(` in new `mcp/http.ts` code during this review, so it does bite. The 26 `p10.test.ts` cases cover a refused extra field,
  trashed or unknown readings, the cap of 100, edit-then-accept, and every read surface.
- **Logs:** request lines carry method, path and status only; a canary in a malformed `/mcp` body, tokens and codes never
  reached the log.
- **Dependencies:** `corepack pnpm audit --prod`: no known vulnerabilities; `@modelcontextprotocol/server` 2.4.0 is the latest
  release; no `eval`, `new Function` or child process in `apps/server`, `packages/mcp`, `packages/core`. The P1 guard passes
  (the new `mcp/cursor.ts` uses no randomness).

## Residual risks

1. **Redaction is still exact-text matching.** Beyond M4's list: spellings without accents, nicknames that are not aliases,
   descriptions ("my boss in Penang"), and a name inside a pack the owner installed (deck and spread names are not redacted).
2. **Ids reveal time** (UUIDv7), see I6.
3. **Open DCR on a public URL**: anyone can fill the 20 pending slots every 24 hours and keep a hosted connector from
   registering until the owner deletes them (M11), and floods the audit log with `oauth.client_registered` events.
4. **Bearer tokens are not sender-constrained** (as in the M4 review); a stolen token works until it expires or the owner
   revokes the app.
5. **Audit and export records grow without bound** (up to two rows per tool call); nothing prunes them.
6. **The consent screen is the only defence against a look-alike app**: an attacker can register "Claude" with a loopback or
   `claude.ai` redirect and send the owner a link. The redirect host on the screen is what tells them apart. The code cannot be
   stolen by a remote attacker (it goes to the registered redirect and needs the PKCE verifier), but a program on the owner's
   own machine can listen on a registered loopback port.

## Operator recommendations for exposing `/mcp` publicly

- Finish setup and choose a long passphrase **before** publishing the URL (the whole app is reachable, not only `/mcp`).
- Use `deploy/` (Caddy sets and overwrites `X-Forwarded-*`; port 8787 is not published). Keep `SESHATLAS_TRUST_PROXY=true` only
  with exactly one such proxy. Without it every visitor shares one bucket for `/oauth/authorize`, `/oauth/token` (120 a
  minute) and registration (10 an hour), so a stranger can lock your connectors out; with it set wrongly, a client-chosen
  `X-Forwarded-For` picks its own bucket (the last entry is used, so a proxy that appends is safe).
- Tailscale Funnel and cloudflared were **not tested**. Cloudflare appends the client address to `X-Forwarded-For`; check what
  your tunnel sends before turning `SESHATLAS_TRUST_PROXY` on.
- If you only use local clients, set `SESHATLAS_MCP_ENABLED=false` or leave `SESHATLAS_PUBLIC_URL` unset: nothing then
  accepts a registration. `deploy/docker-compose.yml` turns MCP on by default.
- Read the **redirect host** and the app name on every consent screen; deny anything you did not just start. Leave
  `can_see_clients` off and the profile at `pseudonymize` unless you know why not. Add a name's spelling variants as aliases.
- Review Connected apps now and then and delete what you do not use. Check the Pending queue before accepting: accepted text
  counts as yours.
- Run `caddy validate` on `deploy/Caddyfile` after pulling this change.

## Web side (not edited)

Read only: the consent screen checks that the `redirect_to` it was given leads to the registered origin and path before it
navigates (`apps/web/src/lib/mcp/text.ts`, `leadsTo`), model and app text is rendered as text (`lib/llm/Markdown.svelte`, no
`{@html}` in `lib/mcp`). Nothing to report. Still open for the web agent: show `scopes_default` as the owner's choice, not as
a recommendation, once I12 is decided.

## Not verified

- Any real hosted client (claude.ai, ChatGPT, Gemini); Tailscale Funnel; cloudflared; `caddy validate` of the edited
  Caddyfile (neither `caddy` nor a running Docker was available).
- Behaviour with very large journals (the entity and prediction scans are bounded at 1000 rows per call, like the reading search).

---

# M4.1 changes, 2026-11-04

Owner decisions 11 to 16 changed defaults and added a permission model on top of the reviewed M4 code. Written by the M4.1
server lead, **not** an independent review; the independent review should look at this section's changes first. Records:
[ADR-0029](adr/0029-mcp-off-by-default.md), [ADR-0030](adr/0030-step-up-permissions.md),
[ADR-0031](adr/0031-redact-unlinked-names-in-owner-exports.md). Spec read for the 403 format: MCP 2026-07-28
`basic/authorization`, "Scope Challenge Handling" (the current revision on 2026-11-04).

## What changed

| Change | Effect on the earlier findings |
| --- | --- |
| MCP is **off by default** (owner switch `PUT /api/mcp/enabled`, a column outside the settings document; operator `SESHATLAS_MCP_ENABLED` overrides and locks; read per request) | A default install exposes no `/mcp`, no OAuth endpoints, no DCR. The "docker-compose turns MCP on" note and M11 (open DCR) now apply only after the owner opts in |
| Off answers `404` problem+json before any other check; nothing logged beyond the request line | No `401` challenge advertising OAuth to a stranger |
| Authorize with no `scope` gets `context:read` only (was: every scope, pre-checked: **I12 closed**; `packs:read` was in that set until 2026-11-04, see residual 3); protected resource metadata `scopes_supported` is that minimal set | A client that omits `scope` no longer proposes `entities:read_sensitive` or `interpretations:write` to the owner |
| Consent may grant **more** than requested (any scope of the catalogue); audit `added_by_owner` | The old "can only narrow" rule is gone on purpose; the owner is the only actor |
| Insufficient scope: `403` with `scope`, `resource_metadata`, `error_description`; plus a **permission request** row; the owner grants/denies in the session UI | New owner-facing queue; see risks below |
| The client record is the single source of truth: `setClientScopes` is the only writer; widening also widens live tokens/grants | Replaces the M4 rule "a token never widens". Narrowing and revoking are unchanged and tested |
| Owner exports redact unlinked names under `pseudonymize`/`strip` (setting, default on) | Closes residual risk 3 of the M4 review (owner exports not widened) by default |

## What was tested (negative cases first)

- `mcp/toggle.test.ts` (10): default off on every endpoint and method including a bad token (404, not 401); registration
  creates nothing; the request log has only `request` lines and no token; **a whole-document settings save, from a stale tab or on
  purpose, cannot flip the switch** (the settings document does not know the field); the switch round trip keeps clients and
  tokens, which are unusable in between; audit events only on change; a consent request open during off is closed; operator `true`
  locks the switch (409 either way, nothing audited, settings still save), operator `false` beats a stored `true`; an invalid value
  stops the boot; a bearer token, no session, a missing CSRF token, a foreign Origin and a malformed body cannot flip it.
- `mcp/permissions.test.ts` (22): the 403 has `error`, `scope` (every needed scope in one challenge), `resource_metadata`
  and a description; resources are challenged the same way; a request per app and missing set, counted; not made by allowed
  calls; **an app token, no session, no CSRF token and a foreign Origin are refused on all five routes**; unknown ids 404;
  grant works on the next call with the same token; narrower than asked; beyond the request and bounded by the catalogue
  (`admin`, `readings:write`, `*`, `[]` are 422); narrowing and revoking undo it on the next call; a granted
  `interpretations:write` makes only pending items and the app cannot accept or reject; deny, re-ask, 24 h mute, expiry; **300
  refusals leave at most 12 rows; 22 apps cannot push the waiting list past 100**; no client-chosen text in the table; a refresh
  cannot exceed the grant, follows widening, and is narrowed by narrowing; step-up through OAuth (returning-app consent shows
  `scopes_new`, the new scope works, the old token follows); the overview; no joke permission exists.
- `llm/unlinked-names.test.ts` (7): `none` is untouched with the option on or off; `pseudonymize` and `strip` replace linked and
  unlinked names, trashed entities and an unconsented client included, and the client neither gates the export nor is recorded;
  option off keeps the name; a document without the field counts as on; bytes are identical when no stranger is named; MCP
  ignores the option; 300 entities export in time.
- `llm/relevant.test.ts` (4): the filter that keeps only the strangers a bundle can name gives the same text as the full list under
  both profiles (case, full width, invisible characters, final sigma, CJK, a pseudonym that protects a longer one).
- `db/migrate.test.ts`: an M4 database upgrades (`requested_scopes` backfilled from `scopes`, new tables empty).
- `oauth-authorize.test.ts`, `oauth.test.ts`, `oauth-config.test.ts`, `access.test.ts`, `records.test.ts` changed where the old
  behaviour was the thing that changed (defaults, grant more, off is problem+json, "never widens" became "widens on the next call").

## Residual risks

1. **The permission dialog is a new place to be asked for more.** An approved app (or an attacker who registered a look-alike and
   was approved) can make the owner see "allow readings:read" at any time. It cannot grant itself anything; the dialog marks
   `risk: high`; the owner can mute for 24 h; rows are capped (12 per app, 100 waiting) and expire after 7 days. The screen must
   show who is asking (kind, name as text, how often) and warn on high risk (handoff).
2. **Widening is propagated by write-through.** A narrowed-on-purpose token (RFC 6749 section 6) also receives the *added* scopes.
   The client's scopes remain the ceiling, so nothing can exceed the grant, but token rows and client row can differ; tests assert
   the token row and the observable result after a permission grant, a `PATCH` and a larger consent, and `setClientScopes` is the only
   writer of the client's scopes.
3. **`packs:read` was in the default set and is not strictly non-personal.** `get_card` returns the owner's personal card overlay
   (their own notes per card, redacted for names). An app with only the defaults could read those. Resolved 2026-11-04: the owner
   removed `packs:read` from the default (the default is `context:read` only; ADR-0030, amendment).
4. **Permission-request counters are updated on every refusal** (bounded by the per-app MCP rate limit; the limiter is in memory,
   M10). The audit log already wrote one event per refusal.
5. **The M4 web build has no MCP switch**, so until the new screens ship the owner can switch MCP on only with `PUT /api/mcp/enabled`
   (the route is documented in the handoff), or the operator sets `SESHATLAS_MCP_ENABLED=true`.
6. **Redaction of unlinked names is exact-text matching** (ADR-0031): nicknames that are not aliases, unaccented spellings and names
   that are ordinary words. With the option on, a person called "Hope" is replaced wherever "Hope" appears as a word.
7. **Local (stdio) clients cannot re-authorize**, so the permission request is their only step-up. The bridge's 403 text now says the
   owner has been asked.
8. **Not verified:** a real hosted client doing the step-up flow (claude.ai, ChatGPT); the browser screens (not built yet); the e2e
   `m4-*` specs against a rebuilt web app.

## Verified OK

- Bearer tokens still do not reach any `/api` route (the five new routes included); the accept and reject routes still refuse
  them; `corepack pnpm guard` passes (`newId` only; no new randomness outside `oauth/`).
- Every `/mcp` call still re-checks the token and uses `token scopes ∩ client scopes`; revoking deletes the app's open requests.
- The stdio bridge, the SDK client test and the P10 tests pass unchanged apart from the messages above.

---

# M4.1 independent review, 2026-11-04

A reviewer who did not write M4.1 tried to break it: the MCP switch (ADR-0029), minimal scopes, step-up and permission requests
(ADR-0030), unlinked names in owner exports (ADR-0031) and the new screens (ADR-0032). The authors' ADRs and the "M4.1 changes"
section above were treated as claims. Method: read `oauth/permissions.ts`, `store.ts`, `api.ts`, `routes.ts`, `mcp/server.ts`,
`http.ts`, `llm/bundle.ts`, `relevant.ts`, the core redactor and the Svelte screens; then attack with real requests (the Hono
harness for logic, a real server on a throwaway data directory and `curl` for headers, a populated database taken back to the
pre-0006 state for the migration). Conformance was judged against MCP authorization 2026-07-28 (fetched 2026-11-04: "Scope
Selection Strategy", "Scope Challenge Handling", "Step-Up Authorization Flow"). Tests: `apps/server/src/mcp/review-j.test.ts` (19
cases) and `llm/relevant-prefilter.test.ts`; other changed tests are listed per finding. Decision record:
[ADR-0033](adr/0033-m41-review-fixes.md). Severity as above. The earlier M4 attacks were re-run (see "Verified OK").

## Findings

| ID | Sev | Title | Status |
| --- | --- | --- | --- |
| J1 | MEDIUM | A stale Permissions tab brought back a permission the owner had taken away in another tab (every one-click change restated the whole list) | fixed |
| J2 | MEDIUM | The unlinked-names filter cost 3.3 ms per person on every export, preview and MCP bundle (33 s for 10 000 people); ADR-0031's "repeats are milliseconds" was not true | fixed |
| J3 | LOW | An app could be named with characters that draw nothing (Hangul filler, braille blank, variation selectors) and show as a blank in the permission dialog | fixed |
| J4 | LOW | A person recorded in ALL CAPS ("JOHN SMITH", "ANNA") is not redacted when written "John Smith" or "Anna"; with both spellings recorded, "Anna" is not redacted at all | fixed (core, since M3; owner decision 20, ADR-0034) |
| J5 | LOW | Once a journal passes somewhere between 1000 and 2000 people, the MCP read tools (measured: `get_reading`, `search_readings`) always fail with INTERNAL after stalling the server (5.6 s at 10 000 people): "Regular expression too large" | open (since M4), fails closed |
| J6 | INFO | The stdio bridge said "HTTP 404" when MCP is off, which is now what every existing local client meets after upgrading | fixed |
| J7 | INFO | The permission dialog and the consent screen pre-tick high-risk scopes the app asked for, and the dialog names the app by its name only | answered by owner decisions 18 and 19 (fixed, ADR-0035; re-reviewed in M4.2) |
| J8 | INFO | Design residuals (below): narrowed tokens receive later widening; a request can name a scope the app already holds; stale full-list writers remain in the edit dialog and the consent screen; an in-flight request outlives the switch | accepted |

### J1 (MEDIUM, fixed): a stale tab undid another change

- **What:** `PermissionsOverview.change()` built `held` from the data the screen loaded, added or removed one scope and sent the
  whole list in `PATCH /api/connected-apps/:id { scopes }`, which replaces the app's scopes. Tab B takes `entities:read_sensitive`
  away; tab A (loaded earlier) still shows it granted; the owner allows something harmless in tab A and the request carries the
  sensitive scope too. The permission and, through write-through, the app's live tokens come back, audited only as a `scopes_added`
  on an update the owner thinks was about another scope. The reverse also happens (a scope allowed in tab B is dropped).
- **Fix:** `PATCH` gains `add_scopes` / `remove_scopes` (core `PatchConnectedApp`, `oauth/api.ts` `scopesAfter`), applied inside the
  transaction to what the app holds when the request arrives; the Permissions screen sends only the scope it changes. Both lists
  may not name one scope, may not be combined with `scopes`, and the last permission cannot be removed. Tests: `review-j.test.ts`
  "J1", `PermissionsOverview.svelte.test.ts` (bodies are now `{ add_scopes }` / `{ remove_scopes }`).
- **Not changed:** `scopes` (the edit dialog, the consent decision) still replaces. Those are forms the owner reads before saving, but
  they start from data loaded earlier, so the same race exists there in a visible form.

### J2 (MEDIUM, fixed): the filter was the cost

- **Measured (before):** owner `pseudonymize` preview with 1000 people 3.1 s, 3000 people 9.6 s, every time; 10 000 people about 33 s.
  `relevantNameOnly` compiled the redactor's full pattern per person (about 0.5 ms per spelling) and ran it over a bundle-sized
  text (the whole `BundleInput`, deck and spread text included); the claimed saving ("0.8 s instead of 2.1 s for 300", "repeats a few
  milliseconds") did not hold: it was as slow as compiling the redactor itself and nothing was reused. The same code runs for MCP
  bundles, so an approved app calling `get_context_bundle` in a loop could keep the one process busy.
- **Fix:** a bare-literal pre-check per group of 64 people (core `termBody`, `llm/relevant.ts`); the real matcher only for people whose
  spellings occur. An in-process cache of matchers was tried first and measured worse (about 100 KB of compiled code each, out of
  memory at 2500 people), so it was dropped. After: 3000 people 345 ms, 10 000 people 1.1 s, MCP bundle at 10 000 people 0.9 s,
  retained memory flat. Soundness: a match of the real pattern contains a match of the bare spelling on the same folded text;
  `relevant-prefilter.test.ts` compares with testing everyone over 400 seeded rounds (case, full width, invisible characters,
  decomposed accents, final sigma, ß/ẞ, ſ, Kelvin sign, İ, CJK, kana, acronyms, pseudonym/role-word protection).

### J3 (LOW, fixed): blank names

`cleanName` stripped zero-width and bidi characters but not the letters and marks that draw nothing. Test: `review-j.test.ts` "J3"
(twelve hostile names through dynamic registration). Names are shown as text everywhere (no `{@html}` in `apps/web`), capped at 80
code points; homoglyph look-alikes ("Cłaude") cannot be fixed by cleaning, see J7.

### J4 (LOW, fixed): all-caps names

Pre-existing (ADR-0006: "acronym aliases match case-sensitively", meant for `AT`, `JT`). The rule was applied to any term of capitals
(2+ letters) including an entity's name, and the duplicate check ran before it. Reproduced in core: an entity named `ANNA` turned
`Anna met ANNA and anna` into `Anna met X and anna`; `JOHN SMITH` did not redact `John Smith`; with entities `ANNA` and `Anna`,
`Anna` was not redacted at all. M4.1 made it matter more (every stranger is now matched in owner exports too).
- **Fix (owner decision 20, [ADR-0034](adr/0034-case-insensitive-name-redaction.md)):** redaction is case-insensitive; only an ALIAS of
  two or three capitals in one word (`AT`, `JT`) is exact, and a term without the new `NameTerm.alias` flag never is. The duplicate
  check keys exact terms on their text, the others on lower case; exact terms are listed last so a rejected hit cannot hide another
  term. Callers flag aliases only (`createRedactor`, `llm/relevant.ts`, `entities/scrub.ts`). `termBody` and the relevance
  pre-check are unchanged and still sound (the pre-check is case-insensitive).
- **Tests:** `names.test.ts` "J4: case-insensitive names, case-sensitive short aliases" (the three reproductions, `BOB`, `AT`, `ATK`,
  four-letter and multi-word aliases, duplicates in both orders, CJK, idempotence), `unlinked-names.test.ts` "a name recorded in
  capitals" (owner export under both profiles and an MCP bundle), `scrub.test.ts`, and the seeded `relevant-prefilter.test.ts`.

### J5 (LOW, open): MCP read tools at scale

`ctx.redactor()` (`mcp/ctx.ts`) builds one redactor over every entity. Measured with a name and two aliases per person: 1000
people work, at 2000 V8 refuses the pattern ("Regular expression too large") and `get_reading` and `search_readings` (and by the same
code the other tools that redact free text) answer INTERNAL; nothing leaks, and at 10 000 people each call holds the event loop for
5.6 s. `get_context_bundle` is fine (J2). The fix is the same pre-check applied per text before the redactor is built; not done
because it touches every tool.

## Verified OK (tried and failed to break)

- **MCP switch.** Off answers a plain `404` problem+json for 28 paths (`/mcp` with trailing slash, double slash, case, `%6dcp`, `./`,
  query; every `/oauth/*`; the three `.well-known` documents and their variants) under 7 methods, no `WWW-Authenticate`, no CORS, no
  OAuth text; on a real server the SPA pages (`/oauth/consent`, `/settings/permissions`, `/pending`, `/settings/apps`) carry
  `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `form-action 'self'`, `Referrer-Policy: no-referrer`. The consent API and DCR do
  nothing while off (no client row). The setting is read per request (no cache; only the metadata document has `max-age=300` while
  on). `PUT /api/settings` sets only `data`, so a stale tab cannot flip it, and an extra `mcp_enabled` key is a 422. The mirror
  import and setup never write the column. A bearer token (local or OAuth) is a 401 on the toggle; every one of the contract's session
  routes (all of them, enumerated from `routes`) answers 401 to both token kinds. Env: `TRUE`, ` false `, `1`, `0` set the override,
  empty or blank is unset, `yes`, `on`, `2`, `tru` stop the boot.
- **Migration 0006 on a populated database** (a real server database with an owner, a reading, an OAuth app with tokens and a local
  token, taken back to 0005 by dropping the new tables and columns and the migration record, then opened by the new code): the journal
  timestamps are increasing, the owner starts with MCP off, old tokens meet a 404 (not a 401), nothing in `oauth_clients` or `settings`
  changed, `requested_scopes` was backfilled, the new tables are empty; after the owner signs in and switches MCP on, the old local
  token works with its old scopes and a call outside them leaves a permission request.
- **Step-up.** The 403 is `insufficient_scope` with every scope the call needs in one `scope`, `resource_metadata` and an RFC 6750
  conformant description, as the spec's "Runtime Insufficient Scope Errors" asks; the 401 carries no `scope` (a SHOULD, kept out
  deliberately so the SDK does not enforce it on every token) and the protected-resource `scopes_supported` is the minimal set, as the
  spec's Scope Selection Strategy intends. Hostile tool, resource and prompt names (200 kB, RTL, zero-width, `../`, `resource:x`) leave no
  request and no audit text; the stored tool is always a name of this server. 150 concurrent refusals leave one row per missing set
  and a count of 150. A request for app A cannot be granted to B, to a revoked app or a deleted one (404, cascade); replays and a
  second tab get 409; an expired request is a 404. PATCH widening needs the session and CSRF, refuses a foreign Origin, `admin`,
  `readings:write`, `followups:write`, `*`, an empty list, case variants and padded names. Narrowing and revoking act on the very next
  call for access and refresh tokens, OAuth and local alike; a refresh cannot ask for more than the client holds; a deleted app's token
  is a 401. The consent decision refuses extra keys, other scopes, `[]`, a string; it works once; `scope` absent, empty, blank, repeated,
  unknown, upper case and 5000 characters behave as documented.
- **Owner exports.** A stranger's name in the question, notes, a tag, a location, a placement note and a related reading is replaced
  under `pseudonymize` and `strip`, for clipboard and file, in `markdown`, `markdown_json` and `json`; `none` does no lookup; the sidecar
  never renders the redaction-only people (`related_entities` is read by the redactor and the consent gate only); the option off keeps
  bytes identical; MCP ignores the option.
- **Web.** No `{@html}`, `innerHTML` or `window.open` in `apps/web/src` except the decoder in `lib/llm/markdown.ts` and
  `window.location.assign` after `leadsTo` has checked the answer against the registered address. The permission dialog opens only on
  a click on Review (the request is a snapshot, a list refresh cannot swap it under the dialog), sends exactly the ticked scopes, and the
  joke permissions are plain list items with no handler; the server answers 422 to anything outside the catalogue anyway.
- **Regression sweep.** `corepack pnpm check` (3219 tests pass; the 100 ms wall-clock tripwire in `packs/pack.test.ts` failed once at load
  average 10 and passes alone), P1 guard, schemas, typecheck; `corepack pnpm audit --prod`: no known
  vulnerabilities; no dependency added.

## Residual risks

1. **J7.** An approved app can make the permission dialog appear whenever it is refused. The dialog pre-ticks what the app needed,
   including `entities:read_sensitive` or `interpretations:write`, and Allow is one click; the consent screen does the same for what
   the app asked. The only identity shown is the name (cleaned, 80 characters, plain text) and the kind, not the address it connected
   from or when it was approved, so a look-alike of an app the owner trusts is hard to tell apart.
2. **J8.** (a) Write-through gives a token an app deliberately narrowed (RFC 6749 section 6) the scopes the owner later grants the
   client; the client's scopes stay the ceiling, so nothing exceeds the grant. (b) A narrowed token that calls a tool outside its
   narrowing makes a request for a scope the client already holds; Allow cannot fix it (the token is narrower than the client), so
   the app keeps being refused and the request re-opens. (c) The edit dialog and the consent decision send whole lists. (d) A request
   that passed the switch check completes after the owner turns MCP off (milliseconds). (e) A denied or muted request can still be allowed
   later, and Allow in a stale tab beats a Deny in another (deliberate: the owner clicked). (f) Non-GET requests to the off paths get a
   404 where an unknown path gets 405; it tells a stranger only that the route exists in this version.
3. **The first export after a restart** pays the compile of the matchers of the people it names (small); nothing is cached.
4. **Not verified:** a real hosted client doing the step-up; WebKit and screen readers; the browser (`e2e`) specs were not re-run
   against the changed Permissions screen (its unit tests were); behind Tailscale Funnel or cloudflared.

## Questions for the owner

1. ~~Should high-risk scopes be un-ticked by default in the permission dialog and on the consent screen, even when the app asked for
   them?~~ **Answered: yes** (owner decision 18, ADR-0035; reviewed again in M4.2).
2. ~~Should the permission dialog and the consent screen show where an app connected from and when the owner approved it?~~ **Answered:
   yes, with a coarse network only** (owner decision 19, ADR-0035; reviewed again in M4.2).
3. ~~J4: are all-caps names acronyms?~~ **Answered: no** (owner decision 20, fixed, ADR-0034): only an alias of two or three capitals in
   one word is case-sensitive. M4.2 closed two gaps in "any case" (K4, K6 to K8).

---

# M4.2 independent review (11 findings), 2026-11-04

A reviewer who did not write M4.1b tried to break owner decisions 17 to 20 as built: loopback redirect URIs on any port, powerful
permissions never pre-ticked, where an app came from (migration `0007`, `registered_from`), and case-insensitive name redaction
(ADR-0034, ADR-0035). Method: read `oauth/redirect.ts`, `config.ts`, `routes.ts`, `store.ts`, `api.ts`, `permissions.ts`, `clients.ts`,
`provenance.ts`, `http/request.ts`, `auth/device.ts`, `redaction/names.ts`, `redactor.ts`, `llm/relevant.ts`, `entities/scrub.ts` and the
Svelte screens; then attack with real requests through Hono's `app.request` (the surface a browser or a hostile app has), a seeded fuzz
of the relevance filter against the redactor it stands in for, and measurements on 1000 to 10 000 people. Tests:
`apps/server/src/oauth/review-k.test.ts` (93), `apps/server/src/llm/review-k.test.ts` (39), `apps/web/src/lib/mcp/review-k.svelte.test.ts` (3).
Decision record: [ADR-0036](adr/0036-m42-review-fixes.md). Severity as above. No owner decision was reversed.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| K1 | LOW | "Deny and don't ask again for 24 hours" muted one set of missing scopes, not the app: another tool needing other scopes queued it again at once (up to 11 more rows) | fixed | `oauth/review-k.test.ts` "the 24-hour mute is the app's" |
| K2 | LOW | The permission dialog ticked a permission it could not classify (no catalogue: unknown risk counted as medium), so a powerful one could start ticked. Not reachable today (both screens wait for the catalogue) | fixed (defence in depth) | `web/.../review-k.svelte.test.ts` "K2" |
| K3 | LOW | `coarsenIp` turned an IPv4 written as hex groups (`::ffff:cb00:714d`) into `0:0:0::/48`, which the app list calls "This computer" | fixed | `oauth/review-k.test.ts` "hex-mapped IPv4" |
| K4 | LOW | "Any case" missed the letters whose capital is not a simple case pair: `Weiß` was not hidden as `WEISS`, `Ismail` not as `İSMAİL` (the J4 class, for German and Turkish names) | fixed | `llm/review-k.test.ts` "K4: case-insensitive means every way a keyboard writes the name in capitals" |
| K5 | INFO | e2e `language-aliases.spec.ts` (zh-CN) looked for the pre-ADR-0034 hint ("全大写的别名"). A test problem: the product text ("两到三个大写字母的别名") is right, because four capitals are not case-sensitive | fixed (spec updated; both tests pass, chromium) | `e2e/tests/language-aliases.spec.ts` |
| K6 | MEDIUM | The J2 pre-check was defeated by initials: a case-sensitive alias ("AT") was searched in any case and without word edges, so it matched "at", "that", "state" and nearly every stranger passed. Owner decision 6 gives every multi-word person initials. Measured, same data: 1000 people 2.4 s, 3000 people 7.2 s per bundle or export (the J2 figure was 0.35 s for 3000); after: 0.15 s, 0.23 s, 10 000 people 0.53 s (J2: 1.1 s) | fixed | `llm/review-k.test.ts` "a short capital alias does not drag the whole journal", "10 000 people" |
| K7 | MEDIUM | A stranger's name left in clear under `strip`: the role word of a found stranger is their relationship ("Alice Wong's sister-in-law"), and the filter did not follow names inside the relationships of the people it kept. Owner exports and MCP bundles with profile `strip`. Since ADR-0031/J2 | fixed | `llm/review-k.test.ts` "K7", "through a real owner export and a real MCP bundle" |
| K8 | LOW | The filter looked at the raw text; the redactor composes (NFC) and takes emails and phone numbers out before matching names. Decomposed Hangul or accents, and a name that is a word of its own only once an email next to it is gone (`ЖК_x@y.com`), were ruled out and so not replaced. Found by the fuzz | fixed | `llm/review-k.test.ts` "K8"; `relevant-prefilter.test.ts` oracle now prepares the text as the redactor does |
| K9 | LOW | Nothing swept `oauth_requests` between registrations and visits to Connected apps: an app asking again and again (120 a minute per address) grew the table without end | fixed | `oauth/review-k.test.ts` "K9" |
| K10 | INFO | "This computer (127.0.0.0/24)" is only as true as the address the server sees: behind a local proxy without `SESHATLAS_TRUST_PROXY`, an app registered from the internet is labelled "This computer". The hint now says so (en, zh-CN). The proxy's own access log (Caddy) keeps client addresses; "never in the request log" is about the server's | fixed (words) | `Consent.svelte.test.ts`, `m41b-risk-provenance.spec.ts` still match |
| K11 | INFO | Every client registered with a port before this change now accepts any port (decision 17 applies to existing rows; no row is rewritten, `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` keeps them exact) | accepted (consequence of decision 17) | n/a |

### Fixes in detail

- **K1.** `recordPermissionRequest` returns early when any request of the app has `muted_until_ms` in the future (it still notes what the
  app asked for). The call is refused as before. Granting the muted request clears the mute.
- **K4.** `fold` in `redaction/names.ts` maps `ß`→`ss`, `ẞ`→`SS`, `İ`→`I`, `ı`→`i` for terms and text alike, so `termBody`, the
  relevance pre-check and the matcher keep agreeing; the fast path of `folded()` also looks for these four letters. Alias `SS` stays exact:
  the capital ß is `SS`, the small one `ss`.
- **K6 to K8** (`llm/relevant.ts`). The cheap check searches a case-sensitive alias as written (`isCaseSensitiveTerm`), gives a spelling
  that starts or ends with an ASCII letter or digit an ASCII edge (weaker than the redactor's own edge, so a text it rules out holds no
  real match), prepares the haystack as `redactor.text` does (NFC, `stripEmails`, `stripPhones`), and repeats with the relationships of
  whoever it found until nothing new turns up. The result keeps the candidates' order. The seeded test against the redactor compares
  `createRedactor(profile, relevantNameOnly(everyone, text))` with `createRedactor(profile, everyone)` under both profiles.

## Verified OK (tried and failed to break)

- **Loopback redirects** (live `/oauth/authorize`, registration, token, refresh). 62 hostile spellings of a registered `http://127.0.0.1:7000/cb`
  end in the fixed error page with no `Location`, nothing echoed and no consent request: look-alike hosts (`127.0.0.1.evil.test`,
  `localhost.evil.test`), user-info tricks (four orders), decimal, hex, octal and short IPv4 (`2130706433`, `0x7f.1`, `0177.0.0.1`,
  `127.1`, trailing dot), IPv4-mapped IPv6 in both spellings, expanded `::1`, `0.0.0.0`, `LOCALHOST`, the other two loopback hosts, ports
  65536, 99999999999, -1, `abc`, empty, `07000`, a space, `80%2f..`, path trailing slash, case, `//`, `./`, `x/../`, `%2e%2e`/`%2E%2E`,
  `%2f..%2f`, CR LF, NUL, tab, bidi override, backslash, space before and after, query and fragment (also empty), `https`, `HTTP`, `ftp`,
  `javascript:`, `data:`, scheme-relative, relative, empty. The same list at registration is refused except spellings that are simply
  another valid loopback address. Any port from 1 to 65535 passes; port 0 is accepted as an address (a browser cannot connect to it).
- **Non-loopback stays exact**: an operator's `https://example.com:*/cb` lets a client register `:8443`, and authorize with `:9443`, no
  port or `:443` is refused; claude.ai on `:8443` is refused; a hosted client cannot be sent to a loopback address or the reverse. A pinned
  loopback port in `SESHATLAS_OAUTH_REDIRECT_ALLOW` (defaults off) stays pinned and registration of another is refused.
- **Open redirect on error paths**: unknown client, no client, client twice, redirect twice (one good, one evil), another app's redirect,
  `response_type=token` with an evil redirect, a broken everything: all fixed pages. Errors after validation go only to the validated
  address. Omitting `redirect_uri` works for exactly one registered address and then is that address.
- **The code and the token**: a code issued for `localhost:54321` is useless at the registered address, another port, a trailing slash or
  upper case, burns on the first failure, cannot hide the difference by leaving `redirect_uri` out, and another client cannot redeem
  it; refresh ignores a `redirect_uri` and a changed port changes nothing.
- **Consent POST tampering**: 17 scope spellings that are not in the catalogue (`readings:write`, `followups:write`, `admin`, `*`, upper
  case, padded, newline, zero-width, two scopes in one string, full-width colon and letters, empty, `__proto__`, `constructor`), alone
  and in a list with a valid one, wrong types, more than seven, an extra key and a `__proto__` key in the body: 422, and the request is
  not consumed (a clean answer afterwards works once). Duplicates are granted once. A powerful scope the app never asked for is the owner's
  act and is audited as `added_by_owner`; the code carries exactly the list. A revoked app or an expired request cannot be approved. No
  CSRF token and a foreign origin are 403. `left_out_by_owner` holds scope names only: the state, the code, the verifier, the challenge and the
  redirect address are in no audit row, and the plain code is in no table.
- **Permission grants**: exactly the named list, only adds; empty, null, string, unknown, upper case and extra keys are 422; no list gives
  the ordinary part of what was needed; only powerful with no list is 422 `HIGH_RISK_MUST_BE_NAMED` and gives nothing. Another app's
  request id never changes this app; a replay is 409; an expired one 404; a revoked or deleted app's 404; a denied one can still be
  allowed (deliberate); no CSRF token, a foreign origin and an app's own bearer token are refused (403, 403, 401). The audit event holds
  scope names and the request id.
- **Provenance**: with `SESHATLAS_TRUST_PROXY` unset `X-Forwarded-For`, `X-Real-IP` and `Forwarded` are ignored; with it set only the last
  entry counts, a script tag or blank as the last entry stores nothing; `registered_from` is `a.b.c.0/24` or `x:y:z::/48` or null in
  18 shapes of address (mapped, uppercase, zone id, NAT64, link-local, garbage, `0x7f.1`, trailing space); no table holds a full
  address, the registration response and the audit event do not echo it, the request log has method, path (no query), status and time.
  In the web app no provenance string reaches `{@html}` (there is none in `apps/web/src` outside the Markdown decoder), a hostile network
  or host renders as characters and a bidi override in a host is dropped.
- **Redaction**: the three J4 reproductions; alias `AT` and name `At` in both list orders (a name hides every spelling, the alias only
  the capitals, no list order changes that); aliases `ＡＴ`, `ÀT` (composed and decomposed), Greek `ΑΤ`, Cyrillic `ЖК`, Kelvin `KK`, `ATK`
  inside longer words and next to digits, four capitals, several words, capitals plus a digit or a dot, a titlecase digraph; entities
  `ANNA`, `Anna` and alias `ANNA` as one term, idempotent; the purge scrub with capitals (name in any case, `AT` exact, a longer name of
  someone else around it kept, a shared term skipped and counted); 29 regex-looking names (`(a+)+$`, `(a|aa)+`, `.*`, `[a-z]+`, `a{1,99999}`,
  `\1`, lookaheads, lone brackets, 200 repeated letters, 60 one-letter words) match as text and cost under 200 ms each; a 100 000-character
  text of the worst shapes under 2 s. Seeded fuzz of the filter against the redactor (random names and aliases from 37 tricky spellings, pseudonyms,
  relationships, texts in six casings including NFD and Turkish and German upper case): 250 rounds under two profiles in the suite and,
  after the fixes, four seeds of up to 5000 rounds each run by hand, with no difference. Through a real owner export (`pseudonymize`,
  `strip`) and a real MCP bundle: `WEISS MÜLLER`, `weiß müller`, a role word naming another stranger, decomposed Hangul and `Alex Tan`
  are all gone while `WM` is hidden and `wm` is not.
- **Web**: both screens start the powerful rows unticked with the line in the row's accessible description; the server gives exactly the
  list (also in the consent unit tests); `leadsTo` is checked before the browser leaves.
- **Regression sweep**: `corepack pnpm check` (see the end of this section).

## "Returning app keeps what it already holds ticked": agreed

Reviewer agrees with the choice in ADR-0035, with a limit. Unticking a held powerful permission would make a routine sign-in silently
narrow the app's live tokens (`setClientScopes` is the ceiling for every token), a bigger surprise than the one it prevents, and nothing
new is granted by keeping it. The limit is the redirect: what a returning-app code carries goes to whichever loopback port opened the
flow (see residual 1). The row says "What it already has / untick to take it away" and the loopback warning is above the buttons.

## Residual risks

1. **A program on the owner's computer can start a flow itself.** ADR-0035 says a local program that listens on a port of its choosing
   gets a useful code "only if it also holds the PKCE verifier (it does not)". That is not true of a program that opens
   `/oauth/authorize` itself: it chooses its own challenge and port. What stops it is the consent screen, which names the exact address,
   warns that any program there could be listening, and (since ADR-0035) shows when the app registered, was approved and last used. The
   change of decision 17 is that it no longer needs the registered port, so it can pass as a returning app (with the permissions that app
   holds) rather than only as a new one. Same trade-off as RFC 8252 section 8.3 accepts; the M4 review's residual 7 ("matched exactly") is
   superseded by the any-port rule. No code change.
2. **K10.** The network label is a hint and says so; with a local proxy that is not trusted it can read "This computer".
3. **Name matching is still a list of spellings.** Not matched: Cyrillic or Greek look-alikes of a Latin name (other letters), the
   decomposed lower case of `İ` (`i` + U+0307, produced only by JavaScript's `toLowerCase`), Greek polytonic capitals, Cherokee, `ǰ`.
4. **J5 is untouched**: the MCP read tools still fail closed past about 2000 people ("Regular expression too large"). K6 to K8 make the
   bundle filter faster and exact; they do not touch `ctx.redactor()`.
5. **K9 bound**: the table is swept on each new request, so the steady state is about an hour of requests (7200 rows at the limit).

## Not verified

- A real hosted client doing the flow with a changing loopback port (Claude Desktop, VS Code, MCP Inspector).
- The full browser suite (the orchestrator runs it); only `e2e/tests/language-aliases.spec.ts` was run, both tests pass on chromium.
  WebKit and screen readers were not tried.
- Behind Tailscale Funnel or cloudflared (forwarded headers).
- The hint sentence added for K10 in Chinese was written by the reviewer; have a Chinese reader look at it.

## Questions for the owner (M4.2)

1. Keep existing loopback clients widening to any port on upgrade (K11)? It is what decision 17 says; the alternative is to ask the
   operator to set `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` for old installs. No code is needed either way.
2. None else. The three questions of the M4.1 review are answered above (decisions 18, 19, 20).

# M5 independent review (L findings)

Date: 2026-11-05. Reviewer: an independent pass over milestone M5 (method adapters, packs, server, web entry, prompt composer; ADR-0037
to ADR-0041 and the `m5-*` handoffs), written against the code, not the handoffs. Method: read `core/src/methods/**`, `core/src/prompts/**`,
`core/src/bundle/{render,view}.ts`, `core/src/packs/check-other.ts`, `server/src/readings/{adapter,method-context}.ts`,
`packs/{personal-prompts,install,registry,routes}.ts`, `llm/bundle.ts`, `mcp/{tools-packs,tools-readings}.ts`, `mirror/import.ts`,
`entities/purge.ts` and the web entry, composer and i18n; then attack through `app.request` (the surface a browser or a hostile app has),
through hostile packs built in memory, and with independent re-derivations written from the SPEC and from tradition (scripts kept out of
the repo). Tests: `core/src/methods/review-l.test.ts` (26), `server/src/readings/review-l.test.ts` (56), `server/src/packs/review-l.test.ts`
(5), `server/src/mcp/review-l.test.ts` (4), `scripts/check-no-randomness.review-l.test.ts` (10). Decision record:
[ADR-0042](adr/0042-m5-review-fixes.md). No owner decision was reversed; SPEC.md and README.md were not touched.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| L1 | MEDIUM | The prompt engine was quadratic: `used`/`missing` were arrays searched with `includes` for every tag. A template of 100 blocks of 20 000 characters with different names took **71 s** on the single server thread (every request waits: MCP `get_context_bundle`, export, preview). Reachable from the personal pack (up to 1 MB), a hostile mirror or an imported prompts pack. The total text of all blocks was also uncapped (one block was, 60 blocks were not), and entity names were scanned per tag | fixed (Sets, one entity index, total cap; 71 s to 36 ms, same output) | `core/.../methods/review-l.test.ts` "the prompt variable engine under hostile templates" |
| L2 | MEDIUM | A method pack could take over the built-in I Ching tables without a word: `methodDataFor` took the first enabled pack with the adapter **by pack id**, not "the newest" (ADR-0039). An imported pack `aaa-iching` (a different id, so no "built-in" conflict) relabelled every cast in facts, bundles, search and MCP (`Heaven; the strong` became `SHADOW1`) while the web, asking `/api/methods/iching/data`, still showed the built-in names: the screen and the bundle sent to the model disagreed | fixed (the pack whose id is the method comes first; taking the id needs "replace") | `server/.../readings/review-l.test.ts` "cannot take over the built-in tables…", "needs the explicit replace choice" |
| L3 | MEDIUM | The loader checked only that `adapter` exists. The adapter reads tables leniently, so a method pack with 63 or 65 hexagrams, a number on the wrong lines, a pattern twice, a name that is not text, a 5 000-character name or a `__proto__` key installed fine and silently mislabelled casts | fixed (`ichingDataProblems` in `checkMethod`, code `SCHEMA`; the built-in pack and the `iching-mini` fixture pass) | `core/.../review-l.test.ts` "the I Ching table check" (19 cases), `server/.../review-l.test.ts` "is refused when its table is damaged" |
| L4 | MEDIUM | `mergeMethodData` threw (`(out[k] ?? []) is not iterable`) for a data file with a top-level `constructor`, `toString` or `__proto__` array. Every cast reading then answered **500** (view, create, bundle, search) until the pack was disabled | fixed (a Map; `__proto__` dropped; the loader also refuses the key) | `core/.../review-l.test.ts` "mergeMethodData ignores __proto__…" |
| L5 | MEDIUM | Pack text in `## Method facts` (hexagram, trigram and card names, the classical line texts) was put into the bundle without `noHeadings`. A pack name containing a newline and `# Instructions` forged a section of the text sent to the model; every other inserted text is neutralised | fixed (`noHeadings` in `buildView`; built-in output byte-identical) | `core/.../review-l.test.ts` "pack text in the facts section" |
| L6 | MEDIUM | Purging a person with the text scrub (decision 8) left their name in the **I Ching cast note**, in the reading and in the revision snapshots (the scrub knew the question, the context notes and the card notes only) | fixed | `server/.../review-l.test.ts` "purging a person who is named in a cast note" (fails without the fix) |
| L7 | LOW | A cast note had no length limit (the form stops at 500, the API at the 1 MB body) and `ReadingSummary.cast` sends it in every row of the list | fixed (`CAST_NOTE`, 2000 characters) | `server/.../review-l.test.ts` "caps the cast note" |
| L8 | LOW | A stored `card_ref` whose deck id is an `Object.prototype` member (`constructor/01`; a mirror import skips the write checks, a database edit does too) made `resolvePlacements` and `validateCards` throw: **500** on that reading's view and bundle. The write routes refuse such a ref first | fixed (own properties only) | `server/.../review-l.test.ts` "a stored card_ref that names an Object.prototype member" (500 without the fix); `core/.../review-l.test.ts` |
| L9 | LOW | The personal prompt pack could lock for good: trashed rows count toward the 300 blocks / 300 template rows, and nothing empties the trash | fixed (a full pack drops the oldest trashed rows first; a pack full of live rows still refuses) | `server/.../packs/review-l.test.ts` "lets a full pack make room" |
| L10 | LOW | A mirror carried a personal prompt pack past the 1 MB document cap the API enforces (60 locales of 20 000 characters pass every field limit) | fixed | `server/.../packs/review-l.test.ts` "a hostile mirror" |
| L11 | LOW | `get_card` by canonical key (searches all decks since M5) also looked at disabled decks and older versions: such a deck answered first and made the live deck look missing | fixed | `server/.../mcp/review-l.test.ts` "get_card by canonical key" |
| L12 | LOW | The P1 guard stopped 6 of 21 careless or clever ways to reach randomness. Now 13 of 21 (alias of `Math`/`crypto`, `{ random } = Math`, `x.random(`, a call split over two lines, `uuid`/`nanoid` imports, a clock with `%`, `.html`). The rest cannot be caught by a line scan (see "P1" below) | partly fixed; the limit is documented | `scripts/check-no-randomness.review-l.test.ts` |
| L13 | LOW | zh-CN: the Lenormand facts used 所问之人牌 for the significator while the wizard and the handoff use 代表牌; the composer's "Duplicate" was 复制, the word on the Copy button of the same screen | fixed (3 strings + 1 changed; nothing the handoffs flag was reworded) | `i18n` catalog parity tests |
| L14 | INFO | `prompt_ref.template_id@version` does not pin the text of the blocks: editing a block changes what an old template version produces (ADR-0041 decision 3). The export record's `bundle_hash` is the exact identity of what was sent | owner decision (documented, not changed) | n/a |
| L15 | INFO | `ReadingSummary.cast` (list rows) carries the cast note. Owner session and offline cache only; no connected-app path returns it (checked: `get_reading`, `search_readings`, `list_readings`, bundles, sidecar, facts) | accepted | `server/.../mcp/review-l.test.ts` "the cast note and the person it names never leave" |
| L16 | INFO | `GET /api/methods/:ref/data` has an ETag of the pack checksum, but its `name` follows the request's locale: after a language switch a 304 or the 5-minute private cache can show the method name in the old language. The tables are language-free | accepted (cosmetic) | n/a |
| L17 | INFO | `tsc` of `apps/web` fails in `lib/reading/grid-and-faces.svelte.test.ts` (an `exactOptionalPropertyTypes` complaint in a test), and Biome's formatter flags five web files (`i18n/en/reading.ts`, `methods/MethodFactsPanel.svelte` and three web tests under `lib/methods/`), so `pnpm check` stops at `biome check .`; typecheck of core, server, mcp, packs and the full test run were done separately (8 tests timed out under the parallel load, all pass alone). None is touched by this review; they look like the M5 web stream's work in progress | open (not mine) | `pnpm check` |

### Fixes in detail

- **Engine (L1).** `renderTemplate`: `used` and `missing` are Sets; the entity list is indexed once (`WeakMap`, first entity with the name
  wins, as the scan did); `composePrompt` collects names in Sets and stops after the template's total text passes `MAX_OUTPUT_CHARS`
  (reported as the variable `output too large`).
- **Tables (L2, L3, L4).** `methods/iching-data.ts` holds the check and the King Wen table (two 64-digit strings: lower and upper trigram
  of each number); `check-other.ts` calls it for `adapter: iching`; `mergeMethodData` and `deckOf` read own properties only;
  `method-context.ts` prefers the pack whose id is the method.
- **Bundle text (L5).** One call in `bundle/view.ts`.
- **Purge, cast note (L6, L7).** `entities/purge.ts` (`scrubCast`), `methods/iching.ts` (`CAST_NOTE_MAX`).
- **Personal pack (L9, L10).** `packs/personal-prompts.ts` (`makeRoom`), `mirror/import.ts` (size refine).

## Verified OK (tried and failed to break)

- **P1, nothing draws.** Grep of the whole M5 surface (core methods, prompts, bundle; server readings, packs, llm, mcp; web methods,
  wizard, composer, i18n) for `Math.random`, `getRandomValues`, `randomUUID`, `randomBytes`, `randomInt`, shuffles, "suggest",
  "surprise", "lucky", defaults that fill a line, a technique, a card or a significator: only ids (`newId()`, UUIDv7, in `ids.ts` and for
  record ids and the opaque `my-xxxxxxxx` suffix of a personal block) and auth/OAuth secrets. The I Ching entry starts with six empty
  lines and no technique (no radio `checked`); a Lenormand significator exists only when the person picks a card in the chooser; the only
  default is the previous reading's *spread* (owner decision 5), never a card.
- **P2/P10.** The classical 卦辞/爻辞 are shown in the UI under "Classical text (public domain, from the method pack; not written by
  Seshatlas)", appear in a bundle only as "Changing line texts" (SPEC §12.7: line texts when present), and are never written into an
  interpretation, a prediction, a statistic or an MCP `add_interpretation` body (no code path moves them; `changing_texts` is read by
  the renderer and the web panel only). A pending agent interpretation is absent from facts, view, bundle (full and `continue`),
  sidecar, search and every MCP output (tests for iching and Lenormand). The cast note and an `@Name` in it are absent from
  `get_reading`, `search_readings`, `list_readings` and `get_context_bundle` under `none`, `pseudonymize` and `strip`.
- **Boundary, create and PATCH.** 15 hostile casts (string, number, array, `{}`, `lines` as a string, 7 lines, 5 lines, 7.5, `'7'`, null,
  nested arrays, a note that is an object, unknown technique, technique as object, extra key) are 422 and echo nothing; `__proto__` in
  `cast` is dropped by the record parser (no pollution, no 500); four bad casts on PATCH leave the revision untouched; a stored cast
  reading cannot be switched to tarot without clearing the cast; a card method with a cast, an I Ching reading with a deck or cards,
  a Lenormand significator that is not in the deck (`CARD_UNKNOWN`), a `card_ref` naming another deck (`CARD_NOT_IN_DECK`), a position
  not on the spread, a tarot deck on a Lenormand spread, a rune turned 90 degrees or a non-reversible rune reversed, a playing-card key
  not in the deck, `constructor/01`, `__proto__/01`, `toString/01`, duplicate placement ids, a placement id taken from another reading
  (the other reading is untouched), 5 000 placements (`TOO_BIG` in 3 ms): all 422, none 500. A tarot card as a Lenormand significator
  through `deck_override` is accepted (mixed decks are the owner's pinned choice) and shows as "not in the layout".
- **Hostile method packs.** Unknown adapter: `METHOD_ADAPTER_UNKNOWN`. A pack with the built-in id: `PACK_CONFLICT` without the
  explicit replace choice. Rows, numbers, patterns, names, giant strings and reserved keys: see L3.
- **XSS.** No `{@html}` anywhere in `apps/web/src`; Markdown is tokenised into elements, links go through `safeHref` (protocol allow-list),
  the entity decoder is a `<textarea>`; hexagram, trigram and card names are text nodes and `aria-label` attributes (Svelte escapes both).
- **Composer engine.** `{{__proto__.x}}`, `{{constructor.constructor}}`, `{{a.toString}}`, `{{reading.__proto__}}` render `⟨missing⟩`; a
  `__proto__` template variable name is accepted without effect; a value containing `{{user.name}}` is shown as written (no second pass);
  `{{`×40 000 and 25 000 unclosed tags run in 30 ms; `\{{` stays literal; under `strip` `{{querent.summary}}`,
  `{{querent.relationship}}` and `{{entity "…".summary|relationship|pseudonym}}` (any spelling of the name) are `⟨missing⟩` and the name is the
  role word; under `pseudonymize` the existing tests hold; a client entity without consent refuses the whole bundle (409).
- **Personal pack routes.** Session required (the 401 sweep), CSRF 403, body over 20 000 characters 422, document over 1 MB 413, audit
  events hold the action and the category only (no text), delete and restore are soft with undo, ids are opaque, a block keeps its
  category, built-in blocks cannot be edited, `kind` is an enum in the route. Mirror import refuses an extra key, a bad id, a body over
  the limit, an unknown category and an oversize document, without echoing the person's text. The composer's ordering has the button path
  (up, down, remove, add; each named with the block's title, announced in a live region); drag and drop is a shortcut and ignores drops
  that did not start in the list.
- **MCP.** `list_decks`, `get_deck`, `get_card` need `packs:read` and `get_reading` needs `readings:read` (403 with the other scope only);
  `facts` hold counts, positions and pack text, no user text; the cast note never leaves; packs are installation-wide (not per person), so
  the canonical lookup cannot reach another person's data.
- **Performance.** `describeCast` over all 4 096 casts: 44 ms. A full 36-card Grand Tableau with a significator: bundle preview well under a
  second, facts section under 8 000 characters (about 1 000 tokens), sidecar facts under 120 000. The relevance pre-check with 10 000
  people on a text that now includes the 12 700 characters of the I Ching tables: 48 to 455 ms (ADR-0033/0036: 0.5 to 1.1 s), no
  regression. The method-data route: strong ETag, `If-None-Match` (also `W/` and `*`) answers 304.
- **Derived facts, independent re-derivation.** *Lenormand*: adjacent, diagonal, knight, mirror and Chebyshev/Manhattan distances for a
  3x3 box (significator at the centre, at a corner, at an edge, none) and for the 9x4 Grand Tableau (significator at all four corners, at
  two centre cells, none), written from ADR-0037 with doubled coordinates, agree pair for pair with the adapter (12 layouts); card n in
  house n lists exactly the cards that sit there when four cards trade places. A 9x4 board has 74 knight pairs (formula
  2[(m-1)(n-2)+(m-2)(n-1)]). *I Ching*: the 64 rows of `hexagrams.yaml` equal the traditional table written out independently (upper and
  lower trigram per number; the SPEC Appendix C fixtures 1, 2, 11, 12, 23, 24, 43, 44, 63, 64 agree), every row's trigram keys agree with
  its lines, the trigram table is the standard eight; 25 casts (all-changing both ways, all stable, `[9,7,7,7,7,7]` = 1 to 44, 20 seeded
  mixed) and all 4 096 casts give the same primary, relating, nuclear (lines 2-4 lower, 3-5 upper) and changing lines as the independent
  derivation. *Lenormand insets*: all 36 `correspondences.inset` equal SPEC §7.3's table and the Game of Hope table as written from memory
  of the usual sources (Rider 9 of hearts, Clover 6 of diamonds, Ship 10 of spades … Cross 6 of clubs); names and numbers agree.
  *Runes*: 24 runes in Elder Futhark order with the Unicode glyphs ᚠ…ᛟ, aett `freyr`/`hagal`/`tyr` by eights as SPEC §7.5, and the nine
  non-reversible runes of SPEC §7.5 (gebo, hagalaz, nauthiz, isa, jera, eihwaz, sowilo, ingwaz, dagaz) plus the optional blank.
  *Playing cards*: 52 keys `suit-rank` plus two jokers, canonical `playing:<suit>:<rank>` and `playing:joker:<colour>`.

### P1: what the guard can and cannot see

Caught after this review (13 of the 21 tried): `Math.random`, `crypto.randomUUID`, `globalThis['Math']`, `eval`, an alias of `Math`,
`{ random } = Math`, `x.random(`, `Math` and `.random()` on two lines, `uuid`/`nanoid`, a clock with `%`, an alias of `crypto`, computed
imports. Not caught (a line scan cannot): `Reflect.get(Math, 'rand' + 'om')`, `import { webcrypto as w }` then `w['get' + 'RandomValues']`,
`performance.now()` used as a die in a shape other than `%`, a hand-written generator, a `sort` comparator built on a clock, an exported
`drawCard` or `shuffleDeck` (only the exact names `draw`, `shuffle`, `pick`, `random` are flagged), code in a directory named `build`,
`dist`, `coverage` or `.data`, and anything under the allow-listed `auth/` and `oauth/` directories. The guard stays a tripwire; the
real defence is review, which found none of these in the M5 code.

## Residual risks

1. **The tables a third party ships.** The loader now guarantees structure and King Wen numbering, not that names and glosses are
   good. A pack can name hexagram 11 "Doom" (that is its author's text, shown as pack text; the bundle neutralises headings but not
   wording). Same class as card meanings in an imported deck.
2. **Prompt injection through pack or template text** is the expected channel (a block is the owner's own text, a deck is the author's).
3. **Single thread.** The engine and the tables are linear now, but a 4 MB text file in a pack and a 1 MB personal pack are still read
   whole. No change in kind from M2.
4. **Block text is not pinned per template version** (L14).
5. **Yaml keys.** The loader refuses `__proto__`/`constructor`/`prototype` in I Ching data; other adapters' data (`ziwei`, `bazi`) are not
   checked here and are merged with the same own-property code.

## Not verified

- A real browser: keyboard use of the I Ching entry and the composer (the button path is in the code, in `order.test.ts` and in
  `e2e/tests/m5-composer.spec.ts`, which I did not run, and not walked by hand), screen readers, 390 px layout, the service worker's cache of the method routes. The e2e suite belongs to another agent
  and was not run.
- A real YAML pack with a `__proto__` key through the `yaml` library (the loader check and `mergeMethodData` were tested with
  `defineProperty`/`JSON.parse` objects, which is what an own `__proto__` key looks like).
- The wording of the Chinese hexagram names and glosses (ADR-0038 lists them for the owner). I only compared the 64 names, pinyin and
  the 36 Lenormand names against what I know; nothing looked wrong. `aett` is "组（aett）" in the catalog while the handoff says 氏族.
- Hosted clients (Claude Desktop, VS Code) against the new decks.

## Questions for the owner (M5)

1. Pin block text per template version (a hash per block in `prompt_ref`), or keep "a block is shared" and rely on `bundle_hash` (L14)?
2. Send only `technique` and `lines` in `ReadingSummary.cast` and fetch the note with the reading (L15)? Today the note rides in every list row.
3. Should the owner be able to choose among several method packs for one adapter (an alternative table set) instead of taking the
   built-in id with "replace"? Today only the pack whose id is the method (or, without it, the first by id) serves.
4. The classical text is Traditional while `name.zh` is Simplified (ADR-0038); the Chinese terms flagged in `m5-web-status.md` (including
   組/氏族 for aett) are still waiting for you.

# M6 independent review (M findings)

Date: 2026-11-05. Reviewer: an independent pass over milestone M6 on the server and the core (charts: ADR-0046 and ADR-0047;
annotations: ADR-0043; zh-TW: ADR-0044; pluggable method packs: ADR-0045, and the `m6-*` handoffs), written against the code, not the
handoffs. `apps/web/**` and `e2e/**` belong to the web stream (ADR-0048) and were not read or edited; a web pass comes later. Method: read
`core/src/providers/**`, `bundle/{render,view,text}.ts`, `prompts/template.ts`, `annotations/**`, `api/views/annotations.ts`,
`domain/settings.ts`; `server/src/context/**`, `entities/{routes,store,birth,purge}.ts`, `llm/bundle.ts`, `mcp/tools-entities.ts`,
`annotations/**`, `settings/routes.ts`, `mirror/{export,import}.ts`, `readings/{method-context,store}.ts`, `packs/install.ts`,
`scripts/i18n-zh-tw.mjs`; then attack through `app.request` (the surface a browser or a hostile app has), through hostile mirror files and
packs built in memory, and with independent re-derivations written from the sources and from tradition (scripts kept out of the repo, see
"Verified OK"). Tests: `server/src/review/m6-review.test.ts` (12), `m6-privacy.test.ts` (3), `m6-annot.test.ts` (4), `m6-packs.test.ts` (5),
`m6-mirror.test.ts` (2), `core/src/providers/review-m.test.ts` (4), `core/src/annotations/names.test.ts` (3). Decision record:
[ADR-0049](adr/0049-m6-review-fixes.md). No owner decision was reversed; SPEC.md and README.md were not touched.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| M1 | HIGH | **`strip` + `keep_birth_data` put the full natal chart into the text.** The chart gate was "profile `none`, or the owner's `keep_birth_data`". The redactor drops birth data under `strip` whatever the option says (`redactor.ts` `birth()`), so a client that consented only to anonymous use (`strip`, SPEC §10.5: "minimum for clients who consented only to anonymous use") got the birth date and time of the querent through the bundle `charts` section, `{{ziwei.*}}`/`{{bazi.*}}`/`{{western.*}}` and MCP `get_entity_chart` (all three read the same wrong gate). Needs the option on (default off) | fixed (`chartsMayLeave`: `strip` never) | `m6-privacy` "bundle: strip + keep_birth_data shows no chart", "MCP get_entity_chart: strip + keep_birth_data is unavailable" (both fail without the fix) |
| M2 | MEDIUM | `coarsen_dates: month` did not cover charts: a chart is read at the reading's own day (流日, 流时, the transits), so the exact day of a reading went out in the chart text while the header, the dates and the calendar section were by month | fixed (charts withheld, typed reason `redaction_profile`); owner question 1 | `m6-privacy` "no chart (nor the reading day) under pseudonymize + keep_birth_data + coarsen" |
| M3 | MEDIUM | **A personal wording forged a section of the bundle.** `PUT /api/annotations` accepted a `name` with line breaks; the bundle prints card names as `### <name> — upright (position)`, so `Fool\n# FORGED\n## Instructions` put real headings (and a fake `## Instructions`) into the text sent to the model, under every profile. Reachable from the owner's own typing, a hostile mirror file (`personal_annotations`) and, for pack names, a hostile deck (the L5 class, on the card heading this time). The wording of a card is also redacted like record text, which held | fixed (names are one line in the API schema, the mirror record and the index; `local`/`primary` run `noHeadings`; built-in output byte-identical) | `m6-annot` "flattens newlines and headings…", `core/.../annotations/names.test.ts` |
| M4 | MEDIUM | **A mirror file could write the text of a chart.** Entity snapshots in `derived_charts` were kept while `provider_version` and `input_hash` matched; the hash covers the inputs, not the words. A file with the same hash and `IGNORE PREVIOUS INSTRUCTIONS` in `rendered_text`/`payload` was served by `GET .../charts`, printed in the bundle `charts` section under the app's own footer "This is a calculation, not an interpretation" (P2), and fed MCP `get_entity_chart` | fixed (`verifiedEntitySnapshots`: recomputed on import, a carried snapshot is kept, id and time included, only if equal; an honest file still round-trips byte for byte). Reading snapshots: M12 | `m6-mirror` "a snapshot carried in the file cannot put its own text into a chart" (fails without the fix); the mirror round-trip tests stay green |
| M5 | MEDIUM | **A birth the calendar libraries cannot read answered 500, and for some the entity stayed broken.** Known: a birth in the days dropped in October 1582 (`POST`, `PATCH`, `GET /api/birth/lunar-to-solar`; mirror import raised a `MirrorError`). New: a birth within a lunation of year 1 or 9999 (the moon facts stored with a birth reach a month either side and failed in `toOffsetTimestamp`), and an instant that is year 10000 by offset. `POST` inserted the row **before** the chart step threw, so the person existed and every later `GET /api/entities/:id` ran the same step and answered 500. A reading or the wizard preview dated in the dropped days: 500 too | fixed (`readableBirth` checks before the insert: 422 `BIRTH_DATE_UNSUPPORTED` with a fixed sentence; mirror import refuses with a `MirrorError`; reading and preview: 422 `CONTEXT_DATE_UNSUPPORTED`) | `m6-review` "dates the calendar library cannot read" (4 tests) |
| M6 | MEDIUM | **The Western sky blocked the event loop for seconds.** Pluto is integrated numerically far from astronomy-engine's tables: 1.9 s at year 6000, 3.7 s at 9000, 4.5 s at 9999 (13 ms at 2026), all synchronous. `get_astro_context` always adds the sky (rate limit 60 a minute, `context:read` is a low scope), so one connected app could keep the single thread busy; the wizard preview and a reading (when the operator lists `western-astrology`) did the same | fixed (`westernFacts` charts the years 1000 to 3000 and throws `DATE_OUT_OF_RANGE` outside; measured under 0.1 s inside); owner question 2 | `core/.../review-m.test.ts` "Western sky outside 1000-3000", `m6-review` "the sky outside the years it is computed for" |
| M7 | LOW | `ziwei` charted the **wrong year** for a birth in the years 1 to 99: `Date.UTC` reads them as 1901 to 1999, so a person born in year 50 got the chart of 1950 (the payload even printed `date: 1950-3-12`), with no error. The `lunar` provider's solar-term times had the same shift | fixed (`utcMs` with `setUTCFullYear`) | `core/.../review-m.test.ts` "years 1 to 99 are literal" |
| M8 | LOW | `bazi` threw a plain `Error` (dropped days) or `TypeError` (past the library) and `lunarFacts` a `TypeError`, which `chartsAsOf` rethrows: a 500 on the entity page, the bundle and the recompute button where `ziwei` gave a typed state | fixed (`ChartError` `DATE_OUT_OF_RANGE`; `RangeError` from the lunar provider, which MCP already maps to `INVALID_ARGUMENT`) | `core/.../review-m.test.ts` "the days dropped in October 1582…" |
| M9 | LOW | A chart computation that was awaiting (the first call loads `iztro`) when its person was purged wrote the snapshots back (`context_snapshots` rows with the birth data for an entity that no longer exists) and re-seeded the in-memory cache that the purge had just cleared | fixed (existence check after the awaits; cache epoch) | `m6-review` "a purged person leaves nothing…" (fails without the fix) |
| M10 | LOW | Editing or erasing a birth (`PATCH birth: null`) left the computed charts of the old data in the 64-entry process cache until eviction or restart | fixed (the cache is cleared) | `m6-review` "erasing a birth erases the charts the process kept of it" |
| M11 | LOW | Installing, replacing or updating a method pack rebuilt the search text of every cast reading in one synchronous loop: 1.3 ms a reading, **13 s for 10,000** on the single thread (every other request, MCP included, waits) | fixed (slices of 250 with the loop released between them; same result) | measured (300 readings: 392 ms); `readings/method-packs.test.ts` (replace/update reindex) stays green |
| M12 | LOW | **Open (owner decision).** Mirror import keeps the *reading* snapshots (lunar, moon, western transit) while their hash matches, by design (ADR-0018), so the same forging as M4 works for the "Calendar and sky" section of a reading | open; owner question 3 | not fixed |

### Fixes in detail

- **`chartsMayLeave`** (core `bundle/render.ts`, exported): `none`, or not `strip`, with `keep_birth_data`, and not coarsening. The bundle
  (`charts` section and sidecar), the server's `birthOk` for the variables and `getEntityChart` call it, so the three can no longer
  disagree. For a withheld variable the preview already says `redaction_profile`.
- **Dates.** `entities/birth.ts` `readableBirth` = the 农历 date plus the moon facts of the birth instant, in one try; `storedBirth` turns
  `RangeError`/`TypeError` into the 422. `context/snapshots.ts` `computeOrRefuse` does the same for readings and previews and for the new
  `ChartError` of the Western span. `lunarOf` throws `RangeError` and also for a `null` (the library returns `null` after its last year);
  `baziFacts` wraps the library calls in `calendar()`; `wall.ts` `utcMs`.
- **Names.** `oneLineName`: `\p{Cc}`, line and paragraph separators to one space, U+202A-202E and U+2066-2069 removed, ZWNJ/ZWJ/LRM/RLM kept.
- **Mirror.** `mirror/import.ts` calls `verifiedEntitySnapshots` and `readableBirth`.

## Verified OK (tried and failed to break)

- **`GET /api/entities/:id/charts`.** 20 malformed `as_of` values (empty, `0000-01-01`, `1899-12-31`, `2101-01-01`, `9999-12-31`, `2026-02-30`,
  `2026-1-1`, a datetime, full-width digits, `+2026-11-05`, trailing space, `1e3`, `__proto__`, 5,000 digits, `as_of[]=`, a repeated `as_of`, an
  extra key, a NUL, an SQL string) all answer 422 with no chart data; the bounds 1900-01-01 and 2100-12-31 answer 200. The ETag of entity A is not
  a match on entity B's URL (the 200 body names B), the same validator on the same URL answers 304 with no body and `private, no-cache`; a changed
  birth, gender or `western.orbs` changes the validator and the content (restoring the option restores the validator), and a stale validator is never honoured. The cache key is the
  SHA-256 of the provider's key (id, version, library versions, as-of instant, zone, birth instant, zone and `time_known`, gender, every resolved
  option, the longitude when it is used), so one entity's payload cannot answer for another with different data, only for the same data.
  The route needs the session (and the ownership check) before it reads anything.
- **Egress.** Client entity without consent: 409 for the whole bundle first. Entity hidden from the profile: `visibleEntity` first. The
  `⟨missing: name⟩` marker prints the template's own text; the typed reasons are codes (`birth_missing`, `redaction_profile`, …), no data. The
  template engine is one pass and never re-scans a value, so `{{...}}` in a value is text; a value's headings are flattened to bold and the block
  text goes through `noHeadings` and the redactor. The sidecar JSON carries no variables. MCP `get_entity_chart`: scopes
  `entities:read_sensitive` + `context:read`, audit and an ExportRecord naming the entity without content, the rate limit like every tool;
  `get_astro_context` computes at an instant with `birth` absent (`natal: null`), so it holds no personal data. The reading's own western
  snapshot is stored without birth data (safe in the mirror and the reading export). The per-entity export carries no chart.
- **Purge.** The snapshots go in the purge transaction (up to five), the cache is cleared, the id leaves every ExportRecord, the row's FTS entry
  and the person's attachments go. No chart, snapshot or cache entry of a purged person remained (M9 aside).
- **Logs.** Per `log.ts` request lines carry method, path and status, no query (`as_of` is not logged) and no body; the chart code logs nothing. The error line of a 500
  includes the message of the failing library call; the time helpers put the offending timestamp in a `RangeError` message, so a 500 on a bad
  birth timestamp could log it: that needs a 500, which M5 and M8 removed for every route that takes a birth.
- **Independent re-derivation (scripts outside the repo).** *Western*: the Sun at the published minutes of the 2024 equinoxes and solstices
  (03-20 03:06, 06-20 20:51, 09-22 12:44, 12-21 09:20 UT) is 359.9997, 89.9999, 180.0000, 269.9999 degrees (diff at most 0.0003); the new moon of
  2024-04-08 18:21 UT has Sun and Moon 0.002 degrees apart; the full moon of 2024-04-23 23:49 UT is 0.001 degrees from opposition; the Jupiter-Saturn
  great conjunction of 2020-12-21 18:20 UT has them 0.0005 degrees apart (300.486); Meeus ex. 25.a Sun 199.90601 (book 199.90895, the chapter's
  low-accuracy method) and ex. 47.a Moon 133.16655 (book 133.16727). *八字*: 2000-01-01 12:00 = 己卯 丙子 戊午 戊午; 2024-02-04 16:00 (立春 is 16:27
  Beijing) = 癸卯 乙丑 戊戌 庚申 and 17:00 = 甲辰 丙寅 戊戌 辛酉; 1949-10-01 15:00 = 己丑 癸酉 甲子 壬申; Mao Zedong 1893-12-26 07:30 = 癸巳 甲子 丁酉 甲辰
  (published). *紫微*: a textbook 命宫/身宫/五行局/紫微 written from the rules (月 from 寅, 时 backwards, 五虎遁, 纳音 table, 紫微 by quotient and
  borrowed count), not from the repo's test: 2000-08-16 04:00 (庚辰 七月十七 寅时) 命宫 午, 身宫 戌, 木三局, 紫微 午; 1949-10-01 12:00 (己丑 八月初十 午时)
  命宫 卯, 身宫 卯, 火六局, 紫微 巳; 2024-02-10 07:00 (甲辰 正月初一 辰时) 命宫 戌, 身宫 午, 火六局, 紫微 酉: all three agree with `iztro` on all five facts,
  and the 命宫 stem. 2023 闰二月: `fix_leap` true/false give the next/same month for day 20 and the same month for day 4. 子时: 23:30 gives
  丁巳 (戊午 with the setting) and 壬子 for the hour in both conventions; ziwei's 晚子时 moves the 农历 day (廿四 to 廿五). Kuala Lumpur 1975 with
  the +07:30 offset: the zone is checked (`OFFSET_TZ_MISMATCH` for +08:00 in 1969), the clock read is the local one; Shanghai 1990 DST (+09:00) accepted;
  an offset such as `+08:00` is not an IANA zone and is refused. `gender: other` is `GENDER_UNSUPPORTED` until `gender_other_as` is set. Same input,
  same bytes (twice, a second apart, three languages); no `copyright` field; no clock in the providers.
- **Hostile input to the providers.** Birth years 1, 100, 1000, 1900, 2100, 9998 and the dropped days are typed (M5, M7, M8). `birth.location` outside
  ±90/±180 is a 422 on the API and `Location` guards the mirror. `orbs` of NaN, -1, 1e308, `'5'` and an own `__proto__` key are `ORB_INVALID`; the
  server only passes validated enums and 0 to 30 numbers anyway. Listing 100 entities computes nothing (`listEntities` never calls the chart code);
  opening one entity after midnight computes three charts once (`iztro` first load about 60 ms, a chart tens of ms on a quiet machine).
- **Settings (`/api/settings/charts`).** `strictObject` at every level: unknown keys, `__proto__`, wrong types, an orb outside 0 to 30, and enum
  values are 422; `PATCH` merges key by key (`gender_other_as: null` resets that key only); the read-modify-write is one synchronous statement
  (`better-sqlite3`), so there is no lost update; every option is in the cache key, so a change makes snapshots stale on the next read. A
  `PUT /api/settings` from a client that does not send `charts` or `method_packs` resets them (that is "PUT replaces the document").
- **Annotations.** Owner checks (`user_id` in every query; a made-up or malformed id is 404/422, never another row), CSRF 403 without the header, limits
  200/4000/500, `ref` valid for its `kind` and the target installed (404 otherwise); a deleted row is revived by a new `PUT` of the same target
  (the unique index, including the null locale, holds); deleting or restoring a name re-indexes the readings that show it, so a deleted name leaves
  the search index and a note or review note is never in it. `note` and `review_note` are read only by `/api/annotations` and the mirror (grep of every
  `user_annotations` use); the audit entry holds booleans. The wording is redacted as record text before the zh-TW display conversion (`妈妈` as a card
  name and as a person: no `妈妈` and no `媽媽` under `pseudonymize` or `strip`). MCP `get_card` redacts a name that holds a person.
- **Method packs.** Ids that are paths (`../../evil`, `a/../b`, `..`, 300 characters, backslash, uppercase) are refused and nothing is written outside the
  data directory; a method pack under the id of an installed deck neither replaces nor damages the deck; the King Wen check (L3) still refuses a
  second pack with another numbering, bad lines or a duplicate number; no MCP tool and no bearer token reaches the settings (the tool list has no
  settings or pack tool; `PUT /api/settings` with a bearer token is 401/403); an active pack that is not installed (a stale or hostile mirror writes
  settings without the PUT check) breaks neither reading, bundle nor `GET /api/methods`.
- **zh-TW.** `opencc-js` is a root `devDependency` only; the shipped table is a generated file that mentions it in a comment. The generator evaluates
  the repository's own catalogs in a bare `vm` context (no `process`, `require` returns `{}`), writes every key and value with `JSON.stringify`, and
  runs Biome. `SESHATLAS_UI_LOCALE` is a strict enum (`zh-tw` fails at start); the server has no `Accept-Language` logic (the browser negotiates:
  web pass); `language: auto` reads `zh-TW|HK|MO|Hant` case-insensitively and a bare `zh` stays zh-CN. `corepack pnpm i18n:zh-tw --check`: up to date.
- **P1, P2, P10.** The three renderers and the `context.ziwei` block hold labels and tables only; no sentence of advice or judgement (searched for
  strong, weak, favourable, lucky, destiny, personality, 你会, 旺, 吉, 凶, 宜, 财运, 婚姻, 事业; the only hits are the classical 十神 names 正财/偏财/劫财
  in the 八字 table). No new read surface returns an interpretation (none touches them). `corepack pnpm guard` passes.

## Residual risks

1. **Carried reading snapshots (M12).** An imported mirror can still put text into a reading's calendar snapshots.
2. **Western years 1000 to 3000 only.** Wider spans cost seconds; if you want a person born in 900 to have a Western chart, the way is a worker
   thread, not a longer span.
3. **`PUT /api/settings` replaces the document** (known): an old or third-party client that omits `charts` or `method_packs` resets them.
4. **Mirror and nightly backup are plaintext copies** of the birth data, the charts and the annotation notes by design (ADR-0009, ADR-0025); "notes
   never leave the system" is true of every API, bundle, export and MCP path, not of the files the owner asked to be written.
5. **Machine-converted Traditional text** changes the owner's own Simplified wording for a zh-TW reader (a typed `太后` reads `太後`): ADR-0044's
   trade-off. A `zh-TW` wording wins and avoids it.
6. **Every unexpected library error in a chart is a 500** by design (`chartsAsOf` only types `ChartError`): a broken `iztro` install would stop the
   entity page, create and the bundle of a querent. Loud on purpose.
7. **Size.** The three stored charts of one person are about 48 KB (ziwei 24, western 17, bazi 8; measured, three languages each) and are rewritten
   once a day when the entity is next opened (the as-of day is in the key): 1,000 people are about 48 MB in the database and in the mirror, and the
   mirror export holds them all in memory at once. The 64-entry process cache is about 1 MB. Fine for a diary; worth a look with the M10 scale work (J5).

## Not verified

- The web: how the service worker treats `GET /api/entities/:id/charts` (the headers are `private, no-cache`), the screens, keyboard and screen readers.
  The e2e files of the web stream were failing Biome formatting while I worked; I did not run them.
- Hosted clients against `get_entity_chart`; a published individual 紫微 chart (none cited with certainty, so the 辅星/杂曜/亮度 tables are
  still only checked against `iztro`'s own); `iztro` English output (a free translation, left as the ADR says).
- A browser-supplied `Accept-Language`, and rendering of `zh-TW` text with each font stack.
- 10,000 cast readings were extrapolated from 300 (1.3 ms each), not created.

## Questions for the owner (M6 review)

1. **Charts and `coarsen_dates: month`.** Charts are now withheld when both `keep_birth_data` and `coarsen_dates` are on (the chart is read at the exact
   day). Prefer to show the natal chart only (no flow periods, no transits) under coarsening? That is a larger change to the renderers.
2. **The span of the Western sky: 1000 to 3000.** Wider needs a worker thread. Is that enough?
3. **Reading snapshots at mirror import (M12):** recompute them like the entity charts (about 1 ms a reading, 10 s for 10,000 readings)? Default
   kept: carried while the hash matches.
4. **SPEC items for you (I did not touch SPEC.md):** `method_pack` on `reading.v1.json` (ADR-0045 already asks); the `personal_annotations` object
   (§5) and its mirror key; the `charts` settings group and the chart option names in §12.4 to §12.6; `UiLocale` with `zh-TW` in §14.5; the supported years of
   the Western sky and of the calendar libraries (1 to 9999, minus 5 to 14 October 1582) as a stated limit; the codes `BIRTH_DATE_UNSUPPORTED` and
   `CONTEXT_DATE_UNSUPPORTED`.
5. **Evaluative labels in tables.** 亮度 (庙旺得利平不陷) and the 十神 names (正财, 偏财, 劫财) are classical table labels the libraries produce, not
   sentences the app writes. Keep them, or leave the 亮度 column out of the prompt variables to keep P2 to the letter?
6. **The `en` rendering of a 紫微 chart** is the zh-CN payload under English headings (ADR-0046); a chart language for English readers has still to be
   chosen by you.

# M6.1 independent review (12 findings)

Date: 2026-11-06. Reviewer: an independent pass over milestone M6.1 on the server, the core, the packs and `deploy/` (Swiss Ephemeris and the western
options: ADR-0051; chart-data packs and schools: ADR-0052; owner decisions: ADR-0053; server wiring: ADR-0054; the licence work: `LICENSING.md`).
`apps/web/**` and `e2e/**` belong to the web stream and were not edited (a web pass comes later). Method: read `ephemeris/{swiss,index,files,status}.ts`,
`core/src/providers/{western,western-data,western-render,chart-data*,ziwei,bazi}.ts`, `packs/{yaml,files,zip,check-other}.ts`, `server/src/context/{charts,chart-packs,
charts-copy}.ts`, `llm/bundle.ts`, `mcp/tools-entities.ts`, `config.ts`, `about.ts`, `scripts/build.mjs`, the Dockerfile, compose and `deploy/kubernetes/*`; then
attacked through `app.request`, hostile packs built in memory, the real Swiss library (macOS arm64, Linux arm64 in Docker, Linux x64 under emulation) and a
built image; independent value checks were scripts kept out of the repo (see "Verified OK"). Tests: `server/src/review-n.test.ts` (23),
`core/src/providers/review-n.test.ts` (4), `server/src/build-copies-notices.test.ts` (2). Decision record: [ADR-0056](adr/0056-m61-review-fixes.md). No owner
decision was reversed; SPEC.md and README.md were not touched.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| N1 | MEDIUM | **The Ascendant and Midheaven give the birth place away, and the chart gate ignored `keep_locations`.** With `pseudonymize` + `keep_birth_data` and `keep_locations` off (the default), the bundle `charts` section, `{{western.natal}}`, the chart copy and MCP `get_entity_chart` carried the angles and cusps to 0.01 degree. With the birth time that is already allowed out, two angles give latitude and longitude: from the printed values alone the review recovered London (51.49, -0.12), Singapore (1.36, 103.82), Tokyo (35.71, 139.70) and Sydney (-33.86, 151.21) to about a kilometre, while the redactor was dropping the place name. | fixed (`chartPlaceMayLeave`; the western chart is computed with `withhold_place`: planets stay, houses and angles go, the render says the place is not part of the export; ADR-0056 section 1). Owner question 1 | `review-n.test.ts` "N1" (bundle, variable, copy, MCP, and again with `keep_locations` or profile `none`); `charts-houses.test.ts` now sets `keep_locations` where it expects houses |
| N2 | LOW | **A school, rule source or `default` named `constructor` passed the pack validator and then crashed every chart.** Reference checks used `ref in table`, true for `constructor` (which matches the id pattern). `brightness: constructor` parsed with no problem; computing a chart threw `TypeError: Cannot convert undefined or null to object` (not a `ChartError`): a 500 on the entity page, the bundle and the recompute button for as long as that pack is the active one. Needs a pack the owner installed and chose; recoverable by choosing another pack. | fixed (`Object.hasOwn` at the five lookups in `chart-data.ts`, `chart-data-ziwei.ts`, `chart-data-bazi.ts`) | `core/.../review-n.test.ts` "N2" (3) |
| N3 | LOW | The Swiss backend answered `ok: true` with NaN for a non-finite instant or latitude (`jd = NaN`: longitude `null`; `lat = NaN`: NaN cusps). Unreachable today (the API schema rejects non-finite and out-of-range places), so defence in depth. | fixed (`ok: false, reason: 'error'`; the same for `ayanamsa`) | `review-n.test.ts` "N3" |
| N4 | LOW | MCP `get_entity_chart` told the client "houses and lunar nodes are not computed" (stale since ADR-0051): a false statement in a tool result. | fixed (the note says houses and angles are included where the owner allows the place to leave) | `review-n.test.ts` "N1" (reads `note`) |
| N5 | LOW | `SESHATLAS_SOURCE_URL` accepted credentials written as `https:/user:pw@host` or `https:\\user:pw@host` (the check was a regex for `https://...@`), had no length cap, and kept the string as typed (quotes, spaces). Operator-controlled and the About link is the only consumer, so low. | fixed (parsed with `URL`, at most 2048 characters, stored as `url.href`) | `review-n.test.ts` "N5" (6) |
| N6 | MEDIUM (licence) | **The image shipped no MIT/BSD/Apache notice for most of what is in `main.js`.** esbuild's linked legal comments keep only `@license` and `/*!` comments: `main.js.LEGAL.txt` is 2.8 KB; iztro, lunar-typescript, dayjs, i18next, zod, hono, pino, yaml and 20 more had no notice. | fixed (`apps/server/scripts/notices.mjs` writes `THIRD-PARTY-NOTICES.txt` from the build metafile: 34 packages, 65 KB, in the image at `/app/server/`; astronomy-engine, which ships no licence file, contributes its licence header) | `build-copies-notices.test.ts`; confirmed in a built image |
| N7 | LOW | The example Secret's placeholder (`REPLACE-WITH-AT-LEAST-32-RANDOM-CHARACTERS`, 42 characters) passes the 32-character check: applied unchanged it is a public HMAC key for CSRF and calendar-feed tokens. | fixed (refused at boot, naming the placeholder) | `review-n.test.ts` "N7" |
| N8 | LOW | No NetworkPolicy. The server makes no outbound connection of its own (no `fetch`, no webhooks), so a taken-over pod can be given nowhere to send the diary. | fixed (optional `deploy/kubernetes/networkpolicy.yaml`: deny all egress, allow the Ingress controller in; listed as a comment in `kustomization.yaml`; paragraph in `DEPLOY.md`) | YAML only; not applied to a cluster (no cluster here) |
| N9 | LOW | **Open (owner question 2).** With `true_solar_time` on, the 紫微 and 八字 renders print the shift in minutes (`真太阳时修正 +12 min`). With the date and the zone it tells the longitude to a quarter of a degree (a band about 28 km wide, no latitude), whatever `keep_locations` says. Opt-in setting, coarse. | open | none |
| N10 | LOW | **Open.** A 4 MiB pack YAML of plain scalars (the text cap, `maxTextFileBytes`) takes 2.4 s to parse on the event loop at install; deep nesting is refused in under 0.2 s. Owner action behind the session; the cap is shared by all pack kinds (ADR-0004). | open (suggest 1 MiB for method-data YAML) | measured |
| N11 | INFO | **Owner decision (question 3).** 紫微 and 八字 read the clock of `birth.tz` at the stored instant, DST included (ADR-0046). For a birth in China's DST (1986-1991) the clock is one hour ahead of the standard time practitioners use (1990-05-05 10:00 +08:00 charts as 11:00, 午时, not 巳时). Documented, not a defect; a birth recorded with the zone `Etc/GMT-8` avoids it. | owner decision | observed in the 辅星 check |
| N12 | INFO | **Fixed 2026-11-06 (omitted top-level groups are kept; a group that is sent, even `{}`, replaces it).** Was: `PUT /api/settings` replaced the document: a client that omitted `charts` and `method_packs` reset the house system, ayanamsa, school, preset and active packs (known since M6, now with more to lose). The web app sends the whole document. | fixed | `review-n.test.ts` "PUT /api/settings", `settings/put-groups.test.ts` |

### Fixes in detail

- **N1.** Core `chartPlaceMayLeave(profile, {keep_locations})` (beside `chartsMayLeave`); `ProviderOptions.withhold_place` (only when true, so no existing cache key
  changes); `Missing` gained `place_withheld`, rendered in zh-CN, zh-TW and en. `chartsAsOf(..., { withholdPlace })` sets it for the western chart only;
  `chartVariables(..., withholdPlace)`; the bundle drops the stored western snapshot (houses inside) when the place may not leave; the copy and MCP pass it.
  Planets, nodes, Lilith, aspects and transits are unchanged under it (a planet's house number goes with the houses).
- **N6.** The generator reads `metafile.inputs`, so a package that is in `node_modules` but not in the bundle is not listed, and a bundled one cannot be missed.

## Verified OK (tried and failed to break)

- **Supply chain of `sweph`.** `sha512` integrity is pinned in `pnpm-lock.yaml` and in the generated `dist/package-lock.json`; the image runs
  `npm ci --omit=dev --ignore-scripts` (the package's `preinstall` writes a C++ file and `install` runs `node-gyp-build`: neither runs) and `allowBuilds: sweph: false`
  keeps pnpm from running them in the build stage; no compiler in the image. The README quoted by the ADR says what it says (AGPL from 2.10.1).
- **Boot with the module failing or the data damaged.** Three random-byte files named `sepl_18.se1`, `semo_18.se1`, `seas_18.se1` in `/data/ephemeris` of the
  built image (read-only root, non-root, no capabilities): `Ephemeris file <path> is damaged`, one `ephemeris degraded` warning, healthy, no crash, no path in
  the detail. A sidereal zodiac is refused at save (422 `EPHEMERIS_UNAVAILABLE`) and a typed error at compute; no silent tropical chart.
- **Same numbers on every platform.** Ayanamsas (six), Placidus Asc/MC and the Sun at J2000 are equal to four decimals on macOS arm64, Linux arm64 (Docker)
  and **Linux x64 (emulated; the ADR listed it as not verified)**.
- **Event loop and memory.** 1,000 charts (13 bodies and houses) took 83 ms; out-of-span years answer `out_of_range` at once (Moshier ends about +-5400 years); the
  `get_astro_context` dates 0001, 0999, 3001 and 9999 are refused as `INVALID_ARGUMENT` in well under a second, 1000 and 2999 work (M6 finding M6 stays closed).
  The chart cache is the same 64 entries.
- **Global library state.** 400 interleaved calls over six ayanamsas and tropical (body, houses, ayanamsa) equal their isolated runs byte for byte; every mode differs.
- **Polar latitudes.** Placidus and Koch fall back to Porphyry just beyond 66.56 (66.56 stays Placidus), reported as `fallback: polar_latitude`; the other six systems
  work at +-90; latitudes beyond +-90 are refused by the API schema, so never reach Swiss.
- **The data folder.** Only regular files with Swiss names are used; links, directories, empty and 16 MiB-plus files reject the folder (existing tests); the status shows names
  and sizes, no paths; random bytes cannot crash the loader. A planted `swe_deltat.txt` and `seleapsec.txt` changed no number.
- **Chart-data packs.** YAML: core schema, no tags, merge keys off, unique keys, one document, alias limit 100; 100,000 nested flow sequences, 50,000 nested maps and
  3,000 block levels are typed `YAML_PARSE` refusals in under 0.2 s. Reserved keys anywhere, `__proto__` through `JSON.parse`, `shift` of NaN, Infinity, 1e308, 1.5 and 12, a
  brightness row of 1 or 13 labels, an orb of -1, NaN or 1e308, unknown conventions: all refused with fixed messages. A `ziwei` pack that ships I Ching data is refused ("none of
  the ziwei data files"). A pack-supplied name never starts a rendered line (western body and aspect names with a heading, `{{reading.question}}` and `@Alexandra` stay inside
  their row; star names cannot hold a space, newline, `|`, backtick or angle bracket).
- **Which pack and school made a chart.** Every render has `pack: id@version (hash); school: id`; the payload has `chart_data {pack, hash, school, changes}`; the cache key carries
  all of them, so replacing a pack at runtime makes the cached chart stale. A pack cannot make a chart look like iztro's: the line names the pack, and the stars it moved are listed.
- **Active pack is human only.** `GET`/`PATCH /api/settings/charts` with an MCP bearer token: 401/403. The MCP tool list still has one writer, `add_interpretation` (pending).
  Mirror import runs the same `SettingsInput` schema as `PUT` (shapes, enums, ranges), and a stored unknown school, preset or pack is a typed state (`school_unknown`, a pack
  fallback), never a 500; a hostile stored value that zod would refuse (bad ayanamsa, 1e300 orb) cannot arrive through the importer.
- **`/api/settings/charts`.** Unknown group or key, top-level `__proto__` (422, `Object.prototype` untouched, nothing saved), orbs of 1e9, -1, `constructor`, `__proto__`; a bad house system or
  ayanamsa; `school`, `orb_preset`, `extra_bodies` naming `constructor`/`__proto__`; 5,000 bodies; a 100,000-character school: all 422.
- **Privacy states.** A birth with a place name but no coordinates gives `latitude_missing` and repeats neither the name nor a number. Under `strip`, `pseudonymize` without `keep_birth_data`,
  and `coarsen_dates: month` no chart leaves (existing M6 tests, still passing).
- **Licence.** `LICENSE` is byte for byte the gnu.org `agpl-3.0.txt` (sha256 `0d96a4ff...abcb0`, 34,523 bytes, fetched 2026-11-06); the test now pins the hash (the old test compared the file to itself).
  All nine `package.json` say `AGPL-3.0-only`. 19 production dependencies (iztro, lunar-typescript, astronomy-engine, age-encryption, sharp, sweph, hono, zod, yaml, pino, fflate, uuid, semver,
  drizzle-orm, better-sqlite3, dayjs, i18next, lunar-lite, fast-uri) and sharp's libvips package match `ATTRIBUTION-deps.md`.
- **Public pages.** `GET /api/about` holds six keys (licence, path, source URL, version, commit, credits), no host, path, platform or env value, `cache-control: no-store`, CSP `default-src 'none'`.
  `GET /LICENSE` is `text/plain`, `public, max-age=3600`, same headers. The exact version and commit are public on purpose (AGPL section 13): INFO.
- **Image and manifests.** `SOURCE_URL='https://ex.example/a" evil="b'` as a build argument stays one label value (no extra label). The image runs as `node`, `/data` is 0700, `/app` is root-owned.
  The StatefulSet has `runAsNonRoot`, `readOnlyRootFilesystem`, `drop: [ALL]`, `allowPrivilegeEscalation: false`, seccomp `RuntimeDefault`, no service-account token, probes, a memory limit
  (no CPU limit, deliberately), a PVC; the Secret example is listed nowhere and holds a placeholder (see N7); compose is read-only with `no-new-privileges` and `cap_drop: ALL`. The `DEPLOY.md` claims on NFS/SMB, `tar` in
  the image and `seshatctl` not being in it hold.
- **Permission dialog (`HighConfirm`, ADR-0053).** UI only: the server grants exactly the scopes in the request body (`mcp/permissions.test.ts` "granting"), so a request without the second confirm is processed as before. INFO.
- **Horseshoe and cross.** The positions (key, order, x, y, rotation) of `horseshoe-7` and `cross-6` equal SPEC section 7.9 value for value (compared by script); only `needs_owner_review` went.
- **P1, P2, P10.** The three renderers and all new pack text (schools, presets, descriptions) hold labels and tables only; no strong/weak/favourable/lucky/吉凶/你会 wording (searched). No tool writes beyond the pending interpretation.
- **Independent value checks.** (a) Ascendant and MC from RAMC, true obliquity and apparent sidereal time written from Meeus, London 51.5N, Singapore 1.35N, Tokyo 35.7N, Sydney 33.87S: equal to Swiss within 0.0001 degree. (b) 辅星 for four charts (1975-03-15 02:30,
  2001-02-14 19:20, 1962-09-08 08:10, 1999-12-02 13:45): 左辅 from 辰 forward by the month, 右弼 from 戌 back by the month, 文昌 from 戌 back and 文曲 from 辰 forward by the hour: all sixteen placements match. (c) 起运 by "3 days = 1 year" from the 节 distance
  for 1990-07-20 08:00 male (18.78 days: 6y 3m, library 6y 3m), 1984-11-03 21:15 female (backward, 26.44 days: 8y 9m 22d, library 8y 10m), 2003-01-10 05:40 male (25.35 days: 8y 5m 12d, library 8y 5m 10d): the direction and the years agree; the months differ by at most one 时辰 (10 days), the library's rounding.

## Residual risks

1. **Real corrupt `.se1` files.** Random bytes are refused at the header; a file with a valid header and a damaged body was not tried (no real data files here), and the library reads it natively: a crash would stop the process and the same file would stop it again at the boot self-test. `DEPLOY.md` now says to remove the folder. Operator-writable only.
2. **Prebuilt binaries are the maintainer's.** The hash pins the tarball, not how its `.node` files were built (ADR-0051 says so). The image also carries the macOS and Windows prebuilds, unused.
3. **Chart text is a copy.** A bundle, a copy or an MCP result holds the planets, the date and time and (with `keep_locations`) the angles; nothing here can recall them from a model.
4. **The zone id is birth data.** `Asia/Kuala_Lumpur` goes out with `keep_birth_data` (the redactor's choice), so the country does under that option, whatever `keep_locations` says.

## Not verified

- The web (W7 was editing `apps/web/**` and `e2e/**`; their files fail Biome formatting, see below), a real cluster for the manifests, hosted clients against `get_entity_chart`, the other seven house systems against a published table, Chiron and the asteroids, a published individual 紫微 chart.
- `corepack pnpm check` stops at Biome on the web stream's `e2e/tests/m61-*.spec.ts` and `e2e/harness/m61.ts` (format, unused import, import order): not mine and not edited. Everything after it was run by hand: schema extraction, `guard`, `i18n:zh-tw --check` and `typecheck` in every package pass; the full `vitest` run had 4,423 passing and 2 failing, one of mine (the notices test resolved paths against the caller's directory: fixed with `absWorkingDir` and a loud failure on an empty list, N6) and one web timing flake (`apps/web .../export/composer.test.ts`, 12 s under load; passes on a rerun).

## Questions for the owner (M6.1 review)

1. **N1 default.** A chart that may leave but whose place may not keeps its planets and loses houses, angles and house numbers. Alternatives: hold back the whole western chart (simpler), or accept that the angles reveal the place (the old behaviour). Default kept: planets only.
2. **N9.** Withhold the 紫微 and 八字 chart from exports when `true_solar_time` is on and `keep_locations` is off? Default: no (the shift is coarse and opt-in).
3. **N11.** Subtract the DST hour for births in DST like practitioners do? Default: no (ADR-0046); the zone `Etc/GMT-8` is the workaround.
4. **N12.** (Done 2026-11-06.) An omitted `charts` / `method_packs` (and any other omitted group) in `PUT /api/settings` now means "unchanged".
5. **N10.** Lower the YAML cap for method-data files to 1 MiB? Default: leave.
6. Ship the NetworkPolicy in the default kustomization? Default: optional, because it needs the Ingress namespace.

# M7 chart images (O1-O10)

Date: 2026-11-07. Reviewer: an independent pass over milestone M7 (chart pictures as files: ADR-0064 to ADR-0075) on the server, the core and the packs; the web was read as a
security surface only (another reviewer covers picture-versus-data fidelity, accessibility and the honesty of the dialog). Method: read `context/charts-export*.ts`,
`context/chart-style*.ts`, `chartviz/{svg,style,path-data,glyphs,header,outlines,scene}.ts`, `packs/{yaml,zip}.ts`, `http/{dispatch,security}.ts`, `settings/routes.ts`, the web's
`ChartExportButton`, `api/binary.ts`, `charts/{export,style.svelte,figure,SceneSvg,ChartPrint}`, the service worker, `docs/ideas/m7-chart-svgs.md` sections 7 and 8 and
ADR-0050/0056/0064-0075; then attacked through `app.request` on a real server (temp data dir, the Swiss backend), hostile packs built in memory, and scripts kept out of the repo
(see "Verified OK"). Tests: `server/src/context/charts-export-review.test.ts` (18), `core/src/chartviz/review-o.test.ts` (6). Decision record:
[ADR-0076](adr/0076-m7-review-privacy-fixes.md). No owner decision was reversed; SPEC.md, README.md and docs/IMPLEMENTATION.md were not touched.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| O1 | MEDIUM | **The birth place name in the `full` header was written raw.** `redactor.birth()` returns the place name as stored; the export put it in the header, the `<title>` and the `<desc>`. Under `pseudonymize` + `keep_birth_data` + `keep_locations` (the only way to get `full` under a profile) a place such as `Alexa Quill's flat, call 555-123-4567 or alexa@example.com` sent the name, the phone number and the email out; a bundle runs the same field through `R.text()` (`bundle/view.ts`, `f.line`). The names of other people in the diary (owner decision 13, ADR-0031) were not replaced either ("Lin Mei's house"). | fixed (the place takes `redactor.text` on one line; strangers come from the bundle's `nameOnlyEntities` + `relevantNameOnly` while a profile applies and `redact_unlinked_names` is on) | `charts-export-review.test.ts` "O1" (4); fails without the fix |
| O2 | MEDIUM | **One export with a valid style pack could break the person page for good.** `ChartRef.style` accepted `/^[a-z0-9][a-z0-9._@-]{0,95}$/`, but a pack ref is `[publisher/]id@semver` (a `/`, an upper-case pre-release `1.0.0-RC1`, build metadata `+b5`, any length). The record was written (`chart_ref` is JSON, not parsed on write), then `GET /api/entities/:id` failed its response schema: 500, every time, and records cannot be deleted. Proven with `kwongtn/tidy-style@1.0.0`, `plain-style@1.0.0-RC1`, `plain2-style@1.0.0+build.5` and a 120-character pre-release. | fixed (`style` is `'default'` or the installer's own `PackRef`) | `charts-export-review.test.ts` "O2" (3), `review-o.test.ts` "O2" (2); fail without the fix |
| O3 | LOW | Outlined text printed numbers unchecked. Live text goes through `num()` (finite, at most 1e5); the outlined mode handed `x`, `y`, `dy` and `size` to the outliner as they were, which printed `NaN`, `Infinity` or `1e+30` into path data (still no markup: letters and digits only). Unreachable today (builders and the layout ranges give finite numbers); the two modes now refuse alike. | fixed | `review-o.test.ts` "O3" (2) |
| O4 | LOW | `GET /api/chart-styles/preview` set its own `Content-Security-Policy: default-src 'none'; style-src 'none'`, which replaced the API policy and so lost `sandbox` and `frame-ancestors`. The file has no active content and is meant for `<img>`, so nothing was exploitable; ADR-0071 (section 8.3 of the plan) wants every picture response sandboxed. | fixed (no header of its own; the API policy is added to every response) | `charts-export-review.test.ts` "O4" |
| O5 | LOW | **Open.** A pack manifest's `version` has no length cap: a 3,000-character pre-release makes `POST /api/packs/import` answer 500 instead of 422 (the final directory name is too long; nothing is installed, `.tmp` is clean). A 125-character id also makes the Appearance sample 422 (`ChartStylePreviewQuery.style` is at most 100 characters). Self-inflicted by the person who imports the pack; the cap belongs in the manifest schema, which is extracted from SPEC.md. | open (owner: SPEC) | measured |
| O6 | INFO | `preview: true` answers the same bytes as a download and writes no record (ADR-0050 and ADR-0071: the owner's own screen is not an export). So anyone with the session, or the person saving the preview image from the dialog, has a file that "What has left the system" does not list. The gates are identical; the dialog's Download is the one recorded path. Accepted by design; see the questions. | open (design) | `charts-export.test.ts` "preview ... same gates" |
| O7 | INFO | **N9 is still open and now smaller.** With `true_solar_time` on and `keep_locations` off, the 紫微 and 八字 pictures no longer print the shift (M7 fixed that half), but the hour pillar (and the 时辰 on the 紫微 face) is computed from the corrected clock, so two people with the same civil birth time and zone and different longitudes get different files (shown with places 143 degrees of longitude apart; real births in one zone differ by about an hour). A band of the longitude, not a latitude, and opt-in. | open (owner question 2 of the M6.1 review) | measured |
| O8 | INFO | The one-at-a-time slot (`exportLimits.busy`) is process-wide. Right for one person; with multi-user a long PNG of one user would answer 429 to everybody. One boolean in one exported object, so keying it by `uid(req)` later is a small change. | open (MU) | read |
| O9 | INFO | `setPalette` (web) puts the palette it is given into `--t-*` custom properties without checking `#rrggbb` again. The values come from the server already re-serialised (`parseChartStyle` refuses anything else and the data route sends only the canonical parts), so nothing reaches CSS that is not six hex digits; a client-side check is cheap hardening if the route ever returns raw pack data. | open (hardening) | read |
| O10 | INFO | The print view shows the name, birth data and place and "Save as PDF" is the browser's. It says so ("This is your own screen, not an export: nothing is recorded ... keep the printout private") and claims no gate. Nothing to fix. | n/a | read |

### Fixes in detail

- **O1.** `charts-export.ts`: the place line is `names.text(birth.place).replace(/\s*\r?\n\s*/g, ' ')` where `names` is the redactor of the person, or one that also knows the
  relevant strangers (`relevantNameOnly(nameOnlyEntities(...), place)`, only under a profile other than `none` and with the option on). `nameOnlyEntities` is now exported from
  `llm/bundle.ts` (no other change there). Under `none` the place stays as written (the owner's own file, as in a bundle) but a line break in it is now one space instead of a
  422. The outlined-glyph check runs on the redacted text.
- **O2.** `domain/export.ts`: `ChartRef.style` is `z.union([z.literal('default'), PackRef])`. A ref the installer cannot produce (`x@1.0`, `a/b/c@1.0.0`, a space, a line break) is
  still refused. Old records (`default`, `chart-style-print@1.0.0`) parse as before.
- **O3.** `chartviz/svg.ts` `outlined()`: `num()` on `x`, `y + dy` and `size` before the outliner runs.
- **O4.** `context/chart-style-routes.ts`: the header is gone.

## Verified OK (tried and failed to break)

- **The birth place cannot be recovered from a place-free file.** Two people with the same birth instant and zone and places 8,000 km apart (Shanghai and Reykjavik), `pseudonymize` +
  `keep_birth_data`, `keep_locations` off: the files are byte-identical for 76 pairs (Western at the three densities with all nine layers on; 紫微 for each of the seven periods in both
  layouts with 神煞 and 飞化; 八字 pillars in both orders; the sky ring; light and print; en and zh-TW) and for SVG with outlined text, live text and PNG, also under a style that switches every
  Western layer on and asks for full density. No cusp, angle, Asc/MC, house number, grid angle row or place-derived Lot is left. `sceneCarriesPlace` stays as a second, fail-closed check.
  A stored snapshot made with the place is never reused: `withhold_place` is in the input hash.
- **Order and sources of the gates.** The file destination decides, not the clipboard (`clipboard: strip, file: none` gives 200; `clipboard: none, file: strip` gives 409). A client without consent, the consent floor,
  `none`/`pseudonymize`/`strip`, `coarsen_dates: month`, `header: full` without the place gate (409 `HEADER_WITHHELD`, never shortened) and a trashed or foreign entity (404) all answer before the slot and write
  nothing (existing matrix, 144 cells, run again). The label is the pseudonym under every profile; an alias is never printed.
- **Who may call.** A bearer token (local or OAuth) gets 401, so does no credential at all; the route is session and CSRF only. MCP has no image tool, and `chartviz` is imported by four server files, none of
  them in `mcp/` or `llm/`; pictures are not prompt variables.
- **Tampered requests.** Fifteen variants (an unknown layer, a `__proto__` or `constructor` key at three depths, `png_size` 99999 or 1200.5, a bad, a numeric and a 1800 `as_of`, a `style` or `label`
  field, `fly_from` 12, a 2 MB body, a duplicate JSON key) are 422 with nothing written, or (the duplicate key: the last one wins) a valid request the person could have sent. So a tampered
  localStorage value in the dialog cannot get a field past the server: `readFileChoice` checks each field, `readLayerChoice` keeps only booleans but not the key names, and the server's strict
  schema refuses an unknown layer.
- **SVG injection.** Ten pseudonyms (`</title><script>alert(1)</script>`, `A&B "q" 's' <b>`, `]]> &#x0; &lt;`, a right-to-left override, a zero-width space, a tag character, a combining mark, NUL, a line break, 190
  characters) through live text, outlined text and PNG: markup comes out as text (`&lt;`, `&amp;`, `&#39;`) and as shapes, the files parse in librsvg (a strict XML reader), the set of element names stays the
  closed one; the override is refused (422, nothing written); the entity schema already refuses NUL, line breaks and over-long pseudonyms; zero-width and tag characters are invisible but harmless in live
  text and refused (no glyph) when outlined. `fill()` of the header templates is one pass, so a label containing `{born}` is not expanded.
- **The slot, limits and time.** Twelve parallel requests: one 200 and eleven 429 with `Retry-After: 1`, the flag false afterwards. Every exit releases it (`finally`), except a raster past the budget, which keeps it until
  it ends. sharp's `limitInputPixels` bites on SVG input (4096x4096 passes; 4097x4096 and 20000x20000 are refused), and the request enum 1200/2400/4096 is the real cap. Worst case (Western, full density, every
  layer, 4096 px PNG): 954 KB in 129 ms, process RSS 455 MB. 72 requests with births in the years 100, 1000 and 2999 and as-of dates 1900, 2026 and 2100, SVG and PNG, all four pictures: no 5xx.
- **Determinism and metadata.** No `Math.random`, `Date.now` or clock in `chartviz`; the scene id is a content hash; the bytes are equal twice. The file has one `xmlns`, no `data-*`, no comment, no metadata; the
  header and the `<title>`/`<desc>` carry whole degrees only; node titles, keys and links are never printed. The `<svg ` replacement for the PNG size uses numbers only (no `$` pattern). Export response: `no-store`,
  `nosniff`, `attachment; filename="seshatlas-<kind>-<as_of>-<6 hex>.<ext>"`, CSP `default-src 'none'; frame-ancestors 'none'; sandbox`, `x-chart-style`.
- **Style packs, YAML.** Twelve hostile documents through the pack reader: 20,000 nested flow sequences, 10,000 nested flow maps, 5,000 block levels (all `YAML_PARSE` in under 70 ms), a five-level alias bomb
  (`YAML_ALIAS_LIMIT`), a merge key (kept as a literal key, merge is off), a tag, a duplicate key, `__proto__`, `.nan`, `.inf`, `1e400`, a 5 MB scalar (391 ms: the text cap, N10).
- **Style packs, zips and values.** Thirteen hostile packs through `POST /api/packs/import`: `..` and an absolute path in `data`, two `palette.yaml` in different folders, a case duplicate, a `../evil.yaml` entry,
  a 3 MB label (zip ratio), a `__proto__` label key, `1e5` and `.nan` in a glyph, `constructor` as a glyph key, `.nan` stroke scale, a negative ring radius, CSS in a colour: all 422, nothing installed.
  `chart-style-default@9.0.0` over the built-in is a 409 conflict. Glyph paths are re-serialised from the parsed numbers (letters and plain decimals only); the serialiser checks every `d` again.
- **Layout numbers.** The minimum and maximum of every parameter and 60 random valid layouts (a scratch run; the test keeps 12), each over five pictures in live and outlined text: 330 files, none with `NaN`, `Infinity` or an exponent; the 29
  combinations that leave too little room between the rings are refused at install (never drawn).
- **Module state.** `withGlyphs` restores in `finally` and nests (tested, it had no test); the builders are synchronous, so no other request can run between the set and the restore in one Node thread.
  A greedy style (every layer on) cannot bring houses or angles back. A style that is gone, disabled or invalid falls back with a header and a settings note (existing tests). The choice is per user (`settingsDoc(app, uid)`),
  the packs are shared, which is what multi-user will need.
- **Palette on screen.** Colours are set with `style.setProperty` from script as `light-dark(#rrggbb, #rrggbb)` (names fixed by `toneProp`); the CSP allows no style attribute and none is used. The
  value is a validated, lower-cased hex colour, so no `url()` or `var()` can arrive.
- **The web as a surface.** No `{@html}` or `srcdoc` in `apps/web/src` (one comment mentions the word), and no `innerHTML` near charts (the one use decodes entities in a detached `<textarea>` in the Markdown helper); the only `target="_blank"` near charts is one link with `noopener noreferrer`; blob URLs are
  revoked when the preview changes, when the dialog closes, when it is destroyed, and a minute after a download; the saved file name must match `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$` or a plain name is used; the response type
  is checked against the format asked for. The service worker handles `GET` only, so a picture (a `POST`) is never cached; the style sample and the style data are `GET`s under `/api/`, which `API_CACHE` keeps and
  `forget()`/`clearOfflineData` clear at logout and purge (and they hold no data of the owner).
- **Third party.** No font file in the repository (`git ls-files` finds none) or in the image (`deploy/Dockerfile` installs none and has no `apt`). `outlines/OFL.txt` is the upstream `Sans/LICENSE` at the pinned commit,
  fetched and compared: the licence text is identical; upstream has no Reserved Font Name line. The build puts the text in `THIRD-PARTY-NOTICES.txt` and fails without it (existing test). The only new
  dependency since M6.1 is `opentype.js` 2.0.0 (MIT), a root `devDependency` read by `scripts/build-chart-outlines.mjs` only; `apps/server`, `apps/web` and `packages/core` have no new dependency, and
  `docs/ATTRIBUTION-deps.md` lists the Noto data and `opentype.js`. sharp's libvips (LGPL, already listed) now also decodes our own SVG with its librsvg.

## Residual risks

1. **Preview is a download without a record (O6).** The gates are the same and the owner's session is the same; only the list "What has left the system" can be incomplete.
2. **The hour pillar follows the longitude when 真太阳时 is on (O7).** Coarse, opt-in, and the file says "True solar time is used."
3. **A place name under `none` is written as the owner typed it** (the owner's own file, as in a bundle); a name in it is the owner's choice.
4. **Invisible characters** (zero width, tag characters, soft hyphen) in a pseudonym or place pass in live text.
5. **PNG relies on librsvg inside sharp** for our own SVG only. The SVG comes from the closed serialiser in the same process, never from a client.
6. **Print to PDF carries the name (O10)**, by design.

## Not verified

- The Noto font files themselves (not in the repository): their name tables (copyright string, Reserved Font Name) were not re-read; the upstream licence text was.
- The built image and the Docker smoke scripts (`scripts/docker-chart-*-smoke.mjs`) were not rerun; a real browser (blob preview, CSP console, printing) and screen readers were not used.
- Hosted MCP clients against the list of tools; PostgreSQL (M11).
- `corepack pnpm check` as a whole: see the report of this pass.

## Questions for the owner (M7 review)

1. **O6.** Keep "a preview writes no record"? The alternative is a note in the dialog that saving the preview image is not recorded, or recording the preview too (then the list fills with every change of a choice).
   Default kept.
2. **O7 (= N9).** Withhold the 紫微 and 八字 pictures when `true_solar_time` is on and `keep_locations` is off? Default: no.
3. **O5.** Cap the pack `version` (and so the pack ref) at 64 characters in the manifest schema? That is a SPEC.md edit. Default: leave.

# M9 Professional (G1-G13)

Date: 2026-11-19. Reviewer: an independent pass (slice G2) over everything M9 changed since commit `22ada78`: clients and the field key, consent texts and the consent
flow, sessions, reports, retention and its monthly job, subject access, the per-client audit, the purge extension, the ICS feed, the Settings and the web screens as a security
surface. Method: read `docs/handoffs/m9-contracts.md` (sections 1, 4, 5, 7, 8, 9), ADR-0115 and the eight status files, then every new or changed source (`auth/field-crypto.ts`,
`config.ts`, `entities/{store,routes,page,purge}.ts`, `professional/*`, `readings/store.ts`, `llm/loops.ts`, `jobs/*`, `mirror/*`, `packages/core/src/domain/professional.ts`,
`api/routes-professional.ts`, `apps/web/src/lib/{professional,sw-shared,reading,settings}`) with the aim of breaking it, then attacked it through `app.request` on a real server (a
second `users` row inserted by hand, a server with and without `SESHATLAS_FIELD_KEY`, hostile names and ids, byte scans of the database file, its WAL, a snapshot and a backup).
The existing B1/B2/B3 canary and cross-user tests were read, not rebuilt: they are cited below. Tests: `server/src/professional/review-g2-purge.test.ts` (2),
`review-g2-input.test.ts` (12), `review-g2-subject.test.ts` (2), `web/src/lib/sw-shared.test.ts` (+2). Decision record: none needed (no owner decision was reversed); open questions M9-13 to M9-17 go to
`docs/OPEN-QUESTIONS.md` through the orchestrator. SPEC.md, README.md, `schemas/`, `docs/AGENT-RULES.md` and `docs/OPEN-QUESTIONS.md` were not touched.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| G1 | MEDIUM | **Purging a person left their name in M9 text that is not a reading.** The purge plan rewrote the summary, relationship and stories of OTHER entities but not another client's `intake_notes` and `referral_source` ("Sent by Lin Mei" is the typical referral), and it never touched the frozen `reports` of other clients (title, summary, ticked interpretations, follow-ups). With the scrub on, the person who asked to be erased was still named in the database file and on the print view of a report made for someone else. | fixed (the same `text()` scrub reaches both; `contact` is ciphertext and is never opened; a preview and a result carry `changes.reports`, absent when 0) | `review-g2-purge.test.ts` "G1" (2: scrub on, byte scan of file, WAL and snapshot; scrub off leaves the text as written); fails without the fix |
| G2 | LOW | A fee typed with two decimals was refused from about 1e8 up. `FEE_PRECISION` compared `v * 100` with `Math.round(v * 100)` to 1e-6, but at 1e10 the float spacing is 2e-6: 8% of valid amounts below the 1e9 cap failed (`625682580.58`). Nothing is accepted that should not be (no false accept in 200,000 tries). | fixed (`Number(v.toFixed(2)) === v`) | `review-g2-input.test.ts` "G2" (2); the first fails with the old tolerance |
| G3 | MEDIUM | **The subject-access zip of client X carries another client's session when X is only mentioned in it.** Contract section 7 takes every live reading "that has the client as querent or mention" through the mirror renderer. For a reading whose querent is client Y, X's zip gets Y's whole reading file: the question, notes, the `session` block (fee, currency, `booking_ref`, `client_visible_summary`), Y's interpretations and photos. Only names are replaced (Y becomes "person-b"); confidential content about Y, and anything the owner wrote about their own life in a reading that happens to mention X, is not. Run on a scratch server: `readings/<id>.md` of Xavier's zip held Yvonne's `fee: 123.45`, `booking_ref: Y-BOOKING-77` and her private summary. Same family: M9-9 (pending, rejected and trashed interpretations ship with their status). | **fixed** (owner approved the narrow fix): for a reading where the client is not the querent, the zip omits the `session` block and the reading's photos; the text stays with other people's names replaced; a reading of the client itself stays complete. The wider question, whether such a reading's text belongs in the zip at all, is M9-13 | `review-g2-subject.test.ts` "G3" (2); fails without the fix |
| G4 | LOW | The service worker kept authenticated answers about clients for up to 90 days (until logout): `GET /api/reports/:id` and `/api/readings/:id/reports` (the client's name and the text of the session), the retention list and the audit page (client names), the consent texts and, if fetched by script, the subject-access zip with the decrypted contact. W3 found it; the same rule as `/api/rectify/` now applies. | fixed (`isCachedApi` refuses `/api/reports/`, `/api/readings/*/reports`, `/api/clients/`, `/api/entities/*/audit`, `/api/entities/*/subject-export`, `/api/consent-texts`); copies cached before the fix leave at the next logout | `sw-shared.test.ts` "never keeps what is made for a client" and "keeps the neighbours" |
| G5 | INFO | `GET /api/entities/:id` (the person page, now with the decrypted `contact`) and `GET /api/readings/:id` (a session's fee, booking reference and summary) stay in the offline cache like all diary text. The rule "the owner's own text is kept 90 days" was not changed. | open (owner M9-14) | `sw-shared.test.ts` pins the neighbours as cached |
| G6 | INFO | The per-entity export (`entities/export.ts`, `entity.yaml` and `entity.md` through `entityFront`) now carries the `client` block: the contact as `enc:v1:` ciphertext (inert without the key, shows only that a contact exists and roughly how long it is) and the intake notes and referral source in plain text. Decision: keep. It is the owner's own export of the owner's own notes (D6); the dedicated route for the client is the subject export, which decrypts the contact and says so. | accepted (owner M9-15 if the owner wants the block dropped there) | read: `mirror/entity-file.ts:52`, `entities/export.ts:37` |
| G7 | INFO | Field crypto limits, by design and documented: no key rotation (a new key shows every stored contact as locked); the envelope has no AAD, so someone who can already write the database could move one client's ciphertext to another row (the owner would then see the wrong contact: not a read of anything); the ciphertext length shows the contact's length. | accepted (owner M9-17: a `v2` envelope with the entity id as AAD and a `seshatctl` re-key command, when wanted) | read: `auth/field-crypto.ts` |
| G8 | INFO | Audit rows keep the client's id after a purge: `report.create`, `report.delete` (`details.entity_ids`, `reading_id`) and `retention.due` (`details.entity_ids`). Decision: keep. It is an id, never a name, and the tombstone (`tombstones.record_id`) already holds the same id; `export_records.entity_ids` do lose it (existing rule). | accepted | `purge-client.test.ts` (audit and tombstone stay), `review-g2-purge.test.ts` byte scan |
| G9 | INFO | Retention (the monthly `retention.due` row) follows `backup_enabled`, `backup_time` and the backup zone: with backups off no row is written, and a month the server was down is skipped (the slot is rebased, not caught up). The list in Settings and on the clients' page is live and always right. It never deletes or edits: `runRetention` only calls `retentionOf` and inserts one audit row. | accepted (owner M9-16: decouple from backups?) | `jobs/scheduler.test.ts` "monthly retention"; `review-g2-input.test.ts` "retention dates" |
| G10 | INFO | `leftSystem` in `entities/page.ts` (the person page's "left the system" list) and its `entity.export` audit read are not filtered by `user_id`. Unreachable today (an export record can only name its own user's entities; I had to insert a foreign row by hand to see it), and pre-M9, but MU.0's matrix should include it. | open (MU.0) | measured: a second user's `export_records` row naming the id shows on the first user's person page |
| G11 | LOW | The Docker Compose and Kubernetes files did not pass `SESHATLAS_FIELD_KEY` (slice A's risk), so a container deploy could not save a contact. | fixed (optional: compose passes `SESHATLAS_FIELD_KEY` from `deploy/.env`, empty means no key; Kubernetes has a commented `SESHATLAS_FIELD_KEY_FILE` and `field_key` in the Secret example; `docs/DEPLOY.md` extended, not duplicated) | `docker compose -f deploy/docker-compose.yml config` (empty and set), `kubectl apply --dry-run=client` |
| G12 | INFO | The ICS feed lists each live session as "Seshatlas session" with its start, length and a link carrying the reading id. A calendar provider that syncs the feed learns the practitioner's schedule (not who, what or how much). By design (D14, M9-7); the user turns the feed on. CRLF and calendar syntax in the name, question, booking reference and summary cannot reach it (only fixed text and ids are written). | accepted | `review-g2-input.test.ts` "keeps line breaks and calendar syntax ... out of the feed" |
| G13 | INFO | The subject-access zip is built in memory (every photo read whole, the zip kept next to its parts) and the journal loader reads every row of every user once per export. Same as the per-entity export; one owner, own data. Photos are not redacted (a face or a name inside a picture of someone else), and the pending-interpretation question M9-9 stays. | accepted (page it if a journal ever grows past memory) | read: `subject-export.ts` copies loop, `mirror/export.ts:151-175` |

### Fixes in detail

- **G3.** `professional/subject-export.ts` splits the client's readings into those it is the querent of and those that only mention it, and passes the second set to `renderJournal`
  (`mirror/export.ts`) as `bare`: such a reading is rendered without `session` and with no attachments (neither the `attachments:` list in the file nor the photo copy in
  `attachments/`). The README in the zip says so. The mirror and the per-entity export call `renderJournal` without `bare` and are unchanged. Residual: the free text of a mention-only
  reading (question, notes, interpretations, follow-ups) is still in the zip with other people's names replaced; it is the owner's note about the client. Pending, rejected and trashed
  interpretations are still included with their status (M9-9, unchanged).
- **G1.** `entities/purge.ts`: the "other entries" loop now selects `client` too and rewrites `intake_notes` and `referral_source` with the scrub's `text()` (a key that does not change
  is left alone; the update writes `client` only when it changed); a new pass rewrites `title`, `summary`, `interpretations[].body` and `followups[].text` of every report whose
  `entity_id` is not the purged one (both the `title` column and the frozen `content`). The work is in TypeScript (no new `json_each`/`json_extract`; `corepack pnpm portability` is
  unchanged). `changes.reports` is optional and only set above 0 (`PurgeChanges`, `packages/core/src/api/views/entities.ts`), so older clients and the existing `toEqual`s are
  unaffected. The purge dialog does not list the rewritten reports yet (a string round in en, zh-CN and zh-TW): a follow-up, not a leak. Not covered, and listed under residual risks:
  `consent_records.note` of other people (M3) and the ciphertext `contact` of other clients (it cannot be read).
- **G2.** `packages/core/src/domain/professional.ts` `Fee`. `toFixed(2)` rounds the exact binary value, so any amount a person types with two decimals round-trips; `0.001`, `1.005`
  and `10.999` stay refused. The web form has its own parsing (`reading/draft.ts`, text in, number out) and no copy of the tolerance.
- **G4.** `apps/web/src/lib/sw-shared.ts` (the brief named `src/service-worker/sw-shared.ts`; the file lives in `src/lib/` and the worker imports it). `API_CACHE` was not renamed: `activate`
  only deletes old `seshatlas-shell-*` caches, so a new name would orphan `seshatlas-api-v1`; copies cached before this fix are removed at the next logout like the rest.
- **G11.** `deploy/docker-compose.yml` (one `environment` line), `deploy/kubernetes/statefulset.yaml` and `secret.example.yaml` (comments only), `docs/DEPLOY.md` (a table of three ways to
  pass the key and the no-rotation line in the existing paragraph). The Docker image was not rebuilt (no built-in asset changed).

## Verified OK (tried and failed to break)

- **Cross-user (contract 9).** Every new or changed route answers 404 for a foreign id exactly as for an unknown one, with no canary in any list, audit, export, retention row or
  feed, checked with a second `users` row inserted by hand: consent texts (`clients.test.ts` "numbers versions per user and shows nobody else's text"), the four report routes
  (`reports.test.ts` "scoped by the owner"), retention (`lifecycle.test.ts` "answers for the caller only"), the audit including a foreign non-client that must not turn into a 409
  (`lifecycle.test.ts` "refuses a non-client ... and never answers for another user"), the subject export (`subject-export.test.ts` "holds nothing of another user"), client fields
  and consent (`clients.test.ts` "404s for another user's client"). New here: a session whose querent is someone else's client answers the same 422 as an unknown id and does not
  name them; someone else's accepted interpretation cited in my report is the same 422 `INTERPRETATION_NOT_ACCEPTED` as an unknown id and its text is not echoed; someone else's
  export record naming my client is in neither my client's timeline nor `audit.csv` (`review-g2-input.test.ts` "a second user"). A consent cannot cite another user's text version
  (`entities/routes.ts:105` filters by `user_id`; the version-9 test above). `reports.entity_id` and `details.entity_ids` are matched only after a `user_id`-scoped query
  (`client-audit.ts`).
- **P7 canaries (D6, D14).** `contact`, `intake_notes`, `referral_source`, a consent text, `booking_ref`, `fee`, the summary and a report body appear in no bundle (7 request
  shapes, 3 formats x 2 destinations), no MCP tool, resource or prompt (14 tool calls and 4 resource and prompt calls with an app that may see clients at profile `none`), no
  statistic, no search hit, no entity list, no chart export, no log line at trace level, and the contact only as `enc:v1:` in the mirror (`clients-canary.test.ts`,
  `session-privacy.test.ts`, `mirror/clients.test.ts`, `mirror/sessions.test.ts`; each response must be the expected success so a refusal cannot pass as "no leak"). The 409
  `FIELD_KEY_REQUIRED` carries the setting's name and not the contact (`review-g2-input.test.ts` "answers 409 without echoing the contact"); validation errors name a pointer and a
  rule, never the value. `REDACT_PATHS` has `*.contact` (one level) and nothing logs an entity or a body.
- **The key.** `SESHATLAS_FIELD_KEY` and the plaintext contact are in no database page, no WAL and no (uncompressed) backup; two writes of one contact differ (a fresh 12-byte IV from
  `node:crypto` each time); the stored value is the envelope (`review-g2-input.test.ts` "is in no database page"). Tampered iv, ciphertext and tag, a truncated value, a plain value, a
  wrong key and a damaged key all end in `FieldDecryptError` and a locked contact, never a 500 (`field-crypto.test.ts`, `clients.test.ts` "locked"). The tag is the last 16 bytes
  and `decipher.final()` checks it. A malformed key stops the boot without echoing it (`config.test.ts`).
- **P10, P1, P2.** A report holds an interpretation only when it is in `readingDetail`'s accepted, live list: pending, rejected, trashed, another reading's, another user's and
  unknown ids all answer the same 422 (`reports.test.ts` P10 block; `review-g2-input.test.ts` for the foreign id). The title is the client's name and the date; every other word
  is the person's or a pack's name. Card meanings are not in `ReportPosition`. `corepack pnpm guard` passes; `randomBytes` is used only in `auth/field-crypto.ts`.
- **Subject export.** Entry names are built from the fixed names, a UUID, a version number or a sha256 and an extension checked by `attachmentPath` (`^[a-z0-9]{1,8}$`); a client called
  `../../etc/passwd` with aliases `..\..\evil` and `</title><script>` still gives a zip whose every entry matches an allow-list (`review-g2-input.test.ts` "has entry names from ids and
  hashes alone"). `reports/<id>.html` escapes every value, has the CSP meta and no tag from the data (`report-html.test.ts`, and the same check on the zip). A request marked
  `Sec-Fetch-Site: cross-site` or `same-site` answers 403 (`subject-export.test.ts`); no session is 401; a bearer token is 401; another user's client and a foreign non-client are 404.
  A trashed client can be exported, a purged one is 404. Names of unlinked people are replaced in the reading files, `client.yaml`, the reports and the `[[entities/...]]` line.
- **Purge.** After purging a client: its reports are deleted (even with the scrub off), the sessions' text is rewritten per the scrub rule, no byte of the name is in the database file,
  its WAL or a snapshot, the tombstone and the audit row stay (`purge-client.test.ts`), and `export_records.entity_ids` lose the id (existing rule). With G1 the same holds for the
  M9 text of other clients.
- **Retention.** `addMonths` clamps to the month's last day (31 Jan + 1 = 28 Feb, 29 Feb 2024 + 12 = 28 Feb 2025, + 48 = 29 Feb 2028); "today" and the reference day are the owner's zone's (a
  client created 00:30 on 1 Jan in Kuala Lumpur, still 31 Dec in UTC, becomes due on 1 Nov at 00:30 local and not before: `review-g2-input.test.ts` "decides today in the owner's
  zone"). The job writes one row per slot only when a client is due, once per slot across restarts (`scheduler.test.ts`), and never changes data (`retentionOf` is a select).
- **Crafted input.** `client` is strict (an unknown key and `__proto__`/`constructor` keys answer 422 and `Object.prototype` stays clean); `intake_notes` 5001, `referral_source` 201,
  `contact` 501, `purge_after_months` 0, 241, 1.5 and "12", a language `<script>` and `en-` are all 422; the edge values 5000 and 240 are accepted. Disclaimers: 11 rows, a duplicate id,
  `__proto__`, upper case, `a_b`, a 41-character id, a 121-character title, a 2001-character text, a blank title and an unknown key are 422; HTML in a title is stored as typed (it is
  drawn as text everywhere: the only `{@html}` matches in `apps/web/src` are comments in `Markdown.svelte` and `HintMarkdown.svelte`, the one `innerHTML` is the existing entity decoder on a detached `<textarea>` in `lib/llm/markdown.ts`, and `lib/professional/no-html.test.ts` pins the M9 sources). A consent text
  of 20001 characters, a blank one and an unknown key are 422. Fees: negative, 1e9 + 0.01, a string, `1e999` (read as Infinity) and sub-cents are 422; currency `usd`, `US`, `USDX`; duration
  0, 1441, 1.5 and "50"; unknown and `__proto__` keys in `session` (`review-g2-input.test.ts`).
- **Web.** The print view makes one request, `GET /api/reports/:id`, and draws the frozen snapshot (`ReportPrint.svelte`); `image_ref` is used only when it starts with `/api/`.
  Session drafts (fee, booking reference, summary, client) live in `localStorage` under `draft:` like every reading draft, and `clearOfflineData({ drafts: true })` removes them at
  logout. Every JSON answer is `cache-control: no-store`; the zip is `no-store` and `nosniff`.

## Residual risks

1. **M9-13 (G3, residual).** A subject-access zip still holds the text of readings that only mention the client (without session data and photos): the owner's own notes, which may
   also say things about other people (their names are replaced). Review the zip before handing it over.
2. The person page (decrypted contact) and the reading page (a session's fee, booking reference, summary) are in the offline cache for 90 days or until logout (G5).
3. The purge dialog does not list the reports it rewrites (G1) and does not yet say that other clients' intake notes are rewritten; the counts are in the result (`changed.reports`,
   `changed.other_entities`).
4. The purge does not scrub `consent_records.note` of other people (M3) or the ciphertext `contact` of other clients; a contact is normally an address or a number, not prose.
5. Backups and the plain-file mirror carry intake notes, referral sources and sessions in plain text and the contact as ciphertext; encrypt backups with `age` (ADR-0025).
6. The key is one value for the whole installation, with no rotation (G7); a lost key loses the contacts.
7. `GET /api/entities/:id/audit` and the subject export build the whole timeline in memory (a client with tens of thousands of events would be slow, not unsafe).
8. A purge replaces a name with the placeholder (8 characters) or "anonymous" (9), which can be longer than the name. In a text already at its limit (`referral_source` 200,
   `intake_notes` 5000, a session's `booking_ref` 500 or summary 5000, and the same pattern in B3's session rewrite) the result can pass the schema maximum, and the mirror importer,
   which parses `ClientStored` and `SessionFields` strictly, would then refuse that entity or reading file on a restore. Rare; not fixed (the fix is to trim or to loosen the
   importer's length check).

## Not verified

- The e2e specs of slice G1 (a real browser: print layout, `page.pdf()`, axe at 390 px) and a real browser's service worker (the regexes are unit tested; the fetch handler was read).
- The Docker image (nothing built-in changed) and a boot of the compose stack with a key; only `docker compose config` and `kubectl apply --dry-run=client` were run.
- PostgreSQL (M11): the new purge code uses only the Drizzle builder.
- Timing and other side channels (out of scope); the hosted-connector view of MCP (M9 adds no MCP surface, and the existing tests prove it).

## Questions for the owner (M9 review)

1. **M9-13 (G3).** Mention-only readings are included in a client's subject-access zip without session data and photos. Include the reading text at all? The recommended default:
   keep it (it is the owner's note about the client, with other people's names replaced); the alternative is to drop mention-only readings or keep only the lines that name the client.
   Pending, rejected and trashed interpretations are the separate question M9-9 (its default stays: everything, each marked by status).
2. **M9-14 (G5).** Keep the person page and the reading page in the offline cache (the diary rule), or leave `GET /api/entities/:id` for clients and `GET /api/readings/:id` for sessions
   out of it (offline reading of a client then needs the network)? Default: keep.
3. **M9-15 (G6).** The per-entity export (`entity.yaml`, `entity.md`) now carries the `client` block (ciphertext contact, plain intake notes). Keep, or drop it there because the subject
   export is the client's copy? Default: keep.
4. **M9-16 (G9).** Run the monthly retention check even when backups are switched off? Default: no, it follows the backup switch and slot (the live list is always available).
5. **M9-17 (G7).** Add a `v2` field envelope that binds the ciphertext to its entity id (AAD) and a `seshatctl` re-key command? Default: not now.

# MU.0 triage (M0-1 to M0-5)

Date: 2026-11-19. Slice MU.0a of the multi-user milestone (`docs/handoffs/mu-contracts.md` sections 3.2 and 6; plan `docs/ideas/multi-user.md` section 5.1). The new static guard `scripts/check-user-scope.mjs`
(in `corepack pnpm guard` and `corepack pnpm check`) parses every non-test `.ts` file under `apps/server/src` with the TypeScript compiler and fails on a statement that reads or writes a table
with a `user_id` column (18 today, found by reading `db/schema.ts`) without naming the user, unless the line above it says `// scope: <reason>`. **244 statements** touch such a table. When the guard first
ran **107 named the user and 137 did not**. This section is the decision for each of the 137: **3 statements fixed (2 holes), 104 annotated as safe for the reason written next to them, 30 deferred to the slice that rewrites them**
(`MU.1` 3, `MU.3` 1, `MU.4` 13, `MU.5` 13). A one-person instance behaves as before; the only behaviour change is that rows of another account are no longer shown or touched in the two places below.
The crude scan of the plan flagged 71 of 228; the AST scan flags more because it needs the user in the statement itself, not within 12 lines (a `where[]` array built above, or an id taken from a checked
row, is now an annotation that says so). Tests: `apps/server/src/entities/mu0-left-system.test.ts` (3), `scripts/check-user-scope.test.ts` (14), `packages/core/src/api/access.test.ts` (4).
SPEC.md, README.md, `schemas/`, `docs/AGENT-RULES.md` and `docs/OPEN-QUESTIONS.md` were not touched. Line numbers are those of the commit that added them.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| M0-1 | LOW | **The person page's "left the system" lists were not filtered by owner.** `entities/page.ts` `leftSystem` selected `export_records` by entity id and `audit_events` (`entity.export`) by target id with no `user_id`, so a row of another account naming the id (the G10 of the M9 review) showed on this person's page. No API call can write such a row (an export names only the caller's own entities), so it needs a hand-edited mirror import or a database write; the first account to be added makes it matter. | **fixed** (`leftSystem(db, userId, id)` filters both by `user_id`) | `entities/mu0-left-system.test.ts` "shows no export record of another user" and "shows no entity.export audit row of another user"; both fail without the filter |
| M0-2 | LOW | **A purge rewrote the export records of every account.** `purgeEntity` removed the purged id from `export_records.entity_ids` with `UPDATE export_records ... WHERE EXISTS (json_each ...)` and no owner, so a record of another account naming the id was edited too (same reachability as M0-1). | **fixed** (`WHERE user_id = ${row.user_id}`; the `json_each` use is unchanged, so the portability baseline is too) | `entities/mu0-left-system.test.ts` "does not rewrite a foreign record that names the purged id"; fails without the filter |
| M0-3 | INFO | **Per-entity and subject exports build file names from every account's entities.** `entityPaths(docs.map(d => d.row))` in `entities/export.ts` (and the subject export) numbers `entities/<slug>` over all entities in the database, so an entity of another account with the same name turns this person's file into `<slug>-<short id>` and every `[[entities/...]]` link with it. No content crosses, but the file layout of one person's export depends on the others' data, and `entityDocs()` reads every row of every account (M9 G13). | deferred to MU.5 (annotated at `mirror/export.ts`, which the mirror, the per-entity export and the subject export share) | read: `entities/export.ts:27-31`, `mirror/entity-file.ts:75-88`; MU.5's canary test ("the export of A holds no byte of B") covers it |
| M0-4 | INFO | **The guard judges a statement where it is written, not where a helper is called.** By-id helpers (`readingRow`, `loadReading`, `entityRow`, `caseRow`, `clientById`, `redactableEntities`, `liveEntityNames`) are annotated "every caller compares the owner". I read every call site (see Verified OK); a future caller that forgets the compare is not seen by the guard, only by the cross-user matrix (MU.0b). | accepted | read |
| M0-5 | INFO | **`currentUser()` callers are not flagged.** The guard sees the one `limit(1)` inside `currentUser`; the 12 call sites (`main.ts`, `auth/routes.ts`, `mcp/cli.ts`, `auth/setup.ts`, `jobs/scheduler.ts`, `jobs/run.ts`) are plain function calls. They go with the function in MU.1. | deferred to MU.1 | `node scripts/check-user-scope.mjs --list` lists the annotated `MU.<n>` sites |

## Decisions, one row per flagged statement (137)

`file:line` is under `apps/server/src/` and is the line of the `.from`, `.update`, `.delete`, `.insert` or `sql` (or `.limit(1)`) that the guard names; the `// scope:` comment sits on the line above its statement. "deferred" rows are
the contract's single-user assumptions (section 2), annotated and not rewritten here. Regression tests: none for the annotated and deferred rows (they change no behaviour); the fixed rows name theirs.

| Site | Verdict | Regression test |
| --- | --- | --- |
| `entities/page.ts:129` (`leftSystem`, export records) | fixed: owner filter added (M0-1) | `entities/mu0-left-system.test.ts` |
| `entities/page.ts:142` (`leftSystem`, `entity.export` audit rows) | fixed: owner filter added (M0-1) | `entities/mu0-left-system.test.ts` |
| `entities/purge.ts:532` (`UPDATE export_records` in the purge) | fixed: owner filter added (M0-2) | `entities/mu0-left-system.test.ts` |
| `annotations/routes.ts:97` `.update(userAnnotations)` | annotated: by id of the row own(req, id) just returned | - |
| `annotations/routes.ts:110` `.update(userAnnotations)` | annotated: by id of the row own(req, id, true) just returned | - |
| `annotations/store.ts:100` `.update(userAnnotations)` | annotated: by id of the row selected with sameTarget(userId, d) above | - |
| `attachments/files.ts:50` `.from(attachments)` | annotated: content-addressed files: any row of any user keeps the shared file alive (deliberate) | - |
| `attachments/routes.ts:136` `.update(readings)` | annotated: by id; every caller ran ownReading or ownAttachment first | - |
| `attachments/routes.ts:148` `.update(attachments)` | annotated: by id after ownAttachment(req, id, true) | - |
| `attachments/routes.ts:208` `.insert(attachments)` | annotated: row is built above with user_id: uid(req) | - |
| `auth/routes.ts:57` `.limit(1) on users` | deferred to MU.1: setup claims the sole users row | - |
| `auth/session.ts:40` `.from(sessions)` | annotated: session lookup by token hash before the user is known | - |
| `auth/session.ts:45` `.delete(sessions)` | annotated: drops the expired session found by its own token hash | - |
| `auth/session.ts:51` `.update(sessions)` | annotated: touches the session found by its own token hash | - |
| `auth/session.ts:89` `.delete(sessions)` | annotated: ends the session of the request, by its own token hash | - |
| `auth/session.ts:135` `.limit(1) on users` | deferred to MU.1: currentUser reads the only users row | - |
| `auth/sessions.ts:29` `.delete(sessions)` | annotated: global expiry prune: removes every user's expired sessions, by design | - |
| `context/charts-copy.ts:97` `.insert(exportRecords)` | annotated: record is built above with user_id: userId | - |
| `context/charts.ts:420` `.from(entities)` | annotated: by id: purge-race check of the entity the caller just computed charts for | - |
| `entities/list.ts:67` `sql FROM entities` | annotated: where[] starts with e.user_id = userId (built above) | - |
| `entities/list.ts:77` `.from(entities)` | annotated: ids come from the user-filtered key query above | - |
| `entities/page.ts:102` `.from(entities)` | annotated: ids are the link targets of an entity the caller owns | - |
| `entities/purge.ts:425` `.from(attachments)` | annotated: owner_id is the entity ownEntity returned for the caller | - |
| `entities/purge.ts:482` `.update(readings)` | annotated: by id; plan() selected these rows with user_id above | - |
| `entities/purge.ts:501` `.update(attachments)` | annotated: by id; plan() selected these captions with attachments.user_id above | - |
| `entities/purge.ts:504` `.update(entities)` | annotated: by id; plan() selected these entities with entities.user_id above | - |
| `entities/purge.ts:514` `.update(reports)` | annotated: by id; plan() selected these reports with reports.user_id above | - |
| `entities/purge.ts:540` `.delete(attachments)` | annotated: owner_id is the entity ownEntity returned for the caller | - |
| `entities/purge.ts:548` `.delete(entities)` | annotated: by id of the entity ownEntity returned for the caller | - |
| `entities/routes.ts:55` `.update(entities)` | annotated: by id after ownEntity(req, id) | - |
| `entities/routes.ts:231` `.update(entities)` | annotated: by id of the row liveRow(req, id) returned | - |
| `entities/routes.ts:275` `.update(entities)` | annotated: by id of the row liveRow(req, id) returned | - |
| `entities/store.ts:46` `.from(entities)` | annotated: by-id helper; every caller compares row.user_id (ownEntity, visibleEntity, personOf) | - |
| `entities/store.ts:207` `.from(entities)` | annotated: ids come from the caller's own readings, entities and bundles | - |
| `entities/store.ts:282` `sql FROM readings` | annotated: readings naming an entity the caller owns; mentions are checked at write time | - |
| `entities/store.ts:451` `.update(entities)` | annotated: by id of the caller's entity (row.user_id is used just above) | - |
| `entities/store.ts:508` `sql FROM readings` | annotated: by ids of entities the caller owns | - |
| `jobs/run.ts:167` `.from(auditEvents)` | deferred to MU.5: job audit rows of the whole instance, not one user | - |
| `llm/bundle.ts:185` `sql FROM readings` | annotated: where[] is filterConditions(userId, ...) built above | - |
| `llm/bundle.ts:312` `.from(attachments)` | annotated: by id of the caller's reading r | - |
| `llm/loops.ts:116` `.from(settings)` | annotated: feed-token lookup before the user is known; the owner found by it scopes every later read | - |
| `llm/records.ts:24` `.from(readings)` | annotated: by id; the owner is compared on the next line | - |
| `llm/routes.ts:111` `.insert(exportRecords)` | annotated: row is built above with user_id: userId | - |
| `llm/routes.ts:146` `.from(exportRecords)` | annotated: by reading id after liveReadingOf(req, id) | - |
| `llm/routes.ts:196` `.from(exportRecords)` | annotated: by id; the next lines require exportRow.reading_id to be the caller's reading | - |
| `mcp/queue.ts:51` `.from(oauthClients)` | annotated: client of the caller's own pending interpretation (author.client_id) | - |
| `mcp/queue.ts:249` `.from(auditEvents)` | annotated: where[] starts with eq(auditEvents.user_id, userId) (built above) | - |
| `mcp/tools-readings.ts:126` `sql FROM readings` | annotated: where[] is filterConditions(ctx.userId, ...) built above | - |
| `mcp/tools-readings.ts:499` `.from(exportRecords)` | annotated: by id of the caller's reading and this client's own destination | - |
| `mirror/export.ts:161` `.from(readings)` | deferred to MU.5: reads every reading; the mirror refuses a second user | - |
| `mirror/export.ts:169` `.from(attachments)` | deferred to MU.5: reads every attachment row | - |
| `mirror/export.ts:209` `.from(exportRecords)` | deferred to MU.5: reads every export record | - |
| `mirror/export.ts:292` `.from(entities)` | deferred to MU.5: reads every entity | - |
| `mirror/export.ts:346` `.from(settings)` | deferred to MU.5: the mirror holds one settings row | - |
| `mirror/export.ts:403` `.from(userPrompts)` | deferred to MU.5: reads every personal prompt row | - |
| `mirror/export.ts:410` `.from(userAnnotations)` | deferred to MU.5: reads every annotation | - |
| `mirror/export.ts:428` `.from(consentTexts)` | deferred to MU.5: reads every consent text | - |
| `mirror/export.ts:440` `.from(tags), .from(packOverlays), .from(pseudonymCounters)` | deferred to MU.5: reads every tag, overlay and pseudonym counter | - |
| `mirror/export.ts:473` `.from(auditEvents)` | deferred to MU.5: reads every audit event | - |
| `mirror/import.ts:701` `.insert(auditEvents)` | deferred to MU.5: audit rows keep the user_id of records.yaml; import --as sets it | - |
| `oauth/api.ts:160` `.from(oauthClients)` | deferred to MU.4: lists every client, not the caller's apps | - |
| `oauth/api.ts:188` `.update(oauthClients)` | deferred to MU.4: by id after own(clientById, userId); own() treats a null-owner client as everyone's (MU.4) | - |
| `oauth/api.ts:216` `.update(oauthClients)` | deferred to MU.4: by id after own(clientById, userId); own() treats a null-owner client as everyone's (MU.4) | - |
| `oauth/api.ts:248` `.delete(oauthClients)` | deferred to MU.4: by id after own(clientById, userId); own() treats a null-owner client as everyone's (MU.4) | - |
| `oauth/clients.ts:104` `.delete(oauthTokens)` | annotated: global expiry prune of spent OAuth tokens, every user's | - |
| `oauth/clients.ts:109` `.delete(oauthClients)` | annotated: global expiry prune of unapproved registrations (they have no user yet) | - |
| `oauth/clients.ts:119` `.from(oauthClients)` | deferred to MU.4: pendingClientCount counts every pending client | - |
| `oauth/clients.ts:187` `.insert(oauthClients)` | annotated: anonymous dynamic registration: user_id stays null until the first approval (RFC 7591) | - |
| `oauth/clients.ts:193` `.from(oauthClients)` | deferred to MU.4: lookup by the public client_id; the owner is bound at first approval (MU.4 enforces it) | - |
| `oauth/clients.ts:210` `.from(oauthTokens)` | deferred to MU.4: tokens of the one client c being shown; which clients are listed is MU.4's (see GET /api/connected-apps) | - |
| `oauth/permissions.ts:48` `.from(oauthClients)` | deferred to MU.4: by client id of a verified principal or of an authorization request; not user data until approved (MU.4) | - |
| `oauth/permissions.ts:55` `.update(oauthClients)` | deferred to MU.4: by client id of a verified principal or of an authorization request; not user data until approved (MU.4) | - |
| `oauth/permissions.ts:283` `.from(oauthClients)` | deferred to MU.4: by client id; callers: own() in the app routes, the permission grant, approveRequest (MU.4) | - |
| `oauth/permissions.ts:290` `.update(oauthClients)` | deferred to MU.4: by client id; callers: own() in the app routes, the permission grant, approveRequest (MU.4) | - |
| `oauth/permissions.ts:297` `.from(oauthTokens)` | annotated: tokens of the client scopes are being changed for | - |
| `oauth/permissions.ts:307` `.update(oauthTokens)` | annotated: tokens of the client scopes are being changed for | - |
| `oauth/permissions.ts:314` `.from(oauthGrants)` | annotated: grants of the client scopes are being changed for | - |
| `oauth/permissions.ts:317` `.update(oauthGrants)` | annotated: grants of the client scopes are being changed for | - |
| `oauth/store.ts:122` `.from(oauthClients)` | deferred to MU.4: approval takes the client by id, whoever registered it | - |
| `oauth/store.ts:131` `.update(oauthClients)` | deferred to MU.4: every approval rewrites user_id, scopes and redaction of the client (T8) | - |
| `oauth/store.ts:228` `.insert(oauthTokens)` | annotated: base is built above with user_id: grant.user_id | - |
| `oauth/store.ts:251` `.update(oauthGrants)` | annotated: by grant id taken from a presented code or refresh token | - |
| `oauth/store.ts:256` `.update(oauthTokens)` | annotated: tokens of the grant id taken from a presented code or refresh token | - |
| `oauth/store.ts:266` `.update(oauthGrants)` | annotated: by client id after own(clientById, userId) in the revoke and delete routes | - |
| `oauth/store.ts:271` `.update(oauthTokens)` | annotated: by client id after own(clientById, userId) in the revoke and delete routes | - |
| `oauth/store.ts:334` `.from(oauthGrants)` | annotated: grant of the authorization code being exchanged; the code row is bound to its user | - |
| `oauth/store.ts:370` `.from(oauthTokens)` | annotated: refresh-token lookup by hash before the user is known; the client is compared next | - |
| `oauth/store.ts:376` `.from(oauthGrants)` | annotated: grant of the refresh token just found | - |
| `oauth/store.ts:411` `.update(oauthTokens)` | annotated: rotates the refresh token found by its hash above | - |
| `oauth/store.ts:429` `.from(oauthTokens)` | annotated: token lookup by hash (RFC 7009); the client is compared next | - |
| `oauth/store.ts:437` `.update(oauthTokens)` | annotated: revokes the token found by its hash above | - |
| `oauth/store.ts:483` `.from(oauthTokens)` | annotated: bearer lookup by token hash before the user is known | - |
| `oauth/store.ts:492` `.from(oauthClients)` | annotated: client of the token just found | - |
| `oauth/store.ts:496` `.from(oauthGrants)` | annotated: grant of the token just found | - |
| `oauth/store.ts:504` `.update(oauthClients)` | annotated: client of the token just found: stamps last use | - |
| `professional/consent-texts.ts:59` `.insert(consentTexts)` | annotated: next is built above with user_id: userId | - |
| `professional/reports.ts:40` `.from(reports)` | annotated: by id; the owner is compared on the next line | - |
| `professional/reports.ts:215` `.delete(reports)` | annotated: by id after ownReport(app, userId, id) | - |
| `readings/list.ts:106` `sql FROM attachments` | annotated: correlated to r.id; the outer query carries the user filter in where[] | - |
| `readings/list.ts:201` `.from(readings)` | annotated: ids come from the page selected with the user filter above | - |
| `readings/list.ts:218` `sql FROM readings` | annotated: rowid of an item of the caller's own page | - |
| `readings/routes.ts:40` `.update(readings)` | annotated: by id after ownReading(req, id) | - |
| `readings/routes.ts:125` `.from(attachments)` | annotated: owned: attachments of the reading ownReading returned | - |
| `readings/routes.ts:130` `.from(attachments)` | annotated: owned: attachments of the reading ownReading returned | - |
| `readings/routes.ts:137` `.delete(attachments)` | annotated: owned: attachments of the reading ownReading returned | - |
| `readings/routes.ts:144` `.delete(readings)` | annotated: by id of the reading ownReading returned | - |
| `readings/store.ts:55` `.from(readings)` | annotated: by-id helper; every caller compares row.user_id (ownReading, liveReading, queue, bundle) | - |
| `readings/store.ts:75` `.from(attachments)` | annotated: photos of a reading the caller already loaded | - |
| `readings/store.ts:190` `.from(entities)` | annotated: names of entity ids of a reading the caller already loaded | - |
| `readings/store.ts:282` `.insert(readings)` | annotated: values spreads WriteBase, which carries user_id (createReading, patchReading pass the caller's) | - |
| `readings/store.ts:605` `sql JOIN readings` | annotated: global derived-cache refresh after a deck replace: every user's placements, by design | - |
| `readings/store.ts:633` `.from(readings)` | annotated: global derived-cache refresh after a method pack install: every user's readings, by design | - |
| `readings/views.ts:70` `.from(entities)` | annotated: names of entity ids of readings the caller already loaded | - |
| `readings/views.ts:236` `.from(attachments)` | annotated: photos of a reading the caller already loaded | - |
| `readings/views.ts:294` `.from(attachments)` | annotated: photos of readings in the caller's own list | - |
| `rectify/adopt.ts:150` `.update(rectificationCases)` | annotated: by id of the case read inside this transaction and checked for the caller | - |
| `rectify/adopt.ts:211` `.update(rectificationCases)` | annotated: by id of the case read inside this transaction and checked for the caller | - |
| `rectify/case-trash.ts:26` `.update(rectificationCases)` | annotated: by id after ownCase(req, id) | - |
| `rectify/case-trash.ts:67` `.delete(rectificationCases)` | annotated: by id of the case ownCase returned, after its revisions | - |
| `rectify/derive.ts:271` `.update(rectificationCases)` | annotated: by the case id of a job started through ownCase | - |
| `rectify/mirror.ts:65` `.from(rectificationCases)` | deferred to MU.5: reads every case | - |
| `rectify/purge.ts:99` `.update(rectificationCases)` | annotated: by id; the plan selected these cases with user_id and entity_id | - |
| `rectify/revisions.ts:78` `.update(rectificationCases)` | annotated: by id after ownCase(req, id, { live: true }) | - |
| `rectify/store.ts:55` `.from(rectificationCases)` | annotated: by-id helper; every caller compares user_id (ownCase, undoAnswer, patchCase) | - |
| `rectify/store.ts:183` `.from(entities)` | annotated: by id; the owner is compared on the next line | - |
| `rectify/store.ts:265` `.from(rectificationCases)` | annotated: by id of the case the caller owns (writeRevision) | - |
| `rectify/store.ts:286` `.update(rectificationCases)` | annotated: by id of the case the caller owns (writeRevision) | - |
| `rectify/store.ts:338` `.update(rectificationCases)` | annotated: by id of the case row that the owner-checked caller passed in | - |
| `rectify/store.ts:385` `.from(rectificationCases)` | annotated: where[] starts with eq(cases.user_id, userId) (built above) | - |
| `rectify/store.ts:437` `.insert(rectificationCases)` | annotated: row is built above with user_id: userId | - |
| `rectify/store.ts:512` `.update(rectificationCases)` | annotated: by id of the case read in this transaction and compared with userId | - |
| `rectify/store.ts:557` `.update(rectificationCases)` | annotated: by id of the case read in this transaction and compared with userId | - |
| `rectify/summary.ts:28` `.update(rectificationCases)` | annotated: by id after ownCase(req, id, { live: true }) | - |
| `settings/mcp.ts:19` `.from(settings), .limit(1) on settings` | deferred to MU.3: mcpState reads the first settings row | - |
| `stats/routes.ts:65` `sql FROM readings` | annotated: where is filterConditions(userId, ...) built above | - |
| `stats/routes.ts:68` `sql FROM readings` | annotated: where is filterConditions(userId, ...) built above | - |
| `time.ts:10` `.from(settings), .limit(1) on settings` | deferred to MU.1: ownerTz reads the first settings row | - |

## Verified OK (tried and failed to break)

- **By-id helpers and their callers.** `readingRow` / `loadReading` (every route and tool compares `row.user_id` through `ownReading`, `liveReadingOf`, `liveReading(ctx)`, `pendingRow` or `ownReport` before the row is used:
  `readings/routes.ts`, `llm/routes.ts`, `llm/bundle.ts`, `professional/reports.ts`, `context/routes.ts`, `mcp/tools-readings.ts`, `mcp/queue.ts`), `entityRow` (`ownEntity`, `visibleEntity`, `personOf`,
  `entityProblems` compare the owner; `rectify/adopt.ts` `refreshCharts` and the reload after a write read an id the same function just checked), `caseRow` (`ownCase`, `undoAnswer`, `patchCase`, `adopt` compare in the same
  transaction), `clientById` (`own()` in the app routes; the OAuth flows start from a public client id, MU.4).
- **Body-carried ids.** `llm/routes.ts` `export_record_id` is accepted only when the record's `reading_id` is the caller's live reading; `rectify/store.ts` `entity_id` only when the entity's `user_id` is the caller's;
  `professional/consent-texts.ts` and `professional/reports.ts` insert rows built with `user_id: userId`.
- **Search.** The raw `sql` selects in `entities/list.ts`, `llm/bundle.ts`, `mcp/tools-readings.ts` and `stats/routes.ts` take their `where` from a list that starts with the user filter (`e.user_id = ${userId}`,
  `filterConditions(userId, ...)`); the FTS subquery is one more entry of that list, never a separate query. Whether every other FTS caller joins the same way is the matrix's job (T10).
- **ICS feed.** `llm/loops.ts` `checkinsFeed` scans every settings row for the one whose feed token matches (constant-time compare per row) and scopes every later read by the owner found; it needs no change for a second account.
- **Guard behaviour.** It runs in 0.2 s over about 160 source files; a new `sqliteTable` with a `user_id` column is covered the moment it is written (`check-user-scope.test.ts`); a short or empty `// scope:` reason fails;
  a `// scope:` above an unbraced `for` or `if` covers the statement it controls; reading the column (`select({ user_id })`), writing it (`set({ user_id })`) and dropping it (`({ user_id: _u, ...e }) =>`) do not count as naming the user
  (these three were found while triaging: they hid `leftSystem`, `checkinsFeed`'s settings scan and `approveRequest`'s rewrite of `oauth_clients.user_id`).

## Residual risks

1. The guard is a tripwire, not a proof: a by-id helper called without an owner check, a table passed as a parameter, a join, and a child table (no `user_id` column: `placements`, `revisions`, `interpretations`, `predictions`,
   `followups`, `entity_aliases`, ...) are outside it. The cross-user matrix (MU.0b) is the proof for those.
2. 30 statements are single-user assumptions kept on purpose and rewritten by their slices (`node scripts/check-user-scope.mjs --list | grep 'MU\.'`). Until then a second account must not exist: `SESHATLAS_MAX_USERS` defaults to 1.
3. M0-3: the layout and link targets of a per-entity or subject export depend on every account's entity names until MU.5.

## Not verified

- A real second account end to end (no second account can be created yet; MU.0b's harness and matrix do that).
- The `route access` field is declared and tested, not enforced: `admin` routes (`GET /api/backups`, `POST /api/backups/run`, `POST /api/mirror/export`, `POST /api/packs/import`, `PUT /api/mcp/enabled`) are
  reachable by every session until MU.1 adds the role check to the dispatcher.

## Questions for the owner (MU.0)

None. (The contract's defaults stand; the five instance-level routes above are declared `admin` as the contract section 3.1 says, and MU.3 decides what `PUT /api/mcp/enabled` becomes next to the personal switch.)

# MU Multi-user (MU.6 review)

Date: 2026-11-19. Slice MU.6b: the independent review of the whole milestone (commits `53012cb` to `5cb9f32`, MU.0 to MU.5), written by a reviewer who did not build it, against the threat table T1 to T18 of
`docs/ideas/multi-user.md` section 5.2 and the contract `docs/handoffs/mu-contracts.md`. Method: every claim in the nine MU status files was tried again with a real request through the harness (a second and third account, real
concurrency with `Promise.all`, planted cookies, crafted usernames, a captured debug log), and the cross-user matrix and its mutation proof were read for what they cannot reach. The new regression and guard tests are the
`mu6-*.test.ts` files named below; each fix has a test that fails without it (checked by putting the old code back in memory with the mutation config, no file edited). Severity is as at the top of this file.
**No HIGH is open and no MEDIUM is open.** Two MEDIUM were found and are fixed (MU6-1, MU6-2).

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| MU6-1 | MEDIUM | **A reset link was one request from an administrator's cookie.** `POST /api/people/:id/reset-link` needed no passphrase, while a role change and an administrator invitation do (T5). Whoever held an administrator's session (a stolen cookie, an unlocked laptop) could issue a link for any active account, open it, set a passphrase and read that person's journal: the one operation that crosses the "private even from the administrator" line was the one without step-up. Taking over another administrator this way also gave the thief a second administrator account. | **fixed**: the body takes `passphrase`, `stepUp` runs before anything is written (`people/routes.ts`, `packages/core/src/api/routes-people.ts`), the People dialog asks for it (`PersonDialog.svelte`). **Behaviour change** against contract 3.6 (see Q MU-13); `e2e/harness/mu.ts` `resetLink` and the two reset clicks of `e2e/tests/mu6-*.spec.ts` must send the passphrase | `people/mu6-privilege.test.ts` "a reset link asks for the administrator’s passphrase" (3 tests; fail without the fix: 201 where 403/401 is expected) |
| MU6-2 | MEDIUM | **"Download my data" built the whole zip in memory.** Measured with the same fflate calls: 256 MiB of photos cost +523 MiB of resident memory, 512 MiB (the cap) +1035 MiB, with only a per-account gate. The shipped Kubernetes manifest limits the container to 1 GiB (`deploy/kubernetes/statefulset.yaml:86`): one member near the cap, or two at once, takes the server down for everybody (T12, T13). | **fixed**: the response is a stream that adds one file per turn (`me/export.ts` `zipStream`); two downloads at once on the instance (`MAX_PARALLEL`), one per account; the slot is held until the last byte or until the reader leaves; the audit line is written then | `me/mu6-export-stream.test.ts`, `me/mu6-export.test.ts` "four accounts at once" (fail on the previous code, checked by writing HEAD's file back) |
| MU6-3 | LOW | A disabled account's calendar (ICS) link kept answering. The feed authenticates by a token in the URL, so the per-request status check never ran for it. | **fixed** (`llm/loops.ts` joins `users` and wants `status = 'active'`; the answer is the 404 of an unknown token) | `test/cross-user/mu6-attacks.test.ts` "a disabled account's calendar link ..." (200 instead of 404 without the fix) |
| MU6-4 | LOW | A reset (the T7 takeover) or a disable left `settings.ics_feed_id` in place: the person's old calendar link, and every copy of it, kept reading their check-in times and reading ids after "every session and token is revoked" (T6). | **fixed** (`people/revoke.ts` clears it, so a disable, a reset and `seshatctl users disable` all end it; the person makes a new link in Settings) | `people/mu6-privilege.test.ts` "ending an account’s access ends its calendar link too" (2 tests) |
| MU6-5 | LOW | An invitation or reset link outlived the authority of the administrator who made it: demote or disable an administrator and the links they had issued (72 h and 24 h) still created accounts, an administrator account among them, or took accounts over. | **fixed** (`auth/invites.ts` `openLink` wants the maker to be an active administrator at the moment of use). A dead invitation still reads "open" on the People screen, counts toward the ten-open cap and holds a `SESHATLAS_MAX_USERS` slot until it expires (72 h) or is withdrawn (withdrawing works) | `people/mu6-privilege.test.ts` "a link is only as good as its maker’s authority" (3 tests fail without it; a fourth is the control) |
| MU6-6 | LOW | A replayed OAuth authorization code was audited with no account, so no page showed the security event. | **fixed** (`oauth/store.ts`: the account of the grant the code names) | `oauth/mu6-oauth.test.ts` "a replayed authorization code is a security event of the account whose grant it was" |
| MU6-7 | LOW | An account purge racing a mirror export brought the deleted person's folder back (the export renders from the database first and swaps its tree in last; no later job removes the folder of an account that is gone) (T18). | **fixed** (the folder is removed inside the export queue) | `people/mu6-purge-race.test.ts` |
| MU6-8 | LOW | Removing a person whose username equals a top-level folder of the one-account mirror (`journal`, `entities`, `readings`, ...) deleted that folder of the OTHER account's mirror while the layout was still flat. The mirror is derived and is rewritten at the next run. | **fixed** (a person folder is removed only when the top of `mirror/` holds no `index.yaml`) | `mirror/mu6-usernames.test.ts` "a person named like a folder of the one-account mirror" |
| MU6-9 | LOW | `REDACT_PATHS` lacked `*.invite`, `*.reset_token` and `*.username` (contract 3.17). No log line held one: the whole life of an account was captured at debug level and scanned. The paths are the safety net for the next line someone writes (and `*.display_name`, `*.current` were added too). | **fixed** (`log.ts`) | `people/mu6-logs.test.ts` (the redaction test fails without the paths; the lifecycle scan passes before and after) |
| MU6-10 | LOW | `seshatctl users reset --passphrase-file` used the whole file as the passphrase although its help says "first line": a blank line after the passphrase set one nobody could type. | **fixed** | `packages/cli/src/users.test.ts` "reset takes the passphrase from a file" |
| MU6-11 | LOW | The cookie API's per-user soft bucket (600 a minute) and "2 concurrent heavy calls" of contract 3.16 were never built; only the login semaphore, the learners' bucket, the MCP caps and (new) the export gate exist. A member can still hold the single SQLite thread with heavy reads, and can make the server spend two Argon2 operations per request without limit through `POST /api/session/passphrase` with the right passphrase (a success clears the throttle). Measured: Argon2 never overlaps more than two at a time and a request that needs none is not queued behind it (`mu6-throttle.test.ts`), so it slows other people's logins, not the app. | **open**, not blocking (trusted people); owner question MU-14 | none (nothing to pin) |
| MU6-12 | INFO | **The throttle's existence oracle, measured (MU-11).** With 20 attempts at unknown names spent, a new name from a fresh address is a 429 when it does not exist and a 401 when it does: ten candidate names from ten addresses gave exactly the accounts that exist. From one address it is worthless (the address itself backs off after three), so the cost is one address per three candidates. The 429 of a known name and of an unknown name carry the same body and `Retry-After`. | accepted (usernames are not secrets among a few trusted people; MU-11) | `auth/mu6-throttle.test.ts` "what a sender learns once the global counter has tripped" (pins the leak; when someone removes the global counter the test says so) |
| MU6-13 | INFO | The lock-out of a known account (T4) also holds that account's step-up and passphrase change, because `stepUp` shares the key `acct:<id>`: three failed logins at "ada" from anywhere stop the administrator's role changes, administrator invites and removals for the back-off (1 s, then doubling to 15 min; the attacker needs one attempt per wait). The cookie is unaffected. Recovery: wait, or restart the server (the throttle is in memory). | accepted (extends MU-11) | `auth/mu6-throttle.test.ts` "the lock-out of a known account (T4) also holds its step-up, and never its cookie" |
| MU6-14 | INFO | T10: `readings_fts` is one table for every account. Every caller keeps rows, counts and snippets inside the account (below), but with `sort=relevance` the ORDER of an account's own rows follows `bm25()`, which weighs a word by its rarity in the whole table: another account's vocabulary can flip the order of mine (proved with two servers whose other corpus differs). | accepted (as the plan says; a hosted service needs one index per account or time ordering) | `search/mu6-fts-scope.test.ts` (rows, and a last test that pins the order signal) |
| MU6-15 | INFO | T14: a photo upload of bytes another account holds answers like a new one, with the same status, keys and time. One residual: the first `GET /api/attachments/:id/thumb` of a photo is faster when another account that holds the same bytes already opened it (the thumbnail file is shared by hash): "someone holds this exact photo and has looked at it", by timing only. | accepted | `attachments/mu6-dedup.test.ts` |
| MU6-16 | INFO | Device storage (T15). A first sign-in on a browser that has no `last-user` record inherits the un-namespaced keys of whoever used it before MU.3 and clears no cache; and if Cache Storage survives while `localStorage` does not, the first OFFLINE request could be answered from the previous person's copy. The first needs a shared browser profile (`last-user` is kept per browser, not per account), a first account that has not opened the app in that browser since the upgrade, and the second account signing in there first (an invitation accepted on the first person's laptop, say). Damage: the first person's old drafts and cached pages shown to the second, on a browser they already share. | accepted for the one-time upgrade (question MU-19); read and unit-tested, never run in a real browser | `apps/web/src/lib/{storage,offline,sw-shared}.test.ts` |
| MU6-17 | INFO | Small accepted edges, each read in code: a request already past the dispatcher when its administrator is demoted finishes once (the window is one Argon2 verify; MU6-5 makes its link useless); five concurrent presentations of one valid invitation get one 201 and 404 or 429 for the rest (the per-token throttle lets three through at once); `exchangeCode` has no status check (the grant is revoked, so the code dies); the 20 pending anonymous registrations and the compute slots are shared by every account; `POST /api/readings` with a placement id that exists answers 422 `PLACEMENT_ID_TAKEN` (an existence oracle for a 74-bit id); an administrator's own trail keeps the opaque id of an account it acted on after the purge; a person folder named `index.yaml` confuses the layout detection; an upload racing the person's own purge can leave one photo file with no row; `docker-compose.yml` and the Kubernetes manifest do not forward `SESHATLAS_MAX_USERS` (in the patch below). | accepted | `mu6-attacks.test.ts`, `mu6-accounts.test.ts`, `mu6-oauth.test.ts`, `mu6-purge-completeness.test.ts`, `mu6-usernames.test.ts` |

## Threat by threat (T1 to T18)

| T | Verdict | Evidence |
| --- | --- | --- |
| T1 IDOR across users | holds | The matrix covers every one of the 161 routes, 16 MCP tools, 4 resource templates, the prompts and 7 OAuth scenarios. Not reachable by it and attacked by hand in `test/cross-user/mu6-attacks.test.ts`: body-carried placement ids, bundle-preview template and interpretation ids, `GET /api/pending?client_id=`, purges with the RIGHT confirmation (the matrix can send only a wrong one inside its savepoint), report creation, the consent-text counter, and the feeds. Child tables with no `user_id` (placements, revisions, interpretations, predictions, follow-ups, entity stories and links, `rectification_case_revisions`, `context_snapshots`, attachments) are reached only through an owner-checked parent and each is covered by a mutation. The mutation proof is 16 mutations (12 + 4 added; all 16 caught on the final tree); 17 more were run by hand and all were caught except `tagCounts`, an equivalent mutant today (no route writes a tag colour). Not mutated: the stats-only statements, MCP tools other than `get_reading` and `get_entity` (attacked by the matrix), the prompt and overlay stores, `personalNames`. |
| T2 registration abuse | holds | 256-bit tokens (43 base64url characters), SHA-256 at rest, 72 h and 24 h on the harness clock to the millisecond, single use under a race (five browsers, one account; the claim is a conditional UPDATE whose row count is read; two invitations for one username: one account, the loser's invitation survives), at most 10 open, accounts plus open invitations never above `SESHATLAS_MAX_USERS` on every path (`people/mu6-max-users.test.ts`: invite, enable, CLI enable, `import --as`, reset link, accept). `auth/mu6-accounts.test.ts`. |
| T3 username enumeration | holds, one pinned oracle | A login for an unknown name, a known name, a disabled account and another account's passphrase gives the same status, body and header set; the invitation checks the username only after a good token; a member gets 403 `ADMIN_ONLY` for `GET /api/people` and for reset links of known and unknown ids alike. **Timing** (`auth/mu6-timing.test.ts`): medians of 15 interleaved attempts at the default Argon2 cost, ratio unknown over known inside 0.5 to 2.0, the dummy verify counted on every unknown sample, a control that must fail when the costs differ, and a check that `DUMMY_HASH` has the parameters of `DEFAULT_ARGON_COST`. Oracle after the global counter trips: MU6-12. |
| T4 login lock-out | holds | Fifty parallel logins at one account from one address: three verifies, 47 are 429 before Argon2; fifty unknown names from fifty addresses: 20 verifies; Argon2 never overlaps more than two; a known account is never slowed by the global counter and a valid cookie is never throttled. The step-up caveat is MU6-13. |
| T5 privilege | holds after MU6-1 | Every `access: 'admin'` route answers 403 `ADMIN_ONLY` to a member before the body is read, the list derived from the route table (`auth/roles.test.ts`; 14 routes). `GET /api/people`, `/invites` and the `PATCH` answer pin their exact key sets (`people/mu6-privilege.test.ts`) and hold none of a member's content. Step-up cannot be skipped by a missing field, an empty field, another account's passphrase or a stale one; a status, a quota or the same role needs none and changes no role. Two administrators demoting or disabling each other at once, and three racing to leave: one is always left. A demoted administrator is a member on the next request with the same cookie. |
| T6 session fixation or survival | holds | A planted session cookie is never adopted at login, setup, invitation accept, reset accept or passphrase change (a new random cookie, the planted hash is in no row); logging in as someone else ends the session the browser held; a passphrase change ends every other session. A disabled or deleted account's cookie is a 401 on the next request (`auth/login-accounts.test.ts`); a reset and a disable revoke sessions, tokens, grants and (MU6-4) the calendar link. |
| T7 admin takeover through reset | holds as designed | The member is signed out everywhere and the old passphrase is dead; the audit shows `account.reset_issued` and `account.reset` with the administrator's id to the member; there is no route that deletes an audit line; whoever holds the account can dismiss the banner but not the lines; the administrator who opens the link reads the journal (said plainly in the dialog, DEPLOY.md and the test). Without opening it the administrator reads nothing. Since MU6-1 it needs the passphrase. |
| T8 foreign OAuth client reuse | holds | Two accounts approving one pending app at once (three rounds): one 200 and one 409 `APP_FOREIGN_USER`; the winner owns the client; the loser has no grant, code or audit row and its request stays open (the whole approval is one transaction and the client UPDATE carries `user_id IS NULL OR user_id = me`). `oauth/mu6-oauth.test.ts`. |
| T9 consent confusion | holds | The consent view has no account key; an app named "Signed in as Ada (ada)" stays plain app text (names are cleaned to one line without bidi controls); the banner comes from `session.user`; a non-holder cannot release a request. A token issued before the personal switch went off, and its refresh, are refused at `/mcp` and work again when it is back on. |
| T10 shared FTS | holds, one signal | Every caller (readings list both sorts and page 2, entities list, bundle history, MCP `search_readings`) keeps rows inside the account; stats and suggestions use no FTS. MU6-14. |
| T11 mirror and backup leakage | holds | Per-user folders are 0700; the layout migration leaves no file at the top; backups are 0600 in a 0700 directory and no route returns an archive (`GET /api/backups` lists names and is admin-only). Usernames can never be `.` or `..` (3 to 32 of `a-z0-9._-` after NFKC and lower case; `%2E` is not in the alphabet, so the escape is one to one; an id folder has 36 characters and a username at most 32): `mirror/mu6-usernames.test.ts`, 40 hostile display names, fullwidth and Kelvin forms, a case twin (`ADA` is `ada`). MU6-7, MU6-8. |
| T12 storage exhaustion | holds after MU6-2 | Quota, the 1 GiB free-disk guard, the 512 MiB cap and two downloads at once; zip entry names from hostile names never hold `..`, an absolute path or a segment over 255 bytes; `content-disposition` is a constant. |
| T13 fairness | holds, one open item | MU6-11. |
| T14 dedup side channel | holds, one timing residual | MU6-15. |
| T15 shared browser | read, not run | MU6-16; an account change clears drafts and both caches before the first request (`enterAccount` awaited by `session.adopt`, capped at 2 s); `/api/people`, `/api/me/*`, `/api/instance-settings`, `/api/backups` and `/api/mcp/status` are never cached. |
| T16 pack content | holds | Import is admin only; the replace guard counts the readings of every account (trashed ones too); identical content is `PACK_ALREADY_INSTALLED`; zip traversal is refused; SVG is not a served image type. Image sanitising was not tested. |
| T17 log hygiene | holds | A debug-level capture of setup, invitation, accept, three kinds of login, passphrase change, reset, download, the mirror job, disable and purge holds the user id and none of: a username, a display name, an invitation or reset token, a passphrase, a canary, a cookie or CSRF value (`people/mu6-logs.test.ts`); audit details of every `account.*` and `invite.*` line are ids, codes and counts only, checked value by value (`people/mu6-privilege.test.ts`). MU6-9. |
| T18 deleted user lingers | holds | `account/mu6-purge-completeness.test.ts` reads all 40 table objects of `db/schema.ts` (`getTableConfig`), classifies each by a `user_id` column, a foreign-key chain into a classified table or a named exception, and FAILS naming any table it cannot classify, so a new table forces a decision; it snapshots the account's row keys in every table before the purge, runs the real `purgeAccount` outside any savepoint, fails naming each table that still holds a key or a canary (search shadow tables included), and checks the other account and the instance are unchanged. Mutation-proved by dropping the tombstone, invitation, snapshot or entity-index delete. |

## One person, `SESHATLAS_MAX_USERS` 1 and 10 (contract 3.15)

With the default 1 nothing new is visible: no People section, no username field, no Account section (`people/mu6-one-person.test.ts`). With 10 the same one-account instance answers every id-free `GET` route identically (about 40 routes, ids and instants normalised);
the only difference in the API is `max_users` in `GET /api/people` and that an invitation is accepted instead of refused. Visible in the web, for the administrator only: a **People** section in Settings (`PeopleLink.svelte`) and an **Account** section (`AccountSection.svelte`: Download my data, and Delete my account, which a sole administrator
always meets as `LAST_ADMIN`). The login screen, the first-run screen, the session, the mirror layout (flat while one account), backups, quota, MCP and exports do not change. The ready patch and the e2e specs that pin the default are in `docs/handoffs/mu-6b-status.md`.

## Verified OK (tried and failed to break)

- **Races, with real concurrency** (`auth/mu6-accounts.test.ts`; the single-use and last-administrator ones were proved to bite by loosening `claimLink` and `assertNotLastAdmin` in memory): one invitation presented five times at once, one reset link three times, two invitations for one username, two setups, two administrators demoting or disabling each other, three leaving at once.
- **Argon2 gate.** Two operations at most at a time, counted through a wrapper on `hash` and `verify`; the throttle attempt is taken before the wait on the semaphore, so a burst cannot queue more than the free failures.
- **Step-up and roles.** Roles are read per request (`readSession` in `auth/session.ts`); the dispatcher enforces `admin` once, after the session and before CSRF and the body (`http/dispatch.ts:71-74`); `seshatctl` is operator-only (it opens the data directory, no route runs it).
- **OAuth and MCP.** The pending-request claim and `release`, the two-level switch, the bearer and refresh of a disabled account, the per-account cap, `/.well-known` and the token endpoints (static metadata, no account field).
- **M9 interplay.** Reports, consent texts, the retention job (one loop per active account, one failure does not stop the others), the subject export of A's client requested by B (the 404 of an unknown id), client contact encryption (one instance key; ciphertext not bound to the owner, M9-17 stays open, and no route returns another account's row). **M9-14**: the multi-user part is settled by MU.3's cache clearing; what remains is the old same-person question and the recommendation stays: keep the offline person page.

## Residual risks

1. The operator can read every file, every backup and the database (said in the People screen and in DEPLOY.md). A reset link lets an administrator become any account. Neither is a bug.
2. MU6-11: no per-account limit on the cookie API.
3. The throttle, the login queue and the export slots are in memory: a restart resets them.
4. A journal's search ranking carries a faint signal of the other accounts' vocabulary (MU6-14).

## Not verified

- A real browser: the service worker, the cache clearing at an account change, the Cache Storage versus `localStorage` gap, the banner rendering, 390 px. Firefox and WebKit were never run.
- The download stream through the real Node server (`@hono/node-server` cancels the reader when the socket closes: read, not run) and the Kubernetes memory limit itself (the numbers come from a script with the same fflate calls); a very slow reader keeps one of the two download slots until its socket closes.
- A true multi-process race (a `seshatctl` command beside the server) on the conditional UPDATEs: one process was proved, the second is read.
- bm25 timing at scale (only the order signal is proved); Windows reserved file names as usernames (the server targets Linux and macOS); pack image sanitising; e2e (MU.6a's).
- The two e2e specs of MU.6a that click "Create the link" for a reset, and `e2e/harness/mu.ts` `resetLink`, were written before MU6-1 and must send the administrator's passphrase.

## Questions for the owner (MU.6)

Numbered for `docs/OPEN-QUESTIONS.md`: MU-13 to MU-19 in `docs/handoffs/mu-6b-status.md`.

# ET Entity transfer (ET.4 review of the server half)

Date: 2026-11-24. Slice ET.4: an independent adversarial review of the server half of the entity transfer (commits `45acde2` to `259e209`, ET.1 and ET.2), by a reviewer who did not build it. Method: real requests through the test harness with a second account, crafted zips, and CPU and memory probes. The probes are scratch notes and are not in the repo; the numbers below are quoted from them and were measured on the code BEFORE the fixes. The fixes are in `0983d85`, `2133f97` and `9378b36` (the web copy follows in `23445d2`); each has a test. Severity is as at the top of this file, with one caveat: **only the rating of ET4-1 (HIGH) was handed on with the findings. The other seven were rated in this write-up from their impact, because the reviewer's own ratings were not kept.** The web half (the dialogs) was not part of this review.
**No HIGH is open and no MEDIUM is open.** One HIGH and five MEDIUM were found and are fixed.

## Findings

| ID | Sev | Title | Status | Proof |
| --- | --- | --- | --- | --- |
| ET4-1 | HIGH | **A crafted zip could hold the server for everybody.** The importer inflated and parsed a hostile file with the event loop. The text cap was 4 MiB per file with no total, and the only limit on concurrency was one import per account. Measured: a 7 MiB zip of four text files of 3.4 MiB held the event loop for 2.5 s and added 681 MiB of resident memory; sixteen such files (a 27 MiB zip) held it for 10.9 s. A file of unclosed `<!-- ... -->` markers sent the format's regular expression scanning to the end of the file for each opener (minutes of CPU). A `cast` nested 700 levels was ACCEPTED by the import, and the next export of that entry then failed with a 500 (stack depth). With ten accounts, ten of these could run at once. | **fixed**: one import at a time on the whole instance, taken by the dispatcher after the session and CSRF checks and BEFORE the body is buffered (a second one is 409 `IMPORT_BUSY` at once; a dry run takes the slot); sizes are the zip's declared ones and are checked before anything is inflated (1 MiB per text file, 16 MiB for all text, 16 MiB per photo, a ratio cap over 1 MiB, the whole zip against its own size); files are parsed one at a time with a turn for the event loop between them; markers are checked for balance in one linear pass before the format scans; nesting of at most 32 levels in front matter, cast and blocks; the export refuses a zip the importer would refuse | `import.test.ts` "one import at a time on the instance" (the slot held by hand: either of two accounts gets 409, a body declared at 400 MiB gets the busy answer, not 413, the slot is freed after a refused file, an oversized body, a bad form and a failed commit); `zip-read.test.ts` "refuses by the declared sizes before inflating", "refuses a marker block that is never closed", "refuses a value nested deeper than 32 levels"; `import-hardening.test.ts` "gives the event loop a turn between files" and "refuses a cast nested 300 levels down". Two real uploads racing were NOT run |
| ET4-2 | MEDIUM | **A placeholder did not hide a name in a prediction's relative horizon.** `horizon.relative` ("after Alex returns", up to 100 characters) was a field the scrub did not walk, so a name the person had replaced with a placeholder still travelled in a prediction. The entity purge had the same gap. | **fixed**: `scrubHorizon` joins the shared walkers in `entities/scrub.ts` and both the export and the purge use it. Also a safety net: a last pass over every finished text file counts any known name it still finds, in a field nobody listed, into `x-seshatlas-scrub-skipped`. It COUNTS and does not remove: the file still holds the name, and the dialog says "check the file before you send it" | `export.test.ts` leak test (the fixture holds the name in a horizon) and "checks the finished text for a name nobody listed" (a name in an unlisted `cast` field stays in the file and is counted); `purge.test.ts` (horizon) |
| ET4-3 | MEDIUM | **A file could plant interpretation text as accepted (P10).** The plan carried an interpretation's status as written (contract 4.5). A crafted file marking model text `accepted` would put on every read surface, the MCP tools included, words no person in this account had accepted. | **fixed**: every interpretation whose author type is not `human` arrives `pending`, whatever status, channel or date the file gives it; the report counts them and how many were changed (`AGENT_TEXT_PENDING`). **Residual:** the author type is read from the file. A file that says an interpretation was written by a person is believed, and it keeps the status it claims, `accepted` included. The app cannot tell. See Residual risks | `import-hardening.test.ts` "P10: a text an agent wrote arrives pending"; `import.test.ts` "P10: what an agent left pending is pending in the new account" |
| ET4-4 | MEDIUM | **A refusal of LLM export failed open.** Consent was reset to `null` for every entry. For an entry that is not a client `null` means "not required", which allows export. A person who had refused arrived as a person who could be sent to a model. | **fixed**: a refusal is kept as the current consent (also found from the history when the current consent is missing, and kept when a client is dropped for want of Professional); only a grant is reset. This narrows the owner's answer of 2026-11-23 ("reset") and the owner has not been asked: ADR-0117 decision 9, OPEN-QUESTIONS ET-4. A merge never changes consent | `import-hardening.test.ts` "a refusal of consent" (3 tests, incl. "a merge never changes the target's consent") |
| ET4-5 | MEDIUM | **Exporting a person who is only mentioned could carry a client's whole session.** The related set took every live reading that names the entry as querent, reader or mentioned, client sessions included. A practitioner exporting someone who appears in a client's session would send that session: the fee, the booking reference, what the client was told, and the client's name or stand-in. | **fixed**: a reading of kind `session` never travels. The export leaves it out and counts it (`sessions_excluded` on `related`, shown in the dialog); the import skips any it finds and counts them (`SESSIONS_NOT_IMPORTED`). Nobody is pulled in through a session either | `export.test.ts` "leaves client sessions behind, counts them, and pulls nobody in through them" and the leak test (a client who appears only in a session is absent); `import-hardening.test.ts` "client sessions never travel" |
| ET4-6 | MEDIUM | **Photos were copied, not decoded.** A photo was checked against the hash its record gave and then stored as is; its type, size, dimensions and `exif_stripped` were believed. A file could bring GPS data inside a photo whose record says it is stripped, bytes that are not an image under an image row, or an image built to break the thumbnailer. | **fixed**: every photo goes through the upload pipeline (sniff, decode under the pixel cap, WebP, metadata stripped) and the row takes its hash, size, type, dimensions and `exif_stripped` from the OUTPUT. A photo that cannot be decoded is left out and counted (`PHOTO_SKIPPED`); its reading still arrives. Cost: lossy, new hashes (ET-7). The upload route and the importer now share `attachments/image.ts` | `zip-read.test.ts` "drops the metadata a record says is stripped: GPS data in the file is gone from the output", "believes nothing a record says about a photo"; `import-hardening.test.ts` "photos" |
| ET4-7 | LOW | **A failed commit could delete another account's photo file, and the commit's timing told who holds a photo.** (a) When the transaction failed, the importer removed every file it had written, without asking whether a row of any account used it by then, so an upload that claimed the same content-addressed file in that window lost its photo. (b) The importer skipped the write for a file that already existed, so how long the import took said whether someone already held those bytes (the T14 side channel of MU6-15, now through a second door). | **fixed**: (a) the cleanup is `removeUnreferencedFiles`, under the file lock, only for files this import created and only where no row of any account uses them; the copy and the rows are written under the same per-file locks. (b) the file is always written, as an upload does | `import-hardening.test.ts` "a failed commit removes the file it created, unless a row of any account uses it by then" and "writes a file that is already there too, as an upload does" |
| ET4-8 | INFO | **The commit's answer shows whether an id was kept.** `committed.root_id` is the id the exported entry became. If it differs from the id in the zip, the id was not kept: another account of the instance holds it, or it was purged here (that case is warned in the dry run), or the person chose a new id. The same is visible in every created id of the journal, so `root_id` is only the most direct place. The dry run never says (its report holds no final id), and the report never lists whether an id was kept. | accepted: it works only for an id the person already has (it is in their own zip), it needs a commit, and the web needs `root_id` to open the entry. No other account's row is read or changed; the answer for a foreign id and a free id is the same until the commit. The comment at `commit.ts:343` says `root_id` is "the one place" the signal exists; that overstates it (the created ids are the other place) | `import-xuser.test.ts` "a file that carries an id of A's gets the same answer as one with a free id, and a dry run is no oracle" |

## Threat by threat

| Threat | Verdict | Evidence |
| --- | --- | --- |
| A hostile zip (bombs, names, structure) | holds after ET4-1 | The structural checks of the pack reader (CRC-32, declared sizes, overlaps, no encryption, no Zip64, no symlinks, the ratio cap, duplicates) run first, now through one generic reader with the transfer's own names: exactly `transfer.yaml`, `entities/<uuid>.md`, `readings/<uuid>.md`, `attachments/<2 hex>/<64 hex>.<ext>`; any other name, case or a backslash or dot segment refuses the whole file with a generic message that never echoes the path. The manifest must list exactly the files present. `zip-read.test.ts` |
| Another account's rows | holds | A reading id, a child id, a story id and a consent-record id held by another account are never overwritten or attached to (a reading with one foreign child id gets new ids for the whole subtree); `merge into` another account's entry answers like an unknown id; `prefer: theirs` with another entry's story id adds a story and leaves the other alone; a file two accounts hold survives the purge of one. `import-xuser.test.ts`. The three routes have recipes in the cross-user matrix. `mutation:user-scope`: 16 of 16 caught on the final tree (01:54, after `9378b36`). All 16 are the MU-era mutations; none mutates transfer code, so that run shows the old checks are intact, not that the new ones are mutation-proved. The ET proof is the recipes and `import-xuser.test.ts` |
| What a placeholder hides | holds for known names only | `export.test.ts` leak test: no byte of the unzipped zip holds the placeholder's name, alias, pseudonym or id, and the control (same fixture, entry brought along) holds all four. A different spelling, a nickname that is not an alias, a name inside a photo, a detail that points to someone, and a term shared with another entry are not hidden; the shared ones are counted in the header. ET-8 for the purge's own gaps |
| P7: never reachable by an app | holds | Access `own`; there is no MCP tool, resource or prompt for it and `seshatctl` has no command (grep of `packages/mcp`, `packages/cli`). Read, and unit-tested through the matrix |
| P10 | holds, one residual | ET4-3 |
| Client data | holds | A client's contact stays `enc:v1:` ciphertext in the file; it is stored here only when this instance's `SESHATLAS_FIELD_KEY` opens it (else the contact alone is dropped), never stored undecryptable and never written in plain; with Professional off a client arrives as an ordinary private entry; a merge never makes an entry a client; sessions do not travel (ET4-5). `import-merge.test.ts` |
| Logs and audit | holds | The import and export audit rows hold counts and the zip's SHA-256, nothing else; the log line holds counts; an issue carries a code and numbers; an error names a file by its id. `export.test.ts` "records the export by counts and the hash only", `import.test.ts` "a record of the import: counts only" |
| A hostile stub or entry | holds | A placeholder file is read as a type and a name; whatever else it holds is never read. Names that equal a pseudonym of this account block until renamed. `import-merge.test.ts` |

## Verified OK (tried and failed to break)

- **The dry run writes nothing:** no row, no search entry, no file, no counter, no audit line (`import.test.ts`). The commit runs the plan again on the same bytes and refuses a plan the account outran (a target trashed, an id taken) with the check-again answer; a failed transaction leaves no row and no file this import made.
- **Importing a file into the account it came from** changes nothing but the audit line (`import.test.ts`).
- **A purge is not undone by a file:** a reading or an entry purged here is "already here" or created again under a new id with a warning, never restored (`import.test.ts`, `import-merge.test.ts`).
- **Merge rules:** a placeholder stub contributes the mapping and no name or alias; pseudonyms are never taken as names or aliases; stories are matched only among the target's own; a client flag never arrives through a merge (`merge.test.ts`, `import-merge.test.ts`).
- **The export's own scope:** another account's entry is the same 422 as an unknown id on both export routes, and no entry of another account enters an export (`export.test.ts` "cross-user").
- **The service worker** never keeps `GET .../transfer/related` (it names who is connected to a person and flags clients).

## Residual risks

1. **The author type is believed (ET4-3).** A crafted file can label model text `human`; it then arrives with the status the file gives it, `accepted` included. This needs the person to import a file they should not trust. A fix would be to make every imported interpretation `pending` and let the person re-accept, which costs the person's own accepted text on a legitimate move. Not built; OPEN-QUESTIONS ET-3.
2. **A placeholder is not anonymisation.** Said in the dialog and in the how-to.
3. **The residual existence signal (ET4-8).**
4. **Memory.** An upload up to 64 MiB (the files inside up to 128 MiB) is buffered, copied by the form parser, copied again by `arrayBuffer()`, and then its entries are inflated. The peak is several times the file and was never measured on the final code (unverified). The shipped Kubernetes manifest limits the container to 1 GiB. One import at a time bounds it to one such peak.
5. **The slot is in memory**, like the throttle: a restart frees it. It is per process; a second process on the same data folder has its own.
6. **The transfer file is not encrypted** (the dialog says so). Whoever holds it can read it. A client's contact in it is ciphertext only under the key of the instance that made it.

## Not verified

- A real move between two instances, with two different field keys, in a browser. The tests run both ends in one process.
- Two real uploads racing (the slot was held by hand).
- A hostile image beyond what the upload pipeline already refuses (a decompression bomb under the pixel cap, a library fault). The importer uses the upload's pipeline; image sanitising was not tested here either (as in T16 of MU.6).
- YAML alias expansion beyond the YAML library's own default limit.
- The web half of ET.3, WebKit and Firefox, a screen reader, a real phone.
- `corepack pnpm check` on the final tree: result pending (orchestrator). At the last finished run one timing bound in `zip-read.test.ts` failed, and the bound was changed afterwards.

## Questions for the owner (ET)

Numbered for `docs/OPEN-QUESTIONS.md`: ET-1 to ET-11. The ones this review adds: ET-3 (agent text arrives pending), ET-4 (a refusal is kept), ET-5 (client sessions do not travel), ET-8 (the purge's four gaps).

# MM.4b Fixed-star file (the bundled `sefstars.txt` and the Swiss star function)

Written 2026-11-26 by the build of the fixed stars (ADR-0124). Scope: the one new input that reaches a native library, the star file, and the star-name strings of the pack.

## Findings

- **MM4b-1 The C library crashes the process on a malformed star file.** `fixstar2_ut` of the Swiss Ephemeris (via `sweph` 2.10.3-8) ends the process with SIGSEGV when the star file holds a non-empty, non-comment line without a comma (a line of only whitespace counts), or a comment line (`#`) longer than about 255 bytes. Found while building the star function (read as a test result, not from the library's documentation). A star file in `<data dir>/ephemeris/` is the owner's own file, but it is still a file the library parses. **Handled:** `starFileShapeOk` (`apps/server/src/ephemeris/files.ts`) refuses such a file in the scan (the file is `rejected` with the reason `unreadable`, and the whole owner folder is then ignored, as for any rejected data file) and again inside the backend before the first call; a warm-up call at boot makes the library read the table once, so an edit of the file after boot cannot reach the parser (a test pins both). The bundled file is hash-checked (`SHA256SUMS`, `bundled.test.ts`).
- **MM4b-2 A star name reaches a native library.** The pack's `Name,nomenclature` strings are passed to `fixstar2_ut`. **Handled:** the pack loader refuses (`CHART_DATA_INVALID`) a string that is not a letter, then up to 31 letters, digits or spaces, a comma and 2 to 8 letters or digits; the backend applies the same pattern again; at most 64 rows (SPEC 12.8). A hostile user pack cannot pass a path, an option or a control character.
- **MM4b-3 Availability by presence.** The library answers a few stars (Spica) from built-in records without the file. The backend therefore decides by the file, not by the answer, so a chart cannot show a partial star list that depends on which stars the library happens to carry.

## Verified OK (tried and failed to break)

- The file path is never in the status or in a payload (`star_file` names the source, `bundled` or `data_folder`, and the status).
- With `fixed_stars` off, nothing in the payload, the Markdown or the cache key changes (the byte-identity tests of MM.4b pass unchanged).
- The block reads no place: the star rows are the chart's longitudes against fixed catalogue positions, so the place gate has nothing to withhold; the chart gate applies as to the rest of the chart.

## Residual risks

1. A star file that passes the shape check but is wrong in a number (a wrong position) is believed. The bundled file is hash-pinned; an owner's own file is the owner's responsibility, like an owner's `.se1` file.
2. The SIMBAD acknowledgement and the open question whether the star data is derived from a share-alike database (ADR-0124, Licence) is a licence reading, not a security finding; it stays an open owner point.
3. A rejected owner `sefstars.txt` drops the owner's whole `ephemeris/` folder, `.se1` files included (the existing rule for any rejected file): the bundled set keeps working, the Settings page says so.

## Not verified

- The library under a file that is malformed in a way not listed above (the two crash shapes were found by trying, not by reading the C source).
- Sidereal `fixstar2_ut` (the block is `unsupported` in a sidereal zodiac and never calls it).

# Review T4-R2: the input rule and credentials (H4)

Reviewer R2 (Opus 5.5), 2026-12-11, branch `m11-t4` at `d1d51fae`, committed state only. Proofs ran in a throwaway test
(`apps/server/src/zz-r2-probe.test.ts`, deleted), one worker, on SQLite (`--project server`) and on PostgreSQL 19 (the shared
container, `vitest.pg.config.ts`, prefix `m11r2_`; none left, checked in `pg_database`).

Counts: blocker 0, should-fix 2, nit 4.

## Blocker
None. No credential or identifier is cleaned on one path and kept on another, and nothing reaches a log.

## Should-fix
**S1. A list cursor that decodes to a NUL is a 500 on PostgreSQL (new; not in H4's list).** The rule cleans the query string, but
a cursor is base64url: the NUL only exists after the handler decodes it, and the decoded id is bound in the keyset comparison.
- Input: take a real `next_cursor` of `GET /api/readings?limit=1`, decode it, set `k[1]` to `k[1] + "\u0000"`, re-encode, send it
  back. Also `GET /api/open-loops?cursor=` + base64url(`5|a\0b`).
- Wrong result: PostgreSQL 500 INTERNAL for both, each with an error-level log line (`DbError PostgreSQL error 22021`); SQLite 200.
- How: ran on both backends.
- Unsealed decoders at HEAD: `readings/list.ts:51` (bound at 218-219), `entities/list.ts:28`, `llm/loops.ts:49`,
  `mcp/queue.ts:94` (used by `GET /api/pending` at :129 and at :245), `professional/client-audit.ts:127`, `rectify/store.ts:361`.
  Ran the first and third; the other four are reasoned (same shape: a string from the cursor reaches a bound value). The MCP
  `search_readings` cursor is AES-GCM sealed (`mcp/cursor.ts`, opened at `tools-readings.ts:118`) and is not affected.
- Not a blocker: ADR-0156 decision 3 ("PostgreSQL's [answer] from a 500 to the same") speaks of query values, and this NUL is
  inside base64, so the claim is not literally false; but the rule's intent ("never a 500 for what a client sends") is not met.
- Fix: in each decoder, refuse a decoded string that holds U+0000 with the existing 400 ("The cursor does not belong to this
  query"), not clean it: a cursor is made by the server, so a NUL means it was edited, and stripping it would page from another key.

**S2. The entity-transfer import still writes NUL on SQLite and is a 500 on PostgreSQL** (`entities/transfer/zip-read.ts:129`,
`:141`; listed by H4 as not done, kept as should-fix because it is a person's `/api` action that answers 500).
- Input: `POST /api/entity-transfer/import` (commit, `dry_run=false`) of a transfer zip whose entity has `summary: "a\0b\ud800c"`
  and one story with the same text (YAML escapes, built with `transferZip`).
- Wrong result: PostgreSQL 500 INTERNAL, nothing written (22021 in `writeEntities`). SQLite 200 and the rows hold
  `a\u0000b�c` in `entities.summary` and `entity_stories.text` (the driver repaired the surrogate, not the NUL). A story tag
  `t\ud800x` is stored as the escape `["t\ud800x"]` in the JSON column on SQLite (PostgreSQL's codec gives `["t�x"]`).
- So a new SQLite diary still collects rows that the move tool refuses, which ADR-0156's Context ("a new diary never holds a value
  that PostgreSQL's `text` or `jsonb` refuses", line 16) says cannot happen; the limit is only stated further down (line 98).
- How: ran on both backends.
- Fix: H4's two lines (`wellFormed(utf8.decode(bytes))` in `text`, `schema.safeParse(wellFormedDeep(raw))` in `parse`); until
  then, qualify line 16 of the ADR.

## Nit
**N1. MCP resource address with `%00` differs by backend** (`packages/mcp/src/resources.ts:49`; listed by H4 with the fix).
`resources/read` of `seshatlas://entities/<id>%00` and `seshatlas://readings/<id>%00`: SQLite answers "Entity not found." /
"Reading not found."; PostgreSQL answers "Something went wrong on the server." and logs an error-level `DbError 22021` per call,
which any token holder can trigger. Decks and spreads answer "Pack item not found." on both. Ran on both. Fix: H4's `wellFormed(...)`.

**N2. H4's note on the transfer `options` is half right** (`t4-H4.md` "NOT done" item 2). `PlaceholderName`
(`core/domain/transfer.ts:50-56`) refuses `\p{Cc}` only, so a NUL is a 422 (not dropped, unlike everywhere else) and a lone
surrogate passes: in a `text` column the drivers turn it into U+FFFD; where the name is copied into a JSON column on SQLite it
stays an escape. Reasoned only. Fix: `wellFormed` the `options` text before `JSON.parse` in `transfer-import.ts:172`.

**N3. The credential drift test and `keep` only see top-level fields** (`http/clean-input.test.ts:239-245`,
`core/search/well-formed.ts:26-27`). `fieldNames` does not descend into nested objects, `.optional()` or intersections, and
`SECRETISH` misses `pin|otp|pwd|phrase`. Every credential is top-level today (checked), so nothing is wrong now; a future nested
step-up field (`{ step_up: { passphrase } }`) would be cleaned silently and the test would stay green. Fix: recurse in
`fieldNames` and fail on a nested secret-looking name.

**N4. The walk runs before any throttle on public routes.** One object with 150,000 keys that each hold `\u0000` (2.59 MB,
just over the 2 MiB limit) costs 78 ms of synchronous walk, so about 60 ms at the limit, on `/api/login`, `/api/setup`,
`/api/invites/accept`, `/api/reset/accept` before the handler's throttle. Honest 2.3 MB body: 4 ms in `readJson` (prefilter only);
the same with one escape: 11 ms; 100,000-deep array: 15 ms, no overflow. Ran on SQLite (backend-independent). Acceptable; noted.

## Checked and sound
- Every passphrase set or check site (`git grep` of `hashPassphrase|verifyPassphrase|stepUp`: setup, login, session/passphrase,
  invite accept, reset accept, invites/PATCH/reset-link/DELETE of people, `DELETE /api/me`) is one of the 10 routes of
  `CREDENTIAL_FIELDS`, with the right field names; the CLI sets it uncleaned too. Ran on both backends: setup with a NUL passphrase,
  then login with the same input 200 and without the NUL 401; invite accept with a lone-surrogate passphrase, login 200 (also with
  U+FFFD typed instead: same UTF-8 bytes); `DELETE /api/me` step-up with that passphrase and `confirm: "zo\0e"` 200.
- Usernames cannot hold a NUL or a surrogate (`foldUsername` then `^[a-z0-9._-]{3,32}$`), so cleaning them cannot lock anyone out.
  Ran: invite accept with `ad\0a` while `ada` exists is 409 USERNAME_TAKEN on both; login as `zo\0e` is login as `zoe` (needs
  zoe's passphrase, so no impersonation).
- OAuth: client ids are server-made, redirect URIs printable ASCII at register; `client_id`, `redirect_uri`, `resource`, `scope`
  are cleaned the same at authorize and token; `client_secret`, `code`, `code_verifier`, `refresh_token`, `token` and the Basic
  password are exempt and only hashed or compared. Setup code, invite, reset and feed tokens are server-made and exempt. Read.
- `credentialFields` matches the same method and pathname as the dispatcher (`requestFacts` uses `new URL(c.req.url)`).
- No handler reads the raw URL or query (grep); the settings route's `rawBody` is the same cleaned object.
- Body readers outside `readJson`/`readMultipart`/`/mcp`/OAuth forms (grep of `.arrayBuffer()|readLimited(`): attachments (image
  re-encoded), packs, diagrams, glyphs, transfer (zips, see S2) and `/oauth/register` (stores nothing unclean: `cleanName`,
  `cleanUri`, ASCII redirects, server-made id). No outbound fetch stores a response.
- Multipart file names are never stored (no column; every `content-disposition` name is server-built).
- A path parameter cannot carry a lone surrogate (`decodeURIComponent` throws, 400), nor can a query or form (lossy UTF-8 decode):
  only NUL. Lone surrogates in plain `text` become U+FFFD in both drivers (seen on SQLite).
- The trailer schema refuses no control character (only lengths), so cleaning after `Trailer.safeParse` changes no verdict.
- Logs: the PostgreSQL failures above log `PostgreSQL error 22021` and a stack, no value (seen). `readForm` echoes a cleaned
  parameter name to the client only.
- The SQLite changes (a tag or name that was a 422 is saved without its NUL, `as_of=...%00` is 200) are the owner's rule, not a
  regression. `/mcp` drops `content-length` when it re-serialises and passes the same bytes when there is nothing to clean.
- H4's four suites (`http/clean-input`, `http/input-rule`, `oauth/input-rule`, `mcp/input-rule`): 56 of 56 pass on SQLite. I did
  not rerun them on PostgreSQL; H4's PostgreSQL counts are H4's.

## Not checked
- Mirror import (CLI) and pack, glyph and diagram zips: reasoned only. A NUL in a mirror text field is stored on SQLite and fails
  the import with 22021 on PostgreSQL; pack `manifest`/`loaded` are JSON-as-text, so a key escape is stored on both and only the
  move preflight sees it.
- The four cursor decoders I did not run; `jobs/run.ts:48` and `diagrams/review.ts:25-26` cuts (not traced to storage).
- That Node's HTTP parser refuses NUL in a header value (reasoned, not run); the browser; the Docker image.

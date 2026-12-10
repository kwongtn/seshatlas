# ADR-0156: The input rule: U+0000 and unpaired surrogates are cleaned where a person saves text, credentials are not

Status: accepted, 2026-12-10 (M11.4, agent T4-H4); extended 2026-12-11 after review R2 (decisions 6 to 8, the credential drift test of
decision 4, the limits). Owner decision of 2026-12-10, asked in chat and answered "Refuse, --clean, and an input rule". Builds on
[ADR-0145](0145-db-dump-format.md) (decision 8: the move tool refuses a NUL or a lone surrogate, and has `--clean`),
[ADR-0139](0139-pg-schema-generator.md) (the PostgreSQL JSON codec cleans the string values of a JSON column) and
[ADR-0140](0140-search-fold-and-pg-search.md) (decision 6). Work notes: [t4-H4.md](../handoffs/m11-notes/t4-H4.md).

## Context
PostgreSQL's `text` refuses U+0000 (22021) and its `jsonb` refuses a `\u0000` or an unpaired surrogate escape anywhere in a document,
in a string or in an object key (22P05, 22P02). SQLite stores both. The node drivers already turn an unpaired surrogate in a plain
text parameter into U+FFFD, but not a NUL. So a diary written on SQLite could hold values that the move tool has to refuse, and a
PostgreSQL diary answered 500 to a save that carried a NUL in a column of type `text`. The codec of ADR-0139 repairs the string VALUES
of the JSON columns it writes on PostgreSQL only, and never a key (its replacer does not see one).

The owner's rule: from now on both backends drop U+0000 and repair unpaired surrogates (to U+FFFD) when a person saves text, so a new
diary never holds a value that PostgreSQL's `text` or `jsonb` refuses. That holds for every entry point of decision 3, the files and
zips a person hands in (decision 7) included; what it does not reach is named under Consequences and limits. The move
tool's refusal of legacy rows and its `--clean` stay as ADR-0145 has them: this rule is for what is saved from now on.

## Decisions
1. **One rule, one function.** `wellFormed(text)` (core, `search/well-formed.ts`) removes every U+0000 and turns every unpaired
   surrogate into U+FFFD. A valid pair (an emoji), Chinese text and every other character come back as they were, and it is
   idempotent. It is applied on SQLite and PostgreSQL alike: the same text is saved on both, so a diary moves between them without a
   value that one of them refuses.
2. **One walk.** `wellFormedDeep(value, keep?)` (core, same file) applies it to every string and every object key of a parsed body, at
   any depth. It works in place and returns the same root, iteratively (a body nested a million levels deep cannot overflow the
   stack), keeps the key order, lets the later of two keys that become one win (as a repeated key in JSON does) and keeps an own
   `__proto__` key a plain property. `keep` names root fields whose values are left exactly as they are (decision 4).
3. **Where it runs: once, at the boundary, before a validator or a handler sees the value.**

   | Entry | Place | What is cleaned |
   |---|---|---|
   | every JSON body of `/api` | `readJson` (`http/body.ts`), called by the dispatcher | every string and key, except the credential fields of the route |
   | multipart | `readMultipart` (`http/body.ts`) | field names and text fields; a file is left as it is |
   | `/mcp` | `cleanJsonBytes` on the request bytes (`mcp/http.ts`, one line) | the whole JSON-RPC message, so a tool argument in either protocol shape (2025-06-18, 2026-07-28), the `id` and the `_meta` |
   | `/oauth/token`, `/oauth/revoke` | `readForm` (`oauth/routes.ts`) | every name and value except five credentials (decision 4); the user of a Basic header |
   | `/oauth/authorize` | the query (`oauth/routes.ts`) | every name and value (`state` is stored) |
   | `/api` path parameters and query string | the `parseRequest` call of the dispatcher (`http/dispatch.ts`, two lines) | every parameter and every query name and value, except the feed token (decision 4) |
   | the trailer of a pasted or sent answer | `extractTrailer` (core, `trailer/extract.ts`), used by the paste route, `add_interpretation` and the queue's edit | the parsed `structured` value and every `trailer_error` |
   | the id of an MCP resource address | `parseResourceUri` (`packages/mcp/src/resources.ts`) | the id, after `decodeURIComponent` (decision 8) |
   | the files of an entity-transfer zip and the `options` of an import | `zip-read.ts` (`text`, `parse`) and `OptionsText` (core, `domain/transfer-import.ts`) | decision 7 |
   | a mirror folder (`seshatctl`) | `check` and `readText` (`mirror/import.ts`) | decision 7 |
   | a pack zip, a diagram pack, a glyph-set manifest | `readYaml`, `readJson` and `checkFiles` (core, `packs/run.ts`, `packs/pack.ts`); `parseGlyphSetManifest` (core, `glyphs/glyph-set.ts`) | decision 7 |
   | a list cursor | the decoder of each keyset cursor | refused, never cleaned (decision 6) |

   A JSON text can only spell U+0000 or a surrogate half with an escape: a raw NUL is a syntax error and a raw unpaired surrogate does
   not survive the strict UTF-8 decode. So `ILL_FORMED_ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i` is an exact prefilter, and a body
   without one (nearly every body) is never walked. It also matches a typed backslash-u text, which only costs a walk that changes
   nothing. `/oauth/register` reads its own JSON and needs nothing: its name goes through `cleanName` (`oauth/clients.ts`: control
   characters, NFC, no unpaired surrogate), its redirect addresses must be printable ASCII and its address must survive `new URL` unchanged.

   **A trailer is text inside text.** The JSON trailer of a pasted answer (a fenced block with `"seshatlas_trailer"`) reaches the server
   as markdown, where `\u0000` is six typed characters, so no cleaner at the boundary sees it; `extractTrailer` parses it afterwards and
   the row was saved with `structured` holding the NUL (measured on SQLite), and an unknown key `"a\u0000b"` put a real NUL into the
   `trailer_error` text through zod's message. `extractTrailer` is the one function all three callers use, so it applies
   `wellFormedDeep` to the parsed value and `wellFormed` to every error text (after the cut to 500 units, which can split a pair).

   **Path parameters and query strings are covered too, although nothing is stored from them**, because PostgreSQL refuses a NUL in a
   bound value (22021) wherever the value goes: a free-text filter such as `GET /api/readings?question_category=...%00` was a 500 on
   PostgreSQL (`readings/list.ts`, measured) and an empty list on SQLite, and "what a person typed must never make a request fail
   with a 500" is the same rule as "a NUL is dropped". An id with a NUL was refused by its own format check (422) and is now the id
   without it. The route is matched on the still-encoded path BEFORE anything is cleaned, so the route, its `auth`, `access` and
   `csrf` settings and the session check never depend on a cleaned value; after `parseRequest` the only source of a path or
   query value for a handler is `input` (nothing else reads the raw URL but the access log, the static file server, the setup page's
   host check and the OAuth routes, which clean what they read; the handlers reach into the request only for headers), so no raw
   copy exists that an authorization could read while the action uses the cleaned one. A parameter that becomes empty is refused by its
   schema. SQLite's answer to an id or a filter with a NUL changes from "nothing" to "as without it", and PostgreSQL's from a 500 to
   the same.
4. **THE TRAP, credentials: they are exempt, named per route, and tested.** A passphrase, a setup code, an invitation or reset
   token, a client secret, an authorization code, a PKCE verifier and a refresh or revocation token are only hashed or compared,
   never stored as text, so they never reach a column that refuses them, and they are NEVER altered, neither when they are set nor
   when they are checked. Measured with the real hash: `hashPassphrase` of a passphrase with a NUL does not verify the same
   passphrase without it, so cleaning at the check would lock out every account whose passphrase was set (through the API; a browser
   cannot type a NUL) before this rule, and cleaning at the set alone would lock out the person who types it as they always did. The
   UTF-8 bytes of an unpaired surrogate are those of U+FFFD, so for a lone surrogate the two spellings are the same passphrase on
   both paths; only the NUL differs. Cleaning at both set and check with a second try of the raw text was rejected: two Argon2
   verifications per login and two meanings of one passphrase, for a field that never reaches a column.
   - JSON bodies: `CREDENTIAL_FIELDS` (`http/clean-input.ts`) names the top-level fields by route key: `POST /api/setup`
     (`passphrase`, `setup_code`), `POST /api/login`, `POST /api/people/invites`, `PATCH /api/people/:id`,
     `POST /api/people/:id/reset-link`, `DELETE /api/people/:id`, `DELETE /api/me` (`passphrase`), `POST /api/session/passphrase`
     (`current`, `passphrase`), `POST /api/invites/accept` and `POST /api/reset/accept` (`token`, `passphrase`). The route is the one
     the dispatcher matched (`matchRoute`, same method and path). The NAME of a credential field is still cleaned.
   - OAuth forms: `client_secret`, `code`, `code_verifier`, `refresh_token`, `token`; the password of a Basic header.
   - The one query credential: `token` of `GET /api/feeds/checkins.ics` (`CREDENTIAL_QUERY_FIELDS`; the route says `auth: 'feed_token'`).
     It is compared in JavaScript (`safeEqual`), never looked up or stored, and a token that a NUL could turn into the right one would
     widen what is accepted for a secret. No path parameter is a credential (a test fails if one ever looks like one).
   - A drift test pins the table in both directions: every listed field exists in the schema of its route, and every top-level body
     field of every route whose name looks like a credential (`pass`, `secret`, `token`, `code`, `key`, `current`, `bearer`,
     `credential`, `phrase`, and `pin`, `otp`, `pwd` as whole words of a snake_case name) is listed or on a short named list of
     non-credentials (`max_tokens`). The same two checks run over the query fields (every route with `auth: 'feed_token'` is listed)
     and the path parameters. A new credential field that nobody lists, or a rename, fails the test instead of silently cleaning a
     secret.
   - **The exemption is for the top level only, and the test fails on a name that looks like a secret anywhere below it** (review R2,
     N3). `keep` protects the root fields of a body: `{ step_up: { passphrase } }` would be cleaned, and the set and the check would
     disagree about it. The walker of the test (`fieldsOf`) follows objects, arrays, records, tuples, unions, intersections and the
     optional, nullable, default, readonly, pipe and lazy wrappers, a self-proof test shows it finds a nested name through each, and
     a nested name that is not a credential (`max_tokens`, `position_key`, `keywords`, ...) is on a named list with the reason. No
     route has a nested secret today.
   - The proof that nobody is locked out: an account whose passphrase was hashed through the old path (`hashPassphrase` directly)
     with a NUL, with a lone surrogate and with an emoji logs in through the new boundary with the same input, and the NUL passphrase
     without its NUL does not; a passphrase with each of them is set through `POST /api/session/passphrase` and logs in again.
5. **Validation sees the cleaned text.** A rule that refuses control characters (the tag name, the name of an entity, its aliases and
   spellings) now sees the text after the NUL is gone, so an input whose only control character was a NUL is saved cleaned instead
   of refused with 422. A text that held another control character is refused as before. This is the owner's rule working as
   written (a NUL is dropped, not an error); it is listed here because the tests of the earlier behaviour had to change (notes).
6. **A cursor is made by the server, so a NUL in one is an edit: refused, never cleaned** (review R2, S1). A keyset cursor is
   base64url: the request-level rule cleans the query string but never sees what a cursor holds, and the decoded id or date is bound
   in the next page's comparison, where PostgreSQL refuses a NUL (22021, a 500 with an error-level log line; SQLite answered 200).
   Cleaning it would page from another key than the one the server handed out, so the decoder refuses the decoded string with the 400
   it already has for any other edited cursor. The five decoders: `entities/list.ts` (`GET /api/entities`), `rectify/store.ts`
   (`GET /api/rectify/cases`) and `professional/client-audit.ts` (the timeline of a client, `GET /api/entities/:id/audit`) refuse a
   key part; `llm/loops.ts` (`GET /api/open-loops`) the id of `ms|id`; `mcp/queue.ts` any string of its JSON (`GET /api/pending` and
   `GET /api/audit-events`). What is checked is the parsed string, not the decoded text: a person's key that holds a typed backslash-u
   is still a valid cursor. The timeline of a client pages in memory and never binds the key (200 on both backends, which the review
   had assumed otherwise), and is refused the same way for one rule. The reading list's decoder (`readings/list.ts`) is refused the
   same way, by track S2 ([t4-S2.md](../handoffs/m11-notes/t4-S2.md), note 8; `readings/list-cursor.test.ts`). The MCP
   `search_readings` cursor is sealed (AES-GCM, `mcp/cursor.ts`): it cannot be edited into a NUL.
7. **A file a person hands in is cleaned at the one place where it is parsed; the stored form is clean, the file on disk is not**
   (review R2, S2, N2). A raw NUL is valid UTF-8, and a YAML or JSON escape spells a NUL or an unpaired surrogate only once parsed, so
   the boundary of decision 3 never sees either. Two calls per importer: `wellFormed` on the text and `wellFormedDeep` on the parsed
   value (strings and keys). Nothing is counted or reported: a count has to be threaded through every parser into a report whose shape
   nobody has decided (the mirror's result has a `warnings` list, a pack review has issue codes), which is a design choice and not
   made here.
   - **Entity transfer** (`zip-read.ts`): `text()` returns `wellFormed(utf8.decode(bytes))` and `parse()` validates
     `wellFormedDeep(raw)`. The `options` field is JSON text in a multipart field, where an escape is typed text until `JSON.parse`, so
     cleaning the text first does nothing: `OptionsText` (core) cleans the parsed value. `PlaceholderName` refuses control characters
     only (`\p{Cc}`), and a NUL is one, so it was a 422 until then; now the NUL is dropped first, like everywhere else.
   - **Mirror** (`seshatctl`, `mirror/import.ts`): `check` cleans `raw` in place before `safeParse` and still returns it (key order
     is kept, so the round trip of an honest mirror is still byte for byte), and so does the case parser's own `check`
     (`rectify/mirror.ts`); `readText` replaces the four `readFile(..., 'utf8')` (the three YAML files, the reading, entity and case
     files). The case notes are a raw markdown body that never passes `check`, so the read is what cleans them.
   - **Pack, diagram pack** (core `packs/`): `readYaml` and `readJson` return the cleaned value and `checkFiles` stores the cleaned text
     (the `.hbs` bundle template is read from it). The files themselves are written to disk as they came (the checksum is of the
     bytes) and parsed again whenever they are loaded, so the loaded form is clean there too. A diagram pack is a pack: the same
     reader.
   - **Glyph set** (core `glyph-set.ts`): the manifest is cleaned before the reserved-key check (a key that is `__proto__` once its NUL
     is gone must still be refused), so the name, the licence and the audit row hold the clean text.
   On PostgreSQL the codec of ADR-0139 already cleaned the string VALUES of the JSON columns these write, so a pack and a glyph set
   were stored clean there before; the red case is SQLite (an escape in the stored JSON, which the move tool would then refuse) and
   the object KEYS the codec never reaches.
8. **The id of an MCP resource address** (`seshatlas://entities/<id>%00`, review R2, N1) holds its NUL only after `decodeURIComponent`:
   the id is cleaned there. A real id followed by `%00` is then the real entity, as a path id of `/api` is (decision 3); an unknown id
   with a NUL is "not found" on both backends, not a 500 with an error-level log line that any token holder could trigger.

## Consequences and limits
- A database that already holds a NUL or a lone surrogate keeps it: the rule is on save. The move tool refuses such rows by default
  and has `--clean` (ADR-0145, track C1).
- What the rule does not reach, and why it is accepted: (1) the `.slice(0, n)` truncations that can cut a pair in two after the
  boundary (`diagrams/review.ts:25-26` at 300 and 600 units, `jobs/run.ts:48` at 200); a half pair at the end of a cut is a lone
  surrogate, which both drivers turn into U+FFFD in a `text` column, and nobody traced a cut to a column that would refuse it; fix
  where it matters by cutting at code points or ending with `wellFormed`. (2) The pack and glyph files on disk are kept as they
  came, so the checksum is of the bytes; the loaded and stored forms are clean, and the files are parsed (and cleaned) again at
  load. (3) A mirror that holds such a value no longer round-trips byte for byte; an honest one still does.
- A cursor that holds a NUL is a 400 on both backends and is never cleaned (decision 6).
- The walk runs before any throttle of the public routes (`/api/login`, `/api/setup`, `/api/invites/accept`, `/api/reset/accept`), on
  the same body. Measured by review R2: 150,000 keys that each hold an escape (2.59 MB, just over the 2 MiB limit) cost 78 ms of
  synchronous work, so about 60 ms at the limit; an honest 2.3 MB body costs 4 ms (only the prefilter), the same with one escape 11
  ms, and an array 100,000 levels deep 15 ms with no overflow. Accepted.
- A JSON-RPC message that held an ill-formed escape is re-serialised from its parsed form before the SDK reads it: a number beyond
  2^53 would round, as it does when the SDK parses it itself. A body without such an escape is passed on as the same bytes.
- The login, the setup and the other credential routes still accept a NUL in a passphrase: the API is the only way to send one. Nothing
  is stored from it.

## Tests
`http/clean-input.test.ts` (the prefilter, `cleanJsonBytes`, `cleanForm`, `readJson` and `readMultipart` on real requests, the
credential table in both directions), `http/input-rule.test.ts` (a reading, a tag, interpretations, people, stories, settings and
setup names, a multipart caption and the credentials, each with a NUL and an unpaired surrogate, the stored row read back raw; an
emoji and Chinese text unchanged; a NUL in an id, in a filter and in the feed token), `mcp/input-rule.test.ts` (a tool argument in both protocol shapes), `oauth/input-rule.test.ts`
(`state`, `client_id`, the user of a Basic header; the five credentials and the Basic password never made equal by a NUL) and
`packages/core/src/search/well-formed.test.ts` and `packages/core/src/trailer/extract.test.ts` (the trailer: values, a quoted key, a
cut message). The portable ones run on SQLite (`server`) and PostgreSQL 19 (`server-pg`); each was
red before the change on the backend where the value is refused or stored dirty, and the credential tests are red under the
mutation "clean the credentials too".

After review R2, all portable and on the RAW stored rows: `http/cursor-nul.test.ts` (six routes: a real `next_cursor` decoded, a NUL
appended to a key part, re-encoded, a 400 `BAD_REQUEST`; the control that pages with the cursor as the server made it; a typed
backslash-u in a key stays valid), `entities/transfer/import-input-rule.test.ts` (a person's summary, a story and its tag, a
reading and its interpretation, the `options` text, an honest name kept, a control character still a 422), `mcp/input-rule.test.ts`
(the resource address: a real id with `%00` is the entity, an unknown one is "not found", no error-level log line on PostgreSQL),
`mirror/import-input-rule.test.ts`, `packs/import-input-rule.test.ts` and `glyphs/import-input-rule.test.ts` (the install, the stored
JSON read back), core `packs/well-formed.test.ts` (`parsePack`: an escape, a raw NUL, an honest pair), `glyphs/glyph-set.test.ts` (the
manifest, and a key that is `__proto__` only once cleaned) and `domain/transfer-import.test.ts` (`OptionsText`); and the recursive drift
test of `http/clean-input.test.ts` (decision 4). The test of the card image URL in `packs/packs.test.ts` (sqlite-only) changed with
the path parameters: a NUL in a card id is the card.
